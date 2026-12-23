// What lies round the open magazine: the player and the buttons in blocks at its left, and the snow that falls behind it all.
import { ui, fill, frame, round, region, hot, strip, stripW, shadowText, boxTone, SMALL } from 'engine/gui.js';
import { md, textWidth, fitText, smallIcon } from 'engine/pixel.js';
import { LANGS, langOpen, langBox, flag } from 'engine/lang.js';
import { PLAY, PAUSE, mmss, picture } from './paint.js';
import { WHITE, BLACK } from './looks.js';

export const SIDE = 116, BAR = 14; // the blocks at the left; the line at the bottom where there is no room for them
const SKIP = ['o...o', 'oo..o', 'ooo.o', 'oo..o', 'o...o'];
const SPEAKER = ['...o....', '..oo..o.', 'oooo...o', 'oooo.o.o', 'oooo...o', '..oo..o.', '...o....'], MUTED = ['...o....', '..oo....', 'oooo.o.o', 'oooo..o.', 'oooo.o.o', '..oo....', '...o....'];
const LIST = ['o.ooooo', '.......', 'o.ooooo', '.......', 'o.ooooo'], SHELF = ['oo.oo..', 'oo.oo.o', 'oo.oo.o', 'oo.oo.o', 'oo.oo.o', 'ooooooo'], FLAKE = ['...o...', '.o.o.o.', '..ooo..', 'ooooooo', '..ooo..', '.o.o.o.', '...o...'];
const CHAIN = ['.oooo....', 'o....o...', 'o..oooooo', 'o.o..o..o', '.oooo...o', '...o....o', '....oooo.'];
export const sign = (rows, x, y, c, back) => rows.forEach((r, j) => [...(back ? [...r].reverse() : r)].forEach((q, i) => { if (q === 'o') fill(x + i, y + j, 1, 1, c); }));
const dots = (x, y, w, c) => { for (let i = 0; i < w; i += 2) fill(x + i, y, 1, 1, c); }; // the rest of the song

