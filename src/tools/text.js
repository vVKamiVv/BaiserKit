import { area, check, code, group, html, numb, parts, pick, rows, slide, text } from '../registry.js';
import { btn, copy, esc, fail, file, h, htmlToPdf, markdown, num, range, reEscape, regex, save, shuffle, store, toast } from '../lib.js';
import { textOf } from '../bytes.js';
import { codeView, diffView } from '../views.js';

const { tool, screen } = group('text');
const SAMPLE = 'The quick brown fox jumps over the lazy dog. The dog sleeps on.\n\nWas it really that lazy? Nobody asked the fox.';
const LINES = 'pear\napple\n\nBanana\napple\nitem 10\nitem 2';
const even = { layout: 'even' };
const T = (id, name, desc, fn, ex = SAMPLE, fields = {}, opts = {}) => tool(id, name, desc, { text: area('Text', ex), ...fields }, (v) => fn(v.text, v), { ...even, ...opts });
const lines = (s) => s.replace(/\r\n?/g, '\n').split('\n');
const perLine = (fn) => (s) => lines(s).map(fn).join('\n');

/* ---------- counting ---------- */
const seg = (granularity) => new Intl.Segmenter(undefined, { granularity });
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/;
// Whitespace words, like Word counts them. Scripts without spaces go through the system's word splitter.
export const wordsOf = (s) => (CJK.test(s) ? [...seg('word').segment(s)].filter((x) => x.isWordLike).map((x) => x.segment) : s.match(/\S*[\p{L}\p{N}]\S*/gu) ?? []);
export const graphemes = (s) => [...seg('grapheme').segment(s)].map((x) => x.segment);
const sentences = (s) => [...seg('sentence').segment(s)].map((x) => x.segment.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
const paragraphs = (s) => s.split(/\n\s*\n/).filter((p) => p.trim());
const mins = (words, wpm) => { const s = Math.round((words / wpm) * 60); return s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec`; };
const top = (list, n = 25) => [...list.reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
const lower = (s) => wordsOf(s).map((w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));

T('word-counter', 'Word Counter', 'Count words, characters and sentences as you type', (s) => ({ Words: wordsOf(s).length, Characters: graphemes(s).length, 'Without spaces': graphemes(s.replace(/\s/g, '')).length, Sentences: sentences(s).length, Paragraphs: paragraphs(s).length, Lines: lines(s).length, 'Reading time': mins(wordsOf(s).length, 230) }));
T('character-counter', 'Character Counter', 'Count characters with and without spaces, and bytes', (s) => ({ Characters: graphemes(s).length, 'Without spaces': graphemes(s.replace(/\s/g, '')).length, Letters: (s.match(/\p{L}/gu) ?? []).length, Digits: (s.match(/\p{N}/gu) ?? []).length, Punctuation: (s.match(/\p{P}/gu) ?? []).length, 'UTF-8 bytes': new TextEncoder().encode(s).length, 'UTF-16 units': s.length }));
T('sentence-counter', 'Sentence Counter', 'Count sentences and see how long they are', (s) => { const l = sentences(s), n = l.map((x) => wordsOf(x).length); return parts({ Sentences: l.length, 'Average words per sentence': num(n.reduce((a, b) => a + b, 0) / (l.length || 1), 1), 'Longest (words)': Math.max(0, ...n), 'Shortest (words)': l.length ? Math.min(...n) : 0 }, rows(l.map((x, i) => ({ '#': i + 1, Words: n[i], Sentence: x })), { wrap: true })); });
T('paragraph-counter', 'Paragraph Counter', 'Count paragraphs and the words in each', (s) => { const p = paragraphs(s); return parts({ Paragraphs: p.length }, rows(p.map((x, i) => ({ '#': i + 1, Words: wordsOf(x).length, Paragraph: x })), { wrap: true })); });
T('line-counter', 'Line Counter', 'Count lines, empty lines and unique lines', (s) => { const l = lines(s); return { Lines: l.length, 'With text': l.filter((x) => x.trim()).length, Empty: l.filter((x) => !x.trim()).length, Unique: new Set(l).size, 'Longest (characters)': Math.max(...l.map((x) => graphemes(x).length)) }; }, LINES);
T('reading-time', 'Reading Time', 'Estimate how long a text takes to read or say aloud', (s, v) => { const w = wordsOf(s).length; return { 'Silent reading': mins(w, v.wpm), 'Reading aloud': mins(w, v.say), Words: w }; }, SAMPLE, { wpm: numb('Reading speed (words/min)', 230, { min: 1 }), say: numb('Speaking speed (words/min)', 140, { min: 1 }) });
T('text-analyzer', 'Text Analyzer', 'Words, sentences, reading time, readability and the most used words', (s) => {
  const w = wordsOf(s), n = w.length || 1, st = sentences(s).length || 1;
  const syl = w.reduce((a, x) => a + Math.max(1, (x.toLowerCase().replace(/[^a-z]/g, '').replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length), 0);
  const ease = 206.835 - 1.015 * (n / st) - 84.6 * (syl / n);
  return parts({ Words: w.length, Characters: graphemes(s).length, Sentences: sentences(s).length, Paragraphs: paragraphs(s).length, 'Different words': new Set(lower(s)).size, 'Average word length': num(w.join('').length / n, 1), 'Reading time': mins(w.length, 230), 'Flesch reading ease (English)': `${num(ease, 0)} · ${ease > 80 ? 'very easy' : ease > 60 ? 'plain English' : ease > 30 ? 'hard' : 'very hard'}` }, rows(top(lower(s).filter(Boolean)).map(([word, c]) => ({ Word: word, Times: c, Share: `${num((c / n) * 100, 1)}%` }))));
});
T('duplicate-word-finder', 'Duplicate Word Finder', 'Find words used more than once, and accidental doubles like "the the"', (s) => {
  const twice = [...s.matchAll(/(?<![\p{L}\p{N}])([\p{L}\p{N}']+)\s+\1(?![\p{L}\p{N}])/giu)].map((m) => ({ Doubled: m[0].replace(/\s+/g, ' '), 'At character': m.index + 1 }));
  return parts(twice.length ? rows(twice) : null, rows(top(lower(s).filter(Boolean), 500).filter((x) => x[1] > 1).map(([w, c]) => ({ Word: w, Times: c }))));
}, 'The the dog saw the other dog, and the dog barked.');
T('repeated-phrase-finder', 'Repeated Phrase Finder', 'Find phrases of two or more words that come back', (s, v) => { const w = lower(s).filter(Boolean); return rows(top(range(Math.max(0, w.length - v.n + 1), (i) => w.slice(i, i + v.n).join(' ')), 300).filter((x) => x[1] > 1).map(([p, c]) => ({ Phrase: p, Times: c }))); }, 'at the end of the day we met at the end of the road', { n: slide('Words in a phrase', 3, 2, 8) });

/* ---------- lines ---------- */
T('remove-duplicate-lines', 'Remove Duplicate Lines', 'Keep the first of every repeated line', (s, v) => { const seen = new Set(); const l = lines(s); const out = l.filter((x) => { const k = v.trim ? x.trim() : x; const key = v.fold ? k.toLowerCase() : k; if (v.blank && !key) return true; if (seen.has(key)) return false; seen.add(key); return true; }); return parts(code(out.join('\n')), `${l.length - out.length} removed`); }, LINES, { fold: check('Ignore upper/lower case'), trim: check('Ignore spaces at the ends'), blank: check('Keep empty lines', true) });
T('sort-lines', 'Sort Lines', 'Sort alphabetically, by number inside, or by length', (s, v) => {
  const c = new Intl.Collator(undefined, { numeric: v.by === 'natural', sensitivity: v.cs ? 'variant' : 'base' });
  const l = lines(s).filter((x) => !v.blank || x.trim()).sort(v.by === 'length' ? (a, b) => a.length - b.length || c.compare(a, b) : c.compare);
  return (v.desc ? l.reverse() : l).join('\n');
}, LINES, { by: pick('Order', [['alpha', 'Alphabetical'], ['natural', 'Natural (item 2 before item 10)'], ['length', 'By length']], 'natural'), desc: check('Reverse'), cs: check('Case matters'), blank: check('Drop empty lines', true) });
T('reverse-lines', 'Reverse Lines', 'Flip the order of the lines', (s) => lines(s).reverse().join('\n'), LINES);
T('remove-empty-lines', 'Remove Empty Lines', 'Delete blank lines', (s) => lines(s).filter((x) => x.trim()).join('\n'), LINES);
T('shuffle-lines', 'Shuffle Lines', 'Put lines in a random order', (s) => shuffle(lines(s).filter((x) => x.trim())).join('\n'), LINES, {}, { go: 'Shuffle' });
T('line-numbers', 'Line Numbers', 'Add a number to every line, or take them off', (s, v) => { const l = lines(s); if (v.mode === 'remove') return l.map((x) => x.replace(/^\s*\d+[.):\]|\-\t ]+\s?/, '')).join('\n'); const w = String(v.start + l.length - 1).length; let n = v.start; return l.map((x) => (v.skip && !x.trim() ? x : `${String(n++).padStart(v.pad ? w : 0, '0')}${v.sep.replace('\\t', '\t')}${x}`)).join('\n'); }, LINES, { mode: pick('Do', [['add', 'Add numbers'], ['remove', 'Remove numbers']]), start: numb('Start at', 1), sep: text('After the number', '', { def: '. ' }), pad: check('Pad with zeros'), skip: check('Skip empty lines') });

/* ---------- cleaning ---------- */
const straight = (s) => s.replace(/[\u2018\u2019\u201a\u201b\u2032]/g, "'").replace(/[\u201c\u201d\u201e\u201f\u2033\u00ab\u00bb]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/\u00a0/g, ' ');
const htmlText = (s) => { const d = new DOMParser().parseFromString(s, 'text/html'); d.querySelectorAll('script,style').forEach((x) => x.remove()); return d.body.textContent; };
T('text-cleaner', 'Text Cleaner', 'Trim, dedupe, sort and tidy messy text in one go', (s, v) => {
  if (v.html) s = htmlText(s);
  if (v.quotes) s = straight(s);
  if (v.hidden) s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad]/g, '');
  let l = lines(s);
  if (v.spaces) l = l.map((x) => x.replace(/[^\S\n]+/g, ' '));
  if (v.trim) l = l.map((x) => x.trim());
  if (v.dedupe) { const seen = new Set(); l = l.filter((x) => !x.trim() || (!seen.has(x) && seen.add(x))); }
  if (v.empty) l = l.filter((x) => x.trim());
  if (v.sort) l.sort(new Intl.Collator(undefined, { numeric: true }).compare);
  return l.join(v.join ? ' ' : '\n');
}, '  \u201cHello\u201d   world \n\n\n  \u201cHello\u201d   world \n<b>bold</b>  text ', { trim: check('Trim every line', true), spaces: check('Collapse repeated spaces', true), empty: check('Remove empty lines', true), dedupe: check('Remove duplicate lines'), sort: check('Sort lines'), quotes: check('Straighten quotes and dashes'), hidden: check('Remove invisible characters', true), html: check('Strip HTML tags'), join: check('Join into one line') });
T('trim-whitespace', 'Trim Whitespace', 'Remove spaces at the start and end of every line', (s, v) => perLine((x) => (v.side === 'start' ? x.trimStart() : v.side === 'end' ? x.trimEnd() : x.trim()))(s), '   indented   \n  text  ', { side: pick('Trim', [['both', 'Both ends'], ['start', 'Start only'], ['end', 'End only']]) });
T('remove-extra-spaces', 'Remove Extra Spaces', 'Turn repeated spaces and tabs into one', (s) => perLine((x) => x.replace(/[^\S\n]+/g, ' ').trim())(s), 'too    many \t spaces   here');
T('strip-html-tags', 'Strip HTML Tags', 'Keep only the text of an HTML snippet', (s, v) => htmlText(v.breaks ? s.replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr)\b[^>]*>/gi, '$&\n') : s).replace(/\n{3,}/g, '\n\n').trim(), '<h1>Title</h1><p>Some <b>bold</b> text &amp; more.</p>', { breaks: check('Keep line breaks', true) });
T('smart-quotes', 'Smart Quotes to Straight', 'Swap curly quotes for straight ones, or the other way round', (s, v) => (v.to === 'straight' ? straight(s) : s.replace(/(^|[\s([{\u2014-])"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/(^|[\s([{\u2014-])'/g, '$1\u2018').replace(/'/g, '\u2019')), '\u201cIt\u2019s fine\u201d \u2014 she said\u2026', { to: pick('Convert to', [['straight', 'Straight "quotes"'], ['curly', 'Curly \u201cquotes\u201d']]) });
T('find-replace', 'Find & Replace', 'Replace text, with regular expressions if you want', async (s, v) => {
  if (!v.find) return s;
  const r = await regex('replace', `${v.word ? '\\b(?:' : ''}${v.re ? v.find : reEscape(v.find)}${v.word ? ')\\b' : ''}`, `g${v.cs ? '' : 'i'}${v.re ? 'm' : ''}`, s, v.re ? v.to.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : v.to.replace(/\$/g, '$$$$'));
  return parts(code(r.text), `${r.count} ${v.to ? 'replaced' : 'removed'}`);
}, SAMPLE, { find: text('Find', 'fox'), to: text('Replace with', '', { def: 'cat', demo: true }), cs: check('Case matters'), word: check('Whole words only'), re: check('Regular expression') });

/* ---------- extracting ---------- */
const X = (id, name, desc, re, ex, map = (x) => x) => T(id, name, desc, (s, v) => { let l = (s.match(re) ?? []).map(map).filter(Boolean); if (v.uniq) l = [...new Set(l)]; if (v.sort) l.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); return l.length ? parts(code(l.join('\n')), `${l.length} found`) : 'None found'; }, ex, { uniq: check('No duplicates', true), sort: check('Sort') });
X('extract-urls', 'Extract URLs', 'Pull every link out of a text', /\b(?:https?:\/\/|ftp:\/\/|www\.)[^\s<>"'`{}|\\^[\]]+/gi, 'Docs at https://example.com/docs, mirror at www.example.org.', (x) => x.replace(/[.,;:!?)]+$/, ''));
X('extract-emails', 'Extract Emails', 'Find every email address', /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu, 'Write to ada@example.com or lin.w@mail.example.org.');
X('extract-hashtags', 'Extract Hashtags', 'Collect the #hashtags from posts', /(?<![\p{L}\p{N}_&])#[\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*/gu, 'Great day #sunset #Beach2025 with friends #sunset');
X('extract-mentions', 'Extract Mentions', 'Collect the @mentions from posts', /(?<![\p{L}\p{N}_.])@[\p{L}\p{N}_][\p{L}\p{N}_.]*/gu, 'Thanks @ada and @lin_w for the photos', (x) => x.replace(/\.$/, ''));
X('extract-numbers', 'Extract Numbers', 'Pull every number out of a text', /(?<![\p{L}\d.])-?\d+(?:[.,]\d+)*(?:e[+-]?\d+)?/giu, 'Paid 1,250.50 for 3 items, minus -20 discount.');
X('extract-phone-numbers', 'Extract Phone Numbers', 'Find phone numbers in many common formats', /(?<![\w.])(?:\+|00)?\(?\d{1,4}\)?(?:[\s./-]?\(?\d{2,5}\)?){2,5}(?![\w])/g, 'Call +1 (555) 010-4477 or 020 7946 0958.', (x) => { const n = x.replace(/\D/g, '').length; return n >= 7 && n <= 15 ? x.trim() : ''; });

/* ---------- case ---------- */
export const split = (s) => s.replace(/['\u2019]/g, '').replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const SMALL = new Set('a an and as at but by for in nor of on or per the to up via vs with'.split(' '));
const joinCase = (sep, f = (w) => w.toLowerCase()) => perLine((l) => split(l).map(f).join(sep));
export const slug = (s, sep = '-') => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/[æÆ]/g, 'ae').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').replace(/&/g, ' and ').replace(/['\u2019]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, sep).replace(new RegExp(`^\\${sep}+|\\${sep}+$`, 'g'), '');
const CASES = {
  lowercase: ['lowercase', 'lowercase', 'Make every letter small', (s) => s.toLowerCase()],
  uppercase: ['uppercase', 'UPPERCASE', 'Make every letter a capital', (s) => s.toUpperCase()],
  title: ['title-case', 'Title Case', 'Capitalize the main words, as in a headline', perLine((l) => { let i = 0; const n = (l.match(/\S+/g) ?? []).length; return l.replace(/\S+/g, (w) => { i++; const bare = w.toLowerCase().replace(/[^\p{L}]/gu, ''); return i > 1 && i < n && SMALL.has(bare) ? w.toLowerCase() : w.toLowerCase().replace(/\p{L}/u, (c) => c.toUpperCase()); }); })],
  sentence: ['sentence-case', 'Sentence case', 'Capitalize the first word of every sentence', (s) => s.toLowerCase().replace(/(^|[.!?]\s+|\n\s*)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\bi\b/g, 'I')],
  camel: ['camel-case', 'camelCase', 'Join words, with a capital from the second word on', perLine((l) => split(l).map((w, i) => (i ? cap(w) : w.toLowerCase())).join(''))],
  pascal: ['pascal-case', 'PascalCase', 'Join words, with a capital on every word', perLine((l) => split(l).map(cap).join(''))],
  snake: ['snake-case', 'snake_case', 'Small letters joined by underscores', joinCase('_')],
  kebab: ['kebab-case', 'kebab-case', 'Small letters joined by hyphens', joinCase('-')],
  constant: ['constant-case', 'CONSTANT_CASE', 'Capitals joined by underscores', joinCase('_', (w) => w.toUpperCase())],
  dot: ['dot-case', 'dot.case', 'Small letters joined by dots', joinCase('.')],
  path: ['path-case', 'path/case', 'Small letters joined by slashes', joinCase('/')],
};
T('case-converter', 'Case Converter', 'See your text in every common letter case at once', (s) => Object.fromEntries(Object.values(CASES).map(([, name, , fn]) => [name, fn(s)])), 'hello big World');
for (const [id, name, desc, fn] of Object.values(CASES)) T(id, name, desc, fn, 'hello big World\nparse HTTPRequest now', {}, { tags: 'case convert' });
T('slug-generator', 'Slug Generator', 'Turn a title into a clean web address', (s, v) => lines(s).map((l) => { const x = slug(l, v.sep); if (!v.max || x.length <= v.max) return x; const cut = x.slice(0, v.max); return x[v.max] === v.sep || !cut.includes(v.sep) ? cut : cut.slice(0, cut.lastIndexOf(v.sep)); }).join('\n'), 'Crème Brûlée & 10 Other Desserts!', { sep: pick('Join words with', [['-', 'Hyphen -'], ['_', 'Underscore _']]), max: numb('Longest length (0 = no limit)', 0, { min: 0 }) });

