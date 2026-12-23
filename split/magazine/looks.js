// How the pages of an issue look: the paper with a scene along its foot, the headings, snow on the pictures. All of it is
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
function skyline(g, w, h, y, r, c, light) {
  for (let x = -4; x < w;) {
    const bw = 14 + r(22), bh = 14 + r(26), t = y - bh;
    R(g, x, t, bw, h - t, c);
    if (r(3) === 0) { R(g, x + (bw >> 1) - 3, t - 5, 6, 5, c); R(g, x + (bw >> 1), t - 12, 1, 8, c); }
    if (light) for (let j = t + 4; j < h - 4; j += 5) for (let i = x + 3; i < x + bw - 3; i += 4) if (r(5) < 2) R(g, i, j, 2, 2, light);
    x += bw + r(3);
  }
}
const dotted = (g, w, h, c, step, size, x0 = 0, y0 = 0) => { for (let y = y0, k = 0; y < h; y += step, k++) for (let x = x0 + (k % 2) * (step >> 1); x < w; x += step) R(g, x, y, size, size, c); };

// ---------- papers ----------
// foot: how much of the page's bottom the scene takes; dark: white letters
const PAPERS = {
  cream: { draw: (g, w, h) => R(g, 0, 0, w, h, PAPER) },
  snow: { foot: 27, cap: true, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(6, 7, 7), md(7, 7, 7), md(6, 6, 7)]); flakes(g, w, h, r, 40, md(5, 6, 7), 9);
    drift(g, w, h, h - 26, 4, r(6), md(5, 6, 7), md(4, 5, 7));
    for (let k = r(3) + 2; k > 0; k--) fir(g, 10 + r(w - 20), h - 14, 18 + r(9), md(1, 3, 3), md(2, 5, 4), WHITE);
    drift(g, w, h, h - 14, 3, r(6), WHITE, md(5, 6, 7));
  } },
  night: { foot: 28, dark: true, cap: true, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(0, 0, 2), md(0, 0, 3), md(1, 1, 4)]); flakes(g, w, h, r, 46, md(2, 3, 5), 11);
    drift(g, w, h, h - 28, 5, r(6), md(1, 2, 5), md(2, 3, 6));
    for (let k = r(3) + 2; k > 0; k--) fir(g, 10 + r(w - 20), h - 14, 18 + r(9), md(0, 1, 2), md(0, 2, 3), md(5, 6, 7));
    drift(g, w, h, h - 14, 3, r(6), md(6, 7, 7), WHITE);
  } },
  grove: { foot: 26, draw: (g, w, h, r) => { // a floor of green squares seen from a corner, as in the game
    gradient(g, 0, 0, w, h, [md(7, 7, 6), md(6, 7, 5)]);
    const top = h - 24;
    for (let y = top; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.floor((x + 2 * (y - top)) / 24), b = Math.floor((x - 2 * (y - top) + 480) / 24); R(g, x, y, 1, 1, (a + b) % 2 ? md(2, 5, 1) : md(5, 7, 1)); }
    for (let x = 0; x < w; x += 3) { const n = 2 + r(6); R(g, x, top - n, 2, n + 2, md(1, 4, 1)); R(g, x, top - n, 1, n, md(3, 6, 1)); }
    for (let k = 0; k < 5; k++) { const x = r(w), c = [md(7, 2, 4), md(7, 6, 1), WHITE][k % 3]; R(g, x, top - 9, 1, 9, md(1, 4, 1)); R(g, x - 2, top - 11, 5, 3, c); R(g, x - 1, top - 12, 3, 5, c); R(g, x, top - 10, 1, 1, md(7, 4, 0)); }
  } },
  stars: { foot: 14, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(7, 7, 6), md(7, 6, 7), md(6, 5, 7)]);
    for (let k = 0; k < 15; k++) stamp(g, STAR, r(w), 20 + r(h - 40), k % 3 ? md(7, 6, 5) : md(6, 5, 7));
    const x = r(2) ? 30 + r(40) : w - 30 - r(40), q = 34; // a planet looking up
    for (let j = 0; j < 20; j++) { const n = Math.round(Math.sqrt(q * q - (q - j) ** 2)); R(g, x - n, h - 20 + j, 2 * n, 1, j < 3 ? md(7, 5, 6) : j % 7 < 3 ? md(5, 3, 6) : md(6, 4, 7)); }
  } },
  space: { foot: 14, dark: true, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(1, 0, 2), md(1, 0, 3), md(3, 1, 4)]);
    for (let k = 0; k < 90; k++) R(g, r(w), r(h), 1, 1, [md(3, 2, 5), md(4, 3, 6), md(5, 5, 7)][k % 3]);
    for (let k = 0; k < 7; k++) stamp(g, STAR, r(w), 20 + r(h - 40), md(3, 1, 5));
    for (let j = 0; j < 14; j++) R(g, 0, h - 14 + j, w, 1, j % 5 < 2 ? md(4, 2, 5) : md(3, 1, 5));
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
  gotham: { foot: 30, dark: true, cap: true, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(0, 0, 1), md(1, 0, 2), md(2, 1, 4), md(4, 1, 3)]); flakes(g, w, h, r, 40, md(3, 3, 5), 99);
    skyline(g, w, h, h - 8, r, md(1, 0, 2)); skyline(g, w, h, h + 4, r, BLACK, md(7, 5, 1));
  } },
  smog: { foot: 28, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h, [md(7, 7, 7), md(6, 6, 7), md(6, 5, 6)]); flakes(g, w, h, r, 30, md(5, 5, 6), 99);
    skyline(g, w, h, h - 6, r, md(5, 4, 6)); skyline(g, w, h, h + 5, r, md(3, 2, 5), md(7, 6, 3));
  } },
  stage: { foot: 20, draw: (g, w, h, r) => { // a puppet theatre: curtains at the sides, lamps along the edge
    gradient(g, 0, 0, w, h, [md(7, 7, 5), md(7, 7, 6), md(7, 6, 4)]); dotted(g, w, h - 18, md(7, 7, 4), 26, 5, 6, 26);
    for (const s of [0, 1]) for (let i = 0; i < 9; i++) for (let y = 15; y < h - 16; y += 1) { const n = 9 - Math.round(4 * Math.abs(Math.sin(y / 60))); if (i < n) R(g, s ? w - 1 - i : i, y, 1, 1, i % 4 === 0 ? md(4, 0, 1) : i % 4 === 3 ? md(7, 2, 1) : md(6, 1, 1)); }
    R(g, 0, h - 16, w, 16, md(4, 2, 0)); R(g, 0, h - 16, w, 2, md(6, 4, 1)); for (let x = 0; x < w; x += 33) R(g, x, h - 14, 1, 14, md(3, 1, 0));
    for (let x = 14; x < w; x += 34) { R(g, x - 5, h - 9, 11, 9, md(1, 1, 2)); R(g, x - 4, h - 12, 9, 4, GOLD); R(g, x - 2, h - 14, 5, 2, WHITE); }
  } },
  backstage: { foot: 14, dark: true, draw: (g, w, h, r) => {
    R(g, 0, 0, w, h, md(3, 0, 1)); for (let x = 0; x < w; x++) { const k = x % 22; if (k < 3) R(g, x, 0, 1, h, md(2, 0, 1)); else if (k > 9 && k < 13) shade(g, x, 0, 1, h, md(4, 0, 1), 8); }
    R(g, 0, h - 12, w, 12, md(5, 4, 0)); for (let x = 0; x < w; x += 4) R(g, x, h - 12, 1, 12 - (x / 4 % 2) * 3, md(3, 2, 0)); R(g, 0, h - 13, w, 1, GOLD);
  } },
  street: { foot: 24, draw: (g, w, h, r) => { // a road, a dashed line, a kerb; a wall with old posters above
    R(g, 0, 0, w, h, md(7, 7, 6)); for (let y = 18, k = 0; y < h - 30; y += 12, k++) { shade(g, 0, y, w, 1, md(6, 5, 4), 5); for (let x = (k % 2) * 13; x < w; x += 26) shade(g, x, y, 1, 12, md(6, 5, 4), 5); }
    R(g, 0, h - 24, w, 4, md(5, 5, 5)); R(g, 0, h - 21, w, 1, md(3, 3, 3)); R(g, 0, h - 20, w, 20, md(2, 2, 2)); shade(g, 0, h - 20, w, 20, md(1, 1, 1), 4);
    for (let x = r(20) - 10; x < w; x += 34) R(g, x, h - 11, 20, 3, md(7, 6, 0));
    if (r(2)) car(g, 30 + r(w - 110), h - 10, [md(7, 1, 1), md(1, 3, 6), md(7, 5, 0)][r(3)]);
  } },
  streetnight: { foot: 24, dark: true, draw: (g, w, h, r) => {
    gradient(g, 0, 0, w, h - 24, [md(1, 0, 1), md(2, 1, 1), md(4, 1, 0)]); skyline(g, w, h, h - 22, r, md(1, 0, 1), md(5, 3, 0));
    R(g, 0, h - 22, w, 22, md(1, 1, 1)); for (let x = r(20) - 10; x < w; x += 34) R(g, x, h - 11, 20, 3, md(7, 6, 0));
    car(g, 30 + r(w - 110), h - 10, md(6, 1, 1), true);
  } },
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
  machine: { foot: 16, draw: (g, w, h, r) => { // graph paper and a row of dials
    R(g, 0, 0, w, h, md(6, 7, 6)); for (let x = 0; x < w; x += 10) R(g, x, 0, 1, h, md(5, 7, 6)); for (let y = 5; y < h; y += 10) R(g, 0, y, w, 1, md(5, 7, 6));
    R(g, 0, h - 16, w, 16, md(2, 2, 3)); R(g, 0, h - 16, w, 1, md(5, 5, 6));
    for (let x = 12; x < w - 60; x += 24) { R(g, x - 5, h - 13, 11, 11, BLACK); R(g, x - 4, h - 12, 9, 9, md(6, 6, 5)); R(g, x, h - 12 + r(4), 1, 5, md(6, 0, 0)); }
    '1996'.split('').forEach((c, k) => { R(g, w - 52 + k * 11, h - 14, 10, 12, BLACK); print(g, 'bold', c, w - 50 + k * 11, h - 4, md(1, 7, 1)); });
  } },
  museum: { foot: 18, draw: (g, w, h) => { // wallpaper and a skirting board
    R(g, 0, 0, w, h, md(6, 6, 7)); for (let x = 0; x < w; x += 20) R(g, x, 0, 10, h, md(7, 7, 7)); for (let x = 5; x < w; x += 20) for (let y = 30; y < h - 20; y += 30) stamp(g, FLAKE, x - 2, y + (x % 40 ? 15 : 0), md(6, 6, 7));
    R(g, 0, h - 16, w, 16, md(3, 2, 1)); R(g, 0, h - 16, w, 2, md(5, 3, 2)); R(g, 0, h - 5, w, 1, md(2, 1, 0));
  } },
  concert: { foot: 16, draw: (g, w, h, r) => { // light from above, hands along the foot
    gradient(g, 0, 0, w, h, [md(6, 7, 7), md(7, 7, 7), md(6, 6, 7)]);
    for (const [x0, k] of [[w * 0.2, 0.35], [w * 0.8, -0.35]]) for (let y = 15; y < h; y++) { const x = Math.round(x0 + y * k * 0.5), n = 6 + y * 0.13; shade(g, Math.round(x - n), y, Math.round(2 * n), 1, md(7, 7, 5), 5); }
    for (let x = 0; x < w; x += 12) { const t = h - 8 - r(6); R(g, x, t, 12, h, md(1, 1, 3)); R(g, x + 2, t - 3, 8, 4, md(1, 1, 3)); if (r(3) === 0) { R(g, x + 9, t - 12, 3, 12, md(1, 1, 3)); R(g, x + 8, t - 16, 5, 4, md(1, 1, 3)); } }
  } },
};
function bubble(g, x, y, n, c) { R(g, x + 1, y, n, 1, c); R(g, x + 1, y + n + 1, n, 1, c); R(g, x, y + 1, 1, n, c); R(g, x + n + 1, y + 1, 1, n, c); }
function seabed(g, w, h, r, sand, lit, weeds) {
  for (let k = 0; k < 9; k++) weed(g, r(w), h - 10, 10 + r(22), weeds[k % weeds.length], r(6));
  drift(g, w, h, h - 12, 2.5, r(6), sand, lit); for (let k = 0; k < 26; k++) R(g, r(w), h - 7 + r(7), 2, 1, lit);
}
function car(g, x, y, c, night) { // seen from the side, going right
  R(g, x + 12, y - 13, 26, 8, c); R(g, x + 15, y - 11, 9, 6, night ? GOLD : md(5, 7, 7)); R(g, x + 26, y - 11, 9, 6, night ? GOLD : md(5, 7, 7));
  R(g, x, y - 6, 52, 8, c); R(g, x, y - 1, 52, 2, darker(c, 0.6)); R(g, x + 50, y - 5, 3, 2, GOLD); R(g, x - 1, y - 5, 2, 2, md(7, 1, 1));
  for (const q of [9, 38]) { R(g, x + q, y - 2, 7, 7, BLACK); R(g, x + q + 2, y, 3, 3, md(5, 5, 5)); }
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
