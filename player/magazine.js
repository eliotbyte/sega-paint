// The magazine: every game's article (article.js) in one issue, drawn on the program's own canvas with its pixels, colours
// and buttons (gui.js, press.js), at the editor's scale. A cover, the contents, the games' stories, then the stories of the
// people who wrote the music. Text runs down the left, the pictures stand at its right, the songs of a section in one block
// under its picture or under its text; they play in the stories' order. A click on the right page (or right of it) turns on, on the left page back.
import { ui, fill, frame, round, region, hot, strip, stripW, shadowText, SMALL } from './gui.js';
import { newCanvas, md, textWidth, fitText, drawText } from './pixel.js';
import { loadArticle, loadPeople } from './article.js';
import { loadPress, capOf, widthOf, print, breaker, linesOf, shade, evenTone, gradient, snapCss, darker, tint } from './press.js';

const WORDS = {
  en: { issue: 'In this issue', people: 'The people behind it', close: 'To the main menu · Esc', prev: 'Previous song', next: 'Next song', play: 'Play / pause · Space', home: 'Contents · Home',
    load: 'PRINTING...', seek: 'Click to move in the song', listen: 'Listen', page: 'page', sub: 'The stories behind the music', how: 'How to read', vol: 'Volume', on: 'Click to turn the sound off', off: 'Click to turn the sound on', tunes: (n) => `${n} tunes here`,
    help: 'Click the right page to turn on, the left one to go back; the wheel and the arrows do it too. Press a song beside the text, and the story has its music.', count: (g, s) => `${g} games, ${s} tunes` },
  ru: { issue: 'В этом номере', people: 'Кто всё это сочинил', close: 'В главное меню · Esc', prev: 'Предыдущая песня', next: 'Следующая песня', play: 'Играть / пауза · Space', home: 'Содержание · Home',
    load: 'ПЕЧАТАЕТСЯ...', seek: 'Нажмите, чтобы перейти в другое место песни', listen: 'Послушать', page: 'стр.', sub: 'Истории, стоящие за музыкой', how: 'Как это читать', vol: 'Громкость', on: 'Нажмите, чтобы выключить звук', off: 'Нажмите, чтобы включить звук', tunes: (n) => `Мелодий здесь: ${n}`,
    help: 'Щёлкните по правой странице, чтобы листать дальше, по левой, чтобы вернуться; колёсико и стрелки делают то же. Нажмите на песню рядом с текстом, и у истории будет музыка.', count: (g, s) => `Игр: ${g}, мелодий: ${s}` },
};
const PAPER = md(7, 7, 6), INK = md(0, 0, 1), GREY = md(2, 2, 3), FOLD = md(5, 5, 4), BLACK = md(0, 0, 0), WHITE = md(7, 7, 7);
const MAIN = md(1, 2, 5); // the contents' own colour: a story has its game's
const LH = 12, PW = 124, PH = 86, MW = 150, MH = 104, BAR = 14, NO = 34; // a line of text, a small picture and a middle one, the bar below, the page numbers in the contents
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let mag = null;
export const magazineOpen = () => !!mag;

// api: refs() all songs [{dir, title, game}], state() {dir, playing, pos, len} (seconds), play(dir), open(dir) goes on
// playing if a song plays, toggle(), seek(0..1), rustle() the sound of a page, prefix(dir), lang(), setLang(l), busy() a dialog
// is open, volume() {v: 0..1, silent}, setVolume(v), mute(), closed() after the magazine is closed
export function openMagazine(api) {
  if (mag) return;
  mag = { api, at: 0, dir: null, lang: null, issue: null, pages: new Map(), flip: null, seek: null };
  window.addEventListener('keydown', onKey, true);
}
export function closeMagazine() {
  if (!mag) return;
  window.removeEventListener('keydown', onKey, true);
  const { api } = mag;
  mag = null;
  api.closed?.();
}
function onKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || mag.api.busy()) return;
  const act = { Escape: closeMagazine, ' ': () => { if (!e.repeat) mag.api.toggle(); }, ArrowRight: () => turn(1), PageDown: () => turn(1), ArrowLeft: () => turn(-1), PageUp: () => turn(-1),
    Home: () => go(mag.issue ? 1 : 0), End: () => go(1e9) }[e.key];
  if (act) { e.preventDefault(); act(); }
  e.stopImmediatePropagation();
}

