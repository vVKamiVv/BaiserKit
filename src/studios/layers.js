// Things placed on top of a picture or page: text, shapes, drawings, pictures.
// Photo Editor, Screenshot Studio, Social Image Maker and PDF Editor all use this board.
// Boxes are { t, x, y, w, h, r }, lines and drawings are { t, p: [[x, y], ...] }, all in the units of the document.
import { btn, canvas, clamp, h, loadImage, num, range } from '../lib.js';
import { FONTS, blur, paintText, pixelate } from '../fx.js';

const rad = (d) => (d * Math.PI) / 180;
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const HANDLES = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];
export const copyList = (l) => l.map((o) => ({ ...o, p: o.p?.map((q) => [...q]) }));

/* ---------- drawing ---------- */
export const textStyle = (o) => ({ width: o.w, size: o.size, font: o.font, weight: o.bold ? 700 : 400, italic: o.italic, align: o.align, color: o.color, stroke: o.line ? o.lc : undefined, line: o.line, shadow: o.sh ? 'rgba(0,0,0,.55)' : undefined, lead: 1.2 });
// The height that a text takes up.
export const tall = (g, o) => paintText(g, o.text || ' ', { ...textStyle(o), draw: false }).height;
const box = (g, o, r = 0) => { g.beginPath(); g.roundRect(o.x, o.y, o.w, o.h, Math.min(r, o.w / 2, o.h / 2)); };
const smooth = (g, p) => { g.beginPath(); g.moveTo(...p[0]); if (p.length < 3) p.slice(1).forEach((q) => g.lineTo(...q)); else { for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); g.lineTo(...p.at(-1)); } if (p.length === 1) g.lineTo(p[0][0] + 0.01, p[0][1]); };
// Changes the pixels that are already on the canvas under the box.
function under(g, o, fn) {
  const m = g.getTransform(), x = Math.max(0, Math.floor(o.x * m.a + m.e)), y = Math.max(0, Math.floor(o.y * m.a + m.f)), w = Math.min(g.canvas.width, Math.ceil((o.x + o.w) * m.a + m.e)) - x, ht = Math.min(g.canvas.height, Math.ceil((o.y + o.h) * m.a + m.f)) - y;
  if (w < 1 || ht < 1) return;
  const part = canvas(w, ht); part.getContext('2d').drawImage(g.canvas, -x, -y);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(fn(part, m.a), x, y);
}
export const arrowHead = ([x1, y1], [x2, y2], w) => { const a = Math.atan2(y2 - y1, x2 - x1), s = Math.min(Math.hypot(x2 - x1, y2 - y1), w * 4.2 + 4), at = (d, k) => [x2 - Math.cos(a + d) * s * k, y2 - Math.sin(a + d) * s * k]; return { neck: at(0, 0.7), tip: [[x2, y2], at(0.48, 1), at(-0.48, 1)] }; };
const PAINT = {
  text(g, o) { if (o.bg) { const p = o.size * 0.3; g.fillStyle = o.bg; box(g, { x: o.x - p, y: o.y - p / 2, w: o.w + 2 * p, h: o.h + p }, o.size * 0.15); g.fill(); } paintText(g, o.text, { ...textStyle(o), x: o.align === 'center' ? o.x + o.w / 2 : o.align === 'right' ? o.x + o.w : o.x, y: o.y }); },
  rect(g, o) { box(g, o, o.radius); if (o.fill) { g.fillStyle = o.fill; g.fill(); } if (o.width) g.stroke(); },
  ellipse(g, o) { g.beginPath(); g.ellipse(o.x + o.w / 2, o.y + o.h / 2, o.w / 2, o.h / 2, 0, 0, 7); if (o.fill) { g.fillStyle = o.fill; g.fill(); } if (o.width) g.stroke(); },
  line(g, o) { g.beginPath(); g.moveTo(...o.p[0]); g.lineTo(...o.p[1]); g.stroke(); },
  arrow(g, o) { const { neck, tip } = arrowHead(o.p[0], o.p[1], o.width); g.beginPath(); g.moveTo(...o.p[0]); g.lineTo(...neck); g.stroke(); g.beginPath(); tip.forEach((q) => g.lineTo(...q)); g.fill(); },
  pen(g, o) { smooth(g, o.p); g.stroke(); },
  erase(g, o) { g.globalCompositeOperation = 'destination-out'; smooth(g, o.p); g.stroke(); },
  image(g, o) { g.imageSmoothingQuality = 'high'; if (o.radius) { box(g, o, o.radius); g.clip(); } g.drawImage(o.img, o.x, o.y, o.w, o.h); },
  highlight(g, o) { g.globalCompositeOperation = 'multiply'; g.fillRect(o.x, o.y, o.w, o.h); },
  cover(g, o) { g.fillRect(o.x, o.y, o.w, o.h); },
  redact(g, o) { g.fillRect(o.x, o.y, o.w, o.h); },
  note(g, o) { box(g, o, o.w * 0.2); g.fill(); g.strokeStyle = '#3a2f00'; g.lineWidth = o.w * 0.07; g.stroke(); g.beginPath(); for (const y of [0.32, 0.52, 0.72]) { g.moveTo(o.x + o.w * 0.24, o.y + o.h * y); g.lineTo(o.x + o.w * 0.76, o.y + o.h * y); } g.stroke(); },
  blur(g, o) { under(g, o, (c, k) => blur(c, o.s * k)); },
  pixel(g, o) { under(g, o, (c, k) => pixelate(c, Math.max(2, o.s * k))); },
};
export function paint(g, o) {
  g.save();
  g.globalAlpha = (o.a ?? 100) / 100;
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle = o.color ?? '#000000';
  g.lineWidth = o.width || 1;
  if (o.r) { const x = o.x + o.w / 2, y = o.y + o.h / 2; g.translate(x, y); g.rotate(rad(o.r)); g.translate(-x, -y); }
  (PAINT[o.t] ?? o.paint)?.(g, o);
  g.restore();
}

