// PDF Organizer: every page as a small picture. Move, turn, copy, delete and add pages, then save one file.
import { base, btn, editPdf, h, handOn, loadImage, openPdf, renderPage, save, size, toast } from '../lib.js';
import { IMG, PDF } from '../registry.js';
import { accepts, dropZone, dropped } from '../form.js';
import { history } from './layers.js';

// opts.done(file): used by PDF Editor to get the result back instead of saving it. opts.password opens the first file.
export function organizer(root, { files = [] }, opts = {}) {
  const sources = [], S = { class: 'btn small' }, err = h('div', { class: 'error', hidden: true, role: 'alert' }), grid = h('div', { class: 'sheets', role: 'list' }), info = h('small', { class: 'muted', role: 'status' }), body = h('div', { class: 'studio', hidden: true }), start = h('div', { class: 'panel' });
  let list = [], next = 0, last = -1, note = '', busy = Promise.resolve();
  const picked = () => list.filter((x) => x.on), problem = (e) => { err.textContent = e.message; err.hidden = false; };
  const hist = history(() => list.map((x) => ({ ...x })), (l) => { list = l.map((x) => ({ ...x })); draw(); });
  const commit = () => { hist.push(); draw(); };

  async function add(all) {
    err.hidden = true;
    for (const f of all) try {
      const before = picked().length ? list.lastIndexOf(picked().at(-1)) + 1 : list.length, n = sources.length, items = [];
      if (accepts(PDF, f)) {
        const password = n ? undefined : opts.password, doc = await openPdf(f, password);
        sources.push({ f, password });
        for (let i = 0; i < doc.numPages; i++) items.push({ id: next++, src: n, i, turn: 0, art: null, name: f.name });
        busy = busy.then(async () => { for (const x of items) { const p = await doc.getPage(x.i + 1), v = p.getViewport({ scale: 1 }), c = await renderPage(p, 220 / Math.max(v.width, v.height)).catch(() => null); art.set(`${n}/${x.i}`, c); grid.querySelector(`[data-id="${x.id}"] .art`)?.replaceChildren(...pic(x)); } doc.loadingTask.destroy(); });
      } else if (accepts(IMG, f)) { const c = await loadImage(f); sources.push({ f, pic: c }); art.set(`${n}/0`, c); items.push({ id: next++, src: n, i: 0, turn: 0, name: f.name }); } else continue;
      list.splice(before, 0, ...items);
      if (n) commit(); else { hist.reset(); draw(); }
    } catch (e) { problem(e); }
  }
  const art = new Map();
  const pic = (x) => { const c = art.get(`${x.src}/${x.i}`); if (!c) return []; const k = 150 / Math.max(c.width, c.height), el = h('canvas', { width: c.width, height: c.height, style: { width: `${c.width * k}px`, height: `${c.height * k}px`, transform: x.turn ? `rotate(${x.turn}deg)` : '' } }); el.getContext('2d').drawImage(c, 0, 0); return [el]; };
  function choose(i, e) {
    if (e?.shiftKey && last >= 0) { const [a, b] = [Math.min(i, last), Math.max(i, last)]; list.forEach((x, n) => { if (n >= a && n <= b) x.on = true; }); } else { list[i].on = !list[i].on; last = i; }
    count();
  }
  function shift(by) { // moves the chosen pages as they stand
    const order = by > 0 ? [...list.keys()].reverse() : [...list.keys()];
    if (!picked().length || list[by > 0 ? list.length - 1 : 0].on) return;
    for (const i of order) if (list[i].on) [list[i], list[i + by]] = [list[i + by], list[i]];
    commit();
  }
  function drop(from, to) { // the dragged page, or all chosen pages if it is one of them
    const move = list[from].on ? picked() : [list[from]], mark = list[to];
    if (move.includes(mark)) return;
    const rest = list.filter((x) => !move.includes(x)), i = rest.indexOf(mark) + (to > from ? 1 : 0);
    list = [...rest.slice(0, i), ...move, ...rest.slice(i)]; commit();
  }
  let from = -1;
  function draw() {
    const focus = document.activeElement?.closest?.('.sheet')?.dataset.id;
    body.hidden = !sources.length; start.hidden = !!sources.length;
    grid.replaceChildren(...list.map((x, i) => {
      const el = h('div', { class: 'sheet', role: 'listitem', draggable: true, 'data-id': x.id }, h('button', { type: 'button', class: 'art', 'aria-pressed': !!x.on, 'aria-label': `Page ${i + 1}${x.src === null ? ', empty' : `, page ${x.i + 1} of ${x.name}`}`, onclick: (e) => choose(i, e), onkeydown: (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); if (e.altKey) { list.forEach((y) => { y.on = y === x; }); shift(d); } else grid.children[i + d]?.querySelector('button').focus(); } }, pic(x)), h('span', {}, `${i + 1}`, sources.length > 1 && h('small', { class: 'muted' }, x.src === null ? ' empty' : ` ${base(x.name).slice(0, 12)}`)));
      el.ondragstart = (e) => { from = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); };
      el.ondragover = (e) => { if (from < 0) return; e.preventDefault(); el.classList.add(i > from ? 'after' : 'before'); };
      el.ondragleave = () => el.classList.remove('after', 'before');
      el.ondrop = (e) => { if (from < 0) return; e.preventDefault(); e.stopPropagation(); drop(from, i); from = -1; };
      el.ondragend = () => { from = -1; };
      return el;
    }));
    if (focus) grid.querySelector(`[data-id="${focus}"] button`)?.focus();
    count();
  }
  function count() {
    const n = picked().length;
    list.forEach((x, i) => grid.children[i].querySelector('button').setAttribute('aria-pressed', !!x.on));
    info.textContent = `${list.length} ${list.length === 1 ? 'page' : 'pages'}${n ? `, ${n} chosen` : ''}`;
  }
  const each = (fn) => () => { const l = picked(); if (!l.length) { toast('Click on a page first'); return; } fn(l); commit(); };

  async function build() {
    const P = await import('../pdf.js');
    if (!list.length) throw new Error('There are no pages left to save.');
    const first = sources.findIndex((s) => !s.pic), doc = first < 0 ? await P.PDFDocument.create({ updateMetadata: false }) : await editPdf(sources[first].f, sources[first].password), index = new Map(), libs = new Map();
    if (first >= 0) for (let i = 0; i < doc.getPageCount(); i++) index.set(`${first}/${i}`, i);
    // Pages of other files go to the end first, then everything is put in order at once.
    for (const [n, s] of sources.entries()) {
      const want = [...new Set(list.filter((x) => x.src === n).map((x) => x.i))];
      if (n === first || !want.length) continue;
      if (s.pic) { const k = Math.min(1, 842 / Math.max(s.pic.width, s.pic.height)); index.set(`${n}/0`, doc.getPageCount()); await P.picturePage(doc, s.pic, s.pic.width * k, s.pic.height * k); continue; }
      const lib = libs.get(s.f) ?? await editPdf(s.f); libs.set(s.f, lib);
      for (const [k, p] of (await P.bring(doc, lib, want)).entries()) { index.set(`${n}/${want[k]}`, doc.getPageCount()); doc.addPage(p); }
    }
    const order = [];
    for (const [k, x] of list.entries()) if (x.src === null) { const near = list.slice(0, k).findLast((y) => y.src !== null) ?? list.find((y) => y.src !== null), v = near ? P.visual(doc.getPage(index.get(`${near.src}/${near.i}`))) : { w: 595.28, h: 841.89 }; order.push(doc.getPageCount()); doc.addPage([v.w, v.h]); } else order.push(index.get(`${x.src}/${x.i}`));
    note = P.painted(...libs.values()); P.arrange(doc, order);
    list.forEach((x, i) => { if (x.turn) { const p = doc.getPage(i); p.setRotation(P.degrees((P.turnOf(p) + x.turn + 360) % 360)); } });
    return P.finish(doc, `${base((sources[first] ?? sources[0]).f.name)}-pages.pdf`);
  }
  const done = (label, then, said, cls) => { const el = btn(label, async () => { el.disabled = true; err.hidden = true; try { const f = await build(); then(f); info.textContent = `${said}${f.name}, ${size(f.size)}.${note ? ` ${note}` : ''}`; } catch (e) { problem(e); if (e.name !== 'UserError') console.error(e); } el.disabled = false; }, { class: cls }); return el; };
  const input = h('input', { type: 'file', hidden: true, multiple: true, accept: `${PDF},${IMG}`, onchange: () => { add([...input.files]); input.value = ''; } });
  const turn = (d) => each((l) => l.forEach((x) => { x.turn = (x.turn + d + 360) % 360; }));
  start.append(dropZone({ label: 'Drop a PDF to organize', accept: PDF, multiple: true, onfiles: add }), h('small', { class: 'muted' }, 'More PDFs and pictures can be added afterwards.'));
  body.append(h('div', { class: 'bar' }, btn('Turn left', turn(-90), S), btn('Turn right', turn(90), S), btn('Copy', each((l) => { const i = list.indexOf(l.at(-1)) + 1; list.splice(i, 0, ...l.map((x) => ({ ...x, id: next++, on: false }))); }), S), btn('Delete', each((l) => { list = list.filter((x) => !l.includes(x)); }), S), btn('← Move', () => shift(-1), S), btn('Move →', () => shift(1), S), h('span', { class: 'sep' }), btn('Choose all', () => { const all = list.every((x) => x.on); list.forEach((x) => { x.on = !all; }); count(); }, S), btn('Reverse order', () => { list.reverse(); commit(); }, S), h('span', { class: 'sep' }), btn('Add files', () => input.click(), S), btn('Add empty page', () => { const i = picked().length ? list.indexOf(picked().at(-1)) + 1 : list.length; list.splice(i, 0, { id: next++, src: null, i: 0, turn: 0, name: '' }); commit(); }, S), h('span', { class: 'sep' }), btn('Undo', () => hist.undo(), S), btn('Redo', () => hist.redo(), S), input), h('small', { class: 'muted' }, 'Drag a page to move it. Click to choose pages, with Shift for a whole row. Alt with an arrow key moves a page too.'), grid, h('div', { class: 'copyrow' }, opts.done ? done('Use these pages', opts.done, '', 'btn main') : [done('Save', save, 'Saved ', 'btn main'), done('Use in…', handOn, '', 'btn')], info));
  root.append(start, err, body);
  body.addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (e.ctrlKey && k === 'z' && !e.shiftKey) hist.undo(); else if (e.ctrlKey && (k === 'y' || k === 'z')) hist.redo(); else if (k === 'delete') each((l) => { list = list.filter((x) => !l.includes(x)); })(); else return; e.preventDefault(); });
  body.addEventListener('dragover', (e) => { if (from < 0) e.preventDefault(); });
  body.addEventListener('drop', async (e) => { if (from >= 0 || !e.dataTransfer.files.length) return; e.preventDefault(); add(await dropped(e.dataTransfer)); });
  if (files.length) add(files);
}
