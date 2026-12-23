// An issue set in type: its stories put on pages of one size, 300 x 400 pixels. What is in the issue and how it looks is said
// in songs/_issues/<no>/issue.json; an issue without that file has the contents and its games, as the shelf lists them.
// Text runs beside the pictures, the songs of a section stand in one block; paint.js prints the pages.
import { md } from 'engine/pixel.js';
import { widthOf, breaker, linesOf, snapCss, loadPress } from 'engine/press.js';
import { SONGS } from 'engine/songs.js';
import { loadArticle, loadPerson, loadRubric } from './article.js';
import { WORDS } from './words.js';
import { INK, GREY, BLACK, WHITE, HEADS, headHeight, lookOf, dice } from './looks.js';

export const PAGE = { pw: 300, ph: 400, pad: 18, gap: 12, inner: 264, cols: 2, cw: 126, top: 24, bottom: 390 };
export const MAIN = md(1, 2, 5); // the contents' own colour: a story has its game's
export const LH = 12, PW = 124, PH = 86, MW = 150, MH = 104; // a line of text, a small picture and a middle one
const json = (url, none = {}) => fetch(url).then((r) => (r.ok ? r.json() : none)).catch(() => none);
export const slugOf = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

let sizes = {}, names = {}; // which pictures there are in the middle size; the songs' names in Russian
let shelf = null;
// The shelf: { issues: [{ no, released, title: {en, ru}, date, games: [prefix], people: [slug] }] }
export const loadShelf = () => (shelf ??= json(SONGS + '_issues/index.json', { issues: [] }));

export async function loadIssue(api, lang, no) {
  const def = (await loadShelf()).issues.find((x) => x.no === no), base = `${SONGS}_issues/${no}/`;
  const [own, cut, pics, ru] = await Promise.all([json(base + 'issue.json'), json(base + 'art/index.json'), json(SONGS + '_games/pictures.json'), json(SONGS + 'names.ru.json'), loadPress()]);
  sizes = Object.fromEntries(Object.entries(pics).map(([k, v]) => [`${SONGS}_games/${k}/`, new Set(v)]));
  names = ru;
  const refs = api.refs(), looks = own.looks || {};
  for (const r of refs) { // what a song may be called where its whole name does not fit; never by the name of another
    if (r.names) continue;
    const t = r.title, strip = (x) => x.replace(/^(?!Stage )(.+) \([^)]*\)$/, '$1'), same = new Set(refs.filter((x) => x !== r && x.game === r.game).flatMap((x) => [x.title, strip(x.title)])), bare = strip(t);
    r.names = [...new Set([t, t.replace(' Zone', ''), bare, bare.replace(' Zone', ''), t.replace(' Stage (', ' ('), t.replace(/ \(Part (\d)\)$/, ' $1'), t.replace(/ \(.*[Ss]hort.*\)$/, ' (short)'), t.split(' / ')[0].replace(/^[^:(]+: /, '')])].filter((x) => x === t || !same.has(x));
  }
  const flow = own.flow || [{ contents: 1 }, ...(def?.games || []).map((game) => ({ game })), ...(def?.people || []).map((person) => ({ person }))];
  const stories = (await Promise.all(flow.map(async (f) => {
    const key = f.game || f.person || f.page, read = f.game ? (l) => loadArticle(f.game, l) : f.person ? (l) => loadPerson(f.person, l) : f.page ? (l) => loadRubric(no, f.page, l) : null;
    if (!read) return null;
    const [here, en] = await Promise.all([read(lang), read('en')]), art = here || en;
    if (!art) return null;
    const own2 = f.game ? refs.filter((r) => api.prefix(r.dir) === f.game) : refs, look = { paper: 'cream', head: 'rule', ...looks[key] };
    const q = { f, art, songs: own2, name: f.game ? own2[0]?.game || key : art.name || art.title, prefix: f.game, person: !!f.person, rubric: !!f.page, look, accent: snapCss(look.accent || art.accent) };
    q.slug = f.game ? slugOf(q.name) : slugOf(f.person || f.page); // the words of a link are the English ones in every language
    q.slugs = (en || art).sections.map((s) => slugOf(s.title));
    return q;
  }))).filter(Boolean);
  return { no, def, own, base, cut, flow, stories, lang, refs };
}

