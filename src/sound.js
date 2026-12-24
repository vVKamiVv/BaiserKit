// Work on decoded sound: speed, pitch, loudness, pictures of it. An AudioBuffer in, an AudioBuffer out.
import { audioBuffer, canvas, clamp, range, rgb, tick, wav } from './lib.js';

const chans = (b) => range(b.numberOfChannels, (c) => b.getChannelData(c));
export function mono(b) {
  const ch = chans(b), out = new Float32Array(b.length);
  for (const d of ch) for (let i = 0; i < d.length; i++) out[i] += d[i] / ch.length;
  return out;
}
export const peak = (b) => chans(b).reduce((m, d) => { for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > m) m = x; } return m; }, 0);
export const rms = (b) => { let s = 0; for (const d of chans(b)) for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / b.length / b.numberOfChannels); };
export const db = (x) => 20 * Math.log10(x);
// Puts pieces, given as [from, to) in samples, one after the other.
export function pieces(b, list) {
  const out = audioBuffer(b.numberOfChannels, list.reduce((n, [a, z]) => n + z - a, 0), b.sampleRate);
  chans(b).forEach((d, c) => { let at = 0; for (const [a, z] of list) { out.copyToChannel(d.subarray(a, z), c, at); at += z - a; } });
  return out;
}
// How much of each channel of surround sound goes to the left: front left and right, center, bass, then the sides or the back.
// The right is the mirror of it. As in the standard (ITU-R BS.775), the bass channel stays out.
const H = Math.SQRT1_2, LEFT = { 3: [1, 0, H], 4: [1, 0, H, 0], 5: [1, 0, H, H, 0], 6: [1, 0, H, 0, H, 0], 7: [1, 0, H, 0, 0.5, H, 0], 8: [1, 0, H, 0, H, 0, H, 0] };
const RIGHT = { 3: [0, 1, H], 4: [0, 1, 0, H], 5: [0, 1, H, 0, H], 6: [0, 1, H, 0, 0, H], 7: [0, 1, H, 0, 0.5, 0, H], 8: [0, 1, H, 0, 0, H, 0, H] };
// level: a mix that got too loud is turned down as a whole. Without it, pieces of one sound keep the same loudness.
export function toChannels(b, n, level = true) {
  if (b.numberOfChannels === n) return b;
  const out = audioBuffer(n, b.length, b.sampleRate), ch = n === 1 ? [mono(b)] : chans(b);
  if (n !== 2 || !LEFT[ch.length]) { for (let c = 0; c < n; c++) out.copyToChannel(ch[c % ch.length], c); return out; }
  [LEFT, RIGHT].forEach((part, c) => { const to = out.getChannelData(c); part[ch.length].forEach((k, j) => { if (k) for (let i = 0; i < to.length; i++) to[i] += ch[j][i] * k; }); });
  const top = level ? peak(out) : 0; if (top > 1) for (const d of chans(out)) for (let i = 0; i < d.length; i++) d[i] /= top;
  return out;
}
// Reads the samples as if they were recorded at another rate. The decoder resamples far better than playbackRate does.
export async function reread(b, from, to = b.sampleRate) {
  if (from === to) return b;
  // The decoder refuses very low and very high rates. Only the ratio counts, so both are moved into its range together.
  const k = clamp(from, 8000, 192000) / from, r = await new OfflineAudioContext(1, 1, to * k).decodeAudioData(await wav({ numberOfChannels: b.numberOfChannels, length: b.length, sampleRate: Math.round(from * k), getChannelData: (c) => b.getChannelData(c) }, 'x.wav').arrayBuffer());
  if (k === 1) return r;
  const out = audioBuffer(r.numberOfChannels, r.length, to); chans(r).forEach((d, c) => out.copyToChannel(d, c)); return out;
}
export const faster = (b, speed) => reread(b, b.sampleRate * speed);

