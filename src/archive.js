// Archives of many kinds, opened by 7-Zip in a worker that ends after each job.
import { fail, file, size, sum } from './lib.js';

function ask(f, password, names, ctx) {
  return new Promise((ok, no) => {
    const w = new Worker('/archive-worker.js', { type: 'module' }), end = (fn, x) => { w.terminate(); fn(x); };
    w.onmessage = ({ data }) => end(ok, data); w.onerror = (e) => end(no, new Error(e.message || 'The archive reader did not start.')); ctx?.signal.addEventListener('abort', () => end(ok, null)); w.postMessage({ file: f, password, names });
  });
}
const why = (f, r, password) => (r.full ? fail(`Unpacked, "${f.name}" would be more than ${size(2 ** 31)}, which is more than the app can hold at once.`) : /wrong password|encrypted/i.test(r.problem) ? fail(password ? 'The password is wrong, or the archive is damaged.' : `"${f.name}" is protected with a password. Enter it in the password field.`) : /missing volume|unexpected end/i.test(r.problem) ? fail(`"${f.name}" is not complete. It may be one part of a split archive, or a download that broke off.`) : /can ?not open (?:the )?file as/i.test(r.problem) ? fail(`"${f.name}" is not an archive that the app knows, or it is damaged.`) : fail(`"${f.name}" could not be opened: ${r.problem.split('\n')[0] || 'unknown error'}`));
export async function contents(f, password, ctx) { const r = await ask(f, password, null, ctx); return !r ? null : r.code > 1 ? why(f, r, password) : r; }
// names: which files, or all of them. The result has files with their place in the archive as path.
export async function take(f, password, list, names, ctx) {
  const total = sum(list.filter((e) => !names || names.includes(e.name)).map((e) => e.size)); if (total > 2 ** 31) fail(`Unpacked this would be ${size(total)}, which is more than the app can hold at once. Save single files instead.`);
  const r = await ask(f, password, names ?? [], ctx); if (!r) return null; if (r.code > 1 || r.full) why(f, r, password);
  return r.files.map((x) => Object.assign(file(x.data, x.name.split('/').pop()), { path: x.name }));
}