function seekRegion(d, id, x, y, wd, h) {
  const at = (m) => { d.mag.seek = Math.max(0, Math.min(1, (m.x - x) / wd)); };
  region(x, y, wd, h, { id, cursor: 'pointer', tip: d.w.seek, down: at, move: at, up: () => { if (d.mag.seek != null) { d.mag.api.seek(d.mag.seek); d.mag.seek = null; } }, wheel: d.wheel });
}
const block = (x, y, w, h) => { const T = ui.T; frame(x, y, w, h); fill(x + 1, y + 1, w - 2, h - 2, T.face); round(x, y, w, h, T.edge, 'tbs', 'button', ...boxTone(T.face)); };
const wrap = (t, w, n) => { // a name in the small capitals, on n lines at most
  const out = []; let l = '';
  for (const q of t.split(' ')) { if (l && textWidth(l + ' ' + q) > w) { out.push(l); l = q; } else l = l ? l + ' ' + q : q; }
  out.push(l); if (out.length > n) { out[n - 1] = out.slice(n - 1).join(' '); out.length = n; }
  return out.map((q) => fitText(q, w));
};
// d: { mag, st, w, wheel, song: {title, game, thumb, hidden}, where, step, go: {home, shelf}, toSong }
// Returns where the blocks stand: the snow lies down on them.
export function sidePanel(d, x, top, height) {
  const T = ui.T, { st, w, mag, song } = d, { api } = mag, vol = api.volume(), mute = vol.silent || vol.v <= 0, tops = [], W = SIDE, lang = api.lang();
  const rows = [['magHome', LIST, w.home, d.home], ['magShelf', SHELF, w.shelf, d.shelf], ['magLang', null, LANGS[lang], () => {}], ['magLink', CHAIN, mag.copied > performance.now() ? w.copied : w.link, d.copy], ['magSnow', FLAKE, w.snow, d.toggleSnow], ['magSet', 'gear', w.set, api.settings], ['magClose', 'close', w.close, api.close]].filter((q) => q[3]);
  const h1 = 132, h2 = 23, h3 = rows.length * 15 + 5, all = h1 + h2 + h3 + 12;
  let y = Math.max(top, top + ((height - all) >> 1));
  // the player
  block(x, y, W, h1); tops.push([x, y, W]);
  shadowText(st.playing ? w.playing : w.silence, x + 7, y + 6, T.dim);
  const im = song?.thumb && picture(song.thumb), box = song?.box, tw = im ? (box ? 33 : 42) : 0, th = box ? 46 : 29;
  if (im) { fill(x + 6, y + 15, tw + 2, th + 2, BLACK); ui.g.drawImage(im, x + 7, y + 16, tw, th); }
  const nx = x + 7 + (tw ? tw + 6 : 0), nw = W - 7 - (nx - x), lines = song ? [...wrap(song.title, nw, 4).map((l) => [l, T.lcdInk]), ...wrap(song.game, nw, 2).map((l) => [l, T.dim])] : [];
  lines.slice(0, 6).forEach(([l, c], k) => shadowText(l, nx, y + 17 + k * 8, c));
  if (song && d.toSong) region(x + 5, y + 14, W - 10, 52, { id: 'magSong', cursor: 'pointer', tip: song.title, click: d.toSong, wheel: d.wheel });
  // its place in the song
  const f = mag.seek ?? (st.len ? Math.min(1, st.pos / st.len) : 0), ly = y + 74, lw = W - 14;
  fill(x + 7, ly, lw, 5, T.edge); fill(x + 8, ly + 1, lw - 2, 3, T.lcd); fill(x + 8, ly + 1, Math.round((lw - 2) * f), 3, hot('magSeek') ? T.white : T.lcdInk); fill(x + 7 + Math.round((lw - 3) * f), ly - 2, 3, 9, T.edge); fill(x + 8 + Math.round((lw - 3) * f), ly - 1, 1, 7, T.white);
  seekRegion(d, 'magSeek', x + 7, ly - 3, lw, 11);
  shadowText(mmss(f * st.len), x + 7, y + 83, T.ink); const len = mmss(st.len); shadowText(len, x + W - 7 - textWidth(len), y + 83, T.ink);
  // back, play, on
  const by = y + 93, big = { w: 32, h: 17 };
  const cell = (id, icon, tip, click, o = {}) => ({ id, tip, click, wheel: d.wheel, ...o, draw: (cx, cy, cw, ch, ink) => { const k = o.big ? 2 : 1; icon.forEach((r, j) => [...(o.back ? [...r].reverse() : r)].forEach((q, i) => { if (q === 'o') fill(cx + ((cw - icon[0].length * k) >> 1) + i * k, cy + ((ch - icon.length * k) >> 1) + j * k, k, k, ink); })); } });
  strip(x + 8, by, [cell('magPrev', SKIP, w.prev, () => d.step(-1), { back: true }), cell('magPlay', st.playing ? PAUSE : PLAY, w.play, () => api.toggle(), { on: st.playing, big: true }), cell('magNext', SKIP, w.next, () => d.step(1))], big);
  // the volume
  const vy = y + 116, vx = x + 24, vw = W - 32, louder = (e) => api.setVolume(vol.v + (e.deltaY < 0 ? 0.05 : -0.05)), set = (m) => api.setVolume((m.x - vx) / vw);
  sign(mute ? MUTED : SPEAKER, x + 9, vy, hot('magVol') ? T.white : T.ink); region(x + 5, vy - 3, 16, 13, { id: 'magVol', cursor: 'pointer', tip: mute ? w.off : w.on, click: () => api.mute(), wheel: louder });
  fill(vx, vy + 2, vw, 3, T.edge); fill(vx, vy + 3, Math.round(vw * vol.v), 1, mute ? T.dim : T.lcdInk); fill(vx + Math.round((vw - 4) * vol.v), vy, 4, 7, T.edge); fill(vx + 1 + Math.round((vw - 4) * vol.v), vy + 1, 2, 5, T.white);
  region(vx - 2, vy - 3, vw + 4, 13, { id: 'magVolBar', cursor: 'pointer', tip: `${w.vol} ${Math.round(vol.v * 100)}`, down: set, move: set, wheel: louder });
  y += h1 + 6;
  // the pages
  block(x, y, W, h2); tops.push([x, y, W]);
  const pw = { w: 16, h: 13 };
  strip(x + 5, y + 4, [cell('magPgBack', PLAY, w.back, () => d.turn(-1), { back: true, disabled: !d.canBack })], pw); strip(x + W - 5 - stripW(1, pw), y + 4, [cell('magPgOn', PLAY, w.on1, () => d.turn(1), { disabled: !d.canOn })], pw);
  shadowText(d.where, x + ((W - textWidth(d.where)) >> 1), y + 9, T.ink);
  y += h2 + 6;
  // the rest
  block(x, y, W, h3); tops.push([x, y, W]);
  rows.forEach(([id, icon, label, click], k) => {
    const ry = y + 3 + k * 15, over = hot(id) || (id === 'magLang' && langOpen(id)), ink = over ? T.selInk : T.ink;
    if (over) fill(x + 3, ry, W - 6, 14, T.sel);
    if (id === 'magLang') flag(lang, x + 8, ry + 4); else if (typeof icon === 'string') ui.g.drawImage(smallIcon(icon, ink, 0), x + 7, ry + 1); else sign(icon, x + 13 - (icon[0].length >> 1), ry + 7 - (icon.length >> 1), id === 'magSnow' && !mag.snow ? T.off : ink);
    shadowText(fitText(label, W - 30), x + 25, ry + 5, id === 'magSnow' && !mag.snow ? T.off : ink);
    region(x + 3, ry, W - 6, 15, { id, cursor: 'pointer', click, wheel: d.wheel });
  });
  langBox('magLang', x + W - 22, y + 3 + 2 * 15 + 1, lang, api.setLang);
  return tops;
}
// One line below the book where there is no room beside it: the song that plays on the left, the magazine's own buttons on the right.
export function drawBar(d) {
  const T = ui.T, { W, H } = ui, { mag, st, w, song } = d, { api } = mag, y = H - BAR - 2;
  const cell = (id, rows, tip, click, o = {}) => ({ id, tip, click, wheel: d.wheel, ...o, draw: (cx, cy, cw, ch, ink) => sign(rows, cx + ((cw - rows[0].length) >> 1), cy + ((ch - rows.length) >> 1), ink, o.back) });
  const left = [cell('magPrev', SKIP, w.prev, () => d.step(-1), { back: true }), cell('magPlay', st.playing ? PAUSE : PLAY, w.play, () => api.toggle(), { on: st.playing }), cell('magNext', SKIP, w.next, () => d.step(1))];
  const lang = api.lang(), vol = api.volume(), mute = vol.silent || vol.v <= 0, louder = (e) => api.setVolume(vol.v + (e.deltaY < 0 ? 0.05 : -0.05));
  const right = [{ ...cell('magVol', mute ? MUTED : SPEAKER, mute ? w.off : w.on, () => api.mute()), wheel: louder }, cell('magHome', LIST, w.home, d.home), cell('magShelf', SHELF, w.shelf, d.shelf), cell('magLink', CHAIN, mag.copied > performance.now() ? w.copied : w.link, d.copy), cell('magSnow', FLAKE, w.snow, d.toggleSnow, { on: mag.snow }),
    { id: 'magLang', tip: LANGS[lang], on: langOpen('magLang'), click: () => {}, wheel: d.wheel, draw: (cx, cy, cw, ch) => flag(lang, cx + ((cw - 11) >> 1), cy + ((ch - 7) >> 1)) },
    { id: 'magSet', icon: 'gear', tip: w.set, click: api.settings, wheel: d.wheel }, { id: 'magClose', icon: 'close', tip: w.close, click: api.close }].filter((q) => q.click);
  strip(2, y, left, SMALL);
  const rw = stripW(right.length, SMALL);
  strip(W - 2 - rw, y, right, SMALL);
  // what the mouse is over, or the song: its place is the line along the bottom
  const x = 2 + stripW(left.length, SMALL) + 1, wd = W - 2 - rw - 1 - x, h = BAR;
  frame(x, y, wd, h); fill(x + 1, y + 1, wd - 2, h - 2, T.lcd);
  const f = mag.seek ?? (st.len ? Math.min(1, st.pos / st.len) : 0), time = wd > 150 ? `${mmss(f * st.len)} / ${mmss(st.len)}` : mmss(f * st.len), tw = textWidth(time);
  const tip = !api.busy() && ui.hover?.tip && !/^mag(Seek|Song)/.test(ui.hover.id || '') ? ui.hover.tip : '', name = song ? `${song.title} · ${song.game}` : '';
  shadowText(fitText(tip || name, wd - tw - 16), x + 5, y + 3, tip ? T.ink : T.lcdInk);
  shadowText(time, x + wd - 5 - tw, y + 3, T.lcdInk);
  dots(x + 5, y + 10, wd - 10, T.lcdDim); fill(x + 5, y + 10, Math.round((wd - 10) * f), 1, hot('magSeek') ? T.white : T.lcdInk);
  round(x, y, wd, h);
  seekRegion(d, 'magSeek', x + 5, y + 1, wd - 10, h - 2);
  if (song && !tip && d.toSong) region(x + 4, y + 1, Math.min(wd - tw - 14, textWidth(name)) + 2, 8, { id: 'magSong', cursor: 'pointer', click: d.toSong, wheel: d.wheel });
  if (['magVol', 'magVolBox'].some((id) => hot(id) || ui.capture?.id === id)) { // the volume: a slider that comes up over its button while the mouse is on either
    const vx = W - 2 - rw, vw = 15, vh = 64, vy = y - vh + 1, vt = vy + 7, len = vh - 16, ky = vt + Math.round((1 - vol.v) * len), set = (m) => api.setVolume(1 - (m.y - vt) / len);
    frame(vx, vy, vw, vh, T.edge, 'button', T.face); fill(vx + 1, vy + 1, vw - 2, vh - 2, T.face); fill(vx + 6, vt, 3, len + 2, T.edge); fill(vx + 7, ky, 1, vt + len + 1 - ky, vol.silent ? T.dim : T.lcdInk); fill(vx + 3, ky - 1, 9, 4, T.edge); fill(vx + 4, ky, 7, 2, T.white);
    region(vx, vy, vw, vh, { id: 'magVolBox', cursor: 'pointer', tip: `${w.vol} ${Math.round(vol.v * 100)}`, down: set, move: set, wheel: louder });
  }
  langBox('magLang', W - 2 - rw + 5 * (SMALL.w + 1), y, lang, api.setLang);
}
// What the mouse is over, in words beside it (there is a side panel, so no line to say it in).
export function drawTip(text) {
  if (!text) return;
  const T = ui.T, w = Math.min(ui.W - 4, textWidth(text) + 10), x = Math.max(2, Math.min(ui.W - w - 2, Math.round(ui.mouse.x) + 10)), y = ui.mouse.y + 30 > ui.H ? Math.round(ui.mouse.y) - 18 : Math.round(ui.mouse.y) + 16;
  frame(x, y, w, 13, T.edge, 'button', T.lcd); fill(x + 1, y + 1, w - 2, 11, T.lcd); shadowText(fitText(text, w - 8), x + 5, y + 4, T.lcdInk);
}

