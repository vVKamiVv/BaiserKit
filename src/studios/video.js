// Video Editor: clips and pictures one after another, videos, pictures and text on top, sounds and music below.
// What plays when, and the saving, is in ../video.js. Projects are in ../project.js.
import { AUD, IMG, VID } from '../registry.js';
import { textOf } from '../bytes.js';
import { base, blame, btn, canvas, clamp, clock, ext, fail, h, handOn, num, range, save, size, store as settings } from '../lib.js';
import { accepts, dropped, dropZone, onPaste } from '../form.js';
import { EXT, keep, kept, projectFile, readProject, shelve, unpack } from '../project.js';
import { cuesOf, readSubs, SUB } from '../subtitles.js';
import { at, BLENDS, clipOf, compose, crowded, ducking, halve, HOUR, lasts, listen, loudest, MIN, moved, MOVES, opened, overlay, parts, places, PLAIN, rate, render, reshape, scene, seen, sized, split, tiny, total } from '../video.js';
import { board, choice, colorBox, copyList, history, keys, slider, tall, tickBox } from './layers.js';

const SHAPES = [['', 'Like the first video'], [String(16 / 9), '16:9'], [String(9 / 16), '9:16 vertical'], ['1', '1:1 square'], ['0.8', '4:5'], [String(4 / 3), '4:3']], NEW = { clips: [], texts: [], sounds: [], music: null, shape: '', size: [1280, 720] };
const ms = (x) => Math.round(x * 1000) / 1000, copy = (p) => ({ ...p, clips: p.clips.map((c) => ({ ...c })), texts: copyList(p.texts), sounds: p.sounds.map((o) => ({ ...o })), music: p.music && { ...p.music } });
// A field for seconds. get, min and max are asked again by fill(), because one field can change the others, and new fields would lose the cursor.
const number = (label, get, min, max, set) => {
  const i = h('input', { type: 'number', step: 'any', onchange: () => set(ms(clamp(+i.value || 0, min(), max()))) }), el = h('label', { class: 'field' }, h('span', { class: 'label' }, label), i);
  el.fill = () => { Object.assign(i, { min: ms(min()), max: ms(max()), value: ms(get()) }); }; el.fill();
  return el;
};

