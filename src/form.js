// Draws any tool from its definition: fields on one side, live result on the other.
import { blame, btn, clamp, clock, copy, ext, file as makeFile, h, num, openPdf, own, pageList, renderPage, save, size, textBar, toast, useBtn, UserError, zip } from './lib.js';
import { textOf } from './bytes.js';

export function accepts(accept, f) {
  return accept.split(',').some((a) => {
    a = a.trim();
    if (a === '*') return true;
    if (a.startsWith('.')) return f.name.toLowerCase().endsWith(a);
    if (a.endsWith('/*')) return f.type.startsWith(a.slice(0, -1));
    return f.type === a;
  });
}
const FILE_TYPES = new Set(['file', 'files']);
let ids = 0;

/* ---------- fields ---------- */
const field = (def, control, extra) => {
  const id = `f${++ids}`;
  control.id = id;
  return h('div', { class: 'field' }, h('label', { htmlFor: id }, def.label), control, extra, def.hint && h('small', {}, def.hint));
};
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString(); };

const makers = {
  text: (d, on) => { const i = h('input', { type: 'text', placeholder: d.ex, spellcheck: false, value: d.def ?? '', oninput: on }); return { el: field(d, i), get: () => i.value || d.ex, set: (v) => { i.value = v; }, example: () => !i.value && d.ex }; },
  pass: (d, on) => { const i = h('input', { type: 'password', autocomplete: 'off', value: d.def ?? '', oninput: on }); return { el: field(d, i), get: () => i.value }; },
  num: (d, on) => { const i = h('input', { type: 'number', value: d.def ?? '', min: d.min, max: d.max, step: d.step ?? 'any', oninput: on }); return { el: field(d, i), get: () => (i.value === '' ? NaN : +i.value) }; },
  date: (d, on) => { const i = h('input', { type: 'date', value: d.def ?? today().slice(0, 10), oninput: on }); return { el: field(d, i), get: () => i.value }; },
  time: (d, on) => { const i = h('input', { type: 'time', value: d.def ?? '09:00', oninput: on }); return { el: field(d, i), get: () => i.value }; },
  stamp: (d, on) => { const i = h('input', { type: 'datetime-local', step: 1, value: d.def ?? today().slice(0, 19), oninput: on }); return { el: field(d, i), get: () => i.value }; },
  color: (d, on) => { const i = h('input', { type: 'color', value: d.def, oninput: on }); return { el: field(d, i), get: () => i.value, set: (v) => { i.value = v; } }; },
  pick: (d, on) => {
    const s = h('select', { onchange: on });
    const fill = (list) => { const old = s.value; s.replaceChildren(...list.map(([v, l]) => h('option', { value: v }, l))); s.value = [old, d.def, list[0]?.[0]].find((x) => x && list.some(([v]) => v === x)) ?? list[0]?.[0]; };
    fill(d.options);
    // from(v) lists choices that depend on the other fields, such as the columns of a table.
    return { el: field(d, s), get: () => s.value, refresh: d.from && (async (v) => fill((await d.from(v)).map((x) => [x, x]))) };
  },
  check: (d, on) => { const i = h('input', { type: 'checkbox', checked: d.def, onchange: on }), el = h('label', { class: 'check' }, i, d.label); return { el: d.hint ? h('div', { class: 'field' }, h('div', {}, el), h('small', {}, d.hint)) : el, get: () => i.checked }; },
  range: (d, on) => {
    const o = h('output', {}, d.def);
    const i = h('input', { type: 'range', min: d.min, max: d.max, step: d.step, value: d.def, 'aria-label': d.label, oninput: () => { o.textContent = i.value; on(); } });
    return { el: h('div', { class: 'field' }, h('div', { class: 'range-head' }, h('span', { class: 'label' }, d.label), o), i, d.hint && h('small', {}, d.hint)), get: () => +i.value };
  },
  area: (d, on) => {
    const a = h('textarea', { placeholder: d.ex, spellcheck: false, rows: d.rows ?? 9, value: d.def ?? '', oninput: on });
    const load = async (f) => { try { a.value = await textOf(f); } catch (e) { toast(e.message); } on(); };
    const input = h('input', { type: 'file', hidden: true, accept: d.accept, onchange: () => { if (input.files[0]) load(input.files[0]); input.value = ''; } });
    a.addEventListener('dragover', (e) => { e.preventDefault(); a.classList.add('drag'); });
    a.addEventListener('dragleave', () => a.classList.remove('drag'));
    a.addEventListener('drop', (e) => { a.classList.remove('drag'); const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); e.stopPropagation(); load(f); } });
    const bar = h('div', { class: 'field-tools' }, btn('Open file', () => input.click(), { class: 'btn small' }),
      btn('Paste', async () => { a.value = await navigator.clipboard.readText(); on(); }, { class: 'btn small' }),
      btn('Clear', () => { a.value = ''; on(); a.focus(); }, { class: 'btn small' }), input);
    return { el: field(d, a, bar), get: () => a.value || d.ex, set: (v) => { a.value = v; }, load, example: () => !a.value && d.ex };
  },
  file: (d, on) => dropField(d, on, false),
  files: (d, on) => dropField(d, on, true),
  rects: rectField,
  span: spanField,
  pages: pagesField,
};

