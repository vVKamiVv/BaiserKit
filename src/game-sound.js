// Sound files of PlayStation and PSP games: VAG files, and what a RIFF file (WAV, AT3) says about itself and its loops.
import { audioBuffer, fail, range } from './lib.js';

const MOST = 100; // loops: real files have one or two, a damaged one could claim millions
const FILTERS = [[0, 0], [60, 0], [115, -52], [98, -55], [122, -60]];
// { sound, name, loops: [{ start, end }] } of a VAG file, or null for other files. end is the first sample after the loop.
// shortcut: one channel, as the tools for the PSP write it; add the others when somebody has such a file.
export async function vag(f) {
  const head = new DataView(await f.slice(0, 48).arrayBuffer()); if (head.byteLength < 48 || head.getUint32(0) !== 0x56414770) return null; // "VAGp"
  const long = head.getUint32(12), rate = head.getUint32(16), rest = f.size - 48, name = new TextDecoder('latin1').decode(new Uint8Array(head.buffer, 32, 16)).replace(/[\0-\x1f].*/s, '');
  if (head.getUint32(4) >= 0x20000) fail(`"${f.name}" holds HEVAG sound of the PS Vita, which this app can't read.`);
  if (!(rate >= 3000 && rate <= 192000)) fail(`"${f.name}" is damaged: its sample rate can't be ${rate} Hz.`);
  if (long && rest >= 2 * long) fail(`"${f.name}" holds more than one channel. This app reads VAG files with one.`);
  if (Math.min(long || rest, rest) > 16e7) fail(`"${f.name}" is too long. This tool keeps the whole sound in memory.`);
  const b = new Uint8Array(await f.slice(48, 48 + (long || rest)).arrayBuffer()); let blocks = Math.floor(b.length / 16);
  while (blocks && b[blocks * 16 - 15] === 7) blocks--; // the mark at the end is no sound
  if (!blocks) fail(`"${f.name}" has no sound in it.`);
  const sound = audioBuffer(1, blocks * 28, rate), out = sound.getChannelData(0), loops = []; let one = 0, two = 0, from = -1;
  for (let k = 0; k < blocks; k++) {
    const o = k * 16, shift = (b[o] & 15) > 12 ? 9 : b[o] & 15, [p, q] = FILTERS[b[o] >> 4] ?? FILTERS[0], flag = b[o + 1];
    if (flag & 4 && flag < 7) from = k;
    if ((flag & 3) === 3 && flag < 7 && from >= 0 && loops.length < MOST) loops.push({ start: from * 28, end: (k + 1) * 28 });
    for (let i = 0; i < 28; i++) {
      const x = (b[o + 2 + (i >> 1)] >> (i & 1 ? 4 : 0)) & 15, s = flag === 7 ? 0 : Math.max(-32768, Math.min(32767, ((x << 28) >> 16 >> shift) + Math.trunc((one * p + two * q) / 64))); // rounded as ffmpeg does it
      two = one; one = s; out[k * 28 + i] = s / 32768;
    }
  }
  return { sound, name, loops };
}

// { atrac, channels, rate, bitrate, samples, skip, loops: [{ start, end }] }, or null for other files. Reads only the parts around the sound.
export async function riff(f) {
  const part = async (o, n) => new DataView(await f.slice(o, o + n).arrayBuffer()), id = (d, o) => (d.byteLength < o + 4 ? '' : String.fromCharCode(...new Uint8Array(d.buffer, o, 4)));
  const top = await part(0, 12), r = { atrac: '', skip: 0, loops: [] }; if (id(top, 0) !== 'RIFF' || id(top, 8) !== 'WAVE') return null;
  for (let o = 12, k = 0; o + 8 <= f.size && k < 1000; k++) {
    const head = await part(o, 8), n = head.getUint32(4, true), b = await part(o + 8, Math.min(n, 2436)), at = (i) => b.getUint32(i, true), name = id(head, 0), size = b.byteLength;
    if (name === 'fmt ' && size >= 16) {
      const tag = b.getUint16(0, true); Object.assign(r, { channels: b.getUint16(2, true), rate: at(4), bitrate: at(8) * 8 });
      if (tag === 0x270) r.atrac = 'ATRAC3'; else if (tag === 0xfffe && size >= 40 && at(24) === 0xe923aabf) r.atrac = 'ATRAC3+';
    } else if (name === 'fact' && size >= 4) { r.samples = at(0); r.run = size >= 12 ? at(8) : size >= 8 ? at(4) : 0; } // the last number is the run-in as decoders need it
    else if (name === 'smpl' && size >= 36) range(Math.min(MOST, at(28)), (i) => { const p = 36 + i * 24; if (r.loops.length < MOST && p + 24 <= size && at(p + 12) >= at(p + 8)) r.loops.push({ start: at(p + 8), end: at(p + 12) + 1 }); });
    o += 8 + n + (n % 2);
  }
  if (r.atrac && r.loops.every((l) => l.start >= r.run)) r.skip = r.run ?? 0;
  return r.rate ? r : null;
}
