// PDF work shared by the PDF tools and PDF Editor, on top of pdf-lib (changing) and pdf.js (drawing and reading).
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNull, PDFNumber, PDFObjectCopier, PDFPage, PDFPageLeaf, PDFRawStream, PDFRef, PDFStream, PDFString, StandardFonts, concatTransformationMatrix, decodePDFRawStream, degrees, drawObject, popGraphicsState, pushGraphicsState, rgb } from 'pdf-lib';
import { blobOf, canvas, clamp, fail, openPdf, pageList, range, renderPage, rgb as rgbOf, savePdf, sum, UserError } from './lib.js';
import { jpeg } from './meta.js';

export { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRef, PDFStream, degrees };
const N = (s) => PDFName.of(s);
export const ink = (hex) => rgb(...rgbOf(hex).map((x) => x / 255));
export const nameOf = (o) => (o instanceof PDFName || o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : o === undefined ? '' : String(o));
export const get = (d, k) => (d instanceof PDFStream ? d.dict : d)?.lookup?.(N(k));
const isDict = (o) => o instanceof PDFDict;
// Without this list the library forbids everything, even printing. The password is there to open the file.
export const ALLOWED = { printing: 'highResolution', modifying: true, copying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true };

/* ---------- whole documents ---------- */
// A damaged file can trip the library anywhere. People get a sentence then, instead of its own words.
const guard = (step) => (...given) => {
  const odd = (e) => { if (e instanceof UserError) throw e; console.warn(e); fail('This PDF is damaged, so the app can\'t work on its pages. Print it to a new PDF first, and use that one.'); };
  try { const r = step(...given); return r instanceof Promise ? r.catch(odd) : r; } catch (e) { return odd(e); }
};
// Everything that some things in a file lead to.
function reach(context, todo) {
  const seen = new Set();
  while (todo.length) {
    const o = todo.pop();
    if (!o || seen.has(o)) continue;
    seen.add(o);
    if (o instanceof PDFRef) todo.push(context.lookup(o));
    else if (o instanceof PDFStream) todo.push(o.dict);
    else if (isDict(o)) for (const [, v] of o.entries()) todo.push(v);
    else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) todo.push(o.get(i));
  }
  return seen;
}
// Drops every object that nothing points to any more, so removed pages and pictures are really gone from the file.
export async function prune(doc) {
  await doc.flush();
  const { context } = doc, seen = reach(context, [context.trailerInfo.Root, context.trailerInfo.Info, context.trailerInfo.Encrypt]);
  for (const [ref] of context.enumerateIndirectObjects()) if (!seen.has(ref)) context.delete(ref);
}
export async function finish(doc, name) { await prune(doc); return savePdf(doc, name); }

