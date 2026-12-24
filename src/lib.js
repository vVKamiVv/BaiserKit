// Shared helpers. Heavy libraries load on first use, never at startup.

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'class') el.className = v;
    else if (k in el && !k.startsWith('aria') && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true && !k.startsWith('aria') ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
export const btn = (label, onclick, props = {}) => h('button', { type: 'button', class: 'btn', onclick, ...props }, label);

/* ---------- formatting ---------- */
export const num = (n, digits = 6) => (typeof n !== 'number' || !Number.isFinite(n) ? String(n)
  : Math.abs(n) >= 1e15 || (n !== 0 && Math.abs(n) < 1e-6) ? String(+n.toPrecision(10))
  : n.toLocaleString('en-US', { maximumFractionDigits: digits }));
// For results of a calculation: 10 significant digits, whatever the size.
export const sig = (n) => (!Number.isFinite(n) ? String(n) : n === 0 ? '0' : Math.abs(n) >= 1e15 || Math.abs(n) < 1e-9 ? String(+n.toPrecision(10)) : (+n.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 18 }));
export const money = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '–');
export const pct = (n, d = 2) => `${num(n, d)}%`;
export function size(n) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${i ? n.toFixed(n < 10 ? 2 : 1) : n} ${units[i]}`;
}
export const clock = (s) => {
  const t = Math.round(Math.abs(s) * 1000), p = (x, n = 2) => String(Math.floor(x)).padStart(n, '0');
  return `${s < 0 && t ? '-' : ''}${t >= 3.6e6 ? `${Math.floor(t / 3.6e6)}:` : ''}${p((t % 3.6e6) / 60000)}:${p((t % 60000) / 1000)}${t % 1000 ? `.${p(t % 1000, 3)}` : ''}`;
};
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i));
// The object's own value, because every object also answers to names such as "toString".
export const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
export const fail = (msg) => { throw new UserError(msg); };
// Problems with the input, shown as they are. Anything else is a bug and also goes to the console.
export class UserError extends Error { name = 'UserError'; }
// A file that was moved, locked or changed after it was chosen can't be read any more. The browser's own error doesn't say which one it is.
export async function blame(e, files) {
  // The error can be anything, for example when a file got shorter while it was read.
  if (!(e instanceof UserError) && e?.name !== 'AbortError') for (const f of files) {
    try { await (f.size ? f.slice(0, 1) : f).arrayBuffer(); } catch { return new UserError(`"${f.path || f.name}" can't be read. Another program may be using it, or it was moved or changed after you chose it.`); }
  }
  return e;
}

/* ---------- files ---------- */
export const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml',
  pdf: 'application/pdf', zip: 'application/zip', json: 'application/json', csv: 'text/csv', tsv: 'text/tab-separated-values', txt: 'text/plain', html: 'text/html', md: 'text/markdown', css: 'text/css', js: 'text/javascript',
  wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', m4a: 'audio/mp4', mp3: 'audio/mpeg', opus: 'audio/ogg', sql: 'application/sql', ts: 'text/plain', yaml: 'text/yaml', xml: 'application/xml',
};
export const ext = (name) => (name.match(/\.([^.\\/]+)$/)?.[1] ?? '').toLowerCase();
export const base = (name) => name.replace(/\.[^.\\/]+$/, '');
export const file = (data, name, type) => new File(Array.isArray(data) ? data : [data], name, { type: type ?? MIME[ext(name)] ?? 'application/octet-stream' });
export const bytesOf = async (f) => new Uint8Array(await f.arrayBuffer());

