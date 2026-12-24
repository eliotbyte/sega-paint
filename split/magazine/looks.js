// How the pages of an issue look: the paper, the headings, snow on the pictures. All of it is
// drawn here with the Mega Drive's colours; which story gets which look is said in the issue (songs/_issues/<no>/issue.json).
import { md } from 'engine/pixel.js';
import { widthOf, print, shade, gradient, darker, tint } from 'engine/press.js';

export const PAPER = md(7, 7, 6), INK = md(0, 0, 1), GREY = md(2, 2, 3), BLACK = md(0, 0, 0), WHITE = md(7, 7, 7), GOLD = md(7, 6, 1);
const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
export const dice = (seed) => { let s = (seed * 2654435761 + 12345) >>> 0; return (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return n === undefined ? s / 4294967296 : Math.floor(s / 4294967296 * n); }; };
const wave = (x, p) => Math.sin(x / 37 + p) + 0.5 * Math.sin(x / 15 + p * 2) + 0.25 * Math.sin(x / 6 + p * 3);

// ---------- small things of the scenes ----------
const FLAKE = ['..o..', 'o.o.o', '.ooo.', 'o.o.o', '..o..'], STAR = ['...o...', '...o...', '..ooo..', 'ooooooo', '..ooo..', '...o...', '...o...'];
const stamp = (g, rows, x, y, c) => { g.fillStyle = c; rows.forEach((r, j) => [...r].forEach((q, i) => { if (q === 'o') g.fillRect(x + i, y + j, 1, 1); })); };
function fir(g, x, y, h, c, lit, snow) { // its foot at x, y
  R(g, x - 1, y - 3, 2, 4, md(2, 1, 1));
  for (let j = 0; j < h - 3; j++) {
    const n = 1 + Math.floor(j * 0.32 + (j % 6) * 0.5);
    R(g, x - n, y - h + j, 2 * n, 1, c); R(g, x - n, y - h + j, n, 1, lit);
    if (snow && j % 6 === 5) R(g, x - n, y - h + j - 1, 2 * n, 2, snow);
  }
}
function drift(g, w, h, y0, a, p, c, edge) { for (let x = 0; x < w; x++) { const y = Math.round(y0 + a * wave(x, p)); R(g, x, y, 1, h - y, c); R(g, x, y, 1, 1, edge); } }
function flakes(g, w, h, r, n, c, big) { for (let i = 0; i < n; i++) { const x = r(w), y = 16 + r(h - 30); if (i % big === 0) stamp(g, FLAKE, x, y, c); else R(g, x, y, i % 3 ? 1 : 2, i % 3 ? 1 : 2, c); } }
function weed(g, x, y, h, c, p) { for (let j = 0; j < h; j++) R(g, Math.round(x + 2 * Math.sin(j / 4 + p)), y - j, j > h - 4 ? 1 : 2, 1, c); }
const dotted = (g, w, h, c, step, size, x0 = 0, y0 = 0) => { for (let y = y0, k = 0; y < h; y += step, k++) for (let x = x0 + (k % 2) * (step >> 1); x < w; x += step) R(g, x, y, size, size, c); };

