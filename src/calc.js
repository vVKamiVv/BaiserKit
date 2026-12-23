// A small calculator language. Own parser, because the app forbids eval.
import { fail } from './lib.js';

const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
export function fact(n) {
  if (n < 0 || !Number.isInteger(n)) fail('A factorial needs a whole number that is not negative.');
  let r = 1;
  for (let i = 2; i <= n && Number.isFinite(r); i++) r *= i;
  return r;
}
const choose = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - Math.min(k, n - k) + i)) / i; return Math.round(r); };
// No prototype, so that a name such as "constructor" is not found in these lists.
const FN = {
  __proto__: null, sqrt: Math.sqrt, cbrt: Math.cbrt, ln: Math.log, log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)), log2: Math.log2, exp: Math.exp, abs: Math.abs,
  floor: Math.floor, ceil: Math.ceil, round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, trunc: Math.trunc, sign: Math.sign, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  min: Math.min, max: Math.max, hypot: Math.hypot, sum: (...a) => a.reduce((x, y) => x + y, 0), avg: (...a) => a.reduce((x, y) => x + y, 0) / a.length,
  mod: (a, b) => a - b * Math.floor(a / b), gcd: (...a) => a.reduce(gcd), lcm: (...a) => a.reduce((x, y) => (x && y ? Math.abs(x * y) / gcd(x, y) : 0)), ncr: choose, npr: (n, k) => fact(n) / fact(n - k), fact, rand: () => Math.random(),
};
const TRIG = { __proto__: null, sin: Math.sin, cos: Math.cos, tan: Math.tan }, ARC = { __proto__: null, asin: Math.asin, acos: Math.acos, atan: Math.atan };
const CONST = { __proto__: null, pi: Math.PI, 'π': Math.PI, tau: 2 * Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2 };
export const NAMES = [...Object.keys(TRIG), ...Object.keys(ARC), ...Object.keys(FN)];

// Returns a function of its variables, so a plot can call it many times.
export function compile(src, { degrees = false } = {}) {
  const tok = [...src.replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/−/g, '-').matchAll(/\s*((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-zπ_][\wπ]*|\*\*|[-+*/^%!(),|√])|\s*(\S)/gi)].map((m) => (m[2] ? fail(`"${m[2]}" is not something I can calculate with.`) : m[1]));
  let i = 0;
  const peek = () => tok[i], eat = (t) => tok[i] === t && ++i;
  const need = (t) => { if (!eat(t)) fail(peek() === undefined ? `"${t}" is missing at the end.` : `Expected "${t}" before "${peek()}".`); };
  const add = () => { let a = mul(); for (;;) { if (eat('+')) { const x = a, y = mul(); a = (v) => x(v) + y(v); } else if (eat('-')) { const x = a, y = mul(); a = (v) => x(v) - y(v); } else return a; } };
  const starts = () => peek() !== undefined && (/^[\d.a-zπ_(√]/i.test(peek()));
  const mul = () => { let a = neg(); for (;;) { if (eat('*')) { const x = a, y = neg(); a = (v) => x(v) * y(v); } else if (eat('/')) { const x = a, y = neg(); a = (v) => x(v) / y(v); } else if (starts()) { const x = a, y = pow(); a = (v) => x(v) * y(v); } else return a; } };
  const neg = () => { if (eat('-')) { const x = neg(); return (v) => -x(v); } if (eat('+')) return neg(); return pow(); };
  const pow = () => { const a = post(); if (eat('^') || eat('**')) { const b = neg(); return (v) => a(v) ** b(v); } return a; };
  const post = () => { let a = prim(); for (;;) { if (eat('!')) { const x = a; a = (v) => fact(x(v)); } else if (eat('%')) { const x = a; a = (v) => x(v) / 100; } else return a; } };
  const prim = () => {
    const t = tok[i++];
    if (t === undefined) fail('The calculation stops too early.');
    if (/^[\d.]/.test(t)) { const n = Number(t); return () => n; }
    if (t === '(') { const a = add(); need(')'); return a; }
    if (t === '|') { const a = add(); need('|'); return (v) => Math.abs(a(v)); }
    if (t === '√') { const a = prim(); return (v) => Math.sqrt(a(v)); }
    if (/^[a-zπ_]/i.test(t)) {
      const k = t.toLowerCase();
      if (eat('(')) {
        const args = [];
        if (!eat(')')) { do args.push(add()); while (eat(',')); need(')'); }
        if (!args.length && k !== 'rand') fail(`Put a value in the brackets after ${t}.`);
        const vals = (v) => args.map((f) => f(v));
        // Pi is rounded, so sin(180°) and tan(90°) only come close to 0 and infinity.
        if (TRIG[k]) return (v) => { const a = args[0](v), x = TRIG[k](degrees ? ((a % 360) * Math.PI) / 180 : a); return Math.abs(x) < 1e-15 ? 0 : Math.abs(x) > 1e15 ? Infinity : x; };
        if (ARC[k]) return (v) => ARC[k](args[0](v)) * (degrees ? 180 / Math.PI : 1);
        if (FN[k]) return (v) => FN[k](...vals(v));
        return (v) => (Object.hasOwn(v, t) ? v[t] * args[0](v) : fail(`I don't know the function "${t}".`));
      }
      return (v) => (Object.hasOwn(v, t) ? v[t] : k in CONST ? CONST[k] : fail(FN[k] || TRIG[k] || ARC[k] ? `Put brackets after ${t}, such as ${t}(2).` : `I don't know "${t}".`));
    }
    return fail(`"${t}" is in an unexpected place.`);
  };
  const f = add();
  if (i < tok.length) fail(`"${peek()}" is in an unexpected place.`);
  return (vars = {}) => f(vars);
}
export const evaluate = (src, vars, opts) => compile(src, opts)(vars);
