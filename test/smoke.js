// npm test (all.js starts this in parts): opens every tool in the real app with sample files, and checks answers that must be exact.
// To look at a few tools only: CAT=images,pdf or ID=pdf-merge. V=1 prints every result. PART is exact, exact-2, exact-3, commands, or a share of the tools such as 2/4.
// KIT=dist/BaiserKit-win32-x64/BaiserKit.exe tries the commands with the packaged app.
const { execFile } = require('node:child_process');
const { createHash } = require('node:crypto');
const dgram = require('node:dgram');
const { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { app } = require('electron');
const updates = require('./updates.js');

// Every way a page knows to reach another computer is tried, against listeners on this PC. None may arrive.
async function quiet(win) {
  let hits = 0;
  const web = http.createServer((_q, r) => { hits++; r.end(); }).on('connection', () => { hits++; }), udp = dgram.createSocket('udp4').on('message', () => { hits++; });
  await new Promise((ok) => { web.listen(0, '127.0.0.1', ok); }); await new Promise((ok) => { udp.bind(0, '127.0.0.1', ok); });
  const tcp = web.address().port, port = udp.address().port, wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
  await new Promise((ok) => { http.get({ port: tcp, host: '127.0.0.1' }, (r) => { r.resume(); r.on('end', ok); }); }); udp.send('x', port, '127.0.0.1'); await wait(200);
  const heard = hits; hits = 0;
  const tries = `(() => { const u = '127.0.0.1:${tcp}', t = (f) => { try { const r = f(); r?.catch?.(() => {}); } catch {} };
    t(() => fetch('http://' + u)); t(() => new WebSocket('ws://' + u)); t(() => { new Image().src = 'http://' + u + '/i'; }); t(() => navigator.sendBeacon('http://' + u, 'x')); t(() => new EventSource('http://' + u));
    t(() => { const l = document.createElement('link'); l.rel = 'preconnect'; l.href = 'http://' + u; document.head.append(l); });
    t(() => { const f = document.createElement('iframe'); f.src = 'http://' + u; document.body.append(f); setTimeout(() => f.remove(), 900); });
    t(() => { const p = new RTCPeerConnection({ iceServers: [{ urls: 'stun:127.0.0.1:${port}' }, { urls: 'turn:' + u + '?transport=tcp', username: 'a', credential: 'b' }] }); p.createDataChannel('x'); return p.createOffer().then((o) => p.setLocalDescription(o)); }); })()`;
  await win.webContents.executeJavaScript(`new Worker(URL.createObjectURL(new Blob([${JSON.stringify(tries)}]))); desk.pdf('<img src="http://127.0.0.1:${tcp}/p"><link rel="stylesheet" href="http://127.0.0.1:${tcp}/c"><iframe src="http://127.0.0.1:${tcp}/f"></iframe><meta http-equiv="refresh" content="0;url=http://127.0.0.1:${tcp}/r">').then(() => 0)`);
  await win.webContents.executeJavaScript(`(async () => { ${tries}; const f = document.createElement('iframe'); f.src = 'app://play/'; document.body.append(f); window.playFrame = f; await new Promise((ok) => { f.onload = ok; }); })()`);
  for (const f of win.webContents.mainFrame.frames) if (f.url.startsWith('app://play')) await f.executeJavaScript(`${tries}; 0`);
  await wait(2500); await win.webContents.executeJavaScript('window.playFrame.remove()');
  web.close(); web.closeAllConnections(); udp.close();
  return { name: 'Nothing leaves this PC', ok: heard >= 2 && !hits, got: heard < 2 ? 'the listeners do not work' : `${hits} connections arrived` };
}

// Real commands, each a program of its own, as a script would start them.
async function commands() {
  const dir = mkdtempSync(path.join(app.getPath('temp'), 'baiserkit-commands-')), at = (...p) => path.join(dir, ...p), checks = [];
  const [exe, ...first] = process.env.KIT ? [path.resolve(process.env.KIT)] : [process.execPath, path.join(__dirname, '..')];
  const kit = (...a) => new Promise((ok) => { execFile(exe, [...first, '--', ...a], { cwd: dir }, (e, out, err) => ok({ code: e ? e.code : 0, out: out.trim(), err: err.trim() })); });
  const says = async (name, a, code, test) => { const r = await kit(...a); let ok = false; try { ok = r.code === code && test(r); } catch { /* shown below */ } checks.push({ name: `Command: ${name}`, ok, got: JSON.stringify(r).slice(0, 600) }); };
  const poem = 'secret words\n日本語\n', { zipSync } = require('fflate');
  mkdirSync(at('release', '日本'), { recursive: true }); writeFileSync(at('poem.txt'), poem); writeFileSync(at('release', '日本', 'a.txt'), poem);
  writeFileSync(at('release', 'SHA256SUMS.txt'), `${createHash('sha256').update(poem).digest('hex')}  日本/a.txt\n`);
  writeFileSync(at('evil.zip'), zipSync({ '../../out.txt': new Uint8Array([49]), 'C:/x/con.txt': new Uint8Array([50]), 'fine/in.txt': new Uint8Array([51]) }));
  await says('a hash', ['run', 'hash-generator', '--text', 'abc'], 0, (r) => /^SHA-256: ba7816bf8f01cfea/m.test(r.out) && !r.err);
  await says('JSON output, a file for a text', ['run', 'word-counter', 'poem.txt', '-j'], 0, (r) => JSON.parse(r.out).results[0].value.Words === 3);
  await says('counts only', ['run', 'reverse-lines', 'poem.txt', '-c'], 0, (r) => /Text: \d lines/.test(r.out) && !/secret|日/.test(r.out + r.err));
  await says('a folder with its paths', ['run', 'checksum-check', 'release'], 0, (r) => /matches/.test(r.err));
  writeFileSync(at('release', '日本', 'a.txt'), 'changed');
  await says('a problem is exit code 1', ['run', 'checksum-check', 'release'], 1, (r) => /1 of 1 entries do not match/.test(r.err));
  await says('a wrong option is exit code 2', ['run', 'hash-generator', '--colour', 'red'], 2, (r) => /no option --colour/.test(r.err) && !r.out);
  await says('a file that is not there', ['run', 'file-hash', 'nope.txt'], 2, (r) => /no file or folder "nope.txt"/.test(r.err));
  await says('names from a ZIP stay in the folder', ['run', 'zip-tool', 'evil.zip', '--mode', 'out', '-o', 'saved/here'], 0, () => !existsSync(at('out.txt')) && !existsSync(at('saved', 'out.txt')) && readFileSync(at('saved', 'here', 'fine', 'in.txt'), 'utf8') === '3');
  writeFileSync(at('saved', 'here', 'fine', 'in.txt'), 'mine');
  await says('nothing is replaced unasked', ['run', 'zip-tool', 'evil.zip', '--mode', 'out', '-o', 'saved/here'], 2, () => readFileSync(at('saved', 'here', 'fine', 'in.txt'), 'utf8') === 'mine');
  await says('replaced with -f', ['run', 'zip-tool', 'evil.zip', '--mode', 'out', '-o', 'saved/here', '-f'], 0, () => readFileSync(at('saved', 'here', 'fine', 'in.txt'), 'utf8') === '3');
  writeFileSync(at('release', 'app.toml'), 'version = "1.2.0"\r\n'); writeFileSync(at('changes.txt'), '<<<<\nversion = "1.2.0"\n====\nversion = "1.3.0"\n>>>>\n');
  const bump = ['run', 'safe-replace', 'release', '--s', '@changes.txt', '-o', '.', '-f'], toml = () => readFileSync(at('release', 'app.toml'), 'utf8');
  await says('files changed in place', bump, 0, () => toml() === 'version = "1.3.0"\r\n');
  await says('nothing changed the second time', bump, 1, (r) => /0 times instead of 1/.test(r.out) && toml() === 'version = "1.3.0"\r\n');
  // The names are the same once Windows can take them, and "a" is a file and a folder.
  writeFileSync(at('names.zip'), zipSync(Object.fromEntries(['x:y.txt', 'x_y.txt', 'X_Y.TXT', 'a', 'a/b.txt', 'photo\u202egpj.exe'].map((n) => [n, Buffer.from(n)]))));
  let mark = true; try { writeFileSync(`${at('names.zip')}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n'); } catch { mark = false; } // only NTFS has marks
  await says('names that become the same, and the mark of the internet', ['run', 'zip-tool', 'names.zip', '--mode', 'out', '-o', 'same', '-j'], 0, (r) => {
    const got = JSON.parse(r.out).files.map((f) => f.name), text = got.map((n) => readFileSync(at('same', n), 'utf8'));
    return text.join() === 'x:y.txt,x_y.txt,X_Y.TXT,a,a/b.txt,photo\u202egpj.exe' && new Set(got.map((n) => n.toLowerCase())).size === 6 && got.at(-1) === 'photo_gpj.exe' && (!mark || /ZoneId=3/.test(readFileSync(`${at('same', got[0])}:Zone.Identifier`, 'utf8')));
  });
  // One name is longer than Windows allows, and only the second of two files is from the internet.
  writeFileSync(at('long.zip'), zipSync({ [`${'n'.repeat(300)}.txt`]: Buffer.from('1'), 'z.txt': Buffer.from('2') }));
  await says('a name that is too long', ['run', 'zip-tool', 'long.zip', '--mode', 'out', '-o', 'long'], 0, () => { const l = readdirSync(at('long')); return l.length === 2 && l.some((n) => /^n{100,}\.txt$/.test(n)); });
  if (mark) { for (const [n, z] of [['near.txt', 1], ['far.txt', 3]]) { writeFileSync(at(n), n); writeFileSync(`${at(n)}:Zone.Identifier`, `[ZoneTransfer]\r\nZoneId=${z}\r\n`); }
    await says('the strictest mark of all files', ['run', 'zip-tool', 'near.txt', 'far.txt', '--mode', 'in', '-o', 'marks'], 0, () => /ZoneId=3/.test(readFileSync(`${at('marks', readdirSync(at('marks'))[0])}:Zone.Identifier`, 'utf8'))); }
  await says('a text that is left empty on purpose', ['run', 'hash-generator', '--text', '', '-j'], 0, (r) => Object.values(JSON.parse(r.out).results[0].value).includes(createHash('sha256').update('').digest('hex')));
  await says('no sample text in a result', ['run', 'find-replace', '--text', 'my dog', '--find', 'dog'], 0, (r) => r.out === 'my' && /1 removed/.test(r.err));
  await says('no sample text in a picture\'s page', ['run', 'og-image-maker', '--t', 'Hi', '-o', 'og'], 0, (r) => { const s = readFileSync(at('og', 'head.html'), 'utf8'); return !/example|Notes|description/.test(s) && s.includes('"https://YOUR-SITE/og-image.png"') && /No site was given/.test(r.err); });
  await says('the help still shows the sample text', ['help', 'find-replace'], 0, (r) => /--to .*for example "cat"\. Without it, empty\r?$/m.test(r.out));
  mkdirSync(at('busy', 'b.txt'), { recursive: true }); writeFileSync(at('busy', 'a.txt'), 'mine'); writeFileSync(at('two.zip'), zipSync({ 'a.txt': Buffer.from('new'), 'b.txt': Buffer.from('new') }));
  await says('a file that can\'t be replaced', ['run', 'zip-tool', 'two.zip', '--mode', 'out', '-o', 'busy', '-f'], 2, (r) => !/\n\s+at /.test(r.err) && readdirSync(at('busy')).join() === 'a.txt,b.txt');
  await says('a text that looks like an option', ['run', 'hash-generator', '--text', '-c', '-j'], 0, (r) => Object.values(JSON.parse(r.out).results[0].value).includes(createHash('sha256').update('-c').digest('hex')));
  await says('a result for the window only', ['run', 'font-pairing', '--b', 'abc'], 1, (r) => /only in the window/.test(r.err));
  writeFileSync(at('old.txt'), Buffer.from('Tee über Öl\r\nzwei', 'latin1'));
  await says('a text in another encoding', ['run', 'reverse-lines', 'old.txt'], 0, (r) => /^zwei\r?\nTee über Öl$/.test(r.out));
  // The second one: with this set, an Electron app is a plain Node that runs any script.
  if (process.env.KIT) for (const [name, prog, a, env] of [['kit.exe', path.join(path.dirname(exe), 'kit.exe'), [], {}], ['no use as Node', exe, ['--'], { ELECTRON_RUN_AS_NODE: '1' }]])
    checks.push(await new Promise((ok) => { execFile(prog, [...a, 'run', 'hash-generator', '--text', 'abc'], { cwd: dir, env: { ...process.env, ...env } }, (e, out) => ok({ name: `Command: ${name}`, ok: !e && /ba7816bf8f01cfea/.test(out), got: String(e ?? out) })); }));
  if (process.env.KIT) { const odd = 'a|b>c %OS% ^&\nd "e"', want = createHash('sha256').update(odd).digest('hex'); checks.push(await new Promise((ok) => { execFile(path.join(path.dirname(exe), 'kit.exe'), ['run', 'hash-generator', '--text', odd], { cwd: dir }, (e, out) => ok({ name: 'Command: kit.exe changes no letter', ok: !e && out.includes(want), got: String(e ?? out) })); })); }
  // Two of a day ago, one of them from a program that still runs, and a new one, which another PC may be writing. And first something that can't be removed.
  mkdirSync(at('left', '.baiserkit-999999991-0'), { recursive: true }); utimesSync(at('left', '.baiserkit-999999991-0'), 1e9, 1e9); for (const [pid, days] of [[999999996, 2], [process.pid, 2], [999999992, 0]]) { const f = at('left', `.baiserkit-${pid}-0`), t = Date.now() / 1000 - days * 86400; writeFileSync(f, 'half'); utimesSync(f, t, t); }
  await says('what an ended command left behind', ['run', 'file-hash', 'release', '-o', 'left'], 0, () => { const l = readdirSync(at('left')); return l.includes(`.baiserkit-${process.pid}-0`) && l.includes('.baiserkit-999999992-0') && !l.includes('.baiserkit-999999996-0') && l.length === 4; });
  // Longer than the 259 letters that most programs of Windows can open.
  const deep = at(...Array(3).fill('d'.repeat(80)), 'x.txt'); mkdirSync(path.dirname(deep), { recursive: true }); writeFileSync(deep, 'abc');
  await says('a very long path', ['run', 'file-hash', deep], 0, (r) => deep.length > 260 && /ba7816bf8f01cfea/.test(r.out));
  await says('a checksum list saved as a file', ['run', 'file-hash', 'release', '-o', 'sums'], 0, () => /^[0-9a-f]{64} {2}app\.toml$/m.test(readFileSync(at('sums', 'SHA256SUMS.txt'), 'utf8')));
  await says('the version of a real program', ['run', 'program-inspector', process.execPath], 0, (r) => r.out.includes(`Version number: ${process.versions.electron}.0`) && /^ffmpeg\.dll\t.*come with the program/m.test(r.out));
  rmSync(dir, { recursive: true, force: true });
  return checks;
}

// Files as Windows hands them over, one start of the app for each: they come together in the list of tools.
async function handed(win, open) {
  const dir = mkdtempSync(path.join(app.getPath('temp'), 'baiserkit-open-')), all = ['a ü.txt', path.join('folder', '日本', 'b.txt')].map((p) => path.join(dir, p));
  for (const f of all) { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, 'x'); }
  open([all[0]]); open([path.join(dir, 'folder')]);
  const got = await win.webContents.executeJavaScript(`new Promise((ok) => { const t = setInterval(() => { if (document.getElementById('search').open) { clearInterval(t); ok([document.getElementById('search-input').placeholder, [...document.querySelectorAll('#search-list strong')].map((x) => x.textContent).includes('Create ZIP'), [...window.diskInput.files].map((f) => f.path ?? f.name)]); } }, 50); setTimeout(() => ok('the list did not open'), 8000); })`);
  // A file that changes after it was chosen can't be read any more, and the message has to name it.
  for (const f of all) writeFileSync(f, 'changed since then');
  const why = await win.webContents.executeJavaScript(`(async () => { const L = await import('/lib.js'), B = await import('/bytes.js'), f = window.diskInput.files[0]; return B.pieces(f, { signal: new AbortController().signal, progress() {} }, () => {}).then(() => 'it was read', async (e) => (await L.blame(e, [f])).message); })()`);
  rmSync(dir, { recursive: true, force: true });
  if (!/\.txt" can't be read/.test(why)) return { name: 'A file that changed after it was chosen', ok: false, got: why };
  return { name: 'Files opened from Windows', ok: /these 2 files/.test(got[0]) && got[1] && got[2].join() === 'a ü.txt,folder/日本/b.txt', got: JSON.stringify(got) };
}

module.exports = async (win, open) => {
  const bad = [], noise = [];
  const report = (name, why) => { bad.push(name); console.log(`FAIL ${name}: ${why}`); };
  const run = (code) => win.webContents.executeJavaScript(code, true);
  win.webContents.on('console-message', (e) => { if ((e.level === 'error' || e.level === 'warning') && !/willReadFrequently|Estimating resolution|Empty page/.test(e.message)) noise.push(`${e.message} (${e.sourceId}:${e.lineNumber})`); });
  win.webContents.on('render-process-gone', (_e, d) => { console.log(`FAIL The window crashed: ${d.reason}`); app.exit(1); });
  try {
    await new Promise((ok) => { win.webContents.once('did-finish-load', ok); });
    await new Promise((ok) => { setTimeout(ok, 500); });
    const all = await run(readFileSync(path.join(__dirname, 'page.js'), 'utf8'));
    noise.splice(0).forEach((n) => report('start', n));

    const only = (k) => process.env[k]?.split(','), part = process.env.PART, [nth, of] = part?.split('/').map(Number) ?? [];
    const some = only('CAT') || only('ID') || (part && nth !== 1);
    const want = readFileSync(path.join(__dirname, 'parity.txt'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
    const have = new Set(all.map((t) => t.id));
    if (!some) {
      if (new Set(want).size !== want.length) report('parity.txt', 'an id is listed twice');
      want.filter((id) => !have.has(id)).forEach((id) => report(id, 'is missing'));
      all.filter((t) => !want.includes(t.id)).forEach((t) => report(t.id, 'is not in parity.txt'));
    }
    const list = all.filter((t, i) => (only('ID') ? only('ID').includes(t.id) : only('CAT') ? only('CAT').includes(t.cat) : part ? i % of === nth - 1 : true));
    for (const { id } of list) {
      const t0 = Date.now(), r = await run(`T.open(${JSON.stringify(id)})`).catch((e) => ({ text: '', error: `the test itself failed: ${e.message}` }));
      const odd = r.error || (r.busy && 'did not finish') || (!r.text && !r.files && 'shows nothing') || (r.skipped && id !== 'heic-to-jpg' && 'was not tried, because the test has no sample file for it') || (r.toast && `says "${r.toast}"`) || (/\bundefined\b|\bNaN\b|\[object |Infinity/.test(r.text) && `shows "${r.text.slice(0, 200)}"`);
      if (odd) report(id, odd);
      noise.splice(0).forEach((n) => report(id, n));
      if (process.env.V) console.log(`${id} [${Date.now() - t0} ms${r.files ? `, ${r.files} files` : ''}${r.skipped ? ', no sample' : ''}] ${r.text.slice(0, +process.env.LEN || 160).replace(/\n+/g, ' ⏎ ')}`);
    }
    const checks = [], every = process.env.EXACT || (!some && !part);
    for (const x of ['exact', 'exact-2', 'exact-3']) if (every || part === x) checks.push(...await run(readFileSync(path.join(__dirname, `${x}.js`), 'utf8')));
    if (every || part === 'commands') checks.push(await handed(win, open), await quiet(win), ...(await Promise.all([commands(), updates(win)])).flat());
    if (checks.length) { checks.filter((c) => !c.ok).forEach((c) => report(c.name, c.got)); console.log(`${checks.length} exact checks`); }
    console.log(`${list.length} tools opened, ${bad.length} problems`);
  } catch (e) { report('test', e.stack ?? e); }
  app.exit(bad.length ? 1 : 0);
};
