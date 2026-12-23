// Finds where music starts over, so that it can loop without a gap, and writes loop points into files.
import { fft, mono } from './sound.js';
import { clamp, deutf8, fail, range, tick, utf8 } from './lib.js';

const BANDS = 48, SIZE = 2048, HOP = 1024, ALIKE = 0.75;
// What the music sounds like at each moment, as one arrow of length 1. How loud it is and what never changes don't count.
function shapes(x, rate) {
  const step = Math.max(1, Math.round(rate / 12000)), n = Math.floor(x.length / step), low = new Float32Array(n), T = Math.max(0, Math.floor((n - SIZE) / HOP) + 1), out = new Float32Array(T * BANDS), heard = new Uint8Array(T);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < step; k++) s += x[i * step + k]; low[i] = s / step; }
  const band = Int32Array.from({ length: SIZE / 2 }, (_, k) => { const f = (k * rate) / step / SIZE; return f < 60 || f > 5000 ? -1 : Math.floor((BANDS * Math.log(f / 60)) / Math.log(5000 / 60 + 1e-6)); }), win = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE)), re = new Float64Array(SIZE), im = new Float64Array(SIZE), usual = new Float64Array(BANDS);
  let count = 0;
  for (let t = 0; t < T; t++) {
    let power = 0; for (let i = 0; i < SIZE; i++) { const s = low[t * HOP + i]; power += s * s; re[i] = s * win[i]; im[i] = 0; }
    if (power / SIZE < 1e-7) continue; // quieter than -70 dB
    fft(re, im);
    const e = new Float64Array(BANDS); for (let k = 0; k < SIZE / 2; k++) if (band[k] >= 0) e[band[k]] += re[k] * re[k] + im[k] * im[k];
    const floor = Math.max(...e) * 1e-5 + 1e-12; let mean = 0; for (let b = 0; b < BANDS; b++) { e[b] = Math.log(e[b] + floor); mean += e[b] / BANDS; }
    for (let b = 0; b < BANDS; b++) { out[t * BANDS + b] = e[b] - mean; usual[b] += e[b] - mean; } heard[t] = 1; count++;
  }
  for (let t = 0; t < T; t++) if (heard[t]) { let s = 0; for (let b = 0; b < BANDS; b++) { const i = t * BANDS + b; out[i] -= usual[b] / count; s += out[i] * out[i]; } s = Math.sqrt(s) || 1; for (let b = 0; b < BANDS; b++) out[t * BANDS + b] /= s; }
  return { out, T, hop: HOP * step, last: heard.lastIndexOf(1) + 1 };
}
// How far the sound at b has to move, at most `reach` samples, to fit the sound at a best, and how well it fits then (1 = the same).
function fit(x, a, b, len, reach) {
  let N = 1; while (N < len + 2 * reach) N *= 2;
  const re = new Float64Array(N), im = new Float64Array(N), from = b - reach, B = (i) => x[from + i] || 0;
  let ea = 0; for (let i = 0; i < len; i++) { re[i] = x[a + i] || 0; ea += re[i] * re[i]; } for (let i = 0; i < len + 2 * reach; i++) im[i] = B(i);
  fft(re, im); // both at once: the first in the real part, the second in the imaginary one
  const pr = new Float64Array(N), pi = new Float64Array(N);
  for (let k = 0; k < N; k++) { const j = (N - k) % N, ar = (re[k] + re[j]) / 2, ai = (im[k] - im[j]) / 2, br = (im[k] + im[j]) / 2, bi = (re[j] - re[k]) / 2; pr[k] = ar * br + ai * bi; pi[k] = -(ar * bi - ai * br); }
  fft(pr, pi); // of the conjugate, which is the inverse transform up to a factor
  let eb = 0, best = -1, shift = 0; for (let i = 0; i < len; i++) eb += B(i) ** 2;
  for (let d = 0; d <= 2 * reach; d++) { const r = pr[d] / N / Math.sqrt(ea * eb + 1e-12); if (r > best) { best = r; shift = d - reach; } eb += B(d + len) ** 2 - B(d) ** 2; }
  return { shift, same: best };
}
// Gives the best loops as [{ start, end, same, run, whole }] in samples: `end` is the first sample that is not played any more, `run` how long
// the music after it is the same as after `start`, and whole tells that it stays so to the end of the file.
export async function findLoops(buf, { min = 10, ctx }) {
  const x = mono(buf), rate = buf.sampleRate, { out: f, T, hop, last } = shapes(x, rate), from = Math.max(1, Math.round((min * rate) / hop)), wide = Math.ceil((1.5 * rate) / hop), found = [];
  for (let lag = from; lag < last - wide; lag++) {
    if (lag % 64 === 0) { await tick(); if (ctx.signal.aborted) return []; ctx.progress((lag - from) / (last - from) * 0.7, 'Listening for repeats'); }
    // The stretch that is most alike at this distance, and the one that is so up to the end of the music.
    let sum = 0, start = 0, best = 0, at = 0, to = 0, tail = 0, tailAt = 0; const n = last - lag, s = new Float32Array(n);
    for (let t = 0; t < n; t++) {
      let dot = 0; for (let i = t * BANDS, j = i + lag * BANDS, e = i + BANDS; i < e; i++, j++) dot += f[i] * f[j];
      s[t] = dot - ALIKE; sum += s[t]; if (sum <= 0) { sum = 0; start = t + 1; } else if (sum > best) { best = sum; at = start; to = t + 1; }
    }
    sum = 0; for (let t = n - 1; t >= 0; t--) { sum += s[t]; if (sum > tail) { tail = sum; tailAt = t; } if (sum < -2) break; }
    if (to - at >= wide) found.push({ lag, at, to, score: best }); if (n - tailAt >= wide && tail > 0) found.push({ lag, at: tailAt, to: n, score: tail, tail: true });
  }
  const pick = (l) => { const kept = []; for (const c of l.sort((p, q) => q.score - p.score)) { if (kept.length > 14) break; if (!kept.some((k) => Math.abs(k.lag - c.lag) < 4)) kept.push(c); } return kept; };
  const todo = [...pick(found.filter((c) => !c.tail)), ...pick(found.filter((c) => c.tail))], loops = [], block = 1024;
  for (const [i, c] of todo.entries()) {
    ctx.progress(0.7 + (0.3 * i) / todo.length, 'Fitting the ends together'); await tick(); if (ctx.signal.aborted) return [];
    const len = Math.min(32768, (c.to - c.at) * hop), tries = [0.5, 0.25, 0.75].map((p) => { const a = Math.round((c.at + (c.to - c.at) * p) * hop - len / 2); return { a, ...fit(x, Math.max(0, a), Math.max(0, a) + c.lag * hop, len, 2 * hop) }; }).sort((p, q) => q.same - p.same), t = tries[0], period = c.lag * hop + t.shift;
    // How far the same music goes on in both directions, piece by piece.
    const alike = (k) => { let ab = 0, aa = 0, bb = 0; for (let j = k * block, e = j + 2 * block; j < e; j++) { const p = x[j], q = x[j + period]; if (q === undefined) return false; ab += p * q; aa += p * p; bb += q * q; } return aa + bb < 1e-5 * block || ab > 0.7 * Math.sqrt(aa * bb); };
    let a = Math.floor((Math.max(0, t.a) + len / 2) / block), z = a; const exact = t.same > 0.85;
    if (exact) { while (a > 0 && (alike(a - 1) || (a > 1 && alike(a - 2)))) a--; while (alike(z + 1) || alike(z + 2)) z++; a *= block; z = Math.min(x.length - period, (z + 2) * block); } else { a = c.at * hop; z = c.to * hop; }
    // Within a second from there, the first place where the music after both ends is as equal as it gets.
    const span = 256, lo = Math.max(0, a - 2 * block), hi = Math.min(z, a + rate, x.length - period - span); if (hi <= lo) continue;
    const gap = new Float64Array(hi - lo); let e = 0; for (let j = 0; j < span; j++) e += (x[lo + j] - x[lo + j + period]) ** 2;
    for (let j = lo; j < hi; j++) { gap[j - lo] = e; e += (x[j + span] - x[j + span + period]) ** 2 - (x[j] - x[j + period]) ** 2; }
    const least = gap.reduce((m, v) => Math.min(m, v), Infinity), start = lo + gap.findIndex((v) => v <= least * 1.5 + span * 1e-9);
    loops.push({ start, end: start + period, same: clamp(t.same, 0, 1), exact, run: (z - start) / rate, whole: exact && z + period >= (last - 6) * hop });
  }
  // Loops that fit up to the end come first. Of two that fit equally long, the longer one leaves nothing of the music out.
  const rank = (l) => (l.exact ? 1 : 0) + (l.whole ? 1 : 0), out = [];
  for (const l of loops.sort((p, q) => rank(q) - rank(p) || Math.round(q.run / 2) - Math.round(p.run / 2) || q.end - q.start - p.end + p.start)) if (out.length < 5 && l.run > 0.5 && !out.some((o) => Math.abs(o.end - o.start - l.end + l.start) < rate / 50)) out.push(l);
  return out;
}

