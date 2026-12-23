// Photo Editor: light and colour, filters, crop, straighten, perspective, and layers on top.
import { base, btn, canvas, clone, crop, encode, h, handOn, loadImage, save, scaled, size, toast } from '../lib.js';
import { accepts, dropZone, onPaste } from '../form.js';
import { IMG } from '../registry.js';
import { FILTERS, adjust, flip, preset, turn } from '../fx.js';
import { warp } from '../frames.js';
import { board, choice, colorBox, copyList, history, keys, slider } from './layers.js';

const LIGHT = [['exposure', 'Exposure'], ['brightness', 'Brightness'], ['contrast', 'Contrast'], ['highlights', 'Highlights'], ['shadows', 'Shadows'], ['saturation', 'Saturation'], ['vibrance', 'Vibrance'], ['temperature', 'Warmth'], ['tint', 'Tint'], ['sharpness', 'Sharpness'], ['vignette', 'Vignette'], ['grain', 'Grain', 0]];
const RATIOS = [['0', 'Free'], ['same', 'Like the picture'], ['1', '1:1'], ['1.77778', '16:9'], ['0.5625', '9:16'], ['1.33333', '4:3'], ['0.75', '3:4'], ['1.5', '3:2'], ['0.8', '4:5']];
const fresh = (src) => ({ src, angle: 0, adj: {}, filter: '', force: 100, frame: { kind: '', size: 4, color: '#ffffff' }, list: [] });

// Turns the picture inside its own size and zooms in just enough to leave no empty corners.
export function straighten(c, deg) {
  if (!deg) return c;
  const a = Math.abs((deg * Math.PI) / 180), k = Math.cos(a) + Math.sin(a) * Math.max(c.width / c.height, c.height / c.width), out = canvas(c.width, c.height), g = out.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.translate(c.width / 2, c.height / 2); g.rotate((deg * Math.PI) / 180); g.scale(k, k); g.drawImage(c, -c.width / 2, -c.height / 2);
  return out;
}
const develop = (c, s) => { const out = adjust(c, s.adj); return s.filter ? preset(out, s.filter, s.force / 100) : out; };
// The space a frame needs on each side, in pixels: [left, top, right, bottom].
const edge = (s) => { const m = Math.max(s.src.width, s.src.height), p = Math.round((m * s.frame.size) / 100); return { border: [p, p, p, p], polaroid: [p, p, p, p * 4], film: [0, p * 2, 0, p * 2] }[s.frame.kind] ?? [0, 0, 0, 0]; };
function framePaint(g, pic, s) {
  const { width: w, height: ht } = s.src, [l, t, r, b] = edge(s), f = s.frame, p = (Math.max(w, ht) * f.size) / 100;
  if (l || t) { g.fillStyle = f.kind === 'film' ? '#0b0b0d' : f.color; g.fillRect(-l, -t, w + l + r, ht + t + b); }
  if (f.kind === 'film') { g.fillStyle = '#f3efe6'; const n = Math.max(4, Math.round(w / (p * 1.6))), step = w / n; for (let i = 0; i < n; i++) for (const y of [-t * 0.72, ht + b * 0.28]) { g.beginPath(); g.roundRect(i * step + step * 0.25, y, step * 0.5, p * 0.88, p * 0.12); g.fill(); } }
  g.save();
  if (f.kind === 'round') { g.beginPath(); g.roundRect(0, 0, w, ht, p * 2); g.clip(); }
  g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, w, ht);
  g.restore();
}

