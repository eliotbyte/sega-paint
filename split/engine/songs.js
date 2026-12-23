// The songs from the games (read-only): their files are a part of their own, whose address each application's config.js gives.
import { unpackSong } from './songpack.js';

export const SONGS = import.meta.resolve('songs/');
export const listRefs = () => fetch(SONGS + 'index.json').then((r) => r.json());

// Reference song with its display metadata merged in.
export async function fetchRef(dir) {
  const base = `${SONGS}${dir}/`;
  const [song, meta] = await Promise.all([
    fetch(base + 'song.json').then((r) => r.json()).then(unpackSong), // stored by column (tools/songpack.py)
    fetch(base + 'meta.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  for (const L of song.layers) Object.assign(L, meta.layers?.[L.id] || {});
  (song.samples || []).forEach((smp, i) => Object.assign(smp, meta.samples?.[i] || {}));
  song.game = meta.game || song.game || '';
  // the Description panel's pages (pictures go by the song's folder); not enumerable, so a saved copy leaves them out
  if (meta.info?.pages?.length) Object.defineProperty(song, 'info', { value: { ...meta.info, base }, configurable: true });
  return song;
}

const banks = new Map();
export async function fetchBank(dir, file) {
  const key = dir + '/' + file;
  if (!banks.has(key)) banks.set(key, fetch(SONGS + key).then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b)));
  return banks.get(key);
}
