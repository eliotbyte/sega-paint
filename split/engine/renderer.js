// Plays a write timeline through YM2612 + SN76489 and resamples to the output rate.
import { YM2612Chip, YM2612Wasm } from './ym2612.js';
import { SN76489 } from './sn76489.js';
import { KIND_PSG } from './vgm.js';

export const YM_CLOCK = 7670453;
export const CHIP_RATE = YM_CLOCK / 144; // ≈ 53267 Hz
const FM_SCALE = 1 / 4608;     // 6 channels * 256 * 3
// PSG / FM balance as in Genesis Plus GX with its default settings: FM = 24-cycle sum x 11 (fm_preamp 100),
// one PSG square = +-2800 x 1.5 (psg_preamp 150). In our units: 4200 / 11 / 4608.
const PSG_SCALE = 4200 / 11 * FM_SCALE;
// the analog output (Renderer.setAnalog): low-pass and bass shelf corners (Hz), bass shelf gain, hiss level (RMS) and
// the hiss's two low-pass corners (Hz): the recording's silences, -69 dBFS, nearly all of it below 300 Hz
const ANALOG_LP = 5000, ANALOG_BASS = 200, ANALOG_BASS_GAIN = 10 ** (2.5 / 20) - 1, ANALOG_HISS = 10 ** (-69 / 20);
const HISS_LP = [200, 2000];
const HELD_MAX = 15 * 44100; // seek: a note held for longer than this starts so long before the place

// About how long a channel is heard after its key-off (44.1 kHz samples), from the slowest release rate of the operators
// that reach the output in its algorithm.
const CARRIERS = [[12], [12], [12], [12], [8, 12], [4, 8, 12], [4, 8, 12], [0, 4, 8, 12]];
function releaseTime(regs, ch) {
  const c = (ch >> 2 & 1) << 8 | ch & 3;
  return 44100 * 55 / 2 ** (Math.min(...CARRIERS[regs[0xb0 + c] & 7].map((o) => regs[0x80 + o + c] & 15)) - 0.5);
}

// The compiled ym2612.wasm, once someone hands it over (the worklet gets it from the page); until then, and where
// WebAssembly fails, the chip runs as JavaScript. Both sound the same.
let ymModule = null;
export function useWasm(module) { ymModule = module || null; }
export function wasmChip() {
  if (ymModule) try { return new YM2612Wasm(ymModule); } catch (e) { ymModule = null; }
  return new YM2612Chip();
}

export class Renderer {
  constructor(outRate) {
    this.outRate = outRate;
    this.ym = wasmChip();
    this.psg = new SN76489(3579545, CHIP_RATE);
    this.tl = null;
    this.idx = 0;
    this.pos = 0;           // current position in 44.1 kHz samples
    this.loop = true;
    // listening mode: at most `passes` jumps back to the loop start, the last time through fading out over `fade` samples
    this.passes = Infinity; this.jumps = 0; this.fade = 0;
    this.behind = null;     // after a seek into held notes: [next event, its last one, position], see catchUp
    this.frac = 0;          // resampler phase in chip samples
    this.prev = [0, 0]; this.cur = [0, 0];
    this.tmp = new Int32Array(2);
    this.gain = 1.6;
    // DC blocker state
    this.dcL = 0; this.dcR = 0; this.xl = 0; this.xr = 0;
    this.dcK = Math.exp(-2 * Math.PI * 5 / outRate); // DC blocker pole: 5 Hz at any output rate
    // the analog output (setAnalog): off for the checks against the rips, which compare the chips' own output
    this.analog = false;
    this.lpK = Math.exp(-2 * Math.PI * ANALOG_LP / outRate); this.bassK = Math.exp(-2 * Math.PI * ANALOG_BASS / outRate);
    this.lpL = 0; this.lpR = 0; this.bL = 0; this.bR = 0;
    this.seed = 22222; this.h1 = 0; this.h2 = 0;
    // white noise (uniform, variance 1/3) through the two one-pole low-passes: its RMS, to scale it to ANALOG_HISS
    const [a, b] = HISS_LP.map((fc) => Math.exp(-2 * Math.PI * fc / outRate)); this.ha = a; this.hb = b;
    const sum = ((1 - a) * (1 - b) / (a - b)) ** 2 * (a * a / (1 - a * a) - 2 * a * b / (1 - a * b) + b * b / (1 - b * b));
    this.hissGain = ANALOG_HISS / Math.sqrt(sum / 3);
  }