export function videoEditor(root, { files = [] }) {
  let p = copy(NEW), t = 0, pick = null, zoom = 1, px = 1, held = false, playing = false, last = 0, job = null, gone = false, drawn = 0, looked = 0, looks = false, hearing = Promise.resolve(), looking = hearing;
  const err = h('div', { class: 'error', hidden: true, role: 'alert' }), page = h('div', { class: 'studio', hidden: true, tabIndex: -1, style: { outline: 'none' } }), S = { class: 'btn small' }, urls = [];
  const problem = (e) => { err.textContent = e.message; err.hidden = false; };
  const fps = () => rate(p), snap = (x) => Math.round(x * fps()) / fps(), end = () => total(p);

  /* ---------- the preview: all that plays now has a player of its own, and the next ones already wait at their start ---------- */
  let audio = null, still = null, list = [], quiet = null;
  const players = new Map(), idle = [], tape = player();
  function player() {
    const el = h('video', { preload: 'auto', playsInline: true }), d = { el, src: null, item: null, main: false, fresh: false, want: null, gain: null, still: null };
    el.onloadeddata = () => arrived(d); el.onseeked = () => { if (d.want === null) { arrived(d); return; } const s = d.want; d.want = null; el.currentTime = s; };
    el.onerror = () => { if (d.src && !gone) problem({ message: `"${d.src.f.name}" cannot be shown here while you edit. It is still saved with the rest.` }); };
    return d;
  }
  const wire = (d) => { if (d.gain) return; d.gain = new GainNode(audio); new MediaElementAudioSourceNode(audio, { mediaElement: d.el }).connect(d.gain).connect(audio.destination); };
  // While the video stands, its picture is a copy, because a player has none to show as long as it looks for a new place.
  function arrived(d) { if (d.item && !playing) { keepStill(d); b.draw(); } }
  function keepStill(d) {
    const { el } = d, k = Math.min(1, 1600 / Math.max(el.videoWidth, el.videoHeight)); if (el.readyState < 2 || !el.videoWidth) return;
    d.still = canvas(Math.max(1, Math.round(el.videoWidth * k)), Math.max(1, Math.round(el.videoHeight * k))); d.still.getContext('2d').drawImage(el, 0, 0, d.still.width, d.still.height);
    if (d.main) still = d.still;
  }
  function aim(d, src, s) {
    d.fresh = false;
    if (d.src !== src) { d.src = src; d.want = null; d.el.src = src.url; d.el.currentTime = s; } else if (d.el.seeking) d.want = s; else if (Math.abs(d.el.currentTime - s) > 1e-3) d.el.currentTime = s; else arrived(d);
  }
  const follows = (c, n) => !n.src.picture && !n.blend && c.src === n.src && Math.abs(n.from - c.to) < 0.02; // two halves of a cut play on without a jump
  // Gives each of these parts a player, and takes it from the ones that are over.
  function cast(now) {
    for (const [item, d] of players) {
      if (now.some((x) => x.item === item)) continue;
      const heir = playing && d.main && now.find((x) => x.main && x.start <= t && !players.has(x.item) && follows(item, x.item));
      players.delete(item);
      if (heir) { d.item = heir.item; players.set(heir.item, d); continue; }
      if (playing && d.main && !d.el.paused) keepStill(d);
      d.el.pause(); d.item = null; idle.push(d);
    }
    for (const x of now) if (!players.has(x.item)) {
      const same = idle.findIndex((d) => d.src === x.src), d = (same < 0 ? idle.pop() : idle.splice(same, 1)[0]) ?? player();
      Object.assign(d, { item: x.item, main: !!x.main, fresh: true, still: null }); players.set(x.item, d);
    }
    while (idle.length > 4) { const d = idle.shift(); d.src = null; d.el.removeAttribute('src'); d.el.load(); }
  }
  const picture = (item) => { if (item.src.picture) return item.src.picture; const d = players.get(item); return d && (playing && !d.fresh && d.el.readyState > 1 ? d.el : d.still); };
  function show() {
    const w = at(p, t), half = 0.5 / fps(), now = !w ? [] : [ // the middle of the picture at this place
      ...[w.under, w].filter(Boolean).map(({ clip, own }) => ({ item: clip, src: clip.src, main: true, s: clamp(own + clip.speed * half, clip.from, Math.max(clip.from, clip.to - 1e-3)) })),
      ...p.texts.filter((o) => o.src && seen(o, t)).map((o) => ({ item: o, src: o.src, s: Math.min(o.own + t - o.from + half, o.src.length - 1e-3) }))].filter((x) => !x.src.picture);
    cast(now); now.forEach((x) => aim(players.get(x.item), x.src, x.s)); head(); b.draw();
  }
  function seek(x) { stop(); t = clamp(snap(x), 0, end()); show(); }
  const begin = (o) => Math.ceil(o.from * fps() - 0.05) / fps(); // the first picture that has this on top
  function backdrop(g) { const w = at(p, t); if (w) scene(g, ...p.size, w, t, (c) => picture(c) ?? still); else compose(g, ...p.size, null, 1); }
  function play() {
    if (playing) { stop(); show(); return; }
    if (!p.clips.length) return;
    audio ??= new AudioContext(); audio.resume(); wire(tape);
    if (t >= end() - 0.5 / fps()) t = 0;
    b.select(null); plan(); playing = true; last = performance.now(); run(); go.textContent = 'Pause'; requestAnimationFrame(step);
  }
  const weigh = () => { quiet = p.music?.duck && end() <= HOUR ? ducking(p) : null; }, plan = () => { list = parts(p).filter((x) => !x.src.picture); weigh(); };
  function stop() { if (!playing) return; playing = false; [...players.values(), tape].forEach((d) => { const on = !d.el.paused; d.el.pause(); if (on) keepStill(d); }); t = clamp(snap(t), 0, end()); go.textContent = 'Play'; }
  const lead = () => { const w = at(p, t); return w.under ?? w; }; // the clip whose player says what time it is
  function run() {
    const on = list.filter((x) => x.start <= t && t < x.end), soon = list.filter((x) => x.start > t && x.start < t + 1.5 && !on.some((y) => y.main && x.main && x.start - y.end < 1e-3 && follows(y.item, x.item))).sort((x, y) => x.start - y.start).slice(0, 3), { clip } = lead();
    cast([...on, ...soon]);
    for (const x of on) {
      const d = players.get(x.item), { el } = d, own = x.own + (t - x.start) * x.speed, off = Math.abs(el.currentTime - own);
      wire(d); d.gain.gain.value = x.level(t);
      if (d.fresh || (el.paused ? !el.ended && off > x.speed / fps() : x.item !== clip && !el.seeking && off > 0.12 * x.speed)) aim(d, x.src, own);
      if (el.playbackRate !== x.speed) el.playbackRate = x.speed;
      if (el.paused && !el.ended) el.play().catch(() => {});
    }
    for (const x of soon) { const d = players.get(x.item); if (d.fresh) aim(d, x.src, x.own); }
  }
  function step() {
    if (!playing || gone) return;
    const now = performance.now(), { clip, start, end: over } = lead(), el = players.get(clip)?.el;
    if (!el || el.error) t += (now - last) / 1000; else if (!el.seeking && el.readyState > 1) t = Math.max(t, start + (el.currentTime - clip.from) / clip.speed);
    last = now;
    if (t >= over - 4e-3 || el?.ended) t = Math.max(t, over);
    if (t >= end() - 4e-3) { t = end(); stop(); show(); return; }
    run(); if (p.music) follow(p.music);
    head(); b.draw(); requestAnimationFrame(step);
  }
  function follow({ src, volume, again }) {
    const long = src.length, want = again ? t % long : t, { el } = tape, off = Math.abs(el.currentTime - want);
    tape.gain.gain.value = volume * (quiet?.(t) ?? 1); el.loop = again;
    if (want >= long) el.pause(); else if (tape.src !== src || el.paused) { aim(tape, src, want); el.play().catch(() => {}); } else if ((again ? Math.min(off, long - off) : off) > 0.25 && !el.seeking) el.currentTime = want;
  }

  /* ---------- the picture with what lies on top ---------- */
  const b = board({
    view: () => ({ x: 0, y: 0, w: p.size[0], h: p.size[1] }), base: backdrop, tall: 0.46, max: 4, skip: (o) => !seen(o, t), change: () => commit(), problem,
    paint: (g, o) => overlay(g, o, t, o.src && picture(o), p.size[0], !playing && b.sel === o),
    picked: (o) => { if (o) { pick = null; if (!seen(o, t)) seek(begin(o)); } panel(); rows(); },
    more: (o, _, { kids, set, live, end: done }) => {
      const shift = (x) => { commit(); times.forEach((el) => el.fill()); seek(x); };
      const times = o.src ? stay(o, shift) : [number('From (s)', () => o.from, () => 0, () => 6000, (v) => { o.from = v; o.to = Math.max(o.to, v + MIN); shift(begin(o)); }), number('Until (s)', () => o.to, () => MIN, () => 6000, (v) => { o.to = v; o.from = Math.min(o.from, v - MIN); shift(t); })];
      kids.splice(o.src ? 1 : 2, 0, h('div', { class: 'row' }, times));
      if (o.src) {
        if (o.src.sound) kids.push(slider('Volume (%)', o.volume * 100, 0, 200, 5, (v) => { o.volume = v / 100; }, done));
        kids.push(tickBox('Remove a green screen', !!o.key, (on) => set('key', true)(on ? '#00b140' : '')));
        if (o.key) kids.push(colorBox('Colour of the screen', o.key, live('key'), done), slider('Range', o.range, 1, 120, 1, live('range'), done), slider('Soft edge', o.soft, 1, 80, 1, live('soft'), done));
      }
      kids.push(h('div', { class: 'row' }, choice('Comes in', MOVES, o.in, set('in', true)), choice('Goes out', MOVES, o.out, set('out', true))));
      if (o.in || o.out) kids.push(slider('Time for it (s)', o.move, 0.1, 3, 0.1, live('move'), done));
      if (o.sub) kids.push(h('div', { class: 'copyrow' }, btn('Give all subtitles this look', () => alike(o), S)));
    },
  });
  // Where something with a file of its own starts and ends. A new start moves it, a new end makes it shorter or longer.
  const stay = (o, then) => [
    number('Starts at (s)', () => o.from, () => 0, () => Math.max(0, end() - MIN), (v) => { o.to = ms(o.to + v - o.from); o.from = v; then(begin(o)); }),
    number('Ends at (s)', () => o.to, () => o.from + MIN, () => far(o), (v) => { o.to = v; then(t); })];
  const far = (o) => (o.src && !o.src.picture ? o.from + o.src.length - o.own : 6000);
  const words = (text, s, o) => ({ t: 'text', text, size: s, font: 'Space Grotesk', color: '#ffffff', bold: true, italic: false, align: 'center', bg: '', line: s / 14, lc: '#000000', sh: false, x: p.size[0] * 0.1, w: p.size[0] * 0.8, h: s * 1.2, r: 0, a: 100, in: '', out: '', move: 0.4, ...o });
  function addText() {
    if (!p.clips.length) return;
    stop();
    const long = Math.min(3, end()), from = clamp(t, 0, end() - long);
    b.add(words('Text', Math.min(...p.size) * 0.09, { y: p.size[1] * 0.8, from: ms(from), to: ms(from + long) }), true);
  }
  // at: the place as on the number keys, 2 is the bottom.
  function subtitles(subs, name) {
    const cues = cuesOf(subs), shown = cues.filter((c) => c.to > c.from && c.from < end() - MIN), g = canvas(1, 1).getContext('2d'), ht = p.size[1];
    if (!shown.length) fail(`All subtitles in "${name}" start after the end of the video.`);
    if (shown.length > 3000) fail(`"${name}" has ${num(shown.length)} subtitles, and 3,000 is the most.`);
    p.texts.push(...shown.map(({ from, to, text, at: k }) => {
      const o = words(text.replace(/<\/?(?:b|i|u|font)\b[^<>]*>/gi, '').trim(), Math.min(...p.size) * 0.055, { sub: k, italic: /^\s*<i>/i.test(text), align: ['right', 'left', 'center'][k % 3], from: ms(from), to: ms(clamp(to, from + MIN, end())) });
      o.h = tall(g, o); o.y = k > 6 ? ht * 0.05 : k > 3 ? (ht - o.h) / 2 : ht * 0.95 - o.h; return o;
    }));
    if (shown.length < cues.length) return `${num(cues.length - shown.length)} subtitles start after the end of the video and were left out.`;
  }
  // The others at the same place take over everything but words and times. Those at the bottom keep their last line where it is.
  function alike(o) {
    const g = canvas(1, 1).getContext('2d'); stop();
    for (const x of p.texts) if (x.sub === o.sub && x !== o) { const { text, from, to, italic } = x; Object.assign(x, o, { text, from, to, italic }); x.h = tall(g, x); x.y = o.y + (o.sub > 6 ? 0 : (o.h - x.h) / (o.sub > 3 ? 2 : 1)); }
    commit();
  }
  // How long something new with a file of its own shows: from the line on, or at the very end.
  const spell = (src) => { const long = src.picture ? 5 : src.length - src.begin, from = t < end() - MIN ? t : Math.max(0, end() - long); return { src, own: src.begin, volume: 1, from: ms(from), to: ms(Math.max(from + MIN, Math.min(from + long, end() || Infinity))) }; };
  function onTop(src) {
    const [w, ht] = p.size, k = Math.min((w * 0.35) / src.w, (ht * 0.6) / src.h), o = { t: 'layer', name: src.f.name, radius: 0, key: '', range: 40, soft: 26, x: w * 0.97 - src.w * k, y: ht - w * 0.03 - src.h * k, w: src.w * k, h: src.h * k, r: 0, a: 100, in: '', out: '', move: 0.4, ...spell(src) };
    p.texts.splice(p.texts.findLastIndex((x) => x.src) + 1, 0, o); return o; // below the texts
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
  const wide = (long) => clamp(Math.round(long * px), 1, 16000);
  // The sound of a file as a wave: how loud it is at each point of the block. again: it starts over after its end.
  function wave(el, src, own, speed, y, again) {
    if (!src.wave) return el;
    const g = el.getContext('2d'), each = speed / px, high = el.height - y, long = src.length - src.begin; g.fillStyle = getComputedStyle(line).getPropertyValue('--accent-ink');
    for (let x = 0; x < el.width; x++) { const s = own + x * each, n = Math.max(1, loudest(src, again ? src.begin + ((s - src.begin) % long) : s, each) ** 0.6 * high); g.fillRect(x, y + (high - n) / 2, 1, n); }
    return el;
  }
  function strip(c) {
    const { src } = c, el = canvas(wide(lasts(c)), 58), g = el.getContext('2d'), high = src.sound ? 40 : 58, tile = Math.max(8, (high * src.w) / src.h), pics = src.picture ? [{ t: 0, canvas: src.picture }] : src.thumbs;
    if (pics.length) for (let x = 0; x < el.width; x += tile) { const own = c.from + ((x + tile / 2) / px) * c.speed, pic = pics.reduce((a, y) => (Math.abs(y.t - own) < Math.abs(a.t - own) ? y : a)); g.drawImage(pic.canvas, x, 0, tile, high); }
    return src.sound ? wave(el, src, c.from, c.speed, 41) : el;
  }
  const block = (key, from, long, on, label, onclick, ...kids) => h('button', { type: 'button', class: 'tl-block', 'data-key': key, 'aria-pressed': String(on), title: label, 'aria-label': label, style: { left: `${from * px}px`, width: `${Math.max(3, long * px)}px` }, onclick }, kids, key !== 'm' && ['from', 'to'].map((e) => h('i', { 'data-edge': e })));
  // Things that show or sound at the same time lie below each other.
  function lanes(all, make) {
    const out = [];
    all.toSorted(([a], [z]) => a.from - z.from).forEach(([o, i]) => { let l = out.find((x) => x.to <= o.from + 1e-6); if (!l) out.push(l = { kids: [] }); l.to = o.to; l.kids.push(make(o, i)); });
    return out.map((l) => h('div', { class: 'tl-row low' }, l.kids));
  }
  function rows() {
    const room = line.clientWidth, long = [...p.texts, ...p.sounds].reduce((m, o) => Math.max(m, o.to), Math.max(end(), 1)), { activeElement: focus } = document, key = inner.contains(focus) && focus.dataset.key;
    if (gone || !room) return;
    if (!held) px = (room / long) * zoom; // while something is dragged the scale stays
    const gap = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find((x) => x * px > 70) ?? Math.ceil(70 / px / 3600) * 3600, { music } = p, texts = p.texts.map((o, i) => [o, i]), name = (s) => h('span', {}, s);
    const heard = (o, again) => o.src.sound && wave(canvas(wide(again ? end() : o.to - o.from), 22), o.src, o.own, 1, 0, again);
    ruler.replaceChildren(...range(Math.ceil(long / gap), (i) => h('span', { style: { left: `${i * gap * px}px` } }, clock(i * gap))));
    const clips = places(p).map(({ clip: c, start, mix, i }) => block(`c${i}`, start, lasts(c), pick === c, `Clip ${i + 1}: ${c.src.f.name}, ${clock(ms(lasts(c)))}`, () => choose(c), strip(c), mix > 0 && h('b', { style: { width: `${mix * px}px` } }), name(`${c.src.f.name}${c.speed === 1 ? '' : ` ${c.speed}×`}`)));
    inner.style.width = `${Math.floor(long * px)}px`;
    inner.replaceChildren(ruler, h('div', { class: 'tl-row' }, clips),
      ...lanes(texts.filter(([o]) => o.src), (o, i) => block(`t${i}`, o.from, o.to - o.from, b.sel === o, `On top: ${o.name}`, () => b.select(o), heard(o), name(o.name))),
      ...lanes(texts.filter(([o]) => !o.src), (o, i) => block(`t${i}`, o.from, o.to - o.from, b.sel === o, `Text: ${o.text}`, () => b.select(o), name(o.text))),
      ...lanes(p.sounds.map((o, i) => [o, i]), (o, i) => block(`s${i}`, o.from, o.to - o.from, pick === o, `Sound: ${o.src.f.name}`, () => choose(o), heard(o), name(o.src.f.name))),
      ...(music ? [h('div', { class: 'tl-row low' }, block('m', 0, music.again ? end() : Math.min(end(), music.src.length), pick === 'music', `Music: ${music.src.f.name}`, () => choose('music'), heard({ src: music.src, own: music.src.begin, from: 0, to: Math.min(end(), music.src.length) }, music.again), name(`♪ ${music.src.f.name}`)))] : []), cursor);
    (focus === ruler ? ruler : key && inner.querySelector(`[data-key="${key}"]`))?.focus?.({ preventScroll: true });
    head();
  }
  inner.onpointerdown = (e) => {
    if (e.button) return;
    e.preventDefault(); stop();
    if (pane.contains(document.activeElement)) document.activeElement.blur(); // a number that was just typed counts first
    const key = e.target.closest('[data-key]')?.dataset.key ?? '', { edge } = e.target.dataset, n = +key.slice(1), x0 = time(e), c = key[0] === 'c' ? p.clips[n] : null, o = { t: p.texts, s: p.sounds }[key[0]]?.[n] ?? null, was = { ...(c ?? o) }, first = c ? places(p)[n].start : 0;
    const chosen = () => inner.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    let far1 = false;
    if (c) choose(c); else if (key[0] === 't') b.select(o); else if (key) choose(o ?? 'music'); else { ruler.focus({ preventScroll: true }); seek(x0); }
    held = true; inner.setPointerCapture(e.pointerId);
    inner.onpointermove = (m) => {
      const d = time(m) - x0;
      if (!far1 && Math.abs(d * px) < 4) return;
      far1 = true;
      if (!key) seek(time(m));
      else if (c && !edge) moved(p, c, first + d);
      else if (c) {
        const own = d * c.speed, least = MIN * c.speed, { picture: still1, begin: b0, length } = c.src;
        if (edge === 'to') c.to = ms(clamp(was.to + own, c.from + least, length)); else if (still1) c.to = ms(clamp(was.to - own, MIN, length)); else c.from = ms(clamp(was.from + own, b0, c.to - least));
        t = edge === 'to' ? first + lasts(c) - 1 / fps() : first + places(p)[n].mix; show();
      } else if (o) {
        const long = was.to - was.from;
        if (!edge) { o.from = ms(clamp(was.from + d, 0, Math.max(0, end() - long))); o.to = ms(o.from + long); } else if (edge === 'to') o.to = ms(clamp(was.to + d, o.from + MIN, Math.max(o.from + MIN, far(o))));
        else { o.from = ms(clamp(was.from + d, o.src && !o.src.picture ? Math.max(0, was.from - was.own + o.src.begin) : 0, o.to - MIN)); if (o.src && !o.src.picture) o.own = Math.max(o.src.begin, was.own + o.from - was.from); }
        t = edge === 'to' ? o.to - 1 / fps() : begin(o); show();
      }
      if (key) rows();
    };
    inner.onpointerup = inner.onpointercancel = () => {
      inner.onpointermove = inner.onpointerup = inner.onpointercancel = null; held = false;
      if (far1 && (c || o)) { commit(); panel(); b.sync(); seek(t); } else if (key) seek(x0);
      rows(); if (key) chosen();
    };
  };
  ruler.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], x = d ? t + d * (e.shiftKey ? 1 : 1 / fps()) : { Home: 0, End: end() }[e.key]; if (x !== undefined) { e.preventDefault(); seek(x); } };
  function setZoom(z) { zoom = clamp(z, 1, 16000 / line.clientWidth); rows(); line.scrollLeft = t * px - line.clientWidth / 2; }

  /* ---------- changes ---------- */
  const past = history(() => copy(p), (x) => {
    stop();
    const [k, i] = ['clips', 'sounds'].map((name) => [name, p[name].indexOf(pick)]).find(([, n]) => n >= 0) ?? [];
    p = copy(x); b.list = p.texts; b.sel = null; pick = k ? p[k][i] ?? null : pick === 'music' && p.music ? pick : null; b.sync(); changed(); store();
  });
  const hist = { undo: () => { if (!held) past.undo(); }, redo: () => { if (!held) past.redo(); } }; // what is being dragged has to stay
  b.list = p.texts;
  const store = () => keep(copy(p)).catch((e) => { console.warn(e); if (!gone) problem({ message: `This edit could not be kept for the next time (${e.name === 'QuotaExceededError' ? 'the disk is full' : e.message}). Save it as a project.` }); });
  function changed() { panel(); rows(); seek(t); if (document.activeElement === document.body) page.focus({ preventScroll: true }); } // a pressed button that is gone would take the shortcuts with it
  function commit() { const full = crowded(p); if (full) { past.back(); problem({ message: full }); return; } reshape(p); past.push(); if (playing) plan(); rows(); b.draw(); store(); }
  const act = (f) => () => { if (held) return; stop(); if (f() !== false) { commit(); changed(); } };
  function replace(x) { stop(); p = x; b.list = p.texts; b.sel = null; pick = null; t = 0; b.sync(); }
  const remove = act(() => {
    if (b.sel) { b.remove(); return false; }
    if (!pick) return false;
    if (pick === 'music') p.music = null; else for (const l of [p.clips, p.sounds]) if (l.includes(pick)) l.splice(l.indexOf(pick), 1);
    pick = null;
  });
  const duplicate = act(() => {
    if (b.sel) { b.duplicate(); return false; }
    if (!pick?.src) return false;
    const c = { ...pick }, l = p.sounds.includes(pick) ? p.sounds : p.clips;
    if (l === p.sounds) { const long = c.to - c.from; c.from = ms(Math.max(0, Math.min(c.to, end() - long))); c.to = ms(c.from + long); }
    l.splice(l.indexOf(pick) + 1, 0, c); pick = c;
  });
  const cut = act(() => {
    const o = b.sel?.src ? b.sel : p.sounds.includes(pick) ? pick : null, i = at(p, t)?.i, rest = o ? halve(b.sel ? p.texts : p.sounds, o, t) : split(p, t);
    if (!rest) { problem({ message: o ? `Put the line on the timeline where you want to cut "${o.src.f.name}".` : 'Put the line on the timeline where you want to cut. It is at the edge of a clip now, or where two clips blend.' }); return false; }
    err.hidden = true;
    if (o && b.sel) { b.sel = rest; b.sync(); } else { b.sel = null; pick = o ? rest : p.clips[i + 1]; }
  });
  const shift = (by) => act(() => { const i = p.clips.indexOf(pick), n = i + by; if (n < 0 || n >= p.clips.length) return false; p.clips.splice(i, 1); p.clips.splice(n, 0, pick); });
  async function thumbs(src) {
    try { for await (const x of tiny(src.s, range(24, (i) => src.begin + ((i + 0.5) / 24) * (src.length - src.begin)), 120)) { if (gone) return; if (x.canvas) src.thumbs.push(x); } } catch (e) { console.info('No small pictures:', e.message); }
    if (!held) rows();
  }
  // One file after another, because it reads all of their sound.
  async function hear(src) {
    if (gone) return;
    const grow = setInterval(() => { if (!held) rows(); }, 2000);
    await listen(src, () => gone); clearInterval(grow);
    if (!gone && !held) rows();
    if (playing) weigh();
  }
  async function bring(f, kind) {
    opening.textContent = `Opening ${f.name}…`;
    const src = await opened(f, kind);
    if (gone) return src;
    if (src.picture && (drawn += src.picture.width * src.picture.height) > 5e8) fail(`There is no memory left for "${f.name}". Save this part first, then go on with the next.`);
    if (kind !== 'image') { src.thumbs = []; urls.push(src.url = URL.createObjectURL(src.box)); }
    // One after another, because each has a decoder. shortcut: only the first 300, about 2 MB of graphics memory each, use one picture for each file if someone needs more.
    if (kind === 'video' && ++looked <= 300) looking = looking.then(() => gone || thumbs(src));
    if (src.sound) hearing = hearing.then(() => hear(src));
    return src;
  }
  // The files of a project, and the project itself. What is wrong with the files goes into bad.
  async function load({ edit, media }, bad) {
    const srcs = [];
    for (const { name, kind, file: f } of media) {
      let src = null;
      if (!f) bad.push(`"${name}" was moved or deleted, so it is missing here.`); else try { src = await bring(f, kind); } catch (e) { bad.push((await blame(e, [f])).message); }
      if (gone) return null;
      srcs.push(src);
    }
    return unpack(edit, srcs);
  }
  const wait = (on) => { [...adds, other].forEach((x) => { x.disabled = on; }); if (!on) opening.textContent = ''; }, open = () => { drop.remove(); ask.remove(); page.hidden = false; };
  // Whatever opens files waits for what came before it, so that no edit replaces another one halfway.
  let turn = Promise.resolve(), early = [...files]; // early: what comes in before it is known whether there is a last edit
  const inTurn = (f) => { const now = turn.then(() => gone || f()); turn = now.catch(() => {}); return now; };
  const take = (l, how) => { if (!early) return inTurn(() => bringAll(l, how)); early.push(...l); opening.textContent = 'Opening…'; };
  // how: music, sound or top, when the button says what the files are for. bad: what else there is to say.
  async function bringAll(l, how, bad = []) {
    const clips = [], tops = [], sounds = [], subs = []; let tune = null, project = null; // all at once in the end, so that an undo while they load loses none
    err.hidden = true; wait(true);
    for (const f of l) {
      const kind = accepts(IMG, f) ? 'image' : how === 'music' || how === 'sound' || (accepts(AUD, f) && !accepts(VID, f)) ? 'audio' : 'video';
      try {
        if (accepts(EXT, f)) { opening.textContent = `Opening ${f.name}…`; const x = await readProject(f); await shelve(x.media); project = await load(x, bad); if (gone) return; continue; }
        if (accepts(SUB, f)) { subs.push([readSubs(await textOf(f)), f.name]); continue; }
        const src = await bring(f, kind);
        if (gone) return;
        if (kind !== 'audio') (how === 'top' ? tops : clips).push(src); else if (how === 'sound' || (how !== 'music' && (tune || p.music))) sounds.push(src); else tune = { src, volume: 1, again: true, duck: false };
        if (src.deaf) bad.push(`This app cannot read the sound in "${f.name}", so it stays silent.`);
        if (ext(f.name) === 'gif') bad.push(`Only the first picture of "${f.name}" is used.`);
      } catch (e) { bad.push((await blame(e, [f])).message); }
    }
    wait(false);
    if (project || clips.length || tune || tops.length || sounds.length || subs.length) {
      let o = null; stop();
      if (project) replace(project);
      p.clips.push(...clips.map(clipOf)); p.music = tune ?? p.music; reshape(p); open();
      if (p.clips.length) {
        for (const src of tops) { const x = onTop(src), full = crowded(p); if (full) { p.texts.splice(p.texts.indexOf(x), 1); bad.push(full); } else o = x; }
        for (const x of subs) try { const n = p.texts.length, late = subtitles(...x), full = crowded(p); if (full) p.texts.length = n; bad.push(full ?? late); } catch (e) { bad.push(e.message); }
      } else if (tops.length || subs.length) bad.push('Add a video or a picture first. The rest goes on top of it.');
      for (const src of sounds) { const x = { ...spell(src), fadeIn: 0, fadeOut: 0 }; p.sounds.push(x); const full = crowded(p); if (full) { p.sounds.pop(); bad.push(full); } else pick = x; }
      if (sounds.length) b.sel = null;
      commit(); if (o) b.select(o); changed();
    }
    const said = [...new Set(bad)].filter(Boolean); if (said.length) problem({ message: said.join(' ') });
  }
  const chooser = (accept, multiple, how) => { const i = h('input', { type: 'file', hidden: true, multiple, accept, onchange: () => { take([...i.files], how); i.value = ''; } }); return i; };
  const ALL = `${VID},${IMG},${AUD},${SUB},${EXT}`, inputs = [], adder = (label, ...x) => { const i = chooser(...x); inputs.push(i); return btn(label, () => i.click(), S); };
  const adds = [adder('Add clips', ALL, true), adder('Add on top', `${VID},${IMG}`, true, 'top'), btn('Add text', addText, S), adder('Add subtitles', SUB, false), adder('Add music', AUD, false, 'music'), adder('Add sound', AUD, true, 'sound')], other = adder('Open project', EXT, false);
  const drop = dropZone({ label: 'Drop videos and pictures', hint: 'or click to choose. They play one after another. A sound file becomes the music. Projects open here too.', accept: ALL, multiple: true, onfiles: (l) => take(l) }), ask = h('div', { class: 'bar', style: { marginBottom: '12px' } });

  /* ---------- the panel on the right ---------- */
  const pane = h('div', { class: 'fields' });
  const title = (text) => h('strong', { style: { overflowWrap: 'anywhere' } }, text);
  const live = (o, key, k = 1) => (v) => { o[key] = v / k; b.draw(); }, fades = (o) => [slider('Fade in (s)', o.fadeIn, 0, 5, 0.1, live(o, 'fadeIn'), commit), slider('Fade out (s)', o.fadeOut, 0, 5, 0.1, live(o, 'fadeOut'), commit)], loud = (o) => slider('Volume (%)', o.volume * 100, 0, 200, 5, live(o, 'volume', 100), commit);
  function clipPanel(c) {
    const { picture: pic, begin: b0, length, sound, f } = c.src, i = p.clips.indexOf(c), least = () => MIN * c.speed, long = h('small', { class: 'muted' }), say = () => { long.textContent = `Plays for ${clock(ms(lasts(c)))}`; };
    const set = (f1) => (v) => { stop(); f1(v); commit(); times.forEach((el) => el.fill()); say(); if (fast) fast.querySelector('input').max = most(); seek(t); };
    const most = () => Math.max(0.25, Math.min(8, Math.floor((c.to - c.from) / MIN * 4 + 1e-6) / 4)), fast = !pic && slider('Speed', c.speed, 0.25, most(), 0.25, (v) => { stop(); c.speed = v; say(); rows(); }, set(() => {}));
    const times = pic ? [number('Seconds', () => c.to, () => MIN, () => length, set((v) => { c.to = v; }))]
      : [number('From (s)', () => c.from, () => b0, () => length - least(), set((v) => { c.from = v; c.to = Math.max(c.to, v + least()); })), number('To (s)', () => c.to, () => b0 + least(), () => length, set((v) => { c.to = v; c.from = Math.min(c.from, v - least()); }))];
    const change = () => { commit(); panel(); const w = places(p)[i]; seek(w.start + w.mix / 2); }; // the middle of the change shows what it does
    say();
    return [title(`Clip ${i + 1}: ${f.name}`), h('div', { class: 'row' }, times), fast, sound && loud(c),
      i > 0 && choice('Change from the clip before', BLENDS, c.blend, (v) => { stop(); c.blend = v; change(); }), i > 0 && c.blend && slider('Length of the change (s)', c.mix, 0.1, 5, 0.1, (v) => { stop(); c.mix = v; rows(); }, change),
      ...fades(c), lookPanel(c), long, h('div', { class: 'copyrow' }, btn('Earlier', shift(-1), S), btn('Later', shift(1), S), btn('Copy it', duplicate, S), btn('Delete', remove, S))];
  }
  function lookPanel(c) {
    const [x, y] = sized(c).map((n, i) => p.size[i] / n), full = Math.min(8, Math.max(x, y) / Math.min(x, y)), now = (f) => () => { stop(); f(); commit(); panel(); seek(t); };
    return h('details', { open: looks, ontoggle: (e) => { looks = e.target.open; } }, h('summary', {}, 'Crop, turn and colours'), h('div', { class: 'fields' },
      slider('Zoom in (×)', c.zoom, 1, 8, 0.1, live(c, 'zoom'), commit), slider('Left or right', c.px * 100, -100, 100, 1, live(c, 'px', 100), commit), slider('Up or down', c.py * 100, -100, 100, 1, live(c, 'py', 100), commit),
      h('div', { class: 'copyrow' }, full > 1.005 && btn('No black borders', now(() => { c.zoom = full; }), S), btn('Turn', now(() => { c.turn = (c.turn + 90) % 360; }), S), btn('Mirror', now(() => { c.flip = !c.flip; }), S)),
      slider('Brightness (%)', c.light, 0, 200, 1, live(c, 'light'), commit), slider('Contrast (%)', c.contrast, 0, 200, 1, live(c, 'contrast'), commit), slider('Saturation (%)', c.color, 0, 200, 1, live(c, 'color'), commit),
      h('div', { class: 'copyrow' }, btn('As it was', now(() => { Object.assign(c, PLAIN); }), S))));
  }
  const soundPanel = (o) => { const times = stay(o, (x) => { commit(); times.forEach((el) => el.fill()); seek(x); }); return [title(`Sound: ${o.src.f.name}`), h('div', { class: 'row' }, times), loud(o), ...fades(o), h('div', { class: 'copyrow' }, btn('Copy it', duplicate, S), btn('Delete', remove, S))]; };
  const musicPanel = (m) => [title(`Music: ${m.src.f.name}`), loud(m), tickBox('Start again until the video ends', m.again, (on) => { stop(); m.again = on; commit(); }), tickBox('Quieter while something else has sound', m.duck, (on) => { stop(); m.duck = on; commit(); }), h('div', { class: 'copyrow' }, btn('Delete', remove, S))];
  function panel() {
    const label = (el) => el.closest('.field')?.querySelector('.label')?.textContent ?? el.textContent, was = pane.contains(document.activeElement) && label(document.activeElement);
    pane.replaceChildren(...(b.sel ? [b.side] : pick === 'music' ? musicPanel(p.music) : p.sounds.includes(pick) ? soundPanel(pick) : pick ? clipPanel(pick) : [h('small', { class: 'muted' }, 'Click on something in the timeline to change it. Drag it to move it, and its edges to shorten it.')]).filter(Boolean));
    form.querySelector('select').value = p.shape;
    if (was) [...pane.querySelectorAll('button, select, input')].find((x) => label(x) === was)?.focus({ preventScroll: true });
  }

  /* ---------- saving ---------- */
  const form = choice('Shape of the picture', SHAPES, '', (v) => { p.shape = v; commit(); show(); }), opening = h('small', { class: 'muted', role: 'status' });
  const bar = h('progress', { max: 1, value: 0, 'aria-label': 'Progress' }), info = h('small', { class: 'muted', role: 'status' }), busy = h('div', { class: 'fields', hidden: true }, bar, h('div', { class: 'copyrow' }, btn('Stop', () => job?.abort(), S)));
  const short = choice('Size', [['0', 'Full size'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']], '0', () => {}), speed = choice('Pictures per second', ['5', '10', '12.5', '20', '25'], '10', () => {}), val = (x) => x.querySelector('select').value;
  const kind = choice('Save as', [['mp4', 'MP4'], ['webm', 'WebM'], ['gif', 'GIF, without sound']], 'mp4', (v) => { speed.hidden = v !== 'gif'; short.querySelector('select').value = v === 'gif' ? '360' : '0'; });
  speed.hidden = true;
  const used = () => parts(p).concat(p.music ? [p.music] : []).map((x) => x.src.f), name = () => (p.clips[0] ? base(p.clips[0].src.f.name) : 'video');
  const make = (label, then, cls) => btn(label, async () => {
    stop(); show(); err.hidden = true;
    if (!p.clips.length) { problem({ message: 'Add a video or a picture first.' }); return; }
    const { signal } = job = new AbortController();
    saves.forEach((x) => { x.disabled = true; }); busy.hidden = false; bar.value = 0; info.textContent = 'Starting…';
    try {
      const r = await render(copy(p), { kind: val(kind), short: +val(short), ...(val(kind) === 'gif' && { fps: +val(speed) }), name: `${name()}-edited` }, { signal, progress: (x, text) => { bar.value = x; info.textContent = text; } });
      if (gone) return;
      info.textContent = r ? [`${r.file.info}, ${size(r.file.size)}`, ...r.notes].join('. ') : 'Stopped.';
      if (r) then(r.file);
    } catch (e) { info.textContent = ''; if (!gone) problem(await blame(e, used())); } finally { job = null; busy.hidden = true; saves.forEach((x) => { x.disabled = false; }); }
  }, { class: cls }), saves = [make('Save', save, 'btn main'), make('Use in…', handOn, 'btn')];
  const saveProject = async () => { stop(); show(); err.hidden = true; try { save(await projectFile(p, name())); } catch (e) { problem(await blame(e, used())); } };

  page.append(
    h('div', { class: 'bar' }, adds, h('span', { class: 'sep' }), btn('Cut here', cut, { ...S, title: 'S' }), btn('Delete', remove, S), h('span', { class: 'sep' }), btn('Undo', () => hist.undo(), S), btn('Redo', () => hist.redo(), S), inputs),
    h('div', { class: 'split' },
      h('div', { class: 'studio' }, b.el, h('div', { class: 'bar' }, go, clockEl, h('span', { class: 'sep' }), btn('−', () => setZoom(zoom / 1.6), { ...S, 'aria-label': 'Show more of the timeline' }), btn('Fit', () => setZoom(1), S), btn('+', () => setZoom(zoom * 1.6), { ...S, 'aria-label': 'Show the timeline closer' })), line),
      h('div', { class: 'side' }, pane, h('hr'), form, kind, short, speed, h('div', { class: 'copyrow' }, saves), busy, info, h('hr'),
        h('small', { class: 'muted' }, 'Your edit is kept when you leave this page. A project file holds it with all its videos, pictures and sounds.'), h('div', { class: 'copyrow' }, btn('Save project', saveProject, S), other, btn('New video', act(() => replace(copy(NEW))), S)))));
  keys(page, hist, { duplicate, remove });
  page.addEventListener('keydown', (e) => { if (e.ctrlKey || e.altKey || e.target.matches('textarea, input, select, summary, .btn')) return; if (e.key === ' ') { e.preventDefault(); play(); } else if (e.key.toLowerCase() === 's') cut(); });
  page.ondragover = (e) => e.preventDefault();
  page.ondrop = async (e) => { e.preventDefault(); e.stopPropagation(); take(await dropped(e.dataTransfer)); };
  const eye = new ResizeObserver(() => { if (!held) rows(); }); eye.observe(line);
  root.append(err, opening, ask, drop, page); panel();
  const unpaste = onPaste((l) => take(l));
  // The edit from the last time comes back by itself. With files in hand it is not clear what is wanted, so it asks.
  // It also asks when a file is missing, because its drive may only be unplugged, and any change would keep the edit without it.
  // And it asks when the app crashed soon after the edit came back, because an edit that is too much for this PC would do that each time.
  const STUCK = 'video-editor-opening', calm = () => settings.set(STUCK, false);
  async function again(then) {
    const bad = []; ask.replaceChildren(); drop.hidden = true; wait(true); settings.set(STUCK, true);
    try { const x = await load(then, bad); if (gone) return null; replace(x); reshape(p); past.reset(); open(); changed(); setTimeout(calm, 8000); } catch (e) { calm(); drop.hidden = false; problem(e); return null; } finally { wait(false); }
    if (bad.length) problem({ message: bad.join(' ') });
    return bad;
  }
  addEventListener('pagehide', calm); // the window was closed, which is no crash
  inTurn(async () => {
    const then = await kept().catch((e) => { console.warn(e); return null; }), stuck = settings.get(STUCK, false), lost = then?.media.filter((x) => !x.file).map((x) => `"${x.name}"`) ?? [];
    if (gone) return;
    const mine = early, add = async () => { const bad = then ? await again(then) : []; if (bad && mine.length) await bringAll(mine, '', bad); }; early = null; opening.textContent = '';
    if (!then || !(files.length || stuck || lost.length)) return add();
    const why = lost.length ? `BaiserKit can't find these files of your last edit: ${lost.slice(0, 5).join(', ')}${lost.length > 5 ? ` and ${lost.length - 5} more` : ''}. If they are on a drive that is not connected, connect it and open this page again.` : stuck ? 'BaiserKit closed while your last edit was opening.' : 'Your last edit is still here.';
    ask.append(h('span', {}, `${why} A new video replaces the edit.`),
      btn(mine.length ? 'Add to the last edit' : lost.length ? 'Open without these files' : 'Open the last edit', () => inTurn(add), S),
      btn('Start a new video', () => { ask.replaceChildren(); if (mine.length) take(mine); }, S));
  });
  return () => { stop(); gone = true; calm(); removeEventListener('pagehide', calm); job?.abort(); eye.disconnect(); unpaste(); [...players.values(), ...idle, tape].forEach((d) => { d.src = null; d.el.removeAttribute('src'); d.el.load(); }); audio?.close(); urls.forEach((u) => URL.revokeObjectURL(u)); };
}
