// Runs of numbered frames, as emulators and game ports write them: comparing two runs, and finding flicker. Imported by app.js.
import { check, code, group, IMG, many, note, numb, parts, pick, rects, rows, slide } from '../registry.js';
import { bad, base, btn, canvas, encode, ext, fail, file, g2d, h, loadImage, num, range, scaled, tick } from '../lib.js';
import { boxPx, paintText } from '../fx.js';
import { unparse } from '../csv.js';

const { tool } = group('images');
const FRAMES = (label, o) => many(label, IMG, { hint: 'One picture, many, or a whole folder. PPM works too.', ...o });
const AREAS = { r: rects('Areas (optional)', (v) => loadImage(v.a[0]), { key: (v) => v.a[0], multi: true, hint: 'Drag boxes over things that always differ, such as a clock or a frame counter.' }), side: pick('These areas', [['skip', 'are left out'], ['only', 'are the only ones checked']]) };

/* ---------- reading ---------- */
const where = (f) => f.path || f.webkitRelativePath || f.name;
const byNumber = new Intl.Collator('en', { numeric: true });
const inOrder = (l) => [...l].sort((a, b) => byNumber.compare(where(a), where(b)));
const label = (f) => base(f.name);
// The picture without its transparency, in the colours that the file holds. A canvas loses those where a pixel is see-through, a texture keeps them.
let gl = null;
async function solid(f) {
  const c = await loadImage(f), g = g2d(c), img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  let clear = false; for (let i = 3; i < d.length && !clear; i += 4) clear = d[i] < 255;
  if (!clear) return c;
  if (!/^(?:svg|hei[cf])$/.test(ext(f.name))) {
    const bmp = await createImageBitmap(f, { premultiplyAlpha: 'none' }); if (!gl || gl.isContextLost()) gl = new OffscreenCanvas(1, 1).getContext('webgl2') ?? fail('The colours of see-through pixels can\'t be read, because WebGL does not work on this PC.');
    const t = gl.createTexture(), b = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer)); const wrong = gl.getError() || gl.isContextLost();
    gl.deleteFramebuffer(b); gl.deleteTexture(t); bmp.close(); if (wrong) { gl = null; fail(`"${f.name}" can\'t be read without its transparency. It may be too big.`); }
  }
  for (let i = 3; i < d.length; i += 4) d[i] = 255;
  g.putImageData(img, 0, 0);
  return c;
}
async function read(f, size, flat) {
  const c = await (flat ? solid(f) : loadImage(f)), fit = size && (c.width !== size.w || c.height !== size.h) ? scaled(c, size.w, size.h) : c;
  return { w: fit.width, h: fit.height, d: g2d(fit).getImageData(0, 0, fit.width, fit.height).data, c: fit };
}
// 1 for every pixel that counts, or null when all of them do.
function maskOf(w, ht, v) {
  if (!v.r.length) return null;
  const only = v.side === 'only', m = new Uint8Array(w * ht).fill(only ? 0 : 1);
  for (const b of v.r) { const p = boxPx({ width: w, height: ht }, b); for (let y = p.y; y < p.y + p.h; y++) m.fill(only ? 1 : 0, y * w + p.x, y * w + p.x + p.w); }
  return m;
}
const maskFor = (v) => { let last = null, key = ''; return (p) => { if (key !== `${p.w}x${p.h}`) { key = `${p.w}x${p.h}`; last = maskOf(p.w, p.h, v); } return last; }; };

