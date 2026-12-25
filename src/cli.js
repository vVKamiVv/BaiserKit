// The page's half of the command line, loaded by cli.js in the main process: reads the options, runs the tool, turns the result into text.
// Recipes (studios/recipes.js) run their steps with apply().
import { tools } from './registry.js';
import { accepts, missing, today, unfilled } from './form.js';
import { blame, file, fromDisk, num, size, sum, UserError } from './lib.js';
import { textOf } from './bytes.js';

class Wrong extends Error { name = 'Wrong'; }
const readText = async (f) => { try { return await textOf(f); } catch (e) { throw new Wrong((await blame(e, [f])).message); } };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const isFile = (d) => d.t === 'file' || d.t === 'files', isText = (d) => d.t === 'text' || d.t === 'area', fromFile = (d) => d.t === 'area' || d.t === 'pass';
const YES = /^(yes|true|on|1)$/i, NO = /^(no|false|off|0)$/i;
function find(id) {
  const t = tools.get(id);
  if (!t) throw new Wrong(`There is no tool "${id}". Try: kit list`);
  if (!t.run) throw new Wrong(`"${t.name}" has a screen of its own, so it only works in the window.`);
  return t;
}

export function list(words) {
  const w = words.toLowerCase().split(/\s+/).filter(Boolean), hit = [...tools.values()].filter((t) => t.run && w.every((x) => `${t.id} ${t.name} ${t.desc} ${t.tags ?? ''}`.toLowerCase().includes(x)));
  return hit.length ? hit.map((t) => `${t.id}\t${t.name}\t${t.desc}`).join('\n') : 'No tool matches that.';
}
const KIND = { file: '<file>', files: '<files or folder>', text: '<text>', area: '<text or @file>', pass: '<text or @file>', num: '<number>', range: '<number>', color: '<#rrggbb>', date: '<yyyy-mm-dd>', time: '<hh:mm>', stamp: '<yyyy-mm-ddThh:mm>', check: '<yes or no>', pick: '<choice>', rects: '<x,y,width,height>', span: '<from-to>', pages: '<pages>' };
export function help(id) {
  const t = find(id), first = (d) => String(d.def ?? d.options[0][0]);
  const about = (d) => [d.label,
    isFile(d) && d.accept !== '*' && d.accept,
    !isFile(d) && d.min !== undefined && (d.max === undefined ? `from ${d.min}` : `${d.min} to ${d.max}`),
    d.t === 'pick' && (d.from ? 'depends on your data' : d.options.map(([v, l]) => (v === '' ? `"" (${l})` : String(v) === l ? l : `${v} (${l})`)).join(', ')),
    d.t === 'rects' && `in pixels, or all four with %${d.multi ? '. May be given several times' : ''}`,
    d.t === 'span' && 'for example 0:05-1:20. Without it, everything',
    d.demo && `for example "${d.def}". Without it, empty`].filter(Boolean).join('. ');
  // An example stands in for a text that is left out. For a long text it doesn't, so it is shown on its own.
  const sample = (d) => { const l = d.t === 'area' && !d.def && d.ex ? d.ex.replace(/\n$/, '').split('\n') : [], pad = `\n${' '.repeat(35)}`; return l.length ? `${pad}For example:${l.slice(0, 8).map((x) => `${pad}  ${x.length > 100 ? `${x.slice(0, 99)}…` : x}`).join('')}${l.length > 8 ? `${pad}  …` : ''}` : ''; };
  const usual = (d) => (d.t === 'check' ? (d.def ? 'yes' : 'no') : d.t === 'pick' ? (d.from ? '' : first(d)) : d.t === 'rects' || d.demo ? '' : d.def || (d.t === 'text' && d.ex) || (d.def ?? ''));
  return `${t.name}: ${t.desc}\n\n${Object.entries(t.fields).map(([k, d]) => `${`  --${k} ${KIND[d.t]}`.padEnd(32)} ${about(d)}${usual(d) === '' ? '' : ` [${usual(d)}]`}${typeof d.hint === 'string' ? `. ${d.hint}` : ''}${sample(d)}`).join('\n')}\n\nThe label works as a name too: --${slug(Object.values(t.fields)[0]?.label ?? 'name')}`;
}

