// npm test: the parts of the test side by side, each in an app of its own. With CAT, ID, PART or KIT, a single run of smoke.js.
const { spawn } = require('node:child_process');
const { availableParallelism } = require('node:os');
const path = require('node:path');
const electron = require('electron');

const one = ['CAT', 'ID', 'PART', 'KIT'].some((k) => process.env[k]), parts = one ? [process.env.PART] : ['exact', 'exact-2', 'exact-3', 'commands', '1/6', '2/6', '3/6', '4/6', '5/6', '6/6'], t0 = Date.now();
const run = (PART) => new Promise((ok) => {
  let out = '';
  const p = spawn(electron, [path.join(__dirname, '..'), '--smoke'], { env: PART ? { ...process.env, PART } : process.env });
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { if (one) process.stdout.write(d); else out += d; });
  p.on('close', (code) => { if (!one) console.log(`== ${PART}, ${Math.round((Date.now() - t0) / 1000)} s\n${out.trim()}`); if (code !== 0) process.exitCode = 1; ok(); });
});
// Some checks look at the clock, so a small PC runs fewer parts at once.
for (let i = Math.max(1, availableParallelism() - 2); i--;) (async () => { while (parts.length) await run(parts.shift()); })();
