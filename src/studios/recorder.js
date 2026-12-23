// Screen, webcam and voice recorders, and the webcam photo page.
import { btn, clock, encode, file, h, range, save, size, toast, useBtn, wav, decodeAudio, canvas, UserError } from '../lib.js';

const stamp = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19).replace(/[T:]/g, '-'); };
export const why = (e) => (e.name === 'NotAllowedError' ? 'Windows did not allow it. Look in Settings > Privacy & security > Camera or Microphone.' : e.name === 'NotFoundError' ? 'No camera or microphone was found.' : e.name === 'NotReadableError' ? 'Another program is using the camera or microphone.' : e.message);
async function devices(kind) { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === kind && d.deviceId); }
const choose = (label, list, none) => h('select', { 'aria-label': label }, none && h('option', { value: '' }, none), list.map((d, i) => h('option', { value: d.deviceId }, d.label || `${label} ${i + 1}`)));

// A live level bar for a stream with sound.
function meter(stream) {
  const bar = h('progress', { max: 1, value: 0, 'aria-label': 'Sound level' });
  if (!stream.getAudioTracks().length) return { bar, stop() {} };
  const ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Float32Array(1024);
  an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
  const t = setInterval(() => { an.getFloatTimeDomainData(buf); bar.value = Math.min(1, buf.reduce((m, x) => Math.max(m, Math.abs(x)), 0) * 1.4); }, 60);
  return { bar, stop() { clearInterval(t); ctx.close(); } };
}

