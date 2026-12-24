// npm run release: builds the app and packs it for a GitHub release, with its checksum.
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readdirSync, readFileSync, renameSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const { version } = require('../package.json'), at = (n) => path.join(__dirname, '..', 'dist', n), folder = `BaiserKit-${version}`, name = `${folder}-windows-x64.zip`;
const odd = readdirSync(at('BaiserKit-win32-x64'), { recursive: true }).find((n) => /[^ -~]/.test(n));
if (odd) throw new Error(`"${odd}": only plain letters, because the updater unpacks with the tar of Windows, which knows just the letters of the PC's own language.`);
rmSync(at(name), { force: true });
renameSync(at('BaiserKit-win32-x64'), at(folder)); // the name that people see after unpacking
// The tar that comes with Windows writes ZIP files too. Git brings another one, which can't.
try { execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-c', '-f', at(name), '-C', at(''), folder], { stdio: 'inherit' }); } finally { renameSync(at(folder), at('BaiserKit-win32-x64')); }
writeFileSync(at('SHA256SUMS.txt'), `${createHash('sha256').update(readFileSync(at(name))).digest('hex')}  ${name}\n`);
console.log(`${name} and SHA256SUMS.txt are in dist`);
