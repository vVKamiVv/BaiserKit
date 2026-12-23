// Damaged and hostile files, private things that must really be gone, and sound, pictures and cameras at their limits. A third file, so that it can run beside exact.js.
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

  /* ---------- PDF ---------- */
  {
    // A PDF that repeats the words of its pages wherever a PDF can.
    const P = await import('/pdf.js'), { hidden } = T, { PDFDocument, PDFHexString, PDFName, StandardFonts } = await import('pdf-lib'), n = (s) => PDFName.of(s), hx = (s) => PDFHexString.fromText(s);
    async function repeats() {
      const d = await PDFDocument.create(), x = d.context, f = await d.embedFont(StandardFonts.Helvetica), F = d.getForm(), photo = await d.embedJpg(await L.bytesOf(await sample('jpg')));
      const pics = await Promise.all([10, 120, 240].map(async (hue, i) => d.embedPng(await L.bytesOf(await L.encode(T.picture(40 + i, 30, hue), 'png', 100, 'p')))));
      const pages = pics.map((pic, i) => { const p = d.addPage([400, 400]); p.drawText(`word-${i + 1} here`, { x: 20, y: 350, size: 14, font: f }); p.drawImage(pic, { x: 20, y: 200, width: 80, height: 60 }); return p; });
      pages[2].drawImage(photo, { x: 200, y: 200, width: 100, height: 100 });
      const both = F.createTextField('both'); both.setText('typed-1'); both.addToPage(pages[0], { x: 20, y: 100, width: 100, height: 20 }); both.addToPage(pages[1], { x: 20, y: 100, width: 100, height: 20 });
      const alone = F.createTextField('alone'); alone.setText('alone-1'); alone.addToPage(pages[0], { x: 20, y: 60, width: 100, height: 20 });
      P.comment(d, pages[1], [300, 300], [320, 320], 'remark-2', [1, 1, 0]); P.notesOf(pages[1]).at(-1).dict.set(n('T'), hx('Ada Author'));
      await d.attach(L.utf8('file-1'), 'file-1.txt'); await d.flush(); F.acroForm.dict.set(n('XFA'), hx('xfa-1'));
      // One list of fonts and pictures for all pages, on the page tree, as many programs write it.
      const res = x.obj({ Font: x.obj({}), XObject: x.obj({}) }); for (const p of pages) { for (const k of ['Font', 'XObject']) for (const [a, b] of p.node.Resources().lookup(n(k)).entries()) res.lookup(n(k)).set(a, b); p.node.delete(n('Resources')); }
      d.catalog.Pages().set(n('Resources'), x.register(res));
      const [root, one, two, three, tag, kid, other, figure] = L.range(8, () => x.nextRef()), mark = (t, o) => x.obj({ Title: hx(t), Parent: root, ...o });
      x.assign(root, x.obj({ First: one, Last: three, Count: 3 })); x.assign(one, mark('head-1', { Dest: [pages[0].ref, 'Fit'], First: two, Last: two, Count: 1, Next: three })); x.assign(two, mark('head-2', { Dest: hx('place-2'), Parent: one })); x.assign(three, mark('head-3', { A: { S: 'GoTo', D: hx('place-1') }, Prev: one }));
      d.catalog.set(n('Outlines'), root); d.catalog.lookup(n('Names')).set(n('Dests'), x.obj({ Names: [hx('place-1'), [pages[0].ref, 'Fit'], hx('place-2'), { D: [pages[1].ref, 'Fit'] }] })); d.catalog.set(n('OpenAction'), x.obj({ S: 'JavaScript', JS: hx('script-1') }));
      x.assign(tag, x.obj({ Type: 'StructElem', S: 'Sect', K: [kid, other] })); x.assign(kid, x.obj({ S: 'P', Pg: pages[0].ref, K: [{ S: 'Span', ActualText: hx('spoken-1'), K: 0 }] })); x.assign(other, x.obj({ S: 'P', Pg: pages[1].ref, ActualText: hx('spoken-2'), K: 0 })); x.assign(figure, x.obj({ S: 'Figure', Alt: hx('about-1'), K: { Type: 'MCR', Pg: pages[0].ref, MCID: 1 } }));
      d.catalog.set(n('StructTreeRoot'), x.register(x.obj({ Type: 'StructTreeRoot', K: [tag, figure] })));
      d.setAuthor('Ada Author');
      return L.file(await d.save({ updateFieldAppearances: false }), 'repeats.pdf');
    }
    const loud = await repeats(), left = async (f, l) => { const r = []; for (const w of l) if (await hidden(f, w)) r.push(w); return r.join(); }, wide = async (f) => (await L.editPdf(f).then((d) => P.imagesOf(d).map(([, o]) => +String(P.get(o, 'Width'))))).filter((w) => w < 50).sort().join();
    const ALL = ['word-1', 'typed-1', 'alone-1', 'file-1', 'xfa-1', 'head-1', 'head-3', 'place-1', 'script-1', 'spoken-1', 'about-1', 'TestMaker', 'Ada Author', 'word-2', 'spoken-2', 'head-2', 'place-2', 'remark-2'];
    await is('A PDF that repeats itself', [await left(loud, ALL), await wide(loud)].join(), [...ALL, '40,41,42'].join());
    const shorter = filesOf(await call('pdf-delete-pages', { file: loud, pages: '1' }))[0], outline = async (f) => { const d = await L.editPdf(f), l = []; const go = (o, by) => { for (let k = P.get(o, 'First'); k; k = P.get(k, 'Next')) { l.push(by + P.nameOf(P.get(k, 'Title'))); go(k, `${by}>`); } }; go(P.get(d.catalog, 'Outlines'), ''); return l.join(); };
    await is('Nothing of a deleted page stays', [await left(shorter, ALL), await wide(shorter)].join(), ['typed-1', 'file-1', 'script-1', 'TestMaker', 'Ada Author', 'word-2', 'spoken-2', 'head-2', 'place-2', 'remark-2', '41,42'].join());
    await is('Bookmarks after a page was deleted', outline(shorter), 'head-2'); await says('Attached files are pointed out', 'pdf-delete-pages', { file: loud, pages: '1' }, 'attached to this PDF are still in it');
    await is('Extracted pages take only their own pictures', wide(filesOf(await call('pdf-extract', { file: loud, pages: '2' }))[0]), '41');
    const same = await call('pdf-reverse', { file: loud }).then((r) => filesOf(r)[0]); await is('Bookmarks after a new order', outline(same), 'head-1,>head-2,head-3');
    const dark = await T.blackout('pdf-editor', loud, 'word-1', 1);
    await is('Nothing repeats what was blacked out', [await left(dark, ALL), await wide(dark)].join(), ['typed-1', 'word-2', 'remark-2', '41,42'].join());
    await is('The other pages look as before', (async () => { const l = []; for await (const a of P.pictures(loud, { pages: '2-3', dpi: 50 })) l.push(a.canvas.getContext('2d').getImageData(0, 0, a.canvas.width, a.canvas.height).data); let most = 0; for await (const b of P.pictures(dark, { pages: '2-3', dpi: 50 })) { const d = b.canvas.getContext('2d').getImageData(0, 0, b.canvas.width, b.canvas.height).data; most = Math.max(most, d.reduce((s, y, i) => s + (Math.abs(y - l[b.n][i]) > 60 ? 1 : 0), 0) / d.length); } return most < 0.004; })(), true);
    await is('Details of a PDF and its photos', left(filesOf(await call('pdf-remove-metadata', { file: loud }))[0], ['TestMaker', 'Ada Author', 'word-1', 'remark-2']), 'word-1,remark-2');
    for (const [id, v] of [['pdf-protect', { user: 'pw', user2: 'pw' }]]) { const f = filesOf(await call(id, { file: loud, ...v }))[0], js = await L.openPdf(f, 'pw'); await is('A password alone forbids nothing', js.getPermissions().then((p) => p?.size ?? 'all'), 8); js.loadingTask.destroy(); }
    // A page that leaves its own scale behind, and a photo that is turned, or not what its name says.
    const odd = await PDFDocument.create(), op = odd.addPage([200, 200]); op.node.set(n('Contents'), odd.context.register(odd.context.stream('0.1 0 0 0.1 50 50 cm 0 0 5 5 re W n'))); const numbered = filesOf(await call('pdf-watermark', { file: await L.savePdf(odd, 'odd.pdf'), t: 'DRAFT' }))[0];
    await is('A page that leaves its scale open', (async () => { for await (const a of P.pictures(numbered, { dpi: 72 })) return a.canvas.getContext('2d').getImageData(0, 0, 200, 200).data.reduce((s, y, i) => s + (i % 4 === 0 && y < 250 ? 1 : 0), 0) > 300; })(), true);
    const paper = async (f) => { const d = await L.editPdf(filesOf(await call('images-to-pdf', { files: [f] }))[0]), { width, height } = d.getPage(0).getSize(); return `${width}×${height}`; };
    await is('A turned photo as a PDF', paper(await sample('jpg')), '450×600'); await is('A PNG that is called JPG', paper(L.file(await sample('png'), 'x.jpg')), '480×315');
    await is('Finding İ', (async () => { const { ranges } = await import('/studios/pdfview.js'), el = L.h('div', {}, 'İİİ İstanbul, ', L.h('span', {}, 'Ankara')); return [ranges(el, 'istanbul'), ranges(el, 'ANKARA')].map((l) => l.join()).join(); })(), 'İstanbul,Ankara');
  }

  /* ---------- pictures ---------- */
  {
    const fx = await import('/fx.js'), px = (c, x, y) => [...L.g2d(c).getImageData(x, y, 1, 1).data], box = (w, h, [x, y, a, b], fill) => { const c = L.canvas(w, h), g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(x, y, a, b); return c; };
    const moved = fx.motionBlur(box(60, 20, [20, 0, 20, 20], '#c86432'), 20, 0), row = L.range(60, (x) => px(moved, x, 10)[3]);
    await is('Motion blur is the same on both sides', row.every((a, x) => Math.abs(a - row[59 - x]) < 8) && Math.max(...row) > 240 && row[20] > 100 && row[20] < 155 && row[5] === 0, true);
    await is('Motion blur keeps the color', px(moved, 22, 10).slice(0, 3).every((x, i) => Math.abs(x - [200, 100, 50][i]) < 4), true);
    const full = L.canvas(50, 30, '#336699'); for (const [name, c] of [['Motion', fx.motionBlur(full, 40, 30)], ['Zoom', fx.zoomBlur(full, 30)], ['Plain', fx.blur(full, 9)]]) await is(`${name} blur keeps the edges`, [[0, 0], [49, 29], [25, 0]].map(([x, y]) => px(c, x, y)).filter((p) => p.some((q, i) => Math.abs(q - [51, 102, 153, 255][i]) > 3)).join(' '), '');
    const long = fx.blur(L.canvas(16384, 40, '#336699'), 30); await is('Blur of the widest picture', [long.width, px(long, 0, 0)[3], px(long, 16383, 39)[3]].join(), '16384,255,255');
    const clear = async (a) => L.encode(box(40, 40, [0, 0, 40, 40], `rgba(200, 0, 0, ${a})`), 'png', 100, 'c');
    await says('Pictures that differ only in what is clear', 'image-compare', { a: await clear(1), b: await clear(0.3), how: 'diff', t: 8 }, '"Pixels that differ":"100%"');
    await refuses('A damaged GIF', async () => call('gif-frames', { f: L.file((await L.bytesOf(await sample('gif'))).slice(0, 5), 'x.gif'), step: 1 }));
    await is('A moving picture by its ending', L.gifFrames(L.file(await sample('png'), 'x.apng')).then((l) => l.length), 1);
    const { keys } = await import('/studios/layers.js'), pad = L.h('div', {}), done = []; for (const n of [1, 2]) keys(pad, { undo: () => done.push(n) }, {}); const press = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }), key = pad.appendChild(L.h('b')); key.dispatchEvent(press); await is('One undo for one key', done.join(), '2');
  }

  /* ---------- sound ---------- */
  {
    const Snd = await import('/sound.js'), { tagLoop } = await import('/loops.js'), tone = (ch, n, rate) => { const b = L.audioBuffer(ch, n, rate); for (let c = 0; c < ch; c++) b.getChannelData(c).forEach((_, i, d) => { d[i] = Math.sin(i / 9) * 0.5; }); return b; };
    const six = L.audioBuffer(6, 100, 48000); six.getChannelData(2).fill(0.5); six.getChannelData(3).fill(0.9); six.getChannelData(5).fill(0.4); const two = Snd.toChannels(six, 2);
    await is('Speech in the center of surround sound', [0, 1].map((c) => two.getChannelData(c)[50].toFixed(3)).join(), '0.354,0.636');
    const loudest = L.audioBuffer(6, 10, 48000); L.range(6, (c) => loudest.getChannelData(c).fill(1)); await is('Surround sound that would be too loud', Snd.peak(Snd.toChannels(loudest, 2)).toFixed(3), '1.000');
    for (const [rate, by] of [[8000, 0.25], [96000, 8], [44100, 2]]) { const b = await Snd.faster(tone(2, rate, rate), by); await is(`Speed ${by} at ${rate} Hz`, [b.sampleRate, b.numberOfChannels, Math.abs(b.length - rate / by) < 60, Snd.rms(b) > 0.3].join(), `${rate},2,true,true`); }
    const flac = (l) => cat('fLaC', l), vorbis = (n) => cat([4, 0, 0, 12], [0, 0, 0, 0], [n, 0, 0, 0], [255, 255, 255, 255]);
    for (const [name, b] of [['no last part', flac([0, 0, 0, 0])], ['a part that is cut off', flac([128, 0, 9, 9, 1])], ['a comment without an end', cat(flac([]), [132], vorbis(1).slice(1))], ['a short OGG', cat('OggS', [0, 2])]]) await is(`Loop tags in a file with ${name}`, await quick(`Loop tags in a file with ${name}`, () => tagLoop(b, 0, 9)), null);
  }

  /* ---------- cameras, with a drawn picture in place of one ---------- */
  {
    const md = navigator.mediaDevices, real = md.getUserMedia, asked = []; md.getUserMedia = () => new Promise((ok) => { const c = L.canvas(64, 48, '#fff'), s = c.captureStream(5); asked.push({ s, ok: () => ok(s) }); });
    const on = () => asked.filter((x) => x.s.getTracks().some((t) => t.readyState === 'live')).length, root = document.body.appendChild(L.h('div')), press = (t) => [...root.querySelectorAll('button')].find((b) => b.textContent === t)?.click(), allow = async () => { asked.forEach((x) => x.ok()); await T.wait(80); };
    try {
      const { scanner } = await import('/studios/scanner.js'), R = await import('/studios/recorder.js');
      let leave = scanner(root); press('Use the camera'); press('Use the camera'); await is('One click, one camera', asked.length, 1); leave(); await allow(); await is('A camera that comes after the page was left', on(), 0);
      root.replaceChildren(); asked.length = 0; leave = R.webcamPhoto(root); press('Turn the camera on'); press('Turn the camera on'); await allow(); await is('Two clicks leave one camera on', on(), 1); leave(); await is('Leaving turns it off', on(), 0);
      root.replaceChildren(); asked.length = 0; leave = R.voiceRecorder(root); for (let i = 0; i < 40 && !press('Start') && !asked.length; i++) await T.wait(50); press('Start'); await is('A recorder starts once', asked.length, 1); leave(); await allow(); await is('A recorder that was left', on(), 0);
    } finally { md.getUserMedia = real; asked.forEach((x) => x.s.getTracks().forEach((t) => t.stop())); root.remove(); }
  }
  /* ---------- JSON and tables ---------- */
  {
    const J = await import('/json.js'), C = await import('/csv.js'), D = await import('/tools/data.js'), { isoDate, filterRows } = await import('/studios/csv.js'), { chartSvg } = await import('/views.js'), long = '{"id":9007199254740993,"n":1e500,"d":0.1000,"k":12345678901234567890}';
    await says('Long numbers keep their digits', 'json-minifier', { json: long }, '{"id":9007199254740993,"n":1e500,"d":0.1,"k":12345678901234567890}');
    await is('Long numbers in every view', [J.typescript(J.parseJson(long)).match(/number/g).length, J.schemaOf(J.parseJson(long)).properties.id.type, J.jsonTree(J.parseJson('9007199254740993')).textContent].join(), '4,integer,9007199254740993');
    await says('Two long numbers differ', 'json-diff', { a: '[9007199254740993]', b: '[9007199254740992]', sort: true }, '9007199254740993');
    await says('Long numbers in SQL', 'json-to-sql', { json: '[{"id":9007199254740993,"toString":"x"},{"id":1}]', table: 't', q: '', create: true }, 'BIGINT', "(9007199254740993, 'x')", '(1, NULL)');
    await is('Long numbers in YAML and back', JSON.stringify(await D.yamlToJson(await D.jsonToYaml(J.parseJson('{"id":9007199254740993,"f":0.12345678901234567891,"t":"12"}')))).replace(/0\.1\d+/, 'f'), '{"id":9007199254740993,"f":f,"t":"12"}');
    await is('JSON with a byte order mark', [J.jsonError('\ufeff{"a":1}'), J.parseJson('\ufeff{"a":1}').a].join(), ',1');
    for (const [name, s] of [['deep lists', '['.repeat(2e5)], ['deep lists that are closed', '['.repeat(2e4) + ']'.repeat(2e4)]]) await is(`JSON of ${name}`, await quick(`JSON of ${name}`, () => J.parseJson(s)), 'refused');
    await is('JSON with many escapes', await quick('JSON with many escapes', () => J.jsonError(`["${'\\u00e9'.repeat(3e5)}"]`)), null);
    await is('A number of 1000 digits', J.jsonError(`[${'1'.repeat(1000)}]`), null);
    const path = (d, p) => J.jsonPath(d, p).map((x) => x.value).join();
    await is('JSONPath words that end in i', path(['Miami', 'miam', 'x'], '$[?(@ =~ "Miami")]') + path(['Tea', 'ink'], '$[?(@ =~ /TEA/i)]'), 'MiamiTea');
    await is('JSONPath with && in quotes', path(['Tea && Ink', 'a || b'], '$[?(@ == "Tea && Ink" || @ == \'a || b\')]'), 'Tea && Ink,a || b');
    await says('Names that every object knows', 'json-diff', { a: '{"toString":"hello"}', b: '{}', sort: false }, 'Removed');
    await is('Types of such names', J.typescript([{ toString: 'a' }, {}]).includes('toString?: string;'), true); await is('A table of such names', await D.jsonToCsv([{ toString: 'a' }, { b: 1 }]), 'toString,b\na,\n,1');
    for (const x of [{ 'a[0]': 1, 'a.foo': 2 }, { 'a.b': 1, a: 5 }, { 'a.b': 1, a: { c: 1 } }]) await refuses(`Paths that don't fit: ${JSON.stringify(x)}`, () => J.unflatten(x));
    await refuses('Two values with one path', () => J.flatten({ 'a.b': 1, a: { b: 2 } })); await is('Flat and back', JSON.stringify(J.unflatten(J.flatten({ a: [{ b: 1 }, []], c: {} }))), '{"a":[{"b":1},[]],"c":{}}');

    await says('Empty rows are found', 'csv-validator', { csv: 'a,b,c\n,,\n\n1,"x\ny",3\n4,5\n' }, '"Line":2,"Problem":"Nothing but empty', '"Line":3,"Problem":"An empty line"', '"Line":6,"Problem":"2 columns instead of 3"');
    const clean = { trim: false, dup: false, empty: false, ecol: false, names: false, gaps: '' };
    await says('Empty rows stay unless asked', 'csv-cleaner', { ...clean, csv: 'a,b\n1,2\n\n,\n3,4\n' }, 'a,b\n1,2\n,\n,\n3,4', '0 rows removed'); await says('Empty rows go when asked', 'csv-cleaner', { ...clean, empty: true, csv: 'a,b\n1,2\n\n,\n3,4\n' }, 'a,b\n1,2\n3,4', '2 rows removed');
    await refuses('A quote that is never closed', () => C.parse('a,b\n1,"broken\n2,3\n4,5')); await refuses('A quote that swallows a line', () => C.parse('a,b\n"5" pipe,3\n1,"x"\n')); await is('A quote that does no harm', (await C.parse('a,b\n"5" pipe",3')).rows[0].join('|'), '5" pipe|3');
    await is('Columns are found past blank lines', (await C.parse('a;b\n\n\n1;2\n\n;\n')).rows.join('|'), '1,2');
    const odd = 'name,note\n"Smith, J","said ""hi""\nthen left"\nAda,x'; const pad = (await filesOf(await call('csv-formatter', { csv: odd, mode: 'pad' })))[0], padded = pad ? await pad.text() : (await call('csv-formatter', { csv: odd, mode: 'pad' })).value;
    await is('Lined up columns can be read again', JSON.stringify((await C.parse(padded)).rows.map((r) => r.map((x) => x.trim()))), JSON.stringify([['Smith, J', 'said "hi"\nthen left'], ['Ada', 'x']]));
    await is('Numbers in tables', ['1e500', '9007199254740993', '1234567890123456', '9,007,199,254,740,993', '1.5'].map((x) => `${C.toNum(x)} ${typeof C.typed(x)}`).join(), 'NaN string,NaN string,1234567890123456 number,NaN string,1.5 number');
    await is('A filter on a long number', filterRows({ rows: [['9007199254740993'], ['9007199254740992']] }, 0, '=', '9007199254740993').join(), '9007199254740993');
    await is('Dates in tables', ['2025-02-31', '1234', '15.04.2025', '4/5/2025', '2/30/2025', '3 April 2025', '31 Feb 2025', 'tea', '2025-3-1T10:00'].map(isoDate).join(), '2025-02-31,1234,2025-04-15,2025-04-05,2/30/2025,2025-04-03,31 Feb 2025,tea,2025-03-01');
    const many = { cols: ['k', 'n'], rows: L.range(24, (i) => [`c${i}`, '1']) }, pie = C.chartOf(many, { kind: 'pie', x: 'k', y: 'n' }); await is('A pie with many parts', [pie.labels.length, pie.labels.at(-1), pie.series[0].values.at(-1), chartSvg(pie).includes('54.2%')].join(), '12,Other (13),13,true');
    await is('Bars that were left out', C.chartOf({ ...many, rows: L.range(54, (i) => [`c${i}`, `${i}`]) }, { kind: 'bar', x: 'k', y: 'n' }).note, 'The 30 biggest of 54');
    await is('A chart of 300,000 points', (await quick('A chart of 300,000 points', () => chartSvg({ kind: 'scatter', points: L.range(3e5, (i) => [i, i % 7]) }))).startsWith('<svg'), true);
    await is('Times that round up', [59.9999, 3599.9996, 61.5, -2, 0].map(L.clock).join(), '01:00,1:00:00,01:01.500,-00:02,00:00');
    const enc = (s, how) => { const u = new Uint8Array(s.length * 2 + 2), d = new DataView(u.buffer); d.setUint16(0, 0xfeff, how); [...s].forEach((c, i) => d.setUint16(2 + i * 2, c.charCodeAt(0), how)); return u; }, { textOf } = await import('/bytes.js');
    await is('Text files of other programs', [await textOf(L.file(enc('né,日本', true), 'a.csv')), await textOf(L.file(enc('né,日本', false), 'a.csv')), await textOf(L.file(new Uint8Array([99, 97, 102, 233, 32, 98, 97, 114]), 'a.txt'))].join('|'), 'né,日本|né,日本|café bar'); await refuses('A picture as text', async () => textOf(await sample('png')));
    const wide = await L.loadImage(L.svgFile('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox=" 0 0 800 400"/>', 'a.svg')); await is('An SVG as wide as its page', `${wide.width}×${wide.height}`, '800×400');
  }
  /* ---------- ZIPs, SVGs and web pages ---------- */
  {
    const F = await import('/tools/files.js'), { zipSync } = await import('fflate'), name = (z) => F.entries(z).then((l) => l.map((e) => e.name).join());
    const pack = (o) => zipSync(Object.fromEntries(Object.entries(o).map(([k, x]) => [k, [L.utf8(x), { level: k.endsWith('.txt') ? 6 : 0 }]]))), base = pack({ 'docs/': '', 'docs/a.txt': 'aaaaaaaaaaaaaaaaaaaa', 'b.bin': 'plain bytes' });
    const find = (b, sig, n = 0) => { const l = []; for (let i = 0; i + 4 <= b.length; i++) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === sig[0] && b[i + 3] === sig[1]) l.push(i); return l.at(n); };
    const zipOf = (b) => { const f = put('x.zip', b); f.arrayBuffer = () => { throw new Error('the whole ZIP was read'); }; return f; }, change = (b, fn) => { const c = b.slice(); fn(c, new DataView(c.buffer)); return zipOf(c); };
    await is('A ZIP is read from its end', (await name(zipOf(base))) + (await F.sniff(zipOf(base))).name, 'docs/,docs/a.txt,b.binZIP archive');
    await is('What comes out of a ZIP', (await Promise.all((await F.unpack(zipOf(base))).map((f) => f.text()))).join(), 'aaaaaaaaaaaaaaaaaaaa,plain bytes');
    const locked = () => change(base, (c) => { c[find(c, [1, 2], 1) + 8] |= 1; }); await is('A ZIP with one locked file', (await F.entries(locked())).locked, true); await refuses('A locked file in a ZIP', () => F.unpack(locked())); await is('An open file next to a locked one', (await F.unpack(locked(), ['b.bin']))[0].text(), 'plain bytes');
    await is('A ZIP behind a program', (await F.unpack(zipOf(cat('MZ this is a program', base)))).map((f) => f.path).join(), 'docs/a.txt,b.bin');
    await refuses('A ZIP with a changed byte', () => F.unpack(change(base, (c) => { c[find(c, [3, 4], 2) + 30 + 5 + 3] ^= 1; }))); await refuses('A ZIP that lies about a size', () => F.unpack(change(base, (c, v) => { v.setUint32(find(c, [1, 2], 1) + 24, 5, true); }))); await refuses('A ZIP that is cut off', () => F.entries(zipOf(base.subarray(0, base.length - 30))));
    { // ZIP64 keeps the real numbers in a second end, in front of the usual one.
      const end = find(base, [5, 6]), v = new DataView(base.buffer), far = new Uint8Array(76), w = new DataView(far.buffer), tail = base.slice(end), t = new DataView(tail.buffer);
      w.setUint32(0, 0x06064b50, true); w.setBigUint64(4, 44n, true); w.setBigUint64(32, 3n, true); w.setBigUint64(40, BigInt(v.getUint32(end + 12, true)), true); w.setBigUint64(48, BigInt(v.getUint32(end + 16, true)), true); w.setUint32(56, 0x07064b50, true); w.setBigUint64(64, BigInt(end), true);
      t.setUint16(10, 0xffff, true); t.setUint32(12, 0xffffffff, true); t.setUint32(16, 0xffffffff, true); await is('A ZIP64', name(zipOf(cat(base.subarray(0, end), far, tail))), 'docs/,docs/a.txt,b.bin');
    }
    await says('A file called __proto__ in a folder', 'folder-inspector', { f: [put('d/__proto__', 'x'), put('d/a/__proto__/b', '')] }, '__proto__  (1 B)', '__proto__/', 'b  (0 B)'); await says('A folder of empty files', 'file-size-analyzer', { f: [put('d/a', '')] }, '"Total":"0 B"');

    const D = await import('/tools/design.js'), X = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"', evil = `<?xml-stylesheet href="data:text/xml,x"?><!DOCTYPE svg [<!ENTITY j "java">]><svg ${X} xmlns:h="http://www.w3.org/1999/xhtml" viewBox="0 0 9 9" onload="alert(1)"><defs><path id="p" d="M0 0h9v9"/></defs><use xlink:href="#p"/><a xlink:href="&j;script:alert(2)"><path d="M1 1h3v3" class="javascript"/></a><a href="#p"><animate attributeName="href" values="#a; java&#9;script:alert(3)" dur="1s"/><path d="M2 2h3v3"><animate attributeName="opacity" values="0;1" dur="1s"/></path></a><set attributeName="onclick" to="alert(4)"/><h:script>alert(5)</h:script><foreignObject width="9" height="9"><div xmlns="http://www.w3.org/1999/xhtml"><b>text</b><iframe srcdoc="&lt;script>alert(6)&lt;/script>"/><form action="javascript:alert(7)"/></div></foreignObject></svg>`;
    const safe = await D.optimize(evil, { safe: true }); await is('No script stays in an SVG', [/alert|script(?!")|iframe|stylesheet/i.test(safe), /<use/.test(safe), /opacity/.test(safe), /<b[ >]/.test(safe)].join(), 'false,true,true,true');
    await is('The inspector sees the scripts', Number(/"Scripts":"(\d+) found/.exec(words(await call('svg-inspector', { s: evil })))?.[1]) >= 8, true); await is('Stopping the SVG optimizer', D.optimize(evil, {}, AbortSignal.abort()), null);
    const bare = '<svg width="8" height="4"><path d="M0 0h8v4H0z"/></svg>', shown = L.h('img', { src: (await call('svg-optimizer', { s: bare, p: 3 })).list[0].el.src }); await shown.decode(); await is('An SVG out of a web page', `${shown.naturalWidth} ${(await L.loadImage(L.svgFile(bare, 'a.svg'))).width}`, '8 8');
    const page = await L.markdown('- [x] done\n\n<style>*{display:none}</style><form action="/"><b style="position:fixed">bold</b></form>', true); await is('A shown page can\'t restyle the app', [/style|<form/.test(page), /<b>bold/.test(page), /checkbox/.test(page)].join(), 'false,true,true');
    await is('A saved page keeps its style', /style="position/.test(await L.markdown('<b style="position:fixed">bold</b>')), true);
  }

  /* ---------- pages that come and go ---------- */
  {
    const { mountForm, dropped } = await import('/form.js'), R = await import('/registry.js'), { tools } = R, main = document.getElementById('main'), box = L.h('div'); document.body.append(box);
    // The first file takes longer than the second.
    const pics = { slow: T.picture(300, 200), fast: T.picture(100, 100) }, from = async (v) => { const n = v.f?.name; await T.wait(n === 'slow' ? 700 : 20); if (n === 'bad') L.fail('This picture is damaged.'); return pics[n]; };
    const start = (o) => mountForm({ id: 'x', fields: { f: R.one('File', '*'), r: R.rects('Area', from) }, run: async (v) => { await T.wait(60); return `did ${v.f.name} ${v.r.length}`; }, ...o }, box, { files: [L.file('1', 'slow')] }), give = (n) => T.give(box.querySelector('input[type=file]'), [L.file('1', n)]), result = () => box.querySelector('section.out > .out').innerText, press = () => box.querySelector('button[type=submit]').click();
    let leave = start({ go: 'Go' }); await T.wait(300); give('fast'); await T.wait(1100); await is('A slow file does not come back', `${box.querySelector('.rects canvas').width} ${box.querySelectorAll('.rects canvas').length} ${result()}`, '100 1 Press "Go" when you\'re ready.');
    give('slow'); await T.wait(280); press(); await T.wait(1100); await is('The button while a file is read', result().split('\n')[0], 'did slow 1');
    give('bad'); await T.wait(400); await is('A damaged picture after a good one', `${result()} ${box.querySelectorAll('.rects canvas').length}`, 'This picture is damaged. 0'); leave(); box.replaceChildren();
    let stopped = false; leave = start({ go: 'Go', fields: { f: R.one('File', '*'), t: R.text('T', '') }, run: (v, ctx) => new Promise((ok) => { ctx.signal.addEventListener('abort', () => { stopped = true; ok('late'); }); }) }); await T.wait(300); press(); await T.wait(250); const t = box.querySelector('input[type=text]'); t.value = 'x'; t.dispatchEvent(new Event('input')); await T.wait(350); await is('A change stops the work', `${stopped} ${result()}`, 'true Press "Go" when you\'re ready.'); leave(); box.remove();

    const play = async (id, kind) => { await T.open(id); const p = main.querySelector('.span-player > *'); await p.play(); location.hash = '#/'; await T.wait(150); return `${p.paused} ${p.hasAttribute('src')}`; }; await is('A sound ends with its page', play('audio-trimmer'), 'true false');
    location.hash = '#/csv-studio'; location.hash = '#/json-studio'; location.hash = '#/uuid-generator'; await T.wait(400); await is('Pages in quick succession', [...main.querySelectorAll('h1')].map((x) => x.textContent).join(), tools.get('uuid-generator').name);
    const odd = L.h('div'); tools.set('x-odd', { id: 'x-odd', name: 'Odd', desc: '', cat: 'files', mount: async () => { throw new Error('this page fails on purpose'); } }); const quiet = (e) => { if (/on purpose/.test(e.reason)) e.preventDefault(); }, log = console.error; addEventListener('unhandledrejection', quiet); console.error = () => {}; location.hash = '#/x-odd'; await T.wait(100); location.hash = '#/'; await T.wait(150); tools.delete('x-odd'); console.error = log; removeEventListener('unhandledrejection', quiet); await is('A way out of a page that failed', !!main.querySelector('.hero'), true); odd.remove();

    const leaf = (name, ok) => ({ isFile: true, fullPath: `/d/${name}`, file: (yes, no) => (ok ? yes(L.file('x', name)) : no(new Error('locked'))) }), dir = (l) => { let once = [l, []]; return { isDirectory: true, createReader: () => ({ readEntries: (ok, no) => { const x = once.shift(); if (x) ok(x); else no(new Error('locked')); } }) }; }, closed = { isDirectory: true, createReader: () => ({ readEntries: (ok, no) => no(new Error('locked')) }) };
    await is('A folder with locked files', `${(await dropped({ items: [{ webkitGetAsEntry: () => dir([leaf('a', true), leaf('b', false), closed, leaf('c', true)]) }], files: [] })).map((f) => f.path).join()} ${/read 2 of/.test(document.getElementById('toast').textContent)}`, 'd/a,d/c true');
    const cooked = await (await import('/studios/recipes.js')).cook([{ id: 'csv-duplicates', set: {}, all: false }], [put('a.csv', 'a,b\n1,2\n3,4\n')], { signal: new AbortController().signal, progress() {} }); await is('A recipe shows what a tool says', /"Note":"[^"]*different/.test(words(cooked)), true);

    // What an older version, another program or a full disk may have left behind
    const JUNK = { favs: {}, recent: { a: 1 }, recipes: [null, { name: 'x' }, { name: 'y', steps: [{ id: 'json-studio' }, { id: 'csv-sort-filter' }, null, { id: 'reverse-lines', set: null }, { id: 'reverse-lines', set: { mode: 5 } }] }], recipe: 7, 'play-js': { js: null }, 'play-html': [], 'doc-invoice': { items: [null, 5, { d: 'x' }], cur: 'XXX', no: 5, from: {}, tax: '7' }, docs: [null, { kind: 'invoice' }, { kind: 'invoice', name: 'n', v: { items: 3 } }], countdown: [], 'clock-zones': 'x', 'md-draft': 5, 'json-draft': [], 'calc-notebook': {}, skin: {} };
    for (const [k, x] of Object.entries(JUNK)) localStorage.setItem(k, JSON.stringify(x));
    location.hash = '#/favourites'; await T.wait(80); await is('Damaged favourites', /No favourites yet/.test(main.innerText), true);
    for (const id of ['recipes', 'javascript-playground', 'html-playground', 'invoice-generator', 'countdown-timer', 'world-clock', 'markdown-editor', 'json-studio', 'scientific-calculator-pro']) { const r = await T.open(id); await is(`Damaged settings: ${id}`, r.error || (/undefined|NaN|\[object/.test(r.text) ? r.text : r.text.length > 40), true); }
    localStorage.clear(); localStorage.setItem('play-js', JSON.stringify({ js: 'console.log("ran by itself")' })); const r = await T.open('javascript-playground'); await T.wait(300); await is('Code from last time waits', [/Press Run/.test(main.innerText), /ran by itself/.test(main.querySelector('[role=log]')?.innerText ?? '')].join(), 'true,false');
    let room = 'x'.repeat(2 ** 20); for (let i = 0; room.length > 8;) { try { localStorage.setItem(`fill${i++}`, room); } catch { room = room.slice(0, room.length / 2); } }
    const full = await T.open('uuid-generator'); await is('Tools open without room for settings', `${full.error} ${/[0-9a-f]{8}-/.test(full.text)} ${/no room/.test(document.getElementById('toast').textContent)}`, ' true true'); localStorage.clear(); location.hash = '#/'; await T.wait(80);
  }

  /* ---------- the second review ---------- */
  {
    // Every page has the lists of the whole file, as many programs write it. What only page 1 uses must go with it.
    const P = await import('/pdf.js'), { hidden } = T, { PDFDocument, PDFHexString, PDFName, StandardFonts } = await import('pdf-lib'), n = (s) => PDFName.of(s), hx = (s) => PDFHexString.fromText(s);
    const lists = await (async () => {
      const d = await PDFDocument.create(), x = d.context, pages = L.range(3, () => d.addPage([300, 300])), st = (t, o = {}) => x.register(x.stream(t, o)), draw = (t, o = {}) => st(t, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9], ...o });
      const all = { XObject: { S: draw('% secret-picture'), O: draw('/In Do % open-picture', { Resources: { XObject: { In: draw('% open-inside'), Old: draw('% secret-inside') } } }), Bare: draw('/Page Do % open-old'), Page: draw('% open-list') },
        Pattern: { P1: st('% secret-pattern', { PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 9, 9], XStep: 9, YStep: 9, Resources: {} }) }, Properties: { M1: x.register(x.obj({ ActualText: hx('secret-words') })), M2: x.register(x.obj({ ActualText: hx('open-words') })) },
        ExtGState: { G1: { SMask: { S: 'Luminosity', G: draw('% secret-mask') } }, G2: { SMask: { S: 'Luminosity', G: draw('% open-mask') } } }, Font: { T3: { Type: 'Font', Subtype: 'Type3', CharProcs: { a: st('% secret-letter') } }, T4: { Type: 'Font', Subtype: 'Type3', CharProcs: { a: st('% open-letter') } } } };
      ['/Span /M1 BDC /S Do EMC /Pattern cs /P1 scn 0 0 9 9 re f /G1 gs BT /T3 9 Tf ET', '/Span /M2 BDC /O Do /Bare Do EMC /G2 gs BT /T4 9 Tf ET', '0 0 9 9 re f'].forEach((t, i) => { pages[i].node.set(n('Resources'), x.obj(all)); pages[i].node.set(n('Contents'), st(t)); });
      const F = d.getForm(); ['own.p1.name', 'own.p2.name'].forEach((k, i) => { const f = F.createTextField(k); f.setText(['secret-field', 'open-field'][i]); f.addToPage(pages[i], { x: 9, y: 9, width: 99, height: 20 }); });
      const leaf = (name, i) => x.register(x.obj({ Limits: [hx(name), hx(name)], Names: [hx(name), [pages[i].ref, 'Fit']] })); d.catalog.set(n('Names'), x.obj({ Dests: { Kids: [leaf('secret-place', 0), leaf('the-open-place', 1)] } }));
      const [tag, a, b] = L.range(3, () => x.nextRef()); x.assign(a, x.obj({ S: 'Span', Pg: pages[0].ref, K: 0 })); x.assign(b, x.obj({ S: 'Span', Pg: pages[1].ref, ActualText: hx('open-tag'), K: 0 })); x.assign(tag, x.obj({ S: 'P', ActualText: hx('secret-tag'), K: [a, b] }));
      d.catalog.set(n('StructTreeRoot'), x.register(x.obj({ Type: 'StructTreeRoot', K: [tag] }))); return L.file(await d.save(), 'lists.pdf');
    })();
    const SECRET = ['picture', 'inside', 'pattern', 'words', 'mask', 'letter', 'field', 'place', 'tag'].map((x) => `secret-${x}`), OPEN = ['picture', 'inside', 'old', 'list', 'words', 'mask', 'letter'].map((x) => `open-${x}`), left = async (f, l) => { const r = []; for (const w of l) if (await hidden(f, w)) r.push(w); return r.join(); }, after = async (id, v, i = 0) => filesOf(await call(id, { file: lists, ...v }))[i];
    await is('A PDF whose pages list everything', left(lists, [...SECRET, ...OPEN]), [...SECRET, ...OPEN].join());
    for (const [name, f] of [['deleted', await after('pdf-delete-pages', { pages: '1' })], ['taken out', await after('pdf-extract', { pages: '2' })], ['split, the second file', await after('pdf-split', { how: 'every', n: 1 }, 1)], ['split, both others', await after('pdf-split', { how: 'parts', spec: '1\n2-3' }, 1)], ['repeated', await L.editPdf(lists).then(async (d) => { P.arrange(d, [1, 1]); return P.finish(d, 'x.pdf'); })]]) await is(`Lists of the whole file: ${name}`, `${await left(f, SECRET)}|${await left(f, OPEN)}`, `|${OPEN.join()}`);
    await is('One page is left without the others', left(await after('pdf-split', { how: 'every', n: 1 }, 2), [...SECRET, ...OPEN, 'open-field']), '');
    await is('Places after a page was deleted', L.editPdf(await after('pdf-delete-pages', { pages: '1' })).then((d) => { const t = P.get(P.get(d.catalog, 'Names'), 'Dests'); return `${t.lookup(n('Names')).size()} ${t.has(n('Kids'))} ${t.has(n('Limits'))}`; }), '2 false false');
    const typed = await PDFDocument.create(), sheetOf = typed.addPage([300, 300]); typed.addPage([300, 300]); const box = typed.getForm().createTextField('a'); box.setText('kept text'); box.addToPage(sheetOf, { x: 9, y: 99, width: 200, height: 30, font: await typed.embedFont(StandardFonts.Helvetica) });
    await is('A filled field on an extracted page', T.pdfText(filesOf(await call('pdf-extract', { file: await L.savePdf(typed, 'typed.pdf'), pages: '1' }))[0]).then((t) => /kept text/.test(t.text)), true);
  }
  for (const col of ['<col min="-Infinity" max="5" width="9"/>', '<col min="-300000000" max="5" width="9"/>']) await is('Excel with an impossible column', await quick('Excel with an impossible column', async () => (await O.xlsxHtml(sheet(`<cols>${col}</cols>${cells('A1')}`))).body.includes('hi')), true);
  await is('Excel with one long text in 20,000 cells', await quick('Excel with one long text in 20,000 cells', () => O.xlsxHtml(sheet(`<sheetData>${`<row>${'<c t="s"><v>0</v></c>'.repeat(200)}</row>`.repeat(100)}</sheetData>`, { 'xl/sharedStrings.xml': `<sst><si><t>${'&amp;'.repeat(1e6)}</t></si></sst>` })), 5000), 'refused');
  { const b = dds({ 12: 1, 16: 1, 80: 4, 84: 0x30315844, 128: 61, 140: 4e6 }, 148 + 4e6); await is('DDS with 4 million layers', await quick('DDS with 4 million layers', () => X.readDds(b)), 'refused'); }
  {
    const stl = new Uint8Array(200), box = L.h('div'); stl.set(L.utf8('12345solid')); new DataView(stl.buffer).setUint32(80, 4e9, true); document.getElementById('main').replaceChildren(box);
    const leave = (await import('/studios/model.js')).modelViewer(box, { files: [L.file(stl, 'x.stl')] }); for (let i = 0; i < 40 && !/cut off/.test(document.body.innerText); i++) await T.wait(50); await is('STL that says "solid" one letter too late', /is cut off, or not an STL/.test(document.body.innerText), true); (await leave)?.(); location.hash = '#/'; box.remove();
  }
  await is('An OGG of 20 bytes', (await import('/loops.js')).tagLoop(cat('OggS', new Uint8Array(16)), 1, 2), null);
  {
    // A ZIP whose comment holds another end mark, one with something added at the end, and one that promises 1.9 GB.
    const z = zipSync({ 'a.txt': L.utf8('hello') }), end = z.length - 22, more = 30;
    const talk = cat(z, 'PK\x05\x06', new Uint8Array(more - 4)); talk[end + 20] = more; const huge = z.slice(), v = new DataView(huge.buffer), list = v.getUint32(end + 16, true); v.setUint32(list + 24, 1.9e9, true); v.setUint32(22, 1.9e9, true);
    const names = async (b) => { return filesOf(await call('zip-tool', { mode: 'out', f: [L.file(b, 'x.zip')] })).map((f) => f.name).join(); };
    await is('ZIP with an end mark in its comment', names(talk), 'a.txt'); await is('ZIP with something added at the end', names(cat(z, 'more')), 'a.txt'); await is('ZIP that promises 1.9 GB', await quick('ZIP that promises 1.9 GB', () => names(huge)), 'refused');
  }

  const long = '[{"id": 123456789012345678901, "n": "Tea"}, {"id": 2}]', J = await import('/json.js');
  await is('A long number in a condition', J.jsonPath(J.parseJson(long), '$[?(@.id =~ /5678/)].n').map((x) => x.value).join(), 'Tea'); { const box = L.h('div', {}, J.jsonTree(J.parseJson(long), { match: '5678' })); document.body.append(box); await T.wait(60); await is('Search for a long number', /123456789012345678901/.test(box.textContent), true); box.remove(); }
  {
    const B = await import('/bytes.js'), read = (s, enc) => B.readText(B.encode(s, enc).bytes).text;
    for (const s of ['don’t', 'O’Brien,5', 'a–b', 'item,price\nTea,£5\n', 'city,temp\nLondon,18°C\n', '© 2025', '“word”', '‚Ja‘, sagte er', '10 m² × 3', '¿Qué?', '¡Hola!', 'name;Größe\nA;1', 'Smith—Jones', '3,50 €', '« Oui »', '½ cup']) await is(`Western text ${s}`, read(s, 'windows-1252'), s);
    for (const s of ['日本', '2025年', '5月10日', 'Aさん', 'X線', '価格,500円', '備考,\n済', 'A棟', '100円', 'No,氏名\n1,林', 'メニュー\nはい', '田', '★5', '10℃']) await is(`Japanese text ${s}`, read(s, 'shift_jis'), s);
  }
  { const { isoDate } = await import('/studios/csv.js'); await is('Dates in words, and other words', ['Item 1', 'Room 5', 'May 5, 2025', '5 March 2025', '31.02.2025', '4/15/2025'].map(isoDate).join('|'), 'Item 1|Room 5|2025-05-05|2025-03-05|31.02.2025|2025-04-15'); }
  await is('Names in a ZIP stay in its folder', Object.keys((await import('fflate')).unzipSync(await L.bytesOf(await L.zip(['C:D:../../evil.txt', '.. /sp.txt', 'x.txt:ads', 'ok/a.txt'].map((p) => put(p, 'x')), 'x')))).join(), 'evil.txt,sp.txt,x.txt_ads,ok/a.txt');

  /* ---------- SVG, XML, HTML and SQL ---------- */
  {
    const NS = 'xmlns="http://www.w3.org/2000/svg"', code = async (id, v) => T.flat(await call(id, v)).map((x) => (x instanceof Node ? (x.querySelector('pre') ?? x).textContent : x?.value ?? String(x))).join('\n'), react = (s) => code('svg-tools', { s: `<svg ${NS}>${s}</svg>`, to: 'jsx', c: false });
    await is('React: braces stay text', /<text[^>]*>\{"\{alert\(1\)\}"\}<\/text>/.test(await react('<text>{alert(1)}</text>')), true);
    const style = await react('<text style="font-family:&quot;A;B&quot;,x;--a:1;fill:url(data:image/png;base64,AA)" class="k" stroke-width="2" data-a="1">x</text>'); await is('React: styles and names', [/style=\{\{[^\n]*"fontFamily":\s*"\\"A;B\\",x"/.test(style), /"--a":\s*"1"/.test(style), /base64,AA/.test(style), /className="k"/.test(style), /strokeWidth="2"/.test(style), /data-a="1"/.test(style), /<svg[^>]*\{\.\.\.props\}>/.test(style)].join(), Array(7).fill(true).join());
    const D = await import('/tools/design.js'), safe = (s) => D.optimize(s, { safe: true });
    for (const [name, s] of [['a link to another SVG', `<svg ${NS}><a href="data:image/svg+xml;base64,PHN2Zy8+"><path d="M0 0h9v9z"/></a></svg>`], ['a link set later', `<svg ${NS}><a href="#x"><set attributeName="href" to="data:image/svg+xml;base64,PHN2Zy8+"/><path d="M0 0h9v9z"/></a></svg>`], ['a used SVG', `<svg ${NS}><use href="data:image/svg+xml,%3Csvg/%3E#x"/><path d="M0 0h9v9z"/></svg>`]]) await is(`SVG with ${name}`, /data:/.test(await safe(s)), false);
    await is('SVG with a picture', /data:image\/svg/.test(await safe(`<svg ${NS}><image width="9" height="9" href="data:image/svg+xml;base64,PHN2Zy8+"/></svg>`)), true); await is('SVG with raw text', /<!\[CDATA|<img/.test(await safe(`<svg ${NS}><foreignObject width="9" height="9"><p xmlns="http://www.w3.org/1999/xhtml"><![CDATA[<img src=x onerror=alert(1)>]]></p></foreignObject></svg>`)), false);
    await refuses('An SVG that is a web page', () => safe('<svg xmlns="http://www.w3.org/1999/xhtml"><b>x</b></svg>'));
    const page = L.h('div'); page.innerHTML = await L.markdown('- [x] done\n\n<input type="password" name="body"> <p id="main" class="btn" popover>a</p>', true); await is('A shown page can\'t pose as the app', [page.querySelectorAll('input').length, page.querySelector('input').type, page.querySelector('input').disabled, page.querySelectorAll('[id],[class],[popover],[name]').length].join(), '1,checkbox,true,0');
    await is('XML keeps spaces between words', code('xml-formatter', { text: '<p><b>a</b> <b>b</b></p>', min: true }), '<p><b>a</b> <b>b</b></p>'); await is('XML that is indented already', code('xml-formatter', { text: '<a>\n  <b>1</b>\n  <c/>\n</a>', min: true }), '<a><b>1</b><c/></a>');
    await is('HTML with a tag of its own', /note|  a/.test(await code('html-minifier', { text: '<style-guide>  <!-- note -->  a   b  </style-guide><style>.x{}</style>' })), false);
    const { toSql } = await import('/tools/developer.js'); for (const [name, row] of [['an empty text', [{ id: 1 }, { id: '' }]], ['a field called rawJSON', [{ id: { rawJSON: '123' } }]]]) await is(`SQL with ${name}`, /id TEXT/.test([toSql(row, 't', { create: true })].flat().join('\n')), true);
    await says('JWT with a strange method', 'jwt-decoder', { text: 'eyJhbGciOiJ0b1N0cmluZyJ9.e30.x', key: 'k' }, "Can't check toString"); await is('No hours', /-0/.test(await code('invoice-hours', { list: 'Task 0m', rate: 60, up: '360', tax: 0 })), false);
  }

  return out;
})();