// Small controls share a row, big ones get the full width.
const SMALL = new Set(['num', 'pick', 'color', 'date', 'time', 'stamp', 'range', 'check']);
export const control = (d, on, values) => Object.assign(makers[d.t](d, on, values), { small: SMALL.has(d.t) });

export function dropZone({ label = 'Drop a file here', hint, accept = '*', multiple = false, folder = false, onfiles }) {
  const input = h('input', { type: 'file', hidden: true, multiple, accept: accept === '*' ? '' : accept, webkitdirectory: folder, onchange: () => { onfiles([...input.files]); input.value = ''; } });
  const el = h('div', { class: 'drop', role: 'button', tabIndex: 0, 'aria-label': `${label}, or press Enter to choose` },
    h('strong', {}, label), h('span', { class: 'muted' }, hint ?? 'or click to choose. You can also paste with Ctrl+V.'), input);
  el.onclick = (e) => { if (e.target !== input) input.click(); };
  el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
  el.ondragover = (e) => { e.preventDefault(); el.classList.add('drag'); };
  el.ondragleave = () => el.classList.remove('drag');
  el.ondrop = async (e) => { e.preventDefault(); e.stopPropagation(); el.classList.remove('drag'); onfiles(await dropped(e.dataTransfer)); };
  return el;
}
// Folders arrive as entries, so walk them. Each file keeps its relative path in `path`.
export async function dropped(dt) {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return [...dt.files];
  const out = [];
  let lost = 0;
  const walk = async (entry) => { try { await into(entry); } catch { lost++; } };
  const into = async (entry) => {
    if (entry.isFile) {
      const f = await new Promise((ok, no) => entry.file(ok, no));
      f.path = entry.fullPath.slice(1);
      out.push(f);
      return;
    }
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) return;
      for (const e of batch) await walk(e);
    }
  };
  for (const e of entries) await walk(e);
  if (lost) toast(`Windows did not let the app read ${num(lost)} of these files and folders. They are left out.`);
  return out;
}

// Files pasted anywhere on the page. Returns a function that stops listening.
export function onPaste(fn) {
  const paste = (e) => {
    if (e.target.matches?.('input, textarea') || !e.clipboardData.files.length) return;
    e.preventDefault();
    fn([...e.clipboardData.files].map((f) => (ext(f.name) ? f : makeFile(f, 'pasted.png', f.type))));
  };
  addEventListener('paste', paste);
  return () => removeEventListener('paste', paste);
}

