// The pages of an issue (layout.js) as pictures, and the players printed on them.
import { newCanvas, md } from 'engine/pixel.js';
import { capOf, widthOf, print, shade, gradient, darker, tint } from 'engine/press.js';
import { MAIN, timeW, coverOf } from './layout.js';
import { paintTop, topHeight } from './tops.js';
import { PAPER, INK, GREY, BLACK, WHITE, GOLD, paper, inkOf, lookOf, paintHead, snowOn, dice, R, stamp, FLAKE } from './looks.js';

const FOLD = md(5, 5, 4), printed = new Map(), images = new Map(); // page number -> canvas; address -> image, drawn once it is there
export const forget = (i) => { if (i === undefined) printed.clear(); else printed.delete(i); };
export const isPrinted = (i) => printed.has(i);
export function picture(url) {
  let im = images.get(url);
  if (!im) { im = new Image(); im.onload = () => forget(); im.src = url; images.set(url, im); }
  return im.complete && im.naturalWidth ? im : null;
}
export function paintPage(issue, i, two) {
  const { G } = issue, p = issue.pages[i];
  let cv = printed.get(i);
  if (cv || !p) return cv || null;
  cv = newCanvas(G.pw, G.ph);
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  if (p.cover) { paintCover(g, issue); for (const it of p.items) paintItem(g, it, p, issue); for (const s of p.songs) playerFace(g, s, s.x, s.y, s.accent, null, false); }
  else if (p.back) paintBack(g, issue);
  else if (p.full) { const im = picture(p.full); R(g, 0, 0, G.pw, G.ph, BLACK); if (im) g.drawImage(im, 0, 0); }
  else {
    const left = i % 2 === 1, accent = p.q?.accent || MAIN;
    paper(g, p.look, G.pw, G.ph, i * 7 + issue.set.no, left);
    if (!p.opens && !p.bare) paintTop(g, p.look, G.pw, p.q?.look.short || p.name || '', String(i + 1), !two || !left, accent, i, lookOf(p.look).dark);
    for (const it of p.items) paintItem(g, it, p, issue);
    for (const d of p.doors || []) paintDoor(g, d, issue);
    for (const s of p.sheet || []) { const im = picture(issue.art('st-' + s.n)); if (im) g.drawImage(im, s.x, s.y); }
    for (const s of p.songs) playerFace(g, s, s.x, s.y, accent, null, false);
  }
  for (const s of issue.stuck || []) if (s.p === p.key) { const im = picture(issue.art('st-' + s.n)); if (im) g.drawImage(im, s.x - (im.naturalWidth >> 1), s.y - (im.naturalHeight >> 1)); }
  if (two && !p.cover) { // the fold: the strip at the top gets its own dark, or it would be lighter than the strip
    const spine = i % 2 ? G.pw : 0, dark = p.full || p.back || lookOf(p.look).dark ? BLACK : FOLD, st = stripOf(p);
    for (let d = 0; d < 8; d++) { const x = spine ? G.pw - 1 - d : d, k = 9 - d * 1.1; if (st.h) shade(g, x, 0, 1, st.h, st.dark, k); shade(g, x, st.h, 1, G.ph - st.h, dark, k); }
  }
  printed.set(i, cv);
  if (printed.size > 14) printed.delete(printed.keys().next().value);
  return cv;
}
// The coloured strip at the top of a page: how high it is, and its colour in the fold.
export const stripOf = (p) => (p.full || p.back || p.bare || p.cover ? { h: 0, dark: BLACK } : p.opens ? { h: p.items.find((it) => it[0] === 'band')?.[4] || 0, dark: darker(p.q?.accent || MAIN, 0.3) } : { h: topHeight(p.look), dark: BLACK });
export const foldOf = (p) => (p.full || p.back || lookOf(p.look).dark ? BLACK : FOLD);