// Page settings can come from the parent in the page tree. Moving a page would lose them.
function inherit(node) {
  for (const k of PDFPageLeaf.InheritableEntries) { const v = node.getInheritableAttribute(N(k)); if (v && !node.has(N(k))) node.set(N(k), v); }
  return node;
}
// A second copy of a page in the same file. Text and pictures are shared, notes are copied, form fields are not.
export function twin(doc, page) {
  const { context } = doc, node = inherit(page.node.clone()), c = node.Contents(), notes = node.Annots();
  node.delete(N('Parent'));
  if (c instanceof PDFArray) node.set(N('Contents'), c.clone(context));
  if (notes) node.set(N('Annots'), context.obj(range(notes.size(), (i) => notes.lookup(i)).filter((a) => isDict(a) && !['Widget', 'Popup'].includes(nameOf(get(a, 'Subtype')))).map((a) => { const b = a.clone(context); b.delete(N('P')); b.delete(N('Popup')); return context.register(b); })));
  return PDFPage.of(node, context.register(node), doc);
}
const contentOf = (page) => { const c = page.node.Contents(); return (c instanceof PDFArray ? range(c.size(), (i) => c.lookup(i)) : [c]).filter((x) => x instanceof PDFStream); };
const spaced = (streams) => streams.flatMap((x) => [plain(x), Uint8Array.of(10)]);
const values = (d) => (isDict(d) ? d.keys().map((k) => d.lookup(k)) : []), streams = (l) => l.filter((x) => x instanceof PDFStream);
// The list that each command takes its things from, by name. Color spaces hold nothing of a page, so they are left alone.
const LISTS = { Do: 'XObject', gs: 'ExtGState', sh: 'Shading', Tf: 'Font', scn: 'Pattern', SCN: 'Pattern', BDC: 'Properties', DP: 'Properties' };
// A name with the command that uses it. Looked for everywhere, also in texts and the data of small pictures: a wrong hit only
// keeps too much, while a misread end of such a picture would lose what comes after it.
const USES = /\/([^\0\t\n\f\r ()<>[\]{}/%]*)(?=[\0\t\n\f\r %])[\0\t\n\f\r ]*(?:%[^\r\n]{0,200}[\r\n][\0\t\n\f\r ]*)?(?:(Do|gs|sh|scn|SCN|BDC|DP)|[-+.\d]+[\0\t\n\f\r ]*(?:%[^\r\n]{0,200}[\r\n][\0\t\n\f\r ]*)?Tf)/g;
// Many programs give every page the lists of the whole file. Pages that stay must not keep what only a lost page drew.
function trim(stay) {
  const lost = new Map(), ids = new Map(), read = new Map(); let work = 0;
  const count = (n) => { if ((work += n) > 2e7) fail('This PDF uses more fonts and drawings than the app can sort out.'); }; // a small file can be made to ask for billions
  const asks = (content) => {
    const id = content.map((x) => ids.get(x) ?? ids.set(x, ids.size).get(x)).join(), names = read.get(id) ?? new Map(), met = new Set(); if (read.has(id)) return names;
    for (const [, k, op = 'Tf'] of latin(spaced(content)).matchAll(USES)) {
      const raw = `${op} ${k}`; if (met.has(raw)) continue;
      const name = N(k.replace(/#([\da-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))));
      count(20); met.add(raw); names.set(LISTS[op] + name, [LISTS[op], name]);
    }
    read.set(id, names); return names;
  };
  // Cuts the lists of a page, form, pattern or drawn font down to what its content uses, and gives the names that they
  // don't have. Many programs look for those in the lists of the page around it.
  const lean = (o, content, names = new Map()) => {
    const d = o instanceof PDFStream ? o.dict : o, res = get(o, 'Resources'), miss = new Map(); if (lost.has(o)) return lost.get(o);
    d.delete(N('PieceInfo')); // where design programs keep their own copy of the whole file
    for (const [k, x] of asks(content)) names.set(k, x);
    if (!isDict(res)) return names;
    lost.set(o, miss);
    for (const [id, [list, name]] of names) {
      const thing = get(res, list)?.lookup?.(name); if (!thing) { miss.set(id, [list, name]); continue; }
      for (const x of list === 'ExtGState' ? [get(get(thing, 'SMask'), 'G'), get(thing, 'Font')?.lookup?.(0)] : [thing]) {
        const inside = streams(x instanceof PDFStream ? (list === 'Shading' || nameOf(get(x, 'Subtype')) === 'Image' ? [] : [x]) : values(get(x, 'CharProcs')));
        if (inside.length) for (const [k, y] of lean(x, inside)) { count(1); names.set(k, y); }
      }
    }
    const own = res.clone();
    for (const list of new Set(Object.values(LISTS))) { const all = get(res, list), cut = res.context.obj({}); if (!isDict(all)) continue; for (const [l, name] of names.values()) if (l === list && all.has(name)) cut.set(name, all.get(name)); own.set(N(list), cut); }
    d.set(N('Resources'), own);
    return miss;
  };
  for (const [i, p] of stay.entries()) try {
    const more = new Map();
    for (const { dict } of notesOf(p)) for (const look of streams([...values(get(dict, 'AP')).flatMap((x) => (isDict(x) ? values(x) : [x])), ...['I', 'RI', 'IX'].map((k) => get(get(dict, 'MK'), k)), get(dict, 'RO')])) for (const [k, x] of lean(look, [look])) more.set(k, x);
    lean(inherit(p.node), contentOf(p), more);
    for (const k of ['B', 'DPart', 'PresSteps']) p.node.delete(N(k)); // the ways that articles, print jobs and slide shows take through the file
  } catch (e) { if (e instanceof UserError) throw e; console.warn(e); fail(`Page ${p.doc.getPages().indexOf(p) + 1 || i + 1} is damaged, so the app can't tell what belongs to it and what belongs to the pages that go. Print the PDF to a new PDF first, and use that one.`); }
}
// All parts of a tree in a file, the upper ones first: [{ o, up }].
function tree(root, key) {
  const all = new Map(), todo = [{ o: root }];
  while (todo.length) {
    const { o, up } = todo.pop();
    if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) todo.push({ o: o.lookup(i), up });
    else if (isDict(o) && !all.has(o)) { const t = { o, up }; all.set(o, t); todo.push({ o: get(o, key), up: t }); }
  }
  return [...all.values()];
}
// The notes and fields of a page. A form field leads to the group it is in, and that to all other fields of the group.
const owned = (p) => {
  const own = notesOf(p).map((x) => x.dict), l = new Set();
  for (const d of own) if (nameOf(get(d, 'Subtype')) === 'Widget') for (let x = d; isDict(x) && !l.has(x); x = get(x, 'Parent')) l.add(x);
  return [...l, ...own];
};
// Takes along what the rest of the file keeps about pages that go: their pictures, form fields and the words in tags.
export const wipe = guard((doc, gone) => {
  const all = doc.getPages(), refs = new Set(gone.map((p) => p.ref)), stay = all.filter((p) => !refs.has(p.ref)), kept = new Set(stay.flatMap(owned)), form = get(doc.catalog, 'AcroForm'), names = get(doc.catalog, 'Names'), tagged = get(doc.catalog, 'StructTreeRoot'), above = new Set(), empty = (d) => { for (const k of d.keys()) d.delete(k); };
  const lost = new Set([...gone.flatMap(owned), ...tree(get(form, 'Fields'), 'Kids').map((t) => t.o).filter((o) => refs.has(o.get(N('P'))))].filter((x) => !kept.has(x)));
  all.forEach((p) => inherit(p.node));
  for (const p of all) for (let up = get(p.node, 'Parent'); isDict(up) && !above.has(up); up = get(up, 'Parent')) { above.add(up); up.delete(N('Resources')); }
  if (isDict(form)) form.delete(N('XFA'));
  doc.catalog.delete(N('PageLabels')); // names such as "iv" count from the front, so they would now stand at other pages
  if (!gone.length) return;
  trim(stay);
  // What the file keeps about itself can show or name any page: a preview, the working copy of a design program, a signature, the page it was saved from.
  for (const k of ['Metadata', 'PieceInfo', 'Perms', 'SpiderInfo', 'Threads', 'DPartRoot']) doc.catalog.delete(N(k));
  if (isDict(names)) for (const k of ['IDS', 'URLS']) names.delete(N(k));
  const dr = get(form, 'DR'); if (isDict(dr)) { const own = doc.context.obj({}); for (const k of ['Font', 'Encoding']) if (dr.has(N(k))) own.set(N(k), dr.get(N(k))); form.set(N('DR'), own); }
  if (isDict(form) && lost.size) for (const f of doc.getForm().getFields()) {
    const w = f.acroField.getWidgets();
    if (w.length && w.every((x) => lost.has(x.dict))) doc.getForm().removeField(f);
    else for (let i = w.length - 1; i >= 0; i--) if (lost.has(w[i].dict)) f.acroField.removeWidget(i);
  }
  // Tags, answers to notes and fields of the same group can still lead to them.
  for (const x of kept) { const kids = get(x, 'Kids'); if (kids instanceof PDFArray) for (let i = kids.size() - 1; i >= 0; i--) if (lost.has(kids.lookup(i))) kids.remove(i); }
  lost.forEach(empty);
  // A tag belongs to the page that it or a tag above it names. Its words, summaries and pictures stay only where all of it is on pages that stay.
  const tags = tree(tagged, 'K'), met = new Set(tags.map((t) => t.o)), plan = ['Type', 'S', 'P', 'K', 'Pg', 'MCID', 'NS', 'Lang'];
  if (isDict(tagged)) tagged.delete(N('IDTree'));
  for (const [, o] of doc.context.enumerateIndirectObjects()) if (isDict(o) && refs.has(o.get(N('Pg'))) && !met.has(o)) empty(o); // tags that only an index lists
  for (const t of tags) { const note = get(t.o, 'Obj'), sure = kept.has(note) || lost.has(note); t.pg = t.o.get(N('Pg')) ?? t.up?.pg; t.goes = sure ? lost.has(note) : refs.has(t.pg); t.stays = !t.goes && (sure || !!t.pg); }
  for (const t of tags.reverse()) if (t.up) {
    t.up.stays ||= t.stays; t.up.goes ||= t.goes;
    if (!t.stays || t.goes) for (const k of t.o.keys()) if (!plan.includes(nameOf(k))) t.o.delete(k);
  }
  for (const p of gone) for (const [k] of p.node.entries()) if (!['Type', 'Parent', 'MediaBox', 'CropBox', 'Rotate'].includes(nameOf(k))) p.node.delete(k);
  // The names of layers that only a lost page had.
  const layers = get(get(doc.catalog, 'OCProperties'), 'OCGs'), seen = layers && reach(doc.context, stay.map((p) => p.node));
  if (layers instanceof PDFArray) for (let i = 0; i < layers.size(); i++) { const x = layers.lookup(i); if (!isDict(x) || seen.has(x)) continue; for (const k of x.keys()) if (nameOf(k) !== 'Type') x.delete(k); x.set(N('Name'), PDFString.of('Layer')); }
});
// The page that a place in the file leads to. Some programs write its number there, which is another page once pages go.
function aim(doc, d) {
  if (!(d instanceof PDFArray)) return null;
  const n = d.get(0), p = n instanceof PDFNumber && doc.getPages()[n.asNumber()];
  if (p) d.set(0, p.ref);
  return d.get(0);
}
// Where the names for places in the file lead: name -> page. Names for pages that go are taken out.
function places(doc, gone) {
  const all = new Map(), old = get(doc.catalog, 'Dests'), seen = new Set(), root = get(get(doc.catalog, 'Names'), 'Dests'), todo = [root], keep = [];
  const add = (k, v) => { const ref = aim(doc, isDict(v) ? get(v, 'D') : v); all.set(nameOf(k), ref); return !gone.has(ref); };
  if (isDict(old)) for (const [k] of old.entries()) if (!add(k, old.lookup(k))) old.delete(k);
  while (todo.length) {
    const o = todo.pop(), l = get(o, 'Names'), kids = get(o, 'Kids'); if (!isDict(o) || seen.has(o)) continue;
    seen.add(o);
    if (kids instanceof PDFArray) for (let i = kids.size() - 1; i >= 0; i--) todo.push(kids.lookup(i));
    if (l instanceof PDFArray) for (let i = 0; i + 1 < l.size(); i += 2) if (add(l.lookup(i), l.lookup(i + 1))) keep.push(l.get(i), l.get(i + 1));
  }
  // As one flat list, because the branches of the old one repeat their first and last name.
  if (isDict(root)) { root.delete(N('Kids')); root.delete(N('Limits')); root.set(N('Names'), doc.context.obj(keep)); }
  return all;
}
// Bookmarks to pages that go would keep their headings in the file. Other bookmarks below them move up.
function unmark(doc, gone) {
  const names = places(doc, gone), root = get(doc.catalog, 'Outlines'), seen = new Set(), count = (o) => get(o, 'Count')?.asNumber?.() ?? 0;
  const pageOf = (o) => { const a = get(o, 'A'), d = get(o, 'Dest') ?? (nameOf(get(a, 'S')) === 'GoTo' ? get(a, 'D') : null); return d instanceof PDFArray ? aim(doc, d) : d ? names.get(nameOf(d)) : null; };
  const link = (o, ref, kids) => {
    const n = kids.reduce((s, [, k]) => s + 1 + Math.max(0, count(k)), 0), set = (d, k, v) => { if (v) d.set(N(k), v); else d.delete(N(k)); };
    set(o, 'First', kids[0]?.[0]); set(o, 'Last', kids.at(-1)?.[0]); set(o, 'Count', n && PDFNumber.of(count(o) < 0 ? -n : n));
    kids.forEach(([, k], i) => { k.set(N('Parent'), ref); set(k, 'Prev', kids[i - 1]?.[0]); set(k, 'Next', kids[i + 1]?.[0]); });
  };
  const below = (o) => {
    const l = [];
    for (let ref = o.get(N('First')), next; ref; ref = next) {
      const k = doc.context.lookup(ref); if (!isDict(k) || seen.has(k)) break;
      seen.add(k); next = k.get(N('Next')); const kids = below(k);
      if (gone.has(pageOf(k))) l.push(...kids); else { link(k, ref, kids); l.push([ref, k]); }
    }
    return l;
  };
  if (isDict(root)) link(root, doc.catalog.get(N('Outlines')), below(root));
}
// Turns a page that was wiped into a picture of itself, in place, so that links to it still work.
export async function repaint(doc, page, c) {
  const { w, h } = visual(page), { node } = page;
  for (const k of ['MediaBox', 'CropBox']) node.set(N(k), doc.context.obj([0, 0, w, h]));
  node.set(N('Rotate'), PDFNumber.of(0)); node.set(N('Resources'), doc.context.obj({}));
  node.normalized = false; page.contentStream = undefined;
  page.drawImage(await picture(doc, c, 0.92), { x: 0, y: 0, width: w, height: h });
}
// After a black-out nothing else in the file may repeat the words. Bookmarks, tags, scripts, attached files and names for
// places can, so only what is needed to show the pages stays. Form fields have to be painted onto the pages before.
export async function scrub(doc) {
  const need = ['Type', 'Pages', 'Version', 'Extensions', 'PageLayout', 'ViewerPreferences', 'Lang', 'OutputIntents', 'OCProperties'];
  for (const [k] of doc.catalog.entries()) if (!need.includes(nameOf(k))) doc.catalog.delete(k);
  const layers = get(doc.catalog, 'OCProperties'), sets = get(layers, 'Configs');
  for (const x of [get(layers, 'D'), ...(sets instanceof PDFArray ? range(sets.size(), (i) => sets.lookup(i)) : [])]) if (isDict(x)) for (const k of ['Name', 'Creator', 'Order']) x.delete(N(k)); // headings in the list of layers
  for (const page of doc.getPages()) {
    for (const k of ['AA', 'AF', 'B']) page.node.delete(N(k));
    const own = notesOf(page), keep = own.filter((x) => !['FileAttachment', 'RichMedia', 'Screen', 'Movie', 'Sound', '3D'].includes(nameOf(get(x.dict, 'Subtype'))));
    if (keep.length < own.length) page.node.set(N('Annots'), doc.context.obj(keep.map((x) => x.ref)));
    for (const { dict } of keep) { dict.delete(N('AA')); dict.delete(N('AF')); if (nameOf(get(get(dict, 'A'), 'S')) === 'JavaScript') dict.delete(N('A')); }
  }
  return forget(doc);
}
export function comment(doc, page, [x1, y1], [x2, y2], words, color) {
  // Its own drawing of the icon, because not every program has one.
  const look = doc.context.register(doc.context.stream(`${color.map((c) => c.toFixed(3)).join(' ')} rg .23 .18 0 RG 1.4 w 1 1 18 18 re B 5 13.5 m 15 13.5 l 5 10 m 15 10 l 5 6.5 m 11 6.5 l S`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 20, 20] }));
  page.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Name: 'Comment', F: 4, AP: { N: look }, C: color, Rect: [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)], Contents: PDFHexString.fromText(words), M: PDFString.fromDate(new Date()) })));
}
// Puts the pages of a file in a new order. Pages that are left out are emptied, so nothing of them stays behind.
export const arrange = guard((doc, order) => {
  const all = doc.getPages(), want = new Set(order), gone = all.filter((_, i) => !want.has(i));
  wipe(doc, gone);
  if (gone.length) unmark(doc, new Set(gone.map((p) => p.ref)));
  const out = order.map((i) => (want.delete(i) ? all[i] : twin(doc, all[i]))); // copies come after the wiping, so they are as clean
  for (let i = all.length - 1; i >= 0; i--) doc.removePage(i);
  all.forEach((p) => doc.context.assign(p.ref, p.node));
  out.forEach((p, i) => doc.insertPage(i, p));
});
// What the copier has met. Things of the source file that a copied page must not bring along count as met, and as nothing.
class Fence extends Map {
  constructor(never, own) { super(); Object.assign(this, { never, own }); }
  has(k) { return super.has(k) || (this.never.has(k) && !this.own.has(k)); }
  get(k) { return super.has(k) ? super.get(k) : this.has(k) ? PDFNull : undefined; }
}
const READY = new WeakMap(); // source file -> its pages, notes, fields and tags, and how many fields were painted
// Said when form fields of the source files had to be painted.
export const painted = (...srcs) => srcs.some((x) => READY.get(x)?.n) && 'Form fields are now part of the pages. They stay visible but can no longer be changed.';
// Copies pages from another file. Links between the copied pages keep working, links to other pages go nowhere
// (without this the library would copy those other pages into the file, unseen). Form fields are painted onto the pages,
// because each one leads to all others and what is written in them.
export const bring = guard(async (doc, src, list) => {
  const pages = src.getPages(), seen = new Set(), want = new Set(list);
  if (!READY.has(src)) {
    const never = new Set([...pages.map((p) => p.ref), ...pages.flatMap(owned), ...[...tree(get(get(src.catalog, 'AcroForm'), 'Fields'), 'Kids'), ...tree(get(src.catalog, 'StructTreeRoot'), 'K')].map((t) => t.o)]);
    READY.set(src, { never, n: await flatten(src, { notes: false }) }); await src.flush();
  }
  if (want.size < pages.length) trim([...want].map((i) => pages[i]));
  for (const i of want) for (const k of ['B', 'DPart']) pages[i].node.delete(N(k)); // the way that an article or a print job takes through the file
  const own = new Set([...want].flatMap((i) => owned(pages[i]))); let copier;
  const start = () => { copier = PDFObjectCopier.for(src.context, doc.context); copier.traversedObjects = new Fence(READY.get(src).never, own); list.forEach((i) => copier.traversedObjects.set(pages[i].ref, doc.context.nextRef())); };
  start();
  return list.map((i) => {
    if (seen.has(i)) { start(); seen.clear(); }
    seen.add(i);
    const ref = copier.traversedObjects.get(pages[i].ref), node = copier.copy(pages[i].node);
    doc.context.assign(ref, node);
    return PDFPage.of(node, ref, doc);
  });
});
export async function part(src, list) { const doc = await PDFDocument.create({ updateMetadata: false }); (await bring(doc, src, list)).forEach((p) => doc.addPage(p)); return doc; }

