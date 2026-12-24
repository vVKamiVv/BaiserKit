// Reading videos, and the timeline of the Video Editor: what plays when, and how it becomes one file. The screen of the editor is studios/video.js.
// A project is { clips, texts, sounds, music, shape, size }. Clips play one after another: { src, from, to, speed, volume, fadeIn, fadeOut } with from and to in the
// time of the file, blend and mix for the change from the clip before, and the look (PLAIN). Texts are those of the board (layers.js) with from and to in the time of
// the finished video. The same list holds videos and pictures on top: { t: 'layer', src, own, volume, radius, key, range, soft }, own being where they start in their
// file. Sounds are { src, from, to, own, volume, fadeIn, fadeOut }, with times as for texts. Music is { src, volume, again, duck } or null.
import { audioBuffer, canvas, clamp, clock, clone, fail, file, g2d, gif, loadImage, num, rgb, scaled, tick, UserError, wav } from './lib.js';
import { chroma } from './fx.js';
import { reread, stretch, toChannels } from './sound.js';
import { vag } from './game-sound.js';
import { paint, tall } from './studios/layers.js';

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

// The same, rough but light, for the timeline only. The graphics card would hold on to the big pictures these come from, which are gigabytes with many 4K videos.
export async function* tiny(s, times, width) {
  const [w, ht] = await shape(s.video), k = Math.min(1, width / w, (2 * width) / ht), to = [w, ht].map((x) => Math.max(1, Math.round(x * k))), first = await s.video.getFirstTimestamp();
  let i = 0;
  for await (const x of new s.m.VideoSampleSink(s.video).samplesAtTimestamps(times.map((t) => Math.max(t, first)))) {
    const c = x && canvas(...to); if (x) { x.draw(g2d(c), 0, 0, ...to); x.close(); }
    yield { canvas: c, t: times[i++] };
  }
}

