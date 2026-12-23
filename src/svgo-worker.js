// One SVG for one job, so that a difficult file can't freeze the window. See optimize() in tools/design.js.
import { optimize } from '/lib/svgo/dist/svgo.browser.js';

onmessage = ({ data: { s, o } }) => { try { postMessage({ value: optimize(s, o).data }); } catch (e) { postMessage({ error: `This SVG could not be optimized: ${e.message.split('\n')[0]}` }); } };
