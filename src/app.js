import { catOf, cats, tools } from './registry.js';
import { btn, fromDisk, h, markdown, size, store, toast } from './lib.js';
import { accepts, dropped, dropZone, mountForm } from './form.js';
import './tools/images.js';
import './tools/frames.js';
import './tools/pdf.js';
import './tools/data.js';
import './tools/developer.js';
import './tools/text.js';
import './tools/design.js';
import './tools/files.js';
import './tools/binary.js';
import './tools/project.js';
import './tools/japanese.js';
import './tools/compare.js';
import './tools/utilities.js';
import './tools/business.js';
import './tools/social.js';
import './tools/security.js';
import './tools/media.js';

const $ = (id) => document.getElementById(id);
const main = $('main');
const all = [...tools.values()];
const START = ['photo-editor', 'image-compress', 'image-convert', 'pdf-editor', 'pdf-merge', 'pdf-compress', 'screenshot-studio', 'csv-studio', 'json-formatter', 'password-generator', 'qr-generator', 'invoice-generator'];

/* ---------- theme ---------- */
function setSkin(want) {
  const skin = want === 'paper' ? want : 'nocturne';
  document.documentElement.dataset.skin = skin;
  store.set('skin', skin);
  $('theme').textContent = `THEME: ${skin.toUpperCase()}`;
  $('theme').setAttribute('aria-label', `Theme: ${skin}. Switch to ${skin === 'paper' ? 'nocturne' : 'paper'}.`);
  window.desk?.titlebar(...(skin === 'paper' ? ['#f4f1ea', '#111114'] : ['#080a12', '#eef1f8']));
}
$('theme').onclick = () => setSkin(document.documentElement.dataset.skin === 'paper' ? 'nocturne' : 'paper');
setSkin(store.get('skin', 'nocturne'));