  // A Mega Drive 2 with a MegaAmp, as a recording of one sounds against the chips' own output (Ranger X, two songs):
  // the treble falls like a one-pole low-pass at ~5 kHz (-3 dB at 4 kHz, -11 at 16 kHz), below 200 Hz 2.5 dB more,
  // and a faint hiss under it all.
  setAnalog(on) { this.analog = !!on; }

  setTimeline(tl, startPos = 0) {
    this.tl = tl;
    const j = this.jumps; // an edit sends the timeline again: the times already played through stay counted
    this.seek(startPos);
    this.jumps = j;
  }
  // played to the end (and no more jumps back): the worklet stops there
  done() { return this.pos >= this.tl.end && (!this.loop || this.tl.loopStart < 0 || this.jumps >= this.passes); }

  seek(pos) {
    this.ym.reset(); this.psg.reset();
    this.pos = pos; this.jumps = 0;
    const tl = this.tl;
    // Replay all non-note register state up to pos so the chips are in the right mode (fast-forward without audio).
    // The PSG has no key-on: its tone and volume latches are replayed as they are.
    // FM key-ons are not replayed on the way, but for the notes still held at pos: from the first of them on the chip
    // really plays, unheard (catchUp), so that a slow chord has swelled as far at pos as it does in the song.
    let i = 0;
    this.behind = null;
    if (tl) {
      const keys = new Map(); // channel (0x28 low bits) -> [when its note began, when it has died away after its end]
      const regs = new Uint8Array(512);
      for (; i < tl.n && tl.t[i] < pos; i++) {
        const k = tl.k[i], r = tl.r[i], v = tl.v[i];
        if (k === KIND_PSG) continue;
        if (r !== 0x28) { regs[(k & 1) << 8 | r] = v; continue; }
        const ch = v & 7, a = keys.get(ch);
        if (v & 0xf0) { if (!a || a[1] < Infinity) keys.set(ch, [tl.t[i], Infinity]); }
        else if (a && a[1] === Infinity) a[1] = tl.t[i] + releaseTime(regs, ch);
      }
      const from = Math.max(pos - HELD_MAX, Math.min(pos, ...[...keys.values()].filter((a) => a[1] > pos).map((a) => a[0]))), held = new Map();
      let j = 0;
      for (; j < i && tl.t[j] < from; j++) {
        const k = tl.k[j], r = tl.r[j];
        if (k === KIND_PSG) { this.psg.write(r); continue; }
        if (r === 0x28) { held.set(tl.v[j] & 7, [k, tl.v[j] & 0xf0]); continue; }
        if (r === 0x2a) continue;
        this.ym.writeReg(k, r, tl.v[j]);
        // drain queue quickly so it never overflows
        if (this.ym.qLen > 3000) this.flushQueue();
      }
      for (const [ch, [k, ops]] of held) if (ops) this.ym.writeReg(k, 0x28, ops | ch);
      this.flushQueue();
      if (from < pos) this.behind = [j, i, from];
    }
    this.idx = i;
    this.settle();
  }

  // Plays up to n chip samples of what comes before the place of the last seek, unheard. The worklet does it in pieces,
  // so the audio thread is never kept waiting; process() does what is left.
  catchUp(n = Infinity) {
    const b = this.behind, tl = this.tl, step = 44100 / CHIP_RATE;
    if (!b) return;
    for (; b[2] < this.pos && n > 0; n--) {
      for (; b[0] < b[1] && tl.t[b[0]] <= b[2]; b[0]++) {
        const i = b[0];
        if (tl.k[i] === KIND_PSG) this.psg.write(tl.r[i]); else if (tl.r[i] !== 0x2a) this.ym.writeReg(tl.k[i], tl.r[i], tl.v[i]);
      }
      this.ym.render(this.tmp);
      b[2] += step;
    }
    if (b[2] < this.pos) return;
    for (; b[0] < b[1]; b[0]++) if (tl.k[b[0]] === KIND_PSG) this.psg.write(tl.r[b[0]]); else if (tl.r[b[0]] !== 0x2a) this.ym.writeReg(tl.k[b[0]], tl.r[b[0]], tl.v[b[0]]);
    this.behind = null;
    this.settle();
  }

