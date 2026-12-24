// npm run build: writes the licences of everything that ships inside the app next to BaiserKit.exe, and puts kit.exe and BaiserKit's own licence there.
// Electron and Chromium bring their own files (LICENSE and LICENSES.chromium.html).
const { execFileSync } = require('node:child_process');
const { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..'), out = path.join(root, 'dist', 'BaiserKit-win32-x64', 'THIRD-PARTY-LICENCES.txt');
const { packages } = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const parts = [`BaiserKit contains the software and fonts below, unchanged. Each keeps its own licence.

heic-to (LGPL-3.0, with libheif and libde265), @mediabunny/mp3-encoder (with LAME, LGPL-2.0, https://lame.sourceforge.io),
7z-wasm (7-Zip as WebAssembly, LGPL-2.1 or later, used here under LGPL-3.0; source: https://github.com/use-strict/7z-wasm and https://www.7-zip.org),
the Meiki models in src/models (LGPL-3.0) and mediabunny (MPL-2.0) are used as separate files. To put in your own version, unpack resources/app.asar with "npx @electron/asar extract", replace the files and pack it again.`];

for (const [where, p] of Object.entries(packages)) {
  const dir = path.join(root, where);
  if (!where || p.dev || where.includes('@napi-rs/') || !existsSync(dir)) continue;
  const info = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')), files = readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && /^(licen[cs]e|copying|notice)/i.test(f.name)).map((f) => f.name);
  const home = info.repository?.url ?? info.repository ?? info.homepage ?? `https://www.npmjs.com/package/${info.name}`, by = info.author?.name ?? info.author ?? '';
  parts.push(`${info.name} ${p.version}\n${p.license}\n${home}\n\n${files.map((f) => readFileSync(path.join(dir, f), 'utf8').trim()).join('\n\n') || `The package has no licence file. It names the licence "${p.license}"${by && ` and the author ${by}`}.`}`);
}
parts.push(`Noto Serif JP (cut down to the characters this app shows)\nOFL-1.1\n\n${readFileSync(path.join(root, 'src', 'fonts', 'NotoSerifJP-LICENSE.txt'), 'utf8').trim()}`);
// What is built into those packages, or comes from elsewhere, and is not named by them.
const text = (...p) => readFileSync(path.join(root, ...p), 'utf8').trim(), own = (n) => text('build', 'licences', n), lame = ['node_modules', '@mediabunny', 'mp3-encoder', 'licenses', 'lame'];
parts.push(`LAME (inside @mediabunny/mp3-encoder)\nLGPL-2.0\nhttps://lame.sourceforge.io\n\n${text(...lame, 'LICENSE')}\n\n${text(...lame, 'COPYING')}`,
  `ONNX Runtime (inside onnxruntime-web)\nMIT\nhttps://github.com/microsoft/onnxruntime\n\n${own('onnxruntime.txt')}`,
  `Leptonica (inside tesseract-wasm)\nBSD-2-Clause\nhttps://github.com/DanBloomberg/leptonica\n\n${own('leptonica.txt')}`,
  `Tesseract (inside tesseract-wasm) and its English data (inside @tesseract.js-data/eng)\nApache-2.0\nhttps://github.com/tesseract-ocr\n\n${own('apache-2.0.txt')}`,
  `unRAR (inside 7z-wasm). Its code may not be used to develop a RAR (WinRAR) compatible archiver.\n\n${text('node_modules', '7z-wasm', 'unRarLicense.txt')}`,
  `Draco (Google), inside three\nApache-2.0\nhttps://github.com/google/draco\n\nThe text of the licence is the same as for Tesseract above.`,
  `meshoptimizer (Arseny Kapoulkine), inside three\nMIT\nhttps://github.com/zeux/meshoptimizer\n\nCopyright (c) 2016-2026 Arseny Kapoulkine\n\n${own('onnxruntime.txt').replace(/^[^]*?(?=Permission is hereby)/, '')}`,
  `Meiki text models\nLGPL-3.0\n\n${text('src', 'models', 'README.txt')}\n\n${text('node_modules', 'heic-to', 'LICENSE').replace(/^[^]*?(?= *GNU LESSER)/, '')}\n\n${own('gpl-3.0.txt')}`);
writeFileSync(out, parts.join(`\n\n${'='.repeat(100)}\n\n`).replace(/\r?\n/g, '\r\n'));
// The C# compiler that comes with Windows.
execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), ['/nologo', '/target:exe', '/platform:x64', '/optimize', `/win32icon:${path.join(__dirname, 'icon.ico')}`, `/out:${path.join(path.dirname(out), 'kit.exe')}`, path.join(__dirname, 'kit.cs')], { stdio: 'inherit' });
copyFileSync(path.join(root, 'LICENSE'), path.join(path.dirname(out), 'BaiserKit-LICENSE.txt')); // LICENSE there is Electron's
console.log(`${parts.length - 1} licences written to ${out}`);