export function save(f, name = f.name || 'file') {
  const url = URL.createObjectURL(f);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
// Files that the main process put into the page (disk.js), with their places in the folder they came with.
export const fromDisk = (paths) => [...window.diskInput.files].map((f, i) => (paths[i] ? Object.assign(f, { path: paths[i] }) : f));
// Results go on to another tool. app.js asks which one.
export const handOn = (...files) => dispatchEvent(new CustomEvent('use', { detail: files }));
export const useBtn = (files, label = 'Use in…', cls = 'btn small') => btn(label, () => handOn(...files()), { class: cls });
export const textBar = (value, name) => h('div', { class: 'copyrow' }, btn('Copy', () => copy(value), { class: 'btn main small' }), btn('Save', () => save(file(value, name)), { class: 'btn small' }), value && useBtn(() => [file(value, name, MIME[ext(name)] ?? 'text/plain')]));
// The answer of a tool that checks something and found it bad. The command line ends with exit code 1.
export const bad = (msg) => h('div', { class: 'error found' }, msg);
export function uniqueNames(names) {
  const seen = new Set(), next = new Map();
  return names.map((n) => {
    let out = n; const key = n.toLowerCase();
    for (let i = next.get(key) ?? 2; seen.has(out.toLowerCase()); i++) { out = ext(n) ? `${base(n)} (${i}).${ext(n)}` : `${n} (${i})`; next.set(key, i + 1); }
    seen.add(out.toLowerCase());
    return out;
  });
}
// Names can come out of another ZIP. None of them may lead out of the folder that this one is unpacked to.
const inFolder = (p) => p.split(/[\\/]/).map((x) => x.replace(/^([a-z]:)+/i, '').replace(/:/g, '_').replace(/[. ]+$/, '')).filter(Boolean).join('/').replace(/^__proto__$/, '_proto_') || 'file';
export async function zip(files, name = 'files.zip', level = 6) {
  const { zipSync } = await import('fflate');
  const names = uniqueNames(files.map((f) => inFolder(f.path ?? f.name)));
  const tree = {};
  for (const [i, f] of files.entries()) tree[names[i]] = [await bytesOf(f), { level: /^(image\/(jpeg|png|webp|avif|gif)|video|audio|application\/zip)/.test(f.type) ? 0 : level }];
  return file(zipSync(tree), name);
}
export async function copy(text) {
  await navigator.clipboard.writeText(text);
  toast('Copied');
}
let toastTimer;
export function toast(msg, ms = 1600) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}
const scripts = new Map();
export const umd = (src, global) => {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((ok, no) => document.head.append(h('script', { src, onload: () => ok(window[global]), onerror: () => no(new Error(`Could not load ${src}`)) }))));
  }
  return scripts.get(src);
};
export const store = {
  // A value of another kind than the fallback is damaged, or from another version of the app.
  get(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v !== null && typeof v === typeof fallback && Array.isArray(v) === Array.isArray(fallback) ? v : fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { toast('There is no room left for drafts and settings, so this was not kept.'); return false; } },
};
export const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => {
  const clean = s.trim().replace(/^data:[^,]*,/, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(clean) || clean.length % 4 === 1) fail('That is not valid Base64.');
  return Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
};
export const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const unhex = (s) => {
  const clean = s.replace(/0x|[\s:,-]/gi, '');
  if (!/^([0-9a-f]{2})*$/i.test(clean)) fail('That is not valid hex. It needs pairs of the characters 0-9 and a-f.');
  return Uint8Array.from(clean.match(/../g) ?? [], (x) => parseInt(x, 16));
};
export const utf8 = (s) => new TextEncoder().encode(s);
export const deutf8 = (b) => new TextDecoder().decode(b);
export const dataUrl = async (f) => `data:${f.type || 'application/octet-stream'};base64,${b64(await bytesOf(f))}`;
// Uniform integer in [0, max) from the system's secure generator, without modulo bias.
export function secure(max) {
  if (max <= 1) return 0;
  const limit = Math.floor(2 ** 32 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % max;
}
export const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = secure(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- images ---------- */
export function canvas(w, height, fill) {
  w = Math.round(w); height = Math.round(height);
  if (!(w >= 1 && height >= 1)) fail('The image would have no size. Check the width and height.');
  if (w > 16384 || height > 16384 || w * height > 268_000_000) fail(`${w} × ${height} is too big. The limit is 16384 pixels per side.`);
  const c = h('canvas', { width: w, height });
  if (fill) { const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, w, height); }
  return c;
}
export const g2d = (c) => c.getContext('2d', { willReadFrequently: true });
export const clone = (c) => { const n = canvas(c.width, c.height); n.getContext('2d').drawImage(c, 0, 0); return n; };
export function scaled(c, w, height) {
  // Halving in steps keeps detail when shrinking a lot.
  let src = c;
  while (src.width / 2 > w && src.height / 2 > height) {
    const half = canvas(src.width / 2, src.height / 2);
    half.getContext('2d').drawImage(src, 0, 0, half.width, half.height);
    src = half;
  }
  const out = canvas(w, height);
  const g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, out.width, out.height);
  return out;
}
const svgImage = (blob) => new Promise((ok, no) => {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => { URL.revokeObjectURL(url); no(new UserError('This SVG could not be drawn. It may be damaged.')); };
  img.src = url;
});
// PPM is what emulators and game ports write as raw screenshots: a short text header, then red, green and blue.
function ppm(b, name) {
  const m = new TextDecoder('latin1').decode(b.subarray(0, 1000)).match(/^P6(?:\s|#[^\n]*\n)+(\d+)(?:\s|#[^\n]*\n)+(\d+)(?:\s|#[^\n]*\n)+(\d+)\s/);
  if (!m) fail(`"${name}" is not a PPM picture of the binary kind (P6).`);
  const [w, ht, max] = m.slice(1).map(Number), from = m[0].length, wide = max > 255, c = canvas(w, ht);
  if (b.length < from + w * ht * (wide ? 6 : 3)) fail(`"${name}" is cut off. It should hold ${w} × ${ht} pixels.`);
  const at = wide ? (i) => ((b[from + 2 * i] * 256 + b[from + 2 * i + 1]) * 255) / max : (i) => (b[from + i] * 255) / max, img = new ImageData(w, ht), d = img.data;
  for (let i = 0, o = 0; o < d.length; o += 4) { d[o] = at(i++); d[o + 1] = at(i++); d[o + 2] = at(i++); d[o + 3] = 255; }
  g2d(c).putImageData(img, 0, 0);
  return c;
}
export async function loadImage(f, svgWidth) {
  if (ext(f.name ?? '') === 'ppm') return ppm(await bytesOf(f), f.name);
  if (f.type === 'image/svg+xml' || ext(f.name ?? '') === 'svg') {
    const { textOf } = await import('./bytes.js'), doc = new DOMParser().parseFromString(svgText(await textOf(f)), 'image/svg+xml');
    const root = doc.documentElement;
    if (root.nodeName !== 'svg') fail('This file is not a valid SVG.');
    const box = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number), side = (k) => { const x = root.getAttribute(k) ?? ''; return x.includes('%') ? 0 : parseFloat(x); };
    const w = side('width') || box[2] || 512;
    const ht = side('height') || box[3] || 512;
    if (!root.hasAttribute('viewBox')) root.setAttribute('viewBox', `0 0 ${w} ${ht}`);
    const outW = Math.round(svgWidth || w);
    const outH = Math.round((outW * ht) / w);
    root.setAttribute('width', outW); root.setAttribute('height', outH);
    const c = canvas(outW, outH), img = await svgImage(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }));
    try { c.getContext('2d').drawImage(img, 0, 0, outW, outH); } finally { URL.revokeObjectURL(img.src); }
    return c;
  }
  let bmp;
  try {
    if (/^(heic|heif)$/.test(ext(f.name ?? '')) || /hei[cf]/.test(f.type)) {
      const { heicTo } = await import('heic-to');
      bmp = await heicTo({ blob: f, type: 'bitmap' });
    } else bmp = await createImageBitmap(f);
  } catch { fail(`"${f.name ?? 'This file'}" could not be read as an image. It may be damaged or in a format the app can't open.`); }
  const c = canvas(bmp.width, bmp.height);
  g2d(c).drawImage(bmp, 0, 0);
  bmp.close();
  return c;
}
// In a worker, because a page encodes only in idle moments, and a hidden window hardly has any: seconds for each picture.
let encoder = null, jobs = 0;
export async function blobOf(c, type, quality) {
  const bitmap = await createImageBitmap(c), id = ++jobs;
  encoder ??= new Worker('/encode-worker.js');
  return new Promise((ok, no) => {
    const done = ({ data }) => { if (data.id !== id) return; encoder.removeEventListener('message', done); if (data.blob) ok(data.blob); else no(new Error('The picture could not be encoded. It may be too large.')); };
    encoder.addEventListener('message', done); encoder.postMessage({ id, bitmap, type, quality }, [bitmap]);
  });
}
function bmpBytes(c) {
  const { width: w, height: ht } = c;
  const src = g2d(c).getImageData(0, 0, w, ht).data;
  const row = (w * 3 + 3) & ~3;
  const out = new Uint8Array(54 + row * ht);
  const d = new DataView(out.buffer);
  out.set([0x42, 0x4d]);
  d.setUint32(2, out.length, true); d.setUint32(10, 54, true); d.setUint32(14, 40, true);
  d.setInt32(18, w, true); d.setInt32(22, ht, true); d.setUint16(26, 1, true); d.setUint16(28, 24, true); d.setUint32(34, row * ht, true);
  for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 4, t = 54 + (ht - 1 - y) * row + x * 3;
    out[t] = src[s + 2]; out[t + 1] = src[s + 1]; out[t + 2] = src[s];
  }
  return out;
}
export async function ico(canvases) {
  const pngs = await Promise.all(canvases.map(async (c) => bytesOf(await blobOf(c, 'image/png'))));
  const head = new Uint8Array(6 + 16 * pngs.length);
  const d = new DataView(head.buffer);
  d.setUint16(2, 1, true); d.setUint16(4, pngs.length, true);
  let at = head.length;
  pngs.forEach((p, i) => {
    const o = 6 + i * 16;
    head[o] = canvases[i].width % 256; head[o + 1] = canvases[i].height % 256;
    d.setUint16(o + 4, 1, true); d.setUint16(o + 6, 32, true); d.setUint32(o + 8, p.length, true); d.setUint32(o + 12, at, true);
    at += p.length;
  });
  return new Blob([head, ...pngs], { type: 'image/x-icon' });
}
export const flatten = (c, color = '#ffffff') => { const n = canvas(c.width, c.height, color); n.getContext('2d').drawImage(c, 0, 0); return n; };
// quality is 1-100. Returns a File named after `name`.
export async function encode(c, format, quality, name) {
  const fmt = format === 'jpg' ? 'jpeg' : format;
  const out = `${name}.${fmt === 'jpeg' ? 'jpg' : fmt}`;
  if (fmt === 'jpeg') return file(await blobOf(flatten(c), 'image/jpeg', quality / 100), out);
  if (fmt === 'webp') return file(await blobOf(c, 'image/webp', quality / 100), out);
  if (fmt === 'avif') {
    const enc = (await import('avif-encode')).default;
    return file(await enc(g2d(c).getImageData(0, 0, c.width, c.height), { quality: Math.round(quality), speed: 7 }), out);
  }
  if (fmt === 'bmp') return file(bmpBytes(flatten(c)), out);
  if (fmt === 'ico') return file(await ico([c.width > 256 || c.height > 256 ? contain(c, 256, 256) : c]), out);
  if (fmt === 'gif') return gif([c], { name: out });
  return file(await blobOf(c, 'image/png'), `${name}.png`);
}
export function contain(c, w, height, fill) {
  const k = Math.min(w / c.width, height / c.height);
  const out = canvas(w, height, fill);
  const s = scaled(c, Math.max(1, c.width * k), Math.max(1, c.height * k));
  out.getContext('2d').drawImage(s, Math.round((w - s.width) / 2), Math.round((height - s.height) / 2));
  return out;
}
export function cover(c, w, height, fx = 0.5, fy = 0.5) {
  const k = Math.max(w / c.width, height / c.height);
  const sw = w / k, sh = height / k;
  const out = canvas(w, height);
  const g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, (c.width - sw) * fx, (c.height - sh) * fy, sw, sh, 0, 0, out.width, out.height);
  return out;
}
export const crop = (c, x, y, w, height) => { const out = canvas(w, height); out.getContext('2d').drawImage(c, -Math.round(x), -Math.round(y)); return out; };
// delay is the time of every picture in ms, or a list with the time of each one.
export async function gif(frames, { delay = 200, loop = true, colors = 256, name = 'animation.gif', progress } = {}) {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const enc = GIFEncoder();
  let i = 0;
  for await (const c of frames) { // a list, or pictures that are made one by one
    const { data } = g2d(c).getImageData(0, 0, c.width, c.height);
    let clear = false;
    for (let p = 3; p < data.length; p += 4) if (data[p] < 128) { clear = true; break; }
    const format = clear ? 'rgba4444' : 'rgb565';
    const palette = quantize(data, colors, { format, oneBitAlpha: clear });
    const index = applyPalette(data, palette, format);
    const t = clear ? palette.findIndex((p) => p[3] === 0) : -1;
    enc.writeFrame(index, c.width, c.height, { palette, delay: Array.isArray(delay) ? delay[i] : delay, repeat: loop ? 0 : -1, transparent: t >= 0, transparentIndex: Math.max(0, t), dispose: t >= 0 ? 2 : -1 });
    i++;
    progress?.(i / frames.length);
    await tick();
  }
  enc.finish();
  return file(enc.bytes(), name);
}
export async function gifFrames(f, signal) {
  const out = []; let dec, total = 0;
  try {
    dec = new ImageDecoder({ data: await f.arrayBuffer(), type: { apng: 'image/png', png: 'image/png', webp: 'image/webp', avif: 'image/avif' }[ext(f.name)] ?? 'image/gif' });
    await dec.tracks.ready;
    await dec.completed;
    for (let i = 0; i < dec.tracks.selectedTrack.frameCount && !signal?.aborted; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      try {
        // All pictures are kept in memory, with 4 bytes for a pixel.
        if ((total += image.displayWidth * image.displayHeight) > 5e8) fail(`"${f.name}" has too many pictures to take apart at once. Make it smaller or shorter first.`);
        const c = canvas(image.displayWidth, image.displayHeight);
        c.getContext('2d').drawImage(image, 0, 0);
        out.push({ canvas: c, delay: (image.duration ?? 100_000) / 1000 });
      } finally { image.close(); }
    }
    return out;
  } catch (e) { if (e instanceof UserError) throw e; return fail(`"${f.name}" could not be read as a moving picture. It may be damaged.`); } finally { dec?.close(); }
}
// Runs fn over every pixel. fn gets (r, g, b, a, x, y) and returns [r, g, b] or [r, g, b, a].
export function pixels(c, fn) {
  const out = clone(c);
  const g = g2d(out);
  const img = g.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  for (let i = 0, x = 0, y = 0; i < d.length; i += 4) {
    const r = fn(d[i], d[i + 1], d[i + 2], d[i + 3], x, y);
    d[i] = r[0]; d[i + 1] = r[1]; d[i + 2] = r[2];
    if (r.length > 3) d[i + 3] = r[3];
    if (++x === out.width) { x = 0; y++; }
  }
  g.putImageData(img, 0, 0);
  return out;
}
export const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export function filtered(c, css) {
  const out = canvas(c.width, c.height);
  const g = out.getContext('2d');
  g.filter = css;
  g.drawImage(c, 0, 0);
  return out;
}
export function convolve(c, k, { bias = 0, gray = false } = {}) {
  const w = c.width, ht = c.height, n = Math.sqrt(k.length), r = n >> 1;
  const src = g2d(c).getImageData(0, 0, w, ht);
  const out = new ImageData(w, ht);
  const s = src.data, o = out.data;
  for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
    let a = 0, b = 0, d = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const m = k[j * n + i];
      if (!m) continue;
      const p = (clamp(y + j - r, 0, ht - 1) * w + clamp(x + i - r, 0, w - 1)) * 4;
      a += s[p] * m; b += s[p + 1] * m; d += s[p + 2] * m;
    }
    const q = (y * w + x) * 4;
    if (gray) a = b = d = luma(a, b, d);
    o[q] = a + bias; o[q + 1] = b + bias; o[q + 2] = d + bias; o[q + 3] = s[q + 3];
  }
  const res = canvas(w, ht);
  res.getContext('2d').putImageData(out, 0, 0);
  return res;
}
export const rgb = (hexa) => { const n = parseInt(hexa.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const toHex = (r, g, b) => `#${[r, g, b].map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join('')}`;
export function wrapText(g, text, width) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}
export const svgFile = (svg, name) => file(svg, name, 'image/svg+xml');
// An SVG taken out of a web page often lacks its namespace, and is no picture without it.
export const svgText = (s) => (/<svg\b[^>]*\bxmlns=/.test(s) ? s : s.replace(/<svg\b/, '$& xmlns="http://www.w3.org/2000/svg"'));

/* ---------- PDF ---------- */
const PAPER = { A4: [595.28, 841.89], A3: [841.89, 1190.55], A5: [419.53, 595.28], Letter: [612, 792], Legal: [612, 1008] };
export { PAPER };
export const pdfPassword = (e) => /password|encrypt/i.test(`${e?.name} ${e?.message}`);
export async function openPdf(f, password) {
  const js = await import('pdfjs-dist');
  js.GlobalWorkerOptions.workerSrc = '/lib/pdfjs-dist/build/pdf.worker.min.mjs';
  const L = 'app://kit/lib/pdfjs-dist/';
  const task = js.getDocument({ data: await bytesOf(f), password, cMapUrl: `${L}cmaps/`, cMapPacked: true, standardFontDataUrl: `${L}standard_fonts/`, wasmUrl: `${L}wasm/`, iccUrl: `${L}iccs/` });
  try { return await task.promise; } catch (e) {
    if (pdfPassword(e)) fail(password ? 'That password does not open this PDF.' : 'This PDF is protected with a password. Remove it first with the Unlock PDF tool.');
    fail(`"${f.name}" could not be read as a PDF. It may be damaged.`);
  }
}
// intent 'print' draws a page as it is printed, and doesn't wait for the screen.
export async function renderPage(page, scale = 1.5, background = '#ffffff', intent = 'display') {
  const vp = page.getViewport({ scale });
  const c = canvas(Math.max(1, vp.width), Math.max(1, vp.height));
  await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp, background, intent }).promise;
  return c;
}
export async function editPdf(f, password) {
  const { PDFDocument } = await import('pdf-lib');
  try { return await PDFDocument.load(await bytesOf(f), { password, updateMetadata: false }); } catch (e) {
    if (pdfPassword(e)) fail(password ? 'That password does not open this PDF.' : 'This PDF is protected with a password. Remove it first with the Unlock PDF tool.');
    fail(`"${f.name}" could not be read as a PDF. It may be damaged.`);
  }
}
export async function newPdf() { return (await import('pdf-lib')).PDFDocument.create(); }
export const savePdf = async (doc, name) => file(await doc.save(), name);
// "1-3, 5, 8-" -> [0, 1, 2, 4, 7, ...]. Order and repeats are kept.
export function pageList(spec, count, what = 'PDF', one = 'page') {
  if (!spec.trim() || /^all$/i.test(spec.trim())) return range(count);
  return spec.split(/[,;\s]+/).filter(Boolean).flatMap((part) => {
    const m = part.match(/^(\d+)?(-)?(\d+)?$/);
    if (!m || (!m[1] && !m[3])) fail(`"${part}" is not a ${one} or a range like 2-5.`);
    const a = +(m[1] ?? 1), b = m[2] ? +(m[3] ?? count) : a;
    if (a < 1 || b < 1 || a > count || b > count) fail(`This ${what} has ${count} ${one}${count === 1 ? '' : 's'}, so "${part}" is out of range.`);
    return range(Math.abs(b - a) + 1, (i) => (b >= a ? a + i : a - i) - 1);
  });
}
const PRINT_CSS = `@font-face{font-family:'Space Grotesk';src:url('app://kit/lib/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2');font-weight:300 700}
*{box-sizing:border-box}body{margin:0;color:#111;font:11pt/1.5 'Segoe UI',Arial,sans-serif;overflow-wrap:anywhere}img{max-width:100%}pre{white-space:pre-wrap;font-family:Consolas,monospace}table{border-collapse:collapse}h1,h2,h3{line-height:1.2;break-after:avoid}`;
export async function htmlToPdf(body, name, { css = '', paper = 'A4', landscape = false, margin = 18 } = {}) {
  const html = `<!doctype html><meta charset="utf-8"><style>${PRINT_CSS}@page{size:${paper}${landscape ? ' landscape' : ''};margin:${margin}mm}${css}</style><body>${body}`;
  return file(await window.desk.pdf(html), name);
}
// shown: for the app's own window. There the page of somebody else must not restyle the app, cover it or ask for input.
export async function clean(html, shown) {
  const purify = (await import('dompurify')).default; if (!shown) return purify.sanitize(html);
  const box = h('div', {}, purify.sanitize(html, { RETURN_DOM_FRAGMENT: true, FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'dialog'], FORBID_ATTR: ['style', 'class', 'id', 'for', 'name', 'popover', 'popovertarget', 'popovertargetaction'] }));
  for (const i of box.querySelectorAll('input')) if (i.type === 'checkbox') i.disabled = true; else i.remove(); // only the boxes of a task list
  return box.innerHTML;
}
export async function markdown(md, shown) {
  const { marked } = await import('marked');
  return clean(marked.parse(md, { gfm: true }), shown);
}

