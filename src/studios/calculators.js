// The keypad calculator and the notebook with variables and a graph.
import { btn, copy, h, sig, store } from '../lib.js';
import { compile, evaluate, NAMES } from '../calc.js';

export function calculator(root) {
  let ans = 0, mem = 0, degrees = true;
  const line = h('input', { type: 'text', class: 'calc-line', spellcheck: false, 'aria-label': 'Calculation', placeholder: '0' });
  const out = h('div', { class: 'calc-out', role: 'status' });
  const hist = h('div', { class: 'filelist', style: { maxHeight: '60vh' } });
  const calc = () => evaluate(line.value, { ans, Ans: ans }, { degrees });
  const preview = () => { try { out.textContent = line.value.trim() ? `= ${sig(calc())}` : ''; } catch { out.textContent = ''; } };
  const equals = () => {
    if (!line.value.trim()) return;
    try {
      const r = calc(), src = line.value;
      hist.prepend(h('button', { type: 'button', class: 'btn', style: { justifyContent: 'space-between' }, title: 'Use this result', onclick: () => put(String(r)) }, h('span', { class: 'muted' }, src), h('b', {}, sig(r))));
      ans = r; line.value = String(+r.toPrecision(14)); out.textContent = `${src} =`;
    } catch (e) { out.textContent = e.message; }
    line.focus();
  };
  const put = (s) => { const a = line.selectionStart, b = line.selectionEnd; line.setRangeText(s, a, b, 'end'); preview(); line.focus(); };
  const KEYS = [['sin(', 'sin'], ['cos(', 'cos'], ['tan(', 'tan'], ['pi', 'π'], ['e', 'e'],
    ['asin(', 'sin⁻¹'], ['acos(', 'cos⁻¹'], ['atan(', 'tan⁻¹'], ['ln(', 'ln'], ['log(', 'log'],
    ['^2', 'x²'], ['^', 'xʸ'], ['sqrt(', '√'], ['!', 'n!'], ['%', '%'],
    ['7'], ['8'], ['9'], ['('], [')'], ['4'], ['5'], ['6'], ['*', '×'], ['/', '÷'], ['1'], ['2'], ['3'], ['+'], ['-', '−'], ['0'], ['.'], ['ans', 'Ans']];
  const pad = h('div', { class: 'calc-pad' }, KEYS.map(([k, l]) => btn(l ?? k, () => put(k), { class: /^\d$/.test(k) ? 'btn on' : 'btn' })),
    btn('⌫', () => { const a = line.selectionStart; if (a) line.setRangeText('', a === line.selectionEnd ? a - 1 : a, line.selectionEnd, 'end'); preview(); line.focus(); }, { 'aria-label': 'Delete one character' }), btn('=', equals, { class: 'btn main' }));
  const mode = btn('Degrees', () => { degrees = !degrees; mode.textContent = degrees ? 'Degrees' : 'Radians'; preview(); }, { class: 'btn small' });
  const memo = h('span', { class: 'mono muted' });
  const M = (f) => () => { try { const r = line.value.trim() ? calc() : 0; mem = f(r); } catch (e) { out.textContent = e.message; } memo.textContent = mem ? `M = ${sig(mem)}` : ''; };
  line.oninput = preview;
  line.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); equals(); } else if (e.key === 'Escape') { line.value = ''; preview(); } };
  root.append(h('div', { class: 'split' }, h('div', { class: 'panel studio' }, line, out,
    h('div', { class: 'bar' }, mode, btn('Clear', () => { line.value = ''; preview(); line.focus(); }, { class: 'btn small' }), h('span', { class: 'sep' }), btn('MC', M(() => 0), { class: 'btn small' }), btn('MR', () => put(String(mem)), { class: 'btn small' }), btn('M+', M((r) => mem + r), { class: 'btn small' }), btn('M−', M((r) => mem - r), { class: 'btn small' }), memo), pad),
  h('div', { class: 'panel studio' }, h('span', { class: 'kicker' }, 'HISTORY'), hist)));
  line.focus();
}