/* ---------- small controls ---------- */
export function slider(label, value, min, max, step, live, done) {
  const digits = step === 0.25 ? 2 : 1, out = h('output', {}, num(value, digits));
  const i = h('input', { type: 'range', min, max, step, value, 'aria-label': label, oninput: () => { out.textContent = num(+i.value, digits); live(+i.value); }, onchange: () => done?.(+i.value) });
  return h('div', { class: 'field' }, h('div', { class: 'range-head' }, h('span', { class: 'label' }, label), out), i);
}
export const tickBox = (label, value, set) => { const i = h('input', { type: 'checkbox', checked: value, onchange: () => set(i.checked) }); return h('label', { class: 'check' }, i, label); };
export const colorBox = (label, value, live, done) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), h('input', { type: 'color', value, oninput: (e) => live(e.target.value), onchange: (e) => done?.(e.target.value) }));
export const choice = (label, options, value, set) => { const s = h('select', { onchange: () => set(s.value) }, options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v }, l); })); s.value = value; return h('label', { class: 'field' }, h('span', { class: 'label' }, label), s); };

/* ---------- undo ---------- */
export function history(get, set) {
  let past = [], next = [], now = get();
  return {
    push() { past.push(now); if (past.length > 80) past.shift(); next = []; now = get(); },
    undo() { if (past.length) { next.push(now); now = past.pop(); set(now); } },
    redo() { if (next.length) { past.push(now); now = next.pop(); set(now); } },
    reset() { past = []; next = []; now = get(); },
    back() { set(now); }, // drops what was changed since the last push
  };
}
// Ctrl+Z, Ctrl+Y and Delete for a whole studio, but not while someone types.
export function keys(root, hist, b) {
  root.onkeydown = (e) => { // replaces the one of the picture before
    if (e.target.matches('textarea, input:not([type=range]):not([type=checkbox]):not([type=color]), select')) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey && k === 'z' && !e.shiftKey) hist.undo(); else if (e.ctrlKey && (k === 'y' || k === 'z')) hist.redo(); else if (e.ctrlKey && k === 'd') b.duplicate(); else if (k === 'delete' || k === 'backspace') b.remove(); else return;
    e.preventDefault();
  };
}

