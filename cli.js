// BaiserKit without its window: `BaiserKit.exe -- run <tool> …`, or `kit run <tool> …` with kit.exe (build/kit.cs).
// This half finds and writes the files. src/cli.js, inside the page, reads the options and runs the tool.
const { app } = require('electron');
const { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { expand, hand } = require('./disk.js');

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
// Control codes in a text or a file name could change the title or the contents of the console window. Files and other programs get them as they are.
const put = (to, s) => (s ? new Promise((ok) => { const t = to.isTTY ? s.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '') : s; to.write(t.endsWith('\n') ? t : `${t}\n`, ok); }) : null);

const find = (p) => { if (!existsSync(p)) throw new Wrong(`There is no file or folder "${p}".`); return expand(p); };
// Names can come out of a ZIP, so nothing in them may lead out of the folder, mean a device, or turn the writing direction around to hide the ending.
const safe = (name) => name.split(/[\\/]/).map((s) => s.replace(/[<>:"|?*\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '_')).map((s) => (s.length > 200 ? s.slice(0, 180) + path.extname(s).slice(-20) : s).replace(/[. ]+$/, '')).filter(Boolean).map((s) => (/^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[\d¹²³]) *(\.|$)/i.test(s) ? `_${s}` : s)).join(path.sep) || 'file';
// Two names can become the same once they are safe. Windows sees no difference between a and A, and a file can't have the name of a folder next to it.
function places(names) {
  const key = (n) => n.toUpperCase(), list = names.map(safe), next = new Map(), taken = new Set(list.flatMap((n) => n.split(path.sep).slice(0, -1).map((_x, i, l) => key(l.slice(0, i + 1).join(path.sep)))));
  return list.map((n) => {
    const { dir, name, ext } = path.parse(n); let out = n;
    for (let i = next.get(key(n)) ?? 2; taken.has(key(out)); i++) { out = path.join(dir, `${name} (${i})${ext}`); next.set(key(n), i + 1); }
    taken.add(key(out)); return out;
  });
}
// Windows marks files from the internet, and asks before it runs them. What comes out of marked files gets the strictest mark.
const zone = (mark) => +(/ZoneId=(\d)/.exec(mark)?.[1] ?? -1);
const markOf = (files, old) => files.reduce((best, { full }) => { try { const m = readFileSync(`${full}:Zone.Identifier`); return !best || zone(m) > zone(best) ? m : best; } catch { return best; } }, old);

async function start(win, args) {
  const [command, id, ...given] = args, wc = win.webContents;
  if (!command || command === '-h' || command === '--help' || (command === 'help' && !id)) { await put(process.stdout, HELP); return 0; }
  if (!['list', 'help', 'run'].includes(command)) throw new Wrong(`"${command}" is not a command. For a tool: kit run ${command}. For help: kit help`);
  if (command === 'run' && (!id || id.startsWith('-'))) throw new Wrong('Which tool? It comes right after "run". Try: kit list');

  wc.once('render-process-gone', async (_e, d) => { await put(process.stderr, `The tool stopped: ${d.reason}`); app.exit(3); });
  if (wc.isLoading()) await new Promise((ok) => { wc.once('did-finish-load', ok); });
  const page = async (fn, ...a) => {
    const r = await wc.executeJavaScript(`import('/cli.js').then((m) => m.${fn}(...${JSON.stringify(a)})).catch((e) => (e.name === 'Wrong' ? { wrong: e.message } : { bug: String(e.stack ?? e) }))`, true);
    if (r?.wrong) throw new Wrong(r.wrong);
    if (r?.bug) throw new Error(r.bug);
    return r;
  };
  if (command !== 'run') { await put(process.stdout, command === 'list' ? await page('list', args.slice(1).join(' ')) : await page('help', id)); return 0; }

  const { own, disk } = await page('plan', id, given), saving = own.o !== undefined; let mark = null;
  for (const { key, paths } of disk) { const l = paths.flatMap(find); if (saving) mark = markOf(l, mark); await page('take', key, await hand(wc, l)); }
  const made = await page('run', saving), names = places(made.map((f) => f.name)), r = await page('report', names, { json: !!own.j, counts: !!own.c, max: own.m === undefined ? null : +own.m });
  await put(process.stdout, r.text); await put(process.stderr, r.remarks);
  if (!saving) { if (names.length) await put(process.stderr, 'Nothing was saved. Add -o <folder> to save.'); return r.problem ? 1 : 0; }

  const dir = path.resolve(own.o), to = names.map((n) => path.join(dir, n)), there = to.filter((f) => existsSync(f));
  if (there.length && !own.f) throw new Wrong(`Nothing was saved. Already there: ${own.c ? `${there.length} files` : `"${there[0]}"${there.length > 1 ? ` and ${there.length - 1} more` : ''}`}. Add -f to replace.`);
  await write(to, made, mark, (i, from, end) => page('part', i, from, end));
  if (to.length) await put(process.stderr, `Saved in ${dir}`);
  return r.problem ? 1 : 0;
}
// Everything is written under other names first. A file that gets replaced may be one that is still being read, and must survive a full disk.
const runs = (pid) => { try { return process.kill(pid, 0); } catch (e) { return e.code !== 'ESRCH'; } };
async function write(to, made, mark, part) {
  const PART = 32 * 1024 ** 2, temps = to.map((f, i) => path.join(path.dirname(f), `.baiserkit-${process.pid}-${i}`));
  // Half a file stays behind when a command is ended while it saves. It is removed a day later: a newer one may belong to another PC that saves to the same folder.
  for (const d of new Set(temps.map((t) => path.dirname(t)))) {
    let names = []; try { names = readdirSync(d); } catch { /* the folder is new or can't be listed */ }
    for (const n of names) { const pid = n.match(/^\.baiserkit-(\d+)-\d+$/)?.[1], f = path.join(d, n); if (pid && !runs(+pid)) try { if (Date.now() - statSync(f).mtimeMs > 864e5) rmSync(f, { force: true }); } catch { /* another program has it open, or is removing it */ } }
  }
  try {
    for (const [i, temp] of temps.entries()) {
      mkdirSync(path.dirname(temp), { recursive: true });
      const fd = openSync(temp, 'wx');
      try { for (let at = 0; at < made[i].size; at += PART) writeFileSync(fd, await part(i, at, at + PART)); } finally { closeSync(fd); }
      if (mark) try { writeFileSync(`${temp}:Zone.Identifier`, mark); } catch { /* this disk has no marks */ }
    }
    for (const [i, temp] of temps.entries()) renameSync(temp, to[i]);
  } finally { for (const temp of temps) rmSync(temp, { force: true }); }
}

// Each command has a browser folder of its own (main.js), which is locked until it ends. So the next one removes it.
function tidy() {
  const temp = app.getPath('temp');
  for (const d of readdirSync(temp)) { const pid = d.match(/^baiserkit-cli-(\d+)$/)?.[1]; if (pid && !runs(+pid)) try { rmSync(path.join(temp, d), { recursive: true, force: true }); } catch { /* another command is removing it */ } }
}
module.exports = async (win, args) => {
  for (const s of [process.stdout, process.stderr]) s.on('error', () => {}); // the reader may stop early, as in `kit list | head`
  let code = 3;
  // An error with a syscall comes from the disk: no room, no permission, a file that is in use.
  try { code = await start(win, args); } catch (e) { const mine = e instanceof Wrong || e.syscall; if (mine) code = 2; await put(process.stderr, mine ? e.message : e.stack); }
  tidy();
  app.exit(code);
};
