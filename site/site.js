/* BaiserKit's page. tools.js is the app's own tool list, effects.js draws the stars and cuts, sky.js the background. */
import { CATS, TOOLS, find, toolsFor } from "./tools.js";
import { sky } from "./sky.js";

const root = document.documentElement, MOVES = root.classList.contains("motion");
const $ = (id) => document.getElementById(id), all = (css, from = document) => [...from.querySelectorAll(css)];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const el = (name, cls = "", text) => { const e = document.createElement(name); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const middle = (e, up = 0.5) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * up, r]; };
/* starts an animation class again from its first frame */
const again = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
const GOLD = "#e5c07b", MAG = "#f2619a", WHITE = "#ffffff", ALL = [GOLD, MAG, WHITE];

sky($("sky"));
const NOTHING = new Proxy({}, { get: () => () => {} });
const fx = MOVES ? starlight($("fx")) : NOTHING;

/* ---- 変身: the old ending breaks, two cards cut in, the new ending lands ---- */
const byName = new Map(TOOLS.map((t) => [t.name, t]));
const FORMS = [["holiday", "heic", "jpg", "HEIC to JPG"], ["report", "docx", "pdf", "Word to PDF"], ["orders", "csv", "json", "CSV to JSON"], ["clip", "mp4", "gif", "Video to GIF"], ["notes", "md", "html", "Markdown to HTML"], ["logo", "svg", "png", "SVG to PNG"], ["prices", "xlsx", "pdf", "Excel to PDF"], ["scan", "pdf", "txt", "PDF to Text"]];
const ext = $("ext"), stem = $("stem");
/* the name is as wide as the page */
function fit() {
  const n = $("name"), page = getComputedStyle($("top"));
  n.style.setProperty("--fs", "100px");
  const wide = stem.getBoundingClientRect().width + ext.getBoundingClientRect().width, box = innerWidth - 2 * parseFloat(page.paddingLeft);
  n.style.setProperty("--fs", `${Math.min((Math.min(box, root.clientWidth - 2 * parseFloat(page.paddingLeft)) / wide) * 97, innerHeight * 0.42)}px`);
}
const show = (from, cls) => { ext.textContent = from && `.${from}`; ext.className = cls; fit(); };
let busy = false, turn = 0, waiting = null;
async function change(form, note = "") {
  /* the newest file waits until the one on the stage is done */
  if (busy) { waiting = [form, note]; return; }
  const [name, from, to, tool] = form;
  busy = true;
  const t = byName.get(tool), flash = $("flash");
  stem.textContent = name;
  show(from, "ext old");
  const tell = () => { $("tool").textContent = t.name; $("does").textContent = `${t.does}${note}`; $("kan").textContent = CATS[t.cat][0]; };
  if (!MOVES) { show(to, "ext"); tell(); busy = false; return; }
  await wait(620);
  let [x, y, r] = middle(ext);
  fx.warp(x, y, { colours: ALL, n: 110, life: 0.6, back: true });
  await wait(420);
  ext.classList.add("gone");
  fx.burst(x, y, { n: 80, colours: ALL, speed: 980, r: 14 });
  fx.ring(x, y, { colour: WHITE, r: Math.max(140, r.width) });
  await wait(260);
  flash.textContent = "変"; flash.className = "flash hen";
  await wait(340);
  flash.textContent = "身"; flash.className = "flash shin";
  await wait(360);
  flash.className = "flash";
  show(to, "ext"); tell(); again($("kan"), "land");
  [x, y, r] = middle(ext, 0.55);
  fx.ring(x, y, { colour: GOLD, r: r.width * 0.9, life: 0.9 });
  fx.ring(x, y, { colour: MAG, r: r.width * 0.6, life: 0.7, wait: 0.08, turn: 0.4 });
  fx.burst(x, y, { n: 60, colours: ALL, speed: 760, r: 11 });
  ext.animate([{ transform: "scale(1.7)", opacity: 0 }, { transform: "scale(0.96)", opacity: 1, offset: 0.6 }, { transform: "none" }], { duration: 300, easing: "ease-out" });
  await wait(300);
  busy = false;
  if (waiting) { const [f, n] = waiting; waiting = null; change(f, n); }
}
const next = () => { if (!busy) { change(FORMS[turn % FORMS.length]); turn += 1; } };
$("next").addEventListener("click", next);
$("name").addEventListener("click", next);
document.fonts.ready.then(() => { fit(); setTimeout(next, 700); });
addEventListener("resize", fit);

