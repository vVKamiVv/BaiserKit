// Where every page of a book goes on the paper, as plain numbers. The preview, the PDF and the tests all use the same ones.
import { editPdf, fail, newPdf, num, range } from './lib.js';

export const mm = (x) => (x * 72) / 25.4;
const HAIR = 0.5;

// Where the holes for sewing are, from the bottom of the paper.
export const holesAt = (o) => range(o.holes, (i) => o.edge + (i * (o.H - 2 * o.edge)) / (o.holes - 1));

// pages: [{ w, h }]. o, in points: W and H of the paper (wide), m (white edge), g (space at the fold), t (thickness of a sheet), edge (to the first hole).
// Also per (sheets in a section, 0: all in one), rtl, holes (0: none), marks.
// Gives a list of sheets, outermost first: { s (section), i (place in it), of, front, back }. A side is { pages: [{ p, x, y, k }], marks: [{ x, y, w, h }], two: [left page, right page] }.
export function layOut(pages, o) {
  const all = Math.ceil(pages.length / 4), n = o.per ? Math.ceil(all / o.per) : 1, mid = o.W / 2;
  const count = (s) => Math.floor(all / n) + (s < all % n); // sections of nearly the same size, so that none is left with a single sheet
  // Inside a folded section every sheet sticks out a little further than the one around it, and trimming cuts that off. So its pages sit closer to the fold.
  const w = mid - o.m - o.g - (count(0) - 1) * o.t, h = o.H - 2 * o.m, sheets = [];
  if (w < mm(10) || h < mm(10)) fail('The white edges are too big for this paper.');
  if (o.holes && o.edge * 2 >= o.H - mm(10)) fail('The first hole is too far from the edge for this paper.');
  for (let s = 0, first = 0; s < n; s++) {
    const of = count(s), last = first + 4 * of - 1;
    for (let i = 0; i < of; i++) {
      const gap = o.g + (of - 1 - i) * o.t;
      const side = (a, b) => {
        const two = o.rtl ? [b, a] : [a, b];
        return { marks: [], two, pages: two.flatMap((p, right) => {
          if (!pages[p]) return [];
          const k = Math.min(w / pages[p].w, h / pages[p].h), pw = pages[p].w * k, ph = pages[p].h * k;
          return [{ p, k, x: (right ? mid + gap : mid - gap - w) + (w - pw) / 2, y: (o.H - ph) / 2 }];
        }) };
      };
      sheets.push({ s, i, of, front: side(last - 2 * i, first + 2 * i), back: side(first + 2 * i + 1, last - 2 * i - 1) });
      if (!o.marks) continue;
      const { front, back } = sheets.at(-1), across = (y) => ({ x: mid - mm(2), y: y - HAIR / 2, w: mm(4), h: HAIR });
      front.marks.push(...[mm(5), o.H - mm(10)].map((y) => ({ x: mid - HAIR / 2, y, w: HAIR, h: mm(5) }))); // fold here
      if (!i && !o.per) front.marks.push(...[0.25, 0.75].map((y) => across(y * o.H))); // staples
      if (!i && n > 1) { const step = Math.min(mm(6), (o.H - mm(40)) / n); front.marks.push({ x: mid - mm(1), y: o.H - mm(20) - (s + 1) * step, w: mm(2), h: step }); } // stairs down the spine
      if (i === of - 1 && o.holes) back.marks.push(...holesAt(o).map(across));
    }
    first = last + 1;
  }
  return sheets;
}

const black = async () => (await import('pdf-lib')).rgb(0, 0, 0);
async function done(out, name) {
  out.catalog.getOrCreateViewerPreferences().setPrintScaling('None'); // the pages have the size of the paper already
  return (await import('./pdf.js')).finish(out, name);
}
// The sides as a PDF, one after another. A turned side stands on its head.
export async function printable(f, sides, o, name) {
  const P = await import('./pdf.js'), { concatTransformationMatrix, popGraphicsState, pushGraphicsState } = await import('pdf-lib'), color = await black();
  const out = await newPdf(), all = await P.pieces(out, await editPdf(f), new Set(sides.flatMap((s) => s.pages.map((x) => x.p))));
  for (const s of sides) {
    const page = out.addPage([o.W, o.H]);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...(s.turned ? [-1, 0, 0, -1, o.W, o.H] : [1, 0, 0, 1, 0, 0])));
    for (const { p, x, y, k } of s.pages) all[p].draw(page, x, y, k);
    for (const { x, y, w, h } of s.marks) page.drawRectangle({ x, y, width: w, height: h, color });
    page.pushOperators(popGraphicsState());
  }
  return done(out, name);
}
// A sheet to fold and lay into a section, with a mark for every hole.
export async function holeTemplate(o, name) {
  const P = await import('./pdf.js'), color = await black(), out = await newPdf(), write = P.writer(out), page = out.addPage([o.W, o.H]), mid = o.W / 2;
  page.drawLine({ start: { x: mid, y: 0 }, end: { x: mid, y: o.H }, thickness: HAIR, color, dashArray: [6, 4] });
  for (const y of holesAt(o)) {
    page.drawLine({ start: { x: mid - mm(6), y }, end: { x: mid + mm(6), y }, thickness: HAIR, color });
    (await write(`${num((o.H - y) / mm(1), 1)} mm`, { size: 9 })).draw(page, mid + mm(8), y - 3);
  }
  for (const [i, s] of ['Hole template', 'Print this at 100% and fold it along the dashed line.', 'Lay it into the middle of a section, with the top at the top.', 'Push a needle through every mark.'].entries()) (await write(s, { size: i ? 10 : 14, bold: !i })).draw(page, mm(15), o.H - mm(25) - i * 18);
  for (const x of [mid - mm(20), mid + mm(14)]) (await write('Top', { size: 9 })).draw(page, x, o.H - mm(8));
  return done(out, name);
}