// ---------- papers ----------
// foot: how much of the page's bottom the scene takes; scene: its picture (songs/_issues/scenes, laid by paint.js); dark: white letters
const PAPERS = {
  cream: { draw: (g, w, h) => R(g, 0, 0, w, h, PAPER) },
  snow: { foot: 60, scene: 'snow', cap: true, draw: (g, w, h, r) => { gradient(g, 0, 0, w, h, [md(6, 7, 7), md(7, 7, 7), md(6, 6, 7)]); flakes(g, w, h - 40, r, 36, md(5, 6, 7), 9); } },
  night: { foot: 60, scene: 'night', dark: true, cap: true, draw: (g, w, h, r) => { gradient(g, 0, 0, w, h, [md(0, 0, 2), md(0, 0, 3), md(1, 1, 4)]); flakes(g, w, h - 40, r, 42, md(2, 3, 5), 11); } },
  grove: { foot: 42, scene: 'grove', draw: (g, w, h) => gradient(g, 0, 0, w, h, [md(7, 7, 6), md(6, 7, 5), md(5, 7, 6)]) },
  stars: { foot: 42, scene: 'stars', draw: (g, w, h, r) => { gradient(g, 0, 0, w, h, [md(7, 7, 6), md(7, 6, 7), md(6, 5, 7)]); for (let k = 0; k < 13; k++) stamp(g, STAR, r(w), 20 + r(h - 80), k % 3 ? md(7, 6, 5) : md(6, 5, 7)); } },
  space: { foot: 42, scene: 'space', dark: true, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(1, 0, 2), md(1, 0, 3), md(3, 1, 4)]);
    for (let k = 0; k < 90; k++) R(g, r(w), r(h), 1, 1, [md(3, 2, 5), md(4, 3, 6), md(5, 5, 7)][k % 3]);
    for (let k = 0; k < 7; k++) stamp(g, STAR, r(w), 20 + r(h - 80), md(3, 1, 5));
  } },
  comic: { foot: 8, square: true, draw: (g, w, h, r, left) => { // the page of a comic: a panel with a black line round it, dots of cheap colour in a corner
    R(g, 0, 0, w, h, WHITE); R(g, 6, 20, w - 12, h - 26, BLACK); R(g, 8, 22, w - 16, h - 30, md(7, 7, 6));
    const c = [md(7, 6, 3), md(6, 7, 7), md(7, 6, 6)][r(3)];
    for (let y = 26; y < h - 12; y += 6) for (let x = 12 + ((y / 6 | 0) % 2) * 3; x < w - 12; x += 6) { const d = left ? x + (h - y) : (w - x) + (h - y), n = d < 90 ? 4 : d < 150 ? 3 : d < 210 ? 2 : 0; if (n) R(g, x, y, n, n, c); }
  } },
  comicnight: { foot: 8, square: true, dark: true, draw: (g, w, h, r) => {
    R(g, 0, 0, w, h, WHITE); R(g, 6, 20, w - 12, h - 26, BLACK); gradient(g, 8, 22, w - 16, h - 30, [md(1, 0, 2), md(2, 0, 2), md(3, 0, 1)]);
    for (let k = 0; k < 26; k++) { const x = 10 + r(w - 24), y = 26 + r(h - 60); R(g, x, y, 1, 7, md(3, 2, 5)); }
  } },
  sea: { foot: 20, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(7, 7, 7), md(6, 7, 7), md(5, 7, 7), md(4, 6, 7)]);
    for (let k = 0; k < 12; k++) bubble(g, 6 + r(w - 14), 30 + r(h - 70), 2 + r(3), md(4, 6, 7));
    seabed(g, w, h, r, md(6, 5, 3), md(7, 6, 4), [md(1, 4, 3), md(2, 5, 3), md(6, 2, 3)]);
  } },
  deep: { foot: 20, dark: true, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(0, 2, 4), md(0, 1, 3), md(0, 0, 2)]);
    for (let k = 0; k < 14; k++) bubble(g, 6 + r(w - 14), 30 + r(h - 70), 2 + r(3), md(1, 3, 5));
    seabed(g, w, h, r, md(1, 1, 2), md(2, 2, 3), [md(3, 1, 3), md(1, 2, 3), md(4, 1, 1)]);
  } },
  gotham: { foot: 52, scene: 'gotham', dark: true, cap: true, draw: (g, w, h, r) => { gradient(g, 0, 0, w, h, [md(0, 0, 1), md(1, 0, 2), md(2, 1, 4), md(4, 1, 3)]); flakes(g, w, h - 40, r, 36, md(3, 3, 5), 99); } },
  smog: { foot: 52, scene: 'smog', draw: (g, w, h, r) => { gradient(g, 0, 0, w, h, [md(7, 7, 7), md(6, 6, 7), md(7, 6, 6)]); flakes(g, w, h - 40, r, 26, md(5, 5, 6), 99); } },
  stage: { foot: 27, scene: 'stage', draw: (g, w, h, r) => { // a puppet theatre: curtains at the sides, lamps along the edge
    gradient(g, 0, 0, w, h, [md(7, 7, 5), md(7, 7, 6), md(7, 6, 4)]); dotted(g, w, h - 18, md(7, 7, 4), 26, 5, 6, 26);
    for (const s of [0, 1]) for (let i = 0; i < 9; i++) for (let y = 15; y < h - 26; y += 1) { const n = 9 - Math.round(4 * Math.abs(Math.sin(y / 60))); if (i < n) R(g, s ? w - 1 - i : i, y, 1, 1, i % 4 === 0 ? md(4, 0, 1) : i % 4 === 3 ? md(7, 2, 1) : md(6, 1, 1)); }
  } },
  backstage: { foot: 14, dark: true, draw: (g, w, h, r) => {
    R(g, 0, 0, w, h, md(3, 0, 1)); for (let x = 0; x < w; x++) { const k = x % 22; if (k < 3) R(g, x, 0, 1, h, md(2, 0, 1)); else if (k > 9 && k < 13) shade(g, x, 0, 1, h, md(4, 0, 1), 8); }
    R(g, 0, h - 12, w, 12, md(5, 4, 0)); for (let x = 0; x < w; x += 4) R(g, x, h - 12, 1, 12 - (x / 4 % 2) * 3, md(3, 2, 0)); R(g, 0, h - 13, w, 1, GOLD);
  } },
  street: { foot: 56, scene: 'street', draw: (g, w, h) => { // a wall in the sun behind the street
    R(g, 0, 0, w, h, md(7, 7, 6)); for (let y = 18, k = 0; y < h - 62; y += 12, k++) { shade(g, 0, y, w, 1, md(6, 5, 4), 5); for (let x = (k % 2) * 13; x < w; x += 26) shade(g, x, y, 1, 12, md(6, 5, 4), 5); }
  } },
  streetnight: { foot: 56, scene: 'streetnight', dark: true, draw: (g, w, h) => gradient(g, 0, 0, w, h, [md(1, 0, 1), md(2, 1, 1), md(4, 1, 0), md(5, 2, 0)]) },
  gift: { foot: 10, draw: (g, w, h) => { // wrapping paper round the edge
    R(g, 0, 0, w, h, md(6, 1, 1)); for (let y = 2, k = 0; y < h; y += 9, k++) for (let x = (k % 2) * 8 - 2; x < w; x += 16) stamp(g, FLAKE, x, y, md(7, 5, 5));
    R(g, 9, 9, w - 18, h - 18, md(5, 0, 0)); R(g, 10, 10, w - 20, h - 20, PAPER);
  } },
  tape: { foot: 12, draw: (g, w, h) => { // the card of a cassette, with its lines
    R(g, 0, 0, w, h, md(7, 7, 7)); for (let y = 40; y < h - 18; y += 12) R(g, 0, y, w, 1, md(6, 6, 7)); R(g, 11, 0, 1, h, md(7, 4, 4));
    [md(7, 5, 0), md(7, 2, 1), md(4, 1, 4), md(1, 1, 4)].forEach((c, k) => R(g, 0, h - 12 + 3 * k, w, 3, c));
  } },
  kitchen: { foot: 14, draw: (g, w, h) => { // a checked cloth
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) R(g, x, y, 8, 8, (x / 8) % 2 && (y / 8) % 2 ? md(6, 1, 1) : (x / 8) % 2 || (y / 8) % 2 ? md(7, 5, 5) : WHITE);
    R(g, 10, 17, w - 20, h - 29, md(4, 1, 1)); R(g, 11, 18, w - 22, h - 31, PAPER);
  } },
  machine: { foot: 52, scene: 'machine', draw: (g, w, h) => { // graph paper behind the bench
    R(g, 0, 0, w, h, md(6, 7, 6)); for (let x = 0; x < w; x += 10) R(g, x, 0, 1, h, md(5, 7, 6)); for (let y = 5; y < h; y += 10) R(g, 0, y, w, 1, md(5, 7, 6));
  } },
  museum: { foot: 54, scene: 'museum', draw: (g, w, h) => { // wallpaper
    R(g, 0, 0, w, h, md(6, 6, 7)); for (let x = 0; x < w; x += 20) R(g, x, 0, 10, h, md(7, 7, 7)); for (let x = 5; x < w; x += 20) for (let y = 30; y < h - 30; y += 30) stamp(g, FLAKE, x - 2, y + (x % 40 ? 15 : 0), md(6, 6, 7));
  } },
  concert: { foot: 46, scene: 'concert', draw: (g, w, h) => { // light from above
    gradient(g, 0, 0, w, h, [md(6, 7, 7), md(7, 7, 7), md(6, 6, 7)]);
    for (const [x0, k] of [[w * 0.2, 0.35], [w * 0.8, -0.35]]) for (let y = 15; y < h; y++) { const x = Math.round(x0 + y * k * 0.5), n = 6 + y * 0.13; shade(g, Math.round(x - n), y, Math.round(2 * n), 1, md(7, 7, 5), 5); }
  } },
};
function bubble(g, x, y, n, c) { R(g, x + 1, y, n, 1, c); R(g, x + 1, y + n + 1, n, 1, c); R(g, x, y + 1, 1, n, c); R(g, x + n + 1, y + 1, 1, n, c); }
function seabed(g, w, h, r, sand, lit, weeds) {
  for (let k = 0; k < 9; k++) weed(g, r(w), h - 10, 10 + r(22), weeds[k % weeds.length], r(6));
  drift(g, w, h, h - 12, 2.5, r(6), sand, lit); for (let k = 0; k < 26; k++) R(g, r(w), h - 7 + r(7), 2, 1, lit);
}
export const lookOf = (name) => PAPERS[name] || PAPERS.cream;
export function paper(g, name, w, h, seed, left) { lookOf(name).draw(g, w, h, dice(seed), left); }
const lighter = (c) => { const v = c.match(/\d+/g).map(Number), m = Math.max(...v); return m === 0 ? WHITE : md(...v.map((q) => Math.min(7, Math.round(q / 36.4 * (255 / m) * 0.55 + 3.4)))); };
// The colours of the letters: 'ink', 'grey' and 'acc' (the story's own) are what this paper makes of them.
export function inkOf(c, name, accent) {
  if (c !== 'ink' && c !== 'grey' && c !== 'acc') return c;
  const dark = lookOf(name).dark;
  return c === 'ink' ? (dark ? WHITE : INK) : c === 'grey' ? (dark ? md(5, 5, 6) : GREY) : dark ? lighter(accent) : accent;
}