/* A visitor's file. Only its name is read: the tool that would change it, and how many more the app offers for it. */
const LIKELY = new Map([
  ["csv tsv", "CSV to JSON", "json"], ["yaml yml", "YAML ⇄ JSON", "json"], ["md markdown", "Markdown to HTML", "html"], ["txt log", "Text to PDF", "pdf"], ["epub", "Book Maker", "pdf"], ["pdf", "PDF to Text", "txt"],
  ["mp4 webm mov mkv", "Video to GIF", "gif"], ["mp3", "Audio Converter", "wav"], ["wav ogg oga opus flac m4a aac", "Audio Converter", "mp3"], ["srt ass", "Subtitle Converter", "vtt"], ["vtt", "Subtitle Converter", "srt"],
  ["xml", "XML Formatter", "xml"], ["sql", "SQL Formatter", "sql"], ["css", "CSS Formatter", "css"], ["tif tiff", "Encrypt File"],
].flatMap(([from, ...tool]) => from.split(" ").map((f) => [f, tool])));
const BECOMES = /^(?:.+) to (JPG|PNG|WebP|PDF|HTML|JSON|CSV|TSV|SQL|GIF|Text|ICO|Images)$/, ENDS = { text: "txt", images: "png" };
function own(file) {
  const dot = file.name.lastIndexOf("."), name = dot > 0 ? file.name.slice(0, dot) : file.name, from = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : "", list = toolsFor(file);
  /* a tool that only has a box for any text says nothing about this kind of file */
  const [likely, ending] = LIKELY.get(from) || [], t = byName.get(likely) || list.find((x) => (x.accept || x.area !== "*") && BECOMES.test(x.name) && !x.name.toLowerCase().endsWith(` ${from}`)) || byName.get("Encrypt File");
  const kind = BECOMES.exec(t.name)?.[1].toLowerCase(), to = ending || (kind ? ENDS[kind] || kind : from ? `${from}.locked` : "locked"), more = list.filter((x) => x !== t).length;
  change([name.length > 18 ? `${name.slice(0, 16)}…` : name, from, to, t.name], `. ${more} more tools open this file. The file itself was not touched.`);
}
$("own").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", (e) => { const [f] = e.target.files; if (f) own(f); e.target.value = ""; });
const hasFile = (e) => e.dataTransfer?.types.includes("Files");
let leaving;
addEventListener("dragover", (e) => { if (!hasFile(e)) return; e.preventDefault(); clearTimeout(leaving); $("catch").classList.add("on"); leaving = setTimeout(() => $("catch").classList.remove("on"), 220); });
addEventListener("drop", (e) => { if (!hasFile(e)) return; e.preventDefault(); $("catch").classList.remove("on"); const [f] = e.dataTransfer.files; if (!f) return; scrollTo({ top: 0, behavior: "instant" }); own(f); });