/* ---------- the timeline ---------- */
export const MIN = 0.1; // seconds: the shortest clip
export const HOUR = 3600;
const RATE = 48000;
// A file for the timeline. kind: image, video or audio. Of a picture only a small copy stays in memory, the file is read again for saving.
export async function opened(f, kind) {
  if (kind === 'image') { const c = await loadImage(f), k = Math.min(1, 1600 / Math.max(c.width, c.height)); return { f, picture: k < 1 ? scaled(c, Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k))) : c, w: c.width, h: c.height, begin: 0, length: HOUR, rate: 0 }; }
  const own = await source(f, kind), first = await own.input.getFirstTimestamp(), late = first >= 0.1 ? first : 0; // a recording may begin at any time of its clock
  if (!(own.length > late && own.length - late <= 24 * HOUR)) fail(`"${f.name}" says that it is ${num((own.length - late) / HOUR, 0)} hours long. It may be damaged.`);
  const s = await rebox(own, kind, late), begin = s === own ? late : 0, hz = await s.audio?.getSampleRate(), sound = hz >= 3000 && hz <= 768000 && (await s.audio.getNumberOfChannels()) <= 32 && (await s.audio.canDecode()); // what an AudioBuffer can hold
  const load = s.video ? (await s.video.getCodedWidth()) * (await s.video.getCodedHeight()) : 0; // what a player decodes for each picture, also when only the sound is wanted
  if (kind === 'audio') { if (!sound) fail(`This app cannot read the sound in "${f.name}".`); return { f, s, box: s.f, begin, length: s.length, sound, load }; }
  const [w, h] = await shape(s.video);
  return { f, s, box: s.f, w, h, load, begin, length: s.length, sound, deaf: !!own.audio && !sound, rate: (await s.video.computePacketStats(200)).averagePacketRate };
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
export const clipOf = (src) => ({ src, from: src.begin, to: src.picture ? 4 : src.length, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, blend: '', mix: 1, ...PLAIN });
export const PLAIN = { zoom: 1, px: 0, py: 0, turn: 0, flip: false, light: 100, contrast: 100, color: 100 };
export const lasts = (c) => (c.to - c.from) / c.speed;
// Where each clip lies. mix: for how many seconds it blends with the one before it. Both play during that time, so the video gets shorter by it.
export function places(p) {
  let end = 0, before = 0;
  return p.clips.map((clip, i) => {
    const long = lasts(clip), mix = i && clip.blend ? Math.min(clip.mix, lasts(p.clips[i - 1]) - before, long) : 0, start = end - mix; // never three clips at once
    before = mix; end = start + long;
    return { i, clip, start, end, mix };
  });
}
export const total = (p) => places(p).at(-1)?.end ?? 0;
// What plays at second t, and under it the clip before, while they blend. After the end it is the end of the last clip.
export function at(p, t, list = places(p)) {
  const w = list.findLast((x) => x.start <= t) ?? list[0], before = list[w?.i - 1], own = (x) => ({ ...x, own: clamp(x.clip.from + (t - x.start) * x.clip.speed, x.clip.from, x.clip.to) });
  return w ? { ...own(w), under: before && t < before.end ? own(before) : null } : null;
}
export function split(p, t) {
  const list = places(p), w = at(p, t, list);
  if (!w || t - w.start < Math.max(MIN, w.mix) || w.end - t < Math.max(MIN, list[w.i + 1]?.mix ?? 0)) return false;
  p.clips.splice(w.i, 1, { ...w.clip, to: w.own, fadeOut: 0 }, { ...w.clip, ...(w.clip.src.picture ? { to: w.clip.to - w.own } : { from: w.own }), fadeIn: 0, blend: '' }); // a picture always counts from 0
  return true;
}
// Cuts something that lies on top or below, such as a sound. Gives the second half.
export function halve(list, o, t) {
  if (t - o.from < MIN || o.to - t < MIN) return null;
  const rest = { ...o, from: t, own: o.own + (o.src.picture ? 0 : t - o.from), ...('in' in o ? { in: '' } : { fadeIn: 0 }) };
  Object.assign(o, { to: t }, 'out' in o ? { out: '' } : { fadeOut: 0 }); list.splice(list.indexOf(o) + 1, 0, rest);
  return rest;
}
// Moves a clip so that it starts as close as possible to second t.
export function moved(p, c, t) {
  const rest = p.clips.filter((x) => x !== c), gaps = [0, ...places({ clips: rest }).map((x) => x.end)].map((x) => Math.abs(x - t));
  p.clips = rest.toSpliced(gaps.indexOf(Math.min(...gaps)), 0, c);
}
export const MOST = 5000; // clips, texts or sounds
// Every file that plays has a reader and a player of its own, so too many at the same moment would fill the memory. Says so, or gives undefined.
export function crowded(p) {
  const top = p.texts.filter((o) => o.src);
  // The most there is of something at one moment. What ends then no longer counts.
  const peak = (l, much) => { let now = 0, most = 0; for (const [, d] of l.flatMap((o) => [[o.from, much(o)], [o.to, -much(o)]]).sort(([a, x], [b, y]) => a - b || x - y)) most = Math.max(most, now += d); return most; };
  if ([p.clips, p.texts, p.sounds].some((l) => l.length > MOST)) return `At most ${num(MOST)} clips, texts or sounds fit in one video.`;
  if (peak(top, () => 1) > 10) return 'At most 10 videos and pictures can be on top at the same time.';
  if (peak(p.sounds, () => 1) > 30) return 'At most 30 sounds can play at the same time.';
  if (peak([...top, ...p.sounds], (o) => o.src.load ?? 0) > 10 * 3840 * 2160) return 'These videos are too large to play at the same time. Use fewer at once, or smaller ones.';
}
// How much of a clip is seen and heard, t seconds after it began.
export const shade = (c, t, long = lasts(c)) => clamp(Math.min(c.fadeIn ? t / c.fadeIn : 1, c.fadeOut ? (long - t) / c.fadeOut : 1), 0, 1);
// Pictures per second: those of the fastest video. Recordings with an uneven rate get 30 or 60.
const RATES = [24000 / 1001, 24, 25, 30000 / 1001, 30, 50, 60000 / 1001, 60];
export function rate(p) {
  const r = Math.max(0, ...[...p.clips, ...p.texts].map((c) => c.src?.rate || 0)), near = RATES.toSorted((a, b) => Math.abs(a - r) - Math.abs(b - r))[0];
  return Math.abs(near - r) < near * 0.005 ? near : r > 31 ? 60 : 30;
}
// The size of a clip's picture once it is turned.
export const sized = ({ src, turn }) => (turn % 180 ? [src.h, src.w] : [src.w, src.h]);
// The size of the finished picture, from the first video or the chosen shape. A title picture in front changes nothing. What lies on top moves along.
export function reshape(p) {
  if (!p.clips.length) return;
  const first = p.clips.find((c) => !c.src.picture) ?? p.clips[0], [w, h] = sized(first), short = Math.min(w, h, first.src.picture ? 1080 : 2160), r = +p.shape || w / h, size = r > 1 ? [even(short * r), even(short)] : [even(short), even(short / r)], [x, y] = size.map((n, i) => n / p.size[i]);
  if (x === 1 && y === 1) return;
  p.size = size;
  p.texts.forEach((o) => { o.x *= x; o.y *= y; for (const k of ['w', 'h', 'size', 'line', 'radius']) if (o[k]) o[k] *= x; }); // all by the width, so that the way back undoes it
}
export const seen = (o, t) => o.from - 1e-3 <= t && t < o.to - 1e-3; // times of texts are kept to the millisecond

