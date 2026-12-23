// Recipes: several tools in a row over many files. Saved in this app. Loaded by src/tools/files.js.
import { cats, many, note, parts, rows, tools } from '../registry.js';
import { bad, base, btn, bytesOf, ext, fail, file, h, num, store, tick, UserError } from '../lib.js';
import { accepts, control, mountForm } from '../form.js';
import { apply } from '../cli.js';
import { sniff } from '../tools/files.js';

const isFile = (d) => d.t === 'file' || d.t === 'files', LATE = { rects: 'Left, top, width and height, for example 10%,10%,50%,50% or in pixels', span: 'For example 0:05-1:20. Empty: everything', pick: 'As the tool calls it. Empty: the first one' };
const late = (d) => LATE[d.from ? d.t : ''];
// The field that the files of a recipe go into: files, or the text of each file.
const slot = (t) => { const f = Object.entries(t.fields); return f.find(([, d]) => isFile(d)) ?? f.find(([, d]) => d.t === 'area'); };
// shortcut: tools that need a second file, such as a logo, can't be steps; keep that file with the recipe when somebody wants it.
const usable = (t) => t?.run && slot(t) && Object.values(t.fields).filter((d) => isFile(d) && !d.optional && !d.when).length < 2;
// Tools for files first, in the order of the rail.
const choices = () => { const rank = (t) => cats.findIndex((c) => c.id === t.cat) + (isFile(slot(t)[1]) ? 0 : 99); return [...tools.values()].filter(usable).sort((a, b) => rank(a) - rank(b)); };
const together = (t) => { const d = slot(t)[1]; return d.t === 'files' && !!(d.order || d.min > 1 || d.folder || d.together); };
const place = (f) => f.path || f.webkitRelativePath || f.name;

// Messages for the command line name the option. Here the label is what people see.
const plainly = (s) => s.replace(/--\S+(?: <[^>]*>)? \(([^)]*)\)/g, '"$1"').replace(/ Try: kit help.*$/, '');
const readText = async (f) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(await bytesOf(f)); } catch { return fail('This is not UTF-8 text. "Text Encoding" can convert it.'); } };

// steps: [{ id, set: { field: 'value' }, all }]. A file that a step can't open or that goes wrong is left out and listed.
export async function cook(steps, files, ctx) {
  const wrong = []; let list = files, facts = [];
  for (const [i, step] of steps.entries()) {
    const t = tools.get(step.id) ?? fail(`Step ${i + 1} uses a tool that is gone.`), [key, d] = slot(t), title = `${i + 1}. ${t.name}`, fit = [], out = []; facts = [];
    for (const f of list) if (isFile(d) ? accepts(d.accept, f) : (await sniff(f)).text) fit.push(f); else wrong.push({ File: place(f), Step: title, Problem: 'The tool can\'t open this kind of file.' });
    if (!fit.length) fail(`There is no file left for step ${title}.${wrong.length ? ` ${wrong.at(-1).File}: ${wrong.at(-1).Problem}` : ''}`);
    const runs = d.t === 'files' && step.all ? [fit] : fit.map((f) => [f]);
    for (const [n, g] of runs.entries()) {
      if (ctx.signal.aborted) return null;
      const say = (p) => ctx.progress((i + (n + p) / runs.length) / steps.length, `${title}: ${g.length > 1 ? `${num(g.length)} files` : g[0].name}${runs.length > 1 ? ` (${num(n + 1)} of ${num(runs.length)})` : ''}`);
      say(0); await tick();
      const from = place(g[0]), dir = g.length > 1 ? '' : from.slice(0, -g[0].name.length), at = (f) => Object.assign(f, { path: dir + (f.path ?? f.name) });
      try {
        if (g.length < (d.min ?? 1)) fail(`This tool needs at least ${d.min} files.`);
        const set = {};
        for (const [k, x] of Object.entries(step.set)) { const f = t.fields[k]; if (f && (x.trim() || !late(f)) && (x || !f.ex)) set[k] = f.t === 'rects' ? x.trim().split(/[\s;]+/) : [x]; }
        if (!isFile(d)) set[key] = [await readText(g[0])];
        for (const x of await apply(t, set, isFile(d) ? { [key]: g } : {}, { signal: ctx.signal, progress: (p) => say(Number.isFinite(p) ? p : 0) })) {
          if (x.type === 'file') out.push(at(x.file));
          else if (x.type === 'text') out.push(at(file(x.value, `${base(g[0].name)}.${(x.name && ext(x.name)) || (isFile(d) ? 'txt' : ext(g[0].name) || 'txt')}`)));
          else if (x.type === 'problem') wrong.push({ File: from, Step: title, Problem: x.value });
          else if (x.type === 'facts') facts.push({ File: from, ...x.value }); else if (x.type === 'table') facts.push(...x.rows.map((r) => ({ File: from, ...r }))); else if (x.type === 'note') facts.push({ File: from, Note: x.value });
        }
      } catch (e) { if (!(e instanceof UserError) && e.name !== 'Wrong') throw e; wrong.push({ File: from, Step: title, Problem: plainly(e.message) }); }
    }
    list = out;
  }
  return parts(wrong.length ? bad(`${num(wrong.length)} ${wrong.length === 1 ? 'problem' : 'problems'}. ${wrong.length === 1 ? 'That file is' : 'Those files are'} left out.`) : null, wrong.length ? rows(wrong, { wrap: true }) : null,
    note(`${num(files.length)} ${files.length === 1 ? 'file' : 'files'} in, ${num(list.length)} out.`), list.length ? list : null, facts.length ? rows(facts) : null);
}

