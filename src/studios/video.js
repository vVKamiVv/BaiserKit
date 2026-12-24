// Video Editor: clips and pictures one after another, text on top and music below. What plays when, and the saving, is in ../video.js.
import { AUD, IMG, VID } from '../registry.js';
import { base, blame, btn, canvas, clamp, clock, ext, fail, h, handOn, range, save, size, sum } from '../lib.js';
import { accepts, dropped, dropZone, onPaste } from '../form.js';
import { at, clipOf, compose, frames, lasts, MIN, moved, opened, rate, render, reshape, seen, shade, split, total } from '../video.js';
import { board, choice, copyList, history, keys, slider, tickBox } from './layers.js';

const SHAPES = [['', 'Like the first video'], [String(16 / 9), '16:9'], [String(9 / 16), '9:16 vertical'], ['1', '1:1 square'], ['0.8', '4:5'], [String(4 / 3), '4:3']];
const ms = (x) => Math.round(x * 1000) / 1000, copy = (p) => ({ ...p, clips: p.clips.map((c) => ({ ...c })), texts: copyList(p.texts), music: p.music && { ...p.music } });
// A field for seconds. get, min and max are asked again by fill(), because one field can change the others, and new fields would lose the cursor.
const number = (label, get, min, max, set) => {
  const i = h('input', { type: 'number', step: 'any', onchange: () => set(ms(clamp(+i.value || 0, min(), max()))) }), el = h('label', { class: 'field' }, h('span', { class: 'label' }, label), i);
  el.fill = () => { Object.assign(i, { min: ms(min()), max: ms(max()), value: ms(get()) }); }; el.fill();
  return el;
};