function recorder({ kind, setup, finish }) {
  return (root) => {
    const box = h('div', { class: 'studio' }), view = h('div', { class: 'canvas-wrap' }), face = h('div', { class: 'clock-face', style: { fontSize: '2.6rem' } }, '00:00'), done = h('div', { class: 'files' }), err = h('div', { class: 'error', hidden: true, role: 'alert' }), bar = h('div', { class: 'bar' });
    let stream, rec, chunks = [], began = 0, passed = 0, timer, lv, closers = [], gone = false, opening = false;
    const urls = [];
    const fail = (e) => { if (!(e instanceof UserError) && !e.name?.startsWith('Not')) console.error(e); err.textContent = why(e); err.hidden = false; };
    const shut = () => { clearInterval(timer); lv?.stop(); stream?.getTracks().forEach((t) => t.stop()); closers.forEach((f) => f()); closers = []; stream = rec = lv = null; };
    const total = () => passed + (rec?.state === 'recording' ? performance.now() - began : 0);
    const idle = () => { view.replaceChildren(h('div', { class: 'muted', style: { padding: '2rem' } }, 'Not recording')); face.textContent = '00:00'; face.classList.remove('ring'); bar.replaceChildren(...opts.controls, btn('Start', start, { class: 'btn main' })); };
    async function start() {
      if (opening) return; // a second click would open the camera twice
      err.hidden = true; opening = true;
      try {
        stream = await opts.open(closers);
        if (!stream) return;
        if (gone) { shut(); return; }
        const type = kind === 'voice' ? 'audio/webm;codecs=opus' : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'].find((t) => MediaRecorder.isTypeSupported(t));
        chunks = []; passed = 0;
        rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 160_000 });
        rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        rec.onstop = async () => { const len = passed / 1000, list = chunks; shut(); if (gone) return; idle(); if (list.length) await add(new Blob(list, { type: type.split(';')[0] }), len); };
        // Windows' own "Stop sharing" button ends the track.
        stream.getVideoTracks()[0]?.addEventListener('ended', stop);
        lv = meter(stream);
        if (kind === 'voice') view.replaceChildren(h('div', { style: { width: '80%', padding: '2rem 0' } }, lv.bar));
        else view.replaceChildren(h('video', { srcObject: stream, muted: true, autoplay: true, style: { maxWidth: '100%', maxHeight: '58vh', transform: opts.mirror?.() ? 'scaleX(-1)' : '' } }));
        rec.start(1000); began = performance.now();
        face.classList.add('ring');
        timer = setInterval(() => { face.textContent = clock(Math.floor(total() / 1000)); }, 200);
        const pause = btn('Pause', () => { if (rec.state === 'recording') { passed = total(); rec.pause(); pause.textContent = 'Go on'; } else { rec.resume(); began = performance.now(); pause.textContent = 'Pause'; } });
        bar.replaceChildren(btn('Stop', stop, { class: 'btn main' }), pause);
      } catch (e) { shut(); idle(); fail(e); } finally { opening = false; }
    }
    function stop() { if (!rec || rec.state === 'inactive') return; passed = total(); rec.stop(); }
    async function add(blob, len) {
      try {
        const f = await finish(blob, `${kind}-${stamp()}`), url = URL.createObjectURL(f);
        urls.push(url);
        done.prepend(h('div', { class: 'file' }, h('div', { class: 'view' }, h(f.type.startsWith('audio') ? 'audio' : 'video', { src: url, controls: true })), h('div', { class: 'meta' }, h('div', {}, f.name, h('small', {}, `${clock(Math.round(len))} · ${size(f.size)}`)), useBtn(() => [f]), btn('Save', () => save(f), { class: 'btn main small' }))));
      } catch (e) { fail(e); }
    }
    let opts;
    root.append(box);
    setup(fail).then((o) => { opts = o; box.append(err, view, h('div', { class: 'bar' }, face, bar), h('small', { class: 'muted' }, 'Recordings stay in this window until you save them.'), done); idle(); });
    return () => { gone = true; if (rec && rec.state !== 'inactive') rec.stop(); shut(); urls.forEach((u) => URL.revokeObjectURL(u)); };
  };
}
// MediaRecorder leaves out the length, so players can't seek. Writing the file again adds it, without encoding anew.
async function seekable(blob, name) {
  try {
    const M = await import('mediabunny'), out = new M.Output({ format: new M.WebMOutputFormat(), target: new M.BufferTarget() });
    const c = await M.Conversion.init({ input: new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(blob) }), output: out });
    await c.execute();
    return file(out.target.buffer, `${name}.webm`);
  } catch (e) { console.info('Saved as recorded:', e.message); return file(blob, `${name}.webm`, blob.type); }
}
export async function pickSource(title = 'What do you want to record?') {
  const list = await window.desk.screens();
  return new Promise((ok) => {
    const d = h('dialog', { class: 'search', style: { padding: '1rem', width: 'min(860px, 92vw)' }, 'aria-label': title }, h('h2', {}, title),
      h('div', { class: 'files', style: { margin: '1rem 0', maxHeight: '60vh', overflow: 'auto' } }, list.map((s) => h('button', { type: 'button', class: 'file', style: { cursor: 'pointer', padding: 0, color: 'inherit' }, onclick: () => { d.returnValue = s.id; d.close(s.id); } }, h('span', { class: 'view' }, h('img', { src: s.thumb, alt: '' })), h('span', { class: 'meta' }, s.name)))), btn('Cancel', () => d.close('')));
    d.onclose = () => { d.remove(); ok(d.returnValue); };
    document.body.append(d); d.showModal();
  });
}
const audioOf = (id) => ({ deviceId: id ? { exact: id } : undefined });
export const screenRecorder = recorder({ kind: 'screen', finish: seekable, setup: async () => {
  const mic = choose('Microphone', await devices('audioinput').catch(() => []), 'No microphone'), sound = h('input', { type: 'checkbox', checked: true }), fps = h('select', { 'aria-label': 'Frames per second' }, [30, 60, 15].map((n) => h('option', { value: n }, `${n} fps`)));
  return { controls: [mic, h('label', { class: 'check' }, sound, 'Sound of the PC'), fps], async open(closers) {
    const id = await pickSource();
    if (!id) return null;
    await window.desk.pickScreen(id);
    const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: +fps.value }, audio: sound.checked });
    if (!mic.value) return s;
    let m;
    try { m = await navigator.mediaDevices.getUserMedia({ audio: audioOf(mic.value) }); } catch (e) { s.getTracks().forEach((t) => t.stop()); throw e; }
    const ctx = new AudioContext(), out = ctx.createMediaStreamDestination();
    [s, m].forEach((x) => { if (x.getAudioTracks().length) ctx.createMediaStreamSource(x).connect(out); });
    closers.push(() => { m.getTracks().forEach((t) => t.stop()); s.getTracks().forEach((t) => t.stop()); ctx.close(); });
    return new MediaStream([...s.getVideoTracks(), ...out.stream.getAudioTracks()]);
  } };
} });
export const webcamRecorder = recorder({ kind: 'webcam', finish: seekable, setup: async () => {
  const cam = choose('Camera', await devices('videoinput').catch(() => [])), mic = choose('Microphone', await devices('audioinput').catch(() => []), 'No microphone'), res = h('select', { 'aria-label': 'Picture size' }, ['1280x720', '1920x1080', '640x480'].map((x) => h('option', { value: x }, x.replace('x', ' × ')))), mirror = h('input', { type: 'checkbox', checked: true });
  if (mic.options.length > 1) mic.selectedIndex = 1;
  return { controls: [cam, mic, res, h('label', { class: 'check' }, mirror, 'Mirror the preview')], mirror: () => mirror.checked, open() { const [w, ht] = res.value.split('x'); return navigator.mediaDevices.getUserMedia({ video: { deviceId: cam.value ? { exact: cam.value } : undefined, width: +w, height: +ht }, audio: mic.value ? audioOf(mic.value) : false }); } };
} });
export const voiceRecorder = recorder({ kind: 'voice', finish: async (blob, name) => (document.getElementById('as-wav')?.checked ? wav(await decodeAudio(file(blob, `${name}.webm`, 'audio/webm')), `${name}.wav`) : file(blob, `${name}.webm`, 'audio/webm')), setup: async () => {
  const mic = choose('Microphone', await devices('audioinput').catch(() => [])), clean = h('input', { type: 'checkbox', checked: true }), asWav = h('input', { type: 'checkbox', id: 'as-wav', checked: true });
  return { controls: [mic, h('label', { class: 'check' }, clean, 'Reduce noise'), h('label', { class: 'check' }, asWav, 'Save as WAV')], open: () => navigator.mediaDevices.getUserMedia({ audio: { ...audioOf(mic.value), noiseSuppression: clean.checked, echoCancellation: clean.checked, autoGainControl: clean.checked } }) };
} });