function dropField(d, on, multiple) {
  let list = [];
  const zone = dropZone({ label: d.label, accept: d.accept, multiple, folder: d.folder, onfiles: (f) => add(f) });
  const ul = h('ul', { class: 'filelist' });
  const add = (files) => {
    const ok = files.filter((f) => accepts(d.accept, f));
    if (files.length && !ok.length) { warn.textContent = `This tool can't open "${files[0].name}".`; warn.hidden = false; return; }
    warn.hidden = true;
    if (!ok.length) return;
    list = multiple ? [...list, ...ok] : [ok[0]];
    draw(); on();
  };
  const move = (i, by) => { const [f] = list.splice(i, 1); list.splice(i + by, 0, f); draw(); on(); };
  const warn = h('div', { class: 'error', hidden: true, role: 'alert' });
  const draw = () => {
    zone.classList.toggle('has', list.length > 0);
    zone.querySelector('strong').textContent = list.length ? (multiple ? 'Drop more files' : 'Drop another file') : d.label;
    ul.replaceChildren(...list.map((f, i) => h('li', {}, h('span', { class: 'nm', title: f.name }, f.path || f.webkitRelativePath || f.name), h('span', { class: 'mono muted' }, size(f.size)),
      d.order && i > 0 && h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${f.name} up`, onclick: () => move(i, -1) }, '↑'),
      d.order && i < list.length - 1 && h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${f.name} down`, onclick: () => move(i, 1) }, '↓'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${f.name}`, onclick: () => { list.splice(i, 1); draw(); on(); } }, '×'))));
  };
  return { el: h('div', { class: 'field' }, ul, zone, warn, d.hint && h('small', {}, d.hint)), get: () => (multiple ? list : list[0] ?? null), add, accept: d.accept };
}

function rectField(d, on, values) {
  let boxes = d.def ? d.def.map((b) => ({ ...b })) : [];
  let src = null, last = null, sel = 0;
  const wrap = h('div', { class: 'rects' });
  const clip = h('div', { class: 'rects-clip', hidden: true }, wrap);
  const nums = h('div', { class: 'row' });
  const el = h('div', { class: 'field' }, h('span', { class: 'label' }, d.label), clip, nums,
    d.multi && h('div', { class: 'field-tools' }, btn('Undo last', () => { boxes.pop(); draw(); on(); }, { class: 'btn small' }), btn('Clear all', () => { boxes = []; draw(); on(); }, { class: 'btn small' })),
    h('small', {}, d.hint ?? (d.multi ? 'Drag on the image to draw boxes. Drag a box to move it.' : 'Drag on the image to draw the area. Drag it to move, or its corner to resize.')));
  const ratio = () => (d.ratio ? d.ratio(values()) : 0);
  // Keeps a box inside the picture and, when a ratio is set, in shape. Fractions of the picture, so convert through pixels.
  const fit = (b) => {
    const r = ratio();
    if (r && src) b.h = (b.w * src.width) / r / src.height;
    if (b.h > 1) { b.w /= b.h; b.h = 1; }
    if (b.w > 1) { b.h /= b.w; b.w = 1; }
    b.x = Math.min(Math.max(0, b.x), 1 - b.w); b.y = Math.min(Math.max(0, b.y), 1 - b.h);
    return b;
  };
  const draw = () => {
    wrap.querySelectorAll('.rect').forEach((x) => x.remove());
    boxes.forEach((b, i) => wrap.append(h('div', { class: `rect${d.multi ? '' : ' shade'}`, 'data-i': i, style: { left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` } }, h('i'))));
    sel = Math.min(sel, Math.max(0, boxes.length - 1));
    const b = boxes[sel];
    nums.replaceChildren(...(b && src ? [['x', 'Left', src.width], ['y', 'Top', src.height], ['w', 'Width', src.width], ['h', 'Height', src.height]].map(([k, l, m]) => field({ label: l }, h('input', {
      type: 'number', min: 0, max: m, value: Math.round(b[k] * m), onchange: (e) => { b[k] = Math.max(k === 'w' || k === 'h' ? 1 : 0, +e.target.value) / m; fit(b); draw(); on(); },
    }))) : []));
  };
  wrap.onpointerdown = (e) => {
    if (!src) return;
    e.preventDefault();
    const area = wrap.getBoundingClientRect();
    const at = (ev) => [Math.min(1, Math.max(0, (ev.clientX - area.left) / area.width)), Math.min(1, Math.max(0, (ev.clientY - area.top) / area.height))];
    const [sx, sy] = at(e);
    const hit = e.target.closest('.rect');
    let mode = 'new', b, start;
    if (hit) { sel = +hit.dataset.i; b = boxes[sel]; mode = e.target.tagName === 'I' ? 'size' : 'move'; start = { ...b }; } else {
      b = { x: sx, y: sy, w: 0.001, h: 0.001 };
      if (d.multi) boxes.push(b); else boxes = [b];
      sel = boxes.length - 1; start = { ...b }; mode = 'size';
    }
    wrap.setPointerCapture(e.pointerId);
    wrap.onpointermove = (ev) => {
      const [x, y] = at(ev);
      if (mode === 'move') { b.x = start.x + x - sx; b.y = start.y + y - sy; fit(b); } else {
        b.x = Math.min(start.x, x); b.y = Math.min(start.y, y); b.w = Math.max(0.002, Math.abs(x - start.x)); b.h = Math.max(0.002, Math.abs(y - start.y));
        if (ratio()) { b.x = start.x; b.y = start.y; fit(b); }
      }
      draw();
    };
    wrap.onpointerup = () => { wrap.onpointermove = wrap.onpointerup = null; if (b.w < 0.006 && b.h < 0.006) { boxes.splice(sel, 1); draw(); } on(); };
  };
  return {
    el,
    get: () => boxes,
    async refresh(v) {
      const key = d.key ? d.key(v) : Object.values(v).flat().find((x) => x instanceof File);
      if (key !== last) {
        last = src = null; clip.hidden = true; wrap.querySelector('canvas')?.remove(); // so a picture that fails leaves nothing of the one before
        if (key) src = await d.from(v);
        last = key; clip.hidden = !src;
        if (src) wrap.prepend(src);
        if (!d.multi && src && !boxes.length) boxes = [{ x: 0.1, y: 0.1, w: 0.8, h: 0.8 }];
      }
      if (src) boxes.forEach(fit);
      draw();
    },
  };
}

