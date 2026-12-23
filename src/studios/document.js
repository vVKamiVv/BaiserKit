// Invoices and everything built like one. One screen, one layout, nine kinds of document.
import { btn, encode, esc, h, htmlToPdf, loadImage, save, scaled, dataUrl, store, sum, toast } from '../lib.js';

const GOODS = [['d', 'Description', 'text'], ['q', 'Qty', 'number'], ['p', 'Price', 'number']];
const KINDS = {
  invoice: { title: 'Invoice', no: 'INV-001', to: 'Bill to', due: 'Due', extra: [['po', 'PO number'], ['terms', 'Payment terms']], notes: 'Thank you for your business.' },
  receipt: { title: 'Receipt', no: 'REC-001', to: 'Received from', extra: [['method', 'Paid with']], paid: true, notes: 'Paid in full. Thank you.' },
  quote: { title: 'Quote', no: 'QUO-001', to: 'Prepared for', due: 'Valid until', extra: [['project', 'Project']], notes: 'This quote is valid until the date above.' },
  bill: { title: 'Bill', no: 'BILL-001', to: 'Customer', due: 'Due', extra: [['terms', 'Payment terms']], notes: '' },
  expense: { title: 'Expense report', no: 'EXP-001', from: 'Employee', to: 'Approved by', due: 'Period ends', extra: [['project', 'Project']], cols: [['w', 'Date', 'text'], ['c', 'Category', 'text'], ['d', 'Description', 'text'], ['p', 'Amount', 'number']], notes: 'Receipts are attached.' },
  packing: { title: 'Packing slip', no: 'PS-001', to: 'Ship to', extra: [['order', 'Order number'], ['carrier', 'Carrier'], ['track', 'Tracking number']], cols: [['s', 'Item no.', 'text'], ['d', 'Description', 'text'], ['q', 'Ordered', 'number'], ['z', 'Shipped', 'number']], free: true, notes: 'Please check the contents when the parcel arrives.' },
  order: { title: 'Purchase order', no: 'PO-001', to: 'Supplier', ship: 'Deliver to', due: 'Deliver by', extra: [['terms', 'Payment terms']], notes: 'Please confirm this order.' },
  proforma: { title: 'Proforma invoice', no: 'PRO-001', to: 'Bill to', due: 'Valid until', extra: [['terms', 'Payment terms'], ['incoterm', 'Delivery terms']], notes: 'This is not a tax invoice.' },
  credit: { title: 'Credit note', no: 'CN-001', to: 'Credit to', extra: [['invoice', 'For invoice'], ['reason', 'Reason']], notes: '' },
};
const CURRENCIES = 'USD EUR GBP INR JPY CNY AUD CAD CHF SEK NOK DKK PLN CZK HUF RON TRY BRL MXN ARS CLP COP PEN BOB ZAR NGN KES EGP AED SAR ILS SGD HKD KRW TWD THB IDR MYR PHP VND NZD'.split(' ');
const day = (n = 0) => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
// Rounds the way people do: 1.005 becomes 1.01, although the stored number is slightly smaller.
export const round = (x, d = 2) => Math.sign(x) * Number(`${Math.round(Number(`${Math.abs(x).toFixed(9)}e${d}`))}e-${d}`);
const digits = (cur) => new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits;

