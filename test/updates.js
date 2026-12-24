// The updater from the first question to the new version in place, against a server on this PC that plays GitHub, and with small programs that play BaiserKit.exe.
const { execFileSync, spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const http = require('node:http');
const { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } = require('original-fs'); // Electron's own fs takes app.asar for a folder
const path = require('node:path');
const { app, ipcMain } = require('electron');
const { zipSync } = require('fflate');
const updater = require('../updater.js');

const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const until = async (test, s = 30) => { for (let i = 0; i < s * 20 && !await test(); i++) await wait(50); };

module.exports = async (win) => {
  const dir = mkdtempSync(path.join(app.getPath('temp'), 'baiserkit-update-日本 ')), at = (...p) => path.join(dir, ...p), checks = [], left = [];
  const is = (name, ok, got) => checks.push({ name: `Updates: ${name}`, ok: !!ok, got: JSON.stringify(got) });
  const csc = (out, ...src) => execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), ['/nologo', `/out:${out}`, ...src], { windowsHide: true });
  // Plays BaiserKit.exe: writes down that it was started. With a file, it keeps that one open instead, as a program that is still running does.
  const play = (v) => { const f = at(`${v}.cs`); writeFileSync(f, `using System; using System.IO; class P { static void Main(string[] a) { if (a.Length > 0) { using (File.Open(a[0], FileMode.Open, FileAccess.Read, FileShare.Read)) { Console.WriteLine("open"); Console.ReadLine(); } } else File.AppendAllText(AppDomain.CurrentDomain.BaseDirectory + "started.txt", "${v}"); } }`); csc(at(`${v}.exe`), f); return readFileSync(at(`${v}.exe`)); };
  const [old, fresh] = ['old', 'new'].map(play);
  csc(at('kit.exe'), path.join(__dirname, '..', 'build', 'kit.cs'));

  const install = (name) => { const a = (...p) => at(name, ...p); mkdirSync(a('resources'), { recursive: true }); writeFileSync(a('BaiserKit.exe'), old); writeFileSync(a('kit.exe'), readFileSync(at('kit.exe'))); writeFileSync(a('resources', 'app.asar'), 'old'); writeFileSync(a('resources', 'mine.txt'), 'mine'); writeFileSync(a('holiday.jpg'), 'mine'); return a; };
  const zip = Buffer.from(zipSync({ 'BaiserKit-9.10.0/BaiserKit.exe': fresh, 'BaiserKit-9.10.0/kit.exe': readFileSync(at('kit.exe')), 'BaiserKit-9.10.0/resources/app.asar': Buffer.from('new'), 'BaiserKit-9.10.0/locales/ja.pak': Buffer.from('new') }));

  // GitHub sends a download on to another address, so this server does that too.
  const asked = [], digest = `sha256:${createHash('sha256').update(zip).digest('hex')}`;
  let release, slow = false, lag = 0;
  const web = http.createServer((q, r) => {
    asked.push(`${q.headers.host.split(':')[0]}${q.url} ${q.headers['user-agent']}`);
    if (q.url === '/latest') setTimeout(() => r.writeHead(release.code ?? 200).end(JSON.stringify(release)), lag);
    else if (q.url === '/zip') r.writeHead(302, { location: '/real' }).end();
    else if (q.url === '/away') r.writeHead(302, { location: `http://localhost:${web.address().port}/real` }).end();
    else if (slow) { r.writeHead(200); r.write(zip.subarray(0, 1000)); } else r.writeHead(200).end(zip);
  });
  await new Promise((ok) => { web.listen(0, ok); });
  const host = `http://127.0.0.1:${web.address().port}`, from = { api: `${host}/latest`, ok: /^http:\/\/127\.0\.0\.1:/ };
  const out = (o = {}) => { release = { tag_name: 'v9.10.0', body: '### Added\n\n- **Book:** new <img src=x onerror=alert(1)>', assets: [{ name: 'BaiserKit-9.10.0-windows-x64.zip', size: zip.length, digest, browser_download_url: `${host}/zip`, ...o }] }; };
  const make = (a, o = {}) => updater({ dir: a(), version: '9.9.1', from, quit() {}, ...o });
  const loaded = async (up) => { await up('load'); let s; await until(async () => { s = await up(); return !/loading|unpacking/.test(s.phase); }); return s; };

  const says = (a) => { try { return readFileSync(a('started.txt'), 'utf8'); } catch { return ''; } }, started = (a) => until(() => says(a)); // the file is there a moment before its text

  try {
    const a = install('kit'), up = make(a);
    is('nothing is asked before the first question', (await up()).phase === 'idle' && !asked.length, asked);
    out(); release.tag_name = 'v9.9.1';
    let s = await up('check'); is('the newest version', s.phase === 'idle' && /newest/.test(s.said), s);
    release.tag_name = 'v9.8.30'; s = await up('check'); is('an older one is not offered', s.phase === 'idle', s);
    release.code = 403; s = await up('check'); is('too many requests', s.bad && /an hour/.test(s.said), s);
    out({ digest: null }); s = await up('check'); is('a release without a checksum', s.phase === 'idle' && /by hand/.test(s.said), s);
    out({ digest: digest.replace(/.$/, (x) => (x === '0' ? '1' : '0')) }); s = await up('check'); is('a newer one', s.phase === 'found' && s.to === '9.10.0' && s.size === zip.length && !s.said, s);
    is('nothing is downloaded unasked', !asked.some((x) => /zip|real/.test(x)) && !existsSync(a('.baiserkit-update')), asked);
    s = await loaded(up); await wait(100); is('a wrong checksum', s.phase === 'found' && /damaged/.test(s.said) && !existsSync(a('.baiserkit-update')), s);
    out({ size: zip.length - 1 }); await up('check'); s = await loaded(up); is('more than was promised', /damaged/.test(s.said), s);
    out({ browser_download_url: `${host}/away` }); await up('check'); s = await loaded(up); is('sent to a foreign address', s.phase === 'found' && s.bad && !asked.some((x) => x.startsWith('localhost')), [s, asked]);
    slow = true; out(); await up('check'); await up('load'); await until(async () => (await up()).got === 1000); await up('stop'); await until(async () => (await up()).phase === 'found');
    s = await up(); await wait(100); is('stopped', s.phase === 'found' && !s.said && !existsSync(a('.baiserkit-update')), s); slow = false;
    lag = 300; const late = up('check'); await wait(50); s = await loaded(up); await late; lag = 0;
    is('downloaded and unpacked, while a check was still running', s.phase === 'ready' && (await up()).phase === 'ready' && readdirSync(a('.baiserkit-update')).join() === 'kit.exe,new,ready' && readFileSync(a('BaiserKit.exe')).equals(old), s);
    is('who asks', asked.every((x) => x.endsWith(' BaiserKit')), asked);

    // The window closes, and the new version is there. A program that ends when it hears so stands in for the window.
    const running = () => { const p = spawn(process.execPath, ['-e', 'process.stdin.resume()'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['pipe', 'ignore', 'ignore'] }); left.push(p); return p; };
    const p = running(), later = make(a, { pid: p.pid, quit: () => setTimeout(() => p.kill(), 300) });
    s = await later(); is('still ready after a new start', s.phase === 'ready' && s.to === '9.10.0' && !s.said, s);
    await Promise.all([later('install'), later('install')]); await started(a); await wait(500);
    is('the new version is in place and started, once after a double click', readFileSync(a('started.txt'), 'utf8') === 'new' && readFileSync(a('resources', 'app.asar'), 'utf8') === 'new' && existsSync(a('locales', 'ja.pak')), readdirSync(a()));
    is('own files stay', readFileSync(a('holiday.jpg'), 'utf8') + readFileSync(a('resources', 'mine.txt'), 'utf8') === 'minemine', readdirSync(a()));
    const next = make(a, { version: '9.10.0' }); s = await next(); await until(() => !existsSync(a('.baiserkit-update')));
    is('it says so once and tidies up', s.updated && !(await next()).updated && !existsSync(a('.baiserkit-update')), s);

    // The same, but another program holds a file that is moved after some others.
    const b = install('held'), q = running(), up2 = make(b, { pid: q.pid, quit: () => q.kill() }), holds = spawn(b('BaiserKit.exe'), [b('resources', 'app.asar')], { windowsHide: true }); left.push(holds);
    await new Promise((ok) => { holds.stdout.once('data', ok); });
    await up2('check'); await loaded(up2); await up2('install'); await started(b);
    is('a file in use: all is as before', says(b) === 'old' && readFileSync(b('BaiserKit.exe')).equals(old) && existsSync(b('kit.exe')) && !existsSync(b('locales', 'ja.pak')), [says(b), readFileSync(b('BaiserKit.exe')).equals(old), readdirSync(b())]);
    s = await make(b)(); is('and the next start says why', s.phase === 'ready' && s.bad && /still have version 9\.9\.1/.test(s.said) && /app\.asar/.test(s.said), s);

    // Windows won't start the new version, and later it is gone.
    const e = install('blocked'), r = running(), up3 = make(e, { pid: r.pid, quit: () => r.kill() });
    await up3('check'); await loaded(up3); writeFileSync(e('.baiserkit-update', 'new', 'BaiserKit.exe'), 'not a program'); await up3('install'); await started(e);
    s = await make(e)(); is('a new version that does not start: the old one comes back', readFileSync(e('started.txt'), 'utf8') === 'old' && readFileSync(e('resources', 'app.asar'), 'utf8') === 'old' && s.phase === 'ready' && s.bad && /still have version 9\.9\.1/.test(s.said), s);
    rmSync(e('.baiserkit-update', 'new', 'BaiserKit.exe')); s = await make(e)(); is('a new version that is gone is not offered', s.phase === 'idle' && !s.updated && !s.said, s);

    // The home page, with this updater in place of the one that only the packed app has.
    const run = (code) => win.webContents.executeJavaScript(code, true), c = install('page'), page = make(c), text = (id) => run(`document.getElementById('${id}').innerText`), click = (label) => run(`[...document.querySelectorAll('#news button, #updates button')].find((b) => b.textContent.startsWith('${label}')).click()`);
    ipcMain.removeHandler('update'); ipcMain.handle('update', (_e, what) => page(what)); asked.length = 0;
    await run("location.hash = '#/all'; 0"); await wait(200); await run("location.hash = '#/'; 0"); await until(async () => /9\.9\.1/.test(await text('updates')));
    is('the home page asks nobody by itself', !asked.length && await text('news') === '' && await text('network') === 'Off', asked);
    await click('Check now'); await until(async () => /IS OUT/i.test(await text('news')));
    is('it shows what is new, without what a page could do', /Book: new/.test(await text('news')) && !await run("!!document.querySelector('#news [onerror]')"), await run("document.getElementById('news').innerHTML"));
    await click('Not now'); await until(async () => !await text('news')); is('not now', !await text('news'), await text('news'));
    await run("document.querySelector('#updates input').click()"); await until(async () => await text('network') !== 'Off'); is('switched on', /updates only/i.test(await text('network')) && asked.length === 2, [await text('network'), asked]);
    await click('Check now'); await until(() => run("!!document.querySelector('#news .main')")); await click('Download'); await until(async () => /IS READY/i.test(await text('news')));
    is('ready to restart', /Restart and update/i.test(await text('news')), await text('news'));
    const done = make(install('done'), { version: '9.10.0' }); mkdirSync(at('done', '.baiserkit-update', 'old'), { recursive: true }); ipcMain.removeHandler('update'); ipcMain.handle('update', (_e, what) => done(what));
    await run("location.hash = '#/all'; 0"); await wait(200); await run("location.hash = '#/'; 0"); await until(async () => /now version/.test(await text('toast')), 5); is('the page says that it worked', /now version 9\.10\.0/.test(await text('toast')), await text('toast'));
    await run("localStorage.removeItem('updates'); localStorage.removeItem('later')");
  } catch (e) { is('the test itself', false, String(e.stack)); }
  left.forEach((p) => p.kill()); web.close(); web.closeAllConnections();
  await wait(300); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  return checks;
};
