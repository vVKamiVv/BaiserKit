// Game textures: DDS, TGA and raw pixels, also in the block orders of PSP and 3DS. Everything becomes { w, h, data }, data as RGBA bytes.
import { fail, file, range } from './lib.js';
import { crc32 } from './hash.js';

/* ---------- plain pixels ---------- */
// A format is its channels from the lowest bit up, as in "b5g6r5". l is grey, p a place in a palette, x nothing.
const channels = (spec) => { let at = 0; return [...spec.matchAll(/([rgbalpx])(\d+)/g)].map(([, c, n]) => { const x = { c, at, max: 2 ** n - 1, n: +n }; at += +n; return x; }); };
const bitsOf = (list) => list.reduce((n, x) => n + x.n, 0);
// Reads count pixels. Values are little-endian; of two pixels in a byte, the first is in the low half.
function pixels(b, list, count, palette) {
  const bits = bitsOf(list), out = new Uint8Array(count * 4), rgb = list.some((x) => 'rgbl'.includes(x.c)), has = list.some((x) => x.c === 'a' || x.c === 'p');
  for (let i = 0, o = 0; i < count; i++, o += 4) {
    if (!has) out[o + 3] = 255; if (!rgb) out[o] = out[o + 1] = out[o + 2] = 255;
    for (const { c, at, max } of list) {
      if (c === 'x') continue;
      const bit = i * bits + at, k = Math.floor(bit / 8), x = ((b[k] | (b[k + 1] << 8) | (b[k + 2] << 16)) >>> (bit % 8)) & max, y = Math.round((x * 255) / max);
      if (c === 'p') { if (palette) for (let j = 0; j < 4; j++) out[o + j] = palette[x * 4 + j]; else { out[o] = out[o + 1] = out[o + 2] = y; out[o + 3] = 255; } } else if (c === 'l') out[o] = out[o + 1] = out[o + 2] = y; else out[o + 'rgba'.indexOf(c)] = y;
    }
  }
  return out;
}

