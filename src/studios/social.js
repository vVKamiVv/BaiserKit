// Social Image Maker: a blank canvas in the size of a site, with a background and layers on top.
import { btn, canvas, cover, encode, h, handOn, loadImage, save, size } from '../lib.js';
import { IMG } from '../registry.js';
import { gradient } from '../fx.js';
import { board, choice, colorBox, copyList, history, keys, slider } from './layers.js';

export const SIZES = [['instagram-post', 'Instagram post', 1080, 1350], ['instagram-square', 'Instagram square', 1080, 1080], ['story', 'Story or reel', 1080, 1920], ['x-post', 'X post', 1600, 900], ['x-header', 'X header', 1500, 500], ['linkedin-post', 'LinkedIn post', 1200, 627], ['linkedin-banner', 'LinkedIn banner', 1584, 396], ['facebook-post', 'Facebook post', 1200, 630], ['facebook-cover', 'Facebook cover', 1640, 624], ['youtube-thumbnail', 'YouTube thumbnail', 1280, 720], ['youtube-banner', 'YouTube banner', 2560, 1440], ['pinterest', 'Pinterest pin', 1000, 1500], ['link-preview', 'Link preview', 1200, 630]];
// Starting points. Places and sizes are fractions of the canvas, text sizes of its shorter side.
const say = (text, x, y, w, size, o = {}) => ({ t: 'text', text, x, y, w, size, bold: true, align: 'left', color: '#ffffff', ...o });
const STARTS = {
  Blank: [],
  Headline: [say('Say it in one line', 0.08, 0.3, 0.84, 0.12), say('and explain it here, in a sentence or two.', 0.08, 0.62, 0.7, 0.045, { bold: false }), { t: 'rect', x: 0.08, y: 0.24, w: 0.12, h: 0.012, fill: '#e5c07b', width: 0 }],
  Quote: [say('“', 0.08, 0.1, 0.3, 0.3, { font: 'Georgia', color: '#e5c07b' }), say('Leave room for what you do not know yet.', 0.1, 0.34, 0.8, 0.075, { font: 'Georgia', bold: false, italic: true, align: 'center' }), say('Someone wise', 0.1, 0.78, 0.8, 0.038, { align: 'center', color: '#e5c07b' })],
  Notice: [{ t: 'rect', x: 0.06, y: 0.08, w: 0.88, h: 0.84, fill: '', color: '#e5c07b', width: 0.006 }, say('NEW', 0.12, 0.2, 0.76, 0.05, { align: 'center', color: '#e5c07b' }), say('Open day', 0.12, 0.34, 0.76, 0.13, { align: 'center' }), say('Saturday, 10 to 16\nTea is on us', 0.12, 0.66, 0.76, 0.045, { bold: false, align: 'center' })],
};

