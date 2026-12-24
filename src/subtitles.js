// Subtitles: SRT, WebVTT and ASS/SSA. All become cues of { from, to, text, at }: seconds, text with line breaks and the
// tags <b> <i> <u> <font color="#rrggbb">, and a place as on the number keys (2 = bottom middle, 8 = top middle).
import { fail, range } from './lib.js';

const TIME = String.raw`(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})`, ARROW = new RegExp(`^\\s*${TIME}\\s*-->\\s*${TIME}(.*)$`);
const seconds = (h, m, s, f) => (h || 0) * 3600 + +m * 60 + +s + +f.padEnd(3, '0') / 1000;
function stamp(t, digits, sep, short) {
  const n = Math.round(Math.max(0, t) * 10 ** digits), one = 10 ** digits, p = (x) => String(x).padStart(2, '0'), s = Math.floor(n / one), h = Math.floor(s / 3600);
  return `${short ? h : p(h)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}${sep}${String(n % one).padStart(digits, '0')}`;
}
const TIMES = { srt: (t) => stamp(t, 3, ','), vtt: (t) => stamp(t, 3, '.'), ass: (t) => stamp(t, 2, '.', true) };
export const KINDS = { srt: 'SRT', vtt: 'WebVTT', ass: 'ASS' }, SUB = '.srt,.vtt,.ass,.ssa';

/* ---------- reading ---------- */
const bgr = (x) => `#${(x.match(/[\da-f]+/i)?.[0] ?? '').padStart(6, '0').slice(-6).replace(/(..)(..)(..)/, '$3$2$1').toLowerCase()}`;
// ASS codes such as {\i1}, which SRT files use too. What has no counterpart, such as movement, is left out.
function fromCodes(raw) {
  let text = '', at = 0, drawing = false, font = false; const open = [];
  const close = (tag) => { const i = open.lastIndexOf(tag); if (i < 0) return; const above = open.splice(i); text += above.reverse().map((x) => `</${x}>`).join(''); for (const x of above.reverse().slice(1)) { open.push(x); text += `<${x}>`; } };
  for (const [i, piece] of raw.split(/\{([^{}\\]*\\[^{}]*)\}/).entries()) {
    if (i % 2 === 0) { if (!drawing) text += piece; continue; }
    for (const [, key, val] of piece.replace(/\\t\([^]{0,500}?\)(?=\\|$)/g, '').matchAll(/\\(an|1?c(?=&|$|\\)|[aibup](?=-?\d|\\|$)|r)([^\\]*)/g)) {
      if (key === 'an') at = +val || at;
      else if (key === 'a') at = { 1: 1, 2: 2, 3: 3, 5: 7, 6: 8, 7: 9, 9: 4, 10: 5, 11: 6 }[+val] ?? at;
      else if (key === 'p') drawing = +val > 0;
      else if (key === 'r') { while (open.length) text += `</${open.pop()}>`; if (font) { text += '</font>'; font = false; } } else if (/c$/.test(key)) { if (font) text += '</font>'; font = /[\da-f]/i.test(val); if (font) text += `<font color="${bgr(val)}">`; } else if (+val) { if (!open.includes(key)) { open.push(key); text += `<${key}>`; } } else close(key);
    }
  }
  while (open.length) text += `</${open.pop()}>`;
  return { text: `${text}${font ? '</font>' : ''}`, at };
}
const plainEntities = (s) => s.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', nbsp: '\u00a0', lrm: '\u200e', rlm: '\u200f' })[k]);
const spot = (settings) => { const line = settings.match(/\bline:(-?[\d.]+)(%?)/), align = settings.match(/\balign:(\w+)/)?.[1], n = line ? +line[1] : 99, row = !line ? 0 : line[2] ? (n < 34 ? 6 : n < 67 ? 3 : 0) : n >= 0 && n < 6 ? 6 : 0; return row + ({ start: 1, left: 1, end: 3, right: 3 }[align] ?? 2); };

