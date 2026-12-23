// Reading a PDF: PDF Viewer (scroll, zoom, search, select text) and PDF Presentation (full screen, one page at a time).
import { btn, clamp, h, openPdf, pdfPassword, renderPage } from '../lib.js';
import { PDF } from '../registry.js';
import { dropZone } from '../form.js';

// Leaving a page or closing the file stops its drawing. That is no error.
const stopped = (e) => { if (e.name !== 'RenderingCancelledException') console.error(e); };

// Opens a file, and asks for the password when there is one. show(doc, file) runs once it is open.
export function opener(root, files, label, show) {
  const err = h('div', { class: 'error', hidden: true, role: 'alert' }), ask = h('form', { class: 'row', hidden: true }), start = h('div', { class: 'panel studio' });
  let file;
  const open = async (f, pw) => {
    file = f; err.hidden = true;
    try { const doc = await openPdf(f, pw); start.remove(); await show(doc, f, pw); } catch (e) { err.textContent = e.message; err.hidden = false; ask.hidden = !pdfPassword(e); if (!ask.hidden) { err.textContent = pw ? e.message : 'This PDF needs a password.'; ask.querySelector('input').focus(); } }
  };
  ask.append(h('label', { class: 'field' }, h('span', { class: 'label' }, 'Password'), h('input', { type: 'password', autocomplete: 'off' })), h('button', { class: 'btn main' }, 'Open'));
  ask.onsubmit = (e) => { e.preventDefault(); open(file, ask.querySelector('input').value); };
  start.append(dropZone({ label, accept: PDF, onfiles: (l) => open(l[0]) }), err, ask);
  root.append(start);
  if (files[0]) open(files[0]);
}

// Every place where the words stand inside an element, across the pieces that pdf.js cuts lines into.
// Small letters, at the same places as before: "İ" would become two.
const small = (s) => Array.from(s, (c) => c.toLowerCase().slice(0, c.length)).join('');
export function ranges(el, query) {
  const q = small(query.trim()), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], out = [];
  let s = '';
  while (walk.nextNode()) { nodes.push([s.length, walk.currentNode]); s += small(walk.currentNode.data); }
  const node = (x) => nodes.findLast(([from]) => from <= x);
  if (q) for (let a = s.indexOf(q); a >= 0; a = s.indexOf(q, a + q.length)) { const r = document.createRange(), [f1, n1] = node(a), [f2, n2] = node(a + q.length - 1); r.setStart(n1, a - f1); r.setEnd(n2, a + q.length - f2); out.push(r); }
  return out;
}

