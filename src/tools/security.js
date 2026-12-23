// Passwords, keys, encryption and hidden photo data. Imported by app.js.
import { area, big, check, code, group, IMG, many, note, numb, one, parts, pass, pick, rows, slide, text } from '../registry.js';
import { b64, b64url, btn, bytesOf, copy, deutf8, fail, file, h, hex, num, range, reEscape, secure, shuffle, size, tick, unb64, utf8 } from '../lib.js';
import { base32, jwtFields, jwtRead, unbase32 } from './developer.js';
import { qr } from './utilities.js';
import { readMeta, stripMeta } from '../meta.js';

const { tool, screen } = group('security');
const G = (id, name, desc, fields, run, tags, o = {}) => tool(id, name, desc, fields, run, { go: 'Generate', tags, ...o });
const S = (id, name, desc, fields, run, tags, o = {}) => tool(id, name, desc, fields, run, { tags, ...o });
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const COUNT = numb('How many', 1, { min: 1, max: 1000, step: 1 });
const list = (n, f) => { const l = range(Math.round(n), f); return l.length === 1 ? big(l[0]) : code(l.join('\n')); };
const strength = (bits) => `${num(bits, 0)} bits · ${bits < 45 ? 'weak' : bits < 65 ? 'fair' : bits < 90 ? 'strong' : 'very strong'}`;

