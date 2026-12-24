// PDF tools. Imported by app.js. The PDF code itself (../pdf.js) loads when a tool runs, so the app starts fast.
import { area, check, code, color, group, html, IMG, many, note, numb, one, pages, parts, pass, PDF, pick, rects, rows, slide, stage, text } from '../registry.js';
import { PAPER, base, bytesOf, canvas, clamp, clean, contain, editPdf, encode, esc, ext, fail, file, h, htmlToPdf, loadImage, markdown, newPdf, num, openPdf, pageList, pct, range, renderPage, savePdf, size, sum } from '../lib.js';
import { stripMeta } from '../meta.js';
import { chart, diffView } from '../views.js';
import { presentation, viewer } from '../studios/pdfview.js';
import { organizer } from '../studios/pdfpages.js';
import { pdfEditor } from '../studios/pdfedit.js';
import { bookMaker, BOOKS } from '../studios/book.js';

const { tool, screen } = group('pdf');
const lib = () => import('../pdf.js');
const F = (label = 'Drop a PDF') => one(label, PDF);
const S = { slow: true };
const T = (id, name, desc, fields, run, tags, o) => tool(id, name, desc, { file: F(), ...fields }, run, { tags, ...o });
// A tool that changes one PDF. edit(doc, v, P, ctx) may return a line of text to show below the file.
const E = (id, name, desc, tail, fields, edit, tags, o) => T(id, name, desc, fields, async (v, ctx) => {
  const P = await lib(), doc = await editPdf(v.file), said = await edit(doc, v, P, ctx);
  return parts(await P.finish(doc, `${base(v.file.name)}-${tail}.pdf`), said);
}, tags, o);
const some = (spec, doc, what) => { if (!spec.trim()) fail(`Choose the pages to ${what}.`); return [...new Set(pageList(spec, doc.getPageCount()))]; };
const n2 = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
const PAPERS = Object.keys(PAPER), paperOf = (name, land) => { const [w, ht] = PAPER[name]; return land ? [ht, w] : [w, ht]; };
const mm = (x) => (x * 72) / 25.4;
const FACES = [['sans', 'Helvetica'], ['serif', 'Times'], ['mono', 'Courier']];
const SPOTS = [['bc', 'Bottom middle'], ['br', 'Bottom right'], ['bl', 'Bottom left'], ['tc', 'Top middle'], ['tr', 'Top right'], ['tl', 'Top left']];

/* ---------- own screens ---------- */
const X = (id, name, desc, mount, tags, accept = PDF) => screen(id, name, desc, mount, { accept, tags });
X('pdf-editor', 'PDF Editor', 'Write, draw, highlight, sign, fill in forms and black out', pdfEditor('text'), 'edit change annotate fill');
X('book-maker', 'Book Maker', 'Print a PDF, an AO3 story or an EPUB as a booklet or a thick book, to fold and bind', bookMaker, 'imposition signature bookbinding fold staple sew glue print html fanfiction archive ebook', BOOKS);
X('pdf-studio', 'PDF Studio', 'The editor and the page organizer in one place', pdfEditor('all'), 'edit merge everything');
X('pdf-annotate', 'Annotate PDF', 'Highlights, drawings, arrows and comments', pdfEditor('highlight'), 'comment note mark');
X('pdf-sign', 'Sign PDF', 'Draw, type or load a signature and place it', pdfEditor('sign'), 'signature initials');
X('pdf-redact', 'Redact PDF', 'Black out private parts. What was below is really gone', pdfEditor('redact'), 'censor hide black out');
X('pdf-organizer', 'PDF Organizer', 'Move, turn, copy, delete and add pages', organizer, 'arrange pages');
X('pdf-reorder', 'Reorder Pages', 'Drag pages into a new order', organizer, 'move sort arrange');
X('pdf-viewer', 'PDF Viewer', 'Read a PDF, with search and text selection', viewer, 'read open reader');
X('pdf-presentation', 'PDF Presentation', 'Show a PDF full screen, one page at a time', presentation, 'slides show');

/* ---------- putting together and taking apart ---------- */
tool('pdf-merge', 'Merge PDFs', 'Several PDFs one after the other', { files: many('Drop PDFs, in the order you want', PDF, { min: 2, order: true }), even: check('Start every file on a right-hand page', false, { hint: 'Adds an empty page after files with an odd number of pages' }) }, async (v, ctx) => {
  const P = await lib(), out = await newPdf();
  for (const [i, f] of v.files.entries()) {
    ctx.progress(i / v.files.length, f.name); if (ctx.signal.aborted) return '';
    const src = await editPdf(f);
    (await P.bring(out, src, src.getPageIndices())).forEach((p) => out.addPage(p));
    if (v.even && out.getPageCount() % 2 && i < v.files.length - 1) { const s = P.visual(out.getPage(out.getPageCount() - 1)); out.addPage([s.w, s.h]); }
  }
  const f = await P.finish(out, `${base(v.files[0].name)}-merged.pdf`);
  return parts(f, 'Filled form fields stay visible but can no longer be changed. Bookmarks of the single files are not kept.');
}, { tags: 'combine join', go: 'Merge' });
T('pdf-split', 'Split PDF', 'One PDF into several', { how: pick('Cut', [['every', 'After every few pages'], ['parts', 'Into parts that I choose'], ['half', 'In the middle']]), n: numb('Pages in each part', 1, { min: 1, step: 1, when: (v) => v.how === 'every' }), spec: area('Parts, one per line', '1-3\n4-5', { rows: 3, when: (v) => v.how === 'parts', hint: 'Every line becomes a file. For example 1-3 or 1, 4, 7-9' }) }, async (v, ctx) => {
  const P = await lib(), src = await editPdf(v.file), n = src.getPageCount();
  const lists = v.how === 'half' ? (n < 2 ? fail('This PDF has only one page.') : [range(Math.ceil(n / 2)), range(Math.floor(n / 2), (i) => i + Math.ceil(n / 2))]) : v.how === 'every' ? range(Math.ceil(n / v.n), (i) => range(Math.min(v.n, n - i * v.n), (k) => i * v.n + k)) : v.spec.split('\n').filter((l) => l.trim()).map((l) => pageList(l, n));
  if (!lists.length) fail('Write at least one part, for example 1-3.');
  const out = [], pad = String(n).length;
  for (const [i, l] of lists.entries()) { ctx.progress(i / lists.length, `Part ${i + 1} of ${lists.length}`); if (ctx.signal.aborted) return out; const f = await P.finish(await P.part(src, l), `${base(v.file.name)}-${l.length === 1 ? `page-${String(l[0] + 1).padStart(pad, '0')}` : `pages-${l[0] + 1}-${l.at(-1) + 1}`}.pdf`); out.push(f); }
  return parts(...out, P.painted(src));
}, 'separate cut', { go: 'Split' });
T('pdf-extract', 'Extract Pages', 'Take some pages out into a new PDF', { pages: pages('Pages to take', { ph: 'For example 1, 3-5' }), each: check('One file for every page') }, async (v, ctx) => { const P = await lib(), src = await editPdf(v.file), l = v.pages.trim() ? pageList(v.pages, src.getPageCount()) : fail('Choose the pages to take.'); if (!v.each) { const f = await P.finish(await P.part(src, l), `${base(v.file.name)}-extract.pdf`); return parts(f, P.painted(src)); } const out = []; for (const [i, p] of l.entries()) { ctx.progress(i / l.length); if (ctx.signal.aborted) break; out.push(await P.finish(await P.part(src, [p]), `${base(v.file.name)}-page-${p + 1}.pdf`)); } return parts(...out, P.painted(src)); }, 'save pages', { go: 'Extract' });
T('pdf-extract-odd-even', 'Extract Odd or Even Pages', 'Every second page as its own PDF', { which: pick('Pages', [['odd', 'Odd: 1, 3, 5 …'], ['even', 'Even: 2, 4, 6 …'], ['both', 'Both, as two files']]) }, async (v) => { const P = await lib(), src = await editPdf(v.file), n = src.getPageCount(), make = async (k) => { const l = range(n).filter((i) => i % 2 === (k === 'odd' ? 0 : 1)); if (!l.length) fail('This PDF has only one page.'); const f = await P.finish(await P.part(src, l), `${base(v.file.name)}-${k}.pdf`); return f; }; const out = []; for (const k of v.which === 'both' ? ['odd', 'even'] : [v.which]) out.push(await make(k)); return parts(...out, P.painted(src)); }, 'double sided');
const rest = (doc, drop, P) => { const keep = doc.getPageIndices().filter((i) => !drop.has(i)); if (!keep.length) fail('At least one page has to stay.'); P.arrange(doc, keep); return `${n2(drop.size, 'page')} deleted.${P.get(P.get(doc.catalog, 'Names'), 'EmbeddedFiles') ? ' The files attached to this PDF are still in it.' : ''}`; };
E('pdf-delete-pages', 'Delete Pages', 'Remove the pages you pick', 'shorter', { pages: pages('Pages to delete', { ph: 'For example 2, 5-7' }) }, (doc, v, P) => rest(doc, new Set(some(v.pages, doc, 'delete')), P), 'remove', { go: 'Delete' });
E('pdf-delete-blank', 'Remove Pages by Range', 'Remove a run of pages, or all empty ones', 'shorter', { how: pick('Remove', [['range', 'From one page to another'], ['blank', 'Empty pages']]), a: numb('From page', 2, { min: 1, step: 1, when: (v) => v.how === 'range' }), b: numb('To page', 3, { min: 1, step: 1, when: (v) => v.how === 'range' }) }, async (doc, v, P, ctx) => {
  if (v.how === 'range') return rest(doc, new Set(pageList(`${Math.min(v.a, v.b)}-${Math.max(v.a, v.b)}`, doc.getPageCount())), P);
  const drop = new Set();
  // A page is empty when almost nothing on it differs from its paper colour. Specks from a scanner are allowed.
  for await (const p of P.pictures(v.file, { dpi: 36 }, ctx)) { const d = p.canvas.getContext('2d').getImageData(0, 0, p.canvas.width, p.canvas.height).data; let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 660) ink++; if (ink / (d.length / 4) < 0.0004) drop.add(p.i); }
  return drop.size ? rest(doc, drop, P) : 'There are no empty pages, so nothing was removed.';
}, 'blank empty delete', { go: 'Remove' });
E('pdf-duplicate', 'Duplicate Pages', 'Repeat pages inside a PDF', 'copies', { pages: pages('Pages to repeat', { ph: 'For example 1' }), n: numb('Extra copies', 1, { min: 1, max: 200, step: 1 }), at: pick('Put the copies', [['next', 'Right after the page'], ['end', 'At the end']]) }, (doc, v, P) => { const l = some(v.pages, doc, 'repeat'), all = doc.getPageIndices(); P.arrange(doc, v.at === 'end' ? [...all, ...range(v.n).flatMap(() => l)] : all.flatMap((i) => (l.includes(i) ? Array(v.n + 1).fill(i) : [i]))); }, 'copy repeat');
E('pdf-reverse', 'Reverse Pages', 'Last page first', 'reversed', {}, (doc, v, P) => { P.arrange(doc, doc.getPageIndices().reverse()); }, 'order backwards');
E('pdf-rotate', 'Rotate Pages', 'Turn all pages or just some', 'rotated', { dir: pick('Turn', [['90', 'Right by 90°'], ['270', 'Left by 90°'], ['180', 'Upside down']]), pages: pages('Pages') }, (doc, v, P) => { for (const i of new Set(pageList(v.pages, doc.getPageCount()))) { const p = doc.getPage(i); p.setRotation(P.degrees((P.turnOf(p) + +v.dir) % 360)); } }, 'turn orientation');
tool('pdf-interleave', 'Interleave PDFs', 'Mix two PDFs page by page, for example fronts and backs from a scanner', { a: F('First PDF (pages 1, 3, 5 …)'), b: F('Second PDF (pages 2, 4, 6 …)'), rev: check('The second file is in reverse order', false, { hint: 'As it is when you turned the whole stack over to scan the backs' }) }, async (v) => { const P = await lib(), out = await newPdf(), [A, B] = [await editPdf(v.a), await editPdf(v.b)]; const x = await P.bring(out, A, A.getPageIndices()), y = await P.bring(out, B, v.rev ? B.getPageIndices().reverse() : B.getPageIndices()); range(Math.max(x.length, y.length), (i) => { if (x[i]) out.addPage(x[i]); if (y[i]) out.addPage(y[i]); }); const f = await P.finish(out, `${base(v.a.name)}-mixed.pdf`); return parts(f, x.length !== y.length && `One file has ${x.length} pages and the other ${y.length}. The extra pages are at the end.`, P.painted(A, B)); }, { tags: 'mix alternate scan duplex' });

