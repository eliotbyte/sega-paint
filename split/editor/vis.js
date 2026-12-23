// The visualizer: the staff and the overview turn into one dark box where the music is drawn, like the players of
// old (Winamp, Windows Media Player on XP). Pictures (click to change): Tunnel (the wave on a ring, the screen
// sinking into itself), Spectrum (bars that leave a flame), Stage (each track a column of light with its icon).
// The tracks play in it as their note icons, in their colours: each pops and sprays sparks of its colour as a
// note starts, so the picture is painted by the instruments that play.
// All in whole pixels, like the rest of the screen; the trails live in an offscreen picture (feedback).
import { ui, fill, shadowText } from 'engine/gui.js';
import { textWidth } from 'engine/pixel.js';

export const VIS_MODES = ['Tunnel', 'Spectrum', 'Stage'];
const V = {
  buf: null, bx: null, tmp: null, tx: null, w: 0, h: 0,
  at: 0, t: 0, freq: null, wave: null, peaks: [], vs: new Map(), parts: [],
  bass: 0, avg: 0, beat: 0, lastBeat: 0, level: 0, spin: 1, label: 0, mode: -1,
};
const PART_MAX = 400;
const IDLE = ['#2a3a6a', '#4466aa', '#88aaee']; // the ring and bars with nothing playing (dark, middle, light)

function offscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return [c, x];
}
function resize(w, h) {
  if (V.w === w && V.h === h) return;
  [V.buf, V.bx] = offscreen(w, h);
  [V.tmp, V.tx] = offscreen(w, h);
  V.bx.fillStyle = '#000'; V.bx.fillRect(0, 0, w, h);
  V.w = w; V.h = h; V.peaks = []; V.parts.length = 0;
}

// The sound as it is now: spectrum (0..1 per bin), wave, the bass and the beats in it.
function listen(an, dt) {
  if (an) {
    if (!V.freq || V.freq.length !== an.frequencyBinCount) { V.freq = new Uint8Array(an.frequencyBinCount); V.wave = new Float32Array(an.fftSize); }
    an.getByteFrequencyData(V.freq);
    an.getFloatTimeDomainData(V.wave);
  } else if (!V.freq) { V.freq = new Uint8Array(512); V.wave = new Float32Array(1024); }
  let b = 0;
  for (let i = 1; i <= 6; i++) b += V.freq[i];
  V.bass = b / 6 / 255;
  let e = 0;
  for (let i = 0; i < V.wave.length; i += 4) e += V.wave[i] * V.wave[i];
  V.level = Math.min(1, Math.sqrt(e / (V.wave.length / 4)) * 3);
  if (V.bass > 0.35 && V.bass > V.avg * 1.18 && V.t - V.lastBeat > 0.22) { V.beat = 1; V.lastBeat = V.t; V.spin = -V.spin * (Math.random() < 0.3 ? -1 : 1); }
  V.avg += (V.bass - V.avg) * Math.min(1, dt * 3);
  V.beat *= Math.exp(-dt * 6);
}

// Per track: how loud it is now (env: up to its volume as a note starts, then dying away, held a little while the
// note sounds), when its note began (a new note is a hit), and where its icon is (eased towards where it should be).
function follow(voices, dt) {
  for (const v of voices) {
    let s = V.vs.get(v.key);
    if (!s) V.vs.set(v.key, (s = { env: 0, note: null, hit: 9, x: null, y: null, peak: 0 }));
    s.hit += dt;
    if (v.note && !v.off && (v.note !== s.note || v.age < s.age)) { s.env = Math.max(s.env, 0.4 + 0.6 * v.vol); s.hit = 0; s.fresh = true; }
    s.note = v.note; s.age = v.age;
    s.env *= Math.exp(-dt * (v.note ? 2.2 : 6));
    if (v.note && !v.off) s.env = Math.max(s.env, 0.3 * v.vol);
    s.peak = Math.max(s.peak - dt * 0.6, s.env);
  }
}
const sounding = (voices) => voices.filter((v) => v.note && !v.off);
// the colour of a point k of n along something: the playing tracks' colours in turn, else the idle blue
function inkAt(play, k, n, shade = 1) {
  if (!play.length) return IDLE[shade + 1] || IDLE[2];
  return play[Math.min(play.length - 1, Math.floor(k / n * play.length))].c[shade];
}

