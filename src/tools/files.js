// File and ZIP tools. Imported by app.js.
import { area, check, code, group, many, note, numb, one, parts, pass, pick, rows, text } from '../registry.js';
import { bad, base, btn, bytesOf, deutf8, ext, fail, file, h, hex, inflate, loadImage, num, openPdf, range, save, size, sum, tick, videoEl, clock, zip } from '../lib.js';
import { contents, take } from '../archive.js';
import { crc32, hashFile, KINDS, md5, sha } from '../hash.js';
import { at as address, BASE, changes, offset, ORDER, short } from '../bytes.js';
import { chart, diffView } from '../views.js';
import { table } from '../form.js';
import { recipes } from '../studios/recipes.js';

const { tool, screen } = group('files');
screen('recipes', 'Recipes', 'Several tools in a row, over many files or a whole folder', recipes, { accept: '*', tags: 'batch chain macro workflow automation pipeline steps' });
const T = (id, name, desc, fields, run, tags, o = {}) => tool(id, name, desc, fields, run, { tags, ...o });
const where = (f) => f.path || f.webkitRelativePath || f.name;
const FILES = many('Drop files', '*'), FOLDER = many('Drop a folder', '*', { folder: true, hint: 'Nothing is changed or sent anywhere. The app only reads.' });

