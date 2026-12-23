import { area, check, code, color, group, note, numb, one, parts, pick, rows, slide, stamp, text } from '../registry.js';
import { at as address, BASE, hexPattern, offset, pieces, place, seek } from '../bytes.js';
import { allHashes } from '../hash.js';
import { b64, b64url, bytesOf, canvas, clamp, copy, dataUrl, deutf8, encode, fail, file, h, hex, num, own, range, reEscape, regex, secure, size, umd, unb64, unhex, utf8 } from '../lib.js';
import { kind, parseJson } from '../json.js';
import { mock, SCHEMA, TYPE_HINT } from '../mock.js';
import { codeView, diffView, highlight } from '../views.js';
import { formatWith, slug } from './text.js';
import { playground } from '../studios/playground.js';

const { tool, screen } = group('developer');
const even = { layout: 'even' };
const T = (id, name, desc, ex, fn, fields = {}, opts = {}) => tool(id, name, desc, { text: area('Input', ex), ...fields }, (v, ctx) => fn(v.text, v, ctx), { ...even, ...opts });
// Encode and decode in one tool. In decode mode the example is the encoded form of the same text.
const two = (id, name, desc, ex, enc, dec, fields = {}, labels = ['Encode', 'Decode'], opts = {}) => tool(id, name, desc, { mode: pick('Do', [['enc', labels[0]], ['dec', labels[1]]]), text: area('Input', ex), ...fields },
  async (v, ctx) => code(await (v.mode === 'enc' ? enc(v.text, v) : dec(ctx.example ? await enc(ex, v) : v.text, v))), { ...even, ...opts });

/* ---------- regular expressions ---------- */
const FLAGS = { i: check('Ignore case (i)'), m: check('^ and $ match lines (m)'), s: check('Dot matches new lines (s)'), u: check('Unicode (u)') };
const flags = (v, g = true) => `${g ? 'g' : ''}${v.i ? 'i' : ''}${v.m ? 'm' : ''}${v.s ? 's' : ''}${v.u ? 'u' : ''}`;
const LOG = '2025-03-14 ada@example.com paid 42.50\n2025-04-02 lin@example.org paid 8.00';
tool('regex-tester', 'Regex Tester', 'Try a pattern and see every match and group', { re: text('Pattern', '(\\d{4})-(\\d{2})-(\\d{2})'), text: area('Text', LOG), to: text('Replace with (optional)', ''), g: check('All matches (g)', true), ...FLAGS }, async (v) => {
  const list = await regex('match', v.re, flags(v, v.g), v.text);
  const pre = h('pre', { class: 'text-out' });
  let at = 0;
  list.slice(0, 2000).forEach((m, i) => { pre.append(v.text.slice(at, m.index), h('mark', { style: { background: i % 2 ? 'color-mix(in srgb, var(--gold) 45%, transparent)' : 'color-mix(in srgb, var(--accent) 45%, transparent)', color: 'inherit' } }, m.text)); at = m.index + m.text.length; });
  pre.append(v.text.slice(at));
  return parts(note(list.length ? `${list.length} match${list.length === 1 ? '' : 'es'}` : 'No match'), pre,
    list.length ? rows(list.map((m, i) => ({ '#': i + 1, Match: m.text, 'At character': m.index, ...Object.fromEntries(m.groups.map((x, k) => [`Group ${k + 1}`, x ?? ''])), ...m.named }))) : null,
    v.to ? code((await regex('replace', v.re, flags(v, v.g), v.text, v.to)).text) : null);
}, { ...even, tags: 'regexp regular expression' });
tool('regex-splitter', 'Regex Splitter', 'Split a text wherever a pattern matches', { re: text('Split at', '[,;]\\s*'), text: area('Text', 'red, green;blue,  black'), ...FLAGS, empty: check('Drop empty parts', true) }, async (v) => (await regex('split', v.re, flags(v, false), v.text)).filter((x) => !v.empty || x).join('\n'), even);
tool('regex-match-extractor', 'Regex Match Extractor', 'Pull out every match, or one group of it', { re: text('Pattern', '(\\S+)@(\\S+)'), text: area('Text', LOG), group: numb('Group (0 = whole match)', 0, { min: 0 }), ...FLAGS, uniq: check('No duplicates') }, async (v) => { let l = (await regex('match', v.re, flags(v), v.text)).map((m) => (v.group ? m.groups[v.group - 1] : m.text) ?? ''); if (v.uniq) l = [...new Set(l)]; return l.length ? parts(code(l.join('\n')), note(`${l.length} found`)) : note('No match'); }, even);
T('regex-escape', 'Regex Escape', 'Make text safe to use inside a pattern', 'Price (in $): 5.00?', (s) => code(reEscape(s)));
const PATTERNS = [
  ['Email address', '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$', 'ada@example.com'], ['Web address', '^https?:\\/\\/[^\\s/$.?#][^\\s]*$', 'https://example.com/a?b=1'], ['IPv4 address', '^(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)(?:\\.(?!$)|$)){4}$', '192.0.2.10'], ['Date YYYY-MM-DD', '^\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])$', '2025-03-14'], ['Time 24 h', '^(?:[01]\\d|2[0-3]):[0-5]\\d$', '18:45'],
  ['Hex color', '^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$', '#e5c07b'], ['UUID', '^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$', '3f2504e0-4f89-41d3-9a0c-0305e82c3301'], ['Slug', '^[a-z0-9]+(?:-[a-z0-9]+)*$', 'my-first-post'], ['Username', '^[A-Za-z0-9_]{3,20}$', 'ada_92'], ['Whole number', '^-?\\d+$', '-42'], ['Decimal number', '^-?\\d*\\.?\\d+$', '3.14'],
  ['Phone, international', '^\\+[1-9]\\d{6,14}$', '+14155550123'], ['Semantic version', '^\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?$', '1.4.0-beta.2'], ['HTML tag', '<([a-zA-Z][\\w-]*)\\b[^>]*>', '<div class="x">'], ['Spaces at the ends', '^\\s+|\\s+$', ' text '], ['Repeated word', '\\b(\\w+)\\s+\\1\\b', 'the the'], ['Text in double quotes', '"([^"\\\\]*(?:\\\\.[^"\\\\]*)*)"', '"hello"'],
  ['MAC address', '^(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$', '00:1A:2B:3C:4D:5E'], ['File extension', '\\.([^.\\\\/]+)$', 'photo.png'], ['Strong password (8+, mixed)', '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{8,}$', 'aB3!aB3!'], ['Latitude, longitude', '^-?(?:[1-8]?\\d(?:\\.\\d+)?|90(?:\\.0+)?),\\s*-?(?:(?:1[0-7]\\d|\\d?\\d)(?:\\.\\d+)?|180(?:\\.0+)?)$', '48.85, 2.35'], ['Markdown link', '\\[([^\\]]+)\\]\\(([^)]+)\\)', '[text](https://example.com)'],
];
const search = (list, q) => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return list.filter((r) => { const s = Object.values(r).join(' ').toLowerCase(); return w.every((x) => s.includes(x)); }); };
const lookup = (id, name, desc, list, tags) => tool(id, name, desc, { q: text('Search', '') }, async (v) => rows(search(typeof list === 'function' ? await list() : list, v.q), { wrap: true }), { layout: 'stack', tags });
lookup('regex-library', 'Regex Library', 'Ready-made patterns for common formats', PATTERNS.map(([Name, Pattern, Example]) => ({ Name, Pattern: h('button', { type: 'button', class: 'mono', title: 'Click to copy', style: { all: 'unset', cursor: 'copy', overflowWrap: 'anywhere' }, onclick: () => copy(Pattern) }, Pattern), Example })));

