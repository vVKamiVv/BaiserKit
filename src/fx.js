// Picture effects. Every function takes a canvas and returns a new one, so the original stays untouched.
import { canvas, clamp, clone, convolve, filtered, g2d, luma, pixels, rgb, scaled, wrapText } from './lib.js';
import { seenAs } from './color.js';

export const FONTS = ['Space Grotesk', 'Segoe UI', 'Arial', 'Bahnschrift', 'Impact', 'Georgia', 'Times New Roman', 'Trebuchet MS', 'Comic Sans MS', 'Segoe Script', 'Courier New', 'JetBrains Mono'];
const curve = (c, f) => { const t = Uint8ClampedArray.from({ length: 256 }, (_, i) => f(i)); return pixels(c, (r, g, b) => [t[r], t[g], t[b]]); };
const data = (c) => g2d(c).getImageData(0, 0, c.width, c.height);
// k of b over a, pixel by pixel.
export function mix(a, b, k) {
  if (k >= 1) return b;
  const B = data(b).data; let i = -4;
  return pixels(a, (r, g, bl, al) => { i += 4; return [r + (B[i] - r) * k, g + (B[i + 1] - g) * k, bl + (B[i + 2] - bl) * k, al + (B[i + 3] - al) * k]; });
}

/* ---------- tone and colour ---------- */
export const gray = (c, how = 'luma') => pixels(c, how === 'average' ? (r, g, b) => { const x = (r + g + b) / 3; return [x, x, x]; } : how === 'light' ? (r, g, b) => { const x = (Math.max(r, g, b) + Math.min(r, g, b)) / 2; return [x, x, x]; } : (r, g, b) => { const x = luma(r, g, b); return [x, x, x]; });
export const sepia = (c) => pixels(c, (r, g, b) => [0.393 * r + 0.769 * g + 0.189 * b, 0.349 * r + 0.686 * g + 0.168 * b, 0.272 * r + 0.534 * g + 0.131 * b]);
export const invert = (c) => curve(c, (x) => 255 - x);
export const gamma = (c, k) => curve(c, (x) => 255 * (x / 255) ** (1 / k));
export const posterize = (c, n) => curve(c, (x) => (Math.round((x / 255) * (n - 1)) * 255) / (n - 1));
export const solarize = (c, t) => curve(c, (x) => (x > t ? 255 - x : x));
export const threshold = (c, t, dark = '#000000', light = '#ffffff') => { const a = rgb(dark), b = rgb(light); return pixels(c, (r, g, bl) => (luma(r, g, bl) >= t ? b : a)); };
export const hue = (c, deg) => filtered(c, `hue-rotate(${deg}deg)`);
export const duotone = (c, dark, light) => { const a = rgb(dark), b = rgb(light); return pixels(c, (r, g, bl) => { const t = luma(r, g, bl) / 255; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }); };
export const colorize = (c, color) => { const k = rgb(color); return pixels(c, (r, g, b) => { const l = luma(r, g, b) / 255; return k.map((x) => (l < 0.5 ? x * 2 * l : x + (255 - x) * (2 * l - 1))); }); };
export const seen = (c, kind) => pixels(c, seenAs(kind));
// Otsu: the brightness that best parts a picture into dark and light.
export function otsu(c) {
  const h = new Float64Array(256), d = data(c).data;
  for (let i = 0; i < d.length; i += 4) h[Math.round(luma(d[i], d[i + 1], d[i + 2]))]++;
  const n = d.length / 4, total = h.reduce((a, x, i) => a + x * i, 0);
  let w = 0, s = 0, best = 0, at = 128;
  for (let t = 0; t < 256; t++) { w += h[t]; if (!w) continue; if (w === n) break; s += t * h[t]; const v = w * (n - w) * (s / w - (total - s) / (n - w)) ** 2; if (v > best) { best = v; at = t + 1; } }
  return at;
}
export const FILTERS = [['', 'None', ''], ['vivid', 'Vivid', 'saturate(1.5) contrast(1.12)'], ['warm', 'Warm', 'sepia(.28) saturate(1.35) hue-rotate(-8deg)'], ['cool', 'Cool', 'saturate(1.1) hue-rotate(12deg) brightness(1.03) contrast(1.05)'], ['fade', 'Faded', 'contrast(.82) brightness(1.12) saturate(.78)'], ['old', 'Old photo', 'sepia(.62) contrast(.95) brightness(1.04) saturate(.9)'], ['noir', 'Noir', 'grayscale(1) contrast(1.55) brightness(.95)'], ['mono', 'Soft grey', 'grayscale(1) contrast(.92) brightness(1.08)'], ['drama', 'Drama', 'contrast(1.42) saturate(.85) brightness(.94)'], ['dream', 'Dream', 'brightness(1.12) saturate(1.25) contrast(.88)'], ['night', 'Night', 'brightness(.72) saturate(.7) hue-rotate(18deg) contrast(1.15)'], ['pop', 'Pop', 'saturate(2.1) contrast(1.25)']];
export const preset = (c, id, k = 1) => { const f = FILTERS.find((x) => x[0] === id)?.[2]; return f ? mix(c, filtered(c, f), k) : clone(c); };

