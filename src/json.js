// JSON helpers shared by the JSON tools and JSON Studio.
import { btn, copy, fail, h, num } from './lib.js';

const MAX = 1000, DEEP = 'This is nested more than 1,000 levels deep, which is too deep for the app.';
const WORD = /(-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?|true|false|null)(?![\w.])/y;
// Finds the first mistake, because the browser's own message often has no position.
// A name used twice in one object is allowed but loses data. Those go into `twice` as { name, at }.
export function jsonError(s, twice) {
  let i = s[0] === '\uFEFF' ? 1 : 0;
  const bad = (msg) => { throw { at: Math.min(i, s.length), msg }; };
  const ws = () => { while (' \t\n\r'.includes(s[i]) && i < s.length) i++; };
  const str = () => {
    for (i++; ; i++) {
      if (i >= s.length || s[i] === '\n') bad('This text is not closed with a double quote.');
      if (s[i] === '"') { i++; return; }
      if (s[i] < ' ') bad('A tab or control character has to be written as \\t or \\u0000.');
      if (s[i] === '\\') { i++; if (!/["\\/bfnrtu]/.test(s[i] ?? '')) bad(`"\\${s[i] ?? ''}" is not a valid escape.`); if (s[i] === 'u' && !/^[0-9a-f]{4}/i.test(s.slice(i + 1, i + 5))) bad('\\u needs four hex digits.'); }
    }
  };
  const val = (deep) => {
    ws();
    const c = s[i];
    if (c === '{' || c === '[') {
      if (deep >= MAX) bad(DEEP);
      const end = c === '{' ? '}' : ']', names = new Set();
      i++; ws();
      if (s[i] === end) { i++; return; }
      for (;;) {
        ws();
        if (s[i] === end) bad(`There is a comma before the closing ${end}.`);
        if (c === '{') { if (s[i] !== '"') bad(s[i] === undefined ? 'The object is not closed.' : 'A name in double quotes is missing here.'); const at = i; str(); if (twice) { const name = JSON.parse(s.slice(at, i)); if (names.has(name)) twice.push({ name, at }); names.add(name); } ws(); if (s[i] !== ':') bad('A colon is missing after the name.'); i++; }
        val(deep + 1); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === end) { i++; return; }
        bad(s[i] === undefined ? `A closing ${end} is missing.` : `A comma or ${end} is missing here.`);
      }
    }
    if (c === '"') { str(); return; }
    WORD.lastIndex = i; const m = WORD.exec(s);
    if (m) { i += m[0].length; return; }
    bad(c === undefined ? 'A value is missing at the end.' : c === "'" ? 'Text needs double quotes, not single ones.' : c === '/' ? 'JSON has no comments.' : 'This is not a valid value.');
  };
  try { val(0); ws(); if (i < s.length) bad('There is something after the end of the JSON.'); return null; } catch (e) {
    if (e.msg === undefined) throw e;
    const before = s.slice(0, e.at).split('\n');
    return { msg: e.msg, line: before.length, col: before.at(-1).length + 1, near: s.split('\n')[before.length - 1].slice(Math.max(0, before.at(-1).length - 40), before.at(-1).length + 40) };
  }
}
const isObj = (v) => v !== null && typeof v === 'object' && !JSON.isRawJSON(v);
const tooDeep = (v, left = MAX) => isObj(v) && (!left || Object.values(v).some((x) => tooDeep(x, left - 1)));
// JavaScript rounds 9007199254740993 and has no 1e500. Such numbers stay as they are written, as JSON.rawJSON.
const digits = (s) => { const [m, e = 0] = s.toLowerCase().split('e'), [a, b = ''] = m.replace('-', '').split('.'), d = (a + b).replace(/^0+/, ''); let n = d.length; while (d[n - 1] === '0') n--; return n && `${d.slice(0, n)}e${+e - b.length + d.length - n}`; };
export const exact = (x, source) => (String(x) === source || digits(String(x)) === digits(source) ? x : JSON.rawJSON(source));
export function parseJson(text) {
  const s = text.replace(/^\uFEFF/, ''); let d;
  try { d = /[\d.]{16}|\d[eE][-+\d]/.test(s) ? JSON.parse(s, (_, x, { source }) => (typeof x === 'number' ? exact(x, source) : x)) : JSON.parse(s); } catch (err) {
    const e = jsonError(s);
    return fail(e ? `Line ${e.line}, character ${e.col}: ${e.msg}\n${e.near}` : err.message);
  }
  return tooDeep(d) ? fail(DEEP) : d;
}
export const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : JSON.isRawJSON(v) ? 'number' : typeof v);
export const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : isObj(v) ? Object.fromEntries(Object.keys(v).sort((a, b) => a.localeCompare(b)).map((k) => [k, sortKeys(v[k])])) : v);
const step = (k) => (typeof k === 'number' ? `[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`);

