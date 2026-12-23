// npm run build: writes the licences of everything that ships inside the app next to BaiserKit.exe, and puts kit.cmd there.
// Electron and Chromium bring their own files (LICENSE and LICENSES.chromium.html).
const { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..'), out = path.join(root, 'dist', 'BaiserKit-win32-x64', 'THIRD-PARTY-LICENCES.txt');
const { packages } = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const parts = [`BaiserKit contains the software and fonts below, unchanged. Each keeps its own licence.

heic-to (LGPL-3.0, with libheif and libde265) and mediabunny (MPL-2.0) are used as separate files. To put in your own
version, unpack resources/app.asar with "npx @electron/asar extract", replace the folder in node_modules and pack it again.`];

for (const [where, p] of Object.entries(packages)) {
  const dir = path.join(root, where);
  if (!where || p.dev || where.includes('@napi-rs/') || !existsSync(dir)) continue;
  const info = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')), files = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f));
  const home = info.repository?.url ?? info.repository ?? info.homepage ?? `https://www.npmjs.com/package/${info.name}`, by = info.author?.name ?? info.author ?? '';
  parts.push(`${info.name} ${p.version}\n${p.license}\n${home}\n\n${files.map((f) => readFileSync(path.join(dir, f), 'utf8').trim()).join('\n\n') || `The package has no licence file. It names the licence "${p.license}"${by && ` and the author ${by}`}.`}`);
}
parts.push(`Noto Serif JP (cut down to the characters this app shows)\nOFL-1.1\n\n${readFileSync(path.join(root, 'src', 'fonts', 'NotoSerifJP-LICENSE.txt'), 'utf8').trim()}`);
writeFileSync(out, parts.join(`\n\n${'='.repeat(100)}\n\n`).replace(/\r?\n/g, '\r\n'));
copyFileSync(path.join(__dirname, 'kit.cmd'), path.join(path.dirname(out), 'kit.cmd'));
console.log(`${parts.length - 1} licences written to ${out}`);
