// Bytes: text encodings that the browser can read but not write, searching files of any size, and lining up two files.
import { bytesOf, fail, range, toast, utf8 } from './lib.js';
import { text as field } from './registry.js';

/* ---------- encodings ---------- */
export const ENCODINGS = [['utf-8', 'UTF-8'], ['shift_jis', 'Shift-JIS'], ['euc-jp', 'EUC-JP'], ['utf-16le', 'UTF-16 LE'], ['utf-16be', 'UTF-16 BE'], ['windows-1252', 'Western (Windows-1252)']];
export const ORDER = [['le', 'Little-endian (PC, PSP, 3DS)'], ['be', 'Big-endian (PS3, Wii, network)']];
// A float as its shortest text that still means the same bits.
export const short = (n, bits) => {
  if (!Number.isFinite(n) || bits === 64) return String(n);
  const d = new DataView(new ArrayBuffer(2)), same = (x) => (bits === 32 ? Math.fround(x) === n : (d.setFloat16(0, x), d.getFloat16(0) === n));
  for (let p = 1; p < 10; p++) if (same(+n.toPrecision(p))) return String(+n.toPrecision(p));
  return String(n);
};
export const encodingName = (e) => ENCODINGS.find(([x]) => x === e)?.[1] ?? e;
// The two code pages of old DOS and ZIP programs, which no browser knows.
const DOS = {
  cp437: 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0',
  cp850: 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0',
};
const span = (a, b) => range(b - a + 1, (i) => a + i), pairs = (l, t, pre = []) => l.flatMap((a) => t.map((b) => [...pre, a, b]));
const ALL = span(0x80, 0xff).map((x) => [x]), HIGH = span(0xa1, 0xfe);
// Every code of an encoding above ASCII. A letter with two codes is written with the first one here, as browsers and Windows do.
// That is why the Shift-JIS rows ED and EE are missing: the same letters are at FA to FC.
const CODES = {
  shift_jis: () => [[0x80], ...span(0xa1, 0xdf).map((x) => [x]), ...pairs([...span(0x81, 0x9f), ...span(0xe0, 0xec), ...span(0xef, 0xfc)], [...span(0x40, 0x7e), ...span(0x80, 0xfc)])],
  'euc-jp': () => [...pairs([0x8e], span(0xa1, 0xdf)), ...pairs(HIGH, HIGH), ...pairs(HIGH, HIGH, [0x8f])],
  gbk: () => pairs(span(0x81, 0xfe), [...span(0x40, 0x7e), ...span(0x80, 0xfe)]),
  big5: () => pairs(span(0x81, 0xfe), [...span(0x40, 0x7e), ...HIGH]),
  'euc-kr': () => pairs(span(0x81, 0xfe), span(0x41, 0xfe)),
};
const tables = new Map();
function table(enc) {
  if (!tables.has(enc)) {
    const map = new Map(), read = new TextDecoder(DOS[enc] ? 'utf-8' : enc); // for browsers, "latin1" is another name of Windows-1252
    for (const c of CODES[enc]?.() ?? ALL) { const s = DOS[enc] ? DOS[enc][c[0] - 0x80] : read.decode(Uint8Array.from(c)); if (!s.includes('\ufffd') && [...s].length === 1 && !map.has(s)) map.set(s, c); }
    // Text read as plain Latin-1 has these where Windows-1252 has dashes and quotes.
    if (enc === 'latin1') for (const [b] of ALL.slice(0, 32)) map.set(String.fromCharCode(b), [b]);
    tables.set(enc, map);
  }
  return tables.get(enc);
}
// The text, or null when the bytes are not valid in this encoding. A byte order mark stays in.
export function decode(b, enc) {
  if (DOS[enc]) return Array.from(b, (x) => (x < 0x80 ? String.fromCharCode(x) : DOS[enc][x - 0x80])).join('');
  try { return new TextDecoder(enc, { fatal: true, ignoreBOM: true }).decode(b); } catch { return null; }
}
// Gives { bytes, lost }. lost counts the letters that this encoding doesn't have. They are left out of the bytes.
export function encode(text, enc) {
  const lost = new Map();
  if (enc === 'utf-8') return { bytes: utf8(text), lost };
  if (enc.startsWith('utf-16')) { const d = new DataView(new ArrayBuffer(text.length * 2)); for (let i = 0; i < text.length; i++) d.setUint16(i * 2, text.charCodeAt(i), enc === 'utf-16le'); return { bytes: new Uint8Array(d.buffer), lost }; }
  const map = table(enc), out = new Uint8Array(text.length * 3); let n = 0;
  for (const c of text) {
    if (c < '\x80') { out[n++] = c.charCodeAt(0); continue; }
    const code = map.get(c);
    if (code) for (const x of code) out[n++] = x; else lost.set(c, (lost.get(c) ?? 0) + 1);
  }
  return { bytes: out.slice(0, n), lost };
}
export const sameBytes = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// Western signs in places where people write them: don’t, “word”, 1–2, £5, 18 °C, m², © 2025.
const SIGNS = /(?<=\p{L})’(?=(?:[stdm]|re|ve|ll)(?!\p{L}))|(?<=(?<!\p{L})\p{L}{1,2}|aujourd)’(?=\p{L}{2})|(?<=[\p{L}\d.,!?…%)])[’”»›](?=[ \t\r\n.,;:!?)\]"]|$)|(?<![\p{L}\d])(?:[“„](?=[\p{L}\d¿¡][^“„”]{0,400}[“”])|[‘‚](?=[\p{L}\d][^‘‚’]{0,400}[‘’])|[«‹](?=\s?[\p{L}\d])|[¿¡](?=\p{L}(?:\p{L}|\s))|[£€¥](?= ?\d))|(?<=^|\s)[½¼¾](?=\s)|(?<=\d ?)[–—×÷±](?= ?\d)|(?<=\p{L}{2})[–—](?=\p{L}{2})|(?<=(?<!\p{L})\p{L})–(?=\p{L}(?!\p{L}))|(?<=\s|^)[–—•·](?=\s)|(?<=\d ?)[€£¥°ºª½¼¾](?![\d\p{Lu}]|\p{L}{2})|(?<=\d ?)°(?=[CFKNSWO]\b)|(?<=\p{L})[²³®™](?!\p{L})|(?<=^|[\s(])[©§±](?= ?[\d\p{L}])|(?<=[\p{L}\d])…|(?<![\u0152-\u0192\u02c6-\u2122])\u00a0/gmu;
let common = null;
// How much the letters beyond ASCII look like real Japanese or Western writing: near 1 for good text, below 0 for garbled text.
export function likely(s) {
  common ??= new Set([...table('shift_jis')].filter(([, c]) => c.length === 2 && c[0] * 256 + c[1] >= 0x889f && c[0] * 256 + c[1] <= 0x9872).map(([x]) => x));
  let n = 0, t = 0;
  // Real words in half-width katakana have several of them side by side. A single one is more likely a Western sign, such as the ° in "(°C)".
  for (const c of s.replace(SIGNS, '、').replace(/(?<![\uff61-\uff9f])[\uff61-\uff9f](?![\uff61-\uff9f])/g, '\ufffe')) {
    if (c < '\x80' && !/[\0-\x08\x0e-\x1a\x1c-\x1f\x7f]/.test(c)) continue;
    n++;
    t += /[ぁ-ゖァ-ヺー゛゜ゝゞ・、。「」『』【】！？（）～…]/.test(c) ? 1 : common.has(c) ? 0.6 : /[\u4e00-\u9fff]/.test(c) ? -0.3 : /[\uff61-\uff9f]/.test(c) ? -0.5 : /[Ａ-Ｚａ-ｚ０-９\u2010-\u2026\u3000-\u303f\u25a0-\u266f]/.test(c) ? 0.5 : /[À-ÖØ-öø-ÿ]/.test(c) ? 0.1 : c === '\ufffe' ? -1.5 : -1;
  }
  return n ? t / n : 0;
}
const BOMS = [['utf-8', [0xef, 0xbb, 0xbf]], ['utf-16le', [0xff, 0xfe]], ['utf-16be', [0xfe, 0xff]]];
export const bomOf = (enc) => Uint8Array.from(BOMS.find(([e]) => e === enc)?.[1] ?? []);
const told = new WeakSet(); // files whose guess was mentioned
// The text of a file in whatever encoding it has.
export async function textOf(f) {
  const r = readText(await bytesOf(f)) ?? fail(`"${f.name}" is not a text file.`);
  if (!r.sure && !told.has(f)) { told.add(f); toast(`"${f.name}" was read as ${encodingName(r.enc)}, which is a guess. If letters look wrong, turn it into UTF-8 with Text Encoding first.`, 6000); }
  return r.text;
}
// Gives { text, enc, bom, sure } or null for a file that is no text. `sure` is false where the encoding is a guess.
export function readText(b, enc = 'auto') {
  const mark = BOMS.find(([e, m]) => (enc === 'auto' || enc === e) && m.every((x, i) => b[i] === x));
  const as = (e, sure = true, from = 0) => { const text = decode(b.subarray(from), e); return text === null ? null : { text, enc: e, bom: from > 0, sure }; };
  if (mark) return as(mark[0], true, mark[1].length);
  if (enc !== 'auto') return as(enc);
  let zeros = 0; for (const x of b) if (!x) zeros++;
  if (zeros) {
    const odd = (t) => (t.match(/[^\t\n\r -~\u00a0-\u024f\u2010-\u2049\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/g) ?? []).length / t.length;
    const wide = b.length > 7 && ['utf-16le', 'utf-16be'].map((e) => as(e, b.length > 20)).filter((x) => x && odd(x.text) < 0.05).sort((x, y) => odd(x.text) - odd(y.text))[0];
    if (wide) return wide;
    if (zeros > 1 + b.length / 500) return null; // a stray zero can be in a text, many can't
  }
  const u = as('utf-8'); if (u) return u;
  const best = ['shift_jis', 'euc-jp', 'windows-1252'].map((e) => as(e)).filter((x) => x && !/[\0-\x08\x0e-\x1a\x1c-\x1f\x7f-\x9f]/.test(x.text)).map((x) => ({ ...x, score: likely(x.text) })).sort((x, y) => y.score - x.score)[0];
  if (!best) return null;
  return { text: best.text, enc: best.enc, bom: false, sure: best.score > 0.5 && (best.text.match(/[^\0-\x7f]/g) ?? []).length > 7 };
}

/* ---------- places in a file ---------- */
export function offset(s, what = 'an offset') {
  const t = s.trim().replace(/[\s_,]/g, ''), n = /^0x[0-9a-f]+$/i.test(t) || /^\d+$/.test(t) ? +t : /^[0-9a-f]+h$/i.test(t) ? parseInt(t, 16) : t ? NaN : 0;
  return Number.isSafeInteger(n) ? n : fail(`"${s.trim()}" is not ${what}. Write a number such as 4096, or 0x1000 in hex.`);
}
export const at = (n) => `0x${n.toString(16).padStart(8, '0')}`;
export const BASE = field('File starts at address (optional)', '', { hint: 'Such as 0x100000. Places are then addresses, as in your disassembler.' });
// A place typed by hand. With a start address it is an address, unless it lies before that.
export const place = (s, base) => { const n = offset(s); return n >= base ? n - base : n; };
// "89 50 ?? 47" as numbers, with null where any byte fits.
export function hexPattern(s) {
  const t = s.replace(/0x|[\s:,-]/gi, '');
  if (!/^(?:[0-9a-f]{2}|\?\?)+$/i.test(t)) fail('That is not a hex pattern. Write pairs such as 89 50 4e 47, with ?? where any byte fits.');
  if (/^\?+$/.test(t)) fail('The pattern needs at least one real byte.');
  return t.match(/../g).map((x) => (x === '??' ? null : parseInt(x, 16)));
}
// Reads a file piece by piece, so that its size does not matter. see(bytes, offset, own): what starts within the first `own` bytes
// belongs to this piece, the rest is only there to finish it. It ends early when see gives back false.
export async function pieces(f, ctx, see, { from = 0, to = f.size, over = 0, piece = 2 ** 24 } = {}) {
  if (!f.size) await f.arrayBuffer(); // a file that can't be opened counts as empty too, and only this tells
  for (let i = from; i < to; i += piece) {
    if (ctx.signal.aborted) return;
    ctx.progress((i - from) / (to - from), `Reading ${f.name}`);
    if (await see(new Uint8Array(await f.slice(i, Math.min(to, i + piece + over)).arrayBuffer()), i, Math.min(piece, to - i)) === false) return;
  }
}
// Calls hit(index) for each place where the pattern starts, until hit gives back false.
export function seek(b, own, pat, hit) {
  // The browser's own search for one byte is far faster than a loop here, so give it a byte that is not everywhere.
  const rare = pat.findIndex((x) => x > 0 && x < 255 && x !== 32), k = rare < 0 ? pat.findIndex((x) => x !== null) : rare, n = pat.length;
  outer: for (let i = b.indexOf(pat[k], k); i >= 0 && i - k < own && i - k + n <= b.length; i = b.indexOf(pat[k], i + 1)) {
    for (let j = 0, o = i - k; j < n; j++) if (pat[j] !== null && b[o + j] !== pat[j]) continue outer;
    if (hit(i - k) === false) return;
  }
}

/* ---------- what changed between two files ---------- */
// Gives { list: [{ a, b, an, bn }], whole }: where each changed piece starts in both files and how long it is there.
// Bytes put in or taken out don't spoil the rest. whole is false when it stopped early: too many changes, or too long to work out.
export function changes(a, b, { max = 50_000, ms = 10_000 } = {}) {
  let n = a.length, m = b.length, i = 0, j = 0; const list = [], NEAR = 8, end = performance.now() + ms;
  while (n && m && a[n - 1] === b[m - 1]) { n--; m--; }
  const run = (x, y, len) => { let k = 0; while (k < len && x + k < a.length && y + k < b.length && a[x + k] === b[y + k]) k++; return k; };
  const alike = (x, y, len) => { let c = 0, k = 0; for (; k < len && x + k < a.length && y + k < b.length; k++) if (a[x + k] === b[y + k]) c++; return k ? c / k : 1; };
  const key = (d, o) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) * 4294967296 + ((d[o + 4] | (d[o + 5] << 8) | (d[o + 6] << 16) | (d[o + 7] << 24)) >>> 0);
  const flat = (d, o) => { for (let k = 1; k < NEAR; k++) if (d[o + k] !== d[o]) return false; return true; };
  // How far to go on in each file until both are the same again. First without a shift, then with one, looking further each time.
  const meet = () => {
    let level = 0;
    for (let k = 1; k <= 65536 && i + k <= n && j + k <= m; k++) if ((i + k === n && j + k === m) || run(i + k, j + k, NEAR) === NEAR) { if (alike(i + k, j + k, 256) > 0.5) return [k, k]; level ||= k; }
    for (const w of [1024, 32768, 2 ** 20]) {
      const seen = new Map(); let best = null, cost = Infinity;
      for (let x = Math.min(w, n - i, a.length - NEAR - i); x >= 0; x--) if (!flat(a, i + x)) seen.set(key(a, i + x), x);
      for (let y = 0; y <= Math.min(w, m - j, b.length - NEAR - j) && y < cost; y++) { const x = seen.get(key(b, j + y)); if (x !== undefined && x + y < cost && alike(i + x, j + y, 64) > 0.8) { best = [x, y]; cost = x + y; } }
      if (best) return best;
      if (w >= n - i && w >= m - j) break;
    }
    return level ? [level, level] : [n - i, m - j];
  };
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { i++; j++; continue; }
    if (list.length === max || performance.now() > end) return { list, whole: false };
    const [an, bn] = i < n && j < m ? meet() : [n - i, m - j];
    list.push({ a: i, b: j, an, bn }); i += an; j += bn;
  }
  return { list, whole: true };
}
