// Audio and video tools. Imported by app.js.
import { AUD, check, color, group, many, note, numb, one, parts, pick, rects, rows, slide, span, stage, text, tools, VID } from '../registry.js';
import { audioBuffer, base, btn, bytesOf, canvas, clamp, clock, clone, decodeAudio, encode, ext, fail, file, gif, num, range, save, size, sum, wav } from '../lib.js';
import { db, drawSpectrum, drawWave, faster, loudness, peak, pieces, pitch, reread, rms, stretch, toChannels } from '../sound.js';
import { textOf } from '../bytes.js';
import { FONTS } from '../fx.js';
import { riff, vag } from '../game-sound.js';
import { findLoops, tagLoop, wavLoop } from '../loops.js';
import { cuesOf, drawSubs, KINDS as SUBS, readSubs, steps, writeSubs } from '../subtitles.js';
import { each } from './images.js';
import { seconds } from './project.js';
import { synth, WAVES } from './utilities.js';
import { screenRecorder, voiceRecorder, webcamRecorder } from '../studios/recorder.js';

const { tool, screen } = group('media');
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const SND = one('Drop a sound or video file', AUD), SNDS = many('Drop sound or video files', AUD), CLIP = one('Drop a video', VID);

/* ---------- reading ---------- */
// The last decoded sound stays, because the same file is asked for again with every change of a setting.
let held = { f: null, b: null };
async function pcm(f) { if (held.f !== f) { held = { f: null, b: null }; held = { f, b: await decodeAudio(f) }; } return held.b; }
async function source(f, need) {
  const game = need === 'audio' && await vag(f); if (game) f = wav(game.sound, 'sound.wav');
  const m = await import('mediabunny'), input = new m.Input({ formats: m.ALL_FORMATS, source: new m.BlobSource(f) });
  let video, audio, length;
  try { video = await input.getPrimaryVideoTrack(); audio = await input.getPrimaryAudioTrack(); length = await input.computeDuration(); } catch { fail(`"${f.name}" could not be read. ${need === 'audio' ? 'MP3, WAV, FLAC, OGG, M4A and the common video files' : 'MP4, MOV, MKV, WebM and TS files'} work.`); }
  if (need === 'video' && !video) fail(`"${f.name}" has no video in it.`);
  if (need === 'video' && !(await video.canDecode())) fail(`This PC cannot decode the video in "${f.name}" (${(await video.getCodec()) ?? 'unknown format'}).`);
  if (need === 'audio' && !audio) fail(`"${f.name}" has no sound.`);
  return { m, input, video, audio, length };
}
const even = (x) => Math.max(16, Math.round(x / 2) * 2);
const shape = async (t) => [await t.getDisplayWidth(), await t.getDisplayHeight()];
// Pictures of a video at the given times, drawn at most `width` pixels wide.
async function* frames(s, times, width) {
  const [w] = await shape(s.video), sink = new s.m.CanvasSink(s.video, width && width < w ? { width: Math.round(width) } : {}), first = await s.video.getFirstTimestamp();
  let i = 0;
  for await (const x of sink.canvasesAtTimestamps(times.map((t) => Math.max(t, first)))) yield { canvas: x && clone(x.canvas), t: times[i++] };
}
async function still(f) { const s = await source(f, 'video'); for await (const x of frames(s, [s.length / 10])) return x.canvas; }
async function film(v) {
  const s = await source(v.f, 'video'), [w, ht] = await shape(s.video), n = clamp(Math.round((900 * ht) / w / 64), 4, 24), c = canvas(900, 64), g = c.getContext('2d');
  let x = 0;
  for await (const p of frames(s, range(n, (i) => ((i + 0.5) / n) * s.length), 240)) { if (p.canvas) { const k = Math.max(900 / n / p.canvas.width, 64 / p.canvas.height), cw = 900 / n / k, ch = 64 / k; g.drawImage(p.canvas, (p.canvas.width - cw) / 2, (p.canvas.height - ch) / 2, cw, ch, x, 0, 900 / n, 64); } x += 900 / n; }
  return { el: c, length: s.length };
}
const outline = async (v) => { const game = await vag(v.f), b = game?.sound ?? await pcm(v.f); return { el: drawWave(b, 900, 90, css('--accent-ink')), length: b.duration, play: game && wav(b, 'sound.wav') }; }; // the player can't open a VAG file
const chosen = (s) => (s.to - s.from < 0.01 ? fail('Choose a part that is longer than 0.01 seconds.') : s);