export function imageMaker(root) {
  let s = { size: 'instagram-post', bg: 'blend', a: '#101424', b: '#d92b6b', angle: 145, pic: null, dim: 35, list: [] }, back, backKey;
  const dims = () => SIZES.find((x) => x[0] === s.size).slice(2), err = h('div', { class: 'error', hidden: true, role: 'alert' }), page = h('div', { class: 'studio' }), pane = h('div', { class: 'fields' }), info = h('small', { class: 'muted' }), S = { class: 'btn small' };
  const problem = (e) => { err.textContent = e.message; err.hidden = false; };
  function background() {
    const key = JSON.stringify({ ...s, list: 0, pic: 0 });
    if (key === backKey && back.pic === s.pic) return back;
    const [w, ht] = dims(), c = s.bg === 'pic' && s.pic ? cover(s.pic, w, ht) : canvas(w, ht), g = c.getContext('2d');
    if (s.bg === 'pic' && s.pic) { g.fillStyle = `rgba(8,10,18,${s.dim / 100})`; g.fillRect(0, 0, w, ht); } else if (s.bg !== 'none') { g.fillStyle = s.bg === 'blend' ? gradient(g, w, ht, s.angle, [s.a, s.b]) : s.a; g.fillRect(0, 0, w, ht); }
    backKey = key; back = Object.assign(c, { pic: s.pic });
    return c;
  }
  const b = board({ view: () => { const [w, ht] = dims(); return { x: 0, y: 0, w, h: ht }; }, base: (g) => g.drawImage(background(), 0, 0), change: () => hist.push(), problem });
  b.list = s.list;
  const hist = history(() => ({ ...s, list: copyList(b.list) }), (x) => { s = { ...x, list: copyList(x.list) }; b.list = s.list; b.sel = null; panel(); b.sync(); b.draw(); });
  const commit = () => hist.push(), live = (k) => (v) => { s[k] = v; b.draw(); }, pick = (k) => (v) => { s[k] = v; commit(); panel(); b.draw(); };
  function start(name) {
    const [w, ht] = dims(), m = Math.min(w, ht), base = { font: 'Space Grotesk', bold: true, italic: false, bg: '', line: 0, lc: '#000000', sh: false, r: 0, a: 100 };
    b.list = STARTS[name].map((o) => (o.t === 'text' ? { ...base, ...o, x: o.x * w, y: o.y * ht, w: o.w * w, h: 1, size: o.size * m } : { color: '#ffffff', radius: 0, r: 0, a: 100, ...o, x: o.x * w, y: o.y * ht, w: o.w * w, h: o.h * ht, width: o.width * m }));
    s.list = b.list; b.select(null);
  }
  function resize(id) {
    const [w, ht] = dims(); s.size = id;
    const [W, H] = dims(), k = Math.min(W, H) / Math.min(w, ht);
    // Everything keeps its place. Shapes follow the canvas, pictures and letters follow its shorter side.
    b.list.forEach((o) => { if (o.p) o.p = o.p.map(([x, y]) => [(x / w) * W, (y / ht) * H]); else { const cx = ((o.x + o.w / 2) / w) * W, cy = ((o.y + o.h / 2) / ht) * H; o.w *= o.t === 'image' ? k : W / w; o.h *= ['image', 'text'].includes(o.t) ? k : H / ht; o.x = cx - o.w / 2; o.y = cy - o.h / 2; } for (const p of ['size', 'width', 'radius', 'line']) if (o[p]) o[p] *= k; });
    commit(); b.setZoom(1);
  }
  const input = h('input', { type: 'file', hidden: true, accept: IMG, onchange: async () => { const f = input.files[0]; input.value = ''; if (f) try { s.pic = await loadImage(f); s.bg = 'pic'; err.hidden = true; commit(); panel(); b.draw(); } catch (e) { problem(e); } } });
  function panel() {
    pane.replaceChildren(...[
      choice('Size', SIZES.map(([id, l, w, ht]) => [id, `${l}, ${w} × ${ht}`]), s.size, resize),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Start from'), h('div', { class: 'copyrow' }, Object.keys(STARTS).map((n) => btn(n, () => { start(n); commit(); }, S)))),
      choice('Background', [['blend', 'Two colours'], ['plain', 'One colour'], ['pic', 'Picture'], ['none', 'See-through']], s.bg, (v) => { if (v === 'pic' && !s.pic) input.click(); pick('bg')(v); }),
      s.bg === 'pic' && h('div', { class: 'copyrow' }, btn('Choose the picture', () => input.click(), S)), s.bg === 'pic' && slider('Darker (%)', s.dim, 0, 90, 1, live('dim'), commit),
      ['blend', 'plain'].includes(s.bg) && h('div', { class: 'row' }, colorBox('Colour', s.a, live('a'), commit), s.bg === 'blend' && colorBox('Second', s.b, live('b'), commit)),
      s.bg === 'blend' && slider('Direction', s.angle, 0, 360, 5, live('angle'), commit),
    ].filter(Boolean));
  }
  const fmt = choice('Save as', [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP']], 'png', () => {});
  const done = (label, then, cls) => { const el = btn(label, async () => { el.disabled = true; try { const [w, ht] = dims(), c = canvas(w, ht), g = c.getContext('2d'); g.drawImage(background(), 0, 0); b.paint(g); const f = await encode(c, fmt.querySelector('select').value, 93, s.size); then(f); info.textContent = `${w} × ${ht}, ${size(f.size)}`; } catch (e) { problem(e); } el.disabled = false; }, { class: cls }); return el; };
  start('Headline'); hist.reset(); panel();
  page.append(err, h('div', { class: 'bar' }, b.bar(['select', 'text', 'rect', 'ellipse', 'line', 'arrow', 'pen', 'image']), h('span', { class: 'sep' }), btn('Undo', () => hist.undo(), S), btn('Redo', () => hist.redo(), S), h('span', { class: 'sep' }), b.zoomBar(), input),
    h('div', { class: 'split' }, b.el, h('div', { class: 'side' }, b.side, h('hr', { style: { width: '100%', border: 0, borderTop: '1px solid var(--soft)' } }), pane, fmt, h('div', { class: 'copyrow' }, done('Save', save, 'btn main'), done('Use in…', handOn, 'btn')), info)));
  keys(page, hist, b);
  root.append(page); b.draw();
}
