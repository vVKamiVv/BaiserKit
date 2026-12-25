// Answers that must be exactly right. Runs inside the app after page.js. Gives back [{ name, ok, got }]. exact-2.js has more of them.
// The expected values come from published test vectors or were worked out outside the app.
(async () => {
  const { call, sample, flat, filesOf, pdfText, hidden, L } = T, out = [];
  const [sec, hash, util, doc, office, P, scan, js] = await Promise.all(['/tools/security.js', '/hash.js', '/tools/utilities.js', '/studios/document.js', '/office.js', '/pdf.js', '/studios/scanner.js', '/csv.js'].map((x) => import(x)));
  const { add, is, words, says, refuses } = T.checks(out);

  /* ---------- hashes, codes and encryption ---------- */
  const abc = L.utf8('abc');
  await is('MD5', hash.md5(abc), '900150983cd24fb0d6963f7d28e17f72');
  await is('MD5 of nothing', hash.md5(new Uint8Array()), 'd41d8cd98f00b204e9800998ecf8427e');
  await is('MD5 over a block edge', hash.md5(L.utf8('12345678901234567890123456789012345678901234567890123456789012345678901234567890')), '57edf4a22be3c955ac49da2e2107b67a');
  const long = L.file(new Uint8Array(2 ** 24 + 70001).map((_, i) => (i * i) >> 7), 'long.bin'), go = { signal: new AbortController().signal, progress() {} };
  await is('Checksums in pieces are the same', hash.hashFile(long, hash.KINDS, go, 0).then((o) => JSON.stringify(o)), JSON.stringify(await hash.allHashes(await L.bytesOf(long))));
  await is('CRC-32', hash.crc32(L.utf8('123456789')), 'cbf43926');
  await says('SHA family', 'hash-generator', { text: 'abc', key: '' }, 'a9993e364706816aba3e25717850c26c9cd0d89d', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f');
  await says('HMAC-SHA-256', 'hash-generator', { text: 'what do ya want for nothing?', key: 'Jefe' }, '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
  const secret = '1234567890'.repeat(7);
  for (const [at, h, len, want] of [[59, 'SHA-1', 20, '94287082'], [59, 'SHA-256', 32, '46119246'], [59, 'SHA-512', 64, '90693936'], [1111111109, 'SHA-1', 20, '07081804'], [20000000000, 'SHA-256', 32, '77737706']]) await is(`TOTP ${h} at ${at}`, sec.totp(L.utf8(secret.slice(0, len)), { at: at * 1000, digits: 8, hash: h }), want);
  await says('Base32', 'base32-encoder', { mode: 'enc', text: 'foobar' }, 'MZXW6YTBOI======');
  await says('Base64', 'base64', { text: 'Größe ✓', f: null }, 'R3LDtsOfZSDinJM=');
  await says('Morse', 'morse-code', { mode: 'enc', text: 'SOS 1' }, '... --- ... / .----');
  await says('JWT signature', 'jwt-inspect', { text: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c', key: 'your-256-bit-secret' }, 'John Doe');
  const box = await sec.seal(abc, 'right');
  await is('Encryption comes back', sec.unseal(box, 'right').then((b) => L.deutf8(b)), 'abc');
  await refuses('Encryption refuses a wrong password', () => sec.unseal(box, 'wrong'));
  const bent = new Uint8Array(box); bent[bent.length - 1] ^= 1;
  await refuses('Encryption notices a changed byte', () => sec.unseal(bent, 'right'));
  const twice = await sec.seal(abc, 'right');
  add('Encryption never repeats itself', L.hex(new Uint8Array(box)) !== L.hex(new Uint8Array(twice)), 'the same bytes twice');

  /* ---------- money ---------- */
  await says('Loan', 'loan-calculator', { p: 200000, r: 6, y: 30, x: 0 }, '1,199.10');
  await says('EMI', 'emi-calculator', { p: 100000, r: 10, n: 12 }, '8,791.59');
  await says('Loan without interest', 'emi-calculator', { p: 1200, r: 0, n: 12 }, '100');
  await says('Compound interest', 'compound-interest', { p: 1000, add: 0, r: 5, y: 10, n: '1' }, '1,628.89');
  await says('Simple interest', 'simple-interest', { p: 1000, r: 5, t: 3, u: '1' }, '1,150');
  await says('CAGR', 'cagr-calculator', { a: 1000, b: 2000, y: 5 }, '14.87');
  await says('VAT added', 'vat-calculator', { p: 100, r: 20, mode: 'add' }, '120');
  await says('VAT taken out', 'vat-calculator', { p: 119, r: 19, mode: 'cut' }, '100', '19');
  await says('Two discounts', 'discount-calculator', { p: 100, d: 20, e: 10, t: 0 }, '72');
  await is('Rounding half a cent up', doc.round(1.005), 1.01);
  await is('Rounding below zero', doc.round(-1.005), -1.01);
  await is('Rounding sums', doc.round(0.1 + 0.2), 0.3);

  /* ---------- units, numbers, dates ---------- */
  await says('Mile', 'length-converter', { n: 1, from: (await import('/registry.js')).tools.get('length-converter').fields.from.options.find(([, l]) => /^Mile/.test(l))[0] }, '1.609344');
  await says('Fahrenheit', 'temperature-converter', { n: -40, from: (await import('/registry.js')).tools.get('temperature-converter').fields.from.options.find(([, l]) => /^Celsius/.test(l))[0] }, '-40', '233.15');
  await says('Roman', 'roman-numerals', { n: '1994' }, 'MCMXCIV');
  await says('Roman back', 'roman-numerals', { n: 'MMXXVI' }, '2,026');
  await says('Prime', 'prime-checker', { n: 7919 }, 'prime');
  await says('Greatest divisor', 'gcd-lcm', { list: '12, 18, 30' }, '6', '180');
  await says('Fractions', 'fraction-calculator', { a: '1/3', op: '+', b: '1/6' }, '1/2');
  await says('Standard deviation', 'standard-deviation', { list: '2 4 4 4 5 5 7 9', k: 'p' }, '2');
  await says('Hex to decimal', 'number-base-converter', { n: 'ff', from: 16, to: 10 }, '255');
  await says('Days over a leap day', 'date-difference', { a: '2024-02-28', b: '2024-03-01', inc: false }, '2');
  await says('ISO week at new year', 'week-number', { a: '2021-01-03' }, '53');
  await says('Month end', 'add-days', { a: '2024-01-31', op: '1', d: 0, w: 0, m: 1, y: 0, biz: false, we: '60', hol: '' }, '2024');
  await says('Working days', 'working-days', { a: '2026-12-21', b: '2026-12-27', we: '60', hol: '2026-12-25' }, '4');
  await says('Summer time', 'timezone-converter', { t: '2026-07-01T12:00', from: 'America/New_York', to: 'UTC' }, '4:00');
  await says('Winter time', 'timezone-converter', { t: '2026-01-01T12:00', from: 'America/New_York', to: 'UTC' }, '5:00');
  await says('Subnet', 'subnet-calculator', { c: '192.168.1.10/26' }, '192.168.1.0', '192.168.1.63', '62', '255.255.255.192');
  await says('IP range', 'ip-range-to-cidr', { a: '10.0.0.0', b: '10.0.0.6' }, '10.0.0.0/30', '10.0.0.4/31', '10.0.0.6/32');

  /* ---------- barcodes ---------- */
  for (const t of ['https://example.org/?q=1', 'Grüße 世界 🎉']) await is(`QR code reads back: ${t}`, (async () => scan.readQr(await L.loadImage(filesOf(await call('qr-generator', { t })).find((f) => f.name.endsWith('.png')))))(), t);
  await is('Wi-Fi QR escapes its signs', (async () => scan.readQr(await L.loadImage(filesOf(await call('wifi-qr', { ssid: 'My;Net', pw: 'a:b', sec: 'WPA', hid: false })).find((f) => f.name.endsWith('.png')))))(), 'WIFI:T:WPA;S:My\\;Net;P:a\\:b;;');
  await refuses('EAN with a wrong check digit', () => call('ean-barcode', { t: '4006381333932' }));
  add('EAN check digit', (await filesOf(await call('ean-barcode', { t: '400638133393' })).find((f) => f.name.endsWith('.svg')).text()).replace(/<[^>]+>|\s/g, '').includes('4006381333931'), 'the last digit is not 1');

  /* ---------- data ---------- */
  const tricky = 'name,note\n"Smith, J","said ""hi""\nthen left"\nÄnne,', read = await js.parse(tricky);
  await is('CSV with quotes and line breaks', JSON.stringify([read.cols, ...read.rows]), JSON.stringify([['name', 'note'], ['Smith, J', 'said "hi"\nthen left'], ['Änne', '']]));
  for (const [v, code, want] of [[45000.5, 'yyyy-mm-dd hh:mm', '2023-03-15 12:00'], [1234.5, '#,##0.00', '1,234.50'], [0.256, '0.0%', '25.6%'], [-5, '0;(0)', '(5)'], [59, 'yyyy-mm-dd', '1900-02-28'], [61, 'yyyy-mm-dd', '1900-03-01'], [0.1 + 0.2, 'General', '0.3'], [1e6, '#,##0,"k"', '1,000k'], [1234567, '0.0,,', '1.2'], [0.75, 'h:mm AM/PM', '6:00 PM'], [12345678, '0.00E+00', '1.23E+07']]) await is(`Excel format ${code}`, office.format(v, code), want);

  /* ---------- pictures ---------- */
  const clean = filesOf(await call('exif-remover', { f: [await sample('jpg')] }))[0], bytes = new TextDecoder('latin1').decode(await L.bytesOf(clean));
  add('Photo details are gone', !/TestMaker/.test(bytes) && !(await (await import('/meta.js')).readMeta(clean)).gps, 'the camera name is still in the file');
  const before = await L.loadImage(await sample('jpg')), after = await L.loadImage(clean);
  add('The photo still stands upright', before.width === after.width && before.height === after.height, `${before.width}×${before.height} became ${after.width}×${after.height}`);
  { // A link picture: which part of a red, green and blue striped picture stays, and where the words are.
    const og = async (v) => L.loadImage(filesOf(await call('og-image-maker', v)).find((f) => f.name.endsWith('.png'))), dot = (c, x, y) => [...L.g2d(c).getImageData(x, y, 1, 1).data].slice(0, 3).join();
    const stripes = (w, ht) => { const c = L.canvas(w, ht), g = c.getContext('2d'); ['#ff0000', '#00ff00', '#0000ff'].forEach((x, i) => { g.fillStyle = x; if (w > ht) g.fillRect((i * w) / 3, 0, w / 3, ht); else g.fillRect(0, (i * ht) / 3, w, ht / 3); }); return L.encode(c, 'png', 100, 'stripes'); }, wide = await stripes(1890, 630), tall = await stripes(540, 1890);
    const kept = async (pic, k) => { const l = []; for (const p of [0, 50, 100]) l.push(dot(await og({ look: 'photo', pic, [k]: p }), 930, 315)); return l.join(' '); };
    await is('Link picture: the picture moves sideways', kept(wide, 'x'), '255,0,0 0,255,0 0,0,255'); await is('Link picture: the picture moves up and down', kept(tall, 'y'), '255,0,0 0,255,0 0,0,255');
    for (const site of ['example.org/a', 'https://example.org/a/', ' HTTP://example.org/a ']) await says(`Link picture: the site "${site}"`, 'og-image-maker', { site }, 'content="https://example.org/a/og-image.png"');
    const rows = (c, from = 0, to = 630) => { const { data: d } = L.g2d(c).getImageData(0, from, 660, to - from), l = []; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 128) l.push(from + Math.floor(i / 4 / 660)); return l.length ? [l[0], l.at(-1)] : []; };
    const long = { a: '#000000', b: '#ff0000', look: 'center', t: 'A very long title that needs a lot of room '.repeat(4), sub: 'Two lines of smaller words below it '.repeat(5) }, at = async (v) => rows(await og({ ...long, site: '', ...v })), [top, mid, low] = [await at({ at: 'top' }), await at({}), await at({ at: 'low' })];
    add('Link picture: words at the top, in the middle, at the bottom', top[0] >= 86 && top[0] < mid[0] && mid[0] < low[0] && top[1] < mid[1] && mid[1] < low[1] && low[1] < 580, [top, mid, low]);
    const full = await og({ ...long, at: 'low' }); add('Link picture: words at the bottom stay above the site', !rows(full, 532, 552).length && rows(full, 552).length === 2, [rows(full, 532, 552), rows(full, 552)]);
    await is('Link picture: with and without the short line', Promise.all([true, false].map((line) => og({ a: '#000000', b: '#ff0000', at: 'top', line }).then((c) => dot(c, 100, 63)))).then((l) => l.join(' ')), '255,0,0 0,0,0');
  }

  /* ---------- PDF ---------- */
  const pdf = await sample('pdf'), has = async (f, s, pw) => (await pdfText(f, pw)).text.includes(s), first = async (id, v) => filesOf(await call(id, { file: pdf, ...v }))[0];

  add('The search for hidden words works', await hidden(pdf, 'secret-2'), 'it did not find words that are there');
  const less = await first('pdf-delete-pages', { pages: '2-3' });
  add('Deleted pages leave nothing behind', !await hidden(less, 'secret-2') && !await hidden(less, 'secret-3') && await has(less, 'secret-4'), 'words of a deleted page are still in the file');
  const some = await first('pdf-extract', { pages: '4' });
  add('Extracted pages carry nothing else', !await hidden(some, 'secret-1') && await has(some, 'secret-4'), 'words of other pages are in the file');
  const parts = filesOf(await call('pdf-split', { file: pdf, how: 'parts', spec: '1-2\n5' }));
  add('Split parts', parts.length === 2 && (await pdfText(parts[0])).pages === 2 && await has(parts[1], 'secret-5') && !await hidden(parts[1], 'secret-1'), `${parts.length} files`);
  const joined = filesOf(await call('pdf-merge', { files: [pdf, await sample('pdf2')] }))[0];
  await is('Merged pages', pdfText(joined).then((x) => x.pages), 8);
  await is('Reversed order', first('pdf-reverse').then(pdfText).then((x) => x.text.match(/secret-\d/g).join()), 'secret-5,secret-4,secret-3,secret-2,secret-1');
  const mixed = filesOf(await call('pdf-interleave', { a: pdf, b: pdf, rev: true }))[0];
  await is('Interleaved order', pdfText(mixed).then((x) => x.text.match(/secret-(\d)/g).map((s) => s.at(-1)).join('')), '1524334251');
  const safe = await first('pdf-protect', { user: 'open', user2: 'open' });
  await refuses('A protected PDF refuses without its password', () => L.openPdf(safe));
  await refuses('A protected PDF refuses a wrong password', () => L.openPdf(safe, 'nope'));
  add('A protected PDF opens with its password', await has(safe, 'secret-1', 'open'), 'no text');
  add('A protected PDF is unreadable as a file', !new TextDecoder('latin1').decode(await L.bytesOf(safe)).includes('Sample document'), 'the title is readable');
  const free = filesOf(await call('pdf-unlock', { file: safe, password: 'open' }))[0];
  add('An unlocked PDF opens', await has(free, 'secret-1'), 'no text');
  const swapped = filesOf(await call('pdf-change-password', { file: safe, password: 'open', user: 'new', user2: 'new' }))[0];
  await refuses('The old password stops working', () => L.openPdf(swapped, 'open'));
  add('The new password works', await has(swapped, 'secret-1', 'new'), 'no text');
  const marked = await first('pdf-watermark', { t: 'DRAFT' }), wiped = filesOf(await call('pdf-watermark-remover', { file: marked, how: 'clean' }))[0];
  add('A watermark goes on and comes off', await has(marked, 'DRAFT') && wiped && !await hidden(wiped, 'DRAFT') && await has(wiped, 'secret-1'), 'the mark did not appear or did not go');
  const bare = await first('pdf-remove-metadata');
  add('PDF details are gone', !await hidden(bare, 'Sample document') && await has(bare, 'secret-1'), 'the title is still in the file');
  await says('Attached file', 'pdf-inspector', { file: pdf }, 'Attached files","Value":1');
  const filled = await L.editPdf(await sample('form')); filled.getForm().getTextField('name').setText('Mina');
  const flatForm = filesOf(await call('pdf-flatten', { file: await L.savePdf(filled, 'f.pdf'), forms: true, notes: true }))[0], fd = await L.editPdf(flatForm);
  add('A flat form keeps its words and has no fields', await has(flatForm, 'Mina') && !fd.getForm().getFields().length, 'fields are left or words are gone');
  // Black-out through the real screen, on pages that are turned.
  const turned = await L.editPdf(pdf); [90, 180, 270, 0, 0].forEach((r, i) => turned.getPage(i).setRotation(P.degrees(r)));
  const f = await T.blackout('pdf-redact', await L.savePdf(turned, 'turned.pdf'), 'stays private', 5);
  add('Blacked-out words are gone from the file', !await hidden(f, 'stays private') && !await hidden(f, 'secret-1'), 'they are still in there');
  const dark = [], view = (deg, w, h, [x, y]) => ({ 0: [x, h - y], 90: [y, x], 180: [w - x, y], 270: [h - y, w - x] })[deg];
  for await (const p of P.pictures(f, { dpi: 72 })) { const deg = [90, 180, 270, 0, 0][p.i], [x, y] = view(deg, 595, 842, [150, 704]), d = p.canvas.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data; dark.push(d[0] + d[1] + d[2] < 90); }
  add('The black boxes are on the words, on turned pages too', dark.length === 5 && dark.every(Boolean), dark);

  /* ---------- sound and video ---------- */
  const snd = await import('/sound.js'), { synth } = await import('/tools/utilities.js'), M = await import('mediabunny');
  const near = (name, got, want, by) => add(name, Math.abs(got - want) <= by, `${got} instead of ${want}`);
  const hertz = (b, a = 0.3, z = 0.7) => { const d = b.getChannelData(0), i0 = Math.round(d.length * a), i1 = Math.round(d.length * z); let n = 0; for (let i = i0 + 1; i < i1; i++) if (d[i - 1] < 0 && d[i] >= 0) n++; return (n / (i1 - i0)) * b.sampleRate; };
  const sine = synth(3, (t) => 0.5 * Math.sin(2 * Math.PI * 440 * t)), tone = L.wav(sine, 'tone.wav'), heard = async (id, v) => L.decodeAudio(filesOf(await call(id, v))[0]);
  near('Loudness of a 997 Hz tone (LUFS)', await snd.loudness(synth(3, (t) => 0.5 * Math.sin(2 * Math.PI * 997 * t))), -9.03, 0.05);
  let b = await heard('audio-pitch', { f: [tone], n: 12 }); near('An octave up, pitch', hertz(b), 880, 6); near('An octave up, length', b.duration, 3, 0.01);
  b = await heard('audio-tempo', { f: [tone], x: 1.5 }); near('Tempo, pitch', hertz(b), 440, 3); near('Tempo, length', b.duration, 2, 0.01);
  b = await heard('audio-speed', { f: [tone], x: 2 }); near('Speed, pitch', hertz(b), 880, 3); near('Speed, length', b.duration, 1.5, 0.01);
  b = await heard('normalize-audio', { f: [tone], t: '-16' }); near('Normal loudness', await snd.loudness(b), -16, 0.1);
  b = await heard('audio-trimmer', { f: tone, s: { from: 0.5, to: 1.75 } }); near('Cut sound', b.duration, 1.25, 0.001);
  b = await heard('audio-trimmer', { f: tone, s: { from: 0.5, to: 1.75 }, k: 'drop' }); near('Cut-out sound', b.duration, 1.75, 0.001);
  b = await heard('remove-silence', { f: [L.wav(synth(5, (t) => (t < 1 || (t > 2 && t < 3) || t > 4.5 ? 0 : 0.5 * Math.sin(2 * Math.PI * 440 * t))), 'gaps.wav')], min: 0.4, keep: 0.2 }); near('Silence removed', b.duration, 2.9, 0.05);
  b = await heard('audio-joiner', { f: [tone, tone], k: 'fade', s: 1 }); near('Joined with a crossfade', b.duration, 5, 0.001);
  const duo = L.wav(synth(3, (t, c) => 0.5 * Math.sin(2 * Math.PI * (c ? 880 : 440) * t), 2), 'duo.wav');
  // LAME makes MP3s 5% quieter on purpose, so that they do not clip.
  for (const [as, codec] of [['mp3', 'mp3'], ['m4a', 'aac'], ['opus', 'opus']]) {
    const f = filesOf(await call('audio-converter', { f: [duo], as, kb: '128' }))[0], t = await new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(f) }).getPrimaryAudioTrack();
    b = await L.decodeAudio(f); add(`${as}: name and format`, f.name === `duo.${as}` && f.type.startsWith('audio/') && await t.getCodec() === codec, `${f.name} ${f.type} ${await t.getCodec()}`);
    near(`${as}: length`, b.duration, 3, 0.08); near(`${as}: left side`, hertz(b), 440, 3); near(`${as}: right side`, hertz({ getChannelData: () => b.getChannelData(1), sampleRate: b.sampleRate }), 880, 3); near(`${as}: loudness`, snd.rms(b), snd.rms(await L.decodeAudio(duo)), 0.02); near(`${as}: kbit/s`, (f.size * 8) / 3000, 128, 25);
  }
  b = await heard('audio-tempo', { f: [tone], x: 1.5, as: 'mp3' }); near('Changed sound as MP3', b.duration, 2, 0.08);
  b = await heard('dtmf-generator', { t: '1', on: 1000, off: 0 });
  const re = Float64Array.from({ length: 32768 }, (_, i) => b.getChannelData(0)[4000 + i]), im = new Float64Array(32768); snd.fft(re, im);
  const power = [...re].slice(0, 16384).map((x, i) => [Math.hypot(x, im[i]), (i * 48000) / 32768]).sort((x, y) => y[0] - x[0]), one = power[0][1], two = power.find(([, f]) => Math.abs(f - one) > 100)[1];
  near('Phone key 1, low tone', Math.min(one, two), 697, 2); near('Phone key 1, high tone', Math.max(one, two), 1209, 2);
  near('Sweep ends at its last frequency', hertz(await heard('frequency-sweep', { a: 100, z: 5000, s: 4, k: 'lin' }), 0.96, 0.99), 100 + 4900 * 0.975, 40);
  const film = await sample('webm'), look = async (id, v) => { const f = filesOf(await call(id, { f: film, ...v }))[0], input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(f) }), t = await input.getPrimaryVideoTrack(); return { shape: `${await t.getDisplayWidth()}x${await t.getDisplayHeight()}`, s: await input.computeDuration(), sound: !!(await input.getPrimaryAudioTrack()), codec: await t.getCodec() }; };
  let c = await look('video-trim', { s: { from: 0.5, to: 1.5 } }); near('Cut video', c.s, 1, 0.08); add('Cut video keeps its sound', c.sound, 'no sound');
  c = await look('mute-video'); add('A muted video has no sound and the same picture', !c.sound && c.codec === 'vp8' && c.shape === '320x240', c);
  c = await look('video-crop', { a: [{ x: 0.25, y: 0, w: 0.5, h: 1 }] }); add('Cropped video', c.shape === '160x240', c);
  c = await look('video-rotate', { t: '90' }); add('Turned video', c.shape === '240x320', c);
  c = await look('video-speed', { x: 2 }); near('Video at double speed', c.s, 1, 0.08);
  c = await look('video-converter', { k: 'mp4' }); add('WebM to MP4 gives H.264', c.codec === 'avc' && c.sound, c);

  const font = flat(await call('font-inspector', { f: await sample('font') })).find((x) => x?.Name); add('A WOFF2 font is unpacked and read', /Noto Serif JP/.test(font?.Name) && /^WOFF2/.test(font.Format), font);

  /* ---------- from one tool to the next ---------- */
  const app = await import('/app.js'), ids = (...f) => app.toolsFor(f, Infinity).map((t) => t.id), press = (label) => [...document.querySelectorAll('#main button')].find((b) => b.textContent === label).click();
  const choose = async (q) => { const i = document.getElementById('search-input'); i.value = q; i.dispatchEvent(new Event('input')); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await new Promise((ok) => { setTimeout(ok, 900); }); return location.hash; };
  await T.open('json-formatter'); press('Use in…'); add('A text goes on to the next tool', await choose('json minifier') === '#/json-minifier' && /\[|\{/.test(document.querySelector('#main textarea').value), `${location.hash} ${document.querySelector('#main textarea')?.value}`);
  await T.open('image-resize'); press('Use in…'); add('A picture goes on to the next tool', await choose('grayscale') !== '#/image-resize' && document.querySelectorAll('#main .filelist li').length === 1, `${location.hash} ${document.querySelectorAll('#main .filelist li').length}`);
  let fit = ids(await sample('txt')); add('A text file finds the text tools', fit.includes('word-counter') && !fit.includes('image-crop'), fit);
  fit = ids(await sample('png'), await sample('jpg')); add('Two pictures find tools that take both', fit.includes('image-compress') && fit.includes('image-compare') && !fit.includes('image-crop'), fit);

  /* ---------- game files ---------- */
  const ppmOf = (head, ...px) => L.file(new Uint8Array([...L.utf8(head), ...px]), 'shot.ppm'), dots = async (f) => { const c = await L.loadImage(f); return `${c.width}x${c.height} ${[...L.g2d(c).getImageData(0, 0, c.width, c.height).data]}`; };
  await is('PPM', dots(ppmOf('P6\n# a note\n2 1\n255\n', 1, 2, 3, 10, 35, 9)), '2x1 1,2,3,255,10,35,9,255');
  await is('PPM with 16 bits', dots(ppmOf('P6 1 1 65535\n', 255, 255, 128, 0, 0, 0)), '1x1 255,128,0,255');
  await refuses('A cut-off PPM', () => dots(ppmOf('P6 2 2 255\n', 1, 2, 3)));
  // A ZIP whose names are raw bytes without the UTF-8 mark, as old Japanese and Western packers write them.
  const oldZip = async (...names) => { const { zipSync } = await import('fflate'), z = zipSync(Object.fromEntries(names.map((n, i) => [`${i}`.padEnd(n.length, 'q'), L.utf8(`inside ${i}`)]))); names.forEach((n, i) => { const mark = [...L.utf8(`${i}`.padEnd(n.length, 'q'))]; for (let p = 0; p < z.length - n.length; p++) if (mark.every((b, k) => z[p + k] === b)) z.set(n, p); }); return L.file(z, 'old.zip'); };
  const sjis = [0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea, 0x2f, 0x83, 0x5c, 0x2e, 0x74, 0x78, 0x74], ascii = [...L.utf8('readme.txt')], jp = await oldZip(sjis, ascii);
  await says('Japanese names in an old ZIP', 'zip-browser', { f: jp }, '日本語/ソ.txt', 'readme.txt');
  await is('Unpacking keeps Japanese names', call('zip-tool', { mode: 'out', f: [jp] }).then(async (r) => (await Promise.all(filesOf(r).map(async (f) => `${f.path}=${await f.text()}`))).sort().join()), 'readme.txt=inside 1,日本語/ソ.txt=inside 0');
  await says('Western names in an old ZIP', 'zip-browser', { f: await oldZip([0x4d, 0xe9, 0x64, 0x61, 0x72, 0x64, 0x2e, 0x74], [0xfc, 0x62, 0x65, 0x72, 0x2e, 0x74]) }, 'Médard.t', 'über.t');
  await says('Names used twice in JSON', 'json-validator', { json: '{"a": 1,\n "b": {"a": 2, "\\u0061": 3},\n "a": 4}' }, 'used twice', '"Line":2,"Character":16', '"Line":3,"Character":2');
  await says('JSON without repeats', 'json-validator', { json: '[{"a":1},{"a":2}]' }, '"Result":"Valid JSON"');
  await is('Markdown wrapped at a chosen width', call('markdown-formatter', { [Object.keys((await import('/registry.js')).tools.get('markdown-formatter').fields)[0]]: 'one two three four five six seven eight', wrap: 'always', w: 20 }).then((r) => r.value), 'one two three four\nfive six seven eight\n');
  // Runs of frames: a white block on grey that moves two pixels a frame.
  const frame = (name, x, extra) => { const c = L.canvas(80, 45, '#808080'), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(x, 10, 12, 12); extra?.(g); const d = L.g2d(c).getImageData(0, 0, 80, 45).data, b = []; for (let i = 0; i < d.length; i += 4) b.push(d[i], d[i + 1], d[i + 2]); const f = L.file(new Uint8Array([...L.utf8('P6\n80 45\n255\n'), ...b]), `${name}.ppm`); f.path = `run/${name}.ppm`; return f; };
  const dot = (g) => { g.fillStyle = '#b28080'; g.fillRect(7, 3, 1, 1); }, still = [frame('a', 30)], spoiled = [frame('b', 30, dot)], pad = (i) => String(i).padStart(3, '0');
  await says('One changed pixel is found', 'frame-compare', { a: still, b: spoiled }, '1 of 3,600', '"Biggest at":"7, 3"', '"red 50, green 0, blue 0, alpha 0"', '7, 3 · 1 × 1');
  await says('An area that does not count', 'frame-compare', { a: still, b: spoiled, r: [{ x: 0, y: 0, w: 0.2, h: 0.2 }] }, '"Pixels that differ":"0 of 3,', 'Exactly the same');
  await says('Only one area counts', 'frame-compare', { a: still, b: spoiled, r: [{ x: 0, y: 0, w: 0.1, h: 1 }], side: 'only' }, '1 of 360');
  const runA = L.range(20, (i) => frame(`f${pad(i)}`, 2 * i)), late = L.range(20, (i) => frame(`f${pad(i)}`, 2 * Math.max(0, i - 3))), half = L.range(20, (i) => frame(`g${pad(i)}`, 4 * Math.floor(i / 2)));
  const timing = async (b, v) => Object.assign({}, ...flat(await call('frame-compare', { a: runA, b, ...v })).filter((x) => x?.Timing));
  let run = await timing(late); add('A run three frames late', /^B is 3 frames late \(16 of 17/.test(run.Timing) && run['Frames that differ'] === '0 of 17' && run['Without a partner'] === '3', run);
  run = await timing(late, { reach: 0 }); add('No search, so every moved frame differs', /^In step/.test(run.Timing) && run['Frames that differ'] === '19 of 20', run);
  run = await timing(half); add('Repeated frames are counted', run['New pictures in A'] === '20 in 20 frames' && run['New pictures in B'] === '10 in 20 frames', run);
  await says('Strip of new and repeated frames', 'frame-compare', { a: runA, b: half }, 'A f000  ####################', 'B g000  #.#.#.#.#.#.#.#.#.#.');
  const flash = (g) => { g.fillStyle = '#ff0000'; g.fillRect(60, 30, 10, 10); };
  await says('A flicker is found', 'flicker-finder', { a: L.range(12, (i) => frame(`f${pad(i)}`, 2 * i, i === 7 ? flash : null)) }, '"Flickers":"1"', '"Frame":"f007"', '60, 30 · 10 × 10');
  // A thin line that moves on by 3 pixels in each frame flickers everywhere, and so it does in a run at half the frame rate.
  const line = (name, i, extra) => frame(name, 2 * i, (g) => { g.fillStyle = '#ffffff'; g.fillRect(i * 3, 0, 1, 45); extra?.(g); }), moving = L.range(16, (i) => line(`f${pad(i)}`, i, i === 7 ? flash : null)), slow = L.range(16, (i) => line(`g${pad(i)}`, i - (i % 2)));
  await says('A thin line that moves', 'flicker-finder', { a: moving, least: 30 }, '"Flickers":"14"');
  await says('A flicker that the other run does not have', 'flicker-finder', { a: moving, b: slow, least: 30 }, '"Flickers":"1"', '"Left out, the other run looks alike":"13"', '"Frame":"f007"', '60, 30 · 10 × 10');
  await says('Both runs flicker', 'flicker-finder', { a: moving, b: moving, least: 30 }, 'No flicker found, apart from the moments where the other run looks alike');
  // Thin letters that vanish for one frame, with a box that moves in both runs. At half the frame rate too.
  const letters = (name, i, gone) => frame(name, 2 * i, (g) => { g.fillStyle = '#ffffff'; if (!gone) for (let k = 0; k < 6; k++) g.fillRect(10 + k * 8, 30, 3, 9); }), hud = L.range(16, (i) => letters(`f${pad(i)}`, i, i === 9));
  for (const rate of [1, 2]) await says('Letters that vanish for one frame', 'flicker-finder', { a: hud, b: L.range(16, (i) => letters(`g${pad(i)}`, i - (i % rate))) }, '"Flickers":"1"', '"Frame":"f009"', '"Pixels":162');
  // One pixel that flickers in both runs does not hide a flicker beside it.
  const speck = (name, i, bad) => { const c = L.canvas(960, 540, '#808080'), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(i * 20, 10, 12, 12); if (i === 4) { g.fillRect(500, 300, 1, 1); if (bad) g.fillRect(502, 300, 8, 8); } return L.encode(c, 'png', 100, name); };
  const [specks, others] = await Promise.all([true, false].map((bad) => Promise.all(L.range(8, (i) => speck(`f${pad(i)}`, i, bad)))));
  await says('A flicker beside a pixel that always flickers', 'flicker-finder', { a: specks, b: others }, '"Flickers":"1"', '"Frame":"f004"', '"Pixels":65');
  await says('Things that stay are no flicker', 'flicker-finder', { a: L.range(12, (i) => frame(`f${pad(i)}`, 2 * i, i > 6 ? flash : null)) }, 'No flicker found');
  const put = (path, body) => { const f = L.file(body, path.split('/').pop()); f.path = path; return f; }, abcSum = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', nil = '0'.repeat(64);
  const release = [put('rel/a.exe', 'abc'), put('rel/a.exe.sig', 'SIG\n'), put('rel/b.zip', 'abc'), put('rel/new.txt', 'x'), put('rel/latest.json', JSON.stringify({ platforms: { w: { url: 'https://example.org/v1/a.exe', signature: 'SIG' }, m: { url: 'https://example.org/v1/a.dmg', signature: '' } } }))];
  await says('Checksum list with every kind of fault', 'checksum-check', { f: [...release, put('rel/SHA256SUMS.txt', `${abcSum}  a.exe\r\n${nil} *b.zip\r\n${abcSum}  gone.zip\r\n`)] }, '3 of 5', '"OK":"1","Wrong":"1","Missing":"2","Not in the list":"3"');
  await says('Checksums in release notes', 'checksum-check', { f: release.slice(0, 1), sums: `| File | SHA-256 |\n|---|---|\n| \`a.exe\` | \`${abcSum.toUpperCase()}\` |` }, '✓ Everything in the list matches', '"OK":"1"');

  /* ---------- workbench, project and Japanese text ---------- */
  const raw = (...x) => Uint8Array.from(x), sj = raw(0x93, 0xfa, 0x96, 0x7b), bin = L.file(raw(0, 0, 0xd2, 4, 0, 0, 1, 0, 0, 4, 0xd2, 9, 0, 0, 0xc0, 0x3f, ...sj), 'a.bin');
  await says('A number in both byte orders', 'byte-search', { f: [bin], q: '1234' }, '"In decimal":"2"', '"In decimal":"7"', '2 places');
  await says('A decimal in a file', 'byte-search', { f: [bin], q: '1.501', width: 'f', near: 0.01 }, '"In decimal":"12"', '1 place in');
  await says('Shift-JIS text in a file, with an address', 'byte-search', { f: [bin], kind: 'text', q: '日本', base: '0x1000' }, '0x00001010', 'Shift-JIS');
  await says('Hex with a gap', 'byte-search', { f: [bin], kind: 'hex', q: 'd2 04 ?? ?? 01' }, '"In decimal":"2"', '1 place in');
  await is('A pattern across two pieces', import('/bytes.js').then(async (B) => { const big = new Uint8Array(100), at = []; big.set([7, 8, 9], 49); await B.pieces(L.file(big, 'x'), { signal: {}, progress() {} }, (b, from, own) => { B.seek(b, own, [7, 8, 9], (i) => at.push(from + i)); }, { over: 16, piece: 50 }); return at.join(); }), '49');
  const index = L.file(new Blob([raw(9, 9), ...[['a.bin', 16, 5], ['日本.txt', 4096, 70000]].flatMap(([n, o, s]) => { const b = new Uint8Array(24), d = new DataView(b.buffer); b.set(n === 'a.bin' ? L.utf8(n) : [...sj, ...L.utf8('.txt')]); d.setUint32(16, o, true); d.setUint32(20, s, false); return b; })]), 'index.arc');
  await says('An archive index as a table', 'binary-table', { f: index, start: '2', n: 0, cols: 'name sjis[16]\noffset x32\nsize u32 be' }, '"name":"日本.txt","offset":"0x00001000","size":"70000"', '"Rows":"2"');
  await says('Rows that hold a value', 'binary-table', { f: index, start: '2', n: 0, cols: 'name sjis[16]\noffset x32\nsize u32 be', q: '4096' }, '"Rows":"1 of 2"');
  await says('Bits as a float, and swapped', 'number-bits', { x: '0x3f800000' }, '"Read as":"Float","As it is":"1"', '"Read as":"Unsigned","As it is":"1065353216","Bytes swapped":"32831","16-bit halves swapped":"16256"');
  await says('A decimal as bits', 'number-bits', { x: '-1.5' }, '0xbfc00000', '0xbff8000000000000', '0xfffe8000');
  await says('Fields of two registers', 'bit-fields', { x: '0x00012c85\n0x00012c05', f: 'enable 0\nmode 1 3\nsize 15:8' }, '"Field":"size","Bits":"15:8","Value 1":"44 (0x2c)","Value 2":"44 (0x2c)","Same":"✓"', '(set, but not named)');
  await is('A part of a file', call('byte-cutter', { f: bin, from: '0x10', n: '4' }).then(async (r) => (await L.bytesOf(filesOf(r)[0])).join()), sj.join());
  await refuses('A part past the end', () => call('byte-cutter', { f: bin, from: '18', n: '4' }));
  await is('C array and back', call('c-array', { f: bin }).then(async (r) => call('c-array', { mode: 'from', s: flat(r)[0] })).then(async (r) => (await L.bytesOf(filesOf(r)[0])).join()), (await L.bytesOf(bin)).join());
  const dump = (le, ...n) => { const d = new DataView(new ArrayBuffer(n.length * 4)); n.forEach((x, i) => (typeof x === 'string' ? d.setFloat32(i * 4, +x, le) : d.setUint32(i * 4, x, le))); return d.buffer; }, by = 'words', dumps = [L.file(dump(true, '0', 0x08001000, 5, 0, 0xffffffff), 'a'), L.file(dump(true, '1.5', 0x08002000, 5, 0x08003000, 7), 'b')];
  await says('A changed float in a memory dump', 'file-compare', { a: dumps[0], b: dumps[1], by }, '"Changed numbers":"4"', '"Offset":"0x00000000","Before":"0 (0x00000000)","After":"1069547520 (0x3fc00000)","Float before":"0","Float after":"1.5"', '"Before":"-1 (0xffffffff)","After":"7 (0x00000007)"');
  await says('Without the addresses', 'file-compare', { a: dumps[0], b: dumps[1], by, skip: '0x08000000 - 0x0a000000', base: '0x100000' }, '"Changed numbers":"2"', '"Left out, in the range":"2"', '"Address":"0x00100010"');
  await says('Big-endian, and one file is longer', 'file-compare', { a: L.file(dump(false, '0.1', 1), 'a'), b: L.file(new Blob([dump(false, '0.2', 1), raw(9)]), 'b'), by, order: 'be' }, '"Float before":"0.1","Float after":"0.2"', 'Only the first 8 bytes were compared');
  await says('Two last bytes that differ', 'file-compare', { a: L.file(new Blob([raw(1, 2, 3, 4, 5, 6)]), 'a'), b: L.file(new Blob([raw(1, 2, 3, 4, 5, 7)]), 'b'), by }, '"Changed numbers":"0"', 'The files differ in the last 2 bytes, too few for a 32-bit number');
  await refuses('A range of one number', () => call('file-compare', { a: dumps[0], b: dumps[1], by, skip: '0x08000000' }));
  await says('Bytes that were put in', 'file-compare', { a: L.file(L.utf8(`${'abcdefgh'.repeat(20)}the end of the file`), 'a'), b: L.file(new Blob([L.utf8('abcdefgh'.repeat(20)), raw(0, 1, 2), L.utf8('the end of the file')]), 'b') }, '"Length":"0"', '"Length there":"3"');

  const change = '<<<<\nversion = "1"\nname\n====\nversion = "2"\nname\n>>>>\n<<<< 2\nx\n====\nyy\n>>>>';
  const swap = (f, s = change) => call('safe-replace', { f, s }).then(async (r) => (await Promise.all(filesOf(r).map(async (x) => `${x.path}=${L.hex(await L.bytesOf(x))}`))).join() || words(r));
  await is('Replaced with the same line ends and encoding', swap([put('p/a.toml', 'version = "1"\r\nname\r\n'), put('p/b.txt', new Blob([raw(0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea, 0x82, 0xcc), 'x x'])), put('p/c.txt', 'none')]), `p/a.toml=${L.hex(L.utf8('version = "2"\r\nname\r\n'))},p/b.txt=93fa967b8cea82cc${L.hex(L.utf8('yy yy'))}`);
  await is('One text too few changes nothing', swap([put('p/a.toml', 'version = "1"\nname x')]).then((s) => /Nothing was changed.*1 times instead of 2/s.test(s)), true);
  await is('Changes that overlap', swap([put('a', 'abc')], '<<<<\nab\n====\n1\n>>>>\n<<<<\nbc\n====\n2\n>>>>').then((s) => /overlaps change 1/.test(s)), true);
  await refuses('A change without an end', () => swap([put('a', 'abc')], '<<<<\nab\n====\n1'));
  const project = [put('p/.gitignore', '*.log\n!keep.log\n/out/\n'), put('p/x.log', 'Zebra'), put('p/keep.log', 'fine\n'), put('p/out/y.txt', 'Zebra'), put('p/docs/guide.md', '# Guide\n\n## ⚙️ Set up it!\n'), put('p/README.md', `[a](docs/guide.md#️-set-up-it) [b](docs/guide.md#gone) [c](docs/Guide.md) [d](no.md) \`[e](code.md)\`\r\n${'word '.repeat(30)}\nC:\\Users\\peter\\x zebras zebra\n| ${'cell '.repeat(40)}|\n`), put('p/a.exe', new Blob([raw(0, 1, 0, 2), 'D:\\src\\a.pdb', raw(0, 0), ...[...'Zebra'].map((c) => raw(c.charCodeAt(0), 0)), raw(0, 0, 0)]))];
  await says('Project check', 'project-check', { f: project, words: 'Zebra' }, '✗ 10 problems', '"Left out":"2"', 'docs/guide.md#gone has no heading', 'docs/Guide.md is written guide.md', 'no.md leads to no file', 'Mixed line endings: 3 LF and 1 CRLF', '"Line":"2","Problem":"150 characters"', 'C:\\\\Users\\\\peter', '"Your word 1, inside a longer word"', 'a.pdb', 'Your word 1: 1 × on its own, 0 ×');
  await says('A clean project', 'project-check', { f: [put('p/README.md', '# Fine\n\n[Fine](#fine)\n')] }, '✓ No problems found');
  const log = '# Changelog\n\n## [Unreleased]\n\n- z\n\n## [1.3.0] - 2026-05-02\n\n### Added\n\n- See [guide]\n\n```md\n## 0.0.1\n```\n\n## v1.2.0 (2026-04-11)\n\n- First\n\n[guide]: https://example.org/g\n[1.3.0]: https://example.org/t\n';
  await is('The newest version of a changelog', call('changelog-section', { s: log }).then((r) => flat(r).find((x) => typeof x === 'string')), '### Added\n\n- See [guide]\n\n```md\n## 0.0.1\n```\n\n[guide]: https://example.org/g');
  await says('An older version of a changelog', 'changelog-section', { s: log, v: 'v1.2.0' }, '"Date":"2026-04-11"', '- First');
  await refuses('A version that is not there', () => call('changelog-section', { s: log, v: '1.4.0' }));
  await says('Version and signer of an APK', 'program-inspector', { f: await sample('apk') }, 'org.example.kit', '"Version":"1.3.0"', '"Version code":"7"', 'arm64-v8a', '"Signature kinds":"v1"', 'Test Signer, Test Works, DE', '2026-01-01 to 2056-01-01', 'B1:6F:AA:C0:A1:C3:F0:ED', 'android.permission.CAMERA');
  await refuses('A cut-off program', () => call('program-inspector', { f: L.file(new Blob([raw(0x4d, 0x5a), new Uint8Array(58), raw(64, 0, 0, 0), 'PE', raw(0, 0), new Uint8Array(40)]), 'x.exe') }));
  await says('Checksum list for a folder', 'file-hash', { f: [put('rel/sub/a.txt', 'abc'), put('rel/b.txt', 'abc'), put('rel/SHA256SUMS.txt', 'old')] }, `${abcSum}  sub/a.txt\n${abcSum}  b.txt`, 'Left out');

  const good = '日本語のテキスト。「テスト」です', wrong = (bytes, as) => new TextDecoder(as).decode(bytes), { encode: enc } = await import('/bytes.js');
  for (const [name, s, want] of [['UTF-8 read as Western', wrong(L.utf8('日本語です'), 'windows-1252'), '日本語です'], ['Shift-JIS read as Western', wrong(enc('日本語です', 'shift_jis').bytes, 'windows-1252'), '日本語です'], ['Shift-JIS read as Chinese', wrong(enc(good, 'shift_jis').bytes, 'gbk'), good], ['Garbled two times', wrong(L.utf8(wrong(L.utf8('Café – naïve “quote”'), 'windows-1252')), 'windows-1252'), 'Café – naïve “quote”']]) await is(name, call('garbled-text', { s }).then((r) => flat(r)[0]), want);
  await says('Good text is left alone', 'garbled-text', { s: good }, 'doesn\'t look garbled');
  await is('Garbled names in a folder', call('garbled-names', { f: [put('g/ô·û{îΩ/âZü[âu.txt', 'x'), put('g/Über.txt', 'x')] }).then((r) => filesOf(r).map((f) => f.path).join()), 'g/日本語/セーブ.txt');
  const convert = (v) => call('text-encoding', v).then(async (r) => (await Promise.all(filesOf(r).map(async (x) => `${x.path}=${L.hex(await L.bytesOf(x))}`))).join());
  await is('Shift-JIS to UTF-8 with other line ends', convert({ f: [put('c/a.txt', enc(`${good}\n`, 'shift_jis').bytes), put('c/b.txt', `${good}\r\n`), put('c/x.bin', raw(0, 1, 2, 255))], ends: 'crlf' }), `c/a.txt=${L.hex(L.utf8(`${good}\r\n`))}`);
  await is('Letters that do not fit are refused', call('text-encoding', { f: [put('c/a.txt', 'Tea ☕')], to: 'shift_jis' }).then((r) => `${filesOf(r).length} ${/Shift-JIS has no ☕/.test(words(r))}`), '0 true');
  await says('What Shift-JIS lacks', 'shift-jis-check', { s: '日本〜\ncafé' }, '"Letter":"〜","Code":"U+301C","Times":"1","Lines":"1","Instead":"～"', '日本～\ncafe');
  await is('Half width to full width', call('kana-width', { s: 'ｶﾞｲﾄﾞ　Ｖｏｌ．１ ﾊﾟ｡①' }).then((r) => r.value), 'ガイド Vol.1 パ。①');
  await is('Full width to half width', call('kana-width', { s: 'ガイド Vol.1 ヴ。漢', kana: 'half', latin: 'full' }).then((r) => r.value), 'ｶﾞｲﾄﾞ　Ｖｏｌ．１　ｳﾞ｡漢');

  const { seconds } = await import('/tools/project.js');
  await is('Times in logs', ['12:34:56.5', '01:02,25', '1500', '2026-01-02T00:00:01', 'x'].map((s) => seconds(s, 'ms')).join(), `45296.5,62.25,1.5,${Date.UTC(2026, 0, 2) / 1000 + 1},NaN`);
  const logs = { a: put('a.log', '=== start\n[10.000] boot\n[11.500] load 0x10\n[12.000] music on\n[13.000] fade\n[14.000] end\n'), b: put('b.log', '00:20.000 boot\n00:21.540 load 0x22\n00:22.300 music on\n00:23.500 shake\n00:23.900 end\n') };
  await says('Log compare', 'log-compare', { ...logs, loose: true }, '"Events in both":"4","Only in the first log":"1","Only in the second log":"1","More than 0.1 s off":"1","Average difference":"+0.060 s","Average size of it":"0.110 s","Largest difference":"+0.300 s, music on (lines 4 and 3)","Lines without a time or event":"1 and 0"', '"Event":"load 0x10","Line 1":3,"Line 2":2,"Time 1":"1.500","Time 2":"1.540","Difference":"+0.040 s"', '"Event":"shake","Line 1":"–","Line 2":4', 'only in the second');
  await says('Two logs that agree', 'log-compare', { a: logs.a, b: logs.a }, '✓ Both logs have the same events in the same order');
  await refuses('A log without times', () => call('log-compare', { a: put('a.log', 'hello'), b: logs.b }));

  // Patches. The first is made by hand from the RFC and uses every kind of address, the second is packed the way xdelta3 does it: one LZMA stream over all parts.
  const all = (r) => L.deutf8(new Uint8Array(r)), patched = (f, p) => call('patch-apply', { f, p }).then(async (r) => all(await filesOf(r)[0].arrayBuffer()));
  const byHand = raw(0xd6, 0xc3, 0xc4, 0, 0, 1, 10, 0, 28, 41, 0, 5, 11, 7, 0x78, 0x79, 0x7a, 0x51, 0x21, 0x14, 4, 0, 5, 0x24, 0x44, 0x74, 0x26, 0xa3, 0x13, 6, 0, 12, 4, 14, 1, 6, 8, 6, 4, 4, 14, 6, 0, 2, 2, 1, 9, 0x57, 2, 0x97, 0x6f, 0x6b, 0x14, 3, 0);
  const ten = put('ten.txt', 'ABCDEFGHIJ');
  await is('Patch with every kind of address', patched(ten, put('a.xdelta', byHand)), 'ABCDxyzQQQQQABCDxyzQxyzQQQQQQQ!GHIJIJABCDxyzQok');
  const song = (a, b) => L.range(b - a, (i) => `${((a + i) * 7919) % 1000} battle music ${(a + i) % 7}, 日本語\n`).join('');
  await is('Patch packed with LZMA', patched(ten, put('b.xdelta', Uint8Array.from(atob('1sPEAAECBIEMgmYBfwMAAciXP4Jm/Td6WFoAAAD/EtlBAgAhARYAAAB0L+Wj4AFlAF5dABgICMcCWZiy9eL0SYmo4junTiSWf7YzWmzpRnaJYqjV7xQNjRTLGq48Frn7pyL+D016uXyjfHI+VOenK1k24jJuwGrzMw9Ea6KOFpiXbzi9D+DyhaW+mAZRBMdCheIBgmYEOoNBAS0DALabvV6DQYABwAAlAOAqWsAYvMF4E4eUriqs24GB53ET6wAnbcUaZf76ninGuD4jOnoBg0E='), (c) => c.charCodeAt(0)))), song(0, 12) + song(5, 20));
  await says('A patch without a check sum', 'patch-apply', { f: ten, p: put('a.xdelta', byHand) }, 'no check sum');
  await refuses('Cut-off patch', () => patched(ten, put('a.xdelta', byHand.slice(0, 30))));
  const v1 = put('game.bin', song(0, 30000)), v2 = put('game-new.bin', `${song(15000, 30000)}NEW${'\0'.repeat(9000)}${song(0, 14999)}`), diff12 = filesOf(await call('patch-make', { a: v1, b: v2 }))[0];
  add('A patch is small', diff12.size < 200 && diff12.name === 'game-new.xdelta', `${diff12.name} ${diff12.size}`);
  await is('A made patch gives back the file', call('patch-apply', { f: v1, p: diff12 }).then(async (r) => `${filesOf(r)[0].name} ${all(await filesOf(r)[0].arrayBuffer()) === await v2.text()}`), 'game-new.bin true');
  await refuses('Patch for another file', () => patched(put('game.bin', song(1, 30001)), diff12));

  // Text from pictures.
  {
    const page = async (list, name, { w = 900, bg = '#fff', fg = '#111', font = '28px "Segoe UI"' } = {}) => { const c = L.canvas(w, 40 + list.length * 60, bg), g = c.getContext('2d'); g.fillStyle = fg; g.font = font; g.textBaseline = 'top'; list.forEach((t, i) => g.fillText(t, 30, 30 + i * 60)); return L.encode(c, 'png', 100, name); };
    const poem = ['The captain looked at the old map,', 'folded it twice and put it away.', 'In 1986, only 12 of the 340 houses were in use.'], kana = ['今日はいい天気ですね。', '戦闘を開始しますか', 'データをロードしました'], yu = { font: '32px "Yu Gothic"' };
    const readPic = (lang, ...files) => call('image-to-text', { files, lang }).then((r) => r.value), english = await page(poem, 'poem');
    // A reader may take one letter in fifty for its twin (奥 and 奧) and sees paragraphs of its own.
    const near = async (name, got, want) => { const t = (await got).replace(/\n+/g, '\n'), a = [...t], b = [...want], off = b.filter((c, i) => c !== a[i]).length; add(name, a.length === b.length && off <= Math.ceil(b.length / 50), `${JSON.stringify(t)} instead of ${JSON.stringify(want)}`); };
    await near('English text from a picture', readPic('en', english), poem.join('\n'));
    await near('White on dark', readPic('en', await page(poem, 'dark', { bg: '#1a2040', fg: '#ffe' })), poem.join('\n'));
    await near('Japanese text from a picture', readPic('ja', await page(kana, 'kana', yu)), kana.join('\n'));
    await near('Japanese on a see-through picture', readPic('ja', await page(kana, 'clear', { ...yu, bg: undefined })), kana.join('\n'));
    const longRow = '森の奥から不思議な光が見えたのでランプを手に取って外へ出ました朝になると村の人々は川で魚をとり';
    await near('A long Japanese row is read in pieces', readPic('ja', await page([longRow], 'long', { ...yu, w: 1700 })), longRow);
    await near('Text from a scanned PDF', readPic('en', filesOf(await call('images-to-pdf', { files: [english] }))[0]), poem.join('\n'));
    await near('Two pictures at once', Promise.all([readPic('en', english, await page(['Second page'], 'two')), readPic('en', await page(['Something else'], 'three'))]).then((x) => x.join('|')), `--- poem.png ---\n${poem.join('\n')}\n--- two.png ---\nSecond page|Something else`);
    await is('A picture without text', readPic('en', await L.encode(L.canvas(300, 200, '#345'), 'png', 100, 'none')), 'No text found.');
  }

  // A recipe: files keep their folders, texts take the name of their file, and one bad file does not stop the others.
  const { cook } = await import('/studios/recipes.js'), ctx = { signal: new AbortController().signal, progress() {} };
  const dish = async (f, ...steps) => { const r = await cook(steps.map(([id, set, all = false]) => ({ id, set, all })), f, ctx); return { r, files: filesOf(r).map((x) => x.path).join(), text: words(r) }; };
  const pics = [Object.assign(await sample('png'), { path: 'trip/day 1/sample.png' }), Object.assign(await sample('jpg'), { path: 'trip/photo.jpg' }), put('trip/broken.png', 'no picture'), put('trip/list.txt', 'x')];
  const cooked = await dish(pics, ['image-resize', { by: 'px', w: '100', h: '' }], ['image-convert', { fmt: 'webp' }]);
  await is('Recipe over a folder', `${cooked.files} ${/"File":"trip\/broken.png","Step":"1/.test(cooked.text)} ${/"File":"trip\/list.txt","Step":"1/.test(cooked.text)}`, 'trip/day 1/sample-100x66.webp,trip/photo-100x133.webp true true');
  await is('Recipe step uses its settings', L.loadImage(filesOf(cooked.r)[0]).then((c) => `${c.width}x${c.height}`), '100x66');
  const lines = await dish([put('t/a.txt', 'b\na\nb\n'), put('t/日本.log', '2\n1')], ['sort-lines', {}], ['reverse-lines', {}]);
  await is('Recipe over texts', Promise.all(filesOf(lines.r).map((f) => f.text())).then((l) => `${lines.files} ${JSON.stringify(l)}`), 't/a.txt,t/日本.log ["b\\nb\\na","2\\n1"]');
  await is('Recipe makes one result of all files', dish([put('p/a.txt', '1'), put('p/b.txt', '2')], ['zip-create', { name: 'both' }, true]).then((x) => x.files), 'both.zip');
  await is('Recipe that ends in facts', dish([put('p/a.txt', 'one two')], ['word-counter', {}]).then((x) => /"File":"p\/a.txt","Words":"?2/.test(x.text)), true);
  await refuses('Recipe without a fitting file', () => dish([put('a.txt', 'x')], ['image-resize', {}]));

  // In the window: a press right after a change must not be lost, and a file that is not needed must not be asked for.
  const main = document.getElementById('main'), shown = () => main.querySelector('section.out > .out').innerText;
  location.hash = '#/safe-replace'; await T.wait(400); T.give(main.querySelector('form .drop input[type=file]'), [L.file('version = "1.2.0"', 'a.toml')]); await T.wait(400);
  const changes = main.querySelector('form textarea'); changes.value = '<<<<\nversion\n====\nrelease\n>>>>'; changes.dispatchEvent(new Event('input')); main.querySelector('form button[type=submit]').click(); await T.wait(900);
  add('A press right after a change', /1 place changed/.test(shown()), shown());
  location.hash = '#/c-array'; await T.wait(400); const way = main.querySelector('form select'); way.value = 'from'; way.dispatchEvent(new Event('change')); await T.wait(700);
  add('C array to text without a file', /^Hello!$/m.test(shown()), shown());

  await T.open('pdf-viewer'); const reader = () => document.querySelector('.reader'); for (let i = 0; i < 100 && !reader()?.querySelector('canvas'); i++) await T.wait(50); add('The PDF viewer starts on the first page', reader()?.scrollTop < 20, `scrolled to ${reader()?.scrollTop}`);

  return out;
})();