/* ---------- writing the points ---------- */
// A WAV file with its loop in a "smpl" chunk, as samplers and game engines read it. All else in the file stays.
export function wavLoop(bytes, start, end) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), id = (o) => String.fromCharCode(...bytes.subarray(o, o + 4)), keep = [];
  if (id(0) !== 'RIFF' || id(8) !== 'WAVE') fail('This is not a WAV file of the usual kind.');
  let rate = 0;
  for (let o = 12; o + 8 <= bytes.length;) { const n = d.getUint32(o + 4, true), z = Math.min(bytes.length, o + 8 + n); if (id(o) === 'fmt ') rate = d.getUint32(o + 12, true); if (id(o) !== 'smpl') keep.push(bytes.subarray(o, z), new Uint8Array((z - o) % 2)); o += 8 + n + (n % 2); }
  const s = new DataView(new ArrayBuffer(68)); [...'smpl'].forEach((c, i) => s.setUint8(i, c.charCodeAt(0)));
  // Size, maker, product, length of a sample in ns, middle C, three unused ones, one loop, no more data. Then the loop: number, forwards, first and last sample, fraction, without end.
  [60, 0, 0, Math.round(1e9 / rate), 60, 0, 0, 0, 1, 0, 0, 0, start, end - 1, 0, 0].forEach((v, i) => s.setUint32(4 + i * 4, v, true));
  const all = [...keep, new Uint8Array(s.buffer)], head = new DataView(new ArrayBuffer(12)), size = all.reduce((n, b) => n + b.length, 4);
  range(4, (i) => { head.setUint8(i, 'RIFF'.charCodeAt(i)); head.setUint8(8 + i, 'WAVE'.charCodeAt(i)); }); head.setUint32(4, size, true);
  return new Blob([head, ...all]);
}
// The comments of a music file with LOOPSTART and LOOPLENGTH in place of any older loop points.
function comments(b, start, end) {
  const d = new DataView(b.buffer, b.byteOffset, b.length); let o = 0; const take = () => { const n = d.getUint32(o, true); o += 4 + n; if (o > b.length) throw new RangeError('cut off'); return b.subarray(o - n, o); };
  const vendor = take(), n = d.getUint32(o, true), list = []; o += 4; for (let i = 0; i < n; i++) list.push(take());
  const all = [vendor, null, ...list.filter((x) => !/^loop(?:start|length|end)=/i.test(deutf8(x.subarray(0, 12)))), utf8(`LOOPSTART=${start}`), utf8(`LOOPLENGTH=${end - start}`)], u32 = (x) => new Uint8Array(Uint32Array.of(x).buffer);
  return joined(all.flatMap((x) => (x ? [u32(x.length), x] : [u32(all.length - 2)])));
}
const joined = (list) => { const out = new Uint8Array(list.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of list) { out.set(x, o); o += x.length; } return out; };
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n << 24; for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1; return c; });
const starts = (b, s) => [...s].every((c, i) => b[i] === c.charCodeAt(0));
// An OGG (Vorbis or Opus) or FLAC file with loop points as tags, or null for other files. The sound itself is copied byte by byte.
export function tagLoop(b, start, end) { try { return tagged(b, start, end); } catch (e) { if (e instanceof RangeError) return null; throw e; } } // cut off somewhere in its tags
function tagged(b, start, end) {
  if (starts(b, 'fLaC')) {
    const blocks = []; let o = 4, last = false;
    while (!last) { if (o + 4 > b.length) return null; const n = b[o + 1] * 65536 + b[o + 2] * 256 + b[o + 3]; last = b[o] > 127; blocks.push({ type: b[o] & 127, data: b.subarray(o + 4, o + 4 + n) }); o += 4 + n; }
    if (o > b.length) return null;
    let old = blocks.find((x) => x.type === 4); if (!old) blocks.splice(1, 0, old = { type: 4, data: new Uint8Array(8) });
    old.data = comments(old.data, start, end);
    return new Blob([b.subarray(0, 4), ...blocks.flatMap(({ type, data }, i) => [Uint8Array.of(type | (i === blocks.length - 1 ? 128 : 0), data.length >> 16, data.length >> 8, data.length), data]), b.subarray(o)]);
  }
  if (!starts(b, 'OggS') || b.length < 27) return null;
  const d = new DataView(b.buffer, b.byteOffset, b.length), serial = d.getUint32(14, true), pages = [];
  for (let o = 0; o + 27 <= b.length && starts(b.subarray(o, o + 4), 'OggS');) { const n = b[o + 26], lace = b.subarray(o + 27, o + 27 + n), size = lace.reduce((x, y) => x + y, 0); pages.push({ o, lace, body: b.subarray(o + 27 + n, o + 27 + n + size), mine: d.getUint32(o + 14, true) === serial }); o += 27 + n + size; }
  const vorbis = starts(pages[0].body, '\x01vorbis'); if (!vorbis && !starts(pages[0].body, 'OpusHead')) return null;
  // The second packet holds the comments. In Vorbis a third one with the tables follows. The sound starts on a new page.
  const packets = [], count = vorbis ? 2 : 1; let part = [], k = 1;
  for (; packets.length < count; k++) { const p = pages[k]; if (!p?.mine) return null; let o = 0; for (const n of p.lace) { part.push(p.body.subarray(o, o + n)); o += n; if (n < 255) { packets.push(joined(part)); part = []; } } }
  const head = vorbis ? 7 : 8; packets[0] = joined([packets[0].subarray(0, head), comments(packets[0].subarray(head), start, end), vorbis ? Uint8Array.of(1) : new Uint8Array()]);
  const lace = packets.flatMap((p) => [...range(Math.floor(p.length / 255), () => 255), p.length % 255]), data = joined(packets), out = [b.subarray(0, pages[1].o)]; let seq = 1, at = 0;
  const seal = (p) => { let c = 0; for (const x of p) c = (c << 8) ^ CRC[(c >>> 24) ^ x]; new DataView(p.buffer).setUint32(22, c, true); out.push(p); };
  for (let i = 0; i < lace.length; i += 255) {
    const l = lace.slice(i, i + 255), n = l.reduce((x, y) => x + y, 0), p = new Uint8Array(27 + l.length + n), v = new DataView(p.buffer);
    p.set(b.subarray(0, 4)); p[5] = i && lace[i - 1] === 255 ? 1 : 0; v.setBigInt64(6, l.some((x) => x < 255) ? 0n : -1n, true); v.setUint32(14, serial, true); v.setUint32(18, seq++, true); p[26] = l.length; p.set(l, 27); p.set(data.subarray(at, at + n), 27 + l.length); at += n; seal(p);
  }
  for (const p of pages.slice(k)) { const x = b.slice(p.o, p.o + 27 + p.lace.length + p.body.length); if (!p.mine) { out.push(x); continue; } const v = new DataView(x.buffer); v.setUint32(18, seq++, true); v.setUint32(22, 0, true); seal(x); }
  return new Blob(out);
}
