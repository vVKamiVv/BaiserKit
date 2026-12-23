import { md5 as MD5, sha1 } from 'noble/legacy.js';
import { sha256, sha384, sha512 } from 'noble/sha2.js';
import { pieces } from './bytes.js';
import { bytesOf, hex } from './lib.js';

const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = { create() { let c = ~0; return { update(b) { for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return this; }, digest: () => { const n = ~c; return Uint8Array.of(n >>> 24, n >>> 16, n >>> 8, n); } }; } };
export const crc32 = (bytes) => hex(crc.create().update(bytes).digest());
// Chromium has no MD5. Only for checksums, never for anything secret.
export const md5 = (bytes) => hex(MD5(bytes));
export const sha = async (bytes, bits) => hex(new Uint8Array(await crypto.subtle.digest(`SHA-${bits}`, bytes)));

const MADE = { 'SHA-256': sha256, MD5, 'SHA-1': sha1, 'SHA-384': sha384, 'SHA-512': sha512, CRC32: crc };
export const KINDS = Object.keys(MADE);
export async function allHashes(bytes, kinds = KINDS) {
  const out = {};
  for (const k of kinds) out[k] = k === 'MD5' ? md5(bytes) : k === 'CRC32' ? crc32(bytes) : await sha(bytes, k.slice(4));
  return out;
}
// Checksums of a file of any size, or null when it was stopped. Chromium's own SHA is ten times as fast, but needs the whole file in memory.
export async function hashFile(f, kinds, ctx, whole = 2 ** 30) {
  if (f.size <= whole) return allHashes(await bytesOf(f), kinds);
  const made = kinds.map((k) => MADE[k].create());
  await pieces(f, ctx, (b) => { for (const m of made) m.update(b); });
  return ctx.signal.aborted ? null : Object.fromEntries(kinds.map((k, i) => [k, hex(made[i].digest())]));
}