// A player, an overview to drag on, and the two times.
function spanField(d, on, values) {
  let last = null, length = 0, player = null, url = '';
  const v = { from: 0, to: 0 };
  const seconds = (s) => s.trim().split(':').reduce((a, x) => a * 60 + (x.trim() ? +x : NaN), 0);
  const mark = h('div', { class: 'rect shade' }), strip = h('div', { class: 'rects strip' }), clip = h('div', { class: 'rects-clip strip', hidden: true }, strip), host = h('div', { class: 'span-player' });
  const set = (k, t) => { if (Number.isFinite(t)) { v[k] = clamp(t, 0, length); if (v.from > v.to) v[k === 'from' ? 'to' : 'from'] = k === 'from' ? length : 0; } draw(); on(); };
  const time = (k, label) => { const i = h('input', { type: 'text', spellcheck: false, onchange: () => set(k, seconds(i.value)) }); return { i, el: field({ label }, i, h('div', { class: 'field-tools' }, btn('Use the player position', () => player && set(k, player.currentTime), { class: 'btn small' }))) }; };
  const a = time('from', 'Start'), b = time('to', 'End');
  const el = h('div', { class: 'field', hidden: true }, h('span', { class: 'label' }, d.label), host, clip, h('div', { class: 'row' }, a.el, b.el),
    h('div', { class: 'field-tools' }, btn('Play this part', () => { player.currentTime = v.from; player.play(); player.ontimeupdate = () => { if (player.currentTime >= v.to) { player.pause(); player.ontimeupdate = null; } }; }, { class: 'btn small' })),
    h('small', {}, d.hint ?? 'Drag over the bar, or type the times as minutes:seconds.'));
  const draw = () => { a.i.value = clock(v.from); b.i.value = clock(v.to); mark.style.cssText = `left:${(v.from / length) * 100}%;width:${((v.to - v.from) / length) * 100}%;top:0;height:100%`; };
  strip.onpointerdown = (e) => {
    e.preventDefault(); strip.setPointerCapture(e.pointerId);
    const box = strip.getBoundingClientRect(), at = (ev) => clamp((ev.clientX - box.left) / box.width, 0, 1) * length, start = at(e);
    strip.onpointermove = (ev) => { const t = at(ev); v.from = Math.min(start, t); v.to = Math.max(start, t); draw(); };
    strip.onpointerup = () => { strip.onpointermove = strip.onpointerup = null; if (v.to - v.from < length / 400) { v.from = 0; v.to = length; } if (player) player.currentTime = v.from; draw(); on(); };
  };
  // Without this a player goes on playing after its page is gone.
  const cleanup = () => { if (player) { player.pause(); player.removeAttribute('src'); player.load(); player = null; } URL.revokeObjectURL(url); };
  return {
    el, cleanup,
    get: () => ({ ...v }),
    async refresh(all) {
      const f = Object.values(all).find((x) => x instanceof File) ?? null;
      if (f === last) return;
      last = null; cleanup(); el.hidden = true;
      if (!f) return;
      const r = await d.from(all);
      last = f; el.hidden = false; length = r.length; v.from = 0; v.to = length; url = URL.createObjectURL(r.play ?? f);
      player = h(f.type.startsWith('video/') ? 'video' : 'audio', { controls: true, src: url });
      host.replaceChildren(player); strip.replaceChildren(...(r.el ? [r.el, mark] : [])); clip.hidden = !r.el; draw();
    },
  };
}

