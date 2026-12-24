// Reading videos, and the timeline of the Video Editor: what plays when, and how it becomes one file. The screen of the editor is studios/video.js.
// A project is { clips, texts, music, shape, size }. Clips play one after another: { src, from, to, speed, volume, fadeIn, fadeOut }, from and to in the time of the file.
// Texts are those of the board (layers.js) with from and to in the time of the finished video. Music is { src, volume, again } or null.
import { audioBuffer, canvas, clamp, clock, clone, fail, file, gif, loadImage, num, scaled, sum, tick, UserError, wav } from './lib.js';
import { reread, stretch, toChannels } from './sound.js';
import { vag } from './game-sound.js';
import { paint } from './studios/layers.js';

/* ---------- reading ---------- */
export async function source(f, need) {
  const game = need === 'audio' && await vag(f); if (game) f = wav(game.sound, 'sound.wav');
  const m = await import('mediabunny'), input = new m.Input({ formats: m.ALL_FORMATS, source: new m.BlobSource(f) });
  let video, audio, length;
  try { video = await input.getPrimaryVideoTrack(); audio = await input.getPrimaryAudioTrack(); length = await input.computeDuration(); } catch { fail(`"${f.name}" could not be read. ${need === 'audio' ? 'MP3, WAV, FLAC, OGG, M4A and the common video files' : 'MP4, MOV, MKV, WebM and TS files'} work.`); }
  if (need === 'video' && !video) fail(`"${f.name}" has no video in it.`);
  if (need === 'video' && !(await video.canDecode())) fail(`This PC cannot decode the video in "${f.name}" (${(await video.getCodec()) ?? 'unknown format'}).`);
  if (need === 'audio' && !audio) fail(`"${f.name}" has no sound.`);
  return { m, input, video, audio, length, f };
}
export const even = (x) => Math.max(16, Math.round(x / 2) * 2);
export const shape = async (t) => [await t.getDisplayWidth(), await t.getDisplayHeight()];
export const fitted = (w, ht, short) => { const k = short ? Math.min(1, short / Math.min(w, ht)) : 1; return { width: even(w * k), height: even(ht * k) }; };
export const formatOf = (m, kind) => new (kind === 'webm' ? m.WebMOutputFormat : m.Mp4OutputFormat)();
export const FALLBACK = 'This PC has no MP4 encoder, so the result is a WebM file.';
// Pictures of a video at the given times, drawn at most `width` pixels wide.
export async function* frames(s, times, width) {
  const [w] = await shape(s.video), sink = new s.m.CanvasSink(s.video, width && width < w ? { width: Math.round(width) } : {}), first = await s.video.getFirstTimestamp();
  let i = 0;
  for await (const x of sink.canvasesAtTimestamps(times.map((t) => Math.max(t, first)))) yield { canvas: x && clone(x.canvas), t: times[i++] };
}

