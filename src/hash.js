import { hex } from './lib.js';

const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const K = Uint32Array.from({ length: 64 }, (_, i) => Math.abs(Math.sin(i + 1)) * 2 ** 32);
// Chromium has no MD5. Only for checksums, never for anything secret.
export function md5(bytes) {
  const pad = new Uint8Array((((bytes.length + 8) >>> 6) + 1) * 64);
  pad.set(bytes);
  pad[bytes.length] = 0x80;
  const v = new DataView(pad.buffer);
  v.setUint32(pad.length - 8, (bytes.length * 8) >>> 0, true);
  v.setUint32(pad.length - 4, Math.floor(bytes.length / 2 ** 29), true);
  const m = new Uint32Array(pad.buffer);
  const h = new Int32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]);
  for (let o = 0; o < m.length; o += 16) {
    let [a, b, c, d] = h;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; } else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15; } else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) & 15; } else { f = c ^ (b | ~d); g = (7 * i) & 15; }
      const x = (a + f + K[i] + m[o + g]) | 0, s = S[(i >> 4) * 4 + (i & 3)];
      a = d; d = c; c = b; b = (b + ((x << s) | (x >>> (32 - s)))) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d;
  }
  return hex(new Uint8Array(h.buffer));
}
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
export function crc32(bytes) {
  let c = ~0;
  for (let i = 0; i < bytes.length; i++) c = T[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return ((~c) >>> 0).toString(16).padStart(8, '0');
}
export const sha = async (bytes, bits) => hex(new Uint8Array(await crypto.subtle.digest(`SHA-${bits}`, bytes)));
export const allHashes = async (bytes) => ({ 'SHA-256': await sha(bytes, 256), MD5: md5(bytes), 'SHA-1': await sha(bytes, 1), 'SHA-384': await sha(bytes, 384), 'SHA-512': await sha(bytes, 512), CRC32: crc32(bytes) });