/* ---------- drawing on pages ---------- */
export function box(page) {
  const m = page.getMediaBox(), c = page.getCropBox(), x = Math.max(m.x, c.x), y = Math.max(m.y, c.y), w = Math.min(m.x + m.width, c.x + c.width) - x, h = Math.min(m.y + m.height, c.y + c.height) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : { x: m.x, y: m.y, w: m.width, h: m.height };
}
export const turnOf = (page) => ((Math.round(page.getRotation().angle / 90) * 90) % 360 + 360) % 360;
// The page as a person sees it: its size, and the matrix from there (origin bottom left) to the page's own units.
export function visual(page) {
  const { x, y, w, h } = box(page), r = turnOf(page), side = r % 180 !== 0;
  const m = { 0: [1, 0, 0, 1, x, y], 90: [0, 1, -1, 0, x + w, y], 180: [-1, 0, 0, -1, x + w, y + h], 270: [0, -1, 1, 0, x, y + h] }[r];
  const back = { 0: [1, 0, 0, 1, -x, -y], 90: [0, -1, 1, 0, -y, x + w], 180: [-1, 0, 0, -1, x + w, y + h], 270: [0, 1, -1, 0, y + h, -x] }[r];
  return { w: side ? h : w, h: side ? w : h, m, back, at: (u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]] };
}
// Runs fn with the page set up so that it draws the way the page is seen, whatever its rotation and crop.
export async function on(page, fn, behind = false) {
  const v = visual(page);
  if (behind) page.getContentStream(false);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...v.m));
  await fn(v);
  page.pushOperators(popGraphicsState());
  if (behind) { const c = page.node.Contents(), last = c.size() - 1, ref = c.get(last); c.remove(last); c.insert(0, ref); page.contentStream = undefined; }
}
const STD = { sans: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'], serif: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'], mono: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique'] };
const CSS = { sans: 'Arial, "Segoe UI", "Yu Gothic", sans-serif', serif: '"Times New Roman", "Yu Mincho", serif', mono: '"Courier New", Consolas, monospace' };
// The built-in fonts silently write "?" for letters that they do not have.
export const canWrite = (font, s) => { const known = new Set(font.getCharacterSet()); return [...s].every((c) => c === '\n' || known.has(c.codePointAt(0))); };
export function writer(doc) {
  const fonts = new Map();
  return async (text, { size = 12, face = 'sans', bold = false, italic = false, color = '#000000' } = {}) => {
    const id = STD[face][(bold ? 1 : 0) + (italic ? 2 : 0)];
    if (!fonts.has(id)) fonts.set(id, await doc.embedFont(StandardFonts[id]));
    const font = fonts.get(id), s = text.replace(/\t/g, '    ');
    if (canWrite(font, s)) return { width: font.widthOfTextAtSize(s, size), draw: (page, x, y, { opacity = 1, angle = 0 } = {}) => page.drawText(s, { x, y, size, font, color: ink(color), opacity, rotate: degrees(angle) }) };
    // shortcut: letters outside the built-in PDF fonts go in as a sharp picture that cannot be selected, embed a font with fontkit when that matters.
    const k = 4, css = `${italic ? 'italic ' : ''}${bold ? 700 : 400} ${size * k}px ${CSS[face]}`, probe = canvas(1, 1).getContext('2d');
    probe.font = css;
    const m = probe.measureText(s), up = Math.ceil(Math.max(m.actualBoundingBoxAscent, size * k)), down = Math.ceil(Math.max(m.actualBoundingBoxDescent, size * k * 0.3)), c = canvas(Math.ceil(m.width) + k, up + down), g = c.getContext('2d');
    g.font = css; g.fillStyle = color; g.fillText(s, 0, up);
    const pic = await picture(doc, c), a = (angle) => (angle * Math.PI) / 180;
    return { width: m.width / k, draw: (page, x, y, { opacity = 1, angle = 0 } = {}) => page.drawImage(pic, { x: x + (down / k) * Math.sin(a(angle)), y: y - (down / k) * Math.cos(a(angle)), width: c.width / k, height: c.height / k, opacity, rotate: degrees(angle) }) };
  };
}
export async function picture(doc, c, jpeg = 0) { const b = new Uint8Array(await (await blobOf(c, jpeg ? 'image/jpeg' : 'image/png', jpeg || undefined)).arrayBuffer()); return jpeg ? doc.embedJpg(b) : doc.embedPng(b); }
// A page of its own that is only a picture.
export async function picturePage(doc, c, w, h, index, jpeg = 0.9) { const p = index === undefined ? doc.addPage([w, h]) : doc.insertPage(index, [w, h]); p.drawImage(await picture(doc, c, jpeg), { x: 0, y: 0, width: w, height: h }); return p; }