/* ---------- writing ---------- */
async function convert(m, o, ctx) {
  const target = new m.BufferTarget(), output = new m.Output({ format: o.format, target }); // shortcut: the result is built in memory, stream to disk if people edit files of several GB
  const job = await m.Conversion.init({ input: o.input, output, video: o.video, audio: o.audio, trim: o.trim, tracks: 'primary', showWarnings: false });
  const lost = job.discardedTracks.filter((x) => x.reason !== 'discarded_by_user'), noVideo = lost.find((x) => x.track.isVideoTrack());
  if (!job.isValid || noVideo) fail(noVideo?.reason === 'no_encodable_target_codec' ? 'This PC has no encoder for this video format and size.' : `This file cannot be converted (${(lost[0]?.reason ?? 'no usable track').replace(/_/g, ' ')}).`);
  job.onProgress = (p) => ctx.progress(p, `Working… ${Math.floor(p * 100)}%`);
  const stop = () => job.cancel();
  if (ctx.signal.aborted) return null;
  ctx.signal.addEventListener('abort', stop);
  try { await job.execute(); } catch (e) { if (e.name === 'ConversionCanceledError') return null; throw e; } finally { ctx.signal.removeEventListener('abort', stop); }
  return { data: target.buffer, silent: lost.some((x) => x.track.isAudioTrack()) };
}
const kindOf = (f) => (ext(f.name) === 'webm' ? 'webm' : 'mp4');
const formatOf = (m, kind) => new (kind === 'webm' ? m.WebMOutputFormat : m.Mp4OutputFormat)();
const FALLBACK = 'This PC has no MP4 encoder, so the result is a WebM file.';
// New video from an old one. Without `video` settings the picture is copied as it is, so nothing is lost.
async function remake(f, ctx, { video, audio, trim, kind = kindOf(f), tail = '-edited' }) {
  const s = await source(f, 'video'), { m, input } = s, [w, ht] = await shape(s.video), notes = [];
  if (video && !video.discard) {
    video = { width: even(video.crop?.width ?? w), height: even(video.crop?.height ?? ht), fit: 'fill', quality: new m.Quality('high'), ...video };
    if (kind === 'mp4' && !(await m.canEncodeVideo('avc', { width: video.width, height: video.height }))) { kind = 'webm'; notes.push(FALLBACK); if (audio?.codec === 'aac') audio = { ...audio, codec: 'opus' }; }
    video.codec = kind === 'mp4' ? 'avc' : 'vp9';
  }
  // MP4 can hold any sound, but most players only expect AAC or MP3 in it.
  if (kind === 'mp4' && s.audio && !audio?.discard && !audio?.codec && !['aac', 'mp3'].includes(await s.audio.getCodec())) {
    if (await s.audio.canDecode()) audio = { codec: 'aac', ...audio }; else if (!(audio?.quality)) notes.push(`The sound (${await codec(s.audio)}) was copied as it is, because this app cannot read it. Some players may stay silent.`);
  }
  const r = await convert(m, { format: formatOf(m, kind), input, video, audio, trim }, ctx);
  if (!r) return null;
  if (r.silent) notes.push('The sound could not be kept, because this app cannot read its format.');
  const out = file(r.data, `${base(f.name)}${tail}.${kind}`);
  if (video) out.info = `${video.width} × ${video.height}`;
  return { file: out, notes, before: f.size };
}
const AS = {
  as: pick('Save as', [['wav', 'WAV, nothing lost'], ['mp3', 'MP3'], ['m4a', 'M4A (AAC)'], ['opus', 'Opus, the smallest']]),
  kb: pick('Quality', [['96', 'Speech (96 kbit/s)'], ['128', 'Fine (128 kbit/s)'], ['192', 'Good (192 kbit/s)'], ['320', 'Best (320 kbit/s)']], '192', { when: (v) => v.as !== 'wav', hint: 'M4A goes up to 192.' }),
};
// A sound file in the chosen format, straight from file to file, so even hours of sound need little memory.
async function saveAs(f, v, ctx, name) {
  const { m, input, audio, length } = await source(f, 'audio'), rate = await audio.getSampleRate();
  if (v.as === 'mp3' && !(await m.canEncodeAudio('mp3'))) (await import('mp3-encoder')).registerMp3Encoder();
  const to = { wav: [m.WavOutputFormat, v.bits === '24' ? 'pcm-s24' : 'pcm-s16'], mp3: [m.Mp3OutputFormat, 'mp3'], m4a: [m.Mp4OutputFormat, 'aac'], opus: [m.OggOutputFormat, 'opus'] }[v.as];
  const small = v.as === 'wav' ? { ...(+v.rate && { sampleRate: +v.rate }) } : { sampleRate: rate === 44100 && v.as !== 'opus' ? 44100 : 48000, quality: new m.Quality({ bitrate: Math.min(+v.kb, v.as === 'm4a' ? 192 : 320) * 1000 }) };
  const ch = +v.ch || (v.as === 'wav' ? 0 : Math.min(2, await audio.getNumberOfChannels()));
  const r = await convert(m, { format: new to[0](), input, video: { discard: true }, audio: { codec: to[1], ...small, ...(ch && { numberOfChannels: ch }) } }, ctx);
  if (!r) return [];
  const out = file(r.data, `${name}.${v.as}`); out.info = clock(length); return out;
}
const keep = (b, v, ctx, name) => { const w = wav(b, `${name}.wav`); w.info = clock(b.duration); return v.as === 'wav' ? w : saveAs(w, v, ctx, name); };
const give = (r) => r && parts(r.file, ...r.notes);
const V = (id, name, desc, fields, run, tags, o) => tool(id, name, desc, { f: CLIP, ...fields }, run, { tags: `video clip film mp4 webm mov ${tags}`, go: 'Make the video', slow: true, ...o });
// A tool that turns each sound into a new one: fn(buffer, values, note) returns a buffer.
const S = (id, name, desc, fields, tail, fn, tags) => tool(id, name, desc, { f: SNDS, ...fields, ...AS }, (v, ctx) => each(v.f, ctx, async (f, i) => {
  let extra = '';
  const b = await fn(await pcm(f), v, (x) => { extra = `, ${x}`; }, (p) => ctx.progress((i + p) / v.f.length)), r = await keep(b, v, ctx, base(f.name) + tail);
  if (r.info) r.info += extra;
  return r;
}), { tags: `audio sound music mp3 wav m4a opus ${tags}`, go: 'Change the sound' });
const gained = (b, g) => { const out = audioBuffer(b.numberOfChannels, b.length, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).map((x) => x * g), c); return out; };
const level = (x) => (x > 0 ? `${num(db(x), 1)} dB` : 'silent');

/* ---------- sound ---------- */
tool('audio-trimmer', 'Audio Trimmer', 'Cut a piece out of a sound file', { f: SND, s: span('Part', outline), k: pick('Do this', [['keep', 'Keep only this part'], ['drop', 'Cut this part out']]), ...AS }, async (v, ctx) => {
  const b = await pcm(v.f), { from, to } = chosen(v.s), a = Math.round(from * b.sampleRate), z = Math.min(b.length, Math.round(to * b.sampleRate));
  const list = v.k === 'drop' ? [[0, a], [z, b.length]].filter(([x, y]) => y > x) : [[a, z]];
  if (!list.length) fail('This would cut out the whole file.');
  return keep(pieces(b, list), v, ctx, `${base(v.f.name)}-cut`);
}, { tags: 'audio cut split mp3 wav ringtone', go: 'Cut it' });

