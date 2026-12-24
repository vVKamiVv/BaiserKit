// Edits of the Video Editor as files, and the last one, which is kept until the page opens again.
// A project file holds everything: the line HEAD, the length of the JSON in 10 digits and a line break, the JSON { edit, media }, then the bytes of each file.
import { FONTS } from './fx.js';
import { clamp, fail, file, sum } from './lib.js';
import { BLENDS, crowded, HOUR, MIN, MOST, MOVES, PLAIN } from './video.js';

export const EXT = '.bkvideo';
const HEAD = 'BaiserKit video project 1\n', START = HEAD.length + 11;
const kindOf = (src) => (src.picture ? 'image' : src.w ? 'video' : 'audio');

// The edit with a number in place of each file, and the files.
export function pack(p) {
  const srcs = [...new Set([...p.clips, ...p.texts, ...p.sounds, p.music].map((x) => x?.src).filter(Boolean))], out = (x) => x && { ...x, src: x.src && srcs.indexOf(x.src) };
  return { edit: { shape: p.shape, size: p.size, clips: p.clips.map(out), texts: p.texts.map(out), sounds: p.sounds.map(out), music: out(p.music) }, srcs };
}

// The way back. A project can come from anywhere, so nothing in it counts before it is checked. srcs: the opened files, null where one is missing.
export function unpack(edit, srcs) {
  const n = (x, lo, hi, or = lo) => (Number.isFinite(x) ? clamp(x, lo, hi) : or), one = (x, list) => (list.includes(x) ? x : list[0]), color = (x, or) => (typeof x === 'string' && /^#[\da-f]{6}$/i.test(x) ? x : or);
  const all = (x) => { if (!Array.isArray(x)) return []; if (x.length > MOST) fail(`There are more than ${MOST} parts of one kind in this project. It may be damaged.`); return x.filter((o) => o && typeof o === 'object'); };
  const srcOf = (o, need) => { const s = Number.isInteger(o?.src) ? srcs[o.src] : null; return s?.[need] ? s : null; }, volume = (o) => n(o.volume, 0, 2, 1), fades = (o) => ({ fadeIn: n(o.fadeIn, 0, 5), fadeOut: n(o.fadeOut, 0, 5) });
  // Times in the video, and for a file the place in it, which leaves room for what plays.
  const times = (o, src) => { const from = n(o.from, 0, 2 * HOUR), own = src && n(o.own, src.begin, Math.max(src.begin, src.length - MIN)); return { from, to: Math.max(from + MIN, n(o.to, 0, Math.min(3 * HOUR, src && !src.picture ? from + src.length - own : Infinity), from + 3)), ...(src && { own }) }; };
  const box = (o) => ({ x: n(o.x, -1e5, 1e5, 0), y: n(o.y, -1e5, 1e5, 0), w: n(o.w, 1, 1e5, 400), h: n(o.h, 1, 1e5, 100), r: n(o.r, -180, 180, 0), a: n(o.a, 0, 100, 100), in: one(o.in, MOVES.map(([x]) => x)), out: one(o.out, MOVES.map(([x]) => x)), move: n(o.move, 0.1, 3, 0.4) });
  const clips = all(edit?.clips).map((c) => {
    const src = srcOf(c, 'w'); if (!src) return null;
    const from = src.picture ? 0 : n(c.from, src.begin, Math.max(src.begin, src.length - MIN)), to = n(c.to, Math.min(src.length, from + MIN), src.length, src.length);
    return { src, from, to, speed: src.picture ? 1 : n(c.speed, 0.25, clamp((to - from) / MIN, 0.25, 8), 1), volume: volume(c), ...fades(c), blend: one(c.blend, BLENDS.map(([x]) => x)), mix: n(c.mix, 0.1, 5, 1),
      zoom: n(c.zoom, 1, 8), px: n(c.px, -1, 1, 0), py: n(c.py, -1, 1, 0), turn: one(c.turn, [0, 90, 180, 270]), flip: c.flip === true, light: n(c.light, 0, 200, PLAIN.light), contrast: n(c.contrast, 0, 200, PLAIN.contrast), color: n(c.color, 0, 200, PLAIN.color) };
  }).filter(Boolean);
  const texts = all(edit?.texts).map((o) => {
    if (o.t === 'text') return { t: 'text', text: String(o.text ?? '').slice(0, 5000), size: n(o.size, 1, 2000, 60), font: one(o.font, FONTS), color: color(o.color, '#ffffff'), bold: o.bold === true, italic: o.italic === true, align: one(o.align, ['center', 'left', 'right']), bg: color(o.bg, ''), line: n(o.line, 0, 200), lc: color(o.lc, '#000000'), sh: o.sh === true, ...(o.sub && { sub: n(o.sub, 1, 9, 2) }), ...box(o), ...times(o) };
    const src = o.t === 'layer' && srcOf(o, 'w');
    return src && { t: 'layer', name: src.f.name, src, volume: volume(o), radius: n(o.radius, 0, 1e5), key: color(o.key, ''), range: n(o.range, 1, 120, 40), soft: n(o.soft, 1, 80, 26), ...box(o), ...times(o, src) };
  }).filter(Boolean);
  const sounds = all(edit?.sounds).map((o) => { const src = srcOf(o, 'sound'); return src && { src, volume: volume(o), ...fades(o), ...times(o, src) }; }).filter(Boolean), tune = srcOf(edit?.music, 'sound'), full = crowded({ clips, texts, sounds });
  if (full) fail(full);
  return { clips, texts, sounds, music: tune && { src: tune, volume: volume(edit.music), again: edit.music.again === true, duck: edit.music.duck === true }, shape: typeof edit?.shape === 'string' && +edit.shape >= 0.2 && +edit.shape <= 5 ? edit.shape : '', size: [0, 1].map((i) => Math.round(n(edit?.size?.[i], 16, 8192, 720) / 2) * 2) };
}

export async function projectFile(p, name) {
  const { edit, srcs } = pack(p);
  for (const { f } of srcs) await (f.size ? f.slice(0, 1) : f).arrayBuffer(); // one that is gone has to say so now, not in the middle of saving
  const json = new TextEncoder().encode(JSON.stringify({ edit, media: srcs.map((s) => ({ name: s.f.name, type: s.f.type, size: s.f.size, kind: kindOf(s) })) }));
  return file([HEAD, `${String(json.length).padStart(10, '0')}\n`, json, ...srcs.map((s) => s.f)], name + EXT);
}
// Gives { edit, media: [{ name, kind, file }] }. The files are still places in the project file, so they take no memory.
export async function readProject(f) {
  const bad = () => fail(`"${f.name}" is not a project of the Video Editor, or it is damaged.`), start = await f.slice(0, START).text(), long = +start.slice(HEAD.length);
  if (!start.startsWith(HEAD) || !(long > 1 && long < 5e7)) bad();
  let all; try { all = JSON.parse(await f.slice(START, START + long).text()); } catch { bad(); }
  const { edit, media } = all ?? {};
  if (!edit || !Array.isArray(media) || media.length > 3 * MOST + 1 || !media.every((x) => x && typeof x.name === 'string' && typeof x.type === 'string' && Number.isSafeInteger(x.size) && x.size >= 0 && ['image', 'video', 'audio'].includes(x.kind)) || START + long + sum(media.map((x) => x.size)) !== f.size) bad();
  let at = START + long;
  return { edit, media: media.map(({ name, type, size, kind }) => ({ name, kind, file: new File([f.slice(at, at += size)], name.slice(0, 250), { type }) })) };
}

/* ---------- the last edit ---------- */
// The edit is in IndexedDB. Of files on the disk only the place is kept, and by the main process, because a page must not name files itself.
// Others, such as a new recording, are kept whole, and have an id.
const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function shelf(mode, use) {
  const r = indexedDB.open('video-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('kept');
  const db = await ask(r);
  try {
    const tx = db.transaction('kept', mode), done = new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = tx.onerror = () => no(tx.error); }), got = await use(tx.objectStore('kept'));
    await done; return got;
  } finally { db.close(); }
}
// The files of an opened project go in there too, and are used from there, because the project file can be moved, or saved over while it is open.
export async function shelve(media) {
  const ids = media.map(() => crypto.randomUUID());
  try {
    await shelf('readwrite', (all) => media.forEach((m, i) => all.put(m.file, ids[i])));
    const files = await shelf('readonly', (all) => Promise.all(ids.map((id) => ask(all.get(id)))));
    media.forEach((m, i) => { m.file = Object.assign(files[i], { id: ids[i] }); });
  } catch (e) { fail(`The files of this project could not be copied to the disk (${e?.name === 'QuotaExceededError' ? 'it is full' : e?.message ?? 'it was stopped'}).`); }
}
async function write(p) {
  const { edit, srcs } = pack(p), known = await desk.keep(srcs.map((s) => s.f));
  const media = srcs.map(({ f, ...s }, n) => ({ name: f.name, size: f.size, kind: kindOf(s), ...(known[n] && !f.id ? { n } : { id: f.id ??= crypto.randomUUID() }) }));
  await shelf('readwrite', async (all) => {
    const there = await ask(all.getAllKeys());
    for (const k of there) if (k !== 'edit' && !media.some((x) => x.id === k)) all.delete(k);
    media.forEach((x, i) => { if (x.id && !there.includes(x.id)) all.put(srcs[i].f, x.id); });
    if (edit.clips.length || edit.texts.length || edit.sounds.length || edit.music) all.put({ edit, media }, 'edit'); else all.delete('edit');
  });
}
let next = null, busy = null;
// Several changes in a short time are written once, with the newest.
export function keep(p) { next = p; return busy ??= (async () => { try { while (next) { const now = next; next = null; await write(now); } } finally { busy = null; } })(); }
// What readProject gives, or null. A file that is gone is missing from its entry.
export async function kept() {
  await busy?.catch(() => {});
  const got = await shelf('readwrite', async (all) => {
    const x = await ask(all.get('edit'));
    for (const k of await ask(all.getAllKeys())) if (k !== 'edit' && !x?.media.some((m) => m.id === k)) all.delete(k); // left behind by a project that did not open
    return x && { ...x, blobs: await Promise.all(x.media.map((m) => m.id && ask(all.get(m.id)))) };
  });
  if (!got) return null;
  const there = await desk.kept(), disk = [...window.diskInput.files];
  // The list of places is written before the edit. When the app ends in between, the numbers belong to another edit, so name and size count too.
  const find = ({ name, size, n }) => { const f = disk[there.indexOf(n)], same = (x) => x?.name === name && x.size === size; return same(f) ? f : disk.find(same) ?? (f?.name === name ? f : undefined); };
  return { edit: got.edit, media: got.media.map((m, i) => ({ name: m.name, kind: m.kind, file: m.id ? got.blobs[i] && Object.assign(got.blobs[i], { id: m.id }) : find(m) })) };
}
