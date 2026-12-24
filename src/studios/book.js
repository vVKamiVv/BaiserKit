// Book Maker: the pages of a PDF or a story on sheets of paper, ready to print, fold and bind. Where each page goes is worked out in ../book.js.
import { base, blame, btn, h, num, openPdf, pageList, PAPER, renderPage, save, store, UserError } from '../lib.js';
import { check, numb, PDF, pick, text } from '../registry.js';
import { accepts, control, dropZone, onPaste, unfilled } from '../form.js';
import { holeTemplate, layOut, LETTERS, mm, passes, printable, testSheets } from '../book.js';
import { story, storyPdf } from '../story.js';

export const BOOKS = `${PDF},.epub,.html,.htm`;
const inParts = (v) => v.bind !== 'staple', sewn = (v) => v.bind === 'sew', told = (v) => v.told;
// These change the pages of a story themselves, so it is set anew.
const SETS = new Set(['paper', 'font', 'size', 'line', 'margin']);
const FIELDS = {
  paper: pick('Paper in the printer', Object.keys(PAPER)),
  font: pick('Font', [["Georgia,'Times New Roman',serif", 'Georgia'], ["'Times New Roman',serif", 'Times New Roman'], ["'Palatino Linotype',Georgia,serif", 'Palatino'], ["'Segoe UI',Arial,sans-serif", 'Segoe UI, without serifs'], ['Verdana,Arial,sans-serif', 'Verdana, wide and clear']], undefined, { when: told }),
  size: numb('Letter size', 10.5, { min: 5, max: 40, step: 0.5, when: told }),
  line: numb('Line height', 1.4, { min: 1, max: 3, step: 0.1, when: told }),
  margin: numb('White edge around the text (mm)', 15, { min: 0, max: 50, when: told }),
  bind: pick('Binding', [['staple', 'One stapled booklet'], ['sew', 'Several sections, sewn'], ['glue', 'Several sections, glued']]),
  per: numb('Sheets in a section', 4, { min: 1, max: 30, step: 1, when: inParts, hint: 'One sheet holds 4 pages.' }),
  holes: numb('Holes', 5, { min: 2, max: 30, step: 1, when: sewn }),
  edge: numb('From the edge to the first hole (mm)', 15, { min: 3, max: 100, when: sewn }),
  rtl: check('Reads from right to left, like manga'),
  g: numb('Extra space at the fold (mm)', 0, { min: 0, max: 40 }),
  m: numb('White edge around (mm)', 0, { min: 0, max: 40, when: (v) => !told(v), hint: 'Most printers can\'t print the outer 5 mm. Pages with a white edge of their own need no more.' }),
  t: numb('Thickness of one sheet (mm)', 0.1, { min: 0, max: 1, step: 0.01, hint: 'When folded, inner sheets stick out a little. Their pages move towards the fold to make up for it. 0 turns this off.' }),
  marks: check('Marks for folding and binding', true),
  only: text('Only these sheets', 'All, or for example 1-4, 7', { hint: 'To try one section first, or to print a spoiled sheet again.' }),
};
// What the test sheets say about a printer that prints one side at a time.
const OWN = (p) => ({
  name: text('Name of the printer', 'My printer', { def: p.name }),
  letter: pick('The letter that you can read', [['', 'Not tried yet'], ...Object.keys(LETTERS)], p.letter),
  dx: numb('The cross is to the right by (mm)', p.dx, { min: -10, max: 10, step: 0.5, hint: 'To the left: with a minus, like -1.' }),
  dy: numb('The cross is too high by (mm)', p.dy, { min: -10, max: 10, step: 0.5, hint: 'Too low: with a minus.' }),
});
const n2 = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`, pc = (x) => `${x * 100}%`;
const HOW = {
  staple: ['Fold the whole stack in the middle.', 'Staple it from the outside at the two short lines on the fold.'],
  sew: ['Fold every section by itself.', 'Lay the hole template into the middle of a section and push a needle through every mark.', 'Put the sections in order and sew them along the folds. The black marks on the folds then form stairs.'],
  glue: ['Fold every section by itself.', 'Put the sections in order. The black marks on the folds then form stairs.', 'Press them together and glue the folds.'],
};

export function bookMaker(root, { files = [] }) {
  const err = h('div', { class: 'error', hidden: true, role: 'alert' }), info = h('div', { role: 'status' }), steps = h('ol'), view = h('div', { class: 'studio' }), start = h('div', { class: 'panel' }), body = h('div', { class: 'split', hidden: true });
  const F = Object.fromEntries(Object.entries(FIELDS).map(([k, d]) => [k, control(d, () => { stale ||= !!tale && SETS.has(k); soon(); }, () => values())])), shut = new Map();
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => (stale ? setText() : draw()), stale ? 500 : 120); };
  const values = () => ({ ...Object.fromEntries(Object.entries(F).map(([k, f]) => [k, f.get()])), told: !!tale }), problem = async (e) => { err.textContent = (await blame(e, src ? [src] : [])).message; err.hidden = false; if (!(e instanceof UserError)) console.error(e); };
  let timer, src = null, tale = null, stale = false, f = null, pages = [], art = [], now = null, turn = 0; // src: the file as it was given, f: its pages as a PDF, null while a story is being set

  const printers = store.get('printers', []).filter((p) => typeof p?.name === 'string').map(({ name, letter, dx, dy }) => ({ name, letter: Object.hasOwn(LETTERS, letter) ? letter : '', dx: +dx || 0, dy: +dy || 0 }));
  let printer = store.get('printer', 'both'), lacks = () => null; // "both", "long" or the place in the list; what is wrong in the fields of the chosen one
  const own = () => printers[printer], kept = () => { store.set('printers', printers); store.set('printer', printer); };
  const which = h('select', { id: 'book-printer', onchange: () => { printer = which.value; if (printer === 'new') { printers.push({ name: `My printer${printers.length ? ` ${printers.length + 1}` : ''}`, letter: '', dx: 0, dy: 0 }); printer = `${printers.length - 1}`; } kept(); setUp(); draw(); } }), box = h('details', { class: 'panel' });
  const choices = () => { which.replaceChildren(...[['both', 'Prints both sides'], ['long', 'Prints both sides, flips on the long edge only'], ...printers.map((p, i) => [`${i}`, `${p.name} (one side)`]), ['new', 'Prints one side at a time: set up…']].map(([value, l]) => h('option', { value }, l))); which.value = printer; };
  function setUp() {
    if (!own() && printer !== 'long') printer = 'both';
    choices(); box.hidden = !own(); lacks = () => null; if (!own()) return;
    const def = OWN(own()), read = () => Object.fromEntries(Object.entries(mine).map(([k, x]) => [k, x.get()]));
    const mine = Object.fromEntries(Object.entries(def).map(([k, d]) => [k, control(d, () => { if (!lacks()) { printers[printer] = read(); kept(); choices(); } soon(); })]));
    lacks = () => unfilled({ fields: def }, read());
    box.open = !own().letter;
    const test = (label, backs) => button(label, ({ o }) => testSheets(o, backs, `test-${backs ? '2-backs' : '1-fronts'}.pdf`), 'btn');
    box.replaceChildren(h('summary', {}, 'Set up this printer'), h('p', { class: 'muted' }, 'You only have to do this once. BaiserKit remembers it.'), mine.name.el, h('ol', {},
      h('li', {}, 'Print the fronts of the two test sheets at "actual size" or 100%.', h('div', { class: 'copyrow' }, test('Save the test fronts', false))),
      h('li', {}, 'Turn the two sheets over as one stack, put them back into the printer and print the backs. Remember how you turned them, because you have to do the same with the book.', h('div', { class: 'copyrow' }, test('Save the test backs', true))),
      h('li', {}, 'Take the sheet with the big 1. Hold it with the arrow pointing up and turn it over like the page of a book. Choose the letter that you can read the right way up. If the letters are on top of the numbers, put the paper in the other way up and print both test files again.', mine.letter.el),
      h('li', {}, 'If you like, line up the two sides. Hold the same side against a lamp, so that the cross from the front shines through. How far is it from the middle of the grid? One square is 1 mm.', h('div', { class: 'row' }, mine.dx.el, mine.dy.el))),
    h('p', { class: 'muted' }, 'The rulers on the fronts show how much your printer leaves white at the edges. If the long line isn\'t 100 mm long, the size in the print settings isn\'t 100%.'),
    btn('Forget this printer', () => { printers.splice(+printer, 1); printer = 'both'; kept(); setUp(); draw(); which.focus(); }));
  }

  async function open(list) {
    const next = list.find((x) => accepts(BOOKS, x)); if (!next) { if (list.length) problem(new UserError(`This tool can't open "${list[0].name}".`)); return; }
    const mine = ++turn; clearTimeout(timer);
    try {
      const t = accepts(PDF, next) ? null : await story(next); if (mine !== turn) return;
      if (!t) { await show(next, mine, () => { src = next; tale = null; stale = false; }); return; }
      src = next; tale = t; stale = true; await setText();
    } catch (e) { if (mine === turn) problem(e); }
  }
  // The text of a story on pages of half a sheet.
  async function setText() {
    const v = values(), [H, W] = PAPER[v.paper]; if (unfilled({ fields: FIELDS }, v)) { draw(); return; } // it says what is wrong
    stale = false; f = null; const mine = ++turn;
    start.hidden = true; body.hidden = false; draw();
    try { const pdf = await storyPdf(tale, v, W / 2, H, 'story.pdf'); if (mine === turn) await show(pdf, mine); } catch (e) { if (mine === turn) { stale = true; problem(e); } }
  }
  async function show(next, mine, first) {
    let doc;
    try {
      doc = await openPdf(next); const sizes = [];
      for (let i = 1; i <= doc.numPages; i++) { const v = (await doc.getPage(i)).getViewport({ scale: 1 }); sizes.push({ w: v.width, h: v.height }); }
      if (mine !== turn) return;
      first?.(); f = next; pages = sizes; art = sizes.map(() => h('canvas')); start.hidden = true; body.hidden = false; shut.clear(); draw();
      for (let i = 0; i < sizes.length && mine === turn; i++) { // one after another; each picture is drawn into the place that waits for it
        const c = await renderPage(await doc.getPage(i + 1), 260 / Math.max(sizes[i].w, sizes[i].h), '#ffffff', 'print').catch(() => null);
        if (c) { art[i].width = c.width; art[i].height = c.height; art[i].getContext('2d').drawImage(c, 0, 0); }
      }
    } finally { doc?.loadingTask.destroy(); }
  }

  const name = (p) => (pages[p] ? num(p + 1) : 'empty');
  const leaf = (o, side, what) => h('figure', {}, h('div', { class: 'leaf', style: { aspectRatio: `${o.W} / ${o.H}` } },
    side.pages.map(({ p, x, y, k }) => Object.assign(art[p], { style: `left:${pc(x / o.W)};bottom:${pc(y / o.H)};width:${pc((pages[p].w * k) / o.W)};height:${pc((pages[p].h * k) / o.H)}` })),
    side.marks.map((m) => h('i', { style: { left: pc(m.x / o.W), bottom: pc(m.y / o.H), width: pc(m.w / o.W), height: pc(m.h / o.H) } }))), h('figcaption', {}, `${what}: `, h('b', {}, side.two.map(name).join(' | '))));
  function draw() {
    const v = values(); err.hidden = true; now = null; view.replaceChildren(); info.replaceChildren(); steps.replaceChildren();
    for (const [k, x] of Object.entries(F)) x.el.hidden = !!FIELDS[k].when && !FIELDS[k].when(v);
    const one = own(), ready = !one || !!one.letter;
    template.hidden = !sewn(v); go.hidden = !!one; fronts.hidden = backs.hidden = !one; for (const b of buttons) b.disabled = true;
    try {
      const gap = unfilled({ fields: FIELDS }, v) ?? lacks(); if (gap) throw new UserError(gap);
      if (!f) { info.append(h('div', { class: 'note' }, 'Setting the text…')); return; }
      const [H, W] = PAPER[v.paper], o = { W, H, per: inParts(v) ? Math.round(v.per) : 0, holes: sewn(v) ? Math.round(v.holes) : 0, rtl: v.rtl, marks: v.marks, m: told(v) ? 0 : mm(v.m), g: mm(v.g), t: mm(v.t), edge: mm(v.edge) };
      const all = layOut(pages, o), want = new Set(F.only.example() ? all.keys() : pageList(v.only, all.length, 'book', 'sheet')), sheets = all.filter((_, i) => want.has(i)), parts = Map.groupBy(sheets, (x) => x.s), empty = all.length * 4 - pages.length;
      now = { o, sheets, files: ready ? passes(sheets, one ? { letter: one.letter, dx: mm(one.dx), dy: mm(one.dy) } : printer) : null }; for (const b of buttons) b.disabled = !ready && (b === fronts || b === backs);
      info.append(h('div', { class: 'note' }, `${n2(pages.length, 'page')} on ${n2(all.length, 'sheet')} of paper${o.per ? `, in ${n2(all.at(-1).s + 1, 'section')}` : ''}.${empty ? ` ${n2(empty, 'empty page')} at the end.` : ''}${sheets.length < all.length ? ` ${num(sheets.length)} of the sheets chosen.` : ''}`));
      if (tale?.lost) info.append(h('div', { class: 'note warn' }, `${n2(tale.lost, 'picture')} ${tale.lost === 1 ? 'is' : 'are'} missing, because the file only has a link to the internet for ${tale.lost === 1 ? 'it' : 'them'}.`));
      if (!o.per && all.length > 15) info.append(h('div', { class: 'note warn' }, `${num(all.length)} sheets are hard to fold and staple as one stack. "Several sections" suits a book of this size better.`));
      if (!ready) info.append(h('div', { class: 'note warn' }, 'Set up your printer first, so that BaiserKit knows how it turns the paper.'));
      const print = one ? [`Save the fronts and print them on ${v.paper} paper at "actual size" or 100%.`, 'Turn the whole stack over the same way as the test sheets and put it back into the printer.', 'Save the backs and print them with the same settings.', ...(sheets.length > 5 ? ['With many sheets, do this for a few at a time: fill in "Only these sheets". Then a paper jam can\'t spoil the rest.'] : [])]
        : [`Print on ${v.paper} paper, on both sides. Choose "flip on ${printer === 'long' ? 'long' : 'short'} edge" and "actual size" or 100%.`];
      steps.append(...[...print, ...HOW[v.bind]].map((s) => h('li', {}, s)));
      for (const [s, list] of parts) {
        const box = h('details', { open: shut.get(s) ?? s === parts.keys().next().value, ontoggle: () => shut.set(s, box.open) }, h('summary', {}, o.per ? `Section ${num(s + 1)}, ${list.length > 1 ? `sheets ${num(all.indexOf(list[0]) + 1)} to ${num(all.indexOf(list.at(-1)) + 1)}` : `sheet ${num(all.indexOf(list[0]) + 1)}`}` : n2(list.length, 'sheet')),
          h('div', { class: 'leaves' }, list.map((x) => h('div', { class: 'leafs' }, h('span', { class: 'kicker' }, `SHEET ${num(all.indexOf(x) + 1)}`), leaf(o, x.front, 'Front'), leaf(o, x.back, 'Back')))));
        view.append(box);
      }
    } catch (e) { problem(e); }
  }

  function button(label, make, cls) { const el = btn(label, async () => { if (!now) return; el.disabled = true; el.textContent = 'Working…'; err.hidden = true; try { save(await make(now, base(src.name))); } catch (e) { problem(e); } el.textContent = label; el.disabled = !now; }, { class: cls }); return el; }
  const file = (label, i, end, cls) => button(label, ({ o, files }, to) => printable(f, files[i], o, `${to}-${end}.pdf`), cls);
  const go = file('Save the PDF', 0, 'book', 'btn main'), fronts = file('1. Save the fronts', 0, '1-fronts', 'btn main'), backs = file('2. Save the backs', 1, '2-backs', 'btn main');
  const template = button('Save the hole template', ({ o }, to) => holeTemplate(o, `${to}-holes.pdf`), 'btn'), buttons = [go, fronts, backs, template];
  start.append(dropZone({ label: 'Drop a PDF, an AO3 story (HTML) or an EPUB', accept: BOOKS, onfiles: open }));
  const input = h('input', { type: 'file', hidden: true, accept: BOOKS, onchange: () => { open([...input.files]); input.value = ''; } });
  body.append(h('div', { class: 'studio' }, info, h('div', { class: 'copyrow' }, go, fronts, backs, template, btn('Another file', () => input.click()), input), h('details', { open: true }, h('summary', {}, 'How to print and bind it'), steps), box, view), h('div', { class: 'side' }, F.paper.el, h('div', { class: 'field' }, h('label', { htmlFor: 'book-printer' }, 'Printer'), which), Object.entries(F).map(([k, x]) => k !== 'paper' && x.el)));
  setUp();
  root.append(h('div', { class: 'studio' }, start, err, body));
  const unpaste = onPaste(open);
  if (files.length) open(files);
  return () => { turn++; clearTimeout(timer); unpaste(); };
}
