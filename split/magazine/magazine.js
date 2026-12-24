// The magazine: issues of about a hundred pages on a shelf, each with its own cover. One canvas, the pixels, colours and
// buttons of the engine's kit (gui.js, press.js); a page is always 300 x 400 pixels, only their size on the screen changes.
// layout.js puts an issue on pages, paint.js prints them, leaf.js turns them, looks.js has the papers, desk.js the blocks beside the book.
import { ui, fill, region, hot, shadowText } from 'engine/gui.js';
import { md, textWidth } from 'engine/pixel.js';
import { widthOf, print, shade, evenTone, gradient, loadPress } from 'engine/press.js';
import { SONGS } from 'engine/songs.js';
import { LANGS } from 'engine/lang.js';
import { WORDS } from './words.js';
import { PAGE, MAIN, loadShelf, loadIssue, layout, titleOf } from './layout.js';
import { paintPage, forget, isPrinted, playerFace, picture, outlined, warm } from './paint.js';
import { drawLeaves, drawCorner } from './leaf.js';
import { SIDE, BAR, sidePanel, drawBar, drawTip, letItSnow } from './desk.js';
import { BLACK, WHITE, GOLD } from './looks.js';

let mag = null;
const ON_DESK = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // where issues are made, those that are not out open too

// api: refs() all songs [{dir, title, game}], state() {dir, playing, pos, len} (seconds), play(dir, hidden) (hidden: what to call
// it instead of its name), open(dir) goes on playing if a song plays, toggle(), seek(0..1), rustle() the sound of a page,
// prefix(dir), lang(), setLang(l), busy() a dialog is open, volume() {v: 0..1, silent}, setVolume(v), mute(), settings(),
// close() out of the magazine, where there is something behind it; links: the address in the browser follows the pages; at(): the song whose story to open on
export const magazineOpen = () => !!mag;
export function openMagazine(api) {
  if (mag) return;
  mag = { api, at: 0, issue: null, lang: null, no: null, view: 'book', flip: null, seek: null, pan: 0, panNow: 0, still: matchMedia('(prefers-reduced-motion: reduce)').matches, eased: new Map(), last: 0, dt: 0, busy: false, list: null, secret: null, want: null, shelf: null, shelfAt: 0 };
  ui.pick = pickScale;
  window.dispatchEvent(new Event('resize'));
  Promise.all([loadShelf(), loadPress()]).then(([d]) => { // the shelf needs the letters too
    if (!mag) return;
    mag.shelf = d.issues;
    const p = api.links ? parse(location.hash) : {};
    if (p.lang && p.lang !== api.lang()) api.setLang(p.lang);
    const last = d.issues.findLast((x) => x.released) || d.issues[0];
    if (p.shelf) { mag.view = 'shelf'; mag.no = last?.no; } else mag.no = canOpen(p.no) ? p.no : last?.no;
    mag.want = p;
  });
  window.addEventListener('keydown', onKey, true);
  if (api.links) window.addEventListener('popstate', onAddress);
  ui.cv.style.touchAction = 'none';
  for (const ev of FINGER) ui.cv.addEventListener(ev, touch, { passive: false });
}
const FINGER = ['touchstart', 'touchmove', 'touchend'];
export function closeMagazine() { // the editor shows its own screen again
  if (!mag) return;
  window.removeEventListener('keydown', onKey, true); window.removeEventListener('popstate', onAddress);
  for (const ev of FINGER) ui.cv.removeEventListener(ev, touch);
  letItSnow(false, [], []); forget();
  ui.cv.style.touchAction = ''; ui.pick = null; mag = null;
  window.dispatchEvent(new Event('resize'));
}
const canOpen = (no) => { const x = mag.shelf?.find((q) => q.no === no); return !!x && (x.released || ON_DESK); };