let tool, given, files, made, results, remarks;
const OWN = /^-([ofjcm])$/;
// Sorts the arguments. own: the options for every tool. disk: what has to be read from the disk, as [{ key, paths }]. Key '' is for files without a field.
export function plan(id, args) {
  tool = find(id); given = {}; files = {}; made = [];
  const own = {}, disk = new Map(), read = (key, p) => disk.set(key, [...(disk.get(key) ?? []), p]);
  for (let i = 0; i < args.length; i++) {
    const flag = args[i].match(OWN)?.[1];
    if (flag) { const more = flag === 'o' || flag === 'm'; if (more && args[++i] === undefined) throw new Wrong(`Something is missing after -${flag}.`); own[flag] = more ? args[i] : true; continue; }
    const m = args[i].match(/^--([^=]+)(?:=([^]*))?$/);
    if (!m) { read('', args[i]); continue; }
    const [k, d] = Object.entries(tool.fields).find(([x]) => x === m[1]) ?? Object.entries(tool.fields).find(([, x]) => slug(x.label) === m[1].toLowerCase()) ?? [];
    if (!d) throw new Wrong(`"${tool.name}" has no option --${m[1]}. Try: kit help ${id}`);
    // A text can look like an option for every tool, such as -c. A file can't.
    const free = () => args[i + 1] !== undefined && !args[i + 1].startsWith('--') && !(isFile(d) && OWN.test(args[i + 1]));
    let v = m[2];
    if (v === undefined && d.t === 'check') v = free() && (YES.test(args[i + 1]) || NO.test(args[i + 1])) ? args[++i] : 'yes';
    if (v === undefined) { if (!free()) throw new Wrong(`Something is missing after --${m[1]}. For a value that starts with --, write --${m[1]}=…`); v = args[++i]; }
    if (isFile(d)) { read(k, v); while (d.t === 'files' && m[2] === undefined && free()) read(k, args[++i]); } else if (fromFile(d) && /^@[^@]/.test(v)) read(k, v.slice(1)); else (given[k] ??= []).push(fromFile(d) ? v.replace(/^@@/, '@') : v);
  }
  if (own.m !== undefined && !/^\d+$/.test(own.m)) throw new Wrong('-m needs a number.');
  return { own, disk: [...disk].map(([key, paths]) => ({ key, paths })) };
}
export async function take(key, paths) {
  const list = fromDisk(paths), d = tool.fields[key];
  const put = (k, x, l) => { const ok = l.filter((f) => accepts(x.accept, f)), used = x.t === 'file' ? ok.slice(0, 1) : ok; if (used.length) files[k] = [...(files[k] ?? []), ...used]; return used; };
  if (d && isFile(d)) { if (!put(key, d, list).length) throw new Wrong(`--${key} got no file that "${tool.name}" can open.`); return; }
  // The line break at the end of a password file is no part of the password.
  if (d) { if (list.length !== 1) throw new Wrong(`--${key} needs one file after the @.`); const t = await readText(list[0]); given[key] = [d.t === 'pass' ? t.replace(/\r?\n$/, '') : t]; return; }
  let left = list;
  for (const [k, x] of Object.entries(tool.fields)) if (isFile(x) && !files[k]) { const used = new Set(put(k, x, left)); left = left.filter((f) => !used.has(f)); }
  const box = left.length && Object.entries(tool.fields).find(([k, x]) => x.t === 'area' && !given[k]);
  if (box) given[box[0]] = [await readText(left.shift())];
  // A folder may hold more than the tool can open, as in the window. A file that was named may not be dropped in silence.
  const lost = left.find((f) => !f.path); if (lost) throw new Wrong(`"${tool.name}" has no use for "${lost.name}".`);
}