function pagesField(d, on) {
  let last = null, count = 0, open = null;
  const input = h('input', { type: 'text', value: d.def, placeholder: d.ph ?? 'All pages, or for example 1-3, 5', oninput: () => { mark(); on(); } });
  const grid = h('div', { class: 'thumbs' });
  const chosen = () => { try { return new Set(input.value.trim() ? pageList(input.value, count) : []); } catch { return new Set(); } };
  const mark = () => { const s = chosen(); [...grid.children].forEach((t, i) => t.setAttribute('aria-pressed', s.has(i))); };
  const compact = (set) => {
    const a = [...set].sort((x, y) => x - y), out = [];
    for (let i = 0; i < a.length; i++) { let j = i; while (a[j + 1] === a[j] + 1) j++; out.push(i === j ? `${a[i] + 1}` : `${a[i] + 1}-${a[j] + 1}`); i = j; }
    return out.join(', ');
  };
  return {
    el: h('div', {}, field(d, input), grid),
    get: () => input.value,
    async refresh(v) {
      const f = v[d.of];
      if (f === last) return;
      last = open = null; grid.replaceChildren(); count = 0;
      if (!f) return;
      const doc = await openPdf(f, v.password); // without the right password this fails, and is tried again after the next change
      last = f; open = doc; count = doc.numPages;
      for (let i = 0; i < count; i++) {
        grid.append(h('button', { type: 'button', class: 'thumb', 'aria-pressed': false, 'aria-label': `Page ${i + 1}`, onclick: () => { const s = chosen(); if (s.has(i)) s.delete(i); else s.add(i); input.value = compact(s); mark(); on(); } }, h('span', {}, i + 1)));
      }
      mark();
      (async () => {
        try {
          for (let i = 0; i < count && open === doc && grid.isConnected; i++) {
            try { const page = await doc.getPage(i + 1), c = await renderPage(page, 100 / page.getViewport({ scale: 1 }).width); if (open === doc) grid.children[i].prepend(c); } catch { /* a damaged page keeps its number and has no picture */ }
          }
        } finally { doc.loadingTask.destroy(); }
      })();
    },
  };
}