/* ---------- several pages on a sheet ---------- */
const SHEET = { paper: pick('Paper', PAPERS), line: check('A thin line around each page') };
const frameOf = (page, x, y, w, ht, P) => page.drawRectangle({ x, y, width: w, height: ht, borderColor: P.ink('#888888'), borderWidth: 0.5 });
T('pdf-n-up', 'N-up PDF', 'Two, four or more pages on one sheet', { n: pick('Pages on a sheet', ['2', '4', '6', '8', '9', '16'], '4'), ...SHEET, order: pick('Order', [['row', 'Across, then down'], ['col', 'Down, then across']]), m: numb('Margin (mm)', 8, { min: 0, max: 60 }), gap: numb('Gap (mm)', 4, { min: 0, max: 40 }) }, async (v) => {
  const P = await lib(), out = await newPdf(), all = await P.pieces(out, await editPdf(v.file)), n = +v.n, [a, b] = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3], 16: [4, 4] }[n], m = mm(v.m), gap = mm(v.gap);
  // Of the two ways to lay the grid and the two ways to turn the sheet, take the one with the biggest pages.
  const best = [[a, b, false], [b, a, false], [a, b, true], [b, a, true]].map(([c, r, land]) => { const [W, H] = paperOf(v.paper, land), w = (W - 2 * m - (c - 1) * gap) / c, ht = (H - 2 * m - (r - 1) * gap) / r; return { c, r, W, H, w, ht, k: Math.min(w / all[0].w, ht / all[0].h) }; }).sort((x, y) => y.k - x.k)[0];
  if (!(best.k > 0)) fail('The margins are too big for this paper.');
  for (let s = 0; s < all.length; s += n) { const page = out.addPage([best.W, best.H]); all.slice(s, s + n).forEach((p, i) => { const c = v.order === 'row' ? i % best.c : Math.floor(i / best.r), r = v.order === 'row' ? Math.floor(i / best.c) : i % best.r, k = Math.min(best.w / p.w, best.ht / p.h), x = m + c * (best.w + gap) + (best.w - p.w * k) / 2, y = best.H - m - r * (best.ht + gap) - best.ht + (best.ht - p.h * k) / 2; p.draw(page, x, y, k); if (v.line) frameOf(page, x, y, p.w * k, p.h * k, P); }); }
  const f = await P.finish(out, `${base(v.file.name)}-${n}-up.pdf`); f.info = `${n2(all.length, 'page')} on ${n2(out.getPageCount(), 'sheet')}`; return f;
}, 'multiple per sheet handout save paper');
T('pdf-booklet', 'PDF Booklet', 'Pages in the order for folding and stapling', { ...SHEET, rtl: check('Reads from right to left, like manga'), m: numb('Margin (mm)', 6, { min: 0, max: 40 }), gutter: numb('Extra space at the fold (mm)', 4, { min: 0, max: 40 }) }, async (v) => {
  const P = await lib(), out = await newPdf(), all = await P.pieces(out, await editPdf(v.file)), n = Math.ceil(all.length / 4) * 4, [W, H] = paperOf(v.paper, true), m = mm(v.m), g = mm(v.gutter) / 2, w = W / 2 - m - g, ht = H - 2 * m;
  if (w < 10 || ht < 10) fail('The margins are too big for this paper.');
  const put = (page, i, right) => { const p = all[i]; if (!p) return; const k = Math.min(w / p.w, ht / p.h), x = (right ? W / 2 + g : m) + (w - p.w * k) / 2, y = m + (ht - p.h * k) / 2; p.draw(page, x, y, k); if (v.line) frameOf(page, x, y, p.w * k, p.h * k, P); };
  range(n / 4, (s) => { for (const pair of [[n - 1 - 2 * s, 2 * s], [2 * s + 1, n - 2 - 2 * s]]) { const page = out.addPage([W, H]), [l, r] = v.rtl ? [...pair].reverse() : pair; put(page, l, false); put(page, r, true); } });
  const f = await P.finish(out, `${base(v.file.name)}-booklet.pdf`); f.info = `${n2(n / 4, 'sheet')} of paper`;
  return parts(f, 'Print on both sides and choose "flip on short edge". Then fold the whole stack in the middle.', n !== all.length && `${n2(n - all.length, 'empty page')} added at the end, because a booklet needs a multiple of 4.`);
}, 'fold print brochure');