/* ---------- blur and detail ---------- */
// The outermost pixels are stretched outwards by p. Otherwise the edges would fade to transparent.
function stretched(c, p) {
  const w = c.width, h = c.height, big = canvas(w + 2 * p, h + 2 * p), g = big.getContext('2d');
  g.imageSmoothingEnabled = false;
  const X = [[0, 1, 0, p], [0, w, p, w], [w - 1, 1, p + w, p]], Y = [[0, 1, 0, p], [0, h, p, h], [h - 1, 1, p + h, p]];
  for (const [sx, sw, dx, dw] of X) for (const [sy, sh, dy, dh] of Y) g.drawImage(c, sx, sy, sw, sh, dx, dy, dw, dh);
  return big;
}
// How far a picture can be stretched before it is too big for a canvas.
const room = (c, p) => { const w = c.width, h = c.height; return clamp(Math.ceil(p), 0, Math.max(0, Math.floor(Math.min((16384 - Math.max(w, h)) / 2, (Math.sqrt((w - h) ** 2 + 4 * 2.68e8) - w - h) / 4)))); };
export function blur(c, r) {
  if (!(r > 0)) return clone(c);
  const p = room(c, r * 3), out = canvas(c.width, c.height), o = out.getContext('2d');
  o.filter = `blur(${r}px)`;
  o.drawImage(stretched(c, p), -p, -p);
  if (p < r * 3) { o.filter = 'none'; o.globalCompositeOperation = 'destination-over'; o.drawImage(c, 0, 0); } // no room: the picture itself fills the faded edge
  return out;
}
// The average of many shifted copies. move(g, t) places copy t, from -0.5 to 0.5. With 8 bits a color, the many thin copies
// would add up to visible steps.
function smear(c, want, move, p = 0) {
  const n = [3, 5, 15, 17, 51, 85].find((x) => x >= want) ?? 85; // the browser rounds globalAlpha to 255ths, and only these add up to 1
  const all = canvas(c.width, c.height), g = all.getContext('2d', { colorType: 'float16' }), from = p ? stretched(c, p) : c, out = canvas(c.width, c.height);
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 / n;
  for (let i = 0; i < n; i++) { g.save(); move(g, i / (n - 1) - 0.5); g.drawImage(from, -p, -p); g.restore(); }
  out.getContext('2d').drawImage(all, 0, 0);
  return out;
}
export const motionBlur = (c, len, deg) => { const a = (deg * Math.PI) / 180; return smear(c, clamp(Math.round(len), 2, 80), (g, t) => g.translate(Math.cos(a) * len * t, Math.sin(a) * len * t), room(c, len / 2 + 1)); };
export const zoomBlur = (c, k) => smear(c, 32, (g, t) => { const s = 1 + ((t + 0.5) * k) / 100; g.translate(c.width / 2, c.height / 2); g.scale(s, s); g.translate(-c.width / 2, -c.height / 2); });
export function sharpen(c, amount, r = 1.2) {
  const B = data(blur(c, r)).data; let i = -4;
  return pixels(c, (x, y, z) => { i += 4; return [x + (x - B[i]) * amount, y + (y - B[i + 1]) * amount, z + (z - B[i + 2]) * amount]; });
}
export const emboss = (c, k, color) => (color ? convolve(c, [-2 * k, -k, 0, -k, 1, k, 0, k, 2 * k]) : convolve(c, [-k, -k, 0, -k, 0, k, 0, k, k], { bias: 128, gray: true }));
export function edges(c, k = 1, dark = false) {
  const w = c.width, h = c.height, s = data(c).data, L = new Float32Array(w * h), out = new ImageData(w, h), o = out.data;
  for (let i = 0; i < L.length; i++) L[i] = luma(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]);
  for (let y = 0; y < h; y++) { const u = Math.max(0, y - 1) * w, m = y * w, d = Math.min(h - 1, y + 1) * w; for (let x = 0; x < w; x++) { const l = Math.max(0, x - 1), r = Math.min(w - 1, x + 1), gx = L[u + r] + 2 * L[m + r] + L[d + r] - L[u + l] - 2 * L[m + l] - L[d + l], gy = L[d + l] + 2 * L[d + x] + L[d + r] - L[u + l] - 2 * L[u + x] - L[u + r], v = Math.min(255, Math.hypot(gx, gy) * k), q = (m + x) * 4; o[q] = o[q + 1] = o[q + 2] = dark ? 255 - v : v; o[q + 3] = s[q + 3]; } }
  const res = canvas(w, h); res.getContext('2d').putImageData(out, 0, 0); return res;
}
export function sketch(c, r, k, color) {
  const g = gray(c), B = data(blur(g, r)).data; let i = -4;
  const lines = pixels(g, (x) => { i += 4; const v = 255 * Math.min(1, x / (B[i] + 1)) ** k; return [v, v, v]; });
  if (!color) return lines;
  const S = data(lines).data; i = -4;
  return pixels(c, (x, y, z) => { i += 4; const v = S[i] / 255; return [(x * 0.35 + 165) * v, (y * 0.35 + 165) * v, (z * 0.35 + 165) * v]; });
}

