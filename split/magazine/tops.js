// The top of a page: the name of its story and the page's number. Every paper (looks.js) has its own: a string of lights over
// the snow, a curtain in the theatre, a road sign in the street. Nothing here may reach below PAGE.top (layout.js).
import { md } from 'engine/pixel.js';
import { widthOf, print, darker } from 'engine/press.js';
import { INK, BLACK, WHITE, GOLD, PAPER, R, stamp, STAR, FLAKE, snowOn, dice, inkOf } from './looks.js';

const RED = md(6, 1, 1), WOOD = md(4, 2, 1), OAK = md(5, 3, 1), BRASS = md(6, 5, 2), LEAF = md(1, 4, 1), GREEN = md(3, 6, 1);
const oval = (g, cx, cy, rx, ry, c) => { g.fillStyle = c; for (let j = -ry; j <= ry; j++) { const n = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2)); g.fillRect(cx - n, cy + j, 2 * n + 1, 1); } };
const plate = (g, x, y, w, h, line, c) => { R(g, x + 1, y, w - 2, h, line); R(g, x, y + 1, w, h - 2, line); R(g, x + 1, y + 1, w - 2, h - 2, c); };
const BAT = ['o......o.o......o', 'oo.....ooo.....oo', 'oooo..ooooo..oooo', '.ooooooooooooooo.', '..ooo.ooooo.ooo..', '...o...ooo...o...', '........o........'];

