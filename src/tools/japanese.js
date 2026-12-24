// Japanese text and old encodings. Imported by app.js.
import { area, code, group, many, note, parts, pick, rows } from '../registry.js';
import { bad, bytesOf, file, num, range } from '../lib.js';
import { bomOf, decode, encode, ENCODINGS, encodingName, likely, readText, sameBytes } from '../bytes.js';

const texts = group('text'), files = group('files');
const where = (f) => f.path || f.webkitRelativePath || f.name;
const clip = (s, n = 60) => (s.length > n ? `${s.slice(0, n)} …` : s);

/* ---------- repair ---------- */
// Garbled text was stored in one encoding and read as if it were in another. Going back the same way repairs it.
const WRONG = [['latin1', 'Western Windows'], ['cp437', 'Western ZIP program (cp437)'], ['cp850', 'Western DOS (cp850)'], ['shift_jis', 'Japanese (Shift-JIS)'], ['gbk', 'Chinese (GBK)'], ['big5', 'Taiwanese (Big5)'], ['euc-kr', 'Korean (EUC-KR)']];
const RIGHT = [['utf-8', 'UTF-8'], ['shift_jis', 'Shift-JIS'], ['euc-jp', 'EUC-JP']];
const WAYS = { wrong: pick('Was read as', [['auto', 'Find out'], ...WRONG]), right: pick('Really is', [['auto', 'Find out'], ...RIGHT]) };
const ways = (v) => WRONG.flatMap(([w, wn]) => RIGHT.filter(([r]) => r !== w && (v.wrong === 'auto' || v.wrong === w) && (v.right === 'auto' || v.right === r)).map(([r, rn]) => ({ w, r, 'Was read as': wn, 'Really is': rn })));
const back = (s, { w, r }) => { const { bytes, lost } = encode(s, w), t = lost.size ? null : decode(bytes, r); return t === s ? null : t; };
const foreign = /[^\0-\x7f]/;
texts.tool('garbled-text', 'Garbled Text Repair', 'Turn text like "æ—¥æœ¬" or "“ú–{Œê" back into what it was', { s: area('Garbled text', 'æ—¥æœ¬èªžãƒ†ã‚¹ãƒˆ'), ...WAYS }, (v) => {
  const s = v.s.replace(/\r\n/g, '\n'), now = likely(s), found = [], lostAlready = s.includes('\ufffd');
  if (!foreign.test(s)) return note('There are only plain letters in this, so nothing is garbled.');
  const put = (t, way, more = {}) => { if (t && !found.some((x) => x.t === t)) found.push({ t, way, score: likely(t), ...more }); };
  for (const way of ways(v)) {
    const t = back(s, way); put(t, way);
    if (t && likely(t) < 0.5) for (const again of ways(v)) put(back(t, again), way, { twice: true }); // saved wrongly two times
  }
  // Letters may be lost already, or were read as something that no letter stands for. Repair at least the rest.
  if (!found.some((x) => x.score > now + 0.15)) for (const way of ways(v)) {
    const t = new TextDecoder(way.r).decode(encode(s, way.w).bytes), broken = (t.match(/\ufffd+/g) ?? []).length, rest = t.replace(/\ufffd/g, '');
    if (broken && foreign.test(rest) && broken * 3 < [...rest].length) found.push({ t, way, score: likely(rest) - 0.3, broken });
  }
  const all = found.filter((x) => x.score > now + 0.15).sort((a, b) => b.score - a.score), best = all[0], good = all.filter((x) => x.score > best.score / 2);
  if (!best) return note(lostAlready ? 'The letters shown as � are gone: they were replaced when the text was saved. Go back to the original file, and open it in the right encoding.' : now > 0.3 ? 'This text doesn\'t look garbled.' : 'No better way to read this was found. Either it is fine as it is, or some letters are lost already.');
  return parts(code(best.t), { 'Was read as': best.way['Was read as'], 'Really is': best.way['Really is'], ...(best.twice ? { Garbled: 'two times' } : {}), ...(best.broken ? { 'Places that are lost': num(best.broken) } : {}) }, good.length > 1 ? 'Other ways to read it:' : null, good.length > 1 ? rows(good.slice(1, 6).map((x) => ({ Text: clip(x.t.replace(/\n/g, ' ')), 'Was read as': x.way['Was read as'], 'Really is': x.way['Really is'] }))) : null);
}, { layout: 'even', tags: 'mojibake shift-jis encoding fix characters' });