/* ---- five files: the slanted edge follows the scrolling, and throws sparks while it moves ---- */
const turns = all(".turn").map((box) => ({ box, back: box.classList.contains("rev"), p: -10, kan: box.querySelector(".to .kan"), colours: [WHITE, getComputedStyle(box.querySelector(".to")).backgroundColor], done: false }));
let sparked = 0;
function pull() {
  for (const t of turns) {
    const r = t.box.getBoundingClientRect(), k = Math.max(0, Math.min(1, -r.top / (r.height - innerHeight))), p = Math.max(0, Math.min(1, (k - 0.14) / 0.62)) * 120 - 10, moved = Math.abs(p - t.p);
    if (moved < 0.01) continue;
    t.p = p;
    t.box.style.setProperty("--p", p.toFixed(2));
    if (r.top > 1 || r.bottom < innerHeight - 1) continue;
    const now = performance.now();
    if (p > 0 && p < 100 && now - sparked > 28) { sparked = now; const at = Math.random(); fx.burst((((t.back ? 100 - p : p) + 9 - 18 * at) / 100) * innerWidth, at * innerHeight, { n: Math.min(5, 1 + Math.round(moved)), colours: t.colours, speed: 300, r: 7 }); }
    if (p < 60) t.done = false;
    else if (p > 100 && !t.done) { t.done = true; const [x, y, b] = middle(t.kan); t.kan.animate([{ transform: "scale(1.22)" }, { transform: "scale(0.98)", offset: 0.6 }, { transform: "none" }], { duration: 260, easing: "ease-out" }); fx.ring(x, y, { colour: getComputedStyle(t.kan).color, r: b.width * 0.8, life: 0.6 }); }
  }
}
if (MOVES) { root.classList.add("pulled"); addEventListener("scroll", pull, { passive: true }); addEventListener("resize", pull); pull(); }

/* 画: each dot is as large as the picture is bright there. Drawn at the size it has on the screen, so the dots stay round */
const shot = document.querySelector("#t1 img");
function halftone() {
  const c = $("dots"), g = c.getContext("2d");
  c.width = 2040; c.height = 1275;
  const box = c.getBoundingClientRect(), sharp = Math.min(2, devicePixelRatio || 1);
  c.width = Math.round(box.width * sharp); c.height = Math.round(box.height * sharp);
  const step = Math.max(4, Math.round(c.width / 180)), w = Math.ceil(c.width / step), h = Math.ceil(c.height / step), small = el("canvas");
  small.width = w; small.height = h;
  const q = small.getContext("2d", { willReadFrequently: true });
  q.drawImage(shot, 0, 0, w, h);
  const d = q.getImageData(0, 0, w, h).data;
  g.fillStyle = "#fff"; g.beginPath();
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = (y * w + x) * 4, light = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255, r = Math.sqrt(Math.min(1, light * 1.7)) * step * 0.6;
    if (r < 0.6) continue;
    const cx = x * step + (y % 2 ? step / 2 : 0), cy = y * step + step / 2;
    g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, 7);
  }
  g.fill();
  c.style.background = "none";
}
shot.decode().then(halftone).catch(() => shot.addEventListener("load", halftone));
let resized; addEventListener("resize", () => { clearTimeout(resized); resized = setTimeout(halftone, 250); });

/* 鍵 */
async function hash() {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode($("words").value)));
  $("hash").textContent = Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("").replace(/.{8}(?=.)/g, "$& ");
}
$("words").addEventListener("input", hash);
hash();

/* ---- the app: five pictures, one cut in over the other ---- */
{
  const ways = $("ways"), buttons = all("button", ways), shots = all("img", ways);
  ways.classList.add("live");
  let now = 0;
  const pick = (i) => {
    if (i === now) return;
    shots.forEach((s, n) => { s.classList.toggle("under", n === now); s.classList.toggle("on", n === i); s.classList.toggle("fresh", n === i); });
    buttons.forEach((b, n) => { b.classList.toggle("on", n === i); b.setAttribute("aria-pressed", n === i); });
    now = i;
    const [x, y] = middle(buttons[i].firstElementChild);
    fx.burst(x, y, { n: 14, colours: [MAG, WHITE], speed: 380, r: 8 });
  };
  buttons.forEach((b, i) => {
    b.setAttribute("aria-pressed", i === 0);
    b.addEventListener("click", () => { shots[i].loading = "eager"; shots[i].decode().catch(() => {}).then(() => pick(i)); });
    b.addEventListener("pointerenter", () => { shots[i].loading = "eager"; });
  });
}