export const urlOf = (art, src, m) => { // where a picture is: size 'm' the middle one, if there is one; a person's article names those of games: 'sor1/sor1-round-1.png'
  const k = src.lastIndexOf('/') + 1, dir = art.base + src.slice(0, k), name = src.slice(k).replace(/\.png$/, '');
  return !m ? `${dir}${name}.png` : sizes[dir]?.has(name) ? `${dir}m/${name}.png` : null;
};
export const titleOf = (px) => { const dir = `${SONGS}_games/${px}/`, n = ['title', 'cover', 'logo-1'].find((x) => sizes[dir]?.has(x)); return n ? `${dir}m/${n}.png` : null; }; // the title screen of any game
const coverName = (art) => (/cover$/.test(art.cover || '') ? art.cover : 'cover');
export const coverOf = (art) => urlOf(art, coverName(art), true) || (art.cover ? urlOf(art, art.cover) : null);

export function layout(set) {
  const { lang, stories, flow, own, base, cut } = set, G = PAGE, w = WORDS[lang], pages = [], pageOf = new Map(), startOf = new Map(), at = new Map(); // section -> page, story -> page, song -> page
  const page = (o = {}) => { const p = { items: [], songs: [], links: [], heads: [], look: 'cream', ...o }; pages.push(p); return p; };
  const issue = { G, lang, set, stories, pages, pageOf, startOf, at, art: (name) => `${base}art/${name}.png`, cut };
  const front = page({ cover: true, name: w.no(set.no) });
  if (own.cover) { // its lines lead to their stories, its tune plays
    for (const l of own.cover.lines) if (l.to) { const ls = l.text[lang] || l.text.en, f = l.face || 'bold', lw = Math.max(...ls.map((t) => widthOf(f, t))), up = f === 'h1' ? 22 : f === 'h2' ? 15 : 10; const [story, sec] = l.to.split('/'); front.links.push({ to: { story, sec }, x: l.align === 'right' ? l.x - lw : l.align === 'mid' ? l.x - (lw >> 1) : l.x, y: l.y - up, w: lw, h: up + (ls.length - 1) * (l.step || 12) + 3 }); }
    const s = own.cover.song, r = s && set.refs.find((x) => x.dir === s.dir), c = md(6, 1, 1);
    if (r) { front.items.push(['box', s.x, s.y, s.w, 19, c]); front.songs.push({ r, x: s.x, y: s.y, w: s.w, h: 19, look: 'one', tr: '', accent: c, label: s.label?.[lang] }); }
  }
  for (const f of flow) {
    const q = stories.find((x) => x.f === f);
    if (q) story(q, issue, page);
    else if (f.contents) contents(issue, page);
    else if (f.poster) page({ full: issue.art(f.poster), name: w.poster });
    else if (f.doors) doors(issue, page, f);
    else if (f.sheet) sheet(issue, page, f);
    else if (f.back) { if (pages.length % 2 === 0) page({ look: 'gift', name: '', bare: true, blank: true, stickers: f.fill }); page({ back: true, bare: true, name: '' }); } // the last page is a left one
  }
  for (const p of pages) if (p.fill) fillUp(p, issue);
  issue.order = stories.filter((q) => q.prefix).flatMap((q) => songsOf(q));
  return issue;
}
export const songsOf = (q) => q.art.sections.flatMap((s) => s.songs.map((d) => q.songs.find((r) => r.dir === d)).filter(Boolean));

