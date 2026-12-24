// Two versions of something: folders, a text and its translation, two runs of a game. Imported by app.js.
import { check, group, many, note, numb, one, parts, pick, rows, text } from '../registry.js';
import { bad, bytesOf, ext, fail, num, size, sum, tick } from '../lib.js';
import { readText } from '../bytes.js';
import { hashFile } from '../hash.js';
import { flatten, parseJson } from '../json.js';
import { parse, tabs } from '../csv.js';
import { yamlToJson } from './data.js';
import { cuesOf, readSubs } from '../subtitles.js';
import { chart } from '../views.js';

const files = group('files'), texts = group('text'), dev = group('developer');
const where = (f) => f.path || f.webkitRelativePath || f.name;
const clip = (s, n = 90) => { const l = s.trim().replace(/\s*\n\s*/g, ' ⏎ '); return l.length > n ? `${l.slice(0, n)} …` : l; };

/* ---------- folders ---------- */
const PIECE = 2 ** 23;
async function sameContents(a, b, ctx) {
  for (let i = 0; i < a.size; i += PIECE) {
    if (ctx.signal.aborted) return null;
    const [x, y] = await Promise.all([a, b].map((f) => bytesOf(f.slice(i, i + PIECE))));
    for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return false;
  }
  return true;
}
files.tool('folder-compare', 'Folder Compare', 'What is new, changed, moved or gone between two folders, such as two builds', {
  a: many('Drop the first folder (the old one)', '*', { folder: true }), b: many('Drop the second folder (the new one)', '*', { folder: true, hint: 'Nothing is changed or sent anywhere. The app only reads.' }), all: check('List the files that are the same too'),
}, async (v, ctx) => {
  // The folders themselves may have different names, so paths count from inside them.
  const inside = (list) => { const p = list.map(where), top = p.every((x) => x.includes('/')) && new Set(p.map((x) => x.split('/')[0])).size === 1 ? p[0].indexOf('/') + 1 : 0; return new Map(list.map((f, i) => [p[i].slice(top), f])); };
  const A = inside(v.a), B = inside(v.b), both = [...A.keys()].filter((k) => B.has(k)), out = [], total = sum(both.map((k) => A.get(k).size)) || 1; let done = 0;
  const put = (Result, File, x, y, Before = '') => out.push({ Result, File, 'Was called': Before, 'Size before': x ? size(x.size) : '–', 'Size after': y ? size(y.size) : '–', Difference: x && y && x.size !== y.size ? `${y.size > x.size ? '+' : '−'}${size(Math.abs(y.size - x.size))}` : '' });
  for (const k of both) {
    const x = A.get(k), y = B.get(k); ctx.progress(done / total, `Comparing ${k}`);
    const same = x.size === y.size && await sameContents(x, y, ctx); if (same === null) return null;
    done += x.size; put(same ? 'Same' : 'Changed', k, x, y);
  }
  // A new file with the contents of one that is gone was moved or renamed. Only files of the same size can be the same.
  const gone = [...A.keys()].filter((k) => !B.has(k)), fresh = [...B.keys()].filter((k) => !A.has(k)), left = new Set(gone), sizes = new Set(gone.map((k) => A.get(k).size)), known = new Map();
  const sum256 = async (f) => { if (!known.has(f)) known.set(f, (await hashFile(f, ['SHA-256'], ctx))?.['SHA-256']); return known.get(f); };
  for (const k of fresh) {
    const y = B.get(k); let from = null;
    if (y.size && sizes.has(y.size)) for (const g of left) { if (A.get(g).size !== y.size) continue; const p = await sum256(A.get(g)), q = await sum256(y); if (!p || !q) return null; if (p === q) { from = g; break; } }
    if (from) { left.delete(from); put('Moved', k, A.get(from), y, from); } else put('New', k, null, y);
  }
  for (const k of left) put('Gone', k, A.get(k), null);
  const n = (r) => out.filter((x) => x.Result === r).length, order = ['Changed', 'New', 'Gone', 'Moved', 'Same'], list = out.filter((x) => v.all || x.Result !== 'Same').sort((x, y) => order.indexOf(x.Result) - order.indexOf(y.Result) || x.File.localeCompare(y.File)), [before, after] = [v.a, v.b].map((l) => sum(l.map((f) => f.size)));
  return parts(n('Same') === out.length ? note(`✓ Both folders hold the same ${num(out.length)} files.`) : null, { Changed: num(n('Changed')), New: num(n('New')), Gone: num(n('Gone')), Moved: num(n('Moved')), Same: num(n('Same')), 'Size before': `${size(before)} in ${num(v.a.length)} files`, 'Size after': `${size(after)} in ${num(v.b.length)} files` },
    list.length ? rows(list, { limit: 1000 }) : null, 'Empty folders are not seen, only files are.');
}, { tags: 'diff directory build release changes version', go: 'Compare', layout: 'stack' });

