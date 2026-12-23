// PDF Editor: things placed on pages with the shared board, real text and lines in the saved file.
// Pages with a black-out are saved as pictures, so what was below is gone and not just covered.
import { base, btn, canvas, clamp, editPdf, file as makeFile, h, handOn, loadImage, newPdf, openPdf, renderPage, rgb, save, savePdf, size, toHex } from '../lib.js';
import { IMG } from '../registry.js';
import { paintText, rounded, whiteToAlpha } from '../fx.js';
import { trimClear } from '../tools/images.js';
import { arrowHead, board, choice, copyList, history, keys, paint, textStyle, tickBox } from './layers.js';
import { opener, ranges } from './pdfview.js';
import { organizer } from './pdfpages.js';

const FONTS = [['Arial', 'Helvetica'], ['Times New Roman', 'Times'], ['Courier New', 'Courier']], FACE = { Arial: 'sans', 'Times New Roman': 'serif', 'Courier New': 'mono' };
const KITS = {
  text: ['select', 'edit', 'text', 'highlight', 'pen', 'rect', 'ellipse', 'line', 'arrow', 'note', 'image', 'redact'],
  highlight: ['select', 'highlight', 'pen', 'text', 'note', 'arrow', 'line', 'rect', 'ellipse'],
  sign: ['select', 'text', 'pen', 'image'], redact: ['select', 'redact'],
};
KITS.all = KITS.text;
const S = { class: 'btn small' };

