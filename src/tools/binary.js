// Binary workbench: searching, reading and cutting raw bytes. Imported by app.js.
import { area, check, code, group, many, note, numb, one, parts, pick, rows, text } from '../registry.js';
import { bytesOf, fail, file, hex, num, range, size } from '../lib.js';
import { at, BASE, decode, encode, ENCODINGS, hexPattern, offset, pieces, place, readText, seek } from '../bytes.js';
import { crc32, md5, sha } from '../hash.js';
import { unparse } from '../csv.js';
import { applyPatch, makePatch, patchInfo } from '../vcdiff.js';

const { tool } = group('files');
const T = (id, name, desc, fields, run, tags, o = {}) => tool(id, name, desc, fields, run, { tags, ...o });
const ONE = one('Drop a file', '*', { hint: 'Any size. The app reads only the part it needs.' });
const ORDER = [['le', 'Little-endian (PC, PSP, 3DS)'], ['be', 'Big-endian (PS3, Wii, network)']];

const where = (f) => f.path || f.webkitRelativePath || f.name;
const print = (b) => Array.from(b, (c) => (c > 31 && c < 127 ? String.fromCharCode(c) : '.')).join('');
const spaced = (b) => hex(b).replace(/..(?=.)/g, '$& ');
const WHOLE = /^-?(?:0x[0-9a-f]+|\d+)$/i, big = (t) => (t[0] === '-' ? -BigInt(t.slice(1)) : BigInt(t));
const fits = (n, bits) => n >= -(1n << BigInt(bits - 1)) && n < 1n << BigInt(bits);
const lowFirst = (n, bytes) => range(bytes, (i) => Number((BigInt.asUintN(bytes * 8, n) >> BigInt(8 * i)) & 255n));
const floatBytes = (n, bytes) => { const d = new DataView(new ArrayBuffer(bytes)); d[`setFloat${bytes * 8}`](0, n, true); return [...new Uint8Array(d.buffer)]; };
// A float as its shortest text that still means the same bits.
const short = (n, bits) => {
  if (!Number.isFinite(n) || bits === 64) return String(n);
  const d = new DataView(new ArrayBuffer(2)), same = (x) => (bits === 32 ? Math.fround(x) === n : (d.setFloat16(0, x), d.getFloat16(0) === n));
  for (let p = 1; p < 10; p++) if (same(+n.toPrecision(p))) return String(+n.toPrecision(p));
  return String(n);
};

