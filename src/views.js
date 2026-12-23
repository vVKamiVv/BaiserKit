// Result views that several tools share: diffs, highlighted code, charts, text editors.
import { btn, esc, file, h, num, save, sum, textBar } from './lib.js';

/* ---------- diff ---------- */
const DIFF_CSS = { add: 'color-mix(in srgb, var(--good) 24%, transparent)', del: 'color-mix(in srgb, var(--bad) 28%, transparent)' };
const mark = (tag, text) => h(tag, { style: { background: DIFF_CSS[tag === 'ins' ? 'add' : 'del'], textDecoration: tag === 'ins' ? 'none' : 'line-through' } }, text);
export async function diffView(a, b, mode = 'lines', { ignoreCase = false, ignoreSpace = false } = {}) {
  const D = await import('diff');
  if (mode !== 'lines') {
    const list = (mode === 'words' ? D.diffWordsWithSpace : D.diffChars)(a, b, { ignoreCase });
    const added = sum(list.filter((x) => x.added).map((x) => x.value.length)), gone = sum(list.filter((x) => x.removed).map((x) => x.value.length));
    return h('div', {}, h('p', { class: 'note' }, added || gone ? `${num(added)} characters added, ${num(gone)} removed` : 'The two texts are the same.'),
      h('pre', { class: 'text-out' }, list.map((x) => (x.added ? mark('ins', x.value) : x.removed ? mark('del', x.value) : x.value))));
  }
  const list = D.diffLines(a.replace(/\r\n/g, '\n'), b.replace(/\r\n/g, '\n'), { ignoreCase, ignoreWhitespace: ignoreSpace });
  const lines = (s) => s.replace(/\n$/, '').split('\n');
  let l = 0, r = 0, add = 0, del = 0;
  const body = [];
  const row = (n1, n2, sign, content) => h('tr', { style: { background: sign === '+' ? DIFF_CSS.add : sign === '-' ? DIFF_CSS.del : '' } }, h('td', { class: 'muted' }, n1), h('td', { class: 'muted' }, n2), h('td', {}, sign), h('td', { style: { whiteSpace: 'pre-wrap', maxWidth: 'none' } }, content));
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.removed && list[i + 1]?.added) {
      // A changed block: pair the lines up and point out the words that differ.
      const old = lines(p.value), now = lines(list[i + 1].value);
      old.forEach((s, k) => { del++; body.push(row(++l, '', '-', now[k] === undefined ? s : D.diffWordsWithSpace(s, now[k]).filter((x) => !x.added).map((x) => (x.removed ? h('b', {}, x.value) : x.value)))); });
      now.forEach((s, k) => { add++; body.push(row('', ++r, '+', old[k] === undefined ? s : D.diffWordsWithSpace(old[k], s).filter((x) => !x.removed).map((x) => (x.added ? h('b', {}, x.value) : x.value)))); });
      i++;
    } else for (const s of lines(p.value)) {
      if (p.added) { add++; body.push(row('', ++r, '+', s)); } else if (p.removed) { del++; body.push(row(++l, '', '-', s)); } else body.push(row(++l, ++r, ' ', s));
    }
  }
  return h('div', {}, h('p', { class: 'note' }, add || del ? `${add} line${add === 1 ? '' : 's'} added, ${del} removed` : 'The two texts are the same.'),
    h('div', { class: 'table-wrap', tabIndex: 0 }, h('table', { class: 'table mono' }, h('tbody', {}, body.slice(0, 5000)))),
    body.length > 5000 && h('small', { class: 'muted' }, 'Showing the first 5,000 lines.'),
    h('div', { class: 'copyrow', style: { marginTop: '.4rem' } }, btn('Save as patch', () => save(file(D.createPatch('text', a, b), 'changes.patch', 'text/plain')), { class: 'btn small' })));
}