files.tool('garbled-names', 'Garbled File Names', 'Repair Japanese file and folder names that turned into nonsense', { f: many('Drop a folder', '*', { folder: true, hint: 'Your own files are not touched. You get copies with the repaired names.' }), ...WAYS }, (v) => {
  const names = [...new Set(v.f.flatMap((f) => where(f).split('/')))].filter((n) => foreign.test(n));
  if (!names.length) return note('All names have only plain letters. There is nothing to repair.');
  // One program made all of these names, so one way has to fit them together. Names that were fine stay as they are.
  // shortcut: a name with ソ, 表 or 能 that the unzipper split at its backslash byte stays split, join such folders when somebody meets it.
  const tries = ways(v).map((way) => { const to = new Map(); let gain = 0; for (const n of names) { const t = back(n, way), more = t ? likely(t) - likely(n) : 0; if (more > 0.15 && !/[\0-\x1f\\/:*?"<>|]/.test(t)) { to.set(n, t); gain += more; } } return { way, to, gain }; }).sort((a, b) => b.gain - a.gain), best = tries[0];
  if (!best?.gain) return note('None of the names looks garbled in a way that can be repaired.');
  const fix = (p) => p.split('/').map((n) => best.to.get(n) ?? n).join('/'), out = v.f.filter((f) => fix(where(f)) !== where(f)).map((f) => { const p = fix(where(f)), x = file(f, p.split('/').pop(), f.type); x.path = p; return x; }), left = names.filter((n) => !best.to.has(n) && likely(n) < 0);
  return parts({ 'Was read as': best.way['Was read as'], 'Really is': best.way['Really is'], 'Repaired names': num(best.to.size) }, rows([...best.to].map(([Before, After]) => ({ Before, After })), { limit: 1000 }), out, left.length ? `Not repaired: ${left.slice(0, 20).join(', ')}` : null);
}, { tags: 'mojibake zip shift-jis rename japanese', go: 'Repair' });

/* ---------- convert ---------- */
files.tool('text-encoding', 'Text Encoding Converter', 'Convert the text files of a folder to UTF-8, Shift-JIS and others', {
  f: many('Drop text files or a folder', '*', { hint: 'Your own files are not changed. You get converted copies.' }), from: pick('From', [['auto', 'Find out for each file'], ...ENCODINGS]), to: pick('To', [['utf-8', 'UTF-8'], ['utf-8 bom', 'UTF-8 with a byte order mark'], ['shift_jis', 'Shift-JIS'], ['euc-jp', 'EUC-JP'], ['utf-16le bom', 'UTF-16 LE with a byte order mark'], ['windows-1252', 'Western (Windows-1252)']]),
  ends: pick('Line ends', [['keep', 'As they are'], ['lf', 'Unix (LF)'], ['crlf', 'Windows (CRLF)']]),
}, async (v, ctx) => {
  const [to, bom] = v.to.split(' '), out = [], list = []; let refused = 0;
  for (const [i, f] of v.f.entries()) {
    if (ctx.signal.aborted) return null;
    ctx.progress(i / v.f.length, `Reading ${where(f)}`);
    const row = (Was, Result, x = {}) => list.push({ File: where(f), Was, Result, 'Line ends': '', 'First letters that change': '', ...x }), b = f.size < 2 ** 27 ? await bytesOf(f) : null, t = b && readText(b, v.from);
    if (!t) { row(v.from === 'auto' ? 'no text' : `not ${encodingName(v.from)}`, v.from === 'auto' ? 'skipped' : '✗ refused'); if (v.from !== 'auto') refused++; continue; }
    const was = `${encodingName(t.enc)}${t.bom ? ' with a mark' : ''}${t.sure ? '' : ' (a guess)'}`, crlf = (t.text.match(/\r\n/g) ?? []).length, lf = (t.text.match(/\n/g) ?? []).length - crlf, text = v.ends === 'keep' ? t.text : t.text.replace(/\r\n|\r|\n/g, v.ends === 'lf' ? '\n' : '\r\n');
    const some = { 'Line ends': crlf && lf ? `mixed (${num(lf)} LF, ${num(crlf)} CRLF)` : crlf ? 'CRLF' : lf ? 'LF' : '–', 'First letters that change': clip((t.text.match(/[^\0-\x7f]+/g) ?? []).slice(0, 4).join(' '), 40) };
    const { bytes, lost } = encode(text, to), mark = bom ? bomOf(to) : new Uint8Array(), old = b.subarray(t.bom ? bomOf(t.enc).length : 0);
    const no = lost.size ? `${encodingName(to)} has no ${[...lost.keys()].slice(0, 6).join(' ')}` : !sameBytes(encode(t.text, t.enc).bytes, old) || decode(bytes, to) !== text ? 'it would not convert back to the same bytes' : '';
    if (no) { refused++; row(was, `✗ refused: ${no}`, some); continue; }
    const x = file([mark, bytes], f.name, f.type); if (f.path || f.webkitRelativePath) x.path = where(f);
    if (b.length === mark.length + bytes.length && sameBytes(b.subarray(0, mark.length), mark) && sameBytes(b.subarray(mark.length), bytes)) { row(was, 'already fine', some); continue; }
    out.push(x); row(was, '✓ converted', some);
  }
  return parts(refused ? bad(`✗ ${num(refused)} ${refused === 1 ? 'file' : 'files'} can't be converted without losing something.`) : null, { Converted: num(out.length), 'Already fine': num(list.filter((x) => x.Result === 'already fine').length), Skipped: num(list.filter((x) => x.Result === 'skipped').length) }, rows(list, { limit: 1000, wrap: true }), out.length ? out : null, list.some((x) => /guess/.test(x.Was)) ? 'Where it says "a guess", look at the letters in the last column. If they are wrong, choose the encoding yourself.' : null);
}, { tags: 'charset utf-8 shift-jis euc-jp bom crlf batch', go: 'Convert' });

/* ---------- will it fit ---------- */
const INSTEAD = { '—': '―', '〜': '～', '‖': '∥', '−': '－', '–': '－', '¥': '￥', '¢': '￠', '£': '￡', '¬': '￢', '‾': '￣', '•': '・', '·': '・', '⋯': '…', '\u00a0': ' ', '\u200b': '', '\ufeff': '', '剝': '剥', '塡': '填', '頰': '頬', '𠮟': '叱' };
const instead = (c, enc) => [INSTEAD[c], c.normalize('NFKC'), c.normalize('NFD').replace(/\p{M}/gu, '')].find((x) => x !== undefined && x !== c && !encode(x, enc).lost.size);
texts.tool('shift-jis-check', 'Shift-JIS Check', 'Which letters of a text don\'t exist in Shift-JIS, and what to write instead', { s: area('Text', '日本語〜テスト — café ☕'), enc: pick('Has to fit in', [['shift_jis', 'Shift-JIS'], ['euc-jp', 'EUC-JP'], ['windows-1252', 'Western (Windows-1252)']], undefined, { hint: 'Shift-JIS means the one of Windows (code page 932), which has letters such as ① and Ⅳ.' }) }, (v) => {
  const s = v.s.replace(/\r\n/g, '\n'), { bytes, lost } = encode(s, v.enc), name = encodingName(v.enc), lines = s.split('\n').map((l) => encode(l, v.enc).bytes.length), longest = Math.max(...lines), facts = { [`Bytes in ${name}`]: num(bytes.length), 'Longest line': `${num(longest)} bytes (line ${num(lines.indexOf(longest) + 1)})` };
  if (!lost.size) return parts(note(`✓ Everything fits in ${name}.`), facts);
  const better = new Map([...lost.keys()].map((c) => [c, instead(c, v.enc)])), split = s.split('\n');
  return parts(bad(`✗ ${num(lost.size)} ${lost.size === 1 ? 'letter does' : 'different letters do'} not exist in ${name}.`), rows([...lost].map(([c, n]) => ({ Letter: c, Code: `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`, Times: num(n), Lines: split.flatMap((l, i) => (l.includes(c) ? [i + 1] : [])).slice(0, 10).join(', '), Instead: better.get(c) === '' ? '(leave it out)' : better.get(c) ?? '–' }))), facts, 'With the letters from the last column:', code([...s].map((c) => better.get(c) ?? c).join('')));
}, { layout: 'even', tags: 'encoding cp932 japanese game text fit' });

/* ---------- full and half width ---------- */
const SMALL = new Map(range(63, (i) => { const c = String.fromCharCode(0xff61 + i), n = c.normalize('NFKC'); return [n === '\u3099' ? '゛' : n === '\u309a' ? '゜' : n, c]; }));
const kana = {
  full: (s) => s.replace(/[\uff61-\uff9f]+/g, (x) => x.normalize('NFKC').replace(/\u3099/g, '゛').replace(/\u309a/g, '゜')),
  half: (s) => s.replace(/[、。「」゛゜ァ-ー]/g, (c) => { const l = [...c.normalize('NFD')].map((x) => SMALL.get(x === '\u3099' ? '゛' : x === '\u309a' ? '゜' : x)); return l.every(Boolean) ? l.join('') : c; }), keep: (s) => s,
};
const latin = { half: (s) => s.replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' '), full: (s) => s.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replace(/ /g, '\u3000'), keep: (s) => s };
texts.tool('kana-width', 'Full and Half Width', 'Change ｶﾅ to カナ and ＡＢＣ１２３ to ABC123, or the other way round', { s: area('Text', 'ｶﾞｲﾄﾞﾌﾞｯｸ　Ｖｏｌ．１２'), kana: pick('Katakana', [['full', 'Full width (カナ)'], ['half', 'Half width (ｶﾅ)'], ['keep', 'As it is']]), latin: pick('Letters, digits and spaces', [['half', 'Half width (ABC 123)'], ['full', 'Full width (ＡＢＣ　１２３)'], ['keep', 'As they are']]) },
  (v) => code(latin[v.latin](kana[v.kana](v.s))), { layout: 'even', tags: 'katakana hankaku zenkaku japanese convert' });