function paintItem(g, it, p, issue) {
  const [k, a, b, c, d, e, f] = it, look = lookOf(p.look), accent = p.q?.accent || MAIN;
  if (k === 't') print(g, a, b, c, d, inkOf(e, p.look, accent), f);
  else if (k === 'r') R(g, a, b, c, d, inkOf(e, p.look, accent));
  else if (k === 'head') paintHead(g, a, b, c, d, e, f, p.look);
  else if (k === 'st') { const im = picture(a); if (im) g.drawImage(im, b, c, d, e); }
  else if (k === 'band') { gradient(g, a, b, c, d, [darker(e, 1), darker(e, 0.6)]); R(g, a, b + d - 1, c, 1, BLACK); }
  else if (k === 'tag') { R(g, a + 1, b + 1, c, d, darker(e, 0.4)); R(g, a, b, c, d, e); for (const x of [a + 3, a + c - 5]) R(g, x, b + 6, 2, 2, WHITE); }
  else if (k === 'pic') { // a screenshot in a black frame with round corners; in a comic the corners are square
    const r = look.square ? 0 : 5, im = picture(a);
    g.fillStyle = look.dark ? md(5, 5, 6) : BLACK; soft(g, b - 2, c - 2, d + 4, e + 4, r);
    if (look.dark) { g.fillStyle = BLACK; soft(g, b - 1, c - 1, d + 2, e + 2, r); }
    if (look.square) { R(g, b - 1, c - 1, d + 2, e + 2, WHITE); }
    if (im) { g.save(); g.beginPath(); for (let j = 0; j < e; j++) { const n = r ? inset(j, e, 4) : 0; g.rect(b + n, c + j, d - 2 * n, 1); } g.clip(); g.drawImage(im, b, c, d, e); g.restore(); }
    if (look.cap) snowOn(g, b - 1, c - 2, d + 2, dice(b * 31 + c));
  } else if (k === 'boxed') { // a game's box, standing: its side and its shadow
    for (let j = 0; j < 5; j++) R(g, b + d + j, c + 1 + j, 1, e - 1, j === 4 ? BLACK : md(1, 1, 2));
    shade(g, b + 4, c + e, d + 4, 5, look.dark ? BLACK : md(3, 3, 4), 9); R(g, b - 1, c - 1, d + 2, e + 2, BLACK);
    const im = picture(a); if (im) g.drawImage(im, b, c, d, e);
    if (look.cap) snowOn(g, b - 1, c - 1, d + 6, dice(c + 5));
  } else if (k === 'box') { // facts and songs: a card in the story's colour, very pale, with its shadow
    g.fillStyle = look.dark ? BLACK : md(5, 5, 5); soft(g, a + 2, b + 2, c, d, 3);
    g.fillStyle = darker(e, 0.8); soft(g, a, b, c, d, 3);
    g.fillStyle = tint(e, PAPER); soft(g, a + 1, b + 1, c - 2, d - 2, 2);
  } else if (k === 'plate') { // a stone plate with a fact on it
    R(g, a, b, c, d, md(3, 3, 4)); R(g, a, b, c - 1, d - 1, WHITE); R(g, a + 1, b + 1, c - 2, d - 2, md(5, 5, 6)); shade(g, a + 1, b + 1, c - 2, d - 2, md(6, 6, 6), 5);
  } else if (k === 'no') { const no = String((issue.startOf.get(a) ?? 0) + 1); print(g, 'h2', no, b - widthOf('h2', no), c, inkOf('acc', p.look, a.accent || MAIN)); } // b: its right edge
}
const inset = (j, h, r) => { const k = Math.min(j, h - 1 - j); return k >= r ? 0 : Math.round(r - Math.sqrt(r * r - (r - k - 0.5) ** 2)); }; // how far a round corner cuts row j
export const soft = (g, x, y, w, h, r) => { for (let j = 0; j < Math.min(r, h); j++) { const n = inset(j, h, r); g.fillRect(x + n, y + j, w - 2 * n, 1); g.fillRect(x + n, y + h - 1 - j, w - 2 * n, 1); } g.fillRect(x, y + r, w, h - 2 * r); };
export const outlined = (g, f, s, x, y, c, line = BLACK) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 2; j++) if (i || j) print(g, f, s, x + i, y + j, line); print(g, f, s, x, y, c); };

