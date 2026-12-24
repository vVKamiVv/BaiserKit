// Book Maker: the pages of a PDF on sheets of paper, ready to print, fold and bind. Where each page goes is worked out in ../book.js.
import { base, blame, btn, h, num, openPdf, pageList, PAPER, renderPage, save, UserError } from '../lib.js';
import { check, numb, PDF, pick, text } from '../registry.js';
import { accepts, control, dropZone, onPaste, unfilled } from '../form.js';
import { holeTemplate, layOut, mm, printable } from '../book.js';

const inParts = (v) => v.bind !== 'staple', sewn = (v) => v.bind === 'sew';
const FIELDS = {
  paper: pick('Paper in the printer', Object.keys(PAPER)),
  bind: pick('Binding', [['staple', 'One stapled booklet'], ['sew', 'Several sections, sewn'], ['glue', 'Several sections, glued']]),
  per: numb('Sheets in a section', 4, { min: 1, max: 30, step: 1, when: inParts, hint: 'One sheet holds 4 pages.' }),
  holes: numb('Holes', 5, { min: 2, max: 30, step: 1, when: sewn }),
  edge: numb('From the edge to the first hole (mm)', 15, { min: 3, max: 100, when: sewn }),
  rtl: check('Reads from right to left, like manga'),
  g: numb('Extra space at the fold (mm)', 0, { min: 0, max: 40 }),
  m: numb('White edge around (mm)', 0, { min: 0, max: 40, hint: 'Most printers can\'t print the outer 5 mm. Pages with a white edge of their own need no more.' }),
  t: numb('Thickness of one sheet (mm)', 0.1, { min: 0, max: 1, step: 0.01, hint: 'When folded, inner sheets stick out a little. Their pages move towards the fold to make up for it. 0 turns this off.' }),
  marks: check('Marks for folding and binding', true),
  only: text('Only these sheets', 'All, or for example 1-4, 7', { hint: 'To try one section first, or to print a spoiled sheet again.' }),
};
const n2 = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`, pc = (x) => `${x * 100}%`;
const HOW = {
  staple: ['Fold the whole stack in the middle.', 'Staple it from the outside at the two short lines on the fold.'],
  sew: ['Fold every section by itself.', 'Lay the hole template into the middle of a section and push a needle through every mark.', 'Put the sections in order and sew them along the folds. The black marks on the folds then form stairs.'],
  glue: ['Fold every section by itself.', 'Put the sections in order. The black marks on the folds then form stairs.', 'Press them together and glue the folds.'],
};

export function bookMaker(root, { files = [] }) {
  const err = h('div', { class: 'error', hidden: true, role: 'alert' }), info = h('div', { role: 'status' }), steps = h('ol'), view = h('div', { class: 'studio' }), start = h('div', { class: 'panel' }), body = h('div', { class: 'split', hidden: true });
  const F = Object.fromEntries(Object.entries(FIELDS).map(([k, d]) => [k, control(d, () => { clearTimeout(timer); timer = setTimeout(draw, 120); }, () => values())])), shut = new Map();
  const values = () => Object.fromEntries(Object.entries(F).map(([k, f]) => [k, f.get()])), problem = async (e) => { err.textContent = (await blame(e, f ? [f] : [])).message; err.hidden = false; if (!(e instanceof UserError)) console.error(e); };
  let timer, f = null, pages = [], art = [], now = null, turn = 0;

  async function open(list) {
    const next = list.find((x) => accepts(PDF, x)); if (!next) { if (list.length) problem(new UserError(`This tool can't open "${list[0].name}".`)); return; }
    const mine = ++turn; let doc;
    try {
      doc = await openPdf(next); const sizes = [];
      for (let i = 1; i <= doc.numPages; i++) { const v = (await doc.getPage(i)).getViewport({ scale: 1 }); sizes.push({ w: v.width, h: v.height }); }
      if (mine !== turn) return;
      f = next; pages = sizes; art = sizes.map(() => h('canvas')); start.hidden = true; body.hidden = false; shut.clear(); draw();
      for (let i = 0; i < sizes.length && mine === turn; i++) { // one after another; each picture is drawn into the place that waits for it
        const c = await renderPage(await doc.getPage(i + 1), 260 / Math.max(sizes[i].w, sizes[i].h)).catch(() => null);
        if (c) { art[i].width = c.width; art[i].height = c.height; art[i].getContext('2d').drawImage(c, 0, 0); }
      }
    } catch (e) { if (mine === turn) problem(e); } finally { doc?.loadingTask.destroy(); }
  }

  const name = (p) => (pages[p] ? num(p + 1) : 'empty');
  const leaf = (o, side, what) => h('figure', {}, h('div', { class: 'leaf', style: { aspectRatio: `${o.W} / ${o.H}` } },
    side.pages.map(({ p, x, y, k }) => Object.assign(art[p], { style: `left:${pc(x / o.W)};bottom:${pc(y / o.H)};width:${pc((pages[p].w * k) / o.W)};height:${pc((pages[p].h * k) / o.H)}` })),
    side.marks.map((m) => h('i', { style: { left: pc(m.x / o.W), bottom: pc(m.y / o.H), width: pc(m.w / o.W), height: pc(m.h / o.H) } }))), h('figcaption', {}, `${what}: `, h('b', {}, side.two.map(name).join(' | '))));
  function draw() {
    const v = values(); err.hidden = true; now = null; view.replaceChildren(); info.replaceChildren(); steps.replaceChildren();
    for (const [k, x] of Object.entries(F)) x.el.hidden = !!FIELDS[k].when && !FIELDS[k].when(v);
    template.hidden = !sewn(v); go.disabled = template.disabled = true;
    try {
      const gap = unfilled({ fields: FIELDS }, v); if (gap) throw new UserError(gap);
      const [H, W] = PAPER[v.paper], o = { W, H, per: inParts(v) ? Math.round(v.per) : 0, holes: sewn(v) ? Math.round(v.holes) : 0, rtl: v.rtl, marks: v.marks, m: mm(v.m), g: mm(v.g), t: mm(v.t), edge: mm(v.edge) };
      const all = layOut(pages, o), want = new Set(F.only.example() ? all.keys() : pageList(v.only, all.length, 'book', 'sheet')), sheets = all.filter((_, i) => want.has(i)), parts = Map.groupBy(sheets, (x) => x.s), empty = all.length * 4 - pages.length;
      now = { o, sheets }; go.disabled = template.disabled = false;
      info.append(h('div', { class: 'note' }, `${n2(pages.length, 'page')} on ${n2(all.length, 'sheet')} of paper${o.per ? `, in ${n2(all.at(-1).s + 1, 'section')}` : ''}.${empty ? ` ${n2(empty, 'empty page')} at the end.` : ''}${sheets.length < all.length ? ` ${num(sheets.length)} of the sheets chosen.` : ''}`));
      if (!o.per && all.length > 15) info.append(h('div', { class: 'note warn' }, `${num(all.length)} sheets are hard to fold and staple as one stack. "Several sections" suits a book of this size better.`));
      steps.append(...[`Print on ${v.paper} paper, on both sides. Choose "flip on short edge" and "actual size" or 100%.`, ...HOW[v.bind]].map((s) => h('li', {}, s)));
      for (const [s, list] of parts) {
        const box = h('details', { open: shut.get(s) ?? s === parts.keys().next().value, ontoggle: () => shut.set(s, box.open) }, h('summary', {}, o.per ? `Section ${num(s + 1)}, ${n2(list.length, 'sheet')}` : n2(list.length, 'sheet')),
          h('div', { class: 'leaves' }, list.map((x) => h('div', { class: 'leafs' }, h('span', { class: 'kicker' }, `SHEET ${num(all.indexOf(x) + 1)}`), leaf(o, x.front, 'Front'), leaf(o, x.back, 'Back')))));
        view.append(box);
      }
    } catch (e) { problem(e); }
  }

  const button = (label, make, cls) => { const el = btn(label, async () => { if (!now) return; el.disabled = true; el.textContent = 'Working…'; err.hidden = true; try { save(await make(now, base(f.name))); } catch (e) { problem(e); } el.textContent = label; el.disabled = !now; }, { class: cls }); return el; };
  const go = button('Save the PDF', ({ o, sheets }, to) => printable(f, sheets.flatMap((x) => [x.front, x.back]), o, `${to}-book.pdf`), 'btn main');
  const template = button('Save the hole template', ({ o }, to) => holeTemplate(o, `${to}-holes.pdf`), 'btn');
  start.append(dropZone({ label: 'Drop a PDF to make a book of', accept: PDF, onfiles: open }));
  const input = h('input', { type: 'file', hidden: true, accept: PDF, onchange: () => { open([...input.files]); input.value = ''; } });
  body.append(h('div', { class: 'studio' }, info, h('div', { class: 'copyrow' }, go, template, btn('Another PDF', () => input.click()), input), h('details', { open: true }, h('summary', {}, 'How to print and bind it'), steps), view), h('div', { class: 'side' }, Object.values(F).map((x) => x.el)));
  root.append(h('div', { class: 'studio' }, start, err, body));
  const unpaste = onPaste(open);
  if (files.length) open(files);
  return () => { turn++; clearTimeout(timer); unpaste(); };
}
