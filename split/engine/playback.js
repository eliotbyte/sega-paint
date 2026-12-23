// Playing a song: the chips in the audio thread (worklet.js), the place in the song, the volume and the sound as
// Settings has it. Both applications play through it; what is theirs alone they put into S and into `on`.
import { startTime } from './song.js';

export const RATE = 44100;
const LAST_KEY = 'segapaint:last', SOUND_KEY = 'segapaint:chip', OLD_SOUND_KEY = 'segapaint:sound', OUTPUT_KEY = 'segapaint:output',
  PRESET_KEY = 'segapaint:preset', VOLUME_KEY = 'segapaint:volume';

export const S = {
  song: null, pcm: null, modelTl: null,
  doc: null, // { kind: 'ref', dir } | { kind: 'user', id, base, name }
  refs: [],
  playing: false, loop: false, // loop off: a song from the games goes on to the next one when it ends
  listen: true, // listening mode (songs from the games; on from the start, kept as chosen from song to song): played through, the loop once more, fading out, then the next song
  pos: 0, posAt: 0, // last reported position (samples) and performance.now()
  ctx: null, node: null, analyser: null, latency: 0,
  volume: 1.6, silent: false,
  sound: 'model2', // FM chip: model2 (the Mega Drive 2's YM3438), model1 (the first one's YM2612: gritty DAC) or clean
  // (no grit and no 9-bit steps: notes fade out smoothly, as no console plays them); Renderer.setChip
  analog: true, // the output: the chips' own (digital) or through a console's analog stage (warmer treble, more bass, hiss)
  preset: 'sega', // the sound as Settings offers it: SOUND_PRESETS, or 'custom' (the chip and the output as chosen)
};
// What the application does when: the sound has started (ready), playing begins (play), the song has ended (ended).
export const on = { ready() {}, play() {}, ended() {} };

// ---------- which song ----------
// The one opened last, by either application (one origin: they share localStorage).
export function rememberDoc(doc) {
  try { localStorage.setItem(LAST_KEY, JSON.stringify(doc.kind === 'ref' ? doc : { kind: 'user', id: doc.id })); } catch (e) { /* ignore */ }
}
export function lastDoc() {
  try { return JSON.parse(localStorage.getItem(LAST_KEY)); } catch (e) { return null; }
}
// The example new songs take their sounds from (and the one opened first).
export const baseRef = () => (S.refs.find((r) => r.dir === 'cheese-grater') || S.refs[0]).dir;

// ---------- audio ----------
// The YM2612 compiled to WebAssembly (same sound as ym2612.js, a third of the CPU); compiled while the page loads.
const ymWasm = fetch(new URL('ym2612.wasm', import.meta.url))
  .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
  .then((b) => WebAssembly.compile(b))
  .catch(() => null);
async function startAudio() {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule(new URL('worklet.js', import.meta.url));
  const node = new AudioWorkletNode(ctx, 'sega-player', { numberOfInputs: 0, outputChannelCount: [2] });
  const wasm = await ymWasm;
  if (wasm) try { node.port.postMessage({ type: 'wasm', module: wasm }); } catch (e) { /* the chip stays JavaScript */ }
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  node.connect(ctx.destination);
  node.connect(analyser);
  node.port.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'pos') { S.pos = m.pos; S.jumps = m.jumps || 0; S.posAt = performance.now(); }
    else if (m.type === 'ended') { S.playing = false; on.ended(); }
  };
  Object.assign(S, { ctx, node, analyser, latency: (ctx.outputLatency || 0) + (ctx.baseLatency || 0) });
  post({ type: 'gain', gain: outVolume() });
  sendLoop();
  post({ type: 'chip', name: S.sound });
  post({ type: 'analog', on: S.analog });
  if (S.song) { // a click can come before the song is loaded: startSong sends it then
    sendTimeline(startTime(S.song));
    on.ready();
  }
}
// Browsers only allow audio after a user gesture: start the engine on the first one.
let audioStarting = null;
export const ensureAudio = () => (audioStarting ??= startAudio());
document.addEventListener('pointerdown', () => ensureAudio(), { capture: true });
document.addEventListener('keydown', () => ensureAudio(), { capture: true });

export const post = (m, tr) => S.node && S.node.port.postMessage(m, tr || []);

export function sendTimeline(pos) {
  const tl = S.modelTl;
  const copy = { t: tl.t.slice(), k: tl.k.slice(), r: tl.r.slice(), v: tl.v.slice(), n: tl.n, end: tl.end, loopStart: tl.loopStart };
  post({ type: 'timeline', tl: copy, pos: pos ?? currentPos() }, [copy.t.buffer, copy.k.buffer, copy.r.buffer, copy.v.buffer]);
}
// Another song (S.song, S.modelTl): stopped, at its start (the start flag).
export function startSong() {
  S.pos = startTime(S.song); S.posAt = performance.now();
  if (S.node) { post({ type: 'pause' }); S.playing = false; sendTimeline(S.pos); }
}