export function flatten(v, path = '', out = Object.create(null)) {
  const keys = isObj(v) ? Object.keys(v) : [];
  if (!keys.length) { if (path in out) fail(`Two values would both be called "${path}", so one of them would be lost.`); out[path] = v; return out; }
  for (const k of keys) flatten(v[k], Array.isArray(v) ? `${path}[${k}]` : path ? `${path}.${k}` : k, out);
  return out;
}
export function unflatten(flat) {
  if (!isObj(flat) || Array.isArray(flat)) fail('This needs an object with paths as names, such as {"user.name": "Ada"}.');
  const root = {}, taken = (path) => fail(`"${path}" does not fit, because part of it already holds something else.`);
  for (const [path, value] of Object.entries(flat)) {
    const keys = [...path.matchAll(/\[(\d+)\]|([^.[\]]+)/g)].map((m) => (m[1] !== undefined ? +m[1] : m[2]));
    if (!keys.length || keys.some((k) => k === '__proto__')) fail(`"${path}" is not a path.`);
    if (keys.some((k) => k > 1e6)) fail(`"${path}" has a list position that is too big.`);
    let at = root, key = 'v';
    for (const k of keys) {
      if (!Object.hasOwn(at, key)) at[key] = typeof k === 'number' ? [] : {};
      if (!isObj(at[key]) || Array.isArray(at[key]) !== (typeof k === 'number')) taken(path);
      at = at[key]; key = k;
    }
    if (Object.hasOwn(at, key)) taken(path);
    at[key] = value;
  }
  return root.v ?? {};
}
export function diff(a, b, path = '$', out = []) {
  if (isObj(a) && isObj(b) && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const p = path + step(Array.isArray(a) ? +k : k);
      if (!Object.hasOwn(b, k)) out.push({ Change: 'Removed', Path: p, Before: JSON.stringify(a[k]), After: '' });
      else if (!Object.hasOwn(a, k)) out.push({ Change: 'Added', Path: p, Before: '', After: JSON.stringify(b[k]) });
      else diff(a[k], b[k], p, out);
    }
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ Change: 'Changed', Path: path, Before: JSON.stringify(a), After: JSON.stringify(b) });
  return out;
}

