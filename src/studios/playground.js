// HTML, CSS and JavaScript playgrounds. The user's code runs in a sandboxed frame on its own origin (app://play).
import { btn, copy, file, h, save, store } from '../lib.js';

const START = {
  html: { html: '<main>\n  <h1>Hello</h1>\n  <button>Press me</button>\n  <p id="n">0</p>\n</main>', css: 'main { font-family: system-ui; text-align: center; padding: 2rem; }\nbutton { padding: .6rem 1.2rem; }', js: "let n = 0;\ndocument.querySelector('button').onclick = () => {\n  document.querySelector('#n').textContent = ++n;\n  console.log('pressed', n);\n};" },
  css: { html: '<div class="card">\n  <h2>A small card</h2>\n  <p>Change the CSS and watch it move.</p>\n  <a href="#">A link</a>\n</div>', css: 'body { display: grid; place-items: center; min-height: 90vh; background: #eef; font-family: system-ui; }\n.card { max-width: 280px; padding: 1.5rem; background: #fff; border-radius: 14px; box-shadow: 0 12px 30px #0002; }', js: '' },
  js: { html: '', css: '', js: "const words = ['tea', 'coffee', 'water'];\nconst sizes = words.map((w) => ({ word: w, letters: w.length }));\nconsole.table(sizes);\nconsole.log('Longest:', sizes.toSorted((a, b) => b.letters - a.letters)[0].word);" },
};
// The frame may not open windows of its own over the app, so alert and the like go to the console.
const HOOK = `<script>(()=>{const show=(x)=>{if(typeof x==='string')return x;if(x instanceof Error)return x.stack||String(x);if(typeof x==='function'||typeof x==='symbol'||x===undefined)return String(x);try{const seen=new WeakSet();return JSON.stringify(x,(k,v)=>{if(typeof v==='bigint')return v+'n';if(v&&typeof v==='object'){if(seen.has(v))return '[circular]';seen.add(v)}return v},2)}catch{return String(x)}};
const send=(kind,args)=>parent.postMessage({kind,text:args.map(show).join(' ')},'*');for(const k of ['log','info','warn','error','debug','table','dir'])console[k]=(...a)=>send(k,a);console.clear=()=>send('clear',[]);window.alert=(x='')=>send('info',['alert: '+show(x)]);window.confirm=(x='')=>{send('info',['confirm: '+show(x)+' → true']);return true};window.prompt=(x='',v='')=>{send('info',['prompt: '+show(x)+' → '+v]);return String(v)};
addEventListener('error',(e)=>send('error',[e.message+(e.lineno?' (line '+e.lineno+')':'')]));addEventListener('unhandledrejection',(e)=>send('error',['Unhandled: '+show(e.reason)]))})()<\/script>`;
const page = (v, hook = '') => `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Playground</title>\n${hook}<style>\n${v.css}\n</style>\n</head>\n<body>\n${v.html}\n<script>\n${v.js.replace(/<\/script/gi, '<\\/script')}\n</script>\n</body>\n</html>`;

export const playground = (kind) => (root) => {
  const key = `play-${kind}`;
  const saved = Object.entries(store.get(key, {})).filter(([k, x]) => typeof x === 'string' && Object.hasOwn(START[kind], k)), v = { ...START[kind], ...Object.fromEntries(saved) };
  const tabs = kind === 'html' ? ['html', 'css', 'js'] : kind === 'css' ? ['css', 'html'] : ['js'];
  let tab = tabs[0], frame, timer;
  const ta = h('textarea', { 'aria-label': 'Code', style: { minHeight: '64vh' }, spellcheck: false });
  const out = h('div', { class: 'text-out', style: { minHeight: kind === 'js' ? '64vh' : '7rem', maxHeight: kind === 'js' ? '64vh' : '12rem' }, role: 'log', 'aria-label': 'Console' });
  const hold = h('div', { style: { display: 'grid', gap: '.6rem', alignContent: 'start' } });
  const onmsg = (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    if (e.data?.play === 'ready') { frame.contentWindow.postMessage({ html: page(v, HOOK) }, '*'); return; }
    if (e.data?.kind === 'clear') { out.replaceChildren(); return; }
    if (typeof e.data?.text !== 'string') return;
    if (out.childElementCount > 500) out.firstElementChild.remove();
    out.append(h('div', { style: { color: e.data.kind === 'error' ? 'var(--bad)' : e.data.kind === 'warn' ? 'var(--gold)' : '' } }, e.data.text.slice(0, 20000)));
    out.scrollTop = out.scrollHeight;
  };
  addEventListener('message', onmsg);
  const run = () => {
    clearTimeout(timer);
    out.replaceChildren();
    frame = h('iframe', { class: 'frame-out', title: 'Your page', src: 'app://play/', sandbox: 'allow-scripts', style: kind === 'js' ? { height: '0', minHeight: '0', border: '0', position: 'absolute', visibility: 'hidden' } : { minHeight: '50vh' } });
    hold.replaceChildren(frame, h('span', { class: 'kicker' }, 'CONSOLE'), out);
  };
  const show = (t) => { tab = t; ta.value = v[t]; bar.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === t)); };
  ta.oninput = () => { v[tab] = ta.value; store.set(key, v); if (kind !== 'js') { clearTimeout(timer); timer = setTimeout(run, 500); } };
  ta.onkeydown = (e) => { if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); run(); } };
  const tabBtn = (t) => { const b = btn(t === 'js' ? 'JavaScript' : t.toUpperCase(), () => show(t), { class: 'btn small' }); b.dataset.tab = t; return b; };
  const bar = h('div', { class: 'bar' }, tabs.length > 1 && tabs.map(tabBtn), h('span', { class: 'sep' }), btn('Run (Ctrl+Enter)', run, { class: 'btn main small' }),
    btn('Copy', () => copy(ta.value), { class: 'btn small' }), btn(kind === 'js' ? 'Save .js' : 'Save page', () => save(kind === 'js' ? file(v.js, 'script.js') : file(page(v), 'page.html')), { class: 'btn small' }),
    btn('Start over', () => { Object.assign(v, START[kind]); store.set(key, v); show(tab); run(); }, { class: 'btn small' }));
  root.append(h('div', { class: 'studio' }, bar, h('div', { class: 'half' }, ta, hold)));
  // Code from last time waits for the button. It may be what froze the page.
  show(tab); if (saved.some(([k, x]) => x !== START[kind][k])) hold.replaceChildren(h('div', { class: 'empty' }, 'This is your code from last time. Press Run to start it.')); else run();
  return () => { clearTimeout(timer); removeEventListener('message', onmsg); };
};