/* ---------- search ---------- */
function numbers(q, width, order, near) {
  const t = q.replace(/[\s_]/g, ''), out = [], whole = WHOLE.test(t);
  if (!whole && !/^-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(t)) fail(`"${q}" is not a number. Write 1234, 0x4d2 or 1.5.`);
  const add = (le, label, value) => { for (const [o, name] of ORDER) if (order === 'both' || order === o) out.push({ bytes: o === 'le' ? le : [...le].reverse(), be: o === 'be', label: le.length > 1 ? `${label}, ${name.split(' (')[0].toLowerCase()}` : label, value }); };
  if (whole && width !== 'f') { for (const bits of width === 'auto' ? [64, 32, 16] : [+width]) if (fits(big(t), bits)) add(lowFirst(big(t), bits / 8), `${bits}-bit`); }
  else if (width === 'auto' || width === 'f') for (const bits of [64, 32]) add(floatBytes(Number(t), bits / 8), bits === 32 ? 'float' : 'double', near > 0 ? Number(t) : undefined);
  if (!out.length) fail(whole ? `${t} does not fit into ${width === 'auto' ? 64 : width} bits.` : 'A number with a decimal point is stored as a float. Choose that as the number size.');
  // 0x0101 reads the same both ways, so it is searched once.
  return out.filter((p, i) => p.value !== undefined || out.findIndex((x) => hex(x.bytes) === hex(p.bytes)) === i);
}
function spellings(q, enc) {
  const out = new Map();
  for (const [e, name] of ENCODINGS) {
    if (enc !== 'all' && enc !== e) continue;
    const { bytes, lost } = encode(q, e), k = hex(bytes), ascii = !e.startsWith('utf-16') && bytes.every((x) => x < 128);
    if (!lost.size) out.set(k, { bytes: [...bytes], label: ascii ? 'plain ASCII' : out.has(k) ? `${out.get(k).label}, ${name}` : name });
  }
  if (!out.size) fail('This text can\'t be written in that encoding.');
  return [...out.values()];
}
T('byte-search', 'Byte Search', 'Find a number, text or hex pattern in files of any size', {
  f: many('Drop files or a folder', '*', { hint: 'Big files are fine: they are read in pieces.' }), kind: pick('Look for', [['num', 'A number'], ['text', 'Text'], ['hex', 'Hex bytes']]), q: text('What', '', { hint: '1234, 0x4d2 or 1.5 as a number. As hex, ?? stands for any byte: 89 50 ?? 47.' }),
  width: pick('Number size', [['auto', '16, 32 or 64 bits'], ['8', '8 bits'], ['16', '16 bits'], ['32', '32 bits'], ['64', '64 bits'], ['f', 'Decimal (float, double)']], 'auto', { when: (v) => v.kind === 'num' }), order: pick('Byte order', [['both', 'Both'], ...ORDER], 'both', { when: (v) => v.kind === 'num' }),
  near: numb('Decimals within ±', 0, { min: 0, when: (v) => v.kind === 'num' && v.width === 'f' }), enc: pick('Text stored as', [['all', 'Any of these'], ...ENCODINGS], 'all', { when: (v) => v.kind === 'text' }),
  step: pick('Only at offsets divisible by', [['1', '1 (anywhere)'], '2', '4', '8', '16', '2048']), base: BASE, max: numb('Stop after', 1000, { min: 1 }),
}, async (v, ctx) => {
  if (!v.q.trim()) return note('Type what to look for.');
  const pats = v.kind === 'num' ? numbers(v.q.trim(), v.width, v.order, v.near) : v.kind === 'text' ? spellings(v.q, v.enc) : [{ bytes: hexPattern(v.q), label: 'hex' }];
  const base = offset(v.base, 'an address'), max = Math.max(1, v.max || 1), step = +v.step, list = [], over = Math.max(16, ...pats.map((p) => p.bytes.length));
  for (const f of v.f) {
    const seen = new Set();
    await pieces(f, ctx, (b, from, own) => {
      const hits = [], d = new DataView(b.buffer), read = (p, i) => (p.bytes.length === 4 ? d.getFloat32(i, !p.be) : d.getFloat64(i, !p.be));
      for (const p of pats) {
        let n = 0; const hit = (i) => { if ((from + i) % step === 0) { hits.push({ i, p }); n++; } return n <= max; };
        if (p.value === undefined) seek(b, own, p.bytes, hit);
        else for (let i = (step - (from % step)) % step; i < own && i + p.bytes.length <= b.length; i += step) if (Math.abs(read(p, i) - p.value) <= v.near && !hit(i)) break;
      }
      for (const { i, p } of hits.sort((x, y) => x.i - y.i || y.p.bytes.length - x.p.bytes.length)) {
        if (list.length > max) return false;
        if (v.kind === 'num') { // A 32-bit 5 also holds a 16-bit 5. Only the widest one is worth a line.
          const k = p.be ? `b${from + i + p.bytes.length}` : `l${from + i}`;
          if (seen.has(k)) continue;
          seen.add(k);
        }
        const near = b.subarray(i, i + 16);
        list.push({ ...(v.f.length > 1 ? { File: where(f) } : {}), Offset: at(from + i), ...(v.base.trim() ? { Address: at(base + from + i) } : {}), 'In decimal': String(from + i), 'Found as': p.value === undefined ? p.label : `${p.label}, ${short(read(p, i), p.bytes.length * 8)}`, Bytes: spaced(near), Text: print(near) });
      }
      return list.length <= max;
    }, { over });
    if (ctx.signal.aborted) return null;
    if (list.length > max) break;
  }
  const inside = v.f.length === 1 ? v.f[0].name : `${num(v.f.length)} files`, more = list.length > max;
  if (more) list.length = max;
  return list.length ? parts(more ? `The first ${num(max)} places. There are more.` : `${num(list.length)} ${list.length === 1 ? 'place' : 'places'} in ${inside}.`, rows(list, { limit: 1000, name: 'places' })) : note(`Not found in ${inside}.`);
}, 'hex grep find address pointer value pattern', { go: 'Search' });