/* ---------- texture ---------- */
export function vignette(c, k, size, color = '#000000') {
  const out = clone(c), g = out.getContext('2d'), w = c.width, h = c.height, [r, gr, b] = rgb(color);
  g.globalCompositeOperation = 'source-atop';
  g.translate(w / 2, h / 2); g.scale(w / 2, h / 2);
  const f = g.createRadialGradient(0, 0, size, 0, 0, Math.SQRT2);
  for (let i = 0; i <= 8; i++) { const t = i / 8; f.addColorStop(t, `rgba(${r},${gr},${b},${k * t * t * (3 - 2 * t)})`); }
  g.fillStyle = f; g.fillRect(-1, -1, 2, 2);
  return out;
}
export function grain(c, k, size = 1, color = false) {
  const w = Math.max(1, Math.round(c.width / size)), h = Math.max(1, Math.round(c.height / size)), n = canvas(w, h), I = new ImageData(w, h), d = I.data;
  for (let i = 0; i < d.length; i += 4) { const a = Math.random() * 255; d[i] = a; d[i + 1] = color ? Math.random() * 255 : a; d[i + 2] = color ? Math.random() * 255 : a; d[i + 3] = 255; }
  n.getContext('2d').putImageData(I, 0, 0);
  const N = data(size === 1 ? n : scaled(n, c.width, c.height)).data; let i = -4;
  return pixels(c, (r, g, b) => { i += 4; return [r + (N[i] - 127.5) * k, g + (N[i + 1] - 127.5) * k, b + (N[i + 2] - 127.5) * k]; });
}
export function halftone(c, size, deg, ink, paper, shape = 'dot') {
  const w = c.width, h = c.height, out = canvas(w, h, paper), g = out.getContext('2d'), small = scaled(c, Math.max(1, w / size), Math.max(1, h / size)), d = data(small).data, a = (deg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), R = Math.hypot(w, h) / 2;
  g.fillStyle = ink;
  for (let v = -R; v <= R; v += size) for (let u = -R; u <= R; u += size) {
    const x = w / 2 + u * cos - v * sin, y = h / 2 + u * sin + v * cos;
    if (x < -size || y < -size || x > w + size || y > h + size) continue;
    const q = (clamp(Math.floor((y / h) * small.height), 0, small.height - 1) * small.width + clamp(Math.floor((x / w) * small.width), 0, small.width - 1)) * 4, dark = (1 - luma(d[q], d[q + 1], d[q + 2]) / 255) * (d[q + 3] / 255);
    if (dark < 0.02) continue;
    if (shape === 'line') { g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-size / 2 - 0.5, (-size * dark) / 2, size + 1, size * dark); g.restore(); } else if (shape === 'square') { const s = size * Math.sqrt(dark); g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-s / 2, -s / 2, s, s); g.restore(); } else { g.beginPath(); g.arc(x, y, size * 0.72 * Math.sqrt(dark), 0, 7); g.fill(); }
  }
  return out;
}
export const enlarge = (c, k) => { const o = canvas(c.width * k, c.height * k), g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, o.width, o.height); return o; };
export async function reduceColors(c, n) {
  const { quantize, applyPalette } = await import('gifenc'), I = data(c), pal = quantize(I.data, n), idx = applyPalette(I.data, pal), out = canvas(c.width, c.height);
  for (let i = 0; i < idx.length; i++) { const p = pal[idx[i]]; I.data[i * 4] = p[0]; I.data[i * 4 + 1] = p[1]; I.data[i * 4 + 2] = p[2]; }
  out.getContext('2d').putImageData(I, 0, 0);
  return { canvas: out, palette: pal };
}
// Boxes are fractions of the picture: { x, y, w, h }.
export const boxPx = (c, b) => { const x = Math.floor(b.x * c.width), y = Math.floor(b.y * c.height); return { x, y, w: Math.max(1, Math.min(c.width - x, Math.ceil(b.w * c.width))), h: Math.max(1, Math.min(c.height - y, Math.ceil(b.h * c.height))) }; };
export function pixelate(c, block, boxes = [{ x: 0, y: 0, w: 1, h: 1 }]) {
  const out = clone(c), g = out.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (const { x, y, w, h } of boxes.map((b) => boxPx(c, b))) { const part = canvas(w, h); part.getContext('2d').drawImage(c, -x, -y); const s = scaled(part, Math.max(1, w / block), Math.max(1, h / block)); g.clearRect(x, y, w, h); g.drawImage(s, 0, 0, s.width, s.height, x, y, w, h); }
  return out;
}
export function blurBoxes(c, r, boxes) {
  const out = clone(c), g = out.getContext('2d');
  for (const { x, y, w, h } of boxes.map((b) => boxPx(c, b))) { const part = canvas(w, h); part.getContext('2d').drawImage(c, -x, -y); g.drawImage(blur(part, r), x, y); }
  return out;
}