/* ---------- favourites and recent ---------- */
const favs = () => store.get('favs', []).filter((id) => tools.has(id));
const recent = () => store.get('recent', []).filter((id) => tools.has(id));
function toggleFav(id) {
  const list = favs();
  store.set('favs', list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  drawRail();
}

/* ---------- pages ---------- */
const card = (t) => h('a', { class: 'card', href: `#/${t.id}` }, h('strong', {}, t.name), h('span', {}, t.desc), h('i', { class: 'k', lang: 'ja', 'aria-hidden': 'true', style: { fontStyle: 'normal' } }, catOf(t.cat).kanji));
const grid = (list) => h('div', { class: 'grid' }, list.map(card));
const title = (label, small) => h('h2', { class: 'section-title' }, label, small !== undefined && h('small', {}, small));
const byId = (ids) => ids.map((id) => tools.get(id)).filter(Boolean);

function drawRail() {
  const here = location.hash.slice(2);
  const cat = here.startsWith('all/') ? here.slice(4) : tools.get(here)?.cat;
  const link = (href, k, label, n, on) => h('a', { href, 'aria-current': on ? 'page' : null }, h('span', { class: 'k', lang: 'ja', 'aria-hidden': 'true' }, k), label, n !== undefined && h('span', { class: 'n' }, n));
  $('rail').replaceChildren(
    link('#/', '家', 'Home', undefined, !here), link('#/favourites', '星', 'Favourites', favs().length, here === 'favourites'), link('#/all', '箱', 'All tools', all.length, here === 'all'),
    h('hr'), ...cats.map((c) => link(`#/all/${c.id}`, c.kanji, c.name, all.filter((t) => t.cat === c.id).length, cat === c.id)));
}

let pending = [];
// Tools that can take all of these files, popular ones first. A single text also fits every text box.
export function toolsFor(files, limit = 23) {
  const words = files.length === 1 && /^text\/|json|xml|javascript|sql/.test(files[0].type), rank = new Map();
  for (const t of all) {
    const list = Object.values(t.fields ?? {}), slots = list.filter((d) => d.t === 'file' || d.t === 'files'), a = t.accept ?? slots[0]?.accept, room = t.mount || slots.some((d) => d.t === 'files') || slots.length >= files.length;
    const box = words && list.find((d) => d.t === 'area' && (!d.accept || accepts(d.accept, files[0]))), i = START.indexOf(t.id);
    if (a && a !== '*' && room && files.every((f) => accepts(a, f))) rank.set(t, i < 0 ? 99 : i);
    else if (box) rank.set(t, box.accept ? 100 : 101);
  }
  const generic = byId(['recipes', 'file-inspector', 'zip-create', 'file-hash', 'encrypt-file']);
  return [...new Set([...[...rank.keys()].sort((x, y) => rank.get(x) - rank.get(y)).slice(0, limit), ...generic])];
}
function offer(files) {
  if (!files.length) return;
  pending = files;
  const box = $('offer');
  if (!box) return;
  box.replaceChildren(title(files.length === 1 ? files[0].name : `${files.length} files`, 'Pick what to do with it'), grid(toolsFor(files)));
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function home() {
  const stat = (label, value) => h('div', { class: 'stat' }, h('dt', {}, label), h('dd', {}, value));
  main.append(
    h('section', { class: 'hero' },
      h('div', { class: 'hero-index', 'aria-hidden': 'true', lang: 'ja' }, h('b', {}, '匠'), h('i', {}, '道具箱')),
      h('div', { class: 'hero-main' }, h('h1', {}, 'Your files', h('br'), 'stay ', h('em', {}, 'here.')),
        h('p', {}, `${all.length} tools for images, PDFs, data, code, text and media. They all run on this PC, and none of them can go online.`),
        dropZone({ label: 'Drop a file to see what you can do with it', multiple: true, onfiles: offer })),
      h('dl', { class: 'hero-side', style: { margin: 0 } }, stat('TOOLS', all.length), stat('FAVOURITES', favs().length), stat('NETWORK', h('span', { id: 'network' }, 'Off')))),
    h('div', { id: 'news' }), h('div', { id: 'offer' }));
  if (favs().length) main.append(title('Favourites'), grid(byId(favs())));
  if (recent().length) main.append(title('Recent'), grid(byId(recent().slice(0, 8))));
  main.append(title('Start here'), grid(byId(START)), title('Categories'),
    h('div', { class: 'routes' }, cats.map((c) => h('a', { class: 'route', href: `#/all/${c.id}` }, h('span', { class: 'k', lang: 'ja', 'aria-hidden': 'true' }, c.kanji), h('strong', {}, c.name), h('span', { class: 'n' }, all.filter((t) => t.cat === c.id).length)))),
    h('div', { id: 'menu' }), h('div', { id: 'updates' }));
  drawMenu(); drawUpdates();
}
// The entry in the right-click menu of Windows. Only the packed app can have one, so elsewhere there is no answer.
async function drawMenu(want) {
  const on = await window.desk?.menu(want), box = $('menu');
  if (box && typeof on === 'boolean') box.replaceChildren(title('Open from Windows'), h('p', { class: 'muted' }, on ? 'Right-click a file or folder and choose "Open in BaiserKit". Windows 11 shows it under "Show more options".' : 'Right-click a file or folder, choose BaiserKit, and pick a tool for it. This adds an entry to your Windows menu, for you only.'),
    btn(on ? 'Take it out of the right-click menu' : 'Add to the right-click menu', () => drawMenu(!on)));
}
// A new version stands at the top of the home page, the switch for it at the bottom. Only the packed app can update itself, so elsewhere there is no answer.
let again, drawn = 0;
async function drawUpdates(what) {
  const s = await window.desk?.update(what), news = $('news'), mine = ++drawn;
  clearTimeout(again);
  if (s?.updated) toast(`BaiserKit is now version ${s.version}.`, 5000);
  if (!s || !news) return;
  const on = store.get('updates', false), got = s.phase === 'loading' ? s.got / s.size : null, shown = s.phase !== 'idle' && !(/found|ready/.test(s.phase) && store.get('later', '') === s.to);
  const said = s.said && h('p', { class: s.bad ? 'error' : 'muted', role: 'status' }, s.said);
  $('network').textContent = on ? 'Updates only' : 'Off';
  if (/loading|unpacking/.test(s.phase)) {
    again = setTimeout(drawUpdates, 400);
    // Only the numbers change, so that "Stop" keeps the focus.
    if (news.dataset.phase === s.phase) { if (got !== null) { news.querySelector('progress').value = got; news.querySelector('small').textContent = `${size(s.got)} of ${size(s.size)}`; } return; }
  }
  const notes = s.phase === 'found' && s.notes && await markdown(s.notes, true);
  if (mine !== drawn) return; // a newer answer is on the page by now
  news.dataset.phase = shown ? s.phase : '';
  const at = document.activeElement?.closest('#news, #updates'), tag = document.activeElement?.tagName;
  const go = (label, act, main) => btn(label, () => drawUpdates(act), { class: main ? 'btn main' : 'btn' }), later = btn('Not now', () => { store.set('later', s.to); drawUpdates(); });
  news.replaceChildren(...(!shown ? [] : {
    found: () => [title(`Version ${s.to} is out`, `You have ${s.version}`), notes && h('div', { class: 'panel news', tabindex: 0, 'aria-label': "What's new", innerHTML: notes }), said, h('div', { class: 'bar' }, go(`Download (${size(s.size)})`, 'load', true), later)],
    loading: () => [title(`Downloading version ${s.to}`, size(s.size)), h('progress', { value: got, max: 1, 'aria-label': 'Download' }), h('div', { class: 'bar' }, go('Stop', 'stop'))],
    unpacking: () => [title(`Unpacking version ${s.to}`), h('progress', { 'aria-label': 'Unpacking' })],
    ready: () => [title(`Version ${s.to} is ready`), said, h('p', { class: 'muted' }, 'BaiserKit closes and opens again as the new version. Your favourites, recipes and settings stay.'), h('div', { class: 'bar' }, go('Restart and update', 'install', true), later)],
  }[s.phase]()).filter(Boolean));
  const box = h('input', { type: 'checkbox', checked: on, onchange: () => { store.set('updates', box.checked); drawUpdates(box.checked ? 'check' : undefined); } });
  $('updates').replaceChildren(...[title('Updates', `You have version ${s.version}`), h('label', { class: 'check' }, box, 'Look for a new version each time BaiserKit starts'),
    h('p', { class: 'muted' }, 'This is the only thing BaiserKit goes online for. It asks GitHub, which then sees your IP address, but nothing about you or your files. Nothing is downloaded before you say so.'),
    !shown && said, btn('Check now', async (e) => { e.target.textContent = 'Checking…'; store.set('later', ''); await drawUpdates('check'); if (news.firstChild) news.scrollIntoView({ block: 'center', behavior: 'smooth' }); })].filter(Boolean));
  if (at && !at.contains(document.activeElement)) at.querySelector(tag)?.focus({ preventScroll: true }); // the button that had the focus is a new one now
}
function listing(cat) {
  const c = cat && catOf(cat);
  main.append(h('header', { class: 'tool-head' }, h('span', { class: 'chip', lang: 'ja', 'aria-hidden': 'true' }, c?.kanji ?? '箱'), h('div', {}, h('h1', {}, c ? `${c.name} tools` : 'All tools'), h('p', {}, `${all.filter((t) => !c || t.cat === cat).length} tools`))));
  for (const k of c ? [c] : cats) main.append(...(c ? [] : [title(k.name)]), grid(all.filter((t) => t.cat === k.id)));
}
function favourites() {
  main.append(h('header', { class: 'tool-head' }, h('span', { class: 'chip', lang: 'ja', 'aria-hidden': 'true' }, '星'), h('div', {}, h('h1', {}, 'Favourites'))));
  main.append(favs().length ? grid(byId(favs())) : h('div', { class: 'empty' }, 'No favourites yet. Open a tool and press the star next to its name.'));
}
function toolPage(t) {
  store.set('recent', [t.id, ...recent().filter((x) => x !== t.id)].slice(0, 24));
  const c = catOf(t.cat);
  const star = h('button', { type: 'button', class: 'icon-btn fav', 'aria-label': 'Favourite', 'aria-pressed': favs().includes(t.id), onclick: () => { toggleFav(t.id); const on = favs().includes(t.id); star.setAttribute('aria-pressed', on); star.textContent = on ? '★' : '☆'; } }, favs().includes(t.id) ? '★' : '☆');
  main.append(h('header', { class: 'tool-head' }, h('span', { class: 'chip', lang: 'ja', 'aria-hidden': 'true' }, c.kanji),
    h('div', {}, h('a', { class: 'kicker', href: `#/all/${c.id}`, style: { textDecoration: 'none' } }, c.name.toUpperCase()), h('h1', {}, t.name), h('p', {}, t.desc)), star));
  const root = h('div');
  main.append(root);
  const files = pending;
  pending = [];
  return t.mount ? t.mount(root, { files }) : mountForm(t, root, { files });
}

let leave, turn = 0;
async function route() {
  const here = decodeURIComponent(location.hash.slice(2)), mine = ++turn, old = leave;
  leave = undefined;
  try { (await old)?.(); } catch (e) { console.error(e); }
  if (mine !== turn) return; // the next page is already on its way
  main.replaceChildren();
  main.scrollTop = 0;
  if (!tools.has(here)) pending = [];
  if (!here) home();
  else if (here === 'favourites') favourites();
  else if (here === 'all' || here.startsWith('all/')) listing(here.slice(4));
  else if (tools.has(here)) leave = toolPage(tools.get(here));
  else main.append(h('div', { class: 'empty' }, 'There is no such page. ', h('a', { href: '#/' }, 'Go home')));
  document.title = tools.get(here)?.name ? `${tools.get(here).name} · BaiserKit` : 'BaiserKit';
  drawRail();
  stars(!here);
}
addEventListener('hashchange', route);
document.querySelector('.skip-link').onclick = (e) => { e.preventDefault(); main.focus(); };

/* ---------- search ---------- */
const dlg = $('search'), input = $('search-input'), listEl = $('search-list');
let hits = [], at = 0, handed = null;
export function find(q, list = all) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list === all ? byId([...new Set([...recent(), ...START])]).slice(0, 12) : list;
  return list.map((t) => {
    const name = t.name.toLowerCase(), rest = `${t.id} ${t.desc} ${t.tags ?? ''} ${t.cat}`.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (name.startsWith(w)) score += 12;
      else if (name.split(/[^a-z0-9]+/).some((x) => x.startsWith(w))) score += 8;
      else if (name.includes(w)) score += 5;
      else if (rest.includes(w)) score += 2;
      else return null;
    }
    return { t, score: score - name.length / 100 };
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 40).map((x) => x.t);
}
function drawHits() {
  at = Math.min(at, Math.max(0, hits.length - 1));
  listEl.replaceChildren(...(hits.length ? hits.map((t, i) => h('li', { id: `hit${i}`, role: 'option', 'aria-selected': i === at, onclick: () => open(t) }, h('span', { class: 'k', lang: 'ja', 'aria-hidden': 'true' }, catOf(t.cat).kanji), h('strong', {}, t.name), h('span', {}, t.desc))) : [h('li', { class: 'muted' }, 'No tool matches that.')]));
  input.setAttribute('aria-activedescendant', hits.length ? `hit${at}` : '');
  listEl.children[at]?.scrollIntoView({ block: 'nearest' });
}
function open(t) {
  dlg.close();
  if (handed?.pick) { handed.pick(t); return; }
  if (handed) pending = handed.files;
  if (location.hash === `#/${t.id}`) route(); else location.hash = `#/${t.id}`;
}
// With files, only tools that can take them are listed, and the chosen one starts with them. choose: { list, label, pick } gives the tool back instead.
function openSearch(files, choose) {
  if (dlg.open && !files) return;
  handed = choose ?? (files && { files, list: toolsFor(files, Infinity) });
  input.value = ''; input.placeholder = choose ? choose.label : !files ? 'What do you need to do?' : files.length === 1 ? `Use ${files[0].name} in…` : `Use these ${files.length} files in…`;
  search(); if (!dlg.open) dlg.showModal();
}
function search() { hits = find(input.value, handed?.list); at = 0; drawHits(); }
input.oninput = search;
addEventListener('use', (e) => openSearch(e.detail));
addEventListener('choose', (e) => openSearch(null, e.detail));
addEventListener('opened', (e) => { const l = fromDisk(e.detail); if (l.length) openSearch(l); else toast('There are no files that BaiserKit can open there.'); });
input.onkeydown = (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % (hits.length || 1); drawHits(); }
  if (e.key === 'Enter' && hits[at]) { e.preventDefault(); open(hits[at]); }
};
dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
$('search-open').onclick = () => openSearch();
$('search-open').firstChild.textContent = `Search ${all.length} tools `;
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); } });