// Scales and moves what is on a page, together with its links, notes and form fields, onto a page of w × h.
export function refit(page, w, h, k, dx, dy) {
  const { node, doc } = page, { context } = doc, b = box(page), e = dx - b.x * k, f = dy - b.y * k, n = (x) => +x.toFixed(4);
  node.normalize();
  node.wrapContentStreams(context.register(context.stream(`q ${n(k)} 0 0 ${n(k)} ${n(e)} ${n(f)} cm ${n(b.x)} ${n(b.y)} ${n(b.w)} ${n(b.h)} re W n\n`)), context.register(context.stream('\nQ')));
  const move = (a) => { for (let i = 0; i < a.size(); i++) { const x = a.lookup(i); if (x instanceof PDFArray) move(x); else if (x instanceof PDFNumber) a.set(i, PDFNumber.of(n(x.asNumber() * k + (i % 2 ? f : e)))); } };
  for (const { dict } of notesOf(page)) for (const key of ['Rect', 'QuadPoints', 'Vertices', 'L', 'InkList', 'CL']) { const v = get(dict, key); if (v instanceof PDFArray) move(v); }
  for (const key of ['MediaBox', 'CropBox']) node.set(N(key), context.obj([0, 0, n(w), n(h)]));
  for (const key of ['BleedBox', 'TrimBox', 'ArtBox']) node.delete(N(key));
}
// The pages of src as pieces to place on sheets of doc: { w, h, draw(page, x, y, k) } in seen units. want: only these pages.
export async function pieces(doc, src, want) {
  await flatten(src);
  return Promise.all(src.getPages().map(async (p, i) => {
    if (want && !want.has(i)) return null;
    const v = visual(p), b = box(p), form = p.node.Contents() && await doc.embedPage(p, { left: b.x, bottom: b.y, right: b.x + b.w, top: b.y + b.h }, v.back);
    return { w: v.w, h: v.h, draw: (page, x, y, k) => { if (form) page.drawPage(form, { x, y, xScale: k, yScale: k }); } };
  }));
}