/* ---------- page size ---------- */
E('pdf-resize', 'Resize Pages', 'Fit every page to one paper size', 'resized', { paper: pick('Paper', [...PAPERS, ['own', 'My own size']]), w: numb('Width (mm)', 210, { min: 10, max: 5000, when: (v) => v.paper === 'own' }), h: numb('Height (mm)', 297, { min: 10, max: 5000, when: (v) => v.paper === 'own' }), turn: check('Turn the paper for wide pages', true), m: numb('Margin (mm)', 0, { min: 0, max: 100 }), up: check('Also enlarge small pages', true), pages: pages('Pages') }, (doc, v, P) => {
  for (const i of new Set(pageList(v.pages, doc.getPageCount()))) {
    const p = doc.getPage(i), s = P.visual(p), b = P.box(p); let [W, H] = v.paper === 'own' ? [mm(v.w), mm(v.h)] : PAPER[v.paper];
    if (v.turn && s.w > s.h !== W > H) [W, H] = [H, W];
    if (P.turnOf(p) % 180) [W, H] = [H, W];
    const m = mm(v.m), k = Math.min((W - 2 * m) / b.w, (H - 2 * m) / b.h, v.up ? Infinity : 1);
    if (!(k > 0)) fail('The margin is too big for this paper.');
    P.refit(p, W, H, k, (W - b.w * k) / 2, (H - b.h * k) / 2);
  }
}, 'paper a4 letter scale');
E('pdf-margins', 'PDF Margins', 'Add white space around the pages, or cut some off', 'margins', { t: numb('Top (mm)', 10, { min: -500, max: 500 }), r: numb('Right (mm)', 10, { min: -500, max: 500 }), b: numb('Bottom (mm)', 10, { min: -500, max: 500 }), l: numb('Left (mm)', 10, { min: -500, max: 500 }), keep: check('Keep the paper size and shrink the page instead'), pages: pages('Pages') }, (doc, v, P) => {
  for (const i of new Set(pageList(v.pages, doc.getPageCount()))) {
    const p = doc.getPage(i), b = P.box(p), q = P.turnOf(p) / 90, seen = [v.t, v.r, v.b, v.l].map(mm), [t, r, bo, l] = range(4, (k) => seen[(k + q) % 4]), W = b.w + l + r, H = b.h + t + bo; // sides of the unrotated page
    if (W < 10 || H < 10) fail('These margins would leave nothing of the page.');
    if (v.keep) { const k = Math.min((b.w - l - r) / b.w, (b.h - t - bo) / b.h); if (!(k > 0)) fail('These margins would leave nothing of the page.'); P.refit(p, b.w, b.h, k, l + (b.w - l - r - b.w * k) / 2, bo + (b.h - t - bo - b.h * k) / 2); } else P.refit(p, W, H, 1, l, bo);
  }
  return [v.t, v.r, v.b, v.l].some((x) => x < 0) && 'What lies outside is hidden, not deleted. Use Redact PDF for private content.';
}, 'space border padding');
const firstPage = async (v, i = 0) => { const d = await openPdf(v.file); try { const p = await d.getPage(clamp(Math.round(i), 0, d.numPages - 1) + 1), s = p.getViewport({ scale: 1 }); return await renderPage(p, Math.min(1.6, 1600 / Math.max(s.width, s.height))); } finally { d.loadingTask.destroy(); } };
const keyOf = (v) => v.file && `${v.file.name}/${v.file.size}/${v.file.lastModified}/${v.p ?? ''}`;
E('pdf-crop', 'Crop PDF', 'Cut the pages to a smaller area', 'cropped', { p: numb('Show page', 1, { min: 1, step: 1 }), box: rects('Area to keep', (v) => firstPage(v, v.p - 1), { key: keyOf }), pages: pages('Crop these pages') }, (doc, v, P) => {
  const [a] = v.box; if (!a) fail('Draw the area to keep first.');
  for (const i of new Set(pageList(v.pages, doc.getPageCount()))) { const p = doc.getPage(i), s = P.visual(p), [x1, y1] = s.at(a.x * s.w, (1 - a.y - a.h) * s.h), [x2, y2] = s.at((a.x + a.w) * s.w, (1 - a.y) * s.h), b = [Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)]; p.setMediaBox(...b); p.setCropBox(...b); for (const k of ['BleedBox', 'TrimBox', 'ArtBox']) p.node.delete(P.PDFName.of(k)); }
  return 'What lies outside is hidden, not deleted. Use Redact PDF for private content.';
}, 'trim cut');

