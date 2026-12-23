// Screenshot Studio: a backdrop, a window or device frame, a tilt, and notes on top.
import { base, btn, canvas, encode, h, handOn, loadImage, save, size, toast } from '../lib.js';
import { accepts, dropZone, onPaste } from '../form.js';
import { IMG } from '../registry.js';
import { FRAMES, RATIOS, backdrop, frame } from '../frames.js';
import { gradient } from '../fx.js';
import { board, choice, colorBox, copyList, history, keys, paint, slider, tickBox } from './layers.js';

const BLENDS = [['#d92b6b', '#3a1c5c'], ['#101424', '#2b3560'], ['#e5c07b', '#d2694b'], ['#3f8fd2', '#8a63d2'], ['#0f9b8e', '#123c69'], ['#ff9a8b', '#ff6a88'], ['#f4f1ea', '#d8cfbd'], ['#232526', '#414345']];
// These change the screenshot itself, so they stay on their spot when the picture is tilted.
const BURN = ['blur', 'pixel', 'cover'];

export function screenshotStudio(root, { files = [] }) {
  const err = h('div', { class: 'error', hidden: true, role: 'alert' }), page = h('div', { class: 'studio' });
  const problem = (e) => { err.textContent = e.message; err.hidden = false; };
  let b, name = 'screenshot';
  const take = async (list) => { const f = list.find((x) => accepts(IMG, x)); if (!f) return; try { const c = await loadImage(f); err.hidden = true; if (b) { b.addCanvas(c); return; } name = base(f.name); begin(c); } catch (e) { problem(e); } };
  const drop = dropZone({ label: 'Drop a screenshot', hint: 'or click to choose. Win+Shift+S and then Ctrl+V works too.', accept: IMG, onfiles: take }), unpaste = onPaste(take);
  root.append(err, drop, page);
  if (files.length) take(files);

  function begin(src) {
    let s = { kind: 'mac', dark: true, label: '', radius: 12, bg: 'blend', a: BLENDS[0][0], b: BLENDS[0][1], angle: 135, pad: 8, shadow: 45, ratio: '', tiltX: 0, tiltY: 0, list: [] }, made, madeKey, hist;
    drop.remove(); page.replaceChildren();
    // Notes sit in the pixels of the screenshot, so changing the frame or the space around it does not move them.
    const flat = () => b.tool !== 'select' || !!b.sel || !(s.tiltX || s.tiltY);
    function compose(straight) {
      let shot = src;
      const burns = straight ? [] : b.list.filter((o) => BURN.includes(o.t));
      if (burns.length) { shot = canvas(src.width, src.height); const g = shot.getContext('2d'); g.drawImage(src, 0, 0); burns.forEach((o) => paint(g, o)); }
      return backdrop(frame(shot, s.kind, s), straight ? { ...s, tiltX: 0, tiltY: 0 } : s);
    }
    const current = () => { const f = flat(), key = JSON.stringify([{ ...s, list: 0 }, f, f ? 0 : b.list.filter((o) => BURN.includes(o.t))]); if (key !== madeKey) { made = compose(f); madeKey = key; } return made; };
    b = board({ view: () => { const c = b ? current() : src, [x, y] = c.at ?? [0, 0]; return { x: -x, y: -y, w: c.width, h: c.height }; }, base: (g) => { const c = current(); g.drawImage(c, -c.at[0], -c.at[1]); }, skip: (o) => !flat() && BURN.includes(o.t), change: () => hist.push(), problem });
    b.list = s.list;
    hist = history(() => ({ ...s, list: copyList(b.list) }), (x) => { s = { ...x, list: copyList(x.list) }; b.list = s.list; b.sel = null; panel(); b.sync(); b.draw(); });
    const commit = () => hist.push(), set = (k) => (v) => { s[k] = v; b.draw(); }, pick = (k) => (v) => { s[k] = v; commit(); panel(); b.draw(); }, pane = h('div', { class: 'fields' }), S = { class: 'btn small' };
    const swatch = ([x, y]) => { const c = canvas(52, 34), g = c.getContext('2d'); g.fillStyle = gradient(g, 52, 34, 135, [x, y]); g.fillRect(0, 0, 52, 34); return h('button', { type: 'button', class: 'thumb', 'aria-label': `Colours ${x} and ${y}`, 'aria-pressed': s.bg === 'blend' && s.a === x && s.b === y, onclick: () => { Object.assign(s, { bg: 'blend', a: x, b: y }); commit(); panel(); b.draw(); } }, c); };
    function panel() {
      pane.replaceChildren(...[
        h('div', { class: 'row' }, choice('Frame', FRAMES, s.kind, pick('kind')), choice('Shape', RATIOS, s.ratio, pick('ratio'))),
        s.kind !== 'none' && tickBox('Dark frame', s.dark, pick('dark')),
        ['browser', 'mac', 'win'].includes(s.kind) && h('label', { class: 'field' }, h('span', { class: 'label' }, s.kind === 'browser' ? 'Address' : 'Title'), h('input', { type: 'text', value: s.label, oninput: (e) => set('label')(e.target.value), onchange: commit })),
        !['phone', 'laptop'].includes(s.kind) && slider('Round corners', s.radius, 0, 60, 1, set('radius'), commit),
        choice('Background', [['blend', 'Two colours'], ['plain', 'One colour'], ['none', 'See-through']], s.bg, pick('bg')),
        s.bg !== 'none' && h('div', { class: 'thumbs' }, BLENDS.map(swatch)),
        s.bg !== 'none' && h('div', { class: 'row' }, colorBox('Colour', s.a, set('a'), commit), s.bg === 'blend' && colorBox('Second', s.b, set('b'), commit)),
        s.bg === 'blend' && slider('Direction', s.angle, 0, 360, 5, set('angle'), commit),
        slider('Space around (%)', s.pad, 0, 30, 0.5, set('pad'), commit), slider('Shadow', s.shadow, 0, 100, 1, set('shadow'), commit),
        slider('Tilt up or down', s.tiltX, -40, 40, 1, set('tiltX'), commit), slider('Tilt sideways', s.tiltY, -40, 40, 1, set('tiltY'), commit),
        (s.tiltX || s.tiltY) && h('small', { class: 'muted' }, 'The picture lies flat while you draw or move something.'),
      ].filter(Boolean));
    }
    const fmt = choice('Save as', [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP']], 'png', () => {}), info = h('small', { class: 'muted' });
    const render = () => { const c = compose(false), g = c.getContext('2d'); g.shadowColor = 'transparent'; g.translate(c.at[0], c.at[1]); b.paint(g, (o) => !BURN.includes(o.t)); return c; };
    const busy = (f) => async (e) => { const el = e.currentTarget; el.disabled = true; info.textContent = 'Working…'; await new Promise((ok) => setTimeout(ok, 30)); try { err.hidden = true; await f(); } catch (x) { info.textContent = ''; problem(x); } el.disabled = false; };
    const done = (then) => busy(async () => { const c = render(), f = await encode(c, fmt.querySelector('select').value, 95, `${name}-styled`); then(f); info.textContent = `${c.width} × ${c.height}, ${size(f.size)}`; });
    page.append(
      h('div', { class: 'bar' }, b.bar(['select', 'arrow', 'text', 'rect', 'ellipse', 'line', 'pen', 'highlight', 'blur', 'pixel', 'cover', 'image']), h('span', { class: 'sep' }), btn('Undo', () => hist.undo(), S), btn('Redo', () => hist.redo(), S), h('span', { class: 'sep' }), b.zoomBar(), btn('Other picture', () => { b = null; page.replaceChildren(); root.insertBefore(drop, page); }, S)),
      h('div', { class: 'split' }, b.el, h('div', { class: 'side' }, b.side, h('hr', { style: { width: '100%', border: 0, borderTop: '1px solid var(--soft)' } }), pane, fmt,
        h('div', { class: 'copyrow' }, btn('Save', done(save), { class: 'btn main' }), btn('Use in…', done(handOn)), btn('Copy', busy(async () => { const f = await encode(render(), 'png', 100, name); await navigator.clipboard.write([new ClipboardItem({ 'image/png': f })]); info.textContent = ''; toast('Copied'); }))), info,
        h('small', { class: 'muted' }, 'Weakly blurred text can sometimes be read again. Use Cover for passwords and numbers.'))));
    keys(page, { undo: () => hist.undo(), redo: () => hist.redo() }, b);
    panel(); b.draw();
  }
  return () => unpaste();
}
