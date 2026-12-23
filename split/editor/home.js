// The main menu, after the logo: the magazine (an application of its own) or the editor. Drawn on the program's own canvas (gui.js) with the
// magazine's letters (press.js); in the language of the magazine.
import { ui, fill, region, hot, shadowText } from 'engine/gui.js';
import { md, textWidth, fitText, picture } from 'engine/pixel.js';
import { loadPress, widthOf, print, linesOf, shade, gradient } from 'engine/press.js';
import { flag, langBox, langOpen } from 'engine/lang.js';
import { SONGS } from 'engine/songs.js';

const WORDS = {
  en: { mag: 'Magazine', magText: 'The stories behind the music, with the music in them', ed: 'Editor', edText: 'See how the songs are made, and write your own', count: (n, s) => `${n} games · ${s} tunes` },
  ru: { mag: 'Журнал', magText: 'Истории, стоящие за музыкой, и сама музыка прямо в них', ed: 'Редактор', edText: 'Посмотреть, как устроены песни, и написать свою', count: (n, s) => `Игр: ${n} · мелодий: ${s}` },
};
const BLACK = md(0, 0, 0), WHITE = md(7, 7, 7), GOLD = md(7, 6, 1);
const COVERS = ['s1', 'chc', 'sor2', 'ps4', 'gh', 'ecco', 'rs', 'cz'];
let ready = false, at = 0, was = -1;
loadPress().then(() => { ready = true; });
const shots = new Map();
function shot(px) {
  let im = shots.get(px);
  if (!im) { im = new Image(); im.src = `${SONGS}_games/${px}/m/cover.png`; shots.set(px, im); }
  return im.complete && im.naturalWidth ? im : null;
}

export function homeKey(e, api) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.key)) { at = at ? 0 : 1; return true; }
  if (e.key === 'Enter') { if (at) api.editor(); else api.magazine(); return true; }
  if (e.key === ' ' && api.playing) { api.toggle(); return true; }
  return false;
}

export function drawHome(api) {
  const { W, H, g } = ui, w = WORDS[api.lang];
  gradient(g, 0, 0, W, H, [md(0, 0, 3), md(0, 0, 1), BLACK]);
  region(0, 0, W, H, { block: true });
  if (!ready || !api.ready) return;
  const over = ['homeMag', 'homeEd'].findIndex((id) => hot(id)); // the mouse chooses when it comes onto a card, else the keys do
  if (over >= 0 && over !== was) at = over;
  was = over;
  // the name
  const name = 'SEGA PAINT', face = widthOf('mast', name) < W - 20 ? 'mast' : 'h1', nx = (W - widthOf(face, name)) >> 1;
  const cw = Math.min(190, (W - 36) >> 1), ph = Math.round(cw * 0.56), ch = ph + 62, top = Math.max(50, Math.round((H - ch - 40) * 0.36) + 34);
  print(g, face, name, nx + 2, top - 18, BLACK); print(g, face, name, nx, top - 20, GOLD);
  // the two ways in
  const x0 = (W - cw * 2 - 12) >> 1;
  [['homeMag', w.mag, w.magText, api.magazine, magazineView], ['homeEd', w.ed, w.edText, api.editor, editorView]].forEach(([id, title, text, click, view], k) => {
    const x = x0 + k * (cw + 12), y = top, on = at === k;
    fill(x + 3, y + 3, cw, ch, BLACK);
    fill(x, y, cw, ch, on ? GOLD : md(2, 2, 4)); fill(x + 2, y + 2, cw - 4, ch - 4, on ? md(1, 1, 4) : md(0, 0, 2));
    g.save(); g.beginPath(); g.rect(x + 2, y + 2, cw - 4, ph); g.clip(); view(x + 2, y + 2, cw - 4, ph); g.restore();
    if (!on) shade(g, x + 2, y + 2, cw - 4, ph, BLACK, 5);
    fill(x + 2, y + 2 + ph, cw - 4, 1, on ? GOLD : md(2, 2, 4));
    print(g, 'h2', title, x + 10, y + ph + 21, on ? WHITE : md(5, 5, 6));
    linesOf('body', text, () => cw - 20).slice(0, 3).forEach((l, j) => print(g, 'body', l, x + 10, y + ph + 34 + j * 12, on ? md(6, 6, 7) : md(4, 4, 5)));
    region(x, y, cw, ch, { id, cursor: 'pointer', click });
  });
  // the language, how much there is inside, and the song that plays
  const fy = H - 18, fx = (W - 11) >> 1;
  fill(fx - 2, fy - 2, 15, 11, langOpen('homeLang') ? WHITE : GOLD);
  flag(api.lang, fx, fy);
  region(fx - 5, fy - 5, 21, 18, { id: 'homeLang', cursor: 'pointer', click: () => {} });
  langBox('homeLang', fx - 3, fy - 4, api.lang, api.setLang);
  const count = w.count(new Set(api.refs.map((r) => r.game)).size, api.refs.length);
  shadowText(count, W - 8 - textWidth(count), fy + 1, md(3, 3, 5));
  if (api.playing && api.song) {
    const t = fitText(`> ${api.song.title} · ${api.song.game}`, fx - 20);
    shadowText(t, 8, fy + 1, hot('homeSong') ? WHITE : md(4, 4, 6));
    region(6, fy - 3, textWidth(t) + 4, 13, { id: 'homeSong', cursor: 'pointer', click: api.toggle });
  }
}
// Title screens of the games, leaning like magazines on a shelf; a new row of them every few seconds.
function magazineView(x, y, w, h) {
  fill(x, y, w, h, BLACK);
  const t = Math.floor(performance.now() / 4000), n = 2, sw = Math.ceil(w / n), sh = Math.ceil(h / n);
  for (let k = 0; k < n * n; k++) {
    const im = shot(COVERS[(k + (Math.floor((t + k) / 4) * 4)) % COVERS.length]), hh = Math.round(sw * 104 / 150);
    if (im) ui.g.drawImage(im, x + (k % n) * sw, y + Math.floor(k / n) * sh - ((hh - sh) >> 1), sw, hh);
  }
  fill(x + sw, y, 1, h, BLACK); fill(x, y + sh, w, 1, BLACK);
}
// A staff with notes, and Sonic walking along it.
const TUNE = [4, 2, 0, 3, 5, 4, 1, 2, 6, 5, 3, 4, 2, 0, 1, 3];
function editorView(x, y, w, h) {
  fill(x, y, w, h, WHITE);
  const y0 = y + (h >> 1) - 14, ms = performance.now(), sx = Math.floor(ms / 18 % (w + 40)) - 30;
  for (let i = 0; i < 5; i++) fill(x, y0 + i * 8, w, 1, md(5, 5, 6));
  const colors = [md(6, 0, 1), md(0, 2, 6), md(0, 4, 1), md(7, 4, 0)];
  for (let i = 0; i * 14 + 8 < w; i++) {
    const nx = x + 6 + i * 14, ny = y0 + TUNE[i % TUNE.length] * 5, c = colors[(i >> 2) % 4], d = Math.abs(nx - x - sx - 10) < 9 ? 2 : 0;
    fill(nx, ny - d, 7, 6, BLACK); fill(nx + 1, ny + 1 - d, 5, 4, c); fill(nx + 6, ny - 14 - d, 1, 16, BLACK);
  }
  const sonic = picture('sonicWalk', Math.floor(ms / 110) % 4);
  fill(x, y + h - 9, w, 9, md(0, 4, 1)); fill(x, y + h - 9, w, 1, md(1, 6, 1));
  if (sonic) ui.g.drawImage(sonic, x + sx, y + h - 8 - sonic.height);
}