// ---------- headings ----------
// Every kind: how far its words stand from the left and the right edge, the height of a line, what is above and below.
export const HEADS = {
  rule: { l: 0, r: 0, lh: 17, a: 0, b: 9 }, ribbon: { l: 8, r: 14, lh: 20, a: 1, b: 7 }, snow: { l: 9, r: 9, lh: 18, a: 7, b: 9 }, comic: { l: 8, r: 10, lh: 16, a: 6, b: 10 }, spray: { l: 2, r: 4, lh: 19, a: 2, b: 9 },
  deco: { l: 6, r: 6, lh: 17, a: 5, b: 11 }, bubble: { l: 10, r: 10, lh: 16, a: 6, b: 14 }, wave: { l: 0, r: 0, lh: 17, a: 0, b: 12 }, stars: { l: 0, r: 0, lh: 17, a: 0, b: 12 }, card: { l: 8, r: 8, lh: 16, a: 5, b: 9 },
};
export const headHeight = (kind, n) => { const q = HEADS[kind] || HEADS.rule; return q.a + n * q.lh + q.b; };
const box = (g, x, y, w, h, c) => { R(g, x + 1, y, w - 2, h, c); R(g, x, y + 1, w, h - 2, c); };
export function paintHead(g, kind, x, y, w, lines, accent, look) {
  const q = HEADS[kind] || HEADS.rule, dark = lookOf(look).dark, acc = inkOf('acc', look, accent), ink = inkOf('ink', look, accent), n = lines.length, tw = Math.max(...lines.map((l) => widthOf('h2', l))), h = q.a + n * q.lh;
  const words = (c, under) => lines.forEach((l, k) => { const ty = y + q.a + (k + 1) * q.lh - 4 - (q.lh > 17 ? 1 : 0); if (under) print(g, 'h2', l, x + q.l + 1, ty + 1, under); print(g, 'h2', l, x + q.l, ty, c); });
  const line = () => { for (let i = 0; i < w; i += 4) shade(g, x + i, y + h + 1, Math.min(4, w - i), 4, acc, 16 * (1 - i / w)); };
  if (kind === 'ribbon') {
    lines.forEach((l, k) => { const lw = widthOf('h2', l) + q.l + 6, ly = y + q.a + k * q.lh; for (let j = 0; j < 18; j++) { const cut = Math.abs(j - 8.5) | 0; R(g, x - 6, ly + j, 6 + lw + cut, 1, j < 2 ? darker(accent, 1.25) : j > 15 ? darker(accent, 0.6) : accent); } });
    words(WHITE, darker(accent, 0.4));
  } else if (kind === 'snow') {
    const bw = Math.min(w, tw + q.l + q.r), bh = n * q.lh + 5, r = dice(tw + n), by = y + q.a - 2;
    box(g, x + 1, by + 2, bw, bh, dark ? BLACK : md(4, 4, 6)); box(g, x, by, bw, bh, accent); box(g, x + 1, by + bh - 3, bw - 2, 2, darker(accent, 0.6));
    words(WHITE, darker(accent, 0.4)); snowOn(g, x, by, bw, r);
  } else if (kind === 'comic') {
    const bw = Math.min(w, tw + q.l + q.r), bh = n * q.lh + 7;
    R(g, x + 3, y + 5, bw, bh, BLACK); R(g, x, y + 2, bw, bh, BLACK); R(g, x + 2, y + 4, bw - 4, bh - 4, GOLD); words(BLACK);
  } else if (kind === 'spray') {
    lines.forEach((l, k) => { const ty = y + q.a + (k + 1) * q.lh - 5; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) + Math.abs(j) < 4) print(g, 'h2', l, x + q.l + i, ty + j, BLACK); print(g, 'h2', l, x + q.l + 1, ty + 1, accent); print(g, 'h2', l, x + q.l, ty, GOLD); });
    const r = dice(tw); for (let i = 0; i < Math.min(w, tw + 20); i++) R(g, x + i, y + h + 2 + Math.round(Math.sin(i / 11)), 1, 2 + (i % 7 === 0 ? 1 : 0), accent); for (let k = 0; k < 4; k++) R(g, x + 6 + r(Math.max(8, tw)), y + h + 3, 1, 3 + r(5), accent);
  } else if (kind === 'deco') {
    const bw = tw + q.l + q.r; R(g, x, y + 2, bw, 1, acc); R(g, x + 3, y + 4, bw - 6, 1, acc); words(ink); R(g, x + 3, y + h + 1, bw - 6, 1, acc); R(g, x, y + h + 3, bw, 1, acc);
    for (const cx of [x, x + bw - 1]) for (let j = -2; j <= 2; j++) { const m = 2 - Math.abs(j); for (const cy of [y + 3, y + h + 2]) R(g, cx - m, cy + j, 2 * m + 1, 1, acc); }
  } else if (kind === 'bubble') {
    const bw = Math.min(w, tw + q.l + q.r), bh = n * q.lh + 7, f = (d, c) => { for (let j = 0; j < bh - 2 * d; j++) { const k = Math.min(j, bh - 2 * d - 1 - j), m = k < 6 ? [5, 3, 2, 1, 1, 0][k] : 0; R(g, x + d + m, y + 2 + d + j, bw - 2 * d - 2 * m, 1, c); } };
    f(0, INK); f(1, WHITE); for (let j = 0; j < 7; j++) { R(g, x + 14 + j, y + bh + j, 9 - j, 1, INK); if (j < 6) R(g, x + 15 + j, y + bh + j, Math.max(0, 7 - j), 1, WHITE); } words(accent);
  } else if (kind === 'card') {
    const bw = Math.min(w, tw + q.l + q.r), bh = n * q.lh + 5; R(g, x + 2, y + 4, bw, bh, md(3, 3, 4)); R(g, x, y + 2, bw, bh, md(5, 4, 1)); R(g, x + 1, y + 3, bw - 2, bh - 2, WHITE); words(INK); for (const i of [3, bw - 5]) R(g, x + i, y + 4, 2, 2, md(4, 3, 1));
  } else {
    words(ink);
    if (kind === 'wave') for (let i = 0; i < w; i++) { const t = Math.round(2 * Math.sin(i / 4.5)); if (i < w * 0.7 || i % 2) { R(g, x + i, y + h + 4 + t, 1, 2, acc); if (i < tw) R(g, x + i, y + h + 8 + Math.round(1.4 * Math.sin(i / 4.5 + 1)), 1, 1, acc); } }
    else if (kind === 'stars') for (let i = 0; i + 7 < w; i += 13) stamp(g, STAR, x + i, y + h + 1, (i / 13) % 2 ? acc : dark ? GOLD : md(7, 5, 0));
    else line();
  }
}
// Snow lying along an edge.
export function snowOn(g, x, y, w, r) { let t = 3; for (let i = 1; i < w - 1; i++) { t = Math.max(2, Math.min(6, t + r(3) - 1)); R(g, x + i, y - 3, 1, t, WHITE); R(g, x + i, y - 3 + t, 1, 1, md(5, 6, 7)); R(g, x + i, y - 4, 1, 1, i % 5 ? WHITE : md(5, 6, 7)); } }
export { R, stamp, FLAKE, STAR, fir, drift, tint };