// ---------- the size ----------
// The largest whole scale at which two pages fit; if one page alone could be much larger, one. A window too low for a page moves it up and down.
function pickScale(dw, dh) {
  const wide = Math.floor(dw / (PAGE.pw + 4));
  if (ui.book) return Math.max(1, Math.min(ui.book, wide));
  const two = Math.floor(Math.min(dw / (2 * PAGE.pw + 6), dh / (PAGE.ph + 6))), one = Math.floor(Math.min(wide, dh / (PAGE.ph + BAR + 8)));
  const best = two >= 2 && one - two < 2 ? two : Math.max(one, two);
  return Math.max(1, best >= 2 ? best : Math.min(2, wide));
}
function room() { // where the book, the blocks and the line at the bottom stand
  const { W, H } = ui, G = PAGE, two = W >= 2 * G.pw + 4, bw = two ? 2 * G.pw : G.pw, side = W >= bw + SIDE + 22, below = !side && H >= G.ph + 306;
  const h = side || below ? H : H - BAR - 4, free = Math.max(0, G.ph + 8 - h);
  const bx = !side || (W - bw) >> 1 >= SIDE + 16 ? (W - bw) >> 1 : W - bw - ((W - bw - SIDE - 12) >> 1);
  mag.pan = Math.max(0, Math.min(free, mag.pan));
  const by = free ? 4 - Math.round(Math.min(free, mag.panNow)) : below ? (H - G.ph - 290) >> 1 : (h - G.ph) >> 1;
  return { two, bw, bx, by, side, below, free, h, px: side ? Math.max(6, bx - SIDE - 12 - (bx > SIDE * 2 ? 8 : 0)) : (W - SIDE) >> 1 };
}