  // Every YM2612 channel puts a DC offset on the output even when silent (the DAC ladder). The real chip has it
  // since power-on; here a reset would jump from 0 to that offset and the DC blocker would turn the step into a
  // thump at every start, seek and note preview. Start the blocker and the resampler at the chip's idle output.
  settle() {
    this.ym.render(this.tmp);
    const p = this.psg.render() * PSG_SCALE;
    const l = this.tmp[0] * FM_SCALE + p, r = this.tmp[1] * FM_SCALE + p;
    this.prev[0] = this.cur[0] = l; this.prev[1] = this.cur[1] = r;
    this.xl = l * this.gain; this.xr = r * this.gain; this.dcL = 0; this.dcR = 0;
  }

  flushQueue() {
    const out = this.tmp;
    while (this.ym.qLen) this.ym.render(out);
  }

  // the FM chip: 'model1' (the first Mega Drive's YM2612: the DAC's ladder grit), 'model2' (the YM3438: no grit, 9-bit
  // channels, so a fading note ends as a metallic step wave) or 'clean' (no grit, no 9-bit steps: notes fade out smoothly)
  setChip(name) { this.ym.setClean(name !== 'model1'); this.ym.setFine(name === 'clean'); }

  setMute(ymMask, psgMask) { this.ym.setMuteMask(ymMask); this.psg.muteMask = psgMask; }

  chipSample(out) {
    const tl = this.tl;
    const step = 44100 / CHIP_RATE;
    if (tl) {
      while (this.idx < tl.n && tl.t[this.idx] <= this.pos) {
        const i = this.idx++;
        if (tl.k[i] === KIND_PSG) this.psg.write(tl.r[i]);
        else this.ym.writeReg(tl.k[i], tl.r[i], tl.v[i]);
      }
      this.pos += step;
      if (this.pos >= tl.end) {
        if (this.loop && tl.loopStart >= 0 && this.jumps < this.passes) {
          this.jumps++;
          this.pos = tl.loopStart;
          let lo = 0, hi = tl.n;
          while (lo < hi) { const m = (lo + hi) >> 1; if (tl.t[m] < this.pos) lo = m + 1; else hi = m; }
          this.idx = lo;
        }
      }
    }
    this.ym.render(this.tmp);
    const p = this.psg.render() * PSG_SCALE;
    out[0] = this.tmp[0] * FM_SCALE + p;
    out[1] = this.tmp[1] * FM_SCALE + p;
  }

  // Fill Float32 L/R buffers at outRate.
  process(L, R) {
    this.catchUp();
    const ratio = CHIP_RATE / this.outRate;
    let g = this.gain;
    // the last time through in listening mode: down to silence at the end (the gain is set per block, 128 samples)
    const tl = this.tl;
    if (this.fade && tl && this.jumps >= this.passes) g *= Math.max(0, Math.min(1, (tl.end - this.pos) / Math.min(this.fade, (tl.end - Math.max(0, tl.loopStart)) / 2)));
    for (let i = 0; i < L.length; i++) {
      this.frac += ratio;
      while (this.frac >= 1) {
        this.frac -= 1;
        this.prev[0] = this.cur[0]; this.prev[1] = this.cur[1];
        this.chipSample(this.cur);
      }
      const f = this.frac;
      let l = (this.prev[0] + (this.cur[0] - this.prev[0]) * f) * g;
      let r = (this.prev[1] + (this.cur[1] - this.prev[1]) * f) * g;
      // DC blocker (the YM2612 ladder effect adds offset)
      this.dcL = l - this.xl + this.dcK * this.dcL; this.xl = l; l = this.dcL;
      this.dcR = r - this.xr + this.dcK * this.dcR; this.xr = r; r = this.dcR;
      if (this.analog) {
        this.bL = l + this.bassK * (this.bL - l); this.bR = r + this.bassK * (this.bR - r);
        l += ANALOG_BASS_GAIN * this.bL; r += ANALOG_BASS_GAIN * this.bR;
        this.lpL = l + this.lpK * (this.lpL - l); this.lpR = r + this.lpK * (this.lpR - r);
        // the hiss: white noise through two low-passes, the same on both sides like the console's mono amp. Math.imul:
        // a plain product loses its low bits, and the noise would repeat every 419 samples (a whine)
        this.seed = (Math.imul(this.seed, 1103515245) + 12345) >>> 0;
        const w = this.seed / 2147483648 - 1;
        this.h1 = w + this.ha * (this.h1 - w); this.h2 = this.h1 + this.hb * (this.h2 - this.h1);
        const hiss = this.h2 * this.hissGain;
        l = this.lpL + hiss; r = this.lpR + hiss;
      }
      L[i] = l < -1 ? -1 : l > 1 ? 1 : l;
      R[i] = r < -1 ? -1 : r > 1 ? 1 : r;
    }
  }
}