/* ---- 断: stars fly at the line and break on it ---- */
{
  const wall = $("offline"), line = $("line");
  let sent = 0;
  const send = (x, y) => {
    sent += 1;
    $("out").textContent = `0 of ${sent} ${sent === 1 ? "star" : "stars"} got through.`;
    if (!MOVES) return;
    const r = wall.getBoundingClientRect(), high = Math.max(r.top + 80, Math.min(r.bottom - 60, y + (Math.random() - 0.5) * innerHeight * 0.5)), X = parseFloat(getComputedStyle(wall).getPropertyValue("--x")) / 100;
    const at = r.left + r.width * (X + 0.06 - 0.12 * ((high - r.top) / r.height)) - 8;
    fx.comet(x, y, at, high, { colour: sent % 3 ? WHITE : GOLD, life: 0.5, bend: (Math.random() - 0.5) * 0.3, r: 13, end: () => { fx.burst(at, high, { n: 34, colours: [WHITE, GOLD, "#080a12"], speed: 720, r: 10 }); fx.ring(at, high, { colour: WHITE, r: 90, life: 0.45 }); again(line, "hit"); } });
  };
  $("throw").addEventListener("click", (e) => { e.stopPropagation(); const [x, y] = middle($("throw")); send(x, y); });
  wall.addEventListener("click", (e) => send(e.clientX, e.clientY));
}

/* ---- ten at a time ---- */
const MAIN = new Set("Photo Editor|Image Converter|Image Compressor|Remove Background|Text from Pictures|3D Model Viewer|PDF Editor|Merge PDFs|Split PDF|Book Maker|Sign PDF|Redact PDF|Compress PDF|Word to PDF|CSV Studio|JSON Studio|CSV Chart|Regex Tester|Hash Generator|Hex Viewer|Frame Time Report|Word Counter|Markdown Editor|Text Diff|Translation Check|Color Converter|Palette Generator|Recipes|Archive Browser|Batch Rename|Duplicate Files|Folder Compare|Make Patch|Unit Converter|QR Code Generator|Invoice Generator|Social Image Maker|Password Generator|Encrypt File|TOTP Generator|Video Editor|Screen Recorder|Loop Finder|Burn In Subtitles".split("|"));
const kind = (t) => MAIN.has(t.name) ? "gold" : t.accept ? "mag" : "pale", LIT = { gold: GOLD, mag: MAG, pale: "#c9d1e6" }, RANK = { gold: 3, mag: 2, pale: 1 };
/* tools that were drawn stay lit on the next visit */
const KEY = "baiserkit-met";
let met = new Set();
try { met = new Set(JSON.parse(localStorage.getItem(KEY) || "[]").filter((n) => Number.isInteger(n) && TOOLS[n])); } catch { /* a page without storage starts at zero */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...met])); } catch { /* the same */ } };