/* ---------- notes and forms ---------- */
const nums = (a) => (a instanceof PDFArray ? range(a.size(), (i) => a.lookup(i)?.asNumber?.() ?? 0) : null);
export const notesOf = (page) => { const a = page.node.Annots(); return a ? range(a.size(), (i) => ({ ref: a.get(i), dict: a.lookup(i) })).filter((x) => isDict(x.dict)) : []; };
// Paints form fields and notes onto the page, so they look the same everywhere and cannot be changed. Links stay.
export const flatten = guard(async (doc, { forms = true, notes = true } = {}) => {
  const has = doc.catalog.has(N('AcroForm'));
  let n = 0;
  const odd = new Map(); // fields without a look of their own, whose letters the built-in font lacks or that are too small for their text
  if (forms && has) {
    const form = doc.getForm(), font = form.getDefaultFont();
    for (const f of form.getFields()) {
      const bare = f.acroField.getWidgets().filter((w) => !get(get(w.dict, 'AP'), 'N')), own = () => { if (t) for (const w of bare) if (nums(get(w.dict, 'Rect'))) odd.set(w.dict, t); };
      let t = '';
      try {
        t = f.getText ? f.getText() ?? '' : f.setOptions ? f.getSelected().join(', ') : ''; if (!canWrite(font, t)) own();
        if (f.needsAppearancesUpdate()) f.defaultUpdateAppearances(font);
      } catch (e) { console.warn(e); own(); }
    }
  }
  await doc.flush();
  for (const page of doc.getPages()) {
    const keep = [], own = notesOf(page);
    for (const { ref, dict } of own) {
      const kind = nameOf(get(dict, 'Subtype')), field = kind === 'Widget', flags = get(dict, 'F')?.asNumber?.() ?? 0;
      if (kind === 'Link' || (field ? !forms : !notes)) { keep.push(ref); continue; }
      if (kind === 'Popup' || flags & 34) continue;
      if (odd.has(dict)) { const [x, y, , y2] = nums(get(dict, 'Rect')), size = clamp((y2 - y) * 0.65, 4, 12); (await writer(doc)(odd.get(dict), { size })).draw(page, x + 2, y + (y2 - y - size * 0.7) / 2); n++; continue; }
      let look = get(get(dict, 'AP'), 'N');
      if (isDict(look)) { const state = dict.get(N('AS')); look = state && look.lookup(state); }
      if (!(look instanceof PDFStream)) { if (!field) keep.push(ref); continue; }
      const r = nums(get(dict, 'Rect')), b = nums(get(look, 'BBox')) ?? [0, 0, 1, 1], m = nums(get(look, 'Matrix')) ?? [1, 0, 0, 1, 0, 0];
      const pts = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
      if (!r || !w || !h) continue;
      const sx = Math.abs(r[2] - r[0]) / w, sy = Math.abs(r[3] - r[1]) / h;
      look.dict.set(N('Type'), N('XObject')); look.dict.set(N('Subtype'), N('Form'));
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(sx, 0, 0, sy, Math.min(r[0], r[2]) - x0 * sx, Math.min(r[1], r[3]) - y0 * sy), drawObject(page.node.newXObject('Flat', doc.context.getObjectRef(look) ?? doc.context.register(look))), popGraphicsState());
      n++;
    }
    if (own.length) page.node.set(N('Annots'), doc.context.obj(keep));
  }
  if (forms && has) { doc.catalog.delete(N('AcroForm')); doc.formCache?.invalidate(); }
  return n;
});