/* ---------- audio and video ---------- */
const LONGEST = 100 * 60 * 48000 * 2; // samples: 100 minutes in stereo, beyond that the memory of one page runs out
export async function decodeAudio(f) {
  const game = await (await import('./game-sound.js')).vag(f); if (game) return game.sound;
  let rate = 48000, long = 0;
  try {
    const { Input, ALL_FORMATS, BlobSource } = await import('mediabunny');
    const track = await new Input({ formats: ALL_FORMATS, source: new BlobSource(f) }).getPrimaryAudioTrack();
    if (track) { rate = track.sampleRate; const s = await track.computeDuration(); if (s * rate * track.numberOfChannels > LONGEST) long = s; }
  } catch { /* unknown container: decode at 48 kHz */ }
  if (long) fail(`"${f.name}" is ${clock(Math.round(long))} long. This tool keeps the whole sound in memory, which works for up to 100 minutes in stereo.`);
  try { return await new OfflineAudioContext(1, 1, clamp(rate, 8000, 96000)).decodeAudioData(await f.arrayBuffer()); } catch { fail(`"${f.name}" has no sound that this app can read.`); }
}
export function audioBuffer(channels, length, rate) { return new AudioBuffer({ numberOfChannels: channels, length: Math.max(1, Math.round(length)), sampleRate: rate }); }
export function mapAudio(buf, fn) {
  const out = audioBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(fn(buf.getChannelData(c), c), c);
  return out;
}
export function wav(buf, name) {
  const ch = buf.numberOfChannels, n = buf.length;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = range(ch, (c) => buf.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) out.setInt16(o, clamp(Math.round(data[c][i] * 32768), -32768, 32767), true); // the way back of how 16-bit sound is read, so nothing changes
  return file(out.buffer, name);
}
export async function videoEl(f) {
  const v = h('video', { muted: true, preload: 'auto', playsInline: true, src: URL.createObjectURL(f) });
  try {
    await new Promise((ok, no) => {
      v.onerror = () => no(new UserError(`"${f.name}" could not be played. The app may not support its video format.`));
      v.onloadeddata = () => { if (Number.isFinite(v.duration)) ok(); else { v.onseeked = ok; v.currentTime = 1e9; } };
    });
  } catch (e) { URL.revokeObjectURL(v.src); throw e; }
  return v;
}
export async function frameAt(v, t) {
  await new Promise((ok) => { v.onseeked = ok; v.currentTime = clamp(t, 0, Math.max(0, v.duration - 0.001)); });
  const c = canvas(v.videoWidth, v.videoHeight);
  c.getContext('2d').drawImage(v, 0, 0);
  return c;
}
export const tick = () => new Promise((ok) => setTimeout(ok));

