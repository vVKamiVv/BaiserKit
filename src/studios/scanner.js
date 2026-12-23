// Reads QR codes from pictures or the camera.
import { btn, canvas, g2d, h, loadImage, scaled, textBar, umd } from '../lib.js';
import { accepts, dropZone } from '../form.js';
import { IMG } from '../registry.js';

export async function readQr(c) {
  const jsQR = await umd('/lib/jsqr/dist/jsQR.js', 'jsQR');
  // Small codes read better enlarged and big photos read better reduced, so try a few sizes.
  for (const w of [Math.min(c.width, 1000), Math.min(c.width, 2400), Math.min(c.width * 2, 2000), 500]) {
    const s = scaled(c, w, Math.max(1, (c.height * w) / c.width));
    const r = jsQR(g2d(s).getImageData(0, 0, s.width, s.height).data, s.width, s.height);
    if (r) return r.data;
  }
  return null;
}
function kind(s) {
  if (/^https?:/i.test(s)) return 'Web address. Check it before you open it.';
  if (/^WIFI:/i.test(s)) return 'Wi-Fi login';
  if (/^BEGIN:VCARD/i.test(s)) return 'Contact card';
  if (/^(mailto|tel|sms|geo):/i.test(s)) return 'Mail, phone or place';
  return 'Text';
}

export function scanner(root, { files = [] } = {}) {
  let stream = null, timer = 0, gone = false;
  const out = h('div', { class: 'studio', role: 'status' });
  const video = h('video', { muted: true, playsInline: true, hidden: true, style: { width: '100%', background: '#000' } });
  const found = (s) => out.replaceChildren(h('div', { class: 'note' }, kind(s)), h('pre', { class: 'text-out big' }, s), textBar(s, 'code.txt'));
  const err = (m) => out.replaceChildren(h('div', { class: 'error' }, m));
  const read = async (list) => {
    const f = list.find((x) => accepts(IMG, x));
    if (!f) return;
    try { const s = await readQr(await loadImage(f)); if (s === null) err('No QR code was found in this picture. Try a sharper one, or crop closer to the code.'); else found(s); } catch (e) { err(e.message); }
  };
  const stop = () => { clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); stream = null; video.hidden = true; cam.textContent = 'Use the camera'; };
  const look = async () => {
    if (!stream) return;
    if (video.videoWidth) {
      const c = canvas(video.videoWidth, video.videoHeight);
      g2d(c).drawImage(video, 0, 0);
      const s = await readQr(c);
      if (s !== null && stream) { found(s); stop(); return; }
    }
    timer = setTimeout(look, 200);
  };
  const cam = btn('Use the camera', async () => {
    if (stream) { stop(); return; }
    cam.disabled = true; // a second click would open the camera twice
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); if (gone) { stop(); return; }
      video.srcObject = stream; video.hidden = false; await video.play(); cam.textContent = 'Stop the camera'; look();
    } catch { stop(); err('No camera could be used. Check that one is connected and that Windows allows desktop apps to use it.'); } finally { cam.disabled = false; }
  });
  const paste = (e) => { if (e.clipboardData.files.length) read([...e.clipboardData.files]); };
  addEventListener('paste', paste);
  root.append(h('div', { class: 'tool' }, h('div', { class: 'panel studio' }, dropZone({ label: 'Drop a picture of a QR code', accept: IMG, onfiles: read }), cam, video), h('section', { class: 'panel out', 'aria-label': 'Result' }, h('span', { class: 'kicker' }, 'RESULT'), out)));
  out.append(h('div', { class: 'empty' }, 'Add a picture or use the camera.'));
  if (files.length) read(files);
  return () => { gone = true; stop(); removeEventListener('paste', paste); };
}
