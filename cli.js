// BaiserKit without its window: `BaiserKit.exe -- run <tool> …`, or `kit run <tool> …` with kit.cmd.
// This half finds and writes the files. src/cli.js, inside the page, reads the options and runs the tool.
const { app } = require('electron');
const { closeSync, existsSync, mkdirSync, openSync, readdirSync, rmSync, statSync, writeSync } = require('node:fs');
const path = require('node:path');

const HELP = `BaiserKit on the command line

  kit list [words]                   the tools, or only those with all these words
  kit help <tool>                    the options of a tool
  kit run <tool> [files] [options]   run a tool

Options of a tool look like --name value or --name=value. "kit help <tool>" lists them.
A folder stands for all files in it. Files without a name go to the first option that takes them.
A long text or a password can come from a file: --text @notes.txt. For a text that starts with @, write @@.

Options for every tool
  -o <folder>   save what the tool makes there: its files, and texts that have a file name
  -f            replace files that are already there
  -j            print the result as JSON
  -m <number>   print at most this many lines of each text and table
  -c            print only sizes, counts and number facts: no texts, tables, notes or file names

Results go to the standard output, notes and problems to the error output.
Exit code: 0 all is well, 1 the tool found or had a problem, 2 the command is wrong, 3 a bug in BaiserKit.
`;
class Wrong extends Error {}
const put = (to, s) => (s ? new Promise((ok) => { to.write(s.endsWith('\n') ? s : `${s}\n`, ok); }) : null);

// A folder counts with everything below it. Names inside keep the path from that folder on, as they do when it is dropped on the window.
function expand(p) {
  const full = path.resolve(p); let s;
  try { s = statSync(full); } catch { throw new Wrong(`There is no file or folder "${p}".`); }
  if (!s.isDirectory()) return [{ full, rel: '' }];
  return readdirSync(full, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => { const f = path.join(e.parentPath, e.name); return { full: f, rel: `${path.basename(full)}/${path.relative(full, f).replaceAll('\\', '/')}` }; });
}
// Names can come out of a ZIP, so nothing in them may lead out of the folder or mean a device.
const safe = (name) => name.split(/[\\/]/).map((s) => s.replace(/[<>:"|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '')).filter(Boolean).map((s) => (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s) ? `_${s}` : s)).join(path.sep) || 'file';

async function start(win, args) {
  const own = { o: null, f: false, j: false, c: false, m: null }, rest = [];
  for (let i = 0; i < args.length; i++) {
    const k = args[i].match(/^-([ofjcm])$/)?.[1];
    if (!k) rest.push(args[i]); else if (k === 'o' || k === 'm') { if (args[++i] === undefined) throw new Wrong(`Something is missing after -${k}.`); own[k] = args[i]; } else own[k] = true;
  }
  if (own.m !== null && !/^\d+$/.test(own.m)) throw new Wrong('-m needs a number.');
  const [command, id, ...given] = rest, wc = win.webContents;
  if (!command || command === '-h' || command === '--help' || (command === 'help' && !id)) { await put(process.stdout, HELP); return 0; }
  if (!['list', 'help', 'run'].includes(command)) throw new Wrong(`"${command}" is not a command. Try: kit help`);
  if (command === 'run' && !id) throw new Wrong('Which tool? Try: kit list');

  wc.once('render-process-gone', async (_e, d) => { await put(process.stderr, `The tool stopped: ${d.reason}`); app.exit(3); });
  if (wc.isLoading()) await new Promise((ok) => { wc.once('did-finish-load', ok); });
  const page = async (fn, ...a) => {
    const r = await wc.executeJavaScript(`import('/cli.js').then((m) => m.${fn}(...${JSON.stringify(a)})).catch((e) => (e.name === 'Wrong' ? { wrong: e.message } : { bug: String(e.stack) }))`, true);
    if (r?.wrong) throw new Wrong(r.wrong);
    if (r?.bug) throw new Error(r.bug);
    return r;
  };
  if (command !== 'run') { await put(process.stdout, command === 'list' ? await page('list', rest.slice(1).join(' ')) : await page('help', id)); return 0; }

  // The page gets the files through a file input, as real files on the disk, so thousands of big ones do not fill the memory.
  wc.debugger.attach('1.3');
  for (const { key, paths } of await page('plan', id, given)) {
    const files = paths.flatMap(expand), { result } = await wc.debugger.sendCommand('Runtime.evaluate', { expression: "window.cliInput = Object.assign(document.createElement('input'), { type: 'file', multiple: true })" });
    if (files.length) await wc.debugger.sendCommand('DOM.setFileInputFiles', { files: files.map((f) => f.full), objectId: result.objectId });
    await page('take', key, files.map((f) => f.rel));
  }
  const r = await page('run', { json: own.j, counts: own.c, max: own.m === null ? null : +own.m, save: own.o !== null });
  await put(process.stdout, r.text); await put(process.stderr, r.remarks);
  if (own.o === null) { if (r.files.length) await put(process.stderr, 'Nothing was saved. Add -o <folder> to save.'); return r.problem ? 1 : 0; }

  const to = r.files.map((f) => path.join(path.resolve(own.o), safe(f.name))), there = to.filter((f) => existsSync(f));
  if (there.length && !own.f) throw new Wrong(`Nothing was saved. Already there: ${own.c ? `${there.length} files` : `"${there[0]}"${there.length > 1 ? ` and ${there.length - 1} more` : ''}`}. Add -f to replace.`);
  for (const [i, file] of to.entries()) {
    mkdirSync(path.dirname(file), { recursive: true });
    const fd = openSync(file, 'w'), PART = 32 * 1024 ** 2;
    try { for (let at = 0; at < r.files[i].size; at += PART) writeSync(fd, await page('part', i, at, at + PART)); } finally { closeSync(fd); }
  }
  if (to.length) await put(process.stderr, `Saved in ${path.resolve(own.o)}`);
  return r.problem ? 1 : 0;
}

// Each command has a browser folder of its own (main.js), which is locked until it ends. So the next one removes it.
function tidy() {
  const temp = app.getPath('temp'), runs = (pid) => { try { return process.kill(pid, 0); } catch (e) { return e.code !== 'ESRCH'; } };
  for (const d of readdirSync(temp)) { const pid = d.match(/^baiserkit-cli-(\d+)$/)?.[1]; if (pid && !runs(+pid)) try { rmSync(path.join(temp, d), { recursive: true, force: true }); } catch { /* another command is removing it */ } }
}
module.exports = async (win, args) => {
  for (const s of [process.stdout, process.stderr]) s.on('error', () => {}); // the reader may stop early, as in `kit list | head`
  let code = 3;
  try { code = await start(win, args); } catch (e) { if (e instanceof Wrong) code = 2; await put(process.stderr, e instanceof Wrong ? e.message : e.stack); }
  tidy();
  app.exit(code);
};
