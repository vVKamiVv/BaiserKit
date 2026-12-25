// Tools for social media. Imported by app.js.
import { area, check, code, color, group, IMG, many, numb, one, parts, pick, rows, slide, stage, text } from '../registry.js';
import { base, btn, canvas, clone, copy, cover, encode, esc, fail, h, num, scaled, size } from '../lib.js';
import * as fx from '../fx.js';
import { each, open } from './images.js';
import { graphemes, styled } from './text.js';
import { SIZES, imageMaker } from '../studios/social.js';

const { tool, screen } = group('social');
const T = (id, name, desc, fields, run, tags, o = {}) => tool(id, name, desc, fields, run, { tags, ...o });
const FMT = [['jpg', 'JPEG'], ['png', 'PNG'], ['webp', 'WebP']];

/* ---------- pictures in the right size ---------- */
screen('social-image-maker', 'Social Image Maker', 'Design a post from nothing: background, words, shapes and pictures', imageMaker, { tags: 'design canva post banner quote' });
const FIT = { how: pick('Fit', [['fill', 'Fill the frame'], ['blur', 'Whole picture on a blurred copy'], ['color', 'Whole picture on a colour']]), x: slide('Move sideways (%)', 50, 0, 100, 1, { when: (v) => v.how === 'fill' }), y: slide('Move up or down (%)', 50, 0, 100, 1, { when: (v) => v.how === 'fill' }), zoom: slide('Zoom (%)', 100, 100, 400, 1, { when: (v) => v.how === 'fill' }), bg: color('Background', '#ffffff', { when: (v) => v.how === 'color' }) };
function place(c, w, ht, v) {
  if (v.how === 'fill') { const z = (v.zoom ?? 100) / 100, k = Math.max(w / c.width, ht / c.height) * z, sw = w / k, sh = ht / k, o = canvas(w, ht), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, ((c.width - sw) * (v.x ?? 50)) / 100, ((c.height - sh) * (v.y ?? 50)) / 100, sw, sh, 0, 0, w, ht); return o; }
  const o = v.how === 'blur' ? fx.blur(cover(c, w, ht), Math.max(w, ht) / 45) : canvas(w, ht, v.bg), k = Math.min(w / c.width, ht / c.height), s = scaled(c, Math.max(1, c.width * k), Math.max(1, c.height * k)), g = o.getContext('2d');
  if (v.how === 'blur') { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, w, ht); }
  g.drawImage(s, (w - s.width) / 2, (ht - s.height) / 2);
  return o;
}
// What the site covers or cuts off, drawn on the preview only. Fractions: [x, y, w, h].
function marks(c, zones, words) {
  const o = clone(c), g = o.getContext('2d'), s = Math.max(c.width, c.height) / 60;
  zones.forEach(([x, y, w, ht], i) => { g.setLineDash([s / 2, s / 3]); g.lineWidth = s / 8; g.strokeStyle = '#ffffff'; g.fillStyle = 'rgba(217,43,107,.32)'; g.fillRect(x * c.width, y * c.height, w * c.width, ht * c.height); g.strokeRect(x * c.width, y * c.height, w * c.width, ht * c.height); if (words[i]) fx.paintText(g, words[i], { x: (x + w / 2) * c.width, y: (y + ht / 2) * c.height - s * 0.7, size: s * 1.2, align: 'center', color: '#ffffff', stroke: 'rgba(0,0,0,.6)', line: s / 5, width: w * c.width, max: 1 }); });
  return o;
}
function sized(id, name, desc, shapes, tags, zones, words = [], limit) {
  T(id, name, desc, { f: one('Drop a picture', IMG), ...(shapes.length > 1 ? { s: pick('Shape', shapes.map(([l, w, ht]) => [`${w}x${ht}`, `${l}, ${w} × ${ht}`])) } : {}), ...FIT, fmt: pick('Save as', FMT) }, async (v) => {
    const [w, ht] = (v.s ?? `${shapes[0][1]}x${shapes[0][2]}`).split('x').map(Number), c0 = await open(v.f), c = place(c0, w, ht, v);
    let q = 93, f = await encode(c, v.fmt, q, `${id.replace(/-image$/, '')}-${w}x${ht}`);
    while (limit && f.size > limit && v.fmt !== 'png' && q > 40) f = await encode(c, v.fmt, q -= 8, `${id.replace(/-image$/, '')}-${w}x${ht}`);
    f.info = `${w} × ${ht}`;
    const small = v.how === 'fill' && (c0.width * 100) / (v.zoom || 100) < w && c0.height < ht;
    return parts(f, zones && h('details', {}, h('summary', {}, 'Show what the site covers'), h('div', { class: 'stage', style: { marginTop: '.5rem' } }, marks(c, zones, words))), small ? 'Your picture is smaller than this size, so it will look soft.' : null, limit && f.size > limit ? `This is over the limit of ${size(limit)}. Choose JPEG.` : null);
  }, `size ${tags}`);
}
sized('instagram-post-image', 'Instagram Post Image', 'Portrait, square or landscape', [['Portrait 4:5', 1080, 1350], ['Portrait 3:4', 1080, 1440], ['Square', 1080, 1080], ['Landscape', 1080, 566]], 'insta feed');
sized('instagram-story-image', 'Instagram Story Image', 'For stories and reel covers', [['Story', 1080, 1920]], 'insta reel tiktok', [[0, 0, 1, 0.14], [0, 0.8, 1, 0.2]], ['Name and close button', 'Reply bar']);
sized('x-post-image', 'X Post Image', 'Shown whole in the timeline', [['Landscape 16:9', 1600, 900], ['Square', 1200, 1200], ['Portrait 4:5', 1080, 1350]], 'twitter tweet');
sized('x-header-image', 'X Header Image', 'The banner on top of an X profile', [['Header', 1500, 500]], 'twitter banner cover', [[0.02, 0.6, 0.25, 0.4]], ['Profile picture']);
sized('linkedin-post-image', 'LinkedIn Post Image', 'Landscape, square or portrait', [['Landscape', 1200, 627], ['Square', 1200, 1200], ['Portrait', 1080, 1350]], 'linked in');
sized('linkedin-banner-image', 'LinkedIn Banner Image', 'For people and for company pages', [['Personal profile', 1584, 396], ['Company page', 1128, 191]], 'linked in cover', [[0.03, 0.4, 0.23, 0.6]], ['Profile picture']);
sized('youtube-thumbnail-image', 'YouTube Thumbnail Image', '1280 × 720 and under 2 MB', [['Thumbnail', 1280, 720]], 'video', [[0.86, 0.87, 0.13, 0.11]], ['Length'], 2 * 1024 * 1024);
sized('youtube-banner-image', 'YouTube Banner Image', 'With the part that every device shows', [['Channel banner', 2560, 1440]], 'channel art', [[0.198, 0.353, 0.604, 0.294]], ['Phones show only this part'], 6 * 1024 * 1024);
T('social-image-resizer', 'Social Image Resizer', 'One picture in every size you need', { f: many('Drop pictures', IMG), ...Object.fromEntries(SIZES.map(([k, l], i) => [k, check(l, i < 4)])), how: FIT.how, bg: FIT.bg, fmt: pick('Save as', FMT) }, async (v, ctx) => { const on = SIZES.filter(([k]) => v[k]); if (!on.length) fail('Choose at least one size.'); return each(v.f, ctx, async (f) => { const c = await open(f); return Promise.all(on.map(async ([k, , w, ht]) => { const r = await encode(place(c, w, ht, v), v.fmt, 92, `${base(f.name)}-${k}`); r.info = `${w} × ${ht}`; return r; })); }); }, 'all platforms many', { go: 'Make all sizes' });
T('og-image-maker', 'OG Image Maker', 'The preview picture for links to your page', { t: area('Title', 'A quiet guide to loud ideas', { rows: 2 }), sub: text('Line below (optional)', '', { def: 'Notes on design, tools and tea', demo: true }), site: text('Site', '', { def: 'example.com', demo: true }), look: pick('Layout', [['left', 'Words on the left'], ['center', 'Words in the middle'], ['photo', 'Picture on the right half']]), at: pick('Place of the words', [['mid', 'Middle'], ['top', 'Top'], ['low', 'Bottom']]), line: check('Short line above the title', true), pic: one('Picture (optional)', IMG, { optional: true }), x: slide('Move the picture sideways (%)', 50, 0, 100, 1, { when: (v) => v.pic }), y: slide('Move the picture up or down (%)', 50, 0, 100, 1, { when: (v) => v.pic }), a: color('Background', '#101424'), b: color('Second colour', '#d92b6b'), c: color('Words', '#ffffff'), font: pick('Font', fx.FONTS), fmt: pick('Save as', FMT, 'png') }, async (v) => {
  const W = 1200, H = 630, o = canvas(W, H), g = o.getContext('2d'), pic = v.pic && await open(v.pic), half = v.look === 'photo', mid = v.look === 'center', site = v.site.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, ''), fill = (w, ht) => cover(pic, w, ht, v.x / 100, v.y / 100);
  g.fillStyle = fx.gradient(g, W, H, 120, [v.a, v.a, v.b]); g.fillRect(0, 0, W, H);
  if (pic && !half) { g.drawImage(fill(W, H), 0, 0); g.globalAlpha = 0.72; g.fillStyle = v.a; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  if (half) { if (pic) g.drawImage(fill(W * 0.45, H), W * 0.55, 0); else { g.globalAlpha = 0.5; g.fillStyle = v.b; g.fillRect(W * 0.55, 0, W * 0.45, H); g.globalAlpha = 1; } }
  const w = half ? W * 0.55 - 130 : W - 160, x = mid ? W / 2 : 80, al = mid ? 'center' : 'left', s = fx.fitText(g, v.t, w, 290, { font: v.font, size: 104 }), m = fx.paintText(g, v.t, { size: s, width: w, font: v.font, draw: false }), n = v.sub ? fx.paintText(g, v.sub, { size: 32, width: w, font: v.font, weight: 400, draw: false, max: 2 }).height + 22 : 0, tall = m.height + n, y = v.at === 'top' ? (v.line ? 86 : 60) : v.at === 'low' ? H - (site ? 100 : 60) - tall : (H - 50 - tall) / 2;
  if (v.line) { g.fillStyle = v.b; g.fillRect(mid ? W / 2 - 40 : 80, y - 26, 80, 7); }
  fx.paintText(g, v.t, { x, y, size: s, width: w, font: v.font, align: al, color: v.c });
  if (v.sub) { g.globalAlpha = 0.82; fx.paintText(g, v.sub, { x, y: y + m.height + 22, size: 32, width: w, font: v.font, weight: 400, align: al, color: v.c, max: 2 }); g.globalAlpha = 1; }
  fx.paintText(g, site, { x, y: H - 78, size: 26, font: 'JetBrains Mono', weight: 500, align: al, color: v.c, max: 1, width: w });
  const f = await encode(o, v.fmt, 92, 'og-image'); f.info = '1200 × 630';
  return parts(f, code(`<meta property="og:title" content="${esc(v.t)}">\n${v.sub ? `<meta property="og:description" content="${esc(v.sub)}">\n` : ''}<meta property="og:image" content="https://${esc(site) || 'YOUR-SITE'}/${f.name}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">`, 'head.html'), !site && 'No site was given. Replace YOUR-SITE in the code for your page with your address.');
}, 'open graph link preview meta');
T('profile-picture-maker', 'Profile Picture Maker', 'Round or square, with a ring and a new background', { f: one('Drop a portrait', IMG), shape: pick('Shape', [['circle', 'Circle'], ['soft', 'Soft square'], ['square', 'Square']]), n: numb('Size (px)', 800, { min: 32, max: 4000, step: 1 }), zoom: slide('Zoom (%)', 110, 100, 400), x: slide('Move sideways (%)', 50, 0, 100), y: slide('Move up or down (%)', 35, 0, 100), ring: slide('Ring (%)', 4, 0, 15, 0.5), r1: color('Ring', '#e5c07b', { when: (v) => v.ring > 0 }), r2: color('Ring, other end', '#d92b6b', { when: (v) => v.ring > 0 }), cut: check('Replace a plain background'), t: slide('How much to replace', 22, 1, 80, 1, { when: (v) => v.cut }), b1: color('New background', '#3a1c5c', { when: (v) => v.cut }), b2: color('Second colour', '#d92b6b', { when: (v) => v.cut }) }, async (v) => {
  const n = Math.round(v.n), pic = await open(v.f), inner = place(v.cut ? fx.dropBackground(pic, v.t, 1.5) : pic, n, n, { how: 'fill', x: v.x, y: v.y, zoom: v.zoom }), o = canvas(n, n), g = o.getContext('2d'), w = (n * v.ring) / 100, shape = (d) => { g.beginPath(); if (v.shape === 'circle') g.arc(n / 2, n / 2, n / 2 - d, 0, 7); else g.roundRect(d, d, n - 2 * d, n - 2 * d, v.shape === 'soft' ? Math.max(0, n * 0.2 - d) : 0); };
  if (w) { shape(0); g.fillStyle = fx.gradient(g, n, n, 135, [v.r1, v.r2]); g.fill(); g.save(); shape(w); g.globalCompositeOperation = 'destination-out'; g.fill(); g.restore(); }
  g.save(); shape(w); g.clip(); if (v.cut) { g.fillStyle = fx.gradient(g, n, n, 160, [v.b1, v.b2]); g.fillRect(0, 0, n, n); } g.drawImage(inner, 0, 0); g.restore();
  const f = await encode(o, 'png', 100, 'profile-picture'); f.info = `${n} × ${n}`;
  return parts(f, h('div', { class: 'copyrow' }, [96, 48, 32].map((s) => { const c = scaled(o, s, s); c.title = `${s} pixels`; return c; }), h('small', { class: 'muted' }, 'How it looks when small')));
}, 'avatar portrait round');