/* ---------- what kind of file is it ---------- */
const at = (o, ...b) => (d) => b.every((x, i) => (typeof x === 'string' ? [...x].every((c, k) => d[o + i + k] === c.charCodeAt(0)) : d[o + i] === x));
const s = (o, t) => (d) => [...t].every((c, i) => d[o + i] === c.charCodeAt(0));
const and = (...f) => (d) => f.every((x) => x(d));
const KNOWN = [
  ['png', 'PNG picture', at(0, 0x89, 0x50, 0x4e, 0x47)], ['jpg', 'JPEG picture', at(0, 0xff, 0xd8, 0xff)], ['gif', 'GIF picture', s(0, 'GIF8')], ['webp', 'WebP picture', and(s(0, 'RIFF'), s(8, 'WEBP'))], ['bmp', 'BMP picture', s(0, 'BM')], ['ppm', 'PPM picture', and(s(0, 'P6'), (d) => d[2] < 33)], ['ico', 'Windows icon', at(0, 0, 0, 1, 0)], ['tif', 'TIFF picture', (d) => s(0, 'II*\0')(d) || s(0, 'MM\0*')(d)], ['psd', 'Photoshop file', s(0, '8BPS')],
  ['avif', 'AVIF picture', and(s(4, 'ftyp'), (d) => s(8, 'avif')(d) || s(8, 'avis')(d))], ['heic', 'HEIC picture', and(s(4, 'ftyp'), (d) => /^(heic|heix|hevc|mif1|msf1)/.test(deutf8(d.subarray(8, 12))))], ['m4a', 'M4A sound', and(s(4, 'ftyp'), s(8, 'M4A'))], ['mov', 'QuickTime video', and(s(4, 'ftyp'), s(8, 'qt  '))], ['mp4', 'MP4 video', s(4, 'ftyp')],
  ['pdf', 'PDF document', s(0, '%PDF')], ['wav', 'WAV sound', and(s(0, 'RIFF'), s(8, 'WAVE'))], ['avi', 'AVI video', and(s(0, 'RIFF'), s(8, 'AVI'))], ['mkv', 'Matroska or WebM video', at(0, 0x1a, 0x45, 0xdf, 0xa3)], ['mp3', 'MP3 sound', (d) => s(0, 'ID3')(d) || (d[0] === 0xff && (d[1] & 0xe6) === 0xe2)], ['aac', 'AAC sound', (d) => d[0] === 0xff && (d[1] & 0xf6) === 0xf0], ['flac', 'FLAC sound', s(0, 'fLaC')], ['ogg', 'Ogg sound or video', s(0, 'OggS')], ['mid', 'MIDI music', s(0, 'MThd')],
  ['zip', 'ZIP archive', at(0, 0x50, 0x4b, 3, 4)], ['xdelta', 'xdelta patch (VCDIFF)', at(0, 0xd6, 0xc3, 0xc4)], ['zip', 'ZIP archive (empty)', at(0, 0x50, 0x4b, 5, 6)], ['rar', 'RAR archive', s(0, 'Rar!')], ['7z', '7-Zip archive', at(0, 0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c)], ['gz', 'Gzip archive', at(0, 0x1f, 0x8b)], ['xz', 'XZ archive', at(0, 0xfd, 0x37, 0x7a, 0x58, 0x5a)], ['bz2', 'Bzip2 archive', s(0, 'BZh')], ['zst', 'Zstandard archive', at(0, 0x28, 0xb5, 0x2f, 0xfd)], ['tar', 'TAR archive', s(257, 'ustar')],
  ['exe', 'Windows program or library', s(0, 'MZ')], ['elf', 'Linux program', at(0, 0x7f, 0x45, 0x4c, 0x46)], ['class', 'Java class', at(0, 0xca, 0xfe, 0xba, 0xbe)], ['wasm', 'WebAssembly', at(0, 0, 0x61, 0x73, 0x6d)], ['sqlite', 'SQLite database', s(0, 'SQLite format 3')], ['doc', 'Old Microsoft Office file', at(0, 0xd0, 0xcf, 0x11, 0xe0)],
  ['ttf', 'TrueType font', at(0, 0, 1, 0, 0)], ['otf', 'OpenType font', s(0, 'OTTO')], ['woff', 'WOFF font', s(0, 'wOFF')], ['woff2', 'WOFF2 font', s(0, 'wOF2')], ['lnk', 'Windows shortcut', at(0, 0x4c, 0, 0, 0, 1, 0x14, 2)], ['rtf', 'Rich text', s(0, '{\\rtf')], ['iso', 'CD or DVD image', s(32769, 'CD001')], ['locked', 'File locked with BaiserKit', s(0, 'BKIT1')],
];
const SAME = { jpeg: 'jpg', jfif: 'jpg', tiff: 'tif', webm: 'mkv', m4v: 'mp4', m4b: 'm4a', dll: 'exe', scr: 'exe', sys: 'exe', oga: 'ogg', opus: 'ogg', ogv: 'ogg', heif: 'heic', xls: 'doc', ppt: 'doc', msi: 'doc', db: 'sqlite', tgz: 'gz', htm: 'html', cur: 'ico', mka: 'mkv', midi: 'mid', jar: 'zip', apk: 'zip', cbz: 'zip', '3gp': 'mp4' };
export async function sniff(f) {
  const d = new Uint8Array(await f.slice(0, 33000).arrayBuffer());
  let hit = KNOWN.find(([, , t]) => t(d));
  if (hit?.[0] === 'zip') { const l = await entries(f).catch(() => []), has = (re) => l.some((e) => re.test(e.name)); hit = has(/^word\//) ? ['docx', 'Word document'] : has(/^xl\//) ? ['xlsx', 'Excel workbook'] : has(/^ppt\//) ? ['pptx', 'PowerPoint slides'] : has(/^AndroidManifest\.xml$/) ? ['apk', 'Android app'] : has(/^META-INF\/MANIFEST\.MF$/) ? ['jar', 'Java archive'] : has(/^META-INF\/container\.xml$/) ? ['epub', 'E-book'] : has(/^content\.xml$/) ? ['odt', 'OpenDocument file'] : hit; }
  if (hit) return { ext: hit[0], name: hit[1] };
  if (!d.length) return { ext: '', name: 'Empty file' };
  let bad = 0; for (const c of d.subarray(0, 4000)) if (c < 9 || (c > 13 && c < 32 && c !== 27)) bad++;
  const utf16 = (d[0] === 0xff && d[1] === 0xfe) || (d[0] === 0xfe && d[1] === 0xff);
  if (bad && !utf16) return { ext: '', name: 'Unknown binary data' };
  const t = deutf8(d.subarray(0, 4000)).replace(/^\uFEFF/, '').trim();
  return { text: true, ...(/^<svg|^<\?xml[^]*<svg/i.test(t) ? { ext: 'svg', name: 'SVG picture' } : /^<!doctype html|^<html/i.test(t) ? { ext: 'html', name: 'Web page' } : /^<\?xml/.test(t) ? { ext: 'xml', name: 'XML text' } : /^[{[]/.test(t) && /["\]}\d]/.test(t[1] ?? '') ? { ext: 'json', name: 'JSON text' } : { ext: 'txt', name: utf16 ? 'Text (UTF-16)' : 'Plain text' }) };
}
const matches = (f, k) => { const e = ext(f.name); return !e || !k.ext || k.ext === e || SAME[e] === k.ext || SAME[k.ext] === e || (k.text && !KNOWN.some(([x]) => x === e || x === SAME[e])); };
T('file-type-detector', 'File Type Detector', 'What a file really is, whatever its name says', { f: FILES }, async (v) => { const l = []; for (const f of v.f) { const k = await sniff(f); l.push({ File: f.name, 'Really is': k.name, 'Usual ending': k.ext ? `.${k.ext}` : '–', 'Name fits': matches(f, k) ? '✓' : `✗ says .${ext(f.name)}`, Size: size(f.size) }); } return rows(l); }, 'magic bytes format');

/* ---------- ZIP ---------- */
// A name without the UTF-8 mark is in the code page of the PC that packed it, and the ZIP doesn't say which one.
// Japanese letters always use bytes from 0x81 to 0x9f somewhere, and those are no letters in Western names.
function nameReader(names) {
  const raw = new Uint8Array(names.flatMap((n) => [...n, 10])), read = (code_, o) => (n) => new TextDecoder(code_, o).decode(n);
  const all = (code_) => { try { return read(code_, { fatal: true })(raw); } catch { return null; } };
  if (all('utf-8') !== null) return read('utf-8');
  if (raw.some((x) => x > 0x80 && x < 0xa0) && /[\u3041-\u30fe\u4e00-\u9fff]/.test(all('shift_jis') ?? '')) return read('shift_jis');
  return (n) => String.fromCharCode(...n);
}
// The list of what is inside stands at the end of a ZIP, so only that is read, whatever the size of the file.
export async function entries(f) {
  const read = async (from, to) => new DataView(await f.slice(from, to).arrayBuffer()), long = (v, o) => Number(v.getBigUint64(o, true)), LIST = 0x02014b50;
  try {
    const from = Math.max(0, f.size - 65557), tail = await read(from, f.size); let at = -1;
    // The last end mark whose comment reaches to the end of the file, because a comment can hold a mark too. Or the last one, when something was added to the file.
    for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { if (at < 0) at = i; if (i + 22 + tail.getUint16(i + 20, true) === tail.byteLength) { at = i; break; } }
    if (at < 0) throw 0;
    let end = from + at, count = tail.getUint16(at + 10, true), len = tail.getUint32(at + 12, true), start = tail.getUint32(at + 16, true);
    // ZIP64, for more than 4 GB or 65,535 files
    if (at >= 20 && tail.getUint32(at - 20, true) === 0x07064b50) { end = long(tail, at - 12); const z = await read(end, end + 56); if (z.getUint32(0, true) !== 0x06064b50) throw 0; count = long(z, 32); len = long(z, 40); start = long(z, 48); }
    let v = await read(start, start + len), skip = 0;
    // A program that unpacks itself stands in front of its archive, and the places are counted from there.
    if (count && v.byteLength > 3 && v.getUint32(0, true) !== LIST) { skip = end - len - start; v = await read(start + skip, end); }
    const l = [], old = [];
    for (let o = 0; l.length < count; ) {
      if (v.getUint32(o, true) !== LIST) throw 0;
      const flags = v.getUint16(o + 8, true), n = v.getUint16(o + 28, true), x = o + 46 + n, xl = v.getUint16(o + 30, true), raw = new Uint8Array(v.buffer, o + 46, n);
      const e = { name: '', size: v.getUint32(o + 24, true), packed: v.getUint32(o + 20, true), at: v.getUint32(o + 42, true), how: v.getUint16(o + 10, true), crc: v.getUint32(o + 16, true), locked: (flags & 1) === 1 };
      for (let i = x; i + 4 <= x + xl; i += 4 + v.getUint16(i + 2, true)) if (v.getUint16(i, true) === 1) { let k = i + 4; for (const p of ['size', 'packed', 'at']) if (e[p] === 0xffffffff) { e[p] = long(v, k); k += 8; } }
      e.at += skip; if (flags & 0x800) e.name = new TextDecoder().decode(raw); else old.push([e, raw]);
      l.push(e); o = x + xl + v.getUint16(o + 32, true);
    }
    const name = nameReader(old.map(([, raw]) => raw)); for (const [e, raw] of old) e.name = name(raw);
    l.locked = l.some((e) => e.locked);
    return l;
  } catch { return fail(`"${f.name}" could not be read as a ZIP. It may be damaged or another kind of archive.`); }
}
export async function unpack(f, names) {
  const want = names && new Set(names), l = (await entries(f)).filter((e) => !e.name.endsWith('/') && (!want || want.has(e.name))), out = [];
  if (l.some((e) => e.locked)) fail('This ZIP is protected with a password. Open it with the Archive Browser.');
  const total = sum(l.map((e) => e.size));
  if (total > 2 ** 31) fail(`Unpacked this would be ${size(total)}, which is more than the app can hold at once.`);
  for (const e of l) {
    const damaged = `"${e.name}" is damaged in this ZIP.${l.length > 1 ? ' The ZIP Browser can save the other files one by one.' : ''}`, v = new DataView(await f.slice(e.at, e.at + 30).arrayBuffer());
    if (v.byteLength < 30 || v.getUint32(0, true) !== 0x04034b50) fail(damaged);
    const from = e.at + 30 + v.getUint16(26, true) + v.getUint16(28, true), data = f.slice(from, from + e.packed);
    const d = e.how === 8 ? await inflate(data, e.size, 'deflate-raw', damaged) : e.how === 0 ? await bytesOf(data) : fail(`"${e.name}" is packed in a way that this tool can't read. Open the ZIP with the Archive Browser.`);
    if (d.length !== e.size || crc32(d) !== e.crc.toString(16).padStart(8, '0')) fail(damaged);
    out.push(Object.assign(file(d, e.name.split('/').pop()), { path: e.name }));
  }
  return out;
}
const browse = async (f) => {
  const l = await entries(f), dirs = l.filter((e) => e.name.endsWith('/')).length, get = (e) => btn('Save', async (ev) => { ev.target.disabled = true; try { save((await unpack(f, [e.name]))[0]); } finally { ev.target.disabled = false; } }, { class: 'btn small', 'aria-label': `Save ${e.name}` });
  return parts({ Files: num(l.length - dirs), Unpacked: size(sum(l.map((e) => e.size))), Packed: size(f.size), ...(l.locked ? { Protected: 'with a password' } : {}) }, rows(l.filter((e) => !e.name.endsWith('/')).map((e) => ({ File: e.name, Size: size(e.size), Packed: size(e.packed), Saved: e.size ? `${num(Math.max(0, 1 - e.packed / e.size) * 100, 0)}%` : '–', ' ': get(e) })), { limit: 2000 }));
};
const LEVEL = pick('Compression', [['6', 'Normal'], ['9', 'Smallest'], ['1', 'Fast'], ['0', 'None']]);
const pack = async (l, name, level) => { const z = await zip(l, `${(name || 'archive').replace(/\.zip$/i, '').replace(/[\\/:*?"<>|]/g, '-')}.zip`, +level); const n = sum(l.map((f) => f.size)); return parts(z, `${num(l.length)} files, ${size(n)} → ${size(z.size)}`); };
T('zip-create', 'Create ZIP', 'Pack files into one ZIP', { f: many('Drop files or a folder', '*', { together: true }), name: text('Name', 'archive'), level: LEVEL }, (v) => pack(v.f, v.name, v.level), 'compress archive pack', { go: 'Pack' });
T('zip-browser', 'ZIP Browser', 'Look inside a ZIP and save single files', { f: one('Drop a ZIP', '.zip,.docx,.xlsx,.pptx,.jar,.apk,.epub,.odt,.cbz') }, (v) => browse(v.f), 'archive open extract');
T('archive-browser', 'Archive Browser', 'Look inside 7z, RAR, TAR and other archives, and save what you need', {
  f: one('Drop an archive', '.7z,.rar,.tar,.gz,.tgz,.xz,.txz,.bz2,.tbz2,.zst,.zip,.cab,.iso,.lzh,.arj,.wim,.rpm,.deb,.cpio,.z'), pw: pass('Password (if it has one)'), mode: pick('Do', [['look', 'Look inside'], ['out', 'Unpack everything']]),
}, async (v, ctx) => {
  const l = await contents(v.f, v.pw, ctx); if (!l) return null;
  const files = l.items.filter((e) => !e.dir); if (!files.length) return note('This archive is empty.');
  if (v.mode === 'out') return take(v.f, v.pw, files, null, ctx);
  const get = (e) => btn('Save', async (ev) => { ev.target.disabled = true; try { const [x] = await take(v.f, v.pw, files, [e.name]); if (x) save(x); } finally { ev.target.disabled = false; } }, { class: 'btn small', 'aria-label': `Save ${e.name}` });
  return parts({ Kind: l.type, Files: num(files.length), Unpacked: size(sum(files.map((e) => e.size))), Packed: size(v.f.size), ...(files.some((e) => e.locked) ? { Protected: 'with a password' } : {}) }, rows(files.map((e) => ({ File: e.name, Size: size(e.size), Changed: e.time, ' ': get(e) })), { limit: 2000 }), l.problem && `7-Zip says: ${l.problem}`);
}, '7z rar tar gz xz bz2 zst iso cab extract unpack unzip password 7-zip', { go: 'Open' });
T('zip-tool', 'ZIP Tool', 'Pack files, or unpack a ZIP', { mode: pick('Do', [['in', 'Pack files'], ['out', 'Unpack ZIP files']]), f: many('Drop files', '*'), level: { ...LEVEL, when: (v) => v.mode === 'in' } }, async (v) => { if (v.mode === 'in') return pack(v.f, v.f.length === 1 ? base(v.f[0].name) : 'archive', v.level); const out = []; for (const f of v.f) out.push(...await unpack(f)); return out.length ? out : note('This ZIP is empty.'); }, 'archive unzip extract', { go: 'Go' });

/* ---------- looking at files ---------- */
const SUMS = /(?:^|sha\d*|md5|check|[-_.])sums?(?:\.txt)?$|\.sha256$/i; // names of checksum lists
T('file-hash', 'File Hash', 'Checksums, and a check against the one you were given', { f: { ...FILES, together: true }, k: pick('Hash', [['all', 'All of them'], ['256', 'SHA-256'], ['512', 'SHA-512'], ['1', 'SHA-1'], ['md5', 'MD5'], ['crc', 'CRC32']], '256', { hint: 'Files of any size work.' }), want: text('Should be (optional)', '') }, async (v, ctx) => {
  const l = [], old = v.f.length > 1 ? v.f.filter((f) => SUMS.test(f.name)) : [], todo = v.f.filter((f) => !old.includes(f));
  for (const [i, f] of todo.entries()) { ctx.progress(i / todo.length, f.name); await tick(); const o = await hashFile(f, v.k === 'all' ? KINDS : [{ 256: 'SHA-256', 512: 'SHA-512', 1: 'SHA-1', md5: 'MD5', crc: 'CRC32' }[v.k]], ctx); if (!o) return null; l.push([f, o]); }
  // Names in the list are as seen from the dropped folder, where the list belongs.
  const top = l.length && l.every(([f]) => where(f).includes('/') && where(f).split('/')[0] === where(l[0][0]).split('/')[0]) ? where(l[0][0]).indexOf('/') + 1 : 0;
  const w = v.want.trim().toLowerCase().replace(/[\s:]/g, ''), hit = w && l.find(([, o]) => Object.values(o).includes(w));
  return parts(w ? (hit ? note(`✓ "${hit[0].name}" matches.`) : bad('No match. The file differs, or this is another kind of hash.')) : null, l.length === 1 ? l[0][1] : rows(l.flatMap(([f, o]) => Object.entries(o).map(([k, x]) => ({ File: where(f).slice(top), Kind: k, Hash: x })))), l.length > 1 ? code(`${l.map(([f, o]) => `${Object.values(o)[0]}  ${where(f).slice(top)}`).join('\n')}\n`, { all: 'SHA256SUMS.txt', 256: 'SHA256SUMS.txt', 512: 'SHA512SUMS.txt', 1: 'SHA1SUMS.txt', md5: 'MD5SUMS.txt', crc: 'checksums.txt' }[v.k]) : null, old.length ? `Left out, because it is a list itself: ${old.map((f) => f.name).join(', ')}` : null);
}, 'checksum sha256 md5 verify');
// The lines of a checksum list: "hash  name", "hash *name", "SHA256 (name) = hash", or both anywhere in a line of release notes.
export const sumLines = (t) => t.split(/\r?\n/).flatMap((line) => {
  const hash = line.length < 5000 && line.match(/(?<![0-9a-z])[0-9a-f]{64}(?![0-9a-z])/i)?.[0];
  if (!hash) return [];
  const name = line.match(/^\\?[0-9a-f]{64} [ *](.+)$/i)?.[1] ?? line.match(/^SHA256 \((.+)\) = /i)?.[1] ?? line.replace(hash, '').replace(/\bsha-?256\b/i, '').replace(/^[\s|*`:=–-]+|[\s|*`:=–-]+$/g, '');
  return [{ hash: hash.toLowerCase(), name: name.trim().replace(/\\/g, '/').replace(/^\.\//, '') }];
});
T('checksum-check', 'Checksum Check', 'Does a release folder match its SHA256SUMS.txt?', { f: FOLDER, sums: area('Checksum list (optional)', '', { rows: 4, hint: 'Leave this empty if the list is in the folder. Release notes work too: every line with a file name and a SHA-256 counts.' }) }, async (v, ctx) => {
  const typed = v.sums.trim(), dir = (f) => where(f).slice(0, -f.name.length), have = new Map(v.f.map((f) => [where(f), f])), hashes = new Map(), out = [];
  const lists = typed ? [] : v.f.filter((f) => SUMS.test(f.name)), latest = v.f.filter((f) => f.name.toLowerCase() === 'latest.json');
  // A pasted list has no place of its own, so its names start at the top of the folder.
  const tops = new Set(v.f.map((f) => where(f).split('/')[0])), top = tops.size === 1 && v.f.every((f) => where(f).includes('/')) ? `${[...tops][0]}/` : '';
  const want = sumLines(typed).map((x) => ({ ...x, by: 'your list', path: top + x.name }));
  for (const l of lists) want.push(...sumLines(await l.text()).map((x) => { const name = x.name || base(l.name); return { hash: x.hash, name, by: l.name, path: dir(l) + name }; }));
  if (!want.length) fail(typed || lists.length ? 'There is no SHA-256 in the checksum list.' : 'There is no SHA256SUMS.txt in this folder. Paste the list instead.');
  for (const [i, w] of want.entries()) {
    if (ctx.signal.aborted) return null;
    ctx.progress(i / want.length, `Checking ${w.name}`); await tick();
    const f = have.get(w.path);
    if (f && !hashes.has(f)) { const o = await hashFile(f, ['SHA-256'], ctx); if (!o) return null; hashes.set(f, o['SHA-256']); }
    out.push({ Result: !f ? '✗ Missing' : hashes.get(f) === w.hash ? '✓ OK' : '✗ Wrong', File: w.name, 'Listed in': w.by, 'Should be': w.hash, Is: f ? hashes.get(f) : '' });
  }
  // The updater's latest.json has no checksums. It names the installer and repeats the signature from the .sig file beside it.
  for (const l of latest) {
    let j = null; try { j = JSON.parse(await l.text()); } catch { out.push({ Result: '✗ Wrong', File: l.name, 'Listed in': l.name, 'Should be': 'valid JSON', Is: 'not valid' }); }
    for (const p of Object.values(j?.platforms ?? {})) {
      const name = String(p?.url ?? '').split(/[?#]/)[0].split('/').pop(), f = have.get(dir(l) + name), sig = have.get(`${dir(l)}${name}.sig`), same = !sig || (await sig.text()).trim() === String(p.signature ?? '').trim();
      if (name) out.push({ Result: !f ? '✗ Missing' : same ? '– Not checked' : '✗ Wrong', File: name, 'Listed in': l.name, 'Should be': sig ? `signature as in ${sig.name}` : 'in the folder', Is: !f ? '' : !same ? 'another signature' : sig ? 'the same signature text. If it fits the file was not checked.' : 'there' });
    }
  }
  const n = (k) => out.filter((x) => x.Result.endsWith(k)).length, wrong = n('Wrong') + n('Missing'), extra = v.f.filter((f) => !hashes.has(f) && !lists.includes(f));
  return parts(wrong ? bad(`✗ ${num(wrong)} of ${num(out.length)} entries do not match.`) : note('✓ Everything in the list matches.'), { OK: num(n('OK')), Wrong: num(n('Wrong')), Missing: num(n('Missing')), 'Not in the list': num(extra.length) }, rows([...out.sort((a, b) => a.Result.endsWith('OK') - b.Result.endsWith('OK')), ...extra.map((f) => ({ Result: 'Not in the list', File: where(f).slice(top.length), 'Listed in': '–', 'Should be': '', Is: '' }))]));
}, 'sha256sums verify release latest.json', { go: 'Check' });
export const hexDump = (b, from = 0) => { const out = []; for (let i = 0; i < b.length; i += 16) { const r = b.subarray(i, i + 16); out.push(`${(from + i).toString(16).padStart(8, '0')}  ${hex(r).replace(/../g, '$& ').padEnd(48)} ${[...r].map((c) => (c > 31 && c < 127 ? String.fromCharCode(c) : '.')).join('')}`); } return out.join('\n'); };
T('file-inspector', 'File Inspector', 'Type, size, dates, checksums and first bytes', { f: one('Drop any file', '*') }, async (v) => {
  const { f } = v, k = await sniff(f), b = await bytesOf(f).catch(() => fail('This file is too big to read at once.')), c = new Uint32Array(256); for (const x of b) c[x]++;
  const ent = -sum([...c].filter(Boolean).map((n) => (n / b.length) * Math.log2(n / b.length))), more = {};
  try {
    if (['png', 'jpg', 'gif', 'webp', 'bmp', 'avif', 'heic', 'svg', 'ico'].includes(k.ext)) { const i = await loadImage(f); more['Picture size'] = `${i.width} × ${i.height}`; } else if (k.ext === 'pdf') { const d = await openPdf(f); more.Pages = d.numPages; d.loadingTask.destroy(); } else if (['mp4', 'mov', 'mkv', 'mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac'].includes(k.ext)) { const m = await videoEl(f); more.Length = clock(m.duration); if (m.videoWidth) more['Picture size'] = `${m.videoWidth} × ${m.videoHeight}`; URL.revokeObjectURL(m.src); } else if (k.text) { const t = deutf8(b); more.Lines = num(t.split('\n').length); more['Line ends'] = /\r\n/.test(t) ? 'Windows (CRLF)' : 'Unix (LF)'; }
  } catch { more.Contents = 'could not be opened'; }
  return parts({ 'Really is': k.name, Name: f.name, 'Name fits': matches(f, k) ? 'yes' : `no, .${k.ext} would fit`, Size: `${size(f.size)} (${num(f.size)} bytes)`, Changed: new Date(f.lastModified).toLocaleString(), ...more, 'Randomness (0 to 8)': `${num(ent, 2)}${ent > 7.9 ? ', packed or encrypted' : ''}`, 'SHA-256': await sha(b, 256), MD5: md5(b) }, code(hexDump(b.subarray(0, 256)), 'first-bytes.txt'));
}, 'properties info');
// Both files as 32-bit numbers, and every one that differs: for memory dumps, saves and tables of numbers.
function words(x, y, v) {
  const short32 = (d, i) => short(d.getFloat32(i, le), 32), whole = (n) => `${n | 0} (${address(n)})`, le = v.order === 'le', base = offset(v.base, 'an address'), MOST = 50_000;
  const span = v.skip.trim() && (v.skip.trim().match(/^(0x[0-9a-f]+|\d+)\s*(?:-|–|\.\.|to|\s)\s*(0x[0-9a-f]+|\d+)$/i) ?? fail('Write the range as two numbers, such as 0x08000000-0x0a000000.')).slice(1).map(Number).sort((p, q) => p - q);
  const [a, b] = [x, y].map((d) => new DataView(d.buffer, d.byteOffset, d.length)), both = Math.min(x.length, y.length), end = both - (both % 4), list = [], inside = (n) => !n || (n >= span[0] && n <= span[1]); let count = 0, left = 0;
  for (let i = 0; i < end; i += 4) {
    const p = a.getUint32(i, le), q = b.getUint32(i, le); if (p === q) continue;
    if (span && inside(p) && inside(q)) { left++; continue; }
    if (count++ < MOST) list.push({ Offset: address(i), ...(v.base.trim() ? { Address: address(base + i) } : {}), Before: whole(p), After: whole(q), 'Float before': short32(a, i), 'Float after': short32(b, i) });
  }
  const rest = range(both - end, (i) => end + i).some((i) => x[i] !== y[i]);
  return parts({ Result: 'The files differ', 'Changed numbers': num(count), ...(span ? { 'Left out, in the range': num(left) } : {}), 'First file': `${size(x.length)} (${num(x.length)} bytes)`, 'Second file': `${size(y.length)} (${num(y.length)} bytes)` },
    x.length === y.length ? null : `Only the first ${num(both)} bytes were compared. After them, one of the files has ended.`, rest ? `The files differ in the last ${both - end === 1 ? 'byte' : `${both - end} bytes`}${x.length === y.length ? '' : ' of these'}, too few for a 32-bit number.` : null, count > MOST ? `The table has the first ${num(MOST)}.` : null, list.length ? rows(list, { limit: 1000 }) : null);
}
const WORDS = { when: (v) => v.by === 'words' };
T('file-compare', 'File Compare', 'Are two files the same, and where do they differ', {
  a: one('First file', '*'), b: one('Second file', '*'), by: pick('Compare', [['bytes', 'Bytes or text'], ['words', '32-bit numbers']]), order: pick('Byte order', ORDER, 'le', WORDS),
  skip: text('Leave out values from – to (optional)', '', { hint: 'Such as 0x08000000-0x0a000000, to hide addresses. A change is left out if both values are in the range, or one is and the other is 0.', ...WORDS }), base: { ...BASE, ...WORDS },
}, async (v) => { const [x, y] = [await bytesOf(v.a), await bytesOf(v.b)], n = Math.min(x.length, y.length); let first = -1, count = Math.abs(x.length - y.length); for (let i = 0; i < n; i++) if (x[i] !== y[i]) { count++; if (first < 0) first = i; } if (first < 0 && x.length !== y.length) first = n; if (first < 0) return note(`✓ The two files are the same, all ${num(n)} bytes.`); if (v.by === 'words') return words(x, y, v); const [kx, ky] = [await sniff(v.a), await sniff(v.b)], read = kx.text && ky.text && x.length + y.length < 4e6, from = Math.max(0, first - (first % 16) - 16), diff = read ? null : changes(x, y), some = (d, o, len) => `${hex(d.subarray(o, o + Math.min(len, 16))).replace(/..(?=.)/g, '$& ')}${len > 16 ? ' …' : ''}`; return parts({ Result: 'The files differ', ...(diff ? { 'Changed places': `${num(diff.list.length)}${diff.whole ? '' : ' or more'}` } : { 'Different bytes': num(count) }), 'First difference at byte': `${num(first)} (0x${first.toString(16)})`, 'First file': `${size(x.length)}, ${kx.name}`, 'Second file': `${size(y.length)}, ${ky.name}` }, read ? await diffView(deutf8(x), deutf8(y)) : parts(diff.whole ? null : `The files differ in so many places that the search stopped at ${address(diff.list.at(-1).a)}.`, rows(diff.list.map((c) => ({ 'In the first file': address(c.a), Length: num(c.an), 'In the second file': address(c.b), 'Length there': num(c.bn), Change: !c.an ? 'put in' : !c.bn ? 'taken out' : 'changed', Before: some(x, c.a, c.an), After: some(y, c.b, c.bn) })), { limit: 1000 }), code(hexDump(x.subarray(from, from + 64), from), 'first.txt'), code(hexDump(y.subarray(from, from + 64), from), 'second.txt'))); }, 'diff binary memory dump 32-bit words float');
T('duplicate-files', 'Duplicate Files', 'Find files with the same contents, whatever they are called', { f: FOLDER }, async (v, ctx) => { const g = new Map(); v.f.filter((f) => f.size).forEach((f) => { if (!g.has(f.size)) g.set(f.size, []); g.get(f.size).push(f); }); const todo = [...g.values()].filter((x) => x.length > 1).flat(), by = new Map(); for (const [i, f] of todo.entries()) { if (ctx.signal.aborted) return null; ctx.progress(i / todo.length, `Reading ${f.name}`); const k = (await hashFile(f, ['SHA-256'], ctx))?.['SHA-256']; if (!k) return null; if (!by.has(k)) by.set(k, []); by.get(k).push(f); } const d = [...by.values()].filter((x) => x.length > 1).sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1)); if (!d.length) return note(`No doubles among ${num(v.f.length)} files.`); return parts({ 'Space the copies take': size(sum(d.map((x) => x[0].size * (x.length - 1)))), 'Files with copies': num(d.length), 'Files looked at': num(v.f.length) }, rows(d.flatMap((x, i) => x.map((f) => ({ Group: i + 1, File: where(f), Size: size(f.size) }))))); }, 'dedupe copies', { go: 'Search' });
const byType = (l) => { const m = new Map(); l.forEach((f) => { const k = ext(f.name) || '(none)', x = m.get(k) ?? [0, 0]; m.set(k, [x[0] + 1, x[1] + f.size]); }); return [...m].sort((a, b) => b[1][1] - a[1][1]); };
T('file-size-analyzer', 'File Size Analyzer', 'What takes up the space in a folder', { f: FOLDER }, (v) => { const total = sum(v.f.map((f) => f.size)), t = byType(v.f), dirs = new Map(); v.f.forEach((f) => { const d = where(f).split('/').slice(0, -1).join('/') || '(top)'; dirs.set(d, (dirs.get(d) ?? 0) + f.size); }); const share = (n) => `${num((n / (total || 1)) * 100, 1)}%`; return parts({ Total: size(total), Files: num(v.f.length), 'Average file': size(Math.round(total / v.f.length)) }, chart({ kind: 'pie', labels: t.slice(0, 9).map((x) => `.${x[0]}`).concat(t.length > 9 ? ['others'] : []), series: [{ values: t.slice(0, 9).map((x) => x[1][1]).concat(t.length > 9 ? [sum(t.slice(9).map((x) => x[1][1]))] : []) }], h: 300 }), 'Biggest files', rows([...v.f].sort((a, b) => b.size - a.size).slice(0, 50).map((f) => ({ File: where(f), Size: size(f.size), Share: share(f.size) }))), 'Biggest folders', rows([...dirs].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([d, n]) => ({ Folder: d, Size: size(n), Share: share(n) })))); }, 'disk space storage');
T('folder-inspector', 'Folder Inspector', 'Count, sort and list everything in a folder', { f: FOLDER }, (v) => { const p = v.f.map(where), root = Object.create(null), dirs = new Set(); p.forEach((x, i) => { let n = root; const l = x.split('/'); l.slice(0, -1).forEach((d, k) => { dirs.add(l.slice(0, k + 1).join('/')); n = n[`${d}/`] ??= Object.create(null); }); n[l.at(-1)] = v.f[i].size; }); const lines = [], walk = (n, pre) => { const e = Object.entries(n).sort(([a, x], [b, y]) => (typeof x === 'number') - (typeof y === 'number') || a.localeCompare(b)); e.forEach(([k, x], i) => { const last = i === e.length - 1; lines.push(`${pre}${last ? '└─ ' : '├─ '}${k}${typeof x === 'number' ? `  (${size(x)})` : ''}`); if (typeof x !== 'number') walk(x, pre + (last ? '   ' : '│  ')); }); }; walk(root, ''); const old = [...v.f].sort((a, b) => a.lastModified - b.lastModified), day = (f) => `${where(f)} (${new Date(f.lastModified).toLocaleDateString()})`; return parts({ Files: num(v.f.length), Folders: num(dirs.size), Size: size(sum(v.f.map((f) => f.size))), 'Empty files': num(v.f.filter((f) => !f.size).length), 'Newest file': day(old.at(-1)), 'Oldest file': day(old[0]), 'Longest path': `${num(p.reduce((a, x) => Math.max(a, x.length), 0))} characters` }, rows(byType(v.f).map(([k, [n, b]]) => ({ Type: k, Files: n, Size: size(b) }))), code(lines.join('\n'), 'folder-tree.txt'), code(`path,bytes,changed\n${v.f.map((f) => `"${where(f).replace(/"/g, '""')}",${f.size},${new Date(f.lastModified).toISOString()}`).join('\n')}`, 'folder.csv')); }, 'tree list directory');
T('batch-rename', 'Batch Rename', 'New names for many files, packed as a ZIP', { f: many('Drop files', '*', { order: true }), pat: text('New name', '{name}-{n}', { def: '{name}', hint: '{name} old name, {n} number, {n3} number as 001, {date} day it was changed, {ext} ending' }), from: numb('First number', 1, { step: 1 }), find: text('Find in the name', ''), to: text('Replace with', ''), kase: pick('Letters', [['', 'As they are'], ['low', 'lowercase'], ['up', 'UPPERCASE']]), sp: check('Spaces to -') }, async (v) => {
  const list = v.f.map((f, i) => { let n = base(f.name); if (v.find) n = n.replaceAll(v.find, v.to); if (v.sp) n = n.replace(/\s+/g, '-'); if (v.kase) n = v.kase === 'low' ? n.toLowerCase() : n.toUpperCase(); const d = new Date(f.lastModified); let r = (v.pat || '{name}').replace(/\{(name|n(\d?)|date|ext)\}/g, (_, k, w) => (k === 'name' ? n : k === 'ext' ? ext(f.name) : k === 'date' ? new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : String(Math.round(v.from) + i).padStart(+w || 1, '0'))).replace(/[\\/:*?"<>|]/g, '_').trim(); if (!r) r = `file-${i + 1}`; return file(f, ext(f.name) && !/\{ext\}/.test(v.pat) ? `${r}.${ext(f.name)}` : r, f.type); });
  const { uniqueNames } = await import('../lib.js'), names = uniqueNames(list.map((x) => x.name));
  return parts(h('div', { class: 'copyrow' }, btn(`Save ${v.f.length} files as ZIP`, async () => save(await zip(list, 'renamed.zip', 0)), { class: 'btn main' })), table(v.f.map((f, i) => ({ Before: f.name, After: names[i] }))), 'Your own files are not touched. The ZIP holds copies with the new names.');
}, 'rename many');