// ---------- addresses: #1, #1/sonic-3d-blast, #1/sonic-3d-blast/knuckles-comes-home, #1/p12, #shelf; #ru/1/... in Russian ----------
function parse(hash) {
  const a = decodeURIComponent(hash.replace(/^#\/?/, '')).split('/').filter(Boolean), out = {};
  if (Object.hasOwn(LANGS, a[0])) out.lang = a.shift();
  if (a[0] === 'shelf') out.shelf = true; else if (/^\d+$/.test(a[0] || '')) { out.no = +a[0]; out.story = a[1]; out.sec = a[2]; }
  return out;
}
function pageAt({ story, sec }) { // the page an address speaks of
  const { issue } = mag;
  if (!story) return 0;
  if (/^p\d+$/.test(story)) return +story.slice(1) - 1;
  if (story === 'contents') return issue.pages.findIndex((p) => p.contents);
  const q = issue.stories.find((x) => x.slug === story), k = q && sec ? q.slugs.indexOf(sec) : -1, s = q?.art.sections[k];
  return (s ? issue.pageOf.get(s) : issue.startOf.get(q)) ?? 0;
}
const base = () => `${mag.lang === 'en' ? '' : mag.lang + '/'}${mag.no}`;
function addressOf(at) { // of the open pages: the one they were opened by, a story that begins here, or the first heading here
  if (mag.pin?.at === at) return `${base()}/${mag.pin.path}`;
  const { issue } = mag, open = [at, at + 1].filter((i) => i >= at && (issue.two || i === at)).map((i) => [i, issue.pages[i]]).filter(([, p]) => p);
  if (!open.length || open.some(([, p]) => p.cover)) return base();
  for (const [i, p] of open) {
    if (p.contents) return base() + '/contents';
    if (p.opens && p.q) return `${base()}/${p.q.slug}`;
    if (p.heads[0]) return addressTo(p.heads[0]);
    if (!issue.two || i > at) break;
  }
  return `${base()}/p${open[0][0] + 1}`;
}
const addressTo = (h) => `${base()}/${h.q.slug}/${h.q.slugs[h.si] || ''}`;
function tellAddress(push) {
  if (!mag.api.links) return;
  const a = '#' + (mag.view === 'shelf' ? 'shelf' : addressOf(mag.at));
  if (a !== location.hash) history[push ? 'pushState' : 'replaceState'](null, '', a);
}
function onAddress() { // back and forward, or an address typed in
  const p = parse(location.hash), { api } = mag;
  if (p.shelf) { mag.view = 'shelf'; return; }
  mag.view = 'book';
  if (p.lang && p.lang !== api.lang()) { api.setLang(p.lang); mag.want = p; }
  if (p.no && p.no !== mag.no && canOpen(p.no)) { mag.no = p.no; mag.want = p; } else if (mag.issue && !mag.want) { go(pageAt(p), { quiet: true }); if (p.story) pin(p); } else if (!mag.issue) mag.want = p;
}
// ---------- turning pages ----------
const norm = (p) => (mag.issue.two ? (p % 2 ? p : p - 1) : p); // the page on the left: the cover is alone on the right
function go(p, { push, quiet, to: named } = {}) { // named: the address it was asked by
  if (!mag?.issue) return;
  mag.view = 'book';
  const to = norm(Math.max(0, Math.min(mag.issue.pages.length - 1, p)));
  if (to !== mag.at) {
    mag.flip = mag.still ? null : { from: mag.at, to, t0: 0 }; // the sound comes with the first leaf
    if (mag.still) mag.api.rustle();
    mag.at = to; mag.pan = mag.panNow = 0;
  }
  mag.pin = null; if (named?.story) pin(named);
  if (!quiet) tellAddress(push);
}
const jump = (p) => go(p, { push: true });
const lastAt = () => norm(mag.issue.pages.length - 1);
function turn(d) {
  if (!mag?.issue) return;
  if (mag.view === 'shelf') { mag.pan = Math.max(0, mag.pan + d * 160); return; }
  const to = mag.at + d * (mag.issue.two ? 2 : 1);
  if (to >= (mag.issue.two ? -1 : 0) && to <= lastAt()) go(Math.max(0, to));
}
function toShelf() { mag.view = 'shelf'; mag.pan = mag.panNow = 0; if (mag.api.links && location.hash !== '#shelf') history.pushState(null, '', '#shelf'); }
function openIssue(no) { mag.view = 'book'; mag.pan = mag.panNow = 0; if (mag.no === no && mag.issue) jump(0); else { mag.no = no; mag.want = { no }; } }
let wheelAt = 0;
function onWheel(e) {
  const d = e.deltaY + e.deltaX, now = performance.now(), { free } = room();
  if (mag.view === 'shelf') { mag.pan = Math.max(0, mag.pan + Math.sign(d) * 24); return; }
  if (free && (d > 0 ? mag.pan < free : mag.pan > 0)) { mag.pan += Math.sign(d) * 24; wheelAt = now; return; } // first the rest of the page
  if (now - wheelAt < 160 || Math.abs(d) < 8) return;
  wheelAt = now;
  turn(d > 0 ? 1 : -1);
}
function onKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || mag.api.busy()) return;
  const pan = (d) => { if (room().free || mag.view === 'shelf') mag.pan += d * 40; else turn(d); };
  const act = { Escape: () => { if (mag.view === 'shelf') { mag.view = 'book'; tellAddress(); } else mag.api.close?.(); }, ' ': () => { if (!e.repeat) mag.api.toggle(); }, ArrowRight: () => turn(1), PageDown: () => turn(1), ArrowLeft: () => turn(-1), PageUp: () => turn(-1),
    ArrowDown: () => pan(1), ArrowUp: () => pan(-1), Home: () => jump(1), End: () => jump(1e9) }[e.key];
  if (act) { e.preventDefault(); act(); }
  e.stopImmediatePropagation();
}
let finger = null;
function touch(e) { // a finger drawn across turns the page, along it moves a page that is too tall
  const t = e.changedTouches[0], k = ui.W / ui.cv.getBoundingClientRect().width;
  if (e.type === 'touchstart') { finger = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, pan: mag.pan, moved: false } : null; return; }
  if (!finger) return;
  const dx = (t.clientX - finger.x) * k, dy = (t.clientY - finger.y) * k;
  if (Math.abs(dx) + Math.abs(dy) > 8) finger.moved = true;
  if (e.type === 'touchmove') { if (Math.abs(dy) > Math.abs(dx) && (room().free || mag.view === 'shelf')) mag.pan = mag.panNow = Math.max(0, finger.pan - dy); return; }
  if (finger.moved) { e.preventDefault(); if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1); } // it was no click
  finger = null;
}
// ---------- every frame ----------
export function drawMagazine() {
  const t1 = performance.now(); mag.dt = Math.min(0.05, (t1 - mag.last) / 1000); mag.last = t1; mag.busy = false; mag.panNow = glide('pan', mag.pan, 16);
  const T = ui.T, { W, H } = ui, { api } = mag, st = api.state(), lang = api.lang(), w = WORDS[lang], r = room();
  // the desk
  fill(0, 0, W, H, T.bg);
  fill(0, 0, W, H, evenTone(ui.g, BLACK));
  region(0, 0, W, H, { block: true, wheel: onWheel });
  const key = `${lang} ${mag.no}`;
  if (mag.no && mag.key !== key) {
    mag.key = key;
    loadIssue(api, lang, mag.no).then((set) => { if (mag?.key === key) lay(set, lang, w); });
  }
  if (mag.issue && mag.issue.two !== r.two) { mag.issue.two = r.two; forget(); mag.flip = null; mag.at = norm(Math.max(0, mag.at + (r.two ? 0 : 1))); }
  const tops = [], keepOut = [];
  if (mag.view === 'shelf') drawShelf(r, w, lang); else if (mag.issue) { const b = drawBook(r, st, w); tops.push(...b.tops); keepOut.push(...b.keep); } else shadowText(w.load, (W - textWidth(w.load)) >> 1, H >> 1, T.ink);
  const d = desk(st, w, r);
  if (r.side || r.below) {
    const list = sidePanel(d, r.px, r.side ? 4 : r.by + PAGE.ph + 6, r.side ? H - 8 : H - r.by - PAGE.ph - 10);
    tops.push(...list); const y0 = list[0][1]; keepOut.push(...list.map(([x, y, tw], k) => [x, y, tw, (list[k + 1]?.[1] ?? y0 + list.tall) - y - (list[k + 1] ? 6 : 0)]));
    if (!api.busy()) drawTip(ui.hover?.tip);
  } else { drawBar(d); keepOut.push([0, H - BAR - 3, W, BAR + 3]); }
  letItSnow(!mag.still && !api.busy(), keepOut, tops);
}
export const state = () => mag; // for a look inside from the console
export const moving = () => !!(mag?.flip || mag?.busy); // it has to be drawn every frame
// The issue laid out (again): the same place stays open.
function lay(set, lang, w) {
  const was = mag.issue, same = was && was.set.no === set.no, spot = same && spotOf(was);
  set.words = w;
  mag.lang = lang; mag.flip = null; forget();
  const issue = mag.issue = layout(set);
  issue.two = room().two;
  const count = {};
  for (const p of issue.pages) { const k = p.cover ? 'cover' : p.contents ? 'contents' : p.q?.slug || (p.back ? 'back' : 'page'); count[k] = (count[k] || 0) + 1; p.key = `${k}:${count[k]}`; } // a sticker keeps its page in the other language
  const want = mag.want, at = mag.api.at?.();
  mag.want = null;
  mag.at = norm(Math.max(0, want?.story ? pageAt(want) : spot ? spot() : (at && issue.at.get(at)) ?? 0));
  if (want?.story) pin(want);
  tellAddress();
  warm(issue, Math.max(0, mag.at));
}
const pin = ({ story, sec }) => { mag.pin = { at: mag.at, path: story + (sec ? '/' + sec : '') }; };
function spotOf(is) { // the last section begun on the open pages
  const at = mag.at + (is.two ? 1 : 0), q = is.pages[Math.min(at, is.pages.length - 1)]?.q, page = Math.max(0, mag.at);
  if (!q) return () => page;
  let sec = -1;
  q.art.sections.forEach((s, i) => { if (is.pageOf.get(s) <= at) sec = i; });
  const slug = q.slug;
  return () => { const n = mag.issue.stories.find((x) => x.slug === slug); return mag.issue.pageOf.get(n?.art.sections[sec]) ?? mag.issue.startOf.get(n) ?? page; };
}
const songPage = (dir) => mag.issue?.at.get(dir) ?? null;

