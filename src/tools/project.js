// Tools for a project folder and its releases. Imported by app.js.
import { area, check, code, group, many, note, numb, one, parts, pick, rows, text } from '../registry.js';
import { bad, bytesOf, ext, fail, file, hex, num, reEscape, size, sum, tick, utf8 } from '../lib.js';
import { bomOf, decode, encode, encodingName, pieces, readText, sameBytes, textOf } from '../bytes.js';
import { sha } from '../hash.js';
import { entries, sniff, unpack } from './files.js';

const { tool } = group('files');
const T = (id, name, desc, fields, run, tags, o = {}) => tool(id, name, desc, fields, run, { tags, ...o });
const where = (f) => f.path || f.webkitRelativePath || f.name;
const lineOf = (t, i) => { let n = 1; for (let k = t.indexOf('\n'); k >= 0 && k < i; k = t.indexOf('\n', k + 1)) n++; return n; };
const clip = (s, n = 60) => { const l = s.trim().split('\n')[0]; return l.length > n || s.trim().includes('\n') ? `${l.slice(0, n)} …` : l; };

/* ---------- find and replace, all or nothing ---------- */
function readChanges(s) {
  const out = []; let now = null, side = '';
  for (const [i, l] of s.split('\n').entries()) {
    const start = l.match(/^<<<<(?:\s+(\d+))?\s*$/);
    if (start) { if (now) fail(`Line ${i + 1}: the change before this one has no >>>> at its end.`); now = { times: +(start[1] ?? 1), old: [], new: [] }; side = 'old'; }
    else if (!now) { if (l.trim()) fail(`Line ${i + 1} stands outside of a change. A change starts with <<<< on its own line.`); }
    else if (/^====\s*$/.test(l) && side === 'old') side = 'new';
    else if (/^>>>>\s*$/.test(l)) { if (side === 'old') fail(`Line ${i + 1}: this change has no ==== between the old and the new text.`); out.push({ times: now.times, old: now.old.join('\n'), new: now.new.join('\n') }); now = null; }
    else now[side].push(l);
  }
  if (now) fail('The last change has no >>>> at its end.');
  out.forEach((c, i) => { if (!c.old) fail(`Change ${i + 1} has no old text to look for.`); if (!c.times) fail(`Change ${i + 1} must be found at least once.`); });
  return out.length ? out : fail('Add at least one change.');
}
T('safe-replace', 'Safe Replace', 'Change text in many files, but only if every old text is found exactly as often as it should', {
  f: many('Drop files or a folder', '*', { together: true, hint: 'Your own files are not changed. You get changed copies with the same folders.' }),
  s: area('Changes', '<<<<\nversion = "1.2.0"\n====\nversion = "1.3.0"\n>>>>', { rows: 10, hint: 'Old text between <<<< and ====, new text between ==== and >>>>. As many changes as you like, over several lines too. "<<<< 3" means that it must be there 3 times.' }),
  each: pick('Count', [['all', 'In all files together'], ['each', 'In every file on its own']]),
}, async (v, ctx) => {
  const list = readChanges(v.s.replace(/\r\n/g, '\n')), docs = [], wrong = [], skipped = [], hits = list.map(() => []);
  for (const [i, f] of v.f.entries()) {
    if (ctx.signal.aborted) return null;
    ctx.progress(i / v.f.length, `Reading ${where(f)}`);
    const b = f.size < 2 ** 27 ? await bytesOf(f) : null, t = b && readText(b);
    if (!t) { skipped.push(where(f)); continue; }
    const crlf = (t.text.match(/\r\n/g) ?? []).length, eol = crlf * 2 > (t.text.match(/\n/g) ?? []).length ? '\r\n' : '\n', cuts = [];
    list.forEach((c, k) => {
      const re = new RegExp(reEscape(c.old).replace(/\n/g, '\\r?\\n'), 'g'); let n = 0;
      for (let m; (m = re.exec(t.text)); re.lastIndex = m.index + 1) { cuts.push({ from: m.index, to: m.index + m[0].length, k }); hits[k].push(`${where(f)}:${lineOf(t.text, m.index)}`); n++; }
      if (v.each === 'each' && n !== c.times) wrong.push({ Change: k + 1, 'Old text': clip(c.old), Problem: `${num(n)} times instead of ${num(c.times)}`, Where: where(f) });
    });
    if (!cuts.length) continue;
    cuts.sort((x, y) => x.from - y.from);
    cuts.forEach((c, i) => { if (i && c.from < cuts[i - 1].to) wrong.push({ Change: c.k + 1, 'Old text': clip(list[c.k].old), Problem: `overlaps change ${cuts[i - 1].k + 1}`, Where: `${where(f)}:${lineOf(t.text, c.from)}` }); });
    let out = '', end = 0; for (const c of cuts) { out += t.text.slice(end, c.from) + list[c.k].new.replace(/\n/g, eol); end = c.to; }
    const mark = t.bom ? bomOf(t.enc) : new Uint8Array(), { bytes, lost } = encode(out + t.text.slice(end), t.enc);
    if (lost.size) wrong.push({ Change: '', 'Old text': '', Problem: `${encodingName(t.enc)} has no ${[...lost.keys()].slice(0, 5).join(' ')}`, Where: where(f) });
    else if (!sameBytes(encode(t.text, t.enc).bytes, b.subarray(mark.length))) wrong.push({ Change: '', 'Old text': '', Problem: `can't be written back in ${encodingName(t.enc)} without changing other letters`, Where: where(f) });
    const x = file([mark, bytes], f.name, f.type); if (f.path || f.webkitRelativePath) x.path = where(f);
    docs.push(x);
  }
  if (v.each === 'all') list.forEach((c, k) => { if (hits[k].length !== c.times) wrong.push({ Change: k + 1, 'Old text': clip(c.old), Problem: `${num(hits[k].length)} times instead of ${num(c.times)}`, Where: hits[k].slice(0, 5).join(', ') + (hits[k].length > 5 ? ' …' : '') }); });
  if (wrong.length) return parts(bad('✗ Nothing was changed, because not every old text was found as it should.'), rows(wrong), skipped.length ? `Skipped, because it is no text: ${clip(skipped.join(', '), 200)}` : null);
  const total = sum(hits.map((x) => x.length));
  return parts(note(`✓ ${num(total)} ${total === 1 ? 'place' : 'places'} changed in ${num(docs.length)} of ${num(v.f.length)} files.`), docs, rows(list.map((c, k) => ({ Change: k + 1, 'Old text': clip(c.old), 'New text': clip(c.new), Where: hits[k].join(', ') }))), skipped.length ? `Skipped, because it is no text: ${clip(skipped.join(', '), 200)}` : null);
}, 'find replace patch many files exact', { go: 'Replace' });