/* ---------- measuring ---------- */
function measure(A, B, mask, tol) {
  const a = A.d, b = B.d, w = A.w, most = [0, 0, 0, 0];
  let n = 0, alpha = 0, seen = 0, total = 0, top = 0, spot = -1, x0 = w, y0 = A.h, x1 = -1, y1 = -1;
  for (let p = 0, i = 0; i < a.length; p++, i += 4) {
    if (mask && !mask[p]) continue;
    seen++;
    const r = Math.abs(a[i] - b[i]), g = Math.abs(a[i + 1] - b[i + 1]), l = Math.abs(a[i + 2] - b[i + 2]), t = Math.abs(a[i + 3] - b[i + 3]), d = Math.max(r, g, l);
    total += r + g + l;
    if (r > most[0]) most[0] = r;
    if (g > most[1]) most[1] = g;
    if (l > most[2]) most[2] = l;
    if (t > most[3]) most[3] = t;
    if (t > tol) alpha++;
    if (d > top) { top = d; spot = p; }
    if (d > tol) { n++; const x = p % w, y = (p - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return { n, alpha, seen, share: seen ? n / seen : 0, mean: seen ? total / seen / 3 : 0, most, top, spot: spot < 0 ? null : [spot % w, Math.floor(spot / w)], box: x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
}
function differ(A, B, mask, tol) {
  if (!B || A.w !== B.w || A.h !== B.h) return true;
  const a = A.d, b = B.d;
  for (let p = 0, i = 0; i < a.length; p++, i += 4) if ((!mask || mask[p]) && (Math.abs(a[i] - b[i]) > tol || Math.abs(a[i + 1] - b[i + 1]) > tol || Math.abs(a[i + 2] - b[i + 2]) > tol)) return true;
  return false;
}
const SMALL = { w: 64, h: 36 };
// One canvas for all of them, kept in normal memory: reading back a new one each time costs 30 times as much.
const small = g2d(canvas(SMALL.w, SMALL.h)); small.imageSmoothingQuality = 'high'; small.globalCompositeOperation = 'copy';
const shrink = (p) => { small.drawImage(p.c, 0, 0, SMALL.w, SMALL.h); return small.getImageData(0, 0, SMALL.w, SMALL.h).data; };
// The B frame nearest to each A frame, at most `reach` frames before or after its partner. While nothing moves, the last offset stays.
function align(a, b, home, reach, mask) {
  let last = 0;
  return a.map((s, i) => {
    if (home[i] < 0) return -1;
    let best = -1, cost = Infinity;
    for (let j = Math.max(0, home[i] - reach); j <= Math.min(b.length - 1, home[i] + reach); j++) {
      let d = 0; for (let k = 0; k < s.length; k++) if (!mask || mask[k >> 2]) d += Math.abs(s[k] - b[j][k]);
      const o = j - home[i], c = d / s.length + 0.002 * Math.abs(o - last) + 0.0001 * Math.abs(o);
      if (c < cost) { cost = c; best = j; }
    }
    if (best >= 0) last = best - home[i];
    return best;
  });
}
// Partners by name, else by frame number, else by position. -1 where B has no such name or number.
function partners(A, B) {
  const inside = (f) => { const p = where(f).split('/'); return base(p.slice(p.length > 1 ? 1 : 0).join('/')).toLowerCase(); }, number = (f) => label(f).match(/(\d+)\D*$/)?.[1].replace(/^0+(?=\d)/, '');
  for (const key of [inside, number]) { const at = new Map(B.map((f, j) => [key(f), j])); if (A.some((f) => key(f) && at.has(key(f)))) return A.map((f) => at.get(key(f)) ?? -1); }
  return A.map((_, i) => i);
}

/* ---------- drawing ---------- */
function heat(A, B, mask, tol) {
  const c = canvas(A.w, A.h), g = c.getContext('2d'), img = g.createImageData(A.w, A.h), o = img.data, a = A.d, b = B.d;
  for (let p = 0, i = 0; i < o.length; p++, i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3])), k = Math.sqrt(d / 255);
    // Left out: blue. The same: a dark copy of the picture. Small to big differences: purple, red, yellow, white.
    if (mask && !mask[p]) { o[i] = 24; o[i + 1] = 34; o[i + 2] = 74; } else if (d <= tol) o[i] = o[i + 1] = o[i + 2] = (a[i] + a[i + 1] + a[i + 2]) / 12; else { o[i] = 90 + 330 * k; o[i + 1] = 510 * k - 200; o[i + 2] = k < 0.6 ? 120 - 150 * k : 900 * k - 645; }
    o[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
// Pictures in rows, with a line of text above each row. Small ones are enlarged with sharp pixels.
function sheet(list, heads) {
  const w = Math.max(160, Math.min(480, 8 * Math.max(...list.map((r) => r.pics[0].width)))), cols = list[0].pics.length, zoom = (p) => Math.min(w / p.width, 540 / p.height);
  let y = 34; const tops = list.map((r) => { const t = y; y += Math.ceil(r.pics[0].height * zoom(r.pics[0])) + 34; return t; });
  const o = canvas(cols * (w + 8) + 8, y, '#0b0e19'), g = o.getContext('2d');
  heads.forEach((t, i) => paintText(g, t, { x: 8 + i * (w + 8), y: 8, size: 15, color: '#e5c07b', width: w, max: 1 }));
  list.forEach((r, k) => { paintText(g, r.text, { x: 8, y: tops[k] + 4, size: 14, weight: 400, color: '#eef1f8', width: o.width - 16, max: 1 }); r.pics.forEach((p, i) => { const z = zoom(p); g.imageSmoothingEnabled = z < 1; g.drawImage(p, 8 + i * (w + 8), tops[k] + 26, p.width * z, p.height * z); }); });
  return o;
}
// Shows one pair at a time: A, B or the differences, the values of a pixel, and the same spot of all three at eight times the size.
function viewer(pair) {
  const SPOT = 32, big = h('canvas', { style: { maxWidth: '100%', maxHeight: '60vh', cursor: 'crosshair' } }), title = h('strong', { 'aria-live': 'polite' }), values = h('div', { class: 'mono' });
  const near = ['A', 'B', 'Differences'].map((t) => ({ t, c: canvas(SPOT * 8, SPOT * 8) }));
  const at = (l) => h('input', { type: 'number', min: 0, value: 0, 'aria-label': `Pixel ${l}`, oninput: () => look(+x.value, +y.value) }), x = at('x'), y = at('y');
  let p = null, shown = 2, asked = 0;
  const tabs = near.map(({ t }, i) => btn(t, () => { shown = i; draw(); }, { class: 'btn small' }));
  function draw() { tabs.forEach((b, i) => b.setAttribute('aria-pressed', i === shown)); const c = p.pics[shown]; big.width = c.width; big.height = c.height; big.getContext('2d').drawImage(c, 0, 0); }
  function look(px, py) {
    if (!(px >= 0 && py >= 0 && px < p.a.w && py < p.a.h)) return;
    px = Math.floor(px); py = Math.floor(py); x.value = px; y.value = py;
    const i = (py * p.a.w + px) * 4, of = (q) => [...q.d.subarray(i, i + 4)].join(', ');
    values.textContent = `A ${of(p.a)}  ·  B ${of(p.b)}  (red, green, blue, alpha)`;
    near.forEach(({ c }, k) => { const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height); g.drawImage(p.pics[k], px - SPOT / 2, py - SPOT / 2, SPOT, SPOT, 0, 0, c.width, c.height); g.strokeStyle = '#ff286e'; g.strokeRect(SPOT * 4 - 0.5, SPOT * 4 - 0.5, 9, 9); });
  }
  big.onclick = (e) => { const r = big.getBoundingClientRect(); look(((e.clientX - r.left) / r.width) * big.width, ((e.clientY - r.top) / r.height) * big.height); };
  return {
    async show(i) { const mine = ++asked, q = await pair(i); if (mine !== asked) return; p = q; title.textContent = p.text; x.max = p.a.w - 1; y.max = p.a.h - 1; draw(); look(...(p.m.spot ?? [p.a.w >> 1, p.a.h >> 1])); },
    el: h('div', { class: 'studio' }, title, h('div', { class: 'bar' }, tabs, h('span', { class: 'sep' }), h('label', {}, 'x', x), h('label', {}, 'y', y), values), h('div', { class: 'stage' }, big),
      h('div', { class: 'bar' }, near.map(({ t, c }) => h('div', {}, h('div', { class: 'kicker' }, `${t.toUpperCase()} ×8`), c))), h('small', { class: 'muted' }, 'Click the picture to look closer at another spot. It starts at the biggest difference.')),
  };
}

/* ---------- comparing two runs ---------- */
const pct = (x) => `${num(x * 100, x && x < 0.0001 ? 5 : 3)}%`, mean = (x) => (x && x < 0.001 ? 'under 0.001' : num(x, 3)), faint = (m) => !m.n && m.alpha > 0, sign = (o) => (o > 0 ? `+${o}` : `${o}`), area = (b) => (b ? `${b.x}, ${b.y} · ${b.w} × ${b.h}` : '–');
// Two lines for every 100 frames: "#" for a new picture, "." for a repeat.
function strips(a, b, A, B) {
  const wide = Math.max(...[...A, ...B].map((f) => label(f).length)), line = (t, l, F, i) => (l.length > i ? `${t} ${label(F[i]).padEnd(wide)}  ${l.slice(i, i + 100).map((x) => (x ? '#' : '.')).join('')}\n` : '');
  let out = ''; for (let i = 0; i < Math.max(a.length, b.length); i += 100) out += line('A', a, A, i) + line('B', b, B, i);
  return out;
}
tool('frame-compare', 'Frame Compare', 'Two pictures or two runs of frames: what differs, where, and how far they are out of step', {
  a: FRAMES('Drop the first frames (A)'), b: FRAMES('Drop the second frames (B)'),
  tol: slide('Ignore differences up to', 8, 0, 100, 1, { hint: 'Per colour channel, from 0 to 255.' }), flat: check('Ignore transparency', false, { hint: 'Compares only the colours, those of see-through pixels too.' }), reach: numb('Search range (frames)', 24, { min: 0, max: 500, step: 1, hint: 'How far out of step the two runs may be.' }), ...AREAS,
}, async (v, ctx) => {
  const A = inOrder(v.a), B = inOrder(v.b), run = A.length > 1 || B.length > 1, maskAt = maskFor(v), home = partners(A, B), steps = A.length + (run ? A.length + B.length : 0);
  let done = 0, to = home.map((j) => (j < B.length ? j : -1)), fresh = null, usual = 0;
  const step = async (f) => { ctx.progress(done / steps, `${f.name} (${++done} of ${steps})`); await tick(); return !ctx.signal.aborted; };
  if (run) {
    const scan = async (list) => {
      const tiny = [], news = []; let last = null;
      for (const f of list) { if (!(await step(f))) return null; const p = await read(f, null, v.flat); tiny.push(shrink(p)); news.push(differ(p, last, maskAt(p), v.tol)); last = p; }
      return { tiny, news };
    };
    const a = await scan(A), b = a && await scan(B); if (!b) return null;
    fresh = [a.news, b.news]; to = align(a.tiny, b.tiny, home, v.reach, maskOf(SMALL.w, SMALL.h, v));
    // Where B runs late, the last frames of A come after its end. They have no partner, so they are no difference either.
    const times = new Map(); to.forEach((j, i) => { if (j >= 0) times.set(j - home[i], (times.get(j - home[i]) ?? 0) + 1); });
    [usual] = [...times].sort((x, y) => y[1] - x[1])[0] ?? [0];
    if (usual) to = to.map((j, i) => (home[i] >= 0 && home[i] + usual >= 0 && home[i] + usual < B.length ? j : -1));
  }
  // The bigger picture is shrunk to the smaller one, so that a port can be held against the original.
  const load = async (i) => {
    let a = await read(A[i], null, v.flat), b = await read(B[to[i]], null, v.flat); const sizes = [`${a.w} × ${a.h}`, `${b.w} × ${b.h}`];
    if (sizes[0] !== sizes[1]) { if (a.w * a.h > b.w * b.h) a = await read(A[i], b, v.flat); else b = await read(B[to[i]], a, v.flat); }
    const mask = maskAt(a); return { a, b, mask, sizes, m: measure(a, b, mask, v.tol) };
  };
  // Where B runs early, the first frames of A come before its start. Repeats of the last one show a picture from that time too. No more of them than A usually shows of a picture: the start may be still.
  const all = [], early = [], holds = []; for (const x of fresh?.[0] ?? []) if (x || !holds.length) holds.push(1); else holds[holds.length - 1]++;
  const most = Math.min(-usual, Math.max(1, holds.sort((x, y) => x - y)[(holds.length - 1) >> 1] - 1)), start = to.findIndex((j) => j >= 0) - 1;
  const repeats = async (i) => { const p = await read(A[i], null, v.flat); return !differ(p, await read(A[start], null, v.flat), maskAt(p), v.tol); };
  for (const [i, f] of A.entries()) { if (!(await step(f))) return null; if (to[i] >= 0) { const { m, sizes } = await load(i); (!all.length && early.length < most && start >= 0 && m.n && await repeats(i) ? early : all).push({ i, j: to[i], off: to[i] - home[i], m, sizes }); } }
  if (!all.length) all.push(...early.splice(0));
  const left = early.length;
  if (!all.length) fail('No frame of A has a partner in B.');
  if (!all[0].m.seen) fail('The areas leave nothing to check.');

  const worst = [...all].sort((x, y) => y.m.share - x.m.share || y.m.top - x.m.top || y.m.alpha - x.m.alpha), unlike = all.filter((x) => x.m.n || x.m.alpha), clear = all.filter((x) => faint(x.m)).length;
  const look = async (x) => { const p = await load(x.i); return { ...p, text: `${label(A[x.i])} ↔ ${label(B[x.j])}${run ? ` (${sign(x.off)})` : ''} · ${faint(x.m) ? `${num(x.m.alpha)} pixels differ, only in their transparency` : `${pct(x.m.share)} of the pixels differ`}`, pics: [p.a.c, p.b.c, heat(p.a, p.b, p.mask, v.tol)] }; };
  const view = viewer((k) => look(worst[k])), pics = []; await view.show(0);
  for (const x of worst.slice(0, 12)) if (x === worst[0] || x.m.n || x.m.alpha) pics.push(await look(x));
  const table = [['frame_a', 'frame_b', 'offset', 'differing_pixels', 'differing_percent', 'average_difference', 'max_red', 'max_green', 'max_blue', 'max_alpha', 'alpha_pixels', 'area_x', 'area_y', 'area_width', 'area_height', 'worst_x', 'worst_y', ...(run ? ['new_in_a', 'new_in_b'] : [])],
    ...all.map(({ i, j, off, m }) => [A[i].name, B[j].name, off, m.n, +(m.share * 100).toPrecision(6), +m.mean.toPrecision(6), ...m.most, m.alpha, m.box?.x, m.box?.y, m.box?.w, m.box?.h, m.spot?.[0], m.spot?.[1], ...(run ? [+fresh[0][i], +fresh[1][j]] : [])])];
  const files = [await encode(sheet(pics, ['A', 'B', 'DIFFERENCES']), 'png', 100, run ? 'worst-frames' : 'differences'), file(await unparse(table), 'frames.csv')];
  const uneven = all.find((x) => x.sizes[0] !== x.sizes[1]), said = uneven && note(`The pictures have different sizes (${uneven.sizes.join(' and ')}), so the bigger one was shrunk first.`);
  if (!run) {
    const { m } = all[0];
    return parts(unlike.length ? bad(`✗ The pictures differ${faint(m) ? ', but only in their transparency' : ''}.`) : null, said, { Result: unlike.length ? 'Different' : m.top || m.most[3] ? 'The same within the limit' : 'Exactly the same', 'Pixels that differ': `${num(m.n)} of ${num(m.seen)} (${pct(m.share)})`, 'Average difference': mean(m.mean), 'Biggest difference': `red ${m.most[0]}, green ${m.most[1]}, blue ${m.most[2]}, alpha ${m.most[3]}`, 'Biggest at': m.spot ? m.spot.join(', ') : '–', 'Area with differences': area(m.box), 'Pixels with another alpha': num(m.alpha) }, view.el, files);
  }
  const shares = all.map((x) => x.m.share).sort((x, y) => x - y), middle = (shares[(shares.length - 1) >> 1] + shares[shares.length >> 1]) / 2, news = (k, l) => `${num(fresh[k].filter(Boolean).length)} in ${num(l.length)} frames`;
  const spans = [], often = all.filter((x) => x.off === usual).length, size = Math.abs(usual); for (const x of all) { const s = spans.at(-1); if (s?.off === x.off) { s.to = x.i; s.n++; } else spans.push({ from: x.i, to: x.i, off: x.off, n: 1 }); }
  return parts(unlike.length ? bad(`✗ ${num(unlike.length)} of ${num(all.length)} frames differ${clear === unlike.length ? ', but only in their transparency' : ''}.`) : null, said, { 'Frames that differ': `${num(unlike.length)} of ${num(all.length)}`, ...(clear ? { 'Only in their transparency': num(clear) } : {}), Timing: `${usual ? `B is ${num(size)} frame${size === 1 ? '' : 's'} ${usual > 0 ? 'late' : 'early'}` : 'In step'} (${num(often)} of ${num(all.length)} frames)`, 'Usual difference': pct(middle), 'Highest difference': `${pct(worst[0].m.share)} in ${label(A[worst[0].i])}`, 'New pictures in A': news(0, A), 'New pictures in B': news(1, B), ...(A.length - left > all.length ? { 'Without a partner': num(A.length - left - all.length) } : {}), ...(left ? { 'Left out': `${num(left)} that ${left === 1 ? 'differs, a repeat' : 'differ, repeats'} of a picture from before B starts` } : {}) },
    view.el, rows(worst.map((x, k) => ({ 'Frame in A': label(A[x.i]), 'Nearest in B': label(B[x.j]), Offset: sign(x.off), Differs: pct(x.m.share), Pixels: x.m.n, Average: mean(x.m.mean), 'Red, green, blue': x.m.most.slice(0, 3).join(', '), 'Other alpha': x.m.alpha, Area: area(x.m.box), ' ': btn('Show', () => { view.show(k); view.el.scrollIntoView({ block: 'start' }); }, { class: 'btn small', 'aria-label': `Show ${label(A[x.i])}` }) }))),
    spans.length > 1 && parts('Where the timing changes. "+2" means that B shows the same picture 2 frames later.', rows(spans.map((s) => ({ From: label(A[s.from]), To: label(A[s.to]), Frames: s.n, Offset: sign(s.off) })))),
    'New pictures (#) and repeats (.), 100 frames to a line', code(strips(...fresh, A, B), 'new-frames.txt'), files);
}, { go: 'Compare', layout: 'stack', tags: 'diff emulator port screenshots ppm offset lag regression heat map' });

/* ---------- flicker ---------- */
const TILES = { x: 50, y: 30 };
const tileOf = (q, p) => { const x = q % p.w, y = (q - x) / p.w; return Math.floor((y * TILES.y) / p.h) * TILES.x + Math.floor((x * TILES.x) / p.w); };
// The picture in tiles: how much of each one is in this list of pixels, from 0 to 1.
const shares = (list, p) => { const t = new Float32Array(TILES.x * TILES.y), one = t.length / (p.w * p.h); for (const q of list) t[tileOf(q, p)] += one; return t; };
// The biggest value of each tile and the ones around it.
const around = (t) => t.map((_, i) => { const x = i % TILES.x, y = (i - x) / TILES.x; let m = 0; for (let r = Math.max(0, y - 1); r <= Math.min(TILES.y - 1, y + 1); r++) for (let c = Math.max(0, x - 1); c <= Math.min(TILES.x - 1, x + 1); c++) m = Math.max(m, t[r * TILES.x + c]); return m; });
// Does the colour that pixel q has in p also come or go in these pictures of the other run, in the same place or up to 3 pixels away? In wide pictures the steps are longer.
// A colour that is always there does not count: it is what shows when something in front of it vanishes.
function passes(near, p, q, tol) {
  const { w, h: high } = near[0], x = q % p.w, cx = Math.floor((x * w) / p.w), cy = Math.floor((((q - x) / p.w) * high) / p.h), step = Math.max(1, Math.round(w / 400)), k = q * 4;
  for (let r = Math.max(cy % step, cy - 3 * step); r <= cy + 3 * step && r < high; r += step) for (let c = Math.max(cx % step, cx - 3 * step); c <= cx + 3 * step && c < w; c += step) {
    const m = (r * w + c) * 4; let there = 0;
    for (const { d } of near) if (Math.abs(p.d[k] - d[m]) < tol && Math.abs(p.d[k + 1] - d[m + 1]) < tol && Math.abs(p.d[k + 2] - d[m + 2]) < tol) there++;
    if (there && there < near.length) return true;
  }
  return false;
}
tool('flicker-finder', 'Flicker Finder', 'Finds things in a run of frames that change for a moment and then change back', {
  a: FRAMES('Drop the frames', { min: 3 }), b: FRAMES('Drop the same moment from another run (optional)', { optional: true, hint: 'What changes for a moment there too is left out. This helps when the camera moves. It works best if both runs have the same frame rate.' }),
  tol: slide('A change counts from', 24, 1, 200, 1, { hint: 'Per colour channel, from 0 to 255.' }), least: numb('Smallest flicker (pixels)', 60, { min: 1, step: 1 }), long: numb('Longest flicker (frames)', 1, { min: 1, max: 60, step: 1 }), ...AREAS,
}, async (v, ctx) => {
  const F = inOrder(v.a), B = inOrder(v.b), maskAt = maskFor(v), hits = [], far = (s, t, k) => Math.max(Math.abs(s[k] - t[k]), Math.abs(s[k + 1] - t[k + 1]), Math.abs(s[k + 2] - t[k + 2])), steps = B.length + F.length * (B.length ? 2 : 1);
  let done = 0, wide = 0, same = 0;
  const step = async (f) => { ctx.progress(done / steps, `${f.name} (${++done} of ${steps})`); await tick(); return !ctx.signal.aborted; };
  // Three different pictures in a row, and the pixels that change and change back. A repeated frame only makes the last picture longer.
  const scan = async (list, long, found, each) => {
    let before = null, odd = null, last = null; const news = new Set();
    for (const [i, f] of list.entries()) {
      if (!(await step(f))) return null;
      const p = await read(f), mask = maskAt(p), l = []; each?.(p);
      if (last && !differ(p, last, mask, 0)) { last.long++; continue; }
      news.add(i); before = odd; odd = last; last = Object.assign(p, { at: i, long: 1 });
      if (!before || odd.long > long || [before, odd].some((q) => q.w !== p.w || q.h !== p.h)) continue;
      // Back means: closer to the first picture than a quarter of what counts as a change.
      for (let q = 0, k = 0; k < p.d.length; q++, k += 4) if ((!mask || mask[q]) && far(p.d, odd.d, k) >= v.tol && far(odd.d, before.d, k) >= v.tol && far(p.d, before.d, k) < v.tol / 4) l.push(q);
      await found(l, before, odd, p);
    }
    return news;
  };
  const other = []; let to = null, fresh = null;
  if (B.length) {
    const tiny = [], small = [];
    // shortcut: up to four times as many frames for a picture, enough for 15 against 60 per second.
    fresh = await scan(B, 4 * v.long, (l, _, odd, p) => { other.push({ from: odd.at, to: odd.at + odd.long - 1, t: around(shares(l, p)) }); }, (p) => small.push(shrink(p)));
    if (!fresh) return null;
    for (const f of F) { if (!(await step(f))) return null; tiny.push(shrink(await read(f))); }
    // One frame can be nearest to a wrong one when little moves, so each takes the middle offset of the frames around it.
    const home = partners(F, B), near = align(tiny, small, home, 24, maskOf(SMALL.w, SMALL.h, v));
    to = home.map((h, i) => { const l = range(31, (k) => i - 15 + k).filter((k) => near[k] >= 0).map((k) => near[k] - home[k]).sort((x, y) => x - y), j = h + l[l.length >> 1], real = Math.min(Math.max(j, 0), B.length - 1); return h >= 0 && Math.abs(j - real) <= 2 ? real : -1; });
  }
  const kept = new Map(), frameB = async (j) => { if (!kept.has(j)) { if (kept.size > 7) kept.delete(kept.keys().next().value); kept.set(j, await read(B[j])); } return kept.get(j); };
  // Without the tiles that flicker about as much in the other run: a turning camera makes thin things flicker in every run.
  // Where the other run repeats a picture, a thin thing can pass between two of its pictures, so there the colours that come and go near it count too.
  const own = async (l, odd) => {
    const j = to[odd.at], five = range(5, (k) => j - 2 + k).filter((i) => B[i]); let left = l;
    if (five.some((i) => !fresh.has(i))) {
      const near = [await frameB(j)]; for (const i of five) if (i !== j) { const o = await frameB(i); if (o.w === near[0].w && o.h === near[0].h) near.push(o); }
      left = [];
      for (const [n, q] of l.entries()) { if (n % 2e5 === 0) await tick(); if (ctx.signal.aborted) break; if (!passes(near, odd, q, v.tol)) left.push(q); }
    }
    const t = shares(left, odd), there = other.filter((o) => o.from <= j + 2 && o.to >= j - 2), usual = t.map((_, i) => Math.max(0, ...there.map((o) => o.t[i])));
    return left.filter((q) => { const i = tileOf(q, odd); return t[i] > usual[i] + Math.min(0.2, 4 * usual[i]); });
  };
  const news = await scan(F, v.long, async (all, before, odd, p) => {
    if (all.length < v.least) return;
    const l = to?.[odd.at] >= 0 ? await own(all, odd) : all, n = l.length;
    if (n < v.least) { same++; return; }
    let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1; for (const q of l) { const x = q % p.w, y = (q - x) / p.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const hit = { f: F[odd.at], long: odd.long, n, box: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } }; hits.push(hit); if (hit.box.w * hit.box.h * 2 > p.w * p.h) wide++;
    if (hits.length > 40) return; // shortcut: pictures for the first 40 only; the table and the CSV have all of them.
    const x = Math.max(0, x0 - 12), y = Math.max(0, y0 - 12); hit.pics = [before, odd, p].map((s) => { const o = canvas(Math.min(p.w, x1 + 13) - x, Math.min(p.h, y1 + 13) - y); o.getContext('2d').drawImage(s.c, -x, -y); return o; });
  });
  if (!news) return null;
  const alone = to?.filter((j) => j < 0).length, facts = { Flickers: num(hits.length), ...(to ? { 'Left out, the other run looks alike': num(same) } : {}), Frames: num(F.length), 'New pictures': num(news.size), ...(alone ? { 'Frames without a partner': num(alone) } : {}) };
  if (!hits.length) return parts(same ? 'No flicker found, apart from the moments where the other run looks alike. A small flicker can hide in those.' : note('✓ No flicker found.'), facts);
  const pics = []; for (const x of hits.filter((y) => y.pics).sort((a, b) => b.n - a.n).slice(0, 12)) pics.push(await encode(sheet([{ text: `${label(x.f)} · ${num(x.n)} pixels in ${area(x.box)}`, pics: x.pics }], ['BEFORE', 'FLICKER', 'AFTER']), 'png', 100, `flicker-${label(x.f)}`));
  return parts(wide > 2 && wide * 4 > news.size ? `Many frames change all over the picture, so the scene itself is probably moving. Raise "Smallest flicker"${to ? ' or check only one area.' : ', check only one area, or add the same moment from another run.'}` : null, facts, rows(hits.map((x) => ({ Frame: label(x.f), 'Frames long': x.long, Pixels: x.n, Area: area(x.box) }))), [...pics, file(await unparse([['frame', 'frames_long', 'pixels', 'x', 'y', 'width', 'height'], ...hits.map((x) => [x.f.name, x.long, x.n, x.box.x, x.box.y, x.box.w, x.box.h])]), 'flicker.csv')]);
}, { go: 'Find flicker', layout: 'stack', tags: 'blink glitch emulator port screenshots ppm' });