/* ---------- a table of records ---------- */
const TEXTS = { ascii: 'windows-1252', utf8: 'utf-8', sjis: 'shift_jis', eucjp: 'euc-jp' };
const COLUMN = /^(.+?)\s+(?:([usx])(8|16|32|64)|f(16|32|64)|(hex|ascii|utf8|sjis|eucjp|utf16)\[(\d+)\])(?:\s+(le|be))?(?:\s+@?(0x[0-9a-f]+|\d+))?$/i;
function columns(s, order) {
  let end = 0; const names = new Set();
  return s.split('\n').map((l) => l.replace(/(#|\/\/).*/, '').trim()).filter(Boolean).map((l) => {
    const m = l.match(COLUMN) ?? fail(`"${l}" is not a column. Write a name and a type, such as "size u32" or "name sjis[24]".`);
    const kind = (m[2] ?? m[5] ?? 'f').toLowerCase(), le = (m[7]?.toLowerCase() ?? order) === 'le', bits = +(m[3] ?? m[4] ?? 0), len = bits / 8 || +m[6] || fail(`"${l}" has no length.`), from = m[8] ? Number(m[8]) : end;
    const name = /^\d+$/.test(m[1]) ? `${m[1]}:` : m[1]; // a bare number as a key would move to the front of the table
    if (names.has(name)) fail(`Two columns are called "${m[1]}".`);
    names.add(name); end = from + len;
    const enc = kind === 'utf16' ? (le ? 'utf-16le' : 'utf-16be') : TEXTS[kind], wide = kind === 'utf16' ? 2 : 1;
    const get = (b, d, o) => {
      if (kind === 'f') return d[`getFloat${bits}`](o, le);
      if (bits) return d[`get${bits === 64 ? 'Big' : ''}${kind === 's' ? 'Int' : 'Uint'}${bits}`](o, le);
      const raw = b.subarray(o, o + len); if (kind === 'hex') return spaced(raw);
      let n = 0; while (n + wide <= len && raw.subarray(n, n + wide).some(Boolean)) n += wide;
      return decode(raw.subarray(0, n), enc) ?? `? ${spaced(raw)}`;
    };
    const show = (x) => (kind === 'x' ? `0x${x.toString(16).padStart(bits / 4, '0')}` : kind === 'f' ? short(x, bits) : String(x));
    return { name, from, end, get, show, isText: !bits };
  });
}
T('binary-table', 'Binary Table', 'Read an archive index or any list of records as a table', {
  f: ONE, start: text('First row at', '0', { hint: 'As 4096 or 0x1000.' }), n: numb('Rows (0 = to the end)', 100, { min: 0 }), size: numb('Bytes per row (0 = what the columns need)', 0, { min: 0 }), order: pick('Byte order', ORDER),
  cols: area('Columns', '', { rows: 6, def: 'a u32\nb u32\nc u32\nd u32', hint: 'One per line: a name, a type and, if it does not follow the last one, where it is in the row. "offset x32", "speed f32 be", "name sjis[24] 0x10". Types: u, s and x (hex) with 8, 16, 32 or 64, f16, f32, f64, and hex, ascii, utf8, sjis, eucjp, utf16 with a length in bytes.' }),
  q: text('Only rows that hold (optional)', '', { hint: 'A number, or part of a text. Set the rows to 0 to look through the whole file.' }), base: BASE,
}, async (v) => {
  const cols = columns(v.cols, v.order), base = offset(v.base, 'an address'), start = place(v.start, base);
  if (!cols.length) fail('Add at least one column.');
  const need = Math.max(...cols.map((c) => c.end)), row = Math.floor(v.size) || need;
  if (row < need) fail(`The columns need ${num(need)} bytes, but a row has only ${num(row)}.`);
  const MAX = Math.min(200_000, Math.max(1, Math.floor(2 ** 28 / row))), there = Math.max(0, Math.floor((v.f.size - start - need) / row) + 1), want = v.n ? Math.min(Math.floor(v.n), there) : there, n = Math.min(want, MAX);
  if (!n) fail(`There is no full row at ${at(start)}. The file has ${num(v.f.size)} bytes.`);
  const b = await bytesOf(v.f.slice(start, start + n * row)), d = new DataView(b.buffer), q = v.q.trim(), wanted = WHOLE.test(q) ? big(q) : q && Number.isFinite(+q) ? +q : null, list = [];
  const holds = (x, c) => (c.isText ? x.includes(q) : wanted !== null && (x == wanted || (typeof wanted === 'number' && x === Math.fround(wanted)))); // == because 5n and 5 are the same number here
  for (let i = 0; i < n; i++) {
    const raw = cols.map((c) => c.get(b, d, i * row + c.from));
    if (!q || raw.some((x, k) => holds(x, cols[k]))) list.push({ '#': String(i), [v.base.trim() ? 'Address' : 'Offset']: at(base + start + i * row), ...Object.fromEntries(cols.map((c, k) => [c.name, c.show(raw[k])])) });
  }
  const facts = { Rows: `${num(list.length)}${q ? ` of ${num(n)}` : ''}`, 'Bytes per row': num(row), 'Ends at': at(base + start + n * row) };
  if (!list.length) return parts(facts, 'No row holds that.');
  const keys = Object.keys(list[0]);
  return parts(want > MAX ? `Only ${num(MAX)} rows are read at once. Change where the first row is to see the others.` : null, facts, rows(list, { limit: 1000 }), file(await unparse([keys, ...list.map((r) => keys.map((k) => r[k]))]), `${v.f.name}.csv`));
}, 'struct record index archive hex template csv');

/* ---------- one number, every way ---------- */
T('number-bits', 'Number Bits', 'One value as integer, float, fixed point and swapped bytes', {
  x: text('Value', '0x3f800000', { hint: '0x3f800000 counts as raw bits. 1.5 and 1234 are numbers, and you also get the bits they are stored as.' }), w: pick('Bits', [['auto', 'As many as it needs'], '8', '16', '32', '64']), q: numb('Fixed point: bits after the point', 16, { min: 0, max: 63 }),
}, (v) => {
  const t = v.x.replace(/[\s_]/g, ''), whole = WHOLE.test(t), raw = /^0x/i.test(t), f = Number(whole ? big(t) : t), frac = Math.min(63, Math.max(0, Math.floor(v.q) || 0));
  if (!whole && (!t || !Number.isFinite(f))) fail(`"${v.x}" is not a number. Write 0x3f800000, 1234 or 1.5.`);
  const bits = v.w !== 'auto' ? +v.w : raw ? [8, 16, 32, 64].find((b) => (t.length - 2) * 4 <= b) : !whole ? 32 : [32, 64].find((b) => fits(big(t), b));
  if (!bits || (whole && !fits(big(t), bits))) fail(`${v.x} does not fit into ${bits ?? 64} bits.`);
  if (!whole && bits === 8) fail('There are no 8-bit floats. Choose 16 bits or more.');
  const le = whole ? lowFirst(big(t), bits / 8) : floatBytes(f, bits / 8), halves = range(Math.floor(bits / 16)).reverse();
  const read = (order) => {
    const d = new DataView(Uint8Array.from(order).buffer), u = order.reduceRight((a, x) => (a << 8n) | BigInt(x), 0n), s = BigInt.asIntN(bits, u);
    return {
      Hex: `0x${u.toString(16).padStart(bits / 4, '0')}`, Unsigned: String(u), Signed: String(s),
      ...(bits > 8 ? { [{ 16: 'Half float', 32: 'Float', 64: 'Double' }[bits]]: short(d[`getFloat${bits}`](0, true), bits) } : {}),
      [`Fixed point, ${frac} bits after the point`]: String(Number(s) / 2 ** frac),
      ...(bits > 16 ? { '16-bit parts': halves.map((i) => d.getUint16(i * 2, true)).join(', '), 'Half float parts': halves.map((i) => short(d.getFloat16(i * 2, true), 16)).join(', ') } : {}),
      ...(bits > 8 ? { Bytes: [...order].reverse().join(', ') } : {}), Binary: u.toString(2).padStart(bits, '0').replace(/.{4}(?=.)/g, '$& '),
    };
  };
  const ways = [['As it is', le]];
  if (bits > 8) ways.push(['Bytes swapped', [...le].reverse()]);
  if (bits > 16) ways.push(['16-bit halves swapped', halves.flatMap((i) => [le[i * 2], le[i * 2 + 1]])]);
  const all = ways.map(([k, o]) => [k, read(o)]), store = (b) => `0x${hex([...b].reverse())}`, fixed = Math.round(f * 2 ** frac);
  return parts(rows(Object.keys(all[0][1]).map((k) => ({ 'Read as': k, ...Object.fromEntries(all.map(([w, r]) => [w, r[k]])) })), { wrap: true }), raw ? null : { [`${t} as a half float`]: store(floatBytes(f, 2)), [`${t} as a float`]: store(floatBytes(f, 4)), [`${t} as a double`]: store(floatBytes(f, 8)), ...Object.fromEntries([16, 32].filter((b) => Number.isFinite(fixed) && fits(BigInt(fixed), b)).map((b) => [`${t} as ${b}-bit fixed point`, store(lowFirst(BigInt(fixed), b / 8))])) });
}, 'float hex ieee754 endian swap fixed point half');

T('bit-fields', 'Bit Fields', 'Split a register or flags value into named fields', {
  x: area('Values', '0x00012c85\n0x00012c05', { rows: 3, hint: 'One per line, with up to 128 bits. Two or more are shown side by side.' }), f: area('Fields', 'enable 0\nmode 1 3\nsize 15:8\ncount 16 8', { rows: 7, hint: 'A name with one bit, with the first bit and how many, or with last:first.' }), top: check('Bit 0 is the highest bit'),
}, (v) => {
  const given = v.x.split(/[\n,;]+/).map((x) => x.replace(/[\s_]/g, '')).filter(Boolean), vals = given.map((x) => (WHOLE.test(x) && fits(big(x), 128) ? big(x) : fail(`"${x}" is not a whole number of up to 128 bits.`)));
  if (!vals.length) fail('Add at least one value.');
  // The zeros in front of a hex value count: 0x0000000000000001 is a 64-bit register.
  const bits = [32, 64, 128].find((b) => vals.every((x) => fits(x, b)) && given.every((x) => (x.match(/0x(.*)/i)?.[1].length ?? 0) * 4 <= b)) ?? 128, us = vals.map((x) => BigInt.asUintN(bits, x)); let named = 0n;
  const line = (name, label, get) => { const l = us.map(get); return { Field: name, Bits: label, ...Object.fromEntries(l.map((x, i) => [l.length > 1 ? `Value ${i + 1}` : 'Value', x > 9n ? `${x} (0x${x.toString(16)})` : String(x)])), ...(l.length > 1 ? { Same: l.every((x) => x === l[0]) ? '✓' : '✗ differs' } : {}) }; };
  const out = v.f.split('\n').map((l) => l.replace(/\/\/.*/, '').trim()).filter(Boolean).map((l) => {
    const m = l.match(/^(.+?)[\s:]+(\d+)(?:\s*([:\s-])\s*(\d+))?$/) ?? fail(`"${l}" is not a field. Write "mode 1 3" or "mode 3:1".`), a = +m[2], count = m[4] !== undefined && /\s/.test(m[3]);
    if (count && +m[4] === 0) fail(`"${l}" is 0 bits long.`);
    const b = m[4] === undefined ? a : count ? a + +m[4] - 1 : +m[4], lo = Math.min(a, b), hi = Math.max(a, b);
    if (hi >= bits) fail(`"${l}" reaches past bit ${bits - 1}.`);
    const low = BigInt(v.top ? bits - 1 - hi : lo), mask = (1n << BigInt(hi - lo + 1)) - 1n;
    named |= mask << low;
    return line(m[1], lo === hi ? String(lo) : v.top ? `${lo}:${hi}` : `${hi}:${lo}`, (x) => (x >> low) & mask);
  });
  const rest = ((1n << BigInt(bits)) - 1n) & ~named;
  if (us.some((x) => x & rest)) out.push(line('(set, but not named)', `in 0x${rest.toString(16)}`, (x) => x & rest));
  return parts(rows(out), vals.length > 1 ? `${num(out.filter((x) => x.Same !== '✓').length)} of ${num(out.length)} fields differ.` : null);
}, 'register flags mask gpu bitfield');

/* ---------- parts of files ---------- */
T('byte-cutter', 'Cut Out Bytes', 'Save a part of a file as a file of its own', { f: ONE, from: text('From', '0', { hint: 'As 4096 or 0x1000.' }), n: text('How many bytes (empty = to the end)', '') }, async (v) => {
  const from = offset(v.from), n = v.n.trim() ? offset(v.n, 'a length') : v.f.size - from;
  if (from >= v.f.size || !n) fail(`There is nothing to cut at ${at(from)}. The file has ${num(v.f.size)} bytes.`);
  if (from + n > v.f.size) fail(`The file ends after ${num(v.f.size)} bytes, so only ${num(v.f.size - from)} are left from there.`);
  const cut = v.f.slice(from, from + n), out = file(cut, `${v.f.name}.${from.toString(16)}.bin`), facts = { From: at(from), To: at(from + n), Size: `${size(n)} (${num(n)} bytes)` };
  if (n > 2 ** 28) return parts(out, facts);
  const b = await bytesOf(cut);
  return parts(out, { ...facts, CRC32: crc32(b), MD5: md5(b), 'SHA-256': await sha(b, 256) });
}, 'extract slice dd carve offset', { go: 'Cut' });

const WIDE = [[/\b(u?int64_t|long\s+long|[us]64|QWORD)\b/i, 8], [/\b(u?int32_t|int|long|[us]32|DWORD|GLuint)\b/i, 4], [/\b(u?int16_t|short|[us]16|WORD|wchar_t|char16_t)\b/i, 2], [/\b(u?int8_t|char|[us]8|BYTE|GLubyte)\b/i, 1]];
const ESCAPES = { n: 10, t: 9, r: 13, 0: 0, a: 7, b: 8, f: 12, v: 11 };
// Every array in C source, as { name, bytes }. Source without a declaration counts as a bare list of numbers.
function arrays(src, order) {
  const s = src.replace(/\/\*[^]*?\*\/|\/\/[^\n]*|^[ \t]*#.*$/gm, ' '), out = [], open = /=\s*\{/g; let end = 0;
  const read = (name, type, body) => {
    if (/\d\./.test(body)) fail(`"${name}" holds decimals. Only arrays of whole numbers can be read.`);
    const list = [...body.matchAll(/'(?:\\(x[0-9a-f]+|[^])|([^'\\]))'|(-?)\b(0x[0-9a-f]+|0b[01]+|\d+)(?:u|l|ui8|i64)*\b/gi)].map((m) => (m[1] ? BigInt(/^x/i.test(m[1]) ? `0${m[1]}` : ESCAPES[m[1]] ?? m[1].charCodeAt(0)) : m[2] ? BigInt(m[2].charCodeAt(0)) : (m[3] ? -1n : 1n) * BigInt(/^0[0-7]+$/.test(m[4]) ? `0o${m[4].slice(1)}` : m[4])));
    if (!list.length) fail(name ? `"${name}" holds no numbers.` : 'There are no numbers in this.');
    const wide = WIDE.find(([re]) => re.test(type))?.[1] ?? [1, 2, 4].find((w) => list.every((n) => fits(n, w * 8))) ?? 8, over = list.find((n) => !fits(n, wide * 8));
    if (over !== undefined) fail(`"${name}" holds ${over}, which does not fit into ${wide * 8} bits.`);
    return { name: name || 'data', bytes: Uint8Array.from(list.flatMap((n) => { const b = lowFirst(n, wide); return order === 'be' ? b.reverse() : b; })) };
  };
  for (;;) {
    open.lastIndex = end; const m = open.exec(s); if (!m) break;
    const head = s.slice(end, m.index).split(/[;}]/).at(-1), from = open.lastIndex, brace = /'(?:\\.|[^'\\])'|"(?:\\.|[^"\\])*"|([{}])/g; brace.lastIndex = from;
    for (let depth = 1; depth; end = brace.lastIndex) { const x = brace.exec(s) ?? fail('The } at the end is missing.'); depth += x[1] === '{' ? 1 : x[1] === '}' ? -1 : 0; }
    const name = head.match(/(\w+)\s*\[/)?.[1];
    if (name) out.push(read(name, head, s.slice(from, end - 1)));
  }
  return out.length ? out : [read('', '', s)];
}
/* ---------- patches ---------- */
T('patch-apply', 'Apply Patch', 'Turn a file into its patched version with an xdelta patch', { f: one('Drop the original file', '*', { hint: 'It stays as it is. You get the patched file as a new one.' }), p: one('Drop the patch', '.xdelta,.xdelta3,.xd3,.vcdiff,.delta') }, async (v, ctx) => {
  const { from } = await patchInfo(v.p), r = await applyPatch(v.f, v.p, ctx);
  return r && parts(r, from && from.toLowerCase() !== v.f.name.toLowerCase() ? note(`The patch was made for a file named "${from}".`) : null, r.sure ? null : note('This patch has no check sum, so the app cannot tell if this was the right file.'));
}, 'xdelta xdelta3 vcdiff delta mod romhack translation update', { go: 'Apply' });
T('patch-make', 'Make Patch', 'A small xdelta patch with only what changed between two files', { a: one('Drop the original file', '*'), b: one('Drop the changed file', '*') }, async (v, ctx) => {
  const r = await makePatch(v.a, v.b, ctx), back = r && await applyPatch(v.a, r, ctx);
  if (!back) return null;
  if (back.size !== v.b.size) throw new Error('The patch does not give back the changed file.');
  return parts(r, note(`✓ Tried out: with this patch, "${v.a.name}" becomes "${v.b.name}".`), { 'Patch size': size(r.size), 'Changed file': size(v.b.size) }, 'xdelta3, Delta Patcher and Apply Patch in this app can use it. The names of both files are in it.');
}, 'xdelta xdelta3 vcdiff diff delta mod romhack translation update release', { go: 'Make the patch' });