/* ---------- two logs side by side ---------- */
const LINE = String.raw`(?<time>(?:\d{4}-\d\d-\d\d[T ])?\d+(?:[:.,]\d+)*)(?:Z|\s?(?:ms|us|s)\b)?[\s\]):|,;>-]*(?<event>.+)`;
const UNIT = { s: 1, ms: 1e-3, us: 1e-6, f: 1 / 60 };
// "12:34:56.789", with or without a date, or a plain number, in seconds.
export function seconds(s, unit = 's') {
  const m = s.trim().replace(/,(\d+)$/, '.$1').match(/^(?:(\d{4}-\d\d-\d\d)[T ])?((?:\d+:)*)(\d+(?:\.\d+)?)$/);
  if (!m) return NaN;
  return !m[1] && !m[2] ? m[3] * UNIT[unit] : (m[1] ? Date.parse(m[1]) / 1000 : 0) + m[2].split(':').slice(0, -1).reduce((t, x) => (t + +x) * 60, 0) + +m[3];
}
// The folders of a path, up to the last slash. After a drive letter, their names may have spaces and brackets. "3/4", "10MB/20MB" and dates are no paths.
const LETTER = String.raw`[^\s"'<>|:*?\\/()[\]{}=;,#]`, NO_SHARE = String.raw`(?![-+~]?\d${LETTER}*/\d)`;
const FOLDERS = new RegExp(String.raw`(?<!${LETTER})(?:[a-z]:[\\/]+(?:(?:[^\s."'<>|:*?\\/]+ ${NO_SHARE})*[^\s"'<>|:*?\\/]*[\\/]+)*|${NO_SHARE}(?:${LETTER}*[\\/]+)+)`, 'gi');
T('log-compare', 'Log Compare', 'Two logs of the same run: which events are missing, and how far apart are the rest', {
  a: one('First log', '*'), b: one('Second log', '*'),
  re: text('How a line is read', LINE, { def: LINE, hint: 'A regular expression. (?<time>…) takes the time out of a line and (?<event>…) the name of the event. Other lines are skipped.' }),
  unit: pick('Plain numbers are', [['s', 'Seconds'], ['ms', 'Milliseconds'], ['us', 'Microseconds'], ['f', 'Frames, 60 per second']]),
  zero: pick('Times count from', [['both', 'The first event that both have'], ['log', 'Zero, as written in the logs']]),
  off: numb('Off means more than (seconds)', 0.1, { min: 0 }), loose: check('Ignore the numbers in event names'), short: check('Ignore the folders in paths', false, { hint: 'C:\\Game\\a.bin counts as a.bin.' }), few: check('Show only what is off or missing'),
}, async (v, ctx) => {
  let re; try { re = new RegExp(v.re, 'iu'); } catch (e) { fail(`The regular expression does not work. ${e.message}`); }
  if (!/\(\?<time>/.test(v.re) || !/\(\?<event>/.test(v.re)) fail('The regular expression needs both (?<time>…) and (?<event>…).');
  const read = async (f) => {
    const l = (await textOf(f)).split(/\r?\n/), list = l.flatMap((x, i) => {
      const g = x.match(re)?.groups, t = g?.time ? seconds(g.time, v.unit) : NaN, name = g?.event?.trim();
      const bare = v.short ? name?.replace(FOLDERS, '') : name;
      return name && !Number.isNaN(t) ? [{ line: i + 1, t, name, key: v.loose ? bare.replace(/0x[\da-f]+|\d+(?:\.\d+)?/gi, '#') : bare }] : [];
    });
    return list.length ? { list, left: l.filter((x) => x.trim()).length - list.length } : fail(`No line of "${f.name}" has a time and an event. Change how a line is read.`);
  };
  const [a, b] = [await read(v.a), await read(v.b)], { diffArrays } = await import('diff'), pairs = [];
  ctx.progress(0.3, 'Matching the events'); await tick();
  const steps = diffArrays(a.list.map((x) => x.key), b.list.map((x) => x.key), { timeout: 20000 }) ?? fail('The two logs are too different to match their events. Check how a line is read.');
  let i = 0, j = 0;
  for (const s of steps) for (let n = s.value.length; n; n--) pairs.push([s.added ? null : a.list[i++], s.removed ? null : b.list[j++]]);
  const both = pairs.filter(([x, y]) => x && y), [za, zb] = v.zero === 'both' && both.length ? both[0].map((x) => x.t) : [0, 0], gap = ([x, y]) => y.t - zb - (x.t - za);
  const d = v.unit === 'us' ? 6 : 3, at = (x, z) => (x ? (x.t - z).toFixed(d) : ''), signed = (x) => `${x > 0 ? '+' : ''}${x.toFixed(d)} s`.replace(/^-(0\.0+ s)$/, '$1');
  const far = both.reduce((m, p) => (m && Math.abs(gap(m)) >= Math.abs(gap(p)) ? m : p), null), isLate = (p) => Math.abs(gap(p)) > v.off + 1e-9, late = both.filter(isLate), only = (k) => pairs.filter((p) => !p[1 - k]).length;
  const list = pairs.filter((p) => !v.few || !p[0] || !p[1] || isLate(p)), lost = only(0) + only(1);
  return parts(!both.length ? bad('The logs have no event in common.') : lost || late.length ? null : note(`✓ Both logs have the same events in the same order, and none is more than ${num(v.off, 6)} s off.`), {
    'Events in both': num(both.length), 'Only in the first log': num(only(0)), 'Only in the second log': num(only(1)), [`More than ${num(v.off, 6)} s off`]: num(late.length),
    ...(far && { 'Average difference': signed(sum(both.map(gap)) / both.length), 'Average size of it': `${(sum(both.map((p) => Math.abs(gap(p)))) / both.length).toFixed(d)} s`, 'Largest difference': `${signed(gap(far))}, ${clip(far[0].name)} (lines ${far[0].line} and ${far[1].line})` }),
    'Lines without a time or event': `${num(a.left)} and ${num(b.left)}`,
  }, list.length && rows(list.map((p) => ({ Event: clip((p[0] ?? p[1]).name, 100), 'Line 1': p[0]?.line ?? '–', 'Line 2': p[1]?.line ?? '–', 'Time 1': at(p[0], za), 'Time 2': at(p[1], zb), Difference: !p[1] ? 'only in the first' : !p[0] ? 'only in the second' : signed(gap(p)) })), { limit: 500, name: 'log-compare' }), 'A plus means that the event comes later in the second log.');
}, 'diff trace timing event order regression emulator port', { go: 'Compare', layout: 'stack' });

/* ---------- project check ---------- */
const blank = (s) => s.replace(/[^\n]/g, ' ');
const noComments = (t) => { let out = '', at = 0; for (;;) { const from = t.indexOf('<!--', at), to = from < 0 ? -1 : t.indexOf('-->', from + 4); if (to < 0) return out + t.slice(at); out += t.slice(at, from) + blank(t.slice(from, to + 3)); at = to + 3; } };
const noFences = (t) => noComments(t.replace(/^([ \t>]*)(`{3,}|~{3,})[^\n]*\n[^]*?(?:^[ \t>]*\2[`~]*[ \t]*$|(?![^]))/gm, blank));
const noCode = (t) => t.replace(/(`+)[^\n]*?\1/g, blank);
// The names that GitHub gives to headings, so that #links to them can be checked.
const gitSlug = (s) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/(^|\W)_([^_]+)_(?=\W|$)/g, '$1$2').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-').replace(/\ufe0f/g, '');
function anchors(t) {
  const seen = new Map(), out = new Set(), m = noFences(t);
  for (const [, a, b] of m.matchAll(/^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$|^ {0,3}([^\s#>|-].*)\n {0,3}(?:=+|-{2,})[ \t]*$/gm)) { const s = gitSlug(a ?? b), n = seen.get(s) ?? 0; seen.set(s, n + 1); out.add(n ? `${s}-${n}` : s); }
  for (const [, id] of m.matchAll(/<[^>]*\b(?:id|name)=["']([^"']+)["']/g)) out.add(id.toLowerCase());
  return out;
}
const linksOf = (t) => [/\]\(\s*(?:<([^>\n]*)>|((?:[^\s()]|\([^\s()]*\))+))(?:\s+["'(][^\n]*?)?\s*\)/g, /^ {0,3}\[(?!\^)[^\]\n]+\]:\s*<?([^\s>]+)>?/gm, /\b(?:href|src|srcset)="([^"\s]+)[^"\n]*"/g].flatMap((re) => [...noCode(noFences(t)).matchAll(re)].map((m) => ({ at: m.index, link: m[1] ?? m[2] })));
const NOBODY = /^(?:public|default|all|users?|user-?name|your?[-_ ]?(?:user)?[-_ ]?(?:name)?|name|me|runner(?:admin)?|vscode|node|app|root|ubuntu|linuxbrew|shared|some(?:one|body)|test(?:er)?|john|jane|alice|bob|foo|[a-z]|x+|\.+)$/i;
const HOME = /(?:\b[A-Za-z]:[\\/]{1,2}Users[\\/]{1,2}|\/(?:home|Users)\/)([^\\/\s"'`<>|:*?$%{}()[\],;\0-\x1f]+)/g, DRIVE = /(?<![A-Za-z0-9])[ABD-Z]:(?:\\{1,2}|\/)[^\\/\s"'`<>|*?:][^\s"'`<>|*?:]*/g, PDB = /[A-Za-z]:\\[^\0-\x1f"<>|*?]{1,250}\.pdb/gi;
const EMAIL = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*[A-Za-z0-9_%+-]@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, NO_EMAIL = /[@.]example\.|\.example$|no-?reply|^git@|\.(?:png|jpe?g|webp|svg|gif|avif|ico|tgz|zip|js|css)$/i;
// Does a pattern with stars fit? It only ever goes back to the last star. A regular expression tries all of them, which can take hours.
export function fits(pattern, s, star, same) {
  let i = 0, k = 0, back = -1, from = 0;
  while (k < s.length) { if (i < pattern.length && pattern[i] === star) { back = ++i; from = k; } else if (i < pattern.length && same(pattern[i], s[k])) { i++; k++; } else if (back < 0) return false; else { i = back; k = ++from; } }
  while (pattern[i] === star) i++;
  return i === pattern.length;
}
const letter = (p, c) => { if (p === '?' || p === c) return true; const not = p[1] === '!', l = p.slice(not ? 2 : 1, -1).match(/[^]-[^]|[^]/g); return !!l && l.some((x) => (x.length > 1 ? x[0] <= c && c <= x[2] : x === c)) !== not; };
const onePart = (p, name) => fits(p, name, '*', letter);
// Tells for a path if Git leaves it out. files: [folder with its last slash, text] of every .gitignore, the outer ones first.
export function ignorer(files) {
  // Each part of a path as its letters, * and groups such as [Bb]. "**" stands for any number of folders.
  const glob = (p) => p.split('/').flatMap((x, i, l) => (x !== '**' ? [x.match(/\[[^\]]+\]|[^]/g) ?? []] : i === l.length - 1 ? ['**', ['*']] : ['**'])), like = (g, path) => fits(g, path.split('/'), '**', onePart);
  const rules = files.flatMap(([dir, t]) => t.split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l && !l.startsWith('#')).map((l) => { const not = l.startsWith('!'), p = l.replace(/^[!\\]/, ''), s = p.replace(/^\/|\/$/g, ''); return { dir, not, folder: p.endsWith('/'), glob: glob(/^\/|\/./.test(p) ? s : `**/${s}`) }; }));
  const known = new Map(), out = (path, folder) => {
    const k = folder ? `${path}/` : path; if (known.has(k)) return known.get(k);
    const up = path.lastIndexOf('/'), yes = (up > 0 && out(path.slice(0, up), true)) || !(rules.findLast((r) => k.startsWith(r.dir) && k !== r.dir && (folder || !r.folder) && like(r.glob, path.slice(r.dir.length)))?.not ?? true);
    known.set(k, yes); return yes;
  };
  return (path) => out(path, false);
}
const PROSE = /^(?:md|markdown|txt|rst)$/, NO_PROSE = /^(?:cmakelists|requirements.*|robots)\.txt$/i, MAX = 2 ** 28, MARK_OK = /^(?:ps1|psm1|csv|cs|sln|vcxproj|props|rc|resx)$/;
T('project-check', 'Project Check', 'Find broken links, mixed line endings, long lines and private details in a folder', {
  f: many('Drop a project folder', '*', { folder: true, hint: 'Nothing is changed or sent anywhere. The app only reads.' }), skip: text('Leave out these folders', '', { def: '.git, node_modules, target, dist, build, __pycache__, .venv' }), git: check('Leave out what .gitignore names', true), links: check('Links in Markdown files', true),
  own: check('Paths of one PC and email addresses', true), all: check('Long lines in source files too'),
  width: numb('Longest line in text (0 = any)', 120, { min: 0, hint: 'In characters. Tables, code blocks and words that are longer on their own don\'t count.' }), words: area('Words that must not be in there (optional)', '', { rows: 3, hint: 'One per line, such as your name. Programs and other binary files are searched too. The result never repeats the word.' }),
}, async (v, ctx) => {
  const all = v.f.map((f) => [where(f), f]), skip = new Set(v.skip.split(',').map((x) => x.trim()).filter(Boolean)), rest = all.filter(([p]) => !p.split('/').slice(1, -1).some((d) => skip.has(d)));
  const ignores = v.git ? rest.filter(([, f]) => f.name === '.gitignore').sort(([a], [b]) => a.length - b.length) : [], ignored = ignorer(await Promise.all(ignores.map(async ([p, f]) => [p.slice(0, -f.name.length), await f.text()]))), list = rest.filter(([p]) => !ignored(p)), huge = [], words = v.words.split('\n').map((x) => x.trim()).filter(Boolean);
  const files = new Map(all), lower = new Map(all.map(([p]) => [p.toLowerCase(), p])), dirs = new Set(all.flatMap(([p]) => { const s = p.split('/').slice(0, -1); return s.map((_, i) => s.slice(0, i + 1).join('/')); })), top = all[0][0].includes('/') ? all[0][0].split('/')[0] : '';
  const out = [], counts = {}, ends = { LF: 0, CRLF: 0, mixed: 0 }, per = new Map(), marks = new Map(); let texts = 0, binary = 0;
  const add = (File, Line, kind, Problem) => { counts[kind] = (counts[kind] ?? 0) + 1; const k = `${File}|${kind}`, n = (per.get(k) ?? 0) + 1; per.set(k, n); if (n <= 20) out.push({ File, Line: Line ? String(Line) : '', Problem }); else if (n === 21) out.push({ File, Line: '…', Problem: `more of the same (${kind.toLowerCase()})` }); };
  const wordsIn = (t, put) => words.forEach((w, i) => { for (const m of t.matchAll(new RegExp(reEscape(w), 'gi'))) put(m.index, i + 1, !/[\p{L}\p{N}_]/u.test((t[m.index - 1] ?? '') + (t[m.index + m[0].length] ?? ''))); });
  const anchorsOf = async (p) => { if (!marks.has(p)) marks.set(p, anchors(readText(await bytesOf(files.get(p)))?.text.replace(/\r\n/g, '\n') ?? '')); return marks.get(p); };
  const broken = async (link, from) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\{|<|%7b)/i.test(link)) return null;
    let [path, anchor = ''] = link.split('#'); path = path.split('?')[0];
    try { path = decodeURIComponent(path); anchor = decodeURIComponent(anchor); } catch { return 'is not a valid link'; }
    const s = path.startsWith('/') ? [top].filter(Boolean) : from.split('/').slice(0, -1);
    for (const x of path.split('/')) if (x === '..') { if (s.length <= (top ? 1 : 0)) return null; s.pop(); } else if (x && x !== '.') s.push(x); // out of the folder: can't be checked here
    const to = path ? s.join('/') : from;
    if (!files.has(to)) return dirs.has(to) || !to ? null : lower.has(to.toLowerCase()) ? `is written ${lower.get(to.toLowerCase()).split('/').pop()} on disk` : 'leads to no file';
    return anchor && /\.(md|markdown)$/i.test(to) && !(await anchorsOf(to)).has(anchor.toLowerCase().replace(/\ufe0f/g, '').replace(/^user-content-/, '')) ? `has no heading #${anchor}` : null;
  };
  for (const [i, [p, f]] of list.entries()) {
    if (ctx.signal.aborted) return null;
    ctx.progress(i / list.length, `Reading ${p}`); await tick();
    const b = f.size < 2 ** 25 ? await bytesOf(f) : null, t = b && readText(b);
    if (!t) {
      binary++;
      if (!v.own && !words.length) continue;
      if (f.size > MAX) { huge.push(p); continue; }
      const seen = new Map(), found = new Map();
      await pieces(f, ctx, (d, _from, own) => {
        // Each piece is read as single bytes and as UTF-16 from both possible starts, which is how programs keep their texts.
        for (const [enc, o] of [['latin1', 0], ['utf-16le', 0], ['utf-16le', 1]]) {
          const wide = enc !== 'latin1', s = new TextDecoder(enc).decode(d.subarray(o)), mine = (k) => (wide ? k * 2 + o : k) < own;
          if (v.own) { for (const m of s.matchAll(PDB)) if (mine(m.index)) found.set(m[0], (found.get(m[0]) ?? 0) + 1); for (const m of s.matchAll(HOME)) if (mine(m.index) && !NOBODY.test(m[1]) && /^[\x20-\x7e]+$/.test(m[1]) && ![...found.keys()].some((x) => x.includes(m[0]))) found.set(m[0], (found.get(m[0]) ?? 0) + 1); }
          words.forEach((w, k) => { const as = wide ? w : new TextDecoder('latin1').decode(utf8(w)); for (const m of s.matchAll(new RegExp(reEscape(as), 'gi'))) if (mine(m.index)) { const c = seen.get(k) ?? [0, 0]; c[/[\p{L}\p{N}_]/u.test((s[m.index - 1] ?? '') + (s[m.index + m[0].length] ?? '')) ? 1 : 0]++; seen.set(k, c); } });
        }
      }, { over: 2048 });
      for (const [x, n] of found) add(p, 0, 'Private details', `Path on one PC: ${x}${n > 1 ? ` (${num(n)} ×)` : ''}`);
      for (const [k, [alone, inside]] of seen) add(p, 0, 'Your words', `Your word ${k + 1}: ${num(alone)} × on its own, ${num(inside)} × inside a longer word`);
      continue;
    }
    texts++;
    const s = t.text, e = ext(f.name), crlf = (s.match(/\r\n/g) ?? []).length, lf = (s.match(/\n/g) ?? []).length - crlf, prose = PROSE.test(e) && !NO_PROSE.test(f.name), md = /^(md|markdown)$/.test(e);
    if (crlf && lf) { ends.mixed++; const few = crlf < lf ? /\r\n/ : /(?<!\r)\n/; add(p, lineOf(s, s.search(few)), 'Mixed line endings', `Mixed line endings: ${num(lf)} LF and ${num(crlf)} CRLF`); } else if (crlf) ends.CRLF++; else if (lf) ends.LF++;
    if (t.enc !== 'utf-8') add(p, 0, 'Encoding', `Not UTF-8, but ${encodingName(t.enc)}`); else if (t.bom && !MARK_OK.test(e)) add(p, 1, 'Encoding', 'Starts with a byte order mark');
    for (const m of s.matchAll(/[\0-\x08\x0b\x0e-\x1a\x1c-\x1f\x7f\ufffd]/g)) add(p, lineOf(s, m.index), 'Strange letters', m[0] === '\ufffd' ? 'A broken letter (U+FFFD)' : `Control character U+${m[0].charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()}`);
    if (v.width && (prose || v.all)) (md ? noFences(s) : s).split(/\r?\n/).forEach((l, n) => { const len = l.length > v.width ? [...l].length : 0; if (len > v.width && !/^\s*\|/.test(l) && !l.split(/\s+/).some((w) => w.length > v.width)) add(p, n + 1, 'Long lines', `${num(len)} characters`); });
    if (v.links && md) for (const { at, link } of linksOf(s.replace(/\r\n/g, '\n'))) { const why = await broken(link, p); if (why) add(p, lineOf(s.replace(/\r\n/g, '\n'), at), 'Broken links', `${link} ${why}`); }
    if (v.own) {
      const seen = new Set(), put = (m, x) => { const k = `${lineOf(s, m.index)}|${m[0]}`; if (!seen.has(k)) { seen.add(k); add(p, lineOf(s, m.index), 'Private details', x); } };
      for (const m of s.matchAll(HOME)) if (!NOBODY.test(m[1])) put(m, `Path on one PC: ${m[0]}`);
      for (const m of s.matchAll(DRIVE)) if (!/^.:[\\/]{1,2}Users\b/.test(m[0])) put(m, `Path on one PC: ${m[0]}`);
      for (const m of s.matchAll(EMAIL)) if (!NO_EMAIL.test(m[0])) put(m, `Email address: ${m[0]}`);
    }
    wordsIn(s, (k, n, alone) => add(p, lineOf(s, k), 'Your words', `Your word ${n}${alone ? '' : ', inside a longer word'}`));
  }
  const total = sum(Object.values(counts));
  return parts(total ? bad(`✗ ${num(total)} ${total === 1 ? 'problem' : 'problems'} found.`) : note('✓ No problems found.'), { 'Text files': num(texts), 'Other files': num(binary), ...(all.length > list.length ? { 'Left out': num(all.length - list.length) } : {}), 'Line endings': Object.entries(ends).filter(([, n]) => n).map(([k, n]) => `${num(n)} ${k}`).join(', ') || '–', ...Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, num(n)])) }, huge.length ? `Not searched for private details, because they are bigger than ${size(MAX)}: ${huge.join(', ')}` : null, out.length ? rows(out, { limit: 1000, wrap: true, name: 'problems' }) : null);
}, 'lint docs links crlf bom private leak release', { go: 'Check' });