export function photoEditor(root, { files = [] }) {
  let s, b, hist, name = 'picture', pic, picKey = '', small, smallKey, drop, unpaste;
  const err = h('div', { class: 'error', hidden: true, role: 'alert' }), page = h('div', { class: 'studio' });
  const problem = (e) => { err.textContent = e.message; err.hidden = false; };
  const take = async (list) => { const f = list.find((x) => accepts(IMG, x)); if (!f) return; try { const c = await loadImage(f); name = base(f.name); err.hidden = true; if (b) { b.addCanvas(c); return; } begin(c); } catch (e) { problem(e); } };
  drop = dropZone({ label: 'Drop a picture', accept: IMG, onfiles: take });
  root.append(err, drop, page);
  unpaste = onPaste(take);
  if (files.length) take(files);

  function begin(c) {
    s = fresh(c);
    drop.remove(); page.replaceChildren();
    b = board({ view: () => { const [l, t, r, d] = edge(s); return { x: -l, y: -t, w: s.src.width + l + r, h: s.src.height + t + d }; }, base: (g) => framePaint(g, preview(), s), change: () => { s.list = b.list; hist.push(); }, problem });
    b.list = s.list;
    const snap = () => ({ ...s, adj: { ...s.adj }, frame: { ...s.frame }, list: copyList(s.list) });
    const put = (x) => { s = { ...x, adj: { ...x.adj }, frame: { ...x.frame }, list: copyList(x.list) }; b.list = s.list; b.sel = null; stopGuide(); panel(); b.sync(); b.draw(); };
    hist = history(snap, put);
    const tabs = h('div', { class: 'bar' }), pane = h('div', { class: 'fields' }), S = { class: 'btn small' };
    let tab = 'light';
    const commit = () => hist.push(), live = (f) => (v) => { f(v); b.draw(); };
    // A smaller copy keeps the sliders quick. Saving works on the full picture.
    function preview() {
      const key = `${s.angle}`;
      if (small?.of !== s.src || smallKey !== key) { const k = Math.min(1, 1400 / Math.max(s.src.width, s.src.height)), c0 = k < 1 ? scaled(s.src, Math.max(1, s.src.width * k), Math.max(1, s.src.height * k)) : s.src; small = Object.assign(clone(straighten(c0, s.angle)), { of: s.src }); smallKey = key; picKey = ''; }
      const look = JSON.stringify([s.adj, s.filter, s.force]);
      if (look !== picKey) { pic = develop(small, s); picKey = look; }
      return pic;
    }
    const bake = () => { if (s.angle) { s.src = straighten(s.src, s.angle); s.angle = 0; } };
    // Moves everything on top along with the picture. place maps a point, turned is added to the angle.
    const carry = (place, turned = 0, mirror = 1) => s.list.forEach((o) => { if (o.p) o.p = o.p.map(([x, y]) => place(x, y)); else { const [x, y] = place(o.x + o.w / 2, o.y + o.h / 2); o.x = x - o.w / 2; o.y = y - o.h / 2; if ('r' in o) o.r = ((((o.r * mirror + turned) % 360) + 540) % 360) - 180; else if (turned % 180) { o.x += (o.w - o.h) / 2; o.y += (o.h - o.w) / 2; [o.w, o.h] = [o.h, o.w]; } } });
    const geo = (f) => () => { stopGuide(); bake(); f(); b.sync(); b.draw(); commit(); panel(); };
    const right = geo(() => { const ht = s.src.height; s.src = turn(s.src, 90); carry((x, y) => [ht - y, x], 90); });
    const left = geo(() => { const w = s.src.width; s.src = turn(s.src, -90); carry((x, y) => [y, w - x], -90); });
    const mirror = geo(() => { const w = s.src.width; s.src = flip(s.src, true, false); carry((x, y) => [w - x, y], 0, -1); });
    const upside = geo(() => { const ht = s.src.height; s.src = flip(s.src, false, true); carry((x, y) => [x, ht - y], 0, -1); });
    function stopGuide() { b.guide = null; }
    function startCrop() { bake(); const { width: w, height: ht } = s.src; b.guide = { t: 'crop', x: w * 0.08, y: ht * 0.08, w: w * 0.84, h: ht * 0.84 }; b.ratio = 0; panel(); b.draw(); }
    function startWarp() { bake(); const { width: w, height: ht } = s.src; b.guide = { t: 'quad', p: [[0.12, 0.12], [0.88, 0.12], [0.88, 0.88], [0.12, 0.88]].map(([x, y]) => [x * w, y * ht]) }; panel(); b.draw(); }
    const apply = () => {
      const o = b.guide;
      if (o.t === 'crop') { const x = Math.round(o.x), y = Math.round(o.y); s.src = crop(s.src, x, y, Math.max(1, Math.min(s.src.width - x, Math.round(o.w))), Math.max(1, Math.min(s.src.height - y, Math.round(o.h)))); carry((px, py) => [px - x, py - y]); } else { const d = (p, q) => Math.hypot(o.p[p][0] - o.p[q][0], o.p[p][1] - o.p[q][1]); s.src = warp(s.src, o.p, Math.max(1, Math.round(Math.max(d(0, 1), d(3, 2)))), Math.max(1, Math.round(Math.max(d(0, 3), d(1, 2)))), true); }
      stopGuide(); b.draw(); commit(); panel();
    };
    const setRatio = (v) => { const { width: w, height: ht } = s.src, r = v === 'same' ? w / ht : +v, o = b.guide; b.ratio = r; if (r) { o.w = Math.min(w, ht * r) * 0.9; o.h = o.w / r; o.x = (w - o.w) / 2; o.y = (ht - o.h) / 2; } b.draw(); };
    const PANES = {
      light: () => [...LIGHT.map(([k, l, lo = -100]) => slider(l, s.adj[k] ?? 0, lo, 100, 1, live((v) => { s.adj[k] = v; }), commit)), btn('All back to zero', () => { s.adj = {}; b.draw(); commit(); panel(); }, S)],
      looks: () => [h('div', { class: 'files', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' } }, looks()), s.filter && slider('Strength (%)', s.force, 0, 100, 1, live((v) => { s.force = v; }), commit)].filter(Boolean),
      shape: () => (b.guide ? [h('strong', {}, b.guide.t === 'crop' ? 'Drag the frame or its corners' : 'Put the four corners on the four corners of a page, screen or sign'), b.guide.t === 'crop' && choice('Shape', RATIOS, '0', setRatio), h('div', { class: 'copyrow' }, btn('Apply', apply, { class: 'btn main' }), btn('Cancel', () => { stopGuide(); panel(); b.draw(); }))].filter(Boolean)
        : [h('div', { class: 'copyrow' }, btn('Crop', startCrop, S), btn('Perspective', startWarp, S)), h('div', { class: 'copyrow' }, btn('↺ Left', left, S), btn('↻ Right', right, S), btn('⇆ Mirror', mirror, S), btn('⇅ Flip', upside, S)), slider('Straighten (°)', s.angle, -45, 45, 0.5, live((v) => { s.angle = v; }), commit), h('small', { class: 'muted' }, `${s.src.width} × ${s.src.height}`)]),
      frame: () => [choice('Frame', [['', 'None'], ['border', 'Border'], ['polaroid', 'Instant photo'], ['film', 'Film strip'], ['round', 'Round corners']], s.frame.kind, (v) => { s.frame.kind = v; b.draw(); commit(); panel(); }), s.frame.kind && slider('Size (%)', s.frame.size, 0.5, 15, 0.5, live((v) => { s.frame.size = v; }), commit), ['border', 'polaroid'].includes(s.frame.kind) && colorBox('Colour', s.frame.color, live((v) => { s.frame.color = v; }), commit)].filter(Boolean),
      layers: () => [b.side],
    };
    function looks() { const k = 90 / Math.max(small.width, small.height), tiny = scaled(small, Math.max(1, small.width * k), Math.max(1, small.height * k)); return FILTERS.map(([id, l]) => h('button', { type: 'button', class: 'thumb', 'aria-pressed': s.filter === id, onclick: () => { s.filter = id; b.draw(); commit(); panel(); } }, preset(tiny, id), h('span', {}, l))); }
    function panel() {
      if (b.guide) tab = 'shape';
      [...tabs.children].forEach((t) => t.setAttribute('aria-pressed', t.dataset.tab === tab));
      preview();
      pane.replaceChildren(...PANES[tab]());
    }
    const show = (t) => { tab = t; if (t !== 'shape') stopGuide(); panel(); b.draw(); };
    tabs.append(...[['light', 'Light'], ['looks', 'Filters'], ['shape', 'Crop and turn'], ['frame', 'Frame'], ['layers', 'Layers']].map(([id, l]) => btn(l, () => show(id), { class: 'btn small', 'data-tab': id })));
    const things = b.bar(['select', 'text', 'rect', 'ellipse', 'arrow', 'line', 'pen', 'erase', 'image']);
    things.forEach((t) => t.addEventListener('click', () => { if (t.tagName === 'BUTTON') show('layers'); }));
    b.cv.addEventListener('pointerup', () => { if (b.sel && tab !== 'layers') show('layers'); });

    const fmt = choice('Save as', [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP'], ['avif', 'AVIF']], 'png', (v) => { q.hidden = v === 'png'; }), info = h('small', { class: 'muted' });
    let quality = 92;
    const q = slider('Quality', quality, 1, 100, 1, (v) => { quality = v; }); q.hidden = true;
    const render = () => { const [l, t, r, d] = edge(s), c = canvas(s.src.width + l + r, s.src.height + t + d), g = c.getContext('2d'); g.translate(l, t); framePaint(g, develop(straighten(s.src, s.angle), s), s); b.paint(g); return c; };
    const busy = async (el, f) => { el.disabled = true; info.textContent = 'Working…'; await new Promise((ok) => setTimeout(ok, 30)); try { err.hidden = true; await f(); } catch (e) { info.textContent = ''; problem(e); } el.disabled = false; };
    const done = (label, then, cls) => { const el = btn(label, () => busy(el, async () => { const c = render(), f = await encode(c, fmt.querySelector('select').value, quality, `${name}-edited`); then(f); info.textContent = `${c.width} × ${c.height}, ${size(f.size)}`; }), { class: cls }); return el; };
    const copyBtn = btn('Copy', () => busy(copyBtn, async () => { const f = await encode(render(), 'png', 100, name); await navigator.clipboard.write([new ClipboardItem({ 'image/png': f })]); info.textContent = ''; toast('Copied'); }));
    page.append(
      h('div', { class: 'bar' }, things, h('span', { class: 'sep' }), btn('Undo', () => hist.undo(), S), btn('Redo', () => hist.redo(), S), h('span', { class: 'sep' }), b.zoomBar(), h('span', { class: 'sep' }), btn('Start again', () => { s = { ...fresh(c) }; b.list = s.list; b.sel = null; stopGuide(); b.sync(); b.draw(); commit(); panel(); }, S), btn('Other picture', () => { b = null; page.replaceChildren(); root.insertBefore(drop, page); }, S)),
      h('div', { class: 'split' }, b.el, h('div', { class: 'side' }, tabs, pane, h('hr', { style: { width: '100%', border: 0, borderTop: '1px solid var(--soft)' } }), fmt, q, h('div', { class: 'copyrow' }, done('Save', save, 'btn main'), copyBtn, done('Use in…', handOn, 'btn')), info)));
    keys(page, { undo: () => hist.undo(), redo: () => hist.redo() }, b);
    panel(); b.draw();
  }
  return () => unpaste();
}