/* ---------- blocks of 4 x 4 pixels ---------- */
// Eight values of one channel at b[o], the ends first. signed: -1 to 1 as 0 to 255.
function eight(b, o, signed) {
  const [p, q] = [b[o], b[o + 1]].map((x) => (signed ? Math.max(-127, (x << 24) >> 24) + 127 : x)), k = signed ? 255 / 254 : 1, more = p > q, v = [p, q];
  for (let i = 1; i < (more ? 7 : 5); i++) v.push(more ? ((7 - i) * p + i * q) / 7 : ((5 - i) * p + i * q) / 5); if (!more) v.push(0, signed ? 254 : 255);
  return (i) => { const bit = i * 3, at = o + 2 + (bit >> 3); return Math.round(v[((b[at] | (b[at + 1] << 8)) >> (bit & 7)) & 7] * k); };
}
// BC1 to BC5. Not left to the graphics card, because each one rounds them in its own way.
function soft(kind, b, w, h) {
  const out = new Uint8Array(w * h * 4), n = +kind[2], step = n === 1 || n === 4 ? 8 : 16, signed = kind.endsWith('s'), color = n < 4;
  for (let o = 0, by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4, o += step) {
    const c = o + step - 8, x0 = b[c] | (b[c + 1] << 8), x1 = b[c + 2] | (b[c + 3] << 8), four = n > 1 || x0 > x1, rgb = (x) => [((x >> 11) * 255) / 31, (((x >> 5) & 63) * 255) / 63, ((x & 31) * 255) / 31];
    let p, a, g; if (color) { const s = rgb(x0), t = rgb(x1), mix = (k) => s.map((v, i) => v + (t[i] - v) * k); p = [s, t, mix(four ? 1 / 3 : 0.5), four ? mix(2 / 3) : [0, 0, 0]].map((x) => x.map(Math.round)); if (n === 3) a = eight(b, o, false); } else { a = eight(b, o, signed); if (n === 5) g = eight(b, o + 8, signed); }
    for (let i = 0; i < 16; i++) {
      const x = bx + (i & 3), y = by + (i >> 2); if (x >= w || y >= h) continue; const at = (y * w + x) * 4;
      if (color) { const k = (b[c + 4 + (i >> 2)] >> ((i & 3) * 2)) & 3; out.set(p[k], at); out[at + 3] = n === 3 ? a(i) : n === 2 ? ((b[o + (i >> 1)] >> ((i & 1) * 4)) & 15) * 17 : k === 3 && !four ? 0 : 255; } else { out[at] = a(i); if (g) out[at + 1] = g(i); else out[at + 1] = out[at + 2] = out[at]; out[at + 3] = 255; }
    }
  }
  return out;
}
let gl, show;
// kind: bc1, bc2, bc3, bc4, bc4s, bc5, bc5s, and by the graphics card, for which the result is fixed: bc6, bc6s, bc7.
function blocks(kind, data, w, h) {
  if (+kind[2] < 6) return soft(kind, data, w, h);
  if (!gl) {
    gl = document.createElement('canvas').getContext('webgl2', { antialias: false }) ?? fail('This PC cannot unpack such textures: WebGL is not available.');
    const s = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, `#version 300 es\nprecision highp float;${src}`); gl.compileShader(x); return x; }; show = gl.createProgram();
    gl.attachShader(show, s(gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}'));
    gl.attachShader(show, s(gl.FRAGMENT_SHADER, 'uniform highp sampler2D t;out vec4 c;void main(){c=texelFetch(t,ivec2(gl_FragCoord.xy),0);}')); gl.linkProgram(show);
  }
  const B = gl.getExtension('EXT_texture_compression_bptc'), format = { bc6: B?.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT, bc6s: B?.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT, bc7: B?.COMPRESSED_RGBA_BPTC_UNORM_EXT }[kind];
  if (!format) fail(`The graphics card of this PC cannot unpack ${kind.toUpperCase()} textures.`);
  const W = Math.ceil(w / 4) * 4, H = Math.ceil(h / 4) * 4, tex = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; }), fb = gl.createFramebuffer(), out = new Uint8Array(w * h * 4);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex[1], 0);
  gl.bindTexture(gl.TEXTURE_2D, tex[0]); gl.compressedTexImage2D(gl.TEXTURE_2D, 0, format, W, H, 0, data);
  gl.useProgram(show); gl.viewport(0, 0, W, H); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
  const bad = gl.getError(); gl.deleteFramebuffer(fb); tex.forEach((t) => gl.deleteTexture(t)); if (bad) fail(`The graphics card refused this texture (error ${bad}). It may be damaged or too big.`);
  return out;
}
const STEPS = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]];
// One ETC1 block at b[o]. put(x, y, r, g, b) gets its 16 pixels. back: the bytes are in the 3DS order, from last to first.
function etc1(b, o, back, put) {
  const at = (i) => b[o + (back ? 7 - i : i)], f = at(3), two = f & 2, base = [0, 1, 2].map((i) => { const v = at(i); if (!two) return [(v >> 4) * 17, (v & 15) * 17]; const p = v >> 3, q = p + ((v & 7) ^ 4) - 4, five = (x) => ((x & 31) << 3) | ((x & 31) >> 2); return [five(p), five(q)]; }), step = [STEPS[f >> 5], STEPS[(f >> 2) & 7]], high = at(4) * 256 + at(5), low = at(6) * 256 + at(7);
  for (let i = 0; i < 16; i++) { const x = i >> 2, y = i & 3, half = (f & 1 ? y : x) > 1 ? 1 : 0, add = step[half][(low >> i) & 1] * ((high >> i) & 1 ? -1 : 1); put(x, y, ...base.map((c) => Math.min(255, Math.max(0, c[half] + add)))); }
}