/* ---------- highlighted code ---------- */
const HL = { kw: '--accent-ink', str: '--good', num: '--gold', com: '--muted', name: '--gold' };
export async function highlight(text, lang) {
  const hljs = (await import('highlight')).default;
  const r = lang && lang !== 'auto' && hljs.getLanguage(lang) ? hljs.highlight(text, { language: lang }) : hljs.highlightAuto(text);
  return { html: r.value, lang: r.language };
}
export const HL_CSS = (c = (k) => `var(${HL[k]})`) => `.hljs-keyword,.hljs-selector-tag,.hljs-tag,.hljs-literal,.hljs-built_in{color:${c('kw')}}.hljs-string,.hljs-attr-value,.hljs-regexp,.hljs-addition{color:${c('str')}}.hljs-number,.hljs-attr,.hljs-attribute,.hljs-symbol,.hljs-variable{color:${c('num')}}.hljs-comment,.hljs-quote,.hljs-meta{color:${c('com')}}.hljs-title,.hljs-name,.hljs-section,.hljs-type,.hljs-class{color:${c('name')}}`;
export async function codeView(text, lang, name = 'result.txt') {
  const pre = h('pre', { class: 'text-out', tabIndex: 0 });
  if (text.length < 200_000) pre.innerHTML = (await highlight(text, lang)).html; else pre.textContent = text;
  return h('div', { class: 'field' }, h('style', {}, HL_CSS()), pre, textBar(text, name));
}