/* ---------- styled Unicode text ---------- */
const abc = (up, low, dig, fix = {}) => (s) => [...s].map((c) => fix[c] ?? (c >= 'A' && c <= 'Z' && up ? String.fromCodePoint(up + c.charCodeAt(0) - 65) : c >= 'a' && c <= 'z' && low ? String.fromCodePoint(low + c.charCodeAt(0) - 97) : c >= '0' && c <= '9' && dig ? String.fromCodePoint(dig + +c) : c)).join('');
const zipMap = (a, b) => { const y = [...b]; return Object.fromEntries([...a].map((c, i) => [c, y[i]])); };
const FLIP = { ...zipMap('abcdefghijklmnopqrstuvwxyz', 'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz'), ...zipMap('ABCDEFGHIJKLMNOPQRSTUVWXYZ', '∀qƆpƎℲפHIſʞ˥WNOԀQɹS┴∩ΛMX⅄Z'), ...zipMap('0123456789', '0ƖᄅƐㄣϛ9ㄥ86'), ...zipMap('.,?!\'"()[]{}<>&_', '˙\'¿¡,„)(][}{><⅋‾') };
const CAPS = zipMap('abcdefghijklmnopqrstuvwxyz', 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ');
const over = (mark) => (s) => graphemes(s).map((c) => (/\s/.test(c) ? c : c + mark)).join('');
const STYLES = {
  Bold: abc(0x1d400, 0x1d41a, 0x1d7ce), 'Bold sans': abc(0x1d5d4, 0x1d5ee, 0x1d7ec),
  Italic: abc(0x1d434, 0x1d44e, 0, { h: 'ℎ' }), 'Italic sans': abc(0x1d608, 0x1d622, 0), 'Bold italic': abc(0x1d468, 0x1d482, 0x1d7ce), 'Bold italic sans': abc(0x1d63c, 0x1d656, 0x1d7ec),
  Cursive: abc(0x1d49c, 0x1d4b6, 0, { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' }), 'Bold cursive': abc(0x1d4d0, 0x1d4ea, 0),
  Gothic: abc(0x1d504, 0x1d51e, 0, { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }), 'Double-struck': abc(0x1d538, 0x1d552, 0x1d7d8, { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' }),
  Monospace: abc(0x1d670, 0x1d68a, 0x1d7f6), Wide: (s) => [...s].map((c) => (c === ' ' ? '\u3000' : c >= '!' && c <= '~' ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join(''),
  Bubble: abc(0x24b6, 0x24d0, 0, { 0: '⓪', ...Object.fromEntries(range(9, (i) => [i + 1, String.fromCodePoint(0x2460 + i)])) }), 'Dark bubble': (s) => abc(0x1f150, 0, 0)(s.toUpperCase()), Square: (s) => abc(0x1f130, 0, 0)(s.toUpperCase()),
  'Small caps': (s) => [...s].map((c) => CAPS[c] ?? c).join(''), Strikethrough: over('\u0336'), Underline: over('\u0332'), Slashed: over('\u0338'),
  'Upside down': (s) => lines(s).map((l) => [...l].map((c) => FLIP[c] ?? c).reverse().join('')).reverse().join('\n'),
};
export const styled = (s, name) => STYLES[name](s);
const F = (id, name, desc, list) => T(id, name, desc, (s) => Object.fromEntries(list.map((k) => [k, STYLES[k](s)])), 'Hello World 123', {}, { tags: 'font unicode instagram bio' });
F('fancy-text-generator', 'Fancy Text Generator', 'Write in 20 Unicode styles you can paste anywhere', Object.keys(STYLES));
F('bold-text-generator', 'Bold Text Generator', 'Bold letters for places without formatting', ['Bold', 'Bold sans', 'Bold italic', 'Bold italic sans', 'Bold cursive']);
F('italic-text-generator', 'Italic Text Generator', 'Italic letters for places without formatting', ['Italic', 'Italic sans', 'Bold italic', 'Bold italic sans']);
F('cursive-text-generator', 'Cursive Text Generator', 'Handwriting-style letters', ['Cursive', 'Bold cursive', 'Gothic']);
F('strikethrough-text', 'Strikethrough Text', 'Cross text out anywhere', ['Strikethrough', 'Slashed', 'Underline']);
F('upside-down-text', 'Upside Down Text', 'Turn text on its head', ['Upside down']);
F('small-caps-text', 'Small Caps Text', 'Tiny capital letters', ['Small caps']);
F('bubble-text', 'Bubble Text', 'Letters in circles and squares', ['Bubble', 'Dark bubble', 'Square']);
T('fancy-to-plain-text', 'Fancy Text to Plain Text', 'Turn styled Unicode letters back into normal ones', (s) => {
  const back = Object.fromEntries(Object.entries(CAPS).filter(([k, v]) => k !== v).map(([k, v]) => [v, k]));
  // Enclosed capitals have no standard plain form, so map their three blocks by hand.
  const boxed = (p) => [0x1f130, 0x1f150, 0x1f170].find((b) => p >= b && p < b + 26);
  return [...s.replace(/[\u0332\u0335-\u0338]/g, '').normalize('NFKC')].map((c) => { const p = c.codePointAt(0), b = boxed(p); return back[c] ?? (b ? String.fromCharCode(p - b + 65) : c); }).join('');
}, '𝗛𝗲𝗹𝗹𝗼 𝓦𝓸𝓻𝓵𝓭 ⓑⓤⓑⓑⓛⓔ ꜱᴍᴀʟʟ');

/* ---------- Markdown ---------- */
const MD = '# Notes\n\nSome **bold** and _italic_ text with a [link](https://example.com).\n\n## Tasks\n\n- [x] Write\n- [ ] Edit\n\n| Item | Qty |\n|---|---|\n| Tea | 2 |\n\n```js\nconst a = 1;\n```';
export async function formatWith(src, parser, plugins, opts = {}) {
  const { format } = await import('prettier/standalone.mjs');
  const mods = await Promise.all(plugins.map((p) => import(`prettier/plugins/${p}.mjs`)));
  try { return await format(src, { parser, plugins: mods.map((m) => m.default ?? m), ...opts }); } catch (e) { return fail(e.message.split('\n').slice(0, 8).join('\n')); }
}
screen('markdown-editor', 'Markdown Editor', 'Write Markdown with a live preview. Your draft is kept on this PC', (root, { files }) => {
  const prev = h('div', { class: 'panel prose', style: { overflow: 'auto', maxHeight: '72vh' }, 'aria-label': 'Preview' });
  const ta = h('textarea', { 'aria-label': 'Markdown', style: { minHeight: '72vh' }, value: store.get('md-draft', MD) });
  let n = 0;
  const draw = async () => { const mine = ++n; store.set('md-draft', ta.value); const out = await markdown(ta.value, true); if (mine === n) prev.innerHTML = out; };
  const read = async (f) => { try { ta.value = await textOf(f); } catch (e) { toast(e.message); } draw(); };
  const wrap = (a, b = a, ph = 'text') => { const { selectionStart: s, selectionEnd: e } = ta; const sel = ta.value.slice(s, e) || ph; ta.setRangeText(a + sel + b, s, e, 'end'); ta.setSelectionRange(s + a.length, s + a.length + sel.length); ta.focus(); draw(); };
  const line = (p) => { const s = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1; const e = ta.selectionEnd; ta.setRangeText(ta.value.slice(s, e).split('\n').map((l) => p + l).join('\n'), s, e, 'end'); ta.focus(); draw(); };
  const S = { class: 'btn small' };
  ta.oninput = draw;
  ta.onkeydown = (e) => { if (e.ctrlKey && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); wrap(e.key === 'b' ? '**' : '_'); } };
  const open = h('input', { type: 'file', accept: '.md,.markdown,.txt', hidden: true, onchange: async () => { if (open.files[0]) { await read(open.files[0]); } open.value = ''; } });
  root.append(h('div', { class: 'studio' }, h('div', { class: 'bar' }, btn('B', () => wrap('**'), { ...S, 'aria-label': 'Bold' }), btn('I', () => wrap('_'), { ...S, 'aria-label': 'Italic' }), btn('H', () => line('## '), { ...S, 'aria-label': 'Heading' }), btn('List', () => line('- '), S), btn('Quote', () => line('> '), S), btn('Code', () => wrap('`'), S), btn('Link', () => wrap('[', '](https://)'), S), h('span', { class: 'sep' }),
    btn('Open', () => open.click(), S), btn('Save .md', () => save(file(ta.value, 'notes.md')), { class: 'btn main small' }), btn('Save HTML', async () => save(file(`<!doctype html><meta charset="utf-8"><title>Notes</title>\n${await markdown(ta.value)}`, 'notes.html')), S), btn('Save PDF', async () => save(await htmlToPdf(await markdown(ta.value), 'notes.pdf', { css: 'th,td{border:1px solid #ccc;padding:4px 8px}' })), S), btn('Copy HTML', async () => copy(await markdown(ta.value)), S), open), h('div', { class: 'half' }, ta, prev)));
  if (files?.[0]) read(files[0]); else draw();
}, { accept: '.md,.markdown,.txt', tags: 'md write' });
T('markdown-preview', 'Markdown Preview', 'Render a Markdown file the full width of the window', async (s) => html(await markdown(s, true)), MD, {}, { layout: 'stack' });
T('markdown-to-html', 'Markdown to HTML', 'Convert Markdown to clean HTML', async (s) => codeView(await markdown(s), 'xml', 'page.html'), MD);
T('html-to-markdown', 'HTML to Markdown', 'Convert HTML to Markdown', async (s) => { const TD = (await import('turndown')).default; return code(new TD({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' }).turndown(s), 'page.md'); }, '<h2>Title</h2><p>Some <strong>bold</strong> text and a <a href="https://example.com">link</a>.</p><ul><li>One</li><li>Two</li></ul>');
const heads = (s) => { let fence = false; return lines(s).flatMap((l) => { if (/^\s*(```|~~~)/.test(l)) fence = !fence; const m = !fence && l.match(/^(#{1,6})\s+(.+?)\s*#*$/); return m ? [{ level: m[1].length, text: m[2].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '') }] : []; }); };
T('markdown-toc', 'Markdown TOC Generator', 'Make a linked table of contents from the headings', (s, v) => { const seen = { __proto__: null }; const l = heads(s).filter((x) => x.level >= v.from && x.level <= v.to); const min = Math.min(...l.map((x) => x.level)); return l.length ? l.map((x) => { let id = x.text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-'); const n = seen[id] ?? 0; seen[id] = n + 1; if (n) id += `-${n}`; return `${'  '.repeat(x.level - min)}- [${x.text}](#${id})`; }).join('\n') : 'No headings found'; }, MD, { from: numb('From level', 1, { min: 1, max: 6 }), to: numb('To level', 3, { min: 1, max: 6 }) });
T('markdown-link-extractor', 'Markdown Link Extractor', 'List every link and image in a Markdown file', (s) => rows([...s.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|<(https?:[^>\s]+)>|^\s*\[([^\]]+)\]:\s*(\S+)/gm)].map((m) => ({ Kind: m[1] ? 'Image' : m[5] ? 'Reference' : 'Link', Text: m[2] ?? m[5] ?? '', Address: m[3] ?? m[4] ?? m[6] }))), MD);
T('markdown-formatter', 'Markdown Formatter', 'Tidy spacing, lists and tables in Markdown', async (s, v) => code(await formatWith(s, 'markdown', ['markdown'], { proseWrap: v.wrap, printWidth: v.w }), 'formatted.md'), '# Title\n* one\n* two\n\n|a|b|\n|-|-|\n|1|long cell|', { wrap: pick('Long lines', [['preserve', 'Leave as they are'], ['always', 'Wrap'], ['never', 'Join']]), w: numb('Line width', 80, { min: 20, max: 400, step: 1, when: (v) => v.wrap === 'always' }) });

/* ---------- compare and generate ---------- */
const D = (id, name, desc, a, b, mode = 'lines') => tool(id, name, desc, { a: area('Before', a), b: area('After', b), mode: pick('Compare', [['lines', 'Line by line'], ['words', 'Word by word'], ['chars', 'Character by character']], mode), fold: check('Ignore upper/lower case'), space: check('Ignore spaces at line ends') }, (v) => diffView(v.a, v.b, v.mode, { ignoreCase: v.fold, ignoreSpace: v.space }), { tags: 'compare' });
D('text-diff', 'Text Diff', 'See what changed between two texts', 'The cat sat on the mat.\nIt was warm.', 'The cat slept on the mat.\nIt was warm.\nThe end.', 'words');
D('markdown-diff', 'Markdown Diff', 'Compare two versions of a Markdown file', '# Plan\n\n- Buy tea\n- Call Lin', '# Plan\n\n- Buy coffee\n- Call Lin\n- Sleep');
const LATIN = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');
const latin = (n, opening) => range(n, (i) => (opening && i < 8 ? LATIN[i] : LATIN[Math.floor(Math.random() * LATIN.length)]));
tool('lorem-ipsum', 'Lorem Ipsum', 'Filler text by the word, sentence or paragraph', { unit: pick('Make', [['p', 'Paragraphs'], ['s', 'Sentences'], ['w', 'Words']]), n: numb('How many', 3, { min: 1, max: 500 }), start: check('Start with "Lorem ipsum"', true), tags: check('Wrap in <p> tags') }, (v) => {
  let first = v.start;
  const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const sentence = () => { const w = latin(between(8, 15), first); first = false; return `${cap(w[0])} ${w.slice(1).join(' ')}.`; };
  const n = Math.min(500, Math.max(1, v.n || 1));
  if (v.unit === 'w') return latin(n, first).join(' ');
  if (v.unit === 's') return range(n, sentence).join(' ');
  const p = range(n, () => range(between(4, 6), sentence).join(' '));
  return v.tags ? p.map((x) => `<p>${esc(x)}</p>`).join('\n') : p.join('\n\n');
});
