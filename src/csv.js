// Tables from CSV text: { cols: [name], rows: [[text]] }. Shared by the CSV tools and CSV Studio.
import { fail, num, range, sig, sum, umd } from './lib.js';

const papa = () => umd('/lib/papaparse/papaparse.min.js', 'Papa');
export async function parse(text, { delimiter = '', header = true } = {}) {
  const r = (await papa()).parse(text.replace(/^\uFEFF/, ''), { delimiter, skipEmptyLines: 'greedy' });
  if (!r.data.length) fail('There is no data here.');
  const width = r.data.reduce((m, x) => Math.max(m, x.length), 0), seen = new Set(), next = new Map();
  if (width * r.data.length - sum(r.data.map((x) => x.length)) > 1e7) fail(`One row has ${num(width)} columns, but most of the ${num(r.data.length)} rows have far fewer. Check which character separates the columns.`);
  const cols = range(width, (i) => {
    const name = (header && r.data[0][i]?.trim()) || `Column ${i + 1}`;
    let out = name;
    for (let k = next.get(name) ?? 2; seen.has(out); k++) { out = `${name} ${k}`; next.set(name, k + 1); }
    seen.add(out);
    return out;
  });
  const rows = (header ? r.data.slice(1) : r.data).map((x) => (x.length < width ? [...x, ...Array(width - x.length).fill('')] : x));
  return { cols, rows, delimiter: r.meta.delimiter, lengths: r.data.map((x) => x.length), errors: r.errors.filter((e) => e.type !== 'Delimiter') };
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

// "1,234.50", "$12", "15%" and "1e3" are numbers. "007" and "+49 30" stay text.
export function toNum(s) {
  const t = String(s).trim();
  if (/^[-+]?(0|[1-9]\d*)?(\.\d+)?(e[-+]?\d+)?$/i.test(t) && /\d/.test(t)) return +t;
  const m = t.match(/^([-+]?)[$€£¥]?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s?[%€£$¥]?$/);
  return m && !/^0\d/.test(m[2]) ? +(m[1] + m[2].replace(/,/g, '')) : NaN;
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
export const typed = (s) => { if (s === '') return null; if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true'; const t = s.trim(); return /^-?(0|[1-9]\d*)(\.\d+)?(e[-+]?\d+)?$/i.test(t) && (t.length < 16 || /[.e]/i.test(t)) ? +t : s; };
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
  // Bars and slices are cut to the biggest; a line keeps its order and every point.
  if (kind === 'pie' || (kind === 'bar' && list.length > top)) list = list.sort((a, b) => b[1] - a[1]).slice(0, kind === 'pie' ? 12 : top);
  return { kind, title: title || `${FNS.find((f) => f[0] === fn)[1]} of ${t.cols[Y]} by ${t.cols[X]}`, labels: list.map((l) => l[0]), series: [{ name: t.cols[Y], values: list.map((l) => l[1]) }] };
}
export const statRows = (t) => t.cols.map((c, i) => { const s = column(t, i); return { Column: c, Type: s.type, Filled: s.filled, Empty: s.empty, Different: s.unique, ...(s.d ? { Smallest: sig(s.d.min), Largest: sig(s.d.max), Average: sig(+s.d.mean.toPrecision(6)) } : { Smallest: '', Largest: '', Average: '' }), 'Most common': s.top[0]?.[1] > 1 ? `${s.top[0][0]} (${s.top[0][1]})` : '' }; });