/* ---------- JSONPath: $ .name ['name'] [0] [-1] [1:3] [0,2] * .. [?(@.price < 10 && @.name)] ---------- */
export function jsonPath(data, src) {
  let s = src.trim().replace(/^\$/, ''), at = [[data, '$']];
  const kids = ([v, p]) => (isObj(v) ? Object.keys(v).map((k) => [v[k], p + step(Array.isArray(v) ? +k : k)]) : []);
  const pickKey = (k) => ([v, p]) => { if (!isObj(v)) return []; const i = Array.isArray(v) && typeof k === 'number' && k < 0 ? v.length + k : k; return Object.hasOwn(v, i) ? [[v[i], p + step(i)]] : []; };
  const deep = (n) => [n, ...kids(n).flatMap(deep)];
  while (s) {
    let m;
    if ((m = s.match(/^\.\.(?=[\w*$[])/))) { at = at.flatMap(deep); s = s.slice(2); if (s[0] !== '[') s = `.${s}`; continue; }
    if ((m = s.match(/^(\.\*|\[\*\])/))) at = at.flatMap(kids);
    else if ((m = s.match(/^\.([\w$-]+)/))) at = at.flatMap(pickKey(m[1]));
    else if ((m = s.match(/^\[(-?\d*):(-?\d*)\]/))) { const a = m[1] === '' ? undefined : +m[1], b = m[2] === '' ? undefined : +m[2]; at = at.flatMap(([v, p]) => (Array.isArray(v) ? v.map((x, i) => [x, `${p}[${i}]`]).slice(a, b) : [])); } else if ((m = s.match(/^\[\?\(?/))) {
      let depth = 1, q = '', i = m[0].length;
      for (; i < s.length && depth; i++) { if (q) { if (s[i] === q) q = ''; } else if (s[i] === '"' || s[i] === "'") q = s[i]; else if (s[i] === '[') depth++; else if (s[i] === ']') depth--; }
      if (depth) fail('The filter is not closed with ].');
      const test = condition(s.slice(m[0].length, i - 1).replace(/\)\s*$/, m[0].endsWith('(') ? '' : ')'));
      at = at.flatMap(kids).filter(([v]) => test(v));
      m = [s.slice(0, i)];
    } else if ((m = s.match(/^\[((?:\s*(?:-?\d+|'[^']*'|"[^"]*")\s*,?)+)\]/))) { const keys = [...m[1].matchAll(/-?\d+(?=\s*(?:,|$))|'[^']*'|"[^"]*"/g)].map(([k]) => (/^['"]/.test(k) ? k.slice(1, -1) : +k)); at = at.flatMap((n) => keys.flatMap((k) => pickKey(k)(n))); } else fail(`I can't read the path from "${s.slice(0, 30)}".`);
    s = s.slice(m[0].length);
  }
  return at.map(([value, path]) => ({ path, value }));
}
// Splits at && or ||, but not inside quotes.
const cut = (s, op) => { const l = ['']; for (const [x] of s.matchAll(/"(?:[^"\\]|\\.)*"|'[^']*'|\|\||&&|[^]/g)) { if (x === op) l.push(''); else l[l.length - 1] += x; } return l; };
const plain = (x) => (JSON.isRawJSON(x) ? Number(x.rawJSON) : x);
const written = (x) => (typeof x === 'string' ? x : JSON.stringify(x));
function condition(src) {
  const or = cut(src, '||').map((part) => cut(part, '&&').map((c) => {
    const m = c.trim().match(/^(!?)\s*@((?:\.[\w$-]+|\[[^\]]+\])*)\s*(?:(==|!=|<=|>=|<|>|=~)\s*(.+))?$/);
    if (!m) fail(`I can't read the condition "${c.trim()}". Try something like @.price < 10.`);
    const get = (v) => (m[2] ? jsonPath(v, m[2])[0]?.value : v);
    if (!m[3]) return (v) => (get(v) !== undefined) !== (m[1] === '!');
    const raw = m[4].trim();
    if (m[3] === '=~') { const words = raw.replace(/^\/(.*)\/i?$|^'(.*)'$|^"(.*)"$/, '$1$2$3').toLowerCase(); return (v) => written(get(v) ?? '').toLowerCase().includes(words); }
    const to = /^'.*'$/.test(raw) ? raw.slice(1, -1) : parseJson(raw);
    return (v) => { const x = get(v), same = JSON.stringify(x) === JSON.stringify(to), [a, b] = [x, to].map(plain); return m[3] === '==' ? same : m[3] === '!=' ? !same : typeof a === typeof b && (m[3] === '<' ? a < b : m[3] === '>' ? a > b : m[3] === '<=' ? a <= b : a >= b); };
  }));
  return (v) => or.some((and) => and.every((f) => f(v)));
}

/* ---------- types and schema ---------- */
const pascal = (s) => s.replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ?? '').toUpperCase()).replace(/^./, (c) => c.toUpperCase()).replace(/^(\d)/, '_$1') || 'Item';
export function typescript(value, name = 'Root') {
  const out = [], taken = new Map();
  const make = (samples, hint) => {
    const objs = samples.filter((x) => isObj(x) && !Array.isArray(x)), arrs = samples.filter(Array.isArray);
    const set = new Set(samples.filter((x) => !isObj(x)).map(kind));
    if (arrs.length) { const t = make(arrs.flat(), hint.replace(/ies$/, 'y').replace(/([^s])s$/, '$1')); set.add(t.includes('|') ? `(${t})[]` : `${t}[]`); }
    if (objs.length) {
      const keys = [...new Set(objs.flatMap(Object.keys))];
      const body = keys.map((k) => { const have = objs.filter((o) => Object.hasOwn(o, k)); return `  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${have.length < objs.length ? '?' : ''}: ${make(have.map((o) => o[k]), k)};`; }).join('\n');
      let n = pascal(hint);
      if (taken.has(body)) n = taken.get(body); else { const names = new Set(taken.values()); for (let i = 2, b = n; names.has(n); i++) n = b + i; taken.set(body, n); out.push(`export interface ${n} {\n${body}\n}`); }
      set.add(n);
    }
    return [...set].join(' | ') || 'unknown';
  };
  const t = make([value], Array.isArray(value) ? `${name} item` : name);
  if (t !== pascal(name)) out.push(`export type ${pascal(name)} = ${t};`);
  return out.reverse().join('\n\n');
}
export function schemaOf(value) {
  const make = (s) => {
    const types = [...new Set(s.map((x) => (kind(x) === 'number' ? (Number.isInteger(x) || /^-?\d+$/.test(x.rawJSON) ? 'integer' : 'number') : kind(x))))];
    const type = types.includes('number') ? types.filter((t) => t !== 'integer') : types;
    const o = { type: type.length === 1 ? type[0] : type }, objs = s.filter((x) => kind(x) === 'object'), arrs = s.filter(Array.isArray), strs = s.filter((x) => typeof x === 'string');
    if (objs.length) { const keys = [...new Set(objs.flatMap(Object.keys))]; o.properties = Object.fromEntries(keys.map((k) => [k, make(objs.filter((x) => Object.hasOwn(x, k)).map((x) => x[k]))])); const req = keys.filter((k) => objs.every((x) => Object.hasOwn(x, k))); if (req.length) o.required = req; }
    if (arrs.length && arrs.flat().length) o.items = make(arrs.flat());
    if (strs.length && strs.length === s.length) for (const [f, re] of [['date-time', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/], ['date', /^\d{4}-\d\d-\d\d$/], ['email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/], ['uuid', /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i], ['uri', /^https?:\/\/\S+$/]]) if (strs.every((x) => re.test(x))) { o.format = f; break; }
    return o;
  };
  return { $schema: 'https://json-schema.org/draft/2020-12/schema', ...make([value]) };
}

/* ---------- folding tree ---------- */
export function jsonTree(value, { open = 2, match = '' } = {}) {
  const q = match.toLowerCase();
  const has = (v, k) => String(k ?? '').toLowerCase().includes(q) || (isObj(v) ? Object.entries(v).some(([a, b]) => has(b, a)) : written(v).toLowerCase().includes(q));
  const COLOR = { string: '--good', number: '--gold', boolean: '--accent-ink', null: '--muted' };
  const node = (v, key, path, depth) => {
    const label = key === null ? null : h('button', { type: 'button', class: 'tree-key', title: `Copy the path ${path}`, onclick: (e) => { e.preventDefault(); copy(path); } }, `${key}`);
    if (!isObj(v)) return h('div', { class: 'tree-leaf' }, label, label && ': ', h('span', { style: { color: `var(${COLOR[kind(v)]})` } }, JSON.stringify(v)));
    const list = Object.entries(v).filter(([k, x]) => !q || String(k).toLowerCase().includes(q) || has(x, k)), isArr = Array.isArray(v);
    const d = h('details', {}, h('summary', {}, label, label && ': ', h('span', { class: 'muted' }, isArr ? `[${num(v.length)}]` : `{${num(Object.keys(v).length)}}`)));
    // Children are drawn when opened, 200 at a time, so big files stay quick.
    const fill = (from) => { list.slice(from, from + 200).forEach(([k, x]) => d.append(node(x, k, path + step(isArr ? +k : k), depth + 1))); if (list.length > from + 200) { const more = btn(`Show more (${num(list.length - from - 200)} left)`, () => { more.remove(); fill(from + 200); }, { class: 'btn small' }); d.append(more); } };
    d.addEventListener('toggle', () => { if (d.open && d.childElementCount === 1) fill(0); });
    d.open = depth < open || !!q;
    return d;
  };
  return h('div', { class: 'tree' }, node(value, null, '$', 0));
}
