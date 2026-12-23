// The magazine: issues of about a hundred pages on a shelf, each with its own cover. One canvas, the pixels, colours and
// buttons of the engine's kit (gui.js, press.js); a page is always 300 x 400 pixels, only their size on the screen changes.
// layout.js puts an issue on pages, paint.js prints them, looks.js has the papers, desk.js the blocks beside the book.
import { ui, fill, region, hot, shadowText } from 'engine/gui.js';
import { md, textWidth } from 'engine/pixel.js';
import { widthOf, print, shade, evenTone, gradient } from 'engine/press.js';
import { SONGS } from 'engine/songs.js';
import { LANGS } from 'engine/lang.js';
import { WORDS } from './words.js';
import { PAGE, MAIN, loadShelf, loadIssue, layout, titleOf } from './layout.js';
import { paintPage, forget, isPrinted, stripOf, foldOf, playerFace, picture, outlined } from './paint.js';
import { SIDE, BAR, sidePanel, drawBar, drawTip, letItSnow, sign } from './desk.js';
import { BLACK, WHITE, GOLD } from './looks.js';

let mag = null;
const ON_DESK = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // where issues are made, those that are not out open too
const kept = (k, none) => { try { return JSON.parse(localStorage.getItem('segapaint:' + k)) ?? none; } catch { return none; } };
const keep = (k, v) => { try { localStorage.setItem('segapaint:' + k, JSON.stringify(v)); } catch { /* only for now */ } };