/* ---------- the board ---------- */
export const TOOLS = { select: 'Select', text: 'Text', rect: 'Box', ellipse: 'Circle', line: 'Line', arrow: 'Arrow', pen: 'Brush', erase: 'Eraser', highlight: 'Highlight', blur: 'Blur', pixel: 'Pixelate', cover: 'Cover', image: 'Add picture', edit: 'Edit text', note: 'Comment', redact: 'Black out' };
const START = (u) => ({
  text: { text: 'Text', size: 48 * u, font: 'Space Grotesk', color: '#ffffff', bold: true, italic: false, align: 'left', bg: '', line: 0, lc: '#000000', sh: false, w: 420 * u, h: 58 * u, r: 0, a: 100 },
  rect: { color: '#d92b6b', fill: '', width: 5 * u, radius: 0, r: 0, a: 100 }, ellipse: { color: '#d92b6b', fill: '', width: 5 * u, r: 0, a: 100 },
  line: { color: '#d92b6b', width: 6 * u, a: 100 }, arrow: { color: '#d92b6b', width: 7 * u, a: 100 }, pen: { color: '#d92b6b', width: 8 * u, a: 100 }, erase: { width: 40 * u },
  highlight: { color: '#ffe45c' }, cover: { color: '#000000' }, redact: { color: '#000000' }, blur: { s: 14 * u }, pixel: { s: 16 * u }, image: { radius: 0, r: 0, a: 100 },
});
const PROPS = { size: ['Size', 6, 240], width: ['Thickness', 0, 60], radius: ['Round corners', 0, 200], s: ['Strength', 2, 80], line: ['Outline', 0, 24], color: 'Colour', fill: 'Fill', bg: 'Box behind it', lc: 'Outline colour', bold: 'Bold', italic: 'Slanted', sh: 'Shadow' };