export function currentPos() {
  let p = S.pos;
  if (S.playing) p += (performance.now() - S.posAt) / 1000 * RATE;
  const tl = S.modelTl;
  if ((S.loop || listenOn()) && tl && tl.loopStart >= 0 && p >= tl.end) p = tl.loopStart + (p - tl.end);
  return p;
}
export const displayPos = () => Math.max(0, currentPos() - (S.playing ? S.latency * RATE : 0));
// The LCD's TIME: how long the song has played, counting on through its repeats (pause keeps it, a seek starts over).
export function playedSeconds() {
  const tl = S.modelTl, loopLen = tl && tl.loopStart >= 0 ? tl.end - tl.loopStart : 0;
  let p = S.pos + (S.playing ? (performance.now() - S.posAt) / 1000 * RATE - S.latency * RATE : 0);
  return Math.max(0, p + (S.jumps || 0) * loopLen) / RATE;
}
// How long the song sounds from its start to its end: in listening mode with its loop once more.
export function playedLength() {
  const tl = S.modelTl, end = tl?.end || S.song.end;
  return end + (listenOn() && !S.song.once && tl?.loopStart >= 0 ? end - tl.loopStart : 0);
}

export async function togglePlay() {
  await ensureAudio();
  S.ctx.resume();
  S.playing = !S.playing;
  if (S.playing) on.play();
  post({ type: S.playing ? 'play' : 'pause' });
  S.posAt = performance.now();
}
export function seekTo(pos, jumps = 0) { // jumps: times already played through
  S.pos = pos; S.jumps = jumps; S.posAt = performance.now(); // a seek starts the repeats over (the renderer's too)
  post({ type: 'seek', pos, jumps });
}

const LISTEN_FADE = 10; // seconds of fade at the end of the repeat
export const listenOn = () => S.listen && !S.loop && S.doc?.kind === 'ref';
export function sendLoop(reset = false) { // reset: a new song, its repeats counted from none
  if (reset) S.jumps = 0;
  const ls = listenOn(), once = !!S.song?.once; // once: the game plays it one time (a jingle, the credits): no repeat
  post({ type: 'loop', on: S.loop || ls, passes: ls ? (once ? 0 : 1) : Infinity, fade: ls && !once ? LISTEN_FADE * RATE : 0, reset });
}

// ---------- the volume ----------
// What reaches the speakers: the volume, or nothing while muted (the speaker icon); moving the volume unmutes.
export const outVolume = () => (S.silent ? 0 : S.volume);
export function setVolume(v) {
  S.volume = Math.max(0, Math.min(3, v));
  S.silent = false;
  sendVolume();
}
export function toggleMute() {
  S.silent = !S.silent;
  sendVolume();
}
function sendVolume() {
  post({ type: 'gain', gain: outVolume() });
  try { sessionStorage.setItem(VOLUME_KEY, JSON.stringify([S.volume, S.silent])); } catch (e) { /* ignore */ } // from one application to the other, till the tab is closed
}

// ---------- the sound ----------
// Settings, SOUND: two ready sounds for everyone (user 2026-11-29: MODEL 1 / 2 say nothing to most people), and
// CUSTOM, which shows the chip and the output to choose
export const SOUND_PRESETS = { sega: { chip: 'model2', analog: true }, digital: { chip: 'clean', analog: false } };
export function setPreset(name) {
  S.preset = name;
  try { localStorage.setItem(PRESET_KEY, name); } catch (e) { /* ignore */ }
  const p = SOUND_PRESETS[name];
  if (!p) { // CUSTOM: the chip and the output stay as they are, to change (kept, as the next visit reads them)
    try { localStorage.setItem(SOUND_KEY, S.sound); localStorage.setItem(OUTPUT_KEY, S.analog ? 'analog' : 'digital'); } catch (e) { /* ignore */ }
    return;
  }
  S.sound = p.chip; S.analog = p.analog;
  post({ type: 'chip', name: p.chip }); post({ type: 'analog', on: p.analog });
}
export function setSound(name) {
  S.sound = name;
  post({ type: 'chip', name });
  try { localStorage.setItem(SOUND_KEY, name); } catch (e) { /* ignore */ }
}
export function setOutput(analog) {
  S.analog = analog;
  post({ type: 'analog', on: analog });
  try { localStorage.setItem(OUTPUT_KEY, analog ? 'analog' : 'digital'); } catch (e) { /* ignore */ }
}
// The volume and the sound as they were left.
export function loadSound() {
  try { const v = JSON.parse(sessionStorage.getItem(VOLUME_KEY)); if (v) [S.volume, S.silent] = v; } catch (e) { /* ignore */ }
  try {
    // a ready sound (ANALOG SEGA when none was chosen), or CUSTOM: the chip and the output as chosen (a chip from
    // before MODEL 2, 2026-11-29: only MODEL 1 carries over, CLEAN was the default)
    const pr = localStorage.getItem(PRESET_KEY);
    if (pr === 'custom' || SOUND_PRESETS[pr]) S.preset = pr;
    if (S.preset === 'custom') {
      const k = localStorage.getItem(SOUND_KEY) || (localStorage.getItem(OLD_SOUND_KEY) === 'model1' ? 'model1' : null);
      if (['model1', 'model2', 'clean'].includes(k)) S.sound = k;
      S.analog = localStorage.getItem(OUTPUT_KEY) === 'analog';
    } else ({ chip: S.sound, analog: S.analog } = SOUND_PRESETS[S.preset]);
  } catch (e) { /* ignore */ }
}