const CODEC = { avc: 'H.264 (AVC)', hevc: 'H.265 (HEVC)', av1: 'AV1', vp9: 'VP9', vp8: 'VP8', aac: 'AAC', opus: 'Opus', mp3: 'MP3', flac: 'FLAC', vorbis: 'Vorbis', ac3: 'Dolby Digital (AC-3)', eac3: 'Dolby Digital Plus' };
const codec = async (t) => { const c = await t.getCodec(), full = await t.getCodecParameterString(); return `${CODEC[c] ?? c ?? 'Unknown'}${full && full !== c ? ` (${full})` : ''}`; };
const kbps = (x) => (Number.isFinite(x) ? (x >= 1e6 ? `${num(x / 1e6, 2)} Mbit/s` : `${num(x / 1000, 0)} kbit/s`) : '');
const CHANNELS = { 1: 'Mono', 2: 'Stereo', 6: '5.1' };
const heard = async (t) => ({ 'Sound codec': await codec(t), Channels: ((n) => CHANNELS[n] ?? String(n))(await t.getNumberOfChannels()), 'Sample rate': `${num(await t.getSampleRate())} Hz`, 'Sound bitrate': kbps((await t.computePacketStats(300)).averageBitrate) });
async function tagsOf(input) {
  const t = await input.getMetadataTags().catch(() => ({})), out = {};
  for (const [k, l] of [['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['albumArtist', 'Album artist'], ['trackNumber', 'Track'], ['genre', 'Genre'], ['comment', 'Comment'], ['description', 'Description']]) if (t[k]) out[l] = String(t[k]);
  if (t.date) out.Date = t.date.toISOString().slice(0, 10);
  return [out, (t.images ?? []).filter((i) => i.data?.length).map((i, n) => file(i.data, `cover${n ? n + 1 : ''}.${{ 'image/png': 'png', 'image/webp': 'webp' }[i.mimeType] ?? 'jpg'}`))];
}
const box = async (input) => (await input.getFormat()).name;
tool('audio-inspector', 'Audio Inspector', 'Format, length, loudness, tags and loop points of a sound file', { f: one('Drop a sound or video file', `${AUD},.at3`) }, async (v) => {
  const r = await riff(v.f), game = r ? null : await vag(v.f), skip = r?.skip ?? 0, time = (n, rate) => clock(Math.round((n / rate) * 1000) / 1000);
  // An AT3 file counts its loop points from the start of the encoder's run-in, which no player lets you hear.
  const loops = (list, rate) => (list.length ? parts('Loop points, counted in samples. The end is the first sample that is not played any more.', rows(list.map(({ start, end }) => ({ Start: time(start - skip, rate), End: time(end - skip, rate), Length: time(end - start, rate), 'Start sample': num(start - skip), 'End sample': num(end - skip), ...(r ? { 'In the file': `${start} to ${end - 1}` } : {}) })), { name: 'loop-points' }), skip ? `The points in the file also count the ${num(skip)} samples of run-in before the sound.` : null) : null);
  if (r?.atrac) return parts({ ...(r.samples ? { Length: time(r.samples, r.rate) } : {}), 'File type': 'RIFF (AT3)', 'Sound codec': r.atrac, Channels: CHANNELS[r.channels] ?? String(r.channels), 'Sample rate': `${num(r.rate)} Hz`, 'Sound bitrate': kbps(r.bitrate), 'File size': size(v.f.size), ...(r.samples ? { Samples: num(r.samples) } : {}) }, loops(r.loops, r.rate) ?? 'There are no loop points in this file.', 'BaiserKit can\'t play or convert ATRAC sound. This is what the file says about itself.');
  const { input, audio, length } = await source(game ? wav(game.sound, 'sound.wav') : v.f, 'audio'), [tags, art] = await tagsOf(input), b = game?.sound ?? await pcm(v.f), l = await loudness(b);
  return parts({ Length: clock(length), 'File type': game ? 'VAG (PlayStation, PSP)' : await box(input), ...(await heard(audio)), ...(game ? { 'Sound codec': 'PlayStation ADPCM', 'Sound bitrate': kbps((game.sound.sampleRate / 28) * 128), ...(game.name ? { 'Name in the file': game.name } : {}) } : {}), 'File size': size(v.f.size), 'Loudest point': level(peak(b)), 'Average level': level(rms(b)), Loudness: Number.isFinite(l) ? `${num(l, 1)} LUFS` : 'silent', ...tags }, stage(drawWave(b, 900, 160, css('--accent-ink'))), loops(game?.loops ?? r?.loops ?? [], game?.sound.sampleRate ?? r?.rate), art.length ? art : null);
}, { tags: 'info properties bitrate codec id3 lufs loudness loop smpl at3 atrac vag adpcm psp playstation', go: 'Inspect' });

const PICTURE = { w: numb('Width (px)', 1600, { min: 50, max: 8000, step: 1 }), h: numb('Height (px)', 400, { min: 20, max: 4000, step: 1 }) };
tool('audio-waveform', 'Waveform Image', 'A picture of the sound wave', { f: SND, look: pick('Style', [['solid', 'Solid'], ['bars', 'Bars'], ['line', 'Line']]), c: color('Wave colour', '#e5c07b'), clear: check('See-through background', true), bg: color('Background', '#080a12', { when: (v) => !v.clear }), ...PICTURE }, async (v) => encode(drawWave(await pcm(v.f), v.w, v.h, v.c, { look: v.look, bg: v.clear ? '' : v.bg }), 'png', 100, `${base(v.f.name)}-wave`), { tags: 'audio visual picture soundwave', go: 'Draw the wave' });
tool('audio-spectrogram', 'Spectrogram', 'Shows which frequencies sound when', { f: SND, log: pick('Frequency steps', [['log', 'As we hear them (octaves)'], ['lin', 'Even']]), floor: slide('Quietest level shown (dB)', -90, -120, -40), ...PICTURE, h: numb('Height (px)', 600, { min: 100, max: 4000, step: 1 }) }, async (v, ctx) => {
  const b = await pcm(v.f), s = await drawSpectrum(b, v.w, v.h, { log: v.log === 'log', floor: v.floor, progress: ctx.progress }), px = Math.max(12, v.w / 90), left = px * 5, c = canvas(v.w + left, v.h + px * 2.5, '#080a12'), g = c.getContext('2d');
  g.drawImage(s.canvas, left, 0); g.fillStyle = '#cfd3e6'; g.font = `${px}px "JetBrains Mono"`; g.textAlign = 'right'; g.textBaseline = 'middle';
  let free = Infinity;
  for (const f of v.log === 'log' ? [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000] : range(12, (i) => i * 2000)) { const y = clamp(s.y(f), px, v.h - px); if (f > s.top || free - y < px * 1.2) continue; free = y; g.fillText(f >= 1000 ? `${f / 1000}k` : f, left - px, y); g.fillRect(left - px * 0.6, y, px * 0.5, 1); }
  const every = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find((x) => (x / b.duration) * v.w > px * 7) ?? 3600;
  g.textAlign = 'center';
  for (let t = 0; t <= b.duration; t += every) { const x = left + (t / b.duration) * v.w; g.fillRect(x, v.h, 1, px / 2); g.fillText(clock(Math.round(t * 100) / 100), clamp(x, left + px, c.width - px * 3), v.h + px * 1.5); }
  return encode(c, 'png', 100, `${base(v.f.name)}-spectrogram`);
}, { tags: 'audio frequency fft analyse', go: 'Draw the spectrogram' });

S('audio-volume', 'Change Volume', 'Make sound files louder or quieter', { g: slide('Change (dB)', 6, -40, 40, 0.5, { hint: '+6 dB doubles the wave height. About +10 dB sounds twice as loud.' }), safe: check('Hold back before it distorts', true) }, '-volume', (b, v, say) => {
  const g = 10 ** (v.g / 20), top = peak(b) * g, k = v.safe && top > 0.99 ? (g * 0.99) / top : g;
  say(`loudest point ${level(peak(b) * k)}${k !== g ? `, held at ${num(db(k), 1)} dB` : top > 1 ? ', distorted' : ''}`);
  return gained(b, k);
}, 'louder quieter gain amplify');
S('audio-fade', 'Fade In and Out', 'A soft start and a soft end', { a: numb('Fade in (seconds)', 2, { min: 0, max: 600 }), z: numb('Fade out (seconds)', 2, { min: 0, max: 600 }), c: pick('Shape', [['smooth', 'Smooth'], ['line', 'Even']]) }, '-fade', (b, v) => {
  const out = gained(b, 1), r = b.sampleRate, bend = v.c === 'smooth' ? (x) => Math.sin((x * Math.PI) / 2) ** 2 : (x) => x;
  for (let c = 0; c < b.numberOfChannels; c++) { const d = out.getChannelData(c); for (let i = 0, n = Math.min(d.length, v.a * r); i < n; i++) d[i] *= bend(i / n); for (let i = 0, n = Math.floor(Math.min(d.length, v.z * r)); i < n; i++) d[d.length - 1 - i] *= bend(i / n); }
  return out;
}, 'crossfade ending intro');
S('audio-speed', 'Change Speed', 'Faster or slower, like a tape: the pitch moves too', { x: slide('Speed', 1.25, 0.25, 4, 0.05) }, '-speed', (b, v) => faster(b, v.x), 'nightcore slowed tape playback rate');
S('audio-tempo', 'Change Tempo', 'Faster or slower with the same pitch', { x: slide('Tempo', 1.25, 0.25, 4, 0.05) }, '-tempo', (b, v, _, on) => stretch(b, v.x, on), 'time stretch bpm podcast');
S('audio-pitch', 'Change Pitch', 'Higher or lower with the same length', { n: slide('Semitones', 2, -12, 12, 0.5, { hint: '12 semitones are one octave.' }) }, '-pitch', (b, v, _, on) => pitch(b, v.n, on), 'key transpose tune voice');
S('reverse-audio', 'Reverse Audio', 'Plays the sound backwards', {}, '-reversed', (b) => { const out = gained(b, 1); for (let c = 0; c < b.numberOfChannels; c++) out.getChannelData(c).reverse(); return out; }, 'backwards');
S('normalize-audio', 'Normalize Audio', 'Bring files to the same loudness', { t: pick('Target', [['-14', 'Streaming (−14 LUFS)'], ['-16', 'Podcasts (−16 LUFS)'], ['-23', 'Broadcast (−23 LUFS)'], ['peak', 'As loud as possible (−1 dB peak)']]) }, '-normal', async (b, v, say) => {
  const p = peak(b), most = 10 ** (-1 / 20) / p;
  if (!p) fail('This file is silent.');
  const l = await loudness(b), want = v.t === 'peak' || !Number.isFinite(l) ? most : 10 ** ((v.t - l) / 20), g = Math.min(want, most);
  say(`${num(l, 1)} → ${num(l + db(g), 1)} LUFS${want > most ? ' (louder would distort)' : ''}`);
  return gained(b, g);
}, 'loudness lufs level even');
S('remove-silence', 'Remove Silence', 'Cuts the quiet gaps out of a recording', { t: slide('Quiet means below (dB)', -45, -80, -15), min: numb('Only gaps longer than (seconds)', 0.5, { min: 0.05, max: 60 }), keep: numb('Pause left in each gap (seconds)', 0.2, { min: 0, max: 10 }) }, '-tight', (b, v, say) => {
  const step = Math.round(b.sampleRate / 100), n = Math.ceil(b.length / step), lim = 10 ** (v.t / 20), d = range(b.numberOfChannels, (c) => b.getChannelData(c)), list = [];
  const quiet = (k) => { for (const x of d) for (let i = k * step, z = Math.min(b.length, i + step); i < z; i++) if (Math.abs(x[i]) > lim) return false; return true; };
  const rest = Math.min(v.keep, v.min) * b.sampleRate;
  let from = 0, start = -1, gaps = 0;
  for (let k = 0; k <= n; k++) {
    if (k < n && quiet(k)) { if (start < 0) start = k; continue; }
    if (start >= 0 && (k - start) / 100 >= v.min) {
      // Half of the pause stays on each side; at the very start and end only the side next to the sound.
      const a = start ? start * step + rest / 2 : 0, z = k < n ? k * step - rest / 2 : b.length;
      if (a > from) list.push([from, Math.round(a)]);
      from = Math.round(z); gaps++;
    }
    start = -1;
  }
  if (from < b.length) list.push([from, b.length]);
  if (!list.length) fail('Everything in this file is quieter than the limit.');
  const out = pieces(b, list);
  say(`${gaps} ${gaps === 1 ? 'gap' : 'gaps'} cut, ${num(b.duration - out.duration, 1)} s shorter`);
  return out;
}, 'gaps pause podcast jump cut');
S('stereo-to-mono', 'Stereo to Mono', 'One channel instead of two', { k: pick('Take', [['mix', 'Both sides, mixed'], ['0', 'Left side'], ['1', 'Right side']]) }, '-mono', (b, v) => { if (v.k === 'mix') return toChannels(b, 1); const out = audioBuffer(1, b.length, b.sampleRate); out.copyToChannel(b.getChannelData(Math.min(+v.k, b.numberOfChannels - 1)), 0); return out; }, 'channel mix');

const other = (v, ctx) => each(v.f, ctx, (f) => saveAs(f, v, ctx, base(f.name))), isWav = { when: (v) => v.as === 'wav' };
const QUALITY = { ...AS, rate: pick('Sample rate', [['0', 'Same as the original'], ['48000', '48,000 Hz'], ['44100', '44,100 Hz (CD)'], ['22050', '22,050 Hz'], ['16000', '16,000 Hz (speech)']], '0', isWav), bits: pick('Bits', [['16', '16 bit'], ['24', '24 bit']], '16', isWav), ch: pick('Channels', [['0', 'Same as the original'], ['2', 'Stereo'], ['1', 'Mono']]) };
tool('audio-converter', 'Audio Converter', 'Any sound or video file to MP3, M4A, Opus or WAV', { f: SNDS, ...QUALITY }, other, { tags: 'convert mp3 m4a aac flac ogg opus wav vag adpcm psp playstation sound format encode', go: 'Convert' });
tool('extract-audio', 'Extract Audio from Video', 'Saves the sound of a video as MP3, M4A, Opus or WAV', { f: many('Drop videos', VID), ...QUALITY }, other, { tags: 'rip soundtrack mp4 mp3 convert', go: 'Take the sound out' });

tool('audio-joiner', 'Join Audio', 'Several sound files in one, with a gap or a crossfade', { f: many('Drop sound files', AUD, { min: 2, order: true }), k: pick('Between them', [['none', 'Nothing'], ['gap', 'Silence'], ['fade', 'Crossfade']]), s: numb('Seconds', 1, { min: 0.05, max: 60, when: (v) => v.k !== 'none' }), ...AS }, async (v, ctx) => {
  const list = [];
  for (const [i, f] of v.f.entries()) { ctx.progress(i / v.f.length, f.name); list.push(await decodeAudio(f)); if (ctx.signal.aborted) return null; }
  const rate = Math.max(...list.map((b) => b.sampleRate)), ch = Math.min(2, Math.max(...list.map((b) => b.numberOfChannels)));
  for (const [i, b] of list.entries()) list[i] = toChannels(b.sampleRate === rate ? b : await reread(b, b.sampleRate, rate), ch);
  // Two crossfades may not meet inside a short file.
  const over = v.k === 'fade' ? Math.round(Math.min(v.s * rate, ...list.map((b) => b.length / 2))) : 0, gap = v.k === 'gap' ? Math.round(v.s * rate) : 0;
  const out = audioBuffer(ch, sum(list.map((b) => b.length)) + (gap - over) * (list.length - 1), rate);
  for (let c = 0; c < ch; c++) {
    const to = out.getChannelData(c); let at = 0;
    list.forEach((b, n) => { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { const a = n && i < over ? Math.sin((i / over) * (Math.PI / 2)) : 1, z = n < list.length - 1 && d.length - i <= over ? Math.sin(((d.length - i) / over) * (Math.PI / 2)) : 1; to[at + i] += d[i] * a * z; } at += b.length + gap - over; });
  }
  const top = peak(out), r = await keep(top > 1 ? gained(out, 0.99 / top) : out, v, ctx, 'joined'); if (r.info) r.info += `, ${list.length} files`; return r;
}, { tags: 'merge combine audio mp3 mix', go: 'Join them' });

/* ---------- made sounds ---------- */
const VOL = slide('Volume (%)', 40, 1, 100);
tool('frequency-sweep', 'Frequency Sweep', 'A tone that glides from low to high, for testing speakers', { a: numb('From (Hz)', 20, { min: 1, max: 24000 }), z: numb('To (Hz)', 20000, { min: 1, max: 24000 }), s: numb('Seconds', 10, { min: 0.1, max: 600 }), k: pick('Glide', [['log', 'By octaves'], ['lin', 'Even']]), w: pick('Shape', Object.keys(WAVES)), vol: VOL }, (v) => {
  const r = v.z / v.a, log = v.k === 'log' && r !== 1, phase = log ? (t) => ((v.a * v.s) / Math.log(r)) * (r ** (t / v.s) - 1) : (t) => v.a * t + ((v.z - v.a) * t * t) / (2 * v.s);
  return wav(synth(v.s, (t) => WAVES[v.w](phase(t)) * (v.vol / 100)), `sweep-${v.a}-${v.z}hz.wav`);
}, { tags: 'tone test sine chirp audio' });
tool('binaural-beats', 'Binaural Beats', 'Two slightly different tones, one for each ear', { f: numb('Base tone (Hz)', 200, { min: 20, max: 1500 }), b: pick('Beat', [['2', 'Delta, 2 Hz'], ['6', 'Theta, 6 Hz'], ['10', 'Alpha, 10 Hz'], ['20', 'Beta, 20 Hz'], ['40', 'Gamma, 40 Hz'], ['own', 'Own value']], '10'), x: numb('Beat (Hz)', 8, { min: 0.1, max: 100, when: (v) => v.b === 'own' }), m: numb('Minutes', 1, { min: 0.05, max: 20 }), vol: slide('Volume (%)', 25, 1, 100) }, (v) => {
  const beat = v.b === 'own' ? v.x : +v.b, r = wav(synth(v.m * 60, (t, c) => Math.sin(2 * Math.PI * (v.f + (c ? beat : -beat) / 2) * t) * (v.vol / 100), 2, 1), `binaural-${beat}hz.wav`);
  return parts(r, 'The beat only appears with headphones, because each ear needs its own tone.');
}, { tags: 'focus sleep alpha theta audio', go: 'Make the sound', slow: true });
const KEYS = ['123A', '456B', '789C', '*0#D'], LOW = [697, 770, 852, 941], HIGH = [1209, 1336, 1477, 1633];
tool('dtmf-generator', 'Phone Tone Generator', 'The dial tones of phone keys', { t: text('Keys', '0123 456 789', { hint: '0-9, *, # and A-D. A space or comma is a pause.' }), on: numb('Tone (ms)', 120, { min: 20, max: 5000 }), off: numb('Gap (ms)', 60, { min: 0, max: 5000 }), vol: VOL }, (v) => {
  const keys = [...v.t.toUpperCase().replace(/[-().]/g, '')], bad = keys.find((k) => !/[0-9A-D*#, ]/.test(k));
  if (bad) fail(`"${bad}" is not a phone key.`);
  if (!keys.length) fail('Type at least one key.');
  if (keys.length > 500) fail('500 keys at most.');
  const step = (v.on + v.off) / 1000, on = v.on / 1000, edge = 0.004;
  const pair = keys.map((k) => { const y = KEYS.findIndex((r) => r.includes(k)); return y < 0 ? null : [LOW[y], HIGH[KEYS[y].indexOf(k)]]; });
  return wav(synth(keys.length * step, (t) => { const i = Math.min(keys.length - 1, Math.floor(t / step)), x = t - i * step, p = pair[i]; return p && x < on ? (Math.sin(2 * Math.PI * p[0] * x) + Math.sin(2 * Math.PI * p[1] * x)) * 0.5 * Math.min(1, x / edge, (on - x) / edge) * (v.vol / 100) : 0; }, 1, 0.001), 'phone-tones.wav');
}, { tags: 'dtmf dial telephone touch tone' });

/* ---------- loops ---------- */
// The same file with its loop points in it: LOOPSTART and LOOPLENGTH in OGG, Opus and FLAC, a loop chunk in WAV. Nothing is encoded anew.
async function withLoop(f, b, l) {
  const { audio } = await source(f, 'audio'), k = (await audio.getSampleRate()) / b.sampleRate, at = [l.start, l.end].map((x) => Math.round(x * k)), name = `${base(f.name)}-loop`, bytes = await bytesOf(f);
  if (ext(f.name) === 'wav') return file(wavLoop(bytes, ...at), `${name}.wav`);
  const tagged = tagLoop(bytes, ...at);
  return tagged ? file(tagged, `${name}.${ext(f.name)}`, f.type) : file(wavLoop(await bytesOf(wav(b, 'x.wav')), l.start, l.end), `${name}.wav`);
}
let hush = () => {};
// Plays the last seconds before the jump and then goes round and round, until the button is pressed again or gone.
function listen(b, l) {
  const button = btn('Listen', () => {
    if (button.textContent === 'Stop') { hush(); return; }
    hush();
    const ac = new AudioContext(), s = ac.createBufferSource(), gone = setInterval(() => { if (!button.isConnected) hush(); }, 300);
    s.buffer = b; s.loop = true; s.loopStart = l.start / b.sampleRate; s.loopEnd = l.end / b.sampleRate; s.connect(ac.destination); s.start(0, Math.max(0, s.loopEnd - 4)); button.textContent = 'Stop';
    hush = () => { clearInterval(gone); ac.close(); button.textContent = 'Listen'; hush = () => {}; };
  }, { class: 'btn small' });
  return button;
}
tool('loop-finder', 'Loop Finder', 'Finds where game music starts over, plays the loop, and saves its points in the file', {
  f: SND, how: pick('Loop points', [['auto', 'Find them'], ['own', 'I know them']]), min: numb('Loop is at least (seconds)', 10, { min: 1, when: (v) => v.how === 'auto' }),
  a: text('Start', '0', { def: '0', when: (v) => v.how === 'own', hint: 'A time such as 0:12.5, or a sample such as 551250.' }), z: text('End', '', { when: (v) => v.how === 'own', hint: 'The first sample that is not played any more. Empty means the end of the file.' }),
}, async (v, ctx) => {
  const b = await pcm(v.f), at = (s, none) => { const t = s.trim(), n = !t ? none : /^\d+$/.test(t) ? +t : Math.round(seconds(t) * b.sampleRate); return Number.isFinite(n) ? n : fail(`"${t}" is not a time such as 0:12.5 or a sample such as 551250.`); };
  let l = v.how === 'own' ? [{ start: at(v.a, 0), end: at(v.z, b.length) }] : await findLoops(b, { min: v.min, ctx });
  if (ctx.signal.aborted) return null;
  if (v.how === 'own' && !(l[0].start < l[0].end && l[0].end <= b.length)) fail(`The end has to come after the start, and the file has ${num(b.length)} samples.`);
  if (!l.length) return note(`Nothing that is at least ${num(v.min)} seconds long comes back in this file. If the file holds the music just once, from its first to its last sample, choose "I know them" and leave the end empty.`);
  const c = drawWave(b, 900, 120, css('--accent-ink')), g = c.getContext('2d'), x = (n) => (n / b.length) * c.width, best = l[0]; g.fillStyle = css('--gold'); g.globalAlpha = 0.25; g.fillRect(x(best.start), 0, x(best.end - best.start), c.height); g.globalAlpha = 1; for (const n of [best.start, best.end]) g.fillRect(Math.min(c.width - 2, x(n)), 0, 2, c.height);
  const time = (n) => clock(Math.round((n / b.sampleRate) * 1000) / 1000), same = (x) => (x.same === undefined ? '–' : `${x.same > 0.9995 ? 'the same' : `${num(x.same * 100, 1)}% the same`} for ${num(x.run, 1)} s${x.whole ? ', up to the end' : ''}`), out = await withLoop(v.f, b, best);
  out.info = `loop ${time(best.start)} to ${time(best.end)}`;
  return parts(stage(c), rows(l.map((x) => ({ Start: time(x.start), End: time(x.end), Length: time(x.end - x.start), 'Start sample': num(x.start), 'End sample': num(x.end), 'After the jump': same(x), ' ': listen(b, x), '  ': btn('Save', async () => save(await withLoop(v.f, b, x)), { class: 'btn small' }) })), { name: 'loops' }), out,
    `The gold part is ${l.length > 1 ? 'the first loop of the list, and the file above has its points' : 'the loop, and the file above has its points'}. "Listen" starts 4 seconds before the jump. ${ext(out.name) !== 'wav' ? 'The points are the tags LOOPSTART and LOOPLENGTH, counted in samples.' : 'The points are a loop chunk (smpl) in the WAV file, which samplers and game engines read.'}`);
}, { tags: 'seamless bgm game music loopstart looplength smpl repeat', go: 'Find the loop', layout: 'stack' });

/* ---------- video ---------- */
V('video-trim', 'Trim Video', 'Keep one part of a video', { s: span('Part to keep', film), how: pick('Cut', [['exact', 'Exact, encodes the video again'], ['fast', 'Fast and without loss, may start a little earlier']]) }, async (v, ctx) => {
  const { from, to } = chosen(v.s), s = await source(v.f, 'video');
  // A copied video has to start at a key picture. Starting right there leaves no hidden pictures in the file.
  const start = v.how === 'fast' ? (await new s.m.EncodedPacketSink(s.video).getKeyPacket(from))?.timestamp ?? 0 : from;
  const r = await remake(v.f, ctx, { video: v.how === 'fast' ? undefined : {}, trim: { start: Math.max(0, start), end: to }, tail: '-cut' });
  if (r) r.file.info = clock(Math.round((to - Math.max(0, start)) * 1000) / 1000);
  return give(r);
}, 'cut shorten', { go: 'Cut it' });
V('mute-video', 'Mute Video', 'Takes the sound out of a video. The picture stays exactly as it is', {}, async (v, ctx) => give(await remake(v.f, ctx, { audio: { discard: true }, tail: '-silent' })), 'remove audio silent');
V('video-converter', 'Video Converter', 'MOV, MKV, WebM and MP4 into MP4 or WebM', { k: pick('Save as', [['mp4', 'MP4, plays everywhere'], ['webm', 'WebM, for the web']]), re: check('Encode again, for old players', false, { when: (v) => v.k === 'mp4' }) }, async (v, ctx) => {
  const s = await source(v.f, 'video'), was = await s.video.getCodec();
  // MP4 may hold VP9 or AV1, but many players expect H.264 in it.
  const video = (v.k === 'mp4' ? was === 'avc' && !v.re : ['vp8', 'vp9', 'av1'].includes(was)) ? undefined : {};
  const r = await remake(v.f, ctx, { kind: v.k, video, tail: ext(v.f.name) === v.k ? '-new' : '' });
  if (r && !video) r.notes.push('The picture was already in the right format, so it was copied without loss.');
  return give(r);
}, 'convert mkv format transcode', { go: 'Convert' });
const WAS = (r) => `${size(r.before)} → ${size(r.file.size)}${r.file.size < r.before ? `, ${num((1 - r.file.size / r.before) * 100, 0)}% smaller` : ''}`;
const fitted = (w, ht, short) => { const k = short ? Math.min(1, short / Math.min(w, ht)) : 1; return { width: even(w * k), height: even(ht * k) }; };
const TALL = [['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']];
V('video-compress', 'Compress Video', 'Smaller video files, by quality or to a size you choose', { how: pick('Compress', [['q', 'By quality'], ['mb', 'To a file size']]), q: pick('Quality', [['medium', 'Good'], ['low', 'Small'], ['very-low', 'Smallest']], 'low', { when: (v) => v.how === 'q' }), mb: numb('Size at most (MB)', 10, { min: 0.1, max: 4000, when: (v) => v.how === 'mb' }), p: pick('Picture size', [['0', 'Same as the original'], ...TALL], '0') }, async (v, ctx) => {
  const s = await source(v.f, 'video'), [w, ht] = await shape(s.video), Q = s.m.Quality, dims = fitted(w, ht, +v.p), limit = v.mb * 1e6;
  if (v.how === 'q') { const r = await remake(v.f, ctx, { video: { ...dims, quality: new Q(v.q) }, audio: { quality: new Q('medium') }, tail: '-small' }); if (r) r.notes.push(r.file.size < r.before ? WAS(r) : 'The original was already smaller than this result, so keep the original.'); return give(r); }
  if (v.f.size <= limit && v.p === '0') fail(`This video is only ${size(v.f.size)}, so it already fits.`);
  // Windows encodes AAC from 96 kbit/s up. Below that, Opus sounds far better anyway.
  const all = (limit * 8 * 0.96) / s.length, voice = !s.audio ? 0 : all > 300_000 ? clamp(all / 8, 96_000, 128_000) : clamp(all / 8, 24_000, 48_000);
  let rate = all - voice, r;
  if (rate < 40_000) fail(`${num(v.mb, 2)} MB is too small for ${clock(s.length)} of video. Try at least ${num(((40_000 + voice) * s.length) / 8 / 0.96e6, 1)} MB.`);
  // Encoders miss the rate they are given, so correct it by the size that came out.
  for (let i = 0; i < 3; i++) {
    r = await remake(v.f, ctx, { video: { ...dims, quality: new Q({ bitrate: Math.round(rate) }) }, audio: { codec: voice >= 96_000 && kindOf(v.f) === 'mp4' ? 'aac' : 'opus', quality: new Q({ bitrate: Math.round(voice) }) }, tail: '-small' });
    if (!r || r.file.size <= limit) break;
    rate *= (limit / r.file.size) * 0.95;
  }
  if (r) r.notes.push(WAS(r), voice && voice < 96_000 && ext(r.file.name) === 'mp4' ? 'The sound is Opus, which still sounds good at this size. Some older players play an MP4 with it without sound.' : null, r.file.size > limit ? 'It did not get small enough. Choose a smaller picture size.' : null);
  return give(r);
}, 'smaller shrink reduce size discord email', { go: 'Compress' });
V('video-resize', 'Resize Video', 'A new picture size', { p: pick('Size', [...TALL, ['own', 'Own size']], '720'), w: numb('Width (px)', 1280, { min: 16, max: 7680, step: 1, optional: true, when: (v) => v.p === 'own' }), h: numb('Height (px)', NaN, { min: 16, max: 4320, step: 1, optional: true, hint: 'Leave one empty to keep the shape.', when: (v) => v.p === 'own' }), fit: pick('If the shape differs', [['contain', 'Add black bars'], ['cover', 'Cut the edges'], ['fill', 'Stretch']], 'contain', { when: (v) => v.p === 'own' && v.w && v.h }) }, async (v, ctx) => {
  const s = await source(v.f, 'video'), [w, ht] = await shape(s.video);
  if (v.p === 'own' && !v.w && !v.h) fail('Fill in a width or a height.');
  const short = +v.p / Math.min(w, ht), dims = v.p === 'own' ? { width: even(v.w || (w * v.h) / ht), height: even(v.h || (ht * v.w) / w), fit: v.fit } : { width: even(w * short), height: even(ht * short) };
  return give(await remake(v.f, ctx, { video: dims, tail: `-${dims.width}x${dims.height}` }));
}, 'scale 1080p 720p dimensions', { go: 'Resize' });
const RATIO = pick('Shape', [['0', 'Free'], ['1', '1:1 square'], [String(16 / 9), '16:9'], [String(9 / 16), '9:16 vertical'], ['0.8', '4:5'], [String(4 / 3), '4:3']]);
V('video-crop', 'Crop Video', 'Cut the edges off a video', { r: RATIO, a: rects('Area to keep', (v) => still(v.f), { ratio: (v) => +v.r }) }, async (v, ctx) => {
  const s = await source(v.f, 'video'), [w, ht] = await shape(s.video), b = v.a[0] ?? fail('Draw the area to keep.');
  const width = Math.min(even(b.w * w), Math.floor(w / 2) * 2), height = Math.min(even(b.h * ht), Math.floor(ht / 2) * 2);
  return give(await remake(v.f, ctx, { video: { crop: { left: Math.round(clamp(b.x * w, 0, w - width)), top: Math.round(clamp(b.y * ht, 0, ht - height)), width, height } }, tail: '-crop' }));
}, 'square vertical tiktok reels', { go: 'Crop' });
V('video-rotate', 'Rotate Video', 'Turn or mirror a video', { t: pick('Turn', [['90', 'Right'], ['270', 'Left'], ['180', 'Upside down'], ['0', 'Not at all']]), m: check('Mirror') }, async (v, ctx) => {
  if (v.t === '0' && !v.m) fail('Choose a turn or the mirror.');
  const s = await source(v.f, 'video'), [w, ht] = await shape(s.video), side = v.t === '90' || v.t === '270';
  return give(await remake(v.f, ctx, { video: { rotate: +v.t, flip: v.m, allowTransformationMetadata: false, width: even(side ? ht : w), height: even(side ? w : ht) }, tail: '-turned' }));
}, 'flip mirror sideways orientation', { go: 'Turn it' });
V('video-speed', 'Change Video Speed', 'Slow motion or time-lapse', { x: slide('Speed', 2, 0.25, 8, 0.25), a: pick('Sound', [['keep', 'Same pitch'], ['tape', 'Pitch moves too'], ['none', 'No sound']]) }, async (v, ctx) => {
  const s = await source(v.f, 'video'), { m } = s, dims = fitted(...await shape(s.video)), c = canvas(dims.width, dims.height), g = c.getContext('2d');
  let kind = kindOf(v.f), sound = null, first;
  const mp4 = kind === 'mp4' && (await m.canEncodeVideo('avc', dims)); if (!mp4) kind = 'webm';
  const out = new m.Output({ format: formatOf(m, kind), target: new m.BufferTarget() }), quality = new m.Quality('high'), pic = new m.CanvasSource(c, { codec: mp4 ? 'avc' : 'vp9', quality });
  out.addVideoTrack(pic);
  if (s.audio && v.a !== 'none') {
    let b = await decodeAudio(v.f);
    b = v.a === 'keep' ? await stretch(b, v.x, (p) => ctx.progress(p / 4, 'Changing the sound…')) : await faster(b, v.x);
    const codecName = mp4 ? 'aac' : 'opus', fits = (x) => m.canEncodeAudio(codecName, { numberOfChannels: x.numberOfChannels, sampleRate: x.sampleRate });
    if (!(await fits(b))) b = toChannels(await reread(b, b.sampleRate, 48000), 2);
    const track = new m.AudioBufferSource({ codec: codecName, quality }); out.addAudioTrack(track);
    sound = () => track.add(b).then(() => track.close());
  }
  await out.start();
  // Both tracks at once: the file is written in time order, so one alone would wait for the other.
  const talk = sound?.(); talk?.catch(() => {}); // after a cancel nobody waits for it
  let next = 0, at = null, end = 0; // a picture is written when the next one comes, because only then its length is known
  for await (const p of new m.CanvasSink(s.video, { ...dims, fit: 'fill', poolSize: 2 }).canvases()) {
    if (ctx.signal.aborted) { await out.cancel(); return null; }
    first ??= p.timestamp;
    const t = (p.timestamp - first) / v.x; end = t + p.duration / v.x;
    if (t < next) continue; // more than 60 pictures per second help nobody
    next = t + 1 / 60 - 0.001;
    if (at !== null) await pic.add(at, t - at);
    g.drawImage(p.canvas, 0, 0); at = t;
    ctx.progress(0.25 + ((p.timestamp - first) / s.length) * 0.75, 'Writing the video…');
  }
  if (at !== null) await pic.add(at, Math.max(end - at, 0.001));
  pic.close(); await talk; await out.finalize();
  const r = file(out.target.buffer, `${base(v.f.name)}-${v.x}x.${kind}`); r.info = clock(s.length / v.x);
  return parts(r, kindOf(v.f) === 'mp4' && !mp4 ? FALLBACK : null);
}, 'slow motion fast forward timelapse', { go: 'Change the speed' });

/* ---------- subtitles ---------- */
const SUB = '.srt,.vtt,.ass,.ssa', subsOf = async (f) => readSubs(await textOf(f));
tool('subtitle-converter', 'Subtitle Converter', 'SRT, VTT and ASS into each other, and the timing moved or stretched', {
  f: many('Drop subtitles', SUB), to: pick('Save as', [['same', 'The same format'], ...Object.entries(SUBS)], 'srt'),
  how: pick('Timing', [['keep', 'As it is'], ['shift', 'Move it'], ['fit', 'Fit the first and the last line']]), by: numb('Move by (seconds)', 1, { when: (v) => v.how === 'shift', hint: 'A minus makes the subtitles come earlier.' }),
  a: text('First line starts at', '', { when: (v) => v.how === 'fit', hint: 'Such as 0:12.5. For subtitles that drift more and more.' }), z: text('Last line starts at', '', { when: (v) => v.how === 'fit', hint: 'Such as 1:32:10' }),
}, (v, ctx) => each(v.f, ctx, async (f) => {
  const subs = await subsOf(f), kind = v.to === 'same' ? subs.kind : v.to, shown = cuesOf(subs); let move = (t) => t;
  if (v.how === 'shift') move = (t) => t + v.by;
  if (v.how === 'fit') {
    const [a, z] = [seconds(v.a), seconds(v.z)], from = shown[0].from, to = shown.at(-1).from;
    if (!(z > a)) fail('Fill in when the first and the last line start, such as 0:12.5 and 1:32:10.');
    if (!(to > from)) fail(`"${f.name}" has only one line, so move it instead.`);
    move = (t) => a + ((t - from) * (z - a)) / (to - from);
  }
  const { text: t, gone, count } = writeSubs(subs, kind, move), name = `${base(f.name)}.${kind === 'ass' && ext(f.name) === 'ssa' && v.to === 'same' ? 'ssa' : kind}`, out = file(t, name === f.name ? `${base(f.name)}-new.${kind}` : name, 'text/plain');
  out.info = `${num(count)} subtitles${gone ? `, ${num(gone)} left out because they ended before the start` : ''}`;
  return out;
}), { tags: 'srt vtt webvtt ass ssa shift delay sync captions timing', go: 'Convert' });
V('subtitle-burn', 'Burn In Subtitles', 'Writes subtitles into the picture of a video, so that every player shows them', {
  s: one('Drop the subtitles', SUB), font: pick('Font', FONTS, 'Arial'), size: slide('Letter size (% of the height)', 6, 2, 14, 0.5), color: color('Color', '#ffffff'), look: pick('Behind the letters', [['line', 'Black outline'], ['box', 'Dark box']]),
}, async (v, ctx) => {
  const s = await source(v.f, 'video'), [w, ht] = await shape(s.video), subs = await subsOf(v.s), list = steps(cuesOf(subs)), px = (ht * v.size) / 100;
  if (!list.some((x) => x.from < s.length)) fail('All subtitles start after the end of the video. Move them with the Subtitle Converter first.');
  const [W, H] = [even(w), even(ht)], c = canvas(W, H), g = c.getContext('2d'), layer = canvas(W, H), top = layer.getContext('2d'), look = { font: v.font, size: px, color: v.color, line: v.look === 'line' ? Math.max(1.5, px / 14) : 0, box: v.look === 'box', edge: ht * 0.05 };
  let now = null;
  const r = await remake(v.f, ctx, { tail: '-subtitles', video: { allowTransformationMetadata: false, process(sample) {
    const t = sample.timestamp + 1e-4, step = list.find((x) => x.from <= t && x.to > t) ?? null; sample.draw(g, 0, 0, W, H);
    if (step !== now) { now = step; top.clearRect(0, 0, W, H); if (step) drawSubs(top, W, H, step.cues, look); }
    if (step) g.drawImage(layer, 0, 0);
    return c;
  } } });
  if (r && subs.kind === 'ass') r.notes.push('Colors, bold, italics and the place on the screen are kept. Fonts, movement and other effects of ASS files are not.');
  return give(r);
}, 'hardsub hard subtitles captions srt vtt ass embed', { go: 'Burn them in' });

tool('video-inspector', 'Video Inspector', 'Size, length, codecs and tags of a video', { f: CLIP }, async (v) => {
  const { input, video: t, audio, length } = await source(v.f), [tags, art] = await tagsOf(input);
  if (!t) fail(`"${v.f.name}" has no video in it.`);
  const [w, ht] = await shape(t), st = await t.computePacketStats(300), turn = await t.getRotation(), plays = await t.canDecode();
  return parts({ Size: `${w} × ${ht}`, Length: clock(length), 'File type': await box(input), 'Video codec': await codec(t), 'Pictures per second': num(st.averagePacketRate, 2), 'Video bitrate': kbps(st.averageBitrate), 'Whole file': `${size(v.f.size)}, ${kbps((v.f.size * 8) / length)}`, ...(turn && { Rotation: `${turn}° (set in the file)` }), HDR: (await t.hasHighDynamicRange()) ? 'yes' : 'no', ...(audio ? await heard(audio) : { Sound: 'none' }), ...tags }, plays ? null : 'This PC cannot decode this video, so the other video tools will not work on it.', plays ? stage(await still(v.f)) : null, art.length ? art : null);
}, { tags: 'info properties fps codec bitrate resolution', go: 'Inspect' });
const STILL = { fmt: pick('Save as', [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP']]) };
tool('video-frames', 'Extract Video Frames', 'Saves pictures out of a video', { f: CLIP, how: pick('Take', [['every', 'One every few seconds'], ['count', 'A number of pictures, spread evenly'], ['one', 'One at a time you choose']]), s: numb('Seconds between', 1, { min: 0.01, max: 3600, when: (v) => v.how === 'every' }), n: numb('Pictures', 10, { min: 1, max: 1000, step: 1, when: (v) => v.how === 'count' }), at: numb('At second', 0, { min: 0, when: (v) => v.how === 'one' }), ...STILL }, async (v, ctx) => {
  const s = await source(v.f, 'video'), times = v.how === 'one' ? [Math.min(v.at, s.length)] : v.how === 'count' ? range(v.n, (i) => (v.n > 1 ? (i / (v.n - 1)) * (s.length - 0.02) : s.length / 2)) : range(Math.floor((s.length - 0.001) / v.s) + 1, (i) => i * v.s), out = [];
  if (times.length > 1000) fail(`That would be ${num(times.length)} pictures. 1,000 is the most, so take one every ${num(Math.ceil(s.length / 10) / 100, 2)} seconds or more.`);
  for await (const { canvas: c, t } of frames(s, times)) {
    if (ctx.signal.aborted) return null;
    if (c) { const r = await encode(c, v.fmt, 92, `${base(v.f.name)}-${String(out.length + 1).padStart(String(times.length).length, '0')}`); r.info = `at ${clock(Math.round(t * 1000) / 1000)}`; out.push(r); }
    ctx.progress(out.length / times.length, `${out.length} of ${times.length}`);
  }
  return out;
}, { tags: 'screenshot still image png jpg snapshot', go: 'Take the pictures' });
tool('video-thumbnails', 'Video Contact Sheet', 'One picture that shows the whole video', { f: CLIP, c: numb('Columns', 4, { min: 1, max: 20, step: 1 }), r: numb('Rows', 4, { min: 1, max: 40, step: 1 }), w: numb('Width of each (px)', 320, { min: 60, max: 1920, step: 1 }), gap: numb('Gap (px)', 8, { min: 0, max: 100, step: 1 }), bg: color('Background', '#080a12'), t: check('Show the times', true), ...STILL }, async (v, ctx) => {
  const s = await source(v.f, 'video'), [w, ht] = await shape(s.video), n = v.c * v.r, th = Math.max(1, Math.round((v.w * ht) / w)), c = canvas(v.c * (v.w + v.gap) + v.gap, v.r * (th + v.gap) + v.gap, v.bg), g = c.getContext('2d'), px = Math.max(10, v.w / 18);
  let i = 0;
  g.font = `600 ${px}px "JetBrains Mono"`; g.textBaseline = 'middle';
  for await (const { canvas: p, t } of frames(s, range(n, (k) => ((k + 0.5) / n) * s.length), v.w)) {
    if (ctx.signal.aborted) return null;
    const x = v.gap + (i % v.c) * (v.w + v.gap), y = v.gap + Math.floor(i / v.c) * (th + v.gap);
    if (p) g.drawImage(p, x, y, v.w, th);
    if (v.t) { const label = clock(Math.floor(t)), lw = g.measureText(label).width + px; g.fillStyle = '#000a'; g.fillRect(x + v.w - lw, y + th - px * 1.6, lw, px * 1.6); g.fillStyle = '#fff'; g.fillText(label, x + v.w - lw + px / 2, y + th - px * 0.75); }
    ctx.progress(++i / n);
  }
  return encode(c, v.fmt, 92, `${base(v.f.name)}-sheet`);
}, { tags: 'thumbnail preview grid storyboard', go: 'Make the sheet' });
tool('video-to-gif', 'Video to GIF', 'A moving GIF from part of a video', { f: CLIP, s: span('Part', film), w: numb('Width (px)', 480, { min: 16, max: 1920, step: 1 }), fps: pick('Pictures per second', ['5', '10', '12.5', '20', '25'], '10'), loop: check('Play again and again', true) }, async (v, ctx) => {
  const s = await source(v.f, 'video'), { from, to } = chosen(v.s), n = Math.max(1, Math.round((to - from) * v.fps)), list = [];
  if (n > 900) fail(`That would be ${num(n)} pictures, and 900 is the most. Choose a shorter part or fewer pictures per second.`);
  for await (const x of frames(s, range(n, (i) => from + i / v.fps), v.w)) { if (ctx.signal.aborted) return null; if (x.canvas) list.push(x.canvas); ctx.progress((list.length / n) * 0.4, 'Reading the video…'); }
  const r = await gif(list, { delay: 1000 / v.fps, loop: v.loop, name: `${base(v.f.name)}.gif`, progress: (p) => ctx.progress(0.4 + p * 0.6, 'Writing the GIF…') });
  r.info = `${list[0].width} × ${list[0].height}, ${list.length} pictures`; return r;
}, { tags: 'animation convert mp4', go: 'Make the GIF' });
const G = tools.get('gif-maker');
tool('gif-maker-media', 'Images to GIF', 'A moving GIF from pictures', G.fields, G.run, { tags: G.tags, go: G.go });

/* ---------- recorders ---------- */
screen('screen-recorder', 'Screen Recorder', 'Record a screen or a window, with sound', screenRecorder, { tags: 'capture video desktop' });
screen('webcam-recorder', 'Webcam Recorder', 'Record video with the camera of this PC', webcamRecorder, { tags: 'camera video selfie' });
screen('voice-recorder', 'Voice Recorder', 'Record sound with the microphone', voiceRecorder, { tags: 'microphone audio dictate memo' });
