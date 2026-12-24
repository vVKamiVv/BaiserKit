// Tables from CSV text: { cols: [name], rows: [[text]] }. Shared by the CSV tools and CSV Studio.
import { fail, num, range, sig, sum, umd } from './lib.js';

const papa = () => umd('/lib/papaparse/papaparse.min.js', 'Papa');
// A table of texts often has more commas inside its cells than tabs between them. Where a tab follows a comma or stands in quotes, or where the first line has commas and no tab, the comma is what separates. The same goes for semicolons and "|".
const tabbed = (s) => { const l = s.split(/\r?\n/, 10).filter((x) => x.trim()).map((x) => x.replace(/"[^"]*"/g, 'x')), first = l[0] ?? ''; return (first.includes('\t') || !/[,;|]/.test(first)) && l.filter((x) => /[^\t,;|]\t/.test(x)).length * 2 > l.length; };
// The separator that the ending of a file name promises, for `delimiter` below.
export const tabs = (name) => (/\.(?:tsv|tab)$/i.test(name) ? '\t' : '');
// Blank lines are left out, and so are rows without any content at the end, where spreadsheets often leave some. `all` keeps them.
// lines: where in the text each row starts. raw: all rows as they are, the names too, as [line, cells]. loose: takes tables with broken quotes.
export async function parse(text, { delimiter = '', header = true, all = false, loose = false } = {}) {
  const P = await papa(), s = text.replace(/^\uFEFF/, ''), r = P.parse(s, { delimiter: delimiter || (tabbed(s) ? '\t' : P.parse(s, { preview: 10, skipEmptyLines: 'greedy' }).meta.delimiter) });
  const none = (x) => x.every((c) => !c.trim()), blank = (x) => x.length < 2 && none(x); let line = 1, end = r.data.length;
  const at = r.data.map((x) => { const n = line++; for (const c of x) if (/[\r\n]/.test(c)) line += c.match(/\r\n?|\n/g).length; return n; }), errors = r.errors.map((e) => ({ code: e.code, message: e.message, line: at[e.row] ?? 1, cells: r.data[e.row] ?? [] }));
  const open = errors.find((e) => e.code === 'MissingQuotes' || (e.code === 'InvalidQuotes' && e.cells.some((c) => /[\r\n]/.test(c))));
  if (open && !loose) fail(`Line ${open.line}: a quote opens here and is not closed properly, so the lines after it would end up in one cell. Close it, or write a quote inside a value as "".`);
  while (end && (all ? blank : none)(r.data[end - 1])) end--;
  const first = r.data.findIndex((x) => !none(x)), raw = r.data.map((x, i) => [at[i], x]).filter(([, x], i) => i >= first && i < end && (all || !blank(x))), data = raw.map(([, x]) => x);
  if (first < 0) fail('There is no data here.');
  const width = data.reduce((m, x) => Math.max(m, x.length), 0), seen = new Set(), next = new Map();
  if (width * data.length - sum(data.map((x) => x.length)) > 1e7) fail(`One row has ${num(width)} columns, but most of the ${num(data.length)} rows have far fewer. Check which character separates the columns.`);
  const cols = range(width, (i) => {
    const name = (header && data[0][i]?.trim()) || `Column ${i + 1}`;
    let out = name;
    for (let k = next.get(name) ?? 2; seen.has(out); k++) { out = `${name} ${k}`; next.set(name, k + 1); }
    seen.add(out);
    return out;
  });
  const from = header ? 1 : 0, rows = data.slice(from).map((x) => (x.length < width ? [...x, ...Array(width - x.length).fill('')] : x));
  return { cols, rows, lines: raw.slice(from).map(([n]) => n), delimiter: r.meta.delimiter, raw, errors };
}
export const unparse = async (list, delimiter = ',', o = {}) => (await papa()).unparse(list, { delimiter, newline: '\n', ...o });
export const csvOf = (t, delimiter) => unparse([t.cols, ...t.rows], delimiter);
export function colIndex(t, name) {
  const i = t.cols.findIndex((c) => c === name);
  if (i >= 0) return i;
  const j = t.cols.findIndex((c) => c.toLowerCase() === String(name).trim().toLowerCase());
  return j >= 0 ? j : fail(`There is no column "${name}". The columns are: ${t.cols.join(', ')}.`);
}
export const colList = (t, names) => (names.trim() ? names.split(',').map((n) => colIndex(t, n.trim())) : range(t.cols.length));

// "1,234.50", "$12", "15%" and "1e3" are numbers. "007" and "+49 30" stay text, and so do 1e500 and whole numbers so long that they would be rounded.
const real = (t) => { const n = +t; return (/[.e]/i.test(t) ? Number.isFinite(n) : Number.isSafeInteger(n)) ? n : NaN; };
export function toNum(s) {
  const t = String(s).trim();
  if (/^[-+]?(0|[1-9]\d*)?(\.\d+)?(e[-+]?\d+)?$/i.test(t) && /\d/.test(t)) return real(t);
  const m = t.match(/^([-+]?)[$€£¥]?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s?[%€£$¥]?$/);
  return m && !/^0\d/.test(m[2]) ? real(m[1] + m[2].replace(/,/g, '')) : NaN;
}
const DATE = /^\d{4}-\d{1,2}-\d{1,2}([T ]\d{1,2}:\d{2}.*)?$|^\d{1,2}[/.]\d{1,2}[/.]\d{2,4}$/;
export function typeOf(values) {
  const v = values.filter((x) => String(x).trim() !== '');
  if (!v.length) return 'empty';
  if (v.every((x) => /^(true|false|yes|no)$/i.test(x))) return 'yes/no';
  if (v.every((x) => !Number.isNaN(toNum(x)))) return 'number';
  if (v.every((x) => DATE.test(x.trim()))) return 'date';
  return 'text';
}
// Typed values for JSON: numbers, true/false and empty become real ones.
export const typed = (s) => { if (s === '') return null; if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true'; const t = s.trim(), n = /^-?(0|[1-9]\d*)(\.\d+)?(e[-+]?\d+)?$/i.test(t) ? real(t) : NaN; return Number.isNaN(n) ? s : n; };
export const objects = (t, conv = (x) => x) => t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, conv(r[i])])));