const seconds = (s) => s.split(':').reduce((a, x) => a * 60 + (x.trim() ? +x : NaN), 0);
const DATES = { date: ['date', 10], stamp: ['datetime-local', 19], time: ['time'] };
// Gives every field the value that the window would give it. given: { field: ['text', …] }, files: { field: [File, …] }
async function values(tool, given, files, remarks) {
  const v = {}, late = [], bad = (k, raw) => { throw new Wrong(`--${k} (${tool.fields[k].label}) can't be "${raw}". Try: kit help ${tool.id}`); };
  const make = {
    file: (d, raw, k) => files[k]?.[0] ?? null, files: (d, raw, k) => files[k] ?? [],
    // demo: the window starts with this text, where you see it. Here it would end up in the result unseen.
    text: (d, raw) => raw ?? (d.demo ? '' : d.def || d.ex), area: (d, raw) => raw ?? (d.def || d.ex), pass: (d, raw) => raw ?? '', pages: (d, raw) => raw ?? d.def,
    num: (d, raw, k) => { if (raw === undefined) return d.def ?? NaN; if (raw.trim() === '') return NaN; if (!Number.isFinite(+raw)) bad(k, raw); return +raw; },
    range: (d, raw, k) => { const n = +(raw ?? d.def); if (raw?.trim() === '' || !(n >= d.min && n <= d.max)) bad(k, raw); return n; },
    check: (d, raw, k) => { if (raw !== undefined && !YES.test(raw) && !NO.test(raw)) bad(k, raw); return raw === undefined ? d.def : YES.test(raw); },
    color: (d, raw, k) => { if (raw !== undefined && !/^#[0-9a-f]{6}$/i.test(raw)) bad(k, raw); return (raw ?? d.def).toLowerCase(); },
    pick: (d, raw, k) => { const hit = raw === undefined ? [d.def ?? d.options[0][0]] : d.options.find(([x]) => String(x) === raw) ?? d.options.find(([, l]) => String(l).toLowerCase() === raw.toLowerCase()); if (!hit) bad(k, raw); return String(hit[0]); },
  };
  // The browser's own date fields decide what a date is, as they do in the window.
  make.date = make.stamp = make.time = (d, raw, k) => { const [type, cut] = DATES[d.t], got = Object.assign(document.createElement('input'), { type, value: raw ?? d.def ?? (cut ? today().slice(0, cut) : '09:00') }).value; if (raw && !got) bad(k, raw); return got; };
  for (const [k, d] of Object.entries(tool.fields)) if (d.t === 'rects' || d.t === 'span' || d.from) { late.push([k, d]); v[k] = d.t === 'rects' ? [] : ''; } else v[k] = make[d.t](d, given[k]?.at(-1), k);
  for (const [k, d] of Object.entries(tool.fields)) {
    if (missing({ fields: { [k]: d } }, v)) throw new Wrong(`"${tool.name}" needs --${k} ${KIND[d.t]} (${d.label}${d.min > 1 ? `, at least ${d.min}` : ''}).`);
    // The window shows the result for an example. Here that would look like the real thing, so say so, and refuse it for whole texts.
    if (isText(d) && d.ex && !given[k] && !d.def && (!d.when || d.when(v))) { if (d.t === 'area') throw new Wrong(`"${tool.name}" needs --${k} ${KIND[d.t]} (${d.label}).`); remarks.push(`Without --${k} (${d.label}), this uses "${d.ex}".`); }
  }
  // These look at the files or at the other values first.
  for (const [k, d] of late) {
    const raw = given[k];
    if (d.when && !d.when(v)) continue;
    if (d.t === 'pick') {
      const l = await d.from(v), x = raw?.at(-1) ?? (l.includes(d.def) ? d.def : l[0] ?? ''); if (raw && !l.includes(x)) throw new Wrong(`--${k} (${d.label}) can be: ${l.join(', ')}`); v[k] = x;
    } else if (d.t === 'span') {
      const { length } = await d.from(v), [from, to, more] = raw ? raw.at(-1).split('-').map(seconds) : [0, length]; if (!(from >= 0 && from < to && from < length) || more !== undefined) bad(k, raw.at(-1)); v[k] = { from, to: Math.min(to, length) };
    } else if (raw) {
      const c = await d.from(v); v[k] = raw.map((s) => { const [x, y, w, h, more] = s.split(',').map((t, i) => (t.trim().endsWith('%') ? parseFloat(t) / 100 : t.trim() ? +t / (i % 2 ? c.height : c.width) : NaN)); if (!(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w < 1 + 1e-9 && y + h < 1 + 1e-9) || more !== undefined) throw new Wrong(`--${k} "${s}" is not inside the picture, which has ${c.width} × ${c.height} pixels. Write x,y,width,height.`); return { x, y, w, h }; });
    } else if (d.def) v[k] = d.def; else if (!d.multi) throw new Wrong(`"${tool.name}" needs --${k} ${KIND.rects} (${d.label}).`);
  }
  const gap = unfilled(tool, v); if (gap) throw new Wrong(gap);
  return v;
}

/* ---------- results ---------- */
const plain = (x) => (x instanceof Node ? x.textContent : x && typeof x === 'object' ? JSON.stringify(x) : x ?? '');
// Columns that hold nothing but buttons have no name.
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k.trim()).map(([k, x]) => [k, plain(x)]));
const table = (list) => (list.length ? { type: 'table', rows: list.map(clean) } : { type: 'note', value: 'Nothing found.' });
function items(r) {
  if (r === null || r === undefined || r === '') return [];
  if (r instanceof File) return [{ type: 'file', file: r }];
  if (r instanceof Node) return ofNode(r);
  if (typeof r !== 'object') return [{ type: 'text', value: String(r) }];
  if (r.$ === 'text') return [{ type: 'text', name: r.name, value: String(r.value) }];
  if (r.$ === 'html') return [{ type: 'text', name: 'result.html', value: r.value }];
  if (r.$ === 'note') return [{ type: 'note', value: plain(r.value) }];
  if (r.$ === 'rows') return [table(r.list)];
  if (r.$ === 'stage') return items(r.el);
  if (r.$ === 'parts') return r.list.flatMap(items);
  if (Array.isArray(r)) return r[0] instanceof File ? r.flatMap(items) : typeof r[0] === 'object' || !r.length ? [table(r)] : [{ type: 'text', value: r.join('\n') }];
  return [{ type: 'facts', value: clean(r) }];
}
// Views made for the screen: takes the texts, tables and problems out of them. Pictures and controls have nothing to print.
function ofNode(n) {
  const all = (q) => [...(n.matches?.(q) ? [n] : []), ...(n.querySelectorAll?.(q) ?? [])], out = [];
  for (const x of all('pre, table, .error')) {
    if (x.matches('pre')) out.push({ type: 'text', value: x.textContent }); else if (x.matches('.error')) { if (!x.hidden) out.push({ type: 'problem', value: x.textContent }); } else {
      const [head, ...body] = [...x.rows].map((r) => [...r.cells].map((c) => c.textContent));
      out.push(x.tHead ? table(body.map((l) => Object.fromEntries(l.map((c, i) => [head[i] ?? '', c])))) : { type: 'facts', value: Object.fromEntries([head, ...body].filter((l) => l?.length > 1)) });
    }
  }
  if (!out.length) out.push(n.textContent.trim() && !all('canvas, svg, img, input, button, select, video, audio').length ? { type: 'note', value: n.textContent } : { type: 'screen' });
  return out;
}