export function viewer(root, { files = [] }) {
  let doc, zoom = 1, turn = 0, pages = [], texts = [], hits = [], hit = -1, js, watch;
  const S = { class: 'btn small' }, scroll = h('div', { class: 'reader', tabIndex: 0, 'aria-label': 'Pages' }), at = h('input', { type: 'number', min: 1, value: 1, 'aria-label': 'Page', style: { width: '4.5rem' }, onchange: () => go(+at.value - 1) }), of = h('span', { class: 'muted' }), find = h('input', { type: 'search', placeholder: 'Find in the text', 'aria-label': 'Find in the text', style: { width: '12rem' } }), found = h('small', { class: 'muted', role: 'status' });
  const go = (i) => { const p = pages[clamp(i, 0, pages.length - 1)]; if (p) scroll.scrollTop = p.el.offsetTop - 8; };
  const layout = () => {
    const wide = scroll.clientWidth - 34, keep = pages[0]?.scale ? here() : 0; // before the first layout the pages have no height to measure
    for (const p of pages) { const v = p.page.getViewport({ scale: 1, rotation: (p.page.rotate + turn) % 360 }); p.scale = (wide / v.width) * zoom; p.el.style.width = `${v.width * p.scale}px`; p.el.style.height = `${v.height * p.scale}px`; p.el.style.setProperty('--total-scale-factor', p.scale); clear(p); }
    go(keep); watch?.disconnect();
    watch = new IntersectionObserver((l) => l.forEach((x) => { const p = pages[+x.target.dataset.i]; if (x.isIntersecting) paint(p).catch(stopped); else clear(p); }), { root: scroll, rootMargin: '600px' });
    pages.forEach((p) => watch.observe(p.el));
  };
  const clear = (p) => { p.job = null; p.el.replaceChildren(); };
  async function paint(p) {
    if (p.job) return;
    const job = p.job = {}, vp = p.page.getViewport({ scale: p.scale, rotation: (p.page.rotate + turn) % 360 }), c = h('canvas'), k = Math.min(devicePixelRatio, 8000 / Math.max(vp.width, vp.height));
    c.width = Math.round(vp.width * k); c.height = Math.round(vp.height * k);
    await p.page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp, transform: [k, 0, 0, k, 0, 0] }).promise;
    if (p.job !== job) return;
    const layer = h('div', { class: 'textLayer' });
    p.el.replaceChildren(c, layer);
    await new js.TextLayer({ textContentSource: p.page.streamTextContent(), container: layer, viewport: vp }).render();
    if (p.job === job) mark(p);
  }
  // Marks what was found, with the browser's own highlighter, so the page itself is not changed.
  function mark(p) {
    const i = pages.indexOf(p);
    p.ranges = ranges(p.el, find.value);
    CSS.highlights.set('find', new Highlight(...pages.flatMap((x) => (x.job ? x.ranges ?? [] : []))));
    const cur = hits[hit]; if (cur?.i === i) { const r = p.ranges[cur.n]; if (r) { CSS.highlights.set('found', new Highlight(r)); const b = r.getBoundingClientRect(), a = scroll.getBoundingClientRect(); if (b.top < a.top + 40 || b.bottom > a.bottom - 40) scroll.scrollTop += b.top - a.top - a.height / 3; } }
  }
  async function search() {
    const q = small(find.value.trim());
    hits = []; hit = -1; CSS.highlights.clear();
    if (q) for (const [i, p] of pages.entries()) { texts[i] ??= small((await p.page.getTextContent()).items.map((x) => x.str ?? '').join('')); let n = 0; for (let a = texts[i].indexOf(q); a >= 0; a = texts[i].indexOf(q, a + q.length)) hits.push({ i, n: n++ }); }
    if (q !== small(find.value.trim())) return;
    if (hits.length) step(1); else { found.textContent = q ? 'Not found' : ''; pages.forEach((p) => p.job && mark(p)); }
  }
  function step(d) { if (!hits.length) return; hit = (hit + d + hits.length) % hits.length; found.textContent = `${hit + 1} of ${hits.length}`; const { i } = hits[hit]; if (Math.abs(here() - i) > 0) go(i); if (pages[i].job) mark(pages[i]); }
  const here = () => Math.max(0, pages.findLastIndex((p) => p.el.offsetTop <= scroll.scrollTop + scroll.clientHeight / 3));
  scroll.onscroll = () => { at.value = here() + 1; };
  scroll.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); size(e.deltaY < 0 ? 1.15 : 1 / 1.15); } }, { passive: false });
  const size = (f) => { zoom = f ? clamp(zoom * f, 0.2, 6) : 1; layout(); };
  let wait = 0;
  find.oninput = () => { clearTimeout(wait); wait = setTimeout(search, 250); };
  find.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); } };
  let wide = 0;
  const seen = new ResizeObserver(() => { if (doc && scroll.clientWidth !== wide) { wide = scroll.clientWidth; requestAnimationFrame(layout); } });
  opener(root, files, 'Drop a PDF to read', async (d) => {
    doc = d; js = await import('pdfjs-dist');
    pages = await Promise.all(Array.from({ length: d.numPages }, async (_, i) => ({ page: await d.getPage(i + 1), el: h('div', { class: 'leaf', 'data-i': i }) })));
    scroll.append(...pages.map((p) => p.el)); at.max = d.numPages; of.textContent = `of ${d.numPages}`;
    root.append(h('div', { class: 'studio' }, h('div', { class: 'bar' }, btn('↑', () => go(here() - 1), { ...S, 'aria-label': 'Page before' }), at, of, btn('↓', () => go(here() + 1), { ...S, 'aria-label': 'Next page' }), h('span', { class: 'sep' }), btn('−', () => size(1 / 1.25), { ...S, 'aria-label': 'Zoom out' }), btn('Fit', () => size(0), S), btn('+', () => size(1.25), { ...S, 'aria-label': 'Zoom in' }), btn('Turn', () => { turn = (turn + 90) % 360; layout(); }, S), h('span', { class: 'sep' }), find, btn('Next', () => step(1), S), found), scroll));
    seen.observe(scroll);
  });
  return () => { watch?.disconnect(); seen.disconnect(); CSS.highlights.clear(); doc?.loadingTask.destroy(); };
}

export function presentation(root, { files = [] }) {
  let doc, i = 0, hide = 0;
  const cache = new Map(), stage = h('div', { class: 'show', tabIndex: 0, 'aria-label': 'Slide. Use the arrow keys.' }), no = h('span', { class: 'show-no' });
  const slide = (n) => { if (!cache.has(n)) cache.set(n, (async () => { const p = await doc.getPage(n + 1), v = p.getViewport({ scale: 1 }), c = await renderPage(p, Math.min(screen.width / v.width, screen.height / v.height) * devicePixelRatio); return c; })()); return cache.get(n); };
  async function show(n) {
    i = clamp(n, 0, doc.numPages - 1);
    const mine = i, c = await slide(i);
    if (mine !== i) return;
    stage.classList.remove('dark'); stage.replaceChildren(c, no); no.textContent = `${i + 1} / ${doc.numPages}`;
    if (i + 1 < doc.numPages) slide(i + 1).catch(stopped);
    for (const k of cache.keys()) if (Math.abs(k - i) > 2) cache.delete(k);
  }
  stage.onclick = () => show(i + 1);
  stage.oncontextmenu = (e) => { e.preventDefault(); show(i - 1); };
  stage.onpointermove = () => { stage.style.cursor = ''; clearTimeout(hide); hide = setTimeout(() => { stage.style.cursor = 'none'; }, 1800); };
  stage.onkeydown = (e) => {
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, PageDown: i + 1, ' ': i + 1, Enter: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, PageUp: i - 1, Backspace: i - 1, Home: 0, End: doc.numPages - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); show(to); } else if (e.key.toLowerCase() === 'b') stage.classList.toggle('dark'); else if (e.key.toLowerCase() === 'f') full();
  };
  const full = async () => { if (document.fullscreenElement) await document.exitFullscreen(); else await stage.requestFullscreen(); stage.focus(); };
  opener(root, files, 'Drop a PDF to present', async (d) => {
    doc = d;
    root.append(h('div', { class: 'studio' }, h('div', { class: 'bar' }, btn('Full screen', full, { class: 'btn main small' }), btn('Back', () => show(i - 1), { class: 'btn small' }), btn('Next', () => show(i + 1), { class: 'btn small' }), h('small', { class: 'muted' }, 'Arrow keys or a click change the page. B makes the screen black. Esc ends the show.')), stage));
    await show(0); stage.focus({ preventScroll: true });
  });
  return () => { clearTimeout(hide); doc?.loadingTask.destroy(); };
}
