// The language of the magazine and the main menu, chosen by its flag; both applications remember it together.
import { ui, fill, frame, region, hot } from './gui.js';
import { md } from './pixel.js';

// One more: its name here, its flag below, its words in WORDS (home.js of the editor, magazine.js, settings.js), its
// article.<lang>.md files.
export const LANGS = { en: 'English', ru: 'Русский' };
const LANG_KEY = 'segapaint:lang';
let now = (() => { try { const l = localStorage.getItem(LANG_KEY); return Object.hasOwn(LANGS, l) ? l : Object.keys(LANGS).find((k) => navigator.language?.startsWith(k)) || 'en'; } catch { return 'en'; } })();
export const getLang = () => now;
export function setLang(lang) {
  now = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* remembered only for now */ }
}
// The other languages: their flags in a column that comes up over the flag of the present one, like the volume.
export const langOpen = (id) => hot(id) || Object.keys(LANGS).some((l) => hot(id + l)) || hot(id + 'Box');
export function langBox(id, x, y, lang, choose) { // y: the top of the button under it
  if (!langOpen(id)) return;
  const T = ui.T, list = Object.keys(LANGS).filter((l) => l !== lang), rh = 13, wd = 17, h = list.length * rh + 4, by = y - h + 1;
  frame(x, by, wd, h, T.edge, 'button', T.face); fill(x + 1, by + 1, wd - 2, h - 2, T.face);
  region(x, by, wd, h, { id: id + 'Box' });
  list.forEach((l, k) => {
    const ry = by + 2 + k * rh;
    if (hot(id + l)) fill(x + 1, ry, wd - 2, rh, T.white);
    flag(l, x + 3, ry + 3);
    region(x, ry, wd, rh, { id: id + l, cursor: 'pointer', tip: LANGS[l], click: () => choose(l) });
  });
}
// A small flag, 11 x 7.
const FLAGS = { ru: ['w', 'w', 'b', 'b', 'b', 'r', 'r'].map((c) => c.repeat(11)), en: ['wbbbwrwbbbw', 'bwwbwrwbwwb', 'wwwwwrwwwww', 'rrrrrrrrrrr', 'wwwwwrwwwww', 'bwwbwrwbwwb', 'wbbbwrwbbbw'] };
const INKS = { w: md(7, 7, 7), b: md(0, 1, 5), r: md(6, 0, 1) };
export function flag(lang, x, y) {
  fill(x - 1, y - 1, 13, 9, md(0, 0, 0));
  FLAGS[lang].forEach((l, j) => [...l].forEach((c, i) => fill(x + i, y + j, 1, 1, INKS[c])));
}