export function totals(v, kind) {
  const d = digits(v.cur), amount = (it) => round((KINDS[kind].cols ? 1 : +it.q || 0) * (+it.p || 0), d);
  const sub = round(sum(v.items.map(amount)), d), off = round(v.offKind === '%' ? (sub * (+v.off || 0)) / 100 : +v.off || 0, d);
  const tax = round(((sub - off) * (+v.tax || 0)) / 100, d), ship = round(+v.shipping || 0, d), total = round(sub - off + tax + ship, d);
  return { amount, sub, off, tax, ship, total, paid: round(+v.paid || 0, d) };
}
const CSS = `.doc{color:#15151a;font:13px/1.5 'Space Grotesk','Segoe UI',sans-serif;background:#fff}.doc *{box-sizing:border-box}.doc header{display:flex;justify-content:space-between;gap:24px;align-items:flex-start;border-bottom:3px solid var(--c);padding-bottom:18px}.doc h1{margin:0;font-size:30px;line-height:1;letter-spacing:-.02em;color:var(--c)}.doc .logo{max-width:180px;max-height:80px}.doc .pre{white-space:pre-line}.doc .meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin:18px 0}.doc small,.doc dt{color:#66656e;font-size:11px;letter-spacing:.02em}.doc dl{margin:0}.doc dd{margin:0;font-weight:600}.doc .who{display:flex;gap:40px;margin:18px 0}.doc .who>div{flex:1}.doc table{width:100%;border-collapse:collapse;margin-top:8px}.doc th{text-align:left;font-size:11px;color:#66656e;border-bottom:1.5px solid #15151a;padding:6px 8px 6px 0}.doc td{border-bottom:1px solid #dddbd5;padding:8px 8px 8px 0;vertical-align:top;overflow-wrap:anywhere}.doc .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.doc tr{break-inside:avoid}.doc .sum{margin:14px 0 0 auto;width:300px;break-inside:avoid}.doc .sum td{border:0;padding:4px 0}.doc .sum .all td{border-top:2px solid var(--c);font-size:17px;font-weight:700;padding-top:8px}.doc footer{margin-top:28px;white-space:pre-line;color:#3c3b43;break-inside:avoid}`;