// ---------- the issue: everything laid out on pages ----------
function shape() {
  const { W, H } = ui, two = W >= 480 && W > H * 0.9;
  const pw = Math.min(360, two ? (W - 12) >> 1 : W - 8), ph = Math.max(240, Math.min(H - BAR - 10, Math.round(pw * 1.5)));
  const pad = pw >= 330 ? 18 : 12, gap = 12, inner = pw - 2 * pad, cols = inner >= 250 ? 2 : 1;
  return { two, pw, ph, pad, gap, inner, cols, cw: Math.floor((inner - gap * (cols - 1)) / cols), top: 24, bottom: ph - 10 };
}
// The articles read before the magazine is opened, so that it opens at once.
export const preloadMagazine = (api) => load(api.lang(), api).catch(() => {});
const json = (url) => fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
let sizes = {}, names = {}; // which pictures there are in the middle size; the songs' names in Russian
async function load(lang, api = mag.api) {
  const games = [];
  for (const r of api.refs()) {
    let q = games.find((x) => x.name === r.game);
    if (!q) games.push(q = { name: r.game, prefix: api.prefix(r.dir), songs: [] });
    q.songs.push(r);
  }
  const [, pics, ru, people, ...arts] = await Promise.all([loadPress(), json('songs/_games/pictures.json'), json('songs/names.ru.json'), loadPeople(lang),
    ...games.map(async (q) => await loadArticle(q.prefix, lang) || loadArticle(q.prefix, 'en'))]);
  sizes = Object.fromEntries(Object.entries(pics).map(([k, v]) => [`songs/_games/${k}/`, new Set(v)]));
  names = ru;
  games.forEach((q, i) => { q.art = arts[i]; });
  games.push(...people.map((art) => ({ name: art.name, person: true, songs: api.refs(), art })));
  for (const q of games) if (q.art) q.accent = snapCss(q.art.accent);
  return games;
}
function layout(games, lang) {
  const G = shape(), w = WORDS[lang], pages = [], pageOf = new Map(), startOf = new Map(), at = new Map(); // section -> page, game -> page, song -> page
  const page = (o = {}) => { const p = { items: [], songs: [], links: [], ...o }; pages.push(p); return p; };
  const cover = page({ cover: true }), told = games.filter((q) => q.art);
  // the contents take as many pages as they need, but which page a story is on is known only after them
  const list = [...told.filter((q) => q.person), ...told.filter((q) => !q.person)].map((q) => ({ q, lines: linesOf('body', q.art.title, () => G.cw - NO, true), names: linesOf('bold', q.name, () => G.cw - NO, true) }));
  const contents = () => {
    let p = page({ name: w.issue }), col = 0, y = G.top;
    const first = p, x = () => G.pad + col * (G.cw + G.gap);
    let top = y;
    const room = (h) => {
      if (y + h <= G.bottom) return;
      if (++col < G.cols) y = p === first ? top : G.top; else { p = page({ name: w.issue }); col = 0; y = G.top; }
    };
    const head = (t) => { for (const l of linesOf('h2', t, () => G.cw, true)) { p.items.push(['t', 'h2', l, x(), y + 14, MAIN]); y += 19; } y += 6; };
    const people = list.filter((e) => e.q.person).length;
    list.forEach((e, k) => {
      if (k === 0 && people) head(w.people);
      if (k === people) { room(60); if (y > top + 30) y += 6; head(w.issue); }
      const n = e.names.length, h = n * LH + e.lines.length * LH + 7;
      room(h);
      p.links.push({ q: e.q, x: x() - 2, y: y - 2, w: G.cw + 4, h: h - 1 });
      p.items.push(['no', e.q, x(), y + 12, NO - 5]);
      e.names.forEach((l, i) => p.items.push(['t', 'bold', l, x() + NO, y + 8 + i * LH, INK]));
      e.lines.forEach((l, i) => p.items.push(['t', 'body', l, x() + NO, y + 8 + (n + i) * LH, GREY]));
      y += h;
    });
    const help = linesOf('body', w.help, () => G.cw - 14), h = 20 + help.length * LH + 6;
    room(h + 6);
    y += 6;
    p.items.push(['box', x(), y, G.cw, h, MAIN], ['t', 'bold', w.how, x() + 7, y + 13, MAIN]);
    help.forEach((l, k) => p.items.push(['t', 'body', l, x() + 7, y + 25 + k * LH, INK]));
    y += h + 10;
    // the room left: some of the games
    for (let k = 3; k < told.length; k += 4) {
      const q = told[k], src = coverOf(q.art), ph = Math.round(G.cw / 1.44);
      if (!src) continue;
      if (y + ph + 4 > G.bottom) { if (++col >= G.cols) break; y = G.top; if (y + ph + 4 > G.bottom) break; }
      p.items.push(['pic', src, x() + ((G.cw - PW) >> 1), y + 2, PW, PH]);
      p.links.push({ q, x: x() + ((G.cw - PW) >> 1) - 2, y, w: PW + 4, h: PH + 3 });
      y += PH + 12;
    }
  };
  contents();
  for (const q of told) story(q, G, page, pages, pageOf, startOf, at, lang);
  const order = told.filter((q) => !q.person).flatMap((q) => q.art.sections.flatMap((s) => s.songs.map((d) => q.songs.find((r) => r.dir === d)).filter(Boolean)));
  return { G, lang, games: told, all: games.filter((q) => !q.person), pages, pageOf, startOf, at, order, cover };
}
const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Where a picture is: size 'm' the middle one, if there is one. An article about a person names those of games: 'sor1/sor1-round-1.png'.
const urlOf = (art, src, m) => {
  const k = src.lastIndexOf('/') + 1, dir = art.base + src.slice(0, k), name = src.slice(k).replace(/\.png$/, '');
  return !m ? `${dir}${name}.png` : sizes[dir]?.has(name) ? `${dir}m/${name}.png` : null;
};
const coverName = (art) => (/cover$/.test(art.cover || '') ? art.cover : 'cover');
const coverOf = (art) => urlOf(art, coverName(art), true) || (art.cover ? urlOf(art, art.cover) : null);
// In Russian a song's name is followed by what it means, the first time the story mentions it.
function meanings(art, songs, lang) {
  const say = (t) => t;
  if (lang !== 'ru') return say;
  // a name as the text may have it: whole, without what is in brackets, without 'Zone' and the act
  const left = new Map();
  for (const r of songs) {
    const m = names[r.dir];
    if (!m || m === r.title) continue;
    for (const [n, v] of [[r.title, m], [r.title.replace(/ \(.*\)$/, ''), m.replace(/ \(.*\)$/, '')], [r.title.replace(/ Zone.*$/, ''), m.replace(/, акт \d$/, '')], [r.title.replace(/ Act \d$/, ''), m.replace(/, акт \d$/, '')]]) if (n.length > 2 && !left.has(n)) left.set(n, v);
  }
  const list = [...left].sort((a, b) => b[0].length - a[0].length), said = new Set();
  return (t, dry) => { // dry: only to measure
    if (dry) return t;
    const taken = []; // [from, to]
    for (const [title, m] of list) {
      let i = -1;
      while ((i = t.indexOf(title, i + 1)) >= 0) {
        const e = i + title.length + (/^(!\?|\?(?=,? \p{Ll}))/u.exec(t.slice(i + title.length))?.[0].length || 0); // 'What!?'
        if (/[\p{L}\p{N}]/u.test(t[i - 1] || ' ') || /[\p{L}\p{N}]/u.test(t[e] || ' ') || taken.some(([a, b]) => i < b && e > a)) continue;
        const close = /^[»”"]/.test(t.slice(e)) ? 1 : 0;
        let end = e + close + (/^\.\s+\p{Ll}/u.test(t.slice(e + close)) ? 1 : 0); // the dot of 'Blvd.'
        if (!said.has(m) && !/^\s*\(/.test(t.slice(end)) && !/^, «\p{Script=Cyrillic}/u.test(t.slice(end))) { // unless the story says it itself
          const add = ` («${m}»)${title.endsWith('.') && !close && /^(\s+\p{Lu}|\s*$)/u.test(t.slice(end)) ? '.' : ''}`; // 'R.A.V.E.' at the end of a sentence
          t = t.slice(0, end) + add + t.slice(end);
          for (const q of taken) if (q[0] >= e) { q[0] += add.length; q[1] += add.length; }
          end += add.length;
        }
        said.add(m);
        taken.push([i, end]);
      }
    }
    return t;
  };
}
function story(q, G, page, pages, pageOf, startOf, songAt, lang) {
  const { art, accent } = q, w = WORDS[lang], mean = meanings(art, q.person ? q.songs.filter((r) => art.sections.some((s) => s.songs.includes(r.dir))) : q.songs, lang), L = G.pad, R = G.pad + G.inner;
  let p = page({ q, name: q.name, opens: true }), y = 0;
  startOf.set(q, pages.length - 1);
  let floats = [], queue = []; // what stands beside the text; what waits for its place there
  const newPage = () => { p = page({ q, name: q.name }); y = G.top; floats = []; };
  const clear = () => Math.max(y, ...floats.map((f) => f.y1));
  const beside = (h) => { // from where to where a line may run
    let a = L, b = R;
    for (const f of floats) if (f.y0 < y + h && f.y1 > y) { if (f.left) a = Math.max(a, f.x1 + 9); else b = Math.min(b, f.x0 - 9); }
    return [a, b];
  };
  const float = (b, left = false) => {
    const x = left ? L : R - b.w;
    b.draw(p, x, y);
    floats.push({ left, x0: x, x1: x + b.w, y0: y - 1, y1: y + b.h + 5 });
  };
  const wide = (b) => { // across the page, the text goes on under it
    y = clear();
    if (y > G.top + 4) y += 3;
    if (y + b.h > G.bottom + 2) newPage();
    b.draw(p, L + ((G.inner - b.w) >> 1), y);
    y += b.h + 8;
  };
  const settle = (start) => { // what waits takes its place when nothing else stands beside the text
    if (!queue.length || clear() > y) return;
    const b = queue[0];
    if (start && queue.length > 1 && b.pic && queue[1].pic && G.inner >= 2 * PW + 8) { const two = pair(b, queue[1]); if (y + two.h + 8 <= G.bottom) { queue.splice(0, 2); wide(two); settle(false); } return; }
    if (b.parts && y + b.h > G.bottom + 2) { queue[0] = b.parts[0]; tail = b.parts[1]; settle(start); return; } // no room for both: the songs go under the text
    if (G.inner - b.w < 84) { if (y + b.h <= G.bottom) wide(queue.shift()); return; } // no room for words beside it
    if (y + b.h <= G.bottom + 2) float(queue.shift());
  };
  let tail = null; // the block of songs that goes under its section's text
  const write = (face, text, lh, color, { drop, just, up = 2 } = {}) => {
    const b = breaker(face, text, face === 'h1' || face === 'h2');
    let first = true;
    const turn = () => { newPage(); if (drop?.to) drop = null; }; // the big letter stays on its page
    while (!b.done) {
      if (face === 'body') settle(first);
      if (y + lh > G.bottom + 1) { turn(); continue; }
      let [a, z] = beside(lh);
      if (z - a < 80) { y = Math.min(...floats.filter((f) => f.y1 > y).map((f) => f.y1)); continue; }
      if (face === 'body' && y + 2 * lh > G.bottom + 1 && widthOf(face, b.left) > z - a && (first || widthOf(face, b.left) < z - a + G.inner - 20)) { turn(); continue; } // no line of a paragraph alone
      if (drop && first) {
        const ch = text[0], dw = widthOf('drop', ch) + 2;
        if (y + 3 * lh <= G.bottom && widthOf(face, text) > 3 * (z - a)) {
          p.items.push(['t', 'drop', ch, a, y + 2 * lh + 8, accent]);
          drop = { x: a, w: dw, to: y + 3 * lh - 1 };
          const rest = breaker(face, text.slice(1)); b.next = (m) => rest.next(m); Object.defineProperty(b, 'done', { get: () => rest.done }); Object.defineProperty(b, 'left', { get: () => rest.left });
        } else drop = null;
      }
      if (drop?.to > y && a === drop.x) a += drop.w;
      else if (!drop && face === 'body' && first) a += 8;
      const l = b.next(z - a);
      p.items.push(['t', face, l, a, y + lh - up - 1, color, just && !b.done && z - a >= 150 ? z - a : 0]);
      y += lh; first = false;
    }
  };

  // the opening: the game's name on a band of its colour, its title screen, the facts beside it, the headline
  const big = linesOf('h1', q.name, () => G.inner, true), nf = big.length === 1 ? 'h1' : 'h2', nl = nf === 'h1' ? 26 : 19, title = nf === 'h1' ? big : linesOf('h2', q.name, () => G.inner, true);
  const bh = title.length * nl + 12;
  p.items.push(['band', 0, 0, G.pw, bh, accent]);
  title.forEach((l, k) => { const tx = (G.pw - widthOf(nf, l)) >> 1, ty = 6 + (k + 1) * nl - (nf === 'h1' ? 4 : 3); p.items.push(['t', nf, l, tx + 2, ty + 2, BLACK], ['t', nf, l, tx, ty, WHITE]); });
  p.band = bh; y = bh + 9;
  const counts = {};
  for (const r of q.songs) if (r.composer) counts[r.composer] = (counts[r.composer] || 0) + 1;
  const facts = [...art.plates, ...(q.person ? [] : [Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0].replace(/^Sega Sound Team \((.*) and others\)$/, '$1'), w.tunes(q.songs.length)])].filter(Boolean);
  // the title screen as large as it can be, the facts in twos under it, without the number of tunes when that is too much
  const twos = (fs) => fs.reduce((h, f, k) => (k % 2 ? h : h + 8 + LH * Math.max(...fs.slice(k, k + 2).map((t) => linesOf('bold', t, () => (fs[k + 1] ? 116 : 244)).length))), 0);
  const head = linesOf('h2', art.title, () => G.inner, true).length * 17 + 4, less = [facts, facts.slice(0, -1)].find((fs) => fs.length && y + 178 + twos(fs) + head <= G.bottom);
  const large = less && G.inner >= 252 && urlOf(art, coverName(art) + '2', true), src = large || coverOf(art);
  const plates = (list, px, py, pw2) => { // of one height; its height
    const ls = list.map((f) => linesOf('bold', f, () => pw2 - 8)), n = Math.max(...ls.map((l) => l.length)), h = n * LH + 5;
    ls.forEach((l, i) => {
      const x = px + i * (pw2 + 4);
      p.items.push(['plate', x, py, pw2, h]);
      l.forEach((t, k) => p.items.push(['t', 'bold', t, x + ((pw2 - widthOf('bold', t)) >> 1), py + 12 + k * LH + (((n - l.length) * LH) >> 1), INK]));
    });
    return h;
  };
  if (large) { // the title screen across the page, the facts in twos under it
    const px = (G.pw - 248) >> 1;
    p.items.push(['pic', src, px, y, 248, 172]);
    y += 178;
    for (let k = 0; k < less.length; k += 2) y += plates(less.slice(k, k + 2), px - 2, y, less[k + 1] ? 124 : 252) + 3;
  } else {
    if (src) {
      const [cw, ch] = src.includes('/m/') && G.inner - MW >= 100 ? [MW, MH] : [PW, PH];
      float({ w: cw + 4, h: ch + 4, draw: (pg, px, py) => pg.items.push(['pic', src, px + 2, py + 2, cw, ch]) }, true);
    }
    const [fa, fz] = beside(20), long = Math.max(...facts.join(' ').split(' ').map((t) => widthOf('bold', t)));
    if (long <= fz - fa - 8) for (const f of facts) y += plates([f], fa, y, fz - fa) + 2;
    else { // a word would break in two beside the picture: in twos under it
      const half = (G.inner - 4) >> 1;
      y = clear() + 2;
      for (let k = 0; k < facts.length; k += 2) y += plates(facts.slice(k, k + 2), L, y, facts[k + 1] ? half : G.inner) + 3;
    }
  }
  if (!large) y += 3;
  const wide1 = beside(17)[1] - beside(17)[0], word = Math.max(...art.title.split(' ').map((x) => widthOf('h2', x)));
  if (word > wide1 || linesOf('h2', art.title, () => wide1, true).length * 17 > clear() - y + 20) y = clear() + 1;
  write('h2', art.title, 17, accent, { up: 4 });
  y += 2;
  write('body', art.deck, LH + 1, GREY);
  y += 6;

  // the players of a section: one block, narrow under a picture or as wide as the page
  const note = (r, px, py, pw2, h, look) => { p.songs.push({ r, x: px, y: py, w: pw2, h, look, tr: tr(r) }); if (!q.person) songAt.set(r.dir, pages.length - 1); };
  const tr = (r) => (lang === 'ru' && names[r.dir] !== r.title && names[r.dir]) || '';
  const fits = (r, wd) => widthOf('bold', r.title) + widthOf('body', tr(r)) + 8 <= wd - 23 - timeW(); // on one line with what it means and the time
  const block = (list, wd) => {
    if (list.length === 1) {
      const [r] = list, flat = wd > MW + 4 && fits(r, wd), h = tr(r) && !flat ? 30 : 19;
      return { w: wd, h, songs: list, draw: (pg, px, py) => { pg.items.push(['box', px, py, wd, h, accent]); note(r, px, py, wd, h, flat ? 'line' : 'one'); } };
    }
    const full = wd > MW + 60, two = lang === 'ru' && list.some(tr) && !(full && list.every((r) => fits(r, wd - 4))), rh = two ? 24 : 13, cols = full && lang !== 'ru' && list.length > 3 && wd >= 250 ? 2 : 1, rows = Math.ceil(list.length / cols), h = 15 + rows * rh + 3;
    return { w: wd, h, songs: list, draw: (pg, px, py) => {
      pg.items.push(['box', px, py, wd, h, accent], ['r', px + 1, py + 1, wd - 2, 13, accent], ['t', 'bold', w.listen, px + 7, py + 11, WHITE]);
      list.forEach((r, k) => note(r, px + 2 + Math.floor(k / rows) * ((wd - 4) / cols | 0), py + 15 + (k % rows) * rh, (wd - 4) / cols | 0, rh, two ? 'two' : full && lang === 'ru' ? 'long' : 'row'));
    } };
  };
  const card = (title, text, wd) => { // facts beside the story
    const hd = linesOf('bold', title, () => wd - 14), bl = linesOf('body', text, () => wd - 14), h = 5 + hd.length * 12 + bl.length * LH + 5;
    return { w: wd, h, wide: () => card(title, text, G.inner), draw: (pg, px, py) => {
      pg.items.push(['box', px, py, wd, h, accent]);
      hd.forEach((l, k) => pg.items.push(['t', 'bold', l, px + 7, py + 14 + k * 12, accent]));
      bl.forEach((l, k) => pg.items.push(['t', 'body', l, px + 7, py + 14 + hd.length * 12 + k * LH, INK]));
    } };
  };
  const pic = (i, small) => {
    const m = !small && G.inner - MW >= 100 && urlOf(art, i.src, true), [iw, ih] = m ? [MW, MH] : [PW, PH], url = m || urlOf(art, i.src), cap = i.caption ? linesOf('body', i.caption, () => iw + 4, true) : [];
    return { pic: i, cap, w: iw + 4, h: ih + 4 + (cap.length ? cap.length * LH + 3 : 0), draw: (pg, px, py) => { pg.items.push(['pic', url, px + 2, py + 2, iw, ih]); cap.forEach((l, k) => pg.items.push(['t', 'body', l, px + 1, py + ih + 13 + k * LH, GREY])); } };
  };
  const pair = (a, b) => {
    const caps = [a, b].map((i) => (i.pic.caption ? linesOf('body', i.pic.caption, () => PW + 4, true) : [])), n = Math.max(caps[0].length, caps[1].length), gp = Math.min(12, G.inner - 2 * PW - 8);
    return { w: 2 * PW + 8 + gp, h: PH + 4 + (n ? n * LH + 3 : 0), draw: (pg, px, py) => { [a, b].forEach((i, k) => {
      const at = k ? px + PW + 6 + gp : px + 2;
      pg.items.push(['pic', urlOf(art, i.pic.src), at, py + 2, PW, PH]);
      caps[k].forEach((l, j) => pg.items.push(['t', 'body', l, at - 1, py + PH + 13 + j * LH, GREY]));
    }); } };
  };
  const spare = [];
  let opening = true;
  art.sections.forEach((s) => {
    const songs = s.songs.map((d) => q.songs.find((r) => r.dir === d)).filter(Boolean), texts = s.items.filter((i) => i.kind === 'text');
    const pics = s.items.filter((i) => i.kind === 'pic');
    const most = q.person ? 4 : 2; // the story of a person shows more: people and things that no game shows
    spare.push(...pics.slice(most));
    // the heading, with at least three lines under it; beside a picture that is still going on when there is room
    let ls = linesOf('h2', s.title, () => G.inner, true);
    if (clear() > y) {
      const [a, z] = beside(17), fits = Math.max(...s.title.split(' ').map((x) => widthOf('h2', x))) <= z - a;
      if (!fits || clear() - y < 26 || z - a < 100) y = clear(); else ls = linesOf('h2', s.title, () => z - a, true);
    }
    if (!opening) y += y > G.top ? 7 : 0;
    if (y + ls.length * 17 + 8 + 2 * LH > G.bottom) newPage();
    pageOf.set(s, pages.length - 1);
    write('h2', s.title, 17, INK, { up: 4 });
    const [ra, rz] = beside(4); // a line under it, as wide as the text, that falls apart into dots like the strip at the top
    p.items.push(['rule', ra, y + 1, rz - ra, 4, accent]); y += 9;
    // the songs: under the first picture when the text beside is long enough for both, else under the text
    const NW = Math.min(MW + 4, G.inner), side = G.inner - NW - 9;
    const tall = side < 84 ? 0 : texts.reduce((n, i) => n + Math.ceil(widthOf('body', mean(i.text, true)) * 1.12 / side) * LH + 2, 0);
    const first = pics.length ? pic(pics[0]) : null, list = songs.length ? block(songs, NW) : null;
    tail = null;
    let stack = null;
    const twin = pics.length > 1 && G.inner >= 2 * PW + 8 && first.h + pic(pics[1]).h + 12 > tall; // too little text for both: they stand side by side
    if (twin) queue.push(...pics.slice(0, 2).map((i) => pic(i)));
    if (list && first && !twin && songs.length < 7 && first.h + 5 + list.h <= tall + 14) stack = { w: NW, h: first.h + 5 + list.h, parts: [first, list], draw: (pg, px, py) => { first.draw(pg, px, py); list.draw(pg, px, py + first.h + 5); } };
    else if (list && (!first || twin) && list.h <= tall - LH) { if (twin) queue.push(list); else queue.unshift(list); }
    else tail = list;
    const pics2 = (twin ? pics.slice(2, most) : pics.slice(0, most)).map((i) => pic(i));
    if (stack) pics2[0] = stack;
    const items = []; // a box stands beside the paragraph before it, so it waits from that one's start
    const tooWide = (i) => { const w = Math.min(MW + 4, G.inner); return widthOf('body', mean(i.text, true)) > 9 * (w - 14) || G.inner - w < 84; }; // it stands across the page, after its paragraph
    for (const i of s.items) if (i.kind === 'box' && items.at(-1)?.kind === 'text' && !tooWide(i)) items.splice(-1, 0, i); else items.push(i);
    items.forEach((i) => {
      if (i.kind === 'pic') { if (pics2.length && !(twin && pics.indexOf(i) < 2)) queue.push(pics2.shift()); }
      else if (i.kind === 'text') {
        write('body', mean(i.text), LH, INK, { drop: opening, just: true });
        opening = false;
        y += 2;
      } else if (i.kind === 'box') {
        const said = mean(i.text), b = card(i.title, said, Math.min(MW + 4, G.inner)), full = widthOf('body', said) > 9 * (b.w - 14) || G.inner - b.w < 84;
        if (!full) queue.push(b);
        else if (b.wide().h > G.bottom - G.top) { write('bold', i.title, 13, accent); write('body', said, LH, INK, { just: true }); } else wide(b.wide());
      } else if (i.kind === 'quote') {
        const ww = Math.min(G.inner, 230), ql = linesOf('deck', lang === 'ru' ? `«${i.text}»` : `“${i.text}”`, () => ww), by = i.by ? linesOf('body', i.by, () => ww) : [];
        wide({ w: ww, h: ql.length * 15 + by.length * LH + 4, draw: (pg, px, py) => {
          pg.items.push(['r', px - 8, py + 1, 3, ql.length * 15 + by.length * LH, accent]);
          ql.forEach((l, k) => pg.items.push(['t', 'deck', l, px, py + 12 + k * 15, accent]));
          by.forEach((l, k) => pg.items.push(['t', 'body', l, px, py + 11 + ql.length * 15 + k * LH, GREY]));
        } });
      }
    });
    // the songs and the pictures stay in their own section
    for (let k = 0; k < queue.length;) {
      if (queue[k].parts) { tail = queue[k].parts[1]; queue[k] = queue[k].parts[0]; } else if (queue[k].songs) tail = queue.splice(k, 1)[0]; else if (!queue[k].pic) wide(queue.splice(k, 1)[0].wide()); else k++;
    }
    if (queue.length > 1 && G.inner >= 2 * PW + 8) { // two pictures still waiting: here, unless that leaves much of the page empty
      const two = pair(queue[0], queue[1]);
      if (clear() + two.h + 8 <= G.bottom || G.bottom - clear() < 70) { queue.splice(0, 2); wide(two); }
    }
    let last = null; // the only picture of the section: when there is no place before the songs, perhaps after them
    const place = (b, room) => { // under the text, smaller if need be, or at the top of the next page when little of this one is left
      const v = [b, pic(b.pic, true)].find((x) => clear() + x.h + 8 <= G.bottom) || (G.bottom - clear() < room ? b : null);
      if (v) wide(v);
      return v;
    };
    queue.splice(0).forEach((b, k, all) => {
      if (place(b, 60)) return;
      if (!k && all.length === Math.min(pics.length, most)) last = b; else spare.push(b.pic);
    });
    if (tail) { // beside the end of a picture when it fits there, else as wide as the page
      const [a, z] = beside(20), t = z - a < G.inner && z - a >= 130 ? block(tail.songs, z - a) : null;
      if (t && y + 4 + t.h <= clear() + 4 && y + 4 + t.h <= G.bottom) { t.draw(p, a, y + 4); y += t.h + 10; } else wide(block(tail.songs, G.inner));
      tail = null;
    }
    if (last && !place(last, 90)) spare.push(last.pic);
  });
  // the end: the pictures left out fill the page, but never begin a new one
  y = clear();
  p.items.push(['r', R - 6, Math.min(y - 8, G.bottom - 6), 6, 6, accent]);
  const rest = spare.map((i) => pic(i));
  while (rest.length > 1 && G.inner >= 2 * PW + 8 && y + PH + 8 <= G.bottom) wide(pair(rest.shift(), rest.shift()));
  if (rest.length === 1 && y + rest[0].h + 4 <= G.bottom) wide(rest[0]);
}

// ---------- a page as a picture ----------
const pics = new Map(); // url -> image, drawn once it is there
function picture(url) {
  let im = pics.get(url);
  if (!im) { im = new Image(); im.onload = () => mag?.pages.clear(); im.src = url; pics.set(url, im); }
  return im.complete && im.naturalWidth ? im : null;
}
function paintPage(i) {
  const { issue } = mag, { G } = issue, p = issue.pages[i];
  let cv = mag.pages.get(i);
  if (cv || !p) return cv || null;
  cv = newCanvas(G.pw, G.ph);
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  g.fillStyle = PAPER; g.fillRect(0, 0, G.pw, G.ph);
  if (p.cover) paintCover(g, issue);
  else {
    const spine = i % 2 ? G.pw : 0; // the left page's fold is at its right
    if (!p.opens) { // the name of the story on a strip, the page's number at the outer corner
      const c = p.q?.accent || MAIN, left = G.two && i % 2, no = String(i + 1);
      paintItem(g, ['band', 0, 0, G.pw, 15, c], issue);
      g.fillStyle = PAPER; g.fillRect(left ? 4 : G.pw - 4 - widthOf('bold', no) - 8, 2, widthOf('bold', no) + 8, 11);
      print(g, 'bold', no, left ? 8 : G.pw - 8 - widthOf('bold', no), 11, INK);
      const room = G.pw - 2 * (widthOf('bold', no) + 16), full = p.name || ''; // too long: what follows the colon, "The Hyperstone Heist"
      const t = clip('bold', widthOf('bold', full) > room ? full.split(': ').pop() : full, room), tw = widthOf('bold', t);
      print(g, 'bold', t, (G.pw - tw) >> 1, 11, WHITE);
    }
    for (const it of p.items) paintItem(g, it, issue);
    for (const s of p.songs) playerFace(g, s, s.x, s.y, p.q?.accent || MAIN, null, false);
    if (G.two) for (let d = 0; d < 8; d++) { // the strip at the top gets its own dark, or the fold would be lighter than it
      const x = spine ? G.pw - 1 - d : d, { h, dark } = stripOf(p), k = 9 - d * 1.1;
      shade(g, x, 0, 1, h, dark, k); shade(g, x, h, 1, G.ph - h, FOLD, k);
    }
  }
  mag.pages.set(i, cv);
  if (mag.pages.size > 12) mag.pages.delete(mag.pages.keys().next().value);
  return cv;
}
// The coloured strip at the top of a page: how high it is, and its colour in the fold.
const stripOf = (p) => ({ h: p.opens ? p.items.find((it) => it[0] === 'band')?.[4] || 0 : 15, dark: darker(p.q?.accent || MAIN, 0.3) });
function paintItem(g, it, issue) {
  const [k, a, b, c, d, e, f] = it;
  if (k === 't') print(g, a, b, c, d, e, f);
  else if (k === 'r') { g.fillStyle = e; g.fillRect(a, b, c, d); }
  else if (k === 'rule') for (let i = 0; i < c; i += 4) shade(g, a + i, b, Math.min(4, c - i), d, e, 16 * (1 - i / c));
  else if (k === 'band') { gradient(g, a, b, c, d, [darker(e, 1), darker(e, 0.6)]); g.fillStyle = BLACK; g.fillRect(a, b + d - 1, c, 1); }
  else if (k === 'pic') { // a screenshot in a black frame with round corners
    g.fillStyle = BLACK; soft(g, b - 2, c - 2, d + 4, e + 4, 5);
    const im = picture(a);
    if (im) { g.save(); g.beginPath(); for (let j = 0; j < e; j++) { const n = inset(j, e, 4); g.rect(b + n, c + j, d - 2 * n, 1); } g.clip(); g.drawImage(im, b, c, d, e); g.restore(); }
  } else if (k === 'box') { // facts and songs: a card in the story's colour, very pale, with its shadow
    g.fillStyle = md(5, 5, 5); soft(g, a + 2, b + 2, c, d, 3);
    g.fillStyle = darker(e, 0.8); soft(g, a, b, c, d, 3);
    g.fillStyle = tint(e, PAPER); soft(g, a + 1, b + 1, c - 2, d - 2, 2);
  } else if (k === 'plate') { // a stone plate with a fact on it
    g.fillStyle = md(3, 3, 4); g.fillRect(a, b, c, d);
    g.fillStyle = WHITE; g.fillRect(a, b, c - 1, d - 1);
    g.fillStyle = md(5, 5, 6); g.fillRect(a + 1, b + 1, c - 2, d - 2);
    shade(g, a + 1, b + 1, c - 2, d - 2, md(6, 6, 6), 5);
  } else if (k === 'no') { const no = String(issue.startOf.get(a) + 1); print(g, 'h2', no, b + d - widthOf('h2', no), c, a.accent); }
}
const inset = (j, h, r) => { const k = Math.min(j, h - 1 - j); return k >= r ? 0 : Math.round(r - Math.sqrt(r * r - (r - k - 0.5) ** 2)); }; // how far a round corner cuts row j
const soft = (g, x, y, w, h, r) => { for (let j = 0; j < Math.min(r, h); j++) { const n = inset(j, h, r); g.fillRect(x + n, y + j, w - 2 * n, 1); g.fillRect(x + n, y + h - 1 - j, w - 2 * n, 1); } g.fillRect(x, y + r, w, h - 2 * r); };
// The cover: the name, the story of the game that plays now, and the headlines of some others.
function paintCover(g, issue) {
  const { G, games, all, lang } = issue, w = WORDS[lang], cur = coverGame(), accent = cur?.accent || md(0, 2, 6);
  gradient(g, 0, 0, G.pw, G.ph, [md(0, 0, 2), darker(accent, 0.75), darker(accent, 0.35), BLACK]);
  const name = 'SEGA PAINT', nw = widthOf('mast', name);
  let y = 14;
  if (nw <= G.pw - 8) {
    const x = (G.pw - nw) >> 1;
    y += capOf('mast');
    for (const [dx, dy, c] of [[2, 2, BLACK], [0, 0, md(7, 6, 1)]]) print(g, 'mast', name, x + dx, y + dy, c);
  } else { y += 18; print(g, 'h1', name, (G.pw - widthOf('h1', name)) >> 1, y, md(7, 6, 1)); }
  y += 14;
  g.fillStyle = md(7, 6, 1); g.fillRect(G.pad, y - 7, G.inner, 1);
  drawText(g, fitText(w.sub, G.inner), G.pad, y - 2, WHITE);
  const count = w.count(all.length, all.reduce((n, q) => n + q.songs.length, 0));
  if (textWidth(count) + textWidth(w.sub) + 10 < G.inner) drawText(g, count, G.pw - G.pad - textWidth(count), y - 2, WHITE);
  y += 12;
  if (!cur) return;
  const big = G.pw >= 280 && G.ph >= 330 ? 2 : 1, px = (G.pw - PW * big) >> 1, src = urlOf(cur.art, coverName(cur.art) + '2', true) || coverOf(cur.art), im = src && picture(src);
  g.fillStyle = BLACK; g.fillRect(px + 3, y + 3, PW * big + 2, PH * big + 2);
  g.fillStyle = WHITE; g.fillRect(px - 2, y - 2, PW * big + 4, PH * big + 4);
  g.fillStyle = BLACK; g.fillRect(px - 1, y - 1, PW * big + 2, PH * big + 2);
  if (im) g.drawImage(im, px, y, PW * big, PH * big);
  y += PH * big + 8;
  for (const l of linesOf('h1', cur.art.title, () => G.inner, true)) { y += 24; print(g, 'h1', l, G.pad + 1, y + 1, BLACK); print(g, 'h1', l, G.pad, y, WHITE); }
  y += 14;
  print(g, 'bold', `${cur.name}, ${w.page} ${issue.startOf.get(cur) + 1}`, G.pad, y, md(7, 6, 1));
  y += 10;
  // other stories along the foot
  const i0 = games.indexOf(cur);
  for (let k = 1; k < games.length; k++) {
    const q = games[(i0 + k * 7) % games.length], no = String(issue.startOf.get(q) + 1);
    if (q === cur) continue;
    if (y + 26 > G.ph - 8) break;
    g.fillStyle = md(4, 4, 5); g.fillRect(G.pad, y, G.inner, 1);
    let t = q.art.title;
    if (widthOf('body', t) > G.inner - NO) { while (widthOf('body', t + '…') > G.inner - NO) t = t.slice(0, -1); t = t.trimEnd() + '…'; }
    print(g, 'h2', no, G.pad, y + 18, md(7, 6, 1));
    print(g, 'bold', q.name, G.pad + NO, y + 11, WHITE); print(g, 'body', t, G.pad + NO, y + 22, md(6, 6, 7));
    y += 27;
  }
}
const coverGame = () => { const { issue, dir } = mag, name = mag.api.refs().find((r) => r.dir === dir)?.game; return issue.games.find((q) => q.name === name) || issue.games[0]; };

// ---------- turning pages ----------
const norm = (p) => (mag.issue.G.two ? (p % 2 ? p : p - 1) : p); // the page on the left: the cover is alone on the right
function go(p) {
  if (!mag?.issue) return;
  const to = norm(Math.max(0, Math.min(mag.issue.pages.length - 1, p)));
  if (to === mag.at) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  mag.flip = calm ? null : { from: mag.at, to, t0: performance.now(), ms: 230 };
  mag.api.rustle();
  mag.at = to;
}
function turn(d) {
  if (!mag?.issue) return;
  const to = mag.at + d * (mag.issue.G.two ? 2 : 1);
  if (to >= (mag.issue.G.two ? -1 : 0) && to < mag.issue.pages.length) { const p = norm(Math.max(0, to)); if (p !== mag.at) go(Math.max(0, to)); }
}
let wheelAt = 0;
function onWheel(e) {
  const now = performance.now();
  if (now - wheelAt < 160 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return;
  wheelAt = now;
  turn(e.deltaY + e.deltaX > 0 ? 1 : -1);
}
// The leaf between two spreads, column by column from the spine, bent as paper bends; t 0..1 from the right to the left.
function drawLeaf(front, back, sx, y, t) {
  const { pw, ph } = mag.issue.G, g = ui.g, a = t * Math.PI, bend = Math.sin(a) * 1.1;
  let x = 0, z = 0;
  for (let i = 0; i < pw; i++) {
    const th = Math.max(0, Math.min(Math.PI, a + bend * (i / pw - 0.55))), c = Math.cos(th);
    x += c; z += Math.sin(th);
    const up = Math.round(z / pw * 26), dx = Math.floor(sx + x), src = c >= 0 ? front : back;
    if (src) g.drawImage(src, c >= 0 ? i : pw - 1 - i, 0, 1, ph, dx, y - (up >> 1), 1, ph + up);
    else fill(dx, y - (up >> 1), 1, ph + up, md(6, 6, 5));
    shade(g, dx, y - (up >> 1), 1, ph + up, BLACK, Math.sin(th) * 7);
  }
}

// ---------- every frame ----------
export function drawMagazine() {
  const T = ui.T, { W, H } = ui, { api } = mag, st = api.state(), lang = api.lang(), w = WORDS[lang];
  // the desk
  fill(0, 0, W, H, T.bg);
  fill(0, 0, W, H, evenTone(ui.g, BLACK));
  region(0, 0, W, H, { block: true, wheel: onWheel });
  if (mag.lang !== lang) {
    const gen = mag.lang = lang;
    load(lang).then((games) => { if (mag && mag.lang === gen) { const was = mag.issue; mag.games = games; reprint(was); } });
  }
  if (mag.issue && (mag.W !== W || mag.H !== H)) reprint(mag.issue);
  if (st.dir !== mag.dir) { mag.dir = st.dir; mag.pages.delete(0); } // the cover shows the game that plays
  if (mag.issue) drawBook(st, w); else shadowText(w.load, (W - textWidth(w.load)) >> 1, H >> 1, T.ink);
  drawBar(st, w);
}
// The issue laid out (again): the same place stays open.
function reprint(was) {
  const spot = was && spotOf(was);
  mag.issue = layout(mag.games, mag.lang); mag.W = ui.W; mag.H = ui.H;
  mag.pages.clear(); mag.flip = null;
  let p = 0;
  if (!was) p = songPage(mag.dir) ?? 1;
  else if (spot.name) {
    const q = mag.issue.games.find((x) => x.name === spot.name), s = spot.sec != null && q?.art.sections[spot.sec];
    p = (s ? mag.issue.pageOf.get(s) : mag.issue.startOf.get(q)) ?? 1;
  } else p = spot.page;
  mag.at = norm(Math.max(0, p));
}
function spotOf(is) { // the last section begun on the open pages
  const at = mag.at + (is.G.two ? 1 : 0), q = is.pages[Math.min(at, is.pages.length - 1)]?.q;
  if (!q) return { page: Math.max(0, mag.at) };
  let sec = null;
  q.art.sections.forEach((s, i) => { if (is.pageOf.get(s) <= at) sec = i; });
  return { name: q.name, sec };
}
function songPage(dir) {
  const { issue } = mag, name = mag.api.refs().find((r) => r.dir === dir)?.game, q = issue?.games.find((x) => x.name === name);
  if (!q) return null;
  return issue.at.get(dir) ?? issue.startOf.get(q);
}
// The song after (before) this one, as the magazine has them; by itself the music stops at the end of a game's story.
function beside(dir, d) {
  const o = mag.issue?.order || mag.api.refs();
  return o[o.findIndex((r) => r.dir === dir) + d];
}
export function magazineNext(dir) {
  const next = beside(dir, 1);
  return next && next.game === mag.api.refs().find((r) => r.dir === dir)?.game ? next.dir : null;
}
function step(d) { // by the buttons below: to its page as well
  const r = beside(mag.dir, d);
  if (!r) return;
  mag.api.open(r.dir);
  const p = songPage(r.dir);
  if (p != null) go(p);
}
function drawBook(st, w) {
  const { issue, at } = mag, { G } = issue, { W, H } = ui, T = ui.T, n = issue.pages.length;
  const bw = G.two ? G.pw * 2 : G.pw, bx = (W - bw) >> 1, by = Math.max(4, (H - BAR - 6 - G.ph) >> 1), spine = G.two ? bx + G.pw : bx;
  let f = mag.flip, t = 0;
  if (f) { t = (performance.now() - f.t0) / f.ms; if (t >= 1) { mag.flip = f = null; } else t = t * t * (3 - 2 * t); }
  const sheet = (i, x) => { // a page lying there, with its shadow on the desk
    const cv = i >= 0 ? paintPage(i) : null;
    if (!cv) return;
    shade(ui.g, x + 3, by + 3, G.pw, G.ph, BLACK, 9);
    ui.g.drawImage(cv, x, by);
  };
  const on = f && f.to > f.from;
  const low = !f ? at : on ? f.from : f.to, high = !f ? at : on ? f.to : f.from; // under the leaf: the left of the earlier spread, the right of the later one
  if (G.two) {
    sheet(low, bx); sheet(high + 1, spine);
    if (!f || low >= 0) { fill(spine - 1, by, 1, G.ph, low >= 0 ? FOLD : BLACK); }
    if (low >= 0 && mag.issue.pages[low]) { const { h, dark } = stripOf(mag.issue.pages[low]); fill(spine - 1, by, 1, h, dark); }
    if (f) drawLeaf(paintPage(low + 1), paintPage(high), spine, by, on ? t : 1 - t);
  } else { sheet(f ? high : at, bx); if (f) drawLeaf(paintPage(low), null, bx, by, on ? t : 1 - t); }
  if (f) return;
  // a click anywhere turns the page, except on what lies on top; the corner lifts under the mouse
  const canBack = at > (G.two ? -1 : 0), canOn = at + (G.two ? 2 : 1) < n, mid = G.two ? spine : Math.round(W * 0.3), foot = H - BAR - 3;
  if (canBack) { if (hot('magBack')) corner(G.two ? bx : bx, by + G.ph, -1); region(0, 0, mid, foot, { id: 'magBack', cursor: 'pointer', click: () => turn(-1), wheel: onWheel }); }
  if (canOn) { if (hot('magOn')) corner(bx + bw, by + G.ph, 1); region(mid, 0, W - mid, foot, { id: 'magOn', cursor: 'pointer', click: () => turn(1), wheel: onWheel }); }
  for (const [i, x] of G.two ? [[at, bx], [at + 1, spine]] : [[at, bx]]) {
    const p = issue.pages[i];
    if (!p) continue;
    for (const s of p.songs) songPlayer(s, x + s.x, by + s.y, p.q?.accent || MAIN, st, w);
    for (const l of p.links) {
      const id = 'magTo' + l.q.name;
      if (hot(id)) { const c = l.q.accent; fill(x + l.x, by + l.y, l.w, 1, c); fill(x + l.x, by + l.y + l.h, l.w, 1, c); }
      region(x + l.x, by + l.y, l.w, l.h, { id, cursor: 'pointer', tip: l.q.art.title, click: () => go(issue.startOf.get(l.q)), wheel: onWheel });
    }
  }
  // the pages next to these are drawn ahead, one a frame
  for (const i of [at + 2, at + 3, at - 1, at - 2]) if (i >= 0 && i < n && !mag.pages.has(i)) { paintPage(i); break; }
}
function corner(x, y, d) { // the lower outer corner folded up
  const n = 14;
  for (let j = 0; j < n; j++) { fill(d > 0 ? x - n + j : x, y - 1 - j, n - j, 1, md(6, 6, 5)); }
  for (let j = 0; j < n; j++) { fill(d > 0 ? x - 1 - j : x + j, y - n + j, 1, 1, md(4, 4, 3)); }
  for (let j = 0; j < n; j++) shade(ui.g, d > 0 ? x - j : x, y - n + j, j, 1, BLACK, 6);
}

// ---------- players ----------
const PLAY = ['o....', 'ooo..', 'ooooo', 'ooo..', 'o....'], PAUSE = ['oo.oo', 'oo.oo', 'oo.oo', 'oo.oo', 'oo.oo'], SKIP = ['o...o', 'oo..o', 'ooo.o', 'oo..o', 'o...o'];
const SPEAKER = ['...o....', '..oo..o.', 'oooo...o', 'oooo.o.o', 'oooo...o', '..oo..o.', '...o....'], MUTED = ['...o....', '..oo....', 'oooo.o.o', 'oooo..o.', 'oooo.o.o', '..oo....', '...o....'];
const LIST = ['o.ooooo', '.......', 'o.ooooo', '.......', 'o.ooooo'];
const sign = (rows, x, y, c, back) => rows.forEach((r, j) => [...(back ? [...r].reverse() : r)].forEach((q, i) => { if (q === 'o') fill(x + i, y + j, 1, 1, c); }));
const dots = (x, y, w, c) => { for (let i = 0; i < w; i += 2) fill(x + i, y, 1, 1, c); }; // the rest of the song
// A song beside the text: alone ('one'), or a line of a list ('row', 'two' lines with what the name means, 'long' with it at
// the right). It is printed on the page; the one that plays or is under the mouse is drawn over it every frame.
function songPlayer(s, x, y, accent, st, w) {
  const { r } = s, id = 'magSong' + r.dir, cur = r.dir === st.dir, over = hot(id) || hot(id + 's');
  if (cur || over) playerFace(ui.g, s, x, y, accent, cur ? st : null, over);
  const click = () => { if (cur) mag.api.toggle(); else mag.api.play(r.dir); };
  region(x, y, s.w, s.h, { id, cursor: 'pointer', tip: cur ? w.play : `${w.listen} · ${r.title}${s.tr ? ` (${s.tr})` : ''}`, click, wheel: onWheel });
  if (cur) seekRegion(id + 's', x + 18, y + s.h - 5, s.w - 22, 5, w);
}
const timeW = () => widthOf('body', '0:00') + 5; // the place of the time in a song's line
const short = (t) => t.replace(/^(?!Stage )(.+) \([^)]*\)$/, '$1'); // 'Space Walk (Stage 2A)' where there is no room for the stage
const clip = (f, t, max) => { if (widthOf(f, t) <= max) return t; while (t && widthOf(f, t + '…') > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };
function playerFace(g, { r, w: wd, h, look, tr }, x, y, accent, st, over) {
  const single = look === 'one' || look === 'line', pale = tint(accent, PAPER), dark = darker(accent, 0.8), on = st?.playing, by = y + (single ? (h - 13) >> 1 : 1), rows = on ? PAUSE : PLAY;
  if (st || over) { g.fillStyle = st ? WHITE : pale; if (single) g.fillRect(x + 2, y + 2, wd - 4, h - 4); else g.fillRect(x, y, wd - 1, h); }
  g.fillStyle = over ? accent : dark; soft(g, x + 3, by, 12, 11, 2);
  g.fillStyle = WHITE; rows.forEach((l, j) => [...l].forEach((c, i) => { if (c === 'o') g.fillRect(x + 7 + i, by + 3 + j, 1, 1); }));
  const tx = x + 19, room = wd - 23, time = st ? mmss(Math.min(st.pos, st.len)) : '', tw = time ? widthOf('body', time) + 5 : 0, keep = Math.max(tw, timeW()), ty = y + (single ? 12 : 10);
  let name = room - tw;
  if ((look === 'long' || look === 'line') && tr) { // the time has its place at the right whether it is there or not: nothing moves when the song starts
    const wide = room - keep, m = clip('body', tr, wide - Math.min(widthOf('bold', short(r.title)), wide * 0.6) - 8), mw = widthOf('body', m);
    name = wide - mw - 8; print(g, 'body', m, tx + wide - mw, ty, GREY);
  }
  print(g, 'bold', clip('bold', widthOf('bold', r.title) > name ? short(r.title) : r.title, name), tx, ty, over || st ? accent : INK);
  if (time) print(g, 'body', time, tx + room - tw + 5, ty, INK);
  if (tr && (look === 'one' || look === 'two')) print(g, 'body', clip('body', tr, room), tx, ty + 10, GREY);
  if (st?.len) { const ly = y + h - (single ? 4 : 1), k = Math.round(room * Math.min(1, mag.seek ?? st.pos / st.len)); g.fillStyle = md(5, 5, 5); g.fillRect(tx, ly, room, 1); g.fillStyle = accent; g.fillRect(tx, ly, k, 1); g.fillRect(tx + Math.min(room - 2, k), ly - 1, 2, single ? 3 : 2); }
}
function seekRegion(id, x, y, wd, h, w) {
  const at = (m) => { mag.seek = Math.max(0, Math.min(1, (m.x - x) / wd)); };
  region(x, y, wd, h, { id, cursor: 'pointer', tip: w.seek, down: at, move: at, up: () => { if (mag?.seek != null) { mag.api.seek(mag.seek); mag.seek = null; } }, wheel: onWheel });
}
// One line below the book: the song that plays on the left, the magazine's own buttons on the right.
function drawBar(st, w) {
  const T = ui.T, { W, H } = ui, { api } = mag, y = H - BAR - 2, ref = api.refs().find((r) => r.dir === st.dir);
  const cell = (id, rows, tip, click, o = {}) => ({ id, tip, click, wheel: onWheel, ...o, draw: (cx, cy, cw, ch, ink) => sign(rows, cx + ((cw - rows[0].length) >> 1), cy + 4, ink, o.back) });
  const left = [cell('magPrev', SKIP, w.prev, () => step(-1), { back: true }), cell('magPlay', st.playing ? PAUSE : PLAY, w.play, () => api.toggle(), { on: st.playing }), cell('magNext', SKIP, w.next, () => step(1))];
  const lang = api.lang(), vol = api.volume(), mute = vol.silent || vol.v <= 0;
  const louder = (e) => api.setVolume(vol.v + (e.deltaY < 0 ? 0.05 : -0.05));
  const right = [{ ...cell('magVol', mute ? MUTED : SPEAKER, mute ? w.off : w.on, () => api.mute()), wheel: louder, draw: (cx, cy, cw, ch, ink) => sign(mute ? MUTED : SPEAKER, cx + ((cw - 8) >> 1), cy + 3, ink) },
    cell('magHome', LIST, w.home, () => go(1)),
    { id: 'magLang', tip: LANGS[lang], on: langOpen('magLang'), click: () => {}, wheel: onWheel, draw: (cx, cy, cw, ch) => flag(lang, cx + ((cw - 11) >> 1), cy + ((ch - 7) >> 1)) },
    { id: 'magClose', icon: 'close', tip: w.close, click: closeMagazine }];
  strip(2, y, left, SMALL);
  const rw = stripW(right.length, SMALL);
  strip(W - 2 - rw, y, right, SMALL);
  // what the mouse is over, or the song: its place is the line along the bottom
  const x = 2 + stripW(left.length, SMALL) + 1, wd = W - 2 - rw - 1 - x, h = BAR;
  frame(x, y, wd, h); fill(x + 1, y + 1, wd - 2, h - 2, T.lcd);
  const f = mag.seek ?? (st.len ? Math.min(1, st.pos / st.len) : 0), time = `${mmss(f * st.len)} / ${mmss(st.len)}`, tw = textWidth(time);
  const tip = ui.hover?.tip && !/^mag(Seek|Song)/.test(ui.hover.id || '') ? ui.hover.tip : '';
  shadowText(fitText(tip || (ref ? `${ref.title} · ${ref.game}` : ''), wd - tw - 16), x + 5, y + 3, tip ? T.ink : T.lcdInk);
  shadowText(time, x + wd - 5 - tw, y + 3, T.lcdInk);
  dots(x + 5, y + 10, wd - 10, T.lcdDim); fill(x + 5, y + 10, Math.round((wd - 10) * f), 1, hot('magSeek') ? T.white : T.lcdInk);
  round(x, y, wd, h);
  seekRegion('magSeek', x + 5, y + 1, wd - 10, h - 2, w);
  if (ref && !tip && !(mag.issue && norm(songPage(ref.dir) ?? 1) === mag.at)) region(x + 4, y + 1, Math.min(wd - tw - 14, textWidth(`${ref.title} · ${ref.game}`)) + 2, 8, { id: 'magSong', cursor: 'pointer', click: () => go(songPage(ref.dir) ?? 1), wheel: onWheel });
  volumeBox(W - 2 - rw, y, vol, louder, w);
  langBox('magLang', W - 2 - rw + 2 * (SMALL.w + 1), y, lang, api.setLang);
}
// The volume: a slider that comes up over its button while the mouse is on either.
function volumeBox(x, y, vol, wheel, w) {
  if (!['magVol', 'magVolBox'].some((id) => hot(id) || ui.capture?.id === id)) return;
  const T = ui.T, wd = 15, h = 64, by = y - h + 1, top = by + 7, len = h - 16, ky = top + Math.round((1 - vol.v) * len);
  frame(x, by, wd, h, T.edge, 'button', T.face); fill(x + 1, by + 1, wd - 2, h - 2, T.face);
  fill(x + 6, top, 3, len + 2, T.edge); fill(x + 7, ky, 1, top + len + 1 - ky, vol.silent ? T.dim : T.lcdInk);
  fill(x + 3, ky - 1, 9, 4, T.edge); fill(x + 4, ky, 7, 2, T.white);
  const set = (m) => mag.api.setVolume(1 - (m.y - top) / len);
  region(x, by, wd, h, { id: 'magVolBox', cursor: 'pointer', tip: `${w.vol} ${Math.round(vol.v * 100)}`, down: set, move: set, wheel });
}
// The languages of the magazine and the main menu. One more: its name here, its flag below, its words in WORDS (here and in
// home.js), its article.<lang>.md files.
export const LANGS = { en: 'English', ru: 'Русский' };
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
const INKS = { w: WHITE, b: md(0, 1, 5), r: md(6, 0, 1) };
export function flag(lang, x, y) {
  fill(x - 1, y - 1, 13, 9, BLACK);
  FLAGS[lang].forEach((l, j) => [...l].forEach((c, i) => fill(x + i, y + j, 1, 1, INKS[c])));
}
