// Patterns run here so that a slow one can be stopped. See regex() in lib.js.
onmessage = ({ data: { op, pattern, flags, text, to } }) => {
  try {
    const re = new RegExp(pattern, flags);
    if (op === 'replace') { let n = 0; for (const _ of text.matchAll(new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`))) n++; postMessage({ value: { text: text.replace(re, to), count: flags.includes('g') ? n : Math.min(n, 1) } }); }
    else if (op === 'map') postMessage({ value: text.map((x) => x.replace(re, to)) });
    else if (op === 'split') postMessage({ value: text.split(re).map((x) => x ?? '') });
    else {
      const all = flags.includes('g') || flags.includes('y') ? [...text.matchAll(flags.includes('g') ? re : new RegExp(pattern, `${flags}g`))] : [text.match(re)].filter(Boolean);
      postMessage({ value: all.slice(0, 20000).map((m) => ({ index: m.index, text: m[0], groups: m.slice(1), named: m.groups ? { ...m.groups } : null })) });
    }
  } catch (e) { postMessage({ error: e.message }); }
};