/* ---------- releases ---------- */
T('changelog-section', 'Changelog Section', 'The part of a changelog about one version, for release notes', {
  s: area('Changelog', '# Changelog\n\n## Unreleased\n\n- Not yet\n\n## 1.3.0 (2026-05-02)\n\n### Added\n\n- A dark theme, see [the guide]\n\n## 1.2.0 (2026-04-11)\n\n- First release\n\n[the guide]: https://example.org/guide', { rows: 12 }), v: text('Version (empty = the newest)', ''),
}, (v) => {
  const src = v.s.replace(/\r\n/g, '\n').split('\n'), plain = noFences(v.s.replace(/\r\n/g, '\n')).split('\n'), heads = [];
  plain.forEach((l, i) => { const m = l.match(/^(#{1,4})\s+(?:\S+\s+)?\[?(unreleased|v?\d+\.\d+[\w.+-]*)\]?(?=[\s:)(,–—-]|$)(.*)$/i); if (m && (!heads.length || m[1].length === heads[0].level)) heads.push({ i, level: m[1].length, version: m[2].replace(/^v/i, ''), rest: m[3].replace(/^\([^)]*:\/\/[^)]*\)/, '').replace(/[()[\]]/g, '').replace(/^[\s:–—-]+/, '').trim() }); });
  const want = v.v.trim().replace(/^v/i, ''), hit = heads.find((x) => (want ? x.version.toLowerCase() === want.toLowerCase() : !/^unreleased$/i.test(x.version)));
  if (!heads.length || (!hit && !want)) fail('There is no heading with a version number, such as "## 1.3.0 (2026-05-02)".');
  if (!hit) fail(`There is no version ${want}. The changelog has ${heads.slice(0, 8).map((x) => x.version).join(', ')}${heads.length > 8 ? ' …' : ''}.`);
  const next = plain.findIndex((l, i) => i > hit.i && (l.match(/^(#{1,6})\s/)?.[1].length ?? 9) <= hit.level), isRef = (l) => /^ {0,3}\[(?!\^)[^\]]+\]:\s/.test(l);
  const body = src.slice(hit.i + 1, next < 0 ? undefined : next).filter((l, k) => !isRef(plain[hit.i + 1 + k])).join('\n').trim(), low = body.toLowerCase();
  // Links that are explained elsewhere in the file would be dead in the release notes.
  const refs = plain.filter((l) => isRef(l) && low.includes(l.match(/\[[^\]]+\]/)[0].toLowerCase()));
  if (!body) fail(`Version ${hit.version} has nothing written under it.`);
  return parts({ Version: hit.version, ...(hit.rest ? { Date: hit.rest } : {}) }, code(body + (refs.length ? `\n\n${refs.join('\n')}` : ''), `release-notes-${hit.version}.md`));
}, 'release notes keep a changelog cut');

// DER, the format of certificates: every piece as { tag, start, from, to }.
const der = (b, i = 0, end = b.length) => { const l = []; while (i + 1 < end) { const start = i, tag = b[i]; let n = b[i + 1]; i += 2; if (n & 128) { let k = n & 127; for (n = 0; k--;) n = n * 256 + b[i++]; } if (!(i + n <= end)) break; l.push({ tag, start, from: i, to: i + n }); i += n; } return l; };
const inside = (b, x) => der(b, x.from, x.to);
async function certificate(b) {
  const tbs = inside(b, inside(b, der(b)[0])[0]), l = tbs[0].tag === 0xa0 ? tbs.slice(1) : tbs, KEYS = { 3: 'CN', 10: 'O', 6: 'C' };
  const person = (x) => { const o = {}; for (const set of inside(b, x)) for (const pair of inside(b, set)) { const [id, val] = inside(b, pair), k = b[id.from] === 0x55 && b[id.from + 1] === 4 && KEYS[b[id.from + 2]]; if (k) o[k] = decode(b.subarray(val.from, val.to), val.tag === 0x1e ? 'utf-16be' : 'utf-8') ?? '?'; } return [o.CN, o.O !== o.CN && o.O, o.C].filter(Boolean).join(', ') || '(no name)'; };
  const day = (x) => { const s = decode(b.subarray(x.from, x.to), 'utf-8'), y = x.tag === 0x17 ? `${+s.slice(0, 2) < 50 ? 20 : 19}${s.slice(0, 2)}` : s.slice(0, 4), r = s.slice(x.tag === 0x17 ? 2 : 4); return `${y}-${r.slice(0, 2)}-${r.slice(2, 4)}`; };
  const [from, to] = inside(b, l[3]).map(day), subject = person(l[4]), issuer = person(l[2]);
  return { serial: hex(b.subarray(l[0].from, l[0].to)), facts: { 'Signed by': subject, 'Certificate from': issuer === subject ? 'the signer itself (self-signed)' : issuer, 'Certificate valid': `${from} to ${to}`, 'Certificate SHA-256': (await sha(b, 256)).toUpperCase().replace(/..(?=.)/g, '$&:') } };
}
// The certificate that made a PKCS #7 signature. The others in there only vouch for it.
async function signer(b) {
  const [, box] = inside(b, der(b)[0]), l = inside(b, inside(b, box)[0]), certs = l.find((x) => x.tag === 0xa0), who = inside(b, inside(b, l.at(-1))[0])[1], serial = who.tag === 0x30 ? inside(b, who)[1] : who, all = [];
  for (const c of inside(b, certs)) if (c.tag === 0x30) all.push(await certificate(b.slice(c.start, c.to)));
  return (all.find((c) => c.serial === hex(b.subarray(serial.from, serial.to))) ?? all[0]).facts;
}
const orUnread = async (fn) => { try { return await fn(); } catch { return { 'Signed by': 'a signature that could not be read' }; } };
const EXTRA = [
  [/^(vcruntime|msvcp|concrt|vccorlib|vcomp|mfc)\d+(_\w+)?d\.dll$|^ucrtbased\.dll$/i, '✗ Debug build. Other PCs don\'t have this.'], [/^(vcruntime|msvcp|concrt|vccorlib|vcomp|mfc|msvcr)\d+\w*\.dll$/i, 'Needs the Visual C++ Redistributable, or must lie beside the program.'],
  [/^(d3dx\d+_\d+|d3dcompiler_4[36]|d3dx11_\d+|xinput1_[123]|xaudio2_[0-7]|x3daudio1_\d|xapofx1_\d|xactengine\w+)\.dll$/i, 'Needs the old DirectX runtime from June 2010.'], [/^vulkan-1\.dll$/i, 'Comes with the graphics driver.'],
  [/^(api-ms-win-|ext-ms-)/i, 'Part of Windows 10 and 11.'], [/^(kernel32|kernelbase|user32|gdi32|gdiplus|advapi32|shell32|shlwapi|shcore|ole32|oleaut32|oleacc|ws2_32|wsock32|mswsock|winmm|version|comctl32|comdlg32|imm32|setupapi|d3d9|d3d10|d3d10_1|d3d11|d3d12|dxgi|dcomp|dxva2|d3dcompiler_47|d2d1|dwrite|ddraw|opengl32|glu32|bcrypt|bcryptprimitives|crypt32|cryptui|ntdll|ncrypt|dwmapi|uxtheme|iphlpapi|dhcpcsvc|winhttp|wininet|urlmon|rpcrt4|secur32|userenv|hid|cfgmgr32|powrprof|psapi|dbghelp|msvcrt|ucrtbase|propsys|dinput|dinput8|dsound|xinput1_4|xinput9_1_0|xinputuap|xaudio2_[89]|mf|mfplat|mfreadwrite|mfuuid|mmdevapi|avrt|normaliz|wintrust|netapi32|wtsapi32|dnsapi|usp10|windowscodecs|winspool|msimg32|credui|wldap32|cabinet|msi|synchronization|runtimeobject|combase|mscoree|magnification|winusb|usbd|sensapi|wevtapi|pdh|ksuser|evr|quartz|avicap32|msacm32|msvfw32|avifil32|mpr|fwpuclnt|rstrtmgr|profapi|sspicli|virtdisk|uiautomationcore|tbs|bthprops|aclui|authz|wldp|bluetoothapis|wlanapi|msvcp_win|ncryptprotect)\.(dll|drv|cpl)$/i, 'Part of Windows.'],
];
async function windows(b, f) {
  const d = new DataView(b.buffer), pe = d.getUint32(0x3c, true); if (pe + 24 > b.length || d.getUint32(pe, true) !== 0x4550) fail(`"${f.name}" is an old DOS program, or damaged.`);
  // A place that is in no part of the file is NaN, and DataView would read that as the start of the file.
  const real = (o) => (o >= 0 ? o : b.length), u16 = (o) => d.getUint16(real(o), true), u32 = (o) => d.getUint32(real(o), true), opt = pe + 24, wide = u16(opt) === 0x20b, dirs = opt + (wide ? 112 : 96), dir = (i) => (i < u32(dirs - 4) ? [u32(dirs + i * 8), u32(dirs + i * 8 + 4)] : [0, 0]);
  const parts_ = Array.from({ length: u16(pe + 6) }, (_, i) => { const o = opt + u16(pe + 20) + i * 40; return { va: u32(o + 12), len: Math.max(u32(o + 8), u32(o + 16)), raw: u32(o + 20) }; });
  const place = (rva) => { const s = parts_.find((x) => rva >= x.va && rva < x.va + x.len); return s ? rva - s.va + s.raw : NaN; }, str = (o) => { let e = o; while (b[e]) e++; return String.fromCharCode(...b.subarray(o, e)); };
  const dlls = new Map(), names = (start, step, at, how) => { if (start) for (let o = place(start); o + step <= b.length && u32(o + at); o += step) { const n = str(place(u32(o + at) - (step === 32 && !(u32(o) & 1) ? u32(opt + 28) : 0))); if (n) dlls.set(n.toLowerCase(), [n, how]); } }; // old delay-loading holds full addresses
  names(dir(13)[0], 32, 4, 'when first used'); names(dir(1)[0], 20, 12, 'at the start');
  const info = {}, res = place(dir(2)[0]), sub = (o, id) => { for (let i = 0, n = u16(o + 12) + u16(o + 14); i < n; i++) { const e = o + 16 + i * 8; if (id === undefined || u32(e) === id) return res + (u32(e + 4) & 0x7fffffff); } };
  const kind = dir(2)[0] ? sub(res, 16) : 0;
  let odd = false;
  if (kind) try {
    const at = sub(sub(kind)), from = place(u32(at)), v = b.slice(from, from + u32(at + 4)), w = new DataView(v.buffer), four = (n) => (n + 3) & ~3, z = (o) => { let e = o; while (e + 1 < v.length && (v[e] || v[e + 1])) e += 2; return [decode(v.subarray(o, e), 'utf-16le') ?? '', e + 2]; };
    const walk = (o, end) => { while (o + 6 < end) { const len = w.getUint16(o, true); if (!len) break; const vlen = w.getUint16(o + 2, true), [key, past] = z(o + 6), body = four(past); if (key === 'VS_VERSION_INFO') { if (vlen >= 52) { const n = (k) => `${w.getUint16(body + k + 2, true)}.${w.getUint16(body + k, true)}.${w.getUint16(body + k + 6, true)}.${w.getUint16(body + k + 4, true)}`; info['Version number'] = n(8); } walk(four(body + vlen), Math.min(end, o + len)); } else if (key === 'StringFileInfo' || /^[0-9a-f]{8}$/i.test(key)) walk(body, Math.min(end, o + len)); else if (vlen && key !== 'VarFileInfo') info[key] = z(body)[0].trim(); o = four(o + len); } };
    walk(0, v.length);
  } catch { odd = true; }
  const [sigAt, sigLen] = dir(4), show = { ProductName: 'Name', FileDescription: 'Description', 'Version number': 'Version number', FileVersion: 'File version', ProductVersion: 'Product version', CompanyName: 'Company', LegalCopyright: 'Copyright' };
  const signed = sigLen > 8 ? await orUnread(() => signer(b.slice(sigAt + 8, sigAt + u32(sigAt)))) : { 'Signed by': 'nobody. Windows SmartScreen may warn people.' };
  return parts({
    Kind: `${u16(pe + 22) & 0x2000 ? 'Windows library' : u16(opt + 68) === 3 ? 'Windows command line program' : 'Windows program'}${dir(14)[0] ? ' (.NET)' : ''}`, 'Made for': { 0x14c: '32-bit (x86)', 0x8664: '64-bit (x64)', 0xaa64: '64-bit ARM', 0x1c4: '32-bit ARM' }[u16(pe + 4)] ?? `processor 0x${u16(pe + 4).toString(16)}`, Size: size(f.size),
    ...(odd ? { 'Version details': 'damaged' } : {}), ...(kind ? Object.fromEntries(Object.entries(show).filter(([k]) => info[k]).map(([k, n]) => [n, info[k]])) : { 'Version number': 'none in the file' }), ...signed, 'File SHA-256': await sha(b, 256),
  }, dlls.size ? rows([...dlls.values()].map(([n, how]) => ({ 'Needed library': n, Loaded: how, Remark: EXTRA.find(([re]) => re.test(n))?.[1] ?? 'Not a usual part of Windows. It probably has to come with the program.' })).sort((x, y) => /^Part|^Comes/.test(x.Remark) - /^Part|^Comes/.test(y.Remark)), { wrap: true }) : 'It needs no libraries.', sigLen > 8 ? 'This shows who signed the file. If the signature is still valid is up to Windows: right-click the file, Properties, Digital Signatures.' : null);
}
// Android keeps its manifest as packed XML. Gives every element as [name, { attribute: value }].
const UNREAD = 'The manifest in this APK could not be read.';
function manifest(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.length), u16 = (o) => d.getUint16(o, true), u32 = (o) => d.getUint32(o, true), IDS = { 0x01010003: 'name', 0x0101021b: 'versionCode', 0x0101021c: 'versionName', 0x0101020c: 'minSdkVersion', 0x01010270: 'targetSdkVersion', 0x0101000f: 'debuggable' }, out = []; let strings = [], ids = [];
  // Many texts can share one place, so that a small file becomes a huge one.
  let room = 2 ** 25; const bytes = (p, n) => ((room -= n) < 0 ? fail(UNREAD) : b.subarray(p, p + n));
  if (b.length < 8 || u16(0) !== 3) fail(UNREAD);
  for (let o = u16(2); o + 8 <= b.length && u32(o + 4) >= 8; o += u32(o + 4)) {
    const type = u16(o), body = o + u16(o + 2);
    if (type === 1) {
      const eight = u32(o + 16) & 256, start = o + u32(o + 20);
      if (body + u32(o + 8) * 4 > b.length) fail(UNREAD);
      strings = Array.from({ length: u32(o + 8) }, (_, i) => { let p = start + u32(body + i * 4); if (eight) { p += b[p] & 128 ? 2 : 1; let n = b[p++]; if (n & 128) n = ((n & 127) << 8) | b[p++]; return decode(bytes(p, n), 'utf-8') ?? '?'; } let n = u16(p); p += 2; if (n & 0x8000) { n = ((n & 0x7fff) << 16) | u16(p); p += 2; } return new TextDecoder('utf-16le').decode(bytes(p, n * 2)); });
    } else if (type === 0x180) ids = Array.from({ length: (u32(o + 4) - u16(o + 2)) / 4 }, (_, i) => u32(body + i * 4));
    else if (type === 0x102) {
      const a = {}, from = body + u16(body + 8), step = u16(body + 10);
      for (let i = 0; i < u16(body + 12); i++) { const p = from + i * step, k = u32(p + 4), t = b[p + 15], x = u32(p + 16); a[IDS[ids[k]] ?? strings[k]] = t === 3 ? strings[x] : t === 0x12 ? x !== 0 : t === 1 ? `kept in the resources (0x${x.toString(16)})` : String(x | 0); }
      out.push([strings[u32(body + 4)], a]);
    }
  }
  return out;
}
const ANDROID = { 19: '4.4', 21: '5.0', 22: '5.1', 23: '6', 24: '7.0', 25: '7.1', 26: '8.0', 27: '8.1', 28: '9', 29: '10', 30: '11', 31: '12', 32: '12L', 33: '13', 34: '14', 35: '15', 36: '16' };
async function android(b, f) {
  const all = (await entries(f)).map((e) => e.name), got = await unpack(f, all.filter((n) => /^(AndroidManifest\.xml|META-INF\/[^/]+\.(RSA|DSA|EC))$/i.test(n))), x = got.find((e) => e.path === 'AndroidManifest.xml') ?? fail('There is no AndroidManifest.xml in this file.'), raw = await bytesOf(x), els = (() => { try { return manifest(raw); } catch { return fail(UNREAD); } })(), of = (n) => els.find(([k]) => k === n)?.[1] ?? {}, d = new DataView(b.buffer), api = (n) => (n ? `${n}${ANDROID[n] ? ` (Android ${ANDROID[n]})` : ''}` : '–');
  const ways = [], seen = new Map(); let end = b.length - 22; while (end > 0 && d.getUint32(end, true) !== 0x06054b50) end--;
  const v1 = got.find((e) => /\.(RSA|DSA|EC)$/i.test(e.name)); if (v1) { ways.push('v1'); const s = await orUnread(async () => signer(await bytesOf(v1))); seen.set(s['Certificate SHA-256'] ?? 'v1', s); }
  // Newer signatures stand in a block of their own, right before the list of files at the end.
  const list = d.getUint32(end + 16, true);
  if (list > 32 && decode(b.subarray(list - 16, list), 'utf-8') === 'APK Sig Block 42') {
    const len = (o) => Number(d.getBigUint64(o, true)), u32 = (o) => d.getUint32(o, true);
    for (let o = list - len(list - 24); o < list - 24; o += 8 + len(o)) {
      const name = { 0x7109871a: 'v2', 0xf05368c0: 'v3', 0x1b93ad61: 'v3.1' }[u32(o + 8)]; if (!name) continue;
      ways.push(name); const digests = o + 12 + 12, cert = digests + 4 + u32(digests) + 4, s = await orUnread(async () => (await certificate(b.slice(cert + 4, cert + 4 + u32(cert)))).facts); seen.set(s['Certificate SHA-256'] ?? name, s);
    }
  }
  const cpus = [...new Set(all.map((n) => n.match(/^lib\/([^/]+)\//)?.[1]).filter(Boolean))], needs = els.filter(([k]) => /^uses-permission/.test(k)).map(([, a]) => a.name), m = of('manifest');
  return parts({
    Kind: 'Android app', Package: m.package ?? '–', Version: m.versionName ?? '–', 'Version code': m.versionCode ?? '–', 'Runs from API': api(of('uses-sdk').minSdkVersion), 'Made for API': api(of('uses-sdk').targetSdkVersion), Processors: cpus.join(', ') || 'any', Size: size(f.size),
    ...(of('application').debuggable === true ? { 'Debug build': '✗ yes. Don\'t publish this one.' } : {}), 'Signature kinds': ways.join(', ') || 'not signed, so Android won\'t install it', ...[...seen.values()][0], 'File SHA-256': await sha(b, 256),
  }, seen.size > 1 ? bad('✗ The signatures were made with different certificates.') : null, ways.length ? 'This shows whose certificate is in the file. If the signature fits the content was not checked: "apksigner verify" does that.' : null, needs.length ? rows([...new Set(needs)].sort().map((n) => ({ Permission: n }))) : 'It asks for no permissions.');
}
T('program-inspector', 'Program Inspector', 'Version, signature and needed libraries of an EXE, DLL or APK', { f: one('Drop an EXE, DLL or APK', '.exe,.dll,.sys,.scr,.apk') }, async (v) => {
  const b = await bytesOf(v.f).catch(() => fail('This file is too big to read at once.')), k = await sniff(v.f);
  if (k.ext !== 'exe' && k.ext !== 'apk') fail(`"${v.f.name}" is not a Windows program or an Android app, but: ${k.name}.`);
  try { return await (k.ext === 'exe' ? windows : android)(b, v.f); } catch (e) { if (e instanceof RangeError || e instanceof TypeError) fail(`"${v.f.name}" is damaged, or cut off.`); throw e; }
}, 'pe dll apk certificate signer fingerprint vcruntime manifest');