function readSrt(text) {
  const parts = []; let cue = null;
  const done = () => { if (!cue) return; while (cue.lines.length && !cue.lines.at(-1).trim()) cue.lines.pop(); const { text: t, at } = fromCodes(cue.lines.join('\n')); Object.assign(cue, { text: t, at: at || 2, raw: cue.lines.join('\n') }); delete cue.lines; parts.push(cue); };
  for (const l of text.split('\n')) {
    const m = l.match(ARROW);
    if (!m) { cue?.lines.push(l); continue; }
    if (cue && /^\s*\d+\s*$/.test(cue.lines.at(-1) ?? '')) cue.lines.pop(); // the number of the next subtitle
    done(); cue = { from: seconds(...m.slice(1, 5)), to: seconds(...m.slice(5, 9)), tail: m[9], lines: [] };
  }
  done(); return parts;
}
const readVtt = (text) => text.split(/\n(?:[ \t]*\n)+/).map((block) => {
  const lines = block.replace(/^\n+/, '').split('\n'), i = lines.findIndex((l) => ARROW.test(l));
  if (i < 0 || /^(?:NOTE|STYLE|REGION)\b/.test(lines[0])) return block;
  const m = lines[i].match(ARROW), raw = lines.slice(i + 1).join('\n');
  return { from: seconds(...m.slice(1, 5)), to: seconds(...m.slice(5, 9)), tail: m[9], id: lines.slice(0, i).join('\n'), raw, at: spot(m[9]), text: plainEntities(raw.trimEnd().replace(/<(?!\/?[biu]\b)[^<>]*>/g, '').replace(/<(\/?[biu])[^<>]*>/g, '<$1>')) };
});
const OPEN = '\ue000'; // a "{" that is text, while the codes are read
function readAss(text) {
  let section = '', order = [], looks = new Map(), styleOrder = [];
  return text.split('\n').map((line) => {
    const head = line.match(/^\s*\[([^\]]+)\]/); if (head) { section = head[1].toLowerCase(); return line; }
    const m = line.match(/^(\w+):\s*(.*)$/); if (!m) return line;
    const names = () => m[2].split(',').map((x) => x.trim().toLowerCase());
    if (/styles/.test(section)) {
      if (m[1] === 'Format') styleOrder = names();
      if (m[1] === 'Style') { const x = m[2].split(','), n = +x[styleOrder.indexOf('alignment')] || 2; looks.set(x[0].trim().replace(/^\*/, ''), section === 'v4 styles' ? { 5: 7, 6: 8, 7: 9, 9: 4, 10: 5, 11: 6 }[n] ?? n : n); }
      return line;
    }
    if (section !== 'events') return line;
    if (m[1] === 'Format') { order = names(); return line; }
    if (!/^(?:Dialogue|Comment)$/.test(m[1])) return line;
    const cut = m[2].split(','), n = order.length || 10, fields = [...cut.slice(0, n - 1), cut.slice(n - 1).join(',')], col = (k, d) => { const i = order.indexOf(k); return i < 0 ? d : i; }, a = col('start', 1), z = col('end', 2);
    const t = [a, z].map((i) => fields[i]?.match(new RegExp(TIME))); if (!t[0] || !t[1]) return line;
    const c = fromCodes((fields.at(-1) ?? '').replace(/\\\{(?!\\)(?:\{\})?/g, OPEN).replace(/\{[^{}\\]*\}/g, '').replace(/\\N/g, '\n').replace(/\\n/g, ' ').replace(/\\h/g, '\u00a0'));
    return { from: seconds(...t[0].slice(1)), to: seconds(...t[1].slice(1)), kind: m[1], fields, a, z, text: c.text.replaceAll(OPEN, '{').replace(/\\\}/g, '}'), at: c.at || looks.get(fields[col('style', 3)]?.trim().replace(/^\*/, '')) || 2 };
  });
}
// Gives { kind, parts }: the cues in the order of the file, with everything between them as it stood there.
export function readSubs(text) {
  const t = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), kind = /^WEBVTT/.test(t) ? 'vtt' : /^[ \t]*\[(?:Script Info|Events|V4\+? Styles)\]/im.test(t) ? 'ass' : 'srt';
  const parts = { srt: readSrt, vtt: readVtt, ass: readAss }[kind](t);
  return parts.some((x) => x.text !== undefined) ? { kind, parts } : fail('There are no subtitles in this file. SRT, VTT and ASS files work.');
}
// What is shown on the screen, by time. Notes and drawings in ASS files are not text.
export const cuesOf = (subs) => subs.parts.filter((x) => x.text !== undefined && x.kind !== 'Comment' && x.text.replace(/<[^>]*>/g, '').trim()).sort((a, b) => a.from - b.from);