/* ---------- charts: plain SVG, one or more series ---------- */
const COLORS = ['#d92b6b', '#3f8fd2', '#c98a1b', '#2f9e6e', '#8a63d2', '#c2571a', '#1f9aa8', '#7a7f8c'];
const nice = (max) => { const p = 10 ** Math.floor(Math.log10(max || 1)); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= max) ?? max; };
const short = (n) => (Math.abs(n) >= 1e9 ? `${num(n / 1e9, 1)}B` : Math.abs(n) >= 1e6 ? `${num(n / 1e6, 2)}M` : Math.abs(n) >= 1e4 ? `${num(n / 1e3, 1)}k` : num(n, 2));
export function chartSvg({ kind, labels = [], series, points, title = '', w = 860, h: ht = 420 }) {
  const L = 62, R = 18, T = title ? 42 : 18, B = 52, iw = w - L - R, ih = ht - T - B;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${ht}" width="${w}" height="${ht}" font-family="'Space Grotesk','Segoe UI',sans-serif" font-size="12" role="img" aria-label="${esc(title || `${kind} chart`)}"><rect width="${w}" height="${ht}" fill="#ffffff"/>`];
  if (title) out.push(`<text x="${L}" y="24" font-size="16" font-weight="700" fill="#111114">${esc(title)}</text>`);
  if (kind === 'pie') {
    const vals = series[0].values.map((v) => Math.max(0, v || 0)), total = sum(vals) || 1, cx = ht / 2 + 20, cy = T + ih / 2 + 10, r = ih / 2;
    let a = -Math.PI / 2;
    vals.forEach((v, i) => {
      const b = a + (v / total) * 2 * Math.PI, pt = (t) => `${(cx + r * Math.cos(t)).toFixed(2)} ${(cy + r * Math.sin(t)).toFixed(2)}`;
      out.push(v / total > 0.99999 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${COLORS[0]}"/>` : `<path d="M${cx} ${cy}L${pt(a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(b)}Z" fill="${COLORS[i % COLORS.length]}" stroke="#fff" stroke-width="2"><title>${esc(labels[i])}: ${num(v)}</title></path>`);
      if (i < 16) out.push(`<rect x="${cx + r + 40}" y="${T + 8 + i * 21}" width="12" height="12" fill="${COLORS[i % COLORS.length]}"/><text x="${cx + r + 60}" y="${T + 18 + i * 21}" fill="#33323a">${esc(String(labels[i]).slice(0, 34))} · ${num((v / total) * 100, 1)}%</text>`);
      a = b;
    });
    return `${out.join('')}</svg>`;
  }
  const ys = points ? points.map((p) => p[1]) : series.flatMap((s) => s.values).filter(Number.isFinite);
  const most = (l) => l.reduce((a, b) => Math.max(a, b)), least = (l) => l.reduce((a, b) => Math.min(a, b)), hi = most([0, ...ys]), lo = least([0, ...ys]), step = nice((hi - lo) / 5 || 1), top = Math.ceil(hi / step) * step || 1, bot = Math.floor(lo / step) * step;
  const y = (v) => T + ih - ((v - bot) / (top - bot)) * ih;
  for (let v = bot; v <= top + step / 1e6; v += step) out.push(`<line x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}" stroke="${Math.abs(v) < step / 1e6 ? '#8a8892' : '#e4e1da'}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" fill="#56555d">${short(v)}</text>`);
  if (points) {
    const xs = points.map((p) => p[0]), x0 = least(xs), x1 = most(xs), x = (v) => L + ((v - x0) / (x1 - x0 || 1)) * iw;
    for (let i = 0; i <= 5; i++) { const v = x0 + ((x1 - x0) * i) / 5; out.push(`<text x="${x(v)}" y="${T + ih + 20}" text-anchor="middle" fill="#56555d">${short(v)}</text>`); }
    points.slice(0, 5000).forEach((p) => out.push(`<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="4" fill="${COLORS[0]}" fill-opacity=".65"><title>${num(p[0])}, ${num(p[1])}</title></circle>`));
    return `${out.join('')}</svg>`;
  }
  const n = labels.length, slot = iw / Math.max(1, n), every = Math.ceil(n / Math.max(1, Math.floor(iw / 74)));
  labels.forEach((l, i) => { if (i % every === 0) out.push(`<text x="${L + slot * (i + 0.5)}" y="${T + ih + 20}" text-anchor="middle" fill="#56555d">${esc(String(l).slice(0, Math.max(12, Math.floor((slot * every) / 8))))}</text>`); });
  series.forEach((s, k) => {
    const c = COLORS[k % COLORS.length];
    if (kind === 'bar') {
      const bw = Math.max(1, (slot * (n > 60 ? 0.95 : 0.72)) / series.length);
      s.values.forEach((v, i) => { if (Number.isFinite(v)) out.push(`<rect x="${(L + slot * (i + 0.5) - (bw * series.length) / 2 + bw * k).toFixed(1)}" y="${Math.min(y(v), y(0)).toFixed(1)}" width="${Math.max(0.6, bw - (series.length > 1 ? 1 : 0)).toFixed(1)}" height="${Math.abs(y(v) - y(0)).toFixed(1)}" fill="${c}"><title>${esc(labels[i])}: ${num(v)}</title></rect>`); });
    } else {
      const pts = s.values.map((v, i) => [L + slot * (i + 0.5), y(v)]).filter((p) => Number.isFinite(p[1])).map((p) => p.map((q) => q.toFixed(1)).join(' '));
      if (kind === 'area' && pts.length) out.push(`<path d="M${pts[0].split(' ')[0]} ${y(0)}L${pts.join('L')}L${pts.at(-1).split(' ')[0]} ${y(0)}Z" fill="${c}" fill-opacity=".2"/>`);
      if (pts.length) out.push(`<path d="M${pts.join('L')}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>`);
      if (n <= 60) s.values.forEach((v, i) => { if (Number.isFinite(v)) out.push(`<circle cx="${(L + slot * (i + 0.5)).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5" fill="${c}"><title>${esc(labels[i])}: ${num(v)}</title></circle>`); });
    }
  });
  if (series.length > 1) series.forEach((s, k) => out.push(`<rect x="${L + k * 150}" y="${ht - 18}" width="12" height="12" fill="${COLORS[k % COLORS.length]}"/><text x="${L + 18 + k * 150}" y="${ht - 8}" fill="#33323a">${esc(s.name.slice(0, 18))}</text>`));
  return `${out.join('')}</svg>`;
}
export function chart(spec) {
  const svg = chartSvg(spec);
  const el = h('div', { class: 'stage', style: { padding: 0 } });
  el.innerHTML = svg; // labels are escaped in chartSvg
  const png = async () => {
    const { loadImage, encode } = await import('./lib.js');
    save(await encode(await loadImage(file(svg, 'chart.svg'), (spec.w ?? 860) * 2), 'png', 100, 'chart'));
  };
  return h('div', { class: 'field' }, el, spec.note && h('small', { class: 'muted' }, spec.note), h('div', { class: 'copyrow' }, btn('Save PNG', png, { class: 'btn small' }), btn('Save SVG', () => save(file(svg, 'chart.svg')), { class: 'btn small' })));
}

/* ---------- CSS generator preview ---------- */
export function cssPreview(css, box, { selector = '.box', label = '', bg = '' } = {}) {
  const el = h('div', { style: { width: '240px', height: '150px', display: 'grid', placeItems: 'center', ...box } }, label);
  el.style.cssText += css;
  const wrap = h('div', { class: 'stage' }, el);
  if (bg) wrap.style.background = bg;
  return { $: 'parts', list: [wrap, { $: 'text', value: `${selector} {\n${css.trim().split(/;\s*(?![^(]*\))/).filter(Boolean).map((l) => `  ${l.trim()};`).join('\n')}\n}`, name: 'style.css' }] };
}
