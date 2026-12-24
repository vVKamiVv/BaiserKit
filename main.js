const { app, BrowserWindow, desktopCapturer, ipcMain, Menu, net, protocol, session } = require('electron');
const { execFile } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { readFile, rename, stat, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { promisify } = require('node:util');
const { brotliDecompress } = require('node:zlib');
const { expand, hand } = require('./disk.js');
const updater = require('./updater.js');

const SMOKE = !app.isPackaged && process.argv.includes('--smoke');
// Everything after "--" is a command for cli.js. Chromium itself reads no switches there.
const CLI = !SMOKE && process.argv.includes('--') ? process.argv.slice(process.argv.indexOf('--') + 1) : null;
const SRC = path.join(__dirname, 'src');
const LIB = path.join(__dirname, 'node_modules');
// The test must not touch the user's favourites and drafts.
if (SMOKE) app.setPath('userData', path.join(app.getPath('temp'), `baiserkit-test-${process.env.PART?.replace(/\W/g, '-') ?? 'all'}`));
// Commands may run side by side, and next to an open window, so each has a folder of its own.
if (CLI) app.setPath('userData', path.join(app.getPath('temp'), `baiserkit-cli-${process.pid}`));
if (CLI) app.commandLine.appendSwitch('log-level', '3'); // Chromium's own remarks do not belong in the error output

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);
// Two locks on "no page goes online": no name resolves, and onBeforeRequest below refuses every non-app URL. Only updater.js goes online, without Chromium.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
// Without this a timer in a minimised window can ring up to a minute late.
app.commandLine.appendSwitch('disable-features', 'IntensiveWakeUpThrottling');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (SMOKE) app.commandLine.appendSwitch('use-fake-device-for-media-stream'); // tests must not switch on the real camera

const importMap = readFileSync(path.join(SRC, 'index.html'), 'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
const importHash = createHash('sha256').update(importMap.replace(/\r\n/g, '\n')).digest('base64');
const CSP = {
  kit: [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' 'sha256-${importHash}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob: data:",
    "font-src 'self' blob: data:",
    "connect-src 'self' blob: data:",
    "worker-src 'self' blob:",
    'frame-src app://play',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; '),
  // Playgrounds run the user's own code here: a different origin with no access to the app.
  play: "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:",
  print: "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data: app://kit",
};

const printJobs = new Map();
const reply = (body, type, csp) => new Response(body, {
  headers: { 'content-type': type, 'content-security-policy': csp, 'x-content-type-options': 'nosniff' },
});

async function serve(req) {
  const url = new URL(req.url);
  if (url.host === 'print') {
    const html = printJobs.get(url.pathname.slice(1));
    return html === undefined ? new Response('Not found', { status: 404 }) : reply(html, 'text/html; charset=utf-8', CSP.print);
  }
  if (url.host === 'play') return reply(readFileSync(path.join(SRC, 'play.html')), 'text/html; charset=utf-8', CSP.play);
  if (url.host !== 'kit') return new Response('Not found', { status: 404 });

  const rel = decodeURIComponent(url.pathname);
  const [root, sub] = rel.startsWith('/lib/') ? [LIB, rel.slice(5)] : [SRC, rel === '/' ? 'index.html' : rel.slice(1)];
  const file = path.resolve(root, sub);
  if (!file.startsWith(root + path.sep)) return new Response('Forbidden', { status: 403 });
  try {
    const res = await net.fetch(pathToFileURL(file).href);
    const headers = new Headers(res.headers);
    if (/\.m?js$/.test(file)) headers.set('content-type', 'text/javascript; charset=utf-8');
    if (file.endsWith('.wasm')) headers.set('content-type', 'application/wasm');
    headers.set('content-security-policy', CSP.kit); // scripts too: a worker goes by the policy it came with
    headers.set('access-control-allow-origin', 'app://kit');
    return new Response(res.body, { status: res.status, headers });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

// The app is this one page. The libraries bring pages of their own, which must not get its rights.
const isKit = (url) => typeof url === 'string' && /^app:\/\/kit\/(#|$)/.test(url);
const ALLOWED = new Set(['media', 'display-capture', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen']);

function lockDown(ses) {
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(app|blob|data|devtools|file):/.test(d.url) }));
  ses.setPermissionRequestHandler((_wc, perm, cb, d) => cb(ALLOWED.has(perm) && isKit(d.requestingUrl)));
  ses.setPermissionCheckHandler((_wc, perm, origin) => ALLOWED.has(perm) && isKit(origin.replace(/\/?$/, '/')));
}

let win;
let captureSource = null;

const fromKit = (fn) => (e, ...args) => {
  if (!isKit(e.senderFrame?.url)) throw new Error('Refused');
  return fn(...args);
};

ipcMain.handle('pdf', fromKit(async (html, options = {}) => {
  const id = randomUUID();
  printJobs.set(id, html);
  const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    for (const x of ['will-navigate', 'will-frame-navigate']) page.webContents.on(x, (e) => e.preventDefault()); // a page can ask to be sent elsewhere
    await page.loadURL(`app://print/${id}`);
    return await page.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, ...options });
  } finally {
    page.destroy();
    printJobs.delete(id);
  }
}));
ipcMain.handle('screens', fromKit(async () => (await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 200 } }))
  .map((s) => ({ id: s.id, name: s.name, thumb: s.thumbnail.toDataURL() }))));
