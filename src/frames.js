// Window and device frames around a picture, and the backdrop behind them. Shared by the mockup tools and Screenshot Studio.
// Results carry `at`: where the picture starts inside them.
import { canvas, clamp, cover, g2d, rgb } from './lib.js';
import { gradient, paintText, rounded } from './fx.js';

export const FRAMES = [['none', 'No frame'], ['browser', 'Browser'], ['mac', 'macOS window'], ['win', 'Windows window'], ['phone', 'Phone'], ['laptop', 'Laptop']];
const mark = (c, x, y) => Object.assign(c, { at: [x, y] });
const line = (g, x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
const dots = (g, x, y, s) => ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(x + i * 20 * s, y, 6 * s, 0, 7); g.fill(); });

export function frame(c, kind, { dark = false, label = '', radius = 12, fit = false } = {}) {
  if (kind === 'none') return mark(rounded(c, (radius * Math.max(c.width, c.height)) / 1200), 0, 0);
  const s = clamp(c.width / 1200, 0.3, 4), bar = dark ? '#202226' : '#eceef1', ink = dark ? '#e8e9ec' : '#33353a', well = dark ? '#34373d' : '#ffffff';
  if (kind === 'phone') {
    const src = fit ? cover(c, Math.min(c.width, (c.height * 9) / 19.5), Math.min(c.height, (c.width * 19.5) / 9), 0.5, 0) : c, k = src.width / 400, b = 13 * k, out = canvas(src.width + b * 2 + 4 * k, src.height + b * 2), g = out.getContext('2d'), W = out.width - 4 * k;
    g.fillStyle = dark ? '#3a3d44' : '#b9bcc4';
    [[0, 0.2, 0.05], [0, 0.29, 0.08], [out.width - 6 * k, 0.26, 0.11]].forEach(([x, y, h]) => { g.beginPath(); g.roundRect(x, out.height * y, 6 * k, out.height * h, 2 * k); g.fill(); });
    g.beginPath(); g.roundRect(2 * k, 0, W, out.height, 54 * k); g.fill();
    g.fillStyle = '#08090c'; g.beginPath(); g.roundRect(4 * k, 2 * k, W - 4 * k, out.height - 4 * k, 52 * k); g.fill();
    g.drawImage(rounded(src, 41 * k), 2 * k + b, b);
    g.fillStyle = '#08090c'; g.beginPath(); g.roundRect(out.width / 2 - 46 * k, b + 12 * k, 92 * k, 25 * k, 13 * k); g.fill();
    return mark(out, 2 * k + b, b);
  }
  if (kind === 'laptop') {
    const src = fit ? cover(c, Math.min(c.width, c.height * 1.6), Math.min(c.height, c.width / 1.6), 0.5, 0) : c, k = src.width / 1200, b = 24 * k, side = 130 * k, foot = 34 * k, out = canvas(src.width + 2 * b + 2 * side, src.height + 2 * b + 10 * k + foot), g = out.getContext('2d'), w = src.width + 2 * b, h = src.height + 2 * b + 10 * k;
    g.fillStyle = '#0b0c10'; g.beginPath(); g.roundRect(side, 0, w, h, [26 * k, 26 * k, 0, 0]); g.fill();
    g.fillStyle = '#2b2e35'; g.beginPath(); g.arc(out.width / 2, b / 2, 4 * k, 0, 7); g.fill();
    g.drawImage(src, side + b, b);
    const f = g.createLinearGradient(0, h, 0, h + foot); (dark ? ['#4a4e57', '#2a2d33'] : ['#dcdee3', '#a4a8b1']).forEach((x, i) => f.addColorStop(i, x));
    g.fillStyle = f; g.beginPath(); g.roundRect(0, h, out.width, foot, [3 * k, 3 * k, 26 * k, 26 * k]); g.fill();
    g.fillStyle = dark ? '#1d1f24' : '#8b8f99'; g.beginPath(); g.roundRect(out.width / 2 - 95 * k, h, 190 * k, 12 * k, [0, 0, 11 * k, 11 * k]); g.fill();
    return mark(out, side + b, b);
  }
  const top = Math.round({ browser: 52, mac: 38, win: 36 }[kind] * s), out = canvas(c.width, c.height + top), g = out.getContext('2d'), mid = top / 2;
  g.fillStyle = bar; g.fillRect(0, 0, c.width, top);
  g.strokeStyle = dark ? '#0008' : '#0002'; g.lineWidth = Math.max(1, s); line(g, 0, top - 0.5, c.width, top - 0.5);
  if (kind === 'win') {
    paintText(g, label, { x: 14 * s, y: mid - 9.4 * s, size: 16 * s, weight: 400, font: 'Segoe UI', color: ink, max: 1, width: c.width - 200 * s });
    g.strokeStyle = ink; g.lineWidth = Math.max(1, 1.2 * s);
    const x = c.width - 24 * s, r = 5 * s; line(g, x - r, mid - r, x + r, mid + r); line(g, x - r, mid + r, x + r, mid - r); g.strokeRect(x - 46 * s - r, mid - r, 2 * r, 2 * r); line(g, x - 92 * s - r, mid, x - 92 * s + r, mid);
  } else {
    dots(g, 22 * s, mid, s);
    if (kind === 'browser') { const x = 100 * s, w = c.width - 140 * s; g.fillStyle = well; g.beginPath(); g.roundRect(x, 10 * s, w, top - 20 * s, 16 * s); g.fill(); paintText(g, label, { x: x + 18 * s, y: mid - 9.4 * s, size: 16 * s, weight: 400, font: 'Segoe UI', color: dark ? '#b9bdc6' : '#5b5e66', max: 1, width: w - 40 * s }); } else paintText(g, label, { x: c.width / 2, y: mid - 9.4 * s, size: 16 * s, weight: 600, font: 'Segoe UI', color: ink, align: 'center', max: 1, width: c.width - 220 * s });
  }
  g.drawImage(c, 0, top);
  return mark(rounded(out, radius * s), 0, top);
}