function render(v, kind) {
  const K = KINDS[kind], t = totals(v, kind), cols = K.cols ?? GOODS, f = new Intl.NumberFormat('en-US', { style: 'currency', currency: v.cur }), when = (s) => (s ? new Date(`${s}T00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '');
  const meta = [['Number', v.no], ['Date', when(v.date)], K.due && [K.due, when(v.due)], ...K.extra.map(([k, l]) => [l, v[k]])].filter((x) => x && x[1]);
  const line = (label, n, cls = '') => `<tr class="${cls}"><td>${esc(label)}</td><td class="n">${esc(f.format(n))}</td></tr>`;
  const showAmount = !K.cols && !K.free;
  return `<div class="doc" style="--c:${/^#[0-9a-f]{6}$/i.test(v.color) ? v.color : '#111114'}"><header><div><h1>${esc(v.title || K.title)}</h1><p class="pre"><b>${esc((v.from ?? '').split('\n')[0])}</b>${esc((v.from ?? '').split('\n').slice(1).map((x) => `\n${x}`).join(''))}</p></div>${/^data:image\/(png|jpeg);base64,[\w+/=]+$/.test(v.logo ?? '') ? `<img class="logo" src="${v.logo}" alt="">` : ''}</header>
<dl class="meta">${meta.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
<div class="who"><div><small>${esc(K.to)}</small><div class="pre">${esc(v.to)}</div></div>${K.ship ? `<div><small>${esc(K.ship)}</small><div class="pre">${esc(v.ship)}</div></div>` : ''}</div>
<table><thead><tr>${cols.map(([, l, ty]) => `<th class="${ty === 'number' ? 'n' : ''}">${esc(l)}</th>`).join('')}${showAmount ? '<th class="n">Amount</th>' : ''}</tr></thead><tbody>${v.items.map((it) => `<tr>${cols.map(([k, , ty]) => `<td class="${ty === 'number' ? 'n' : 'pre'}">${esc(k === 'p' ? f.format(+it.p || 0) : it[k] ?? '')}</td>`).join('')}${showAmount ? `<td class="n">${esc(f.format(t.amount(it)))}</td>` : ''}</tr>`).join('')}</tbody></table>
${K.free ? '' : `<table class="sum"><tbody>${t.off || t.tax || t.ship ? line('Subtotal', t.sub) : ''}${t.off ? line(v.offKind === '%' ? `Discount (${v.off}%)` : 'Discount', -t.off) : ''}${t.tax ? line(`${v.taxName || 'Tax'} (${v.tax}%)`, t.tax) : ''}${t.ship ? line('Shipping', t.ship) : ''}${line(kind === 'credit' ? 'Total credit' : K.paid ? 'Total paid' : 'Total', t.total, 'all')}${t.paid ? line('Already paid', -t.paid) + line('Still to pay', round(t.total - t.paid, digits(v.cur)), 'all') : ''}</tbody></table>`}
<footer>${esc(v.notes)}</footer></div>`;
}
const SAMPLE = { expense: [{ w: day(-3), c: 'Travel', d: 'Train to the client', p: 42.5 }, { w: day(-2), c: 'Food', d: 'Team lunch', p: 61 }], packing: [{ s: 'A-100', d: 'Ceramic mug', q: 4, z: 4 }, { s: 'B-20', d: 'Loose tea, 250 g', q: 2, z: 1 }] };
const fresh = (kind) => ({ no: KINDS[kind].no, date: day(), due: KINDS[kind].due ? day(14) : '', from: 'Your name or company\nStreet 1\nCity', to: 'Customer name\nStreet 2\nCity', ship: '', cur: 'USD', color: '#c81d25', items: structuredClone(SAMPLE[kind] ?? [{ d: 'Design work', q: 8, p: 60 }, { d: 'Hosting, one year', q: 1, p: 120 }]), tax: kind === 'expense' ? 0 : 10, taxName: 'Tax', off: 0, offKind: '%', shipping: 0, paid: 0, notes: KINDS[kind].notes });

// A saved document can be damaged, or from another version. What doesn't fit gives way to the usual value.
function restore(kind, saved) {
  const v = fresh(kind);
  for (const [k, x] of Object.entries(saved ?? {})) if (k === 'items' ? Array.isArray(x) : typeof x === 'string' || (typeof x === 'number' && typeof v[k] === 'number')) v[k] = k === 'items' ? x.filter((i) => i && typeof i === 'object').map((i) => ({ ...i })) : x;
  if (!CURRENCIES.includes(v.cur)) v.cur = 'USD';
  return v;
}

export const documentMaker = (kind) => (root) => {
  const K = KINDS[kind], key = `doc-${kind}`;
  let v = restore(kind, store.get(key, {}));
  const page = h('div'), shadow = page.attachShadow({ mode: 'open' });
  const paint = () => { store.set(key, v); shadow.innerHTML = `<style>${CSS}.doc{padding:44px;min-height:1000px}</style>${render(v, kind)}`; }; // every value is escaped in render()
  const inp = (label, k, type = 'text', o = {}) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), h('input', { type, value: v[k] ?? '', step: 'any', oninput: (e) => { v[k] = e.target.value; paint(); }, ...o }));
  const big = (label, k) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), h('textarea', { value: v[k] ?? '', rows: 3, style: { minHeight: '5rem' }, oninput: (e) => { v[k] = e.target.value; paint(); } }));
  const sel = (label, k, list) => { const s = h('select', { onchange: () => { v[k] = s.value; paint(); } }, list.map((x) => h('option', { value: Array.isArray(x) ? x[0] : x }, Array.isArray(x) ? x[1] : x))); s.value = v[k]; return h('label', { class: 'field' }, h('span', { class: 'label' }, label), s); };
  const cols = K.cols ?? GOODS, form = h('div', { class: 'panel studio' });
  const kept = () => store.get('docs', []).filter((d) => d?.v), drafts = () => kept().filter((d) => d.kind === kind);

  function draw() {
    const items = h('div', { class: 'studio', style: { gap: '.4rem' } }, v.items.map((it, i) => h('div', { style: { display: 'grid', gridTemplateColumns: `${cols.map(([k, , t]) => (k === 'd' ? '3fr' : t === 'number' ? '1fr' : '1.4fr')).join(' ')} 28px`, gap: '.3rem' } },
      cols.map(([k, l, t]) => h('input', { type: t, step: 'any', placeholder: l, 'aria-label': `${l}, line ${i + 1}`, value: it[k] ?? '', oninput: (e) => { it[k] = e.target.value; paint(); } })), h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove line ${i + 1}`, onclick: () => { v.items.splice(i, 1); draw(); } }, '×'))),
    btn('Add a line', () => { v.items.push({ q: 1 }); draw(); form.querySelectorAll('[data-items] input')[(v.items.length - 1) * cols.length]?.focus(); }, { class: 'btn small' }));
    items.dataset.items = '';
    const logo = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { try { const c = await loadImage(logo.files[0], 600), k = Math.min(1, 600 / c.width, 300 / c.height); v.logo = await dataUrl(await encode(scaled(c, Math.max(1, c.width * k), Math.max(1, c.height * k)), 'png', 100, 'logo')); draw(); } catch (e) { toast(e.message); } } });
    const list = drafts();
    form.replaceChildren(h('div', { class: 'bar' }, btn('Save as PDF', async () => { const p = v.paper ?? 'A4'; save(await htmlToPdf(render(v, kind), `${(v.no || K.title).replace(/[\\/:*?"<>|]/g, '-')}.pdf`, { css: CSS, margin: 16, paper: p })); }, { class: 'btn main' }),
      btn('Keep a copy', () => { if (store.set('docs', [{ kind, name: `${v.no} · ${(v.to ?? '').split('\n')[0]}`, v }, ...kept().filter((d) => !(d.kind === kind && d.v.no === v.no))].slice(0, 200))) toast('Kept'); draw(); }, { class: 'btn small' }), btn('New', () => { const n = v.no.replace(/\d+$/, (d) => String(+d + 1).padStart(d.length, '0')); v = { ...fresh(kind), from: v.from, logo: v.logo, cur: v.cur, color: v.color, tax: v.tax, taxName: v.taxName, paper: v.paper, no: n, items: [{ q: 1 }] }; draw(); }, { class: 'btn small' })),
    list.length > 0 && h('div', { class: 'bar' }, h('label', {}, 'Kept copies', h('select', { onchange: (e) => { const d = list[+e.target.value]; if (d) { v = restore(kind, d.v); draw(); } } }, h('option', { value: '' }, `${list.length} saved`), list.map((d, i) => h('option', { value: i }, d.name)))), btn('Delete this one', () => { store.set('docs', kept().filter((d) => !(d.kind === kind && d.v.no === v.no))); draw(); }, { class: 'btn small' })) || '',
    h('div', { class: 'row' }, inp('Number', 'no'), inp('Date', 'date', 'date'), K.due && inp(K.due, 'due', 'date')), h('div', { class: 'row' }, K.extra.map(([k, l]) => inp(l, k))),
    big(K.from ?? 'From', 'from'), big(K.to, 'to'), K.ship ? big(K.ship, 'ship') : '', h('span', { class: 'kicker' }, 'LINES'), items,
    K.free ? '' : h('div', { class: 'row' }, sel('Currency', 'cur', CURRENCIES), inp('Tax (%)', 'tax', 'number'), inp('Tax name', 'taxName'), inp('Discount', 'off', 'number'), sel('Discount in', 'offKind', [['%', 'percent'], ['x', 'money']]), inp('Shipping', 'shipping', 'number'), ['invoice', 'bill', 'proforma', 'order'].includes(kind) && inp('Already paid', 'paid', 'number')),
    big('Notes', 'notes'), h('div', { class: 'row' }, inp('Title', 'title', 'text', { placeholder: K.title }), inp('Colour', 'color', 'color'), sel('Paper', 'paper', ['A4', 'Letter'])),
    h('div', { class: 'bar' }, btn(v.logo ? 'Change the logo' : 'Add a logo', () => logo.click(), { class: 'btn small' }), logo, v.logo && btn('Remove the logo', () => { delete v.logo; draw(); }, { class: 'btn small' }), btn('Clear everything', () => { v = fresh(kind); draw(); }, { class: 'btn small' })));
    paint();
  }
  v.paper ??= 'A4';
  root.append(h('div', { class: 'tool even' }, form, h('div', { style: { border: '1px solid var(--soft)', overflow: 'auto', position: 'sticky', top: 0, maxHeight: '86vh' } }, page)));
  draw();
};
