// Files from the disk for the page, for the command line (cli.js) and for files opened from Windows (main.js).
const { readdirSync, statSync } = require('node:fs');
const path = require('node:path');

// A folder counts with everything below it. Names inside keep the path from that folder on, as they do when it is dropped on the window.
exports.expand = (p) => {
  const full = path.resolve(p);
  if (!statSync(full).isDirectory()) return [{ full, rel: '' }];
  return readdirSync(full, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => { const f = path.join(e.parentPath, e.name); return { full: f, rel: `${path.basename(full)}/${path.relative(full, f).replaceAll('\\', '/')}` }; });
};
// The page gets them through a file input, as real files on the disk, so thousands of big ones do not fill the memory. fromDisk in src/lib.js takes them.
async function give(wc, files) {
  const mine = !wc.debugger.isAttached();
  if (mine) wc.debugger.attach('1.3');
  try {
    const { result } = await wc.debugger.sendCommand('Runtime.evaluate', { expression: "window.diskInput = Object.assign(document.createElement('input'), { type: 'file', multiple: true })" });
    if (files.length) await wc.debugger.sendCommand('DOM.setFileInputFiles', { files: files.map((f) => (f.full.length < 260 ? f.full : path.toNamespacedPath(f.full))), objectId: result.objectId }); // Chromium opens longer paths only in the form \\?\C:\…
  } finally { if (mine) wc.debugger.detach(); }
  return files.map((f) => f.rel);
}
// One after another, because the first to end detaches the debugger.
let last = Promise.resolve();
exports.hand = (wc, files) => { const now = last.then(() => give(wc, files)); last = now.catch(() => {}); return now; };