/* ---------- compare, hash, IDs ---------- */
tool('diff-checker', 'Diff Checker', 'Compare two pieces of code or text', { a: area('Original', 'const a = 1;\nconst b = 2;\nlog(a);'), b: area('Changed', 'const a = 1;\nconst b = 3;\nlog(a + b);'), mode: pick('Compare', [['lines', 'Line by line'], ['words', 'Word by word'], ['chars', 'Character by character']]), space: check('Ignore spaces at line ends') }, (v) => diffView(v.a, v.b, v.mode, { ignoreSpace: v.space }), { tags: 'compare' });
T('hash-generator', 'Hash Generator', 'MD5, SHA-1, SHA-256, SHA-384, SHA-512 and CRC32 of a text', 'hello', async (s, v) => {
  if (!v.key) return allHashes(utf8(s));
  const mac = async (n) => hex(new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', utf8(v.key), { name: 'HMAC', hash: `SHA-${n}` }, false, ['sign']), utf8(s))));
  return { 'HMAC-SHA-256': await mac(256), 'HMAC-SHA-1': await mac(1), 'HMAC-SHA-384': await mac(384), 'HMAC-SHA-512': await mac(512) };
}, { key: text('Secret key, for HMAC (optional)', '') }, { tags: 'checksum' });
const uuid7 = () => { const b = crypto.getRandomValues(new Uint8Array(16)); let t = Date.now(); for (let i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); } b[6] = (b[6] & 15) | 0x70; b[8] = (b[8] & 63) | 0x80; return hex(b).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5'); };
tool('uuid-generator', 'UUID Generator', 'Random (v4) or time-ordered (v7) unique IDs', { v: pick('Version', [['4', 'v4, random'], ['7', 'v7, sorts by time']]), n: numb('How many', 5, { min: 1, max: 10000 }), up: check('Capital letters'), bare: check('No hyphens') }, (v) => range(clamp(v.n || 1, 1, 10000), () => { let u = v.v === '7' ? uuid7() : crypto.randomUUID(); if (v.bare) u = u.replace(/-/g, ''); return v.up ? u.toUpperCase() : u; }).join('\n'), { go: 'Generate', tags: 'guid' });
tool('nanoid-generator', 'Nano ID Generator', 'Short unique IDs that are safe in web addresses', { len: slide('Length', 21, 4, 64), n: numb('How many', 5, { min: 1, max: 10000 }), abc: text('Characters', 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-') }, (v) => { const a = [...new Set(v.abc)]; if (a.length < 2) fail('Use at least two different characters.'); return parts(code(range(clamp(v.n || 1, 1, 10000), () => range(v.len, () => a[secure(a.length)]).join('')).join('\n')), note(`${num(v.len * Math.log2(a.length), 0)} bits of randomness each`)); }, { go: 'Generate' });

/* ---------- JWT ---------- */
const HS = { __proto__: null, HS256: 256, HS384: 384, HS512: 512 };
const hmac = async (alg, key, data) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', utf8(key), { name: 'HMAC', hash: `SHA-${HS[alg]}` }, false, ['sign']), utf8(data)));
const JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
export const jwtFields = { text: area('Token', JWT, { rows: 6 }), key: text('Secret, to check an HS signature (optional)', '') };
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
export async function jwtRead(v) {
  const p = v.text.trim().replace(/^Bearer\s+/i, '').split('.');
  if (p.length !== 3 && p.length !== 2) fail('A JWT has three parts separated by dots.');
  let head, body;
  try { [head, body] = p.slice(0, 2).map((x) => JSON.parse(deutf8(unb64(x)))); } catch { fail('The header or payload is not valid Base64 JSON.'); }
  if (![head, body].every(isObject)) fail('The header and payload have to be JSON objects.');
  const when = (t) => new Date(t * 1000).toLocaleString(), dated = (t) => typeof t === 'number';
  const facts = { Algorithm: head.alg || 'none' };
  if (dated(body.iat)) facts['Issued'] = when(body.iat);
  if (dated(body.nbf)) facts['Valid from'] = when(body.nbf);
  if (dated(body.exp)) facts['Expires'] = `${when(body.exp)} (${body.exp * 1000 < Date.now() ? 'expired' : 'still valid'})`;
  facts.Signature = !v.key ? 'Not checked' : HS[head.alg] ? (b64url(await hmac(head.alg, v.key, `${p[0]}.${p[1]}`)) === p[2] ? 'Matches this secret' : 'Does NOT match this secret') : `Can't check ${head.alg} with a secret`;
  return parts(facts, await codeView(JSON.stringify(head, null, 2), 'json', 'header.json'), await codeView(JSON.stringify(body, null, 2), 'json', 'payload.json'));
}
tool('jwt-decoder', 'JWT Decoder', 'Read a token\'s header, payload and expiry', jwtFields, jwtRead, { ...even, tags: 'json web token' });
tool('jwt-generator', 'JWT Generator', 'Sign a token with HS256, HS384 or HS512', { body: area('Payload (JSON)', '{\n  "sub": "123",\n  "name": "Ada"\n}', { rows: 7 }), key: text('Secret', 'change-me'), alg: pick('Algorithm', Object.keys(HS)), exp: numb('Expires after (minutes, 0 = never)', 60, { min: 0 }) }, async (v) => {
  let body;
  try { body = JSON.parse(v.body); } catch (e) { fail(`The payload is not valid JSON: ${e.message}`); }
  if (!isObject(body)) fail('The payload has to be a JSON object.');
  if (!v.key) fail('Type a secret.');
  const now = Math.floor(Date.now() / 1000);
  const full = { ...body, iat: body.iat ?? now, ...(v.exp ? { exp: now + Math.round(v.exp * 60) } : {}) };
  const data = [{ alg: v.alg, typ: 'JWT' }, full].map((x) => b64url(utf8(JSON.stringify(x)))).join('.');
  return parts(code(`${data}.${b64url(await hmac(v.alg, v.key, data))}`), await codeView(JSON.stringify(full, null, 2), 'json'));
}, even);

/* ---------- encoders ---------- */
const HI = 'Héllo wörld ✓';
tool('base64', 'Base64 Encoder', 'Turn text or a file into Base64', { text: area('Text', HI), f: one('Or a file', '*', { optional: true }), url: check('URL-safe (no +, / or =)'), wrap: check('Break lines at 76'), data: check('As a data: address (files)') }, async (v) => { const b = v.f ? await bytesOf(v.f) : utf8(v.text); let s = v.f && v.data ? await dataUrl(v.f) : v.url ? b64url(b) : b64(b); if (v.wrap) s = s.replace(/.{76}/g, '$&\n'); return code(s, 'base64.txt'); }, even);
tool('base64-decode', 'Base64 Decoder', 'Turn Base64 back into text or a file', { text: area('Base64', b64(utf8(HI))), name: text('Save as (for files)', 'decoded.bin') }, (v) => { const b = unb64(v.text); const mime = v.text.match(/^\s*data:([^;,]+)/)?.[1]; let s = null; try { s = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { /* binary data */ } const f = file(b, v.name, mime); return s !== null && !/[\x00-\x08\x0e-\x1f]/.test(s) ? parts(code(s), f) : parts(note('This is a file, not text.'), f); }, even);
T('url-encoder', 'URL Encoder', 'Make text safe for a web address', 'name=Ada & Lin/50%', (s, v) => { try { return code(v.full ? encodeURI(s) : v.plus ? encodeURIComponent(s).replace(/%20/g, '+') : encodeURIComponent(s)); } catch { return fail('The text has a broken character that cannot be encoded.'); } }, { full: check('Keep :/?&= (whole address)'), plus: check('Spaces as +') });
T('url-decoder', 'URL Decoder', 'Read text from an encoded web address', 'name%3DAda%20%26%20Lin%2F50%25', (s, v) => { try { return code(decodeURIComponent(v.plus ? s.replace(/\+/g, ' ') : s)); } catch { return fail('This has a % that is not followed by a valid code.'); } }, { plus: check('Read + as a space', true) });
T('html-entities', 'HTML Entities Encoder', 'Escape text so it shows as is on a web page', '<b>5 > 3 & "yes"</b> é', (s, v) => { const m = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }; const r = s.replace(/[&<>"']/g, (c) => m[c]); return code(v.all ? r.replace(/[\u0080-\u{10ffff}]/gu, (c) => `&#${c.codePointAt(0)};`) : r); }, { all: check('Also encode accents and emoji') });
T('html-decode', 'HTML Entities Decoder', 'Turn &amp;amp; and friends back into characters', '&lt;b&gt;5 &gt; 3 &amp; &eacute; &#10003;', (s) => { const t = new DOMParser().parseFromString('<textarea></textarea>', 'text/html').querySelector('textarea'); t.innerHTML = s.replace(/</g, '&lt;'); return code(t.value); });
const SEP = { sep: pick('Between bytes', [[' ', 'Space'], ['', 'Nothing'], [',', 'Comma'], ['0x', '0x prefix']]) };
const joinBytes = (list, sep, pre = '0x') => (sep === '0x' ? list.map((x) => pre + x).join(' ') : list.join(sep));
T('hex-encoder', 'Hex Encoder', 'Show text as hexadecimal bytes', 'Hello', (s, v) => { const l = Array.from(utf8(s), (b) => b.toString(16).padStart(2, '0')); return code(joinBytes(v.up ? l.map((x) => x.toUpperCase()) : l, v.sep)); }, { ...SEP, up: check('Capital letters') });
T('hex-decoder', 'Hex Decoder', 'Turn hexadecimal bytes back into text', '48 65 6c 6c 6f', (s) => code(deutf8(unhex(s))));
const numbers = (base, len) => (s) => deutf8(Uint8Array.from((base === 2 && !/\s/.test(s.trim()) ? s.trim().match(/.{1,8}/g) ?? [] : s.trim().split(/[\s,]+/)).filter(Boolean), (x) => { const n = parseInt(x, base); if (Number.isNaN(n) || n > 255 || !new RegExp(`^[0-${Math.min(9, base - 1)}]+$`).test(x)) fail(`"${x}" is not a byte in base ${base}.`); return n; }));
const bytesTo = (base, pad) => (s) => Array.from(utf8(s), (b) => b.toString(base).padStart(pad, '0')).join(' ');
two('binary-converter', 'Binary Converter', 'Text to ones and zeros, and back', 'Hi!', bytesTo(2, 8), numbers(2), {}, ['Text to binary', 'Binary to text']);
two('ascii-converter', 'ASCII Converter', 'Text to character numbers, and back', 'Hi!', bytesTo(10, 0), numbers(10), {}, ['Text to numbers', 'Numbers to text']);
two('octal-converter', 'Octal Converter', 'Text to base 8, and back', 'Hi!', bytesTo(8, 3), numbers(8), {}, ['Text to octal', 'Octal to text']);
const fromPoint = (n) => { if (!(n >= 0 && n <= 0x10ffff)) fail(`${n} is not a character number.`); return String.fromCodePoint(n); };
two('unicode-converter', 'Unicode Converter', 'Text to escape codes for code, HTML or CSS, and back', 'Aé✓😀', (s, v) => [...s].map((c) => { const p = c.codePointAt(0); if (!v.all && p < 128) return c; const x = p.toString(16); return v.fmt === 'html' ? `&#x${x};` : v.fmt === 'css' ? `\\${x} ` : v.fmt === 'es6' ? `\\u{${x}}` : [...Array(c.length).keys()].map((i) => `\\u${c.charCodeAt(i).toString(16).padStart(4, '0')}`).join(''); }).join(''),
  // One pass, so that a decoded backslash can't start another code. A CSS code of one digit needs its space, or \b in ordinary text would count.
  (s) => s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|&#x([0-9a-f]+);|&#(\d+);|\\([0-9a-f]{2,6}) ?|\\([0-9a-f]) /gi, (_, a, unit, x, n, css, one) => (unit ? String.fromCharCode(parseInt(unit, 16)) : fromPoint(n ? +n : parseInt(a ?? x ?? css ?? one, 16)))),
  { fmt: pick('Format', [['js', 'JavaScript \\u00e9'], ['es6', 'JavaScript \\u{e9}'], ['html', 'HTML &#xe9;'], ['css', 'CSS \\e9']]), all: check('Escape plain letters too') }, ['Text to codes', 'Codes to text']);
two('code-point-converter', 'Code Point Converter', 'Text to U+ numbers, and back', 'Aé✓😀', (s) => [...s].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' '), (s) => s.trim().split(/[\s,]+/).map((x) => { const n = parseInt(x.replace(/^(U\+|0x|\\u\{?)/i, ''), 16); return Number.isNaN(n) ? fail(`"${x}" is not a code point.`) : fromPoint(n); }).join(''), {}, ['Text to U+', 'U+ to text']);
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const base32 = (b) => { let bits = 0, v = 0, out = ''; for (const x of b) { v = (v << 8) | x; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } v &= 0xff; } if (bits) out += B32[(v << (5 - bits)) & 31]; return out; };
export const unbase32 = (s) => { let bits = 0, v = 0; const out = []; for (const c of s.toUpperCase().replace(/[\s=-]/g, '')) { const i = B32.indexOf(c); if (i < 0) fail(`"${c}" is not a Base32 character. Base32 uses A-Z and 2-7.`); v = ((v << 5) | i) & 0xffff; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Uint8Array.from(out); };
two('base32-encoder', 'Base32 Encoder', 'Text to Base32, and back', 'Hello', (s) => { const r = base32(utf8(s)); return r.padEnd(Math.ceil(r.length / 8) * 8, '='); }, (s) => deutf8(unbase32(s)));
const rot = (n) => (s) => s.replace(/[a-z]/gi, (c) => { const a = c <= 'Z' ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - a + n + 26) % 26) + a); });
T('rot13', 'ROT13', 'Shift letters by 13, or by any number (Caesar cipher)', 'Hello, World', (s, v) => code(rot(v.n)(s)), { n: slide('Shift', 13, 0, 25) }, { tags: 'caesar cipher' });
const MORSE = Object.fromEntries('A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--.. 0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----.'.split(' ').map((x) => [x[0], x.slice(1)]).concat([['.', '.-.-.-'], [',', '--..--'], ['?', '..--..'], ["'", '.----.'], ['!', '-.-.--'], ['/', '-..-.'], ['(', '-.--.'], [')', '-.--.-'], ['&', '.-...'], [':', '---...'], [';', '-.-.-.'], ['=', '-...-'], ['+', '.-.-.'], ['-', '-....-'], ['"', '.-..-.'], ['@', '.--.-.']]));
const UNMORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
two('morse-code', 'Morse Code', 'Text to dots and dashes, and back', 'SOS now', (s) => s.toUpperCase().trim().split(/\s+/).map((w) => [...w.normalize('NFD').replace(/\p{M}/gu, '')].map((c) => MORSE[c] ?? '').filter(Boolean).join(' ')).join(' / '), (s) => s.replace(/[·•]/g, '.').replace(/[–—−_]/g, '-').trim().split(/\s*[/|]\s*|\s{3,}/).map((w) => w.split(/\s+/).map((c) => UNMORSE[c] ?? (c ? '\ufffd' : '')).join('')).join(' '), {}, ['Text to Morse', 'Morse to text']);
const KINDS = [['Lu', 'Capital letter'], ['Ll', 'Small letter'], ['Lo', 'Letter'], ['L', 'Letter'], ['M', 'Combining mark'], ['N', 'Number'], ['P', 'Punctuation'], ['Sm', 'Math symbol'], ['Sc', 'Currency'], ['S', 'Symbol'], ['Z', 'Space'], ['Cf', 'Invisible format mark'], ['Cc', 'Control character'], ['Co', 'Private use']].map(([k, n]) => [new RegExp(`\\p{${k}}`, 'u'), n]);
const SCRIPTS = 'Latin Greek Cyrillic Han Hiragana Katakana Hangul Arabic Hebrew Devanagari Thai Bengali Tamil Armenian Georgian Ethiopic'.split(' ').map((s) => [new RegExp(`\\p{Script=${s}}`, 'u'), s]);
T('unicode-inspector', 'Unicode Inspector', 'See every character of a text, invisible ones included', 'Café\u200b ✓😀', (s) => rows([...s].slice(0, 2000).map((c, i) => ({ '#': i + 1, Character: /[\p{C}\p{Z}]/u.test(c) ? '␣' : c, 'Code point': `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`, Kind: KINDS.find(([r]) => r.test(c))?.[1] ?? 'Not assigned', Script: SCRIPTS.find(([r]) => r.test(c))?.[1] ?? '', 'UTF-8': hex(utf8(c)).replace(/../g, '$& ').trim(), HTML: `&#${c.codePointAt(0)};` }))));
T('whitespace-visualizer', 'Whitespace Visualizer', 'Make spaces, tabs and odd blanks visible', 'one  two\tthree \n\u00a0four\u200b', (s) => parts(code(s.replace(/\r/g, '␍').replace(/ /g, '·').replace(/\t/g, '→\t').replace(/\u00a0/g, '⍽').replace(/[\u200b-\u200d\u2060\ufeff]/g, '∅').replace(/\n/g, '↵\n')), { Spaces: (s.match(/ /g) ?? []).length, Tabs: (s.match(/\t/g) ?? []).length, 'Line breaks': (s.match(/\n/g) ?? []).length, 'Windows line breaks (CRLF)': (s.match(/\r\n/g) ?? []).length, 'Non-breaking spaces ⍽': (s.match(/\u00a0/g) ?? []).length, 'Invisible characters ∅': (s.match(/[\u200b-\u200d\u2060\ufeff]/g) ?? []).length, 'Lines ending in a space': (s.match(/[ \t]+$/gm) ?? []).length }));

/* ---------- time ---------- */
const ago = (ms) => { const f = new Intl.RelativeTimeFormat('en', { numeric: 'auto' }); const d = (ms - Date.now()) / 1000; for (const [u, n] of [['year', 31557600], ['month', 2629800], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(d) >= n) return f.format(Math.round(d / n), u); return f.format(Math.round(d), 'second'); };
const timeTable = (d) => ({ 'Unix seconds': String(Math.floor(d / 1000)), 'Unix milliseconds': String(+d), 'Your time': d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' }), UTC: d.toUTCString(), 'ISO 8601': d.toISOString(), Relative: ago(+d) });
tool('timestamp-converter', 'Timestamp Converter', 'Unix time to a date, or any date to Unix time', { t: text('Timestamp or date', '1700000000', { hint: 'Seconds, milliseconds, microseconds or a date such as 2025-03-14 18:45' }) }, (v) => {
  const s = v.t.trim(); let d;
  if (/^-?\d+(\.\d+)?$/.test(s)) { const n = +s, a = Math.abs(n); d = new Date(a < 1e11 ? n * 1000 : a < 1e14 ? n : a < 1e17 ? n / 1e3 : n / 1e6); } else d = new Date(s);
  if (Number.isNaN(+d)) fail('That is not a date or timestamp I can read.');
  return timeTable(d);
}, { tags: 'epoch' });
tool('unix-timestamp', 'Unix Timestamp', 'The current Unix time, or that of a chosen moment', { at: stamp('Moment'), utc: check('This is UTC time') }, (v) => { const d = new Date(v.at + (v.utc ? 'Z' : '')); if (Number.isNaN(+d)) fail('Choose a date and time.'); return timeTable(d); }, { tags: 'epoch' });
const NAMES = { mon: 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), dow: 'sun mon tue wed thu fri sat'.split(' ') };
export function cron(expr) {
  const short = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
  const f = (short[expr.trim().toLowerCase()] ?? expr).trim().split(/\s+/);
  if (f.length !== 5) fail(`A cron line has 5 fields: minute, hour, day, month, weekday. This has ${f.length}.`);
  const parse = (s, lo, hi, names, label) => {
    const val = (x) => { const i = names ? names.indexOf(x.toLowerCase().slice(0, 3)) : -1; const n = i >= 0 ? i + (label === 'month' ? 1 : 0) : Number(x); if (!Number.isInteger(n) || x === '' || n < lo || n > hi) fail(`"${x}" is not a valid ${label}. Use ${lo}-${hi}.`); return n; };
    const set = new Set();
    for (const part of s.split(',')) {
      const [r, st] = part.split('/'); const step = st === undefined ? 1 : Number(st);
      if (!Number.isInteger(step) || step < 1) fail(`"${part}" has a step that is not a positive number.`);
      let a, b;
      if (r === '*' || r === '?') { a = lo; b = label === 'weekday' ? 6 : hi; } else if (r.includes('-')) { [a, b] = r.split('-').map(val); if (b < a) fail(`"${r}" runs backwards.`); } else { a = val(r); b = st === undefined ? a : label === 'weekday' ? Math.max(a, 6) : hi; }
      for (let i = a; i <= b; i += step) set.add(label === 'weekday' ? i % 7 : i);
    }
    return set;
  };
  const [mi, ho, da, mo, wd] = [parse(f[0], 0, 59, null, 'minute'), parse(f[1], 0, 23, null, 'hour'), parse(f[2], 1, 31, null, 'day'), parse(f[3], 1, 12, NAMES.mon, 'month'), parse(f[4], 0, 7, NAMES.dow, 'weekday')];
  // When both day fields are set, cron runs if either one matches.
  const day = (d) => { const a = da.has(d.getDate()), b = wd.has(d.getDay()); return /^[*?]/.test(f[2]) ? (/^[*?]/.test(f[4]) ? a && b : b && a) : /^[*?]/.test(f[4]) ? a && b : a || b; };
  const next = (from, count) => {
    const out = [], d = new Date(from); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1);
    const end = +from + 9 * 366 * 864e5;
    while (out.length < count && +d < end) {
      if (!mo.has(d.getMonth() + 1) || !day(d)) { d.setHours(24, 0, 0, 0); continue; }
      if (!ho.has(d.getHours())) { d.setHours(d.getHours() + 1, 0, 0, 0); continue; }
      if (mi.has(d.getMinutes())) out.push(new Date(d));
      d.setMinutes(d.getMinutes() + 1);
    }
    return out;
  };
  const list = (set, name) => { const l = [...set].sort((a, b) => a - b).map(name); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]; };
  const p2 = (n) => String(n).padStart(2, '0');
  const star = (i) => /^[*?]$/.test(f[i]); const every = (i) => f[i].match(/^\*\/(\d+)$/)?.[1];
  let say = star(0) && star(1) ? 'Every minute' : every(0) && star(1) ? `Every ${every(0)} minutes` : star(1) ? `At minute ${list(mi, String)} of every hour` : every(1) ? `At minute ${list(mi, String)}, every ${every(1)} hours` : star(0) ? `Every minute of hour ${list(ho, p2)}` : mi.size * ho.size <= 8 ? `At ${[...ho].flatMap((a) => [...mi].map((b) => `${p2(a)}:${p2(b)}`)).sort().join(', ')}` : `At minute ${list(mi, String)} of hours ${list(ho, p2)}`;
  const D = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' '), M = 'January February March April May June July August September October November December'.split(' ');
  if (!star(2)) say += `, on day ${list(da, String)} of the month`;
  if (!star(4)) say += `${star(2) ? ', on' : ' or on'} ${list(wd, (i) => D[i])}`;
  if (!star(3)) say += `, in ${list(mo, (i) => M[i - 1])}`;
  return { say, next };
}
tool('cron-helper', 'Cron Helper', 'Read a cron line in plain words and see the next runs', { e: text('Cron line', '30 9 * * 1-5', { hint: 'minute  hour  day  month  weekday' }) }, (v) => { const c = cron(v.e); const n = c.next(new Date(), 10); return parts(code(`${c.say}.`), n.length ? rows(n.map((d, i) => ({ '#': i + 1, 'Next run': d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' }), In: ago(+d) }))) : note('This never runs in the next 9 years.')); }, { tags: 'schedule' });

/* ---------- formatters ---------- */
const SQL = "select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = 1 group by u.id, u.name order by orders desc -- top buyers";
T('sql-formatter', 'SQL Formatter', 'Lay out a query so it is easy to read', SQL, async (s, v) => { const F = await umd('/lib/sql-formatter/dist/sql-formatter.min.js', 'sqlFormatter'); try { return await codeView(F.format(s, { language: v.lang, tabWidth: v.tab, keywordCase: v.kw }), 'sql', 'query.sql'); } catch (e) { return fail(e.message.split('\n')[0]); } }, { lang: pick('Dialect', [['sql', 'Standard SQL'], ['postgresql', 'PostgreSQL'], ['mysql', 'MySQL'], ['mariadb', 'MariaDB'], ['sqlite', 'SQLite'], ['transactsql', 'SQL Server'], ['plsql', 'Oracle'], ['bigquery', 'BigQuery'], ['snowflake', 'Snowflake']]), kw: pick('Keywords', [['upper', 'CAPITALS'], ['lower', 'small'], ['preserve', 'As typed']]), tab: numb('Indent', 2, { min: 1, max: 8 }) });
const keepStrings = (s, re, fn) => s.split(re).map((x, i) => (i % 2 ? x : fn(x))).join('');
T('sql-minifier', 'SQL Minifier', 'Put a query on one line without comments', `${SQL}\n\n/* note */`, (s) => {
  const bare = s.split(/('(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|--[^\n]*|\/\*[\s\S]*?\*\/)/).map((x) => (/^(--|\/\*)/.test(x) ? ' ' : x)).join('');
  return code(keepStrings(bare, /('(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`)/, (x) => x.replace(/\s+/g, ' ').replace(/\s*([(),;=<>])\s*/g, '$1')).trim(), 'query.sql');
});
T('yaml-formatter', 'YAML Formatter', 'Tidy YAML and keep its comments', 'name:   demo\nitems: [ 1,2 ,3]\nserver:\n    port:  80   # web', async (s, v) => codeView(await formatWith(s, 'yaml', ['yaml'], { tabWidth: v.tab }), 'yaml', 'file.yaml'), { tab: numb('Indent', 2, { min: 1, max: 8 }) });
const XML = '<?xml version="1.0"?><note id="1"><to>Ada</to><body>Hi &amp; bye</body><empty/></note>';
export function xmlDoc(s) {
  const d = new DOMParser().parseFromString(s.trim(), 'application/xml');
  const e = d.querySelector('parsererror');
  if (e) { const m = e.textContent.match(/error on line (\d+) at column (\d+): ([^\n]+)/i); fail(m ? `Line ${m[1]}, column ${m[2]}: ${m[3]}` : 'This is not valid XML.'); }
  return d;
}
const xmlOpen = (n) => `<${n.nodeName}${[...n.attributes].map((a) => ` ${a.name}="${a.value.replace(/[&<"\t\n\r]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;' })[c] ?? `&#${c.charCodeAt(0)};`)}"`).join('')}`;
const xmlAsIs = (n) => (n.nodeType !== 1 ? new XMLSerializer().serializeToString(n) : n.firstChild ? `${xmlOpen(n)}>${[...n.childNodes].map(xmlAsIs).join('')}</${n.nodeName}>` : `${xmlOpen(n)}/>`);
// pad is null for everything on one line.
function xmlLines(n, pad, depth = 0) {
  const p = pad?.repeat(depth) ?? '';
  if (n.nodeType !== 1) return [p + xmlAsIs(n)];
  // Spaces count in and between words, so an element with text of its own stays as it is. Spaces with a line break are only there for the looks.
  const all = [...n.childNodes], space = (k) => k.nodeType === 3 && !k.data.trim(), loose = (k) => space(k) && !k.data.includes('\n'), kids = all.filter((k) => !space(k) || (pad === null && loose(k)));
  if (all.some((k) => (k.nodeType === 3 && !space(k)) || k.nodeType === 4) || n.getAttribute('xml:space') === 'preserve' || (pad !== null && all.some(loose))) return [p + xmlAsIs(n)];
  return kids.length ? [`${p}${xmlOpen(n)}>`, ...kids.flatMap((k) => xmlLines(k, pad, depth + 1)), `${p}</${n.nodeName}>`] : [`${p}${xmlOpen(n)}/>`];
}
T('xml-formatter', 'XML Formatter', 'Indent XML, or squeeze it onto one line', XML, (s, v) => { const d = xmlDoc(s); const head = s.match(/^\s*(<\?xml[^>]*\?>)/)?.[1]; const body = [...d.childNodes].flatMap((n) => xmlLines(n, v.min ? null : ' '.repeat(v.tab))); return codeView([head, ...body].filter(Boolean).join(v.min ? '' : '\n'), 'xml', 'file.xml'); }, { tab: numb('Indent', 2, { min: 0, max: 8 }), min: check('One line') });
T('xml-validator', 'XML Validator', 'Check XML and find the line with the mistake', XML, (s) => { const d = xmlDoc(s); return { Result: 'Valid XML', 'Root element': d.documentElement.nodeName, Elements: d.querySelectorAll('*').length, Attributes: [...d.querySelectorAll('*')].reduce((a, e) => a + e.attributes.length, 0) }; });
const HTML = '<div class="card"><h1>Title</h1><p>Some <b>bold</b> text.</p><!-- note --><ul><li>One</li><li>Two</li></ul></div>';
T('html-formatter', 'HTML Formatter', 'Indent HTML, with its CSS and JavaScript', HTML, async (s, v) => codeView(await formatWith(s, 'html', ['html', 'postcss', 'babel', 'estree'], { tabWidth: v.tab, printWidth: v.w }), 'xml', 'page.html'), { tab: numb('Indent', 2, { min: 1, max: 8 }), w: numb('Line width', 100, { min: 40, max: 400 }) });
const saved = (a, b) => note(`${size(utf8(a).length)} → ${size(utf8(b).length)}, ${num((1 - utf8(b).length / (utf8(a).length || 1)) * 100, 1)}% smaller`);
const HTML_PIECES = /(<(pre|textarea|script|style)(?=[\s/>])[\s\S]*?(?:<\/\2\s*>|$))|(<!--[\s\S]*?(?:-->|$))|(<[/!]?[a-z](?:"[^"]*"|'[^']*'|[^'"<>])*>)|(\s+)|[^<\s]+|</gi;
function minHtml(s, v) {
  let out = '', gap = false, after = false;
  for (const [x, raw, , comment, tag, space] of s.matchAll(HTML_PIECES)) {
    if (space) { gap = true; continue; }
    if (comment && !v.keep && !comment.startsWith('<!--[if')) continue;
    const isTag = !!(raw ?? comment ?? tag);
    if (gap && out && (v.gap || !(after && isTag))) out += ' ';
    out += tag ? keepStrings(x, /("[^"]*"|'[^']*')/, (y) => y.replace(/\s+/g, ' ')) : x;
    gap = false; after = isTag;
  }
  return out;
}
T('html-minifier', 'HTML Minifier', 'Remove comments and spare spaces from HTML', HTML.replace(/></g, '>\n  <'), (s, v) => { const out = minHtml(s, v); return parts(code(out, 'page.min.html'), saved(s, out)); }, { gap: check('Keep one space between tags (safer for inline text)', false), keep: check('Keep comments') });
const CSS = '.card { color: #ff0000; margin: 0px 0px; }\n/* note */\n.card:hover { color: red; background: rgba(0,0,0,.5) }';
T('css-formatter', 'CSS Formatter', 'Indent CSS, SCSS or Less', CSS, async (s, v) => codeView(await formatWith(s, v.lang, ['postcss'], { tabWidth: v.tab }), 'css', 'style.css'), { lang: pick('Language', [['css', 'CSS'], ['scss', 'SCSS'], ['less', 'Less']]), tab: numb('Indent', 2, { min: 1, max: 8 }) });
T('css-minifier', 'CSS Minifier', 'Make CSS as small as possible', CSS, async (s, v) => { const { minify } = await import('csso'); let out; try { out = minify(s, { restructure: v.deep, comments: false }).css; } catch (e) { fail(e.message); } return parts(code(out, 'style.min.css'), saved(s, out)); }, { deep: check('Also merge rules', true) });

/* ---------- web addresses ---------- */
const urlOf = (s) => { try { return new URL(/^[a-z][a-z0-9+.-]*:/i.test(s.trim()) ? s.trim() : `https://${s.trim()}`); } catch { return fail('That is not a web address I can read.'); } };
const URL_EX = 'https://user@shop.example.com:8080/items/42?color=red&size=M#reviews';
T('url-parser', 'URL Parser', 'Split a web address into its parts', URL_EX, (s) => { const u = urlOf(s); return parts({ Address: u.href, Protocol: u.protocol.replace(':', ''), Host: u.hostname, Port: u.port || 'default', User: u.username, Path: u.pathname, Query: u.search, Hash: u.hash, Origin: u.origin }, u.search ? rows([...u.searchParams].map(([Name, Value]) => ({ Name, Value })), { wrap: true }) : null); });
const TRACK = /^(utm_\w+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|mc_[ce]id|igshid|igsh|twclid|ttclid|yclid|_hsenc|_hsmi|mkt_tok|vero_id|oly_\w+_id|ref_src|ref_url|si|spm|scm|_openstat|s_cid|cmpid|trk\w*|li_fat_id)$/i;
const cleaner = (test) => (s, v) => { let n = 0; const extra = new Set((v.more ?? '').split(/[\s,]+/).filter(Boolean)); const out = s.split('\n').map((l) => { if (!l.trim()) return l; const u = urlOf(l); for (const k of [...u.searchParams.keys()]) if (test.test(k) || extra.has(k)) { u.searchParams.delete(k); n++; } if (v.hash) u.hash = ''; return u.href; }).join('\n'); return parts(code(out), note(`${n} removed`)); };
T('url-cleaner', 'URL Cleaner', 'Remove tracking tags from links, one per line', 'https://example.com/post?id=7&utm_source=mail&fbclid=abc#top', cleaner(TRACK), { more: text('Also remove these (optional)', ''), hash: check('Remove the # part') }, { tags: 'tracking privacy' });
T('utm-cleaner', 'UTM Cleaner', 'Remove only utm_ tags from links', 'https://example.com/post?id=7&utm_source=mail&utm_medium=email', cleaner(/^utm_/i));
T('query-string-builder', 'Query String Builder', 'Build a query string from name = value lines', 'color = red\nsize = M\ntag = a b', (s, v) => { const p = new URLSearchParams(); s.split('\n').filter((l) => l.trim()).forEach((l) => { const i = l.indexOf('='); p.append((i < 0 ? l : l.slice(0, i)).trim(), i < 0 ? '' : l.slice(i + 1).trim()); }); const q = v.pct ? p.toString().replace(/\+/g, '%20') : p.toString(); return code(v.base ? v.base + (v.base.includes('?') ? '&' : '?') + q : `?${q}`); }, { base: text('Address (optional)', ''), pct: check('Spaces as %20') });
T('query-string-parser', 'Query String Parser', 'Read the values in a query string', '?color=red&size=M&tag=a+b&tag=c', (s) => { const l = [...new URLSearchParams(s.includes('?') ? s.slice(s.indexOf('?') + 1).split('#')[0] : s.trim())]; const o = { __proto__: null }; for (const [k, x] of l) o[k] = k in o ? [].concat(o[k], x) : x; return parts(rows(l.map(([Name, Value]) => ({ Name, Value })), { wrap: true }), code(JSON.stringify(o, null, 2), 'query.json')); });
tool('utm-builder', 'UTM Builder', 'Add campaign tags to a link', { url: text('Page address', 'https://example.com/sale'), source: text('Source', 'newsletter'), medium: text('Medium', 'email'), campaign: text('Campaign', 'spring_sale'), term: text('Term (optional)', ''), content: text('Content (optional)', '') }, (v) => { const u = urlOf(v.url); for (const k of ['source', 'medium', 'campaign', 'term', 'content']) if (v[k].trim()) u.searchParams.set(`utm_${k}`, v[k].trim()); return code(u.href); });

/* ---------- HTTP requests ---------- */
const q1 = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
const js = (s) => JSON.stringify(s);
const pretty = (o, pad = 2) => JSON.stringify(o, null, pad);
const jsonBody = (r) => { if (!/json/i.test(Object.entries(r.headers).find(([k]) => /^content-type$/i.test(k))?.[1] ?? '')) return undefined; try { return JSON.parse(r.body); } catch { return undefined; } };
const py = (x, pad = '    ') => (x === null ? 'None' : x === true ? 'True' : x === false ? 'False' : typeof x !== 'object' ? js(x) : Array.isArray(x) ? `[${x.map((y) => py(y, pad)).join(', ')}]` : `{\n${Object.entries(x).map(([k, y]) => `${pad}    ${js(k)}: ${py(y, `${pad}    `)}`).join(',\n')}\n${pad}}`);
const GEN = {
  curl: (r) => [`curl ${r.method === 'GET' && !r.body ? '' : `-X ${r.method} `}${q1(r.url)}`, ...Object.entries(r.headers).map(([k, x]) => `-H ${q1(`${k}: ${x}`)}`), r.user && `-u ${q1(r.user)}`, r.body && `--data-raw ${q1(r.body)}`].filter(Boolean).join(' \\\n  '),
  fetch: (r) => { const j = jsonBody(r); const hd = r.user ? { ...r.headers, Authorization: `Basic ${b64(utf8(r.user))}` } : r.headers; const o = [`method: ${js(r.method)}`, Object.keys(hd).length && `headers: ${pretty(hd).replace(/\n/g, '\n  ')}`, r.body && `body: ${j !== undefined ? `JSON.stringify(${pretty(j).replace(/\n/g, '\n  ')})` : js(r.body)}`].filter(Boolean); return `const res = await fetch(${js(r.url)}, {\n  ${o.join(',\n  ')},\n});\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`);\nconst data = await res.json();`; },
  axios: (r) => { const j = jsonBody(r); const o = [`method: ${js(r.method.toLowerCase())}`, `url: ${js(r.url)}`, Object.keys(r.headers).length && `headers: ${pretty(r.headers).replace(/\n/g, '\n  ')}`, r.user && `auth: { username: ${js(r.user.split(':')[0])}, password: ${js(r.user.split(':').slice(1).join(':'))} }`, r.body && `data: ${j !== undefined ? pretty(j).replace(/\n/g, '\n  ') : js(r.body)}`].filter(Boolean); return `import axios from 'axios';\n\nconst { data } = await axios({\n  ${o.join(',\n  ')},\n});`; },
  httpie: (r) => [`${r.body ? `echo -n ${q1(r.body)} | ` : ''}http ${r.user ? `-a ${q1(r.user)} ` : ''}${r.method} ${q1(r.url)}`, ...Object.entries(r.headers).map(([k, x]) => q1(`${k}:${x}`))].join(' \\\n  '),
  python: (r) => { const j = jsonBody(r); return `import requests\n\nres = requests.request(\n    ${[js(r.method), js(r.url), Object.keys(r.headers).length && `headers=${py(r.headers)}`, r.user && `auth=(${js(r.user.split(':')[0])}, ${js(r.user.split(':').slice(1).join(':'))})`, r.body && (j !== undefined ? `json=${py(j)}` : `data=${js(r.body)}`)].filter(Boolean).join(',\n    ')},\n)\nres.raise_for_status()\nprint(res.text)`; },
};
function shellWords(s) {
  const out = []; let cur = '', has = false;
  const wrap = (i, re) => s.slice(i, i + 3).match(re)?.[0].length ?? 0; // a line that goes on below
  for (let i = 0; i < s.length; i++) {
    const c = s[i], on = wrap(i, /^[\\^`]\r?\n/);
    if (on) i += on - 1; else if (/\s/.test(c)) { if (has) out.push(cur); cur = ''; has = false; } else if (c === '\\') { cur += s[++i] ?? ''; has = true; } else if (c === '$' && s[i + 1] === "'") { has = true; for (i += 2; i < s.length && s[i] !== "'"; i++) { if (s[i] === '\\') { const n = s[++i]; cur += { n: '\n', t: '\t', r: '\r' }[n] ?? n; } else cur += s[i]; } } else if (c === "'") { has = true; const e = s.indexOf("'", i + 1); if (e < 0) fail('A single quote is not closed.'); cur += s.slice(i + 1, e); i = e; } else if (c === '"') { has = true; for (i++; s[i] !== '"'; i++) { if (i >= s.length) fail('A double quote is not closed.'); const go = wrap(i, /^\\\r?\n/); if (go) { i += go - 1; continue; } if (s[i] === '\\' && /["\\$`]/.test(s[i + 1])) i++; cur += s[i]; } } else { cur += c; has = true; }
  }
  if (has) out.push(cur);
  return out;
}
export function parseCurl(s) {
  const w = shellWords(s.trim());
  if (!/^curl(\.exe)?$/.test(w.shift() ?? '')) fail('The command has to start with "curl".');
  const r = { method: '', url: '', headers: {}, body: '', user: '' }; const data = []; let get = false;
  const WITH = /^(-[AbeomxcwETKUyYzCrF]|--(user-agent|cookie|referer|output|max-time|proxy|cookie-jar|write-out|cert|key|cacert|connect-timeout|retry|form|resolve|interface|range))$/;
  for (let i = 0; i < w.length; i++) {
    let a = w[i], val = null;
    if (/^--[\w-]+=/.test(a)) { val = a.slice(a.indexOf('=') + 1); a = a.slice(0, a.indexOf('=')); } else if (/^-[XHdu]./.test(a)) { val = a.slice(2); a = a.slice(0, 2); }
    const take = () => val ?? w[++i] ?? '';
    if (a === '-X' || a === '--request') r.method = take().toUpperCase();
    else if (a === '-H' || a === '--header') { const x = take(); const k = x.indexOf(':'); if (k > 0) r.headers[x.slice(0, k).trim()] = x.slice(k + 1).trim(); } else if (/^(-d|--data(-raw|-binary|-ascii)?)$/.test(a)) data.push(take());
    else if (a === '--data-urlencode') { const x = take(); const k = x.indexOf('='); data.push(k < 0 ? encodeURIComponent(x) : `${x.slice(0, k + 1)}${encodeURIComponent(x.slice(k + 1))}`); } else if (a === '--json') { data.push(take()); r.headers['Content-Type'] = 'application/json'; r.headers.Accept = 'application/json'; } else if (a === '-u' || a === '--user') r.user = take();
    else if (a === '-A' || a === '--user-agent') r.headers['User-Agent'] = take(); else if (a === '-b' || a === '--cookie') r.headers.Cookie = take(); else if (a === '-e' || a === '--referer') r.headers.Referer = take();
    else if (a === '-I' || a === '--head') r.method = 'HEAD'; else if (a === '-G' || a === '--get') get = true; else if (a === '--url') r.url = take();
    else if (a === '-F' || a === '--form') fail('Form uploads (-F) can\'t be converted.');
    else if (WITH.test(a)) take(); else if (!a.startsWith('-')) r.url = a;
  }
  if (!r.url) fail('There is no address in this command.');
  if (!get) r.body = data.join('&'); else if (data.length) r.url += (r.url.includes('?') ? '&' : '?') + data.join('&');
  if (r.body && !Object.keys(r.headers).some((k) => /^content-type$/i.test(k))) r.headers['Content-Type'] = 'application/x-www-form-urlencoded';
  r.method ||= r.body ? 'POST' : 'GET';
  if (!/^[\w-]+$/.test(r.method)) fail(`"${r.method}" is not a request method.`);
  return r;
}
const TARGET = [['fetch', 'JavaScript fetch'], ['axios', 'axios'], ['python', 'Python requests'], ['httpie', 'HTTPie'], ['curl', 'cURL, tidied']];
const LANG = { fetch: 'javascript', axios: 'javascript', python: 'python', httpie: 'bash', curl: 'bash' };
T('curl-converter', 'cURL Converter', 'Turn a cURL command into code', `curl -X POST https://api.example.com/items \\\n  -H 'Content-Type: application/json' \\\n  -d '{"name":"Tea","qty":2}'`, (s, v) => codeView(GEN[v.to](parseCurl(s)), LANG[v.to]), { to: pick('Turn into', TARGET) });
const REQ = { method: pick('Method', ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'], 'POST'), url: text('Address', 'https://api.example.com/items'), headers: area('Headers, one per line', 'Content-Type: application/json\nAccept: application/json', { rows: 4 }), body: area('Body', '{"name": "Tea", "qty": 2}', { rows: 5, when: (v) => !['GET', 'HEAD'].includes(v.method) }), user: text('Basic login user:password (optional)', '') };
const request = (v) => ({ method: v.method, url: v.url, user: v.user, body: ['GET', 'HEAD'].includes(v.method) ? '' : v.body.trim(), headers: Object.fromEntries(v.headers.split('\n').filter((l) => l.includes(':')).map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()])) });
for (const [id, name, k] of [['curl-generator', 'cURL Generator', 'curl'], ['fetch-generator', 'Fetch Generator', 'fetch'], ['axios-generator', 'Axios Generator', 'axios'], ['httpie-generator', 'HTTPie Generator', 'httpie']]) tool(id, name, `Write a request with ${name.split(' ')[0]}. This app only writes it and never sends it`, REQ, (v) => codeView(GEN[k](request(v)), LANG[k]), { ...even, tags: 'http api request' });
const STATUS = `100 Continue|The server got the headers. Send the body.
101 Switching Protocols|The server agrees to change protocol, for example to WebSocket.
103 Early Hints|Links the browser can load before the real answer arrives.
200 OK|It worked.
201 Created|It worked and something new was made.
202 Accepted|The request was taken and will be handled later.
204 No Content|It worked and there is nothing to show.
206 Partial Content|Only the requested part of the file follows.
301 Moved Permanently|The page has a new address for good.
302 Found|The page is at another address for now.
303 See Other|Get the result from another address with GET.
304 Not Modified|Your stored copy is still current.
307 Temporary Redirect|Like 302, and the method must stay the same.
308 Permanent Redirect|Like 301, and the method must stay the same.
400 Bad Request|The server can't understand the request.
401 Unauthorized|You need to sign in first.
402 Payment Required|Reserved. Some APIs use it for unpaid plans.
403 Forbidden|You are known, but not allowed to do this.
404 Not Found|There is nothing at this address.
405 Method Not Allowed|This address doesn't accept that method.
406 Not Acceptable|The server has no version in a format you accept.
407 Proxy Authentication Required|Sign in to the proxy first.
408 Request Timeout|The client took too long to send the request.
409 Conflict|The request clashes with the current state, such as an edit conflict.
410 Gone|It was here and has been removed for good.
411 Length Required|The Content-Length header is missing.
412 Precondition Failed|A condition in the headers was not met.
413 Content Too Large|The body is bigger than the server allows.
414 URI Too Long|The address is too long.
415 Unsupported Media Type|The server doesn't accept this body format.
416 Range Not Satisfiable|The requested part lies outside the file.
417 Expectation Failed|The Expect header can't be met.
418 I'm a teapot|A joke from 1998 that stayed.
421 Misdirected Request|This server can't answer for that host.
422 Unprocessable Content|The format is right but the content isn't valid.
423 Locked|The resource is locked.
424 Failed Dependency|An earlier request it depends on failed.
425 Too Early|The server won't risk a request that could be replayed.
426 Upgrade Required|Use another protocol version.
428 Precondition Required|The request must be conditional.
429 Too Many Requests|You are sending too fast. Wait and try again.
431 Request Header Fields Too Large|The headers are too big.
451 Unavailable For Legal Reasons|Blocked because of a legal demand.
500 Internal Server Error|The server failed. The cause is on its side.
501 Not Implemented|The server doesn't support this method.
502 Bad Gateway|A server behind this one gave a bad answer.
503 Service Unavailable|The server is overloaded or down for maintenance.
504 Gateway Timeout|A server behind this one didn't answer in time.
505 HTTP Version Not Supported|The server doesn't support this HTTP version.
507 Insufficient Storage|The server has no space left.
508 Loop Detected|The server found an endless loop.
511 Network Authentication Required|Sign in to the network first, as on hotel Wi-Fi.`;
lookup('http-status', 'HTTP Status Codes', 'What every status code means', STATUS.split('\n').map((l) => { const [a, b] = l.split('|'); return { Code: a.slice(0, 3), Name: a.slice(4), Meaning: b }; }), '404 500');
lookup('http-headers-reference', 'HTTP Headers Reference', 'What common request and response headers do', `Accept|Request|Formats the client can read|application/json
Accept-Encoding|Request|Compression the client can read|gzip, br
Accept-Language|Request|Languages the user prefers|en-GB, en;q=0.8
Access-Control-Allow-Origin|Response|Which sites may read the answer (CORS)|https://example.com
Access-Control-Allow-Methods|Response|Methods other sites may use|GET, POST
Access-Control-Allow-Headers|Response|Headers other sites may send|Content-Type
Authorization|Request|Proof of who you are|Bearer <token>
Cache-Control|Both|How long and where a copy may be kept|max-age=3600
Connection|Both|Keep the connection open or close it|keep-alive
Content-Disposition|Response|Show the file or download it under a name|attachment; filename="a.pdf"
Content-Encoding|Both|How the body is compressed|gzip
Content-Length|Both|Size of the body in bytes|348
Content-Security-Policy|Response|What a page may load and run|default-src 'self'
Content-Type|Both|Format of the body|application/json; charset=utf-8
Cookie|Request|Cookies the server set earlier|id=abc
ETag|Response|Fingerprint of this version|"33a64df5"
Host|Request|Which site on the server you want|example.com
If-Modified-Since|Request|Only send it if it changed since then|Wed, 21 Oct 2015 07:28:00 GMT
If-None-Match|Request|Only send it if the fingerprint differs|"33a64df5"
Last-Modified|Response|When the content last changed|Wed, 21 Oct 2015 07:28:00 GMT
Location|Response|Where to go next|/items/42
Origin|Request|The site that makes the request|https://example.com
Permissions-Policy|Response|Browser features the page may use|camera=()
Range|Request|Ask for a part of a file|bytes=0-1023
Referer|Request|The page the user came from|https://example.com/
Referrer-Policy|Response|How much of the address is passed on|no-referrer
Retry-After|Response|How long to wait before trying again|120
Server|Response|Name of the server software|nginx
Set-Cookie|Response|Store a cookie|id=abc; HttpOnly; Secure; SameSite=Lax
Strict-Transport-Security|Response|Always use HTTPS from now on|max-age=31536000
Transfer-Encoding|Both|How the body is sent|chunked
User-Agent|Request|Name and version of the client|Mozilla/5.0 …
Vary|Response|Which request headers change the answer|Accept-Encoding
WWW-Authenticate|Response|How to sign in|Basic realm="Staff"
X-Content-Type-Options|Response|Don't guess the file type|nosniff
X-Forwarded-For|Request|The original address behind a proxy|203.0.113.7
X-Frame-Options|Response|Whether other pages may embed this one|DENY`.split('\n').map((l) => { const [Header, Used, Meaning, Example] = l.split('|'); return { Header, 'Used in': Used, Meaning, Example }; }));
lookup('mime-lookup', 'MIME Type Lookup', 'Find the MIME type of a file ending, or the other way round', async () => Object.entries(await (await fetch('/lib/mime-db/db.json')).json()).filter(([, x]) => x.extensions).map(([k, x]) => ({ Type: k, Endings: x.extensions.map((e) => `.${e}`).join(' '), Compressible: x.compressible === undefined ? '' : x.compressible ? 'yes' : 'no' })), 'content type extension');
lookup('git-commands', 'Git Commands', 'The Git command for what you want to do', `Start|Make a repository here|git init
Start|Copy a repository|git clone <url>
Start|Set your name|git config --global user.name "Name"
Save|See what changed|git status
Save|See the changed lines|git diff
Save|See the lines ready to commit|git diff --staged
Save|Get a file ready to commit|git add <file>
Save|Pick changes piece by piece|git add -p
Save|Commit|git commit -m "Message"
Save|Fix the last commit (before pushing)|git commit --amend
Branches|List branches|git branch
Branches|Make a branch and switch to it|git switch -c <name>
Branches|Switch branch|git switch <name>
Branches|Merge a branch into this one|git merge <name>
Branches|Replay your commits on top of main|git rebase main
Branches|Delete a merged branch|git branch -d <name>
Branches|Take one commit from elsewhere|git cherry-pick <commit>
Share|Get news without merging|git fetch
Share|Get and merge|git pull
Share|Send your commits|git push
Share|Send a new branch|git push -u origin <name>
Share|See the remotes|git remote -v
Look back|Short history|git log --oneline --graph
Look back|Who wrote each line|git blame <file>
Look back|See one commit|git show <commit>
Look back|Find the commit that broke it|git bisect start
Look back|Search in the history|git log -S "text"
Undo|Unstage a file|git restore --staged <file>
Undo|Throw away changes in a file (can't be undone)|git restore <file>
Undo|Undo a commit with a new one|git revert <commit>
Undo|Undo the last commit, keep the changes|git reset --soft HEAD~1
Undo|Find lost commits|git reflog
Set aside|Put changes away|git stash
Set aside|Get them back|git stash pop
Tags|Tag this version|git tag v1.0.0
Tags|Send the tags|git push --tags`.split('\n').map((l) => { const [Topic, Goal, Command] = l.split('|'); return { Topic, 'What you want': Goal, Command }; }));
const CTRL = 'NUL SOH STX ETX EOT ENQ ACK BEL BS TAB LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US'.split(' ');
lookup('ascii-table', 'ASCII Table', 'All 128 characters with their numbers', range(128, (i) => ({ Decimal: String(i), Hex: i.toString(16).toUpperCase().padStart(2, '0'), Octal: i.toString(8).padStart(3, '0'), Binary: i.toString(2).padStart(8, '0'), Character: CTRL[i] ?? (i === 32 ? 'space' : i === 127 ? 'DEL' : String.fromCharCode(i)) })));

/* ---------- this computer ---------- */
function ua(s) {
  const v = (re) => s.match(re)?.[1];
  const b = [['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/], ['Samsung Internet', /SamsungBrowser\/([\d.]+)/], ['Electron app', /Electron\/([\d.]+)/], ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/], ['Safari', /Version\/([\d.]+).*Safari/], ['Internet Explorer', /(?:MSIE |rv:)([\d.]+)/]].find(([, re]) => re.test(s));
  const os = /Windows NT 10/.test(s) ? 'Windows 10 or 11' : /Windows NT ([\d.]+)/.test(s) ? `Windows NT ${v(/Windows NT ([\d.]+)/)}` : /iPhone|iPad/.test(s) ? `iOS ${(v(/OS ([\d_]+)/) ?? '').replace(/_/g, '.')}` : /Android/.test(s) ? `Android ${v(/Android ([\d.]+)/) ?? ''}` : /Mac OS X/.test(s) ? `macOS ${(v(/Mac OS X ([\d_.]+)/) ?? '').replace(/_/g, '.')}` : /CrOS/.test(s) ? 'ChromeOS' : /Linux/.test(s) ? 'Linux' : 'Unknown';
  return { Browser: b ? `${b[0]} ${s.match(b[1])[1]}` : 'Unknown', System: os.trim(), Device: /iPad|Tablet/.test(s) ? 'Tablet' : /Mobi|iPhone/.test(s) ? 'Phone' : /bot|crawl|spider/i.test(s) ? 'Bot' : 'Computer', Engine: /Gecko\/\d/.test(s) ? 'Gecko' : /Chrome|CriOS/.test(s) ? 'Blink' : /AppleWebKit/.test(s) ? 'WebKit' : 'Unknown', Processor: /arm64|aarch64/i.test(s) ? 'ARM, 64-bit' : /x64|x86_64|Win64|WOW64/i.test(s) ? 'x86, 64-bit' : 'Not stated' };
}
T('user-agent', 'User Agent Parser', 'Read the browser, system and device from a user agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', (s) => ua(s));
tool('browser-info', 'Browser Info', 'What this PC reports about its screen, language and hardware', {}, async () => { const g = document.createElement('canvas').getContext('webgl'); const x = g?.getExtension('WEBGL_debug_renderer_info'); const est = await navigator.storage.estimate(); return { Engine: `Chromium ${navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1]}`, Screen: `${screen_.width} × ${screen_.height}`, 'Window inside': `${innerWidth} × ${innerHeight}`, 'Pixel density': devicePixelRatio, 'Color depth': `${screen_.colorDepth} bit`, Languages: navigator.languages.join(', '), 'Time zone': Intl.DateTimeFormat().resolvedOptions().timeZone, 'Processor threads': navigator.hardwareConcurrency, 'Memory (rounded)': `${navigator.deviceMemory} GB`, Graphics: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'Not available', 'Touch points': navigator.maxTouchPoints, 'Dark mode': matchMedia('(prefers-color-scheme: dark)').matches ? 'yes' : 'no', 'Reduced motion': matchMedia('(prefers-reduced-motion: reduce)').matches ? 'yes' : 'no', 'Storage used by this app': size(est.usage ?? 0), 'User agent': navigator.userAgent }; }, { layout: 'stack' });
const screen_ = window.screen;
screen('keyboard-tester', 'Keyboard Tester', 'Press keys and see that every one works', (root) => {
  const ROWS = ['Escape F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 PrintScreen ScrollLock Pause', 'Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace Insert Home PageUp NumLock NumpadDivide NumpadMultiply NumpadSubtract', 'Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash Delete End PageDown Numpad7 Numpad8 Numpad9 NumpadAdd', 'CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter Numpad4 Numpad5 Numpad6', 'ShiftLeft IntlBackslash KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight ArrowUp Numpad1 Numpad2 Numpad3 NumpadEnter', 'ControlLeft MetaLeft AltLeft Space AltRight MetaRight ContextMenu ControlRight ArrowLeft ArrowDown ArrowRight Numpad0 NumpadDecimal'];
  const NAMES = { Escape: 'Esc', PrintScreen: 'PrtSc', ScrollLock: 'ScrLk', Backspace: '⌫', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn', NumLock: 'Num', Delete: 'Del', CapsLock: 'Caps', ContextMenu: 'Menu', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', NumpadDivide: 'N /', NumpadMultiply: 'N *', NumpadSubtract: 'N −', NumpadAdd: 'N +', NumpadDecimal: 'N .', NumpadEnter: 'N ↵', MetaLeft: 'Win', MetaRight: 'Win', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', ShiftLeft: 'Shift', ShiftRight: 'Shift', IntlBackslash: '< >', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/' };
  const label = (c) => NAMES[c] ?? c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'N ');
  // The letters on the keys of this PC's keyboard, where Windows tells them.
  navigator.keyboard?.getLayoutMap().then((m) => m.forEach((v, c) => { if (keys[c]) keys[c].textContent = v.toUpperCase(); })).catch(() => {});
  const keys = {};
  const board = h('div', { class: 'panel', style: { overflowX: 'auto' } }, ROWS.map((r) => h('div', { style: { display: 'flex', gap: '4px', marginBottom: '4px' } }, r.split(' ').map((c) => (keys[c] = h('div', { class: 'mono', style: { flex: c === 'Space' ? '6 1 0' : '1 1 0', minWidth: '34px', padding: '.55rem .2rem', textAlign: 'center', border: '1px solid var(--soft)', fontSize: '.68rem', whiteSpace: 'nowrap', overflow: 'hidden' } }, label(c)))))));
  const info = h('div', { class: 'panel out' }, h('p', { class: 'muted' }, 'Press any key. Tested keys stay coloured. The Windows key and some media keys may be taken by Windows.'));
  let n = 0;
  const seen = new Set();
  const down = (e) => { e.preventDefault(); const k = keys[e.code]; seen.add(e.code); if (k) k.style.background = 'var(--accent)'; if (!e.repeat) n++; info.replaceChildren(h('table', { class: 'kv' }, h('tbody', {}, Object.entries({ Key: e.key === ' ' ? 'Space' : e.key, 'Physical key': e.code, 'Old key number': e.keyCode, Held: [e.ctrlKey && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt', e.metaKey && 'Windows'].filter(Boolean).join(' + ') || 'none', 'Different keys tested': seen.size, Presses: n }).map(([a, b]) => h('tr', {}, h('th', {}, a), h('td', {}, String(b))))))); };
  const up = (e) => { e.preventDefault(); if (keys[e.code]) keys[e.code].style.background = 'color-mix(in srgb, var(--good) 35%, transparent)'; };
  addEventListener('keydown', down, true); addEventListener('keyup', up, true);
  root.append(h('div', { class: 'studio' }, board, info));
  return () => { removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); };
});

/* ---------- Git helpers and versions ---------- */
const IGNORE = { Node: 'node_modules/\ndist/\nbuild/\n.env\n.env.*\n!.env.example\n*.log\ncoverage/\n.cache/', Python: '__pycache__/\n*.py[cod]\n.venv/\nvenv/\n*.egg-info/\n.pytest_cache/\n.mypy_cache/\n.ipynb_checkpoints/\n.env', Java: 'target/\nbuild/\n.gradle/\n*.class\n*.jar\n!gradle-wrapper.jar', Rust: 'target/', Go: 'bin/\n*.exe\n*.test\n*.out\nvendor/', 'C and C++': '*.o\n*.obj\n*.exe\n*.dll\n*.so\n*.a\n*.lib\n*.pdb\nbuild/\nCMakeFiles/\nCMakeCache.txt', '.NET': 'bin/\nobj/\n*.user\n.vs/\npackages/', Unity: '[Ll]ibrary/\n[Tt]emp/\n[Oo]bj/\n[Bb]uild/\n[Bb]uilds/\n[Ll]ogs/\n[Uu]ser[Ss]ettings/\n*.csproj\n*.sln', Windows: 'Thumbs.db\nDesktop.ini\n$RECYCLE.BIN/', macOS: '.DS_Store\n.AppleDouble\n._*', Linux: '*~\n.directory\n.Trash-*', 'VS Code': '.vscode/*\n!.vscode/settings.json\n!.vscode/extensions.json', JetBrains: '.idea/\n*.iml' };
tool('gitignore-generator', '.gitignore Generator', 'Pick what you use and get the file', { ...Object.fromEntries(Object.keys(IGNORE).map((k, i) => [k, check(k, i === 0 || k === 'Windows')])), more: area('Your own lines (optional)', '', { rows: 3 }) }, (v) => { const out = [...Object.keys(IGNORE).filter((k) => v[k]).map((k) => `# ${k}\n${IGNORE[k]}`), v.more.trim() && `# Own\n${v.more.trim()}`].filter(Boolean).join('\n\n'); return out ? code(`${out}\n`, '.gitignore') : note('Tick at least one.'); });
const KIND = [['feat', 'feat: new feature'], ['fix', 'fix: bug fix'], ['docs', 'docs: documentation'], ['style', 'style: formatting only'], ['refactor', 'refactor: same behaviour, new code'], ['perf', 'perf: faster'], ['test', 'test: tests'], ['build', 'build: build or dependencies'], ['ci', 'ci: automation'], ['chore', 'chore: everything else'], ['revert', 'revert: undo a commit']];
tool('conventional-commit', 'Conventional Commit', 'Write a commit message in the standard form', { type: pick('Type', KIND), scope: text('Area (optional)', ''), msg: text('What it does', 'add dark theme'), body: area('Why (optional)', '', { rows: 4 }), brk: text('What it breaks (optional)', ''), ref: text('Closes issue (optional)', '') }, (v) => { const head = `${v.type}${v.scope ? `(${v.scope.trim()})` : ''}${v.brk ? '!' : ''}: ${v.msg.trim().replace(/\.$/, '')}`; return parts(code([head, v.body.trim(), [v.brk && `BREAKING CHANGE: ${v.brk}`, v.ref && `Closes #${v.ref.replace(/^#/, '')}`].filter(Boolean).join('\n')].filter(Boolean).join('\n\n')), head.length > 72 ? note(`The first line has ${head.length} characters. Keep it under 72.`) : null); });
tool('git-branch-name', 'Git Branch Name', 'Turn a title into a tidy branch name', { type: pick('Type', ['feature', 'fix', 'hotfix', 'release', 'docs', 'refactor', 'chore', ['', 'none']]), id: text('Ticket (optional)', ''), title: text('Title', 'Add dark theme to settings page'), max: numb('Longest length', 60, { min: 10 }) }, (v) => { const name = `${v.type ? `${v.type}/` : ''}${v.id.trim() ? `${v.id.trim().replace(/[^\w-]+/g, '-')}-` : ''}${slug(v.title)}`.slice(0, v.max || 60).replace(/[-/.]+$/, ''); return parts(code(name), code(`git switch -c ${name}`)); });
const SEMVER = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
const semver = (s) => { const m = s.trim().match(SEMVER); return m ? { n: m.slice(1, 4).map(Number), pre: m[4]?.split('.') ?? [], build: m[5] ?? '' } : fail(`"${s}" is not a version like 1.4.2 or 1.4.2-beta.1.`); };
export function semCompare(a, b) {
  for (let i = 0; i < 3; i++) if (a.n[i] !== b.n[i]) return Math.sign(a.n[i] - b.n[i]);
  if (!a.pre.length || !b.pre.length) return Math.sign(b.pre.length - a.pre.length) * (a.pre.length || b.pre.length ? 1 : 0);
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i];
    if (x === undefined) return -1; if (y === undefined) return 1; if (x === y) continue;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    return nx && ny ? Math.sign(x - y) : nx ? -1 : ny ? 1 : x < y ? -1 : 1;
  }
  return 0;
}
tool('semver-calculator', 'SemVer Calculator', 'Work out the next version number', { v: text('Current version', '1.4.2'), pre: text('Pre-release name', 'beta') }, (v) => { const { n: [a, b, c], pre } = semver(v.v); const same = pre.length && pre[0] === v.pre; const last = +pre.at(-1); return { 'Patch (a fix)': pre.length ? `${a}.${b}.${c}` : `${a}.${b}.${c + 1}`, 'Minor (a new feature)': pre.length && !c ? `${a}.${b}.0` : `${a}.${b + 1}.0`, 'Major (something breaks)': pre.length && !b && !c ? `${a}.0.0` : `${a + 1}.0.0`, 'Next pre-release': same && Number.isInteger(last) ? `${a}.${b}.${c}-${[...pre.slice(0, -1), last + 1].join('.')}` : `${a}.${b}.${pre.length ? c : c + 1}-${v.pre}.0` }; });
tool('semver-parser', 'SemVer Parser', 'Read a version number, or sort several', { list: area('Versions, one per line', '1.4.2\n1.10.0\n1.10.0-beta.2\n1.10.0-beta.11') }, (v) => { const l = v.list.split('\n').map((x) => x.trim()).filter(Boolean).map((s) => ({ s, ...semver(s) })).sort((a, b) => semCompare(b, a)); return parts(note(`Newest: ${l[0]?.s ?? '–'}`), rows(l.map((x) => ({ Version: x.s, Major: x.n[0], Minor: x.n[1], Patch: x.n[2], 'Pre-release': x.pre.join('.'), Build: x.build })))); }, even);
T('github-url-parser', 'GitHub URL Parser', 'Read the owner, repository, branch and file from a link', 'https://github.com/electron/electron/blob/main/docs/README.md#L10-L20', (s) => { const ssh = s.trim().match(/^git@github\.com:([^/]+)\/(.+?)(?:\.git)?$/); const u = ssh ? null : urlOf(s); if (u && !/(^|\.)github(usercontent)?\.com$/.test(u.hostname)) fail('That is not a GitHub link.'); const p = ssh ? [ssh[1], ssh[2]] : u.pathname.split('/').filter(Boolean); if (p.length < 1) fail('The link has no owner.'); const [owner, repoRaw, kind, ref, ...rest] = p; const repo = repoRaw?.replace(/\.git$/, ''); const path = rest.join('/'); const o = { Owner: owner, Repository: repo ?? '', Kind: { blob: 'File', tree: 'Folder', issues: 'Issue', pull: 'Pull request', commit: 'Commit', releases: 'Release' }[kind] ?? (repo ? 'Repository' : 'Profile') }; if (kind === 'blob' || kind === 'tree') { o['Branch or commit'] = ref; o.Path = path; if (kind === 'blob') o['Raw file'] = `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`; } else if (ref) o.Number = ref; if (u?.hash) o.Lines = u.hash.slice(1); if (repo) { o['Clone (HTTPS)'] = `https://github.com/${owner}/${repo}.git`; o['Clone (SSH)'] = `git@github.com:${owner}/${repo}.git`; } return o; });

/* ---------- SQL and mock data ---------- */
export const sqlValue = (x) => (x === null || x === undefined ? 'NULL' : JSON.isRawJSON(x) ? x.rawJSON : typeof x === 'number' || typeof x === 'boolean' ? String(x).toUpperCase() : typeof x === 'object' ? `'${JSON.stringify(x).replace(/'/g, "''")}'` : `'${String(x).replace(/'/g, "''")}'`);
export const quoteName = (s, q) => (q === '[' ? `[${s.replace(/]/g, ']]')}]` : q ? q + s.replaceAll(q, q + q) + q : /^[A-Za-z_]\w*$/.test(s) ? s : `"${s.replace(/"/g, '""')}"`);
export const QUOTE = { q: pick('Names in', [['', 'Plain'], ['"', '"double quotes"'], ['`', '`backticks` (MySQL)'], ['[', '[brackets] (SQL Server)']]) };
export function toSql(list, table, { q = '', batch = 100, create = false } = {}) {
  if (!list.length) fail('There are no rows.');
  const cols = [...new Set(list.flatMap((r) => Object.keys(r)))];
  const type = (c) => { const v = list.map((r) => own(r, c)).filter((x) => x !== null && x !== undefined); return v.length && v.every((x) => Number.isInteger(x) || (JSON.isRawJSON(x) && /^-?\d+$/.test(x.rawJSON))) ? 'BIGINT' : v.length && v.every((x) => kind(x) === 'number') ? 'DECIMAL(18, 6)' : v.length && v.every((x) => typeof x === 'boolean') ? 'BOOLEAN' : 'TEXT'; };
  const n = quoteName(table, q), names = cols.map((c) => quoteName(c, q)).join(', ');
  const out = create ? [`CREATE TABLE ${n} (\n${cols.map((c) => `  ${quoteName(c, q)} ${type(c)}`).join(',\n')}\n);`] : [];
  for (let i = 0; i < list.length; i += batch) out.push(`INSERT INTO ${n} (${names}) VALUES\n${list.slice(i, i + batch).map((r) => `  (${cols.map((c) => sqlValue(own(r, c))).join(', ')})`).join(',\n')};`);
  return out.join('\n\n');
}
T('sql-insert-generator', 'SQL Insert Generator', 'Write INSERT statements from JSON or a table of values', '[{"id": 1, "name": "Tea", "price": 3.5}, {"id": 2, "name": "O\'Neil mug", "price": null}]', async (s, v) => { let list; if (/^\s*[[{]/.test(s)) list = [].concat(parseJson(s)); else { const P = await umd('/lib/papaparse/papaparse.min.js', 'Papa'); list = P.parse(s.trim(), { header: true, dynamicTyping: true, skipEmptyLines: true }).data; } return codeView(toSql(list, v.table, { q: v.q, create: v.create }), 'sql', 'insert.sql'); }, { table: text('Table name', 'items'), ...QUOTE, create: check('Also create the table') });
T('sql-in-clause', 'SQL IN Clause', 'Turn a list into an IN (...) clause', '1001\n1002\n1002\nA-17', (s, v) => { let l = s.split(/[\n,;\t]+/).map((x) => x.trim().replace(/^(['"])(.*)\1$/, '$2')).filter(Boolean); const n = l.length; if (v.uniq) l = [...new Set(l)]; const nums = !v.str && l.every((x) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(x)); return parts(code(`${v.col} ${v.not ? 'NOT ' : ''}IN (${l.map((x) => (nums ? x : `'${x.replace(/'/g, "''")}'`)).join(', ')})`), note(`${l.length} values${n > l.length ? `, ${n - l.length} duplicates removed` : ''}`)); }, { col: text('Column', 'id'), uniq: check('No duplicates', true), str: check('Always quote values'), not: check('NOT IN') });
tool('mock-json', 'Mock JSON', 'Make sample JSON with the fields you name', { schema: area('Fields, one per line (name: type)', SCHEMA, { hint: TYPE_HINT }), n: numb('How many', 5, { min: 1, max: 100000 }) }, (v) => code(JSON.stringify(mock(v.schema, v.n), null, 2), 'mock.json'), { ...even, go: 'Generate', tags: 'fake test data' });

/* ---------- playgrounds ---------- */
screen('html-playground', 'HTML Playground', 'Write HTML, CSS and JavaScript and see the page live', playground('html'), { tags: 'code editor' });
screen('css-playground', 'CSS Playground', 'Try CSS on a small page and see it change', playground('css'), { tags: 'code editor' });
screen('javascript-playground', 'JavaScript Playground', 'Run JavaScript and read its console output', playground('js'), { tags: 'code editor js' });

/* ---------- networks ---------- */
export const ip4 = (s) => { const m = s.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m || m.slice(1).some((x) => +x > 255)) fail(`"${s.trim()}" is not an IPv4 address.`); return m.slice(1).reduce((a, x) => a * 256 + +x, 0); };
export const dot = (n) => [24, 16, 8, 0].map((b) => Math.floor(n / 2 ** b) % 256).join('.');
const prefix = (p, max) => (p === undefined ? max : /^\d+$/.test(p) ? +p : NaN);
const cidr = (s) => { const [a, p, more] = s.trim().split('/'); if (more !== undefined) fail('Write one address and one prefix, such as 10.0.0.5/24.'); const ip = ip4(a); let bits = prefix(p, 32); if (p?.includes('.')) { const m = ip4(p); bits = m.toString(2).padStart(32, '0').indexOf('0'); if (bits < 0) bits = 32; if (m !== 2 ** 32 - 2 ** (32 - bits)) fail(`${p} is not a subnet mask.`); } if (!Number.isInteger(bits) || bits < 0 || bits > 32) fail('The prefix has to be 0 to 32.'); const n = 2 ** (32 - bits); return { ip, bits, size: n, net: Math.floor(ip / n) * n }; };
const kindOf = (n) => [['10.0.0.0/8', 'Private'], ['172.16.0.0/12', 'Private'], ['192.168.0.0/16', 'Private'], ['127.0.0.0/8', 'This computer (loopback)'], ['169.254.0.0/16', 'Link-local'], ['100.64.0.0/10', 'Shared by providers (CGNAT)'], ['224.0.0.0/4', 'Multicast'], ['240.0.0.0/4', 'Reserved']].find(([c]) => { const x = cidr(c); return n >= x.net && n < x.net + x.size; })?.[1] ?? 'Public';
const usable = (c) => (c.bits >= 31 ? [c.net, c.net + c.size - 1, c.size] : [c.net + 1, c.net + c.size - 2, c.size - 2]);
tool('subnet-calculator', 'Subnet Calculator', 'Network, broadcast and host range of an IPv4 subnet', { c: text('Address and prefix', '192.168.1.130/26', { hint: 'Such as 10.0.0.5/24 or 10.0.0.5/255.255.255.0' }) }, (v) => { const c = cidr(v.c), [a, b, n] = usable(c); return { Network: `${dot(c.net)}/${c.bits}`, Mask: dot(2 ** 32 - c.size), 'Wildcard mask': dot(c.size - 1), 'First host': dot(a), 'Last host': dot(b), Broadcast: c.bits >= 31 ? 'none' : dot(c.net + c.size - 1), 'Usable hosts': n, 'All addresses': c.size, Kind: kindOf(c.ip), 'Mask in binary': (2 ** 32 - c.size).toString(2).padStart(32, '0').replace(/.{8}(?=.)/g, '$&.') }; }, { tags: 'network ip cidr' });
tool('cidr-splitter', 'CIDR Splitter', 'Cut a network into smaller ones', { c: text('Network', '10.0.0.0/22'), p: numb('New prefix', 24, { min: 1, max: 32 }) }, (v) => { const c = cidr(v.c); if (!(v.p >= c.bits && v.p <= 32)) fail(`The new prefix has to be between ${c.bits} and 32.`); const n = 2 ** (v.p - c.bits), s = 2 ** (32 - v.p); if (n > 65536) fail(`That would make ${num(n)} networks. The limit here is 65,536.`); return parts(note(`${num(n)} networks with ${num(s)} addresses each`), rows(range(n, (i) => { const x = cidr(`${dot(c.net + i * s)}/${v.p}`), [a, b] = usable(x); return { '#': i + 1, Network: `${dot(x.net)}/${v.p}`, 'First host': dot(a), 'Last host': dot(b) }; }))); });
export function rangeToCidr(a, b) { const out = []; if (b < a) fail('The end comes before the start.'); while (a <= b) { let bits = 32; while (bits > 0 && a % 2 ** (33 - bits) === 0 && a + 2 ** (33 - bits) - 1 <= b) bits--; out.push(`${dot(a)}/${bits}`); a += 2 ** (32 - bits); } return out; }
tool('ip-range-to-cidr', 'IP Range to CIDR', 'The smallest list of networks that covers a range', { a: text('First address', '192.168.1.10'), b: text('Last address', '192.168.1.40') }, (v) => { const l = rangeToCidr(ip4(v.a), ip4(v.b)); return parts(code(l.join('\n')), note(`${num(ip4(v.b) - ip4(v.a) + 1)} addresses in ${l.length} network${l.length === 1 ? '' : 's'}`)); });
export function ip6(s) { let t = s.trim().split('%')[0]; const v4 = t.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/); if (v4) { const n = ip4(v4[2]); t = `${v4[1]}${Math.floor(n / 65536).toString(16)}:${(n % 65536).toString(16)}`; } const h2 = t.split('::'); const bad = () => fail(`"${s.trim()}" is not an IPv6 address.`); if (h2.length > 2) bad(); const l = h2[0] ? h2[0].split(':') : [], r = h2[1] ? h2[1].split(':') : []; const gap = 8 - l.length - r.length; if (h2.length === 2 ? gap < 1 : gap !== 0) bad(); const all = [...l, ...Array(h2.length === 2 ? gap : 0).fill('0'), ...r]; if (all.some((x) => !/^[0-9a-f]{1,4}$/i.test(x))) bad(); return all.reduce((a, x) => (a << 16n) | BigInt(parseInt(x, 16)), 0n); }
const full6 = (n) => n.toString(16).padStart(32, '0').match(/.{4}/g);
export const short6 = (n) => { const g = full6(n).map((x) => parseInt(x, 16).toString(16)); let best = [-1, 1]; for (let i = 0; i < 8; i++) { let j = i; while (g[j] === '0') j++; if (j - i > best[1]) best = [i, j - i]; } return best[0] < 0 ? g.join(':') : `${g.slice(0, best[0]).join(':')}::${g.slice(best[0] + best[1]).join(':')}`; };
tool('ipv6-calculator', 'IPv6 Calculator', 'Expand, shorten and split IPv6 addresses', { c: text('Address, with or without a prefix', '2001:db8::a:1/64') }, (v) => { const [a, p, more] = v.c.trim().split('/'); if (more !== undefined) fail('Write one address and one prefix.'); const n = ip6(a), bits = prefix(p, 128); if (!Number.isInteger(bits) || bits < 0 || bits > 128) fail('The prefix has to be 0 to 128.'); const hostBits = BigInt(128 - bits), net = (n >> hostBits) << hostBits, last = net + (1n << hostBits) - 1n; const top = Number(n >> 112n); return { Short: short6(n), Full: full6(n).join(':'), Network: `${short6(net)}/${bits}`, 'First address': short6(net), 'Last address': short6(last), Addresses: (1n << hostBits).toLocaleString('en-US'), Kind: n === 1n ? 'This computer (loopback)' : n === 0n ? 'Unspecified' : (top & 0xffc0) === 0xfe80 ? 'Link-local' : (top & 0xfe00) === 0xfc00 ? 'Private (unique local)' : (top & 0xff00) === 0xff00 ? 'Multicast' : n >> 96n === 0x20010db8n ? 'Documentation' : (top & 0xe000) === 0x2000 ? 'Public' : 'Reserved', 'Reverse DNS name': `${full6(n).join('').split('').reverse().join('.')}.ip6.arpa` }; });
tool('ip-converter', 'IP Converter', 'An IPv4 address as a number, hex, binary and IPv6', { a: text('Address or number', '192.168.1.1') }, (v) => { const s = v.a.trim(); const n = /^\d+$/.test(s) ? Number(s) : /^0x[0-9a-f]+$/i.test(s) ? parseInt(s, 16) : ip4(s); if (n > 2 ** 32 - 1) fail('That number is too big for an IPv4 address.'); const x = n.toString(16).padStart(8, '0'); return { Address: dot(n), Decimal: String(n), Hex: `0x${x.toUpperCase()}`, Binary: n.toString(2).padStart(32, '0').replace(/.{8}(?=.)/g, '$&.'), Octal: dot(n).split('.').map((o) => `0${(+o).toString(8)}`).join('.'), 'As IPv6': `::ffff:${x.slice(0, 4).replace(/^0{1,3}/, '')}:${x.slice(4).replace(/^0{1,3}/, '')}`, 'Reverse DNS name': `${dot(n).split('.').reverse().join('.')}.in-addr.arpa`, Kind: kindOf(n) }; });
const WHO = [['u', 'Owner'], ['g', 'Group'], ['o', 'Others']], CAN = [['r', 'read', 4], ['w', 'write', 2], ['x', 'run', 1]];
tool('chmod-calculator', 'Chmod Calculator', 'Linux file permissions as a number and as letters', { mode: pick('Enter as', [['box', 'Tick boxes'], ['text', 'Number or letters']]), t: text('Value', '755', { hint: 'Such as 644 or rwxr-xr-x', when: (v) => v.mode === 'text' }), ...Object.fromEntries(WHO.flatMap(([a, A]) => CAN.map(([b, B]) => [a + b, check(`${A}: ${B}`, b === 'r' || (b === 'x') || a + b === 'uw', { when: (v) => v.mode === 'box' })]))) }, (v) => {
  let d;
  if (v.mode === 'box') d = WHO.map(([a]) => CAN.reduce((n, [b, , w]) => n + (v[a + b] ? w : 0), 0));
  else { const s = v.t.trim(); if (/^0?[0-7]{3}$/.test(s)) d = [...s.slice(-3)].map(Number); else if (/^-?([r-][w-][x-]){3}$/.test(s)) d = s.slice(-9).match(/.../g).map((x) => (x[0] === 'r' ? 4 : 0) + (x[1] === 'w' ? 2 : 0) + (x[2] === 'x' ? 1 : 0)); else fail('Use three digits from 0 to 7, or nine letters such as rwxr-xr-x.'); }
  const say = (n) => CAN.filter(([, , w]) => n & w).map(([, b]) => b).join(', ') || 'nothing';
  return { Number: d.join(''), Letters: d.map((n) => CAN.map(([b, , w]) => (n & w ? b : '-')).join('')).join(''), Command: `chmod ${d.join('')} file`, Owner: say(d[0]), Group: say(d[1]), Others: say(d[2]) };
});

/* ---------- code as a picture, raw bytes ---------- */
const SKIN = { Nocturne: ['#0d1120', '#eef1f8', { kw: '#f2619a', str: '#7ee0a3', num: '#e5c07b', com: '#7f8aa3', name: '#8ec7ff' }], Paper: ['#fbf9f4', '#111114', { kw: '#c81d25', str: '#0f6b32', num: '#8a5a00', com: '#77757e', name: '#1d4f91' }], Slate: ['#20242c', '#d8dee9', { kw: '#c792ea', str: '#c3e88d', num: '#f78c6c', com: '#7c879c', name: '#82aaff' }] };
const HLK = { kw: /keyword|selector-tag|tag|literal|built_in/, str: /string|attr-value|regexp|addition/, num: /number|attr|attribute|symbol|variable/, com: /comment|quote|meta/, name: /title|name|section|type|class/ };
T('code-to-image', 'Code to Image', 'A picture of your code, with colours', "// greet someone\nfunction hello(name) {\n  return `Hello, ${name}!`;\n}\n\nconsole.log(hello('Ada'));", async (s, v) => {
  const { html, lang } = await highlight(s.replace(/\t/g, '  '), v.lang);
  const [bg, ink, col] = SKIN[v.skin];
  const font = `${v.size}px "JetBrains Mono", Consolas, monospace`;
  await document.fonts.load(font);
  const lines = [[]];
  const walk = (n, c) => n.childNodes.forEach((k) => { if (k.nodeType === 3) k.data.split('\n').forEach((t, i) => { if (i) lines.push([]); if (t) lines.at(-1).push([t, c]); }); else walk(k, col[Object.keys(HLK).find((x) => HLK[x].test(k.className))] ?? c); });
  walk(new DOMParser().parseFromString(html, 'text/html').body, ink);
  const m = canvas(1, 1).getContext('2d'); m.font = font;
  const cw = m.measureText('M').width, lh = v.size * 1.6, gut = v.nums ? cw * (String(lines.length).length + 2) : 0, bar = v.bar ? 44 : 20;
  const w = Math.max(320, Math.max(...lines.map((l) => l.reduce((a, [t]) => a + m.measureText(t).width, 0))) + gut + 56), ht = lines.length * lh + bar + 24, k = 2;
  const c = canvas((w + v.pad * 2) * k, (ht + v.pad * 2) * k); const g = c.getContext('2d'); g.scale(k, k);
  if (v.pad) { const gr = g.createLinearGradient(0, 0, w + v.pad * 2, ht + v.pad * 2); gr.addColorStop(0, v.a); gr.addColorStop(1, v.b); g.fillStyle = gr; g.fillRect(0, 0, w + v.pad * 2, ht + v.pad * 2); g.shadowColor = '#0007'; g.shadowBlur = 40; g.shadowOffsetY = 14; }
  g.fillStyle = bg; g.beginPath(); g.roundRect(v.pad, v.pad, w, ht, v.pad ? 10 : 0); g.fill(); g.shadowColor = 'transparent';
  if (v.bar) ['#ff5f57', '#febc2e', '#28c840'].forEach((x, i) => { g.fillStyle = x; g.beginPath(); g.arc(v.pad + 22 + i * 19, v.pad + 22, 6, 0, 7); g.fill(); });
  g.font = font; g.textBaseline = 'middle';
  lines.forEach((l, i) => { const y = v.pad + bar + lh * (i + 0.5); let x = v.pad + 28; if (v.nums) { g.fillStyle = col.com; g.fillText(String(i + 1).padStart(String(lines.length).length), x, y); x += gut; } for (const [t, cc] of l) { g.fillStyle = cc; g.fillText(t, x, y); x += g.measureText(t).width; } });
  return parts(await encode(c, 'png', 100, 'code'), note(`Language: ${lang ?? 'plain text'}`));
}, { lang: pick('Language', [['auto', 'Guess'], ...'javascript typescript python java csharp cpp c go rust php ruby swift kotlin sql css xml json yaml bash markdown'.split(' ').map((x) => [x, x])]), skin: pick('Colours', Object.keys(SKIN)), size: slide('Text size', 16, 10, 28), pad: slide('Space around', 48, 0, 120, 4), a: color('Background from', '#d92b6b'), b: color('Background to', '#1b2145'), bar: check('Window buttons', true), nums: check('Line numbers') }, { tags: 'screenshot snippet' });
tool('hex-viewer', 'Hex Viewer', 'Look at the raw bytes of a file of any size', { file: one('Drop any file', '*'), at: text('Start at', '0', { hint: 'As 4096 or 0x1000.' }), n: pick('Show', [['512', '512 bytes'], ['4096', '4 KB'], ['65536', '64 KB']], '4096'), find: text('Find text or hex such as 0x89504e47', ''), base: BASE }, async (v, ctx) => {
  const base = offset(v.base, 'an address'); let at = place(v.at, base), msg = null;
  if (v.find) {
    const pat = /^0x/i.test(v.find) ? hexPattern(v.find) : [...utf8(v.find)];
    let hit = -1;
    await pieces(v.file, ctx, (b, from, own) => { seek(b, own, pat, (i) => { hit = from + i; return false; }); return hit < 0; }, { from: at, over: pat.length });
    if (ctx.signal.aborted) return null;
    msg = note(hit < 0 ? 'Not found after that position.' : `Found at ${address(base + hit)}`);
    if (hit >= 0) at = hit - (hit % 16);
  }
  const b = new Uint8Array(await v.file.slice(at, at + +v.n).arrayBuffer());
  const lines = range(Math.ceil(b.length / 16), (r) => { const row = b.subarray(r * 16, r * 16 + 16); return `${(base + at + r * 16).toString(16).padStart(8, '0')}  ${Array.from(row, (x) => x.toString(16).padStart(2, '0')).join(' ').padEnd(47)}  ${Array.from(row, (x) => (x > 31 && x < 127 ? String.fromCharCode(x) : '.')).join('')}`; });
  return parts(note(`${v.file.name}: ${num(v.file.size)} bytes`), msg, code(lines.join('\n') || 'No bytes there.', 'hex.txt'));
}, { layout: 'stack' });

/* ---------- numbers and layout ---------- */
tool('number-base-converter', 'Number Base Converter', 'Binary, octal, decimal, hex and any base up to 36', { n: text('Number', '255'), from: numb('Its base', 10, { min: 2, max: 36 }), to: numb('Another base', 36, { min: 2, max: 36 }) }, (v) => { if (![v.from, v.to].every((b) => Number.isInteger(b) && b >= 2 && b <= 36)) fail('A base has to be a whole number from 2 to 36.'); const [, minus, s] = v.n.toLowerCase().replace(/[\s_,]/g, '').match(v.from === 16 ? /^(-?)(?:0x)?(.*)$/ : v.from === 2 ? /^(-?)(?:0b)?(.*)$/ : v.from === 8 ? /^(-?)(?:0o)?(.*)$/ : /^(-?)(.*)$/); if (!s) fail('Type a number.'); let n = 0n; for (const c of s) { const d = parseInt(c, 36); if (Number.isNaN(d) || d >= v.from) fail(`"${c}" is not a digit in base ${v.from}.`); n = n * BigInt(v.from) + BigInt(d); } const out = (b) => (n ? minus : '') + n.toString(b); return { Decimal: out(10), Hex: out(16).toUpperCase(), Binary: out(2).replace(/\B(?=(\d{4})+(?!\d))/g, ' '), Octal: out(8), [`Base ${v.to}`]: out(v.to).toUpperCase(), 'Bits needed': n.toString(2).length }; }, { tags: 'binary hexadecimal' });
const px = (x) => `${+x.toFixed(4)}`;
tool('px-to-rem', 'PX to REM', 'Pixels to rem units and back', { p: numb('Pixels', 24), r: numb('or rem', 1.5), base: numb('Root size (px)', 16, { min: 1 }) }, (v) => parts({ [`${px(v.p)}px`]: `${px(v.p / v.base)}rem`, [`${px(v.r)}rem`]: `${px(v.r * v.base)}px` }, rows([8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96].map((x) => ({ px: x, rem: px(x / v.base) })))), { tags: 'css em' });
export const clampCss = (a, b, w1, w2, root = 16) => { if (!(w2 > w1)) fail('The wide screen has to be wider than the narrow one.'); const slope = (b - a) / (w2 - w1), base = a - slope * w1; return `clamp(${px(Math.min(a, b) / root)}rem, ${px(base / root)}rem ${slope < 0 ? '-' : '+'} ${px(Math.abs(slope) * 100)}vw, ${px(Math.max(a, b) / root)}rem)`; };
tool('clamp-generator', 'CSS Clamp Generator', 'A size that grows smoothly with the screen', { a: numb('Smallest (px)', 16), b: numb('Largest (px)', 32), w1: numb('Narrow screen (px)', 360), w2: numb('Wide screen (px)', 1280), root: numb('Root size (px)', 16, { min: 1 }), prop: pick('Property', ['font-size', 'padding', 'gap', 'margin', 'width']) }, (v) => { const c = clampCss(v.a, v.b, v.w1, v.w2, v.root); return parts(code(`${v.prop}: ${c};`), rows([v.w1, Math.round((v.w1 + v.w2) / 2), v.w2].map((w) => ({ 'Screen width': `${w}px`, Size: `${px(v.a + ((v.b - v.a) * (w - v.w1)) / (v.w2 - v.w1))}px` })))); }, { tags: 'fluid typography' });
tool('viewport-calculator', 'Viewport Calculator', 'Pixels to vw and vh for a screen size', { p: numb('Pixels', 100), w: numb('Screen width', 1440, { min: 1 }), h: numb('Screen height', 900, { min: 1 }) }, (v) => ({ vw: `${px((v.p / v.w) * 100)}vw`, vh: `${px((v.p / v.h) * 100)}vh`, vmin: `${px((v.p / Math.min(v.w, v.h)) * 100)}vmin`, vmax: `${px((v.p / Math.max(v.w, v.h)) * 100)}vmax`, '1vw is': `${px(v.w / 100)}px`, '1vh is': `${px(v.h / 100)}px` }), { tags: 'css units' });
tool('grid-calculator', 'Grid Calculator', 'Column widths for a layout grid', { w: numb('Width (px)', 1200, { min: 1 }), n: numb('Columns', 12, { min: 1, max: 48 }), gap: numb('Gap (px)', 24, { min: 0 }), m: numb('Side margin (px)', 24, { min: 0 }) }, (v) => { const n = Math.round(v.n), c = (v.w - v.m * 2 - v.gap * (n - 1)) / n; if (!(c > 0)) fail('The gaps and margins leave no room for columns.'); return parts({ 'Column width': `${px(c)}px` }, code(`.grid {\n  display: grid;\n  grid-template-columns: repeat(${n}, minmax(0, 1fr));\n  gap: ${v.gap}px;\n  max-width: ${v.w}px;\n  padding-inline: ${v.m}px;\n}`, 'grid.css'), rows(range(n, (i) => ({ Spans: i + 1, Width: `${px(c * (i + 1) + v.gap * i)}px` })))); });
tool('golden-ratio', 'Golden Ratio', 'Split or grow a length by 1.618', { a: numb('Length', 1000) }, (v) => { const f = (1 + Math.sqrt(5)) / 2; return parts({ 'Longer part': num(v.a / f, 3), 'Shorter part': num(v.a - v.a / f, 3), 'One step bigger': num(v.a * f, 3) }, rows(range(9, (i) => ({ Step: i - 4, Length: num(v.a * f ** (i - 4), 3) })))); });
