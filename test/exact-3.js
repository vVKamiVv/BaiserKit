// Damaged and hostile files, and private things that must really be gone. A third file, so that it can run beside exact.js.
(async () => {
  const { call, sample, filesOf, L } = T, out = [], { is, words, says, refuses } = T.checks(out);
  const put = (path, body) => Object.assign(L.file(body, path.split('/').pop()), { path });
  const latin = (b) => new TextDecoder('latin1').decode(b), cat = (...l) => new Uint8Array(l.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [...x])));
  const quick = async (name, fn, ms = 1500) => { const t = performance.now(); let r; try { r = await fn(); } catch (e) { r = e instanceof L.UserError ? 'refused' : e.stack; } const took = performance.now() - t; await is(`${name}, in time`, took < ms ? 'yes' : `${Math.round(took)} ms`, 'yes'); return r; };

  /* ---------- pictures of games ---------- */
  const X = await import('/textures.js');
  const dds = (o, size = 128) => { const b = new Uint8Array(size), d = new DataView(b.buffer); d.setUint32(0, 0x20534444, true); for (const [at, x] of Object.entries({ 12: 4, 16: 4, 80: 0x40, 88: 32, 92: 0xff, 96: 0xff00, 100: 0xff0000, ...o })) d.setUint32(+at, x, true); return b; };
  await is('DDS with far too many small copies', await quick('DDS with far too many small copies', () => X.readDds(dds({ 8: 0x20000, 28: 0xffffffff }, 192)).mips), 15);
  for (const [name, o] of [['0 bits', { 88: 0 }], ['100 million bits', { 88: 1e8, 92: 0, 96: 0, 100: 0 }], ['a million layers', { 24: 1e6, 112: 0x200000, 12: 1024, 16: 1024 }], ['half a DX10 part', { 80: 4, 84: 0x30315844 }]]) await is(`DDS with ${name}`, await quick(`DDS with ${name}`, () => X.readDds(dds(o))), 'refused');
  const tga = (type, w, h, bits, rest, o = {}) => { const b = cat(new Uint8Array(18), rest); b[2] = type; b[12] = w & 255; b[13] = w >> 8; b[14] = h & 255; b[15] = h >> 8; b[16] = bits; b[17] = 0x20; Object.entries(o).forEach(([k, x]) => { b[k] = x; }); return b; };
  await is('TGA, packed', X.readTga(tga(10, 3, 1, 24, [0x81, 1, 2, 3, 0, 4, 5, 6])).pictures[0].data.join(), '3,2,1,255,3,2,1,255,6,5,4,255');
  for (const [name, b] of [['cut off in a run', tga(10, 3, 1, 24, [0x81, 1, 2, 3, 0, 4, 5])], ['8192 pixels a side in 1 MB', tga(10, 8192, 8192, 24, new Uint8Array(1e6))], ['far too large', tga(2, 60000, 60000, 24, [])], ['a palette that starts at 300', tga(1, 1, 1, 8, new Uint8Array(40), { 1: 1, 3: 44, 4: 1, 5: 1, 7: 24 })]]) await is(`TGA ${name}`, await quick(`TGA ${name}`, () => X.readTga(b)), 'refused');

  /* ---------- Office files ---------- */
  const O = await import('/office.js'), { zipSync } = await import('fflate');
  for (const [v, code, want] of [[60 / 1440, '[h]:mm:ss', '1:00:00'], [3599.6 / 86400, '[h]:mm:ss', '1:00:00'], [1.5, '[hh]:mm', '36:00'], [42, '"Item #0: "#,##0', 'Item #0: 42'], [1234.5, '#,##0.00\\ USD', '1,234.50 USD'], [1234.5, '#,##0.00 [$USD]', '1,234.50 USD'], [-5, '0;[Magenta]-0', '-5'], [45000.5, 'yyyy-mm-dd hh:mm', '2023-03-15 12:00'], [7, '0" of 0"', '7 of 0'], [1e6, '0.0,,"M"', '1.0M']]) await is(`Excel shows ${code}`, O.format(v, code), want);
  const sheet = (data, more = {}) => put('x.xlsx', zipSync(Object.fromEntries(Object.entries({ 'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="A" sheetId="1" r:id="r1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Type="a/worksheet" Target="worksheets/my%20sheet.xml"/></Relationships>', 'xl/worksheets/my sheet.xml': `<worksheet>${data}</worksheet>`, ...more }).map(([k, x]) => [k, typeof x === 'string' ? L.utf8(x) : x]))));
  const cells = (ref) => `<sheetData><row><c r="${ref}" t="str"><v>hi</v></c></row></sheetData>`;
  await is('Excel sheet with a space in its name', O.xlsxHtml(sheet(cells('A1'))).then((r) => r.body.includes('>hi</td>')), true);
  for (const ref of ['ZZZZZZ1', 'XFE1', '1']) await refuses(`Excel cell ${ref}`, () => O.xlsxHtml(sheet(cells(ref))));
  await is('Excel with merged cells over each other', await quick('Excel with merged cells over each other', async () => (await O.xlsxHtml(sheet(`<sheetData><row r="500"><c r="ZZ500" t="str"><v>hi</v></c></row></sheetData><mergeCells>${'<mergeCell ref="A1:ZZ500"/>'.repeat(3000)}</mergeCells>`))).body.includes('<table>'), 6000), true);
  await is('Excel that unpacks to 300 MB', await quick('Excel that unpacks to 300 MB', async () => { const z = new Uint8Array(150e6); return O.xlsxHtml(sheet(cells('A1'), { 'xl/a.xml': z, 'xl/b.xml': z })); }, 9000), 'refused');

  /* ---------- files with sizes that are not true, and texts that make patterns slow ---------- */
  const P = await import('/tools/project.js'), F = await import('/tools/files.js'), D = await import('/tools/data.js'), Sub = await import('/subtitles.js');
  const ignored = (rules, l) => { const t = P.ignorer([['', rules]]); return l.filter((p) => t(p)).join(); };
  await is('What Git leaves out', ignored('*.log\n!keep.log\n/out/\nbuild/\ndocs/**/tmp\n**/cache/*.bin\nlogs/**\n[Bb]in/\n*.py[co]\n?.txt', ['a.log', 'x/keep.log', 'out/a', 'x/out/a', 'x/build/b', 'docs/tmp/a', 'docs/a/b/tmp/c', 'cache/a.bin', 'q/cache/a.bin', 'q/cache/r/a.bin', 'logs/a/b', 'Bin/a', 'm.pyc', 'm.py', 'a.txt', 'ab.txt']), 'a.log,out/a,x/build/b,docs/tmp/a,docs/a/b/tmp/c,cache/a.bin,q/cache/a.bin,logs/a/b,Bin/a,m.pyc,a.txt');
  await is('Many stars', await quick('Many stars', () => ignored(`${'*a'.repeat(30)}*b`, ['a'.repeat(5000)])), '');
  await quick('An address in a long line', () => call('project-check', { f: [put('p/a.txt', 'a'.repeat(3e5))], skip: '', git: true, links: true, own: true, all: false, width: 0, words: '' }), 4000);
  await quick('Many open comments', () => call('project-check', { f: [put('p/a.md', '<!--'.repeat(5e4))], skip: '', git: true, links: true, own: false, all: false, width: 0, words: '' }), 4000);
  await is('A long line in a checksum list', await quick('A long line in a checksum list', () => F.sumLines(`${'a'.repeat(64)}  x${' '.repeat(2e5)}y\n${'b'.repeat(64)}  z.zip`).map((x) => x.name).join()), 'z.zip');
  await quick('Many brackets in subtitles', () => Sub.readSubs(`WEBVTT\n\n00:01.000 --> 00:02.000\n${'<'.repeat(2e5)}`)); await quick('Many backslashes in subtitles', () => Sub.readSubs(`1\n00:00:01,000 --> 00:00:02,000\n{${'\\'.repeat(2e5)}`));
  await is('YAML that grows', await quick('YAML that grows', () => D.yamlToJson(`a0: &a0 [1,1,1,1,1,1,1,1,1,1]\n${L.range(8, (i) => `a${i + 1}: &a${i + 1} [${Array(10).fill(`*a${i}`).join()}]`).join('\n')}`), 6000), 'refused');
  await refuses('YAML that holds itself', () => D.yamlToJson('&a [*a]')); await is('YAML with a repeated part', D.yamlToJson('a: &x [1]\nb: *x').then(JSON.stringify), '{"a":[1],"b":[1]}');
  await is('A table with one long row', await quick('A table with one long row', async () => (await import('/csv.js')).parse(`${'a,'.repeat(6000)}\n${'x\n'.repeat(6000)}`)), 'refused');
  await is('INI with odd spaces', await call('translation-check', { a: put('a.ini', `[m]\n k = One ;\n"a=b" : "Two"\nlong=v${' '.repeat(20000)}x`), b: put('b.ini', '[m]\nk=Eins\n"a=b"=Zwei'), ja: '', max: 0 }).then((r) => r.list.find((y) => y.$ === 'rows').list.map((y) => `${y.Place}: ${y.Problem}`).join()), 'm.long: missing');
  await is('A ZIP keeps to its folder', (await F.entries(await L.zip(['../../evil.bat', 'C:/Windows/evil.dll', '..\\win.bat', '/abs.txt', '__proto__', 'a/./b.txt'].map((p) => put(p, 'x'))))).map((e) => e.name).join(), 'evil.bat,Windows/evil.dll,win.bat,abs.txt,_proto_,a/b.txt');
  await is('4,000 files with one name', await quick('4,000 files with one name', () => L.uniqueNames(Array(4000).fill('a.txt')).at(-1)), 'a (4000).txt'); await is('Names that are taken later', L.uniqueNames(['a.txt', 'a (2).txt', 'a.txt', 'A.txt']).join(), 'a.txt,a (2).txt,a (3).txt,A (4).txt');
  await says('Empty text in SQL', 'json-to-sql', { json: '[{"a": "", "b": null}]', table: 't', q: '', create: false }, "('', NULL)");
  await refuses('A cut-off font', async () => call('font-inspector', { f: L.file((await L.bytesOf(await sample('font'))).slice(0, 300), 'x.ttf'), t: 'a' }));

  /* ---------- subtitles with brackets ---------- */
  const ass = Sub.writeSubs(Sub.readSubs('WEBVTT\n\n00:01.000 --> 00:02.000\n<i>{a}</i> {C:\\dir} b}\n'), 'ass').text;
  await is('Brackets in ASS', ass.trim().split('\n').at(-1).split(',,').at(-1), '{\\i1}\\{{}a}{\\i0} \\{{}C:\\dir} b}'); await is('Brackets in ASS and back', Sub.cuesOf(Sub.readSubs(ass))[0].text, '<i>{a}</i> {C:\\dir} b}');

  /* ---------- codes and passwords ---------- */
  const Sec = await import('/tools/security.js');
  await is('Login link', JSON.stringify(Sec.readOtp('otpauth://totp/Shop:me?secret=ABC&period=45&digits=8&algorithm=sha256')), '{"digits":8,"step":45,"hash":"SHA-256","name":"Shop:me","secret":"ABC"}');
  for (const s of ['otpauth://hotp/x?secret=ABC&counter=1', 'otpauth://totp/x?secret=ABC&digits=4', 'otpauth://totp/x?secret=ABC&algorithm=MD5', 'otpauth://totp/%E0?secret=ABC']) await refuses(`Login link ${s}`, async () => Sec.readOtp(s));
  for (const s of ['abc', 'long enough']) await refuses(`Encrypted text as a file: ${s}`, async () => call('decrypt-file', { f: [L.file(await Sec.seal(L.utf8(s), 'pw'), 'x.locked')], pw: 'pw' }));

  /* ---------- private things ---------- */
  const all = { key: true, mail: true, url: true, card: true, iban: true, ip: true, date: false, phone: true }, red = (s, w = []) => Sec.redact(s, all, w).text;
  for (const [s, want, w] of [['jörg.müller@example.com!', '[E-mail]!'], ['anna@müller-gmbh.de', '[E-mail]'], ['at 2001:db8::1: up', 'at [IP address] up'], ['fe80::1ff:fe23:4567:890a', '[IP address]'], ['::ffff:10.0.0.1 and 10.0.0.1', '[IP address] and [IP address]'], ['std::vector, 12:30:45, face, a :: b', 'std::vector, 12:30:45, face, a :: b'], ['030/1234567', '[Phone number]'], ['on 12/24/2026 and 14.03.2025', 'on 12/24/2026 and 14.03.2025'], ['github_pat_11ABCDEFG0123456789', '[Key or token]'], ['ada@bigcorp.com, Ada', '[E-mail], [Private]', ['Ada']], ['Zoe\u0301 mail', '[Private] mail', ['Zoé']]]) await is(`Hides ${s}`, red(s, w), want);
  await quick('Hides nothing in a long line', () => red('a'.repeat(3e5)));
  const M = await import('/meta.js'), strip = async (b, name) => { const r = await M.stripMeta(L.file(b, name)); return { ...r, text: latin(await L.bytesOf(r.file)), bytes: await L.bytesOf(r.file) }; };
  const chunk = (t, body) => cat([0, 0, 0, body.length], t, body, [0, 0, 0, 0]), pngBytes = await L.bytesOf(await sample('png')), p = await strip(cat(pngBytes.subarray(0, 33), chunk('prVW', 'SECRET1'), chunk('mkBT', 'SECRET2'), pngBytes.subarray(33), 'SECRET3'), 'a.png');
  await is('PNG without hidden parts', [p.text.includes('SECRET'), p.bytes.length].join(), ['false', pngBytes.length].join());
  const jpg = await L.bytesOf(await sample('jpg')), seg = (m, body) => cat([0xff, m, 0, body.length + 2], body), at = latin(jpg).indexOf('\xff\xda');
  const j = await strip(cat(jpg.subarray(0, 2), seg(0xe0, 'JFXX\0\x10SECRET1'), [0x55], seg(0xe0, 'JFIF\0\x01\x02\0\0\x01\0\x01\x02\x02SECRETSECRET'), jpg.subarray(2, -2), seg(0xe1, 'Exif\0\0SECRET2'), [0xff, 0xd9], 'SECRET3'), 'a.jpg');
  await is('JPEG without hidden parts', [/SECRET|TestMaker/.test(j.text), at > 0, j.turn, (await L.loadImage(j.file)).width].join(), 'false,true,6,600');
  const webp = await L.bytesOf(await sample('webp')), grown = cat(webp, 'C2PA', [8, 0, 0, 0], 'SECRET1!', 'zzzz', [8, 0, 0, 0], 'SECRET2!'); new DataView(grown.buffer).setUint32(4, grown.length - 8, true);
  const w = await strip(cat(grown, 'SECRET3'), 'a.webp'); await is('WebP without hidden parts', [w.text.includes('SECRET'), w.bytes.length].join(), ['false', webp.length].join());
  await is('A sound is no WebP', M.stripMeta(L.file(cat('RIFF', [4, 0, 0, 0], 'WAVE'), 'a.webp')).then(() => 'taken', () => 'refused'), 'refused');

  return out;
})();
