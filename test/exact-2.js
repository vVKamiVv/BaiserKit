// More answers that must be exactly right, as in exact.js. A second file, so that both can run at the same time.
(async () => {
  const { call, sample, filesOf, L } = T, out = [], { add, is, words, says, refuses } = T.checks(out);
  const put = (path, body) => Object.assign(L.file(body, path.split('/').pop()), { path });

  /* ---------- two versions side by side ---------- */
  const at = (path, x) => put(path, x), cell = (r, Result) => r.list.find((x) => x.$ === 'rows')?.list.filter((x) => x.Result === Result).map((x) => x.File + (x['Was called'] && ` < ${x['Was called']}`)).join();
  const old = [at('v1/a.txt', 'one'), at('v1/b/c.bin', 'same'), at('v1/gone.txt', 'gone'), at('v1/img/x.png', 'moved picture')], fresh = [at('v2/a.txt', 'two'), at('v2/b/c.bin', 'same'), at('v2/new.txt', 'fresh'), at('v2/art/y.png', 'moved picture')];
  const r = await call('folder-compare', { a: old, b: fresh, all: true });
  await is('Folder compare', ['Changed', 'New', 'Gone', 'Moved', 'Same'].map((k) => cell(r, k)).join(' | '), 'a.txt | new.txt | gone.txt | art/y.png < img/x.png | b/c.bin');
  await says('Two folders that agree', 'folder-compare', { a: old, b: old.map((f) => at(f.path.replace('v1', 'copy'), f)) }, '✓ Both folders hold the same 4 files');

  const check = async (a, b, o = {}) => { const x = await call('translation-check', { a, b, ja: 'all', max: 0, ...o }), l = x.list.find((y) => y.$ === 'rows')?.list ?? []; return l.map((y) => `${y.Place}: ${y.Problem}`).join('; ') || x.list[0].value; };
  const ja = '{name}さん、こんにちは。\n待って！\\c[1]赤い\n%d円です。\n\n終わり', T1 = (s) => check(put('ja.txt', ja), put('en.txt', s));
  await is('A good translation', T1('Hello, {name}.\nWait! \\c[1]red\nThat is %d yen.\n\nThe end').then((s) => s.slice(0, 40)), '✓ All 5 texts are there, with the same t');
  await is('A bad translation', T1('Hello.\nWait! \\c[1]赤い\nThat is %s yen.\n\n'), 'line 1: lost {name}; line 2: Japanese left: 赤い; line 3: lost %d, added %s; line 5: missing');
  await is('A line that is missing in the middle', T1('Hello, {name}.\nThat is %d yen.\n\nThe end'), 'line 2: missing');
  await is('Percent signs are no tags', check(put('a.txt', '50% of it\n100%'), put('b.txt', '50 % von allem\n100 %'), { ja: '' }).then((s) => s.slice(0, 5)), '✓ All');
  await is('Translation by key', check(put('ja.json', '{"menu":{"ok":"はい","no":"いいえ"},"n":3}'), put('en.json', '{"menu":{"ok":"Yes","quit":"Quit"}}')), 'menu.no: missing; menu.quit: not in the original');
  await is('Translation in one table', check(put('t.csv', 'id,ja,en\n1,"はい、<b>そう</b>","Yes, so"\n2,いいえ,No\n3,何,何'), null, { ca: 'ja', cb: 'en' }), 'row 2: lost <b> </b>; row 4: not translated');
  await is('Translation as PO', check(put('x.po', 'msgid ""\nmsgstr "Language: de\\n"\n\nmsgid "%d file"\nmsgid_plural "%d files"\nmsgstr[0] "%d Datei"\nmsgstr[1] "Dateien"\n\nmsgid "Long "\n"line"\nmsgstr ""\n'), null, { ja: '' }), 'line 4: lost %d; line 9: empty');
  await is('Rows that are too long', check(put('a.txt', 'あ'), put('b.txt', '<b>four</b>\\nseven77'), { max: 6, re: '<[^>]+>' }), 'line 1: added <b> </b>; line 1: 7 letters in row 2, 1 too many');

  // 100 frames of 10 ms, one of 50 ms, then 99 more: 200 frames in 2.04 s.
  const ms = [...Array(100).fill(10), 50, ...Array(99).fill(10)], log = (head, list, tail = '') => put('run.csv', `${head}\n${list.map((x) => `${x}${tail}`).join('\n')}`), want = ['"Average FPS":"98"', '"1% low FPS":"33.3"', '"Longest frame":"50 ms"', '"Stutters":"1"', '"At":"1.00 s","Frame":101,"Took":"50 ms","Usual at that point":"10 ms"'];
  await says('Frame times in ms', 'frame-time-report', { a: log('Application,MsBetweenPresents', ms.map((x) => `game.exe,${x}`)), col: 'Find it' }, ...want);
  await says('Frame times in seconds', 'frame-time-report', { a: put('t.log', ms.map((x) => x / 1000).join('\n')), col: 'Find it' }, ...want);
  await says('Frame times as time since the start', 'frame-time-report', { a: log('Frame, Time (ms)', [0, ...ms].map(((n) => (x, i) => `${i}, ${n += x}`)(0))), col: 'Find it' }, ...want);
  await says('Frame times below lines about the PC', 'frame-time-report', { a: put('mango.csv', `os,cpu,gpu\nWindows,X,Y\nfps,frametime,cpu_load\n${ms.map((x) => `${1000 / x},${x},40`).join('\n')}`), col: 'Find it' }, ...want);
  await says('Two runs', 'frame-time-report', { a: log('FrameTime', ms), b: log('FrameTime', ms.map((x) => x / 2)), col: 'Find it' }, '"First run":"98","Second run":"196.1","Difference":"+100%, better"');
  await refuses('A log without frame times', () => call('frame-time-report', { a: put('x.txt', 'hello\nworld'), col: 'Find it' }));

  const S = await import('/subtitles.js'), srt = '1\r\n00:00:01,000 --> 00:00:02,500\r\n<i>Hello</i>\r\nthere & you\r\n\r\n2\r\n00:01:00,000 --> 00:01:02,000\r\n{\\an8}Top\r\n', subs = S.readSubs(srt), flatSubs = (s) => S.cuesOf(S.readSubs(s)).map((c) => `${c.from}-${c.to}@${c.at} ${c.text}`).join('|'), same = '1-2.5@2 <i>Hello</i>\nthere & you|60-62@8 Top';
  await is('Reads SRT', flatSubs(srt), same);
  for (const k of ['vtt', 'ass']) { const t = S.writeSubs(subs, k).text; await is(`SRT to ${k} and back`, flatSubs(S.writeSubs(S.readSubs(t), 'srt').text), same); }
  await is('WebVTT text', S.writeSubs(subs, 'vtt').text, 'WEBVTT\n\n00:00:01.000 --> 00:00:02.500\n<i>Hello</i>\nthere &amp; you\n\n00:01:00.000 --> 00:01:02.000 line:5%\nTop\n');
  const assText = '[Script Info]\nTitle: x\n\n[V4+ Styles]\nFormat: Name, Fontname, Alignment\nStyle: Sign,Arial,8\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.00,Sign,,0,0,0,,{\\pos(1,2)\\c&H0000FF&}Red, {\\b1}bold{\\b0}\\Nrow{note}\nComment: 0,0:00:03.00,0:00:04.00,Sign,,0,0,0,,no\nDialogue: 0,0:00:05.00,0:00:06.00,Sign,,0,0,0,,{\\p1}m 0 0 l 1 1{\\p0}';
  await is('Reads ASS', flatSubs(assText), '1-2@8 <font color="#ff0000">Red, <b>bold</b>\nrow</font>');
  await is('Moves ASS and keeps the rest', S.writeSubs(S.readSubs(assText), 'ass', (t) => t + 1.5).text, assText.replace('0:00:01.00,0:00:02.00', '0:00:02.50,0:00:03.50').replace('0:00:03.00,0:00:04.00', '0:00:04.50,0:00:05.50').replace('0:00:05.00,0:00:06.00', '0:00:06.50,0:00:07.50'));
  const early = S.writeSubs(subs, 'srt', (t) => t - 2);
  await is('Subtitles moved before the start', `${early.gone} ${early.count} ${early.text}`, '0 2 1\n00:00:00,000 --> 00:00:00,500\n<i>Hello</i>\nthere & you\n\n2\n00:00:58,000 --> 00:01:00,000\n{\\an8}Top\n');
  await is('Subtitles that end before the start', S.writeSubs(subs, 'srt', (t) => t - 10).gone, 1);
  await is('Subtitles fitted to two times', call('subtitle-converter', { f: [put('a.srt', srt)], to: 'same', how: 'fit', a: '0:02', z: '2:00' }).then((r) => filesOf(r)[0].text()).then(flatSubs), '2-5@2 <i>Hello</i>\nthere & you|120-124@8 Top');
  await refuses('Subtitles in a file without any', () => call('subtitle-converter', { f: [put('a.srt', 'hello')], to: 'srt' }));
  // White letters are in the lower part of the picture while the subtitle runs, and only then.
  const film = await sample('webm'), burnt = filesOf(await call('subtitle-burn', { f: film, s: put('b.srt', '1\n00:00:00,500 --> 00:00:01,200\nWWWWWWWW\n') }))[0], see = await L.videoEl(burnt), white = async (t) => { const c = await L.frameAt(see, t), d = L.g2d(c).getImageData(0, c.height * 0.85, c.width, c.height * 0.15).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) n++; return n; };
  const seen = [await white(0.2), await white(0.9), await white(1.6)]; add('Subtitles burnt into a video', seen[1] > 300 && seen[0] < seen[1] / 5 && seen[2] < seen[1] / 5 && Math.abs(see.duration - 2) < 0.15, `${seen} ${see.duration}`);
  await is('Rounding never makes 60 seconds', S.writeSubs(S.readSubs('1\n00:00:59,999 --> 00:01:59,999\nx'), 'ass').text.match(/Dialogue: 0,([\d:.,]+?),D/)[1], '0:01:00.00,0:02:00.00');

  /* ---------- loops ---------- */
  {
    const tune = await sample('tune'), find = async (f, o = {}) => filesOf(await call('loop-finder', { f, how: 'auto', min: 4, ...o }))[0], smpl = async (f) => { const b = await L.bytesOf(f), d = new DataView(b.buffer), o = b.length - 68; return `${L.deutf8(b.subarray(o, o + 4))} ${d.getUint32(4, true) === b.length - 8} ${d.getUint32(o + 52, true)} ${d.getUint32(o + 56, true)}`; };
    const looped = await find(tune); await is('Loop points of a WAV', smpl(looped), 'smpl true 96000 287999');
    await is('The sound of the WAV stays the same', Promise.all([tune, looped].map(L.bytesOf)).then(([a, b]) => a.length + 68 === b.length && a.every((x, i) => (i > 3 && i < 8) || x === b[i])), true);
    await is('Loop points twice in a WAV', find(looped, { how: 'own', a: '0:01', z: '' }).then(smpl), 'smpl true 32000 415999');
    const M = await import('mediabunny'), tags = async (f) => { const t = (await new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(f) }).getMetadataTags()).raw ?? {}; return Object.entries(t).filter(([k]) => /^loop/i.test(k)).map((x) => x.join('=')).sort().join(); };
    const opus = filesOf(await call('audio-converter', { f: [tune], as: 'opus', kb: '192' }))[0], tagged = await find(L.file(opus, 'tune.opus')), points = Object.fromEntries((await tags(tagged)).split(',').map((x) => x.split('=')));
    add('Loop points of an Opus file', Math.abs(points.LOOPLENGTH - 288000) < 2 && points.LOOPSTART > 143000 && points.LOOPSTART < 192000, points);
    await is('The sound of the Opus file stays the same', Promise.all([opus, tagged].map(L.decodeAudio)).then(([a, b]) => a.length === b.length && a.getChannelData(0).every((x, i) => x === b.getChannelData(0)[i])), true);
    const flac = new M.Output({ format: new M.FlacOutputFormat(), target: new M.BufferTarget() }), src = new M.AudioBufferSource({ codec: 'flac' });
    if (await M.canEncodeAudio('flac')) { flac.addAudioTrack(src); await flac.start(); await src.add(await L.decodeAudio(tune)); await flac.finalize(); const f = L.file(flac.target.buffer, 'tune.flac', 'audio/flac'), g = await find(f); await is('Loop points of a FLAC file', tags(g), 'LOOPLENGTH=192000,LOOPSTART=96000'); await is('The sound of the FLAC file stays the same', Promise.all([f, g].map(L.decodeAudio)).then(([a, b]) => a.length === b.length && a.getChannelData(0).every((x, i) => x === b.getChannelData(0)[i])), true); }
    await is('Loop points are replaced, not added', find(tagged, { how: 'own', a: '100', z: '5000' }).then(tags), 'LOOPLENGTH=4900,LOOPSTART=100');
    await says('Music that never comes back', 'loop-finder', { f: await sample('wav'), how: 'auto', min: 10 }, 'Nothing that is at least 10 seconds long comes back');
    await refuses('A loop that ends before it starts', () => call('loop-finder', { f: tune, how: 'own', a: '0:05', z: '0:02' }));
  }

  /* ---------- textures ---------- */
  {
    const X = await import('/textures.js'), { crc32 } = await import('/hash.js'), shot = async (v) => { const f = filesOf(await call('texture-viewer', { kind: 'r8g8b8a8', layout: 'row', w: 256, h: 0, at: '0', pal: '', palKind: 'r8g8b8a8', alpha: 'keep', flip: false, ...v }))[0], c = await L.loadImage(f), d = L.g2d(c).getImageData(0, 0, c.width, c.height).data; return { f, w: c.width, h: c.height, at: (x, y) => [...d.subarray((y * c.width + x) * 4, (y * c.width + x) * 4 + 4)].join() }; };
    const bin = (n, fn) => L.file(Uint8Array.from({ length: n }, (_, i) => fn(i)), 'data.bin'), line = (s, y, n) => Array.from({ length: n }, (_, x) => s.at(x, y)).join(' ');
    const wall = await shot({ files: [await sample('dds')] }); await is('BC1 colors', line(wall, 5, 4), '255,0,0,255 0,0,255,255 170,0,85,255 85,0,170,255'); add('What a DDS file is', wall.f.info === '8 × 8 · BC1 (DXT1)' && wall.f.name === 'wall.png', wall.f.info);
    await is('BC7 in all its kinds', crc32(X.readDds(await L.bytesOf(T.texture(98, 32, 4, Uint8Array.from('4fcc402210fae920677a0dcc8aacd07f7e640c97decbfb99d3eb50b6b02958078cf1497cdf7bde255437c866d33c9fed388a398c371507127643f18a94dd382150d022c14ca7c5f2b1f3bcfa5cc3339fa0244bde5655765e3b394f25db74ea82c08a98716313b0a9132f9afe77a37a46805910db28e051237eec05597ef6bcc9'.match(/../g), (x) => parseInt(x, 16))))).pictures[0].data), '45d1465c');
    await is('The sides of a cube', call('texture-viewer', { files: [T.texture('ATI1', 4, 4, new Uint8Array(48), 0xfe00)], alpha: 'keep' }).then((x) => filesOf(x).map((f) => f.name).join()), 'wall-right.png,wall-left.png,wall-top.png,wall-bottom.png,wall-front.png,wall-back.png');
    await refuses('A DDS file that is cut off', () => call('texture-viewer', { files: [T.texture('DXT5', 64, 64, new Uint8Array(100))], alpha: 'keep' }));
    await says('One bad texture among good ones', 'texture-viewer', { files: [await sample('dds'), T.texture('ZZZZ', 4, 4, new Uint8Array(8))], alpha: 'keep' }, '1 of 2 files could not be opened', 'ZZZZ');
    // 3 x 2 pixels, packed, from the bottom row up: two the same and one, then three single ones.
    const tga = L.file(Uint8Array.of(0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 2, 0, 24, 0, 0x81, 1, 2, 3, 0, 4, 5, 6, 2, 7, 8, 9, 10, 11, 12, 13, 14, 15), 'x.tga'); await is('Packed TGA', shot({ files: [tga] }).then((s) => `${line(s, 0, 3)} / ${line(s, 1, 3)}`), '9,8,7,255 12,11,10,255 15,14,13,255 / 3,2,1,255 3,2,1,255 6,5,4,255');
    // Pixel 21, 11 of a swizzled picture of 32 x 16 bytes: in the second row of blocks, the second block, its fourth row.
    await is('PSP order', shot({ files: [bin(520, (i) => (i === 8 + 256 + 128 + 3 * 16 + 5 ? 200 : 0))], kind: 'l8', layout: 'psp', w: 32, at: '0x8' }).then((s) => `${s.w} ${s.h} ${s.at(21, 11)} ${s.at(20, 11)}`), '32 16 200,200,200,255 0,0,0,255');
    await is('PSP palette of 16 colors', shot({ files: [bin(64 + 128, (i) => (i < 64 ? i : i === 64 + 16 ? 0x52 : 0))], kind: 'p4', layout: 'psp', w: 32, h: 8, at: '64', pal: '0', alpha: 'solid' }).then((s) => `${s.at(0, 1)} ${s.at(1, 1)}`), '8,9,10,255 20,21,22,255');
    // Pixel 3, 5 of the second tile is number 64 + 39 in the order of Zs.
    await is('3DS tiles', shot({ files: [bin(256, (i) => ({ 206: 0xe0, 207: 0xff })[i] ?? 0)], kind: 'b5g6r5', layout: '3ds', w: 16 }).then((s) => `${s.w} ${s.h} ${s.at(11, 5)} ${s.at(10, 5)}`), '16 8 255,255,0,255 0,0,0,255');
    // The spec's order of bytes and pixels in the row layout, and the same block as the fourth part of the second tile.
    const block = [0x84, 0x42, 0x21, 0x25, 0x80, 0x01, 0x00, 0x03], etc = X.raw(Uint8Array.from(block), { w: 4, h: 4, kind: 'etc1', layout: 'row' }).data, tiles = X.raw(Uint8Array.from({ length: 64 }, (_, i) => (i > 55 ? block[63 - i] : 0)), { w: 16, h: 8, kind: 'etc1', layout: '3ds' }).data;
    await is('ETC1 colors', [0, 1, 4, 12].map((i) => [...etc.subarray(i * 4, i * 4 + 3)].join()).join(' '), '119,51,17 141,73,39 153,85,51 73,39,22'); await is('ETC1 in 3DS tiles', L.range(16, (i) => etc[i * 4] === tiles[((4 + (i >> 2)) * 16 + 12 + (i & 3)) * 4]).every(Boolean), true);
    await is('Upside down, and only what is see-through', shot({ files: [bin(8, (i) => i * 10)], w: 1, alpha: 'only', flip: true }).then((s) => `${s.at(0, 0)} ${s.at(0, 1)}`), '70,70,70,255 30,30,30,255');
    await refuses('Too few pixels', () => shot({ files: [bin(100, () => 0)], w: 64, h: 64 })); await refuses('A place that is no number', () => shot({ files: [bin(100, () => 0)], w: 4, at: 'x' }));
  }

  /* ---------- archives ---------- */
  {
    const { contents, take } = await import('/archive.js'), { crc32 } = await import('/hash.js'), inside = async (f, pw = '', names) => { const l = await contents(f, pw), files = l.items.filter((e) => !e.dir), t = await take(f, pw, files, names); return `${l.type}: ${(await Promise.all(t.map(async (x) => `${x.path}=${await x.text()}`))).sort().join()}`; };
    const tgz = await sample('tgz'); await is('TAR in GZIP', inside(tgz), 'gzip, tar: docs/one.txt=one,two ü.txt=two'); await is('One file of an archive', inside(tgz, '', ['two ü.txt']), 'gzip, tar: two ü.txt=two');
    // A RAR 5 with one file, by hand: each part is a checksum, its length and its numbers.
    const part = (...n) => { const b = Uint8Array.of(n.length, ...n), c = parseInt(crc32(b), 16); return [c & 255, (c >> 8) & 255, (c >> 16) & 255, c >>> 24, ...b]; }, body = [...L.utf8('from rar')], c = parseInt(crc32(Uint8Array.from(body)), 16), name = [...L.utf8('ab/ß.txt')];
    const rar = L.file(Uint8Array.from([0x52, 0x61, 0x72, 0x21, 0x1a, 7, 1, 0, ...part(1, 0, 0), ...part(2, 2, body.length, 4, body.length, 0x20, c & 255, (c >> 8) & 255, (c >> 16) & 255, c >>> 24, 0, 0, name.length, ...name), ...body, ...part(5, 0, 0)]), 'x.rar'); await is('RAR', inside(rar), 'Rar5: ab/ß.txt=from rar');
    const z7 = L.file(Uint8Array.from(atob('N3q8ryccAAQ+mGD7wAAAAAAAAAA+AAAAAAAAANtvqYG56y/uRTJvScY6coFs/GwLpKDVyFXjO5pmJTvuJ2vn0LBTzoFvzyJMlhCTT4imwHEx/v/RpQ+WnlnmvVFs3jlL1RftByciw+ste/OUGNGnaUCS/7QKuMvkiguyEZnzbBe9LM5j5VexXhnC1QlyLLFJ/t+WLxXkCILTipT/fwZhoPPCkr913CsLuYssdwRs1G/CD24+X/ARrZEcqqihl6Dg5G9YCVbBCURPk6ak1Y8u6FZ/pgrhwujSGrqqgF52qgUXBiABCYCgAAcLAQACJAbxBwESUw+zPl/rDT5HFrqyF0QTPPa4IwMBAQVdABAAAAEADICfgNoKAUO5toYAAA=='), (x) => x.charCodeAt(0)), 'x.7z'); await is('7z with a password', inside(z7, 'secret'), '7z: b.txt=zwei,ordner/メモ.txt=geheim');
    await refuses('7z with a wrong password', () => contents(z7, 'Secret')); await refuses('A file that is no archive', async () => contents(await sample('png'), ''));
    await says('The list of an archive', 'archive-browser', { f: tgz, pw: '', mode: 'look' }, '"Files":"2"', '"File":"docs/one.txt","Size":"3 B"');
  }

  /* ---------- 3D models ---------- */
  {
    const { modelViewer } = await import('/studios/model.js'), see = async (files, want) => { const root = L.h('div'); document.body.append(root); const stop = modelViewer(root, { files }); try { for (let i = 0; i < 100 && !want.test(root.textContent); i++) await T.wait(50); return root.querySelector('.error')?.textContent || root.querySelector('.studio:not([hidden]) > .muted')?.innerText; } finally { stop(); root.remove(); } }, DONE = /triangle|needs|could not/;
    const corners = [[0, 0, 0], [4, 0, 0], [4, 2, 0], [0, 2, 0], [0, 0, 1], [4, 0, 1], [4, 2, 1], [0, 2, 1]], sides = ['1 4 3 2', '5 6 7 8', '1 2 6 5', '2 3 7 6', '3 4 8 7', '4 1 5 8'];
    const obj = put('box/Box.obj', `mtllib box.mtl\nusemtl wall\n${corners.map((c) => `v ${c.join(' ')}`).join('\n')}\n${sides.map((s) => `f ${s}`).join('\n')}\n`), mtl = put('box/box.mtl', 'newmtl wall\nKd 1 1 1\nmap_Kd C:\\work\\Tex\\Wall.TGA\nmap_Bump lost.png\n'), tga = put('box/tex/wall.tga', Uint8Array.of(0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 24, 0, 1, 2, 3));
    await is('An OBJ with its material and a TGA picture', see([mtl, obj, tga], DONE), 'Box.obj · 12 triangles · 36 points · 1 part · 1 material · 4 × 2 × 1 units\nNot found: lost.png. Drop the whole folder to see the model with them.');
    const tri = new Uint8Array(84 + 50), d = new DataView(tri.buffer); d.setUint32(80, 1, true); [0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 5, 0].forEach((x, i) => d.setFloat32(84 + i * 4, x, true)); await is('An STL stands upright', see([L.file(tri, 'one.stl')], DONE), 'one.stl · 1 triangle · 3 points · 1 part · 1 material · 3 × 0 × 5 units');
    const gltf = (uri) => put('g/x.gltf', JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, scale: [2, 1, 1] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [3, 5, 0] }], bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ byteLength: 36, uri }] })), bin = put('g/my data.bin', tri.slice(96, 132));
    await is('A glTF with KTX2 pictures', see([put('k/k.gltf', JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['KHR_texture_basisu'], extensionsRequired: ['KHR_texture_basisu'], scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ extensions: { KHR_texture_basisu: { source: 0 } } }], images: [{ uri: 'a.ktx2' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [3, 5, 0] }], bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ byteLength: 36, uri: 'my%20data.bin' }] })), bin], DONE), 'k.gltf · 1 triangle · 3 points · 1 part · 1 material · 3 × 5 × 0 units\nThe pictures on this model are KTX2 files, which this viewer does not read. So it is shown without them.');
    await is('A glTF with its data in a second file', see([gltf('my%20data.bin'), bin], DONE), 'x.gltf · 1 triangle · 3 points · 1 part · 1 material · 6 × 5 × 0 units'); await is('A glTF without its data', see([gltf('https://example.com/far.bin')], DONE), '"x.gltf" needs https://example.com/far.bin. Drop the whole folder, or the files together.');
  }

  /* ---------- found in the first review ---------- */
  const C = await import('/calc.js'), U = await import('/tools/utilities.js'), D = await import('/tools/developer.js'), sum = (s, o) => { try { return C.evaluate(s, {}, o); } catch (e) { return e instanceof L.UserError ? 'refused' : e.stack; } };
  for (const [s, want, o] of [['√9', 3], ['2√(16)!', 48], ['√9^2', 9], ['tan(90)', Infinity, { degrees: true }], ['sin(1800)', 0, { degrees: true }], ['sin()', 'refused'], ['gcd()', 'refused'], ['constructor', 'refused'], ['toString(1)', 'refused']]) await is(`Calculates ${s}`, sum(s, o), want);
  for (const [s, want] of [['1:30:00', 5400], ['2 hours and 15 min', 8100], ['1h30m', 5400], ['1d', 86400]]) await is(`Duration ${s}`, U.duration(s), want);
  for (const s of ['2 months', '500 ms']) await refuses(`Duration ${s}`, async () => U.duration(s));
  await says('Hours to bill', 'invoice-hours', { list: 'Build 1:30:00\nWork 1.1\nPhase 2 setup 3h', rate: 100, up: '360', tax: 0 }, '"Task":"Build","Hours":"1.5"', '"Task":"Work","Hours":"1.1"', '"Task":"Phase 2 setup","Hours":"3"', '"Hours":"5.6"');
  for (const s of ['Bug #42', 'Call 1:5']) await refuses(`Hours to bill: ${s}`, () => call('invoice-hours', { list: s, rate: 1, up: '0', tax: 0 }));
  await says('A duration that rounds up', 'duration-calculator', { list: '3599.6s', rate: NaN }, '"As h:mm:ss":"1:00:00"');
  await is('ISO week at noon', U.isoWeek(new Date('2027-01-07T12:00:00Z')).join(), '2027,1'); await is('The last ISO week', U.isoWeek(new Date('2027-12-31T23:59:59Z')).join(), '2027,52'); await is('A year with 53 weeks', U.isoWeek(new Date('2026-12-31T00:00:00Z')).join(), '2026,53');
  await says('Dates the wrong way round', 'date-difference', { a: '2025-01-10', b: '2025-01-01', inc: true }, '"Days":"10"', '"In full":"10 days"');
  await is('Dice with spaces', U.dice('2 d 6 + 1', () => 3).total, 7); for (const s of ['1d20 5', '2d6 1d8', '2d61d8']) await refuses(`Dice ${s}`, async () => U.dice(s));
  await says('A cheque below zero', 'amount-in-words', { n: '-50.25', c: 'USD' }, '"Cheque style":"Minus fifty and 25/100 dollars"');
  await refuses('A ratio below zero', () => call('ratio-calculator', { a: '-1', b: '1', n: NaN })); await says('A negative root of 0', 'exponent-calculator', { a: 0, b: -2 }, '"Root: 0^(1/-2)":"Infinity"');
  await says('A time that clocks skip', 'timezone-converter', { t: '2025-03-09T02:30:00', from: 'America/New_York', to: 'UTC' }, 'Clocks skip this time');
  await is('Every second week day', T.wait(0).then(async () => JSON.stringify(await call('cron-helper', { e: '0 9 * * 1/2' })).includes('Sunday')), false);

  await refuses('One letter longer than a post', () => call('thread-splitter', { t: `a${'\u0301'.repeat(280)} b`, site: '280x', max: 1000, num: 'end' }));
  await says('Headings with odd names', 'markdown-toc', { text: '# API\n\n## Constructor\n\n## Constructor', from: 1, to: 3 }, '(#constructor)', '(#constructor-1)');
  await is('Cleans HTML without its scripts', call('text-cleaner', { text: '<style>b{}</style><script>x()</script><p>Hello</p>\nyes\nyes', html: true, dedupe: true }).then(words), 'Hello\nyes');
  const min = async (s, o = {}) => (await call('html-minifier', { text: s, ...o })).list[0].value, xml = async (s, o = {}) => (await call('xml-formatter', { text: s, tab: 2, ...o })).list?.[0].value ?? words(await call('xml-formatter', { text: s, tab: 2, ...o }));
  await is('Small HTML keeps scripts', min('<!DOCTYPE html>\n<p>\n <!-- x -->\n <b>a</b> b</p><script>\nconst s = "<style></style>"; // no\nconst a = 1;\n</script>'), '<!DOCTYPE html><p><b>a</b> b</p><script>\nconst s = "<style></style>"; // no\nconst a = 1;\n</script>');
  await is('Small HTML keeps values', min('<input  value="a   b"\n title="1\n2">'), '<input value="a   b" title="1\n2">');
  await is('XML keeps spaces between words', xml('<p>Hello <b>world</b> and <i>friends</i>.</p>', { min: true }).then((s) => s.includes('<p>Hello <b>world</b> and <i>friends</i>.</p>')), true);
  await is('XML keeps a lone space and line breaks in values', xml('<a b="x&#10;y"><sep> </sep><e>\n</e></a>', { min: true }).then((s) => s.includes('<a b="x&#10;y"><sep> </sep><e/></a>')), true);
  await is('Unicode codes there and back', call('unicode-converter', { mode: 'dec', text: '\\u005c\\u0061\\u0062|\\u{5c}u0041|\\a |C:\\bin' }).then((r) => r.value), '\\ab|\\u0041|\n|C:\\bin');
  const curl = (s) => { try { const r = D.parseCurl(s); return `${r.method} ${r.url} ${JSON.stringify(r.headers)} ${r.body}`; } catch (e) { return e instanceof L.UserError ? 'refused' : e.stack; } };
  await is('cURL -L has no value', curl('curl -L -H \'A: b\' https://x.test/'), 'GET https://x.test/ {"A":"b"} '); await is('cURL -G alone', curl('curl -G https://x.test/'), 'GET https://x.test/ {} ');
  await is('cURL lines', curl('curl https://x.test/ \\\n  -d \'a\\\nb\' ^\r\n  -d "c\\\nd"'), 'POST https://x.test/ {"Content-Type":"application/x-www-form-urlencoded"} a\\\nb&cd'); await is('cURL with a command as its method', curl('curl -X "GET;CALC" https://x.test/'), 'refused');
  await says('Names that every object has', 'query-string-parser', { text: '?toString=1&constructor=2&__proto__=3' }, JSON.stringify(JSON.parse('{"toString":"1","constructor":"2","__proto__":"3"}'), null, 2));
  for (const [id, v] of [['jwt-decoder', { text: 'bnVsbA.bnVsbA.', key: '' }], ['jwt-generator', { body: '{}', key: '', alg: 'HS256', exp: 0 }], ['subnet-calculator', { c: '192.168.1.1/' }], ['subnet-calculator', { c: '10.0.0.0/8/9' }], ['ipv6-calculator', { c: '2001:db8::/' }], ['number-base-converter', { n: '-', from: 10, to: 36 }]]) await refuses(`${id} ${Object.values(v)[0]}`, () => call(id, v));
  await says('A token that ended in 1970', 'jwt-decoder', { text: 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjB9.x', key: '' }, 'expired'); await says('A token without an algorithm', 'jwt-inspect', { text: 'e30.e30.', key: '' }, 'It is not signed');
  await says('A negative hex number', 'number-base-converter', { n: '-0xff', from: 16, to: 36 }, '"Decimal":"-255"');

  /* ---------- the "Example" badge ---------- */
  {
    const { mountForm } = await import('/form.js'), F = await import('/registry.js'), badge = async (how) => { const root = L.h('div'); document.body.append(root); mountForm({ id: 'x', fields: { how: F.pick('How', [['a', 'A'], ['b', 'B']], how), t: F.text('Text', 'words', { when: (v) => v.how === 'b' }) }, run: () => 'done' }, root); await T.wait(400); try { return !root.querySelector('.tag').hidden; } finally { root.remove(); } };
    await is('A hidden field is no example', badge('a'), false); await is('A field that shows is one', badge('b'), true); await is('No empty paragraph', F.parts('a', '', undefined).list.length, 1);
  }

  return out;
})();
