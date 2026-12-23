// AudioWorklet: runs the chip emulators in the audio thread.
import { Renderer, useWasm } from './renderer.js';

const CATCH_UP = 4096; // chip samples per block of 128: about 25 times as fast as they sound

class SegaPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.main = new Renderer(sampleRate);
    this.preview = null;
    this.chip = 'model2';
    this.analog = false;
    this.main.setChip(this.chip);
    this.playing = false;
    this.tick = 0;
    this.pl = new Float32Array(128); this.pr = new Float32Array(128);
    this.port.onmessage = (e) => this.onMessage(e.data);
  }

  onMessage(m) {
    switch (m.type) {
      // the page sends the compiled ym2612.wasm first thing: the main renderer starts over on it
      case 'wasm': {
        useWasm(m.module);
        const r = new Renderer(sampleRate);
        r.loop = this.main.loop; r.passes = this.main.passes; r.fade = this.main.fade; r.gain = this.main.gain; r.setChip(this.chip); r.setAnalog(this.analog);
        this.main = r;
        break;
      }
      case 'timeline': {
        const pos = m.pos ?? this.main.pos;
        this.main.setTimeline(m.tl, pos);
        break;
      }
      case 'seek': this.main.seek(m.pos); this.main.jumps = m.jumps || 0; this.report(); break; // jumps: into its repeat
      case 'play': this.playing = true; break;
      case 'pause': this.playing = false; this.report(); break;
      case 'mute': this.main.setMute(m.ym, m.psg); break;
      case 'chip': this.chip = m.name; this.main.setChip(m.name); this.main.seek(this.main.pos); if (this.preview) this.preview.setChip(m.name); break;
      case 'analog': this.analog = m.on; this.main.setAnalog(m.on); if (this.preview) this.preview.setAnalog(m.on); break;
      case 'loop': Object.assign(this.main, { loop: m.on, passes: m.passes ?? Infinity, fade: m.fade || 0 }); if (m.reset) this.main.jumps = 0; break;
      case 'gain': this.main.gain = m.gain; if (this.preview) this.preview.gain = m.gain; break;
      case 'preview': {
        const r = new Renderer(sampleRate);
        r.loop = false; r.gain = this.main.gain;
        r.setChip(this.chip); r.setAnalog(this.analog);
        r.setTimeline(m.tl, 0);
        this.preview = r;
        break;
      }
      // the FM editor: a held preview note gets the edited registers at once (channel 1), and a key-off when let go
      case 'previewRegs': if (this.preview) for (const [r, v] of m.regs) this.preview.ym.writeReg(0, r, v); break;
      case 'previewOff': {
        const p = this.preview;
        if (!p) break;
        p.ym.writeReg(0, 0x28, 0);
        p.idx = p.tl.n; // nothing more of its timeline
        p.tl = { ...p.tl, end: Math.min(p.tl.end, p.pos + 2 * 44100) }; // the release rings out, then it goes
        break;
      }
    }
  }

  report() { this.port.postMessage({ type: 'pos', pos: this.main.pos, jumps: this.main.jumps, playing: this.playing }); }

  process(inputs, outputs) {
    const out = outputs[0];
    const L = out[0], R = out[1] || out[0];
    if (this.main.behind) { // after a jump into held notes: silence until the chip has got there (some ms, half a second at most)
      this.main.catchUp(CATCH_UP);
      L.fill(0); if (R !== L) R.fill(0);
    } else if (this.playing && this.main.tl) {
      this.main.process(L, R);
      if (this.main.done()) {
        this.playing = false;
        this.port.postMessage({ type: 'ended' });
      }
    } else {
      L.fill(0); if (R !== L) R.fill(0);
    }
    if (this.preview) {
      const p = this.preview;
      if (this.pl.length !== L.length) { this.pl = new Float32Array(L.length); this.pr = new Float32Array(L.length); }
      p.process(this.pl, this.pr);
      for (let i = 0; i < L.length; i++) { L[i] += this.pl[i]; if (R !== L) R[i] += this.pr[i]; }
      if (p.pos >= p.tl.end + 22050) this.preview = null;
    }
    if (++this.tick % 8 === 0) this.report();
    return true;
  }
}

registerProcessor('sega-player', SegaPlayer);