ipcMain.handle('pick-screen', fromKit((id) => { captureSource = id; }));
// Chromium has no Brotli unpacker for pages. WOFF2 fonts need one. The limit stops a small file from filling the memory.
ipcMain.handle('brotli', fromKit((bytes) => promisify(brotliDecompress)(bytes, { maxOutputLength: 128 * 1024 ** 2 })));
ipcMain.handle('titlebar', fromKit((color, symbolColor) => win.setTitleBarOverlay({ color, symbolColor, height: 44 })));

// Where the files of the last edit in the Video Editor are. The page never names a place itself: it gets back only what someone gave it before.
const KEPT = path.join(app.getPath('userData'), 'video-files.json');
ipcMain.handle('keep', fromKit(async (paths) => { await writeFile(`${KEPT}.new`, JSON.stringify(paths)); await rename(`${KEPT}.new`, KEPT); })); // never half a list
ipcMain.handle('kept', fromKit(async () => {
  const paths = await readFile(KEPT, 'utf8').then(JSON.parse).catch(() => null);
  const there = await Promise.all((Array.isArray(paths) ? paths : []).map((full, i) => stat(full).then((s) => s.isFile() && { full, rel: i }, () => null)));
  return hand(win.webContents, there.filter(Boolean)); // the numbers of those that are still there
}));

// "Open in BaiserKit" in the right-click menu of files and folders, for this user only. It names this BaiserKit.exe, so after the app has moved it counts as off.
const PLACES = ['*', 'Directory'].map((x) => `HKCU\\Software\\Classes\\${x}\\shell\\BaiserKit`), COMMAND = `"${process.execPath}" "%1"`;
const reg = (...args) => promisify(execFile)(path.join(process.env.SystemRoot, 'System32', 'reg.exe'), args, { windowsHide: true });
ipcMain.handle('menu', fromKit(async (on) => {
  if (!app.isPackaged) return null;
  for (const key of PLACES) {
    if (on === true) for (const x of [[key, '/ve', '/d', 'Open in BaiserKit'], [key, '/v', 'Icon', '/d', process.execPath], [`${key}\\command`, '/ve', '/d', COMMAND]]) await reg('add', ...x, '/f');
    if (on === false) await reg('delete', key, '/f').catch(() => {}); // it may be gone already
  }
  return reg('query', `${PLACES[0]}\\command`, '/f', COMMAND, '/d', '/e').then(() => true, () => false);
}));

// Only the packed app can replace itself. Made at the first question, because it tidies up: neither a second start of the app nor a command may take away what a window is downloading.
let updates;
ipcMain.handle('update', fromKit((what) => (app.isPackaged && !CLI ? (updates ??= updater({ dir: path.dirname(process.execPath), version: app.getVersion(), quit: () => app.quit() }))(what) : null)));

// Files that Windows starts the app with: from the right-click menu, or dropped on BaiserKit.exe.
const given = SMOKE || CLI ? [] : process.argv.slice(app.isPackaged ? 1 : 2).filter((a) => !a.startsWith('-') && existsSync(a)).map((a) => path.resolve(a));
let together = [], last = 0, soon;
function open(paths) {
  // Windows starts the app once for each marked file, so files that come close together belong together.
  if (Date.now() - last > 2000) together = [];
  together = [...new Set([...together, ...paths])]; last = Date.now();
  clearTimeout(soon);
  soon = setTimeout(async () => {
    await app.whenReady(); // with several files marked, the others may arrive before the window is there
    if (win.isDestroyed()) return;
    const wc = win.webContents;
    try {
      if (wc.isLoading()) await new Promise((ok) => { wc.once('did-finish-load', ok); });
      const names = await hand(wc, together.flatMap((p) => { try { return expand(p); } catch { return []; } })); // it may be gone or locked by now
      await wc.executeJavaScript(`dispatchEvent(new CustomEvent('opened', { detail: ${JSON.stringify(names)} }))`);
    } catch (e) { if (!win.isDestroyed()) console.error(e); }
  }, 300);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 820, minHeight: 560,
    show: !SMOKE && !CLI,
    backgroundColor: '#080a12',
    icon: path.join(SRC, 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#080a12', symbolColor: '#eef1f8', height: 44 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false,
      // Timers, recordings and long batch jobs go on while the window is minimised.
      backgroundThrottling: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!isKit(url)) e.preventDefault(); });
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
  win.loadURL('app://kit/');
}

if (!SMOKE && !CLI && !app.requestSingleInstanceLock({ given })) app.quit();
app.on('second-instance', (_e, _args, _dir, data) => { if (win?.isMinimized()) win.restore(); win?.focus(); if (data?.given?.length) open(data.given); });

app.whenReady().then(() => {
  protocol.handle('app', serve);
  lockDown(session.defaultSession);
  session.defaultSession.setDisplayMediaRequestHandler(async (_req, cb) => {
    const source = (await desktopCapturer.getSources({ types: ['screen', 'window'] })).find((s) => s.id === captureSource);
    captureSource = null;
    cb(source ? { video: source, audio: 'loopback' } : {});
  });
  Menu.setApplicationMenu(null);
  createWindow();
  if (given.length) open(given);
  if (SMOKE) require('./test/smoke.js')(win, open);
  if (CLI) require('./cli.js')(win, CLI);
});
app.on('window-all-closed', () => app.quit());