/* ---------- one picture: the preview and the saved file both come from here ---------- */
// How big a picture shows in a frame. Sizes are even numbers, so a rest of less than two pixels is no border.
function room(w, h, pw, ph) { const k = Math.min(w / pw, h / ph); return [[w, pw * k], [h, ph * k]].map(([all, x]) => (all - x < 2 ? all : x)); }
const whole = (pic) => [pic.videoWidth || pic.width, pic.videoHeight || pic.height];
// Draws a picture into a box: all of it, or with cover as much as fills the box. px and py from -1 to 1 say which part shows when it is bigger than the box.
function put(g, pic, x, y, w, h, cover, { zoom, px, py, turn, flip, light, contrast, color } = PLAIN) {
  const side = turn % 180, [pw, ph] = side ? whole(pic).toReversed() : whole(pic), k = Math.max(w / pw, h / ph), [fw, fh] = (cover ? [pw * k, ph * k] : room(w, h, pw, ph)).map((n) => Math.round(n * zoom)), at = (all, n, by) => Math.round(((all - n) / 2) * (n > all ? 1 + by : 1)), [a, b] = side ? [fh, fw] : [fw, fh];
  g.save(); g.imageSmoothingQuality = 'high';
  if (light !== 100 || contrast !== 100 || color !== 100) g.filter = `brightness(${light}%) contrast(${contrast}%) saturate(${color}%)`;
  g.translate(x + at(w, fw, px) + fw / 2, y + at(h, fh, py) + fh / 2);
  if (flip) g.scale(-1, 1);
  g.rotate((turn * Math.PI) / 180); g.drawImage(pic, -a / 2, -b / 2, a, b); g.restore();
}
export function compose(g, w, h, pic, light, look) {
  g.fillStyle = '#000000'; g.fillRect(0, 0, w, h);
  if (pic) put(g, pic, 0, 0, w, h, false, look);
  if (light < 1) { g.globalAlpha = 1 - light; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
}
export const BLENDS = [['', 'Cut'], ['fade', 'Crossfade'], ['slide', 'Slide'], ['wipe', 'Wipe']];
let spare = null;
// The clips at one moment. now comes from at(), pic(clip) gives the picture of a clip.
export function scene(g, w, h, now, t, pic) {
  const { clip, under, start, mix } = now, one = (to, x) => compose(to, w, h, pic(x.clip), shade(x.clip, t - x.start), x.clip);
  if (!under) { one(g, now); return; }
  const q = clamp((t - start) / mix, 0, 1), { a, d } = g.getTransform(), size = [Math.ceil(w * a), Math.ceil(h * d)];
  one(g, under);
  if (spare?.width !== size[0] || spare.height !== size[1]) spare = canvas(...size);
  const top = spare.getContext('2d'); top.setTransform(a, 0, 0, d, 0, 0); one(top, now);
  g.save();
  if (clip.blend === 'fade') g.globalAlpha = q;
  if (clip.blend === 'wipe') { g.beginPath(); g.rect(0, 0, w * q, h); g.clip(); }
  g.drawImage(spare, clip.blend === 'slide' ? w * (1 - q) : 0, 0, size[0] / a, size[1] / d); g.restore();
}
export const MOVES = [['', 'At once'], ['fade', 'Fade'], ['slide', 'Slide'], ['pop', 'Pop']];
// How something on top comes in and goes out. a: how much of it shows, k: its size, x: how far it is off its place. wide: the width of the picture.
export function motion(o, t, wide = 0) {
  const out = { a: 1, k: 1, x: 0 }, long = Math.min(o.move, (o.to - o.from) / 2), middle = o.x + o.w / 2, reach = Math.hypot(o.w, o.h) / 2 + (o.size ?? 0);
  for (const [kind, s, far] of [[o.in, t - o.from, -middle - reach], [o.out, o.to - t, wide - middle + reach]]) {
    const q = kind ? clamp(s / long, 0, 1) - 1 : 0;
    if (kind === 'fade') out.a *= 1 + q; else if (kind === 'slide') out.x -= far * q ** 3; else if (kind === 'pop') out.k *= Math.max(0, 1 + 2.7 * q ** 3 + 1.7 * q ** 2); // a little too big before it rests
  }
  return out;
}
// Draws a text or a picture on top. rest: where it belongs, while someone works on it.
export function overlay(g, o, t, pic, wide, rest) {
  if (o.src && !pic) return;
  if (o.t === 'text') o.h = tall(g, o);
  const { a, k, x } = rest ? { a: 1, k: 1, x: 0 } : motion(o, t, wide), cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  g.save(); g.translate(cx + x, cy); g.scale(k, k); g.translate(-cx, -cy);
  paint(g, { ...o, a: (o.a ?? 100) * a, paint(to) { to.beginPath(); to.roundRect(o.x, o.y, o.w, o.h, Math.min(o.radius, o.w / 2, o.h / 2)); to.clip(); put(to, o.key ? keyed(pic, o) : pic, o.x, o.y, o.w, o.h, true); } });
  g.restore();
}
// The green screen: chroma of fx.js as a program for the graphics card, which does it many times faster. Without one, chroma itself does it.
const SHADER = `precision highp float; varying vec2 at; uniform sampler2D pic; uniform vec3 key, most; uniform float range, soft;
vec2 hue(vec3 c) { return vec2(dot(c, vec3(-.1687, -.3313, .5)), dot(c, vec3(.5, -.4187, -.0813))); }
void main() {
  vec4 p = texture2D(pic, at); vec3 c = p.rgb * 255., rest = c * (1. - most);
  float a = clamp((distance(hue(c), hue(key)) - range) / max(1., soft), 0., 1.), top = max(rest.r, max(rest.g, rest.b)), much = dot(c, most);
  if (much > top) c = rest + most * (top + (much - top) * .2 * a);
  gl_FragColor = vec4(c / 255., p.a * a);
}`;
let card = null;
function graphics() {
  const cv = canvas(1, 1), gl = cv.getContext('webgl', { premultipliedAlpha: false, antialias: false });
  if (!gl) return {};
  const prog = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 at; void main() { at = p; gl_Position = vec4(p * 2. - 1., 0, 1); }'], [gl.FRAGMENT_SHADER, SHADER]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return {};
  gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return { cv, gl, prog };
}
// The canvas that comes back is the same one each time, so it is drawn before the next call.
export function keyed(pic, { key, range, soft }, plain = false) {
  if (!plain && (!card || card.gl?.isContextLost())) card = graphics();
  const [w, h] = whole(pic), { cv, gl, prog } = plain ? {} : card;
  if (!gl) return chroma(scaled(pic, w, h), key, range, soft, 0.8);
  const c = rgb(key), most = c[1] >= c[0] && c[1] >= c[2] ? 1 : c[2] >= c[0] ? 2 : 0, to = (name) => gl.getUniformLocation(prog, name);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  gl.viewport(0, 0, w, h); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
  gl.uniform3f(to('key'), ...c); gl.uniform3f(to('most'), ...[0, 1, 2].map((i) => +(i === most))); gl.uniform1f(to('range'), range); gl.uniform1f(to('soft'), soft);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return cv;
}

/* ---------- one file ---------- */
// The pictures of a file at the given times. w and h: how big they are needed. Bigger than they are would only cost time.
async function* shots(src, times, w, h) {
  const less = w < src.w && h < src.h && { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
  if (src.picture) {
    let c = await loadImage(src.f);
    // Made smaller by the processor, because the graphics card would hold on to every full picture.
    if (less) { const full = c, g = g2d(c = canvas(less.width, less.height)); g.imageSmoothingQuality = 'high'; g.drawImage(full, 0, 0, c.width, c.height); full.width = 0; }
    for (let i = 0; i < times.length; i++) yield c;
    return;
  }
  const first = await src.s.video.getFirstTimestamp();
  for await (const x of new src.s.m.CanvasSink(src.s.video, { ...less, ...(less && { fit: 'fill' }), poolSize: 2 }).canvasesAtTimestamps(times.map((t) => Math.max(t, first)))) yield x?.canvas;
}
// Draws one picture after another on c. Each shows the middle of its moment, so that rounded times in a file never show a picture twice.
async function* pictures(p, c, n, fps, { signal, progress }) {
  const g = c.getContext('2d'), { width, height } = c, k = width / p.size[0], when = (i) => (i + 0.5) / fps, list = places(p), feeds = new Map();
  // Every clip and every video on top is read once, from its first to its last moment.
  async function next(item, i, last, own, w, h) {
    if (!feeds.has(item)) { const times = []; for (let j = i; j < n && last(when(j)); j++) times.push(own(when(j))); feeds.set(item, shots(item.src, times, w, h)); }
    return [item, (await feeds.get(item).next()).value];
  }
  const ofClip = ({ clip, start, end }, i) => { const [w, h] = room(width, height, ...sized(clip)).map((x) => x * clip.zoom); return next(clip, i, (t) => t < end || clip === p.clips.at(-1), (t) => clamp(clip.from + (t - start) * clip.speed, clip.from, clip.to), ...(clip.turn % 180 ? [h, w] : [w, h])); };
  const onTop = (o, i) => { const s = Math.min(Math.max(o.w / o.src.w, o.h / o.src.h) * k, 4096 / Math.max(o.src.w, o.src.h)); return next(o, i, (t) => seen(o, t), (t) => Math.min(o.own + t - o.from, o.src.length), o.src.w * s, o.src.h * s); };
  try {
    for (let i = 0; i < n; i++) {
      const t = when(i), now = at(p, t, list), top = p.texts.filter((o) => seen(o, t));
      const pics = new Map(await Promise.all([now, now.under].filter(Boolean).map((x) => ofClip(x, i))));
      for (const o of top) if (o.src) pics.set(...await onTop(o, i)); // one by one, because each may begin with a big picture
      for (const [item, f] of feeds) if (!pics.has(item)) { feeds.delete(item); await f.return(); }
      if (signal.aborted) return;
      scene(g, width, height, now, t, (x) => pics.get(x));
      g.save(); g.scale(k, height / p.size[1]); top.forEach((o) => overlay(g, o, t, pics.get(o), p.size[0])); g.restore();
      yield c;
      progress((i + 1) / n, `Picture ${num(i + 1)} of ${num(n)}`);
    }
  } finally { for (const f of feeds.values()) f.return(); }
}

/* ---------- sound ---------- */
const rise = (q) => Math.sin((clamp(q, 0, 1) * Math.PI) / 2); // two sounds that blend this way stay as loud as one
// Everything from a file that plays, with its place in the video. own: where it starts in the file. level(t): how loud it is at second t of the video.
export function parts(p) {
  const list = places(p);
  return [
    ...list.map(({ clip, start, end, mix, i }) => { const out = list[i + 1]?.mix; return { item: clip, src: clip.src, main: true, start, end, own: clip.from, speed: clip.speed, level: (t) => clip.volume * shade(clip, t - start) * (mix ? rise((t - start) / mix) : 1) * (out ? rise((end - t) / out) : 1) }; }),
    ...p.texts.filter((o) => o.src).map((o) => ({ item: o, src: o.src, start: o.from, end: o.to, own: o.own, speed: 1, level: (t) => o.volume * motion(o, t).a })),
    ...p.sounds.map((o) => ({ item: o, src: o.src, start: o.from, end: o.to, own: o.own, speed: 1, level: (t) => o.volume * shade(o, t - o.from, o.to - o.from) })),
  ];
}
// Listens to a whole file once and notes the highest level (0 to 255) of each step, for the waves on the timeline and for music that gives way.
export const listen = (src, stop = () => false) => src.heard ??= (async () => {
  const long = src.length - src.begin, step = src.step = Math.max(0.01, long / 360000), wave = src.wave = new Uint8Array(Math.ceil(long / step) + 1);
  let k = 0;
  try {
    for await (const { buffer, timestamp } of new src.s.m.AudioBufferSink(src.s.audio).buffers()) {
      if (stop()) return;
      const from = Math.max(0, (timestamp - src.begin) / step), by = 1 / (buffer.sampleRate * step);
      for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0, x = from; i < d.length; i++, x += by) { const v = Math.abs(d[i]) * 255, j = x | 0; if (v > wave[j]) wave[j] = Math.min(255, v); } }
      if (++k % 500 === 0) await tick();
    }
  } catch (e) { console.info('Not all of the sound could be read:', e.message); }
})();
// The highest level (0 to 1) of a file from one second on.
export function loudest({ wave, step, begin }, from, long) {
  let top = 0;
  for (let j = Math.max(0, Math.floor((from - begin) / step)), z = Math.min(wave.length - 1, Math.floor((from + long - begin) / step)); j <= z; j++) if (wave[j] > top) top = wave[j];
  return top / 255;
}
// Music that gives way: gives a function that says how loud it is (0.25 to 1) at second t. It is down shortly before a sound begins and comes back a moment after it.
export function ducking(p) {
  const by = 0.05, n = Math.ceil(total(p) / by) + 1, loud = new Uint8Array(n), out = new Float32Array(n);
  for (const { src, item, start, end, own, speed, level } of parts(p)) if (src.wave && item.volume) for (let i = Math.max(0, Math.floor(start / by)); i < n && i * by < end; i++) if (!loud[i] && loudest(src, own + (i * by - start) * speed, by * speed) * level(i * by) > 0.03) loud[i] = 1;
  for (let i = 0, since = Infinity; i < n; i++) { since = loud[i] ? 0 : since + by; out[i] = clamp(1 - (since - 0.8) / 0.7, 0, 1); }
  for (let i = n - 1, until = Infinity; i >= 0; i--) { until = loud[i] ? 0 : until + by; out[i] = 1 - 0.75 * Math.max(out[i], clamp(1 - until / 0.3, 0, 1)); }
  return (t) => { const x = clamp(t / by, 0, n - 1), i = Math.floor(x); return out[i] + ((out[i + 1] ?? out[i]) - out[i]) * (x - i); };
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
// Adds n samples, each as loud as level says at its time. from: the time of the first one, in samples.
function add(out, at, piece, n, level, from) {
  for (let i = 0; i < n; i += 48) {
    const a = level((from + i) / RATE), by = (level((from + i + 48) / RATE) - a) / 48;
    for (const c of [0, 1]) { const to = out.getChannelData(c), d = piece[c]; for (let j = i; j < Math.min(n, i + 48); j++) to[at + j] += (d[j] ?? 0) * (a + by * (j - i)); }
  }
}
// The whole sound, in pieces of up to ten seconds.
export async function* sounds(p) {
  const long = total(p), all = Math.round(long * RATE), lines = [], voices = parts(p).filter((v) => v.src.sound && v.item.volume && v.start < long).sort((a, b) => a.start - b.start);
  const line = (src, start, end) => { let l = lines.find((x) => x.src === src && x.end <= start + 1e-6); if (!l) lines.push(l = { src, r: reader(src) }); l.end = end; return l.r; }; // parts that play at the same time need a reading each
  for (const v of voices) Object.assign(v, { r: line(v.src, v.start, v.end), a: Math.round(v.start * RATE), z: Math.min(all, Math.round(v.end * RATE)) });
  try {
    const music = p.music?.volume ? p.music : null, tape = music && line(music.src, 0, long), needed = music && Math.min(music.src.length, long);
    const song = music && needed * Math.max(RATE, await music.src.s.audio.getSampleRate()) <= 600 * RATE ? await part(tape, 0, Math.ceil(needed * RATE)) : null;
    if (music?.duck) await Promise.all(voices.map((v) => listen(v.src)));
    const quiet = music?.duck ? ducking(p) : () => 1;
    for (let a = 0; a < all; a += 10 * RATE) {
      const n = Math.min(10 * RATE, all - a), out = audioBuffer(2, n, RATE);
      for (const v of voices) {
        const from = Math.max(a, v.a), to = Math.min(a + n, v.z);
        if (from >= to) continue;
        if (v.speed !== 1) v.all ??= await heard(v.r, v.own, v.own + (v.end - v.start) * v.speed, v.speed);
        add(out, from - a, v.all?.map((d) => d.subarray(from - v.a, to - v.a)) ?? await part(v.r, Math.round(v.own * RATE) + from - v.a, to - from), to - from, v.level, from);
        if (to === v.z) v.all = null;
      }
      if (music) add(out, 0, await tune(music, tape, song, a, n), n, (t) => music.volume * quiet(t), a);
      for (const c of [0, 1]) { const d = out.getChannelData(c); for (let i = 0; i < n; i++) d[i] = clamp(d[i], -1, 1); }
      yield out;
      for (const l of lines) if (l.end * RATE <= a + n) await l.r.close();
      await tick();
    }
  } finally { for (const l of lines) await l.r.close(); }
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
  const voice = p.music?.volume || parts(p).some((x) => x.src.sound && x.item.volume) ? new m.AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', quality }) : null;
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
