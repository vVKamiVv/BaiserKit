// Runs inside the app window (test/smoke.js injects it). Makes the sample files and drives the tools as a person would.
(async () => {
  localStorage.clear(); // drafts of an earlier run must not change the results
  const L = await import('/lib.js'), { tools } = await import('/registry.js');
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const range = L.range;

  /* ---------- pictures ---------- */
  function picture(w = 640, h = 420, hue = 340) {
    const c = L.canvas(w, h), g = c.getContext('2d'), f = g.createLinearGradient(0, 0, w, h);
    f.addColorStop(0, `hsl(${hue} 70% 45%)`); f.addColorStop(1, `hsl(${hue + 70} 80% 70%)`);
    g.fillStyle = f; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(w * 0.3, h * 0.45, h * 0.22, 0, 7); g.fill();
    g.fillStyle = '#101424'; g.fillRect(w * 0.55, h * 0.2, w * 0.3, h * 0.5);
    g.font = `700 ${h / 9}px sans-serif`; g.fillText('BaiserKit', w * 0.05, h * 0.93);
    return c;
  }
  // A JPEG with a camera name, orientation 6 and a GPS position, written by hand.
  function withExif(b) {
    const t = new DataView(new ArrayBuffer(180)), A = (o, s) => [...s].forEach((c, i) => t.setUint8(o + i, c.charCodeAt(0)));
    const ent = (o, tag, type, n, v) => { t.setUint16(o, tag); t.setUint16(o + 2, type); t.setUint32(o + 4, n); if (type === 3) t.setUint16(o + 8, v); else if (typeof v === 'string') A(o + 8, v); else t.setUint32(o + 8, v); };
    A(0, 'MM'); t.setUint16(2, 42); t.setUint32(4, 8); t.setUint16(8, 3);
    ent(10, 0x10f, 2, 10, 50); ent(22, 0x112, 3, 1, 6); ent(34, 0x8825, 4, 1, 62); t.setUint32(46, 0); A(50, 'TestMaker\0');
    t.setUint16(62, 4); ent(64, 1, 2, 2, 'N\0'); ent(76, 2, 5, 3, 116); ent(88, 3, 2, 2, 'W\0'); ent(100, 4, 5, 3, 140); t.setUint32(112, 0);
    [38, 1, 43, 1, 12, 1, 9, 1, 8, 1, 21, 1].forEach((x, i) => t.setUint32(116 + i * 4, x));
    const seg = new Uint8Array(190); seg.set([0xff, 0xe1, 0, 188, 0x45, 0x78, 0x69, 0x66, 0, 0]); seg.set(new Uint8Array(t.buffer), 10);
    return new Blob([b.subarray(0, 2), seg, b.subarray(2)]);
  }
  const make = {
    png: () => L.encode(picture(), 'png', 100, 'sample'),
    png2: () => L.encode(picture(500, 500, 200), 'png', 100, 'second'),
    jpg: async () => L.file(withExif(await L.bytesOf(await L.encode(picture(800, 600, 20), 'jpg', 90, 'photo'))), 'photo.jpg'),
    webp: () => L.encode(picture(), 'webp', 90, 'sample'),
    avif: () => L.encode(picture(320, 200), 'avif', 60, 'sample'),
    bmp: () => L.encode(picture(200, 150), 'bmp', 100, 'sample'),
    gif: () => L.gif(range(4, (i) => picture(160, 120, i * 80)), { name: 'moving.gif', delay: 120 }),
    svg: async () => L.svgFile('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60" viewBox="0 0 80 60"><rect width="80" height="60" fill="#d92b6b"/><circle cx="40" cy="30" r="20" fill="#e5c07b"/></svg>', 'shape.svg'),
    /* ---------- documents ---------- */
    async pdf() {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib'), d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica);
      const img = await d.embedPng(await L.bytesOf(await sample('png2')));
      range(5, (i) => { const p = d.addPage([595, 842]); p.drawText(`Page ${i + 1} of the sample`, { x: 60, y: 760, size: 24, font: f }); p.drawText(`secret-${i + 1} stays private`, { x: 60, y: 700, size: 14, font: f }); p.drawRectangle({ x: 60, y: 420, width: 200, height: 120, color: rgb(0.85, 0.17, 0.42) }); if (i === 1) p.drawImage(img, { x: 300, y: 400, width: 200, height: 200 }); });
      d.setTitle('Sample document'); d.setAuthor('Test'); d.setSubject('Checks');
      await d.attach(L.utf8('hello from inside'), 'note.txt', { mimeType: 'text/plain' });
      return L.savePdf(d, 'sample.pdf');
    },
    async pdf2() { const { PDFDocument, StandardFonts } = await import('pdf-lib'), d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica); range(3, (i) => { const p = d.addPage([595, 842]); p.drawText(`Page ${i + 1} of the ${i === 1 ? 'other' : 'sample'}`, { x: 60, y: 760, size: 24, font: f }); }); return L.savePdf(d, 'other.pdf'); },
    async form() { const { PDFDocument } = await import('pdf-lib'), d = await PDFDocument.create(), p = d.addPage([595, 842]), F = d.getForm(); p.drawText('Name', { x: 50, y: 745, size: 12 }); F.createTextField('name').addToPage(p, { x: 100, y: 735, width: 200, height: 24 }); F.createCheckBox('agree').addToPage(p, { x: 100, y: 690, width: 18, height: 18 }); return L.savePdf(d, 'form.pdf'); },
    async locked() { const d = await L.editPdf(await sample('pdf')); d.encrypt({ userPassword: 'open', ownerPassword: 'owner' }); return L.savePdf(d, 'locked.pdf'); },
    docx: () => office('sample.docx', { 'word/document.xml': `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>Word sample</w:t></w:r></w:p><w:p><w:r><w:t>Grüße from a paragraph.</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>cell A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>cell B</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>` }, [['word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml']], 'word/document.xml'),
    xlsx: () => office('sample.xlsx', {
      'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sales" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Item</t></si><si><r><t>Pri</t></r><r><t>ce</t></r></si><si><t>Tea</t></si></sst>',
      'xl/styles.xml': '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts><cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="10"/><xf numFmtId="4"/></cellXfs></styleSheet>',
      'xl/worksheets/sheet1.xml': '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Inline</t></is></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" s="3"><v>1234.5</v></c><c r="C2" s="1"><v>45000</v></c><c r="D2" s="2"><v>0.256</v></c></row></sheetData><mergeCells count="1"><mergeCell ref="B1:C1"/></mergeCells></worksheet>',
    }, [['xl/workbook.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml']], 'xl/workbook.xml'),
    pptx: () => office('sample.pptx', {
      'ppt/presentation.xml': '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>',
      'ppt/_rels/presentation.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>',
      'ppt/slides/slide1.xml': '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:spPr><a:xfrm><a:off x="1000000" y="800000"/><a:ext cx="8000000" cy="1500000"/></a:xfrm><a:prstGeom prst="roundRect"/><a:solidFill><a:srgbClr val="E5C07B"/></a:solidFill></p:spPr><p:txBody><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="4000" b="1"><a:solidFill><a:srgbClr val="101424"/></a:solidFill></a:rPr><a:t>Slide sample</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
    }, [['ppt/presentation.xml', 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml']], 'ppt/presentation.xml'),
    txt: async () => L.file('First line\nSecond line with a ü\n', 'notes.txt'),
    html: async () => L.file('<h1>Hello</h1><p>From a <b>page</b>.</p><script>window.hacked = 1</script>', 'page.html'),
    md: async () => L.file('# Title\n\nSome *text* and a list:\n\n- one\n- two\n', 'readme.md'),
    csv: async () => L.file('name,qty\nTea,2\nInk,5\n', 'table.csv'),
    json: async () => L.file('[{"a":1,"b":"x"},{"a":2,"b":"y"}]', 'data.json'),
    xdelta: async () => (await import('/vcdiff.js')).makePatch(await sample('txt'), await sample('md'), { signal: new AbortController().signal, progress() {} }),
    log: async () => L.file('10.0 boot\n11.5 load\n12.0 end\n', 'run.log'),
    frametimes: async () => L.file(`FrameTime\n${L.range(600, (i) => (i % 97 ? 16 + (i % 5) / 4 : 48)).join('\n')}\n`, 'run.csv'),
    srt: async () => L.file('1\n00:00:00,200 --> 00:00:01,000\nHello <i>there</i>\n\n2\n00:00:01,000 --> 00:00:01,900\nこんにちは\n', 'clip.srt'),
    toml: async () => L.file('version = "1.2.0"\n', 'app.toml'),
    garbled: async () => L.file('x', 'ô·û{îΩ.txt'),
    zip: async () => L.zip([await sample('txt'), await sample('png')], 'pack.zip'),
    sums: async () => L.file(`${await (await import('/hash.js')).sha(await L.bytesOf(await sample('txt')), 256)}  notes.txt\n`, 'SHA256SUMS.txt'),
    qr: async () => filesOf(await call('qr-generator', { t: 'https://example.org/hello' })).find((f) => f.type === 'image/png'),
    font: async () => L.file(await (await fetch('/fonts/kanji.woff2')).blob(), 'kanji.woff2'),
    sealed: async () => { const r = await call('encrypt-file', { f: [await sample('txt')], pw: 'pw', pw2: 'pw' }); return r.list.flat().find((x) => x instanceof File); },
    // An Android app with a packed manifest and a signature, but no code. The certificate was made for this test only.
    async apk() {
      const u16 = (...l) => l.flatMap((x) => [x & 255, x >> 8]), u32 = (...l) => l.flatMap((x) => [x & 255, (x >> 8) & 255, (x >> 16) & 255, x >>> 24]), chunk = (type, head, body) => [...u16(type, 8 + head.length), ...u32(8 + head.length + body.length), ...head, ...body];
      const words = ['versionCode', 'versionName', 'name', 'package', 'manifest', 'uses-permission', '1.3.0', 'org.example.kit', 'android.permission.CAMERA'], texts = words.map((w) => [...u16(w.length, ...[...w].map((c) => c.charCodeAt(0))), 0, 0]);
      const element = (name, attrs) => chunk(0x102, u32(1, 0xffffffff), [...u32(0xffffffff, name), ...u16(20, 20, attrs.length, 0, 0, 0), ...attrs.flatMap(([key, type, x]) => [...u32(0xffffffff, key, 0xffffffff), 8, 0, 0, type, ...u32(x)])]);
      const pool = chunk(1, u32(words.length, 0, 0, 28 + words.length * 4, 0), [...u32(...texts.map((_, i) => texts.slice(0, i).flat().length)), ...texts.flat()]);
      const xml = chunk(3, [], [...pool, ...chunk(0x180, [], u32(0x0101021b, 0x0101021c, 0x01010003)), ...element(4, [[0, 0x10, 7], [1, 3, 6], [3, 3, 7]]), ...element(5, [[2, 3, 8]])]);
      const { zipSync } = await import('fflate');
      return L.file(zipSync({ 'AndroidManifest.xml': Uint8Array.from(xml), 'classes.dex': L.utf8('dex\n035'), 'lib/arm64-v8a/libkit.so': L.utf8('ELF'), 'META-INF/CERT.RSA': Uint8Array.from(atob('MIICvwYJKoZIhvcNAQcCoIICsDCCAqwCAQExDTALBglghkgBZQMEAgEwCwYJKoZIhvcNAQcBoIIBzDCCAcgwggFtoAMCAQICFFGGtpLLt0RM9jrV2MsmKRvDTBR6MAoGCCqGSM49BAMCMDgxCzAJBgNVBAYTAkRFMRMwEQYDVQQKDApUZXN0IFdvcmtzMRQwEgYDVQQDDAtUZXN0IFNpZ25lcjAgFw0yNjAxMDEwMDAwMDBaGA8yMDU2MDEwMTAwMDAwMFowODELMAkGA1UEBhMCREUxEzARBgNVBAoMClRlc3QgV29ya3MxFDASBgNVBAMMC1Rlc3QgU2lnbmVyMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEebUVmFdvOLjupeeO2ixTcKKSvXusNw+ABk3jZIZ8DAj39BP3j0s7eyPgxIvf5rgtzVluDtntqcDb89+iq4dg+qNTMFEwHQYDVR0OBBYEFJ/eiKKMux6NRiIiDxL+7yfBBDJ5MB8GA1UdIwQYMBaAFJ/eiKKMux6NRiIiDxL+7yfBBDJ5MA8GA1UdEwEB/wQFMAMBAf8wCgYIKoZIzj0EAwIDSQAwRgIhAJQC1qz0Nco9Mjixgu1MIkTz2fG5yRxL+yKVp5vsFAlgAiEArlIjyuLypH2oO+0v/QNFk05W1DXHLbTF0CoPwMu7wLkxgbowgbcCAQEwUDA4MQswCQYDVQQGEwJERTETMBEGA1UECgwKVGVzdCBXb3JrczEUMBIGA1UEAwwLVGVzdCBTaWduZXICFFGGtpLLt0RM9jrV2MsmKRvDTBR6MAsGCWCGSAFlAwQCATAKBggqhkjOPQQDAgRHMEUCICsebOi7pt1LTqOrMtcmNZ3MytGaPuvvcH5YXZ1w57qPAiEA6URA87v5k501nHaov4BcuPaZLAbyqge4y0Mdh88O93k='), (c) => c.charCodeAt(0)) }), 'kit.apk');
    },
    /* ---------- sound and video ---------- */
    async wav() { const { synth } = await import('/tools/utilities.js'); return L.wav(synth(2, (t, c) => (t > 0.8 && t < 1.2 ? 0 : 0.5 * Math.sin(2 * Math.PI * (c ? 660 : 440) * t)), 2), 'tone.wav'); },
    // A TAR in GZIP with a folder and two files.
    async tgz() {
      const all = []; for (const [name, body] of [['docs/', ''], ['docs/one.txt', 'one'], ['two ü.txt', 'two']]) {
        const h = new Uint8Array(512), oct = (o, n, v) => h.set(L.utf8(v.toString(8).padStart(n - 1, '0')), o); h.set(L.utf8(name)); oct(100, 8, 0o644); oct(108, 8, 0); oct(116, 8, 0); oct(124, 12, body.length); oct(136, 12, 1.7e9); h[156] = body ? 48 : 53; h.set(L.utf8('ustar\x0000'), 257);
        h.fill(32, 148, 156); h.set(L.utf8(`${h.reduce((a, x) => a + x, 0).toString(8).padStart(6, '0')}\0 `), 148); all.push(h); if (body) { const d = new Uint8Array(512); d.set(L.utf8(body)); all.push(d); }
      }
      return L.file(await new Response(new Blob([...all, new Uint8Array(1024)]).stream().pipeThrough(new CompressionStream('gzip'))).blob(), 'docs.tar.gz');
    },
    // 8 x 8 pixels in BC1: red, blue and the two mixes between them, from left to right.
    dds: () => texture('DXT1', 8, 8, Array(4).fill([0x00, 0xf8, 0x1f, 0x00, 0xe4, 0xe4, 0xe4, 0xe4]).flat()),
    // An intro of 3 s and a loop of 6 s that starts again and fades out, made of random notes.
    async tune() {
      let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, rate = 32000, b = L.audioBuffer(1, 13 * rate, rate), d = b.getChannelData(0), notes = L.range(36, () => 110 * 2 ** (Math.floor(rnd() * 36) / 12));
      for (let i = 0; i < d.length; i++) { const t = i < 9 * rate ? i : i - 6 * rate, k = Math.floor(t / 8000), at = (t % 8000) / rate; d[i] = 0.3 * Math.sin(2 * Math.PI * notes[k] * at) * Math.exp(-6 * at) * Math.min(1, (13 * rate - i) / (3 * rate)); }
      return L.wav(b, 'tune.wav');
    },
    webm: () => movie('clip.webm', 'WebMOutputFormat', 'vp8', 'opus'),
    mp4: () => movie('clip.mp4', 'Mp4OutputFormat', 'avc', 'aac'),
  };
  async function office(name, files, types, main) {
    const ct = `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${types.map(([p, t]) => `<Override PartName="/${p}" ContentType="${t}"/>`).join('')}</Types>`;
    const all = { '[Content_Types].xml': ct, '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${main}"/></Relationships>`, ...files };
    const { zipSync } = await import('fflate');
    return L.file(zipSync(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, L.utf8(k.endsWith('.xml') || k.endsWith('.rels') ? `<?xml version="1.0" encoding="UTF-8"?>${v}` : v)]))), name);
  }
  // A DDS file. four: its format as four letters, or the DXGI number of newer files. caps: 0xfe00 for a cube.
  function texture(four, w, h, bytes, caps = 0) {
    const at = typeof four === 'number' ? 148 : 128, b = new Uint8Array(at + bytes.length), d = new DataView(b.buffer), u32 = (o, v) => d.setUint32(o, v, true);
    b.set(L.utf8('DDS ')); u32(4, 124); u32(12, h); u32(16, w); u32(76, 32); u32(80, 4); b.set(L.utf8(at === 148 ? 'DX10' : four), 84); u32(112, caps); if (at === 148) { u32(128, four); u32(132, 3); u32(140, 1); } b.set(bytes, at);
    return L.file(b, 'wall.dds');
  }
  async function movie(name, format, video, audio) {
    const M = await import('mediabunny'), { synth } = await import('/tools/utilities.js'), c = L.canvas(320, 240), g = c.getContext('2d');
    if (!(await M.canEncodeVideo(video, { width: 320, height: 240 }))) return null;
    const out = new M.Output({ format: new M[format](), target: new M.BufferTarget() }), vs = new M.CanvasSource(c, { codec: video, bitrate: 800_000 }), as = (await M.canEncodeAudio(audio)) ? new M.AudioBufferSource({ codec: audio, bitrate: 96_000 }) : null;
    out.addVideoTrack(vs, { frameRate: 15 }); if (as) out.addAudioTrack(as);
    await out.start();
    if (as) await as.add(synth(2, (t) => 0.4 * Math.sin(2 * Math.PI * 440 * t), 2));
    for (let i = 0; i < 30; i++) { g.drawImage(picture(320, 240, i * 12), 0, 0); await vs.add(i / 15, 1 / 15); }
    await out.finalize();
    return L.file(out.target.buffer, name);
  }
  const cache = new Map();
  function sample(k) { if (!cache.has(k)) cache.set(k, make[k]()); return cache.get(k); }

  /* ---------- driving ---------- */
  // Files a tool gets when its field says no more than "a picture" or "any file".
  const GIVE = { 'qr-scanner': ['qr'], 'checksum-check': ['txt', 'png', 'sums'], 'log-compare': ['log', 'log'], 'translation-check': ['txt', 'md'], 'archive-browser': ['tgz'], 'texture-viewer': ['dds'], 'loop-finder': ['tune'], 'subtitle-converter': ['srt'], 'subtitle-burn': ['webm', 'srt'], 'frame-time-report': ['frametimes', 'frametimes'], 'patch-apply': ['txt', 'xdelta'], 'pdf-unlock': ['locked'], 'pdf-change-password': ['locked'], 'pdf-compare': ['pdf', 'pdf2'], 'pdf-merge': ['pdf', 'pdf2'], 'pdf-interleave': ['pdf', 'pdf2'], 'decrypt-file': ['sealed'], 'zip-browser': ['zip'], 'zip-tool': ['txt', 'png'], 'zip-create': ['txt', 'png', 'csv'], 'gif-to-png': ['gif'], 'gif-frames': ['gif'], 'duplicate-files': ['txt', 'txt', 'png'], 'file-compare': ['txt', 'csv'], 'image-compare': ['png', 'png2'], 'exif-viewer': ['jpg'], 'exif-remover': ['jpg'], 'image-metadata': ['jpg'], 'remove-metadata': ['jpg'], 'svg-to-png': ['svg'], 'batch-rename': ['txt', 'png'], 'file-type-detector': ['png', 'txt', 'zip', 'docx'], 'program-inspector': ['apk'], 'safe-replace': ['toml'], 'project-check': ['txt', 'md'], 'text-encoding': ['txt', 'csv'], 'garbled-names': ['garbled'] };
  const SET = { 'pdf-unlock': { password: 'open' }, 'pdf-change-password': { password: 'open', user: 'new', user2: 'new' }, 'pdf-protect': { user: 'open', user2: 'open' }, 'pdf-extract': { pages: '2, 4' }, 'pdf-delete-pages': { pages: '2-3' }, 'pdf-duplicate': { pages: '1' }, 'encrypt-file': { pw: 'pw', pw2: 'pw' }, 'decrypt-file': { pw: 'pw' }, 'encrypt-text': { pw: 'pw', pw2: 'pw' }, 'byte-search': { q: '0x4e47' }, 'binary-table': { n: 3 } };
  const BY_EXT = [['.docx', 'docx'], ['.pptx', 'pptx'], ['.xlsx', 'xlsx'], ['.ttf', 'font'], ['.pdf', 'pdf'], ['.svg', 'svg'], ['.gif', 'gif'], ['.webp', 'webp'], ['.avif', 'avif'], ['.bmp', 'bmp'], ['.jpg', 'jpg'], ['.jpeg', 'jpg'], ['.png', 'png'], ['.html', 'html'], ['.md', 'md'], ['.csv', 'csv'], ['.json', 'json'], ['.txt', 'txt']];
  const kinds = (accept) => (accept === '*' ? ['png', 'txt'] : accept.startsWith('audio/') ? ['wav', 'wav'] : accept.startsWith('video/') ? ['webm', 'webm'] : /^\.heic/.test(accept) ? [] : accept.startsWith('image/*') ? ['png', 'jpg', 'png2'] : [BY_EXT.find(([e]) => accept.split(',').some((a) => a.trim() === e || (e.length > 3 && a.trim() === `image/${e.slice(1)}`)))?.[1]].filter(Boolean));
  async function filesFor(t) {
    const out = {}; let given = GIVE[t.id];
    for (const [k, d] of Object.entries(t.fields)) if (d.t === 'file' || d.t === 'files') {
      const list = given ? (d.t === 'file' ? [given[0]] : given) : d.t === 'file' ? kinds(d.accept).slice(0, 1) : kinds(d.accept).slice(0, 3);
      if (given && d.t === 'file') given = given.slice(1);
      out[k] = (await Promise.all(list.map(sample))).filter(Boolean);
      while (d.t === 'files' && out[k].length && out[k].length < (d.min ?? 1)) out[k].push(out[k][0]);
    }
    return out;
  }
  // Runs a tool's function directly, with its default values, to look at exact results.
  async function call(id, v = {}) {
    const t = tools.get(id), def = {};
    if (!t) throw new Error(`There is no tool ${id}`);
    for (const [k, d] of Object.entries(t.fields)) def[k] = d.t === 'num' ? d.def ?? NaN : d.t === 'pick' ? d.def ?? d.options[0][0] : d.t === 'check' ? d.def : d.t === 'range' || d.t === 'color' ? d.def : d.t === 'rects' ? d.def ?? [] : d.t === 'files' ? [] : d.t === 'file' ? null : d.def || d.ex || '';
    return t.run({ ...def, ...v }, { signal: new AbortController().signal, progress() {}, example: false });
  }
  const give = (input, list) => { const dt = new DataTransfer(); list.forEach((f) => dt.items.add(f)); input.files = dt.files; input.dispatchEvent(new Event('change')); };
  async function open(id, limit = 60_000) {
    const wide = () => [document.scrollingElement, main].some((e) => e.scrollWidth > e.clientWidth + 1) ? 'the page scrolls sideways' : '';
    const t = tools.get(id), main = document.getElementById('main'), shown = () => [...main.querySelectorAll('.error:not(.found)')].filter((e) => e.checkVisibility()).map((e) => e.innerText).join(' | ') || wide();
    const toast = document.getElementById('toast'), said = new Set(), eye = new MutationObserver(() => { if (toast.classList.contains('on')) said.add(toast.textContent); }), popped = () => { eye.disconnect(); return [...said].join(' | '); }; // a message is gone after a moment
    toast.classList.remove('on'); eye.observe(toast, { attributes: true, childList: true });
    location.hash = `#/${id}`;
    await wait(80);
    if (t.mount) {
      const input = main.querySelector('.drop input[type=file]'), list = t.accept ? (await Promise.all((GIVE[id] ?? kinds(t.accept)).slice(0, 1).map(sample))).filter(Boolean) : [];
      if (input && list.length) { give(input, list); await wait(900); } else await wait(250);
      return { text: main.innerText.slice(0, 400), files: 0, error: shown(), toast: popped() };
    }
    const files = await filesFor(t), slots = [...main.querySelectorAll('form .drop input[type=file]')], keys = Object.keys(files);
    keys.forEach((k, i) => { if (files[k].length) give(slots[i], files[k]); });
    for (const [k, x] of Object.entries(SET[id] ?? {})) { const el = [...main.querySelectorAll('form .field')].find((f) => f.querySelector('label')?.textContent === t.fields[k].label)?.querySelector('input, select'); el.value = x; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input')); }
    await wait(keys.length ? 260 : 110);
    const out = main.querySelector('section.out > .out'), complete = keys.length && keys.every((k) => files[k].length || t.fields[k].optional), ready = () => /^Press "/.test(out.innerText), idle = () => complete && /^Add (a file|at least)/.test(out.innerText), end = performance.now() + limit;
    for (let i = 0; t.go && keys.length && !ready() && i < 100 && !shown(); i++) await wait(50);
    if (ready()) main.querySelector('form button[type=submit]').click();
    while (performance.now() < end && (!out.childElementCount || out.querySelector('.busy') || ready() || idle())) await wait(40);
    await wait(30);
    const empty = keys.some((k) => !files[k].length && !t.fields[k].optional);
    return { text: out.innerText.slice(0, 2000), files: out.querySelectorAll('.file').length, error: shown() || (ready() ? 'the button does nothing' : ''), skipped: empty, toast: popped(), busy: !!out.querySelector('.busy') };
  }
  // Flattens a result to its files and texts, whatever its shape.
  const flat = (r) => (r === null || r === undefined ? [] : r instanceof File || typeof r === 'string' ? [r] : Array.isArray(r) ? r.flatMap(flat) : r.$ === 'parts' ? r.list.flatMap(flat) : r.$ === 'text' ? [String(r.value)] : [r]);
  const filesOf = (r) => flat(r).filter((x) => x instanceof File);
  async function pdfText(f, password) { const d = await L.openPdf(f, password); let s = ''; for (let i = 1; i <= d.numPages; i++) s += `${(await (await d.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ')}\n`; const n = d.numPages; d.loadingTask.destroy(); return { text: s, pages: n }; }
  // For exact.js and exact-2.js: ways to note in `out` if an answer is right.
  const checks = (out) => {
    const add = (name, ok, got) => out.push({ name, ok: !!ok, got: typeof got === 'string' ? got.slice(0, 300) : JSON.stringify(got)?.slice(0, 300) });
    const is = async (name, got, want) => { try { const g = await got; add(name, g === want, `${JSON.stringify(g)} instead of ${JSON.stringify(want)}`); } catch (e) { add(name, false, e.stack); } };
    // Everything a result shows, as one text.
    const words = (r) => flat(r).map((x) => (x instanceof Node ? x.textContent : typeof x === 'string' ? x : x?.$ ? JSON.stringify(x, (k, v) => (v instanceof Node ? v.textContent : v)) : JSON.stringify(x, (k, v) => (v instanceof Node ? v.textContent : v)))).join(' | ');
    const says = async (name, id, v, ...need) => { try { const s = words(await call(id, v)), miss = need.filter((n) => !s.includes(n)); add(name, !miss.length, `no ${miss.join(', ')} in: ${s}`); } catch (e) { add(name, false, e.stack); } };
    const refuses = async (name, fn) => { try { const r = await fn(); add(name, false, `went through: ${words(r)}`); } catch (e) { add(name, e instanceof L.UserError, e.stack); } };
    return { add, is, words, says, refuses };
  };
  // Looks for words in every part of a PDF, also in parts that no page shows. pdf-lib writes text as hex, with one or two bytes a letter.
  async function hidden(f, s, pw) {
    const P = await import('/pdf.js'), open = (o) => { try { return P.plain(o); } catch { return o.contents; } }; // a JPEG stays as it is
    const d = await L.editPdf(f, pw), hex = [2, 4].map((w) => [...s].map((c) => c.charCodeAt(0).toString(16).padStart(w, '0')).join('').toUpperCase()); let all = '';
    for (const [, o] of d.context.enumerateIndirectObjects()) { all += o instanceof P.PDFStream ? `${o.dict} ${new TextDecoder('latin1').decode(open(o))}` : String(o); all += '\n'; }
    return all.includes(s) || hex.some((x) => all.toUpperCase().includes(x));
  }
  // Blacks out words through the real screen and returns the saved file.
  async function blackout(id, f, word, count) {
    const made = [], create = URL.createObjectURL, click = HTMLAnchorElement.prototype.click; URL.createObjectURL = (b) => { made.push(b); return create.call(URL, b); }; HTMLAnchorElement.prototype.click = () => {};
    try {
      location.hash = `#/${id}`; await wait(200);
      const main = document.getElementById('main'), press = (t) => [...main.querySelectorAll('button')].find((b) => b.textContent.trim() === t).click(), until = async (fn) => { for (let i = 0; i < 300 && !fn(); i++) await wait(50); }, field = () => main.querySelector('.side input[placeholder^="A name"]');
      give(main.querySelector('.drop input[type=file]'), [f]);
      await until(() => main.querySelector('.side')?.checkVisibility()); if (!field()) press('Find words');
      await until(field); field().value = word; press('On all pages');
      await until(() => main.innerText.includes(`${count} found`)); press('Save'); await until(() => made.some((b) => b instanceof File));
      return made.find((b) => b instanceof File);
    } finally { URL.createObjectURL = create; HTMLAnchorElement.prototype.click = click; location.hash = '#/'; }
  }
  window.T = { checks, hidden, blackout, texture, open, call, sample, flat, filesOf, pdfText, L, wait, give, picture, ids: [...tools.values()].map((t) => ({ id: t.id, cat: t.cat })) };
  return window.T.ids;
})();
