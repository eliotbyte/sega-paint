// The magazine as an application: it opens on a cover, or where the address says, and plays its songs; the editor is not needed for it.
import { prepareSong, buildTimeline } from 'engine/song.js';
import { S, on, RATE, rememberDoc, lastDoc, baseRef, ensureAudio, startSong, displayPos, playedSeconds, playedLength, togglePlay, seekTo, listenOn, sendLoop, outVolume, setVolume, toggleMute } from 'engine/playback.js';
import { listRefs, fetchRef, fetchBank } from 'engine/songs.js';
import { loadArt } from 'engine/pixel.js';
import { initScreen, beginFrame, endFrame, nextFrame, drawPointer } from 'engine/gui.js';
import { drawDialogTip, drawMessage } from 'engine/dialog.js';
import { loadSettings, drawSettings } from 'engine/settings.js';
import { getLang, setLang } from 'engine/lang.js';
import { openMagazine, drawMagazine, magazineNext, hiddenName, moving } from './magazine.js';

const VERSION = 'BETA 5';
let dlg = null; // the dialog open: 'settings' or a message (drawMessage)
window.SEGA = S; // handy for debugging in the console

// ---------- songs ----------
let asked = 0;
// Opens a song, stopped at its start; false when it failed or another one was asked for meanwhile.
async function openSong(dir) {
  const mine = ++asked;
  try {
    const song = await fetchRef(dir), pcm = await fetchBank(dir, song.bankFile || 'pcm.bin');
    if (mine !== asked) return false;
    Object.assign(S, { song: prepareSong(song), pcm, doc: { kind: 'ref', dir }, modelTl: buildTimeline(song, pcm) });
  } catch (e) {
    console.error(e);
    tell(`Could not open the song: ${e.message}`);
    return false;
  }
  startSong();
  sendLoop(true); // its own count of repeats (and once: no repeat)
  document.title = `${hiddenName(dir) || S.song.title} · Sega Paint`;
  return true;
}
async function play(dir) {
  if (S.doc?.dir !== dir) {
    if (!await openSong(dir)) return;
    rememberDoc(S.doc); // the editor opens it next
  }
  if (!S.playing) togglePlay();
}
// Goes on playing if a song plays.
async function switchTo(dir) {
  const was = S.playing;
  if (!await openSong(dir)) return;
  rememberDoc(S.doc);
  if (was) togglePlay();
}
on.ended = () => { const next = magazineNext(S.doc.dir); if (next) play(next); }; // as its story goes

const gamePrefix = (dir) => (S.refs.find((r) => r.dir === dir)?.game === "Skitchin'" ? 'skitchin' : dir.split('-')[0]); // its songs have none of their own
// A page of paper turning: a soft breath of noise, a little different every time.
const PAPER_S = 0.36;
async function rustle() {
  await ensureAudio();
  const { ctx } = S;
  ctx.resume();
  const n = Math.round(ctx.sampleRate * PAPER_S), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  const top = 0.38 + Math.random() * 0.12, k = 44100 / ctx.sampleRate;
  let a = 0, b = 0, slow = 0, sway = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n, w = Math.random() * 2 - 1, cut = (0.1 + 0.1 * Math.sin(Math.PI * t)) * k; // twice through a low pass: no hiss
    a += (w - a) * cut; b += (a - b) * cut;
    slow += (b - slow) * 0.03 * k;
    sway += (Math.random() * 2 - 1 - sway) * 0.002 * k; // the sheet does not slide evenly
    const env = t < top ? Math.sin(Math.PI / 2 * t / top) ** 2 : Math.cos(Math.PI / 2 * (t - top) / (1 - top)) ** 2;
    d[i] = (b - slow) * env * (1 + Math.max(-0.7, Math.min(1, sway * 14)));
  }
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buf; g.gain.value = 0.42 * outVolume();
  src.connect(g).connect(ctx.destination);
  src.start();
}

// ---------- the page ----------
const closeDialog = () => { dlg = null; };
function tell(msg) { dlg = { text: msg, ok: 'CLOSE', info: true }; }
const api = {
  refs: () => S.refs, prefix: gamePrefix, lang: getLang, setLang, busy: () => !!dlg, settings: () => { dlg = 'settings'; },
  close: () => { location.href = import.meta.resolve('editor/') + '#menu'; },
  volume: () => ({ v: S.volume / 3, silent: S.silent }), setVolume: (v) => setVolume(v * 3), mute: toggleMute,
  state: () => (S.song ? { dir: S.doc.dir, playing: S.playing, pos: listenOn() ? playedSeconds() : displayPos() / RATE, len: playedLength() / RATE } : { dir: null, playing: false, pos: 0, len: 0 }),
  links: true, play, toggle: () => { if (S.song) togglePlay(); }, open: switchTo, rustle,
  seek: (f) => {
    if (!S.song) return;
    const t = f * playedLength(), end = S.modelTl.end;
    if (t < end) seekTo(t); else seekTo(t - (playedLength() - end), 1);
  },
};
window.addEventListener('keydown', (e) => { // the rest of the keys: magazine.js
  if (dlg && (e.key === 'Escape' || e.key === 'Enter')) { e.preventDefault(); closeDialog(); }
});

function draw() {
  beginFrame();
  drawMagazine();
  if (dlg === 'settings') drawSettings(getLang(), VERSION, closeDialog); else if (dlg) drawMessage(dlg, closeDialog);
  if (dlg) drawDialogTip();
  endFrame(); drawPointer(); nextFrame(draw, S.playing || moving());
}

async function init() {
  loadSettings();
  await loadArt();
  initScreen(document.getElementById('screen'));
  S.refs = await listRefs();
  openMagazine(api);
  requestAnimationFrame(draw);
  const last = lastDoc();
  await openSong(last?.kind === 'ref' && S.refs.some((r) => r.dir === last.dir) ? last.dir : baseRef()); // ready for the play button
}
init().catch((err) => { console.error(err); document.body.append(`Load error: ${err.message}`); });
