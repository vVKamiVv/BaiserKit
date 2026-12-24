// xdelta3 patches (VCDIFF, RFC 3284): applying and making them. Every number in a patch is checked before it is used.
import { bytesOf, deutf8, fail, file, size as sizeText, tick, utf8 } from './lib.js';

const DAMAGED = 'The patch is damaged or cut off.', MAX = 2 ** 27; // xdelta3 makes at most 16 MB of the new file at a time
const damaged = () => fail(DAMAGED);

/* ---------- LZMA, as xdelta3 packs its sections ---------- */
// One xz stream runs through all windows of a patch, so what came before has to stay.
function lzma2() {
  let out = new Uint8Array(0), pos = 0, dict = 0, lc = 0, lp = 0, pb = 0, state = 0, rep = [0, 0, 0, 0], P = null, src, ip = 0, range = 0, code = 0;
  const top = () => { if (ip >= src.length) damaged(); return src[ip++]; };
  const fresh = () => { P = new Uint16Array(1846 + (0x300 << (lc + lp))).fill(1024); state = 0; rep = [0, 0, 0, 0]; };
  const bit = (i) => {
    const p = P[i], bound = (range >>> 11) * p; let r;
    if ((code >>> 0) < bound) { range = bound; P[i] = p + ((2048 - p) >> 5); r = 0; } else { range = (range - bound) >>> 0; code = (code - bound) >>> 0; P[i] = p - (p >> 5); r = 1; }
    if (range < 0x1000000) { range = (range << 8) >>> 0; code = ((code << 8) | top()) >>> 0; }
    return r;
  };
  const tree = (at, n) => { let m = 1; for (let i = 0; i < n; i++) m = (m << 1) | bit(at + m); return m - (1 << n); };
  const back = (at, n) => { let m = 1, x = 0; for (let i = 0; i < n; i++) { const b = bit(at + m); m = (m << 1) | b; x |= b << i; } return x; };
  // Where each kind of probability starts: match, rep, rep0, rep1, rep2, rep0long, slot, special, align, len, replen, literals.
  const [MATCH, REP, R0, R1, R2, LONG, SLOT, SPEC, ALIGN, LEN, RLEN, LIT] = [0, 192, 204, 216, 228, 240, 432, 688, 802, 818, 1332, 1846];
  const length = (at, ps) => (!bit(at) ? tree(at + 2 + (ps << 3), 3) : !bit(at + 1) ? 8 + tree(at + 130 + (ps << 3), 3) : 16 + tree(at + 258, 8));
  function chunk(size) {
    const end = pos + size;
    range = 0xffffffff; code = 0; ip++; for (let i = 0; i < 4; i++) code = ((code << 8) | top()) >>> 0;
    while (pos < end) {
      const ps = pos0() & ((1 << pb) - 1);
      if (!bit(MATCH + (state << 4) + ps)) {
        const at = LIT + 0x300 * (((pos0() & ((1 << lp) - 1)) << lc) + ((pos0() ? out[pos - 1] : 0) >> (8 - lc)));
        let m = 1;
        if (state >= 7) { if (rep[0] >= pos) damaged(); let old = out[pos - rep[0] - 1]; do { const o = (old >> 7) & 1, b = bit(at + ((1 + o) << 8) + m); old <<= 1; m = (m << 1) | b; if (o !== b) break; } while (m < 256); }
        while (m < 256) m = (m << 1) | bit(at + m);
        out[pos++] = m; state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
        continue;
      }
      let n;
      if (bit(REP + state)) {
        if (!bit(R0 + state)) {
          if (!bit(LONG + (state << 4) + ps)) { if (rep[0] >= pos) damaged(); state = state < 7 ? 9 : 11; out[pos] = out[pos - rep[0] - 1]; pos++; continue; }
        } else {
          let d;
          if (!bit(R1 + state)) d = rep[1]; else { if (!bit(R2 + state)) d = rep[2]; else { d = rep[3]; rep[3] = rep[2]; } rep[2] = rep[1]; }
          rep[1] = rep[0]; rep[0] = d;
        }
        n = length(RLEN, ps); state = state < 7 ? 8 : 11;
      } else {
        rep[3] = rep[2]; rep[2] = rep[1]; rep[1] = rep[0];
        n = length(LEN, ps); state = state < 7 ? 7 : 10;
        const slot = tree(SLOT + (Math.min(n, 3) << 6), 6);
        if (slot < 4) rep[0] = slot; else {
          const k = (slot >> 1) - 1; let d = (2 | (slot & 1)) << k;
          if (slot < 14) d += back(SPEC + d - slot, k); else {
            let x = 0;
            for (let i = 0; i < k - 4; i++) { range >>>= 1; const b = (code >>> 0) >= range ? 1 : 0; if (b) code = (code - range) >>> 0; x = x * 2 + b; if (range < 0x1000000) { range = (range << 8) >>> 0; code = ((code << 8) | top()) >>> 0; } }
            d = (d >>> 0) + x * 16 + back(ALIGN, 4);
          }
          rep[0] = d;
        }
      }
      n += 2;
      if (rep[0] >= pos || pos + n > end) damaged();
      for (let s = pos - rep[0] - 1; n; n--) out[pos++] = out[s++];
    }
  }
  let began = 0; const pos0 = () => pos - began;
  return (raw, size) => {
    src = raw; ip = 0;
    if ([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0].every((x, i) => raw[i] === x)) {
      const n = (raw[12] + 1) * 4; let i = 14, k = (raw[13] & 0x40 ? 1 : 0) + (raw[13] & 0x80 ? 1 : 0);
      for (; k; k--) while (raw[i++] & 128);
      // A byte of 30 is a memory of 128 MB, and xdelta3 uses 64 MB at most.
      if (!raw[12] || raw[13] & 3 || raw[i] !== 0x21 || raw[i + 1] !== 1 || raw[i + 2] > 30) fail('The patch is packed in a way that this tool cannot read.');
      dict = (2 | (raw[i + 2] & 1)) * 2 ** ((raw[i + 2] >> 1) + 11);
      ip = 12 + n; P = null;
    } else if (!dict) damaged();
    // Only as much of the past stays as the packer may look back.
    const left = Math.min(pos, dict), next = new Uint8Array(left + size); next.set(out.subarray(pos - left, pos)); began += left - pos; out = next; pos = left;
    while (pos < out.length) {
      const c = top(); if (!c) damaged();
      if (c === 1) { began = pos; P = null; } else if (c >= 0xe0) began = pos;
      if (c < 3) { const n = ((top() << 8) | top()) + 1; if (ip + n > raw.length || pos + n > out.length) damaged(); out.set(raw.subarray(ip, ip + n), pos); ip += n; pos += n; continue; }
      if (c < 128) damaged();
      const n = (((c & 31) << 16) | (top() << 8) | top()) + 1, packed = ((top() << 8) | top()) + 1;
      if (c >= 0xc0) { let x = top(); if (x > 224) damaged(); lc = x % 9; x = (x - lc) / 9; lp = x % 5; pb = (x - lp) / 5; }
      if (c >= 0xa0) fresh(); else if (!P) damaged();
      const end = ip + packed; if (end > raw.length || pos + n > out.length) damaged();
      chunk(n); if (ip !== end) damaged();
    }
    return out.subarray(left);
  };
}