/* ---------- files dropped or pasted outside a drop zone ---------- */
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => { e.preventDefault(); if (e.dataTransfer.files.length && !location.hash.slice(2)) offer(await dropped(e.dataTransfer)); });
addEventListener('paste', (e) => { if (!location.hash.slice(2) && e.clipboardData.files.length) offer([...e.clipboardData.files]); });

/* ---------- falling stars, home page only ---------- */
let starFrame, starStep;
function stars(on) {
  cancelAnimationFrame(starFrame); starStep = null;
  const c = $('stars'), g = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  if (!on || document.documentElement.dataset.skin === 'paper') return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const list = Array.from({ length: 70 }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: Math.random() * 1.5 + 0.4, v: Math.random() * 0.22 + 0.05, pink: Math.random() < 0.16 }));
  const paint = () => {
    g.clearRect(0, 0, c.width, c.height);
    for (const s of list) {
      s.y += s.v; if (s.y > c.height) { s.y = -5; s.x = Math.random() * c.width; }
      g.fillStyle = s.pink ? 'rgba(217,43,107,.8)' : 'rgba(229,192,123,.65)';
      g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill();
      if (s.r > 1.2) { g.globalAlpha = 0.35; g.fillRect(s.x - 0.4, s.y - 9, 0.8, 8); g.globalAlpha = 1; }
    }
    if (!still) starFrame = requestAnimationFrame(paint);
  };
  starStep = paint;
  paint();
}
// The window is never throttled, so stop the sky by hand when nobody looks.
addEventListener('blur', () => cancelAnimationFrame(starFrame));
addEventListener('focus', () => { cancelAnimationFrame(starFrame); starStep?.(); });
$('theme').addEventListener('click', () => stars(!location.hash.slice(2)));
addEventListener('resize', () => stars(!location.hash.slice(2)));

route();
if (store.get('updates', false)) drawUpdates('check');