// Changes the length and keeps the pitch: overlapping windows, each moved to where it fits the one before best (WSOLA).
export async function stretch(b, speed, progress) {
  if (speed === 1) return b;
  const hop = Math.round(b.sampleRate * 0.025), N = hop * 2, reach = Math.round(b.sampleRate * 0.012), len = Math.max(1, Math.round(b.length / speed));
  const ch = chans(b), mix = mono(b), out = audioBuffer(ch.length, len, b.sampleRate), to = chans(out), win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const fit = (at, want, step) => { let dot = 0, e = 1e-9; for (let i = 0; i < hop; i += step) { const x = mix[at + i] || 0; dot += x * (mix[want + i] || 0); e += x * x; } return dot / Math.sqrt(e); };
  let src = 0;
  for (let k = 0; k * hop < len; k++) {
    if (k) {
      const mid = Math.max(0, Math.round(k * hop * speed + hop * (speed - 1))), want = src + hop; // the middle of the window, not its start, is what has to be on time
      let best, at = mid;
      // In silence all places fit the same, and then the one that is on time stays.
      const look = (a, z, by, step) => { best = fit(at, want, step); for (let p = Math.max(0, a); p <= z; p += by) { const s = fit(p, want, step); if (s > best) { best = s; at = p; } } };
      look(mid - reach, mid + reach, 8, 8); look(at - 8, at + 8, 1, 2);
      src = at;
    }
    for (let c = 0; c < ch.length; c++) for (let i = 0, o = k * hop; i < N && o < len; i++, o++) to[c][o] += (ch[c][src + i] || 0) * (k || i >= hop ? win[i] : 1);
    if (k % 400 === 0) { progress?.((k * hop) / len); await tick(); }
  }
  return out;
}
export async function pitch(b, semitones, progress) { const r = 2 ** (semitones / 12); return r === 1 ? b : faster(await stretch(b, 1 / r, progress), r); }

// Loudness in LUFS (ITU-R BS.1770): two filters, blocks of 0.4 s, and quiet blocks left out.
export async function loudness(b) {
  const r = b.sampleRate, ctx = new OfflineAudioContext(b.numberOfChannels, b.length, r), s = new AudioBufferSourceNode(ctx, { buffer: b });
  let K = Math.tan((Math.PI * 1681.974450955533) / r), Q = 0.7071752369554196;
  const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a = 1 + K / Q + K * K;
  const shelf = new IIRFilterNode(ctx, { feedforward: [(Vh + (Vb * K) / Q + K * K) / a, (2 * (K * K - Vh)) / a, (Vh - (Vb * K) / Q + K * K) / a], feedback: [1, (2 * (K * K - 1)) / a, (1 - K / Q + K * K) / a] });
  K = Math.tan((Math.PI * 38.13547087602444) / r); Q = 0.5003270373238773;
  const d = 1 + K / Q + K * K, high = new IIRFilterNode(ctx, { feedforward: [1, -2, 1], feedback: [1, (2 * (K * K - 1)) / d, (1 - K / Q + K * K) / d] });
  s.connect(shelf).connect(high).connect(ctx.destination); s.start();
  const ch = chans(await ctx.startRendering()), weight = ch.length === 6 ? [1, 1, 1, 0, 1.41, 1.41] : ch.map(() => 1);
  const step = Math.round(r / 10), n = Math.max(1, Math.floor(b.length / step)), power = new Float64Array(n);
  ch.forEach((x, c) => { for (let k = 0; k < n; k++) { let e = 0; const z = Math.min(x.length, (k + 1) * step); for (let i = k * step; i < z; i++) e += x[i] * x[i]; power[k] += (weight[c] * e) / (z - k * step); } });
  const blocks = range(Math.max(1, n - 3), (k) => { const p = power.subarray(k, k + 4); return p.reduce((q, x) => q + x, 0) / p.length; });
  const lufs = (l) => (l.length ? -0.691 + 10 * Math.log10(l.reduce((q, x) => q + x, 0) / l.length) : -Infinity), above = (l, t) => l.filter((x) => -0.691 + 10 * Math.log10(x) > t);
  const loud = above(blocks, -70);
  return lufs(above(loud, lufs(loud) - 10));
}