/* ---------- things on every page ---------- */
const LOOK = { size: numb('Letter size', 10, { min: 4, max: 200 }), face: pick('Font', FACES), bold: check('Bold'), col: color('Colour', '#333333'), m: numb('Distance from the edge (mm)', 10, { min: 0, max: 100 }) };
const today = () => new Date();
const dateIn = (d, f) => ({ iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, dmy: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`, mdy: `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`, long: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), us: d.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }) })[f];
const DATES = [['iso', '2026-03-09'], ['long', '9 March 2026'], ['us', 'March 9, 2026'], ['dmy', '09/03/2026'], ['mdy', '03/09/2026']];
// say(i) gives [[spot, text], …] for page i. Spots: t or b for top and bottom, then l, c or r.
async function stamp(doc, P, v, list, say) {
  const write = P.writer(doc), m = mm(v.m), st = { size: v.size, face: v.face, bold: v.bold, color: v.col };
  for (const i of list) { const page = doc.getPage(i), lines = await Promise.all(say(i).filter(([, t]) => t.trim()).map(async ([at, t]) => [at, await write(t, st)])); await P.on(page, (s) => { for (const [at, l] of lines) l.draw(page, at[1] === 'l' ? m : at[1] === 'r' ? s.w - m - l.width : (s.w - l.width) / 2, at[0] === 't' ? s.h - m - v.size * 0.75 : m); }); }
}
E('pdf-page-numbers', 'Page Numbers', 'Number the pages in any style', 'numbered', { style: pick('Style', [['{page}', '1'], ['{page} / {pages}', '1 / 9'], ['Page {page}', 'Page 1'], ['Page {page} of {pages}', 'Page 1 of 9'], ['- {page} -', '- 1 -'], ['roman', 'i, ii, iii'], ['own', 'My own']]), own: text('My own text', 'Chapter 1, page {page}', { when: (v) => v.style === 'own', hint: '{page} is the number, {pages} the total' }), at: pick('Place', SPOTS), first: numb('First number', 1, { step: 1 }), pages: pages('Pages', { hint: 'For example 2- to leave out the cover' }), ...LOOK }, async (doc, v, P) => {
  const list = [...new Set(pageList(v.pages, doc.getPageCount()))].sort((a, b) => a - b), roman = v.style === 'roman' && (await import('./utilities.js')).roman, last = v.first + list.length - 1;
  await stamp(doc, P, v, list, (i) => { const n = v.first + list.indexOf(i); return [[v.at, roman ? (n > 0 ? String(roman(n)).toLowerCase() : String(n)) : (v.style === 'own' ? v.own : v.style).replaceAll('{page}', n).replaceAll('{pages}', last)]]; });
}, 'paginate footer');
E('pdf-header-footer', 'Header and Footer', 'Text at the top and bottom of every page', 'header', { tl: text('Top left', '', { def: '{file}' }), tc: text('Top middle', ''), tr: text('Top right', '', { def: '{date}' }), bl: text('Bottom left', ''), bc: text('Bottom middle', '', { def: 'Page {page} of {pages}' }), br: text('Bottom right', '', { hint: 'You can use {page}, {pages}, {date}, {time} and {file}' }), date: pick('Date as', DATES), pages: pages('Pages'), ...LOOK }, async (doc, v, P) => {
  const n = doc.getPageCount(), d = today(), fill = (s, i) => s.replaceAll('{page}', i + 1).replaceAll('{pages}', n).replaceAll('{date}', dateIn(d, v.date)).replaceAll('{time}', d.toTimeString().slice(0, 5)).replaceAll('{file}', base(v.file.name)), spots = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'];
  if (!spots.some((k) => v[k].trim())) fail('Write a text for at least one place.');
  await stamp(doc, P, v, new Set(pageList(v.pages, n)), (i) => spots.map((k) => [k, fill(v[k], i)]));
}, 'letterhead title');
E('pdf-add-date', 'Add a Date', 'Put today or another date on the pages', 'dated', { own: text('Another date (optional)', '', { hint: 'Leave empty for today' }), pre: text('Words before it', ''), date: pick('Write it as', DATES), at: pick('Place', SPOTS, 'tr'), pages: pages('Pages', { def: '1' }), ...LOOK }, async (doc, v, P) => { const d = v.own.trim() ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v.own.trim()) ? `${v.own.trim()}T12:00` : v.own) : today(), t = `${v.pre ? `${v.pre} ` : ''}${isNaN(d) ? v.own : dateIn(d, v.date)}`; await stamp(doc, P, v, new Set(pageList(v.pages, doc.getPageCount())), () => [[v.at, t]]); }, 'stamp today');
tool('pdf-bates', 'Bates Numbering', 'Running numbers across one or many PDFs', { files: many('Drop PDFs, in the order to number', PDF, { order: true }), pre: text('Before the number', '', { def: 'CASE-' }), n: numb('First number', 1, { min: 0, step: 1 }), d: numb('Digits', 6, { min: 1, max: 15, step: 1 }), post: text('After the number', ''), at: pick('Place', SPOTS, 'br'), ...LOOK }, async (v, ctx) => {
  const P = await lib(), out = [], label = (n) => `${v.pre}${String(n).padStart(v.d, '0')}${v.post}`; let n = v.n;
  for (const [i, f] of v.files.entries()) { ctx.progress(i / v.files.length, f.name); if (ctx.signal.aborted) return out; const doc = await editPdf(f), from = n; await stamp(doc, P, v, doc.getPageIndices(), (k) => [[v.at, label(from + k)]]); n += doc.getPageCount(); const r = await P.finish(doc, `${base(f.name)}-bates.pdf`); r.info = `${label(from)} to ${label(n - 1)}`; out.push(r); }
  return out;
}, { tags: 'legal stamp number' });
E('pdf-watermark', 'Watermark PDF', 'Text or a picture across the pages', 'watermark', { kind: pick('Use', [['text', 'Text'], ['pic', 'A picture']]), t: text('Text', 'DRAFT', { when: (v) => v.kind === 'text' }), pic: one('Picture', IMG, { when: (v) => v.kind === 'pic' }), at: pick('Place', [['c', 'Middle'], ['tile', 'All over'], ...SPOTS]), w: slide('Width (% of the page)', 60, 5, 150), a: slide('Turn (°)', 45, -90, 90), o: slide('Strength (%)', 20, 3, 100), col: color('Colour', '#808080', { when: (v) => v.kind === 'text' }), bold: check('Bold', true, { when: (v) => v.kind === 'text' }), under: check('Behind the page content', false, { hint: 'Scanned pages hide it, because the scan covers the whole page' }), pages: pages('Pages') }, async (doc, v, P) => {
  if (v.kind === 'text' && !v.t.trim()) fail('Write the text first.');
  const write = P.writer(doc), unit = v.kind === 'text' && await write(v.t, { size: 100, bold: v.bold, color: v.col }), pic = v.kind === 'pic' && await P.picture(doc, await loadImage(v.pic)), rad = (v.a * Math.PI) / 180, [cos, sin] = [Math.cos(rad), Math.sin(rad)], made = new Map();
  for (const i of new Set(pageList(v.pages, doc.getPageCount()))) {
    const page = doc.getPage(i), s = P.visual(page), w = (Math.min(s.w, s.h) * v.w * (v.at === 'tile' ? 0.5 : 1)) / 100, size1 = unit && (100 * w) / unit.width, ht = unit ? size1 * 0.72 : (w * pic.height) / pic.width, key = size1 && Math.round(size1 * 10) / 10;
    if (unit && !made.has(key)) made.set(key, await write(v.t, { size: key, bold: v.bold, color: v.col }));
    const bw = Math.abs(w * cos) + Math.abs(ht * sin), bh = Math.abs(w * sin) + Math.abs(ht * cos), m = mm(10), spots = v.at === 'tile' ? range(Math.ceil(s.h / (bh * 1.25)) + 1).flatMap((r) => range(Math.ceil(s.w / (bw * 1.2)) + 1, (c) => [(c + (r % 2 ? 0.5 : 0)) * bw * 1.2, (r + 0.4) * bh * 1.25])) : [[v.at === 'c' || v.at[1] === 'c' ? s.w / 2 : v.at[1] === 'l' ? m + bw / 2 : s.w - m - bw / 2, v.at === 'c' ? s.h / 2 : v.at[0] === 'b' ? m + bh / 2 : s.h - m - bh / 2]];
    await P.on(page, () => { for (const [cx, cy] of spots) { const x = cx - (w / 2) * cos + (ht / 2) * sin, y = cy - (w / 2) * sin - (ht / 2) * cos; if (unit) made.get(key).draw(page, x, y, { opacity: v.o / 100, angle: v.a }); else page.drawImage(pic, { x, y, width: w, height: ht, opacity: v.o / 100, rotate: P.degrees(v.a) }); } }, v.under);
  }
}, 'stamp confidential draft logo');
T('pdf-watermark-remover', 'Remove Watermark', 'Take out see-through or light grey marks', { how: pick('How', [['clean', 'Take the mark out of the file (text stays text)'], ['light', 'Turn light colours white (pages become pictures)']]), k: slide('How much to clear', 35, 5, 80, 1, { when: (v) => v.how === 'light' }), dpi: pick('Sharpness', [['150', 'Normal'], ['200', 'Good'], ['300', 'Best']], '200', { when: (v) => v.how === 'light' }) }, async (v, ctx) => {
  const P = await lib(), name = `${base(v.file.name)}-clean.pdf`;
  if (v.how === 'clean') { const doc = await editPdf(v.file), n = P.dropMarks(doc); if (!n) return note('No separate watermark was found in this file. It may be part of a scan. Try "Turn light colours white".'); const f = await P.finish(doc, name); return parts(f, `${n2(n, 'mark')} taken out.`); }
  const out = await newPdf(), cut = 255 - (v.k / 100) * 200;
  for await (const p of P.pictures(v.file, { dpi: +v.dpi }, ctx)) {
    const g = p.canvas.getContext('2d'), im = g.getImageData(0, 0, p.canvas.width, p.canvas.height), d = im.data;
    // Light pixels go white, the ones just darker are stretched so that letters keep smooth edges.
    for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (l > cut) d[i] = d[i + 1] = d[i + 2] = 255; else if (l > cut - 50) { const t = (l - cut + 50) / 50; for (let c = 0; c < 3; c++) d[i + c] += (255 - d[i + c]) * t * t; } }
    g.putImageData(im, 0, 0); await P.picturePage(out, p.canvas, p.w, p.h);
  }
  return parts(await savePdf(out, name), 'The pages are pictures now, so their text can no longer be selected.');
}, 'erase stamp');

/* ---------- smaller, flatter, private ---------- */
T('pdf-compress', 'Compress PDF', 'Make the file smaller', { how: pick('How', [['pics', 'Shrink the pictures (text stays sharp)'], ['flat', 'Turn pages into pictures (smallest for scans)']]), level: pick('Strength', [['light', 'Light'], ['mid', 'Medium'], ['strong', 'Strong']], 'mid'), gray: check('Black and white', false, { when: (v) => v.how === 'flat' }) }, async (v, ctx) => {
  const P = await lib(), { max, quality, dpi } = { light: { max: 2400, quality: 0.82, dpi: 200 }, mid: { max: 1600, quality: 0.7, dpi: 144 }, strong: { max: 1000, quality: 0.5, dpi: 100 } }[v.level], name = `${base(v.file.name)}-small.pdf`; let f, said;
  if (v.how === 'pics') { const doc = await editPdf(v.file), n = await P.squeeze(doc, { max, quality }, ctx); f = await P.finish(doc, name); said = `${n2(n, 'picture')} made smaller.`; } else { const out = await newPdf(); for await (const p of P.pictures(v.file, { dpi }, ctx)) { if (v.gray) { const g = p.canvas.getContext('2d'); g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, p.canvas.width, p.canvas.height); } await P.picturePage(out, p.canvas, p.w, p.h, undefined, quality); } f = await savePdf(out, name); said = 'The pages are pictures now, so their text can no longer be selected.'; }
  const less = 1 - f.size / v.file.size;
  if (less < 0.01) return note(`This file is already small. The new one would be ${size(f.size)} instead of ${size(v.file.size)}, so there is nothing to save.${v.how === 'pics' ? ' For scans, try "Turn pages into pictures".' : ''}`);
  f.info = `${pct(less * 100, 0)} smaller, was ${size(v.file.size)}`;
  return parts(f, said);
}, 'shrink reduce size', { go: 'Compress' });
E('pdf-flatten', 'Flatten PDF', 'Form fields and notes become part of the page', 'flat', { forms: check('Form fields', true), notes: check('Notes, highlights and drawings', true) }, async (doc, v, P) => { if (!v.forms && !v.notes) fail('Choose what to flatten.'); const n = await P.flatten(doc, v); return n ? `${n2(n, 'item')} flattened.` : 'There was nothing to flatten in this file.'; }, 'form annotations');
E('pdf-remove-metadata', 'Remove PDF Metadata', 'Author, title, program, dates and the details inside photos are taken out', 'clean', {}, async (doc, v, P) => { const n = await P.forget(doc); return n ? `${n2(n, 'detail')} removed. The pages are unchanged.` : 'There were no hidden details in this file.'; }, 'privacy author');
const PW = { user: pass('Password to open it'), user2: pass('The same password again') };
const same = (v) => { if (!v.user) fail('Choose a password.'); if (v.user !== v.user2) fail('The two passwords are not the same.'); };
const lock = async (doc, P, o, name) => { await P.prune(doc); doc.encrypt({ algorithm: 'AES-256', permissions: P.ALLOWED, ...o }); return savePdf(doc, name); };
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
T('pdf-protect', 'Protect PDF', 'Ask for a password when it is opened', { ...PW }, async (v) => { same(v); const P = await lib(); return parts(await lock(await editPdf(v.file), P, { userPassword: v.user, ownerPassword: v.user }, `${base(v.file.name)}-protected.pdf`), 'Encrypted with AES-256. Nobody can open it without the password, and nobody can recover the password either.'); }, 'encrypt lock password', { go: 'Protect' });
T('pdf-unlock', 'Unlock PDF', 'Save a copy that opens without a password', { password: pass('Its password', { hint: 'Leave empty if the file opens by itself but does not allow printing or copying' }) }, async (v) => { const P = await lib(), doc = await editPdf(v.file, v.password); delete doc.context.trailerInfo.Encrypt; return P.finish(doc, `${base(v.file.name)}-unlocked.pdf`); }, 'decrypt remove password', { go: 'Unlock' });
T('pdf-change-password', 'Change PDF Password', 'Swap the old password for a new one', { password: pass('Password now'), user: pass('New password'), user2: pass('New password again') }, async (v) => { same(v); const P = await lib(), doc = await editPdf(v.file, v.password); return lock(doc, P, { userPassword: v.user, ownerPassword: v.user }, `${base(v.file.name)}-new-password.pdf`); }, 'encrypt', { go: 'Change it' });
T('pdf-restrict', 'Restrict PDF', 'Forbid printing, copying or changes', { print: check('Allow printing', true), copy: check('Allow copying text'), edit: check('Allow changes'), notes: check('Allow notes'), forms: check('Allow filling in forms', true), owner: pass('Password to lift the limits (optional)', { hint: 'Without one, a random password is used that nobody knows' }) }, async (v) => { const P = await lib(); return parts(await lock(await editPdf(v.file), P, { userPassword: '', ownerPassword: v.owner || secret(), permissions: { printing: v.print ? 'highResolution' : false, copying: v.copy, contentAccessibility: true, modifying: v.edit, documentAssembly: v.edit, annotating: v.notes, fillingForms: v.forms } }, `${base(v.file.name)}-restricted.pdf`), 'Anyone can open the file. The limits are a request that good PDF programs follow, not real protection. Use Protect PDF to keep people out.'); }, 'permissions printing copying');

/* ---------- to pictures ---------- */
const DPI = pick('Sharpness', [['72', 'Screen, 72 dpi'], ['150', 'Good, 150 dpi'], ['300', 'Print, 300 dpi'], ['600', 'Very fine, 600 dpi']], '150');
const shots = async (v, ctx, fmt) => { const P = await lib(), out = []; for await (const p of P.pictures(v.file, { pages: v.pages, dpi: +v.dpi, background: v.clear && fmt !== 'jpg' ? 'rgba(0,0,0,0)' : undefined }, ctx)) { const f = await encode(p.canvas, fmt, v.q ?? 90, `${base(v.file.name)}-${String(p.i + 1).padStart(String(p.count).length, '0')}`); f.info = `${p.canvas.width} × ${p.canvas.height}`; out.push(f); } return out; };
const Q = slide('Quality', 90, 10, 100), CLEAR = check('See-through background');
T('pdf-to-images', 'PDF to Images', 'Every page as a picture, in the format you like', { fmt: pick('Format', [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP'], ['avif', 'AVIF']]), dpi: DPI, q: { ...Q, when: (v) => v.fmt !== 'png' }, clear: { ...CLEAR, when: (v) => v.fmt !== 'jpg' }, pages: pages('Pages') }, (v, ctx) => shots(v, ctx, v.fmt), 'convert export', S);
T('pdf-to-jpg', 'PDF to JPG', 'Every page as a JPEG', { dpi: DPI, q: Q, pages: pages('Pages') }, (v, ctx) => shots(v, ctx, 'jpg'), 'jpeg picture', S);
T('pdf-to-png', 'PDF to PNG', 'Every page as a sharp PNG', { dpi: DPI, clear: CLEAR, pages: pages('Pages') }, (v, ctx) => shots(v, ctx, 'png'), 'picture', S);
T('pdf-to-webp', 'PDF to WebP', 'Every page as a small WebP', { dpi: DPI, q: Q, clear: CLEAR, pages: pages('Pages') }, (v, ctx) => shots(v, ctx, 'webp'), 'picture', S);
T('pdf-screenshot', 'PDF Screenshot', 'One part of a page as a picture', { p: numb('Page', 1, { min: 1, step: 1 }), box: rects('Part to save', (v) => firstPage(v, v.p - 1), { key: keyOf }), dpi: { ...DPI, def: '300' }, fmt: pick('Format', [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP']]) }, async (v) => { const P = await lib(), [a] = v.box; if (!a) fail('Draw the part to save first.'); for await (const p of P.pictures(v.file, { pages: String(v.p), dpi: +v.dpi })) { const c = canvas(Math.max(1, a.w * p.canvas.width), Math.max(1, a.h * p.canvas.height)); c.getContext('2d').drawImage(p.canvas, -a.x * p.canvas.width, -a.y * p.canvas.height); const f = await encode(c, v.fmt, 92, `${base(v.file.name)}-p${v.p}`); f.info = `${c.width} × ${c.height}`; return f; } }, 'snip clip region');
T('pdf-images', 'Extract Images', 'The pictures inside a PDF, in their own size', { pages: pages('Pages'), min: numb('Leave out pictures smaller than (pixels)', 40, { min: 1, step: 1 }), fmt: pick('Save as', [['png', 'PNG'], ['jpg', 'JPEG']]) }, async (v, ctx) => {
  const { OPS } = await import('pdfjs-dist'), doc = await openPdf(v.file), list = [...new Set(pageList(v.pages, doc.numPages))], out = [], seen = new Set(); let small = 0, bad = 0;
  try {
    for (const [n, i] of list.entries()) {
      ctx.progress(n / list.length, `Page ${i + 1}`); if (ctx.signal.aborted) break;
      const page = await doc.getPage(i + 1), ops = await page.getOperatorList();
      for (const [k, fn] of ops.fnArray.entries()) {
        const a = ops.argsArray[k]; if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject) continue;
        const id = typeof a[0] === 'string' ? a[0] : null, im = id ? await new Promise((ok) => { ctx.signal.addEventListener('abort', () => ok(null), { once: true }); (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, ok, () => ok(null)); }) : a[0];
        if (!im) bad++;
        const w = im?.bitmap?.width ?? im?.width, ht = im?.bitmap?.height ?? im?.height, key = im?.ref ?? (id?.startsWith('g_') ? id : null); if (!w || (key && seen.has(key))) continue; if (key) seen.add(key);
        if (Math.min(w, ht) < v.min) { small++; continue; }
        const c = canvas(w, ht), g = c.getContext('2d');
        if (im.bitmap) g.drawImage(im.bitmap, 0, 0); else { const px = g.createImageData(w, ht), d = im.data, one = Math.ceil(w / 8), step = d.length >= w * ht * 4 ? 4 : d.length >= w * ht * 3 ? 3 : 0; for (let y = 0, o = 0; y < ht; y++) for (let x = 0; x < w; x++, o += 4) { const s = (y * w + x) * step; for (let q = 0; q < 3; q++) px.data[o + q] = step ? d[s + q] : (d[y * one + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; px.data[o + 3] = step === 4 ? d[s + 3] : 255; } g.putImageData(px, 0, 0); }
        const f = await encode(c, v.fmt, 95, `${base(v.file.name)}-p${i + 1}-${out.length + 1}`); f.info = `${w} × ${ht}, page ${i + 1}`; out.push(f);
      }
      page.cleanup();
    }
  } finally { doc.loadingTask.destroy(); }
  const lost = bad ? `${n2(bad, 'picture')} could not be read, so ${bad === 1 ? 'it is' : 'they are'} missing here.` : '';
  return out.length ? (lost ? parts(out, lost) : out) : note(lost || (small ? `Only pictures smaller than ${v.min} pixels were found.` : 'There are no pictures in these pages. Drawings made of lines are not pictures. Use PDF to Images for those.'));
}, 'photos pictures save', S);
tool('images-to-pdf', 'Images to PDF', 'One page for every picture', { files: many('Drop pictures, in the order you want', IMG, { order: true }), paper: pick('Page size', [['fit', 'As big as the picture'], ...PAPERS]), turn: check('Turn the paper for wide pictures', true, { when: (v) => v.paper !== 'fit' }), m: numb('Margin (mm)', 0, { min: 0, max: 100 }), fill: check('Fill the page and cut the edges', false, { when: (v) => v.paper !== 'fit' }), q: slide('Quality', 92, 30, 100, 1, { hint: 'JPEG pictures are kept as they are' }) }, async (v, ctx) => {
  const P = await lib(), out = await newPdf(), m = mm(v.m);
  for (const [i, f] of v.files.entries()) {
    ctx.progress(i / v.files.length, f.name); if (ctx.signal.aborted) return '';
    // JPEGs go in unchanged, without their private details. Turned ones and all other kinds are drawn once.
    const c = await loadImage(f), as = ['jpg', 'jpeg'].includes(ext(f.name)) ? await stripMeta(f).catch(() => null) : null, jpg = as?.turn === 1 ? as : null, solid = !jpg?.file && !c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((x, k) => k % 4 === 3 && x < 255);
    const pic = jpg?.file ? await out.embedJpg(await bytesOf(jpg.file)) : await P.picture(out, c, solid && c.width * c.height > 250_000 ? v.q / 100 : 0);
    let [W, H] = v.paper === 'fit' ? [pic.width * 0.75 + 2 * m, pic.height * 0.75 + 2 * m] : PAPER[v.paper]; if (v.paper !== 'fit' && v.turn && pic.width > pic.height) [W, H] = [H, W];
    const w = W - 2 * m, ht = H - 2 * m; if (w < 1 || ht < 1) fail('The margin is too big for this paper.');
    const k = (v.fill && v.paper !== 'fit' ? Math.max : Math.min)(w / pic.width, ht / pic.height), page = out.addPage([W, H]);
    page.drawImage(pic, { x: (W - pic.width * k) / 2, y: (H - pic.height * k) / 2, width: pic.width * k, height: pic.height * k });
  }
  const f = await P.finish(out, `${v.files.length > 1 ? 'pictures' : base(v.files[0].name)}.pdf`); return f;
}, { tags: 'jpg png photo to pdf convert scan' });

/* ---------- to text ---------- */
const NO_TEXT = 'No text was found. The pages may be scans, which are pictures of text. "Text from Pictures" can read those.';
async function texts(f, spec = '', layout = false, ctx) { const P = await lib(), doc = await openPdf(f), out = []; try { const l = pageList(spec, doc.numPages); for (const [n, i] of l.entries()) { ctx?.progress(n / l.length, `Page ${i + 1}`); const p = await doc.getPage(i + 1); out.push({ i, text: await P.textOf(p, layout) }); p.cleanup(); } } finally { doc.loadingTask.destroy(); } return out; }
T('pdf-to-text', 'PDF to Text', 'The words of a PDF as plain text', { layout: check('Keep columns and tables in place'), mark: check('Mark where pages begin'), pages: pages('Pages') }, async (v, ctx) => { const l = await texts(v.file, v.pages, v.layout, ctx); return l.some((x) => x.text.trim()) ? code(l.map((x) => (v.mark ? `--- Page ${x.i + 1} ---\n${x.text}` : x.text)).join('\n\n'), `${base(v.file.name)}.txt`) : note(NO_TEXT); }, 'extract copy txt');
T('pdf-word-counter', 'PDF Word Counter', 'Words, characters and reading time', {}, async (v, ctx) => { const { wordsOf } = await import('./text.js'), l = (await texts(v.file, '', false, ctx)).map((x) => ({ ...x, words: wordsOf(x.text) })), all = l.flatMap((x) => x.words), many1 = new Map(); if (!all.length) return note(NO_TEXT); for (const w of all) { const k = w.toLowerCase(); if (k.length > 3) many1.set(k, (many1.get(k) ?? 0) + 1); } return parts({ Words: all.length, Characters: sum(l.map((x) => x.text.length)), 'Without spaces': sum(l.map((x) => x.text.replace(/\s/g, '').length)), Pages: l.length, 'Reading time': `about ${Math.max(1, Math.round(all.length / 230))} min` }, rows(l.map((x) => ({ Page: x.i + 1, Words: x.words.length, Characters: x.text.length }))), h('h3', {}, 'Most used words'), rows([...many1].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([Word, Times]) => ({ Word, Times })))); }, 'count');
T('pdf-to-html', 'PDF to HTML', 'A web page from a PDF', { how: pick('Make', [['flow', 'Plain text with headings'], ['look', 'Exactly as it looks, with text you can select']]), pages: pages('Pages') }, async (v, ctx) => {
  const P = await lib(), name = `${base(v.file.name)}.html`, out = [], head = (css) => `<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width">\n<title>${esc(base(v.file.name))}</title>\n<style>${css}</style>\n<body>\n`;
  if (v.how === 'look') {
    for await (const p of P.pictures(v.file, { pages: v.pages, dpi: 144 }, ctx)) { const l = await P.linesOf(p.page), b = await encode(p.canvas, 'jpg', 85, 'p'), url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }); out.push(`<section style="width:${p.w.toFixed(1)}px;height:${p.h.toFixed(1)}px;background-image:url(${url})">${l.map((x) => `<span style="left:${x.x.toFixed(1)}px;top:${(x.y - x.size * 0.85).toFixed(1)}px;font-size:${x.size.toFixed(1)}px${x.turned ? `;transform:rotate(${x.ang.toFixed(3)}rad)` : ''}">${esc(x.text)}</span>`).join('')}</section>`); }
    return file(`${head('body{margin:0;background:#777}section{position:relative;margin:16px auto;background-size:100% 100%;overflow:hidden}span{position:absolute;white-space:pre;color:transparent;line-height:1;transform-origin:0 85%;font-family:sans-serif}')}${out.join('\n')}\n`, name);
  }
  const doc = await openPdf(v.file), all = [];
  try { for (const i of pageList(v.pages, doc.numPages)) all.push(await P.linesOf(await doc.getPage(i + 1))); } finally { doc.loadingTask.destroy(); }
  const by = new Map(); for (const x of all.flat()) by.set(Math.round(x.size), (by.get(Math.round(x.size)) ?? 0) + x.text.length);
  if (!by.size) return note(NO_TEXT);
  const normal = [...by].sort((a, b) => b[1] - a[1])[0][0]; // the size most letters have
  for (const page of all) { let p = []; const flush = () => { if (p.length) out.push(`<p>${esc(p.join(' ').replace(/(\p{Ll})- (?=\p{Ll})/gu, '$1'))}</p>`); p = []; }; page.forEach((x, i) => { const up = x.size / normal, gap = i ? x.y - page[i - 1].y : 0; if (up > 1.15 && x.text.length < 160) { flush(); const n = up > 1.7 ? 1 : up > 1.35 ? 2 : 3; out.push(`<h${n}>${esc(x.text)}</h${n}>`); return; } if (gap > x.size * 1.8 || gap < 0) flush(); if (/^[•▪◦‣–-]\s/.test(x.text)) flush(); p.push(x.text.trim()); }); flush(); }
  const f = file(`${head('body{max-width:44rem;margin:2rem auto;padding:0 1rem;font:1.05rem/1.6 system-ui,sans-serif}')}${out.join('\n')}\n`, name);
  return parts(f, html(await clean(out.join('\n'), true)));
}, 'web convert');

