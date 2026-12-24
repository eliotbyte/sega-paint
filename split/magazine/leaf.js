// The paper that moves: the leaves turning between two spreads, and the corner that comes up under the mouse. Both are worked
// out pixel by pixel in one buffer and put on the screen in one go.
import { newCanvas } from 'engine/pixel.js';
import { dimPixel, dimTable, colourNumbers } from 'engine/press.js';

const PAPER = 0xffdbffff, seen = new WeakMap(); // the back of a sheet nobody printed (ABGR); page -> its pixels
export function pixelsOf(cv) {
  if (!cv) return null;
  let px = seen.get(cv);
  if (!px) seen.set(cv, (px = new Uint32Array(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data.buffer)));
  return px;
}
const numbered = new WeakMap(); // page -> the numbers of its colours
function numbersOf(cv) { if (!cv) return null; let n = numbered.get(cv); if (!n) numbered.set(cv, (n = colourNumbers(pixelsOf(cv)))); return n; }
function buffer(w, h) { const cv = newCanvas(w, h), g = cv.getContext('2d', { willReadFrequently: true }), im = g.createImageData(w, h); return { cv, g, im, w, h, px: new Uint32Array(im.data.buffer) }; }

// ---------- the turning leaves ----------
const RISE = 26; // how much taller a leaf looks when it stands up
let big = null;
// left, right: the pages lying under the leaves; leaves: [{ front, back, t }], t 0..1 from the right side to the left one, the
// one that lies lowest at the right last. The spine is in the middle of the picture; two: whether there is a left side at all.
export function drawLeaves(g, { left, right, leaves, pw, ph, x, y }) {
  const W = 2 * pw, H = ph + RISE + 2, up0 = RISE >> 1;
  if (!big || big.w !== W || big.h !== H) big = buffer(W, H);
  const { px } = big, L = pixelsOf(left), R = pixelsOf(right);
  px.fill(0);
  for (let j = 0; j < ph; j++) { const o = (j + up0) * W; if (L) px.set(L.subarray(j * pw, (j + 1) * pw), o); if (R) px.set(R.subarray(j * pw, (j + 1) * pw), o + pw); }
  const T = dimTable(), nl = numbersOf(left), nr = numbersOf(right);
  const bent = leaves.map(({ front, back, t }) => { // where every column of the leaf stands, seen from above
    const a = t * Math.PI, bend = Math.sin(a) * 1.15, F = numbersOf(front), B = numbersOf(back), at = new Int16Array(W).fill(-1), cols = [];
    let cx = 0, cz = 0, x1 = 0;
    for (let i = 0; i < pw; i++) {
      const q = Math.max(0, Math.min(Math.PI, a + bend * (i / pw - 0.55))), face = q < Math.PI / 2;
      cx += Math.cos(q); cz += Math.sin(q);
      const X = x1 = Math.floor(pw + cx), up = Math.round(cz / pw * RISE), h = ph + up;
      if (X < 0 || X >= W) continue;
      const light = Math.max(0, Math.min(16, Math.round(16 - Math.sin(q) * (face ? 7 : 5) - (i < 14 ? (14 - i) / 3 : 0))));
      at[X] = i; cols[i] = { src: face ? F : B, sx: face ? i : pw - 1 - i, y0: up0 - (up >> 1), y1: up0 - (up >> 1) + h, step: ph / h, light: light << 13 };
    }
    return { at, cols, end: x1, high: cz / pw };
  });
  // the shadow of the leaves on the pages they stand over
  for (const { end, high } of bent) {
    const far = 14 + high * 70, dark = Math.min(8, 3 + high * 7), over = end >= pw, N = over ? nr : nl;
    if (!N) continue;
    const xa = Math.max(0, Math.floor(over ? pw : end - far)), xz = Math.min(W, Math.ceil(over ? end + far : pw)), fall = [];
    for (let X = xa; X < xz; X++) { const d = over ? X - end : end - X; fall[X] = Math.max(0, Math.round(d <= 0 ? 16 - dark : 16 - dark * (1 - d / far) ** 2)) << 13; }
    for (let j = 0; j < ph; j++) { const o = (j + up0) * W, n = j * pw - (over ? pw : 0), b = (j & 3) << 11; for (let X = xa; X < xz; X++) px[o + X] = T[fall[X] | b | ((X & 3) << 9) | N[n + X]]; }
  }
  for (const { at, cols } of bent) { // row by row: along the memory
    let a = W, z = -1, y0 = H, y1 = 0;
    for (let X = 0; X < W; X++) if (at[X] >= 0) { if (X < a) a = X; z = X; const c = cols[at[X]]; y0 = Math.min(y0, c.y0); y1 = Math.max(y1, c.y1); }
    y0 = Math.max(0, y0); y1 = Math.min(H, y1);
    for (let y = y0; y < y1; y++) {
      const o = y * W, b = (y & 3) << 11;
      for (let X = a; X <= z; X++) {
        if (at[X] < 0) continue;
        const c = cols[at[X]];
        if (y < c.y0 || y >= c.y1) continue;
        px[o + X] = T[c.light | b | ((X & 3) << 9) | (c.src ? c.src[(((y - c.y0) * c.step) | 0) * pw + c.sx] : 447)];
      }
    }
  }
  big.g.putImageData(big.im, 0, 0);
  g.drawImage(big.cv, x - pw, y - up0);
}