/* ---------- from the board to the page ---------- */
const spin = (o) => { const a = ((o.r ?? 0) * Math.PI) / 180, cx = o.x + o.w / 2, cy = o.y + o.h / 2, c = Math.cos(a), s = Math.sin(a); return ([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; };
const path = (list, turn = (p) => p) => list.map(([cmd, ...p]) => cmd + p.map((q) => turn(q).map((n) => +n.toFixed(3)).join(' ')).join(' ')).join(' ');
function round(o, r) {
  const { x, y, w, h: ht } = o, q = Math.min(r, w / 2, ht / 2), k = q * 0.4477;
  if (!(q > 0)) return [['M', [x, y]], ['L', [x + w, y]], ['L', [x + w, y + ht]], ['L', [x, y + ht]], ['Z']];
  return [['M', [x + q, y]], ['L', [x + w - q, y]], ['C', [x + w - k, y], [x + w, y + k], [x + w, y + q]], ['L', [x + w, y + ht - q]], ['C', [x + w, y + ht - k], [x + w - k, y + ht], [x + w - q, y + ht]], ['L', [x + q, y + ht]], ['C', [x + k, y + ht], [x, y + ht - k], [x, y + ht - q]], ['L', [x, y + q]], ['C', [x, y + k], [x + k, y], [x + q, y]], ['Z']];
}
const oval = ({ x, y, w, h: ht }) => { const a = w / 2, b = ht / 2, cx = x + a, cy = y + b, k = 0.5523; return [['M', [cx + a, cy]], ['C', [cx + a, cy + b * k], [cx + a * k, cy + b], [cx, cy + b]], ['C', [cx - a * k, cy + b], [cx - a, cy + b * k], [cx - a, cy]], ['C', [cx - a, cy - b * k], [cx - a * k, cy - b], [cx, cy - b]], ['C', [cx + a * k, cy - b], [cx + a, cy - b * k], [cx + a, cy]], ['Z']]; };
const curve = (p) => (p.length < 3 ? [['M', p[0]], ['L', p[1] ?? [p[0][0] + 0.01, p[0][1]]]] : [['M', p[0]], ...p.slice(1, -1).map((q, i) => ['Q', q, [(q[0] + p[i + 2][0]) / 2, (q[1] + p[i + 2][1]) / 2]]), ['L', p.at(-1)]]);
// Draws one thing on a page that P.on has set up. The board counts from the top, a PDF from the bottom.
async function place(P, doc, page, s, o, write) {
  const a = (o.a ?? 100) / 100, svg = (list, how) => page.drawSvgPath(path(list, o.p ? undefined : spin(o)), { x: 0, y: s.h, opacity: a, borderOpacity: a, borderLineCap: 1, ...how }), edge = () => ({ borderColor: P.ink(o.color), borderWidth: o.width });
  if (o.t === 'text') {
    const { lines } = paintText(canvas(1, 1).getContext('2d'), o.text, { ...textStyle(o), draw: false }), turn = spin(o);
    if (o.bg) { const p = o.size * 0.3; page.drawSvgPath(path(round({ x: o.x - p, y: o.y - p / 2, w: o.w + 2 * p, h: o.h + p }, o.size * 0.15), turn), { x: 0, y: s.h, opacity: a, color: P.ink(o.bg) }); }
    for (const [i, t] of lines.entries()) { if (!t.trim()) continue; const l = await write(t, { size: o.size, face: FACE[o.font] ?? 'sans', bold: o.bold, italic: o.italic, color: o.color }), [x, y] = turn([o.align === 'left' ? o.x : o.align === 'right' ? o.x + o.w - l.width : o.x + (o.w - l.width) / 2, o.y + o.size * (1.2 * i + 0.94)]); l.draw(page, x, s.h - y, { opacity: a, angle: -(o.r ?? 0) }); }
  } else if (o.t === 'rect' || o.t === 'ellipse') svg(o.t === 'rect' ? round(o, o.radius ?? 0) : oval(o), { ...(o.fill ? { color: P.ink(o.fill) } : {}), ...(o.width ? edge() : {}) });
  else if (o.t === 'highlight') svg(round(o, 0), { color: P.ink(o.color), blendMode: 'Multiply' });
  else if (o.t === 'line') svg([['M', o.p[0]], ['L', o.p[1]]], edge());
  else if (o.t === 'pen') svg(curve(o.p), edge());
  else if (o.t === 'arrow') { const { neck, tip } = arrowHead(o.p[0], o.p[1], o.width); svg([['M', o.p[0]], ['L', neck]], edge()); svg([['M', tip[0]], ...tip.slice(1).map((q) => ['L', q]), ['Z']], { color: P.ink(o.color) }); } else if (o.t === 'image') {
    const pic = await P.picture(doc, o.radius ? rounded(o.img, (o.radius * o.img.width) / o.w) : o.img), [x, y] = spin(o)([o.x, o.y + o.h]);
    page.drawImage(pic, { x, y: s.h - y, width: o.w, height: o.h, opacity: a, rotate: P.degrees(-(o.r ?? 0)) });
  }
}
// The colour of the paper and of the letters in a part of the page picture.
function inks(c, x, y, w, ht) {
  const d = c.getContext('2d').getImageData(clamp(Math.floor(x), 0, c.width - 1), clamp(Math.floor(y), 0, c.height - 1), Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(ht))).data, n = new Map();
  for (let i = 0; i < d.length; i += 4) { const k = `${d[i] >> 3},${d[i + 1] >> 3},${d[i + 2] >> 3}`, e = n.get(k); if (e) e[1]++; else n.set(k, [[d[i], d[i + 1], d[i + 2]], 1]); }
  const l = [...n.values()].sort((p, q) => q[1] - p[1]), paper = l[0][0], far = (q) => Math.abs(q[0] - paper[0]) + Math.abs(q[1] - paper[1]) + Math.abs(q[2] - paper[2]), ink = l.filter((q) => q[1] >= 3).reduce((m, q) => (far(q[0]) > far(m) ? q[0] : m), paper);
  return { paper: toHex(...paper), ink: far(ink) > 60 ? toHex(...ink) : '#111111' };
}

export const pdfEditor = (mode) => (root, { files = [] } = {}) => {
  let src, password, js, i = 0, marks = [], sizes = [], lines = new Map(), pics = new Map(), fields = [], answers = {}, filled = false, stop = null;
  const err = h('div', { class: 'error', hidden: true, role: 'alert' }), info = h('small', { class: 'muted', role: 'status' }), pane = h('div', { class: 'fields' }), form = h('div', { class: 'fields' }), work = h('div', { class: 'studio', hidden: true }), top = h('div', { class: 'studio' });
  const problem = (e) => { if (e.name === 'RenderingCancelledException') return; err.textContent = e.message; err.hidden = false; if (e.name !== 'UserError') console.error(e); };
  const view = () => ({ x: 0, y: 0, w: sizes[i]?.w ?? 1, h: sizes[i]?.h ?? 1 });

  /* pages */
  async function picture(n, scale) {
    const have = pics.get(n);
    if (have && have.want >= scale) return have.c;
    const job = { want: scale, c: have?.c }, doc = js; pics.set(n, job);
    const page = await doc.getPage(n + 1), v = page.getViewport({ scale: 1 }), c = await renderPage(page, Math.min(scale, 6000 / Math.max(v.width, v.height)));
    if (js === doc && pics.get(n) === job) { job.c = c; if (n === i) b.draw(); }
    return c;
  }
  const b = board({
    view, max: 1.7, fonts: FONTS, hide: ['lc', 'line', 'sh'], problem, change: () => hist.push(),
    start: { text: { size: 14, w: 230, h: 17, font: 'Arial', color: '#111111', bold: false }, rect: { width: 1.5 }, ellipse: { width: 1.5 }, line: { width: 2 }, arrow: { width: 2.5 }, pen: { width: 2.5 } },
    base(g) {
      const { w, h: ht } = view(), k = g.getTransform().a, p = pics.get(i);
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, ht);
      if (p?.c) g.drawImage(p.c, 0, 0, w, ht);
      if (js && (p?.want ?? 0) < k) picture(i, k * 1.2).catch(problem);
      if (b.tool === 'edit') for (const l of lines.get(i) ?? []) { g.strokeStyle = 'rgba(217,43,107,.75)'; g.lineWidth = 0.7; g.strokeRect(l.x - 1, l.y - l.size * 0.95, l.end - l.x + 2, l.size * 1.25); }
    },
    tap(t, x, y) {
      if (t === 'note') { b.add({ t: 'note', name: 'Comment', color: '#ffd54a', body: '', x: x - 10, y: y - 10, w: 20, h: 20 }, true); return true; }
      if (t !== 'edit') return false;
      const l = (lines.get(i) ?? []).find((q) => x >= q.x - 2 && x <= q.end + 2 && y >= q.y - q.size && y <= q.y + q.size * 0.35), c = pics.get(i)?.c;
      if (!l || !c) return true;
      const k = c.width / view().w, col = inks(c, l.x * k, (l.y - l.size) * k, (l.end - l.x) * k, l.size * 1.3 * k), f = l.font && l.has(l.font);
      b.list.push({ t: 'rect', name: 'Cover for old text', color: col.paper, fill: col.paper, width: 0, radius: 0, r: 0, a: 100, x: l.x - 1, y: l.y - l.size * 0.98, w: l.end - l.x + 2, h: l.size * 1.3 });
      b.add({ t: 'text', text: l.text, size: +l.size.toFixed(2), font: l.face === 'monospace' ? 'Courier New' : l.face === 'serif' ? 'Times New Roman' : 'Arial', color: col.ink, bold: !!f && (f.bold || f.black || /bold|black|heavy/i.test(f.name ?? '')), italic: !!f && (f.italic || /italic|oblique/i.test(f.name ?? '')), align: 'left', bg: '', line: 0, lc: '#000000', sh: false, x: l.x, y: l.y - l.size * 0.94, w: Math.max((l.end - l.x) * 1.12 + l.size, l.size * 3), h: l.size * 1.2, r: 0, a: 100 }, true);
      return true;
    },
    more(o, t, { kids, end }) {
      if (t === 'note' && b.sel) kids.push(h('label', { class: 'field' }, h('span', { class: 'label' }, 'Comment'), h('textarea', { rows: 4, value: o.body, style: { minHeight: '5rem' }, oninput: (e) => { o.body = e.target.value; }, onchange: end })));
      if (t === 'redact') kids.push(h('small', { class: 'muted' }, 'Drag over what has to go. When you save, this page becomes a picture, so nothing can be read below the box.'));
    },
  });
  const hist = history(() => ({ i, marks: marks.map(copyList) }), (x) => { marks = x.marks.map(copyList); go(x.i, true); });
  const at = h('input', { type: 'number', min: 1, value: 1, 'aria-label': 'Page', style: { width: '4.5rem' }, onchange: () => go(+at.value - 1) }), of = h('span', { class: 'muted' });
  function go(n, force) {
    n = clamp(Math.round(n) || 0, 0, sizes.length - 1); at.value = n + 1;
    if (n === i && !force) return;
    i = n; b.list = marks[i]; b.sel = null; b.sync(); b.draw(); if (b.tool === 'edit') learn();
  }
  async function learn() { // where the lines of this page are, for "Edit text"
    const n = i; if (lines.has(n)) return;
    const P = await import('../pdf.js'), page = await js.getPage(n + 1), l = await P.linesOf(page);
    lines.set(n, l.filter((x) => !x.turned).map((x) => ({ ...x, has: (id) => (page.commonObjs.has(id) ? page.commonObjs.get(id) : null) }))); b.draw();
    if (!lines.get(n).length) info.textContent = l.length ? 'The text on this page is turned sideways, and only upright text can be edited.' : 'This page has no text to edit. It may be a scan.';
  }

  /* form fields */
  async function readForm(doc, P) {
    fields = []; if (!doc.catalog.has(P.PDFName.of('AcroForm'))) return;
    const where = new Map(doc.getPages().flatMap((p, n) => P.notesOf(p).map((x) => [x.dict, n])));
    for (const f of doc.getForm().getFields()) {
      const kind = f.setText ? 'text' : f.check ? 'check' : f.addOptions && f.select ? 'pick' : f.getOptions && f.select ? 'radio' : null;
      if (!kind || f.isReadOnly()) continue;
      const sel = kind === 'text' ? f.getText() ?? '' : kind === 'check' ? f.isChecked() : [f.getSelected() ?? []].flat()[0] ?? '';
      fields.push({ name: f.getName(), kind, value: sel, long: kind === 'text' && f.isMultiline(), options: kind === 'pick' || kind === 'radio' ? f.getOptions() : null, page: where.get(f.acroField.getWidgets()[0]?.dict) ?? 0 });
    }
  }
  function fill(doc, P) {
    const F = doc.getForm();
    if (Object.values(answers).some((v) => typeof v === 'string' && !P.canWrite(F.getDefaultFont(), v))) throw Object.assign(new Error('Form fields cannot hold these letters, because the built-in PDF font does not have them. Leave the field empty and write there with the Text tool.'), { name: 'UserError' });
    for (const [name, v] of Object.entries(answers)) { const f = F.getField(name), k = fields.find((x) => x.name === name).kind; if (k === 'text') f.setText(v); else if (k === 'check') { if (v) f.check(); else f.uncheck(); } else if (v) f.select(v); else f.clear?.(); }
    F.updateFieldAppearances();
  }
  async function answer(f, v) {
    answers[f.name] = v; f.value = v; err.hidden = true;
    try { const P = await import('../pdf.js'), doc = await editPdf(src, password); fill(doc, P); const old = js; js = await openPdf(await savePdf(doc, 'preview.pdf')); old.loadingTask.destroy(); pics = new Map([...pics].map(([n, p]) => [n, { c: p.c, want: 0 }])); lines.clear(); filled = true; if (f.page !== i) go(f.page); else b.draw(); } catch (e) { delete answers[f.name]; problem(e); }
  }
  function drawForm() {
    form.replaceChildren(); if (!fields.length) return;
    form.append(h('h2', {}, 'Form'), ...fields.map((f) => {
      if (f.kind === 'check') return tickBox(f.name, f.value, (v) => answer(f, v));
      if (f.options) return choice(f.name, [['', 'None'], ...f.options], f.value, (v) => answer(f, v));
      const el = h(f.long ? 'textarea' : 'input', { value: f.value, onfocus: () => go(f.page), onchange: () => answer(f, el.value) });
      return h('label', { class: 'field' }, h('span', { class: 'label' }, f.name), el);
    }));
  }

  /* signature */
  function signature() {
    const c = canvas(900, 360), g = c.getContext('2d'), out = h('div', { class: 'fields' }), name = h('input', { type: 'text', placeholder: 'Your name' }), col = h('input', { type: 'color', value: '#14213d', 'aria-label': 'Ink' }), hand = choice('Handwriting', ['Segoe Script', 'Ink Free', 'Lucida Handwriting', 'Brush Script MT', 'Segoe Print'], 'Segoe Script', () => {}), load = h('input', { type: 'file', hidden: true, accept: IMG });
    const use = (pic) => { const cut = trimClear(pic); if (cut.width < 4) { info.textContent = 'There is nothing to place yet.'; return; } b.addCanvas(cut); const o = b.sel, k = Math.min(1, (view().w * 0.3) / o.w); o.w *= k; o.h *= k; o.x = (view().w - o.w) / 2; o.y = view().h * 0.7; hist.push(); b.draw(); extra(); };
    Object.assign(c.style, { width: '100%', background: '#ffffff', touchAction: 'none', cursor: 'crosshair', border: '1px solid var(--soft)' }); c.setAttribute('aria-label', 'Draw your signature here');
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); const p = (m) => { const r = c.getBoundingClientRect(); return [((m.clientX - r.left) * c.width) / r.width, ((m.clientY - r.top) * c.height) / r.height]; }; let last = p(e), mid = last; g.strokeStyle = col.value; g.lineCap = g.lineJoin = 'round'; c.onpointermove = (m) => { const q = p(m), to = [(last[0] + q[0]) / 2, (last[1] + q[1]) / 2], v = Math.hypot(q[0] - last[0], q[1] - last[1]); g.lineWidth = clamp(9 - v * 0.09, 4, 9); g.beginPath(); g.moveTo(...mid); g.quadraticCurveTo(...last, ...to); g.stroke(); last = q; mid = to; }; c.onpointerup = () => { c.onpointermove = null; }; };
    load.onchange = async () => { try { use(whiteToAlpha(await loadImage(load.files[0]), 60)); } catch (e) { problem(e); } load.value = ''; };
    out.append(h('h2', {}, 'Signature'), c, h('div', { class: 'copyrow' }, btn('Place it', () => use(c), { class: 'btn main small' }), btn('Clear', () => g.clearRect(0, 0, c.width, c.height), S), col), h('label', { class: 'field' }, h('span', { class: 'label' }, 'Or type it'), name), hand, h('div', { class: 'copyrow' }, btn('Place the typed one', () => { if (!name.value.trim()) return; const t = canvas(1600, 320), q = t.getContext('2d'); q.font = `150px "${hand.querySelector('select').value}", cursive`; q.fillStyle = col.value; q.fillText(name.value.trim(), 40, 210, 1500); use(t); }, S), btn('Use a photo of it', () => load.click(), S), load), h('small', { class: 'muted' }, 'This places a picture of your signature. It is not a digital certificate.'));
    return out;
  }
  /* finding words to black out */
  function finder() {
    const q = h('input', { type: 'text', placeholder: 'A name, a number …' });
    const run = async (all) => {
      const word = q.value.trim(); if (!word) return;
      const { TextLayer } = await import('pdfjs-dist'); let n = 0;
      for (const p of all ? sizes.keys() : [i]) {
        const page = await js.getPage(p + 1), vp = page.getViewport({ scale: 1 }), el = h('div', { class: 'textLayer', style: { position: 'fixed', inset: 'auto', left: '0', top: '0', width: `${vp.width}px`, height: `${vp.height}px`, visibility: 'hidden' } });
        el.style.setProperty('--total-scale-factor', 1); document.body.append(el);
        try {
          await new TextLayer({ textContentSource: page.streamTextContent(), container: el, viewport: vp }).render();
          const o = el.getBoundingClientRect();
          for (const r of ranges(el, word)) { n++; for (const x of r.getClientRects()) if (x.width > 0.5) marks[p].push({ t: 'redact', color: '#000000', x: x.left - o.left - 1.5, y: x.top - o.top - 1.5, w: x.width + 3, h: x.height + 3 }); }
        } finally { el.remove(); }
      }
      info.textContent = n ? `${n} found. Check every page before you save.` : 'Not found in the text. Words inside pictures and scans have to be covered by hand.';
      if (n) { hist.push(); b.sync(); b.draw(); }
    };
    return h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', { class: 'label' }, 'Find words to black out'), q), h('div', { class: 'copyrow' }, btn('On this page', () => run(false).catch(problem), S), btn('On all pages', () => run(true).catch(problem), S)));
  }
  let opened = mode === 'sign' ? 'sign' : mode === 'redact' ? 'find' : '';
  function extra() { pane.replaceChildren(...(opened === 'sign' ? [signature()] : opened === 'find' ? [finder()] : [])); }
  const flip = (what) => { opened = opened === what ? '' : what; extra(); };

  /* saving */
  const flat = tickBox('Make form fields and notes part of the page', false, () => {}), tidy = tickBox('Also remove author, title and other hidden details', mode === 'redact', () => {}), ticked = (el) => el.querySelector('input').checked;
  let bare = false; // whether the last file had something blacked out
  async function build() {
    const P = await import('../pdf.js'), doc = await editPdf(src, password), write = P.writer(doc), black = [...marks.keys()].filter((n) => marks[n].some((o) => o.t === 'redact')).map((n) => doc.getPage(n));
    if (Object.keys(answers).length) fill(doc, P);
    bare = black.length > 0; if (bare) { P.wipe(doc, black); await P.flatten(doc, { notes: false }); }
    for (const [n, list] of marks.entries()) {
      if (!list.length) continue;
      const page = doc.getPage(n);
      if (list.some((o) => o.t === 'redact')) {
        info.textContent = `Page ${n + 1} becomes a picture`;
        const p = await js.getPage(n + 1), { w, h: ht } = sizes[n], c = await renderPage(p, Math.min(200 / 72, 9000 / Math.max(w, ht))), g = c.getContext('2d');
        g.scale(c.width / w, c.height / ht);
        [...list.filter((o) => o.t !== 'redact'), ...list.filter((o) => o.t === 'redact').map((o) => ({ ...o, a: 100, r: 0 }))].forEach((o) => paint(g, o));
        await P.repaint(doc, page, c); continue;
      }
      await P.on(page, async (s) => { for (const o of list) await place(P, doc, page, s, o, write); });
      const s = P.visual(page);
      for (const o of list) if (o.t === 'note') P.comment(doc, page, s.at(o.x, s.h - o.y - o.h), s.at(o.x + o.w, s.h - o.y), o.body, rgb(o.color).map((x) => x / 255));
    }
    if (bare) await P.scrub(doc); else if (ticked(tidy)) await P.forget(doc);
    if (ticked(flat)) await P.flatten(doc);
    await P.prune(doc);
    if (password) doc.encrypt({ algorithm: 'AES-256', permissions: P.ALLOWED, userPassword: password, ownerPassword: password });
    return savePdf(doc, `${base(src.name)}-${{ sign: 'signed', redact: 'redacted' }[mode] ?? 'edited'}.pdf`);
  }
  const done = (label, then, said, cls) => { const el = btn(label, async () => { el.disabled = true; err.hidden = true; try { const f = await build(); then(f); info.textContent = `${said}${f.name}, ${size(f.size)}${password ? ', with the same password' : ''}.${bare ? ' Bookmarks, attached files and hidden details went too, because they can repeat the words. Form fields are now part of the pages.' : ''}`; } catch (e) { problem(e); } el.disabled = false; }, { class: cls }); return el; };
  async function organise() {
    try {
      const f = marks.some((l) => l.length) || filled ? await build() : src, host = h('div', { class: 'studio' });
      work.hidden = true; host.append(h('div', { class: 'copyrow' }, btn('Back to the page', () => { host.remove(); work.hidden = false; b.draw(); }, S)));
      root.append(host); organizer(host, { files: [f] }, { password, done: async (r) => { host.remove(); await start(await openPdf(r), makeFile(r, src.name), password); } });
    } catch (e) { problem(e); }
  }

  /* opening */
  async function start(doc, f, pw) {
    js?.loadingTask.destroy(); js = doc; src = f; password = pw || undefined; i = 0; answers = {}; filled = false; lines.clear(); pics.clear();
    const P = await import('../pdf.js'), lib = await editPdf(f, password);
    sizes = lib.getPages().map((p) => { const s = P.visual(p); return { w: s.w, h: s.h }; }); marks = sizes.map(() => []);
    await readForm(lib, P); drawForm(); extra();
    at.max = sizes.length; of.textContent = `of ${sizes.length}`; top.remove(); work.hidden = false;
    go(0, true); hist.reset(); b.setZoom(1);
  }
  const bar = b.bar(KITS[mode]);
  work.append(err, h('div', { class: 'bar' }, bar, mode === 'highlight' ? [] : [mode !== 'redact' && btn('Signature', () => flip('sign'), S), mode !== 'sign' && btn('Find words', () => flip('find'), S)].filter(Boolean), h('span', { class: 'sep' }), btn('Undo', () => hist.undo(), S), btn('Redo', () => hist.redo(), S), h('span', { class: 'sep' }), b.zoomBar(), h('span', { class: 'sep' }), btn('↑', () => go(i - 1), { ...S, 'aria-label': 'Page before' }), at, of, btn('↓', () => go(i + 1), { ...S, 'aria-label': 'Next page' }), ['text', 'all'].includes(mode) ? [h('span', { class: 'sep' }), btn('Organize pages', organise, S)] : []),
    h('div', { class: 'split' }, b.el, h('div', { class: 'side' }, pane, b.side, form, h('hr', { style: { width: '100%', border: 0, borderTop: '1px solid var(--soft)' } }), fields && flat, tidy, h('div', { class: 'copyrow' }, done('Save', save, 'Saved ', 'btn main'), done('Use in…', handOn, '', 'btn')), info)));
  // Turning "Edit text" on needs the lines of the page first.
  const setTool = b.setTool; b.setTool = (t) => { info.textContent = ''; setTool(t); if (t === 'edit') { info.textContent = 'Click on a line. The old words are covered, not deleted. Use Black out for private text.'; learn().catch(problem); } };
  if (mode !== 'text' && mode !== 'all' && mode !== 'sign') b.setTool(mode);
  root.append(top, work);
  opener(top, files, { sign: 'Drop a PDF to sign', redact: 'Drop a PDF to black out' }[mode] ?? 'Drop a PDF to edit', start);
  if (['text', 'all'].includes(mode) && !files.length) top.append(h('div', { class: 'copyrow' }, btn('Start with an empty page', async () => { const d = await newPdf(); d.addPage([595.28, 841.89]); const f = await savePdf(d, 'new.pdf'); start(await openPdf(f), f).catch(problem); }, { class: 'btn' })));
  keys(work, hist, b);
  stop = (e) => { if (work.hidden || !work.isConnected || e.target.matches?.('input, textarea, select')) return; if (e.key === 'PageDown') go(i + 1); else if (e.key === 'PageUp') go(i - 1); else return; e.preventDefault(); };
  addEventListener('keydown', stop);
  return () => { removeEventListener('keydown', stop); js?.loadingTask.destroy(); };
};