/* ---------- pictures inside a file ---------- */
export const imagesOf = (doc) => doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && nameOf(get(o, 'Subtype')) === 'Image');
export function spaceOf(cs) {
  if (cs instanceof PDFName) return { name: { DeviceRGB: 'RGB', DeviceGray: 'Grey', DeviceCMYK: 'CMYK' }[nameOf(cs)] ?? nameOf(cs), n: { DeviceRGB: 3, DeviceGray: 1, DeviceCMYK: 4 }[nameOf(cs)] };
  if (!(cs instanceof PDFArray)) return { name: 'Not stated' };
  const kind = nameOf(cs.lookup(0));
  if (kind === 'ICCBased') { const n = get(cs.lookup(1), 'N')?.asNumber?.(); return { name: `${{ 1: 'Grey', 3: 'RGB', 4: 'CMYK' }[n] ?? 'Colour'} with a profile`, n }; }
  if (kind === 'Indexed') return { name: `Palette of ${spaceOf(cs.lookup(1)).name}` };
  if (kind === 'Separation') return { name: `Spot colour (${nameOf(cs.lookup(1))})` };
  return { name: { CalRGB: 'Calibrated RGB', CalGray: 'Calibrated grey', DeviceN: 'Spot colours' }[kind] ?? kind, n: { CalRGB: 3, CalGray: 1 }[kind] };
}
export function plain(o) {
  if (!(o instanceof PDFRawStream)) return o.getUnencodedContents();
  if (!o.contents.length) return o.contents;
  const d = decodePDFRawStream(o).decode(), l = get(o, 'DecodeParms'), parms = l instanceof PDFArray ? range(l.size(), (i) => l.lookup(i)) : [l], of = (p, k) => get(p, k)?.asNumber?.() ?? 1, at = parms.findIndex((p) => of(p, 'Predictor') > 1), p = parms[at];
  if (at < 0) return d;
  if (at < filtersOf(o).length - 1 || of(p, 'Predictor') < 10 || (get(p, 'BitsPerComponent') && of(p, 'BitsPerComponent') !== 8)) fail('This PDF packs its pages in a way that the app can\'t read.');
  const row = of(p, 'Columns') * of(p, 'Colors') + 1; if (!(row > 1 && row < 1e7)) fail('This PDF is damaged: one of its pages is packed in rows of an impossible length.');
  const whole = new Uint8Array(Math.ceil(d.length / row) * row); whole.set(d); // the last row may be cut short
  return unpredict(whole, of(p, 'Columns'), of(p, 'Colors'));
}
const filtersOf = (o) => { const f = get(o, 'Filter'); return f instanceof PDFArray ? range(f.size(), (i) => nameOf(f.lookup(i))) : f ? [nameOf(f)] : []; };
// PNG-style row prediction, which the library leaves in place.
export function unpredict(data, cols, comps) {
  const row = cols * comps, rows = Math.floor(data.length / (row + 1)), out = new Uint8Array(rows * row);
  for (let y = 0; y < rows; y++) {
    const kind = data[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= comps ? out[y * row + x - comps] : 0, b = y ? out[(y - 1) * row + x] : 0, c = y && x >= comps ? out[(y - 1) * row + x - comps] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      out[y * row + x] = data[y * (row + 1) + x + 1] + (kind === 0 ? 0 : kind === 1 ? a : kind === 2 ? b : kind === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
    }
  }
  return out;
}
// A picture of the file on a canvas, or null for the kinds that are left alone (CMYK, palettes, masks, 1 bit, JPEG 2000).
async function drawn(o) {
  const w = get(o, 'Width')?.asNumber(), h = get(o, 'Height')?.asNumber(), f = filtersOf(o), { n } = spaceOf(get(o, 'ColorSpace'));
  // Colors that count as clear, or that were mixed with the edge, do not survive a JPEG.
  if (!w || !h || Math.max(w, h) > 16384 || get(o, 'Decode') || get(o, 'Mask') || get(get(o, 'SMask'), 'Matte') || ![1, 3].includes(n) || get(o, 'BitsPerComponent')?.asNumber() !== 8) return null;
  const c = canvas(w, h), g = c.getContext('2d');
  if (f.length === 1 && f[0] === 'DCTDecode') { const bmp = await createImageBitmap(jpeg(o.contents, true).data).catch(() => null); if (!bmp) return null; g.drawImage(bmp, 0, 0, w, h); bmp.close(); return c; }
  if (f.some((x) => !['FlateDecode', 'ASCII85Decode', 'ASCIIHexDecode'].includes(x))) return null;
  const parms = get(o, 'DecodeParms'), p = isDict(parms) ? get(parms, 'Predictor')?.asNumber() ?? 1 : 1;
  if (parms instanceof PDFArray || p === 2) return null;
  let d = decodePDFRawStream(o).decode();
  if (p >= 10) d = unpredict(d, w, n);
  if (d.length < w * h * n) return null;
  const im = g.createImageData(w, h);
  for (let i = 0, j = 0; i < im.data.length; i += 4, j += n) { im.data[i] = d[j]; im.data[i + 1] = d[n === 3 ? j + 1 : j]; im.data[i + 2] = d[n === 3 ? j + 2 : j]; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  return c;
}
// Makes the pictures in a file smaller. Text and lines are not touched.
export async function squeeze(doc, { max, quality }, ctx) {
  const list = imagesOf(doc), masks = new Set(list.map(([, o]) => o.dict.get(N('SMask'))).filter(Boolean));
  let done = 0;
  for (const [n, [ref, o]] of list.entries()) {
    ctx?.progress(n / list.length, `Picture ${n + 1} of ${list.length}`);
    if (ctx?.signal?.aborted) return done;
    const c = masks.has(ref) ? null : await drawn(o).catch(() => null); // a damaged picture stays as it is
    if (!c) continue;
    const k = Math.min(1, max / Math.max(c.width, c.height)), s = k < 1 ? canvas(c.width * k, c.height * k) : c;
    if (s !== c) { const g = s.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height); }
    const data = new Uint8Array(await (await blobOf(s, 'image/jpeg', quality)).arrayBuffer());
    if (data.length >= o.contents.length * 0.95) continue;
    const dict = o.dict.clone(doc.context);
    for (const key of ['DecodeParms', 'Length']) dict.delete(N(key));
    dict.set(N('Filter'), N('DCTDecode')); dict.set(N('Width'), PDFNumber.of(s.width)); dict.set(N('Height'), PDFNumber.of(s.height));
    if (spaceOf(get(o, 'ColorSpace')).n !== 3) dict.set(N('ColorSpace'), N('DeviceRGB'));
    doc.context.assign(ref, PDFRawStream.of(dict, data));
    done++;
  }
  return done;
}

/* ---------- private details ---------- */
export async function forget(doc) {
  const { context } = doc;
  let n = 0;
  if (context.trailerInfo.Info) { n += context.lookup(context.trailerInfo.Info)?.entries?.().length ?? 0; delete context.trailerInfo.Info; }
  for (const [, o] of context.enumerateIndirectObjects()) {
    const d = o instanceof PDFStream ? o.dict : o;
    if (isDict(d)) for (const k of ['Metadata', 'PieceInfo', 'LastModified', 'Thumb']) if (d.has(N(k))) { d.delete(N(k)); n++; }
  }
  // Who wrote a note and when. In a form field T is the name of the field.
  for (const page of doc.getPages()) for (const { dict } of notesOf(page)) if (nameOf(get(dict, 'Subtype')) !== 'Widget') for (const k of ['T', 'M', 'CreationDate']) if (dict.has(N(k))) { dict.delete(N(k)); n++; }
  // Photos keep the camera, the place and a small copy of themselves inside their own data.
  for (const [ref, o] of imagesOf(doc)) if (filtersOf(o).join() === 'DCTDecode' && o.contents[0] === 0xff && o.contents[1] === 0xd8) {
    const { data, cut } = jpeg(o.contents, true);
    if (cut) { context.assign(ref, PDFRawStream.of(o.dict, new Uint8Array(await data.arrayBuffer()))); n++; }
  }
  return n;
}

/* ---------- see-through and marked watermarks ---------- */
function latin(chunks) { let s = ''; for (const b of chunks) for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; }
// Splits a content stream into { op, args, from, to } without understanding more of it than needed.
export function tokens(chunks) {
  const s = latin(chunks), list = [], re = /[\s\0]+|%[^\r\n]*|\(|<<|>>|<[\da-fA-F\s]*>|\/[^\s\0()<>[\]{}/%]*|[[\]{}]|[^\s\0()<>[\]{}/%]+/y;
  let from = 0, args = [];
  while (re.lastIndex < s.length) {
    const at = re.lastIndex, m = re.exec(s);
    if (!m) { re.lastIndex = at + 1; continue; }
    let t = m[0];
    if (t === '(') { // strings may hold further brackets
      let depth = 1, i = at + 1;
      for (; i < s.length && depth; i++) { if (s[i] === '\\') i++; else if (s[i] === '(') depth++; else if (s[i] === ')') depth--; }
      re.lastIndex = i; args.push(s.slice(at, i)); continue;
    }
    if (/^[\s\0%]/.test(t)) continue;
    if (/^[A-Za-z'"][\w*'"]*$/.test(t) && !/^(true|false|null)$/.test(t)) {
      if (t === 'BI') continue;
      if (t === 'ID') { const e = s.slice(re.lastIndex).search(/[\s\0]EI(?=[\s\0]|$)/); re.lastIndex = e < 0 ? s.length : re.lastIndex + e + 3; t = 'BI'; }
      list.push({ op: t, args, from, to: re.lastIndex }); from = re.lastIndex; args = [];
    } else args.push(t);
  }
  return { s, list };
}
// Takes out whole groups that are marked as a watermark, or that paint text or a picture see-through.
export function dropMarks(doc) {
  let n = 0;
  for (const page of doc.getPages()) {
    const own = notesOf(page), keep = own.filter((x) => nameOf(get(x.dict, 'Subtype')) !== 'Watermark');
    if (keep.length < own.length) { n += own.length - keep.length; page.node.set(N('Annots'), doc.context.obj(keep.map((x) => x.ref))); }
    const states = get(page.node.Resources(), 'ExtGState'), faint = (name) => { const g = states && get(states, name.slice(1)); return g && Math.min(get(g, 'ca')?.asNumber?.() ?? 1, get(g, 'CA')?.asNumber?.() ?? 1) < 0.95; };
    const { s, list } = tokens(spaced(contentOf(page))), stack = [], cut = [];
    for (const t of list) {
      if (t.op === 'q' || t.op === 'BDC' || t.op === 'BMC') stack.push({ op: t.op, from: t.from, mark: t.args[0] === '/Artifact' && /\/Watermark/.test(t.args.join(' ')), faint: false, size: 0 });
      else if (t.op === 'gs' && faint(t.args[0] ?? '')) { const q = stack.findLast((x) => x.op === 'q'); if (q) q.faint = true; }
      else if (['Tj', 'TJ', "'", '"', 'Do'].includes(t.op)) stack.forEach((x) => { x.size++; });
      else if (t.op === 'Q' || t.op === 'EMC') { const j = stack.findLastIndex((x) => (t.op === 'Q') === (x.op === 'q')); if (j < 0) continue; const [x] = stack.splice(j, 1); if (x.mark || (x.faint && x.size)) cut.push([x.from, t.to]); }
    }
    const outer = cut.filter(([a, b]) => !cut.some(([x, y]) => x <= a && y >= b && y - x > b - a)).sort((x, y) => x[0] - y[0]);
    if (!outer.length) continue;
    let left = '', at = 0;
    for (const [a, b] of outer) { left += `${s.slice(at, a)}\n`; at = b; }
    n += outer.length;
    page.node.set(N('Contents'), doc.context.register(doc.context.flateStream(Uint8Array.from(left + s.slice(at), (ch) => ch.charCodeAt(0)))));
    page.contentStream = undefined;
  }
  return n;
}

/* ---------- looking inside ---------- */
export function fontsOf(doc) {
  const all = new Map(); let seen;
  const look = (res, i, depth) => {
    if (!res || seen.has(res)) return; seen.add(res);
    const fonts = get(res, 'Font'), forms = get(res, 'XObject');
    if (isDict(fonts)) for (const [k] of fonts.entries()) {
      const d = fonts.lookup(k);
      if (!isDict(d)) continue;
      if (!all.has(d)) {
        const kid = get(d, 'DescendantFonts')?.lookup?.(0), desc = get(kid ?? d, 'FontDescriptor'), full = nameOf(get(d, 'BaseFont')) || 'Without a name', type = nameOf(get(kid ?? d, 'Subtype')), data = ['FontFile', 'FontFile2', 'FontFile3'].map((x) => get(desc, x)).find(Boolean);
        all.set(d, { name: full.replace(/^[A-Z]{6}\+/, ''), part: /^[A-Z]{6}\+/.test(full), type: { Type1: 'Type 1', Type3: 'Type 3', CIDFontType0: 'OpenType (CFF)', CIDFontType2: 'TrueType (Unicode)', MMType1: 'Multiple master' }[type] ?? type, inside: !!data || type === 'Type3', bytes: data?.contents?.length ?? 0, pages: new Set() });
      }
      all.get(d).pages.add(i + 1);
    }
    if (isDict(forms) && depth < 6) for (const [k] of forms.entries()) { const f = forms.lookup(k); if (f instanceof PDFStream && nameOf(get(f, 'Subtype')) === 'Form') look(get(f, 'Resources'), i, depth + 1); }
  };
  doc.getPages().forEach((p, i) => { seen = new Set(); look(p.node.Resources(), i, 0); });
  return [...all.values()];
}
// How many bytes each kind of content takes: [{ ref, kind, bytes, about }].
export function weights(doc) {
  const kind = new Map(), put = (o, k) => { if (o instanceof PDFStream && !kind.has(o)) kind.set(o, k); }, all = doc.context.enumerateIndirectObjects();
  for (const p of doc.getPages()) { const c = p.node.Contents(); (c instanceof PDFArray ? range(c.size(), (i) => c.lookup(i)) : [c]).forEach((x) => put(x, 'Text and drawings')); }
  for (const [, o] of all) {
    const d = o instanceof PDFStream ? o.dict : o, s = nameOf(get(o, 'Subtype')), t = nameOf(get(o, 'Type'));
    if (isDict(d)) for (const k of ['FontFile', 'FontFile2', 'FontFile3', 'ToUnicode', 'CIDToGIDMap']) put(get(d, k), 'Fonts');
    if (o instanceof PDFArray && nameOf(o.lookup(0)) === 'ICCBased') put(o.lookup(1), 'Colour profiles');
    put(o, { Image: 'Pictures', Form: 'Text and drawings', XML: 'Metadata' }[s] ?? { EmbeddedFile: 'Attached files', Metadata: 'Metadata' }[t]);
  }
  return all.map(([ref, o]) => ({ ref, kind: kind.get(o) ?? 'Structure', bytes: o instanceof PDFRawStream ? o.contents.length : o.sizeInBytes(), about: kind.get(o) === 'Pictures' ? `${get(o, 'Width')} × ${get(o, 'Height')} pixels` : '' }));
}

/* ---------- reading ---------- */
// Draws the chosen pages one after the other.
export async function* pictures(f, { pages = '', dpi = 150, password, background } = {}, ctx) {
  const doc = await openPdf(f, password);
  try {
    const list = pageList(pages, doc.numPages);
    for (const [n, i] of list.entries()) {
      ctx?.progress(n / list.length, `Page ${i + 1}`);
      if (ctx?.signal?.aborted) return;
      const page = await doc.getPage(i + 1), v = page.getViewport({ scale: 1 }), most = Math.min(16000 / Math.max(v.width, v.height), Math.sqrt(2.2e8 / (v.width * v.height)));
      yield { i, n, page, doc, w: v.width, h: v.height, count: doc.numPages, canvas: await renderPage(page, Math.min(dpi / 72, most), background) };
      page.cleanup();
    }
  } finally { doc.loadingTask.destroy(); }
}
// The lines of a page: { x, y (from the top), size, text }.
// x, y is where a line starts as seen. Its own direction is "ang"; "end" is measured along that direction.
export async function linesOf(page) {
  const { items, styles } = await page.getTextContent(), v = page.getViewport({ scale: 1 }), out = [];
  let line = null;
  for (const t of items) {
    if (t.str === undefined) continue;
    const [a, b, , , e, f] = t.transform, size = Math.hypot(a, b) || t.height, [x, y] = v.convertToViewportPoint(e, f), m = v.transform;
    const ang = Math.atan2(m[1] * a + m[3] * b, m[0] * a + m[2] * b), u = x * Math.cos(ang) + y * Math.sin(ang), w = y * Math.cos(ang) - x * Math.sin(ang);
    const same = line && Math.abs(line.ang - ang) < 0.05 && Math.abs(line.w - w) < Math.max(line.size, size) * 0.5 && u >= line.end - size * 1.5;
    if (!same && t.str.trim()) { line = { x, y, w, ang, turned: Math.abs(ang) > 0.03, size, text: '', end: u, bits: [], font: t.fontName, face: styles[t.fontName]?.fontFamily }; out.push(line); }
    if (!line) continue;
    if (t.str) {
      if (same && u - line.end > size * 0.2 && !/\s$/.test(line.text) && !/^\s/.test(t.str)) line.text += ' ';
      if (t.str.trim()) line.bits.push({ x, text: t.str });
      line.text += t.str; line.end = Math.max(line.end, u + t.width); line.size = Math.max(line.size, size);
    }
    if (t.hasEOL) line = null;
  }
  return out.map((l) => ({ ...l, text: l.text.trimEnd() })).filter((l) => l.text.trim());
}
// As plain text. "layout" keeps columns apart with spaces.
export async function textOf(page, layout = false) {
  const l = await linesOf(page);
  if (!layout) return l.map((x, i) => (i && x.y - l[i - 1].y > Math.max(x.size, l[i - 1].size) * 1.9 ? `\n${x.text}` : x.text)).join('\n');
  const w = clamp(sum(l.map((x) => (x.end - x.x) / Math.max(1, x.text.length))) / Math.max(1, l.length), 3, 12), rows = [];
  for (const x of [...l].sort((a, b) => a.y - b.y || a.x - b.x)) { const r = rows.at(-1); if (r && Math.abs(r.y - x.y) < x.size * 0.5) r.bits.push(...x.bits); else rows.push({ y: x.y, size: x.size, bits: [...x.bits] }); }
  return rows.map((r, i) => {
    let s = '';
    for (const b of r.bits.sort((p, q) => p.x - q.x)) s = s.padEnd(Math.max(s ? s.length + 1 : 0, Math.round(b.x / w))) + b.text;
    return i && r.y - rows[i - 1].y > r.size * 1.9 ? `\n${s}` : s;
  }).join('\n');
}