// Fourier transform in place; the length must be a power of two.
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len / 2, step = (-2 * Math.PI) / len;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(step * k), wi = Math.sin(step * k);
      for (let i = k; i < n; i += len) { const j = i + half, xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr; re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi; }
    }
  }
}

// The outline of a sound. look: 'solid', 'bars' or 'line'.
export function drawWave(b, w, ht, color, { look = 'solid', bg = '' } = {}) {
  const c = canvas(w, ht, bg || undefined), g = c.getContext('2d'), ch = chans(b), mid = ht / 2, bar = look === 'bars' ? Math.max(2, Math.round(w / 260)) : 1, step = bar === 1 ? 1 : bar * 2, n = Math.floor(w / step);
  g.fillStyle = g.strokeStyle = color; g.lineWidth = Math.max(1.5, ht / 160); g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * b.length) / n), z = Math.max(a + 1, Math.floor(((i + 1) * b.length) / n)), by = Math.max(1, Math.floor((z - a) / 400));
    let lo = 0, hi = 0;
    for (const d of ch) for (let k = a; k < z; k += by) { if (d[k] < lo) lo = d[k]; if (d[k] > hi) hi = d[k]; }
    lo = Math.max(-1, lo); hi = Math.min(1, hi);
    if (look === 'line') { g.lineTo(i * step, mid - hi * mid * 0.96); g.lineTo(i * step, mid - lo * mid * 0.96); } else if (look === 'bars') { const y = Math.max(bar / 2, Math.max(hi, -lo) * mid * 0.94); g.roundRect(i * step, mid - y, bar, y * 2, bar / 2); } else g.rect(i, mid - hi * mid * 0.96, 1, Math.max(1, (hi - lo) * mid * 0.96));
  }
  if (look === 'line') g.stroke(); else g.fill();
  return c;
}

const HEAT = ['#05060c', '#2a1240', '#8a1c5c', '#d92b6b', '#f08a4b', '#f5d98a', '#fffbea'].map(rgb);
const heat = (x) => { const p = clamp(x, 0, 1) * (HEAT.length - 1), i = Math.min(HEAT.length - 2, Math.floor(p)), t = p - i; return HEAT[i].map((v, k) => v + (HEAT[i + 1][k] - v) * t); };
// Frequencies over time. Rows go from `low` Hz at the bottom to half the sample rate at the top.
export async function drawSpectrum(b, w, ht, { log = true, floor = -90, low = 30, progress } = {}) {
  const N = 4096, d = mono(b), top = b.sampleRate / 2, c = canvas(w, ht), g = c.getContext('2d'), img = g.createImageData(w, ht), win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const hz = (y) => (log ? low * (top / low) ** (1 - y / ht) : top * (1 - y / ht)), bins = range(ht + 1, (y) => (hz(y) / top) * (N / 2));
  const re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(N / 2 + 1);
  for (let x = 0; x < w; x++) {
    const mid = Math.floor(((x + 0.5) * d.length) / w) - N / 2;
    for (let i = 0; i < N; i++) { re[i] = (d[mid + i] || 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let i = 0; i <= N / 2; i++) mag[i] = db((4 * Math.hypot(re[i], im[i])) / N + 1e-9);
    for (let y = 0; y < ht; y++) {
      const hi = bins[y], lo = bins[y + 1], k = Math.floor(lo);
      let v = mag[k] + ((mag[k + 1] ?? mag[k]) - mag[k]) * (lo - k);
      for (let i = Math.ceil(lo); i <= hi; i++) if (mag[i] > v) v = mag[i];
      const [r, gr, bl] = heat((v - floor) / -floor), o = (y * w + x) * 4;
      img.data[o] = r; img.data[o + 1] = gr; img.data[o + 2] = bl; img.data[o + 3] = 255;
    }
    if (x % 40 === 0) { progress?.(x / w); await tick(); }
  }
  g.putImageData(img, 0, 0);
  return { canvas: c, y: (f) => (log ? ht * (1 - Math.log(f / low) / Math.log(top / low)) : ht * (1 - f / top)), top };
}
