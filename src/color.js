// Colour conversions, contrast and colour blindness. Shared by the design and image tools.
import { canvas, clamp, copy, fail, g2d, h, toHex } from './lib.js';

let probe;
// Any colour CSS understands -> [r, g, b, alpha 0-1]
export function parseColor(s) {
  const t = String(s).trim(), css = /^[0-9a-f]{3,8}$/i.test(t) ? `#${t}` : t;
  if (!CSS.supports('color', css) || /^(inherit|initial|unset|revert|revert-layer|currentcolor|var\(.*)$/i.test(css)) fail(`"${s}" is not a colour. Try #d92b6b, rgb(217 43 107), hsl(338 70% 51%) or a name such as tomato.`);
  probe ??= g2d(canvas(1, 1));
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b, +(a / 255).toFixed(3)];
}
export function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const x = Math.max(r, g, b), n = Math.min(r, g, b), d = x - n, l = (x + n) / 2;
  const H = !d ? 0 : x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [H * 60, d ? (d / (1 - Math.abs(2 * l - 1))) * 100 : 0, l * 100];
}
export function fromHsl(H, s, l) {
  H = ((H % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
  const f = (n) => { const k = (n + H / 30) % 12; return (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; };
  return [f(0), f(8), f(4)];
}
export function hsv(r, g, b) { const x = Math.max(r, g, b), n = Math.min(r, g, b); return [hsl(r, g, b)[0], x ? ((x - n) / x) * 100 : 0, (x / 255) * 100]; }
export function cmyk(r, g, b) { const k = 1 - Math.max(r, g, b) / 255; return k === 1 ? [0, 0, 0, 100] : [r, g, b].map((c) => ((1 - c / 255 - k) / (1 - k)) * 100).concat(k * 100); }
export const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const unlin = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055);
export function oklch(r, g, b) {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, c), ((Math.atan2(c, a) * 180) / Math.PI + 360) % 360];
}
// OKLCH -> hex, with less colour where the screen can't show it.
export function fromOklch(L, C, H) {
  const at = (c) => {
    const a = c * Math.cos((H * Math.PI) / 180), b = c * Math.sin((H * Math.PI) / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  };
  let lo = 0, hi = C;
  const ok = (x) => x.every((v) => v >= -0.0005 && v <= 1.0005);
  if (ok(at(C))) lo = C; else for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (ok(at(mid))) lo = mid; else hi = mid; }
  return toHex(...at(lo).map((c) => unlin(clamp(c, 0, 1))));
}
export const relLum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const inkOn = (c) => (relLum(c) > 0.18 ? '#111114' : '#ffffff');

// Machado, Oliveira and Fernandes 2009, full severity, applied to linear light.
export const CVD = {
  protan: ['Red-blind (protanopia)', [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998]],
  deutan: ['Green-blind (deuteranopia)', [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881]],
  tritan: ['Blue-blind (tritanopia)', [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039]],
  mono: ['No colour (achromatopsia)', [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722]],
};
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i));
export function seenAs(kind) {
  const m = CVD[kind][1];
  return (r, g, b) => { const R = LIN[r], G = LIN[g], B = LIN[b]; return [unlin(m[0] * R + m[1] * G + m[2] * B), unlin(m[3] * R + m[4] * G + m[5] * B), unlin(m[6] * R + m[7] * G + m[8] * B)]; };
}
// A strip of colours. Click one to copy it.
export const swatches = (list, height = '84px') => h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(74px, 1fr))' } }, list.map((c) => { const [hexa, label] = Array.isArray(c) ? c : [c]; return h('button', { type: 'button', title: `Copy ${hexa}`, onclick: () => copy(hexa), style: { minHeight: height, border: 0, padding: '.4rem', background: hexa, color: inkOn(parseColor(hexa)), font: '.72rem var(--mono)', textAlign: 'left', cursor: 'copy', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' } }, label && h('span', {}, label), h('span', {}, hexa)); }));
