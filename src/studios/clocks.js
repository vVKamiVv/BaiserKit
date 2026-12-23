// Clocks, timers and the metronome. Times come from the system clock, so a slow tick never adds up to an error.
import { btn, clock, h, range, store, toast } from '../lib.js';

const face = (text) => h('div', { class: 'clock-face', role: 'timer' }, text);
const panel = (...kids) => h('div', { class: 'panel studio', style: { justifyItems: 'center', textAlign: 'center', paddingBlock: '2rem' } }, kids);
const numIn = (label, value, min, max) => { const i = h('input', { type: 'number', value, min, max, step: 1, style: { width: '6rem' } }); return { el: h('label', {}, label, i), get value() { return Math.min(max, Math.max(min, +i.value || 0)); }, set value(v) { i.value = v; } }; };

let ac;
const audio = () => { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); return ac; };
function beep(freq, at = 0, dur = 0.15, vol = 0.3) {
  const c = audio(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur);
}
const chime = () => [0, 0.2, 0.4].forEach((t) => beep(880, t));

export const world = (zones, here) => (root) => {
  let list = store.get('clock-zones', [...new Set([here, 'America/New_York', 'Europe/London', 'Asia/Tokyo', 'Australia/Sydney'])]).filter((z) => zones.includes(z));
  const grid = h('div', { class: 'grid' });
  const sel = h('select', { 'aria-label': 'City or zone' }, zones.map((z) => h('option', { value: z }, z.replace(/_/g, ' '))));
  sel.value = 'Asia/Seoul';
  const draw = () => {
    store.set('clock-zones', list);
    grid.replaceChildren(...list.map((z) => h('div', { class: 'card', 'data-z': z }, h('strong', {}, z.split('/').pop().replace(/_/g, ' ')), h('b', { style: { font: '700 1.45rem var(--mono)', whiteSpace: 'nowrap' } }), h('span', {}),
      h('button', { type: 'button', class: 'icon-btn', style: { position: 'absolute', right: '.3rem', top: '.3rem' }, 'aria-label': `Remove ${z}`, onclick: () => { list = list.filter((x) => x !== z); draw(); } }, '×'))));
    tick();
  };
  const tick = () => {
    const now = new Date();
    for (const c of grid.children) {
      const timeZone = c.dataset.z;
      c.children[1].textContent = now.toLocaleTimeString(undefined, { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit' });
      c.children[2].textContent = `${now.toLocaleDateString(undefined, { timeZone, weekday: 'short', day: 'numeric', month: 'short' })} · ${new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'shortOffset' }).formatToParts(now).find((p) => p.type === 'timeZoneName').value}`;
    }
  };
  root.append(h('div', { class: 'studio' }, h('div', { class: 'bar' }, sel, btn('Add', () => { if (!list.includes(sel.value)) list.push(sel.value); draw(); }, { class: 'btn main small' })), grid));
  draw();
  const id = setInterval(tick, 500);
  return () => clearInterval(id);
};

export function stopwatch(root) {
  let start = 0, kept = 0, on = false, laps = [];
  const f = face('00:00.00'), list = h('div', { style: { width: 'min(26rem, 100%)' } });
  const now = () => kept + (on ? performance.now() - start : 0);
  const show = (ms) => { const s = Math.floor(ms / 1000), p = (x) => String(x).padStart(2, '0'); return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}.${p(Math.floor(ms / 10) % 100)}`; };
  const go = btn('Start', () => { if (on) kept = now(); else start = performance.now(); on = !on; draw(); }, { class: 'btn main' });
  const lap = btn('Lap', () => { laps.unshift(now()); draw(); });
  const reset = btn('Reset', () => { on = false; kept = 0; laps = []; draw(); });
  const draw = () => {
    f.textContent = show(now());
    go.textContent = on ? 'Stop' : kept ? 'Go on' : 'Start';
    lap.disabled = !on;
    list.replaceChildren(laps.length ? h('table', { class: 'table mono' }, h('tbody', {}, laps.map((t, i) => h('tr', {}, h('td', {}, `Lap ${laps.length - i}`), h('td', {}, show(t - (laps[i + 1] ?? 0))), h('td', { class: 'muted' }, show(t)))))) : '');
  };
  root.append(panel(f, h('div', { class: 'bar' }, go, lap, reset), list));
  draw();
  const id = setInterval(() => { if (on) f.textContent = show(now()); }, 33);
  return () => clearInterval(id);
}

// Counts down and calls done() once. Shared by the timer and the pomodoro.
function runner(onTick, done) {
  let end = 0, left = 0, id = 0;
  const stop = () => { clearInterval(id); id = 0; };
  const tick = () => { left = Math.max(0, end - Date.now()); onTick(left / 1000); if (!left) { stop(); done(); } };
  return {
    set: (s) => { stop(); left = s * 1000; onTick(s); },
    start: () => { if (id || !left) return; audio(); end = Date.now() + left; id = setInterval(tick, 200); tick(); },
    pause: () => { if (id) { left = Math.max(0, end - Date.now()); stop(); } },
    stop, get on() { return id !== 0; }, get left() { return left; },
  };
}
const shown = (s) => clock(Math.ceil(s));

export function timer(root) {
  let ring = 0;
  const f = face('05:00');
  const H = numIn('Hours', 0, 0, 99), M = numIn('Minutes', 5, 0, 599), S = numIn('Seconds', 0, 0, 59);
  const quiet = () => { clearInterval(ring); ring = 0; f.classList.remove('ring'); };
  const t = runner((s) => { f.textContent = shown(s); }, () => { f.classList.add('ring'); chime(); let n = 0; ring = setInterval(() => { chime(); if (++n > 30) quiet(); draw(); }, 1200); draw(); });
  const total = () => H.value * 3600 + M.value * 60 + S.value;
  const go = btn('Start', () => { if (ring) { quiet(); t.set(total()); } else if (t.on) t.pause(); else { if (!t.left) t.set(total()); t.start(); } draw(); }, { class: 'btn main' });
  const reset = btn('Reset', () => { quiet(); t.set(total()); draw(); });
  const draw = () => { go.textContent = ring ? 'Stop ringing' : t.on ? 'Pause' : 'Start'; };
  root.append(panel(f, h('div', { class: 'bar' }, go, reset),
    h('div', { class: 'bar', oninput: () => { quiet(); t.set(total()); draw(); } }, H.el, M.el, S.el),
    h('div', { class: 'bar' }, [1, 3, 5, 10, 15, 30, 60].map((m) => btn(`${m} min`, () => { quiet(); H.value = 0; M.value = m; S.value = 0; t.set(total()); t.start(); draw(); }, { class: 'btn small' }))),
    h('small', { class: 'muted' }, 'Stay on this page while the timer runs. You can minimise the window.')));
  t.set(total());
  return () => { quiet(); t.stop(); };
}

export function pomodoro(root) {
  const f = face('25:00'), what = h('div', { class: 'kicker' });
  const W = numIn('Work', 25, 1, 180), B = numIn('Break', 5, 1, 60), L = numIn('Long break', 15, 1, 120);
  let done = 0, work = true;
  const len = () => (work ? W.value : done % 4 === 0 ? L.value : B.value) * 60;
  const name = () => (work ? `WORK · BLOCK ${done + 1}` : done % 4 === 0 ? 'LONG BREAK' : 'SHORT BREAK');
  const draw = () => { what.textContent = name(); go.textContent = t.on ? 'Pause' : 'Start'; };
  const next = () => { if (work) done++; work = !work; t.set(len()); };
  const t = runner((s) => { f.textContent = shown(s); }, () => { chime(); next(); t.start(); draw(); toast(work ? 'Back to work' : 'Time for a break'); });
  const go = btn('Start', () => { if (t.on) t.pause(); else t.start(); draw(); }, { class: 'btn main' });
  root.append(panel(what, f, h('div', { class: 'bar' }, go, btn('Skip', () => { const on = t.on; next(); if (on) t.start(); draw(); }), btn('Start over', () => { done = 0; work = true; t.set(len()); draw(); })),
    h('div', { class: 'bar', oninput: () => { if (!t.on) { t.set(len()); draw(); } } }, W.el, B.el, L.el), h('small', { class: 'muted' }, 'Lengths are in minutes. Every fourth break is a long one.')));
  t.set(len()); draw();
  return () => t.stop();
}

export function countdown(root) {
  const saved = store.get('countdown', { name: 'New year', at: `${new Date().getFullYear() + 1}-01-01T00:00` });
  const f = face(''), title = h('h2', {}), more = h('p', { class: 'muted' });
  const name = h('input', { type: 'text', value: saved.name, 'aria-label': 'Name' }), at = h('input', { type: 'datetime-local', value: saved.at, 'aria-label': 'Date and time' });
  const tick = () => {
    const d = new Date(at.value), s = Math.floor(Math.abs(d - Date.now()) / 1000), p = (x) => String(x).padStart(2, '0');
    title.textContent = name.value;
    if (Number.isNaN(+d)) { f.textContent = '–'; more.textContent = 'Choose a date.'; return; }
    f.textContent = `${Math.floor(s / 86400)}d ${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
    more.textContent = `${d > Date.now() ? 'until' : 'since'} ${d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}`;
  };
  root.append(panel(title, f, more, h('div', { class: 'row', oninput: () => { store.set('countdown', { name: name.value, at: at.value }); tick(); } }, name, at)));
  tick();
  const id = setInterval(tick, 250);
  return () => clearInterval(id);
}

export function metronome(root) {
  let bpm = 100, beats = 4, on = false, next = 0, n = 0, id = 0, taps = [];
  const f = face('100'), dots = h('div', { class: 'bar', style: { justifyContent: 'center' } });
  const set = (v) => { bpm = Math.min(260, Math.max(30, Math.round(v))); slider.value = bpm; f.textContent = bpm; };
  const slider = h('input', { type: 'range', min: 30, max: 260, 'aria-label': 'Beats per minute', style: { width: 'min(26rem, 80vw)' }, oninput: () => set(+slider.value) });
  slider.value = bpm;
  const draw = () => dots.replaceChildren(...range(beats, () => h('span', { class: 'star', style: { width: '22px', height: '22px', opacity: 0.25 } })));
  // Clicks are booked ahead on the audio clock, because timers alone are too uneven for a beat.
  const book = () => {
    const c = audio();
    if (next < c.currentTime) next = c.currentTime; // the timer slept, so skip the beats that are over
    while (next < c.currentTime + 0.15) {
      const i = n++ % beats, wait = Math.max(0, next - c.currentTime);
      beep(i === 0 ? 1500 : 1000, wait, 0.05, 0.6);
      setTimeout(() => { [...dots.children].forEach((d, k) => { d.style.opacity = on && k === i ? 1 : 0.25; }); }, wait * 1000);
      next += 60 / bpm;
    }
  };
  const go = btn('Start', () => { on = !on; clearInterval(id); if (on) { n = 0; next = audio().currentTime + 0.05; id = setInterval(book, 25); } else draw(); go.textContent = on ? 'Stop' : 'Start'; }, { class: 'btn main' });
  const tap = btn('Tap the beat', () => { const t = performance.now(); if (t - (taps.at(-1) ?? 0) > 2500) taps = []; taps.push(t); taps = taps.slice(-8); if (taps.length > 1) set(60000 / ((taps.at(-1) - taps[0]) / (taps.length - 1))); });
  const sel = h('select', { onchange: () => { beats = +sel.value; n = 0; draw(); } }, range(8, (i) => h('option', { value: i + 1, selected: i === 3 }, i + 1)));
  root.append(panel(h('div', { class: 'kicker' }, 'BEATS PER MINUTE'), f, dots, slider, h('div', { class: 'bar' }, btn('−1', () => set(bpm - 1)), go, btn('+1', () => set(bpm + 1)), tap, h('label', {}, 'Beats per bar', sel))));
  draw();
  return () => { on = false; clearInterval(id); };
}
