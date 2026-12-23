// npm test: opens every tool in the real app with sample files, then checks answers that must be exact.
// To look at a few tools only: CAT=images,pdf or ID=pdf-merge. V=1 prints every result.
const dgram = require('node:dgram');
const { readFileSync } = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { app } = require('electron');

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
  await win.webContents.executeJavaScript(`(async () => { ${tries}; const f = document.createElement('iframe'); f.src = 'app://play/'; document.body.append(f); window.playFrame = f; await new Promise((ok) => { f.onload = ok; }); })()`);
  for (const f of win.webContents.mainFrame.frames) if (f.url.startsWith('app://play')) await f.executeJavaScript(`${tries}; 0`);
  await wait(2500); await win.webContents.executeJavaScript('window.playFrame.remove()');
  web.close(); web.closeAllConnections(); udp.close();
  return { name: 'Nothing leaves this PC', ok: heard >= 2 && !hits, got: heard < 2 ? 'the listeners do not work' : `${hits} connections arrived` };
}

module.exports = async (win) => {
  const bad = [], noise = [];
  const report = (name, why) => { bad.push(name); console.log(`FAIL ${name}: ${why}`); };
  const run = (code) => win.webContents.executeJavaScript(code, true);
  win.webContents.on('console-message', (e) => { if ((e.level === 'error' || e.level === 'warning') && !/willReadFrequently/.test(e.message)) noise.push(`${e.message} (${e.sourceId}:${e.lineNumber})`); });
  win.webContents.on('render-process-gone', (_e, d) => { console.log(`FAIL The window crashed: ${d.reason}`); app.exit(1); });
  try {
    await new Promise((ok) => { win.webContents.once('did-finish-load', ok); });
    await new Promise((ok) => { setTimeout(ok, 500); });
    const all = await run(readFileSync(path.join(__dirname, 'page.js'), 'utf8'));
    noise.splice(0).forEach((n) => report('start', n));

    const only = (k) => process.env[k]?.split(',');
    const some = only('CAT') || only('ID');
    const want = readFileSync(path.join(__dirname, 'parity.txt'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
    const have = new Set(all.map((t) => t.id));
    if (!some) {
      if (new Set(want).size !== want.length) report('parity.txt', 'an id is listed twice');
      want.filter((id) => !have.has(id)).forEach((id) => report(id, 'is missing'));
      all.filter((t) => !want.includes(t.id)).forEach((t) => report(t.id, 'is not in parity.txt'));
    }
    const list = all.filter((t) => (only('ID') ? only('ID').includes(t.id) : only('CAT') ? only('CAT').includes(t.cat) : true));
    for (const { id } of list) {
      const t0 = Date.now(), r = await run(`T.open(${JSON.stringify(id)})`).catch((e) => ({ text: '', error: `the test itself failed: ${e.message}` }));
      const odd = r.error || (r.busy && 'did not finish') || (!r.text && !r.files && 'shows nothing') || (/\bundefined\b|\bNaN\b|\[object |Infinity/.test(r.text) && `shows "${r.text.slice(0, 200)}"`);
      if (odd) report(id, odd);
      noise.splice(0).forEach((n) => report(id, n));
      if (process.env.V) console.log(`${id} [${Date.now() - t0} ms${r.files ? `, ${r.files} files` : ''}${r.skipped ? ', no sample' : ''}] ${r.text.slice(0, +process.env.LEN || 160).replace(/\n+/g, ' ⏎ ')}`);
    }
    const exact = path.join(__dirname, 'exact.js');
    if (!some || process.env.EXACT) {
      const checks = await run(readFileSync(exact, 'utf8'));
      checks.push(await quiet(win));
      checks.filter((c) => !c.ok).forEach((c) => report(c.name, c.got));
      console.log(`${checks.length} exact checks`);
    }
    console.log(`${list.length} tools opened, ${bad.length} problems`);
  } catch (e) { report('test', e.stack ?? e); }
  app.exit(bad.length ? 1 : 0);
};
