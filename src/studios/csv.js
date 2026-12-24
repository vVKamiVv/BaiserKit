// CSV Studio: a table you can sort, filter, clean and chart. Every change makes a new table, so undo keeps the old ones.
import { btn, clamp, fail, file, h, handOn, num, range, regex, reEscape, save, sig, toast } from '../lib.js';
import { textOf } from '../bytes.js';
import { accepts, dropZone } from '../form.js';
import { chart } from '../views.js';
import { chartOf, column, csvOf, FNS, KINDS, objects, parse, tabs, toNum, typed, unparse } from '../csv.js';

const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export function sortRows(rows, i, dir) {
  // Empty cells go last whatever the direction.
  return [...rows].sort((a, b) => { const x = a[i], y = b[i]; if (!x.trim() || !y.trim()) return (!x.trim()) - (!y.trim()); const p = toNum(x), q = toNum(y); return dir * (Number.isNaN(p) || Number.isNaN(q) ? order.compare(x, y) : p - q); });
}
export function filterRows(t, i, op, q) {
  const s = q.toLowerCase(), n = toNum(q);
  const T = { has: (x) => x.toLowerCase().includes(s), not: (x) => !x.toLowerCase().includes(s), '=': (x) => x.trim().toLowerCase() === s.trim() || (!Number.isNaN(n) && toNum(x) === n), '!=': (x) => !T['='](x), '>': (x) => (Number.isNaN(n) ? order.compare(x, q) > 0 : toNum(x) > n), '<': (x) => (Number.isNaN(n) ? order.compare(x, q) < 0 : toNum(x) < n), empty: (x) => !x.trim(), full: (x) => !!x.trim() };
  return t.rows.filter((r) => T[op](r[i]));
}
// 2025-4-15, 15.4.2025, 4/15/2025 and dates in words, with a month and a year. Whatever is no real day, such as 31 February, stays as it is.
const MONTH = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i, YEAR = /(?<!\d)\d{4}(?!\d)|^\d{1,2}[-\s][a-z]+[-\s]\d{2}$/i;
export function isoDate(x) {
  const s = x.trim(), a = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/), b = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)/), c = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/);
  const [y, m, day] = (a ? [a[1], a[2], a[3]] : b ? [b[3], b[2], b[1]] : c ? [c[3], c[1], c[2]] : []).map(Number), d = y ? new Date(Date.UTC(y, m - 1, day)) : new Date(MONTH.test(s) && YEAR.test(s) ? `${s} UTC` : NaN);
  if (Number.isNaN(+d) || (y ? d.getUTCMonth() !== m - 1 : !s.match(/\d+/g)?.some((n) => +n === d.getUTCDate()))) return x;
  return d.toISOString().slice(0, 10);
}
const PER = 200, KEEP = 8;

