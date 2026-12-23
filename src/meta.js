// Hidden details in photos: reading them, and taking them out without touching the picture.
import { bytesOf, encode, base, ext, file, loadImage } from './lib.js';

export async function readMeta(f) {
  const { default: exifr } = await import('exifr');
  const buf = await f.arrayBuffer();
  const opts = { tiff: true, ifd0: true, exif: true, gps: true, interop: true, xmp: true, iptc: true, icc: true, jfif: true, ihdr: true, mergeOutput: false, reviveValues: true, sanitize: true };
  // Files with nothing inside make the reader throw "Unknown file format".
  const m = await exifr.parse(buf, opts).catch(() => null) ?? {};
  const gps = await exifr.gps(buf).catch(() => null);
  const show = (v) => (v instanceof Date ? v.toLocaleString() : v instanceof Uint8Array ? `${v.length} bytes` : Array.isArray(v) || (v && typeof v === 'object') ? JSON.stringify(v) : String(v));
  const names = { ifd0: 'Camera and file', exif: 'Photo', gps: 'Place', xmp: 'XMP', iptc: 'IPTC', icc: 'Color profile', jfif: 'JFIF', ihdr: 'PNG', interop: 'Interop' };
  const list = Object.entries(m).filter(([, o]) => o && typeof o === 'object').flatMap(([g, o]) => Object.entries(o).filter(([k, v]) => v !== undefined && v !== null && v !== '' && (!/^(MakerNote|UserComment|thumbnail)$/.test(k) || v.length < 200)).map(([k, v]) => ({ Group: names[g] ?? g.toUpperCase(), Detail: k.replace(/([a-z\d])([A-Z])/g, '$1 $2'), Value: show(v) })));
  return { raw: m, list, gps: gps && Number.isFinite(gps.latitude) ? gps : null, private: list.filter((x) => ['Place', 'Photo', 'Camera and file', 'XMP', 'IPTC'].includes(x.Group) && x.Detail !== 'Orientation').length };
}

const join = (list) => new Blob(list);
// upright leaves out the rotation mark, for places that do not look at it.
export function jpeg(b, upright = false) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), keep = [b.subarray(0, 2)];
  let i = 2, turn = 1, cut = 0;
  while (i + 4 <= b.length) {
    const m = b[i + 1];
    if (b[i] !== 0xff || m === 0xff) { i++; cut++; continue; } // stray bytes, which other programs skip as well
    if (m === 0xda || m === 0xd9) break;
    if (m === 1 || (m >= 0xd0 && m <= 0xd8)) { i += 2; cut += 2; continue; }
    const n = 2 + v.getUint16(i + 2), seg = b.subarray(i, i + n), tag = String.fromCharCode(...seg.subarray(4, 10));
    if (m === 0xe1 && tag.startsWith('Exif')) turn = orientation(seg.subarray(10)) || turn;
    const part = needed(m, seg, tag);
    if (part) keep.push(part);
    cut += n - (part?.length ?? 0); i += n;
  }
  if (turn > 1 && !upright) keep.splice(1, 0, Uint8Array.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0]));
  // Anything after the end mark (motion photos, depth maps, a second picture) goes too.
  // Picture data writes FF as FF 00, so any other FF starts a restart mark, a table with a length, or the end.
  let from = i, end = b.length;
  while (i + 2 <= b.length) {
    const m = b[i + 1];
    if (b[i] !== 0xff || m === 0xff) i++;
    else if (m === 0xd9) { end = i + 2; break; } else if (m === 0 || (m >= 0xd0 && m <= 0xd7)) i += 2;
    else if (i + 4 > b.length) break;
    else {
      const n = 2 + v.getUint16(i + 2), seg = b.subarray(i, i + n);
      if (!needed(m, seg, '')) { keep.push(b.subarray(from, i)); cut += seg.length; from = Math.min(b.length, i + n); }
      i += n;
    }
  }
  keep.push(b.subarray(from, end));
  return { data: join(keep), cut: cut + b.length - end, turn };
}
// What the picture needs of its parts: size, tables, color profile (APP2 ICC) and Adobe's color mark (APP14). Of the JFIF
// part only the start, because a small copy of the picture can follow it, even one from before it was cropped.
function needed(m, seg, tag) {
  if (m >= 0xc0 && m <= 0xdf) return seg;
  if (m === 0xe2 && tag === 'ICC_PR') return seg;
  const size = m === 0xe0 && tag.startsWith('JFIF\0') ? 18 : m === 0xee && tag.startsWith('Adobe') ? 16 : 0;
  if (!size || seg.length < size) return null;
  const head = seg.slice(0, size); head.set([0, size - 2], 2); if (m === 0xe0) head.set([0, 0], 16);
  return head;
}
function orientation(t) {
  if (t.length < 14) return 0;
  const v = new DataView(t.buffer, t.byteOffset, t.byteLength), le = t[0] === 0x49, at = v.getUint32(4, le);
  if (at + 2 > t.length) return 0;
  for (let k = 0, n = v.getUint16(at, le); k < n; k++) { const o = at + 2 + k * 12; if (o + 10 > t.length) return 0; if (v.getUint16(o, le) === 0x112) { const x = v.getUint16(o + 8, le); return x <= 8 ? x : 0; } }
  return 0;
}
// Only parts that change how the picture looks. Programs store all kinds of things in parts of their own, even whole originals.
const PNG = ['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'sBIT', 'bKGD', 'pHYs', 'hIST', 'sPLT', 'acTL', 'fcTL', 'fdAT', 'mDCV', 'cLLI'];
const WEBP = ['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP'];
function png(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), keep = [b.subarray(0, 8)];
  let cut = 0, i = 8;
  while (i + 12 <= b.length) {
    const n = 12 + v.getUint32(i), t = String.fromCharCode(...b.subarray(i + 4, i + 8));
    if (PNG.includes(t)) keep.push(b.subarray(i, i + n)); else cut += n;
    i += n;
    if (t === 'IEND') break;
  }
  return { data: join(keep), cut: cut + Math.max(0, b.length - i) };
}
function webp(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), keep = [], end = Math.min(b.length, 8 + v.getUint32(4, true));
  let cut = b.length - end;
  for (let i = 12; i + 8 <= end;) {
    const n = 8 + v.getUint32(i + 4, true), all = n + (n & 1), t = String.fromCharCode(...b.subarray(i, i + 4)), part = b.slice(i, i + all);
    if (!WEBP.includes(t)) cut += part.length; else { if (t === 'VP8X') part[8] &= ~0x0c; keep.push(part); }
    i += all;
  }
  const head = b.slice(0, 12);
  new DataView(head.buffer).setUint32(4, 4 + keep.reduce((a, x) => a + x.length, 0), true);
  return { data: join([head, ...keep]), cut };
}
// Returns { file, cut, redrawn, turn }. JPEG, PNG and WebP keep every pixel. Other formats are drawn again as PNG.
// turn is the rotation mark of a JPEG, 1 for none.
export async function stripMeta(f) {
  const b = await bytesOf(f), is = (...x) => x.every((c, i) => b[i] === c), name = `${base(f.name)}-clean`;
  const r = is(0xff, 0xd8) ? jpeg(b) : is(0x89, 0x50, 0x4e, 0x47) ? png(b) : is(0x52, 0x49, 0x46, 0x46) && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP' ? webp(b) : null;
  if (r) return { file: file(await r.data.arrayBuffer(), `${name}.${ext(f.name) || 'jpg'}`), cut: r.cut, redrawn: false, turn: r.turn };
  const out = await encode(await loadImage(f), 'png', 100, name);
  return { file: out, cut: 0, redrawn: true };
}