/* ---------- translations ---------- */
const TABLE = /^(?:csv|tsv|tab)$/, PAIRS = /^(?:ini|properties|lang|strings|cfg|env)$/, SUBS = /^(?:srt|vtt|ass|ssa)$/;
const JAPANESE = { all: /[\u3041-\u3096\u30a1-\u30fa\u3400-\u9fff\uff66-\uff9f]+/, kana: /[\u3041-\u3096\u30a1-\u30fa\uff66-\uff9f]+/ };
const TAGS = String.raw`<[^<>\n]+>|\{[^{}\n]*\}|\[[^\[\]\n]*\]|%(?:\d+\$)?[-+#0]*\d*(?:\.\d+)?(?:hh|h|ll|l|z)?[a-zA-Z%](?![a-zA-Z])|\\(?![nrN](?![a-zA-Z\[]))[A-Za-z]+(?:\[[^\[\]\n]*\]|\d+)?|\\[.|!<>^{}$]|\$[A-Za-z_]\w*`;
const wide = (s) => [...s].reduce((n, c) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6]/.test(c) ? 2 : 1), 0);
const read = async (f) => readText(await bytesOf(f)) ?? fail(`"${f.name}" is not a text file.`);
const isTable = (f) => f && TABLE.test(ext(f.name)), tableOf = async (f, header) => parse((await read(f)).text, { delimiter: tabs(f.name), header });
const columns = async (f, header) => (isTable(f) ? (await tableOf(f, header)).cols : []);
const guess = (list, want, last) => { const i = list.findIndex((c) => want.test(c)), k = i >= 0 ? i : last ? list.length - 1 : 0; return list.length ? [list[k], ...list.filter((_, j) => j !== k)] : []; };
const ORIGINAL = /^(?:ja|jp|jpn|japanese|original|source|src|原文|日本語|text|message)$/i, TRANSLATION = /^(?:en|eng|english|translation|translated|target|tl|訳文|text|message)$/i;
// msgid, msgid_plural and msgstr of a gettext file, with the lines that go on joined.
function po(t) {
  const out = []; let e = {}, key = '', line = 0;
  const end = () => { if (e.msgid) for (const [k, s] of Object.entries(e)) if (/^msgstr/.test(k)) out.push({ at: `line ${e.line}`, a: k.replace(/\D/g, '') > 0 ? e.msgid_plural ?? e.msgid : e.msgid, b: s }); e = {}; key = ''; };
  for (const l of [...t.split(/\r?\n/), '']) {
    line++; const m = l.match(/^\s*(msg\w+(?:\[\d+\])?)?\s*"((?:[^"\\]|\\.)*)"\s*$/);
    if (!m) { if (!l.trim()) end(); continue; }
    if (m[1]) { if ((m[1] === 'msgid' && e.msgid !== undefined) || m[1] === 'msgctxt') end(); key = m[1]; e[key] = ''; if (key === 'msgid') e.line = line; }
    if (key) e[key] += m[2].replace(/\\(.)/g, (x, c) => ({ n: '\n', t: '\t', '"': '"', '\\': '\\' })[c] ?? x);
  }
  end(); return out;
}
// The texts of one file as [{ at, text, key }], in its order.
async function units(f, col, header) {
  if (isTable(f)) { const r = await tableOf(f, header), i = r.cols.indexOf(col); return r.rows.map((x, n) => ({ at: `row ${r.lines[n]}`, text: x[i < 0 ? 0 : i] ?? '' })); }
  const { text: t } = await read(f), e = ext(f.name);
  if (e === 'json' || e === 'yml' || e === 'yaml') { const d = e === 'json' ? parseJson(t) : await yamlToJson(t); return Object.entries(flatten(d)).filter(([, x]) => typeof x === 'string').map(([key, x]) => ({ at: key, key, text: x })); }
  if (PAIRS.test(e)) { let head = ''; return t.split(/\r?\n/).flatMap((l) => { const h = l.match(/^\s*\[(.+)\]\s*$/); if (h) { head = `${h[1]}.`; return []; } const m = l.trim().match(/^(?![#;!]|\/\/)("(?:[^"\\]|\\.)*"\s*|[^=:]+)[=:](.*)$/), k = m && head + m[1].trimEnd(); return m ? [{ at: k, key: k, text: m[2].trim().replace(/;$/, '').trimEnd().replace(/^"(.*)"$/, '$1') }] : []; }); }
  if (SUBS.test(e)) return cuesOf(readSubs(t)).map((c, i) => ({ at: `subtitle ${i + 1}`, text: c.text, shape: c.from.toFixed(1) }));
  return t.replace(/\r?\n$/, '').split(/\r?\n/).map((l, i) => ({ at: `line ${i + 1}`, text: l }));
}
texts.tool('translation-check', 'Translation Check', 'Finds missing lines, lost tags, leftover Japanese and lines that are too long in a translation', {
  a: one('Drop the original', '*', { hint: 'Text line by line, CSV, JSON, YAML, PO, INI and other key=value files, SRT, VTT and ASS.' }), b: one('Drop the translation', '*', { optional: true, hint: 'Not needed when the first file holds both, as PO files and many tables do.' }),
  head: check('The first row has the column names', true, { when: (v) => isTable(v.a) || isTable(v.b) }),
  ca: pick('Column with the original', [''], undefined, { from: async (v) => guess(await columns(v.a, v.head), ORIGINAL), when: (v) => isTable(v.a) }), cb: pick('Column with the translation', [''], undefined, { from: async (v) => guess(await columns(v.b ?? v.a, v.head), TRANSLATION, true), when: (v) => isTable(v.b ?? v.a) }),
  ja: pick('Look for leftover Japanese', [['all', 'Kana and kanji'], ['kana', 'Kana only, for Chinese'], ['', 'No']]), max: numb('Longest row that fits (letters)', 0, { min: 0, hint: '0 turns this off. Japanese letters count as two, tags don\'t count.' }),
  re: text('What counts as a tag', TAGS, { def: TAGS, hint: 'A regular expression. As it is, it finds <b>, {name}, [wait], %s, \\c[1] and $name.' }),
}, async (v, ctx) => {
  let re; try { re = new RegExp(v.re || '(?!)', 'gu'); } catch { try { re = new RegExp(v.re, 'g'); } catch (e) { fail(`The regular expression for tags does not work. ${e.message}`); } }
  const kind = ext(v.a.name); let pairs, unsure = false;
  if (kind === 'po' || kind === 'pot') pairs = po((await read(v.b ?? v.a)).text);
  else if (!v.b && kind === 'json') pairs = (await units(v.a)).map((x) => ({ at: x.at, a: x.key.split('.').at(-1), b: x.text }));
  else if (!v.b && TABLE.test(kind)) { if (v.ca === v.cb) fail('Choose two different columns, or add the translation as a second file.'); const [x, y] = [await units(v.a, v.ca, v.head), await units(v.a, v.cb, v.head)]; pairs = x.map((u, i) => ({ at: u.at, a: u.text, b: y[i].text })); }
  else if (!v.b) fail('Add the translation as the second file.');
  else {
    const A = await units(v.a, v.ca, v.head), B = await units(v.b, v.cb, v.head), both = (x, y) => ({ at: (x ?? y).at, a: x?.text ?? null, b: y?.text ?? null });
    if (A[0]?.key !== undefined && B[0]?.key !== undefined) { const to = new Map(B.map((x) => [x.key, x])), from = new Set(A.map((x) => x.key)); pairs = [...A.map((x) => both(x, to.get(x.key))), ...B.filter((x) => !from.has(x.key)).map((x) => both(null, x))]; } else if (A.length === B.length) pairs = A.map((x, i) => both(x, B[i]));
    else {
      // Without keys, a missing line shows where the tags, numbers and empty lines of the two files stop to fit.
      const { diffArrays } = await import('diff'), shape = (x) => x.shape ?? (x.text.trim() ? `${(x.text.match(re) ?? []).sort().join('')}|${(x.text.replace(re, '').normalize('NFKC').match(/\d+/g) ?? []).join()}` : ''); let i = 0, j = 0;
      ctx.progress(0.3, 'Matching the lines'); await tick(); unsure = true; pairs = [];
      const steps = diffArrays(A.map(shape), B.map(shape), { timeout: 20000 }) ?? fail('The two files are too different to match their lines.');
      for (let k = 0; k < steps.length; k++) {
        const s = steps[k], next = steps[k + 1], swap = (s.removed && next?.added) || (s.added && next?.removed), x = s.added ? (swap ? next.value.length : 0) : s.value.length, y = s.removed ? (swap ? next.value.length : 0) : s.value.length;
        for (let n = 0; n < Math.max(x, y); n++) pairs.push(both(n < x ? A[i + n] : null, n < y ? B[j + n] : null));
        i += x; j += y; if (swap) k++;
      }
    }
  }
  if (!pairs.length) fail('No text was found to compare.');
  const out = [], tagsOf = (s) => (s.match(re) ?? []).filter((t) => !JAPANESE.all.test(t)), without = (a, b) => { const l = [...b]; return a.filter((t) => { const i = l.indexOf(t); if (i < 0) return true; l.splice(i, 1); return false; }); };
  for (const { at, a, b } of pairs) {
    const put = (kind, Problem) => out.push({ kind, Place: at, Problem, Original: clip(a ?? ''), Translation: clip(b ?? '') });
    if (!b?.trim()) { if (a?.trim()) put('miss', b === null ? 'missing' : 'empty'); continue; }
    if (a === null) { put('more', 'not in the original'); continue; }
    if (!a.trim()) { put('more', 'the original is empty here'); continue; }
    const [ta, tb] = [tagsOf(a), tagsOf(b)], lost = without(ta, tb), added = without(tb, ta), bare = b.replace(re, ' '), left = v.ja ? bare.match(new RegExp(JAPANESE[v.ja], 'g')) : null;
    if (lost.length || added.length) put('tag', [lost.length ? `lost ${lost.join(' ')}` : '', added.length ? `added ${added.join(' ')}` : ''].filter(Boolean).join(', '));
    if (a.trim() === b.trim() && (left || /\p{L}{2,}\s+\p{L}{2,}/u.test(a.replace(re, ' ')))) put('same', 'not translated'); else if (left) put('ja', `Japanese left: ${[...new Set(left)].slice(0, 5).join(' ')}`);
    if (v.max > 0) { const long = b.replace(re, (t) => (/^<br\s*\/?>$/i.test(t) ? '\n' : '')).split(/\n|\\[nN]/).map(wide), most = Math.max(...long); if (most > v.max) put('long', `${num(most)} letters in ${long.length > 1 ? `row ${long.indexOf(most) + 1}` : 'the row'}, ${num(most - v.max)} too many`); }
  }
  const n = (k) => num(out.filter((x) => x.kind === k).length), hit = new Set(out.map((x) => x.Place)).size;
  return parts(out.length ? bad(`✗ ${num(out.length)} ${out.length === 1 ? 'problem' : 'problems'} in ${num(hit)} of ${num(pairs.length)} texts.`) : note(`✓ All ${num(pairs.length)} texts are there, with the same tags${v.ja ? ' and no Japanese left' : ''}.`),
    { 'Missing or empty': n('miss'), 'Only in the translation': n('more'), 'Tags that differ': n('tag'), 'Not translated': n('same'), ...(v.ja && { 'Japanese left': n('ja') }), ...(v.max > 0 && { 'Too long': n('long') }) },
    unsure ? 'The files don\'t have the same number of lines, so the lines were matched by their tags, numbers and empty lines. Where a line is missing is an estimate.' : null, out.length ? rows(out.map(({ kind: _, ...x }) => x), { wrap: true, limit: 500 }) : null);
}, { tags: 'localization localisation i18n placeholder untranslated proofread game script po csv json', go: 'Check', layout: 'stack' });

/* ---------- frame times ---------- */
const TIMES = /^(?:ms)?_?(?:frame ?_?times?|betweenpresents)\b|^msbetweenpresents$|^frametime/i, AUTO = 'Find it';
const cells = (l) => l.split(l.includes('\t') ? '\t' : l.includes(';') ? ';' : ',').map((x) => x.trim().replace(/^"(.*)"$/, '$1'));
// The table in a log. Some programs write a few lines about the PC above it.
async function table(f) {
  if (!f) return null;
  const { text: t } = await read(f), l = t.split(/\r?\n/), i = l.slice(0, 60).findIndex((x) => { const c = cells(x); return c.length > 1 ? c.some((y) => TIMES.test(y) || /^time \(ms\)$|^fps$/i.test(y)) : TIMES.test(c[0]); });
  if (i >= 0) return { cols: cells(l[i]), rows: l.slice(i + 1).filter((x) => x.trim()).map(cells) };
  const first = l.findIndex((x) => cells(x).length > 1 && cells(x).some((y) => /[a-z]/i.test(y)) && !/\d\s*ms\b/i.test(x)), more = first >= 0 && cells(l[first + 1] ?? '').length === cells(l[first]).length && cells(l[first + 1]).some((y) => y && !Number.isNaN(+y));
  return more ? { cols: cells(l[first]), rows: l.slice(first + 1).filter((x) => x.trim()).map(cells) } : { cols: [], lines: l };
}
async function frameTimes(f, col, unit) {
  const t = await table(f); let list, name = '', app = '';
  if (t.cols.length) {
    const k = [col, ...t.cols.filter((c) => TIMES.test(c)), ...t.cols.filter((c) => /^time \(ms\)$/i.test(c)), ...t.cols.filter((c) => /^fps$/i.test(c))].map((c) => t.cols.indexOf(c)).find((i) => i >= 0) ?? fail(`Choose the column of "${f.name}" that has the frame times.`), a = t.cols.findIndex((c) => /^application$/i.test(c)); name = t.cols[k];
    let r = t.rows;
    if (a >= 0) { const count = new Map(); r.forEach((x) => count.set(x[a], (count.get(x[a]) ?? 0) + 1)); if (count.size > 1) { app = [...count].sort((x, y) => y[1] - x[1])[0][0]; r = r.filter((x) => x[a] === app); } }
    list = r.map((x) => parseFloat(x[k]));
  } else list = t.lines.map((l) => +(l.match(/(\d+(?:\.\d+)?)\s*ms\b/i) ?? l.match(/^\s*(\d+(?:\.\d+)?)\s*$/) ?? [])[1]);
  list = list.filter(Number.isFinite);
  if (list.length < 10) fail(`"${f.name}" has no frame times that can be read. A log needs a column such as FrameTime or MsBetweenPresents, or one time per line.`);
  const typical = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
  // Some programs write the time since the start instead of the time each frame took.
  if (list.every((x, i) => !i || x >= list[i - 1]) && list.at(-1) - list[0] > 5 * typical(list.slice(1).map((x, i) => x - list[i]))) list = list.slice(1).map((x, i) => x - list[i]);
  const m = typical(list), u = unit !== 'auto' ? unit : /fps/i.test(name) ? 'fps' : /^ms|\(ms\)|ms$/i.test(name) ? 'ms' : m < 1 ? 's' : m < 1000 ? 'ms' : m < 1e6 ? 'us' : 'ns';
  const ms = list.map((x) => (u === 'fps' ? 1000 / x : x * { s: 1e3, ms: 1, us: 1e-3, ns: 1e-6 }[u])).filter((x) => x > 0 && Number.isFinite(x));
  if (!ms.length) fail(`The frame times in "${f.name}" are all zero.`);
  const sorted = [...ms].sort((x, y) => y - x), low = (p) => { const l = sorted.slice(0, Math.max(1, Math.round(sorted.length * p))); return 1000 / (sum(l) / l.length); }, stutters = [], starts = []; let at = 0, run = 0;
  // A stutter takes more than twice as long as the 30 frames before it did on average, and at least 4 ms more.
  ms.forEach((x, i) => { const n = Math.min(i, 30), usual = run / n; if (n >= 5 && x > 2 * usual && x > usual + 4) stutters.push({ at, i, x, usual }); starts.push(at); at += x; run += x - (i >= 30 ? ms[i - 30] : 0); });
  return { name: f.name, app, ms, starts, stutters, total: at, fps: (1000 * ms.length) / at, typical: typical(ms), p99: sorted[Math.floor(sorted.length * 0.01)], low1: low(0.01), low01: low(0.001), worst: sorted[0] };
}
dev.tool('frame-time-report', 'Frame Time Report', 'Average FPS, 1% lows and stutters from a frame time log, for one run or two', {
  a: one('Drop a frame time log', '*', { hint: 'From PresentMon, CapFrameX, MangoHud or FRAPS, or your own log with one time per line.' }), b: one('Drop a second run to compare (optional)', '*', { optional: true }),
  col: pick('Column', [AUTO], undefined, { from: async (v) => [AUTO, ...((await table(v.a))?.cols ?? [])] }), unit: pick('The numbers are', [['auto', 'Find out'], ['ms', 'Milliseconds'], ['s', 'Seconds'], ['us', 'Microseconds'], ['ns', 'Nanoseconds'], ['fps', 'Frames per second']]),
}, async (v) => {
  const col = v.col === AUTO ? '' : v.col, runs = [await frameTimes(v.a, col, v.unit), ...(v.b ? [await frameTimes(v.b, col, v.unit)] : [])], [A, B] = runs, t = (x) => `${num(x, 2)} ms`, f = (x) => num(x, 1);
  const facts = [['Average FPS', (r) => r.fps, f, 1], ['1% low FPS', (r) => r.low1, f, 1], ['0.1% low FPS', (r) => r.low01, f, 1], ['Typical frame', (r) => r.typical, t, -1], ['99 of 100 frames took at most', (r) => r.p99, t, -1], ['Longest frame', (r) => r.worst, t, -1], ['Stutters', (r) => r.stutters.length, (x) => num(x), -1], ['Stutters per minute', (r) => (r.stutters.length / r.total) * 6e4, f, -1], ['Frames', (r) => r.ms.length, (x) => num(x), 0], ['Length', (r) => r.total / 1000, (x) => `${num(x, 1)} s`, 0]];
  const change = (x, y, good) => { if (!x || !good) return ''; const p = (y / x - 1) * 100; return Math.abs(p) < 0.5 ? 'the same' : `${p > 0 ? '+' : '−'}${num(Math.abs(p), 1)}%, ${p * good > 0 ? 'better' : 'worse'}`; };
  // One point for each slice of time: the longest frame in it, so that no stutter is lost.
  const longest = Math.max(...runs.map((r) => r.total)), n = Math.min(400, Math.max(...runs.map((r) => r.ms.length))), slices = runs.map((r) => { const s = Array(n).fill(NaN); r.ms.forEach((x, i) => { const k = Math.min(n - 1, Math.floor((r.starts[i] / longest) * n)); if (!(s[k] >= x)) s[k] = x; }); return s; });
  return parts(B ? rows(facts.map(([k, get, show, good]) => ({ '': k, 'First run': show(get(A)), 'Second run': show(get(B)), Difference: change(get(A), get(B), good) }))) : Object.fromEntries(facts.map(([k, get, show]) => [k, show(get(A))])),
    runs.some((r) => r.app) ? `The log has several programs. This is ${[...new Set(runs.map((r) => r.app).filter(Boolean))].join(' and ')}, the one with the most frames.` : null,
    chart({ kind: 'line', labels: slices[0].map((_, i) => `${num(((i / n) * longest) / 1000, 1)} s`), series: slices.map((values, i) => ({ name: B ? ['First run', 'Second run'][i] : 'Longest frame', values })), title: 'Longest frame in each moment (ms)', h: 380 }),
    A.stutters.length + (B?.stutters.length ?? 0) ? rows(runs.flatMap((r, k) => r.stutters.map((s) => ({ ...(B && { Run: k ? 'second' : 'first' }), At: `${(s.at / 1000).toFixed(2)} s`, Frame: s.i + 1, Took: t(s.x), 'Usual at that point': t(s.usual), ms: s.x }))).sort((x, y) => y.ms - x.ms).slice(0, 200).map(({ ms: _, ...x }) => x)) : null,
    '1% low is the average of the slowest 1 of 100 frames, as FPS. A stutter is a frame that takes more than twice as long as the 30 before it, and at least 4 ms more.');
}, { tags: 'fps benchmark performance stutter presentmon capframex mangohud fraps game', go: 'Read the log', layout: 'stack' });