/* ---------- random secrets ---------- */
const SETS = { low: 'abcdefghijklmnopqrstuvwxyz', up: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', dig: '0123456789', sym: '!@#$%^&*()-_=+[]{};:,.?/' };
export function password({ len, low, up, dig, sym, plain }) {
  const sets = [low && SETS.low, up && SETS.up, dig && SETS.dig, sym && SETS.sym].filter(Boolean).map((s) => (plain ? s.replace(/[Il1O0o|`'"]/g, '') : s));
  if (!sets.length) fail('Choose at least one kind of character.');
  if (len < sets.length) fail('That is too short to use every kind of character.');
  const all = sets.join('');
  // One from each set, the rest from all of them, then mixed.
  return { text: shuffle([...sets.map((s) => s[secure(s.length)]), ...range(len - sets.length, () => all[secure(all.length)])]).join(''), bits: len * Math.log2(all.length) };
}
G('password-generator', 'Password Generator', 'Strong random passwords, made on this PC', { len: slide('Length', 18, 4, 128), low: check('a-z', true), up: check('A-Z', true), dig: check('0-9', true), sym: check('Symbols', true), plain: check('Leave out look-alikes such as l, 1, O, 0', true), n: COUNT }, (v) => parts(list(v.n, () => password(v).text), strength(password(v).bits)), 'secret');
G('passphrase-generator', 'Passphrase Generator', 'Random words that are easy to remember and type', { len: slide('Words', 5, 3, 16), sep: pick('Between the words', [['-', '-'], [' ', 'space'], ['.', '.'], ['_', '_'], ['', 'nothing']]), cap: check('Start words with a capital'), dig: check('Add a number'), n: COUNT }, async (v) => { const { wordlist } = await import('wordlist'); return parts(list(v.n, () => { const w = range(v.len, () => { const x = wordlist[secure(wordlist.length)]; return v.cap || v.sep === '' ? x[0].toUpperCase() + x.slice(1) : x; }); if (v.dig) w[secure(w.length)] += secure(10); return w.join(v.sep); }), strength(v.len * Math.log2(wordlist.length))); }, 'password words diceware');
G('random-string', 'Random String', 'Random text from the characters you choose', { len: numb('Length', 32, { min: 1, max: 100000, step: 1 }), set: pick('Characters', [['an', 'Letters and digits'], ['al', 'Letters'], ['lo', 'Lowercase letters and digits'], ['own', 'My own']]), own: text('My characters', 'ABCDEF123456', { when: (v) => v.set === 'own' }), n: COUNT }, (v) => { const s = [...new Set([...{ an: SETS.low + SETS.up + SETS.dig, al: SETS.low + SETS.up, lo: SETS.low + SETS.dig, own: v.own }[v.set]])]; if (s.length < 2) fail('Type at least two different characters.'); return parts(list(v.n, () => range(Math.round(v.len), () => s[secure(s.length)]).join('')), strength(v.len * Math.log2(s.length))); });
G('secret-generator', 'Secret Generator', 'Keys for apps, webhooks and tokens', { bits: pick('Strength', [['16', '128 bits'], ['32', '256 bits'], ['64', '512 bits']], '32'), pre: text('Start with (optional)', '') }, (v) => { const b = random(+v.bits); return { Hex: v.pre + hex(b), Base64: v.pre + b64(b), 'URL-safe Base64': v.pre + b64url(b), 'As an .env line': `SECRET_KEY=${v.pre}${b64url(b)}` }; }, 'api key token env');
G('random-hex', 'Random Hex', 'Random bytes as hex', { n: numb('Bytes', 32, { min: 1, max: 65536, step: 1 }), up: check('Capital letters'), sp: check('Spaces between bytes') }, (v) => { let s = hex(random(Math.round(v.n))); if (v.up) s = s.toUpperCase(); return code(v.sp ? s.match(/../g).join(' ') : s); });
G('random-base64', 'Random Base64', 'Random bytes as Base64', { n: numb('Bytes', 32, { min: 1, max: 65536, step: 1 }), url: check('URL-safe, without + / =') }, (v) => code((v.url ? b64url : b64)(random(Math.round(v.n)))));
const EASY = /^(\d)\1+$|^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)|^(19|20)\d\d$|^(\d\d)\4+$/;
G('pin-generator', 'PIN Generator', 'Random PINs, without the ones everybody guesses first', { len: slide('Digits', 6, 4, 12), n: COUNT, skip: check('Leave out easy ones such as 1234 or 0000', true) }, (v) => list(v.n, () => { let p; do p = range(v.len, () => secure(10)).join(''); while (v.skip && EASY.test(p)); return p; }));

/* ---------- one-time codes ---------- */
export async function totp(secret, { at = Date.now(), step = 30, digits = 6, hash = 'SHA-1' } = {}) {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash }, false, ['sign']);
  const c = new DataView(new ArrayBuffer(8)); c.setBigUint64(0, BigInt(Math.floor(at / 1000 / step)));
  const m = new Uint8Array(await crypto.subtle.sign('HMAC', key, c.buffer)), o = m[m.length - 1] & 15;
  return String((((m[o] & 127) << 24) | (m[o + 1] << 16) | (m[o + 2] << 8) | m[o + 3]) % 10 ** digits).padStart(digits, '0');
}
export function readOtp(link) {
  let u, name; try { u = new URL(link); name = decodeURIComponent(u.pathname.replace(/^\/+(totp\/)?/, '')); } catch { fail('This otpauth link is not complete.'); }
  if (/^hotp$/i.test(u.host)) fail('This link is for codes that count up with each use (HOTP). This tool makes codes that change with the time.');
  const g = (k) => u.searchParams.get(k), digits = +(g('digits') || 6), step = +(g('period') || 30), hash = (g('algorithm') || 'SHA1').toUpperCase().replace(/^SHA(?=\d)/, 'SHA-');
  if (![6, 7, 8].includes(digits) || !(Number.isInteger(step) && step > 0) || !['SHA-1', 'SHA-256', 'SHA-512'].includes(hash)) fail(`This link asks for ${digits} digits, ${step} seconds and ${hash}, which this tool can't do.`);
  return { digits, step, hash, name, secret: g('secret') ?? '' };
}
screen('totp-generator', 'TOTP Generator', 'Six-digit login codes from a secret key, like an authenticator app', (root) => {
  const key = h('input', { type: 'text', spellcheck: false, autocomplete: 'off', placeholder: 'JBSWY3DPEHPK3PXP or otpauth://…', 'aria-label': 'Secret key or otpauth link' }), who = h('input', { type: 'text', value: 'My account', 'aria-label': 'Name' });
  const dig = h('select', { 'aria-label': 'Digits' }, [6, 7, 8].map((n) => h('option', { value: n }, `${n} digits`))), step = h('select', { 'aria-label': 'Period' }, [30, 60].map((n) => h('option', { value: n }, `${n} seconds`))), algo = h('select', { 'aria-label': 'Hash' }, ['SHA-1', 'SHA-256', 'SHA-512'].map((n) => h('option', { value: n }, n)));
  const face = h('button', { type: 'button', class: 'clock-face tree-key', title: 'Click to copy', onclick: () => copy(face.textContent.replace(/\s/g, '')) }, '––– –––'), bar = h('progress', { max: 1 }), next = h('p', { class: 'mono muted' }), code_ = h('div');
  let busy = false;
  const read = () => {
    const s = key.value.trim();
    if (!/^otpauth:/i.test(s)) return unbase32(s);
    const l = readOtp(s);
    if (![...step.options].some((o) => +o.value === l.step)) step.append(h('option', { value: l.step }, `${l.step} seconds`));
    dig.value = l.digits; step.value = l.step; algo.value = l.hash; who.value = l.name; key.value = l.secret;
    return unbase32(key.value);
  };
  const tickNow = async () => {
    if (busy) return;
    busy = true;
    try {
      if (!key.value.trim()) { face.textContent = '––– –––'; next.textContent = 'Type or paste a secret key.'; return; }
      const o = () => ({ step: +step.value, digits: +dig.value, hash: algo.value }), s = read(), now = Date.now(), c = await totp(s, { ...o(), at: now });
      face.textContent = c.replace(/^(\d{3,4})(\d+)$/, '$1 $2');
      bar.value = 1 - ((now / 1000) % +step.value) / +step.value;
      next.textContent = `Next: ${await totp(s, { ...o(), at: now + step.value * 1000 })} in ${Math.ceil(+step.value - ((now / 1000) % +step.value))} s`;
    } catch (e) { face.textContent = '–'; next.textContent = e.message; } finally { busy = false; }
  };
  const showQr = async () => {
    try { const uri = `otpauth://totp/${encodeURIComponent(who.value || 'BaiserKit')}?secret=${base32(read())}&digits=${dig.value}&period=${step.value}&algorithm=${algo.value.replace('-', '')}`; const r = await qr(uri, { ec: 'M', margin: 4, size: 260, fg: '#000000', bg: '#ffffff' }); const img = h('img', { alt: 'QR code for an authenticator app', src: URL.createObjectURL(r.list[0]), onload: () => URL.revokeObjectURL(img.src) }); code_.replaceChildren(img, h('div', { class: 'copyrow' }, btn('Copy the link', () => copy(uri), { class: 'btn small' }))); } catch (e) { code_.replaceChildren(h('div', { class: 'error' }, e.message)); }
  };
  root.append(h('div', { class: 'tool' }, h('div', { class: 'panel studio' }, h('label', { class: 'field' }, h('span', { class: 'label' }, 'Secret key'), key), h('div', { class: 'row' }, dig, step, algo), h('div', { class: 'bar' }, btn('Make a new secret', () => { key.value = base32(random(20)); tickNow(); }, { class: 'btn main small' })), h('label', { class: 'field' }, h('span', { class: 'label' }, 'Name in the authenticator app'), who), btn('Show as QR code', showQr, { class: 'btn small', style: { justifySelf: 'start' } }), code_, h('small', { class: 'muted' }, 'The key stays in this window and is gone when you leave the page. The code depends on this PC\'s clock.')),
    h('div', { class: 'panel studio', style: { justifyItems: 'center' } }, face, bar, next)));
  const id = setInterval(tickNow, 500); key.oninput = dig.onchange = step.onchange = algo.onchange = tickNow; tickNow();
  return () => clearInterval(id);
}, { tags: '2fa authenticator otp mfa' });

/* ---------- key pairs ---------- */
const pem = (b, name) => `-----BEGIN ${name}-----\n${b64(new Uint8Array(b)).match(/.{1,64}/g).join('\n')}\n-----END ${name}-----\n`;
const ALG = { ed25519: [{ name: 'Ed25519' }, ['sign', 'verify']], x25519: [{ name: 'X25519' }, ['deriveBits']], p256: [{ name: 'ECDSA', namedCurve: 'P-256' }, ['sign', 'verify']], p384: [{ name: 'ECDSA', namedCurve: 'P-384' }, ['sign', 'verify']], p521: [{ name: 'ECDSA', namedCurve: 'P-521' }, ['sign', 'verify']] };
const rsa = (bits) => [{ name: 'RSASSA-PKCS1-v1_5', modulusLength: +bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, ['sign', 'verify']];
const makeKeys = ([alg, use]) => crypto.subtle.generateKey(alg, true, use);
async function pems(k) {
  const spki = await crypto.subtle.exportKey('spki', k.publicKey), id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', spki)));
  return [file(pem(await crypto.subtle.exportKey('pkcs8', k.privateKey), 'PRIVATE KEY'), 'private.pem', 'text/plain'), file(pem(spki, 'PUBLIC KEY'), 'public.pem', 'text/plain'), id];
}
const SAFE = 'Keep the private key to yourself. Anyone who has it can act as you.';
const showPems = async (k) => { const [a, b, id] = await pems(k); return parts(code(await b.text(), 'public.pem'), code(await a.text(), 'private.pem'), { 'SHA-256 of the public key': id }, SAFE); };
G('key-pair-generator', 'Key Pair Generator', 'A private and a public key for signing or key exchange', { k: pick('Kind', [['ed25519', 'Ed25519 (modern, signing)'], ['p256', 'ECDSA P-256'], ['p384', 'ECDSA P-384'], ['p521', 'ECDSA P-521'], ['x25519', 'X25519 (key exchange)'], ['2048', 'RSA 2048'], ['4096', 'RSA 4096']]), jwk: check('As JWK instead of PEM') }, async (v) => { const k = await makeKeys(ALG[v.k] ?? rsa(v.k)); if (!v.jwk) return showPems(k); return parts(code(JSON.stringify(await crypto.subtle.exportKey('jwk', k.publicKey), null, 2), 'public.jwk.json'), code(JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey), null, 2), 'private.jwk.json'), SAFE); }, 'ecdsa ed25519 pem jwk');
G('rsa-key-generator', 'RSA Key Generator', 'An RSA key pair as PEM files', { bits: pick('Size', [['2048', '2048 bits'], ['3072', '3072 bits'], ['4096', '4096 bits (takes longer)']]) }, async (v) => showPems(await makeKeys(rsa(v.bits))), 'pem', { slow: true });
const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const cat = (...l) => { const o = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const str = (x) => { const b = typeof x === 'string' ? utf8(x) : x; return cat(u32(b.length), b); };
const mpint = (b) => { let i = 0; while (i < b.length - 1 && !b[i]) i++; b = b.subarray(i); return str(b[0] & 128 ? cat(new Uint8Array(1), b) : b); };
export async function sshKey(kind, comment) {
  const k = await makeKeys(kind === 'ed25519' ? ALG.ed25519 : rsa(kind)), j = await crypto.subtle.exportKey('jwk', k.privateKey), f = (x) => unb64(j[x]);
  const name = kind === 'ed25519' ? 'ssh-ed25519' : 'ssh-rsa';
  const pub = kind === 'ed25519' ? cat(str(name), str(f('x'))) : cat(str(name), mpint(f('e')), mpint(f('n')));
  const priv = kind === 'ed25519' ? cat(str(name), str(f('x')), str(cat(f('d'), f('x')))) : cat(str(name), mpint(f('n')), mpint(f('e')), mpint(f('d')), mpint(f('qi')), mpint(f('p')), mpint(f('q')));
  const chk = random(4); let body = cat(chk, chk, priv, str(comment));
  body = cat(body, Uint8Array.from({ length: (8 - (body.length % 8)) % 8 }, (_, i) => i + 1));
  const all = cat(utf8('openssh-key-v1\0'), str('none'), str('none'), str(''), u32(1), str(pub), str(body));
  return { pub: `${name} ${b64(pub)}${comment ? ` ${comment}` : ''}\n`, priv: `-----BEGIN OPENSSH PRIVATE KEY-----\n${b64(all).match(/.{1,70}/g).join('\n')}\n-----END OPENSSH PRIVATE KEY-----\n`, print: `SHA256:${b64(new Uint8Array(await crypto.subtle.digest('SHA-256', pub))).replace(/=+$/, '')}`, file: kind === 'ed25519' ? 'id_ed25519' : 'id_rsa' };
}
G('ssh-key-generator', 'SSH Key Generator', 'Keys for servers and GitHub, in OpenSSH format', { k: pick('Kind', [['ed25519', 'Ed25519 (best choice)'], ['3072', 'RSA 3072'], ['4096', 'RSA 4096']]), c: text('Comment', '', { hint: 'Often your name or the PC' }) }, async (v) => { const k = await sshKey(v.k, v.c); return parts(code(k.pub, `${k.file}.pub`), code(k.priv, k.file), { Fingerprint: k.print }, `${SAFE} This one has no passphrase. Add one with: ssh-keygen -p -f ${k.file}`); }, 'openssh github ed25519');

/* ---------- encryption: AES-256-GCM, key from the password with PBKDF2 ---------- */
// Layout: "BKIT1", rounds (4 bytes), salt (16), nonce (12), sealed data. The first 21 bytes are signed along with it.
const MAGIC = utf8('BKIT1'), ROUNDS = 600_000;
async function keyFrom(pw, salt, rounds) {
  const k = await crypto.subtle.importKey('raw', utf8(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: rounds, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function seal(data, pw) {
  if (!pw) fail('Type a password.');
  const salt = random(16), iv = random(12), head = cat(MAGIC, u32(ROUNDS), salt);
  return cat(head, iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: head }, await keyFrom(pw, salt, ROUNDS), data)));
}
export async function unseal(b, pw) {
  if (!pw) fail('Type the password.');
  if (b.length < 53 || !MAGIC.every((x, i) => b[i] === x)) fail('This was not encrypted with BaiserKit, or part of it is missing.');
  const rounds = new DataView(b.buffer, b.byteOffset).getUint32(5);
  if (rounds < 1000 || rounds > 10_000_000) fail('This file is damaged.');
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(25, 37), additionalData: b.subarray(0, 25) }, await keyFrom(pw, b.subarray(9, 25), rounds), b.subarray(37))); } catch { return fail('Wrong password, or the data was changed.'); }
}
const PW = pass('Password'), LOST = 'There is no way back without the password, so keep it somewhere safe.';
const two = (v) => { if (v.pw !== v.pw2) fail('The two passwords are not the same.'); };
S('encrypt-text', 'Encrypt Text', 'Lock a message with a password (AES-256)', { t: area('Text', 'Meet at 7, usual place.'), pw: PW, pw2: pass('Password again') }, async (v) => { if (!v.pw) return note('Type a password to encrypt the text.'); two(v); return parts(code(b64(await seal(utf8(v.t), v.pw)).match(/.{1,76}/g).join('\n'), 'message.txt'), LOST); }, 'aes lock secret');
S('decrypt-text', 'Decrypt Text', 'Open a message made with Encrypt Text', { t: area('Encrypted text', ''), pw: PW }, async (v) => { if (!v.t || !v.pw) return note('Paste the encrypted text and type its password.'); return code(deutf8(await unseal(unb64(v.t), v.pw)), 'message.txt'); }, 'aes unlock secret');
S('encrypt-file', 'Encrypt File', 'Lock any file with a password (AES-256)', { f: many('Drop files to lock', '*'), pw: PW, pw2: pass('Password again') }, async (v, ctx) => { two(v); const out = []; for (const [i, f] of v.f.entries()) { ctx.progress(i / v.f.length, `Locking ${f.name}`); const name = utf8(JSON.stringify({ name: f.name, type: f.type })); out.push(file(await seal(cat(u32(name.length), name, await bytesOf(f)), v.pw), `${f.name}.locked`)); await tick(); } return parts(out, LOST); }, 'aes lock protect', { go: 'Encrypt' });
S('decrypt-file', 'Decrypt File', 'Open files made with Encrypt File', { f: many('Drop .locked files', '*'), pw: PW }, async (v, ctx) => { const out = []; for (const [i, f] of v.f.entries()) { ctx.progress(i / v.f.length, `Opening ${f.name}`); const b = await unseal(await bytesOf(f), v.pw), n = b.length < 4 ? NaN : new DataView(b.buffer, b.byteOffset).getUint32(0); let m = null; if (n <= b.length - 4) try { m = JSON.parse(deutf8(b.subarray(4, 4 + n))); } catch { /* text that looks like a length */ } if (typeof m?.name !== 'string') fail('This is encrypted text, not a file. Use Decrypt Text.'); out.push(file(b.slice(4 + n), m.name.replace(/[\\/:*?"<>|]/g, '_'), m.type)); await tick(); } return out; }, 'aes unlock', { go: 'Decrypt', accept: '.locked' });

/* ---------- finding and removing private things ---------- */
const luhn = (s) => { const d = s.replace(/\D/g, ''); let t = 0; [...d].reverse().forEach((c, i) => { let n = +c; if (i % 2) { n *= 2; if (n > 9) n -= 9; } t += n; }); return d.length >= 13 && d.length <= 19 && t % 10 === 0; };
const isIp = (s) => { if (/^(?:\d+\.){3}\d+$/.test(s) || /^(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}$/i.test(s)) return true; try { return s.includes(':') && /[0-9a-f]/i.test(s) && !!new URL(`http://[${s.replace(/(?<!:):$/, '')}]`); } catch { return false; } };
const isPhone = (s) => { const n = s.replace(/\D/g, '').length; return n >= 7 && n <= 15 && !/^(?:\d{4}-\d\d-\d\d|\d{1,2}[/.]\d{1,2}[/.](?:\d\d){1,2})$/.test(s); };
const FIND = { mail: ['E-mail', /(?<![\p{L}\p{M}\p{N}_.+-])[\p{L}\p{M}\p{N}_.+-]+@[\p{L}\p{M}\p{N}_-]+(?:\.[\p{L}\p{M}\p{N}_-]+)+/gu], url: ['Link', /\b(?:https?:\/\/|www\.)[^\s<>"']+/g], card: ['Card number', /\b(?:\d[ -]?){12,18}\d\b/g, luhn], iban: ['IBAN', /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g], ip: ['IP address', /\b(?:\d{1,3}\.){3}\d{1,3}\b|(?<![\w:])[0-9a-f:]{2,}:(?:\d{1,3}\.){3}\d{1,3}\b|(?<![\w:])[0-9a-f:]{3,}(?![\w:])/gi, isIp], phone: ['Phone number', /(?<![\w.-])\+?(?:\(\d{1,4}\)|\d{1,4})(?:[ ./-]?(?:\(\d{2,4}\)|\d{2,4})){2,5}(?![\w-])/g, isPhone], date: ['Date', /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.]\d{1,2}[/.]\d{2,4})\b/g], key: ['Key or token', /\b(?:sk|pk|github_pat|gh[opsur]|glpat|xox[bp]|AKIA|eyJ)[\w.-]{16,}\b/g] };
export function redact(t, on, words = [], style = 'label') {
  const count = {}; const put = (name) => (m) => { count[name] = (count[name] ?? 0) + 1; return style === 'label' ? `[${name}]` : style === 'bar' ? '█'.repeat(m.length) : '*'.repeat(m.length); };
  // Text and hidden pieces take turns, so nothing is searched twice. Your words come last: they could be part of an address.
  let l = [t.normalize('NFC')];
  const hide = (name, re, ok) => { l = l.flatMap((s, i) => { if (i % 2) return [s]; const pieces = []; let at = 0; for (const m of s.matchAll(re)) if (!ok || ok(m[0])) { pieces.push(s.slice(at, m.index), put(name)(m[0])); at = m.index + m[0].length; } return [...pieces, s.slice(at)]; }); };
  for (const k of ['key', 'mail', 'url', 'card', 'iban', 'ip', 'date', 'phone']) if (on[k]) hide(...FIND[k]);
  for (const w of [...words].sort((a, b) => b.length - a.length)) hide('Private', new RegExp(reEscape(w.normalize('NFC')), 'gi'));
  return { text: l.join(''), count };
}
S('text-redactor', 'Text Redactor', 'Black out e-mails, numbers and names before you share text', { t: area('Text', 'Ada Berg (ada@example.com, +1 555 010 9988) paid with 4242 4242 4242 4242 from 192.0.2.14 on 2025-03-14.', { rows: 10 }), words: area('Also hide these words, one per line', '', { rows: 3 }), style: pick('Replace with', [['label', 'A label, such as [E-mail]'], ['bar', '████'], ['star', '****']]), ...Object.fromEntries(Object.entries(FIND).map(([k, [n]]) => [k, check(n, k !== 'date')])) }, (v) => { const r = redact(v.t, v, v.words.split('\n').map((x) => x.trim()).filter(Boolean), v.style); return parts(code(r.text, 'redacted.txt'), Object.keys(r.count).length ? rows(Object.entries(r.count).map(([a, n]) => ({ Hidden: a, Times: n }))) : null, 'Read it through once more. Names and addresses are only hidden if you list them.'); }, 'anonymise privacy censor');
export const metaView = async (f) => { const m = await readMeta(f); if (!m.list.length) return note('This picture has no hidden details.'); return parts(m.gps ? h('div', { class: 'note warn' }, h('strong', {}, 'This photo shows where it was taken: '), `${m.gps.latitude.toFixed(6)}, ${m.gps.longitude.toFixed(6)}`) : note('No place is stored in this photo.'), rows(m.list, { wrap: true })); };
S('exif-viewer', 'EXIF Viewer', 'Camera, date and place hidden in a photo', { f: one('Drop a photo', IMG) }, (v) => metaView(v.f), 'metadata gps photo');
export async function cleanAll(files, ctx) {
  const out = [], list = [];
  for (const [i, f] of files.entries()) { ctx.progress(i / files.length, f.name); const r = await stripMeta(f); r.file.info = r.redrawn ? 'saved again as PNG' : `${size(r.cut)} removed`; out.push(r.file); list.push({ Photo: f.name, Removed: r.redrawn ? 'everything (new PNG)' : size(r.cut), 'Details left': (await readMeta(r.file)).private }); await tick(); }
  return parts(out, rows(list), 'The picture itself is not changed. JPEG, PNG and WebP keep every pixel, and a photo\'s rotation mark is kept.');
}
S('exif-remover', 'EXIF Remover', 'Take place, camera and date out of photos', { f: many('Drop photos', IMG) }, (v, ctx) => cleanAll(v.f, ctx), 'metadata privacy gps', { go: 'Remove' });
S('jwt-inspect', 'JWT Inspector', 'Read a login token and check it for common mistakes', jwtFields, async (v) => {
  const view = await jwtRead(v), p = v.text.trim().replace(/^Bearer\s+/i, '').split('.').slice(0, 2).map((x) => JSON.parse(deutf8(unb64(x)))), [head, body] = p, now = Date.now() / 1000, out = [];
  const say = (level, what) => out.push({ Level: level, Finding: what });
  if (/^none$/i.test(head.alg ?? 'none')) say('High', 'It is not signed (alg is none or missing), so anyone can change it.');
  if (head.jku || head.x5u) say('High', 'It names an outside address for its key. A server must not trust that blindly.');
  if (!body.exp) say('Medium', 'It never expires.'); else if (body.exp < now) say('Info', 'It has expired.'); else if (body.exp - (body.iat ?? now) > 86400 * 30) say('Medium', `It is valid for ${num((body.exp - (body.iat ?? now)) / 86400, 0)} days, which is long.`);
  if (body.nbf > now) say('Info', 'It is not valid yet.');
  if (!body.aud) say('Low', 'It does not say who it is for (aud).');
  if (!body.iss) say('Low', 'It does not say who made it (iss).');
  const priv = Object.keys(body).filter((k) => /pass|secret|card|ssn|token|address|phone/i.test(k)); if (priv.length) say('Medium', `It holds data that may be private: ${priv.join(', ')}. Anyone can read a token.`);
  if (/^HS\d+$/.test(head.alg)) say('Info', `${head.alg} uses one shared secret. It needs at least ${+head.alg.slice(2) / 8} random bytes.`);
  return parts(rows(out.length ? out : [{ Level: 'OK', Finding: 'No common mistakes found.' }], { wrap: true }), view);
}, 'token json web');