/* ---------- raw data ---------- */
export const LAYOUTS = [['row', 'Row by row'], ['psp', 'PSP, swizzled'], ['3ds', '3DS, tiles']];
export const RAW = [['r8g8b8a8', 'RGBA 8888 (also PSP)'], ['b8g8r8a8', 'BGRA 8888 (DirectX)'], ['a8b8g8r8', 'ABGR 8888 (3DS RGBA8)'], ['r8g8b8', 'RGB 888'], ['b8g8r8', 'BGR 888 (also 3DS RGB8)'], ['b5g6r5', 'RGB 565 (DirectX, 3DS)'], ['r5g6b5', 'BGR 565 (PSP 5650)'], ['b5g5r5a1', 'ARGB 1555 (DirectX)'], ['r5g5b5a1', 'ABGR 1555 (PSP 5551)'], ['a1b5g5r5', 'RGBA 5551 (3DS)'], ['b4g4r4a4', 'ARGB 4444 (DirectX)'], ['r4g4b4a4', 'ABGR 4444 (PSP 4444)'], ['a4b4g4r4', 'RGBA 4444 (3DS)'], ['l8', 'Grey, 8 bits'], ['l4', 'Grey, 4 bits'], ['a8', 'See-through only, 8 bits'], ['a4', 'See-through only, 4 bits'], ['l8a8', 'Grey and see-through 88'], ['a8l8', 'See-through and grey 88 (3DS LA8)'], ['a4l4', 'See-through and grey 44 (3DS LA4)'], ['p8', 'Palette, 256 colors'], ['p4', 'Palette, 16 colors'], ['bc1', 'BC1 (DXT1)'], ['bc2', 'BC2 (DXT3)'], ['bc3', 'BC3 (DXT5)'], ['bc4', 'BC4'], ['bc5', 'BC5'], ['bc7', 'BC7'], ['etc1', 'ETC1'], ['etc1a4', 'ETC1 with 4 bits see-through (3DS)']];
const sizeOf = (kind, w, h) => { const b = Math.ceil(w / 4) * Math.ceil(h / 4); return /^bc[14]|^etc1$/.test(kind) ? b * 8 : /^bc|^etc/.test(kind) ? b * 16 : Math.ceil((w * h * bitsOf(channels(kind))) / 8); };
export const paletteOf = (b, kind, count) => pixels(b, channels(kind), count);
// The height that uses up all the data.
export const heightFor = (bytes, kind, w) => { const four = /^(?:bc|etc)/.test(kind) ? 4 : 1; return Math.floor(bytes / sizeOf(kind, w, four)) * four; };
export function raw(b, { w, h, kind, layout, palette }) {
  const need = sizeOf(kind, w, h); if (b.length < need) fail(`${w} × ${h} pixels in this format take ${need} bytes, but there are only ${b.length}. Choose another size or format.`);
  if (layout === '3ds' && (w % 8 || h % 8)) fail('3DS textures are made of tiles of 8 × 8 pixels, so the width and height have to be multiples of 8.');
  if (/^bc/.test(kind)) {
    if (layout !== 'psp') return { w, h, data: blocks(kind, b.subarray(0, need), w, h) };
    // PSP blocks have the same parts in another order.
    const order = { bc1: [4, 5, 6, 7, 0, 1, 2, 3], bc2: [8, 9, 10, 11, 12, 13, 14, 15, 4, 5, 6, 7, 0, 1, 2, 3], bc3: [14, 15, 8, 9, 10, 11, 12, 13, 4, 5, 6, 7, 0, 1, 2, 3] }[kind] ?? fail('The PSP has no such texture format.'), n = order.length;
    return { w, h, data: blocks(kind, Uint8Array.from({ length: need }, (_, i) => b[i - (i % n) + order[i % n]]), w, h) };
  }
  const data = new Uint8Array(w * h * 4);
  if (/^etc1/.test(kind)) {
    const alpha = kind === 'etc1a4', step = alpha ? 16 : 8, tiled = layout === '3ds', across = Math.ceil(w / 4);
    for (let i = 0; i * step < need; i++) {
      const tile = i >> 2, tw = w / 8, bx = tiled ? (tile % tw) * 8 + (i & 1) * 4 : (i % across) * 4, by = tiled ? Math.floor(tile / tw) * 8 + (i & 2) * 2 : Math.floor(i / across) * 4, o = i * step;
      etc1(b, o + step - 8, tiled, (x, y, ...c) => { if (bx + x >= w || by + y >= h) return; const k = x * 4 + y; data.set([...c, alpha ? ((b[o + (k >> 1)] >> (k % 2) * 4) & 15) * 17 : 255], ((by + y) * w + bx + x) * 4); });
    }
    return { w, h, data };
  }
  const list = channels(kind), bits = bitsOf(list);
  if (layout === 'psp') {
    // Pieces of 16 bytes by 8 rows, one after the other.
    const line = (w * bits) / 8, out = new Uint8Array(need); if (line % 16 || h % 8) fail(`Swizzled PSP textures need rows of a multiple of 16 bytes and a height that is a multiple of 8. This is ${line} bytes by ${h}.`);
    for (let i = 0, y = 0; y < h; y += 8) for (let x = 0; x < line; x += 16) for (let r = 0; r < 8; r++, i += 16) out.set(b.subarray(i, i + 16), (y + r) * line + x);
    b = out;
  }
  const flat = pixels(b, list, w * h, palette); if (layout !== '3ds') return { w, h, data: flat };
  // Tiles of 8 x 8 pixels, and in each the order goes in ever bigger Zs.
  const place = range(64, (i) => [(i & 1) | ((i >> 1) & 2) | ((i >> 2) & 4), ((i >> 1) & 1) | ((i >> 2) & 2) | ((i >> 3) & 4)]);
  for (let i = 0; i < w * h; i++) { const t = i >> 6, [x, y] = place[i & 63], o = ((Math.floor(t / (w / 8)) * 8 + y) * w + (t % (w / 8)) * 8 + x) * 4; data.set(flat.subarray(i * 4, i * 4 + 4), o); }
  return { w, h, data };
}