export function webcamPhoto(root) {
  const video = h('video', { muted: true, autoplay: true, playsInline: true, style: { maxWidth: '100%', maxHeight: '60vh' } }), err = h('div', { class: 'error', hidden: true, role: 'alert' }), done = h('div', { class: 'files' }), mirror = h('input', { type: 'checkbox', checked: true }), wait = h('select', { 'aria-label': 'Countdown' }, [0, 3, 5, 10].map((n) => h('option', { value: n }, n ? `After ${n} s` : 'At once'))), count = h('div', { class: 'clock-face ring', style: { position: 'absolute' }, 'aria-live': 'assertive' });
  let stream, gone = false, last = 0; const urls = [];
  const flipView = () => { video.style.transform = mirror.checked ? 'scaleX(-1)' : ''; };
  mirror.onchange = flipView; flipView();
  const cam = h('select', { 'aria-label': 'Camera', hidden: true, onchange: () => start() });
  async function start() {
    const mine = ++last; stream?.getTracks().forEach((t) => t.stop());
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: cam.value ? { exact: cam.value } : undefined, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (gone || mine !== last) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; video.srcObject = stream; err.hidden = true;
      const list = await devices('videoinput');
      if (list.length > 1 && !cam.options.length) { cam.append(...list.map((d) => h('option', { value: d.deviceId }, d.label))); cam.hidden = false; }
    } catch (e) { if (mine === last) { err.textContent = why(e); err.hidden = false; } }
  }
  async function shoot() {
    if (!video.videoWidth) { toast('The camera is off'); return; }
    for (const n of range(+wait.value, (i) => +wait.value - i)) { count.textContent = n; await new Promise((ok) => setTimeout(ok, 1000)); if (gone) return; }
    count.textContent = '';
    const c = canvas(video.videoWidth, video.videoHeight), g = c.getContext('2d');
    if (mirror.checked) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(video, 0, 0);
    const f = await encode(c, 'png', 100, `photo-${stamp()}`), url = URL.createObjectURL(f);
    urls.push(url);
    done.prepend(h('div', { class: 'file' }, h('div', { class: 'view' }, h('img', { src: url, alt: f.name })), h('div', { class: 'meta' }, h('div', {}, `${c.width} × ${c.height}`, h('small', {}, size(f.size))), useBtn(() => [f]), btn('Save', () => save(f), { class: 'btn main small' }))));
  }
  root.append(h('div', { class: 'studio' }, err, h('div', { class: 'canvas-wrap' }, video, count), h('div', { class: 'bar' }, btn('Turn the camera on', start), btn('Take a photo', shoot, { class: 'btn main' }), wait, cam, h('label', { class: 'check' }, mirror, 'Mirror')), h('small', { class: 'muted' }, 'Photos stay in this window until you save them.'), done));
  return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); urls.forEach((u) => URL.revokeObjectURL(u)); };
}
