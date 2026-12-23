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
    // FM key-ons are not replayed on the way; notes still held at pos are keyed on again once the channel is set up,
    // so a long note started before pos sounds from pos (from the start of its envelope).
    let i = 0;
    if (tl) {
      const keys = new Map(); // channel (0x28 low bits) -> [kind, operators on]
      for (; i < tl.n && tl.t[i] < pos; i++) {
        const k = tl.k[i], r = tl.r[i];
        if (k === KIND_PSG) { this.psg.write(r); continue; }
        if (r === 0x28) { keys.set(tl.v[i] & 7, [k, tl.v[i] & 0xf0]); continue; }
        if (r === 0x2a) continue;
        this.ym.writeReg(k, r, tl.v[i]);
        // drain queue quickly so it never overflows
        if (this.ym.qLen > 3000) this.flushQueue();
      }
      for (const [ch, [k, ops]] of keys) if (ops) this.ym.writeReg(k, 0x28, ops | ch);
      this.flushQueue();
    }
    this.idx = i;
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