const MAX = 2 ** 28, TOO_BIG = 'The pictures in this file have more pixels together than the app can hold at once.'; // 1 GB as RGBA

/* ---------- DDS ---------- */
const DXGI = { 27: 'r8g8b8a8', 90: 'b8g8r8a8', 92: 'b8g8r8x8', 70: 'bc1', 73: 'bc2', 76: 'bc3', 79: 'bc4', 82: 'bc5', 94: 'bc6', 97: 'bc7', 28: 'r8g8b8a8', 29: 'r8g8b8a8', 24: 'r10g10b10a2', 87: 'b8g8r8a8', 91: 'b8g8r8a8', 88: 'b8g8r8x8', 93: 'b8g8r8x8', 85: 'b5g6r5', 86: 'b5g5r5a1', 115: 'b4g4r4a4', 61: 'l8', 65: 'a8', 49: 'r8g8', 35: 'r16g16', 56: 'l16', 11: 'r16g16b16a16', 71: 'bc1', 72: 'bc1', 74: 'bc2', 75: 'bc2', 77: 'bc3', 78: 'bc3', 80: 'bc4', 81: 'bc4s', 83: 'bc5', 84: 'bc5s', 95: 'bc6', 96: 'bc6s', 98: 'bc7', 99: 'bc7' };
const FOUR = { DXT1: 'bc1', DXT2: 'bc2', DXT3: 'bc2', DXT4: 'bc3', DXT5: 'bc3', ATI1: 'bc4', BC4U: 'bc4', BC4S: 'bc4s', ATI2: 'bc5', BC5U: 'bc5', BC5S: 'bc5s' };
export const NAMES = { ...Object.fromEntries(RAW.slice(22).map(([k, n]) => [k, n])), bc4s: 'BC4, signed', bc5s: 'BC5, signed', bc6: 'BC6H, bright colors cut off', bc6s: 'BC6H, signed, bright colors cut off' };
// Channel masks as a format, such as b5g6r5.
function fromMasks(bits, masks) {
  if (![8, 16, 24, 32].includes(bits)) fail(`This DDS file has ${bits} bits for each pixel, which the app can't read.`);
  let out = ''; for (let i = 0; i < bits;) { const k = Object.keys(masks).find((c) => (masks[c] >>> i) & 1); let n = 1; while (i + n < bits && Object.keys(masks).find((c) => (masks[c] >>> (i + n)) & 1) === k) n++; if (k && n > 16) fail('This DDS file has more than 16 bits for a color, which the app can\'t show.'); out += (k ?? 'x') + n; i += n; }
  return out;
}
export function readDds(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.length), u = (o) => d.getUint32(o, true); if (b.length < 128 || u(0) !== 0x20534444) fail('This is not a DDS file.');
  const h = u(12), w = u(16), mips = Math.min(15, Math.max(1, u(8) & 0x20000 ? u(28) : 1)), flags = u(80), code = String.fromCharCode(...b.subarray(84, 88)), bits = u(88), caps = u(112); let at = 128, kind, layers = 1, depth = caps & 0x200000 ? Math.max(1, u(24)) : 1, cube = caps & 0x200 ? range(6, (i) => (caps >> (10 + i)) & 1).filter(Boolean).length : 0;
  if (flags & 4 && code === 'DX10') { at = 148; if (b.length < at) fail('This DDS file is cut off.'); kind = DXGI[u(128)] ?? fail(`This DDS file has a pixel format that the app can't show (DXGI number ${u(128)}).`); layers = Math.max(1, u(140)); if (u(136) & 4) cube = 6; } else if (flags & 4) kind = FOUR[code] ?? fail(`This DDS file has a pixel format that the app can't show (${/^[\w ]+$/.test(code) ? code : u(84)}).`);
  else {
    const [r, g, bl, a] = [92, 96, 100, 104].map(u); // Some programs write wrong masks for grey, so the two usual kinds don't need them.
    kind = flags & 0x20000 ? (bits === 8 && !(flags & 1) ? 'l8' : bits === 16 && flags & 1 ? 'l8a8' : fromMasks(bits, { l: r, a: flags & 1 ? a : 0 })) : flags & 2 ? fromMasks(bits, { a }) : fromMasks(bits, { r, g, b: bl, a: flags & 1 ? a : 0 }); }
  if (!w || !h || w > 16384 || h > 16384) fail(`This DDS file says it is ${w} × ${h} pixels big, which can't be right.`);
  const level = (i) => sizeOf(kind.replace(/s$/, ''), Math.max(1, w >> i), Math.max(1, h >> i)) * Math.max(1, depth >> i), chain = range(mips, level).reduce((x, y) => x + y, 0), pictures = [], count = layers * (cube || 1);
  if (w * h * depth * count > MAX) fail(TOO_BIG);
  if (depth * count > 2 ** 14) fail(`This DDS file says it has ${depth * count} pictures, which can't be right.`);
  for (let i = 0; i < count; i++) for (let z = 0; z < depth; z++) { const one = level(0) / depth, from = at + i * chain + z * one, part = b.subarray(from, from + one); if (part.length < one) fail('This DDS file is cut off.'); pictures.push({ w, h, data: /^bc/.test(kind) ? blocks(kind, part, w, h) : pixels(part, channels(kind), w * h) }); }
  return { pictures, kind, mips, cube, depth, layers };
}