/* ---------- the timeline ---------- */
export const MIN = 0.1; // seconds: the shortest clip
const RATE = 48000, HOUR = 3600;
// A file for the timeline. kind: image, video or audio. Of a picture only a small copy stays in memory, the file is read again for saving.
export async function opened(f, kind) {
  if (kind === 'image') { const c = await loadImage(f), k = Math.min(1, 1600 / Math.max(c.width, c.height)); return { f, picture: k < 1 ? scaled(c, Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k))) : c, w: c.width, h: c.height, begin: 0, length: HOUR, rate: 0 }; }
  const own = await source(f, kind), first = await own.input.getFirstTimestamp(), late = first >= 0.1 ? first : 0; // a recording may begin at any time of its clock
  if (!(own.length > late && own.length - late <= 24 * HOUR)) fail(`"${f.name}" says that it is ${num((own.length - late) / HOUR, 0)} hours long. It may be damaged.`);
  const s = await rebox(own, kind, late), begin = s === own ? late : 0, hz = await s.audio?.getSampleRate(), sound = hz >= 3000 && hz <= 768000 && (await s.audio.getNumberOfChannels()) <= 32 && (await s.audio.canDecode()); // what an AudioBuffer can hold
  if (kind === 'audio') { if (!sound) fail(`This app cannot read the sound in "${f.name}".`); return { f, s, box: s.f, begin, length: s.length, sound }; }
  const [w, h] = await shape(s.video);
  return { f, s, box: s.f, w, h, begin, length: s.length, sound, deaf: !!own.audio && !sound, rate: (await s.video.computePacketStats(200)).averagePacketRate };
}
// Players cannot read TS files, and some recordings begin at a late time. An MP4 around the same pictures, not encoded again, solves both.
async function rebox(s, kind, late) {
  const { m, input } = s;
  if ((await input.getFormat()) !== m.MPEG_TS && !late) return s;
  if (s.f.size > 1.5e9) return s; // it all goes into memory
  // Gaps in PCM sound get filled up, so a tiny file could become a huge one. Without gaps, a file has at least one byte for each sample.
  if ((await s.audio?.getCodec())?.startsWith('pcm') && (await s.audio.computeDuration() - late) * (await s.audio.getSampleRate()) * (await s.audio.getNumberOfChannels()) > s.f.size) return s;
  try {
    const out = new m.Output({ format: new m.Mp4OutputFormat(), target: new m.BufferTarget() });
    await (await m.Conversion.init({ input, output: out, tracks: 'primary', showWarnings: false })).execute();
    return await source(file(out.target.buffer, `${s.f.name}.mp4`), kind);
  } catch (e) { console.info('Used as it is:', e.message); return s; }
}
export const clipOf = (src) => ({ src, from: src.begin, to: src.picture ? 4 : src.length, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0 });
export const lasts = (c) => (c.to - c.from) / c.speed;
export const total = (p) => sum(p.clips.map(lasts));
// What plays at second t. After the end it is the end of the last clip.
export function at(p, t) {
  let start = 0;
  for (const [i, clip] of p.clips.entries()) {
    const end = start + lasts(clip);
    if (t < end || i === p.clips.length - 1) return { i, clip, start, end, own: clamp(clip.from + (t - start) * clip.speed, clip.from, clip.to) };
    start = end;
  }
  return null;
}
export function split(p, t) {
  const w = at(p, t);
  if (!w || t - w.start < MIN || w.end - t < MIN) return false;
  p.clips.splice(w.i, 1, { ...w.clip, to: w.own, fadeOut: 0 }, { ...w.clip, ...(w.clip.src.picture ? { to: w.clip.to - w.own } : { from: w.own }), fadeIn: 0 }); // a picture always counts from 0
  return true;
}
// Moves a clip so that it starts as close as possible to second t.
export function moved(p, c, t) {
  const rest = p.clips.filter((x) => x !== c), gap = (k) => Math.abs(sum(rest.slice(0, k).map(lasts)) - t);
  let best = 0;
  for (let k = 1; k <= rest.length; k++) if (gap(k) < gap(best)) best = k;
  p.clips = rest.toSpliced(best, 0, c);
}
// How much of a clip is seen and heard, t seconds after it began.
export const shade = (c, t) => clamp(Math.min(c.fadeIn ? t / c.fadeIn : 1, c.fadeOut ? (lasts(c) - t) / c.fadeOut : 1), 0, 1);
// Pictures per second: those of the fastest clip. Recordings with an uneven rate get 30 or 60.
const RATES = [24000 / 1001, 24, 25, 30000 / 1001, 30, 50, 60000 / 1001, 60];
export function rate(p) {
  const r = Math.max(0, ...p.clips.map((c) => c.src.rate || 0)), near = RATES.toSorted((a, b) => Math.abs(a - r) - Math.abs(b - r))[0];
  return Math.abs(near - r) < near * 0.005 ? near : r > 31 ? 60 : 30;
}
// The size of the finished picture, from the first video or the chosen shape. A title picture in front changes nothing. The texts move along.
export function reshape(p) {
  if (!p.clips.length) return;
  const { w, h, picture } = (p.clips.find((c) => !c.src.picture) ?? p.clips[0]).src, short = Math.min(w, h, picture ? 1080 : 2160), r = +p.shape || w / h, size = r > 1 ? [even(short * r), even(short)] : [even(short), even(short / r)], [x, y] = size.map((n, i) => n / p.size[i]);
  if (x === 1 && y === 1) return;
  p.size = size;
  p.texts.forEach((o) => { o.x *= x; o.y *= y; o.w *= x; o.size *= x; o.line *= x; }); // all by the width, so that the way back undoes it
}
// How big a picture shows in a frame. Sizes are even numbers, so a rest of less than two pixels is no border.
function room(w, h, pw, ph) { const k = Math.min(w / pw, h / ph); return [[w, pw * k], [h, ph * k]].map(([all, x]) => (all - x < 2 ? all : x)); }
export function compose(g, w, h, pic, light) {
  g.fillStyle = '#000000'; g.fillRect(0, 0, w, h);
  if (pic) { const [pw, ph] = room(w, h, pic.videoWidth || pic.width, pic.videoHeight || pic.height); g.imageSmoothingQuality = 'high'; g.drawImage(pic, (w - pw) / 2, (h - ph) / 2, pw, ph); }
  if (light < 1) { g.globalAlpha = 1 - light; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
}
export const seen = (o, t) => o.from - 1e-3 <= t && t < o.to - 1e-3; // times of texts are kept to the millisecond

/* ---------- one file ---------- */
async function* shots({ src }, times, width, height) {
  const [w, h] = room(width, height, src.w, src.h).map((x) => Math.max(1, Math.round(x)));
  if (src.picture) { const c = scaled(await loadImage(src.f), w, h); for (let i = 0; i < times.length; i++) yield c; return; }
  const first = await src.s.video.getFirstTimestamp();
  for await (const x of new src.s.m.CanvasSink(src.s.video, { width, height, fit: w === width && h === height ? 'fill' : 'contain', poolSize: 2 }).canvasesAtTimestamps(times.map((t) => Math.max(t, first)))) yield x?.canvas;
}
// Draws one picture after another on c. Each shows the middle of its moment, so that rounded times in a file never show a picture twice.
async function* pictures(p, c, n, fps, { signal, progress }) {
  const g = c.getContext('2d'), when = (i) => (i + 0.5) / fps;
  let i = 0, start = 0;
  for (const clip of p.clips) {
    const end = start + lasts(clip), mine = [];
    for (let k = i; k < n && (when(k) < end || clip === p.clips.at(-1)); k++) mine.push(when(k));
    for await (const pic of shots(clip, mine.map((t) => Math.min(clip.from + (t - start) * clip.speed, clip.to)), c.width, c.height)) {
      if (signal.aborted) return;
      const t = when(i++);
      compose(g, c.width, c.height, pic, shade(clip, t - start));
      g.save(); g.scale(c.width / p.size[0], c.height / p.size[1]);
      p.texts.filter((o) => seen(o, t)).forEach((o) => paint(g, o));
      g.restore();
      yield c;
      progress(i / n, `Picture ${num(i)} of ${num(n)}`);
    }
    start = end;
  }
}
// Reads the sound of a file forwards and keeps what was asked for last. MKV and WebM round their times to milliseconds, so each new start
// may lie a little off. One reading for all pieces that follow each other, with every buffer right behind the last one, leaves no clicks.
function reader({ f, s: { m, audio } }) {
  let it = null, begun = false, kept = [], low = 0, reached = 0;
  const close = () => it?.return();
  return { f, close, async read(from, to) {
    if (!it || from < low || from > reached + 10) { await close(); it = new m.AudioBufferSink(audio).buffers(Math.max(0, from)); begun = false; kept = []; reached = from; }
    low = from; kept = kept.filter((x) => x.end > from);
    while (reached < to) {
      const { value } = await it.next();
      if (!value) { reached = Infinity; break; }
      const timestamp = begun && Math.abs(value.timestamp - reached) < 0.003 ? reached : value.timestamp;
      kept.push({ timestamp, buffer: toChannels(value.buffer, 2, false), end: reached = timestamp + value.duration });
      begun = true;
    }
    return kept.filter((x) => x.timestamp < to);
  } };
}
// The sound of a part of a file, as the samples of left and right.
async function heard(r, from, to, speed = 1) {
  let b = null;
  for (let t = from; t < to; t += 20) for (const { buffer, timestamp } of await r.read(t, Math.min(to, t + 20))) {
    if (!b) { // the header of a file may name another rate than the decoder gives
      const n = (to - from) * buffer.sampleRate;
      if (speed !== 1 && ((to - from) * Math.max(RATE, buffer.sampleRate)) / Math.min(1, speed) > HOUR / 2 * RATE) fail(`The part of "${r.f.name}" with another speed is too long to change its sound. Cut it into shorter clips, or set its volume to 0.`);
      b = audioBuffer(2, n, buffer.sampleRate);
    }
    const start = Math.round((timestamp - from) * b.sampleRate), skip = Math.max(0, -start);
    if (skip < buffer.length && start < b.length) for (const c of [0, 1]) b.copyToChannel(buffer.getChannelData(c).subarray(skip), c, start + skip);
  }
  const done = b && await reread(await stretch(b, speed), b.sampleRate, RATE);
  return [0, 1].map((c) => done?.getChannelData(c) ?? new Float32Array(0));
}
// n samples of a file from sample `at` on, both counted at 48000 a second. It is read from a whole second on, with a second more on both
// sides, so that a change of the rate leaves no click between two pieces either.
async function part(r, at, n) {
  const from = Math.floor(at / RATE) - 1, skip = at - from * RATE;
  return (await heard(r, from, Math.ceil((at + n) / RATE) + 1)).map((d) => d.subarray(skip, skip + n));
}
// The same for the music, which may begin again after its end. whole: its samples, if they are in memory.
async function tune({ src, again }, r, whole, at, n) {
  const out = [0, 1].map(() => new Float32Array(n)), long = Math.max(1, Math.floor(src.length * RATE));
  for (let i = 0; i < n && (again || at + i < long);) {
    const from = (at + i) % long, much = Math.min(n - i, long - from), piece = whole?.map((d) => d.subarray(from, from + much)) ?? await part(r, from, much);
    out.forEach((d, c) => d.set(piece[c], i)); i += much;
  }
  return out;
}
// The whole sound, in pieces of up to ten seconds.
export async function* sounds(p) {
  const readers = new Map(), of = (src) => { if (!readers.has(src)) readers.set(src, reader(src)); return readers.get(src); };
  try {
    const music = p.music?.volume ? p.music : null, needed = music && Math.min(music.src.length, total(p));
    const song = music && needed * Math.max(RATE, await music.src.s.audio.getSampleRate()) <= 600 * RATE ? await part(of(music.src), 0, Math.ceil(needed * RATE)) : null;
    let start = 0, done = 0;
    for (const clip of p.clips) {
      const end = start + lasts(clip), n = Math.round(end * RATE) - done, loud = clip.src.sound && clip.volume, all = loud && clip.speed !== 1 ? await heard(of(clip.src), clip.from, clip.to, clip.speed) : null;
      for (let a = 0; a < n; a += 10 * RATE) {
        const out = audioBuffer(2, Math.min(10 * RATE, n - a), RATE), long = out.length;
        const voice = all?.map((d) => d.subarray(a, a + long)) ?? (loud ? await part(of(clip.src), Math.round(clip.from * RATE) + a, long) : null), under = music && await tune(music, of(music.src), song, done + a, long);
        for (const c of [0, 1]) {
          const to = out.getChannelData(c);
          for (let i = 0; i < long; i++) to[i] = clamp((voice?.[c][i] ?? 0) * clip.volume * shade(clip, (a + i) / RATE) + (under ? under[c][i] * music.volume : 0), -1, 1);
        }
        yield out;
        await tick();
      }
      start = end; done += n;
    }
  } finally { for (const r of readers.values()) await r.close(); }
}
// kind: mp4, webm or gif. short: the shorter side in pixels, 0 for the full size. Nothing comes back after a stop.
export async function render(p, { kind, short = 0, fps = rate(p), name = 'video' }, ctx) {
  const long = total(p), n = Math.max(1, Math.round(long * fps)), { width, height } = fitted(...p.size, short), c = canvas(width, height), notes = [], ready = (r) => { r.info = `${width} × ${height}, ${clock(Math.round(long * 1000) / 1000)}`; return { file: r, notes }; };
  if (kind === 'gif') {
    if (n > 900) fail(`That would be ${num(n)} pictures, and 900 is the most for a GIF. Make the video shorter or choose fewer pictures per second.`);
    const r = await gif(pictures(p, c, n, fps, ctx), { delay: 1000 / fps, name: `${name}.gif` });
    return ctx.signal.aborted ? null : ready(r);
  }
  // shortcut: the finished file is kept in memory, stream it to disk if people edit whole films
  if (long > HOUR) fail(`This video is ${clock(Math.round(long))} long. It is put together in memory, which works for up to an hour.`);
  const m = await import('mediabunny'), mp4 = kind === 'mp4' && (await m.canEncodeVideo('avc', { width, height })), quality = new m.Quality('high');
  if (kind === 'mp4' && !mp4) notes.push(FALLBACK);
  const out = new m.Output({ format: formatOf(m, mp4 ? 'mp4' : 'webm'), target: new m.BufferTarget() }), film = new m.CanvasSource(c, { codec: mp4 ? 'avc' : 'vp9', quality });
  out.addVideoTrack(film, { frameRate: fps });
  const voice = p.music?.volume || p.clips.some((x) => x.src.sound && x.volume) ? new m.AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', quality }) : null;
  if (voice) out.addAudioTrack(voice);
  await out.start();
  // Both tracks at once: the file is written in time order, so one alone would wait for the other.
  let broken = null, i = 0;
  const talk = voice && (async () => { for await (const b of sounds(p)) { if (ctx.signal.aborted || broken) return; await voice.add(b); } voice.close(); })().catch((e) => { broken ??= e; });
  try {
    for await (const _ of pictures(p, c, n, fps, ctx)) { if (broken) break; await film.add(i++ / fps, 1 / fps); }
    if (!broken && !ctx.signal.aborted) { film.close(); ctx.progress(1, 'Finishing…'); await talk; }
    if (!broken && !ctx.signal.aborted) await out.finalize();
  } catch (e) { broken ??= e; }
  if (broken && /array ?buffer/i.test(broken.message)) broken = new UserError('The finished file gets too big for the memory. Choose a smaller size, or save the video in parts.');
  if (broken || ctx.signal.aborted) { await out.cancel().catch(() => {}); if (broken && !ctx.signal.aborted) throw broken; return null; }
  return ready(file(out.target.buffer, `${name}.${mp4 ? 'mp4' : 'webm'}`));
}