export const RATIOS = [['', 'Auto'], ['1', '1:1'], ['1.7778', '16:9'], ['1.3333', '4:3'], ['0.8', '4:5'], ['0.5625', '9:16']];
// Puts a picture on a background with space, shadow and an optional tilt. pad is a percentage of its longer side.
export function backdrop(c, { bg = 'plain', a = '#d92b6b', b = '#101424', angle = 135, pad = 8, shadow = 40, ratio = '', tiltX = 0, tiltY = 0 } = {}) {
  const src = tiltX || tiltY ? tilt(c, tiltX, tiltY) : c, [ax, ay] = c.at ?? [0, 0], p = (Math.max(c.width, c.height) * pad) / 100;
  let w = src.width + 2 * p, h = src.height + 2 * p;
  if (+ratio) { if (w / h < ratio) w = h * ratio; else h = w / ratio; }
  const out = canvas(w, h), g = out.getContext('2d');
  if (bg !== 'none') { g.fillStyle = bg === 'plain' ? a : gradient(g, out.width, out.height, angle, [a, b]); g.fillRect(0, 0, out.width, out.height); }
  if (shadow) { g.shadowColor = `rgba(0,0,0,${(0.62 * shadow) / 100})`; g.shadowBlur = (Math.max(c.width, c.height) * shadow) / 1500; g.shadowOffsetY = g.shadowBlur / 2.2; }
  const x = Math.round((out.width - src.width) / 2), y = Math.round((out.height - src.height) / 2);
  g.drawImage(src, x, y);
  return mark(out, x + ax, y + ay);
}

/* ---------- perspective ---------- */
// The 8 numbers that carry (u, v) in the unit square to the four corners [tl, tr, br, bl].
export function homography([p0, p1, p2, p3]) {
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], sx = p0[0] - p1[0] + p2[0] - p3[0], dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], sy = p0[1] - p1[1] + p2[1] - p3[1], det = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return [p1[0] - p0[0] + g * p1[0], p3[0] - p0[0] + h * p3[0], p0[0], p1[1] - p0[1] + g * p1[1], p3[1] - p0[1] + h * p3[1], p0[1], g, h, 1];
}
const invert3 = ([a, b, c, d, e, f, g, h, i]) => { const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C; return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((x) => x / det); };
// Draws the picture so that its corners land on `to`, inside a canvas of w by h. With `flat`, the area inside `to` is pulled straight instead.
export function warp(c, to, w, h, flat = false) {
  const H = homography(to), M = flat ? H : invert3(H), S = g2d(c).getImageData(0, 0, c.width, c.height), s = S.data, W = c.width, HH = c.height, out = canvas(w, h), I = new ImageData(out.width, out.height), o = I.data;
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) {
    const X = flat ? (x + 0.5) / out.width : x + 0.5, Y = flat ? (y + 0.5) / out.height : y + 0.5, z = M[6] * X + M[7] * Y + M[8];
    const u = ((M[0] * X + M[1] * Y + M[2]) / z) * (flat ? 1 : W) - 0.5, v = ((M[3] * X + M[4] * Y + M[5]) / z) * (flat ? 1 : HH) - 0.5;
    if (u < -0.5 || v < -0.5 || u > W - 0.5 || v > HH - 0.5) continue;
    const x0 = clamp(Math.floor(u), 0, W - 1), y0 = clamp(Math.floor(v), 0, HH - 1), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(HH - 1, y0 + 1), ax = clamp(u - x0, 0, 1), ay = clamp(v - y0, 0, 1), q = (y * out.width + x) * 4, i = [(y0 * W + x0) * 4, (y0 * W + x1) * 4, (y1 * W + x0) * 4, (y1 * W + x1) * 4], k = [(1 - ax) * (1 - ay), ax * (1 - ay), (1 - ax) * ay, ax * ay];
    let al = 0, r = 0, g = 0, b = 0;
    for (let j = 0; j < 4; j++) { const t = k[j] * s[i[j] + 3]; al += t; r += s[i[j]] * t; g += s[i[j] + 1] * t; b += s[i[j] + 2] * t; }
    if (al) { o[q] = r / al; o[q + 1] = g / al; o[q + 2] = b / al; o[q + 3] = al; }
  }
  out.getContext('2d').putImageData(I, 0, 0);
  return out;
}
export function tilt(c, rx, ry) {
  const w = c.width, h = c.height, X = (rx * Math.PI) / 180, Y = (ry * Math.PI) / 180, far = Math.max(w, h) * 2.2;
  const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => { const x1 = x * Math.cos(Y), z1 = -x * Math.sin(Y), y1 = y * Math.cos(X) - z1 * Math.sin(X), z2 = y * Math.sin(X) + z1 * Math.cos(X), k = far / (far + z2); return [x1 * k, y1 * k]; });
  const l = Math.min(...pts.map((p) => p[0])), t = Math.min(...pts.map((p) => p[1])), W = Math.max(...pts.map((p) => p[0])) - l, H = Math.max(...pts.map((p) => p[1])) - t;
  return warp(c, pts.map(([x, y]) => [x - l, y - t]), Math.ceil(W), Math.ceil(H));
}
export const isDark = (hexa) => { const [r, g, b] = rgb(hexa); return r * 0.3 + g * 0.59 + b * 0.11 < 128; };