/* ---------- other files to PDF ---------- */
const PAGE = { paper: pick('Paper', PAPERS), land: check('Landscape'), m: numb('Margin (mm)', 18, { min: 0, max: 80 }) }, pageOpts = (v) => ({ paper: v.paper, landscape: v.land, margin: v.m });
tool('text-to-pdf', 'Text to PDF', 'Plain text on clean pages', { t: area('Text', 'Shopping\n\n- green tea\n- ink\n- a new notebook'), ...PAGE, size: numb('Letter size', 11, { min: 5, max: 72 }), font: pick('Font', [['Consolas,monospace', 'Typewriter'], ["'Segoe UI',Arial,sans-serif", 'Sans'], ["Georgia,'Times New Roman',serif", 'Serif']]), lines: check('Number the lines') }, (v) => htmlToPdf(v.lines ? `<ol>${v.t.split('\n').map((l) => `<li>${esc(l) || '&nbsp;'}</li>`).join('')}</ol>` : `<pre>${esc(v.t)}</pre>`, 'text.pdf', { ...pageOpts(v), css: `pre,ol{margin:0;font:${v.size}pt/1.45 ${v.font};white-space:pre-wrap;tab-size:4}ol{padding-left:3.2em}li::marker{color:#999}` }), { tags: 'txt convert', slow: true });
const MD_CSS = 'h1{font-size:22pt}h2{font-size:16pt;border-bottom:.5pt solid #ddd;padding-bottom:3pt}h3{font-size:13pt}blockquote{margin:0;padding-left:12pt;border-left:3pt solid #d92b6b;color:#555}pre{background:#f4f4f6;padding:8pt;font-size:9pt}code{font-family:Consolas,monospace;font-size:.92em}td,th{border:.5pt solid #bbb;padding:3pt 7pt}img{max-width:100%}a{color:#1a4fa3}';
tool('markdown-to-pdf', 'Markdown to PDF', 'A clean document from Markdown', { t: area('Markdown', '# Field notes\n\nSome **bold** words and a list:\n\n- first\n- second\n\n| Item | Qty |\n|---|---|\n| Tea | 2 |', { accept: '.md,.markdown,.txt', rows: 12 }), ...PAGE }, async (v) => htmlToPdf(await markdown(v.t), 'document.pdf', { ...pageOpts(v), css: MD_CSS }), { tags: 'md convert', slow: true });
tool('html-to-pdf', 'HTML to PDF', 'A page of HTML as a PDF', { t: area('HTML', '<h1>Hello</h1>\n<p>A page with <b>style</b>.</p>\n<style>h1 { color: #d92b6b }</style>', { accept: '.html,.htm', rows: 12 }), ...PAGE }, async (v) => parts(await htmlToPdf(v.t, 'page.pdf', pageOpts(v)), /<script/i.test(v.t) && 'Scripts are not run.', /(src|href)=["']?https?:/i.test(v.t.replace(/<a\b[^>]*>/gi, '')) && 'Pictures and styles from the internet are missing, because this app is always offline.'), { tags: 'web convert', slow: true });
const office = () => import('../office.js');
tool('docx-to-pdf', 'Word to PDF', 'A .docx document as a PDF', { file: one('Drop a Word file', '.docx') }, async (v) => { const d = await (await office()).docxHtml(v.file); return parts(await htmlToPdf(d.body, `${base(v.file.name)}.pdf`, d), 'Close to the original, not identical. Fonts that this PC does not have are replaced.'); }, { tags: 'docx office convert' });
tool('xlsx-to-pdf', 'Excel to PDF', 'Every sheet of a workbook as pages', { file: one('Drop an Excel file', '.xlsx,.xlsm'), ...PAGE, land: check('Landscape', true), m: { ...PAGE.m, def: 12 }, grid: check('Show grid lines', true), title: check('Show sheet names', true) }, async (v) => { const d = await (await office()).xlsxHtml(v.file, v); return parts(await htmlToPdf(d.body, `${base(v.file.name)}.pdf`, { ...pageOpts(v), css: d.css }), 'Values, number formats, bold, colours and merged cells are kept. Charts and pictures are not.'); }, { tags: 'xlsx spreadsheet convert' });
tool('pptx-to-pdf', 'PowerPoint to PDF', 'One page for every slide', { file: one('Drop a PowerPoint file', '.pptx') }, async (v) => { const d = await (await office()).pptxHtml(v.file), f = await htmlToPdf(d.body, `${base(v.file.name)}.pdf`, d); f.info = n2(d.count, 'slide'); return parts(f, 'Text, pictures, tables and simple shapes are placed. Charts, SmartArt and animations are missing.'); }, { tags: 'pptx slides convert' });

/* ---------- looking inside ---------- */
const INFO = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer'];
const when = (s) => { const m = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/.exec(s ?? ''); return m ? `${m[1]}-${m[2] ?? '01'}-${m[3] ?? '01'}${m[4] ? ` ${m[4]}:${m[5] ?? '00'}` : ''}` : s; };
const headOf = async (f) => new TextDecoder('latin1').decode(await f.slice(0, 1024).arrayBuffer()).match(/%PDF-(\d\.\d)/)?.[1];
const paperName = (w, ht) => { const [a, b] = [Math.min(w, ht), Math.max(w, ht)]; return Object.entries({ ...PAPER, A2: [1190.55, 1683.78], A6: [297.64, 419.53], Tabloid: [792, 1224], 'Slide 16:9': [540, 960], 'Slide 4:3': [540, 720] }).find(([, [x, y]]) => Math.abs(x - a) < 4 && Math.abs(y - b) < 4)?.[0] ?? 'Other'; };
T('pdf-inspector', 'PDF Inspector', 'Everything worth knowing about a PDF', {}, async (v) => {
  const P = await lib(), js = await openPdf(v.file), { info } = await js.getMetadata(), doc = await editPdf(v.file), fonts = P.fontsOf(doc), all = doc.getPages(), notes = all.flatMap(P.notesOf).map((x) => P.nameOf(P.get(x.dict, 'Subtype'))), form = await js.getFieldObjects(), files = await js.getAttachments(), marks = await js.getOutline(), sized = new Set(all.map((p) => { const s = P.visual(p); return `${paperName(s.w, s.h)} (${num(s.w / 2.8346, 0)} × ${num(s.h / 2.8346, 0)} mm)`; })), hasJs = await js.getJSActions(), perms = await js.getPermissions(); js.loadingTask.destroy();
  return parts({ Pages: all.length, 'File size': size(v.file.size), 'Page size': [...sized].slice(0, 3).join(', ') + (sized.size > 3 ? ' and more' : ''), Version: `PDF ${info.PDFFormatVersion ?? await headOf(v.file)}`, ...Object.fromEntries(INFO.filter((k) => info[k]).map((k) => [k, String(info[k])])), Created: when(info.CreationDate), Changed: when(info.ModDate) }, rows([['Password or limits', perms ? 'Yes' : 'No'], ['Fonts', `${fonts.length}${fonts.some((x) => !x.inside) ? `, ${fonts.filter((x) => !x.inside).length} not in the file` : ''}`], ['Pictures', P.imagesOf(doc).length], ['Links', notes.filter((x) => x === 'Link').length], ['Notes and highlights', notes.filter((x) => !['Link', 'Widget', 'Popup'].includes(x)).length], ['Form fields', form ? Object.keys(form).length : 0], ['Bookmarks', marks?.length ?? 0], ['Attached files', files ? Object.keys(files).length || files.size || 0 : 0], ['Scripts', hasJs ? 'Yes' : 'No'], ['Tagged for screen readers', P.get(P.get(doc.catalog, 'MarkInfo'), 'Marked') ? 'Yes' : 'No'], ['Laid out for the web', info.IsLinearized ? 'Yes' : 'No']].map(([What, Value]) => ({ What, Value }))));
}, 'info properties details metadata');
tool('pdf-page-counter', 'PDF Page Counter', 'Count the pages of many PDFs at once', { files: many('Drop PDFs', PDF, { folder: true }) }, async (v, ctx) => { const l = []; for (const [i, f] of v.files.entries()) { ctx.progress(i / v.files.length, f.name); if (ctx.signal.aborted) break; try { const d = await openPdf(f); l.push({ File: f.path || f.name, Pages: d.numPages, Size: size(f.size) }); d.loadingTask.destroy(); } catch (e) { l.push({ File: f.path || f.name, Pages: null, Size: e.message }); } } return parts({ 'Pages in total': sum(l.map((x) => x.Pages ?? 0)), Files: l.length }, rows(l)); }, { tags: 'count total' });
T('pdf-page-dimensions', 'Page Dimensions', 'The size of every page', { unit: pick('Unit', [['mm', 'Millimetres'], ['in', 'Inches'], ['pt', 'Points'], ['px', 'Pixels at 96 dpi']]) }, async (v) => { const P = await lib(), doc = await editPdf(v.file), k = { mm: 25.4 / 72, in: 1 / 72, pt: 1, px: 96 / 72 }[v.unit], d = v.unit === 'in' ? 2 : v.unit === 'px' ? 0 : 1, l = doc.getPages().map((p, i) => { const s = P.visual(p), m = p.getMediaBox(), b = P.box(p); return { Page: i + 1, Width: num(s.w * k, d), Height: num(s.h * k, d), Paper: paperName(s.w, s.h), Direction: Math.abs(s.w - s.h) < 1 ? 'Square' : s.w > s.h ? 'Landscape' : 'Portrait', Turned: `${P.turnOf(p)}°`, Cropped: Math.abs(m.width - b.w) + Math.abs(m.height - b.h) > 0.5 ? 'Yes' : 'No' }; }), kinds = new Set(l.map((x) => `${x.Width}×${x.Height}`)); return parts(kinds.size === 1 ? `All ${l.length} pages have the same size.` : `There are ${kinds.size} different page sizes.`, rows(l)); }, 'size width height');
T('pdf-version', 'PDF Version', 'Which PDF version a file uses, and what that means', {}, async (v) => { const P = await lib(), doc = await editPdf(v.file), first = await headOf(v.file), own = P.nameOf(P.get(doc.catalog, 'Version')), now = own > first ? own : first, YEARS = { '1.0': 1993, 1.1: 1996, 1.2: 1996, 1.3: 2000, 1.4: 2001, 1.5: 2003, 1.6: 2004, 1.7: 2006, '2.0': 2017 }, READS = { 1.3: 'Acrobat 4', 1.4: 'Acrobat 5', 1.5: 'Acrobat 6', 1.6: 'Acrobat 7', 1.7: 'Acrobat 8', '2.0': 'Acrobat 2017' }, NEW = { 1.3: 'digital signatures', 1.4: 'see-through objects', 1.5: 'compressed structure and layers', 1.6: 'AES encryption', 1.7: 'an open ISO standard', '2.0': 'AES-256 and clean-ups' }, info = P.get(doc.context.trailerInfo.Info && doc.context.lookup(doc.context.trailerInfo.Info), 'Producer'), xmp = P.get(doc.catalog, 'Metadata'), part = xmp?.contents && new TextDecoder().decode(xmp.getContents()).match(/pdfaid:part[>="'\s]+(\d)[\s\S]*?conformance[>="'\s]+([A-Z])/i); return parts({ Version: `PDF ${now}`, 'From the year': String(YEARS[now] ?? 'Unknown'), 'New in this version': NEW[now], 'Opens with': READS[now] && `${READS[now]} and newer`, 'Archive format': part ? `PDF/A-${part[1]}${part[2].toLowerCase()} (as the file says)` : 'No', 'Made with': P.nameOf(info) || undefined }, own && own !== first && `The first line of the file says ${first}. A later setting raises it to ${own}.`); }, 'compatibility 1.7 pdf/a');
T('pdf-fonts', 'PDF Fonts', 'Which fonts a PDF uses and whether they are in the file', {}, async (v) => { const P = await lib(), l = P.fontsOf(await editPdf(v.file)); if (!l.length) return note('This PDF uses no fonts. Its pages may be scans.'); const out = l.filter((x) => !x.inside); return parts(out.length ? `${n2(out.length, 'font')} not in the file. The text can look different on another PC.` : 'All fonts are in the file, so it looks the same everywhere.', rows(l.map((x) => ({ Font: x.name, Type: x.type, 'In the file': x.inside ? (x.part ? 'Only the used letters' : 'Complete') : 'No', Size: x.bytes ? size(x.bytes) : '', Pages: [...x.pages].slice(0, 12).join(', ') + (x.pages.size > 12 ? ' …' : '') })), { wrap: true })); }, 'embedded typeface');
T('pdf-color-space', 'PDF Colour Spaces', 'RGB, CMYK or grey? Checked for pictures and drawings', {}, async (v) => {
  const P = await lib(), doc = await editPdf(v.file), pics = P.imagesOf(doc).map(([, o]) => ({ Space: P.get(o, 'ImageMask') ? 'Mask' : P.spaceOf(P.get(o, 'ColorSpace')).name, Width: +P.get(o, 'Width'), Height: +P.get(o, 'Height'), Bits: P.get(o, 'BitsPerComponent')?.asNumber?.() ?? 1, Size: size(o.contents.length) })), named = new Set();
  // Drawing colours are read from the page itself: rg/RG, g/G, k/K, and named spaces.
  const seen = { RGB: 0, Grey: 0, CMYK: 0 };
  for (const page of doc.getPages()) { const c = page.node.Contents(), l = c instanceof P.PDFArray ? range(c.size(), (i) => c.lookup(i)) : [c]; for (const s of l) if (s instanceof P.PDFStream) for (const t of P.tokens([P.plain(s)]).list) { if (/^rg$/i.test(t.op)) seen.RGB++; else if (/^g$/i.test(t.op)) seen.Grey++; else if (/^k$/i.test(t.op)) seen.CMYK++; } const cs = P.get(page.node.Resources(), 'ColorSpace'); if (cs) for (const [k] of cs.entries()) named.add(P.spaceOf(cs.lookup(k)).name); }
  const kinds = new Set([...pics.map((x) => x.Space).filter((x) => x !== 'Mask'), ...Object.entries(seen).filter(([, n]) => n).map(([k]) => k), ...named]), cmyk = [...kinds].some((x) => /CMYK/.test(x)), rgb = [...kinds].some((x) => /RGB/.test(x));
  return parts({ Uses: [...kinds].join(', ') || 'No colours', 'Fit for': cmyk && !rgb ? 'Print' : cmyk ? 'Mixed. Ask your printer' : rgb ? 'Screens, and most printers' : 'Black and white print' }, pics.length ? rows(pics) : 'There are no pictures in this PDF.');
}, 'rgb cmyk print');
T('pdf-size-analyzer', 'PDF Size Analyzer', 'What makes a PDF so big', {}, async (v) => { const P = await lib(), l = P.weights(await editPdf(v.file)), by = {}; for (const x of l) (by[x.kind] ??= { n: 0, b: 0 }).n++, by[x.kind].b += x.bytes; const all = sum(l.map((x) => x.bytes)), kinds = Object.entries(by).sort((a, b) => b[1].b - a[1].b), top = kinds[0][0]; return parts(`${top} take${top.endsWith('s') || top === 'Structure' ? '' : 's'} up ${pct((kinds[0][1].b / all) * 100, 0)} of ${size(v.file.size)}.${top === 'Pictures' ? ' Compress PDF can make them smaller.' : ''}`.replace('Structure take ', 'Structure takes '), chart({ kind: 'bar', labels: kinds.map(([k]) => k), series: [{ name: 'KB', values: kinds.map(([, x]) => x.b / 1024) }], title: 'Size in KB', h: 300 }), rows(kinds.map(([Kind, x]) => ({ Kind, Parts: x.n, Size: size(x.b), Share: pct((x.b / all) * 100, 1) }))), h('h3', {}, 'The biggest parts'), rows([...l].sort((a, b) => b.bytes - a.bytes).slice(0, 15).map((x) => ({ Object: String(x.ref), Kind: x.kind, Size: size(x.bytes), About: x.about })))); }, 'large why reduce');
T('pdf-structure', 'PDF Structure', 'Bookmarks, tags and the objects behind the pages', {}, async (v) => {
  const P = await lib(), doc = await editPdf(v.file), js = await openPdf(v.file), marks = await js.getOutline(), tags = [], dest = async (d) => { const a = typeof d === 'string' ? await js.getDestination(d) : d; return a?.[0] && typeof a[0] === 'object' ? (await js.getPageIndex(a[0]).catch(() => -1)) + 1 : 0; };
  const listOf = async (l) => h('ul', {}, await Promise.all(l.map(async (m) => { const p = await dest(m.dest); return h('li', {}, m.title, p ? h('span', { class: 'muted' }, `  page ${p}`) : '', m.items.length ? await listOf(m.items) : null); })));
  for (let i = 0; i < Math.min(js.numPages, 50); i++) { const t = await (await js.getPage(i + 1)).getStructTree(); const walk = (n, d) => { if (!n?.role) return; if (n.role !== 'Root') tags.push(`${'  '.repeat(d)}${n.role}${n.alt ? `: ${n.alt}` : ''}`); n.children?.forEach((c) => walk(c, d + 1)); }; if (t) { tags.push(`Page ${i + 1}`); walk(t, 0); } }
  const bookmarks = marks?.length ? await listOf(marks) : 'This PDF has no bookmarks.'; js.loadingTask.destroy();
  // The object tree opens branch by branch, because it can loop.
  const label = (o) => (o instanceof P.PDFRef ? label(doc.context.lookup(o)) : o instanceof P.PDFStream ? `Stream, ${size(o.getContentsSize?.() ?? o.contents?.length ?? 0)}` : o instanceof P.PDFDict ? `${P.nameOf(P.get(o, 'Type')) || 'Dictionary'} (${o.entries().length})` : o instanceof P.PDFArray ? `List (${o.size()})` : P.nameOf(o).slice(0, 200));
  const node = (key, o) => { const real = o instanceof P.PDFRef ? doc.context.lookup(o) : o, dict = real instanceof P.PDFStream ? real.dict : real, kids = dict instanceof P.PDFDict ? dict.entries().map(([k, x]) => [P.nameOf(k), x]) : dict instanceof P.PDFArray ? range(Math.min(dict.size(), 300), (i) => [i + 1, dict.get(i)]) : null, name = [h('strong', {}, `${key} `), label(o), o instanceof P.PDFRef ? h('span', { class: 'muted' }, ` #${o.objectNumber}`) : '']; if (!kids?.length) return h('div', {}, name); const d = h('details', {}, h('summary', {}, name)); d.ontoggle = () => { if (d.open && d.childElementCount === 1) d.append(...kids.map(([k, x]) => node(k, x))); }; return d; };
  return parts(h('h3', {}, 'Bookmarks'), bookmarks, h('h3', {}, 'Tags for screen readers'), tags.length ? code(tags.join('\n'), 'tags.txt') : 'This PDF has no tags, so screen readers have to guess the reading order.', h('h3', {}, 'Objects'), h('div', { class: 'tree' }, node('Document', doc.context.trailerInfo.Root), doc.context.trailerInfo.Info ? node('Details', doc.context.trailerInfo.Info) : null));
}, 'outline bookmarks tree tags objects');
T('pdf-attachments', 'PDF Attachments', 'Take files out of a PDF, or put some in', { how: pick('Do', [['out', 'Take the files out'], ['in', 'Put files in'], ['none', 'Remove all files']]), add: many('Files to put in', '*', { when: (v) => v.how === 'in' }) }, async (v) => {
  if (v.how === 'out') { const js = await openPdf(v.file), l = await js.getAttachments(), out = l ? Object.values(l instanceof Map ? Object.fromEntries(l) : l).map((x) => file(x.content, x.filename || 'attachment')) : []; js.loadingTask.destroy(); return out.length ? out : note('There are no files inside this PDF.'); }
  const P = await lib(), doc = await editPdf(v.file);
  if (v.how === 'none') { const names = P.get(doc.catalog, 'Names'), n = doc.getAttachments().length; names?.delete(P.PDFName.of('EmbeddedFiles')); doc.catalog.delete(P.PDFName.of('AF')); let pins = 0; for (const p of doc.getPages()) { const own = P.notesOf(p), keep = own.filter((x) => P.nameOf(P.get(x.dict, 'Subtype')) !== 'FileAttachment'); if (keep.length < own.length) { pins += own.length - keep.length; p.node.set(P.PDFName.of('Annots'), doc.context.obj(keep.map((x) => x.ref))); } } return n + pins ? parts(await P.finish(doc, `${base(v.file.name)}-no-files.pdf`), `${n2(n + pins, 'file')} removed.`) : note('There are no files inside this PDF.'); }
  for (const f of v.add) await doc.attach(await bytesOf(f), f.name, { mimeType: f.type || 'application/octet-stream', modificationDate: new Date(f.lastModified || Date.now()) });
  return parts(await P.finish(doc, `${base(v.file.name)}-with-files.pdf`), `${n2(v.add.length, 'file')} put in.`);
}, 'embedded files attach extract');
tool('pdf-compare', 'Compare PDFs', 'What changed between two versions', { a: F('Older version'), b: F('Newer version'), how: pick('Compare', [['words', 'The words'], ['look', 'How the pages look']]) }, async (v, ctx) => {
  if (v.how === 'words') { const [a, b] = await Promise.all([texts(v.a), texts(v.b)]), join = (l) => l.map((x) => x.text).join('\n'); if (!join(a).trim() && !join(b).trim()) return note(NO_TEXT); return parts(a.length !== b.length && `The older version has ${n2(a.length, 'page')}, the newer one ${b.length}.`, join(a) === join(b) ? 'The words are the same in both files.' : await diffView(join(a), join(b), 'lines')); }
  const P = await lib(), old = P.pictures(v.a, { dpi: 110 }, ctx), fresh = P.pictures(v.b, { dpi: 110 }, ctx), out = [], list = [];
  try { for (let i = 1; ; i++) {
    const [x, y] = [(await old.next()).value, (await fresh.next()).value]; if (!x && !y) break;
    if (!x || !y) { list.push({ Page: i, Changed: x ? 'Only in the older version' : 'Only in the newer version' }); continue; }
    const W = Math.max(x.canvas.width, y.canvas.width), H = Math.max(x.canvas.height, y.canvas.height), [p, q] = [x, y].map((s) => contain(s.canvas, W, H, '#ffffff').getContext('2d').getImageData(0, 0, W, H)), c = canvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H); let n = 0;
    for (let k = 0; k < im.data.length; k += 4) { const la = p.data[k] * 0.3 + p.data[k + 1] * 0.59 + p.data[k + 2] * 0.11, lb = q.data[k] * 0.3 + q.data[k + 1] * 0.59 + q.data[k + 2] * 0.11, d = Math.abs(p.data[k] - q.data[k]) + Math.abs(p.data[k + 1] - q.data[k + 1]) + Math.abs(p.data[k + 2] - q.data[k + 2]) > 90; if (d) n++; const s = 200 + lb * 0.215; im.data.set(d ? (lb > la ? [217, 43, 107, 255] : [20, 140, 70, 255]) : [s, s, s, 255], k); }
    list.push({ Page: i, Changed: n ? pct((n / (W * H)) * 100, 2) : 'No' }); if (n) { g.putImageData(im, 0, 0); out.push(h('h3', {}, `Page ${i}`), stage(c)); }
  } } finally { await Promise.all([old.return(), fresh.return()]); }
  return parts(out.length ? 'Red was removed, green was added.' : list.every((x) => x.Changed === 'No') ? 'The pages look the same.' : null, rows(list), ...out);
}, { tags: 'diff difference versions' });