/* ---------- work that must not freeze the window ---------- */
// One job in a worker of its own, which ends with the answer, the signal or the time limit. null: it was stopped.
export function inWorker(at, job, { signal, limit, late } = {}) {
  return new Promise((ok, no) => {
    const w = new Worker(at, { type: 'module' }), end = (fn, x) => { clearTimeout(timer); signal?.removeEventListener('abort', stop); w.terminate(); fn(x); }, stop = () => end(ok, null);
    const timer = limit && setTimeout(() => end(no, new UserError(late)), limit);
    w.onmessage = ({ data }) => (data.error ? end(no, new UserError(data.error)) : end(ok, data));
    w.onerror = (e) => end(no, new Error(e.message || `${at} did not start.`));
    if (signal?.aborted) stop(); else { signal?.addEventListener('abort', stop); w.postMessage(job); }
  });
}
export const regex = async (op, pattern, flags, text, to = '') => (await inWorker('/regex-worker.js', { op, pattern, flags, text, to }, { limit: 3000, late: 'This pattern takes too long on this text, so it was stopped. Nested repeats such as (a+)+ are the usual cause.' })).value;
// Unpacks exactly as many bytes as the file promises. Otherwise a small file could fill the memory. kind: 'deflate' or 'deflate-raw'
export async function inflate(data, bytes, kind, damaged) {
  if (!(bytes <= (data.size ?? data.length) * 1032 + 1032)) fail(damaged); // nothing can be packed tighter
  const out = new Uint8Array(bytes), r = new Blob([data]).stream().pipeThrough(new DecompressionStream(kind)).getReader(); let n = 0;
  try { for (;;) { const { done, value } = await r.read(); if (done) break; if (n + value.length > bytes) { r.cancel(); n = -1; break; } out.set(value, n); n += value.length; } } catch { n = -1; }
  return n === bytes ? out : fail(damaged);
}
export const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
