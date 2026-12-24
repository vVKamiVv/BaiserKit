// Word, Excel and PowerPoint files as HTML pages, ready for htmlToPdf. Nothing in the files is run.
import { b64, bytesOf, clamp, deutf8, esc, fail, h, num, range, size, UserError } from './lib.js';

const MAX = 2 ** 28;
// The files in a ZIP by name. A small one can hold far more than the memory does, so the sizes are added up first.
export async function unzip(f, want = () => true) {
  const { unzipSync } = await import('fflate'); let total = 0;
  try { return unzipSync(await bytesOf(f), { filter: (e) => want(e.name) && ((total += Math.max(e.originalSize, e.size)) <= MAX || fail(`Unpacked, "${f.name}" would be more than ${size(MAX)}, which is too much for this tool.`)) }); } catch (e) { if (e instanceof UserError) throw e; return fail(`"${f.name}" could not be opened. Old Office files (.doc, .xls, .ppt) and files with a password do not work.`); }
}
async function open(f, main) {
  const z = await unzip(f, (n) => /\.(?:xml|rels|png|jpe?g|gif|bmp|svg|webp)$/i.test(n));
  if (!z[main]) fail(`"${f.name}" is not the right kind of file.`);
  const xml = (p) => (z[p] ? new DOMParser().parseFromString(deutf8(z[p]), 'application/xml') : null);
  // Links are written as in a web address, so "image 1.png" may stand there as "image%201.png".
  const target = (t, dir) => { try { const p = new URL(t, `http://x/${dir}/`).pathname.slice(1); return z[p] ? p : decodeURIComponent(p); } catch { return t; } };
  const rels = (p) => { const out = {}, i = p.lastIndexOf('/'), dir = p.slice(0, i); for (const r of xml(`${dir}/_rels/${p.slice(i + 1)}.rels`)?.querySelectorAll('Relationship') ?? []) { const t = r.getAttribute('Target'); out[r.getAttribute('Id')] = { type: (r.getAttribute('Type') ?? '').split('/').pop(), path: r.getAttribute('TargetMode') === 'External' ? t : target(t, dir) }; } return out; };
  const pic = (p) => { const e = p?.split('.').pop().toLowerCase(), type = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', bmp: 'bmp', svg: 'svg+xml', webp: 'webp' }[e]; return z[p] && type ? `data:image/${type};base64,${b64(z[p])}` : ''; };
  return { xml, rels, pic };
}
// Office XML is full of prefixes that differ between programs, so look elements up by their bare name.
const all = (el, name) => [...(el?.getElementsByTagNameNS('*', name) ?? [])];
const first = (el, name) => el?.getElementsByTagNameNS('*', name)[0];
const kid = (el, ...path) => path.reduce((e, n) => [...(e?.children ?? [])].find((c) => c.localName === n), el);
const kids = (el, name) => [...(el?.children ?? [])].filter((c) => c.localName === name);
const at = (el, name) => el?.getAttribute(name) ?? undefined;

/* ---------- Word ---------- */
export async function docxHtml(f) {
  // docx-preview unpacks without a limit, so it gets the files as they are after the check above.
  const { zipSync } = await import('fflate'), { renderAsync } = await import('docx-preview'), body = h('div'), style = h('div'), plain = zipSync(await unzip(f), { level: 0 });
  try { await renderAsync(new Blob([plain]), body, style, { inWrapper: false, useBase64URL: true, ignoreLastRenderedPageBreak: true, experimental: true }); } catch { fail(`"${f.name}" could not be opened. It has to be a .docx file without a password.`); }
  const pages = [...body.querySelectorAll('section.docx')], s = pages[0]?.style;
  if (!s) fail('This document is empty.');
  const page = { w: s.width || '595.3pt', h: s.minHeight || '841.9pt', m: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map((x) => x || '56pt') };
  // The margins move to the printed page, so long sections break between pages by themselves.
  pages.forEach((p, i) => { p.removeAttribute('style'); if (i) p.style.breakBefore = 'page'; });
  return { body: style.innerHTML + body.innerHTML, css: `@page{size:${page.w} ${page.h};margin:${page.m.join(' ')}}section.docx{padding:0!important;margin:0!important;width:auto!important;min-height:0!important;box-shadow:none!important;background:none!important;overflow:visible!important}` };
}

/* ---------- Excel ---------- */
const BUILT_IN = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 14: 'yyyy-mm-dd', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy-mm-dd h:mm', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss', 49: '@' };
const NUMBER = /[#0?][#0?,]*(?:\.[#0?]*)?,*(?:E[+-]0+)?/; // commas after the last digit divide by a thousand each
const PIECE = new RegExp(`"([^"]*)"|\\\\(.)|_.|\\*.|${NUMBER.source}`, 'g');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function format(v, code = 'General', old = false) {
  code = code.slice(0, 255); // Excel's own limit
  if (code === 'General' || code === '@' || !Number.isFinite(v)) return Number.isFinite(v) ? String(+v.toPrecision(11)) : String(v);
  const parts = code.split(';'), part = v < 0 && parts[1] ? parts[1] : v === 0 && parts[2] ? parts[2] : parts[0], bare = part.replace(/"[^"]*"|\\.|_.|\*./g, '').replace(/\[(?!(?:h+|m+|s+)\])[^\]]*\]/gi, '');
  if (/[ymdhs]/i.test(bare) && !/[#?0]/.test(bare.replace(/s\.0+/gi, ''))) { // "0.00 USD" with a bare D is a number
    const p2 = (x) => String(x).padStart(2, '0'), secs = Math.round(v * 86400), d = new Date(Math.round((v + (old ? 1462 : v < 60 ? 1 : 0) - 25569) * 86400) * 1000), am = /am\/pm|a\/p/i.test(bare), H = d.getUTCHours(), hh = am ? H % 12 || 12 : H;
    let time = false;
    return part.replace(/\[(?!(?:h+|m+|s+)\])[^\]]*\]/gi, '').replace(/"([^"]*)"|\\(.)|_.|\*.|\[(h+|m+|s+)\]|am\/pm|a\/p|y+|m+|d+|h+|s+(\.0+)?/gi, (t, q, e, long, frac, i, s) => {
      if (q !== undefined || e) return q ?? e;
      if (long) { if (/h/i.test(long)) time = true; return String(Math.floor(secs / { h: 3600, m: 60, s: 1 }[long[0].toLowerCase()])).padStart(long.length, '0'); }
      const k = t[0].toLowerCase(), n = t.length;
      if (/^a/i.test(t)) return H < 12 ? 'AM' : 'PM';
      if (k === 'y') return n > 2 ? d.getUTCFullYear() : p2(d.getUTCFullYear() % 100);
      if (k === 'd') return n > 3 ? DAYS[d.getUTCDay()] : n === 3 ? DAYS[d.getUTCDay()].slice(0, 3) : n === 2 ? p2(d.getUTCDate()) : d.getUTCDate();
      if (k === 'h') { time = true; return n > 1 ? p2(hh) : hh; }
      if (k === 's') { time = false; return n > 1 ? p2(d.getUTCSeconds()) : d.getUTCSeconds(); }
      if (k === 'm') { if (time || /^\W*s/i.test(s.slice(i + n))) { time = false; return n > 1 ? p2(d.getUTCMinutes()) : d.getUTCMinutes(); } const m = d.getUTCMonth(); return n > 3 ? MONTHS[m] : n === 3 ? MONTHS[m].slice(0, 3) : n === 2 ? p2(m + 1) : m + 1; }
      return '';
    });
  }
  const body = bare.match(NUMBER)?.[0];
  if (!body) return part.replace(/"([^"]*)"|\\(.)|_.|\*./g, (_, q, e) => q ?? e ?? '');
  const x = (Math.abs(v) * (bare.includes('%') ? 100 : 1)) / 1000 ** (body.match(/,+(?=\.|$)/g) ?? []).join('').length, dec = body.match(/\.([#0?]*)/)?.[1] ?? '';
  const text = /E/.test(body) ? x.toExponential(dec.length).replace(/e([+-])(\d)$/, 'E$10$2').replace('e', 'E') : x.toLocaleString('en-US', { useGrouping: /,[#0?]/.test(body), minimumFractionDigits: (dec.match(/0/g) ?? []).length, maximumFractionDigits: dec.length, minimumIntegerDigits: Math.max(1, (body.split('.')[0].match(/0/g) ?? []).length) });
  let put = false; const out = part.replace(/\[\$([^\]-]*)[^\]]*\]/g, '$1').replace(/\[[^\]]*\]/g, '').replace(PIECE, (t, q, e) => { if (q !== undefined || e) return q ?? e; if (/^[_*]/.test(t)) return ''; if (put) return t; put = true; return text; });
  return v < 0 && !parts[1] ? `-${out}` : out;
}
const OUTSIDE = 'This workbook has a cell outside of its sheet, so it is probably damaged.';
const colOf = (ref) => { const x = [...(ref.match(/^[A-Z]{1,3}/)?.[0] ?? fail(OUTSIDE))].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1; return x < 2 ** 14 ? x : fail(OUTSIDE); };
export async function workbook(f) {
  const o = await open(f, 'xl/workbook.xml'), book = o.xml('xl/workbook.xml'), rel = o.rels('xl/workbook.xml'), old = /^(1|true)$/.test(at(first(book, 'workbookPr'), 'date1904') ?? '');
  const runs = (el) => all(el, 't').filter((t) => t.parentElement.localName !== 'rPh').map((t) => t.textContent).join('').replace(/_x([\da-f]{4})_/gi, (_, x) => String.fromCharCode(parseInt(x, 16))); // how Excel writes letters that XML can't hold
  const shared = all(o.xml(Object.values(rel).find((r) => r.type === 'sharedStrings')?.path ?? 'xl/sharedStrings.xml'), 'si').map(runs);
  const st = o.xml('xl/styles.xml'), codes = Object.fromEntries(all(st, 'numFmt').map((n) => [at(n, 'numFmtId'), at(n, 'formatCode')])), rgb = (c) => { const v = at(c, 'rgb') ?? ''; return /^[\da-f]{6,8}$/i.test(v) ? `#${v.slice(-6)}` : ''; }, on = (el) => !!el && !/^(?:0|false)$/.test(at(el, 'val') ?? '');
  const fonts = kids(first(st, 'fonts'), 'font').map((x) => ({ bold: on(kid(x, 'b')), italic: on(kid(x, 'i')), color: rgb(kid(x, 'color')) })), fills = kids(first(st, 'fills'), 'fill').map((x) => rgb(first(x, 'fgColor')));
  const looks = kids(first(st, 'cellXfs'), 'xf').map((x) => ({ code: codes[at(x, 'numFmtId')] ?? BUILT_IN[at(x, 'numFmtId')] ?? 'General', ...fonts[at(x, 'fontId')], fill: fills[at(x, 'fillId')], align: at(kid(x, 'alignment'), 'horizontal') }));
  let total = 0;
  return all(book, 'sheet').filter((s) => !/hidden/i.test(at(s, 'state') ?? '')).map((s) => {
    const id = [...s.attributes].find((a) => a.localName === 'id' && a.name !== 'sheetId')?.value, doc = o.xml(rel[id]?.path), cells = new Map();
    let rows = 0, cols = 0;
    all(first(doc, 'sheetData'), 'row').forEach((r, ri) => {
      const y = +(at(r, 'r') ?? ri + 1) - 1; if (!(y >= 0 && y < 2 ** 20)) fail(OUTSIDE);
      kids(r, 'c').forEach((c, ci) => {
        const x = at(c, 'r') ? colOf(at(c, 'r')) : ci, t = at(c, 't') ?? 'n', raw = kid(c, 'v')?.textContent, look = looks[at(c, 's') ?? 0] ?? {};
        const text = t === 's' ? shared[raw] ?? '' : t === 'inlineStr' ? runs(c) : raw === undefined ? '' : t === 'b' ? (raw === '1' ? 'TRUE' : 'FALSE') : t === 'n' ? format(+raw, look.code, old) : raw;
        if (text === '' && !look.fill) return;
        if ((total += text.length + 16) > 2 ** 26) fail('This workbook has more cells or more text than the app can show at once.');
        cells.set(`${y},${x}`, { text, right: t === 'n', look }); rows = Math.max(rows, y + 1); cols = Math.max(cols, x + 1);
      });
    });
    const merges = all(doc, 'mergeCell').map((m) => (at(m, 'ref') ?? '').split(':')).filter((m) => m.length === 2 && m.every((x) => /^[A-Z]+\d+$/.test(x))).map(([a, b]) => { const y = +a.match(/\d+/)[0] - 1, x = colOf(a); return { x, y, w: colOf(b) - x + 1, h: +b.match(/\d+/)[0] - y }; });
    const widths = {}; let room = cols; // columns that are listed twice only cost time
    all(doc, 'col').slice(0, 2 ** 14).forEach((c) => { for (let i = Math.max(1, +at(c, 'min') || 1); i <= Math.min(+at(c, 'max'), cols) && room-- > 0; i++) widths[i - 1] = /^(1|true)$/.test(at(c, 'hidden') ?? '') ? 0 : +at(c, 'width'); });
    return { name: at(s, 'name'), rows, cols, cells, merges, widths };
  });
}
export async function xlsxHtml(f, { grid = true, title = true } = {}) {
  const sheets = (await workbook(f)).filter((s) => s.rows);
  if (!sheets.length) fail('This workbook has no filled cells.');
  if (sheets.some((s) => s.rows * s.cols > 400_000)) fail('This workbook is too large to print. Split it, or save the part you need as a new file.');
  const body = sheets.map((s, n) => {
    const covered = new Set(), span = {}, list = range(s.cols).filter((x) => s.widths[x] !== 0);
    let room = s.rows * s.cols; // Merged cells never lie over each other, so together they can't be more than the sheet.
    for (const m of s.merges) { room -= Math.max(0, Math.min(m.h, s.rows - m.y)) * Math.max(0, Math.min(m.w, s.cols - m.x)); if (room < 0) break; span[`${m.y},${m.x}`] = m; for (let y = m.y; y < Math.min(m.y + m.h, s.rows); y++) for (let x = m.x; x < Math.min(m.x + m.w, s.cols); x++) if (y !== m.y || x !== m.x) covered.add(`${y},${x}`); }
    const cell = (y, x) => {
      const k = `${y},${x}`, c = s.cells.get(k), m = span[k], l = c?.look ?? {};
      if (covered.has(k)) return '';
      const css = [l.bold && 'font-weight:700', l.italic && 'font-style:italic', l.color && `color:${l.color}`, l.fill && `background:${l.fill}`, `text-align:${['left', 'center', 'right'].includes(l.align) ? l.align : c?.right ? 'right' : 'left'}`].filter(Boolean).join(';');
      return `<td style="${css}"${m ? ` colspan="${Math.min(m.w, s.cols - x)}" rowspan="${Math.min(m.h, s.rows - y)}"` : ''}>${esc(c?.text ?? '')}</td>`;
    };
    return `<section${n ? ' style="break-before:page"' : ''}>${title ? `<h2>${esc(s.name)}</h2>` : ''}<table><colgroup>${list.map((x) => `<col style="${s.widths[x] ? `min-width:${num(s.widths[x] * 5.2, 1)}pt` : ''}">`).join('')}</colgroup>${range(s.rows, (y) => `<tr>${list.map((x) => cell(y, x)).join('')}</tr>`).join('')}</table></section>`;
  }).join('');
  return { body, css: `body{font-size:9pt}h2{font-size:12pt;margin:0 0 6pt}td{padding:2pt 5pt;vertical-align:bottom;white-space:pre-wrap;${grid ? 'border:.5pt solid #bbb' : ''}}tr{break-inside:avoid}` };
}

/* ---------- PowerPoint ---------- */
const PT = 12700;
export async function pptxHtml(f) {
  const o = await open(f, 'ppt/presentation.xml'), pres = o.xml('ppt/presentation.xml'), rel = o.rels('ppt/presentation.xml'), W = +at(first(pres, 'sldSz'), 'cx') / PT, H = +at(first(pres, 'sldSz'), 'cy') / PT, ids = all(first(pres, 'sldIdLst'), 'sldId').map((s) => [...s.attributes].find((a) => a.localName === 'id' && a.prefix)?.value);
  const slides = ids.map((id) => rel[id]?.path).filter(Boolean).map((path) => {
    const parts = [path], rels = [o.rels(path)];
    for (const type of ['slideLayout', 'slideMaster', 'theme']) { const next = Object.values(rels.at(-1)).find((r) => r.type === type)?.path; if (!next) break; parts.push(next); rels.push(o.rels(next)); }
    const docs = parts.map(o.xml), master = docs[2], scheme = {}, map = first(master, 'clrMap');
    for (const c of kid(first(docs[3], 'clrScheme'))?.children ?? []) scheme[c.localName] = at(c.children[0], 'lastClr') ?? at(c.children[0], 'val');
    const themeFont = { mj: at(kid(first(docs[3], 'majorFont'), 'latin'), 'typeface'), mn: at(kid(first(docs[3], 'minorFont'), 'latin'), 'typeface') };
    const paint = (el) => { // a fill element to a CSS colour
      const c = [...(el?.children ?? [])].find((x) => /Clr$/.test(x.localName));
      if (!c) return '';
      const key = at(c, 'val'), hex = c.localName === 'srgbClr' ? key : c.localName === 'sysClr' ? at(c, 'lastClr') : c.localName === 'schemeClr' ? scheme[at(map, key) ?? { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }[key] ?? key] : '';
      if (!/^[\da-f]{6}$/i.test(hex ?? '')) return '';
      const part = (n) => { const v = at(kid(c, n), 'val'); return v === undefined ? undefined : +v / 100000; }, mod = part('lumMod') ?? 1, off = part('lumOff') ?? 0, shade = part('shade') ?? 1, tint = part('tint') ?? 1;
      const rgb = [0, 2, 4].map((i) => { let v = parseInt(hex.slice(i, i + 2), 16) / 255; v = v * mod + off; v *= shade; v = 1 - (1 - v) * tint; return Math.round(clamp(v, 0, 1) * 255); });
      return `rgba(${rgb.join(',')},${part('alpha') ?? 1})`;
    };
    const fill = (pr, level) => {
      const s = kid(pr, 'solidFill'), g = kid(pr, 'gradFill'), b = kid(pr, 'blipFill');
      if (s) return paint(s);
      if (g) { const stops = kids(kid(g, 'gsLst'), 'gs').map((x) => `${paint(x)} ${+at(x, 'pos') / 1000}%`).filter((x) => x[0] !== ' '); return stops.length > 1 ? `linear-gradient(${90 + +(at(kid(g, 'lin'), 'ang') ?? 5400000) / 60000}deg,${stops.join(',')})` : ''; }
      if (b) { const src = image(b, level); return src && `url("${src}") center/100% 100% no-repeat`; }
      return '';
    };
    const image = (el, level) => { const b = first(el, 'blip'), id = [...(b?.attributes ?? [])].find((a) => a.localName === 'embed')?.value; return o.pic(rels[level][id]?.path); };
    // Placeholders take their place and text size from the layout or the master.
    const like = (sp) => { const ph = first(kid(sp, 'nvSpPr'), 'ph') ?? first(kid(sp, 'nvPicPr'), 'ph'); if (!ph) return []; const type = at(ph, 'type') ?? 'body', idx = at(ph, 'idx'), same = (t) => t === type || (/itle/i.test(t) && /itle/i.test(type) && !/sub/i.test(t + type)); return docs.slice(1, 3).flatMap((d) => { const l = all(d, 'ph'), hit = (idx && l.find((x) => at(x, 'idx') === idx)) || l.find((x) => same(at(x, 'type') ?? 'body')); return hit ? [hit.closest('*|sp') ?? hit.parentElement.parentElement.parentElement] : []; }); };
    const place = (x) => { const off = kid(x, 'off'), ext = kid(x, 'ext'); return off && ext ? { x: +at(off, 'x') / PT, y: +at(off, 'y') / PT, w: +at(ext, 'cx') / PT, h: +at(ext, 'cy') / PT, r: +(at(x, 'rot') ?? 0) / 60000, fx: at(x, 'flipH') === '1', fy: at(x, 'flipV') === '1' } : null; };
    const words = (body, ups, kind) => {
      const listStyle = (l) => [body, ...ups.map((u) => kid(u, 'txBody'))].map((b) => kid(b, 'lstStyle', `lvl${l}pPr`)).concat(kid(first(master, 'txStyles'), { title: 'titleStyle', body: 'bodyStyle' }[kind] ?? 'otherStyle', `lvl${l}pPr`)).filter(Boolean);
      const shrink = +(at(first(kid(body, 'bodyPr'), 'normAutofit'), 'fontScale') ?? 100000) / 100000, marks = {};
      return kids(body, 'p').map((p) => {
        const pr = kid(p, 'pPr'), lvl = +(at(pr, 'lvl') ?? 0) + 1, from = [pr, ...listStyle(lvl)].filter(Boolean), pick = (name) => from.map((x) => at(x, name)).find((x) => x !== undefined), def = from.map((x) => kid(x, 'defRPr')).filter(Boolean);
        const run = (r, text) => {
          const chain = [kid(r, 'rPr'), ...def].filter(Boolean), val = (n) => chain.map((x) => at(x, n)).find((x) => x !== undefined), face = chain.map((x) => at(kid(x, 'latin'), 'typeface')).find(Boolean) ?? themeFont.mn ?? '', color = chain.map((x) => paint(kid(x, 'solidFill'))).find(Boolean), base = +(val('baseline') ?? 0);
          const css = [`font-size:${((+(val('sz') ?? 1800) / 100) * shrink * (base ? 0.66 : 1)).toFixed(1)}pt`, /^(1|true)$/.test(val('b') ?? '') && 'font-weight:700', /^(1|true)$/.test(val('i') ?? '') && 'font-style:italic', (val('u') ?? 'none') !== 'none' && 'text-decoration:underline', val('cap') === 'all' && 'text-transform:uppercase', color && `color:${color}`, base && `vertical-align:${base > 0 ? 'super' : 'sub'}`, `font-family:'${(face.startsWith('+') ? themeFont[face.slice(1, 3)] : face)?.replace(/[^\p{L}\d .-]/gu, '') ?? ''}',Calibri,Arial,sans-serif`].filter(Boolean).join(';');
          return `<span style="${esc(css)}">${esc(text)}</span>`;
        };
        const out = [...p.children].map((r) => (r.localName === 'br' ? '<br>' : ['r', 'fld'].includes(r.localName) ? run(r, kid(r, 't')?.textContent ?? '') : '')).join('');
        const mark = from.map((x) => kid(x, 'buNone') ?? kid(x, 'buChar') ?? kid(x, 'buAutoNum')).find(Boolean), auto = mark?.localName === 'buAutoNum';
        marks[lvl] = auto && out ? (marks[lvl] ?? 0) + 1 : 0;
        const bullet = out && mark && mark.localName !== 'buNone' ? run(kid(p, 'r'), `${auto ? `${marks[lvl]}.` : /[\u2022\u2013\u2014\-*o]/.test(at(mark, 'char')) ? at(mark, 'char') : '•'} `) : '';
        const line = at(kid(from.map((x) => kid(x, 'lnSpc')).find(Boolean), 'spcPct'), 'val'), before = at(kid(from.map((x) => kid(x, 'spcBef')).find(Boolean), 'spcPts'), 'val');
        return `<p style="margin:${before ? +before / 100 : 0}pt 0 0;padding-left:${+(pick('marL') ?? 0) / PT}pt;text-indent:${bullet ? +(pick('indent') ?? 0) / PT : 0}pt;text-align:${{ ctr: 'center', r: 'right', just: 'justify' }[pick('algn')] ?? 'left'};line-height:${line ? (+line / 100000) * 1.2 : 1.2}">${bullet}${out || run(kid(p, 'endParaRPr') ? p : null, '\u00a0')}</p>`;
      }).join('');
    };
    const css = (b, more = '') => `left:${b.x.toFixed(2)}pt;top:${b.y.toFixed(2)}pt;width:${b.w.toFixed(2)}pt;height:${b.h.toFixed(2)}pt;${b.r || b.fx || b.fy ? `transform:rotate(${b.r}deg) scale(${b.fx ? -1 : 1},${b.fy ? -1 : 1});` : ''}${more}`;
    function draw(tree, level, t) {
      return [...(tree?.children ?? [])].map((el) => {
        const pr = kid(el, 'spPr') ?? kid(el, 'grpSpPr'), ups = like(el), own = place(kid(pr, 'xfrm') ?? kid(el, 'xfrm')) ?? ups.map((u) => place(kid(u, 'spPr', 'xfrm'))).find(Boolean);
        if (el.localName === 'AlternateContent') return draw(kid(el, 'Fallback') ?? kid(el, 'Choice'), level, t);
        if (!own) return '';
        const b = { ...own, x: t.x + (own.x - t.cx) * t.kx, y: t.y + (own.y - t.cy) * t.ky, w: own.w * t.kx, h: own.h * t.ky };
        if (el.localName === 'grpSp') { const x = kid(pr, 'xfrm'), co = kid(x, 'chOff'), ce = kid(x, 'chExt'), cw = +at(ce, 'cx') / PT, ch = +at(ce, 'cy') / PT; return draw(el, level, { x: b.x, y: b.y, cx: +at(co, 'x') / PT, cy: +at(co, 'y') / PT, kx: cw ? b.w / cw : 1, ky: ch ? b.h / ch : 1 }); }
        const isPh = !!first(kid(el, 'nvSpPr'), 'ph');
        if (level && isPh) return ''; // sample text of layouts and masters
        const ln = kid(pr, 'ln'), stroke = ln && !kid(ln, 'noFill') ? paint(kid(ln, 'solidFill')) : '', edge = stroke ? `${Math.max(0.5, +(at(ln, 'w') ?? 9525) / PT)}pt solid ${stroke}` : '', shape = at(kid(pr, 'prstGeom'), 'prst');
        if (el.localName === 'pic') { const src = image(kid(el, 'blipFill'), level), c = kid(el, 'blipFill', 'srcRect'), s = (k) => +(at(c, k) ?? 0) / 100000, w = 1 - s('l') - s('r'), ht = 1 - s('t') - s('b'); return src ? `<div style="${css(b, `overflow:hidden;${shape === 'ellipse' ? 'border-radius:50%;' : ''}`)}"><img src="${src}" style="position:absolute;max-width:none;width:${100 / w}%;height:${100 / ht}%;left:${(-s('l') / w) * 100}%;top:${(-s('t') / ht) * 100}%"></div>` : ''; }
        if (el.localName === 'graphicFrame') {
          const tbl = first(el, 'tbl');
          if (!tbl) return '';
          const ws = all(tbl, 'gridCol').map((c) => +at(c, 'w') / PT);
          return `<table style="${css({ ...b, h: 0 }, 'height:auto;table-layout:fixed;')}"><colgroup>${ws.map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>${kids(tbl, 'tr').map((r) => `<tr style="height:${+at(r, 'h') / PT}pt">${kids(r, 'tc').map((c) => ([at(c, 'hMerge'), at(c, 'vMerge')].some((x) => /^(1|true)$/.test(x ?? '')) ? '' : `<td colspan="${+(at(c, 'gridSpan') ?? 1)}" rowspan="${+(at(c, 'rowSpan') ?? 1)}" style="border:.75pt solid #999;padding:3.6pt 7.2pt;vertical-align:${{ ctr: 'middle', b: 'bottom' }[at(kid(c, 'tcPr'), 'anchor')] ?? 'top'};background:${esc(fill(kid(c, 'tcPr'), level))}">${words(kid(c, 'txBody'), [], 'other')}</td>`)).join('')}</tr>`).join('')}</table>`;
        }
        if (el.localName === 'cxnSp' || /^(straightConnector1|line)$/.test(shape)) return `<svg style="${css(b)}overflow:visible" viewBox="0 0 ${b.w || 1} ${b.h || 1}" preserveAspectRatio="none"><line x1="0" y1="0" x2="${b.w}" y2="${b.h}" stroke="${stroke || '#666'}" stroke-width="${Math.max(0.75, +(at(ln, 'w') ?? 9525) / PT)}"/></svg>`;
        if (el.localName !== 'sp') return '';
        const body = kid(el, 'txBody'), bp = [kid(body, 'bodyPr'), ...ups.map((u) => kid(u, 'txBody', 'bodyPr'))].filter(Boolean), v = (n) => bp.map((x) => at(x, n)).find((x) => x !== undefined), inset = ['tIns', 'rIns', 'bIns', 'lIns'].map((k, i) => +(v(k) ?? [45720, 91440][i % 2]) / PT), type = at(first(kid(el, 'nvSpPr'), 'ph'), 'type') ?? (isPh ? 'body' : ''), kind = /itle$/i.test(type) && type !== 'subTitle' ? 'title' : isPh ? 'body' : 'other';
        const refFill = !kid(pr, 'noFill') && !fill(pr, level) ? paint(kid(el, 'style', 'fillRef')) : '', skin = esc(fill(pr, level) || (+(at(kid(el, 'style', 'fillRef'), 'idx') ?? 0) ? refFill : '')), clip = { triangle: '50% 0,100% 100%,0 100%', rtTriangle: '0 0,100% 100%,0 100%', diamond: '50% 0,100% 50%,50% 100%,0 50%', rightArrow: '0 25%,65% 25%,65% 0,100% 50%,65% 100%,65% 75%,0 75%', leftArrow: '100% 25%,35% 25%,35% 0,0 50%,35% 100%,35% 75%,100% 75%', chevron: '0 0,75% 0,100% 50%,75% 100%,0 100%,25% 50%', homePlate: '0 0,80% 0,100% 50%,80% 100%,0 100%', hexagon: '25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%', parallelogram: '25% 0,100% 0,75% 100%,0 100%' }[shape];
        const round = shape === 'ellipse' ? '50%' : shape === 'roundRect' ? `${(Math.min(b.w, b.h) * 0.1667).toFixed(1)}pt` : '0';
        const fontColor = paint(kid(el, 'style', 'fontRef'));
        return `<div style="${css(b, `display:flex;flex-direction:column;justify-content:${{ ctr: 'center', b: 'flex-end' }[v('anchor')] ?? 'flex-start'};padding:${inset.map((x) => `${x}pt`).join(' ')};border-radius:${round};${edge && !clip ? `border:${edge};` : ''}${!clip && skin ? `background:${skin};` : ''}${fontColor ? `color:${fontColor};` : ''}`)}">${clip && skin ? `<div style="position:absolute;inset:0;background:${skin};clip-path:polygon(${clip})"></div>` : ''}${body ? `<div style="position:relative${b.fx || b.fy ? `;transform:scale(${b.fx ? -1 : 1},${b.fy ? -1 : 1})` : ''}">${words(body, ups, kind)}</div>` : ''}</div>`;
      }).join('');
    }
    const flat = { x: 0, y: 0, cx: 0, cy: 0, kx: 1, ky: 1 }, back = docs.slice(0, 3).map((d, i) => { const bg = first(d, 'bg'); return bg && (fill(kid(bg, 'bgPr'), i) || paint(kid(bg, 'bgRef'))); }).find(Boolean) || '#fff', tree = (d) => first(d, 'spTree'), color = scheme[at(map, 'tx1') ?? 'dk1'];
    const lower = docs.slice(1, 3).map((d, i) => ({ d, i: i + 1 })).reverse().filter(({ i }) => i !== 2 || at(docs[1]?.documentElement, 'showMasterSp') !== '0');
    return `<section style="background:${esc(back)};${color ? `color:#${color}` : ''}">${lower.map(({ d, i }) => draw(tree(d), i, flat)).join('')}${draw(tree(docs[0]), 0, flat)}</section>`;
  });
  if (!slides.length) fail('This presentation has no slides.');
  return { count: slides.length, body: slides.join(''), css: `@page{size:${W}pt ${H}pt;margin:0}body{font-size:18pt}section{position:relative;width:${W}pt;height:${H}pt;overflow:hidden;break-after:page}section:last-child{break-after:auto}section>*{position:absolute}` };
}
