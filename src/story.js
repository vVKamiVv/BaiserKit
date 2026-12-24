// Stories as pages for a book: an HTML file, such as the Archive of Our Own (AO3) gives out, or an EPUB. Nothing in the files is run or loaded from the internet.
import { b64, clean, deutf8, fail, htmlToPdf } from './lib.js';
import { textOf } from './bytes.js';
import { unzip } from './office.js';

const PIC = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', bmp: 'bmp', svg: 'svg+xml', webp: 'webp' };
// EPUB pages are XML, where <title/> is complete. An HTML reader would take all that follows for the title.
const read = (s) => new DOMParser().parseFromString(s.replace(/<(?!(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b)([a-z][\w:-]*)(\s[^<>]*?)?\/>/gi, '<$1$2></$1>'), 'text/html');

// One page of the file as HTML. pic(address) gives a picture as a data address or nothing, sheet(address) the text of a style sheet.
function part(d, pic, sheet, tale) {
  for (const g of d.querySelectorAll('svg')) { const i = g.querySelector('image'), img = i && d.createElement('img'); if (img) { img.setAttribute('src', i.getAttribute('href') ?? i.getAttribute('xlink:href') ?? ''); g.replaceWith(img); } } // the usual way to show a cover
  for (const i of d.querySelectorAll('img')) { const src = i.getAttribute('src') ?? '', data = /^data:/i.test(src) ? src : pic(src); i.removeAttribute('srcset'); if (data) i.setAttribute('src', data); else { tale.lost++; i.replaceWith(i.alt); } }
  for (const l of d.querySelectorAll('link[rel~="stylesheet" i], style')) { tale.css.add(l.localName === 'style' ? l.textContent : sheet(l.getAttribute('href') ?? '')); l.remove(); }
  // AO3 puts the title below the tags. In a book it has a page of its own.
  const title = d.querySelector('#preface h1'), by = d.querySelector('#preface .byline');
  if (title) { const page = d.createElement('div'); page.className = 'book-title'; page.append(title, by ?? ''); d.querySelector('#preface').before(page); }
  return `<section class="book-part">${d.body.innerHTML}</section>`;
}

async function epub(f, tale) {
  const z = await unzip(f), xml = (p) => z[p] && new DOMParser().parseFromString(deutf8(z[p]), 'application/xml'), all = (d, n) => [...d.getElementsByTagNameNS('*', n)];
  const to = (href, from) => { try { return decodeURIComponent(new URL(href, `http://x/${from.split('/').map(encodeURIComponent).join('/')}`).pathname.slice(1)); } catch { return ''; } };
  const box = xml('META-INF/container.xml'), main = box && all(box, 'rootfile')[0]?.getAttribute('full-path'), pack = main && xml(main);
  if (!pack) fail(`"${f.name}" is not a complete EPUB.`);
  const locked = xml('META-INF/encryption.xml');
  if (locked && all(locked, 'CipherReference').some((x) => /html?$/i.test(x.getAttribute('URI')))) fail(`"${f.name}" is copy-protected, so only the program that it was bought for can read it.`);
  const items = new Map(all(pack, 'item').map((i) => [i.getAttribute('id'), i])), out = [];
  for (const ref of all(pack, 'itemref')) {
    const i = items.get(ref.getAttribute('idref')); if (!i || ref.getAttribute('linear') === 'no' || /\bnav\b/.test(i.getAttribute('properties'))) continue; // its contents list has no page numbers
    const p = to(i.getAttribute('href'), main); if (!z[p]) fail(`"${f.name}" is damaged: "${p}" is missing in it.`);
    out.push(part(read(deutf8(z[p])), (src) => { const q = to(src, p), type = PIC[q.split('.').pop().toLowerCase()]; return z[q] && type && `data:image/${type};base64,${b64(z[q])}`; }, (href) => { const q = to(href, p); return z[q] ? deutf8(z[q]) : ''; }, tale));
  }
  return out;
}

// What storyPdf needs, and lost: how many pictures are not in the file.
export async function story(f) {
  const tale = { css: new Set(), lost: 0 }, parts = /\.epub$/i.test(f.name) ? await epub(f, tale) : [part(read(await textOf(f)), () => '', () => '', tale)];
  const body = await clean(parts.join('')), d = read(body);
  if (!d.body.textContent.trim() && !d.querySelector('img')) fail(`"${f.name}" has no text in it.`);
  return { body, lost: tale.lost, css: [...tale.css].join('\n').replace(/@page[^{]*\{[^}]*\}/gi, '').replace(/<\//g, '<\\/') };
}

// w and h of a page in points, m: its margin in mm. The file's own style stays for things like italics and centred lines, but not for the letters, their size and the colours.
export function storyPdf(tale, { font, size, line, margin }, w, h, name) {
  const css = `body{text-align:justify}
html{font-size:${size}pt!important;writing-mode:horizontal-tb!important}html,body{margin:0!important;padding:0!important;width:auto!important;height:auto!important}
body,div,section,article,p,li,dl,dt,dd,blockquote{font-size:1rem!important;line-height:${line}!important;orphans:2;widows:2}html,body,body *{color:#000!important;background:none!important}
body,body :not(pre,code,kbd,samp,tt){font-family:${font}!important}a{text-decoration:none!important}img{max-width:100%!important;max-height:${h / 72 * 25.4 - 2 * margin - 12}mm!important;height:auto!important}
#chapters,#chapters .userstuff{padding:0!important}.meta dl.tags{text-align:left}.meta .tags dd{margin:-${line}rem 0 0 8rem!important}
.book-part+.book-part,#chapters,#afterword,#chapters h2.heading{break-before:page!important}.book-title{break-after:page;text-align:center;padding-top:30%}.book-title h1{font-size:2rem;margin:0 0 1rem}
@page{margin:${margin}mm;@bottom-center{content:counter(page);font:.8rem ${font};color:#000}}@page:first{@bottom-center{content:none}}`;
  // The file's style is in a block of its own, so that a broken one can't swallow this one.
  return htmlToPdf(`<style>${tale.css}</style>${tale.body}`, name, { css, paper: `${w}pt ${h}pt`, margin });
}