/* ---------- TGA ---------- */
const CUT = 'This TGA file is cut off.';
function isTga(b) { return b.length > 18 && b[1] < 2 && [1, 2, 3, 9, 10, 11].includes(b[2]) && [8, 15, 16, 24, 32].includes(b[16]) && (b[1] === 1 || b[2] % 8 !== 1) && b[12] + b[13] * 256 > 0 && b[14] + b[15] * 256 > 0; }
export function readTga(b) {
  if (!isTga(b)) fail('This is not a TGA file.');
  const u = (o) => b[o] + b[o + 1] * 256, w = u(12), h = u(14), bits = b[16], step = Math.ceil(bits / 8), type = b[2] & 7, colors = u(5), mapBits = b[7], alpha = b[17] & 15; let at = 18 + b[0];
  const kind = (n, a) => ({ 15: 'b5g5r5x1', 16: a ? 'b5g5r5a1' : 'b5g5r5x1', 24: 'b8g8r8', 32: a ? 'b8g8r8a8' : 'b8g8r8x8' })[n] ?? fail(`This TGA file has ${n} bits for each pixel, which the app can't read.`);
  if ((type === 1 && bits !== 8) || (type === 3 && bits !== 8 && bits !== 16)) fail(`This TGA file has ${bits} bits for each pixel, which the app can't read.`);
  if (w > 16384 || h > 16384) fail(`This TGA file says it is ${w} × ${h} pixels big, which can't be right.`);
  let palette = null; if (b[1]) { const n = Math.ceil(mapBits / 8) * colors, first = u(3); if (at + n > b.length) fail(CUT); if (type === 1) { if (first > 255) fail('The palette of this TGA file has more than 256 colors, which the app can\'t read.'); palette = new Uint8Array(1024); palette.set(pixels(b.subarray(at, at + n), channels(kind(mapBits, true)), colors).subarray(0, 1024 - first * 4), first * 4); } at += n; }
  let data = b.subarray(at); const n = w * h * step;
  // Packed, 128 pixels need at least one pixel and one byte before it.
  if (data.length < (b[2] > 8 ? Math.ceil((w * h) / 128) * (1 + step) : n)) fail(CUT);
  if (b[2] > 8) { const out = new Uint8Array(n); let o = 0, i = at; while (o < n) { const c = b[i++], len = Math.min(((c & 127) + 1) * step, n - o), have = c > 127 ? step : len; if (!(i + have <= b.length)) fail(CUT); if (c > 127) for (let k = 0; k < len; k++) out[o + k] = b[i + (k % step)]; else out.set(b.subarray(i, i + len), o); o += len; i += have; } data = out; }
  const spec = type === 1 ? 'p8' : type === 3 ? (bits === 16 ? 'l8a8' : 'l8') : kind(bits, alpha > 0), flat = pixels(data, channels(spec), w * h, palette), out = new Uint8Array(flat.length), right = b[17] & 16, top = b[17] & 32;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const from = ((top ? y : h - 1 - y) * w + (right ? w - 1 - x : x)) * 4; out.set(flat.subarray(from, from + 4), (y * w + x) * 4); }
  return { pictures: [{ w, h, data: out }], kind: `${bits} bits${b[2] > 8 ? ', packed' : ''}${type === 1 ? ', palette' : ''}`, mips: 1, cube: 0, depth: 1, layers: 1 };
}

/* ---------- PNG ---------- */
// A canvas would change the colors of see-through pixels, so the PNG is written here.
export async function png({ w, h, data }, name) {
  const rows = new Uint8Array((w * 4 + 1) * h); for (let y = 0; y < h; y++) rows.set(data.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  const packed = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (type, body) => { const c = new Uint8Array(body.length + 12), v = new DataView(c.buffer); v.setUint32(0, body.length); c.set([...type].map((x) => x.charCodeAt(0)), 4); c.set(body, 8); v.setUint32(body.length + 8, parseInt(crc32(c.subarray(4, body.length + 8)), 16)); return c; };
  const head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, w); v.setUint32(4, h); head.set([8, 6], 8);
  return file([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('IDAT', packed), chunk('IEND', new Uint8Array())], `${name}.png`);
}
