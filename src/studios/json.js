// JSON Studio: an editor on the left, a view of the same data on the right.
import { btn, copy, file, h, num, save, store, toast, useBtn } from '../lib.js';
import { textOf } from '../bytes.js';
import { codeView } from '../views.js';
import { objects, parse, tabs, typed } from '../csv.js';
import { flatten, jsonError, jsonPath, jsonTree, kind, parseJson, schemaOf, sortKeys, typescript, unflatten } from '../json.js';
import { table } from '../form.js';

const START = '{\n  "shop": "Corner Books",\n  "open": true,\n  "books": [\n    { "title": "Tea and Ink", "price": 8.5, "tags": ["calm", "short"] },\n    { "title": "Star Maps", "price": 23, "tags": ["space"] }\n  ]\n}';
export function jsonStudio(root, { files = [] } = {}) {
  let tab = 'tree', timer = 0, past = [], turn = 0;
  const ta = h('textarea', { spellcheck: false, value: store.get('json-draft', START), 'aria-label': 'JSON', style: { minHeight: '66vh' } });
  const status = h('span', { class: 'mono muted', role: 'status' });
  const out = h('div', { style: { minWidth: 0 } });
  const q = h('input', { type: 'text', placeholder: 'Search, or a path such as $..title', 'aria-label': 'Search or path', oninput: () => later(), style: { flex: '1' } });
  const views = {
    tree: (d) => jsonTree(d, { match: q.value.startsWith('$') ? '' : q.value }),
    table: (d) => { const l = Array.isArray(d) ? d : kind(d) === 'object' ? Object.values(d).find((x) => Array.isArray(x) && kind(x[0]) === 'object') ?? [d] : [{ value: d }]; return table(l.map((x) => (kind(x) === 'object' ? flatten(x) : { value: x }))); },
    typescript: (d) => codeView(typescript(d), 'typescript', 'types.ts'),
    schema: (d) => codeView(JSON.stringify(schemaOf(d), null, 2), 'json', 'schema.json'),
    yaml: async (d) => codeView(await (await import('../tools/data.js')).jsonToYaml(d), 'yaml', 'data.yaml'),
    csv: async (d) => codeView(await (await import('../tools/data.js')).jsonToCsv(d), 'plaintext', 'data.csv'),
  };
  const draw = async () => {
    const mine = ++turn, e = jsonError(ta.value);
    status.textContent = e ? `Line ${e.line}, character ${e.col}: ${e.msg}` : `Valid · ${num(ta.value.length)} characters`;
    status.style.color = e ? 'var(--bad)' : 'var(--good)';
    if (e) return;
    try {
      let d = parseJson(ta.value);
      if (ta.value.length < 2_000_000) store.set('json-draft', ta.value);
      if (q.value.startsWith('$')) { const r = jsonPath(d, q.value); status.textContent += ` · ${r.length} found`; d = r.map((x) => x.value); }
      const el = await views[tab](d); if (mine === turn) out.replaceChildren(el);
    } catch (err) { if (mine === turn) out.replaceChildren(h('div', { class: 'error' }, err.message)); }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(draw, 250); };
  const put = (s) => { past.push(ta.value); if (past.length > 30) past.shift(); ta.value = s; draw(); };
  const on = (f, indent = 2) => () => { try { put(JSON.stringify(f(parseJson(ta.value)), null, indent)); } catch (e) { toast(e.message.split('\n')[0]); } };
  const read = async (f) => { try { const s = await textOf(f); put(/\.(csv|tsv)$/i.test(f.name) ? JSON.stringify(objects(await parse(s, { delimiter: tabs(f.name) }), typed), null, 2) : s); } catch (e) { toast(e.message); } };
  const input = h('input', { type: 'file', hidden: true, accept: '.json,.csv,.tsv,.txt', onchange: () => { if (input.files[0]) read(input.files[0]); input.value = ''; } });
  ta.ondragover = (e) => e.preventDefault();
  ta.ondrop = (e) => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); e.stopPropagation(); read(f); } };
  ta.oninput = later;
  ta.onkeydown = (e) => { if (e.key === 'Tab' && !e.shiftKey && ta.selectionStart !== ta.selectionEnd) { e.preventDefault(); on((x) => x)(); } };
  const S = { class: 'btn small' };
  const tabs = h('div', { class: 'bar' }, [['tree', 'Tree'], ['table', 'Table'], ['typescript', 'TypeScript'], ['schema', 'Schema'], ['yaml', 'YAML'], ['csv', 'CSV']].map(([k, l]) => { const b = btn(l, () => { tab = k; [...tabs.children].forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); }, { ...S, 'aria-pressed': k === tab }); return b; }));
  root.append(h('div', { class: 'studio' }, h('div', { class: 'bar' }, btn('Open file', () => input.click(), S), input, btn('Format', on((x) => x), { class: 'btn main small' }), btn('Minify', on((x) => x, 0), S), btn('Sort names', on(sortKeys), S), btn('Flatten', on((x) => flatten(x)), S), btn('Unflatten', on(unflatten), S), h('span', { class: 'sep' }),
    btn('Undo', () => { if (past.length) { ta.value = past.pop(); draw(); } }, S), btn('Copy', () => copy(ta.value), S), btn('Save', () => save(file(ta.value, 'data.json')), S), useBtn(() => [file(ta.value, 'data.json')])), status,
  h('div', { class: 'half' }, ta, h('div', { class: 'studio', style: { alignContent: 'start', minWidth: 0 } }, h('div', { class: 'bar' }, q), tabs, out))));
  if (files.length) read(files[0]); else draw();
  return () => clearTimeout(timer);
}
