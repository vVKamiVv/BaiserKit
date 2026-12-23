// Reads the words in a marked part of a window or a screen.
import { btn, canvas, h, textBar } from '../lib.js';
import { control } from '../form.js';
import { rects } from '../registry.js';
import { pickSource, why } from './recorder.js';

export function screenText(root) {
  const video = h('video', { muted: true, playsInline: true }), out = h('div', { class: 'studio', role: 'status' }), lang = h('select', { 'aria-label': 'Language', onchange: () => read() }, h('option', { value: 'en' }, 'English'), h('option', { value: 'ja' }, 'Japanese'));
  let stream = null, pic = null, job = null, gone = false, opening = false;
  const area = control(rects('Area with the text', () => pic, { key: () => pic, hint: 'Drag over the text. The picture is live, so keep the other window open and not minimized.' }), () => read(), () => ({}));
  const problem = (m) => out.replaceChildren(h('div', { class: 'error', role: 'alert' }, m));
  const stop = () => { job?.abort(); stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const show = () => { if (!stream || gone) return; if (video.videoWidth !== pic.width || video.videoHeight !== pic.height) { pic.width = video.videoWidth; pic.height = video.videoHeight; } pic.getContext('2d').drawImage(video, 0, 0); video.requestVideoFrameCallback(show); };
  async function choose() {
    if (opening) return; opening = true;
    try {
      const id = await pickSource('Where is the text?');
      if (!id || gone) return;
      stop(); await window.desk.pickScreen(id);
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 10 }, audio: false });
      if (gone) { stop(); return; }
      stream.getVideoTracks()[0].addEventListener('ended', () => problem('That window was closed. Choose another one.'));
      video.srcObject = stream; await video.play();
      pic = canvas(video.videoWidth, video.videoHeight); show();
      await area.refresh({}); area.el.hidden = again.hidden = false; out.replaceChildren(h('div', { class: 'empty' }, 'Drag over the text to read it.'));
    } catch (e) { stop(); if (!/^Not/.test(e.name)) console.error(e); problem(why(e)); } finally { opening = false; }
  }
  async function read() {
    const [b] = area.get(); if (!stream || !b) return;
    job?.abort(); const mine = job = new AbortController(), c = canvas(Math.max(1, b.w * pic.width), Math.max(1, b.h * pic.height));
    c.getContext('2d').drawImage(pic, -Math.round(b.x * pic.width), -Math.round(b.y * pic.height));
    out.replaceChildren(h('div', { class: 'busy' }, h('span', {}, 'Reading…')));
    try {
      const text = await (await import('../ocr.js')).readPicture(c, lang.value, { signal: mine.signal, progress() {} });
      if (mine === job && !gone) out.replaceChildren(...(text ? [h('pre', { class: 'text-out', tabIndex: 0 }, text), textBar(text, 'screen.txt')] : [h('div', { class: 'empty' }, 'No text found in this area.')]));
    } catch (e) { if (mine === job) { console.error(e); problem(e.message); } }
  }
  const again = btn('Read again', read, { class: 'btn main', hidden: true });
  area.el.hidden = true;
  root.append(h('div', { class: 'studio' }, h('div', { class: 'bar' }, btn('Choose a window or screen', choose), again, lang), out, area.el, h('small', { class: 'muted' }, 'Japanese reads rows from left to right, not columns from top to bottom. The text is read on this PC and the picture is not kept.')));
  return () => { gone = true; stop(); };
}