// ---------- the corner ----------
const BOX = 72;
let small = null;
// The lower outer corner of the page at x, y (its corner's place on the screen) folded over by n pixels; d: 1 the right page, -1 the left.
// page: what lies there, next: the page that shows under it.
export function drawCorner(g, { page, next, pw, ph, x, y, d, n }) {
  if (n < 2) return;
  if (!small) small = buffer(BOX, BOX);
  const { px } = small, P = pixelsOf(page), N = pixelsOf(next);
  // measured from the corner: u inwards, v upwards; the fold is the line u / n + v / (n * 1.35) = 1
  const nx = 1.35 / Math.hypot(1.35, 1), ny = 1 / Math.hypot(1.35, 1), c = n * nx;
  const at = (S, u, v) => { const i = d > 0 ? pw - 1 - u : u; return S && u >= 0 && v >= 0 && u < pw && v < ph ? S[(ph - 1 - v) * pw + i] : 0; };
  for (let v = 0; v < BOX; v++) for (let u = 0; u < BOX; u++) {
    const X = d > 0 ? BOX - 1 - u : u, Y = BOX - 1 - v, s = (u + 0.5) * nx + (v + 0.5) * ny - c; // how far inside the fold
    let q = 0;
    if (s < 0) q = dimPixel(at(N, u, v) || 0xff929292, Math.round(16 - Math.max(0, 9 + s * 0.45)), X, Y); // the page under it, in the shadow of the fold
    else {
      const fu = Math.round(u + 0.5 - 2 * s * nx - 0.5), fv = Math.round(v + 0.5 - 2 * s * ny - 0.5); // the place on the sheet that is now here
      if (fu >= 0 && fv >= 0) {
        const w = s / c, edge = fu === 0 || fv === 0;
        q = edge ? 0xff242424 : dimPixel(PAPER, Math.round(w < 0.3 ? 9 + w * 23 : 16 - (w - 0.3) * 4), X, Y); // the bare back of the sheet, round at the fold; what is printed there would only look like dirt
      } else { // the page itself, with the shadow the flap throws on it
        const far = Math.max(-fu, -fv, 0);
        if (far < 7 && s < c + 5) q = dimPixel(at(P, u, v), Math.round(9 + far), X, Y);
      }
    }
    px[Y * BOX + X] = q;
  }
  small.g.putImageData(small.im, 0, 0);
  g.drawImage(small.cv, d > 0 ? x - BOX : x, y - BOX);
}