export function videoEditor(root, { files = [] }) {
  let p = { clips: [], texts: [], music: null, shape: '', size: [1280, 720] }, t = 0, pick = null, zoom = 1, px = 1, held = false, playing = false, cur = null, last = 0, job = null, gone = false, drawn = 0;
  const err = h('div', { class: 'error', hidden: true, role: 'alert' }), page = h('div', { class: 'studio', hidden: true, tabIndex: -1, style: { outline: 'none' } }), S = { class: 'btn small' }, urls = [];
  const problem = (e) => { err.textContent = e.message; err.hidden = false; };
  const fps = () => rate(p), snap = (x) => Math.round(x * fps()) / fps(), end = () => total(p);

  /* ---------- the preview: one player shows the clip, the other already waits at the start of the next ---------- */
  let sound = null, still = null;
  function player(kind) {
    const el = h(kind, { preload: 'auto', playsInline: true }), d = { el, src: null, want: null, gain: null };
    el.onloadeddata = () => arrived(d); el.onseeked = () => { if (d.want === null) { arrived(d); return; } const s = d.want; d.want = null; el.currentTime = s; };
    el.onerror = () => { if (d.src && !gone) problem({ message: `"${d.src.f.name}" cannot be shown here while you edit. It is still saved with the rest.` }); };
    return d;
  }
  const tape = player('audio'), decks = range(2, () => player('video'));
  // While the video stands, its picture is a copy, because a player has none to show as long as it looks for a new place.
  function arrived(d) { if (d === decks[0] && !playing) { keepStill(d); b.draw(); } }
  function keepStill({ el }) { if (el.readyState < 2) return; const k = Math.min(1, 1600 / Math.max(el.videoWidth, el.videoHeight)); still = canvas(Math.max(1, Math.round(el.videoWidth * k)), Math.max(1, Math.round(el.videoHeight * k))); still.getContext('2d').drawImage(el, 0, 0, still.width, still.height); }
  function aim(d, src, s) {
    if (d.src !== src) { d.src = src; d.want = null; d.el.src = src.url; d.el.currentTime = s; } else if (d.el.seeking) d.want = s; else if (Math.abs(d.el.currentTime - s) > 1e-3) d.el.currentTime = s; else arrived(d);
  }
  const middle = (w) => clamp(w.own + (w.clip.speed * 0.5) / fps(), w.clip.from, Math.max(w.clip.from, w.clip.to - 1e-3)); // of the picture at this place
  function show() { const w = at(p, t); if (w && !w.clip.src.picture) aim(decks[0], w.clip.src, middle(w)); head(); b.draw(); }
  function seek(x) { stop(); t = clamp(snap(x), 0, end()); show(); }
  const begin = (o) => Math.ceil(o.from * fps() - 0.05) / fps(); // the first picture that has this text
  function backdrop(g) { const w = playing ? cur : at(p, t), { el } = decks[0]; compose(g, ...p.size, w && (w.clip.src.picture ?? (playing && el.readyState > 1 ? el : still)), w ? shade(w.clip, t - w.start) : 1); }
  const follows = (c, n) => !n.src.picture && c.src === n.src && Math.abs(n.from - c.to) < 0.02; // two halves of a cut play on without a jump
  function enter(w, ready) {
    cur = w; last = performance.now();
    if (!w.clip.src.picture) { const [d] = decks; if (!ready && !(d.src === w.clip.src && Math.abs(d.el.currentTime - w.own) < w.clip.speed / fps())) aim(d, w.clip.src, w.own); d.el.playbackRate = w.clip.speed; d.el.play().catch(() => {}); }
    const n = p.clips[w.i + 1];
    if (n && !n.src.picture && !follows(w.clip, n)) aim(decks[1], n.src, n.from);
  }
  function play() {
    if (playing) { stop(); show(); return; }
    if (!p.clips.length) return;
    if (!sound) { sound = new AudioContext(); for (const d of [...decks, tape]) { d.gain = new GainNode(sound); new MediaElementAudioSourceNode(sound, { mediaElement: d.el }).connect(d.gain).connect(sound.destination); } }
    sound.resume();
    if (t >= end() - 0.5 / fps()) t = 0;
    b.select(null); playing = true; enter(at(p, t)); go.textContent = 'Pause'; requestAnimationFrame(step);
  }
  function stop() { if (!playing) return; playing = false; [...decks, tape].forEach((d) => d.el.pause()); keepStill(decks[0]); t = clamp(snap(t), 0, end()); go.textContent = 'Play'; }
  function step() {
    if (!playing || gone) return;
    const now = performance.now(), { clip, start, end: over, i } = cur, { el } = decks[0];
    if (clip.src.picture || el.error) t += (now - last) / 1000; else if (!el.seeking && el.readyState > 1) t = Math.max(t, start + (el.currentTime - clip.from) / clip.speed);
    last = now;
    if (t >= over - 4e-3 || (!clip.src.picture && el.ended)) {
      const n = p.clips[i + 1]; t = over;
      if (!n) { stop(); show(); return; }
      const w = { i: i + 1, clip: n, start: over, end: over + lasts(n), own: n.from }, on = follows(clip, n);
      if (!on && !clip.src.picture) { keepStill(decks[0]); el.pause(); }
      if (!on && !n.src.picture) decks.reverse();
      enter(w, true);
    }
    decks[0].gain.gain.value = cur.clip.volume * shade(cur.clip, t - cur.start);
    if (p.music) follow(p.music);
    head(); b.draw(); requestAnimationFrame(step);
  }
  function follow({ src, volume, again }) {
    const long = src.length, want = again ? t % long : t, { el } = tape, off = Math.abs(el.currentTime - want);
    tape.gain.gain.value = volume; el.loop = again;
    if (want >= long) el.pause(); else if (tape.src !== src || el.paused) { aim(tape, src, want); el.play().catch(() => {}); } else if ((again ? Math.min(off, long - off) : off) > 0.25 && !el.seeking) el.currentTime = want;
  }

  /* ---------- the picture with its texts ---------- */
  const b = board({
    view: () => ({ x: 0, y: 0, w: p.size[0], h: p.size[1] }), base: backdrop, tall: 0.46, max: 4, skip: (o) => !seen(o, t), change: () => commit(), problem,
    picked: (o) => { if (o) { pick = null; if (!seen(o, t)) seek(begin(o)); } panel(); rows(); },
    more: (o, _, { kids }) => {
      const times = [number('From (s)', () => o.from, () => 0, () => 6000, (v) => { o.from = v; o.to = Math.max(o.to, v + MIN); set(begin(o)); }), number('Until (s)', () => o.to, () => MIN, () => 6000, (v) => { o.to = v; o.from = Math.min(o.from, v - MIN); set(t); })], set = (x) => { commit(); times.forEach((el) => el.fill()); seek(x); };
      kids.splice(2, 0, h('div', { class: 'row' }, times));
    },
  });
  function addText() {
    if (!p.clips.length) return;
    stop();
    const [w, ht] = p.size, long = Math.min(3, end()), from = clamp(t, 0, end() - long), s = Math.min(w, ht) * 0.09;
    b.add({ t: 'text', text: 'Text', size: s, font: 'Space Grotesk', color: '#ffffff', bold: true, italic: false, align: 'center', bg: '', line: s / 14, lc: '#000000', sh: false, x: w * 0.1, y: ht * 0.8, w: w * 0.8, h: s * 1.2, r: 0, a: 100, from: ms(from), to: ms(from + long) }, true);
  }

  /* ---------- the timeline ---------- */
  const cursor = h('div', { class: 'tl-head' }), ruler = h('div', { class: 'tl-ruler', role: 'slider', tabIndex: 0, 'aria-label': 'Place in the video' }), inner = h('div', { class: 'tl-in' }), line = h('div', { class: 'tl' }, inner), clockEl = h('span', { class: 'tl-clock' });
  const go = btn('Play', play, { class: 'btn main small', title: 'Space', style: { minWidth: '5.5rem' } });
  const time = (e) => (e.clientX - inner.getBoundingClientRect().left) / px;
  function choose(x) { b.select(null); pick = x; panel(); rows(); }
  function head() {
    cursor.style.left = `${t * px}px`; clockEl.textContent = [t, end()].map((x) => { const c = Math.floor(x * 100 + 1e-6); return `${clock(Math.floor(c / 100))}.${String(c % 100).padStart(2, '0')}`; }).join(' / ');
    for (const [k, v] of [['valuemin', 0], ['valuemax', ms(end())], ['valuenow', ms(t)], ['valuetext', clock(ms(t))]]) ruler.setAttribute(`aria-${k}`, v);
    if (playing && (t * px < line.scrollLeft || t * px > line.scrollLeft + line.clientWidth - 40)) line.scrollLeft = t * px - 40;
  }
  function strip(c, w) {
    const { src } = c, el = canvas(clamp(Math.round(w), 1, 16000), 44), g = el.getContext('2d'), tile = Math.max(8, (44 * src.w) / src.h), list = src.picture ? [{ t: 0, canvas: src.picture }] : src.thumbs;
    if (list.length) for (let x = 0; x < el.width; x += tile) { const own = c.from + ((x + tile / 2) / px) * c.speed, pic = list.reduce((a, y) => (Math.abs(y.t - own) < Math.abs(a.t - own) ? y : a)); g.drawImage(pic.canvas, x, 0, tile, 44); }
    return el;
  }
  const block = (key, from, long, on, label, onclick, ...kids) => h('button', { type: 'button', class: 'tl-block', 'data-key': key, 'aria-pressed': String(on), title: label, 'aria-label': label, style: { left: `${from * px}px`, width: `${Math.max(3, long * px)}px` }, onclick }, kids, key !== 'm' && ['from', 'to'].map((e) => h('i', { 'data-edge': e })));
  function rows() {
    const room = line.clientWidth, long = Math.max(end(), ...p.texts.map((o) => o.to), 1), focus = inner.contains(document.activeElement) && document.activeElement.dataset.key;
    if (gone || !room) return;
    if (!held) px = (room / long) * zoom; // while something is dragged the scale stays
    const gap = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find((x) => x * px > 70) ?? Math.ceil(70 / px / 3600) * 3600, lanes = [], { music } = p;
    let start = 0;
    ruler.replaceChildren(...range(Math.ceil(long / gap), (i) => h('span', { style: { left: `${i * gap * px}px` } }, clock(i * gap))));
    const clips = p.clips.map((c, i) => { const el = block(`c${i}`, start, lasts(c), pick === c, `Clip ${i + 1}: ${c.src.f.name}, ${clock(ms(lasts(c)))}`, () => choose(c), strip(c, lasts(c) * px), h('span', {}, `${c.src.f.name}${c.speed === 1 ? '' : `  ${c.speed}×`}`)); start += lasts(c); return el; });
    // Texts that show at the same time lie below each other.
    p.texts.map((o, i) => [o, i]).sort(([a], [z]) => a.from - z.from).forEach(([o, i]) => { let lane = lanes.find((l) => l.to <= o.from); if (!lane) lanes.push(lane = { list: [] }); lane.to = o.to; lane.list.push(block(`t${i}`, o.from, o.to - o.from, b.sel === o, `Text: ${o.text}`, () => b.select(o), h('span', {}, o.text))); });
    inner.style.width = `${Math.floor(long * px)}px`;
    inner.replaceChildren(ruler, h('div', { class: 'tl-row' }, clips), ...lanes.map((l) => h('div', { class: 'tl-row low' }, l.list)), ...(music ? [h('div', { class: 'tl-row low' }, block('m', 0, music.again ? end() : Math.min(end(), music.src.length), pick === 'music', `Music: ${music.src.f.name}`, () => choose('music'), h('span', {}, `♪ ${music.src.f.name}`)))] : []), cursor);
    if (focus) inner.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
    head();
  }
  inner.onpointerdown = (e) => {
    if (e.button) return;
    e.preventDefault(); stop();
    if (pane.contains(document.activeElement)) document.activeElement.blur(); // a number that was just typed counts first
    const key = e.target.closest('[data-key]')?.dataset.key ?? '', { edge } = e.target.dataset, n = +key.slice(1), x0 = time(e), c = key[0] === 'c' ? p.clips[n] : null, o = key[0] === 't' ? p.texts[n] : null, was = { ...(c ?? o) }, first = sum(p.clips.slice(0, c ? n : 0).map(lasts));
    const chosen = () => inner.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    let far = false;
    if (c) choose(c); else if (o) b.select(o); else if (key) choose('music'); else { ruler.focus({ preventScroll: true }); seek(x0); }
    held = true; inner.setPointerCapture(e.pointerId);
    inner.onpointermove = (m) => {
      const d = time(m) - x0;
      if (!far && Math.abs(d * px) < 4) return;
      far = true;
      if (!key) seek(time(m));
      else if (c && !edge) moved(p, c, first + d);
      else if (c) {
        const own = d * c.speed, least = MIN * c.speed, { picture, begin, length } = c.src;
        if (edge === 'to') c.to = ms(clamp(was.to + own, c.from + least, length)); else if (picture) c.to = ms(clamp(was.to - own, MIN, length)); else c.from = ms(clamp(was.from + own, begin, c.to - least));
        t = edge === 'to' ? first + lasts(c) - 1 / fps() : first; show();
      } else if (o && !edge) { const long = was.to - was.from; o.from = ms(clamp(was.from + d, 0, Math.max(0, end() - long))); o.to = ms(o.from + long); t = begin(o); show(); }
      else if (o) { if (edge === 'to') o.to = ms(Math.max(o.from + MIN, was.to + d)); else o.from = ms(clamp(was.from + d, 0, o.to - MIN)); t = edge === 'to' ? o.to - 1 / fps() : begin(o); show(); }
      if (key) rows();
    };
    inner.onpointerup = inner.onpointercancel = () => {
      inner.onpointermove = inner.onpointerup = inner.onpointercancel = null; held = false;
      if (far && (c || o)) { commit(); panel(); b.sync(); seek(t); } else if (key) seek(x0);
      rows(); if (key) chosen();
    };
  };
  ruler.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], x = d ? t + d * (e.shiftKey ? 1 : 1 / fps()) : { Home: 0, End: end() }[e.key]; if (x !== undefined) { e.preventDefault(); seek(x); } };
  function setZoom(z) { zoom = clamp(z, 1, 16000 / line.clientWidth); rows(); line.scrollLeft = t * px - line.clientWidth / 2; }

  /* ---------- changes ---------- */
  const past = history(() => copy(p), (x) => { stop(); const i = p.clips.indexOf(pick); p = copy(x); b.list = p.texts; b.sel = null; pick = p.clips[i] ?? (pick === 'music' && p.music ? 'music' : null); b.sync(); changed(); });
  const hist = { undo: () => { if (!held) past.undo(); }, redo: () => { if (!held) past.redo(); } }; // what is being dragged has to stay
  b.list = p.texts;
  function changed() { panel(); rows(); seek(t); if (document.activeElement === document.body) page.focus({ preventScroll: true }); } // a pressed button that is gone would take the shortcuts with it
  function commit() { reshape(p); past.push(); rows(); b.draw(); }
  const act = (f) => () => { if (held) return; stop(); if (f() !== false) { commit(); changed(); } };
  const remove = act(() => {
    if (b.sel) { b.remove(); return false; }
    if (!pick) return false;
    if (pick === 'music') p.music = null; else p.clips.splice(p.clips.indexOf(pick), 1);
    pick = null;
  });
  const duplicate = act(() => { if (b.sel) { b.duplicate(); return false; } if (!pick?.src) return false; const c = { ...pick }; p.clips.splice(p.clips.indexOf(pick) + 1, 0, c); pick = c; });
  const cut = act(() => {
    const i = at(p, t)?.i;
    if (!split(p, t)) { problem({ message: 'Put the line on the timeline where you want to cut. It is at the edge of a clip now.' }); return false; }
    err.hidden = true; b.sel = null; pick = p.clips[i + 1];
  });
  const shift = (by) => act(() => { const i = p.clips.indexOf(pick), n = i + by; if (n < 0 || n >= p.clips.length) return false; p.clips.splice(i, 1); p.clips.splice(n, 0, pick); });
  async function thumbs(src) {
    try { for await (const x of frames(src.s, range(24, (i) => src.begin + ((i + 0.5) / 24) * (src.length - src.begin)), 120)) { if (gone) return; if (x.canvas) src.thumbs.push(x); } } catch (e) { console.info('No small pictures:', e.message); }
    if (!held) rows();
  }
  async function take(list, music) {
    const bad = [], clips = []; let tune = null; // all at once in the end, so that an undo while they load loses none
    err.hidden = true; add.disabled = true;
    for (const f of list) {
      opening.textContent = `Opening ${f.name}…`;
      const kind = accepts(IMG, f) ? 'image' : music || (accepts(AUD, f) && !accepts(VID, f)) ? 'audio' : 'video';
      try {
        const src = await opened(f, kind);
        if (gone) return;
        if (kind !== 'image') { src.thumbs = []; urls.push(src.url = URL.createObjectURL(src.box ?? src.f)); }
        if (src.picture && (drawn += src.picture.width * src.picture.height) > 5e8) fail(`There is no memory left for "${f.name}". Save this part first, then go on with the next.`);
        if (kind === 'audio') tune = { src, volume: 1, again: true }; else clips.push(clipOf(src));
        if (kind === 'video') thumbs(src);
        if (src.deaf) bad.push(`This app cannot read the sound in "${f.name}", so it stays silent.`);
        if (ext(f.name) === 'gif') bad.push(`Only the first picture of "${f.name}" is used.`);
      } catch (e) { bad.push((await blame(e, [f])).message); }
    }
    add.disabled = false; opening.textContent = '';
    if (clips.length || tune) { drop.remove(); page.hidden = false; stop(); p.clips.push(...clips); p.music = tune ?? p.music; commit(); changed(); }
    if (bad.length) problem({ message: bad.join(' ') });
  }
  const chooser = (accept, multiple, then) => { const i = h('input', { type: 'file', hidden: true, multiple, accept, onchange: () => { then([...i.files]); i.value = ''; } }); return i; };
  const ALL = `${VID},${IMG},${AUD}`, clipsIn = chooser(ALL, true, (l) => take(l)), musicIn = chooser(AUD, false, (l) => take(l, true));
  const add = btn('Add clips', () => clipsIn.click(), S), drop = dropZone({ label: 'Drop videos and pictures', hint: 'or click to choose. They play one after another. A sound file becomes the music.', accept: ALL, multiple: true, onfiles: (l) => take(l) });

  /* ---------- the panel on the right ---------- */
  const pane = h('div', { class: 'fields' });
  const title = (text) => h('strong', { style: { overflowWrap: 'anywhere' } }, text);
  function clipPanel(c) {
    const { picture, begin, length, sound: loud, f } = c.src, least = () => MIN * c.speed, long = h('small', { class: 'muted' }), say = () => { long.textContent = `Plays for ${clock(ms(lasts(c)))}`; };
    const live = (key, k = 1) => (v) => { c[key] = v / k; b.draw(); }, set = (f) => (v) => { stop(); f(v); commit(); times.forEach((el) => el.fill()); say(); if (fast) fast.querySelector('input').max = most(); seek(t); };
    const most = () => Math.max(0.25, Math.min(8, Math.floor((c.to - c.from) / MIN * 4 + 1e-6) / 4)), fast = !picture && slider('Speed', c.speed, 0.25, most(), 0.25, (v) => { stop(); c.speed = v; say(); rows(); }, set(() => {}));
    const times = picture ? [number('Seconds', () => c.to, () => MIN, () => length, set((v) => { c.to = v; }))]
      : [number('From (s)', () => c.from, () => begin, () => length - least(), set((v) => { c.from = v; c.to = Math.max(c.to, v + least()); })), number('To (s)', () => c.to, () => begin + least(), () => length, set((v) => { c.to = v; c.from = Math.min(c.from, v - least()); }))];
    say();
    return [title(`Clip ${p.clips.indexOf(c) + 1}: ${f.name}`), h('div', { class: 'row' }, times), fast,
      loud && slider('Volume (%)', c.volume * 100, 0, 200, 5, live('volume', 100), commit),
      slider('Fade in (s)', c.fadeIn, 0, 5, 0.1, live('fadeIn'), commit), slider('Fade out (s)', c.fadeOut, 0, 5, 0.1, live('fadeOut'), commit), long,
      h('div', { class: 'copyrow' }, btn('Earlier', shift(-1), S), btn('Later', shift(1), S), btn('Copy it', duplicate, S), btn('Delete', remove, S))];
  }
  const musicPanel = (m) => [title(`Music: ${m.src.f.name}`), slider('Volume (%)', m.volume * 100, 0, 200, 5, (v) => { m.volume = v / 100; }, commit), tickBox('Start again until the video ends', m.again, (on) => { stop(); m.again = on; commit(); }), h('div', { class: 'copyrow' }, btn('Delete', remove, S))];
  function panel() {
    const was = pane.contains(document.activeElement) && document.activeElement.textContent;
    pane.replaceChildren(...(b.sel ? [b.side] : pick === 'music' ? musicPanel(p.music) : pick ? clipPanel(pick) : [h('small', { class: 'muted' }, 'Click on a clip, a text or the music to change it. Drag clips to move them, and their edges to shorten them.')]).filter(Boolean));
    form.querySelector('select').value = p.shape;
    if (was) [...pane.querySelectorAll('button')].find((x) => x.textContent === was)?.focus({ preventScroll: true });
  }

  /* ---------- saving ---------- */
  const form = choice('Shape of the picture', SHAPES, '', (v) => { p.shape = v; commit(); show(); }), opening = h('small', { class: 'muted', role: 'status' });
  const bar = h('progress', { max: 1, value: 0, 'aria-label': 'Progress' }), info = h('small', { class: 'muted', role: 'status' }), busy = h('div', { class: 'fields', hidden: true }, bar, h('div', { class: 'copyrow' }, btn('Stop', () => job?.abort(), S)));
  const short = choice('Size', [['0', 'Full size'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']], '0', () => {}), speed = choice('Pictures per second', ['5', '10', '12.5', '20', '25'], '10', () => {}), val = (x) => x.querySelector('select').value;
  const kind = choice('Save as', [['mp4', 'MP4'], ['webm', 'WebM'], ['gif', 'GIF, without sound']], 'mp4', (v) => { speed.hidden = v !== 'gif'; short.querySelector('select').value = v === 'gif' ? '360' : '0'; });
  speed.hidden = true;
  const make = (label, then, cls) => btn(label, async () => {
    stop(); show(); err.hidden = true;
    if (!p.clips.length) { problem({ message: 'Add a video or a picture first.' }); return; }
    const { signal } = job = new AbortController();
    saves.forEach((x) => { x.disabled = true; }); busy.hidden = false; bar.value = 0; info.textContent = 'Starting…';
    try {
      const r = await render(copy(p), { kind: val(kind), short: +val(short), ...(val(kind) === 'gif' && { fps: +val(speed) }), name: `${base(p.clips[0].src.f.name)}-edited` }, { signal, progress: (x, text) => { bar.value = x; info.textContent = text; } });
      if (gone) return;
      info.textContent = r ? [`${r.file.info}, ${size(r.file.size)}`, ...r.notes].join('. ') : 'Stopped.';
      if (r) then(r.file);
    } catch (e) { info.textContent = ''; if (!gone) problem(await blame(e, [...p.clips.map((c) => c.src.f), ...(p.music ? [p.music.src.f] : [])])); } finally { job = null; busy.hidden = true; saves.forEach((x) => { x.disabled = false; }); }
  }, { class: cls }), saves = [make('Save', save, 'btn main'), make('Use in…', handOn, 'btn')];

  page.append(
    h('div', { class: 'bar' }, add, btn('Add text', addText, S), btn('Add music', () => musicIn.click(), S), h('span', { class: 'sep' }), btn('Cut here', cut, { ...S, title: 'S' }), btn('Delete', remove, S), h('span', { class: 'sep' }), btn('Undo', () => hist.undo(), S), btn('Redo', () => hist.redo(), S), clipsIn, musicIn),
    h('div', { class: 'split' },
      h('div', { class: 'studio' }, b.el, h('div', { class: 'bar' }, go, clockEl, h('span', { class: 'sep' }), btn('−', () => setZoom(zoom / 1.6), { ...S, 'aria-label': 'Show more of the timeline' }), btn('Fit', () => setZoom(1), S), btn('+', () => setZoom(zoom * 1.6), { ...S, 'aria-label': 'Show the timeline closer' })), line),
      h('div', { class: 'side' }, pane, h('hr', { style: { width: '100%', border: 0, borderTop: '1px solid var(--soft)' } }), form, kind, short, speed, h('div', { class: 'copyrow' }, saves), busy, info)));
  keys(page, hist, { duplicate, remove });
  page.addEventListener('keydown', (e) => { if (e.ctrlKey || e.altKey || e.target.matches('textarea, input, select, .btn')) return; if (e.key === ' ') { e.preventDefault(); play(); } else if (e.key.toLowerCase() === 's') cut(); });
  page.ondragover = (e) => e.preventDefault();
  page.ondrop = async (e) => { e.preventDefault(); e.stopPropagation(); take(await dropped(e.dataTransfer)); };
  const eye = new ResizeObserver(() => { if (!held) rows(); }); eye.observe(line);
  root.append(err, opening, drop, page); panel();
  const unpaste = onPaste((l) => take(l));
  if (files.length) take(files);
  return () => { stop(); gone = true; job?.abort(); eye.disconnect(); unpaste(); [...decks, tape].forEach(({ el }) => { el.removeAttribute('src'); el.load(); }); sound?.close(); urls.forEach((u) => URL.revokeObjectURL(u)); };
}