// ---------- what plays ----------
// The song after (before) this one: of the list it was started from, else as the stories have them; by itself the music stops at the end of a story.
function beside(dir, d) {
  const o = mag.list?.some((s) => s.r.dir === dir) ? mag.list : (mag.issue?.order.some((r) => r.dir === dir) ? mag.issue.order : mag.api.refs()).map((r) => ({ r }));
  return o[o.findIndex((s) => s.r.dir === dir) + d];
}
export function magazineNext(dir) {
  const next = beside(dir, 1);
  if (!next || !(mag.list?.includes(next) || next.r.game === mag.api.refs().find((r) => r.dir === dir)?.game)) return null;
  mag.secret = next.hide ? { dir: next.r.dir, name: next.hide } : null;
  return next.r.dir;
}
export const hiddenName = (dir) => (mag?.secret?.dir === dir ? mag.secret.name : ''); // a song of the quiz does not say its name
function start(r, s) { // s: its player on a page, with the list it stands in
  mag.list = s?.q ? mag.issue.pages.flatMap((p) => p.songs).filter((x) => x.q === s.q) : null;
  mag.secret = s?.hide ? { dir: r.dir, name: s.hide } : null;
  mag.api.play(r.dir);
}
function step(d) { // by the buttons: to its page as well
  const s = beside(mag.api.state().dir, d);
  if (!s) return;
  mag.secret = s.hide ? { dir: s.r.dir, name: s.hide } : null;
  mag.api.open(s.r.dir);
  const p = mag.list ? mag.issue.pages.findIndex((x) => x.songs.some((q) => q.r === s.r && q.q === s.q)) : songPage(s.r.dir);
  if (p != null && p >= 0 && mag.view === 'book') go(p);
}
function desk(st, w, r) { // what the blocks and the line at the bottom need
  const { api, issue } = mag, ref = api.refs().find((x) => x.dir === st.dir), px = ref && api.prefix(ref.dir), secret = mag.secret?.dir === st.dir && mag.secret.name, boxed = !secret && issue?.cut['thumb-' + px];
  const song = ref && { title: secret || ref.title, game: secret ? '???' : ref.game, box: !!boxed, thumb: secret ? null : boxed ? issue.art('thumb-' + px) : titleOf(px) };
  const n = issue?.pages.length || 0, at = Math.max(0, mag.at), two = issue?.two && mag.at > 0 && at + 1 < n, home = songPage(st.dir);
  return { mag, st, w, wheel: onWheel, song, step, turn, where: mag.view === 'shelf' || !n ? w.shelfHead.toUpperCase() : `${at + 1}${two ? '-' + (at + 2) : ''} / ${n}`, canBack: mag.view === 'book' && mag.at > (issue?.two ? -1 : 0), canOn: mag.view === 'book' && issue && mag.at < lastAt(),
    home: () => jump(1), shelf: toShelf, toSong: home != null && !secret && !(issue && mag.view === 'book' && norm(home) === mag.at) ? () => jump(home) : null };
}