/* ---------- results ---------- */
const urls = new WeakMap();
function urlFor(host, f) {
  const u = URL.createObjectURL(f);
  if (!urls.has(host)) urls.set(host, []);
  urls.get(host).push(u);
  return u;
}

export function clearResult(host) {
  // A player that is still loading would go on asking for its file after the address is gone.
  host.querySelectorAll('video, audio').forEach((v) => { v.removeAttribute('src'); v.load(); });
  (urls.get(host) ?? []).forEach((u) => URL.revokeObjectURL(u));
  urls.delete(host);
  host.replaceChildren();
}
function fileCard(host, f) {
  const view = h('div', { class: 'view' });
  const t = f.type;
  if (t.startsWith('image/')) view.append(h('img', { src: urlFor(host, f), alt: f.name }));
  else if (t.startsWith('video/')) view.append(h('video', { src: urlFor(host, f), controls: true }));
  else if (t.startsWith('audio/')) view.append(h('audio', { src: urlFor(host, f), controls: true }));
  else if (t === 'application/pdf') {
    (async () => {
      let doc;
      try {
        doc = await openPdf(f); info.textContent += ` · ${doc.numPages} page${doc.numPages === 1 ? '' : 's'}`;
        const page = await doc.getPage(1); view.append(await renderPage(page, 700 / page.getViewport({ scale: 1 }).width));
      } catch { view.append(h('span', { class: 'muted' }, doc ? 'No preview' : 'Locked, no preview')); } finally { doc?.loadingTask.destroy(); }
    })();
  }
  const info = h('small', {}, f.info ? `${size(f.size)} · ${f.info}` : size(f.size));
  return h('div', { class: 'file' }, view.childElementCount || t === 'application/pdf' ? view : null,
    h('div', { class: 'meta' }, h('div', {}, f.name, info), h('span', { class: 'copyrow' }, useBtn(() => [f]), btn('Save', () => save(f), { class: 'btn main small', 'aria-label': `Save ${f.name}` }))));
}
const cell = (v) => (v === null || v === undefined ? '' : typeof v === 'number' ? num(v) : typeof v === 'object' ? JSON.stringify(v) : String(v));
export function table(list, { wrap, limit = 500, name = 'table' } = {}) {
  if (!list.length) return h('div', { class: 'empty' }, 'Nothing found.');
  const cols = [...new Set(list.slice(0, 200).flatMap((r) => Object.keys(r)))];
  const text = () => [cols, ...list.map((r) => cols.map((c) => own(r, c)))].map((r) => r.map((x) => cell(x).replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
  return h('div', {}, h('div', { class: 'table-wrap', tabIndex: 0 }, h('table', { class: `table${wrap ? ' wrap' : ''}` },
    h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, c)))),
    h('tbody', {}, list.slice(0, limit).map((r) => h('tr', {}, cols.map((c) => { const x = own(r, c); return h('td', { title: wrap ? null : cell(x) }, x instanceof Node ? x : cell(x)); }))))),
  ), h('div', { class: 'copyrow', style: { marginTop: '.4rem' } }, btn('Copy table', () => copy(text()), { class: 'btn small' }), list.length > limit && h('small', { class: 'muted' }, `Showing ${limit} of ${num(list.length)} rows. Copy gives you all of them.`)));
}
const textBlock = (value, name = 'result.txt', isBig) => h('div', { class: 'field' },
  h('pre', { class: `text-out${isBig ? ' big' : ''}`, tabIndex: 0 }, value.length > 400_000 ? `${value.slice(0, 400_000)}\n… (cut here on screen; Copy and Save give you all of it)` : value),
  textBar(value, name));