/* ---------- the photo editor's sliders, all -100 to 100 ---------- */
export function adjust(c, a) {
  const on = (k) => a[k] || 0, any = ['exposure', 'brightness', 'contrast', 'highlights', 'shadows', 'saturation', 'vibrance', 'temperature', 'tint'].some(on);
  let out = c;
  if (any) {
    const ex = 2 ** (on('exposure') / 50), br = on('brightness') * 0.9, ct = on('contrast') / 100, k = ct >= 0 ? 1 + ct * 1.6 : 1 + ct * 0.8, hi = on('highlights') / 100, sh = on('shadows') / 100, sat = 1 + on('saturation') / 100, vib = on('vibrance') / 100, tp = on('temperature') * 0.4, ti = on('tint') * 0.4;
    const t = Float32Array.from({ length: 256 }, (_, i) => {
      let x = i * ex + br;
      x = (x - 128) * k + 128;
      const l = clamp(x / 255, 0, 1);
      return x + sh * 70 * (1 - l) ** 2 * 4 * l + hi * 70 * l ** 2 * 4 * (1 - l) + (sh > 0 ? sh * 18 * (1 - l) ** 4 : 0);
    });
    out = pixels(c, (r, g, b) => {
      r = t[r] + tp; g = t[g] - ti; b = t[b] - tp;
      const l = luma(r, g, b), spread = (Math.max(r, g, b) - Math.min(r, g, b)) / 255, s = sat * (1 + vib * (1 - clamp(spread, 0, 1)));
      return [l + (r - l) * s, l + (g - l) * s, l + (b - l) * s];
    });
  }
  // Sizes follow the picture, so a small preview looks like the full result.
  const px = Math.max(1, Math.max(c.width, c.height) / 1400);
  if (on('sharpness') > 0) out = sharpen(out, on('sharpness') / 50, 1.2 * px);
  if (on('sharpness') < 0) out = blur(out, (-on('sharpness') / 100) * Math.max(1, c.width / 300));
  if (on('vignette')) out = vignette(out, Math.abs(on('vignette')) / 100, 0.35, on('vignette') < 0 ? '#ffffff' : '#000000');
  if (on('grain') > 0) out = grain(out, on('grain') / 250, px);
  return out === c ? clone(c) : out;
}