// api: refs() all songs [{dir, title, game}], state() {dir, playing, pos, len} (seconds), play(dir, hidden) (hidden: what to call
// it instead of its name), open(dir) goes on playing if a song plays, toggle(), seek(0..1), rustle() the sound of a page,
// prefix(dir), lang(), setLang(l), busy() a dialog is open, volume() {v: 0..1, silent}, setVolume(v), mute(), settings(),
// close() to the main menu; links: the address in the browser follows the pages; at(): the song whose story to open on
export const magazineOpen = () => !!mag;
export function openMagazine(api) {
  if (mag) return;
  mag = { api, at: 0, issue: null, lang: null, no: null, view: 'book', flip: null, seek: null, pan: 0, snow: kept('snow', !matchMedia('(prefers-reduced-motion: reduce)').matches), copied: 0, list: null, secret: null, hand: null, want: null, shelf: null, shelfAt: 0 };
  ui.pick = pickScale;
  window.dispatchEvent(new Event('resize'));
  loadShelf().then((d) => {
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
  const by = free ? 4 - mag.pan : below ? (H - G.ph - 290) >> 1 : (h - G.ph) >> 1;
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
  if (story === 'doors' || story === 'sheet') return issue.startOf.get(story) ?? 0;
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
    if (p.special) return `${base()}/${p.special}`;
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
  if (p.no && p.no !== mag.no && canOpen(p.no)) { mag.no = p.no; mag.want = p; } else if (mag.issue && !mag.want) { go(pageAt(p), { quiet: true }); if (p.story) pin(p); }
}
async function copy(address) {
  const url = location.href.split('#')[0] + '#' + address;
  try { await navigator.clipboard.writeText(url); } catch { // no permission: the old way
    const t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;left:0;top:0;opacity:0'; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  mag.copied = performance.now() + 1600; setTimeout(() => window.dispatchEvent(new Event('focus')), 1650);
}

// ---------- turning pages ----------
const norm = (p) => (mag.issue.two ? (p % 2 ? p : p - 1) : p); // the page on the left: the cover is alone on the right
function go(p, { push, quiet, to: named } = {}) { // named: the address it was asked by
  if (!mag?.issue) return;
  mag.view = 'book';
  const to = norm(Math.max(0, Math.min(mag.issue.pages.length - 1, p)));
  if (to !== mag.at) {
    mag.flip = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : { from: mag.at, to, t0: performance.now(), ms: 230 };
    mag.api.rustle();
    mag.at = to; mag.pan = 0;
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
function toShelf() { mag.view = 'shelf'; mag.pan = 0; mag.hand = null; if (mag.api.links && location.hash !== '#shelf') history.pushState(null, '', '#shelf'); }
function openIssue(no) { mag.view = 'book'; mag.pan = 0; if (mag.no === no && mag.issue) jump(0); else { mag.no = no; mag.want = { no }; } }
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
  const act = { Escape: () => { if (mag.hand) mag.hand = null; else if (mag.view === 'shelf') { mag.view = 'book'; tellAddress(); } else mag.api.close(); }, ' ': () => { if (!e.repeat) mag.api.toggle(); }, ArrowRight: () => turn(1), PageDown: () => turn(1), ArrowLeft: () => turn(-1), PageUp: () => turn(-1),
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
  if (e.type === 'touchmove') { if (Math.abs(dy) > Math.abs(dx) && (room().free || mag.view === 'shelf')) mag.pan = Math.max(0, finger.pan - dy); return; }
  if (finger.moved) { e.preventDefault(); if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1); } // it was no click
  finger = null;
}
// The leaf between two spreads, column by column from the spine, bent as paper bends; t 0..1 from the right to the left.
function drawLeaf(front, back, sx, y, t) {
  const { pw, ph } = PAGE, g = ui.g, a = t * Math.PI, bend = Math.sin(a) * 1.1;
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
  const tops = [];
  if (mag.view === 'shelf') drawShelf(r, w, lang); else if (mag.issue) tops.push(...drawBook(r, st, w)); else shadowText(w.load, (W - textWidth(w.load)) >> 1, H >> 1, T.ink);
  const d = desk(st, w, r), keepOut = mag.view === 'shelf' ? [[0, 0, 0, 0]] : tops.map(([x, y, tw]) => [x, y, tw, PAGE.ph]);
  if (r.side || r.below) {
    const list = sidePanel(d, r.px, r.side ? 4 : r.by + PAGE.ph + 6, r.side ? H - 8 : H - r.by - PAGE.ph - 10);
    tops.push(...list); const y0 = list[0][1]; keepOut.push(...list.map(([x, y, tw], k) => [x, y, tw, (list[k + 1]?.[1] ?? y0 + 277) - y - (list[k + 1] ? 6 : 0)]));
    if (!api.busy()) drawTip(mag.hand ? w.stick : ui.hover?.tip);
  } else { drawBar(d); keepOut.push([0, H - BAR - 3, W, BAR + 3]); }
  if (mag.hand && ui.mouse.inside) { const im = picture(mag.issue.art('st-' + mag.hand)); if (im) ui.g.drawImage(im, Math.round(ui.mouse.x) - (im.naturalWidth >> 1), Math.round(ui.mouse.y) - (im.naturalHeight >> 1)); }
  letItSnow(mag.snow && !api.busy(), keepOut, tops);
}
export const state = () => mag; // for a look inside from the console
export const moving = () => !!(mag?.flip || mag?.hand); // it has to be drawn every frame
// The issue laid out (again): the same place stays open.
function lay(set, lang, w) {
  const was = mag.issue, same = was && was.set.no === set.no, spot = same && spotOf(was);
  set.words = w;
  mag.lang = lang; mag.flip = null; forget();
  const issue = mag.issue = layout(set);
  issue.two = room().two;
  issue.stuck = kept(`stickers:${set.no}`, []); issue.open = new Set(kept(`doors:${set.no}`, []));
  const count = {};
  for (const p of issue.pages) { const k = p.cover ? 'cover' : p.contents ? 'contents' : p.special || p.q?.slug || (p.back ? 'back' : 'page'); count[k] = (count[k] || 0) + 1; p.key = `${k}:${count[k]}`; } // a sticker keeps its page in the other language
  const want = mag.want, at = mag.api.at?.();
  mag.want = null;
  mag.at = norm(Math.max(0, want?.story ? pageAt(want) : spot ? spot() : (at && issue.at.get(at)) ?? 0));
  if (want?.story) pin(want);
  tellAddress();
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
    home: () => jump(1), shelf: toShelf, copy: () => copy(mag.view === 'shelf' ? 'shelf' : addressOf(mag.at)), toggleSnow: () => { mag.snow = !mag.snow; keep('snow', mag.snow); }, toSong: home != null && !secret && !(issue && mag.view === 'book' && norm(home) === mag.at) ? () => jump(home) : null };
}

// ---------- the open book ----------
function drawBook({ two, bw, bx, by, h }, st, w) {
  const { issue, at } = mag, { pages } = issue, G = PAGE, { W } = ui, n = pages.length, spine = two ? bx + G.pw : bx;
  let f = mag.flip, t = 0;
  if (f) { t = (performance.now() - f.t0) / f.ms; if (t >= 1) { mag.flip = f = null; } else t = t * t * (3 - 2 * t); }
  const lies = [];
  const sheet = (i, x) => { // a page lying there
    const cv = i >= 0 ? paintPage(issue, i, two) : null;
    if (!cv) return;
    ui.g.drawImage(cv, x, by); lies.push([x, by, G.pw]);
  };
  const on = f && f.to > f.from;
  const low = !f ? at : on ? f.from : f.to, high = !f ? at : on ? f.to : f.from; // under the leaf: the left of the earlier spread, the right of the later one
  { // the pages under these seen at the sides and at the foot, and the shadow of the whole on the desk
    const l = two ? (low >= 0 ? spine - G.pw : spine) : bx, r = two && high + 1 >= n ? spine : spine + G.pw, thick = (k) => (k > 0 ? 1 + Math.round(4 * k / n) : 0);
    if (r > l) pile(l, r, by, G.ph, two ? thick(low) : 0, thick(n - 1 - (two ? high + 1 : at)));
  }
  if (two) {
    sheet(low, bx); sheet(high + 1, spine);
    const left = pages[low];
    if (!f || low >= 0) fill(spine - 1, by, 1, G.ph, left ? foldOf(left) : BLACK);
    if (left) { const s = stripOf(left); if (s.h) fill(spine - 1, by, 1, s.h, s.dark); }
    if (f) drawLeaf(paintPage(issue, low + 1, two), paintPage(issue, high, two), spine, by, on ? t : 1 - t);
  } else { sheet(f ? high : at, bx); if (f) drawLeaf(paintPage(issue, low, two), null, bx, by, on ? t : 1 - t); }
  if (f) return [[bx, by, bw]];
  // a click anywhere turns the page, except on what lies on top; the corner lifts under the mouse
  const canBack = at > (two ? -1 : 0), canOn = at < lastAt(), mid = two ? spine : Math.round(bx + G.pw * 0.3), open = (two ? [[at, bx], [at + 1, spine]] : [[at, bx]]).filter(([i]) => pages[i]);
  if (canBack) { if (hot('magBack')) corner(bx, by + G.ph, -1); region(0, 0, mid, h, { id: 'magBack', cursor: 'pointer', click: () => turn(-1), wheel: onWheel }); }
  if (canOn) { if (hot('magOn')) corner(bx + bw, by + G.ph, 1); region(mid, 0, W - mid, h, { id: 'magOn', cursor: 'pointer', click: () => turn(1), wheel: onWheel }); }
  for (const [i, x] of open) onPage(issue, pages[i], i, x, by, st, w);
  // the pages next to these are drawn ahead, one a frame
  for (const i of [at + 2, at + 3, at - 1, at - 2]) if (i >= 0 && i < n && !isPrinted(i)) { paintPage(issue, i, two); break; }
  return lies.length > 1 ? [[bx, by, bw]] : lies;
}
// The magazine has a thickness: a and z sheets show at its left and right, each a little lower than the one above.
function pile(l, r, y, h, a, z) {
  const g = ui.g, deep = Math.max(a, z, 1), x0 = l - a, x1 = r + z;
  for (let d = 9; d >= 0; d--) shade(g, x0 + 4 - d, y + 7 - d, x1 - x0 + 2 * d, h + deep + 2 * d - 3, BLACK, 15 - 1.5 * d);
  for (let k = deep; k > 0; k--) {
    const xa = l - Math.min(k, a), xz = r + Math.min(k, z);
    if (k === deep) fill(xa - 1, y + k - 1, xz - xa + 2, h + 2, BLACK);
    fill(xa, y + k, xz - xa, h, k % 2 ? UNDER : EDGE);
  }
}
const EDGE = md(6, 6, 5), UNDER = md(4, 4, 4);
// What can be pressed on a page.
function onPage(issue, p, i, x, y, st, w) {
  const G = PAGE, g = ui.g;
  if (mag.hand) { region(x, y, G.pw, G.ph, { id: 'magStick' + i, cursor: 'pointer', wheel: onWheel, click: (m) => stick(p, i, m.x - x, m.y - y) }); return; }
  for (const hd of p.heads) { // a heading gives its address
    const id = `magHead${hd.q.slug}${hd.si}`;
    if (hot(id)) { const cx = Math.min(x + hd.x + hd.w + 5, x + G.pw - 14), cy = y + hd.y + 6; fill(cx - 3, cy - 3, 15, 13, BLACK); fill(cx - 2, cy - 2, 13, 11, WHITE); sign(['.oooo....', 'o....o...', 'o..oooooo', 'o.o..o..o', '.oooo...o', '...o....o', '....oooo.'], cx, cy, MAIN); }
    region(x + hd.x, y + hd.y, Math.min(hd.w + 18, G.pw - hd.x - 2), hd.h, { id, cursor: 'pointer', tip: mag.copied > performance.now() ? w.copied : w.linkHere, wheel: onWheel, click: () => { const a = addressTo(hd); pin({ story: hd.q.slug, sec: hd.q.slugs[hd.si] }); tellAddress(); copy(a); } });
  }
  for (const s of p.songs) { // drawn over the page when it plays or is under the mouse
    const { r } = s, id = `magSong${r.dir}${i}`, cur = r.dir === st.dir, over = hot(id) || hot(id + 's'), sx = x + s.x, sy = y + s.y, back = { wheel: onWheel };
    if (cur || over) playerFace(g, s, sx, sy, p.q?.accent || s.accent || MAIN, cur ? st : null, over, mag.seek);
    region(sx, sy, s.w, s.h, { id, cursor: 'pointer', tip: cur ? w.play : `${w.listen} · ${s.hide || r.title}${s.tr ? ` (${s.tr})` : ''}`, click: () => { if (cur) mag.api.toggle(); else start(r, s); }, ...back });
    if (cur) { const rx = sx + 18, rw = s.w - 22, at = (m) => { mag.seek = Math.max(0, Math.min(1, (m.x - rx) / rw)); }; region(rx, sy + s.h - 5, rw, 5, { id: id + 's', cursor: 'pointer', tip: w.seek, down: at, move: at, up: () => { if (mag?.seek != null) { mag.api.seek(mag.seek); mag.seek = null; } }, ...back }); }
  }
  p.links.forEach((l, k) => { // the contents and the lines of the cover
    const id = `magTo${i}-${k}`, c = l.q?.accent || (p.cover ? GOLD : MAIN);
    if (hot(id)) { if (p.cover) fill(x + l.x, y + l.y + l.h, l.w, 1, c); else { fill(x + l.x, y + l.y, l.w, 1, c); fill(x + l.x, y + l.y + l.h, l.w, 1, c); } }
    region(x + l.x, y + l.y, l.w, l.h, { id, cursor: 'pointer', tip: l.q ? l.q.art.title : '', click: () => { const to = l.q ? { story: l.q.slug } : l.special ? { story: l.special } : l.to; go(pageAt(to), { push: true, to }); }, wheel: onWheel });
  });
  for (const d of p.doors || []) {
    const id = 'magDoor' + d.no, open = issue.open.has(d.no), r = mag.api.refs().find((q) => q.dir === d.song), cur = open && st.dir === d.song && st.playing;
    if (hot(id) || cur) { const c = cur ? GOLD : WHITE; fill(x + d.x - 2, y + d.y - 2, d.w + 4, 1, c); fill(x + d.x - 2, y + d.y + d.h + 1, d.w + 4, 1, c); fill(x + d.x - 2, y + d.y - 2, 1, d.h + 4, c); fill(x + d.x + d.w + 1, y + d.y - 2, 1, d.h + 4, c); }
    region(x + d.x, y + d.y, d.w, d.h, { id, cursor: 'pointer', tip: open && r ? `${r.title} · ${r.game}` : w.door(d.no), wheel: onWheel, click: () => {
      if (!open) { issue.open.add(d.no); keep(`doors:${issue.set.no}`, [...issue.open]); forget(i); }
      if (cur || (open && st.dir === d.song)) mag.api.toggle(); else if (r) start(r);
    } });
  }
  for (const s of p.sheet || []) { const id = 'magTake' + s.n; if (hot(id)) fill(x + s.x, y + s.y + s.h + 1, s.w, 1, MAIN); region(x + s.x, y + s.y, s.w, s.h, { id, cursor: 'pointer', tip: w.take, wheel: onWheel, click: () => { mag.hand = s.n; } }); }
  issue.stuck.forEach((s, k) => { if (s.p !== p.key) return; const [sw, sh] = issue.cut['st-' + s.n] || [0, 0]; region(x + s.x - (sw >> 1), y + s.y - (sh >> 1), sw, sh, { id: 'magStuck' + k, cursor: 'pointer', tip: w.peel, wheel: onWheel, click: () => { issue.stuck.splice(k, 1); keep(`stickers:${issue.set.no}`, issue.stuck); mag.hand = s.n; forget(i); } }); });
}
function stick(p, i, x, y) {
  const { issue } = mag;
  issue.stuck.push({ n: mag.hand, p: p.key, x: Math.round(x), y: Math.round(y) }); keep(`stickers:${issue.set.no}`, issue.stuck);
  mag.hand = null; forget(i);
}
function corner(x, y, d) { // the lower outer corner folded up
  const n = 14;
  for (let j = 0; j < n; j++) { fill(d > 0 ? x - n + j : x, y - 1 - j, n - j, 1, md(6, 6, 5)); }
  for (let j = 0; j < n; j++) { fill(d > 0 ? x - 1 - j : x + j, y - n + j, 1, 1, md(4, 4, 3)); }
  for (let j = 0; j < n; j++) shade(ui.g, d > 0 ? x - j : x, y - n + j, j, 1, BLACK, 6);
}

// ---------- the shelf ----------
function drawShelf(r, w, lang) {
  const { W, H } = ui, g = ui.g, list = mag.shelf || [], x0 = r.side ? SIDE + 24 : 0, wd = W - x0, cols = Math.max(2, Math.min(4, Math.floor(wd / 122))), step = Math.min(150, Math.floor(wd / cols)), rows = Math.ceil(list.length / cols), rh = 178, all = 52 + rows * rh, foot = r.side || r.below ? 0 : BAR + 4;
  mag.pan = Math.max(0, Math.min(Math.max(0, all - (H - foot)), mag.pan));
  const left = x0 + ((wd - cols * step) >> 1), top = Math.max(0, (H - foot - all) >> 1) - Math.round(mag.pan);
  if (r.below) { mag.view = 'shelf'; }
  outlined(g, 'h1', w.shelfHead, left + 12, top + 28, GOLD); print(g, 'body', w.shelfSub, left + 12, top + 43, WHITE);
  list.forEach((x, k) => {
    const cx = left + (k % cols) * step + ((step - 102) >> 1), cy = top + 56 + Math.floor(k / cols) * rh, id = 'magIssue' + x.no, open = canOpen(x.no), up = hot(id) && open ? 4 : 0, [c1, c2, c3] = x.color || [1, 2, 5];
    if (k % cols === 0) { gradient(g, left, cy + 138, cols * step, 9, [md(5, 3, 1), md(3, 2, 0)]); fill(left, cy + 147, cols * step, 2, BLACK); }
    shade(g, cx + 4, cy - up + 4, 102, 134 + up, BLACK, 9);
    fill(cx - 1, cy - 1 - up, 104, 138, BLACK);
    const im = x.released ? picture(`${SONGS}_issues/${x.no}/art/cover-small.png`) : null;
    if (im) g.drawImage(im, cx, cy - up); else {
      gradient(g, cx, cy - up, 102, 136, [md(c1, c2, c3), md(c1 >> 1, c2 >> 1, c3 >> 1)]);
      const n = String(x.no); outlined(g, 'drop', n, cx + ((102 - widthOf('drop', n)) >> 1), cy - up + 84, WHITE);
      print(g, 'bold', 'SEGA PAINT', cx + ((102 - widthOf('bold', 'SEGA PAINT')) >> 1), cy - up + 14, WHITE); print(g, 'body', w.soon, cx + ((102 - widthOf('body', w.soon)) >> 1), cy - up + 126, WHITE);
    }
    const t = `${w.no(x.no)}. ${x.title[lang] || x.title.en}`, ls = []; let l = ''; // two lines under the board
    for (const q of t.split(' ')) { if (l && widthOf('body', l + ' ' + q) > step - 8) { ls.push(l); l = q; } else l = l ? l + ' ' + q : q; } ls.push(l);
    ls.slice(0, 2).forEach((s, j) => print(g, 'body', s, left + (k % cols) * step + ((step - widthOf('body', s)) >> 1), cy + 159 + j * 11, x.released ? GOLD : md(5, 5, 6)));
    if (open) region(cx, cy - 4, 102, 142, { id, cursor: 'pointer', tip: t, wheel: onWheel, click: () => openIssue(x.no) });
  });
}