// The cover: the issue's own picture with its lines (issue.json, "cover"); without one, its name and its games.
function paintCover(g, issue) {
  const { G, set, lang } = issue, own = set.own.cover;
  if (!own) {
    const c = set.def?.color || '#24498f';
    gradient(g, 0, 0, G.pw, G.ph, [md(0, 0, 2), darker(c, 1), darker(c, 0.5), BLACK]);
    const n = 'SEGA PAINT', f = widthOf('mast', n) <= G.pw - 8 ? 'mast' : 'h1'; outlined(g, f, n, (G.pw - widthOf(f, n)) >> 1, 14 + capOf(f), GOLD);
    print(g, 'h1', `${issue.pages[0].name} · ${set.def?.title?.[lang] || ''}`, G.pad, 90, WHITE);
    issue.stories.filter((q) => q.prefix).slice(0, 6).forEach((q, k) => { const im = coverOf(q.art) && picture(coverOf(q.art)); if (im) g.drawImage(im, G.pad + (k % 2) * 136, 104 + (k / 2 | 0) * 94, 124, 86); });
    return;
  }
  const im = picture(issue.art('cover'));
  R(g, 0, 0, G.pw, G.ph, md(0, 0, 3)); if (im) g.drawImage(im, 0, 0);
  for (const l of own.lines) (l.text[lang] || l.text.en).forEach((t, k) => {
    const f = l.face || 'bold', w = widthOf(f, t), x = l.align === 'right' ? l.x - w : l.align === 'mid' ? l.x - (w >> 1) : l.x, y = l.y + k * (l.step || 12);
    if (l.plain) print(g, f, t, x, y, l.color ? md(...l.color) : INK); else outlined(g, f, t, x, y, l.color ? md(...l.color) : WHITE);
  });
}
const DOORS = [md(6, 1, 1), md(1, 4, 2), md(1, 2, 5), md(7, 5, 0), md(4, 1, 4), md(0, 4, 5)];
function paintDoor(g, { no, x, y, w, h, st }, issue) {
  const c = DOORS[(no * 5) % 6];
  R(g, x - 1, y - 1, w + 2, h + 2, BLACK);
  if (issue.open?.has(no)) { // a lit room behind it, the door at its left
    gradient(g, x, y, w, h, [md(7, 6, 3), md(7, 5, 2)]); R(g, x, y + h - 6, w, 6, md(5, 3, 1));
    const im = picture(issue.art('st-' + st));
    if (im) { const iw = im.naturalWidth, ih = im.naturalHeight, sw = Math.min(iw, w - 8), sh = Math.min(ih, h - 3); g.drawImage(im, (iw - sw) >> 1, 0, sw, sh, x + 6 + ((w - 6 - sw) >> 1), y + h - 1 - sh, sw, sh); }
    for (let i = 0; i < 6; i++) R(g, x + i, y + (i >> 1), 1, h - i, darker(c, i ? 0.7 : 0.4));
    return;
  }
  R(g, x, y, w, h, c); R(g, x, y, w, 2, darker(c, 1.3)); R(g, x, y, 2, h, darker(c, 1.3)); R(g, x, y + h - 2, w, 2, darker(c, 0.6)); R(g, x + w - 2, y, 2, h, darker(c, 0.6));
  for (const i of [0, 1]) { const px = x + 7 + i * 26; R(g, px, y + 6, 22, h - 13, darker(c, 0.7)); R(g, px + 1, y + 7, 21, h - 14, darker(c, 0.9)); }
  const n = String(no); outlined(g, 'h2', n, x + ((w - widthOf('h2', n)) >> 1), y + 31, WHITE);
  R(g, x + w - 7, y + 24, 4, 4, BLACK); R(g, x + w - 7, y + 24, 3, 3, GOLD);
  if (no % 3 === 0) { R(g, x + 25, y + 38, 12, 4, md(1, 4, 1)); R(g, x + 28, y + 37, 6, 6, md(2, 5, 2)); R(g, x + 30, y + 39, 2, 2, md(7, 1, 1)); } // a little wreath
  if (no % 2) snowOn(g, x, y, w, dice(no));
}
function paintBack(g, issue) { // the last page: wrapping paper, a label, a bar code
  const { G, lang, set } = issue, r = dice(31);
  R(g, 0, 0, G.pw, G.ph, md(6, 1, 1));
  for (let y = 6, k = 0; y < G.ph; y += 22, k++) for (let x = (k % 2) * 16 - 6; x < G.pw; x += 32) stamp(g, FLAKE.flatMap((q) => { const l = [...q].map((c) => c + c).join(''); return [l, l]; }), x, y, md(7, 3, 3));
  R(g, 128, 0, 44, G.ph, md(7, 6, 1)); R(g, 126, 0, 2, G.ph, md(5, 4, 0)); R(g, 172, 0, 2, G.ph, md(5, 4, 0)); R(g, 0, 128, G.pw, 44, md(7, 6, 1)); R(g, 0, 126, G.pw, 2, md(5, 4, 0)); R(g, 0, 172, G.pw, 2, md(5, 4, 0));
  const lit = md(7, 7, 3), gold = md(7, 6, 1), deep = md(5, 4, 0), dim = md(7, 5, 0); // the bow: two tails, two loops, a knot
  for (const s of [-1, 1]) {
    for (let k = 0; k < 62; k++) { const cx = 150 + s * Math.round(k * 0.62 + 3 * Math.sin(k / 9)), n = 8 + (k >> 3), cut = k > 50 ? (k - 50) : 0; for (let i = -n - 1; i <= n + 1; i++) { if (cut && Math.abs(i) < cut) continue; R(g, cx + i, 152 + k, 1, 1, Math.abs(i) > n || (cut && Math.abs(i) < cut + 2) ? deep : i * s < -n / 2 ? dim : gold); } }
    const a = -0.42 * s, ca = Math.cos(a), sa = Math.sin(a), ox = 150 + s * 36, oy = 136;
    for (let y = -34; y <= 34; y++) for (let x = -44; x <= 44; x++) {
      const u = (x * ca + y * sa) / 38, v = (-x * sa + y * ca) / (12 + 9 * (0.5 + s * (x * ca + y * sa) / 76)), q = u * u + v * v; if (q > 1) continue; // a loop, wider away from the knot
      const hole = ((u - s * 0.12) / 0.62) ** 2 + (v / 0.5) ** 2;
      R(g, ox + x, oy + y, 1, 1, q > 0.9 ? deep : hole < 0.85 ? md(4, 3, 0) : hole < 1.05 ? deep : v < -0.45 ? lit : v > 0.6 ? dim : gold);
    }
  }
  for (let j = 0; j < 28; j++) { const n = 13 - (Math.abs(j - 14) >> 2); R(g, 150 - n, 136 + j, 2 * n, 1, j === 0 || j === 27 ? deep : j < 7 ? lit : j > 21 ? dim : gold); R(g, 150 - n - 1, 136 + j, 1, 1, deep); R(g, 150 + n, 136 + j, 1, 1, deep); }
  const lines = set.words.backText, x = 40, y = 246, w = 220, h = 106;
  R(g, x + 3, y + 3, w, h, md(3, 0, 0)); R(g, x, y, w, h, PAPER); R(g, x + 3, y + 3, w - 6, h - 6, md(6, 1, 1)); R(g, x + 4, y + 4, w - 8, h - 8, PAPER);
  lines.forEach((l, k) => print(g, 'body', l, x + ((w - widthOf('body', l)) >> 1), y + 20 + k * 14, INK));
  let bx = x + 58; while (bx < x + w - 58) { const n = 1 + r(3); R(g, bx, y + 60, n, 26, BLACK); bx += n + 1 + r(3); }
  const no = `4 1996 1225 ${set.no}`; print(g, 'body', no, x + ((w - widthOf('body', no)) >> 1), y + 97, INK);
}

