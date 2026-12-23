// Text from pictures. Japanese: the two Meiki models (one finds the rows, one reads them). English: Tesseract, in a worker.
import { canvas, clamp, g2d, range, tick } from './lib.js';

/* ---------- English ---------- */
const TESS = '/lib/tesseract-wasm/dist/';
let engine;
async function startEnglish() {
  const { OCRClient } = await import(`${TESS}lib.js`), get = (url) => fetch(url);
  const client = new OCRClient({ workerURL: `${TESS}tesseract-worker.js`, wasmBinary: await (await get(`${TESS}tesseract-core.wasm`)).arrayBuffer() });
  const packed = await get('/lib/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz');
  await client.loadModel(await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return client;
}
async function english(src) {
  const client = await (engine ??= startEnglish().catch((e) => { engine = null; throw e; }));
  // Small letters are read far better at twice the size. Very big pictures would need too much memory.
  const px = src.width * src.height, k = px < 1.5e6 ? Math.min(2, 16384 / Math.max(src.width, src.height)) : Math.min(1, Math.sqrt(3e7 / px)), c = canvas(src.width * k, src.height * k, '#fff'), g = g2d(c);
  g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  await client.loadImage(g.getImageData(0, 0, c.width, c.height));
  try { return (await client.getText()).replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim(); } finally { await client.clearImage(); }
}

/* ---------- Japanese ---------- */
const PAGE = [960, 544], ROW = [960, 32], LONGEST = 26; // letters across that one look at a row can take in
// The reader turns these rare words around.
const SWAPPED = [['儡傀', '傀儡'], ['談冗', '冗談'], ['汰淘', '淘汰'], ['沱滂', '滂沱'], ['攣痙', '痙攣'], ['酊酩', '酩酊'], ['麭麺', '麺麭'], ['哭慟', '慟哭']];
let models;
async function startJapanese() {
  const ort = await import('ort');
  ort.env.wasm.wasmPaths = '/lib/onnxruntime-web/dist/';
  const [finder, reader] = await Promise.all(['meiki.text.detect.v0.1.960x544', 'meiki.text.rec.v0.960x32'].map((n) => ort.InferenceSession.create(`/models/${n}.onnx`, { executionProviders: ['wasm'] })));
  return { ort, finder, reader };
}
// Part of a picture at the top left of a black canvas, as the models learned it: blue, green, red from 0 to 1.
async function ask({ ort }, model, src, [x0, y0, x1, y1], [w, h], [W, H], size) {
  const c = canvas(W, H, '#000'), g = g2d(c), n = W * H, f = new Float32Array(n * 3);
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); // for see-through pictures
  g.imageSmoothingQuality = 'medium'; g.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
  const d = g.getImageData(0, 0, W, H).data;
  for (let i = 0; i < n; i++) { f[i] = d[i * 4 + 2] / 255; f[n + i] = d[i * 4 + 1] / 255; f[2 * n + i] = d[i * 4] / 255; }
  const out = await model.run({ images: new ort.Tensor('float32', f, [1, 3, H, W]), orig_target_sizes: new ort.Tensor('int64', BigInt64Array.from(size, (x) => BigInt(Math.trunc(x))), [1, 2]) });
  return model.outputNames.map((k) => out[k].data);
}
// Where a long row may be cut: the emptiest column near the end of what fits.
function pieces(src, [x0, y0, x1, y1]) {
  const h = y1 - y0, w = x1 - x0, most = h * LONGEST, out = [];
  if (w <= most) return [[x0, y0, x1, y1]];
  const d = g2d(src).getImageData(x0, y0, w, h).data, busy = range(w, (x) => { let lo = 255, hi = 0; for (let y = 0; y < h; y++) { const v = d[(y * w + x) * 4 + 1]; if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; });
  let at = 0;
  while (w - at > most) { let cut = at + most, best = Infinity; for (let x = at + most; x > at + most * 0.75; x--) if (busy[x] < best) { best = busy[x]; cut = x; } out.push([x0 + at, y0, x0 + cut, y1]); at = cut; }
  return [...out, [x0 + at, y0, x1, y1]];
}
async function readRow(M, src, area) {
  let all = '';
  for (const a of pieces(src, area)) {
    const scaled = Math.max(1, Math.round(((a[2] - a[0]) * ROW[1]) / (a[3] - a[1]))), fit = scaled > ROW[0] ? [ROW[0], Math.max(1, Math.round((ROW[0] * ROW[1]) / scaled))] : [scaled, ROW[1]];
    const [letters, boxes, sure] = await ask(M, M.reader, src, a, fit, ROW, ROW), kept = [];
    const seen = range(sure.length, (i) => ({ c: letters[i], a: boxes[i * 4], z: Math.min(fit[0], boxes[i * 4 + 2]), sure: sure[i] })).filter((s) => s.sure >= 0.1 && s.a < fit[0]).sort((p, q) => q.sure - p.sure);
    // It offers several guesses for one letter. The surest one stays.
    for (const s of seen) if (!kept.some((k) => (Math.min(s.z, k.z) - Math.max(s.a, k.a)) / Math.max(1e-6, Math.min(s.z - s.a, k.z - k.a)) > 0.3)) kept.push(s);
    all += kept.sort((p, q) => p.a - q.a).map((s) => String.fromCodePoint(s.c)).join('');
  }
  return SWAPPED.reduce((t, [wrong, right]) => t.replaceAll(wrong, right), all);
}
// Text reads the same with a little more around it. Shapes that only look like text do not.
function agree(a, b) { const left = [...b], n = [...a].length; let same = 0; for (const c of a) { const i = left.indexOf(c); if (i >= 0) { left.splice(i, 1); same++; } } return same * 4 >= Math.max(n, left.length + same) * 3; }
async function japanese(src, ctx) {
  const M = await (models ??= startJapanese().catch((e) => { models = null; throw e; })), W = src.width, H = src.height, rows = [];
  // A tall page is looked at in overlapping parts, so that its letters stay big enough.
  const tall = Math.max(1, Math.round((W * PAGE[1]) / PAGE[0])), step = Math.round(tall * 0.75), count = H <= tall * 1.2 ? 1 : Math.ceil((H - tall) / step) + 1;
  for (let i = 0; i < count; i++) {
    if (ctx.signal.aborted) return '';
    await tick();
    const y = count === 1 ? 0 : Math.min(i * step, H - tall), h = count === 1 ? H : tall, k = Math.min(PAGE[0] / W, PAGE[1] / h);
    const [, boxes, sure] = await ask(M, M.finder, src, [0, y, W, y + h], [Math.max(1, Math.floor(W * k)), Math.max(1, Math.floor(h * k))], PAGE, [PAGE[0] / k, PAGE[1] / k]);
    for (let j = 0; j < sure.length; j++) {
      if (sure[j] <= 0.5) continue;
      const [x0, y0, x1, y1] = [0, 1, 2, 3].map((n) => clamp(Math.trunc(boxes[j * 4 + n]), 0, n % 2 ? h : W)), edge = tall * 0.01;
      // shortcut: rows running down the page are left out, they need Meiki's third model
      if (x1 <= x0 || y1 - y0 > x1 - x0 || y1 <= y0 || (y && y0 < edge) || (y + h < H && y1 > h - edge)) continue;
      const a = [x0, y + y0, x1, y + y1], twin = rows.some((r) => Math.min(r[3], a[3]) - Math.max(r[1], a[1]) > (a[3] - a[1]) / 2 && Math.min(r[2], a[2]) - Math.max(r[0], a[0]) > (a[2] - a[0]) / 2);
      if (!twin) rows.push(a);
    }
  }
  rows.sort((a, b) => a[3] - b[3]);
  const out = [];
  for (const a of rows) {
    if (ctx.signal.aborted) return '';
    const text = await readRow(M, src, a); await tick();
    if (text && agree(text, await readRow(M, src, [Math.max(0, a[0] - 2), Math.max(0, a[1] - 2), Math.min(W, a[2] + 2), Math.min(H, a[3] + 2)]))) out.push(text);
  }
  return out.join('\n');
}

// One picture at a time: both readers hold the picture they work on.
let last = Promise.resolve();
export const readPicture = (src, lang, ctx) => (last = last.catch(() => {}).then(() => (ctx.signal.aborted ? '' : lang === 'ja' ? japanese(src, ctx) : english(src))));