const START = '# One calculation per line. Name a result to use it again.\nprice = 48\ntax = 21%\ntotal = price * (1 + tax)\ntotal / 3\n\n# A function of x is drawn below.\nf(x) = sin(x) * x\ng(x) = x^2 / 10';
export function notebook(root) {
  const area = h('textarea', { spellcheck: false, value: store.get('calc-notebook', START), 'aria-label': 'Calculations', style: { minHeight: '46vh' } });
  const res = h('pre', { class: 'text-out', style: { minHeight: '46vh', maxHeight: 'none', whiteSpace: 'pre', textAlign: 'right' }, 'aria-label': 'Results' });
  const cv = h('canvas', { width: 1200, height: 520, style: { width: '100%', cursor: 'grab', touchAction: 'none' }, role: 'img', 'aria-label': 'Graph' });
  const at = h('span', { class: 'mono muted' });
  let degrees = false, fns = [], view = { x: 0, y: 0, k: 60 };
  const deg = h('input', { type: 'checkbox', onchange: () => { degrees = deg.checked; run(); } });
  function run() {
    store.set('calc-notebook', area.value);
    const vars = {}; fns = [];
    res.textContent = area.value.split('\n').map((raw) => {
      const s = raw.replace(/#.*/, '').trim();
      if (!s) return '';
      try {
        const fn = s.match(/^([a-z]\w*)\s*\(\s*x\s*\)\s*=\s*(.+)$/i), set = s.match(/^([a-z_]\w*)\s*=\s*([^=].*)$/i);
        if (fn || (!set && /\bx\b/.test(s) && !('x' in vars))) {
          const f = compile(fn ? fn[2] : s, { degrees }), scope = { ...vars };
          f({ ...scope, x: 1 }); // reports unknown names now, not while drawing
          fns.push({ name: fn ? fn[1] : 'y', f: (x) => { try { return f({ ...scope, x }); } catch { return NaN; } } });
          return `graph ${fns.length}`;
        }
        if (set && NAMES.includes(set[1].toLowerCase())) return `${set[1]} is taken`;
        const v = evaluate(set ? set[2] : s, vars, { degrees });
        if (set) vars[set[1]] = v; else vars.ans = v;
        return sig(v);
      } catch (e) { return `⚠ ${e.message}`; }
    }).join('\n');
    plot();
  }
  const COLORS = ['#d92b6b', '#3f8fd2', '#c98a1b', '#2f9e6e', '#8a63d2'];
  function plot() {
    const g = cv.getContext('2d'), { width: w, height: ht } = cv, { x: ox, y: oy, k } = view;
    const X = (x) => w / 2 + (x - ox) * k, Y = (y) => ht / 2 - (y - oy) * k;
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, ht);
    const p = 10 ** Math.floor(Math.log10(90 / k)), step = [1, 2, 5, 10].map((m) => m * p).find((m) => m * k >= 60);
    g.font = '20px "JetBrains Mono", monospace'; g.lineWidth = 1;
    for (let x = Math.ceil((ox - w / 2 / k) / step) * step; X(x) < w; x += step) { g.strokeStyle = Math.abs(x) < step / 2 ? '#77757f' : '#e6e3dc'; g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), ht); g.stroke(); g.fillStyle = '#56555d'; g.fillText(sig(+x.toPrecision(6)), X(x) + 4, ht - 8); }
    for (let y = Math.ceil((oy - ht / 2 / k) / step) * step; Y(y) > 0; y += step) { g.strokeStyle = Math.abs(y) < step / 2 ? '#77757f' : '#e6e3dc'; g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(w, Y(y)); g.stroke(); g.fillStyle = '#56555d'; g.fillText(sig(+y.toPrecision(6)), 6, Y(y) - 5); }
    fns.forEach(({ name, f }, i) => {
      g.strokeStyle = g.fillStyle = COLORS[i % COLORS.length]; g.lineWidth = 3.5; g.beginPath();
      let last = NaN;
      for (let px = 0; px <= w; px++) {
        const y = Y(f(ox + (px - w / 2) / k));
        if (!Number.isFinite(y) || Math.abs(y) > 1e6) { last = NaN; continue; }
        if (Number.isFinite(last) && Math.abs(y - last) < ht * 2) g.lineTo(px, y); else g.moveTo(px, y);
        last = y;
      }
      g.stroke(); g.fillText(name, w - 60, 34 + i * 28);
    });
  }
  const zoom = (f) => { view.k = Math.min(1e6, Math.max(1e-4, view.k * f)); plot(); };
  const scale = () => cv.width / cv.clientWidth;
  cv.onwheel = (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); };
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); const s = { ...view }, sx = e.clientX, sy = e.clientY; cv.onpointerup = () => { cv.onpointerup = null; }; cv.dataset.drag = '1'; drag = (ev) => { view.x = s.x - ((ev.clientX - sx) * scale()) / view.k; view.y = s.y + ((ev.clientY - sy) * scale()) / view.k; plot(); }; };
  let drag = null;
  cv.onlostpointercapture = () => { drag = null; };
  cv.onpointermove = (e) => { drag?.(e); const x = view.x + (e.offsetX * scale() - cv.width / 2) / view.k; at.textContent = `x = ${sig(+x.toPrecision(4))}${fns.map((f) => ` · ${f.name} = ${sig(+f.f(x).toPrecision(6))}`).join('')}`; };
  area.oninput = run;
  root.append(h('div', { class: 'studio' }, h('div', { class: 'bar' }, h('label', {}, deg, 'Angles in degrees'), btn('Copy results', () => copy(area.value.split('\n').map((l, i) => `${l}${res.textContent.split('\n')[i] ? `  = ${res.textContent.split('\n')[i]}` : ''}`).join('\n')), { class: 'btn small' }), btn('Start over', () => { area.value = START; run(); }, { class: 'btn small' })),
    h('div', { class: 'split', style: { gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)' } }, area, res),
    h('div', { class: 'bar' }, btn('Zoom in', () => zoom(1.4), { class: 'btn small' }), btn('Zoom out', () => zoom(1 / 1.4), { class: 'btn small' }), btn('Centre', () => { view = { x: 0, y: 0, k: 60 }; plot(); }, { class: 'btn small' }), at), cv));
  run();
}