// c: w the page's width, name and tw its width, no and nw, cx the middle of the number, out 1 when the number is at the right,
// acc the story's colour as this paper prints it, accent the colour itself, r dice, mid(c, y) prints the name in the middle,
// num(c, y) the number
const name = (c) => (c.w - c.tw) >> 1;
function lights(g, c) { // coloured bulbs on a wire, the name on a board under a little snow, the number on a glass ball
  const x0 = name(c) - 8, x1 = x0 + c.tw + 16, sag = (x) => 2 + Math.round(4 * Math.sin(Math.PI * ((x % 38) / 38)));
  for (let x = 0; x < c.w; x++) R(g, x, sag(x), 1, 1, c.dark ? md(2, 4, 3) : md(1, 3, 2));
  for (let x = 6, k = 0; x < c.w; x += 11, k++) { const b = [RED, GOLD, md(1, 4, 7), md(1, 6, 2), md(7, 3, 6)][k % 5], y = sag(x) + 1; R(g, x - 1, y, 2, 1, md(2, 2, 2)); R(g, x - 1, y + 1, 3, 4, b); R(g, x, y + 5, 1, 1, b); R(g, x - 1, y + 2, 1, 1, WHITE); }
  plate(g, x0, 3, x1 - x0, 15, darker(c.accent, 0.4), c.accent); snowOn(g, x0, 3, x1 - x0, c.r); c.mid(WHITE, 14);
  R(g, c.cx, 0, 1, 4, GOLD); R(g, c.cx - 2, 2, 5, 3, GOLD); oval(g, c.cx, 12, (c.nw >> 1) + 5, 8, BLACK); oval(g, c.cx, 12, (c.nw >> 1) + 4, 7, RED); R(g, c.cx - (c.nw >> 1) - 1, 8, 2, 2, md(7, 5, 5)); c.num(WHITE, 16);
}
function starry(g, c) { // a constellation, the number on a planet with a ring
  const line = c.dark ? md(4, 3, 6) : md(5, 4, 6), x0 = name(c) - 8, x1 = x0 + c.tw + 16, n = (c.nw >> 1) + 5;
  for (const [a, z] of [[6, x0], [x1, c.w - 6]]) { let y = 6 + c.r(8); for (let x = a; x < z;) { const t = Math.min(z, x + 14 + c.r(12)), q = 4 + c.r(12); for (let i = x; i < t; i++) if (i % 3) R(g, i, Math.round(y + (q - y) * (i - x) / (t - x)), 1, 1, line); if (x > a) R(g, x - 1, y - 1, 3, 3, GOLD); x = t; y = q; } }
  for (const x of [x0 - 3, x1 - 4]) stamp(g, STAR, x, 7, c.dark ? GOLD : md(7, 5, 0));
  c.mid(c.acc, 14);
  oval(g, c.cx, 11, n, 8, BLACK); oval(g, c.cx, 11, n - 1, 7, md(4, 1, 5)); R(g, c.cx - n + 3, 6, 2 * n - 7, 1, md(5, 3, 6));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) R(g, c.cx + s * (n + i - 1), 11 - Math.round(s * i * 0.6), 1, 2, GOLD);
  c.num(WHITE, 15);
}
function caption(g, c) { // the yellow box of a comic, the number in a burst
  const bw = c.tw + 14, x = c.out ? c.cx - (c.nw >> 1) - 9 - bw : c.cx + (c.nw >> 1) + 9, rx = (c.nw >> 1) + 8;
  R(g, x + 2, 5, bw, 14, BLACK); R(g, x, 3, bw, 14, BLACK); R(g, x + 1, 4, bw - 2, 12, GOLD); print(g, 'bold', c.name, x + 7, 14, BLACK);
  const burst = (d, col) => { for (let j = -11; j <= 11; j++) for (let i = -rx - 3; i <= rx + 3; i++) { const a = Math.atan2(j / 10, i / rx), q = Math.hypot(i / rx, j / 10); if (q <= (0.82 + 0.2 * Math.abs(((a / Math.PI * 7 + 14) % 1) * 2 - 1)) - d) R(g, c.cx + i, 11 + j, 1, 1, col); } };
  burst(-0.04, BLACK); burst(0.08, md(7, 1, 0)); c.num(WHITE, 15);
}
function bats(g, c) { // lines of the thirties and two bats, the number in the light on the clouds
  const x0 = name(c) - 26, x1 = x0 + c.tw + 52;
  for (const [a, z] of [[8, x0 - 4], [x1 + 4, c.w - 8]]) if (z > a) { R(g, a, 9, z - a, 1, c.acc); R(g, a, 12, z - a, 1, c.acc); }
  stamp(g, BAT, x0, 7, c.dark ? md(5, 4, 7) : BLACK); stamp(g, BAT, x1 - 17, 7, c.dark ? md(5, 4, 7) : BLACK); c.mid(c.acc, 14);
  oval(g, c.cx, 11, (c.nw >> 1) + 8, 9, BLACK); oval(g, c.cx, 11, (c.nw >> 1) + 7, 8, GOLD); c.num(BLACK, 15);
}
function curtain(g, c) { // the folds of a curtain with a golden fringe, the number on a ticket
  for (let x = 0; x < c.w; x++) { const k = x % 30, h = 13 + Math.round(5 * Math.sin(Math.PI * (k + 0.5) / 30)), f = k % 6; R(g, x, 0, 1, h, f === 0 ? md(3, 0, 1) : f === 3 ? md(6, 1, 1) : md(5, 0, 1)); R(g, x, h, 1, 2, x % 2 ? GOLD : md(5, 4, 0)); }
  R(g, 0, 0, c.w, 2, GOLD); R(g, 0, 2, c.w, 1, md(4, 2, 0));
  print(g, 'bold', c.name, name(c) + 1, 14, md(2, 0, 0)); c.mid(GOLD, 13);
  const n = c.nw + 14, x = c.cx - (n >> 1); R(g, x + 1, 5, n, 13, md(2, 0, 0)); R(g, x, 4, n, 13, PAPER); for (const s of [x, x + n - 2]) for (let y = 5; y < 17; y += 3) R(g, s, y, 2, 1, md(5, 0, 1)); c.num(INK, 14);
}
function sign(g, c) { // black and yellow tape, a road sign on chains, the number on a licence plate
  for (let x = 0; x < c.w; x++) for (let y = 0; y < 5; y++) R(g, x, y, 1, 1, (x + y) % 12 < 6 ? BLACK : md(7, 6, 0));
  const x = name(c) - 9, bw = c.tw + 18, n = c.nw + 14, q = c.cx - (n >> 1);
  for (const s of [x + 6, x + bw - 7]) R(g, s, 4, 1, 4, md(3, 3, 3));
  plate(g, x, 6, bw, 15, BLACK, WHITE); plate(g, x + 2, 8, bw - 4, 11, WHITE, md(0, 3, 1)); c.mid(WHITE, 17);
  plate(g, q, 6, n, 15, BLACK, md(7, 7, 7)); R(g, q + 1, 7, n - 2, 2, md(1, 2, 6)); for (const s of [q + 2, q + n - 4]) R(g, s, 12, 2, 2, md(4, 4, 4)); c.num(md(1, 1, 4), 18);
}
function ribbon(g, c) { // a ribbon round a present with a bow, the number on its tag
  R(g, 0, 7, c.w, 7, md(5, 4, 0)); R(g, 0, 8, c.w, 5, GOLD); R(g, 0, 9, c.w, 1, md(7, 7, 4));
  const x = name(c) - 10, bw = c.tw + 20;
  for (const [s, d] of [[x, -1], [x + bw - 1, 1]]) for (let i = 0; i < 14; i++) { const n = i > 11 ? 14 - i + 3 : 1 + Math.round(i * 0.5); R(g, s + d * i, 10 - n, 1, 2 * n + 1, md(4, 3, 0)); R(g, s + d * i, 11 - n, 1, 2 * n - 1, i < 4 ? md(6, 4, 0) : GOLD); }
  plate(g, x, 3, bw, 15, darker(c.accent, 0.5), c.accent); c.mid(WHITE, 14);
  const n = c.nw + 16, q = c.cx - (n >> 1); plate(g, q, 3, n, 15, md(4, 3, 1), WHITE); R(g, c.out ? q + 3 : q + n - 5, 9, 2, 2, RED); print(g, 'bold', c.no, c.out ? q + n - 5 - c.nw : q + 5, 14, INK);
}
function cassette(g, c) { // written on the card of a cassette; which side it is; the number in a reel
  R(g, 0, 18, c.w, 1, md(7, 2, 2)); R(g, 0, 20, c.w, 1, md(7, 5, 5)); c.mid(c.acc, 14);
  const x = c.out ? 14 : c.w - 30, n = (c.nw >> 1) + 5; plate(g, x, 3, 15, 13, INK, INK); const s = c.out ? 'B' : 'A'; print(g, 'bold', s, x + ((15 - widthOf('bold', s)) >> 1) + 1, 13, WHITE);
  oval(g, c.cx, 11, n + 3, 10, INK); oval(g, c.cx, 11, n, 7, WHITE); for (const [i, j] of [[-n, -1], [n - 2, -1], [-4, -8], [3, -8], [-4, 6], [3, 6]]) R(g, c.cx + i, 11 + j, 3, 3, INK); c.num(INK, 15);
}
function label(g, c) { // a label on two pegs, the number on a mandarin
  const x = name(c) - 12, bw = c.tw + 24, n = (c.nw >> 1) + 6;
  plate(g, x, 3, bw, 15, md(4, 2, 1), PAPER); R(g, x + 2, 16, bw - 4, 1, md(6, 5, 4)); for (const s of [x + 3, x + bw - 7]) { R(g, s, 0, 4, 9, WOOD); R(g, s + 1, 0, 2, 9, OAK); R(g, s, 5, 4, 1, md(3, 3, 3)); } c.mid(c.accent, 14);
  oval(g, c.cx, 11, n, 8, md(5, 2, 0)); oval(g, c.cx, 11, n - 1, 7, md(7, 4, 0)); R(g, c.cx - n + 4, 6, 3, 1, md(7, 6, 3)); R(g, c.cx, 1, 1, 3, WOOD); R(g, c.cx + 1, 1, 6, 2, LEAF); R(g, c.cx + 3, 3, 3, 1, LEAF); c.num(BLACK, 15);
}
function dials(g, c) { // the panel of a machine: green letters on black, a row of lamps, the number in a window
  const x = name(c) - 8, bw = c.tw + 16, n = c.nw + 12, q = c.cx - (n >> 1), lamp = [md(1, 7, 1), GOLD, md(7, 1, 1), md(2, 3, 2)];
  for (let i = 10; i < c.w - 10; i += 9) if ((i < x - 8 || i > x + bw + 3) && Math.abs(i + 2 - c.cx) > (n >> 1) + 5) { R(g, i, 8, 5, 5, md(2, 2, 3)); R(g, i + 1, 9, 3, 3, lamp[c.r(4)]); }
  for (const [a, b] of [[x, bw], [q, n]]) { plate(g, a - 1, 2, b + 2, 17, md(3, 3, 4), md(5, 5, 6)); plate(g, a + 1, 4, b - 2, 13, BLACK, BLACK); }
  c.mid(md(1, 7, 1), 14); c.num(md(7, 2, 1), 14);
}
function brass(g, c) { // a brass plate on the rail for pictures, the number on a ticket
  R(g, 0, 2, c.w, 4, md(3, 2, 1)); R(g, 0, 2, c.w, 1, md(5, 3, 2));
  const x = name(c) - 10, bw = c.tw + 20, n = c.nw + 12, q = c.cx - (n >> 1);
  for (const s of [x + 8, x + bw - 9]) R(g, s, 5, 1, 3, INK);
  plate(g, x, 7, bw, 14, md(3, 2, 0), BRASS); R(g, x + 1, 8, bw - 2, 1, md(7, 7, 4)); for (const s of [x + 3, x + bw - 5]) R(g, s, 13, 2, 2, md(3, 2, 0)); c.mid(INK, 18);
  R(g, c.cx, 5, 1, 3, INK); plate(g, q, 7, n, 14, md(3, 3, 4), WHITE); c.num(RED, 18);
}
function truss(g, c) { // the lamps over a stage, the name on a screen, the number on a pass
  R(g, 0, 1, c.w, 1, md(3, 3, 4)); R(g, 0, 8, c.w, 1, md(3, 3, 4)); for (let x = 0; x < c.w; x++) R(g, x, 1 + Math.abs((x % 14) - 7), 1, 1, md(4, 4, 5));
  const x = name(c) - 9, bw = c.tw + 18, n = c.nw + 12, q = c.cx - (n >> 1);
  for (let i = 14, k = 0; i < c.w - 8; i += 24, k++) if ((i < x - 8 || i > x + bw + 6) && Math.abs(i - c.cx) > (n >> 1) + 6) { R(g, i - 3, 8, 7, 5, INK); R(g, i - 4, 12, 9, 2, INK); R(g, i - 3, 14, 7, 2, [GOLD, md(7, 3, 5), md(2, 6, 7)][k % 3]); }
  plate(g, x, 2, bw, 16, md(3, 3, 4), INK); c.mid(GOLD, 14);
  R(g, c.cx - 4, 0, 1, 4, RED); R(g, c.cx + 4, 0, 1, 4, RED); plate(g, q, 4, n, 16, INK, WHITE); R(g, q + 1, 5, n - 2, 2, c.accent); c.num(INK, 17);
}
function vines(g, c) { // leaves from above, the name on a plank, the number in a ring
  for (let x = 0; x < c.w; x += 3) { const n = 3 + c.r(6); R(g, x, 0, 3, n, LEAF); R(g, x, 0, 1, n - 1, GREEN); R(g, x + 1, n, 1, 1, LEAF); }
  const x = name(c) - 9, bw = c.tw + 18, n = (c.nw >> 1) + 8;
  plate(g, x, 4, bw, 15, md(2, 1, 0), OAK); for (const y of [8, 14]) R(g, x + 2, y, bw - 4, 1, WOOD); for (const s of [x + 2, x + bw - 4]) R(g, s, 11, 2, 2, md(2, 1, 0));
  print(g, 'bold', c.name, name(c) + 1, 16, md(2, 1, 0)); c.mid(WHITE, 15);
  oval(g, c.cx, 11, n, 10, md(4, 2, 0)); oval(g, c.cx, 11, n - 1, 9, GOLD); oval(g, c.cx, 11, n - 3, 7, md(4, 2, 0)); oval(g, c.cx, 11, n - 4, 6, PAPER); R(g, c.cx - n + 4, 4, 4, 1, WHITE); c.num(INK, 15);
}
function waves(g, c) { // the water's edge, the number in a bubble
  const col = c.dark ? md(2, 5, 7) : md(2, 4, 6), x0 = name(c) - 8, n = (c.nw >> 1) + 7;
  for (let x = 0; x < c.w; x++) { const y = 3 + Math.round(1.6 * Math.sin(x / 5)); R(g, x, 0, 1, y, col); R(g, x, y, 1, 1, WHITE); }
  c.mid(c.acc, 17); oval(g, c.cx, 12, n, 9, col); oval(g, c.cx, 12, n - 1, 8, WHITE); R(g, c.cx - n + 5, 7, 3, 2, md(6, 7, 7)); c.num(INK, 16);
}
function plain(g, c) { // two lines and a coin
  const x0 = name(c) - 8, x1 = x0 + c.tw + 16; for (const [a, z] of [[8, x0], [x1, c.w - 8]]) { R(g, a, 9, z - a, 1, c.acc); R(g, a, 11, z - a, 1, c.acc); }
  c.mid(c.acc, 14); oval(g, c.cx, 11, (c.nw >> 1) + 6, 8, c.accent); c.num(WHITE, 15);
}
const TOPS = { snow: lights, night: lights, grove: vines, stars: starry, space: starry, comic: caption, comicnight: caption, gotham: bats, smog: bats, stage: curtain, backstage: curtain, street: sign, streetnight: sign, gift: ribbon, tape: cassette, kitchen: label, machine: dials, museum: brass, concert: truss, sea: waves, deep: waves };
export const topHeight = (look) => ({ stage: 15, backstage: 15, street: 5, streetnight: 5 })[look] || 0; // what goes across the whole page, down to here, in the fold
export function paintTop(g, look, w, full, no, out, accent, seed, dark) {
  const nw = widthOf('bold', no), room = w - 2 * (nw + 44);
  let t = widthOf('bold', full) > room ? full.split(': ').pop() : full; // too long: what follows the colon, "The Hyperstone Heist"
  if (widthOf('bold', t) > room) { while (t && widthOf('bold', t + '…') > room) t = t.slice(0, -1); t = t.trimEnd() + '…'; }
  const c = { w, name: t, tw: widthOf('bold', t), no, nw, out, accent, dark, acc: inkOf('acc', look, accent), r: dice(seed + 5), cx: out ? w - 12 - (nw >> 1) - 6 : 12 + (nw >> 1) + 6 };
  c.mid = (col, y) => print(g, 'bold', t, (w - c.tw) >> 1, y, col); c.num = (col, y) => print(g, 'bold', no, c.cx - (nw >> 1), y, col);
  (TOPS[look] || plain)(g, c);
}