/* ---------- the page ---------- */
const toRaw = (d, x) => (d.t === 'check' ? (x ? 'yes' : 'no') : Number.isNaN(x) ? '' : String(x));
const fromRaw = (d, s) => (s === undefined ? d.def ?? d.ex : d.t === 'check' ? s === 'yes' : d.t === 'num' || d.t === 'range' ? (s === '' ? undefined : +s) : s);

function stepCard(step, i, count, { changed, move, remove }) {
  const t = tools.get(step.id), [key] = slot(t), fields = {}, el = h('fieldset', { class: 'step' }, h('legend', {}, `${i + 1}. ${t.name}`),
    h('div', { class: 'copyrow' }, h('span', { class: 'muted' }, t.desc), i > 0 && btn('↑', () => move(-1), { class: 'icon-btn', 'aria-label': `Move step ${i + 1} up` }), i < count - 1 && btn('↓', () => move(1), { class: 'icon-btn', 'aria-label': `Move step ${i + 1} down` }), btn('×', remove, { class: 'icon-btn', 'aria-label': `Remove step ${i + 1}` })));
  const values = () => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.get()]));
  const update = () => {
    const v = { [key]: null, ...values() };
    for (const [k, f] of Object.entries(fields)) { step.set[k] = toRaw(t.fields[k], v[k]); if (t.fields[k].when) f.el.hidden = !t.fields[k].when(v); }
    changed();
  };
  let row = null;
  for (const [k, d] of Object.entries(t.fields)) {
    if (k === key || isFile(d)) continue;
    const hint = late(d) ?? (d.t === 'pages' ? 'For example 1-3, 5. Empty: all pages' : d.t === 'pass' ? 'Not saved with the recipe.' : d.hint), own = { ...d, def: fromRaw(d, step.set[k]), hint }, f = control(late(d) || d.t === 'pages' ? { t: 'text', label: d.label, hint, ex: '', def: step.set[k] ?? '' } : own, update, values);
    fields[k] = f;
    if (f.small) { if (!row) { row = h('div', { class: 'row' }); el.append(row); } row.append(f.el); } else { row = null; el.append(f.el); }
  }
  if (slot(t)[1].t === 'files') el.append(h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: step.all, onchange: (e) => { step.all = e.target.checked; changed(); } }), 'Give this step all files at once, to make one result of them'));
  update();
  return el;
}

export function recipes(root, { files }) {
  // What was saved can be damaged, or name a tool that can't be a step any more.
  const texts = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, x]) => typeof x === 'string'));
  const list = store.get('recipes', []).filter((r) => typeof r?.name === 'string' && Array.isArray(r.steps)).map((r) => ({ name: r.name, steps: r.steps.filter((s) => usable(tools.get(s?.id))).map((s) => ({ id: s.id, set: texts(s.set), all: !!s.all })) })), blank = () => ({ name: `Recipe ${list.length + 1}`, steps: [] });
  if (!list.length) list.push(blank());
  let now = list.find((r) => r.name === store.get('recipe', '')) ?? list[0];
  const box = h('div', { class: 'panel fields' });
  // Passwords stay in this window.
  const keep = () => { store.set('recipes', list.map((r) => ({ ...r, steps: r.steps.map((s) => ({ ...s, set: Object.fromEntries(Object.entries(s.set).filter(([k]) => tools.get(s.id).fields[k]?.t !== 'pass')) })) }))); store.set('recipe', now.name); };
  const add = (t) => { now.steps.push({ id: t.id, set: {}, all: together(t) }); draw(); };
  function draw() {
    const which = h('select', { 'aria-label': 'Recipe', onchange: () => { now = list[+which.value]; draw(); } }, list.map((r, i) => h('option', { value: i, selected: r === now }, r.name)));
    const name = h('input', { type: 'text', 'aria-label': 'Name of the recipe', spellcheck: false, value: now.name, oninput: () => { now.name = name.value || 'Recipe'; which.options[list.indexOf(now)].textContent = now.name; keep(); } });
    const del = btn('Delete', () => { if (del.textContent === 'Delete') { del.textContent = 'Really delete?'; return; } list.splice(list.indexOf(now), 1); if (!list.length) list.push(blank()); now = list[0]; draw(); });
    const swap = (i, by) => { const [s] = now.steps.splice(i, 1); now.steps.splice(i + by, 0, s); draw(); };
    box.replaceChildren(h('div', { class: 'row' }, h('div', { class: 'field' }, h('span', { class: 'label' }, 'Recipe'), which), h('div', { class: 'field' }, h('span', { class: 'label' }, 'Name'), name)),
      h('div', { class: 'copyrow' }, btn('New recipe', () => { now = blank(); list.push(now); draw(); }), btn('Copy recipe', () => { now = structuredClone(now); now.name += ' (copy)'; list.push(now); draw(); }), del),
      ...now.steps.map((s, i) => stepCard(s, i, now.steps.length, { changed: keep, move: (by) => swap(i, by), remove: () => { now.steps.splice(i, 1); draw(); } })),
      h('div', { class: 'copyrow' }, btn(now.steps.length ? 'Add another step' : 'Add the first step', () => dispatchEvent(new CustomEvent('choose', { detail: { list: choices(), label: 'Which tool comes next?', pick: add } })), { class: 'btn main' })));
    keep();
  }
  draw();
  const below = h('div');
  root.append(h('div', { class: 'tool stack' }, box), below);
  return mountForm({ id: 'recipes', go: 'Run the recipe', fields: { f: many('Drop files or a folder', '*', { hint: 'Your own files stay as they are. The results come out as new files, in the same folders.' }) }, run: (v, ctx) => (now.steps.length ? cook(structuredClone(now.steps), v.f, ctx) : fail('Add a step first.')) }, below, { files });
}
