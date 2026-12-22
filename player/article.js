// The article about a game: songs/_games/<prefix>/article.en.md and article.ru.md, one story in sections. A section
// names the songs it is about; the magazine (magazine.js) sets them beside its text.
//
//   # Headline
//   > The standfirst: a sentence or two under the headline
//   % accent #0a56c4          the game's colour
//   % cover title.png         the picture of the opening page (m/cover.png, the title screen, is taken before it)
//   % plate KONAMI, 1994      a line of facts beside it, up to four
//   % credit Photos: ...      who took the photographs, in grey at the end
//   ## Section heading | song-dir song-dir ...
//   ![Caption](picture.png)   the caption only when it says what cannot be seen; else ![](picture.png)
//   Paragraphs, one a line.
//   [Box heading] text        a box beside the story
//   >> Words of a quote -- who said them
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
    waits.set(key, fetch(`songs/_games/${prefix}/article.${lang}.md`).then((r) => (r.ok ? r.text() : null)).then((t) => {
      const a = t && t.startsWith('#') ? parseArticle(t) : null;
      if (a) a.base = `songs/_games/${prefix}/`;
      articles.set(key, a);
      return a;
    }).catch(() => { waits.delete(key); return null; }));
  }
  return waits.get(key);
}

// The people of the magazine: songs/_people/index.json lists their folders, each with article.en.md and article.ru.md; the
// same format, with '% name Yuzo Koshiro', songs of any game and pictures of the games (sor1/sor1-round-1.png).
let people = null;
export async function loadPeople(lang) {
  people ??= fetch('songs/_people/index.json').then((r) => (r.ok ? r.json() : [])).catch(() => []);
  return (await Promise.all((await people).map(async (slug) => {
    const base = `songs/_people/${slug}/`;
    for (const l of [lang, 'en']) {
      const r = await fetch(`${base}article.${l}.md`).catch(() => null), t = r?.ok ? await r.text() : '';
      if (t.startsWith('#')) return Object.assign(parseArticle(t), { base: 'songs/_games/' });
    }
    return null;
  }))).filter(Boolean);
}