// ---------- the snow: a canvas of its own over the screen, so that it can fall without the whole screen being drawn again ----------
const snow = { cv: null, g: null, list: [], keep: [], heaps: new Map(), on: false, last: 0 };
// keep: [x, y, w, h] where it must not be seen (the magazine, the blocks); tops: [x, y, w] where it lies down
export function letItSnow(on, keep, tops) {
  snow.keep = keep; snow.tops = tops;
  if (on === snow.on) return;
  snow.on = on;
  if (on && !snow.cv) { const cv = snow.cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;image-rendering:pixelated;z-index:2'; document.body.append(cv); snow.g = cv.getContext('2d'); }
  if (snow.cv) snow.cv.style.display = on ? '' : 'none';
  if (on) requestAnimationFrame(fall);
}
const born = (W, y) => { const big = Math.random(); return { x: Math.random() * W, y, v: 9 + big * 16, s: big > 0.86 ? 2 : big > 0.5 ? 1 : 0, p: Math.random() * 6, a: 3 + Math.random() * 6 }; };
function fall(now) {
  if (!snow.on) return;
  requestAnimationFrame(fall);
  const dt = Math.min(0.1, (now - snow.last) / 1000);
  if (now - snow.last < 40) return; // 25 pictures a second are enough for snow
  snow.last = now;
  const { cv, g } = snow, { W, H } = ui, r = ui.cv.getBoundingClientRect();
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = ui.cv.style.width; cv.style.height = ui.cv.style.height; snow.list = []; snow.heaps.clear(); }
  cv.style.left = `${r.left}px`; cv.style.top = `${r.top}px`;
  const want = Math.min(130, Math.round(W * H / 3600)); while (snow.list.length < want) snow.list.push(born(W, Math.random() * H)); snow.list.length = want;
  g.clearRect(0, 0, W, H);
  g.fillStyle = WHITE;
  for (const f of snow.list) {
    f.y += f.v * dt;
    const x = Math.round(f.x + Math.sin(f.y / 23 + f.p) * f.a), y = Math.round(f.y);
    if (y > H + 3) { Object.assign(f, born(W, -4)); continue; }
    if (snow.keep.some(([a, b, w, h]) => x >= a - 2 && x < a + w && y >= b - 1 && y < b + h)) {
      const t = snow.tops.find(([a, b, w]) => x >= a + 2 && x < a + w - 2 && y < b + 8);
      if (t) { const k = t.join(), heap = snow.heaps.get(k) || new Float32Array(t[2]); snow.heaps.set(k, heap); for (let i = -2; i <= 2; i++) { const j = x - t[0] + i; if (j > 1 && j < t[2] - 2) heap[j] = Math.min(5 - Math.abs(Math.sin(j / 9)) * 2, heap[j] + 0.5 - Math.abs(i) * 0.12); } Object.assign(f, born(W, -4)); }
      continue;
    }
    if (f.s === 2) { g.fillRect(x, y - 1, 1, 3); g.fillRect(x - 1, y, 3, 1); } else g.fillRect(x, y, 1 + f.s, 1 + f.s);
  }
  for (const t of snow.tops) { const heap = snow.heaps.get(t.join()); if (heap) heap.forEach((h, j) => { const n = Math.round(h); if (n > 0) g.fillRect(t[0] + j, t[1] - n + 1, 1, n); }); }
}