const lines = (s) => s.replace(/\n$/, '').split('\n');
// "3 of 20 frames" is a number fact, "3 cups of tea" is not.
const isNumber = (x) => typeof x === 'number' || (/\d/.test(x) && !/\p{L}/u.test(x.replace(/\b(of|in|pixels?|frames?|files?|lines?|[KMGT]?B|ms|s|px)\b/g, '')));
function count(x) {
  if (x.type === 'text') return { type: 'text', lines: lines(x.value).length, characters: x.value.length };
  if (x.type === 'table') return { type: 'table', rows: x.rows.length, columns: Object.keys(x.rows[0]).length };
  if (x.type === 'facts') return { type: 'facts', value: Object.fromEntries(Object.entries(x.value).filter(([, y]) => isNumber(y))) };
  return x.type === 'problem' ? { type: 'problem', value: 'The tool found a problem.' } : null;
}
function shorten(x, max) {
  const l = x.type === 'text' ? lines(x.value) : x.type === 'table' ? x.rows : [];
  if (l.length > max) Object.assign(x, x.type === 'text' ? { value: l.slice(0, max).join('\n') } : { rows: l.slice(0, max) }, { more: l.length - max });
}
const cell = (x) => String(x).replace(/[\t\r\n]+/g, ' ');
function print(x) {
  const more = x.more ? `\n… ${num(x.more)} more` : '';
  if (x.type === 'text') return 'value' in x ? x.value + more : `Text: ${num(x.lines)} lines, ${num(x.characters)} characters`;
  if (x.type === 'table') return Array.isArray(x.rows) ? (([cols]) => [cols, ...x.rows.map((r) => cols.map((c) => r[c] ?? ''))].map((r) => r.map(cell).join('\t')).join('\n') + more)([[...new Set(x.rows.flatMap(Object.keys))]]) : `Table: ${num(x.rows)} rows, ${num(x.columns)} columns`;
  return x.type === 'facts' ? Object.entries(x.value).map(([k, y]) => `${k}: ${y}`).join('\n') : '';
}
export async function apply(t, set, list, ctx = { signal: new AbortController().signal, progress() {} }, remarks = []) {
  try { return items(await t.run(await values(t, set, list, remarks), { ...ctx, example: false })); } catch (e) { throw await blame(e, Object.values(list).flat()); }
}
export async function run(save) {
  let list; remarks = [];
  try { list = await apply(tool, given, files, undefined, remarks); } catch (e) { if (!(e instanceof UserError)) throw e; list = [{ type: 'problem', value: e.message }]; }
  if (list.length && list.every((x) => x.type === 'screen')) list = [{ type: 'problem', value: `"${tool.name}" shows its result only in the window.` }];
  if (save) list = list.map((x) => (x.type === 'text' && x.name ? { type: 'file', file: file(x.value, x.name) } : x));
  results = list.filter((x) => x.type !== 'screen');
  made = results.filter((x) => x.type === 'file').map((x) => x.file);
  return made.map((f) => ({ name: f.path ?? f.name, size: f.size }));
}
// names: what the files are called on the disk
export function report(names, { json, counts, max }) {
  const out = made.map((f, i) => ({ name: names[i], size: f.size })), problem = results.some((x) => x.type === 'problem');
  let rest = results.filter((x) => x.type !== 'file');
  if (counts) rest = rest.map(count).filter(Boolean); else if (max !== null) rest.forEach((x) => shorten(x, max));
  if (json) return { text: JSON.stringify({ tool: tool.id, ok: !problem, results: rest, files: counts ? out.map((f) => ({ size: f.size })) : out }, null, 2), remarks: counts ? '' : remarks.join('\n'), problem };
  const saved = counts || out.length > 20 ? [out.length && `${num(out.length)} file${out.length === 1 ? '' : 's'}, ${size(sum(out.map((f) => f.size)))}`] : out.map((f) => `File: ${f.name} (${size(f.size)})`);
  return { text: rest.map(print).filter(Boolean).join('\n\n'), remarks: [...rest.filter((x) => x.type === 'note' || x.type === 'problem').map((x) => x.value), ...(counts ? [] : remarks), ...saved].filter(Boolean).join('\n'), problem };
}
export const part = async (i, from, to) => new Uint8Array(await made[i].slice(from, to).arrayBuffer());