/* ---------- making parts of a picture transparent ---------- */
// Spreads from the edges over everything close to one of the edge colours.
export function dropBackground(c, tol, soft, colors) {
  const w = c.width, h = c.height, src = data(c), d = src.data, keep = new Uint8Array(w * h).fill(1), T = (tol * 4.4) ** 2 / 10, list = colors ?? edgeColors(d, w, h);
  const near = (i) => { const q = i * 4; if (d[q + 3] < 20) return true; for (const p of list) { const dr = d[q] - p[0], dg = d[q + 1] - p[1], db = d[q + 2] - p[2]; if (dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11 < T) return true; } return false; };
  const stack = [];
  const push = (i) => { if (keep[i] && near(i)) { keep[i] = 0; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) { const i = stack.pop(), x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
  return maskWith(c, keep, soft);
}
function edgeColors(d, w, h) {
  const m = new Map(), add = (x, y) => { const q = (y * w + x) * 4, k = ((d[q] >> 4) << 8) | ((d[q + 1] >> 4) << 4) | (d[q + 2] >> 4), e = m.get(k) ?? [0, 0, 0, 0]; e[0] += d[q]; e[1] += d[q + 1]; e[2] += d[q + 2]; e[3]++; m.set(k, e); };
  const step = Math.max(1, Math.floor((w + h) / 1200));
  for (let x = 0; x < w; x += step) { add(x, 0); add(x, h - 1); }
  for (let y = 0; y < h; y += step) { add(0, y); add(w - 1, y); }
  const total = [...m.values()].reduce((a, e) => a + e[3], 0);
  return [...m.values()].sort((a, b) => b[3] - a[3]).filter((e, i) => i === 0 || e[3] > total * 0.02).slice(0, 24).map((e) => [e[0] / e[3], e[1] / e[3], e[2] / e[3]]);
}
// keep: 1 stays, 0 goes. The border is softened by blurring the mask a little and pulling it inwards.
export function maskWith(c, keep, soft) {
  const w = c.width, h = c.height, m = canvas(w, h), I = new ImageData(w, h);
  for (let i = 0; i < keep.length; i++) I.data[i * 4 + 3] = keep[i] * 255;
  m.getContext('2d').putImageData(I, 0, 0);
  const A = data(soft > 0 ? blur(m, soft) : m).data; let i = -1;
  return pixels(c, (r, g, b, a) => { i += 4; return [r, g, b, soft > 0 ? Math.min(a, clamp((A[i] - 100) * 1.65, 0, 255)) : Math.min(a, A[i])]; });
}
// Turns white into transparency and works out what colour the rest must have had.
export const whiteToAlpha = (c, cut) => pixels(c, (r, g, b, a) => { const lo = 255 - cut, m = Math.min(r, g, b), al = clamp((255 - m) / (255 - Math.min(lo, 254)), 0, 1) ** 1; if (al >= 1) return [r, g, b, a]; if (al <= 0.02) return [255, 255, 255, 0]; return [255 - (255 - r) / al, 255 - (255 - g) / al, 255 - (255 - b) / al, a * al]; });
export function chroma(c, key, tol, soft, spill) {
  const [kr, kg, kb] = rgb(key), cb = (r, g, b) => -0.1687 * r - 0.3313 * g + 0.5 * b, cr = (r, g, b) => 0.5 * r - 0.4187 * g - 0.0813 * b, KB = cb(kr, kg, kb), KR = cr(kr, kg, kb), main = kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0;
  return pixels(c, (r, g, b, a) => {
    const d = Math.hypot(cb(r, g, b) - KB, cr(r, g, b) - KR), al = clamp((d - tol) / Math.max(1, soft), 0, 1), p = [r, g, b];
    if (spill) { const o = p.filter((_, i) => i !== main), top = Math.max(...o); if (p[main] > top) p[main] = top + (p[main] - top) * (1 - spill) * al; }
    return [p[0], p[1], p[2], a * al];
  });
}
// Fills boxes from what is around them: shrink the picture without the holes, then paint the holes from the small versions.
export function healBoxes(c, boxes) {
  const w = c.width, h = c.height, I = data(c), hole = new Uint8Array(w * h);
  boxes.map((b) => boxPx(c, b)).forEach((b) => { for (let y = b.y; y < b.y + b.h; y++) hole.fill(1, y * w + b.x, y * w + b.x + b.w); });
  const fill = (px, wt, W, H) => {
    if (W < 2 && H < 2) return;
    const w2 = Math.max(1, Math.ceil(W / 2)), h2 = Math.max(1, Math.ceil(H / 2)), p2 = new Float32Array(w2 * h2 * 3), t2 = new Float32Array(w2 * h2);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, j = (y >> 1) * w2 + (x >> 1), t = wt[i]; if (!t) continue; t2[j] += t; for (let k = 0; k < 3; k++) p2[j * 3 + k] += px[i * 3 + k] * t; }
    for (let j = 0; j < t2.length; j++) if (t2[j]) { for (let k = 0; k < 3; k++) p2[j * 3 + k] /= t2[j]; t2[j] = Math.min(1, t2[j]); }
    if (t2.some((t) => t < 1)) fill(p2, t2, w2, h2);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, t = wt[i];
      if (t >= 1) continue;
      const fx = clamp((x - 0.5) / 2, 0, w2 - 1), fy = clamp((y - 0.5) / 2, 0, h2 - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w2 - 1, x0 + 1), y1 = Math.min(h2 - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      for (let k = 0; k < 3; k++) { const v = (p2[(y0 * w2 + x0) * 3 + k] * (1 - ax) + p2[(y0 * w2 + x1) * 3 + k] * ax) * (1 - ay) + (p2[(y1 * w2 + x0) * 3 + k] * (1 - ax) + p2[(y1 * w2 + x1) * 3 + k] * ax) * ay; px[i * 3 + k] = px[i * 3 + k] * t + v * (1 - t); }
      wt[i] = 1;
    }
  };
  const px = new Float32Array(w * h * 3), wt = new Float32Array(w * h);
  for (let i = 0; i < wt.length; i++) { wt[i] = hole[i] ? 0 : 1; for (let k = 0; k < 3; k++) px[i * 3 + k] = hole[i] ? 0 : I.data[i * 4 + k]; }
  fill(px, wt, w, h);
  for (let i = 0; i < wt.length; i++) if (hole[i]) { for (let k = 0; k < 3; k++) I.data[i * 4 + k] = px[i * 3 + k]; I.data[i * 4 + 3] = 255; }
  const out = canvas(w, h); out.getContext('2d').putImageData(I, 0, 0); return out;
}

/* ---------- shapes and words ---------- */
export function rounded(c, r) { const out = canvas(c.width, c.height), g = out.getContext('2d'); g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.clip(); g.drawImage(c, 0, 0); return out; }
export function turn(c, deg, fill) {
  const a = (deg * Math.PI) / 180, cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a)), out = canvas(Math.max(1, Math.round(c.width * cos + c.height * sin)), Math.max(1, Math.round(c.width * sin + c.height * cos)), fill), g = out.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.translate(out.width / 2, out.height / 2); g.rotate(a); g.drawImage(c, -c.width / 2, -c.height / 2); return out;
}
export const flip = (c, x, y) => { const out = canvas(c.width, c.height), g = out.getContext('2d'); g.translate(x ? c.width : 0, y ? c.height : 0); g.scale(x ? -1 : 1, y ? -1 : 1); g.drawImage(c, 0, 0); return out; };
// Wrapped text. y is the top of the block. Returns its height.
export function paintText(g, text, { x = 0, y = 0, width = 1e9, size = 32, font = 'Space Grotesk', weight = 700, italic = false, color = '#111114', align = 'left', stroke, line = 0, lead = 1.18, shadow, max = 999, draw = true } = {}) {
  g.save();
  g.font = `${italic ? 'italic ' : ''}${weight} ${size}px "${font}", "Segoe UI", sans-serif`;
  g.textAlign = align; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  let lines = wrapText(g, text, width);
  if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] = `${lines[max - 1].replace(/[\s,.;:]+$/, '')}…`; }
  // Shadows ignore the canvas scale, so apply it by hand.
  if (shadow) { const t = g.getTransform(), k = Math.hypot(t.a, t.b); g.shadowColor = shadow; g.shadowBlur = (size * k) / 5; g.shadowOffsetY = (size * k) / 18; }
  if (draw) lines.forEach((l, i) => { const at = y + size * lead * i + size * (lead / 2 + 0.34); if (stroke && line) { g.strokeStyle = stroke; g.lineWidth = line; g.strokeText(l, x, at); g.shadowColor = 'transparent'; } g.fillStyle = color; g.fillText(l, x, at); });
  const wide = lines.reduce((m, l) => Math.max(m, g.measureText(l).width), 0);
  g.restore();
  return { height: lines.length * size * lead, width: wide, lines };
}
// The biggest size at which the text fits the box.
export function fitText(g, text, width, height, o = {}) {
  let lo = 6, hi = o.size ?? 400;
  for (let i = 0; i < 14; i++) { const s = (lo + hi) / 2, m = paintText(g, text, { ...o, size: s, width, draw: false }); if (m.height <= height && m.width <= width) lo = s; else hi = s; }
  return Math.floor(lo);
}
export function gradient(g, w, h, deg, stops) {
  const a = (deg * Math.PI) / 180, len = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)), x = (Math.sin(a) * len) / 2, y = (-Math.cos(a) * len) / 2, f = g.createLinearGradient(w / 2 - x, h / 2 - y, w / 2 + x, h / 2 + y);
  stops.forEach((s, i) => f.addColorStop(i / Math.max(1, stops.length - 1), s));
  return f;
}
export const POS = [['c', 'Middle'], ['tl', 'Top left'], ['t', 'Top'], ['tr', 'Top right'], ['l', 'Left'], ['r', 'Right'], ['bl', 'Bottom left'], ['b', 'Bottom'], ['br', 'Bottom right']];
export const spot = (pos, W, H, w, h, m) => [pos.includes('l') ? m : pos.includes('r') ? W - w - m : (W - w) / 2, pos.includes('t') ? m : pos.includes('b') ? H - h - m : (H - h) / 2];
