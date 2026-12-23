// Printing for the magazine (magazine.js): bitmap letters with small letters and headlines (art/press.json,
// made by tools/magfont.py), line breaking, and shading with Mega Drive colours only: a Bayer pattern instead of mixed ones.
import { newCanvas, LV, lvOf, md, parseColor } from './pixel.js';

let faces = null, loading = null;
export const loadPress = () => (loading ??= fetch(new URL('art/press.json', import.meta.url)).then((r) => r.json()).then((d) => { faces = d.faces; }));
export const capOf = (f) => faces[f].cap;

// ---------- letters ----------
const glyph = (F, ch) => F.g[ch] || F.g[ch.normalize('NFD')[0]] || (ch === ' ' || ch === '\u00a0' ? null : F.g['?']);
export function widthOf(f, s) {
  const F = faces[f];
  let w = 0;
  for (const ch of s) { const q = glyph(F, ch); w += q ? q[3] : F.sp; }
  return w;
}
const inked = new Map(); // face + colour -> letter -> canvas
// `y` is the baseline; `fit`: the line spread to this width between its words, when that leaves no holes.
export function print(g, f, s, x, y, color, fit = 0) {
  const F = faces[f], key = f + color;
  let set = inked.get(key);
  if (!set) inked.set(key, (set = new Map()));
  let gaps = 0, more = 0;
  if (fit) { gaps = s.split(' ').length - 1; more = fit - widthOf(f, s); if (more <= 0 || more > gaps * 8) gaps = more = 0; }
  for (const ch of s) {
    const q = glyph(F, ch);
    if (!q) { x += F.sp; if (gaps) { const add = Math.round(more / gaps--); more -= add; x += add; } continue; }
    let cv = set.get(ch);
    if (!cv) {
      const rows = q[2].split(' '), w = q[0];
      cv = newCanvas(w, rows.length);
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.fillStyle = color;
      rows.forEach((r, j) => { const bits = BigInt('0x' + r); for (let i = 0; i < w; i++) if ((bits >> BigInt(w - 1 - i)) & 1n) c.fillRect(i, j, 1, 1); });
      set.set(ch, cv);
    }
    g.drawImage(cv, x + q[4], y + q[1]);
    x += q[3];
  }
  return x;
}

// ---------- lines ----------
// Where a Russian word may be broken (the usual rules for vowels and consonants; two letters stay on each side).
const V = 'аеёиоуыэюя', C = 'бвгджзклмнпрстфхцчшщ', X = 'йьъ', L = 'а-яё';
const BREAKS = [[`[${X}]`, `[${L}]{2}`], [`[${V}]`, `[${V}][${L}]`], [`[${V}][${C}]`, `[${C}][${V}]`], [`[${C}][${V}]`, `[${C}][${V}]`],
  [`[${V}][${C}]`, `[${C}]{2}[${V}]`], [`[${V}][${C}]{2}`, `[${C}]{2}[${V}]`]].map(([a, b]) => new RegExp(`(${a})(?=${b})`, 'gi'));
function breaksOf(word) {
  const at = new Set();
  for (const m of word.matchAll(/[а-яё]{5,}/gi)) {
    for (const re of BREAKS) for (const b of m[0].matchAll(re)) { const i = b.index + b[0].length; if (i >= 2 && m[0].length - i >= 3) at.add(m.index + i); }
  }
  return at;
}
// Text broken into lines one at a time, for room that changes from line to line: next(max) is the next line, `left` what is
// still to come. Headlines (whole) keep their words in one piece.
export function breaker(f, text, whole = false) {
  const F = faces[f], words = text.split(/ +/).filter(Boolean);
  return {
    get left() { return words.join(' '); },
    get done() { return !words.length; },
    next(max) {
      let line = '', w = 0;
      while (words.length) {
        const word = words[0], lead = line ? F.sp : 0, ww = widthOf(f, word);
        if (w + lead + ww <= max) { line += (line ? ' ' : '') + word; w += lead + ww; words.shift(); continue; }
        const left = max - w - lead;
        let cut = 0, dash = '-';
        if (left > 18 && !whole) {
          for (const i of breaksOf(word)) if (i > cut && widthOf(f, word.slice(0, i) + '-') <= left) cut = i;
          for (const m of word.matchAll(/[-–—/](?=[^\d])/g)) if (m.index + 1 > cut && widthOf(f, word.slice(0, m.index + 1)) <= left) { cut = m.index + 1; dash = ''; }
        }
        if (!cut && !line) { cut = 1; while (cut < word.length - 1 && widthOf(f, word.slice(0, cut + 1)) <= max) cut++; dash = ''; } // longer than a line
        if (cut) { line += (line ? ' ' : '') + word.slice(0, cut) + dash; words[0] = word.slice(cut); }
        break;
      }
      return line;
    },
  };
}
export function linesOf(f, text, room, whole = false) {
  const lines = [], b = breaker(f, text, whole);
  while (!b.done) lines.push(b.next(room(lines.length)));
  return lines;
}

// ---------- shading ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const tones = new Map(); // key -> pattern
// A pattern of size x size pixels, those in the colour where on(x, y) says.
function pattern(g, key, color, size, on) {
  let p = tones.get(key);
  if (!p) {
    // as a plain picture: a pattern from a canvas is copied between memory and graphics card at every fill, 5 ms each
    const cv = window.OffscreenCanvas ? new OffscreenCanvas(size, size) : newCanvas(size, size), c = cv.getContext('2d');
    c.fillStyle = color;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (on(x, y)) c.fillRect(x, y, 1, 1);
    tones.set(key, (p = g.createPattern(cv.transferToImageBitmap?.() || cv, 'repeat')));
  }
  return p;
}
// A pattern with `n` of every 16 pixels in the colour.
export function tone(g, color, n) {
  n = Math.max(0, Math.min(16, Math.round(n)));
  return pattern(g, color + n, color, 4, (x, y) => BAYER[y * 4 + x] < n);
}
// As dark as 6 of 16, for a whole screen. There every other column (and row) of the Bayer pattern has twice the pixels of the
// one beside it, which shows as stripes, on a small scale most of all. This one has three in every eight of each.
export function evenTone(g, color) {
  return pattern(g, color + 'even', color, 8, (x, y) => (x + y) % 2 === 0 && (x + 3 * y) % 8 !== 6);
}
export function shade(g, x, y, w, h, color, n) { if (n > 0) { g.fillStyle = tone(g, color, n); g.fillRect(x, y, w, h); } }
// From the first colour at the top to the last at the bottom, through all of them.
export function gradient(g, x, y, w, h, colors) {
  for (let j = 0; j < h; j++) {
    const v = j / Math.max(1, h - 1) * (colors.length - 1), k = Math.min(colors.length - 2, Math.floor(v));
    g.fillStyle = colors[k]; g.fillRect(x, y + j, w, 1);
    shade(g, x, y + j, w, 1, colors[k + 1], (v - k) * 16);
  }
}
const levels = (css) => parseColor(css).map(lvOf);
export const snapCss = (css) => md(...levels(css));
export const darker = (css, by = 0.5) => md(...levels(css).map((v) => Math.round(v * by)));
// The colour laid thinly on the paper.
export function tint(css, paper) {
  const a = levels(css), p = levels(paper), max = Math.max(...a);
  const out = p.map((v, i) => Math.max(0, v - (a[i] >= max - 1 ? 0 : 1)));
  if (new Set(out).size === 1 && new Set(a).size > 1) return md(...a.map((v) => 7 - (v >= max - 1 ? 0 : v >= max - 3 ? 1 : 2))); // blue on the yellowish paper came out grey
  return md(...out);
}
export { LV };