// ---------- the open book ----------
const alone = (at, n) => (at < 0 ? -1 : at >= 0 && at + 1 >= n ? 1 : 0); // of two pages only the right one, only the left one, or both
// Where the fold is while these pages lie open: a cover alone stands in the middle of the screen.
function spineOf(at, n, { two, bx, bw, side, px }) {
  if (!two) return bx;
  const a = alone(at, n), pw = PAGE.pw;
  if (!a) return bx + pw;
  const x = Math.max((ui.W - pw) >> 1, side ? px + SIDE + 14 : 0);
  return a < 0 ? x : x + pw;
}
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), mixed = (a, b, t) => Math.round(a + (b - a) * t);
const TURN = 420, AFTER = 80; // how long a leaf turns, and how much later the next one of a few follows
// The leaves of a turn, their pages counted from the front of the magazine; far jumps show three at most.
function leavesOf(from, to, two) {
  const low = Math.min(from, to), high = Math.max(from, to), d = two ? (high - low) / 2 : high - low, m = Math.min(3, Math.ceil(d));
  return Array.from({ length: m }, (_, k) => (two ? [k === m - 1 ? high - 1 : low + 1 + 2 * k, k === m - 1 ? high : low + 2 + 2 * k] : [k === m - 1 ? high - 1 : low + k, -1]));
}
// How far each of them is, 0 at the right, 1 at the left; null when they all lie. It begins when all its pages are printed.
function turning(issue, two) {
  const f = mag.flip, t1 = performance.now();
  if (!f) return null;
  if (!f.t0) {
    f.leaves = leavesOf(f.from, f.to, two);
    const low = Math.min(f.from, f.to), high = Math.max(f.from, f.to);
    for (const i of [...f.leaves.flat(), low, two ? high + 1 : high]) { if (i >= 0 && issue.pages[i] && !isPrinted(i)) { paintPage(issue, i, two); if (performance.now() - t1 > 8) return { t: 0, at: f.leaves.map(() => (f.to > f.from ? 0 : 1)) }; } }
    f.t0 = performance.now(); mag.api.rustle();
  }
  const m = f.leaves.length, all = TURN + AFTER * (m - 1), p = performance.now() - f.t0, on = f.to > f.from;
  if (p >= all) { mag.flip = null; mag.eased.set('cornerR', 0); return null; }
  return { t: ease(p / all), at: f.leaves.map((_, k) => { const q = ease((p - AFTER * (on ? k : m - 1 - k)) / TURN); return on ? q : 1 - q; }) };
}
function drawBook(r, st, w) {
  const { two, bw, bx, by } = r, { issue, at } = mag, { pages } = issue, G = PAGE, g = ui.g, n = pages.length;
  const now = turning(issue, two), f = now && mag.flip, page = (i) => (i >= 0 ? paintPage(issue, i, two) : null);
  const spine = f ? mixed(spineOf(f.from, n, r), spineOf(f.to, n, r), now.t) : spineOf(at, n, r);
  // the pages that lie: under the leaves the left one of the earlier spread and the right one of the later
  const low = f ? Math.min(f.from, f.to) : at, high = f ? Math.max(f.from, f.to) : at, L = two ? page(low) : null, Rr = page(two ? high + 1 : high);
  const over = f ? now.at : [], reach = (d) => Math.round(G.pw * Math.max(0, ...over.map((t) => d * Math.cos(t * Math.PI)))); // how far the leaves lean out over an empty side
  const x0 = two ? spine - (L ? G.pw : reach(-1)) : spine, x1 = spine + (Rr ? G.pw : reach(1));
  const thick = (a) => (two && alone(a, n) ? [0, 0] : [two ? 1 + Math.round(4 * a / n) : 0, 1 + Math.round(4 * (n - 1 - a) / n)]), [ta, tz] = thick(f ? f.from : at), [ua, uz] = thick(f ? f.to : at);
  if (x1 > x0) pile(x0, x1, by, G.ph, f ? mixed(ta, ua, now.t) : ta, f ? mixed(tz, uz, now.t) : tz);
  if (f) {
    const all = f.leaves.map(([a, b], k) => ({ front: page(a), back: page(b), t: now.at[k] }));
    drawLeaves(g, { left: L, right: Rr, leaves: [...all.filter((l) => l.t < 0.5).reverse(), ...all.filter((l) => l.t >= 0.5)], pw: G.pw, ph: G.ph, x: spine, y: by });
    const still = !alone(f.from, n) && !alone(f.to, n);
    return { tops: still ? [[bx, by, bw]] : [], keep: [[x0 - 4, by, x1 - x0 + 8, G.ph]] };
  }
  if (L) g.drawImage(L, spine - G.pw, by);
  if (Rr) g.drawImage(Rr, spine, by);
  const top = [[x0, by, x1 - x0]], res = { tops: top, keep: [[x0, by, x1 - x0, G.ph]] };
  // a page is turned at its outer edge or by its lower corner; a cover that lies alone, anywhere
  const ends = [['magBack', -1, at > (two ? -1 : 0)], ['magOn', 1, at < lastAt()]], single = two ? alone(at, n) : 0;
  for (const [id, d, can] of ends) {
    if (!can) continue;
    const o = { id, cursor: 'pointer', click: () => turn(d), wheel: onWheel }, x = d > 0 ? x1 : x0, lift = hot(id) && !mag.api.busy();
    const rest = d > 0 && !single && two ? 11 : 0, size = glide(d > 0 ? 'cornerR' : 'cornerL', lift ? 34 : rest, 14), i = two ? (d > 0 ? at + 1 : at) : at, seen = (k) => (k >= 0 && k < n && isPrinted(k) ? page(k) : null);
    drawCorner(g, { page: page(i), next: seen(two ? i + 2 * d : i + d), pw: G.pw, ph: G.ph, x, y: by + G.ph, d, n: size });
    if (single) region(x0, by, x1 - x0, G.ph, o);
    region(d > 0 ? x - 18 : Math.max(0, x - 30), by, 48, G.ph, o);
    region(d > 0 ? x - 62 : x, by + G.ph - 46, 62, 60, o);
  }
  for (const [i, x] of two ? [[at, spine - G.pw], [at + 1, spine]] : [[at, bx]]) if (pages[i]) onPage(issue, pages[i], i, x, by, st, w);
  // the pages next to these are printed ahead, one a frame
  for (const i of [at + 2, at + 3, at - 1, at - 2, at + 4, at + 5]) if (i >= 0 && i < n && !isPrinted(i)) { paintPage(issue, i, two); mag.busy = true; break; }
  return res;
}
// The magazine has a thickness: a and z sheets show at its left and right, each a little lower than the one above.
function pile(l, r, y, h, a, z) {
  const g = ui.g, deep = Math.max(a, z), x0 = l - a, x1 = r + z;
  for (let d = 9; d >= 0; d--) shade(g, x0 + 4 - d, y + 7 - d, x1 - x0 + 2 * d, h + deep + 2 * d - 3, BLACK, 15 - 1.5 * d);
  for (let k = deep; k > 0; k--) {
    const xa = l - Math.min(k, a), xz = r + Math.min(k, z);
    if (k === deep) fill(xa - 1, y + k - 1, xz - xa + 2, h + 2, BLACK);
    fill(xa, y + k, xz - xa, h, k % 2 ? UNDER : EDGE);
  }
}
const EDGE = md(6, 6, 5), UNDER = md(4, 4, 4);
// A number on its way to another one, a little nearer every frame.
function glide(key, to, speed) {
  const v = mag.eased.get(key) ?? to, q = mag.still || Math.abs(to - v) < 0.4 ? to : v + (to - v) * (1 - Math.exp(-mag.dt * speed));
  mag.eased.set(key, q);
  if (q !== to) mag.busy = true;
  return q;
}
// What can be pressed on a page.
function onPage(issue, p, i, x, y, st, w) {
  const G = PAGE, g = ui.g;
  for (const s of p.songs) { // drawn over the page when it plays or is under the mouse
    const { r } = s, id = `magSong${r.dir}${i}`, cur = r.dir === st.dir, over = hot(id) || hot(id + 's'), sx = x + s.x, sy = y + s.y, back = { wheel: onWheel };
    if (cur || over) playerFace(g, s, sx, sy, p.q?.accent || s.accent || MAIN, cur ? st : null, over, mag.seek);
    region(sx, sy, s.w, s.h, { id, cursor: 'pointer', click: () => { if (cur) mag.api.toggle(); else start(r, s); }, ...back });
    if (cur) { const rx = sx + 18, rw = s.w - 22, at = (m) => { mag.seek = Math.max(0, Math.min(1, (m.x - rx) / rw)); }; region(rx, sy + s.h - 5, rw, 5, { id: id + 's', cursor: 'pointer', down: at, move: at, up: () => { if (mag?.seek != null) { mag.api.seek(mag.seek); mag.seek = null; } }, ...back }); }
  }
  p.links.forEach((l, k) => { // the contents and the lines of the cover
    const id = `magTo${i}-${k}`, c = l.q?.accent || (p.cover ? GOLD : MAIN);
    if (hot(id)) { if (p.cover) fill(x + l.x, y + l.y + l.h, l.w, 1, c); else { fill(x + l.x, y + l.y, l.w, 1, c); fill(x + l.x, y + l.y + l.h, l.w, 1, c); } }
    region(x + l.x, y + l.y, l.w, l.h, { id, cursor: 'pointer', click: () => { const to = l.q ? { story: l.q.slug } : l.to; go(pageAt(to), { push: true, to }); }, wheel: onWheel });
  });
}
// ---------- the shelf ----------
function drawShelf(r, w, lang) {
  const { W, H } = ui, g = ui.g, list = mag.shelf || [], x0 = r.side ? r.px + SIDE + 8 : 0, wd = W - x0, cols = Math.max(2, Math.min(4, Math.floor(wd / 122))), step = Math.min(150, Math.floor(wd / cols)), rows = Math.ceil(list.length / cols), rh = 178, all = 52 + rows * rh, foot = r.side || r.below ? 0 : BAR + 4;
  mag.pan = Math.max(0, Math.min(Math.max(0, all - (H - foot)), mag.pan));
  const left = x0 + ((wd - cols * step) >> 1), top = Math.max(0, (H - foot - all) >> 1) - Math.round(mag.panNow);
  if (r.below) { mag.view = 'shelf'; }
  outlined(g, 'h1', w.shelfHead, left + 12, top + 28, GOLD);
  list.forEach((x, k) => {
    const cx = left + (k % cols) * step + ((step - 102) >> 1), cy = top + 56 + Math.floor(k / cols) * rh, id = 'magIssue' + x.no, open = canOpen(x.no), up = Math.round(glide(id, hot(id) && open ? 5 : 0, 18)), [c1, c2, c3] = x.color || [1, 2, 5];
    if (k % cols === 0) { gradient(g, left, cy + 138, cols * step, 9, [md(5, 3, 1), md(3, 2, 0)]); fill(left, cy + 147, cols * step, 2, BLACK); }
    shade(g, cx + 4, cy - up + 4, 102, 134 + up, BLACK, 9);
    fill(cx - 1, cy - 1 - up, 104, 138, BLACK);
    const im = x.released ? picture(`${SONGS}_issues/${x.no}/art/cover-small.png`) : null;
    if (im) g.drawImage(im, cx, cy - up); else {
      gradient(g, cx, cy - up, 102, 136, [md(c1, c2, c3), md(c1 >> 1, c2 >> 1, c3 >> 1)]);
      const n = String(x.no); outlined(g, 'drop', n, cx + ((102 - widthOf('drop', n)) >> 1), cy - up + 84, WHITE);
      print(g, 'bold', 'SEGA PAINT', cx + ((102 - widthOf('bold', 'SEGA PAINT')) >> 1), cy - up + 14, WHITE); if (!x.released) print(g, 'body', w.soon, cx + ((102 - widthOf('body', w.soon)) >> 1), cy - up + 126, WHITE);
    }
    const t = `${w.no(x.no)}. ${x.title[lang] || x.title.en}`, ls = []; let l = ''; // two lines under the board
    for (const q of t.split(' ')) { if (l && widthOf('body', l + ' ' + q) > step - 8) { ls.push(l); l = q; } else l = l ? l + ' ' + q : q; } ls.push(l);
    ls.slice(0, 2).forEach((s, j) => print(g, 'body', s, left + (k % cols) * step + ((step - widthOf('body', s)) >> 1), cy + 159 + j * 11, x.released ? GOLD : md(5, 5, 6)));
    if (open) region(cx, cy - 4, 102, 142, { id, cursor: 'pointer', wheel: onWheel, click: () => openIssue(x.no) });
  });
}
