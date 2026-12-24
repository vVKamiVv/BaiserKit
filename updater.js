// Updates: the only part of BaiserKit that goes online. It asks GitHub for the newest release, and only when the home page says so.
// It uses Node's own fetch, so the two locks in main.js stay shut for every page, and nothing that a page hands in gets into a request.
const { execFile, spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { existsSync, promises: { copyFile, mkdir, open, readFile, rm, statfs, writeFile } } = require('original-fs'); // Electron's own fs takes app.asar for a folder
const path = require('node:path');
const tls = require('node:tls');
const { promisify } = require('node:util');

const GITHUB = { api: 'https://api.github.com/repos/vVKamiVv/BaiserKit/releases/latest', ok: /^https:\/\/((api\.)?github\.com|[\w-]+\.githubusercontent\.com)\// };
const BY_HAND = 'You can download the new version by hand from github.com/vVKamiVv/BaiserKit/releases.';
const TAR = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
const GONE = { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }; // the program that put the new version in place may need a moment to end

delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; // set for another program, it would let anybody pass for GitHub here

class Say extends Error {} // a message for the person in front of the app
const newer = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; };

// dir: the folder of BaiserKit.exe. The rest is for the test. Gives a function that takes one of the words below and answers with the state.
module.exports = ({ dir, version, quit, from = GITHUB, pid = process.pid }) => {
  const home = path.join(dir, '.baiserkit-update'), at = (...p) => path.join(home, ...p);
  let s = { version, phase: 'idle' }, found, stop, cleaned, leaving;
  const busy = () => s.phase === 'loading' || s.phase === 'unpacking';

  // What the last time left behind: a new version that waits, or the old one and other rubbish.
  const first = (async () => {
    const to = await readFile(at('ready'), 'utf8').catch(() => '');
    if (newer(to, version) && existsSync(at('new', 'BaiserKit.exe'))) { // a virus scanner may have taken it away
      const why = await readFile(at('failed'), 'utf8').catch(() => '');
      s = { version, phase: 'ready', to, bad: !!why, said: why && `The update couldn't be installed, so you still have version ${version}. Another program may be using the files of BaiserKit. Close it and try again.\n${why}` };
    } else { s.updated = !to && existsSync(at('old')); cleaned = rm(home, GONE).catch(() => {}); }
  })();

  async function ask(url, signal, hops = 5) {
    if (!hops || !from.ok.test(url)) throw new Error('This address is not one of GitHub');
    const r = await fetch(url, { redirect: 'manual', signal, headers: { 'user-agent': 'BaiserKit' } }), next = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!next) return r;
    await r.body?.cancel();
    return ask(new URL(next, url).href, signal, hops - 1);
  }

  async function check() {
    if (busy()) return;
    let r, news;
    // Some virus scanners and company networks stand in between with a certificate that only Windows knows.
    try { tls.setDefaultCACertificates([...tls.getCACertificates('default'), ...tls.getCACertificates('system')]); r = await ask(from.api, AbortSignal.timeout(20000)); news = await r.json(); } catch { r = null; }
    if (busy()) return; // somebody clicked "Download" in the meantime
    if (!r) throw new Say("BaiserKit can't reach GitHub. Check your internet connection and try again.");
    if (!r.ok) throw new Say(r.status === 403 || r.status === 429 ? 'GitHub has had too many requests from your internet connection. Try again in an hour.' : `GitHub can't answer right now (error ${r.status}). Try again later.`);
    const to = /^v(\d+\.\d+\.\d+)$/.exec(news?.tag_name)?.[1];
    if (s.phase === 'ready' && !(to && newer(to, s.to))) return;
    if (!to || !newer(to, version)) { s = { version, phase: 'idle', said: 'You have the newest version.' }; return; }
    const zip = Array.isArray(news.assets) && news.assets.find((a) => a?.name === `BaiserKit-${to}-windows-x64.zip`), sum = /^sha256:([0-9a-f]{64})$/.exec(zip?.digest)?.[1];
    if (!sum || !(zip.size > 0)) throw new Say(`Version ${to} is out, but BaiserKit can't install it by itself. ${BY_HAND}`);
    found = { url: String(zip.browser_download_url), sum };
    s = { version, phase: 'found', to, size: zip.size, notes: String(news.body ?? '').slice(0, 20000) };
  }

  async function load() {
    const { signal } = (stop = new AbortController()), { size, to } = s;
    s = { ...s, phase: 'loading', got: 0, said: '', bad: false };
    try {
      await cleaned;
      await rm(home, GONE);
      try { await mkdir(at('new'), { recursive: true }); } catch { throw new Say(`BaiserKit can't write to its own folder, ${dir}. ${BY_HAND}`); }
      const disk = await statfs(home), need = size * 4; // the ZIP, and what is in it
      if (disk.bavail * disk.bsize < need) throw new Say(`The update needs about ${Math.ceil(need / 1e6)} MB of free space on the drive with BaiserKit.`);
      const r = await ask(found.url, signal);
      if (!r.ok) throw new Say(`GitHub can't send the file right now (error ${r.status}). Try again later.`);
      const f = await open(at('new.zip'), 'w'), sum = createHash('sha256');
      try { for await (const part of r.body) { s.got += part.length; if (s.got > size) break; sum.update(part); await f.writeFile(part); } } finally { await f.close(); }
      if (s.got !== size || sum.digest('hex') !== found.sum) throw new Say('The download was damaged, so BaiserKit deleted it. Try again.');
      s = { ...s, phase: 'unpacking' };
      // Names without a folder, because tar can't read every letter in a path.
      await promisify(execFile)(TAR, ['-x', '-f', 'new.zip', '-C', 'new', '--strip-components', '1'], { cwd: home, windowsHide: true, signal });
      if (!existsSync(at('new', 'BaiserKit.exe'))) throw new Say(`The download has no BaiserKit in it. ${BY_HAND}`);
      await copyFile(path.join(dir, 'kit.exe'), at('kit.exe'));
      await rm(at('new.zip'), GONE);
      signal.throwIfAborted();
      await writeFile(at('ready'), to); // last, so that half an update never counts
      s = { ...s, phase: 'ready' };
    } catch (e) {
      const said = signal.aborted ? '' : e instanceof Say ? e.message : e.code ? `The update couldn't be saved (${e.code}). ${BY_HAND}` : 'The connection to GitHub was lost. Try again.';
      cleaned = rm(home, GONE).catch(() => {});
      s = { ...s, phase: 'found', said, bad: !!said };
    }
  }

  // kit.exe waits until BaiserKit has ended, puts the new files in place and starts it again.
  async function install() {
    if (leaving) return; // a double click
    leaving = true;
    try {
      await rm(at('failed'), { force: true });
      const p = spawn(at('kit.exe'), ['--swap', String(pid)], { cwd: home, detached: true, stdio: 'ignore', windowsHide: true });
      await once(p, 'spawn');
      p.unref(); quit();
    } catch (e) { leaving = false; throw e; }
  }

  const acts = new Map([['check', check], ['load', () => { if (s.phase === 'found') load(); }], ['stop', () => stop?.abort()], ['install', () => s.phase === 'ready' && install()]]);
  return async (what) => {
    await first;
    try { await acts.get(what)?.(); } catch (e) { s = { ...s, bad: true, said: e instanceof Say ? e.message : `The update couldn't be started (${e.code ?? e.message}). ${BY_HAND}` }; }
    const now = s;
    if (s.updated) s = { ...s, updated: false }; // said once
    return now;
  };
};