/* ---------- words ---------- */
// X counts a link as 23, and most letters outside the Latin, Greek, Cyrillic, Hebrew and Arabic blocks, and emoji, as 2.
export function xLength(s) {
  let n = 0;
  const rest = s.normalize('NFC').replace(/https?:\/\/[^\s]+/gi, () => { n += 23; return ''; });
  for (const g of graphemes(rest)) if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(g)) n += 2; else for (const ch of g) { const c = ch.codePointAt(0); n += c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037) ? 1 : 2; }
  return n;
}
const count = (s) => graphemes(s).length;
const LIMITS = [['X (free account)', 280, xLength], ['Bluesky', 300], ['Threads', 500], ['Mastodon', 500], ['Instagram caption', 2200], ['TikTok caption', 4000], ['LinkedIn post', 3000], ['Facebook post', 63206], ['YouTube title', 100], ['YouTube description', 5000], ['Pinterest description', 800], ['Reddit title', 300], ['Discord message', 2000]];
T('social-character-counter', 'Social Character Counter', 'Does your post fit? Checked for 13 places at once', { t: area('Post', 'Good things take time.\n\nThis one took three cups of tea ☕ https://example.com/tea #slow') }, (v) => parts({ Characters: count(v.t), Words: v.t.split(/\s+/).filter(Boolean).length, Hashtags: (v.t.match(/#[\p{L}\p{N}_]+/gu) ?? []).length, Mentions: (v.t.match(/@[\w.]+/g) ?? []).length }, rows(LIMITS.map(([k, max, f = count]) => { const n = f(v.t); return { Place: k, Used: n, Limit: max, Left: max - n, Fits: h('strong', { style: { color: n <= max ? 'var(--good)' : 'var(--bad)' } }, n <= max ? 'Yes' : 'Too long') }; })), 'X counts every link as 23 characters and an emoji as 2. Sites change their limits now and then. These are from 2026.'), 'twitter length limit', { layout: 'even' });
// Sites drop empty lines. A braille blank looks empty but counts as a character, so the line stays.
const HOLD = '\u2800';
export const keepBreaks = (s) => s.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd() || HOLD).join('\n');
const tags = (s, o = {}) => { const seen = new Set(), out = []; for (const raw of s.split(o.phrases ? /[\n,;#]+/ : /[\s,;#]+/)) { const words = raw.normalize('NFC').split(/[^\p{L}\p{N}\p{M}_]+/u).filter(Boolean); if (!words.length) continue; const w = o.style === 'camel' ? words.map((x, i) => (i || words.length > 1 ? x[0].toUpperCase() + x.slice(1) : x)).join('') : o.style === 'lower' ? words.join('').toLowerCase() : words.join(''); if (/^\d+$/.test(w) || seen.has(w.toLowerCase())) continue; seen.add(w.toLowerCase()); out.push(`#${w}`); } return out; };
T('caption-formatter', 'Caption Formatter', 'A tidy caption: bold first line, real gaps, hashtags at the end', { t: area('Caption', 'New in the shop\n\nTwelve mugs, thrown by hand.\nEvery one a little different.\n\nWhich one is yours?'), tags: text('Hashtags', 'ceramics, handmade, tea time'), bold: pick('First line', [['', 'As it is'], ['Bold sans', 'Bold'], ['Bold cursive', 'Script'], ['caps', 'Capital letters']], 'Bold sans'), bullet: pick('List marks (lines that start with -)', [['', 'Leave'], ['•', '•'], ['→', '→'], ['✦', '✦'], ['✅', '✅']], '•'), gap: pick('Before the hashtags', [['blank', 'Empty line'], ['dots', 'Five dots'], ['line', 'A line']]), keep: check('Keep empty lines on Instagram', true) }, (v) => { let l = v.t.trim().split('\n').map((x) => (v.bullet ? x.replace(/^\s*[-*]\s+/, `${v.bullet} `) : x)); if (v.bold) l[0] = v.bold === 'caps' ? l[0].toUpperCase() : styled(l[0], v.bold); const tg = tags(v.tags, { phrases: true, style: 'camel' }); if (tg.length) l = [...l, ...{ blank: [''], dots: Array(5).fill('.'), line: ['', '───────', ''] }[v.gap], tg.join(' ')]; const out = v.keep ? keepBreaks(l.join('\n')) : l.join('\n'); return parts(code(out, 'caption.txt'), `${count(out)} of 2,200 characters on Instagram. ${v.bold && v.bold !== 'caps' ? 'Screen readers read bold and script letters badly, so keep them short.' : ''}`); }, 'instagram post', { layout: 'even' });
T('line-break-formatter', 'Line Break Formatter', 'Empty lines that Instagram and others do not remove', { t: area('Text', 'First part\n\nSecond part, after a gap\n\n\nThird part'), max: numb('Most empty lines in a row', 1, { min: 1, max: 10, step: 1 }), sep: text('Or put a sign in the gaps (optional)', '') }, (v) => { const s = v.t.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(new RegExp(`\\n{${v.max + 2},}`, 'g'), '\n'.repeat(v.max + 1)).trim(); return code(v.sep ? s.replace(/\n{2,}/g, (m) => `\n${`${v.sep}\n`.repeat(m.length - 1)}`) : keepBreaks(s), 'text.txt'); }, 'instagram blank spacing', { layout: 'even' });
T('hashtag-formatter', 'Hashtag Formatter', 'Words to clean hashtags without doubles', { t: area('Words or hashtags', 'tea time, slow living, handmade ceramics\n#Tea #tea studio'), phrases: check('Commas and lines part the tags, so "tea time" is one tag', true), style: pick('Letters', [['camel', 'TeaTime (easier to read)'], ['lower', 'teatime'], ['', 'As typed']]), sort: check('Sort A to Z'), max: numb('At most', 30, { min: 1, max: 500, step: 1 }), sep: pick('Between them', [[' ', 'Space'], ['\n', 'New line'], [', ', 'Comma']]) }, (v) => { let l = tags(v.t, v); if (v.sort) l = l.sort((a, b) => a.localeCompare(b)); if (!l.length) fail('There are no words to turn into hashtags.'); return parts(code(l.slice(0, v.max).join(v.sep), 'hashtags.txt'), `${Math.min(l.length, v.max)} hashtags${l.length > v.max ? `, ${l.length - v.max} left out` : ''}`); }, 'instagram tags', { layout: 'even' });
// Splits at paragraphs, then sentences, then words. `len` measures, `mark` adds the number.
export function thread(s, max, len, mark) {
  const cut = (n) => {
    const room = (i) => max - len(mark(i, n)), out = [];
    let left = s.trim().replace(/\r\n?/g, '\n');
    while (left) {
      const lim = room(out.length + 1);
      if (lim < 10) fail('The limit is too small for the numbering.');
      if (len(left) <= lim) { out.push(left); break; }
      const g = graphemes(left);
      let hi = 0, w = 0;
      // Links are measured whole, so grow the piece and measure it instead of adding up letters.
      for (let step = Math.max(1, lim >> 1), i = 0; step >= 1; step = step === 1 ? 0 : step >> 1) while (i + step <= g.length && len(g.slice(0, i + step).join('')) <= lim) { i += step; hi = i; }
      if (!hi) fail('One character of this text is too long for a whole post.'); // a letter with hundreds of accents
      const head = g.slice(0, hi + 1).join(''), best = [/\n\s*\n(?![\s\S]*\n\s*\n)/, /[.!?…]["”’)]?\s(?![\s\S]*[.!?…]["”’)]?\s)/, /\s(?!\S*\s)/].map((r) => { const m = head.match(r); return m ? m.index + m[0].length : 0; });
      w = best[0] > head.length * 0.45 ? best[0] : best[1] > head.length * 0.4 ? best[1] : best[2] || g.slice(0, hi).join('').length;
      out.push(left.slice(0, w).trim()); left = left.slice(w).trim();
    }
    return out;
  };
  let n = 1, list = cut(n);
  for (let i = 0; i < 6 && String(list.length).length !== String(n).length; i++) { n = list.length; list = cut(n); }
  return list.map((t, i) => mark(i + 1, list.length).replace('{text}', () => t));
}
const LONG = 'Most people think good tea is about the leaves. It is not only that.\n\nThe water matters more than anyone admits. Too hot, and green tea turns bitter within a minute. Too cool, and black tea tastes of nothing at all.\n\nThen there is time. Set a timer. Three minutes feels long when you wait and short when you forget.\n\nLast, the cup. Warm it first, because a cold cup steals the heat that you just measured so carefully. That is all I know, and it took me ten years.';
T('thread-splitter', 'Thread Splitter', 'A long text as numbered posts that all fit', { t: area('Text', LONG), site: pick('For', [['280x', 'X, 280'], ['300', 'Bluesky, 300'], ['500', 'Threads or Mastodon, 500'], ['own', 'My own limit']]), max: numb('Limit', 1000, { min: 40, max: 100000, step: 1, when: (v) => v.site === 'own' }), num: pick('Numbers', [['end', '1/5 at the end'], ['start', '1/5 at the start'], ['', 'None']]) }, (v) => {
  const x = v.site === '280x', max = v.site === 'own' ? v.max : parseInt(v.site, 10), len = x ? (s) => xLength(s.replace('{text}', '')) : (s) => count(s.replace('{text}', '')), mark = (i, n) => (v.num === 'end' ? `{text}\n\n${i}/${n}` : v.num === 'start' ? `${i}/${n} {text}` : '{text}');
  const l = thread(v.t, max, len, mark);
  return parts(h('div', { class: 'fields' }, l.map((t) => h('div', { class: 'field' }, h('pre', { class: 'text-out' }, t), h('div', { class: 'copyrow' }, btn('Copy', () => copy(t), { class: 'btn main small' }), h('small', { class: 'muted' }, `${num(len(t))} of ${max}`))))), h('div', { class: 'copyrow' }, btn('Copy all', () => copy(l.join('\n\n---\n\n')), { class: 'btn small' }), h('small', { class: 'muted' }, `${l.length} ${l.length === 1 ? 'post' : 'posts'}`)));
}, 'twitter tweet storm', { layout: 'even' });
