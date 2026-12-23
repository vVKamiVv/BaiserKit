// Made-up sample data. Names and domains are generic on purpose.
import { fail } from './lib.js';

const FIRST = 'Ada,Ben,Chloe,Dev,Elena,Farid,Grace,Hiro,Ines,Jonas,Kira,Leo,Maya,Nils,Olu,Priya,Quinn,Rosa,Sam,Tara,Umar,Vera,Wes,Xenia,Yuki,Zane'.split(',');
const LAST = 'Adams,Berg,Costa,Dubois,Eriksen,Fischer,Garcia,Haddad,Ito,Jensen,Kaur,Lopez,Moreau,Novak,Okafor,Park,Quist,Rossi,Silva,Tanaka,Usman,Vogel,Weber,Yilmaz,Zhang'.split(',');
const CITY = 'Lisbon,Osaka,Lyon,Nairobi,Toronto,Bergen,Lima,Seoul,Graz,Porto,Pune,Cork,Quito,Malmo,Turin'.split(',');
const COUNTRY = 'Portugal,Japan,France,Kenya,Canada,Norway,Peru,South Korea,Austria,India,Ireland,Ecuador,Sweden,Italy'.split(',');
const WORDS = 'river,stone,paper,lamp,window,garden,copper,cloud,signal,harbor,orbit,maple,violet,ember,delta,meadow,cobalt,anchor'.split(',');
const COMPANY = ['Works', 'Labs', 'Studio', 'Supply', 'Systems', 'Partners'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const two = (n) => String(n).padStart(2, '0');
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export const TYPES = {
  __proto__: null,
  id: (i) => i + 1, uuid: () => crypto.randomUUID(), firstName: () => pick(FIRST), lastName: () => pick(LAST), name: () => `${pick(FIRST)} ${pick(LAST)}`,
  email: () => `${pick(FIRST)}.${pick(LAST)}${int(1, 99)}@example.com`.toLowerCase(), username: () => `${pick(WORDS)}_${pick(FIRST).toLowerCase()}${int(1, 99)}`, phone: () => `+1 555 01${two(int(0, 99))} ${int(1000, 9999)}`,
  company: () => `${cap(pick(WORDS))} ${pick(COMPANY)}`, city: () => pick(CITY), country: () => pick(COUNTRY), street: () => `${int(1, 220)} ${cap(pick(WORDS))} Street`, zip: () => String(int(10000, 99999)),
  int: () => int(0, 1000), price: () => +(Math.random() * 500 + 1).toFixed(2), percent: () => int(0, 100), bool: () => Math.random() < 0.5,
  date: () => `${int(2020, 2026)}-${two(int(1, 12))}-${two(int(1, 28))}`, datetime: () => new Date(Date.UTC(int(2020, 2026), int(0, 11), int(1, 28), int(0, 23), int(0, 59), int(0, 59))).toISOString(),
  color: () => `#${int(0, 0xffffff).toString(16).padStart(6, '0')}`, url: () => `https://example.com/${pick(WORDS)}/${pick(WORDS)}`, ip: () => `192.0.2.${int(1, 254)}`,
  word: () => pick(WORDS), sentence: () => `${cap(pick(WORDS))} ${Array.from({ length: int(4, 9) }, () => pick(WORDS)).join(' ')}.`, status: () => pick(['active', 'pending', 'closed']),
};
export const TYPE_HINT = `Types: ${Object.keys(TYPES).join(', ')}, or choices such as red|green|blue`;
export const SCHEMA = 'id: id\nname: name\nemail: email\ncity: city\nplan: free|pro|team\nsignup: date';
export function mock(schema, count) {
  const cols = schema.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [key, type = 'word'] = l.split(/\s*[:=]\s*/);
    const make = type.includes('|') ? () => pick(type.split('|')) : TYPES[type] ?? TYPES[Object.keys(TYPES).find((k) => k.toLowerCase() === type.toLowerCase())];
    if (!make) fail(`"${type}" is not a type I know. ${TYPE_HINT}`);
    return [key, make];
  });
  if (!cols.length) fail('Add at least one field, for example "name: name".');
  return Array.from({ length: Math.min(100000, Math.max(1, count || 1)) }, (_, i) => Object.fromEntries(cols.map(([k, f]) => [k, f(i)])));
}