/* numbers */
export const quantile = (sorted, p) => { const i = (sorted.length - 1) * p, a = Math.floor(i); return sorted[a] + (sorted[Math.min(a + 1, sorted.length - 1)] - sorted[a]) * (i - a); };
export function describe(list) {
  const s = [...list].sort((a, b) => a - b), n = s.length, mean = sum(s) / n, ss = sum(s.map((x) => (x - mean) ** 2));
  return { n, sorted: s, sum: sum(s), mean, median: quantile(s, 0.5), min: s[0], max: s[n - 1], q1: quantile(s, 0.25), q3: quantile(s, 0.75), varP: ss / n, varS: n > 1 ? ss / (n - 1) : NaN, sdP: Math.sqrt(ss / n), sdS: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN };
}
export function column(t, i) {
  const all = t.rows.map((r) => r[i]), filled = all.filter((x) => x.trim() !== ''), type = typeOf(all), count = new Map();
  filled.forEach((x) => count.set(x, (count.get(x) ?? 0) + 1));
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const d = type === 'number' ? describe(filled.map(toNum)) : null;
  return { type, filled: filled.length, empty: all.length - filled.length, unique: count.size, top, d };
}

export const KINDS = [['bar', 'Bars'], ['line', 'Line'], ['area', 'Area'], ['pie', 'Pie'], ['histogram', 'Histogram'], ['scatter', 'Dots (scatter)']];
export const FNS = [['sum', 'Sum'], ['avg', 'Average'], ['count', 'Count'], ['min', 'Smallest'], ['max', 'Largest']];
// Turns a table into a chart for views.chart().
export function chartOf(t, { kind, x, y, fn = 'sum', title = '', top = 30 }) {
  const X = colIndex(t, x), Y = colIndex(t, y);
  const need = (i) => { const l = t.rows.map((r) => toNum(r[i])).filter((n) => !Number.isNaN(n)); return l.length ? l : fail(`"${t.cols[i]}" has no numbers.`); };
  if (kind === 'histogram') {
    const l = need(Y), d = describe(l), bins = Math.min(40, Math.max(1, Math.ceil(Math.log2(l.length)) + 1)), w = (d.max - d.min) / bins || 1, c = Array(bins).fill(0);
    l.forEach((v) => { c[Math.min(bins - 1, Math.floor((v - d.min) / w))]++; });
    return { kind: 'bar', title: title || `How "${t.cols[Y]}" is spread`, labels: c.map((_, i) => num(d.min + w * i, 2)), series: [{ name: 'Rows', values: c }] };
  }
  if (kind === 'scatter') {
    const points = t.rows.map((r) => [toNum(r[X]), toNum(r[Y])]).filter((p) => !p.some(Number.isNaN));
    if (!points.length) fail('Dots need two columns with numbers.');
    return { kind, title: title || `${t.cols[Y]} by ${t.cols[X]}`, points };
  }
  if (fn !== 'count') need(Y);
  const g = new Map();
  t.rows.forEach((r) => { const v = toNum(r[Y]); if (!g.has(r[X])) g.set(r[X], []); if (fn === 'count' || !Number.isNaN(v)) g.get(r[X]).push(v); });
  let list = [...g].map(([k, v]) => [k || '(empty)', fn === 'count' ? v.length : !v.length ? NaN : fn === 'sum' ? sum(v) : fn === 'avg' ? sum(v) / v.length : v.reduce((a, b) => (fn === 'min' ? Math.min(a, b) : Math.max(a, b)))]);
  // Bars are cut to the biggest, and small slices become one; a line keeps its order and every point.
  const all = list.length, cut = kind === 'bar' && all > top; if (kind === 'pie' || cut) list.sort((a, b) => (b[1] || 0) - (a[1] || 0));
  if (kind === 'pie' && all > 12) list = [...list.slice(0, 11), [`Other (${num(all - 11)})`, sum(list.slice(11).map((x) => Math.max(0, x[1] || 0)))]];
  return { kind, note: cut && `The ${top} biggest of ${num(all)}`, title: title || `${FNS.find((f) => f[0] === fn)[1]} of ${t.cols[Y]} by ${t.cols[X]}`, labels: list.slice(0, cut ? top : all).map((l) => l[0]), series: [{ name: t.cols[Y], values: list.slice(0, cut ? top : all).map((l) => l[1]) }] };
}
export const statRows = (t) => t.cols.map((c, i) => { const s = column(t, i); return { Column: c, Type: s.type, Filled: s.filled, Empty: s.empty, Different: s.unique, ...(s.d ? { Smallest: sig(s.d.min), Largest: sig(s.d.max), Average: sig(+s.d.mean.toPrecision(6)) } : { Smallest: '', Largest: '', Average: '' }), 'Most common': s.top[0]?.[1] > 1 ? `${s.top[0][0]} (${s.top[0][1]})` : '' }; });