// ---------- the contents: the games with their boxes on the left page, the rest on the right one ----------
function contents(issue, page) {
  const { G, stories, lang, cut, art, set } = issue, w = WORDS[lang], games = stories.filter((q) => q.prefix), rest = stories.filter((q) => !q.prefix), look = set.own.contents || {};
  let p = page({ name: w.issue, look: look.paper || 'cream', opens: true, contents: true }), y = 0;
  const head = (t) => { p.items.push(['band', 0, 0, G.pw, 40, MAIN], ['t', 'h1', t, (G.pw - widthOf('h1', t)) / 2 + 2 | 0, 31, BLACK], ['t', 'h1', t, (G.pw - widthOf('h1', t)) / 2 | 0, 29, WHITE]); p.band = 40; y = 47; };
  head(w.issue);
  const row = Math.min(54, Math.floor((G.bottom - 47) / Math.max(1, games.length)));
  for (const q of games) {
    if (y + 40 > G.bottom) { p = page({ name: w.issue, look: look.paper || 'cream', contents: true }); y = G.top; }
    const box = 'thumb-' + q.prefix, x = G.pad + 46, room = G.inner - 46 - 30, title = linesOf('body', q.art.title, () => room, true).slice(0, 2);
    p.links.push({ q, x: G.pad - 4, y: y - 1, w: G.inner + 8, h: row - 1 });
    if (cut[box] && row > 46) p.items.push(['pic', art(box), G.pad + 2, y + 1, 33, 46]); else p.items.push(['pic', coverOf(q.art), G.pad + 2, y + 2, 42, 29]);
    p.items.push(['t', 'h2', cutTo('h2', q.look.short || q.name, room + 6), x, y + 17, 'ink']);
    title.forEach((l, k) => p.items.push(['t', 'body', l, x, y + 30 + k * LH, 'grey']));
    p.items.push(['no', q, G.pad + G.inner, y + 17]);
    y += row;
  }
  if (!rest.length) return;
  p = page({ name: w.more, look: look.paper2 || look.paper || 'cream', opens: true, contents: true }); head(w.more);
  const list = [...rest];
  for (const e of issue.set.flow) if (e.doors) list.push({ doors: true, name: w.doors, art: { title: w.doorsSub } }); else if (e.sheet) list.push({ sheet: true, name: w.sheet, art: { title: w.sheetSub } });
  for (const q of list) {
    const l = linesOf('body', q.rubric || q.person ? q.art.title : q.art.title, () => 1e4, true);
    l[0] = cutTo('body', l[0], G.inner - 36);
    if (y + 24 > G.bottom - 80) break;
    const to = q.doors || q.sheet ? { special: q.doors ? 'doors' : 'sheet' } : { q };
    p.links.push({ ...to, x: G.pad - 4, y: y - 1, w: G.inner + 8, h: 24 });
    p.items.push(['t', 'bold', q.name, G.pad, y + 10, 'ink'], ...l.map((t) => ['t', 'body', t, G.pad, y + 21, 'grey']), ['no', to.special || q, G.pad + G.inner, y + 17]);
    y += 25;
  }
  const help = linesOf('body', w.help, () => G.inner - 14), h = 20 + help.length * LH + 5;
  y = Math.max(y + 2, G.bottom - h - (lookOf(p.look).foot || 0) - 4);
  p.items.push(['box', G.pad, y, G.inner, h, MAIN], ['t', 'bold', w.how, G.pad + 7, y + 13, MAIN], ...help.map((l, k) => ['t', 'body', l, G.pad + 7, y + 25 + k * LH, INK]));
}
const cutTo = (f, t, max) => { if (widthOf(f, t) <= max) return t; while (t && widthOf(f, t + '…') > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };

// ---------- pages one plays with ----------
function doors(issue, page, f) { // twenty-four doors, 4 x 6, a tune behind each: [[song, sticker], ...]
  const { G, startOf, pages, lang } = issue, w = WORDS[lang], p = page({ name: w.doors, look: f.paper || 'night', opens: true, special: 'doors' });
  startOf.set('doors', pages.length - 1);
  titled(p, G, w.doors, w.doorsSub, 'h2');
  const r = dice(24), left = f.doors.map((d, k) => k), mix = [];
  while (left.length) mix.push(left.splice(r(left.length), 1)[0]);
  p.doors = mix.map((k, i) => ({ no: k + 1, song: f.doors[k][0], st: f.doors[k][1], x: G.pad + 1 + (i % 4) * 66, y: 64 + (i / 4 | 0) * 54, w: 62, h: 50 }));
}
function sheet(issue, page, f) { // stickers to take
  const { G, startOf, pages, lang, cut } = issue, w = WORDS[lang], p = page({ name: w.sheet, look: f.paper || 'cream', opens: true, special: 'sheet' });
  startOf.set('sheet', pages.length - 1);
  titled(p, G, w.sheet, w.sheetSub, 'h2');
  p.sheet = [];
  let x = 12, y = 66, row = [];
  const flush = () => { const h = Math.max(...row.map((s) => s.h)), gap = (G.pw - 24 - row.reduce((n, s) => n + s.w, 0)) / Math.max(1, row.length); row.forEach((s) => { s.x += Math.round(gap * (s.k + 0.5)); s.y = y + ((h - s.h) >> 1); p.sheet.push(s); }); y += h + 5; row = []; x = 12; };
  for (const n of f.sheet) {
    const [sw, sh] = cut['st-' + n] || [0, 0];
    if (!sw) continue;
    if (x + sw > G.pw - 12 && row.length) flush();
    if (y + sh > G.ph - 8) continue;
    row.push({ n, w: sw, h: sh, x, k: row.length }); x += sw;
  }
  if (row.length && y + Math.max(...row.map((s) => s.h)) <= G.ph - 4) flush();
}
function titled(p, G, title, sub, face) {
  p.items.push(['t', face, title, (G.pw - widthOf(face, title)) >> 1, 32, 'acc']);
  linesOf('body', sub, () => G.inner, true).forEach((l, k) => p.items.push(['t', 'body', l, (G.pw - widthOf('body', l)) >> 1, 45 + k * 11, 'grey']));
}

// What is left empty at the foot of a page: its stickers stand there.
function fillUp(p, issue) {
  const { cut, G } = issue, foot = lookOf(p.look).foot || 0, floor = G.bottom - foot, rest = floor - p.end, list = p.fill.filter((n) => cut['st-' + n]);
  if (rest < 34 || !list.length) return;
  const base = floor + Math.min(9, foot >> 1), room = base - p.end - 6;
  let sum = 0; const row = [], big = room > 125 && p.big?.find((n) => cut['st-' + n]?.[1] <= room);
  if (big) { row.push([big, ...cut['st-' + big]]); sum = row[0][1]; }
  for (const n of list) { const [w, h] = cut['st-' + n]; if (h <= room && sum + w + 14 <= G.inner && row.length < (room > 90 ? 3 : 4) && n !== big) { if (big && row.length % 2) row.push([n, w, h]); else if (big) row.unshift([n, w, h]); else row.push([n, w, h]); sum += w; } }
  let x = G.pad + (G.inner - sum) / (row.length + 1);
  for (const [n, w, h] of row) { p.items.push(['st', issue.art('st-' + n), Math.round(x), base - h, w, h]); x += w + (G.inner - sum) / (row.length + 1); }
}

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

// ---------- a story ----------
export const timeW = () => widthOf('body', '0:00') + 5; // the place of the time in a song's line
// A story is set again more tightly where a run of pages on one paper ends on an almost empty one: first with small pictures,
// then with one picture a section, if that saves the page.
function story(q, issue, page) {
  const { pages } = issue, n0 = pages.length, tight = {}, sizeOf = () => pages.length - n0;
  let runs = tell(q, issue, page, tight), size = sizeOf();
  const again = () => { pages.length = n0; return tell(q, issue, page, tight); };
  for (let k = 0; k < runs.length; k++) for (const lv of [1, 2]) {
    if (tight[k] || runs[k].to - runs[k].from < 2 || runs[k].end > PAGE.top + 230) continue;
    tight[k] = lv; const r = again();
    if (sizeOf() < size) { runs = r; size = sizeOf(); } else { delete tight[k]; runs = again(); }
  }
}
function tell(q, issue, page, tight) {
  const { lang, cut, pages, pageOf, startOf, at: songAt } = issue, G = { ...issue.G }, { art, look } = q, w = WORDS[lang], quiz = !!art.quiz, loose = q.person || q.rubric; // loose: its songs are of any game
  const mean = quiz ? (t) => t : meanings(art, loose ? q.songs.filter((r) => art.sections.some((s) => s.songs.includes(r.dir))) : q.songs, lang), L = G.pad, R = G.pad + G.inner;
  const runs = [], level = () => tight[runs.length] || 0; let runStart = pages.length;
  let cur = look, sheets = 0, tuneNo = 0;
  const wear = (l) => { cur = l; G.bottom = issue.G.bottom - (lookOf(l.paper).foot || 0); };
  wear(look);
  const turnList = (list, k) => (list?.length ? list.map((_, i) => list[(i + k) % list.length]) : null); // the next page begins with another sticker
  if (look.poster && cut[look.poster]) page({ full: issue.art(look.poster), q, name: q.name });
  let p = page({ q, name: q.name, opens: true, look: cur.paper }), y = 0;
  startOf.set(q, pages.length - 1);
  let floats = [], queue = [], side = false; // what stands beside the text; what waits for its place there; whether the next one stands on the left
  const clear = () => Math.max(y, ...floats.map((f) => f.y1));
  const leave = () => { p.end = clear(); p.fill = turnList(cur.stickers || look.stickers, sheets * 2); p.big = turnList(cur.big || look.big, sheets++); };
  const newPage = () => { leave(); p = page({ q, name: q.name, look: cur.paper }); y = G.top; floats = []; };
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
    if (start && queue.length > 1 && b.pic && queue[1].pic) { const two = pair(b, queue[1]); if (y + two.h + 8 <= G.bottom) { queue.splice(0, 2); wide(two); settle(false); } return; }
    if (b.parts && y + b.h > G.bottom + 2) { queue[0] = b.parts[0]; tail = b.parts[1]; settle(start); return; } // no room for both: the songs go under the text
    if (G.inner - b.w < 84) { if (y + b.h <= G.bottom) wide(queue.shift()); return; } // no room for words beside it
    if (y + b.h <= G.bottom + 2) { float(queue.shift(), side); side = !side; }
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
        if (y + 3 * lh <= G.bottom && widthOf(face, text) > 3 * (z - a) && /[\p{L}\p{N}]/u.test(ch)) {
          p.items.push(['t', 'drop', ch, a, y + 2 * lh + 8, 'acc']);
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
  const plates = (list, px, py, pw2) => { // of one height; its height
    const ls = list.map((f) => linesOf('bold', f, () => pw2 - 8)), n = Math.max(...ls.map((l) => l.length)), h = n * LH + 5;
    ls.forEach((l, i) => {
      const x = px + i * (pw2 + 4);
      p.items.push(['plate', x, py, pw2, h]);
      l.forEach((t, k) => p.items.push(['t', 'bold', t, x + ((pw2 - widthOf('bold', t)) >> 1), py + 12 + k * LH + (((n - l.length) * LH) >> 1), INK]));
    });
    return h;
  };
  const facts = () => {
    const counts = {};
    for (const r of q.songs) if (r.composer) counts[r.composer] = (counts[r.composer] || 0) + 1;
    return [...art.plates, ...(loose ? [] : [Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0].replace(/^Sega Sound Team \((.*) and others\)$/, '$1'), w.tunes(q.songs.length)])].filter(Boolean);
  };
  const band = (h) => { p.items.push(['band', 0, 0, G.pw, h, q.accent]); p.band = h; y = h + 9; };
  const named = () => { // the name on a band of its colour
    const big = linesOf('h1', q.name, () => G.inner, true), nf = big.length === 1 ? 'h1' : 'h2', nl = nf === 'h1' ? 26 : 19, title = nf === 'h1' ? big : linesOf('h2', q.name, () => G.inner, true);
    band(title.length * nl + 12);
    title.forEach((l, k) => { const tx = (G.pw - widthOf(nf, l)) >> 1, ty = 6 + (k + 1) * nl - (nf === 'h1' ? 4 : 3); p.items.push(['t', nf, l, tx + 2, ty + 2, BLACK], ['t', nf, l, tx, ty, WHITE]); });
  };
  const headline = () => { write('h2', art.title, 17, 'acc', { up: 4 }); y += 2; write('body', art.deck, LH + 1, 'grey'); y += 6; };

  // ---------- the opening
  if (q.rubric) { // what the page is called on a small tag, the headline across, the standfirst in the middle
    const tw = widthOf('bold', q.name), ls = linesOf('h1', art.title, () => G.inner, true), small = ls.length > 2, face = small ? 'h2' : 'h1', step = small ? 18 : 25;
    y = 17;
    p.items.push(['tag', (G.pw - tw) / 2 - 8 | 0, y, tw + 16, 15, q.accent], ['t', 'bold', q.name, (G.pw - tw) >> 1, y + 11, WHITE]); y += 20;
    for (const l of small ? linesOf('h2', art.title, () => G.inner, true) : ls) { p.items.push(['t', face, l, (G.pw - widthOf(face, l)) >> 1, y + step - 4, 'acc']); y += step; }
    y += 3;
    for (const l of linesOf('body', art.deck, () => G.inner - 24, true)) { p.items.push(['t', 'body', l, (G.pw - widthOf('body', l)) >> 1, y + 9, 'grey']); y += LH + 1; }
    y += 7;
  } else if (cut['box-' + q.prefix]) { // the game's box, its logo above, its title screen and the facts beside
    const [bw, bh] = cut['box-' + q.prefix], logo = cut['logo-' + q.prefix], left = pages.length % 2 === 0, bx = left ? L + 2 : R - bw - 2, sx = left ? R - PW - 2 : L + 2;
    if (logo) { band(logo[1] + 12); p.items.push(['st', issue.art('logo-' + q.prefix), (G.pw - logo[0]) >> 1, 6, ...logo]); } else named();
    y += 1;
    p.items.push(['boxed', issue.art('box-' + q.prefix), bx, y, bw, bh]);
    let sy = y + 1;
    if (coverOf(art)) { p.items.push(['pic', coverOf(art), sx, sy + 1, PW, PH]); sy += PH + 8; }
    for (const t of facts()) { const h = LH * linesOf('bold', t, () => PW - 4).length + 5; if (sy + h > y + bh + 4) break; sy += plates([t], sx - 2, sy, PW + 4) + 3; }
    y += bh + 9;
    headline();
  } else {
    named();
    // the title screen as large as it can be, the facts in twos under it, without the number of tunes when that is too much
    const all = facts(), twos = (fs) => fs.reduce((h, f, k) => (k % 2 ? h : h + 8 + LH * Math.max(...fs.slice(k, k + 2).map((t) => linesOf('bold', t, () => (fs[k + 1] ? 116 : 244)).length))), 0);
    const head = linesOf('h2', art.title, () => G.inner, true).length * 17 + 4, less = [all, all.slice(0, -1)].find((fs) => fs.length && y + 178 + twos(fs) + head <= G.bottom);
    const large = less && urlOf(art, coverName(art) + '2', true), src = large || coverOf(art);
    if (large) {
      const px = (G.pw - 248) >> 1;
      p.items.push(['pic', src, px, y, 248, 172]);
      y += 178;
      for (let k = 0; k < less.length; k += 2) y += plates(less.slice(k, k + 2), px - 2, y, less[k + 1] ? 124 : 252) + 3;
    } else {
      if (src) { const [cw, ch] = src.includes('/m/') ? [MW, MH] : [PW, PH]; float({ w: cw + 4, h: ch + 4, draw: (pg, px, py) => pg.items.push(['pic', src, px + 2, py + 2, cw, ch]) }, true); }
      const [fa, fz] = beside(20), long = Math.max(0, ...all.join(' ').split(' ').map((t) => widthOf('bold', t)));
      if (long <= fz - fa - 8) for (const f of all) y += plates([f], fa, y, fz - fa) + 2;
      else { // a word would break in two beside the picture: in twos under it
        y = clear() + 2;
        for (let k = 0; k < all.length; k += 2) y += plates(all.slice(k, k + 2), L, y, all[k + 1] ? (G.inner - 4) >> 1 : G.inner) + 3;
      }
      y += 3;
    }
    const wide1 = beside(17)[1] - beside(17)[0], word = Math.max(...art.title.split(' ').map((x) => widthOf('h2', x)));
    if (word > wide1 || linesOf('h2', art.title, () => wide1, true).length * 17 > clear() - y + 20) y = clear() + 1;
    headline();
  }

  // ---------- the blocks
  // the players of a section: one block, narrow under a picture or as wide as the page
  const tr = (r) => (lang === 'ru' && !quiz && names[r.dir] !== r.title && names[r.dir]) || '';
  const hidden = new Map();
  const note = (r, px, py, pw2, h, face) => { p.songs.push({ r, q, x: px, y: py, w: pw2, h, look: face, tr: tr(r), hide: hidden.get(r) }); if (!loose || !songAt.has(r.dir)) songAt.set(r.dir, pages.length - 1); };
  const fits = (r, wd) => widthOf('bold', r.title) + widthOf('body', tr(r)) + 8 <= wd - 23 - timeW(); // on one line with what it means and the time
  const block = (list, wd) => {
    if (quiz) list.forEach((r) => { if (!hidden.has(r)) hidden.set(r, w.tune(++tuneNo)); });
    if (list.length === 1) {
      const [r] = list, flat = wd > MW + 4 && fits(r, wd), h = tr(r) && !flat ? 30 : 19;
      return { w: wd, h, songs: list, draw: (pg, px, py) => { pg.items.push(['box', px, py, wd, h, q.accent]); note(r, px, py, wd, h, flat ? 'line' : 'one'); } };
    }
    const full = wd > MW + 60, two = lang === 'ru' && list.some(tr) && !(full && list.every((r) => fits(r, wd - 4))), rh = two ? 24 : 13, cols = full && lang !== 'ru' && list.length > 3 && wd >= 250 ? 2 : 1, rows = Math.ceil(list.length / cols), h = 15 + rows * rh + 3;
    return { w: wd, h, songs: list, draw: (pg, px, py) => {
      pg.items.push(['box', px, py, wd, h, q.accent], ['r', px + 1, py + 1, wd - 2, 13, q.accent], ['t', 'bold', quiz ? w.secret : w.listen, px + 7, py + 11, WHITE]);
      list.forEach((r, k) => note(r, px + 2 + Math.floor(k / rows) * ((wd - 4) / cols | 0), py + 15 + (k % rows) * rh, (wd - 4) / cols | 0, rh, two ? 'two' : full && lang === 'ru' ? 'long' : 'row'));
    } };
  };
  const card = (title, text, wd) => { // facts beside the story
    const hd = linesOf('bold', title, () => wd - 14), bl = linesOf('body', text, () => wd - 14), h = 5 + hd.length * 12 + bl.length * LH + 5;
    return { w: wd, h, wide: () => card(title, text, G.inner), draw: (pg, px, py) => {
      pg.items.push(['box', px, py, wd, h, q.accent]);
      hd.forEach((l, k) => pg.items.push(['t', 'bold', l, px + 7, py + 14 + k * 12, q.accent]));
      bl.forEach((l, k) => pg.items.push(['t', 'body', l, px + 7, py + 14 + hd.length * 12 + k * LH, INK]));
    } };
  };
  const pic = (i, small) => {
    const m = !small && !level() && urlOf(art, i.src, true), [iw, ih] = m ? [MW, MH] : [PW, PH], url = m || urlOf(art, i.src), cap = i.caption ? linesOf('body', i.caption, () => iw + 4, true) : [];
    return { pic: i, w: iw + 4, h: ih + 4 + (cap.length ? cap.length * LH + 3 : 0), draw: (pg, px, py) => { pg.items.push(['pic', url, px + 2, py + 2, iw, ih]); cap.forEach((l, k) => pg.items.push(['t', 'body', l, px + 1, py + ih + 13 + k * LH, 'grey'])); } };
  };
  const pair = (a, b) => {
    const caps = [a, b].map((i) => (i.pic.caption ? linesOf('body', i.pic.caption, () => PW + 4, true) : [])), n = Math.max(caps[0].length, caps[1].length), gp = Math.min(12, G.inner - 2 * PW - 8);
    return { w: 2 * PW + 8 + gp, h: PH + 4 + (n ? n * LH + 3 : 0), draw: (pg, px, py) => { [a, b].forEach((i, k) => {
      const at = k ? px + PW + 6 + gp : px + 2;
      pg.items.push(['pic', urlOf(art, i.pic.src), at, py + 2, PW, PH]);
      caps[k].forEach((l, j) => pg.items.push(['t', 'body', l, at - 1, py + PH + 13 + j * LH, 'grey']));
    }); } };
  };
  const loner = (name, caption) => { // a sticker the text runs round
    const [sw, sh] = cut['st-' + name], cap = caption ? linesOf('body', caption, () => Math.max(sw, 96), true) : [], bw = cap.length ? Math.max(sw, 96) : sw, b = { w: bw, h: sh + (cap.length ? cap.length * LH + 3 : 0), stick: true, wide: () => b, draw: (pg, px, py) => { pg.items.push(['st', issue.art('st-' + name), px + ((bw - sw) >> 1), py, sw, sh]); cap.forEach((l, k) => pg.items.push(['t', 'body', l, px, py + sh + 10 + k * LH, 'grey'])); } };
    return b;
  };

  // ---------- the sections
  const spare = [];
  let opening = true, lone = 0;
  art.sections.forEach((s, si) => {
    const own = look.sections?.[q.slugs[si]], next = own ? { ...look, ...(typeof own === 'string' ? { paper: own } : own) } : look;
    const songs = s.songs.map((d) => q.songs.find((r) => r.dir === d)).filter(Boolean), texts = s.items.filter((i) => i.kind === 'text'), pics = s.items.filter((i) => i.kind === 'pic');
    const most = q.person ? 4 : level() > 1 ? 1 : 2; // the story of a person shows more: people and things that no game shows
    spare.push(...pics.slice(most));
    if (next.paper !== cur.paper) { // another paper: another page
      y = clear();
      if (opening) wear(next); else { leave(); runs.push({ from: runStart, to: pages.length, end: p.end, foot: G.bottom }); runStart = pages.length; wear(next); p = page({ q, name: q.name, look: cur.paper }); y = G.top; floats = []; }
    } else cur = next;
    // the heading, with at least three lines under it; beside a picture that is still going on when there is room
    const kind = cur.head, H = HEADS[kind] || HEADS.rule, max = (wd) => wd - H.l - H.r;
    let [ha, hz] = [L, R], ls = linesOf('h2', s.title, () => max(G.inner), true);
    if (clear() > y) {
      const [a, z] = beside(17), fit = Math.max(...s.title.split(' ').map((x) => widthOf('h2', x))) <= max(z - a);
      if (!fit || clear() - y < 26 || z - a < 100) y = clear(); else { ls = linesOf('h2', s.title, () => max(z - a), true); [ha, hz] = [a, z]; }
    }
    if (!opening) y += y > G.top ? 6 : 0;
    if (y + headHeight(kind, ls.length) + 2 * LH > G.bottom) { newPage(); [ha, hz] = [L, R]; ls = linesOf('h2', s.title, () => max(G.inner), true); }
    pageOf.set(s, pages.length - 1);
    p.items.push(['head', kind, ha, y, hz - ha, ls, q.accent]);
    p.heads.push({ q, s, si, x: ha, y, w: Math.min(hz - ha, Math.max(...ls.map((l) => widthOf('h2', l))) + H.l + H.r), h: H.a + ls.length * H.lh + 4 });
    y += headHeight(kind, ls.length);
    // the songs: under the first picture when the text beside is long enough for both, else under the text
    const NW = MW + 4, room = G.inner - NW - 9;
    const tall = texts.reduce((n, i) => n + Math.ceil(widthOf('body', mean(i.text, true)) * 1.12 / room) * LH + 2, 0);
    const first = pics.length ? pic(pics[0]) : null, list = songs.length ? block(songs, NW) : null;
    tail = null;
    let stack = null;
    const twin = pics.length > 1 && first.h + pic(pics[1]).h + 12 > tall; // too little text for both: they stand side by side
    if (twin) queue.push(...pics.slice(0, 2).map((i) => pic(i)));
    if (list && first && !twin && songs.length < 7 && first.h + 5 + list.h <= tall + 14) stack = { w: NW, h: first.h + 5 + list.h, parts: [first, list], draw: (pg, px, py) => { first.draw(pg, px, py); list.draw(pg, px, py + first.h + 5); } };
    else if (list && (!first || twin) && list.h <= tall - LH) { if (twin) queue.push(list); else queue.unshift(list); }
    else tail = list;
    const pics2 = (twin ? pics.slice(2, most) : pics.slice(0, most)).map((i) => pic(i));
    if (stack) pics2[0] = stack;
    const items = []; // a box stands beside the paragraph before it, so it waits from that one's start
    const tooWide = (i) => widthOf('body', mean(i.text, true)) > 9 * (NW - 14); // it stands across the page, after its paragraph
    for (const i of s.items) if (i.kind === 'box' && items.at(-1)?.kind === 'text' && !tooWide(i)) items.splice(-1, 0, i); else items.push(i);
    if (!pics.length && !s.items.some((i) => i.kind === 'stick' || i.kind === 'box') && !loose && cur.lone?.length && tall > 70) { // no picture at all: somebody from the game keeps the text company
      const n = cur.lone[lone++ % cur.lone.length], at = texts.length > 1 ? items.indexOf(texts[1]) : 0;
      if (cut['st-' + n]) items.splice(Math.max(0, at), 0, { kind: 'stick', name: n, caption: '' });
    }
    items.forEach((i) => {
      if (i.kind === 'pic') { if (pics2.length && !(twin && pics.indexOf(i) < 2)) queue.push(pics2.shift()); }
      else if (i.kind === 'stick') { if (cut['st-' + i.name]) queue.push(loner(i.name, i.caption)); }
      else if (i.kind === 'text') {
        write('body', mean(i.text), LH, 'ink', { drop: opening, just: true });
        opening = false;
        y += 2;
      } else if (i.kind === 'box') {
        const said = mean(i.text), b = card(i.title, said, NW), full = widthOf('body', said) > 9 * (b.w - 14);
        if (!full) queue.push(b);
        else if (b.wide().h > G.bottom - G.top) { write('bold', i.title, 13, 'acc'); write('body', said, LH, 'ink', { just: true }); } else wide(b.wide());
      } else if (i.kind === 'quote') {
        const ww = Math.min(G.inner, 230), ql = linesOf('deck', lang === 'ru' ? `«${i.text}»` : `“${i.text}”`, () => ww), by = i.by ? linesOf('body', i.by, () => ww) : [];
        wide({ w: ww, h: ql.length * 15 + by.length * LH + 4, draw: (pg, px, py) => {
          pg.items.push(['r', px - 8, py + 1, 3, ql.length * 15 + by.length * LH, 'acc']);
          ql.forEach((l, k) => pg.items.push(['t', 'deck', l, px, py + 12 + k * 15, 'acc']));
          by.forEach((l, k) => pg.items.push(['t', 'body', l, px, py + 11 + ql.length * 15 + k * LH, 'grey']));
        } });
      }
    });
    // the songs and the pictures stay in their own section
    for (let k = 0; k < queue.length;) {
      if (queue[k].parts) { tail = queue[k].parts[1]; queue[k] = queue[k].parts[0]; } else if (queue[k].songs) tail = queue.splice(k, 1)[0];
      else if (queue[k].stick) { const b = queue.splice(k, 1)[0]; if (clear() + b.h + 8 <= G.bottom && G.bottom - clear() < 190) wide(b); } // the page has few stickers' worth of room left, or it goes without
      else if (!queue[k].pic) wide(queue.splice(k, 1)[0].wide()); else k++;
    }
    if (queue.length > 1) { // two pictures still waiting: here, unless that leaves much of the page empty
      const two = pair(queue[0], queue[1]);
      if (clear() + two.h + 8 <= G.bottom || G.bottom - clear() < 70) { queue.splice(0, 2); wide(two); }
    }
    let last = null; // the only picture of the section: when there is no place before the songs, perhaps after them
    const place = (b, few) => { // under the text, smaller if need be, or at the top of the next page when little of this one is left
      const v = [b, pic(b.pic, true)].find((x) => clear() + x.h + 8 <= G.bottom) || (G.bottom - clear() < few ? b : null);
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
  p.items.push(['r', R - 6, Math.min(y - 8, G.bottom - 6), 6, 6, 'acc']);
  const rest = spare.map((i) => pic(i));
  while (rest.length > 1 && y + PH + 8 <= G.bottom) wide(pair(rest.shift(), rest.shift()));
  if (rest.length === 1 && y + rest[0].h + 4 <= G.bottom) wide(rest[0]);
  leave(); runs.push({ from: runStart, to: pages.length, end: p.end, foot: G.bottom });
  return runs;
}