// opts: view() -> { x, y, w, h } of the document to show; base(g) paints it; change() after a finished change; picked(o) when the
// selection changes; tap(tool, x, y) returns true when it dealt with a click itself; skip(o) is true for things that do not show now;
// paint(g, o) draws a thing in place of the usual way; max: biggest zoom that "fit" may use; tall: how much of the window's height it may use; start: other defaults; hide: properties to leave out; fonts.
export function board(opts) {
  const cv = h('canvas', { tabIndex: 0, 'aria-label': 'Drawing area. Pick an item in the layer list to work on it with the arrow keys.', style: { maxWidth: 'none', maxHeight: 'none', touchAction: 'none' } }), wrap = h('div', { class: 'canvas-wrap', style: { maxHeight: '78vh', placeItems: 'safe center' } }, cv), side = h('div', { class: 'fields' });
  const b = { list: [], sel: null, tool: 'select', zoom: 1, guide: null, ratio: 0, el: wrap, side, cv };
  const unit = () => { const v = opts.view(); return Math.max(v.w, v.h) / 1000; };
  let k = 1, view = { x: 0, y: 0, w: 1, h: 1 }, proto = null, queued = 0, width = 0;
  const style = (t) => { proto ??= Object.fromEntries(Object.entries(START(unit())).map(([n, o]) => [n, { ...o, ...opts.start?.[n] }])); return proto[t]; };

  /* where things are */
  const middle = (o) => [o.x + o.w / 2, o.y + o.h / 2];
  const spots = (o) => { if (o.p) return ['pen', 'erase'].includes(o.t) ? [] : o.p; const [cx, cy] = middle(o); return HANDLES.map(([x, y]) => { const [dx, dy] = rot((x - 0.5) * o.w, (y - 0.5) * o.h, rad(o.r ?? 0)); return [cx + dx, cy + dy]; }); };
  const inside = (o, x, y, tol) => {
    if (o.p) return o.p.some((q, i) => { const n = o.p[i + 1] ?? q, dx = n[0] - q[0], dy = n[1] - q[1], t = clamp(((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(q[0] + t * dx - x, q[1] + t * dy - y) < (o.width ?? 0) / 2 + tol; });
    const [cx, cy] = middle(o), [lx, ly] = rot(x - cx, y - cy, -rad(o.r ?? 0));
    return Math.abs(lx) < o.w / 2 + tol && Math.abs(ly) < o.h / 2 + tol;
  };
  const move = (o, dx, dy) => { if (o.p) o.p.forEach((q) => { q[0] += dx; q[1] += dy; }); else { o.x += dx; o.y += dy; } if (o.t === 'crop') { o.x = clamp(o.x, view.x, view.x + view.w - o.w); o.y = clamp(o.y, view.y, view.y + view.h - o.h); } };
  function stretch(o, s, i, x, y, free) {
    if (o.p) { o.p[i] = [x, y]; if (free && o.p.length === 2) { const a = o.p[1 - i], d = Math.hypot(x - a[0], y - a[1]), q = Math.round(Math.atan2(y - a[1], x - a[0]) / (Math.PI / 4)) * (Math.PI / 4); o.p[i] = [a[0] + d * Math.cos(q), a[1] + d * Math.sin(q)]; } return; }
    const a = rad(s.r ?? 0), [cx, cy] = middle(s), [hx, hy] = HANDLES[i], min = 6 / k, corner = hx !== 0.5 && hy !== 0.5;
    if (o.t === 'crop') { x = clamp(x, view.x, view.x + view.w); y = clamp(y, view.y, view.y + view.h); }
    const [lx, ly] = rot(x - cx, y - cy, -a);
    let l = -s.w / 2, t = -s.h / 2, r = -l, d = -t;
    if (hx === 0) l = Math.min(lx, r - min); if (hx === 1) r = Math.max(lx, l + min); if (hy === 0) t = Math.min(ly, d - min); if (hy === 1) d = Math.max(ly, t + min);
    const keep = o.t === 'crop' ? b.ratio : ['image', 'text', 'layer'].includes(o.t) && corner && !free ? s.w / s.h : free && corner ? 1 : 0;
    if (keep) {
      let w = r - l, ht = d - t;
      if (hy === 0.5 || (corner && w / ht > keep)) ht = w / keep; else w = ht * keep;
      if (o.t === 'crop') { const room = Math.min(1, view.w / w, view.h / ht); w *= room; ht *= room; }
      if (hx === 0) l = r - w; else if (hx === 1) r = l + w; else { l = -w / 2; r = w / 2; }
      if (hy === 0) t = d - ht; else if (hy === 1) d = t + ht; else { t = -ht / 2; d = ht / 2; }
    }
    const [mx, my] = rot((l + r) / 2, (t + d) / 2, a);
    o.w = r - l; o.h = d - t; o.x = cx + mx - o.w / 2; o.y = cy + my - o.h / 2;
    if (o.t === 'text' && corner) o.size = (s.size * o.w) / s.w;
    if (o.t === 'crop') { o.x = clamp(o.x, view.x, view.x + view.w - o.w); o.y = clamp(o.y, view.y, view.y + view.h - o.h); }
  }

  /* showing */
  function draw() {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(now);
  }
  function now() {
    view = opts.view();
    if (!wrap.clientWidth || !(view.w > 0)) return;
    const dpr = devicePixelRatio, fit = Math.min((wrap.clientWidth - 2) / view.w, (innerHeight * (opts.tall ?? 0.72)) / view.h, opts.max ?? 1), g = cv.getContext('2d');
    k = Math.min(fit * b.zoom, 8000 / dpr / Math.max(view.w, view.h));
    cv.width = Math.max(1, Math.round(view.w * k * dpr)); cv.height = Math.max(1, Math.round(view.h * k * dpr));
    cv.style.width = `${view.w * k}px`; cv.style.height = `${view.h * k}px`;
    const K = cv.width / view.w;
    g.setTransform(K, 0, 0, K, -view.x * K, -view.y * K);
    g.save(); opts.base(g); g.restore();
    b.list.forEach((o) => { if (opts.skip?.(o)) return; if (o.t === 'text') o.h = tall(g, o); (opts.paint ?? paint)(g, o); });
    if (b.guide) outline(g, b.guide); else if (b.sel && !opts.skip?.(b.sel)) outline(g, b.sel);
  }
  function outline(g, o) {
    const s = 1 / k, pts = spots(o);
    g.save(); g.lineWidth = 1.5 * s;
    if (o.t === 'crop') { g.fillStyle = 'rgba(5,6,11,.62)'; g.beginPath(); g.rect(view.x, view.y, view.w, view.h); g.rect(o.x, o.y, o.w, o.h); g.fill('evenodd'); g.strokeStyle = '#ffffff55'; g.lineWidth = s; range(2, (i) => { const x = o.x + (o.w * (i + 1)) / 3, y = o.y + (o.h * (i + 1)) / 3; g.beginPath(); g.moveTo(x, o.y); g.lineTo(x, o.y + o.h); g.moveTo(o.x, y); g.lineTo(o.x + o.w, y); g.stroke(); }); }
    const ring = o.p ? (o.t === 'quad' ? o.p : null) : [0, 2, 4, 6].map((i) => pts[i]);
    if (ring) for (const [c, d] of [['#080a12', []], ['#e5c07b', [6 * s, 4 * s]]]) { g.strokeStyle = c; g.setLineDash(d); g.beginPath(); ring.forEach((q) => g.lineTo(...q)); g.closePath(); g.stroke(); }
    g.setLineDash([]);
    pts.forEach(([x, y], i) => { if (o.t === 'text' && (i === 1 || i === 5)) return; g.fillStyle = '#e5c07b'; g.strokeStyle = '#080a12'; g.beginPath(); g.rect(x - 4.5 * s, y - 4.5 * s, 9 * s, 9 * s); g.fill(); g.stroke(); });
    g.restore();
  }

  /* pointer and keys */
  const at = (e) => { const r = cv.getBoundingClientRect(); return [view.x + (e.clientX - r.left) / k, view.y + (e.clientY - r.top) / k]; };
  const grip = (o, x, y) => (o && !opts.skip?.(o) ? spots(o).findIndex(([a, c], i) => !(o.t === 'text' && (i === 1 || i === 5)) && Math.hypot(a - x, c - y) < 10 / k) : -1);
  const drag = (e, step, end) => { cv.setPointerCapture(e.pointerId); cv.onpointermove = (m) => { step(...at(m), m.shiftKey); draw(); }; cv.onpointerup = cv.onpointercancel = () => { cv.onpointermove = hover; cv.onpointerup = cv.onpointercancel = null; end?.(); draw(); }; };
  const hover = (e) => { const [x, y] = at(e), o = b.guide ?? b.sel; cv.style.cursor = grip(o, x, y) >= 0 ? 'nwse-resize' : b.tool !== 'select' && !b.guide ? 'crosshair' : (b.guide ? inside(b.guide, x, y, 0) : top(x, y)) ? 'move' : 'default'; };
  const top = (x, y) => b.list.findLast((o) => o.t !== 'erase' && !opts.skip?.(o) && inside(o, x, y, 5 / k));
  cv.onpointermove = hover;
  const holdMove = (e, o, x0, y0) => { let lx = x0, ly = y0, moved = false; drag(e, (x, y) => { move(o, x - lx, y - ly); lx = x; ly = y; moved = true; }, () => { if (o !== b.guide && moved) done(); }); };
  const holdGrip = (e, o, i, end) => { const s = { ...o, p: o.p?.map((q) => [...q]) }; drag(e, (x, y, shift) => stretch(o, s, i, x, y, shift), end); };
  cv.onpointerdown = (e) => {
    if (e.button) return;
    e.preventDefault(); cv.focus({ preventScroll: true });
    const [x, y] = at(e), o = b.guide ?? b.sel, i = grip(o, x, y);
    if (i >= 0) { holdGrip(e, o, i, () => { if (o !== b.guide) { sync(); done(); } }); return; }
    if (b.guide) { if (inside(b.guide, x, y, 0)) { if (b.guide.t === 'crop') holdMove(e, b.guide, x, y); } return; }
    if (b.tool === 'select') { const hit = top(x, y); b.select(hit ?? null); if (hit) holdMove(e, hit, x, y); return; }
    const t = b.tool, n = { t, ...style(t) };
    if (opts.tap?.(t, x, y)) return;
    if (t === 'text') { Object.assign(n, { x, y: y - n.size * 0.6 }); b.add(n, true); return; }
    b.list.push(n);
    if (t === 'pen' || t === 'erase') { n.p = [[x, y]]; drag(e, (a, c) => { const [px, py] = n.p.at(-1); if (Math.hypot(a - px, c - py) > 1.5 / k) n.p.push([a, c]); }, done); draw(); return; }
    if (t === 'line' || t === 'arrow') n.p = [[x, y], [x, y]]; else Object.assign(n, { x, y, w: 0.001, h: 0.001 });
    const s = { ...n }, stay = ['highlight', 'blur', 'pixel', 'cover', 'redact'].includes(t);
    drag(e, (a, c, shift) => { if (n.p) stretch(n, n, 1, a, c, shift); else { n.w = Math.max(0.001, Math.abs(a - s.x)); n.h = shift ? n.w : Math.max(0.001, Math.abs(c - s.y)); n.x = Math.min(a, s.x); n.y = Math.min(c, s.y); } }, () => {
      if ((n.p ? Math.hypot(n.p[1][0] - n.p[0][0], n.p[1][1] - n.p[0][1]) : Math.max(n.w, n.h)) * k < 5) { b.list.pop(); return; }
      if (!stay) { b.tool = 'select'; b.sel = n; }
      sync(); done();
    });
  };
  cv.ondblclick = () => { if (b.sel?.t === 'text') side.querySelector('textarea')?.focus(); };
  cv.onkeydown = (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], o = b.guide ?? b.sel;
    if (d && o) { const s = (e.shiftKey ? 10 : 1) * Math.max(unit(), 1 / k); e.preventDefault(); move(o, d[0] * s, d[1] * s); draw(); if (!b.guide) done(); } else if (e.key === 'Escape') { b.setTool('select'); b.select(null); }
  };
  wrap.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); b.setZoom(b.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); } }, { passive: false });
  new ResizeObserver(() => { if (wrap.clientWidth !== width) { width = wrap.clientWidth; draw(); } }).observe(wrap);

  const done = () => opts.change?.();
  const file = h('input', { type: 'file', hidden: true, accept: 'image/*,.heic,.ppm', onchange: () => { if (file.files[0]) b.addImage(file.files[0]).catch((e) => opts.problem?.(e)); file.value = ''; } });
  const tools = {};
  Object.assign(b, {
    draw, sync,
    select(o) { b.sel = o; sync(); draw(); opts.picked?.(o); },
    setTool(t) { if (t === 'image') { file.click(); return; } b.tool = t; if (t !== 'select') b.sel = null; sync(); draw(); },
    setZoom(z) { b.zoom = clamp(z, 0.2, 12); draw(); },
    add(o, focus) { b.list.push(o); b.tool = 'select'; b.select(o); done(); if (focus) { const t = side.querySelector('textarea'); t?.focus(); t?.select(); } },
    addCanvas(img) { const v = opts.view(), s = Math.min(1, (v.w * 0.5) / img.width, (v.h * 0.5) / img.height), w = img.width * s, ht = img.height * s; b.add({ t: 'image', ...style('image'), img, x: v.x + (v.w - w) / 2, y: v.y + (v.h - ht) / 2, w, h: ht }); },
    async addImage(f) { b.addCanvas(await loadImage(f)); },
    remove() { if (!b.sel) return; b.list.splice(b.list.indexOf(b.sel), 1); b.select(null); done(); },
    duplicate() { if (!b.sel) return; const [o] = copyList([b.sel]); move(o, 20 * unit(), 20 * unit()); b.add(o); },
    // Paints everything for saving. g is already in document units.
    paint(g, only = () => true) { b.list.filter(only).forEach((o) => paint(g, o)); },
    bar: (list) => [...list.map((t) => { tools[t] = btn(TOOLS[t], () => b.setTool(b.tool === t ? 'select' : t), { class: 'btn small' }); return tools[t]; }), file],
    zoomBar: () => [btn('−', () => b.setZoom(b.zoom / 1.25), { class: 'btn small', 'aria-label': 'Zoom out' }), btn('Fit', () => b.setZoom(1), { class: 'btn small' }), btn('+', () => b.setZoom(b.zoom * 1.25), { class: 'btn small', 'aria-label': 'Zoom in' })],
  });

  /* the panel for the chosen thing, or for the tool in hand */
  const nameOf = (o) => (o.t === 'text' ? `Text: ${o.text.slice(0, 24)}` : o.name ?? (o.t === 'image' ? 'Picture' : TOOLS[o.t]) ?? o.t);
  function sync() {
    Object.entries(tools).forEach(([t, el]) => { if (t !== 'image') el.setAttribute('aria-pressed', b.tool === t); });
    const o = b.sel ?? (b.tool !== 'select' ? style(b.tool) : null), t = b.sel?.t ?? b.tool, u = unit(), kids = [];
    const live = (key) => (v) => { o[key] = v; if (b.sel && style(t)) style(t)[key] = v; draw(); }, end = () => { if (b.sel) done(); }, set = (key, again) => (v) => { live(key)(v); end(); if (again) sync(); };
    if (b.list.length) kids.push(choice('Layer', [['', 'None chosen'], ...b.list.map((x, i) => [i, `${i + 1}. ${nameOf(x)}`]).reverse()], b.sel ? b.list.indexOf(b.sel) : '', (v) => { b.tool = 'select'; b.select(v === '' ? null : b.list[+v]); }));
    if (o) {
      const has = (key) => key in o && !opts.hide?.includes(key);
      if (t === 'text' && b.sel) kids.push(h('label', { class: 'field' }, h('span', { class: 'label' }, 'Words'), h('textarea', { rows: 3, value: o.text, style: { minHeight: '4.5rem' }, oninput: (e) => { o.text = e.target.value; draw(); }, onchange: end })));
      if (has('font')) kids.push(choice('Font', opts.fonts ?? FONTS, o.font, set('font')));
      for (const key of ['size', 'width', 'radius', 's', 'line']) if (has(key)) { const [l, lo, hi] = PROPS[key]; kids.push(slider(l, o[key], lo * u, hi * u, u / 4, live(key), key === 'line' ? () => { end(); sync(); } : end)); }
      const colours = [];
      if (has('color')) colours.push(colorBox(PROPS.color, o.color, live('color'), end));
      if (has('lc') && o.line) colours.push(colorBox(PROPS.lc, o.lc, live('lc'), end));
      for (const key of ['fill', 'bg']) if (has(key)) { kids.push(tickBox(PROPS[key], !!o[key], (on) => set(key, true)(on ? '#101424' : ''))); if (o[key]) colours.push(colorBox(PROPS[key], o[key], live(key), end)); }
      if (colours.length) kids.push(h('div', { class: 'row' }, colours));
      const ticks = ['bold', 'italic', 'sh'].filter(has).map((key) => tickBox(PROPS[key], o[key], set(key)));
      if (ticks.length) kids.push(h('div', { class: 'row' }, ticks));
      if (has('align')) kids.push(choice('Line up', [['left', 'Left'], ['center', 'Middle'], ['right', 'Right']], o.align, set('align')));
      if (b.sel && has('r')) kids.push(slider('Turn', o.r, -180, 180, 1, (v) => { o.r = v; draw(); }, end));
      if (has('a')) kids.push(slider('Strength (%)', o.a, 5, 100, 1, live('a'), end));
      opts.more?.(o, t, { kids, set, live, end });
    }
    if (b.sel) {
      const shift = (by) => { const i = b.list.indexOf(b.sel), n = clamp(i + by, 0, b.list.length - 1); if (n !== i) { b.list.splice(i, 1); b.list.splice(n, 0, b.sel); sync(); draw(); done(); } };
      kids.push(h('div', { class: 'copyrow' }, btn('Forward', () => shift(1), { class: 'btn small' }), btn('Back', () => shift(-1), { class: 'btn small' }), btn('Copy it', b.duplicate, { class: 'btn small' }), btn('Delete', b.remove, { class: 'btn small' })));
    } else if (!o) kids.push(h('small', { class: 'muted' }, 'Choose a tool above, or click on something to change it.'));
    // Someone typing in the panel keeps their place, because typing never calls this.
    side.replaceChildren(...kids);
  }
  sync();
  return b;
}
