// The article about a game: _games/<prefix>/article.en.md and article.ru.md, one story in sections. A section
// names the songs it is about; the magazine (magazine.js) sets them beside its text.
//
//   # Headline
//   > The standfirst: a sentence or two under the headline
//   % accent #0a56c4          the game's colour
//   % cover title.png         the picture of the opening page (m/cover.png, the title screen, is taken before it)
//   % plate KONAMI, 1994      a line of facts beside it, up to four
//   ## Section heading | song-dir song-dir ...
//   ![Caption](picture.png)   the caption only when it says what cannot be seen; else ![](picture.png)
//   ![](*mug)                 a sticker of the issue (_issues/<no>/art/st-mug.png) that the text runs round
//   ![Caption](+crew)         a picture of the issue put in whole, of any size: beside the text or across the page
//   Paragraphs, one a line.
//   [Box heading] text        a box beside the story
//   >> Words of a quote -- who said them
import { SONGS } from 'engine/songs.js';

// A request that did not get through is made again: a story without its pictures or names would be laid out on other pages.
export const ask = async (url, tries = 4) => { for (let k = 1; ; k++) try { return await fetch(url); } catch (e) { if (k >= tries) throw e; await new Promise((r) => setTimeout(r, 250 * k)); } };

export function parseArticle(md) {
  const a = { title: '', deck: '', accent: '#3a4f8c', cover: null, plates: [], sections: [] };
  let sec = null;
  for (const raw of md.split(/\r?\n/)) {
    const l = raw.trim();
    let m;
    if (!l) continue;
    if ((m = /^# (.+)/.exec(l))) a.title = m[1];
    else if ((m = /^> (.+)/.exec(l))) a.deck = a.deck ? a.deck + ' ' + m[1] : m[1];
    else if ((m = /^% (\w+) (.+)/.exec(l))) { if (m[1] === 'plate') a.plates.push(m[2]); else a[m[1]] = m[2]; }
    else if ((m = /^## ([^|]+)(?:\|(.*))?$/.exec(l))) a.sections.push(sec = { title: m[1].trim(), songs: (m[2] || '').trim().split(/\s+/).filter(Boolean), items: [] });
    else if (!sec) continue;
    else if ((m = /^!\[(.*)\]\(\*(.+)\)$/.exec(l))) sec.items.push({ kind: 'stick', caption: m[1], name: m[2] });
    else if ((m = /^!\[(.*)\]\(\+(.+)\)$/.exec(l))) sec.items.push({ kind: 'stick', whole: true, caption: m[1], name: m[2] });
    else if ((m = /^!\[(.*)\]\((.+)\)$/.exec(l))) sec.items.push({ kind: 'pic', caption: m[1], src: m[2] });
    else if ((m = /^\[([^\]]+)\] (.+)/.exec(l))) sec.items.push({ kind: 'box', title: m[1], text: m[2] });
    else if ((m = /^>> (.+?)(?: -- (.+))?$/.exec(l))) sec.items.push({ kind: 'quote', text: m[1], by: m[2] || '' });
    else sec.items.push({ kind: 'text', text: l });
  }
  return a;
}

const articles = new Map(); // prefix/lang -> article, null: being read or none
const waits = new Map();
export function loadArticle(prefix, lang) {
  const key = prefix + '/' + lang;
  if (!waits.has(key)) {
    articles.set(key, null);
    waits.set(key, ask(`${SONGS}_games/${prefix}/article.${lang}.md`).then((r) => (r.ok ? r.text() : null)).then((t) => {
      const a = t && t.startsWith('#') ? parseArticle(t) : null;
      if (a) a.base = `${SONGS}_games/${prefix}/`;
      articles.set(key, a);
      return a;
    }).catch(() => { waits.delete(key); return null; }));
  }
  return waits.get(key);
}

// A story that is not in a game's folder: about a person (_people/<slug>/, with '% name Yuzo Koshiro') or one of an issue's own
// pages (_issues/<no>/<page>.<lang>.md). Its songs are of any game, its pictures are named from the games' folder: sor1/sor1-round-1.png.
const others = new Map();
function loadOther(url) {
  if (!others.has(url)) others.set(url, ask(url).then((r) => (r.ok ? r.text() : '')).then((t) => (t.startsWith('#') ? Object.assign(parseArticle(t), { base: SONGS + '_games/' }) : null)).catch(() => { others.delete(url); return null; }));
  return others.get(url);
}
export const loadPerson = (slug, lang) => loadOther(`${SONGS}_people/${slug}/article.${lang}.md`);
export const loadRubric = (no, page, lang) => loadOther(`${SONGS}_issues/${no}/${page}.${lang}.md`);