/* ---------- writing ---------- */
const TAG = /<(\/?)(b|i|u|font)\b([^<>]*)>/gi;
// Only some players know "\{". For the others, "{}" after it ends the code that the bracket would start. FFmpeg writes it the same way.
const toAss = (s) => s.replace(/\{/g, '\\{{}').replace(TAG, (_, end, tag, rest) => (tag.toLowerCase() === 'font' ? (end ? '{\\c}' : ((c) => (c ? `{\\c&H${c.replace(/(..)(..)(..)/, '$3$2$1').toUpperCase()}&}` : ''))(rest.match(/#([\da-f]{6})\b/i)?.[1])) : `{\\${tag.toLowerCase()}${end ? 0 : 1}}`)).replace(/\n/g, '\\N');
const toVtt = (s) => s.split(TAG).map((x, i, l) => (i % 4 === 0 ? x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : i % 4 === 2 && !/font/i.test(x) ? `<${l[i - 1]}${x.toLowerCase()}>` : '')).join('');
const whole = (s) => s.replace(/\n[ \t]*(?=\n)/g, ''); // an empty line would end the subtitle
const place = (at) => [at > 6 ? 'line:5%' : at > 3 ? 'line:50%' : '', at % 3 === 1 ? 'align:start' : at % 3 === 0 ? 'align:end' : ''].filter(Boolean).map((x) => ` ${x}`).join('');
const ASS = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,64,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,3,1,2,60,60,50,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
// move(seconds) gives the new time. A file that keeps its format keeps everything else in it. Gives { text, gone }: gone ended before the film starts.
export function writeSubs(subs, kind = subs.kind, move = (t) => t) {
  const T = TIMES[kind], shift = (c) => ({ ...c, from: move(c.from), to: move(c.to) }), left = (c) => typeof c === 'string' || c.to > 0 || c.kind === 'Comment';
  const all = (kind === subs.kind ? subs.parts : cuesOf(subs)).map((c) => (typeof c === 'string' ? c : shift(c))), list = all.filter(left), gone = all.length - list.length, same = kind === subs.kind;
  let text;
  if (kind === 'srt') text = list.map((c, i) => `${i + 1}\n${T(c.from)} --> ${T(c.to)}${same ? c.tail : ''}\n${same ? c.raw : `${c.at === 2 ? '' : `{\\an${c.at}}`}${whole(c.text)}`}\n`).join('\n');
  else if (kind === 'vtt') text = `${same ? '' : 'WEBVTT\n\n'}${list.map((c) => (typeof c === 'string' ? c.trim() : `${same && c.id ? `${c.id}\n` : ''}${T(c.from)} --> ${T(c.to)}${same ? c.tail : place(c.at)}\n${same ? c.raw.replace(/<((?:\d+:)?\d\d:\d\d\.\d{3})>/g, (_, x) => `<${T(move(seconds(...x.match(new RegExp(TIME)).slice(1))))}>`) : toVtt(whole(c.text))}`)).filter(Boolean).join('\n\n')}\n`;
  else text = same ? list.map((c) => (typeof c === 'string' ? c : `${c.kind}: ${c.fields.map((x, i) => (i === c.a ? T(c.from) : i === c.z ? T(c.to) : x)).join(',')}`)).join('\n') : `${ASS}${list.map((c) => `Dialogue: 0,${T(c.from)},${T(c.to)},Default,,0,0,0,,${c.at === 2 ? '' : `{\\an${c.at}}`}${toAss(c.text)}\n`).join('')}`;
  return { text, gone, count: list.filter((c) => typeof c !== 'string' && c.kind !== 'Comment').length };
}

/* ---------- drawing ---------- */
// The words of a cue with their look, row by row: [[{ t, b, i, u, color }]].
function runs(text) {
  const rows = [[]], on = { b: 0, i: 0, u: 0 }, colors = [];
  text.split(TAG).forEach((x, i, l) => {
    if (i % 4 === 0) x.split('\n').forEach((t, k) => { if (k) rows.push([]); if (t) rows.at(-1).push({ t, b: on.b > 0, i: on.i > 0, u: on.u > 0, color: colors.at(-1) }); });
    else if (i % 4 === 2) { const tag = x.toLowerCase(), end = l[i - 1]; if (tag === 'font') { if (end) colors.pop(); else colors.push(l[i + 1].match(/color\s*=\s*["']?(#[\da-f]{6}|[a-z]+)/i)?.[1]); } else on[tag] = Math.max(0, on[tag] + (end ? -1 : 1)); }
  });
  return rows;
}
// Paints all subtitles of one moment. look: { font, size, color, line, box, edge }, sizes in pixels.
export function drawSubs(g, w, ht, cues, look) {
  const face = (r) => `${r.i ? 'italic ' : ''}${r.b ? 800 : 600} ${look.size}px "${look.font}", "Yu Gothic UI", "Segoe UI", sans-serif`, wide = (r) => { g.font = face(r); return g.measureText(r.t).width; };
  const lead = look.size * 1.25, taken = {};
  g.save(); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round';
  for (const c of cues) {
    const rows = [];
    for (const row of runs(c.text)) {
      // Long rows break between words, and Japanese ones between any two letters.
      let line = [], x = 0;
      for (const r of row) for (const t of r.t.match(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+\s*|\s+/g) ?? []) { const part = { ...r, t }, n = wide({ ...r, t: t.trimEnd() }); if (x + n > w * 0.9 && line.length) { rows.push(line); line = []; x = 0; } line.push(part); x += wide(part); }
      rows.push(line);
    }
    const at = c.at ?? 2, band = at > 6 ? 'top' : at > 3 ? 'middle' : 'bottom', high = rows.length * lead, used = taken[band] ?? 0; taken[band] = used + high;
    const y0 = band === 'top' ? look.edge + used : band === 'middle' ? (ht - high) / 2 + used : ht - look.edge - high - used;
    rows.forEach((row, k) => {
      const len = row.reduce((n, r) => n + wide(r), 0) - (row.length ? wide({ ...row.at(-1), t: row.at(-1).t.match(/\s*$/)[0] }) : 0), y = y0 + k * lead + look.size * 0.98; let x = at % 3 === 1 ? w * 0.05 : at % 3 === 0 ? w * 0.95 - len : (w - len) / 2;
      if (look.box && len) { g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x - look.size * 0.3, y0 + k * lead, len + look.size * 0.6, lead + 0.5); }
      for (const pass of look.box || !look.line ? [1] : [0, 1]) {
        let px = x;
        for (const r of row) { g.font = face(r); if (pass) { g.fillStyle = look.color; if (r.color) g.fillStyle = r.color; g.fillText(r.t, px, y); if (r.u) g.fillRect(px, y + look.size * 0.1, wide(r), Math.max(1, look.size / 16)); } else { g.strokeStyle = '#000'; g.lineWidth = look.line * 2; g.strokeText(r.t, px, y); } px += wide(r); }
      }
    });
  }
  g.restore();
}
// The cues that change over time, as steps: [{ from, to, cues }]. For drawing each picture only once.
export const steps = (cues) => { const t = [...new Set(cues.flatMap((c) => [c.from, c.to]))].sort((a, b) => a - b); return range(Math.max(0, t.length - 1), (i) => ({ from: t[i], to: t[i + 1], cues: cues.filter((c) => c.from <= t[i] && c.to > t[i]) })).filter((x) => x.cues.length); };