export function show(host, r) {
  if (r === null || r === undefined) return;
  if (r instanceof Node) host.append(r);
  else if (r instanceof File) host.append(h('div', { class: 'files one' }, fileCard(host, r)));
  else if (typeof r === 'string' || typeof r === 'number') host.append(textBlock(cell(r)));
  else if (r.$ === 'text') host.append(textBlock(r.value, r.name, r.big));
  else if (r.$ === 'note') host.append(h('div', { class: 'note' }, r.value));
  else if (r.$ === 'html') { const d = h('div', { class: 'prose' }); d.innerHTML = r.value; host.append(d); } // callers pass sanitized HTML only
  else if (r.$ === 'rows') host.append(table(r.list, r));
  else if (r.$ === 'stage') host.append(h('div', { class: 'stage' }, r.el));
  else if (r.$ === 'parts') r.list.forEach((x) => show(host, x));
  else if (Array.isArray(r)) {
    if (!r.length) host.append(h('div', { class: 'empty' }, 'Nothing found.'));
    else if (r[0] instanceof File) {
      if (r.length > 1) host.append(h('div', { class: 'copyrow' }, btn(`Save all ${r.length} as ZIP`, async () => save(await zip(r, 'BaiserKit.zip')), { class: 'btn main' }), useBtn(() => r, `Use all ${r.length} in…`, 'btn')));
      host.append(h('div', { class: r.length === 1 ? 'files one' : 'files' }, r.slice(0, 200).map((f) => fileCard(host, f))));
      if (r.length > 200) host.append(h('small', { class: 'muted' }, `Showing 200 of ${r.length} files. The ZIP has all of them.`));
    } else if (typeof r[0] === 'object') host.append(table(r));
    else host.append(textBlock(r.join('\n')));
  } else {
    host.append(h('table', { class: 'kv' }, h('tbody', {}, Object.entries(r).map(([k, v], i) => h('tr', {}, h('th', { scope: 'row' }, k),
      h('td', {}, v instanceof Node ? v : h('button', { type: 'button', class: i ? '' : 'lead', title: 'Click to copy', onclick: () => copy(cell(v)) }, cell(v))))))));
  }
}

/* ---------- the tool page ---------- */
// What keeps a tool from running, also for the command line: a sentence about a value, or true when a file is missing.
export function unfilled(tool, v) {
  for (const [k, d] of Object.entries(tool.fields)) {
    if (d.when && !d.when(v)) continue;
    if (d.t === 'num') {
      if (Number.isNaN(v[k])) { if (!d.optional) return `Fill in "${d.label}".`; } else if (v[k] < d.min) return `"${d.label}" has to be at least ${d.min}.`; else if (v[k] > d.max) return `"${d.label}" can be ${d.max} at most.`;
    } else if (['date', 'time', 'stamp'].includes(d.t) && !v[k] && !d.optional) return `Choose "${d.label}".`;
  }
  return null;
}
const lacking = (tool, v) => Object.entries(tool.fields).find(([k, d]) => FILE_TYPES.has(d.t) && !d.optional && (!d.when || d.when(v)) && (d.t === 'file' ? !v[k] : v[k].length < (d.min ?? 1)))?.[1];
export const missing = (tool, v) => !!lacking(tool, v);