T('c-array', 'C Array', 'A file as a C array, or a C array back to the file or text', {
  mode: pick('Do', [['to', 'File to C array'], ['from', 'C array to file']]), f: one('Drop a file', '*', { when: (v) => v.mode === 'to' }), name: text('Name of the array', 'data', { when: (v) => v.mode === 'to' }),
  s: area('C source', 'static const unsigned char hello[] = {\n  0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x21, \'\\n\'\n};', { rows: 8, when: (v) => v.mode === 'from' }), order: pick('Byte order of bigger numbers', ORDER, 'le', { when: (v) => v.mode === 'from' }),
}, async (v) => {
  if (v.mode === 'from') return parts(...arrays(v.s, v.order).map(({ name, bytes }) => { const t = readText(bytes.at(-1) === 0 ? bytes.subarray(0, -1) : bytes); return t?.text && !/[\0-\x08\x0e-\x1f]/.test(t.text) ? code(t.text, `${name}.txt`) : file(bytes, `${name}.bin`); }));
  if (v.f.size > 2 ** 25) fail('That is more than 32 MB, which is too much for a C array.');
  const name = v.name.trim().replace(/\W/g, '_').replace(/^(?=\d)/, '_'), b = await bytesOf(v.f), lines = range(Math.ceil(b.length / 16), (i) => `  ${Array.from(b.subarray(i * 16, i * 16 + 16), (x) => `0x${x.toString(16).padStart(2, '0')},`).join(' ')}`);
  const out = `// ${v.f.name}, ${b.length} bytes\nstatic const unsigned char ${name}[${b.length}] = {\n${lines.join('\n')}\n};\n`;
  return out.length > 500_000 ? file(out, `${name}.h`) : code(out, `${name}.h`);
}, 'header embed xxd bin2c');