// Sparks: drawn into the trails picture, so they leave tails that follow its motion.
function spray(x, y, c, n, speed) {
  for (let k = 0; k < n && V.parts.length < PART_MAX; k++) {
    const a = Math.random() * Math.PI * 2, sp = speed * (0.4 + Math.random() * 0.8);
    V.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4 + Math.random() * 0.6, c: c[Math.random() < 0.6 ? 0 : 1] });
  }
}
function moveParts(dt, gravity = 0) {
  const b = V.bx;
  for (let i = V.parts.length - 1; i >= 0; i--) {
    const p = V.parts[i];
    p.life -= dt;
    if (p.life <= 0 || p.x < 0 || p.y < 0 || p.x >= V.w || p.y >= V.h) { V.parts[i] = V.parts[V.parts.length - 1]; V.parts.pop(); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += gravity * dt;
    b.fillStyle = p.c; b.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
}

// The trails picture redrawn into itself: moved, zoomed, turned, and darker each time.
function feedback(zoom, turn, dy, keep) {
  const { bx, tx, w, h } = V;
  tx.globalCompositeOperation = 'copy';
  tx.drawImage(V.buf, 0, 0);
  bx.fillStyle = '#000'; bx.fillRect(0, 0, w, h);
  bx.save();
  bx.globalAlpha = keep;
  bx.translate(w / 2, h / 2 + dy); bx.rotate(turn); bx.scale(zoom, zoom);
  bx.drawImage(V.tmp, -w / 2, -h / 2);
  bx.restore();
}

// An icon at (x, y) (its middle), twice the size for a moment as its note starts.
function icon(g, v, s, x, y) {
  const sp = v.sprite;
  if (!sp) return;
  const k = !v.off && s.hit < 0.12 ? 2 : 1, w = sp.width * k, h = sp.height * k;
  if (v.off) g.globalAlpha = 0.35;
  g.drawImage(sp, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  g.globalAlpha = 1;
}
const ease = (s, x, y, dt, rate = 10) => {
  if (s.x == null) { s.x = x; s.y = y; return; }
  const f = 1 - Math.exp(-dt * rate);
  s.x += (x - s.x) * f; s.y += (y - s.y) * f;
};
const pitchOf = (v) => (v.note?.p ?? v.lastP ?? 60);
const pitchN = (p) => Math.max(0, Math.min(1, (p - 36) / 60));

function tunnel(g, x, y, voices, dt) {
  const { bx, w, h } = V, play = sounding(voices);
  feedback(1.03 + V.beat * 0.05, (0.008 + V.bass * 0.02) * V.spin, 0, 0.9);
  const cx = w / 2, cy = h / 2, m = Math.min(w, h);
  const R = m * (0.16 + V.bass * 0.07 + V.beat * 0.03);
  // the wave on a ring, coloured by the tracks that play, each its own arc
  const N = Math.max(64, Math.round(R * 7)), step = Math.max(1, Math.floor(V.wave.length / N)), rot = V.t * 0.4;
  for (let k = 0; k < N; k++) {
    const a = rot + k / N * Math.PI * 2, r = R + Math.max(-1, Math.min(1, V.wave[k * step] * 1.6)) * R * 0.7;
    bx.fillStyle = inkAt(play, k, N, k % 3 === 0 ? 0 : 1);
    bx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  }
  // the tracks go round the ring, further out the higher they play; the silent ones drift in close
  const nv = voices.length, far = m / 2 - 12;
  voices.forEach((v, i) => {
    const s = V.vs.get(v.key);
    const a = i / nv * Math.PI * 2 - V.t * 0.25;
    const r = v.note && !v.off ? (v.pitch == null ? R * 1.5 : R * 1.5 + pitchN(pitchOf(v)) * (far - R * 1.5)) : R * 1.15;
    ease(s, cx + Math.cos(a) * r, cy + Math.sin(a) * r * (h / m > 0.9 ? 1 : 0.8), dt, 4);
    if (s.fresh) { spray(s.x, s.y, v.c, 6 + Math.round(10 * s.env), 40 + 60 * s.env); s.fresh = false; }
  });
  moveParts(dt);
  g.drawImage(V.buf, x, y);
  voices.forEach((v) => { const s = V.vs.get(v.key); icon(g, v, s, x + s.x, y + s.y); });
}

// bars on a log scale of frequency, 40 Hz .. 11 kHz; a note's place is the bar of its pitch
const F0 = 40, F1 = 11000;
const freqX = (hz) => Math.max(0, Math.min(1, Math.log(hz / F0) / Math.log(F1 / F0)));
const hzOf = (p) => 440 * 2 ** ((p - 69) / 12);
function spectrum(g, x, y, voices, dt) {
  const { bx, w, h } = V, play = sounding(voices);
  feedback(1, 0, -1, 0.86); // the bars' flame rises
  const bw = 3, nb = Math.floor((w - 2) / (bw + 1)), ox = Math.floor((w - nb * (bw + 1) + 1) / 2);
  const bins = V.freq.length, nyq = 22050, floor = h - 6, top = 18;
  // the playing tracks, by where their pitch falls: a bar takes the colour of the nearest one
  const at = play.filter((v) => v.pitch != null).map((v) => ({ v, b: freqX(hzOf(pitchOf(v))) * nb }));
  const bars = [];
  for (let b = 0; b < nb; b++) {
    const f0 = F0 * (F1 / F0) ** (b / nb), f1 = F0 * (F1 / F0) ** ((b + 1) / nb);
    const i0 = Math.max(1, Math.floor(f0 / nyq * bins)), i1 = Math.max(i0, Math.ceil(f1 / nyq * bins));
    let m = 0;
    for (let i = i0; i <= i1 && i < bins; i++) m = Math.max(m, V.freq[i]);
    const v = Math.pow(m / 255, 2.4) * 0.9, bh = Math.round(v * (floor - top));
    V.peaks[b] = Math.max((V.peaks[b] ?? 0) - dt * 40, bh);
    let near = null, d = Infinity; // every bar takes the colour of the nearest playing track
    for (const a of at) if (Math.abs(a.b - b) < d) { d = Math.abs(a.b - b); near = a.v; }
    const c = near ? near.c : [IDLE[2], IDLE[1], IDLE[0]];
    const bx0 = ox + b * (bw + 1);
    bars.push([bx0, bh, c]);
    if (bh > 0) { bx.fillStyle = c[1]; bx.fillRect(bx0, floor - bh, bw, 1); } // the flame starts from the bar's top
  }
  moveParts(dt, 60);
  g.drawImage(V.buf, x, y);
  for (const [bx0, bh, c] of bars) {
    const b = (bx0 - ox) / (bw + 1);
    if (bh > 0) {
      fill(x + bx0, y + floor - bh, bw, bh, c[1]);
      fill(x + bx0, y + floor - bh, bw, Math.min(bh, 2), c[0]);
      fill(x + bx0 + bw - 1, y + floor - bh + 2, 1, Math.max(0, bh - 2), c[2]);
    }
    fill(x + bx0, y + floor - Math.round(V.peaks[b]) - 2, bw, 1, c[0]);
    // the floor's reflection, every other row
    for (let r = 1; r < Math.min(6, bh); r += 2) fill(x + bx0, y + floor + r, bw, 1, c[2]);
  }
  // the tracks hover over the bar of their pitch (drums: along the bottom left, in a row)
  let dk = 0;
  voices.forEach((v) => {
    const s = V.vs.get(v.key);
    let tx, ty;
    if (v.pitch == null) { tx = 10 + (dk++) * 14; ty = floor - 10 - s.env * 14; }
    else {
      const b = Math.max(0, Math.min(nb - 1, Math.round(freqX(hzOf(pitchOf(v))) * nb)));
      tx = ox + b * (bw + 1) + 1; ty = floor - (bars[b]?.[1] ?? 0) - 10 - (v.note && !v.off ? 4 : 0);
    }
    if (!v.note && v.pitch != null) ty = top - 4; // resting at the top, out of the way
    ease(s, tx, Math.max(8, ty), dt, v.note ? 14 : 3);
    if (s.fresh) { spray(s.x, s.y, v.c, 4 + Math.round(8 * s.env), 30 + 40 * s.env); s.fresh = false; }
  });
  voices.forEach((v) => { const s = V.vs.get(v.key); icon(g, v, s, x + s.x, y + s.y); });
}

function stage(g, x, y, voices, dt) {
  const { bx, w, h } = V, play = sounding(voices);
  feedback(1.02, 0, 0, 0.85);
  // the wave across the middle, in the colour of the loudest track
  let loud = null;
  for (const v of play) if (!loud || V.vs.get(v.key).env > V.vs.get(loud.key).env) loud = v;
  const mid = h * 0.42, amp = h * 0.3, step = V.wave.length / w;
  let prev = null;
  for (let i = 0; i < w; i++) {
    const yy = Math.round(mid - Math.max(-1, Math.min(1, V.wave[Math.floor(i * step)] * 1.5)) * amp);
    const a = prev ?? yy;
    bx.fillStyle = loud ? loud.c[i % 4 === 0 ? 0 : 1] : IDLE[1];
    bx.fillRect(i, Math.min(a, yy), 1, Math.abs(a - yy) + 1);
    prev = yy;
  }
  moveParts(dt, 80);
  g.drawImage(V.buf, x, y);
  // a column per track: its light rises with its sound, its icon stands below it and jumps on each note
  const nv = voices.length, cw = Math.max(14, Math.floor((w - 8) / Math.max(1, nv))), ox = Math.floor((w - cw * nv) / 2);
  const base = h - 10, top = 12;
  voices.forEach((v, i) => {
    const s = V.vs.get(v.key);
    const cx = ox + i * cw + cw / 2, colW = Math.max(4, Math.min(10, cw - 6));
    const lit = Math.round(s.env * (base - 14 - top)), pk = Math.round(s.peak * (base - 14 - top));
    const c0 = Math.round(cx - colW / 2);
    for (let r = 0; r < lit; r += 2) fill(x + c0, y + base - 14 - r - 1, colW, 1, r > lit - 4 ? v.c[0] : v.c[1]); // lines, every other row
    if (pk > 0) fill(x + c0, y + base - 14 - pk - 2, colW, 1, v.c[0]);
    const jump = s.hit < 0.25 ? Math.sin(s.hit / 0.25 * Math.PI) * 8 : 0;
    ease(s, cx, base - 6 - jump, dt, 30);
    if (s.fresh) { spray(cx, base - 18 - lit, v.c, 3 + Math.round(6 * s.env), 30 + 30 * s.env); s.fresh = false; }
    fill(x + c0 - 1, y + base, colW + 2, 1, v.off ? '#222' : v.c[2]);
  });
  voices.forEach((v) => { const s = V.vs.get(v.key); icon(g, v, s, x + s.x, y + s.y); });
}

// Draws the picture `mode` into (x, y, w, h). voices: one per track, { key, c: [light, middle, dark] css, sprite
// (its icon now), pitch (MIDI, null for drums), vol 0..1, note (sounding now, else null), age (s since it began), off
// (muted) }.
export function drawVis(g, x, y, w, h, { analyser, voices, mode }) {
  const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - V.at) / 1000));
  V.at = now; V.t += dt;
  resize(w, h);
  if (mode !== V.mode) { if (V.mode >= 0) V.label = 1.5; V.mode = mode; V.bx.fillStyle = '#000'; V.bx.fillRect(0, 0, w, h); V.parts.length = 0; for (const s of V.vs.values()) s.x = null; }
  listen(analyser, dt);
  for (const v of voices) { const s = V.vs.get(v.key); if (v.note) v.lastP = v.note.p; else if (s?.lastP != null) v.lastP = s.lastP; }
  follow(voices, dt);
  for (const v of voices) if (v.note) V.vs.get(v.key).lastP = v.note.p;
  fill(x, y, w, h, '#000');
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  [tunnel, spectrum, stage][mode % 3](g, x, y, voices, dt);
  if (V.label > 0) { // the picture's name for a moment after a change
    V.label -= dt;
    const t = VIS_MODES[mode % 3];
    if (V.label > 0.2 || Math.floor(V.t * 16) % 2) shadowText(t, x + w - textWidth(t) - 4, y + 4, ui.T.white);
  }
  g.restore();
}
