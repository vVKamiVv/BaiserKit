// npm run build: turns off what BaiserKit.exe has no use for, so that no other program can run its own scripts through it.
// Electron keeps these switches in the exe, after a fixed text: a version, their number, and "0" or "1" for each (https://www.electronjs.org/docs/latest/tutorial/fuses).
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const file = path.join(__dirname, '..', 'dist', 'BaiserKit-win32-x64', 'BaiserKit.exe'), exe = readFileSync(file), mark = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX'), at = exe.indexOf(mark) + mark.length;
if (at < mark.length || exe.indexOf(mark, at) >= 0 || exe[at] !== 1) throw new Error('Electron keeps its switches in another way now. Look at its page about fuses.');
for (const n of [0, 2, 3, 7]) { // ELECTRON_RUN_AS_NODE, NODE_OPTIONS, --inspect, and more rights for file:// pages
  if (exe[at + 2 + n] !== 0x31 && exe[at + 2 + n] !== 0x30) throw new Error(`Switch ${n} is not there.`);
  exe[at + 2 + n] = 0x30;
}
writeFileSync(file, exe);
console.log('4 switches turned off in BaiserKit.exe');
