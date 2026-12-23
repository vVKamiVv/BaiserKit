// 7-Zip, for one archive and one job: a list of what is inside, or the files themselves. See src/archive.js.
import SevenZip from '/lib/7z-wasm/7zz.es6.js';

const MAX = 2 ** 31;

onmessage = async ({ data: { file, password, names } }) => {
  const lines = [], z = await SevenZip({ print: (s) => lines.push(s), printErr: (s) => lines.push(s) });
  // Some formats don't say how big their content is, so what is really written counts. 51 is "no space left".
  const disk = z.FS.filesystems.MEMFS.ops_table.file.stream, write = disk.write; let total = 0, full = false;
  disk.write = (...a) => { if ((total += a[3]) > MAX) { full = true; throw new z.FS.ErrnoError(51); } return write(...a); };
  const run = (...a) => { lines.length = 0; let code = 2; try { code = z.callMain(a); } catch (e) { if (!full) throw e; } return { code, out: [...lines] }; }, pw = `-p${password}`;
  // The archive is read piece by piece from the disk.
  z.FS.mkdir('/in'); z.FS.mount(z.WORKERFS, { files: [file] }, '/in');
  let from = `/in/${file.name}`;
  const list = () => {
    const { code, out } = run('l', '-slt', '-sccUTF-8', pw, '--', from), cut = out.findIndex((s) => /^-{8,}$/.test(s)), items = [], head = out.slice(0, Math.max(0, cut)); let e = null;
    if (cut >= 0) for (const s of out.slice(cut + 1)) { const m = /^([A-Z][\w ]*?) = ?(.*)$/.exec(s); if (!m) { if (!s) e = null; continue; } if (!e) items.push(e = {}); e[m[1]] = m[2]; }
    // Formats for a single file, such as XZ, don't always hold its name.
    for (const x of items) x.Path ||= file.name.replace(/\.t(gz|xz|bz2?|zst)$/i, '.tar.$1').replace(/\.[^.]+$/, '');
    return { code, out, items, type: head.findLast((s) => s.startsWith('Type = '))?.slice(7) };
  };
  try {
    let l = list(); const type = l.type;
    // A .tar.gz is an archive in an archive.
    if (!l.code && l.items.length === 1 && /\.tar$/i.test(l.items[0].Path) && !(+l.items[0].Size > MAX)) { const r = run('x', '-y', '-o/tar', pw, '--', from); if (r.code < 2 && !full) { from = `/tar/${z.FS.readdir('/tar').find((x) => x !== '.' && x !== '..')}`; const inner = list(); l = { ...inner, type: `${type}, tar` }; } }
    const problem = (x) => x.out.filter((s) => /error|wrong|cannot|can not|unsupported|unexpected|missing|warning/i.test(s) && !/^(?:Errors|Warnings|Sub items Errors|Archives with Errors): \d/.test(s)).slice(0, 6).join('\n');
    if (!names) { postMessage({ code: l.code, type: l.type, items: l.items.map((e) => ({ name: e.Path, size: +e.Size || 0, packed: e['Packed Size'] ? +e['Packed Size'] : null, time: e.Modified?.slice(0, 16) ?? '', dir: e.Folder === '+' || /^D/.test(e.Attributes ?? ''), locked: e.Encrypted === '+' })), problem: problem(l) }); return; }
    const some = names.length && l.items.length > 1; if (some) z.FS.writeFile('/names.txt', names.join('\n'));
    const r = run('x', '-y', '-o/out', '-snl-', pw, '-scsUTF-8', ...(some ? ['-spd', '-i@/names.txt'] : []), '--', from), files = [];
    const walk = (dir) => { for (const n of z.FS.readdir(dir)) { if (n === '.' || n === '..') continue; const p = `${dir}/${n}`, { mode, mtime } = z.FS.lstat(p); if (z.FS.isDir(mode)) walk(p); else if (z.FS.isFile(mode)) files.push({ name: p.slice(5), data: z.FS.readFile(p), time: +mtime }); } };
    if (!full && z.FS.analyzePath('/out').exists) walk('/out');
    postMessage({ code: r.code, files, full, problem: problem(r) }, files.map((f) => f.data.buffer));
  } catch (e) { postMessage({ code: 2, items: [], files: [], problem: String(e?.message ?? e) }); }
};