export function csvStudio(root, { files = [] } = {}) {
  let t = null, past = [], name = 'table', sel = 0, page = 0, sort = null, q = '', filter = { c: 0, op: '', v: '' }, tab = 'column', ask = 0;
  const box = h('div', { class: 'studio' });
  root.append(box);
  const load = async (text, n, delimiter) => { try { const p = await parse(text, { all: true, delimiter }); t = { cols: p.cols, rows: p.rows }; past = []; name = n; sel = 0; page = 0; sort = null; q = ''; filter = { c: 0, op: '', v: '' }; draw(); } catch (e) { start(e.message); } };
  const read = async (list) => { const f = list.find((x) => accepts('.csv,.tsv,.txt', x)); if (f) { try { load(await textOf(f), f.name.replace(/\.\w+$/, ''), tabs(f.name)); } catch (e) { start(e.message); } } else if (list.length) start('CSV Studio opens .csv, .tsv and .txt files.'); };
  function start(err) {
    const ta = h('textarea', { placeholder: 'Or paste a table here', 'aria-label': 'Paste a table' });
    box.replaceChildren(...[err && h('div', { class: 'error' }, err), dropZone({ label: 'Drop a CSV or TSV file', accept: '.csv,.tsv,.txt', onfiles: read }), ta,
      h('div', { class: 'bar' }, btn('Open the pasted table', () => load(ta.value, 'pasted'), { class: 'btn main' }), btn('Try a sample', () => load(`date,city,product,units,price\n${range(60, (i) => `2025-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + ((i * 7) % 28)).padStart(2, '0')},${['Lisbon', 'Osaka', 'Lima', 'Cork'][i % 4]},${['Tea', 'Mug', 'Lamp'][i % 3]},${3 + ((i * 5) % 17)},${(4 + ((i * 11) % 30)).toFixed(2)}`).join('\n')}`, 'sample')))].filter(Boolean));
  }
  const change = (next, msg) => { past.push(t); if (past.length > KEEP) past.shift(); t = next; sel = clamp(sel, 0, t.cols.length - 1); draw(); if (msg) toast(msg); };
  const mapCol = (i, f) => change({ cols: t.cols, rows: t.rows.map((r) => { const n = f(r[i], r); return n === r[i] ? r : r.map((x, k) => (k === i ? n : x)); }) });
  const view = () => { let r = filter.op ? filterRows(t, filter.c, filter.op, filter.v) : t.rows; if (q) { const s = q.toLowerCase(); r = r.filter((x) => x.some((c) => c.toLowerCase().includes(s))); } return sort ? sortRows(r, sort.i, sort.dir) : r; };
  const sel_ = (opts, value, onchange, label) => { const s = h('select', { 'aria-label': label, onchange: () => onchange(s.value) }, opts.map((o) => h('option', { value: Array.isArray(o) ? o[0] : o }, Array.isArray(o) ? o[1] : o))); s.value = value; return s; };
  const small = (label, f) => btn(label, () => { try { f(); } catch (e) { toast(e.message); } }, { class: 'btn small' });
  const title = (s) => h('span', { class: 'kicker' }, s);
  const cols = () => t.cols.map((c, i) => [i, c]);

  function tableEl() {
    const list = view(), pages = Math.max(1, Math.ceil(list.length / PER));
    page = clamp(page, 0, pages - 1);
    const edit = (td, r, i) => { const inp = h('input', { type: 'text', value: r[i], 'aria-label': 'Edit the cell' }); let done = false; const end = (keep) => { if (done) return; done = true; if (keep && inp.value !== r[i]) change({ cols: t.cols, rows: t.rows.map((x) => (x === r ? x.map((c, k) => (k === i ? inp.value : c)) : x)) }); else td.textContent = r[i]; }; inp.onblur = () => end(true); inp.onkeydown = (e) => { if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; td.replaceChildren(inp); inp.focus(); inp.select(); };
    return h('div', {}, h('div', { class: 'table-wrap', style: { maxHeight: '66vh' }, tabIndex: 0 }, h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, t.cols.map((c, i) => h('th', { 'aria-sort': sort?.i === i ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none', style: { background: i === sel ? 'color-mix(in srgb, var(--accent) 30%, var(--solid))' : '' } }, h('button', { type: 'button', class: 'tree-key', style: { color: 'inherit' }, title: 'Click to sort', onclick: () => { sel = i; sort = sort?.i === i ? (sort.dir > 0 ? { i, dir: -1 } : null) : { i, dir: 1 }; draw(); } }, `${c}${sort?.i === i ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}`))))),
      h('tbody', {}, list.slice(page * PER, (page + 1) * PER).map((r) => h('tr', {}, r.map((c, i) => { const td = h('td', { title: c }, c); td.ondblclick = () => edit(td, r, i); return td; })))))),
    h('div', { class: 'bar', style: { marginTop: '.5rem' } }, h('span', { class: 'mono muted' }, `${num(list.length)} of ${num(t.rows.length)} rows · ${t.cols.length} columns`), pages > 1 && [small('‹', () => { page--; draw(); }), h('span', { class: 'mono' }, `${page + 1} / ${pages}`), small('›', () => { page++; draw(); })], h('small', { class: 'muted' }, 'Double-click a cell to edit it.')));
  }
  const panels = {
    column() {
      const s = column(t, sel), c = t.cols[sel], nm = h('input', { type: 'text', value: c, 'aria-label': 'Column name' }), sp = h('input', { type: 'text', value: ' ', 'aria-label': 'Split at', style: { width: '4rem' } }), fill = h('input', { type: 'text', placeholder: 'text', 'aria-label': 'Fill empty cells with', style: { width: '7rem' } });
      const other = sel_(cols().filter(([i]) => i !== sel), cols().find(([i]) => i !== sel)?.[0], () => {}, 'Join with');
      const move = (by) => { const to = sel + by; if (to < 0 || to >= t.cols.length) return; const f = (r) => { const x = [...r]; [x[sel], x[to]] = [x[to], x[sel]]; return x; }; const next = { cols: f(t.cols), rows: t.rows.map(f) }; sel = to; sort = null; change(next); };
      const without = (r, ...is) => r.filter((_, k) => !is.includes(k));
      return [h('label', { class: 'field' }, title('COLUMN'), sel_(cols(), sel, (v) => { sel = +v; draw(); }, 'Column')),
        h('table', { class: 'kv' }, h('tbody', {}, [['Type', s.type], ['Filled', num(s.filled)], ['Empty', num(s.empty)], ['Different', num(s.unique)], ...(s.d ? [['Smallest', sig(s.d.min)], ['Largest', sig(s.d.max)], ['Average', sig(+s.d.mean.toPrecision(8))], ['Median', sig(s.d.median)], ['Sum', sig(+s.d.sum.toPrecision(12))]] : []), ...s.top.slice(0, 3).map(([v, n]) => [`"${v.slice(0, 24)}"`, `${num(n)}×`])].map(([a, b]) => h('tr', {}, h('th', {}, a), h('td', {}, b))))),
        h('div', { class: 'bar' }, nm, small('Rename', () => { const v = nm.value.trim(); if (!v || t.cols.some((x, i) => x === v && i !== sel)) fail('The name is empty or taken.'); change({ cols: t.cols.map((x, i) => (i === sel ? v : x)), rows: t.rows }); })),
        h('div', { class: 'bar' }, small('◀ Move', () => move(-1)), small('Move ▶', () => move(1)), small('Delete', () => { if (t.cols.length < 2) fail('This is the only column.'); const i = sel; sort = null; filter = { c: 0, op: '', v: '' }; change({ cols: without(t.cols, i), rows: t.rows.map((r) => without(r, i)) }, `"${c}" deleted`); })),
        title('CHANGE THE VALUES'), h('div', { class: 'bar' }, small('UPPER', () => mapCol(sel, (x) => x.toUpperCase())), small('lower', () => mapCol(sel, (x) => x.toLowerCase())), small('Title', () => mapCol(sel, (x) => x.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase()))), small('Trim', () => mapCol(sel, (x) => x.trim())), small('To number', () => mapCol(sel, (x) => { const n = toNum(x); return Number.isNaN(n) ? x : String(n); })), small('To date', () => mapCol(sel, (x) => (x.trim() ? isoDate(x) : x)))),
        title('FILL EMPTY CELLS'), h('div', { class: 'bar' }, fill, small('Fill', () => mapCol(sel, (x) => (x.trim() ? x : fill.value))), small('From above', () => { let last = ''; mapCol(sel, (x) => { if (x.trim()) last = x; return last; }); }), s.d && small('Average', () => mapCol(sel, (x) => (x.trim() ? x : String(+s.d.mean.toFixed(4)))))),
        title('SPLIT OR JOIN'), h('div', { class: 'bar' }, small('Split at', () => { const p = t.rows.map((r) => r[sel].split(sp.value || ' ')), n = p.reduce((m, x) => Math.max(m, x.length), 1); if (n < 2) fail('Nothing to split there.'); if (n > 50) fail('That would make more than 50 columns.'); const put = (r, x) => [...r.slice(0, sel), ...x, ...r.slice(sel + 1)]; sort = null; change({ cols: put(t.cols, range(n, (k) => `${c} ${k + 1}`)), rows: t.rows.map((r, i) => put(r, range(n, (k) => (p[i][k] ?? '').trim()))) }); }), sp),
        t.cols.length > 1 && h('div', { class: 'bar' }, small('Join with', () => { const o = +other.value; sort = null; const keep = (r, x) => without(r.map((y, k) => (k === sel ? x : y)), o); const next = { cols: keep(t.cols, `${c} ${t.cols[o]}`), rows: t.rows.map((r) => keep(r, [r[sel], r[o]].filter(Boolean).join(' '))) }; if (o < sel) sel--; change(next); }), other)];
    },
    clean() {
      const a = h('input', { type: 'text', placeholder: 'Find', 'aria-label': 'Find' }), b = h('input', { type: 'text', placeholder: 'Replace with', 'aria-label': 'Replace with' }), re = h('input', { type: 'checkbox' }), only = h('input', { type: 'checkbox' });
      const drop = (rows, w) => change({ cols: t.cols, rows }, `${num(t.rows.length - rows.length)} ${w} removed`);
      return [title('WHOLE TABLE'), h('div', { class: 'bar' }, small('Trim all cells', () => change({ cols: t.cols.map((c) => c.trim()), rows: t.rows.map((r) => r.map((x) => x.trim())) }, 'Trimmed')), small('Remove double rows', () => { const s = new Set(); drop(t.rows.filter((r) => { const k = JSON.stringify(r); return !s.has(k) && s.add(k); }), 'double rows'); }), small('Remove empty rows', () => drop(t.rows.filter((r) => r.some((x) => x.trim())), 'empty rows')), small('Remove empty columns', () => { const keep = t.cols.map((_, i) => t.rows.some((r) => r[i].trim())); if (!keep.some(Boolean)) fail('Every column is empty.'); sort = null; filter = { c: 0, op: '', v: '' }; change({ cols: t.cols.filter((_, i) => keep[i]), rows: t.rows.map((r) => r.filter((_, i) => keep[i])) }, `${keep.filter((k) => !k).length} empty columns removed`); }), small('Keep only the rows shown', () => { const rows = view(); q = ''; filter = { c: 0, op: '', v: '' }; drop(rows, 'rows'); }), small('Keep this order', () => { if (!sort) fail('Click a column name to sort first.'); const rows = sortRows(t.rows, sort.i, sort.dir); sort = null; change({ cols: t.cols, rows }, 'Order kept'); })),
        title('FIND AND REPLACE'), a, b, h('label', { class: 'check' }, re, 'Regular expression'), h('label', { class: 'check' }, only, `Only in "${t.cols[sel]}"`),
        btn('Replace all', async () => { if (!a.value) return; const old = t; try { const is = only.checked ? [sel] : range(t.cols.length), flat = t.rows.flatMap((r) => is.map((i) => r[i])); const res = await regex('map', re.checked ? a.value : reEscape(a.value), re.checked ? 'gu' : 'gi', flat, re.checked ? b.value : b.value.replace(/\$/g, '$$$$')); if (t !== old) fail('The table was changed while this was running, so nothing was replaced.'); let k = 0, n = 0; const rows = t.rows.map((r) => { const x = [...r]; for (const i of is) { if (res[k] !== x[i]) n++; x[i] = res[k++]; } return x; }); change({ cols: t.cols, rows }, `${num(n)} cells changed`); } catch (e) { toast(e.message); } }, { class: 'btn main small' })];
    },
    chart() {
      const o = { kind: 'bar', x: t.cols[0], y: t.cols.find((_, i) => column(t, i).type === 'number') ?? t.cols[0], fn: 'sum' }, out = h('div');
      const go = () => { try { out.replaceChildren(chart(chartOf({ cols: t.cols, rows: view() }, o))); } catch (e) { out.replaceChildren(h('div', { class: 'error' }, e.message)); } };
      const f = (label, k, opts) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), sel_(opts, o[k], (v) => { o[k] = v; go(); }, label));
      go();
      return [h('div', { class: 'row' }, f('Chart', 'kind', KINDS), f('Group by', 'x', t.cols), f('Values', 'y', t.cols), f('Show the', 'fn', FNS)), out];
    },
  };
  function draw() {
    const focus = document.activeElement?.dataset?.keep;
    const find = h('input', { type: 'search', placeholder: 'Search the table', value: q, 'data-keep': 'q', 'aria-label': 'Search the table', style: { width: '14rem' }, oninput: () => { q = find.value; page = 0; later(); } });
    const fv = h('input', { type: 'text', value: filter.v, 'data-keep': 'f', 'aria-label': 'Filter value', style: { width: '9rem' }, oninput: () => { filter.v = fv.value; page = 0; later(); } });
    const tabs = h('div', { class: 'bar' }, [['column', 'Column'], ['clean', 'Clean'], ['chart', 'Chart']].map(([k, l]) => btn(l, () => { tab = k; draw(); }, { class: 'btn small', 'aria-pressed': tab === k })));
    const side = h('div', { class: 'panel studio' }, tabs, panels[tab]());
    const body = tab === 'chart' ? h('div', { class: 'studio' }, side, tableEl()) : h('div', { class: 'split' }, tableEl(), side);
    box.replaceChildren(h('div', { class: 'bar' }, h('strong', {}, name), small('Open another', () => start()), small(`Undo${past.length ? ` (${past.length})` : ''}`, () => { if (past.length) { t = past.pop(); sort = null; sel = clamp(sel, 0, t.cols.length - 1); filter.c = clamp(filter.c, 0, t.cols.length - 1); draw(); } }), h('span', { class: 'sep' }),
      small('Save CSV', async () => save(file(`\uFEFF${await csvOf(t)}`, `${name}.csv`))), small('Save TSV', async () => save(file(`\uFEFF${await unparse([t.cols, ...t.rows], '\t')}`, `${name}.tsv`))), small('Save JSON', () => save(file(JSON.stringify(objects(t, typed), null, 2), `${name}.json`))), small('Use in…', async () => handOn(file(await csvOf(t), `${name}.csv`)))),
    h('div', { class: 'bar' }, find, h('span', { class: 'sep' }), 'Where', sel_(cols(), filter.c, (v) => { filter.c = +v; draw(); }, 'Filter column'), sel_([['', '(no filter)'], ['has', 'contains'], ['not', 'does not contain'], ['=', 'is'], ['!=', 'is not'], ['>', 'is more than'], ['<', 'is less than'], ['empty', 'is empty'], ['full', 'is not empty']], filter.op, (v) => { filter.op = v; page = 0; draw(); }, 'Filter'), fv), body);
    if (focus) { const el = box.querySelector(`[data-keep="${focus}"]`); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  }
  const later = () => { clearTimeout(ask); ask = setTimeout(draw, 180); };
  start();
  if (files.length) read(files);
  return () => clearTimeout(ask);
}