// ---------- players ----------
export const PLAY = ['o....', 'ooo..', 'ooooo', 'ooo..', 'o....'], PAUSE = ['oo.oo', 'oo.oo', 'oo.oo', 'oo.oo', 'oo.oo'];
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const clip = (f, t, max) => { if (widthOf(f, t) <= max) return t; while (t && widthOf(f, t + '…') > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };
// A song beside the text: alone ('one'; 'line' with what its name means on the same line), or a line of a list ('row', 'two' lines
// with what the name means, 'long' with it at the right). It is printed on the page; the one that plays or is under the mouse is drawn over it every frame.
export function playerFace(g, { r, w: wd, h, look, tr, hide, label }, x, y, accent, st, over, seek = null) {
  const single = look === 'one' || look === 'line', pale = tint(accent, PAPER), dark = darker(accent, 0.8), playing = st?.playing, by = y + (single ? (h - 13) >> 1 : 1), rows = playing ? PAUSE : PLAY, names = hide || label ? [hide || label] : r.names || [r.title], title = names[0], fit = (max) => names.find((n) => widthOf('bold', n) <= max) || clip('bold', names.at(-1), max);
  if (st || over) { g.fillStyle = st ? WHITE : pale; if (single) g.fillRect(x + 2, y + 2, wd - 4, h - 4); else g.fillRect(x, y, wd - 1, h); }
  g.fillStyle = over ? accent : dark; soft(g, x + 3, by, 12, 11, 2);
  g.fillStyle = WHITE; rows.forEach((l, j) => [...l].forEach((c, i) => { if (c === 'o') g.fillRect(x + 7 + i, by + 3 + j, 1, 1); }));
  const tx = x + 19, room = wd - 23, time = st ? mmss(Math.min(st.pos, st.len)) : '', tw = time ? widthOf('body', time) + 5 : 0, keep = Math.max(tw, timeW()), ty = y + (single ? 12 : 10);
  let name = room - tw;
  if ((look === 'long' || look === 'line') && tr) { // the time has its place at the right whether it is there or not: nothing moves when the song starts
    const wide = room - keep, m = clip('body', tr, wide - Math.min(widthOf('bold', names.at(-1)), wide * 0.6) - 8), mw = widthOf('body', m);
    name = wide - mw - 8; print(g, 'body', m, tx + wide - mw, ty, GREY);
  }
  print(g, 'bold', fit(name), tx, ty, over || st ? accent : INK);
  if (time) print(g, 'body', time, tx + room - tw + 5, ty, INK);
  if (tr && (look === 'one' || look === 'two')) print(g, 'body', clip('body', tr, room), tx, ty + 10, GREY);
  if (st?.len) { const ly = y + h - (single ? 4 : 1), k = Math.round(room * Math.min(1, seek ?? st.pos / st.len)); g.fillStyle = md(5, 5, 5); g.fillRect(tx, ly, room, 1); g.fillStyle = accent; g.fillRect(tx, ly, k, 1); g.fillRect(tx + Math.min(room - 2, k), ly - 1, 2, single ? 3 : 2); }
}
