// Every tool registers here. A tool is a form (fields), a function (run) and a result.
export const tools = new Map();
export const cats = [
  ['images', 'Images', '画'], ['pdf', 'PDF', '書'], ['data', 'Data', '表'], ['developer', 'Developer', '技'],
  ['text', 'Text', '文'], ['design', 'Design', '彩'], ['files', 'Files', '蔵'], ['utilities', 'Utilities', '具'],
  ['business', 'Business', '商'], ['social', 'Social', '交'], ['security', 'Security', '鍵'], ['media', 'Media', '映'],
].map(([id, name, kanji]) => ({ id, name, kanji }));
export const catOf = (id) => cats.find((c) => c.id === id);

function add(t) {
  if (tools.has(t.id)) throw new Error(`Two tools are called "${t.id}"`);
  tools.set(t.id, t);
}
// opts: go (button label; without it the tool runs as you type), tags, layout ('stack' | 'even')
export const group = (cat) => ({
  tool: (id, name, desc, fields, run, opts = {}) => add({ id, name, desc, cat, fields, run, ...opts }),
  // A tool with its own page: mount(el, {files}) builds it and may return a cleanup function.
  screen: (id, name, desc, mount, opts = {}) => add({ id, name, desc, cat, mount, ...opts }),
});

/* field types */
export const text = (label, ex = '', o = {}) => ({ t: 'text', label, ex, ...o });
export const area = (label, ex = '', o = {}) => ({ t: 'area', label, ex, ...o });
export const pass = (label, o = {}) => ({ t: 'pass', label, ...o });
export const numb = (label, def, o = {}) => ({ t: 'num', label, def, ...o });
export const slide = (label, def, min, max, step = 1, o = {}) => ({ t: 'range', label, def, min, max, step, ...o });
export const pick = (label, options, def, o = {}) => ({ t: 'pick', label, options: options.map((x) => (Array.isArray(x) ? x : [x, x])), def, ...o });
export const check = (label, def = false, o = {}) => ({ t: 'check', label, def, ...o });
export const color = (label, def, o = {}) => ({ t: 'color', label, def, ...o });
export const date = (label, def, o = {}) => ({ t: 'date', label, def, ...o });
export const stamp = (label, def, o = {}) => ({ t: 'stamp', label, def, ...o });
export const time = (label, def, o = {}) => ({ t: 'time', label, def, ...o });
export const one = (label, accept, o = {}) => ({ t: 'file', label, accept, ...o });
export const many = (label, accept, o = {}) => ({ t: 'files', label, accept, ...o });
// Rectangles drawn on a preview. from(v) returns the canvas to draw on. Values are fractions of its size.
export const rects = (label, from, o = {}) => ({ t: 'rects', label, from, ...o });
// Start and end of a clip, as {from, to} in seconds. from(values) returns {el: canvas or null, length}.
export const span = (label, from, o = {}) => ({ t: 'span', label, from, ...o });
// Page thumbnails of the PDF in field `of`, picked by clicking. The value is text such as "1-3, 5".
export const pages = (label, o = {}) => ({ t: 'pages', label, of: 'file', def: '', ...o });

export const IMG = 'image/*,.heic,.heif,.ppm';
export const PDF = '.pdf';
export const AUD = 'audio/*,video/*,.vag';
export const VID = 'video/*';

/* results that need more than their type says */
export const code = (value, name) => ({ $: 'text', value, name });
export const big = (value) => ({ $: 'text', value, big: true });
export const note = (value) => ({ $: 'note', value });
export const html = (value) => ({ $: 'html', value });
export const rows = (list, o = {}) => ({ $: 'rows', list, ...o });
export const stage = (el) => ({ $: 'stage', el });
// A plain string among the parts is a short remark, not a result to copy.
export const parts = (...list) => ({ $: 'parts', list: list.filter((x) => x !== null && x !== undefined && x !== false && x !== '').map((x) => (typeof x === 'string' ? note(x) : x)) });