/* ---------- what both ways share ---------- */
const MAGIC = [0xd6, 0xc3, 0xc4, 0], TYPE = new Uint8Array(512), SIZE = new Uint8Array(512), MODE = new Uint8Array(512), [ADD, RUN, COPY, AGAIN] = [1, 2, 3, 4]; // AGAIN: a copy from the new file itself
{ // The usual code table (RFC 3284, 5.6). Each code stands for up to two steps.
  let i = 0; const put = (...l) => { l.forEach(([t, s = 0, m = 0], k) => { TYPE[i * 2 + k] = t; SIZE[i * 2 + k] = s; MODE[i * 2 + k] = m; }); i++; };
  put([RUN]); for (let s = 0; s < 18; s++) put([ADD, s]);
  for (let m = 0; m < 9; m++) { put([COPY, 0, m]); for (let s = 4; s < 19; s++) put([COPY, s, m]); }
  for (let m = 0; m < 9; m++) for (let a = 1; a < 5; a++) for (let s = 4; s < (m < 6 ? 7 : 5); s++) put([ADD, a], [COPY, s, m]);
  for (let m = 0; m < 9; m++) put([COPY, 4, m], [ADD, 1]);
}
const adler = (b) => { let x = 1, y = 0; for (let i = 0; i < b.length;) { for (const n = Math.min(b.length, i + 5552); i < n; i++) { x += b[i]; y += x; } x %= 65521; y %= 65521; } return y * 65536 + x; };
// Remembers the last addresses, so that a copy near one of them needs few bytes.
const cache = () => { const near = [0, 0, 0, 0], same = new Float64Array(768); let k = 0; return { near, same, add(a) { near[k] = a; k = (k + 1) & 3; same[a % 768] = a; } }; };
function reader(b) {
  let i = 0;
  const r = { get done() { return i >= b.length; }, byte: () => (i < b.length ? b[i++] : damaged()), take: (n) => { if (n > b.length - i) damaged(); i += n; return b.subarray(i - n, i); }, int() { let x = 0, c; do { c = r.byte(); x = x * 128 + (c & 127); if (x > Number.MAX_SAFE_INTEGER) damaged(); } while (c & 128); return x; }, get at() { return i; } };
  return r;
}