const cells = [];
const groups = CATS.map(([kanji, name], c) => {
  const li = el("li"), k = el("span", "kan", kanji), b = el("b", "", name), n = el("small"), box = el("div", "cells"), mine = [];
  k.lang = "ja"; k.setAttribute("aria-hidden", "true"); box.setAttribute("aria-hidden", "true");
  TOOLS.forEach((t, i) => { if (t.cat !== c) return; const s = el("i"); s.dataset.i = i; s.style.setProperty("--c", LIT[kind(t)]); cells[i] = s; mine.push(i); box.append(s); });
  b.append(n); li.append(k, b, box); $("groups").append(li);
  return { li, n, mine };
});
function light(wave) {
  groups.forEach((g) => {
    const n = g.mine.filter((i) => met.has(i)).length, full = n === g.mine.length;
    g.mine.forEach((i, at) => { cells[i].style.setProperty("--d", wave ? `${at * 9}ms` : "0s"); cells[i].classList.toggle("on", met.has(i)); });
    g.li.classList.toggle("full", full);
    g.n.textContent = `${n} / ${g.mine.length}`;
  });
  $("met").textContent = `${met.size} of ${TOOLS.length} met`;
  $("all").textContent = met.size === TOOLS.length ? "Start over" : `Light all ${TOOLS.length}`;
}
const name = (first, rest) => $("got").replaceChildren(el("b", "", first), rest);
const over = (e) => { const s = e.target.closest(".cells i"); if (s) { const t = TOOLS[s.dataset.i]; name(t.name, `  ${t.does}`); } };
$("groups").addEventListener("pointerover", over);
$("groups").addEventListener("click", over);
$("q").addEventListener("input", () => {
  const q = $("q").value.trim(), hits = q ? find(q) : [], names = new Set(hits);
  cells.forEach((s, i) => s.classList.toggle("hit", names.has(TOOLS[i])));
  if (!q) $("got").textContent = "Pointing at a star shows its name.";
  else if (!hits.length) $("got").textContent = "No tool has that in its name or description.";
  else name(hits.length === 1 ? "1 tool: " : `${hits.length} tools: `, hits.slice(0, 12).map((t) => t.name).join(", ") + (hits.length > 12 ? " and more" : ""));
});
$("all").addEventListener("click", () => {
  const full = met.size === TOOLS.length;
  met = full ? new Set() : new Set(TOOLS.keys());
  save(); light(true);
  if (!full) fx.rain(36, ALL);
});

/* ten that weren't drawn before, one of the main tools among them */
function pick() {
  let left = [...TOOLS.keys()].filter((i) => !met.has(i));
  if (left.length < 10) left = [...TOOLS.keys()];
  const out = [], from = (list) => { if (list.length) out.push(list[Math.floor(Math.random() * list.length)]); };
  from(left.filter((i) => MAIN.has(TOOLS[i].name)));
  while (out.length < 10) from(left.filter((i) => !out.includes(i)));
  return out.sort(() => Math.random() - 0.5);
}
function deal(list, shut) {
  $("ten").replaceChildren(...list.map((i) => {
    const t = TOOLS[i], k = kind(t), li = el("li", shut ? "shut" : ""), card = el("article", `card ${k}`), kan = el("i", "kan", CATS[t.cat][0]), rank = el("p", "rank"), words = el("div");
    li.tabIndex = 0; kan.lang = "ja";
    for (const e of [kan, rank]) e.setAttribute("aria-hidden", "true");
    for (let n = 0; n < RANK[k]; n += 1) rank.append(el("i"));
    words.append(el("b", "", t.name), el("span", "", t.does));
    card.append(kan, rank, words); li.append(card, el("p", "back"));
    return li;
  }));
}
let drawing = false, hand = null;
async function draw(quick) {
  if (drawing) return;
  drawing = true;
  const list = quick && hand ? hand : pick();
  hand = null;
  const done = () => { list.forEach((i) => met.add(i)); save(); light(); drawing = false; };
  if (!MOVES) { deal(list, false); done(); return; }
  if (!quick) {
    deal(list, true);
    const row = $("ten").getBoundingClientRect(), W = innerWidth, H = innerHeight, x = W / 2, y = Math.min(H * 0.62, row.top + row.height / 2);
    $("night").classList.add("on");
    await wait(220);
    fx.comet(W * 0.96, -40, x, y, { colour: GOLD, life: 0.7, bend: -0.12, r: 15 });
    await wait(700);
    fx.burst(x, y, { n: 130, colours: ALL, speed: 1300, r: 15 });
    fx.ring(x, y, { colour: GOLD, r: Math.max(W, H) * 0.32, life: 0.8 });
    fx.ring(x, y, { colour: MAG, r: Math.max(W, H) * 0.2, life: 0.7, turn: 0.5 });
    await wait(260);
    $("night").classList.remove("on");
    await wait(160);
  }
  for (const [n, li] of [...$("ten").children].entries()) {
    const gold = MAIN.has(TOOLS[list[n]].name);
    if (gold && !quick) await wait(170);
    li.classList.replace("shut", "in");
    const [x, y, r] = middle(li, 0.42);
    if (gold && r.top < innerHeight && r.bottom > 0) { fx.burst(x, y, { n: 42, colours: [GOLD, WHITE], speed: 760, r: 12 }); fx.ring(x, y, { colour: GOLD, r: Math.min(r.height, 260) * 0.6, life: 0.7 }); }
    await wait(gold && !quick ? 230 : 85);
  }
  const before = groups.filter((g) => g.li.classList.contains("full")).length;
  done();
  if (groups.filter((g) => g.li.classList.contains("full")).length > before) fx.rain(18, [GOLD, WHITE]);
}
$("draw").addEventListener("click", () => { if (drawing) return; $("tools").scrollIntoView({ block: "start", behavior: "instant" }); draw(false); });
light();
/* the first ten lie face down until the row is in view */
hand = pick();
deal(hand, MOVES);
if (!MOVES) draw(true);
else new IntersectionObserver((seen, eye) => { if (seen.some((s) => s.isIntersecting)) { eye.disconnect(); draw(true); } }, { threshold: 0.25 }).observe($("ten"));