export function mountForm(tool, root, { files = [] } = {}) {
  const host = h('div', { class: 'out', style: { minHeight: 0 } });
  const tag = h('span', { class: 'tag', hidden: true }, 'EXAMPLE');
  const out = h('section', { class: 'panel out', 'aria-label': 'Result' }, h('div', { class: 'out-head' }, h('span', { class: 'kicker' }, 'RESULT'), tag), host);
  const fields = {};
  let timer, run = 0, ctl;
  const values = () => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.get()]));
  const wantsFile = Object.values(tool.fields).some((d) => FILE_TYPES.has(d.t));

  const form = h('form', { class: 'panel fields', onsubmit: (e) => { e.preventDefault(); if (goBtn) go(true); } });
  let row = null;
  for (const [key, d] of Object.entries(tool.fields)) {
    const f = control(d, () => changed(), values);
    f.def = d;
    fields[key] = f;
    if (f.small) { if (!row) { row = h('div', { class: 'row' }); form.append(row); } row.append(f.el); } else { row = null; form.append(f.el); }
  }
  const goBtn = tool.go && h('button', { type: 'submit', class: 'btn main' }, tool.go);
  if (goBtn) form.append(h('div', { class: 'copyrow' }, goBtn));

  // Generators run at once and the button makes another. Slow work and work on files waits for the button.
  const waits = tool.go && (wantsFile || tool.slow);
  const idle = (msg) => { clearResult(host); host.append(h('div', { class: 'empty' }, msg)); };

  const example = () => Object.values(fields).some((f) => !f.el.hidden && f.example?.());
  // One after another. Otherwise a slow file could overtake the next one, or a tool could start with a field that is still reading its file.
  let ready = Promise.resolve();
  const named = (e) => blame(e, Object.values(values()).flat().filter((x) => x instanceof File));
  const prepare = (mine) => {
    const v = values();
    for (const f of Object.values(fields)) if (f.def.when) f.el.hidden = !f.def.when(v);
    return ready = ready.then(async () => {
      try { for (const f of Object.values(fields)) if (mine === run) await f.refresh?.(values()); return mine === run; } catch (e) { const why = await named(e); if (mine === run) problem(why); return false; }
    });
  };
  function problem(e) {
    clearResult(host);
    if (!(e instanceof UserError)) console.error(tool.id, e);
    host.append(h('div', { class: 'error', role: 'alert' }, e.message || String(e)));
  }
  async function go() {
    const mine = ++run;
    clearTimeout(timer); // this run already uses the last change
    ctl?.abort();
    ctl = new AbortController();
    if (!(await prepare(mine))) return;
    const v = values();
    const d = lacking(tool, v);
    if (d) { idle(d.min > 1 ? `Add at least ${d.min} files to start.` : 'Add a file to start.'); tag.hidden = true; return; }
    const gap = unfilled(tool, v);
    if (gap) { idle(gap); tag.hidden = true; return; }
    const bar = h('progress', { max: 1 }), msg = h('span', {}, 'Working…');
    const busyTimer = setTimeout(() => { if (mine === run) { clearResult(host); host.append(h('div', { class: 'busy' }, msg, bar, waits && h('div', {}, btn('Cancel', () => { run++; ctl.abort(); idle('Cancelled.'); })))); } }, 150);
    try {
      const r = await tool.run(v, { signal: ctl.signal, example: example(), progress: (p, m) => { if (Number.isFinite(p)) bar.value = p; if (m) msg.textContent = m; } });
      if (mine !== run) return;
      clearResult(host);
      tag.hidden = !example();
      show(host, r);
    } catch (e) { const why = await named(e); if (mine === run) problem(why); } finally { clearTimeout(busyTimer); }
  }
  function changed() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!waits) { go(); return; }
      const mine = ++run; ctl?.abort();
      if (await prepare(mine)) idle(missing(tool, values()) ? 'Add a file to start.' : `Press "${tool.go}" when you're ready.`);
    }, wantsFile ? 220 : 90);
  }
  root.append(h('div', { class: `tool ${tool.layout ?? ''}` }, form, out));

  const take = (list) => {
    let left = list;
    for (const f of Object.values(fields)) {
      if (!f.add) continue;
      const mine = left.filter((x) => accepts(f.accept, x));
      if (!mine.length) continue;
      const used = f.def.t === 'file' ? mine.slice(0, 1) : mine;
      f.add(used);
      left = left.filter((x) => !used.includes(x));
    }
    if (left.length) Object.values(fields).find((f) => f.load)?.load(left[0]);
  };
  const unpaste = onPaste(take);

  if (files.length) take(files);
  changed();
  return () => { run++; ctl?.abort(); clearTimeout(timer); unpaste(); clearResult(host); ready.then(() => Object.values(fields).forEach((f) => f.cleanup?.())); };
}