/* ---------- applying ---------- */
const leaf = (s) => s.split(/[\\/]/).pop().replace(/[<>:"|?*\u0000-\u001f]/g, '_');
// The start of a patch: { comp, to, from, at }. xdelta3 writes the names of both files into it.
export async function patchInfo(f) {
  const r = reader(new Uint8Array(await f.slice(0, 70000).arrayBuffer()));
  if (f.size < 5 || r.take(3).some((x, i) => x !== MAGIC[i])) fail(`"${f.name}" is not an xdelta patch.`);
  if (r.byte() !== 0) fail('This is an older kind of VCDIFF patch, which this tool cannot read.');
  const h = r.byte(); if (h > 7) damaged();
  if (h & 2) fail('This patch brings its own code table, which this tool cannot read.');
  const comp = h & 1 ? r.byte() : 0, app = h & 4 ? deutf8(r.take(r.int())).split('/') : [], four = app.length > 3;
  if (comp && comp !== 2) fail(`This patch is packed with ${{ 1: 'DJW', 16: 'FGK' }[comp] ?? 'an unknown packer'}, which this tool cannot read. Ask for one made with "xdelta3 -S lzma" or "-S none".`);
  // "new//old/", or with the names of the packers that both files went through: "new/gzip/old/gzip".
  return { comp, to: app.length > 1 ? leaf(app.slice(0, four ? -3 : -1).join('/')) : '', from: four ? leaf(app.at(-2)) : '', at: r.at };
}
export async function applyPatch(source, patch, ctx) {
  const { comp, at, to } = await patchInfo(patch), unpack = [lzma2(), lzma2(), lzma2()], parts = [];
  const most = 2 ** 31 + 4 * source.size; let i = at, sure = true, made = 0;
  while (i < patch.size) {
    if (ctx.signal.aborted) return null;
    ctx.progress(i / patch.size, 'Applying the patch'); await tick();
    const head = reader(new Uint8Array(await patch.slice(i, i + 64).arrayBuffer())), ind = head.byte();
    if (ind > 7 || (ind & 3) === 3) damaged();
    const [len, from] = ind & 3 ? [head.int(), head.int()] : [0, 0], size = head.int(), base = ind & 2 ? new Blob(parts) : source;
    if (len > 2 ** 30 || size > 2 * MAX) damaged();
    if (from + len > base.size) fail(ind & 2 ? DAMAGED : `This patch was made for another file. "${source.name}" is too short for it.`);
    const seg = new Uint8Array(await base.slice(from, from + len).arrayBuffer()), r = reader(new Uint8Array(await patch.slice(i + head.at, i + head.at + size).arrayBuffer()));
    i += head.at + size; if (i > patch.size) damaged();
    const want = r.int(), packed = r.byte(); if (want > MAX || packed > 7 || (packed && !comp)) damaged();
    if ((made += want) > most) fail(`This patch would make a file of more than ${sizeText(most)}, so it is probably damaged.`);
    const long = [r.int(), r.int(), r.int()], sum = ind & 4 ? r.take(4).reduce((x, b) => x * 256 + b, 0) : null;
    // Each step makes at least one byte and needs at most two bytes of code, address or data.
    const [data, inst, addr] = long.map((n, k) => { const b = r.take(n); if (!(packed & (1 << k))) return reader(b); const s = reader(b), plain = s.int(); if (plain > want * 2 + 64) damaged(); return reader(unpack[k](b.subarray(s.at), plain)); });
    if (!r.done) damaged();
    const t = new Uint8Array(want), C = cache(); let p = 0;
    while (!inst.done) {
      const c = inst.byte() * 2;
      for (let k = c; k < c + 2 && TYPE[k]; k++) {
        const n = SIZE[k] || inst.int(); if (n > want - p) damaged();
        if (TYPE[k] === ADD) t.set(data.take(n), p); else if (TYPE[k] === RUN) t.fill(data.byte(), p, p + n); else {
          const m = MODE[k], here = len + p, a = m > 5 ? C.same[(m - 6) * 256 + addr.byte()] : m > 1 ? C.near[m - 2] + addr.int() : m ? here - addr.int() : addr.int();
          if (a < 0 || a >= here) damaged();
          C.add(a);
          if (n > 32 && a + n <= len) t.set(seg.subarray(a, a + n), p); else for (let j = 0; j < n; j++) t[p + j] = a + j < len ? seg[a + j] : t[a + j - len];
        }
        p += n;
      }
    }
    if (p !== want || !data.done || !addr.done) damaged();
    if (sum === null) sure = false; else if (sum !== adler(t)) fail(`This patch was made for another file than "${source.name}". The check sum of the result is wrong.`);
    parts.push(new Blob([t]));
  }
  if (!parts.length) damaged();
  return Object.assign(file(parts, to || source.name), { sure });
}

/* ---------- making ---------- */
const WINDOW = 2 ** 23, REACH = 2 ** 26; // xdelta3's own sizes, so that every program can read the result
function writer() {
  let b = new Uint8Array(1024), n = 0;
  const room = (k) => { if (n + k > b.length) { const x = new Uint8Array(Math.max(b.length * 2, n + k)); x.set(b); b = x; } };
  const w = { byte(x) { room(1); b[n++] = x; }, last(x) { b[n - 1] = x; }, bytes(x) { room(x.length); b.set(x, n); n += x.length; }, int(x) { const l = [x % 128]; while ((x = Math.floor(x / 128))) l.unshift((x % 128) | 128); w.bytes(l); }, done: () => b.subarray(0, n) };
  return w;
}
const width = (x) => { let n = 1; while ((x = Math.floor(x / 128))) n++; return n; };
export async function makePatch(old, made, ctx) {
  const read = (f) => bytesOf(f).catch(() => fail(`"${f.name}" is too big to read at once.`)); // shortcut: both files are read whole, so about 2 GB is the limit
  const a = await read(old), b = await read(made), B = a.length < 2 ** 22 ? 8 : a.length < 2 ** 26 ? 16 : 32, shift = 32 - Math.max(10, Math.ceil(Math.log2(a.length / B + 1))), M = 0x2c9277b5;
  const slots = new Int32Array(2 ** (32 - shift)), slot = (x) => Math.imul(x ^ (x >>> 15), 0x9e3779b1) >>> shift;
  let out = 1; for (let i = 0; i < B; i++) out = Math.imul(out, M);
  // Where each block of the old file is. The first of several equal ones wins.
  for (let i = 0; i + B <= a.length; i += B) {
    if (i % 2 ** 23 === 0) { if (ctx.signal.aborted) return null; ctx.progress((0.3 * i) / a.length, 'Reading the old file'); await tick(); }
    let x = 0; for (let k = 0; k < B; k++) x = (Math.imul(x, M) + a[i + k]) | 0;
    const s = slot(x); if (!slots[s]) slots[s] = i / B + 1;
  }
  // Where in the new file each four bytes were last. What is new often comes more than once.
  const seen = new Int32Array(2 ** 18), key = (k) => Math.imul(b[k] | (b[k + 1] << 8) | (b[k + 2] << 16) | (b[k + 3] << 24), 0x9e3779b1) >>> 14;
  const parts = [], head = writer(); head.bytes(MAGIC); head.byte(4); const names = utf8(`${leaf(made.name)}//${leaf(old.name)}/`); head.int(names.length); head.bytes(names); parts.push(head.done());
  let last = 0; // how far the old place is ahead of the new one, from the last copy
  for (let from = 0, to; from < b.length || !from; from = to) {
    if (ctx.signal.aborted) return null;
    ctx.progress(0.3 + (0.7 * from) / b.length, 'Comparing'); await tick();
    to = Math.min(b.length, from + WINDOW); const steps = []; let lo = Infinity, hi = 0, start = from, i = from, x = 0, ready = false;
    const add = (z) => { // what is new, with long rows of the same byte taken out
      let s = start;
      for (let k = start; k < z;) { let e = k + 1; while (e < z && b[e] === b[k]) e++; if (e - k > 15) { if (k > s) steps.push([ADD, s, k - s]); steps.push([RUN, b[k], e - k]); s = e; } k = e; }
      if (z > s) steps.push([ADD, s, z - s]);
    };
    const learn = (z) => { for (z = Math.min(z, to - 3); i < z; i++) seen[key(i)] = i + 1; };
    const same = (p, n) => { if (p < 0 || p + n > a.length || i + n > to) return false; for (let k = 0; k < n; k++) if (a[p + k] !== b[i + k]) return false; return true; };
    // Copies from place p of the old file, as much as fits. A long piece from too far away starts a new part of the patch.
    const copy = (p, n) => {
      if (Math.max(hi, p + n) - Math.min(lo, p) > REACH) { if (i - from > 65536 && same(p, 256)) to = i; return i === to; }
      let s = i; while (s > start && p > 0 && p > hi - REACH && b[s - 1] === a[p - 1]) { s--; p--; }
      let e = i + n; const end = Math.min(to, s - p + Math.min(a.length, Math.min(lo, p) + REACH)); while (e < end && b[e] === a[e - s + p]) e++;
      add(s); steps.push([COPY, p, e - s]); lo = Math.min(lo, p); hi = Math.max(hi, p + e - s); last = p - s; learn(e); start = i = e; ready = false; return true;
    };
    while (i < to) {
      let q = -1, n = 0;
      if (i + 4 <= to) { const k = key(i); q = seen[k] - 1; seen[k] = i + 1; if (q >= from && q < i) while (i + n < to && b[q + n] === b[i + n]) n++; }
      if (n < 4 || n - width(i - q) - (n > 18 ? 1 : 0) < 3) n = 0; // it has to save more than it costs
      const longer = (p) => !n || (p + n <= a.length && same(p, n));
      if (b[i] === a[i + last] && same(i + last, 4) && longer(i + last) && copy(i + last, 4)) continue;
      if (i + B > to && !n) { i++; continue; }
      if (!ready) { x = 0; for (let k = 0; k < B; k++) x = (Math.imul(x, M) + b[i + k]) | 0; ready = true; }
      const s = slots[slot(x)];
      if (s && same((s - 1) * B, B) && longer((s - 1) * B) && copy((s - 1) * B, B)) continue;
      if (n) { let s = i; while (s > start && q > from && b[s - 1] === b[q - 1]) { s--; q--; n++; } add(s); steps.push([AGAIN, q - from, n]); learn(s + n); start = i = s + n; ready = false; continue; }
      x = (Math.imul(x, M) + b[i + B] - Math.imul(b[i], out)) | 0; i++;
    }
    add(to);
    const seg = lo < hi ? hi - lo : 0, C = cache(), data = writer(), inst = writer(), addr = writer(); let here = seg, few = 0;
    for (const [t, p, n] of steps) {
      if (t === ADD) { few = n < 5 ? n : 0; inst.byte(n < 18 ? n + 1 : 1); if (n > 17) inst.int(n); data.bytes(b.subarray(p, p + n)); } else if (t === RUN) { few = 0; inst.byte(0); inst.int(n); data.byte(p); } else {
        const at = t === AGAIN ? seg + p : p - lo; let m = 0, v = at;
        if (width(here - at) < width(v)) { m = 1; v = here - at; }
        C.near.forEach((y, k) => { if (at >= y && width(at - y) < width(v)) { m = k + 2; v = at - y; } });
        const k = at % 768; if (C.same[k] === at && width(v) > 1) { m = 6 + (k >> 8); v = k & 255; }
        // Up to four new bytes and a short copy after them share one code.
        if (few && n < (m < 6 ? 7 : 5)) inst.last(m < 6 ? 159 + 12 * m + 3 * few + n - 3 : 234 + 4 * (m - 6) + few); else { inst.byte(19 + 16 * m + (n < 19 ? n - 3 : 0)); if (n > 18) inst.int(n); }
        few = 0;
        if (m > 5) addr.byte(v); else addr.int(v); C.add(at);
      }
      here += n;
    }
    const D = [data.done(), inst.done(), addr.done()], body = writer(); body.int(to - from); body.byte(0); D.forEach((d) => body.int(d.length));
    const sum = adler(b.subarray(from, to)); body.bytes([sum / 2 ** 24, (sum >>> 16) & 255, (sum >>> 8) & 255, sum & 255]);
    const w = writer(); w.byte(seg ? 5 : 4); if (seg) { w.int(seg); w.int(lo); } w.int(body.done().length + D.reduce((s, d) => s + d.length, 0));
    parts.push(w.done(), body.done(), ...D);
    if (!b.length) break;
  }
  return file(parts, `${made.name.replace(/\.[^.]+$/, '') || 'changes'}.xdelta`);
}