/* ---- the command line types itself once ---- */
if (MOVES) {
  const term = $("term"), typed = all(".type", term), replies = all(".reply", term), texts = typed.map((t) => t.textContent);
  /* `later` hides the text and keeps its room, so nothing moves while it's typed */
  const type = async () => {
    for (const [i, line] of typed.entries()) {
      const shown = el("span", "", ""), rest = el("span", "later", texts[i]);
      line.replaceChildren(shown, rest); line.classList.remove("later"); line.classList.add("now");
      for (let n = 1; n <= texts[i].length; n += 1) { shown.textContent = texts[i].slice(0, n); rest.textContent = texts[i].slice(n); await wait(24); }
      await wait(260);
      line.classList.remove("now"); replies[i].classList.remove("later");
      await wait(420);
    }
    term.classList.remove("typing");
  };
  term.classList.add("typing");
  [...typed, ...replies].forEach((e) => e.classList.add("later"));
  new IntersectionObserver((seen, eye) => { if (seen.some((s) => s.isIntersecting)) { eye.disconnect(); type(); } }, { threshold: 0.5 }).observe(term);
}

/* ---- headings are cut in; far jumps are cuts too ---- */
if (MOVES) {
  const eye = new IntersectionObserver((seen) => seen.forEach((s) => { if (!s.isIntersecting) return; eye.unobserve(s.target); const h = s.target.firstElementChild; h.classList.replace("wait", "cutin"); h.addEventListener("animationend", () => h.classList.remove("cutin"), { once: true }); }), { rootMargin: "0px 0px -12% 0px" });
  /* the heading's parent is watched: a hidden or cut-off element would never come into view */
  all(".band > .head2, .shell .head2, .wall h2, .ask h2, .open h2").forEach((h) => { const box = el("div"); h.before(box); box.append(h); if (box.getBoundingClientRect().top > innerHeight) { h.classList.add("wait"); eye.observe(box); } });
}
function jump(id) {
  /* a section with enough room of its own above its heading goes right under the header */
  const to = $(id), room = Math.max(0, 88 - parseFloat(getComputedStyle(to).paddingTop)), go = () => scrollTo({ top: id === "top" ? 0 : to.getBoundingClientRect().top + scrollY - (to.matches(".band") ? room : 64), behavior: "instant" });
  return MOVES ? cutTo(go, to) : Promise.resolve(go());
}
all('.top a[href^="#"], .skip').forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); const id = a.hash.slice(1); history.pushState(null, "", a.hash); jump(id).then(() => { const to = $(id); to.tabIndex = -1; to.focus({ preventScroll: true }); }); }));
/* Ctrl+K opens the search, as in the app */
addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); jump("set").then(() => { $("q").focus({ preventScroll: true }); $("q").select(); }); } });
$("download").addEventListener("pointerenter", () => { const [x, y] = middle($("download")); fx.burst(x, y, { n: 26, colours: ["#080a12", WHITE, MAG], speed: 620, r: 11 }); });
