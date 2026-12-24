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
    await is('A hidden field is no example', badge('a'), false); await is('A field that shows is one', badge('b'), true); const tick = L.h('div'); mountForm({ id: 'y', fields: { c: F.check('Tick', false, { hint: 'what it does' }) }, run: () => '' }, tick); await is('A tick box shows its hint', tick.textContent.includes('what it does'), true); await is('No empty paragraph', F.parts('a', '', undefined).list.length, 1);
  }

  /* ---------- tables, frames, registers and logs ---------- */
  const { flat } = T, sheet = '# my table\nk1\tHello, world\nk2\tShe said, "no, thanks", and left\n';
  await is('Tabs between texts with commas', call('csv-to-json', { csv: sheet }).then((r) => JSON.parse(flat(r).find((x) => typeof x === 'string') ?? r.value)[1]['Column 2']), 'She said, "no, thanks", and left');
  await is('Commas with a tab in a text', import('/csv.js').then((C) => C.parse('a,b\n1,x\ty\n2,z\n')).then((r) => r.cols.join('|')), 'a|b');
  for (const [name, t] of [['in quotes', 'id,note\n1,"hello\tworld"\n2,"foo\tbar"\n'], ['in quotes, without names', '1,"hello\tworld"\n2,"foo\tbar"\n'], ['on every line', 'id,note\n1,a\tb\n2,c\td\n3,e\tf\n']]) await is(`Commas with tabs ${name}`, import('/csv.js').then((C) => C.parse(t, { all: true })).then((r) => r.cols.length), 2);
  await is('A first line with a million commas, in time', import('/csv.js').then((C) => { const t = performance.now(); return C.parse(`${','.repeat(1e6)}x\ty\n`, { all: true }).then((r) => [r.cols.length, performance.now() - t < 3000].join()); }), '2,true');
  await is('A cell of 9 MB', import('/csv.js').then((C) => C.parse(`id,pic\n1,"${'A'.repeat(9e6)}"\n`)).then((r) => r.rows[0][1].length), 9e6);
  for (const c of ';|') await is(`Tabs inside a table with ${c}`, import('/csv.js').then((C) => C.parse(['id;text;note', '1;Hello\tWorld;x', '2;Foo\tBar;y', '3;A\tB;z'].join('\n').replaceAll(';', c))).then((r) => r.cols.join('/')), 'id/text/note');
  await is('Tabs with commas in quotes', import('/csv.js').then((C) => C.parse('a\tb\n"x, y, z"\t"u, v"\n"x, y, z"\t"u, v"\n')).then((r) => r.cols.join('|')), 'a|b');
  const lines = [put('a.tsv', 'k1\tあ, い\nk2\tう\n'), put('b.tsv', 'k1\tA, b\nk2\tC\n')];
  await says('A table without column names', 'translation-check', { a: lines[0], b: lines[1], head: false, ca: 'Column 2', cb: 'Column 2', ja: 'all', max: 0 }, '✓ All 2 texts');
  await says('A table with column names', 'translation-check', { a: lines[0], b: lines[1], head: true, ca: 'あ, い', cb: 'A, b', ja: 'all', max: 0 }, '✓ All 1 texts');

  // A PNG made byte by byte: a canvas would lose the colours of see-through pixels.
  const { zlibSync } = await import('fflate'), { crc32 } = await import('/hash.js'), u32 = (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255], bytes = (...l) => new Uint8Array(l.flatMap((x) => [...(typeof x === 'string' ? L.utf8(x) : x)]));
  const chunk = (t, d) => { const b = bytes(t, d); return bytes(u32(d.length), b, u32(parseInt(crc32(b), 16))); };
  const png = (name, f) => { const raw = []; for (let y = 0; y < 6; y++) { raw.push(0); for (let x = 0; x < 9; x++) raw.push(...f(x, y)); } return put(name, new Blob([bytes([137, 80, 78, 71, 13, 10, 26, 10], chunk('IHDR', [...u32(9), ...u32(6), 8, 6, 0, 0, 0]), chunk('IDAT', zlibSync(new Uint8Array(raw))), chunk('IEND', []))])); };
  const hue = (x, y) => [x * 25, y * 40, x * y * 5], full = png('run/f1.png', (x, y) => [...hue(x, y), 255]), clear = png('run/f1.png', (x, y) => [...hue(x, y), (x * 13 + y * 7) % 90]), wrong = png('run/f1.png', (x, y) => [...(x === 7 && y === 2 ? [0, 0, 0] : hue(x, y)), 1]);
  await says('Only the transparency differs', 'frame-compare', { a: [png('a.png', () => [0, 0, 0, 255])], b: [png('a.png', () => [0, 0, 0, 90])] }, '✗ The pictures differ, but only in their transparency.');
  await says('Transparency that doesn\'t count', 'frame-compare', { a: [full], b: [clear], flat: true, tol: 0 }, 'Exactly the same');
  await says('A colour under the transparency', 'frame-compare', { a: [full], b: [wrong], flat: true, tol: 0 }, '✗ The pictures differ.', '1 of 54', '"Biggest at":"7, 2"');
  const grey = (n, v) => png(`run/f${n}.png`, (x, y) => [100, 100, x === 4 && y === 4 ? v : 100, 255]), three = [1, 2, 3].map((n) => grey(n, 100));
  await says('A run with a tiny difference', 'frame-compare', { a: three, b: [grey(1, 100), grey(2, 101), grey(3, 100)], tol: 0, reach: 0 }, '✗ 1 of 3 frames differ.', '"Average":"0.006"');
  const stripes = L.range(9, (i) => png(`run/s${i}.png`, (x) => ((x + i) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255])));
  await says('A scene that moves is no flicker', 'flicker-finder', { a: stripes, least: 10 }, 'the scene itself is probably moving');

  // Windows ends the oldest graphics context when there are too many: the next comparison has to make a new one.
  const many = L.range(20, () => { const g = new OffscreenCanvas(1, 1).getContext('webgl2'); g?.clear(g.COLOR_BUFFER_BIT); return g; }); await T.wait(200);
  for (const n of [1, 2]) await says(`A colour under the transparency, after many 3D views (${n})`, 'frame-compare', { a: [clear], b: [wrong], flat: true, tol: 0 }, '1 of 54'); many.forEach((g) => g?.getExtension('WEBGL_lose_context')?.loseContext());
  // A shows every picture for two frames and B is one frame early: the first two of A are from before a cut that B doesn't show.
  const scene = (n, name) => png(name, (x) => (n < 0 ? [255, 0, 0, 255] : [n * 20, (x * 20 + n * 9) % 256, 0, 255]));
  await says('A repeat from before the other run', 'frame-compare', { a: L.range(12, (i) => scene(Math.floor(i / 2) * 2 - 1, `run/f${i + 10}.png`)), b: L.range(12, (i) => scene(i, `run/f${i + 10}.png`)), tol: 0 }, 'B is 1 frame early', '"Without a partner":"1"', '"Left out":"1 ');
  // The same start, but still for eight frames, and B shows something there that A lacks: only one of those repeats may be left out.
  const still = (n, name, more) => (n < 8 ? png(name, (x) => (more && x === 4 ? [255, 0, 0, 255] : [0, (x * 20) % 256, 0, 255])) : scene(n, name));
  await says('A difference in a still start', 'frame-compare', { a: L.range(20, (i) => still(i - 1, `run/f${i + 10}.png`)), b: L.range(20, (i) => still(i, `run/f${i + 10}.png`, true)), tol: 0 }, '✗ 7 of 18 frames differ.', 'B is 1 frame early');

  // Each frame is within the limit of the one before, but not of the picture from before B starts.
  const fade = (n, name, more) => png(name, (x) => (more && x === 4 ? [255, 0, 0, 255] : Array(3).fill(n * 6).concat(255)));
  await says('A difference in a slow fade', 'frame-compare', { a: L.range(30, (i) => fade(i, `run/f${i + 10}.png`)), b: L.range(30, (i) => fade(i + 5, `run/f${i + 10}.png`, i < 5)), tol: 8 }, ' of 24 frames differ.', 'B is 5 frames early', '"Left out":"1 ');
  await says('Differences in every frame of a fade', 'frame-compare', { a: L.range(4, (i) => fade(i, `run/f${i + 10}.png`)), b: L.range(4, (i) => fade(i + 2, `run/f${i + 10}.png`, true)), tol: 8 }, 'frames differ.');

  await says('A 128-bit register', 'bit-fields', { x: '0x000102030405060708090a0b0c0d0e0f', f: 'low 7:0\nhigh 127:120\nmid 64 8' }, '"Field":"low","Bits":"7:0","Value":"15 (0xf)"', '"Field":"mid","Bits":"71:64","Value":"7"');
  await says('The zeros in front count', 'bit-fields', { x: '0x0000000000000001', f: 'last 0 1', top: true }, '"Value":"0"');
  await refuses('129 bits', () => call('bit-fields', { x: `0x1${'0'.repeat(32)}`, f: 'a 0' }));
  const said = (t) => call('project-check', { f: [put('p/a.txt', `${t}\n`)], skip: '', git: true, links: true, own: true, all: false, width: 0, words: '' }).then(words);
  await is('An address, and what only looks like one', Promise.all(['peter@mailbox.test', 'Two.@o200.@vd.Three']).then(async ([a, b]) => `${/No problems/.test(await said(a))} ${/No problems/.test(await said(b))}`), 'false true');
  const pair = { a: put('a.log', '[1.000] open C:\\Games\\My Game\\data\\a.bin\n[2.000] read /home/x/data/b.bin ok\n[3.000] rate 3/4\n'), b: put('b.log', '[1.000] open D:/other/data/a.bin\n[2.000] read data/b.bin ok\n[3.000] rate 3/4\n') };
  await says('Logs from two folders', 'log-compare', { ...pair, short: true }, '✓ Both logs have the same events in the same order');
  await says('Logs from two folders, paths count', 'log-compare', pair, '"Only in the first log":"2"');
  const shares = (n) => [`Loaded (${n}/3)`, `Stage [${n}/4] done`, `lives=${n}/10`, `a=x,b=${n}/2`, `${n}MB/20MB`, `${n}0%/100%`, `moved -${n}/9`, `C:\\data\\level ${n}/10`, `[2026/0${n}/02] ok`, `at 1${n}/25/2026;`], counts = (n) => put(`${n}.log`, shares(n).map((l, i) => `[${i}.000] ${l}`).join('\n'));
  await says('Shares in brackets and with units are no folders', 'log-compare', { a: counts(1), b: counts(2), short: true }, 'no event in common');
  await says('Folders in brackets, after = and with spaces', 'log-compare', { a: put('a.log', '[1.000] open (data/b.bin)\n[2.000] file=D:\\Old (x86)\\my game\\a.bin, 3/4\n[3.000] /home/u/2026/01/c.bin\n[4.000] open C:\\Game 2\\01.bin'), b: put('b.log', '[1.000] open (E:/x/b.bin)\n[2.000] file=C:\\New\\a.bin, 3/4\n[3.000] logs/c.bin\n[4.000] open D:\\Other\\01.bin'), short: true }, '✓ Both logs have the same events');
  await says('Fractions and dates are no folders', 'log-compare', { a: put('a.log', '[1.000] rate 3/4\n[2.000] on 2026/01/02, ok\n'), b: put('b.log', '[1.000] rate 1/4\n[2.000] on 2025/01/02, ok\n'), short: true }, '"Only in the first log":"2"');
  await is('A long line of folders, in time', (async () => { const t = performance.now(), f = put('a.log', `[1.000] ${'a b/'.repeat(5e4)} ${'c:\\x y '.repeat(3e4)} ${'1/'.repeat(2e5)}1 \n`); await call('log-compare', { a: f, b: f, short: true }); return performance.now() - t < 3000; })(), true);

  // What is new in the second file comes a hundred times: the patch holds it once.
  const noise = (n, s) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) | 0; b[i] = s >>> 24; } return b; }, one = noise(60000, 1), fresh1 = noise(700, 2);
  const newer = new Uint8Array(await new Blob(L.range(100, (i) => [one.subarray(i * 500, i * 500 + 450), fresh1]).flat()).arrayBuffer()), patch = filesOf(await call('patch-make', { a: put('one.bin', new Blob([one])), b: put('two.bin', new Blob([newer])) }))[0];
  await is('A patch holds a new piece once', patch.size < 3000 || patch.size, true);
  await is('And gives back the new file', call('patch-apply', { f: put('one.bin', new Blob([one])), p: patch }).then(async (r) => L.hex(await L.bytesOf(filesOf(r)[0])) === L.hex(newer)), true);

  // Two places more than 64 MB apart: no part of a patch can reach both, so a new part starts between them.
  const wide = noise(7e7, 3), ends = new Uint8Array([...wide.subarray(0, 2e5), ...wide.subarray(69e6, 692e5)]); ends[3e5] ^= 1;
  await is('A patch between far places', (async () => { const V = await import('/vcdiff.js'), ctx = { signal: new AbortController().signal, progress() {} }, f = L.file(wide, 'wide.bin'), p = await V.makePatch(f, L.file(ends, 'ends.bin'), ctx), r = await L.bytesOf(await V.applyPatch(f, p, ctx)); return p.size < 500 && r.length === ends.length && r.every((x, i) => x === ends[i]); })(), true);

  /* ---------- sounds of games ---------- */
  const { vag, riff } = await import('/game-sound.js'), block = (filter, shift, flag, ...n) => [filter * 16 + shift, flag, ...L.range(14, (i) => (n[i * 2] ?? 0) + (n[i * 2 + 1] ?? 0) * 16)];
  const vagFile = (blocks, { rate = 22050, version = 0x20, size = blocks.length * 16 } = {}) => put('tune.vag', new Blob([bytes('VAGp', u32(version), u32(0), u32(size), u32(rate), new Uint8Array(12), 'step', new Uint8Array(12), blocks.flat())]));
  const tune = vagFile([block(0, 0, 0, 7, 8, 1), block(1, 0, 6, 15), block(2, 4, 3, 1), block(0, 0, 7)]), ints = (s, from, n) => [...s.getChannelData(0).subarray(from, from + n)].map((x) => x * 32768).join();
  await is('VAG sound', vag(tune).then((v) => [v.sound.length, v.sound.sampleRate, v.name, ints(v.sound, 0, 4), ints(v.sound, 28, 5), JSON.stringify(v.loops)].join(' ')), '84 22050 step 28672,-32768,4096,0 -4096,-3840,-3600,-3375,-3164 [{"start":28,"end":84}]');
  await is('VAG to WAV keeps every sample', call('audio-converter', { f: [tune], as: 'wav' }).then(async (r) => { const b = new DataView(await filesOf(r)[0].arrayBuffer()), at = b.byteLength - 168; return [b.getUint32(24, true), ...L.range(4, (i) => b.getInt16(at + i * 2, true))].join(); }), '22050,28672,-32768,4096,0');
  await is('A VAG file with 5,000 loops', vag(vagFile([block(0, 0, 6), ...L.range(5000, () => block(0, 0, 3))])).then((v) => v.loops.length), 100);
  await is('The trimmer can play a VAG file', (async () => { const f = (await import('/registry.js')).tools.get('audio-trimmer').fields.s, r = await f.from({ f: tune }); return new TextDecoder().decode((await L.bytesOf(r.play)).subarray(0, 4)); })(), 'RIFF');
  await says('Loop of a VAG file', 'audio-inspector', { f: tune }, 'PlayStation ADPCM', 'Mono', '"Start sample":"28","End sample":"84"');
  for (const [name, f] of [['of the PS Vita', vagFile([block(0, 0, 0)], { version: 0x20001 })], ['without a rate', vagFile([block(0, 0, 0)], { rate: 0 })], ['without sound', vagFile([])], ['with two channels', vagFile(L.range(8, () => block(0, 0, 0)), { size: 64 })]]) await refuses(`VAG ${name}`, () => call('audio-inspector', { f }));
  const le = (...l) => l.flatMap((n) => u32(n).reverse()), part = (id, ...d) => bytes(id, le(d.flat().length), d.flat()), at3 = (...l) => { const b = bytes('WAVE', ...l); return put('song.at3', new Blob([bytes('RIFF', le(b.length), b)])); };
  const plus = part('fmt ', [0xfe, 0xff, 2, 0], le(44100, 8000), [0, 1, 0, 0, 34, 0, 0, 8], le(3), [0xbf, 0xaa, 0x23, 0xe9, 0x58, 0xcb, 0x71, 0x44, 0xa1, 0x19, 0xff, 0xfa, 1, 0xe4, 0xce, 0x62], Array(12).fill(0)), loop = (a, b) => part('smpl', le(0, 0, 22675, 60, 0, 0, 0, 1, 0, 0, 0, a, b, 0, 0));
  await says('Loop of an AT3 file', 'audio-inspector', { f: at3(plus, part('fact', le(441000, 2000)), loop(46100, 442999), part('data', Array(64).fill(0))) }, 'ATRAC3+', 'Stereo', '64 kbit/s', '"Length":"00:10"', '"Start":"00:01","End":"00:10","Length":"00:09","Start sample":"44,100","End sample":"441,000","In the file":"46100 to 442999"');
  await says('An AT3 file without a loop', 'audio-inspector', { f: at3(plus, part('fact', le(441000, 2000)), part('data', Array(64).fill(0))) }, 'no loop points');
  /* ---------- Video Editor: every picture has its own grey, every clip its own tone, and the saved file is read back ---------- */
  {
    const V = await import('/video.js'), m = await import('mediabunny'), go = () => ({ signal: new AbortController().signal, progress() {} }), ctx = go();
    const film = async (fps, n, grey, hz, w = 160, ht = 120) => {
      const c = L.canvas(w, ht), g = c.getContext('2d'), out = new m.Output({ format: new m.WebMOutputFormat(), target: new m.BufferTarget() }), v = new m.CanvasSource(c, { codec: 'vp8', quality: new m.Quality('high') }), a = new m.AudioBufferSource({ codec: 'opus', quality: new m.Quality('high') }), b = L.audioBuffer(1, (n / fps) * 48000, 48000), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = 0.25 * Math.sin((2 * Math.PI * hz * i) / 48000);
      out.addVideoTrack(v); out.addAudioTrack(a); await out.start(); const talk = a.add(b).then(() => a.close());
      for (let i = 0; i < n; i++) { const x = grey(i); g.fillStyle = `rgb(${x} ${x} ${x})`; g.fillRect(0, 0, w, ht); await v.add(i / fps, 1 / fps); }
      v.close(); await talk; await out.finalize(); return V.opened(L.file(out.target.buffer, 'film.webm'), 'video');
    };
    const [one, two] = await Promise.all([film(30, 30, (i) => 20 + i * 7, 440), film(25, 50, (i) => 20 + i * 4, 880, 90, 160)]), card = await V.opened(await L.encode(L.canvas(200, 150, '#ffffff'), 'png', 100, 'card'), 'image');
    const plan = () => { const p = { clips: [one, two, card].map(V.clipOf), texts: [], sounds: [], music: null, shape: '', size: [1280, 720] }; p.clips[0].from = 0.5; p.clips[0].to = 1; Object.assign(p.clips[1], { from: 0, to: 2, speed: 2, volume: 0.5 }); Object.assign(p.clips[2], { to: 1, fadeOut: 1 }); V.reshape(p); return p; };
    const p = plan(), near = (a, b, by) => (Math.abs(a - b) <= by ? 'yes' : `${a}, not ${b}`), names = (q) => q.clips.map((c) => [one, two, card].indexOf(c.src)).join('');
    await is('The timeline', [V.total(p), V.rate(p), p.size.join('x'), V.at(p, 0.5).i, V.at(p, 1).own, V.at(p, 9).own, V.shade(p.clips[2], 0.75)].join(), '2.5,30,160x120,1,1,1,0.25');
    await is('A cut', [V.split(p, 1), V.split(p, 1.05), p.clips.map((c) => `${c.from}-${c.to}`).join(), V.total(p), p.clips.at(-1).fadeOut].join(), 'true,false,0.5-1,0-1,1-2,0-1,2.5,1');
    { const q = plan(), c = q.clips[2]; V.moved(q, c, 0.6); const a = names(q); V.moved(q, c, 0.1); const b = names(q); V.moved(q, c, 9); await is('Moving a clip', [a, b, names(q)].join(), '021,201,012'); }
    { const q = plan(); q.texts = [{ x: 16, y: 60, w: 80, size: 12, line: 0 }]; q.shape = '1'; V.reshape(q); await is('Another shape takes the texts along', [q.size, q.texts[0].x, q.texts[0].size].join(), '120,120,12,9'); }
    await is('Uneven recordings', [14.2, 29.9, 45, 59.9, 144, 0].map((r) => Math.round(V.rate({ clips: [{ src: { rate: r } }], texts: [] }) * 100) / 100).join(), '30,29.97,60,59.94,60,30');
    p.music = { src: await V.opened(L.wav(L.mapAudio(L.audioBuffer(1, 24000, 24000), (d) => d.map((_, i) => 0.25 * Math.sin((2 * Math.PI * 1500 * i) / 24000))), 'song.wav'), 'audio'), volume: 0.4, again: true };
    p.texts = [{ t: 'text', text: '█████', size: 40, font: 'Arial', color: '#ff0000', bold: true, align: 'left', x: 0, y: 0, w: 900, h: 48, from: 1.5, to: 2 }];
    for (const kind of ['mp4', 'webm']) {
      const { file: f } = await V.render(p, { kind }, ctx), s = await V.source(f, 'video'), pic = async (t) => { for await (const x of V.frames(s, [t])) return (x0, y0) => [...x.canvas.getContext('2d').getImageData(x0, y0, 1, 1).data]; };
      const bad = []; let n = 0;
      for await (const { canvas: c, t } of V.frames(s, L.range(75, (i) => (i + 0.5) / 30))) { const [r] = c.getContext('2d').getImageData(80, 100, 1, 1).data, want = n < 15 ? 20 + (15 + n) * 7 : n < 45 ? 20 + Math.floor(((n - 15 + 0.5) / 30) * 2 * 25) * 4 : 255 * (1 - (n - 45 + 0.5) / 30); if (Math.abs(r - want) > 6) bad.push(`${n} at ${t.toFixed(2)}: ${r}, not ${Math.round(want)}`); n++; }
      await is(`${kind}: every picture is the right one`, bad.join() || n, 75);
      await is(`${kind}: size and length`, [f.name, (await V.shape(s.video)).join('x'), near(s.length, 2.5, 0.03)].join(), `video.${kind},160x120,yes`);
      const early = await pic(1.4), late = await pic(1.6), edge = await pic(1);
      await is(`${kind}: the text shows from one moment to the other`, [early(20, 20)[0] < 8, late(20, 20)[0] > 120 && late(20, 20)[1] < 60, edge(5, 60)[0] < 8].join(), 'true,true,true');
      const b = await L.decodeAudio(f), level = (hz, from, to) => { let x = 0, y = 0, k = 0; const d = b.getChannelData(1); for (let i = Math.round(from * b.sampleRate); i < to * b.sampleRate; i++, k++) { x += d[i] * Math.cos((2 * Math.PI * hz * i) / b.sampleRate); y += d[i] * Math.sin((2 * Math.PI * hz * i) / b.sampleRate); } return (2 * Math.hypot(x, y)) / k; };
      await is(`${kind}: sounds, their volume and the music`, [near(level(440, 0.1, 0.4), 0.25, 0.03), near(level(440, 0.6, 1.4), 0, 0.01), near(level(880, 0.6, 0.9), 0.125, 0.025), near(level(880, 1.6, 2.4), 0, 0.01), ...[[0.1, 0.4], [1.1, 1.4], [2, 2.4]].map(([x, y]) => near(level(1500, x, y), 0.1, 0.015))].join(), Array(7).fill('yes').join());
    }
    // The same film as a TS file, and as an MP4 whose clock starts at 5 seconds.
    const { file: plain } = await V.render(plan(), { kind: 'mp4' }, ctx), again = async (format, late) => { const s = await V.source(plain, 'video'), out = new m.Output({ format, target: new m.BufferTarget() }), v = new m.EncodedVideoPacketSource('avc'); out.addVideoTrack(v); await out.start(); const meta = { decoderConfig: await s.video.getDecoderConfig() }; for await (const x of new m.EncodedPacketSink(s.video).packets()) await v.add(x.clone({ timestamp: x.timestamp + late }), meta); await out.finalize(); return L.file(out.target.buffer, `late.${format instanceof m.MpegTsOutputFormat ? 'ts' : 'mp4'}`); };
    for (const [format, late] of [[new m.MpegTsOutputFormat(), 0], [new m.MpegTsOutputFormat(), 5], [new m.MpegTsOutputFormat(), 25 * 3600], [new m.Mp4OutputFormat(), 5]]) {
      const src = await V.opened(await again(format, late), 'video'), el = L.h('video', { muted: true, src: URL.createObjectURL(src.box) }), plays = new Promise((ok) => { el.onloadeddata = () => ok('plays'); el.onerror = () => ok('does not play'); }), got = []; for await (const { canvas: c } of V.frames(src.s, [0.1, 1])) got.push(c.getContext('2d').getImageData(80, 60, 1, 1).data[0]);
      await is(`${src.f.name}, ${late} s late`, [near(src.length, 2.5, 0.05), near(got[0], 146, 6), near(got[1], 120, 6), await plays].join(), 'yes,yes,yes,plays');
    }
    const g = (await V.render(p, { kind: 'gif', fps: 10, short: 60 }, ctx)).file; let list = await L.gifFrames(g); list = list.frames ?? list;
    await is('gif: pictures and size', [list.length, (list[0].canvas ?? list[0]).width].join(), '25,80');
    await refuses('A GIF with too many pictures', () => V.render({ ...plan(), clips: [{ ...V.clipOf(card), to: 100 }] }, { kind: 'gif', fps: 10 }, ctx));
    { const q = { clips: [V.clipOf(card)] }; V.split(q, 1.5); await is('A cut picture', q.clips.map((c) => `${c.from}-${c.to}`).join(), '0-1.5,0-2.5'); }
    { const q = plan(), o = { x: 16, y: 60, w: 80, size: 12, line: 1 }; q.texts = [o]; for (const x of ['0.5625', '']) { q.shape = x; V.reshape(q); } await is('A shape there and back leaves a text as it was', [q.size, near(o.size, 12, 1e-6), near(o.x, 16, 1e-6), near(o.y, 60, 1e-6)].join(), '160,120,yes,yes,yes'); }
    { const c = L.canvas(640, 360), g = c.getContext('2d'); V.compose(g, 640, 360, L.canvas(854, 480, '#ffffff'), 1); await is('No dark line where a size was rounded', [g.getImageData(320, 0, 1, 1).data[0], g.getImageData(320, 359, 1, 1).data[0]].join(), '255,255'); }
    // Sounds are read in pieces: no click where they join, the same loudness on both sides of a cut, and on time at another speed.
    const heard = async (q) => { const l = []; for await (const x of V.sounds({ texts: [], sounds: [], music: null, ...q })) l.push([...x.getChannelData(0)]); return l.flat(); }, tone = (n, rate, fn, ch = 1) => V.opened(L.wav(L.mapAudio(L.audioBuffer(ch, n * rate, rate), (d) => d.map((_, i) => fn(i / rate))), 'tone.wav'), 'audio');
    // The next sample of a pure tone follows from the two before it, so a click shows as a step from that.
    const step = (l, hz) => { const k = 2 * Math.cos((2 * Math.PI * hz) / 48000); let top = 0; for (let i = 100; i < l.length - 100; i++) top = Math.max(top, Math.abs(l[i] - k * l[i - 1] + l[i - 2])); return top; };
    const long = await tone(24, 44100, (t) => 0.25 * Math.sin(2 * Math.PI * 500 * t)), cutUp = { clips: [{ ...V.clipOf(long), from: 0.0137, to: 7.3331 }, { ...V.clipOf(long), from: 7.3331, to: 23.5 }] };
    { const l = await heard(cutUp); await is('A long sound has no clicks', [near(l.length, 23.4863 * 48000, 1), near(step(l, 500), 0, 2e-4)].join(), 'yes,yes'); }
    { const l = await heard({ clips: [{ ...V.clipOf(card), to: 23 }], music: { src: long, volume: 1, again: false } }); await is('Music alone has none either', near(step(l, 500), 0, 2e-4), 'yes'); }
    { // The same tone in an MKV, which rounds the time of each packet to a millisecond.
      const out = new m.Output({ format: new m.MkvOutputFormat(), target: new m.BufferTarget() }), a = new m.AudioSampleSource({ codec: 'pcm-s16' }); out.addAudioTrack(a); await out.start();
      for (let i = 0; i < 24 * 44100; i += 1024) await a.add(new m.AudioSample({ data: Float32Array.from({ length: 1024 }, (_, k) => 0.25 * Math.sin((2 * Math.PI * 500 * (i + k)) / 44100)), format: 'f32', numberOfChannels: 1, sampleRate: 44100, timestamp: i / 44100 }));
      await out.finalize(); const src = await V.opened(L.file(out.target.buffer, 'tone.mkv'), 'audio'), l = await heard({ clips: cutUp.clips.map((c) => ({ ...c, src })) }); await is('Rounded times leave no clicks', near(step(l, 500), 0, 5e-4), 'yes');
      // MP3 in an MKV: here the buffers themselves come with rounded times.
      const Sink = class { async* buffers(from) { for (let i = Math.floor((from * 44100) / 1152) * 1152; i < 24 * 44100; i += 1152) yield { buffer: L.mapAudio(L.audioBuffer(1, 1152, 44100), (d) => d.map((_, k) => 0.25 * Math.sin((2 * Math.PI * 500 * (i + k)) / 44100))), timestamp: Math.round(i / 44.1) / 1000, duration: 1152 / 44100 }; } };
      const odd = { ...src, s: { ...src.s, m: { ...src.s.m, AudioBufferSink: Sink } } }; await is('Nor do buffers with rounded times', near(step(await heard({ clips: cutUp.clips.map((c) => ({ ...c, src: odd })) }), 500), 0, 5e-4), 'yes');
    }
    const round = await tone(4, 48000, (t) => (t < 2 ? 0.1 : 0.8) * Math.sin(2 * Math.PI * 500 * t), 6), top = (l) => l.reduce((a, x) => Math.max(a, Math.abs(x)), 0), loudest = async (clips) => { const l = await heard({ clips }); return [top(l.slice(4800, 86400)), top(l.slice(100800, 187200))]; };
    { const c = { ...V.clipOf(round), volume: 0.25 }, mix = 0.25 * (1 + 2 * Math.SQRT1_2), a = await loudest([c]), z = await loudest([{ ...c, to: 2 }, { ...c, from: 2 }]); await is('Surround sound keeps its quiet and loud parts, cut or not', [...a, ...z].map((x, i) => near(x, mix * [0.1, 0.8][i % 2], 0.005)).join(), 'yes,yes,yes,yes'); }
    const late = await tone(3, 48000, (t) => (t < 1.5 || t > 2.25 ? 0 : 0.5) * Math.sin(2 * Math.PI * 500 * t));
    for (const speed of [0.25, 4]) { const l = await heard({ clips: [{ ...V.clipOf(late), speed }] }); const loud = (x) => Math.abs(x) > 0.1, by = speed < 1 ? 0.05 : 0.007; await is(`Sound at speed ${speed} is on time`, [near(l.findIndex(loud) / 48000, 1.5 / speed, by), near(l.findLastIndex(loud) / 48000, 2.25 / speed, by)].join(), 'yes,yes'); }
    // Files that lie about their length, and one whose gap would be filled up with silence.
    const packets = async (format, at) => { const s = await V.source(plain, 'video'), out = new m.Output({ format, target: new m.BufferTarget() }), v = new m.EncodedVideoPacketSource('avc'), meta = { decoderConfig: await s.video.getDecoderConfig() }; out.addVideoTrack(v); let a = null; if (at) out.addAudioTrack(a = new m.EncodedAudioPacketSource('pcm-s16')); await out.start(); let k = 0; for await (const x of new m.EncodedPacketSink(s.video).packets()) await v.add(x.clone({ timestamp: k++ === 74 && !at ? 1e8 : x.timestamp + 0.5 }), meta); for (const t of at ?? []) await a.add(new m.EncodedPacket(new Uint8Array(960), 'key', t, 0.01), { decoderConfig: { codec: 'pcm-s16', numberOfChannels: 1, sampleRate: 48000 } }); await out.finalize(); return L.file(out.target.buffer, 'odd.mkv'); };
    await refuses('A video that says it is years long', async () => V.opened(await packets(new m.MkvOutputFormat()), 'video'));
    { const f = await packets(new m.MkvOutputFormat(), [0.5, 3000]), src = await V.opened(f, 'video'); await is('A late film with a gap in its PCM sound stays as it is', [f.size < 1e6, src.box === f, V.clipOf(src).from].join(), 'true,true,0.5'); }
    { const f = await packets(new m.MkvOutputFormat(), [0.5, 0.51, 0.52]), src = await V.opened(f, 'video'); await is('One without a gap starts at 0', [src.box !== f, V.clipOf(src).from].join(), 'true,0'); }
    await is('A file that changes while it is read', (await L.blame(new TypeError('network error'), [{ name: 'a.wav', size: 9, slice: () => ({ arrayBuffer: () => Promise.reject(new Error()) }) }])).message.startsWith('"a.wav" can\'t be read'), true);
    { // A second sound track with a gap must not come along into the rewritten file.
      const out = new m.Output({ format: new m.MkvOutputFormat(), target: new m.BufferTarget() }), v = new m.EncodedVideoPacketSource('avc'), a = new m.AudioSampleSource({ codec: 'opus', quality: new m.Quality('high') }), z = new m.AudioSampleSource({ codec: 'pcm-s16' }), s = await V.source(plain, 'video'), meta = { decoderConfig: await s.video.getDecoderConfig() }, quiet = (t) => new m.AudioSample({ data: new Float32Array(4800), format: 'f32', numberOfChannels: 1, sampleRate: 48000, timestamp: t });
      out.addVideoTrack(v); out.addAudioTrack(a); out.addAudioTrack(z); await out.start(); for await (const x of new m.EncodedPacketSink(s.video).packets()) await v.add(x.clone({ timestamp: x.timestamp + 0.5 }), meta);
      await a.add(quiet(0.5)); await z.add(quiet(0.5)); await z.add(quiet(400)); await out.finalize();
      const f = L.file(out.target.buffer, 'two.mkv'), src = await V.opened(f, 'video'); await is('A second sound track stays out', [src.box !== f, src.sound, src.box.size < 2e6].join(), 'true,true,true');
    }
    { const src = await V.opened(await L.encode(L.canvas(3000, 1, '#ffffff'), 'png', 100, 'flat'), 'image'), q = { clips: [{ ...V.clipOf(src), to: 0.2 }], texts: [], sounds: [], music: null, shape: '1', size: [16, 16] }; V.reshape(q); await is('A very flat picture can be saved', (await V.render(q, { kind: 'webm', short: 120 }, ctx)).file.size > 0, true); }
    await says('Times in a GIF are hundredths of a second', 'gif-maker', { f: [await L.encode(L.canvas(20, 20, '#ff0000'), 'png', 100, 'a'), await L.encode(L.canvas(20, 20, '#00ff00'), 'png', 100, 'b')], d: 25 }, '0.06 s');
    // Two clips that blend: both play for that time, so the video is shorter. Three never play at once.
    const paper = async (color, w = 160, ht = 120) => V.opened(await L.encode(L.canvas(w, ht, color), 'png', 100, 'paper'), 'image'), [white, black] = [await paper('#ffffff'), await paper('#000000')], blank = { texts: [], sounds: [], music: null, shape: '', size: [160, 120] };
    const pair = (blend, more = {}) => ({ ...blank, clips: [{ ...V.clipOf(white), to: 1 }, { ...V.clipOf(black), to: 1, blend, mix: 0.5, ...more }] });
    { const q = pair('fade'), three = { clips: [0, 1, 2].map(() => ({ ...V.clipOf(card), to: 1, blend: 'fade', mix: 0.8 })) }; await is('Blending clips', [V.total(q), V.at(q, 0.4).under, V.at(q, 0.75).i, V.at(q, 0.75).under.i, V.at(q, 1).under, V.places(three).map((x) => `${near(x.start, [0, 0.2, 1][x.i], 1e-9)} ${near(x.mix, [0, 0.8, 0.2][x.i], 1e-9)}`).join()].join(), '1.5,,1,0,,yes yes,yes yes,yes yes'); }
    { const q = pair('fade'); q.clips[1].to = 2; await is('No cut inside of a blend', [V.split(q, 0.8), V.split(q, 1.5), V.total(q), q.clips.length, q.clips[2].blend].join(), 'false,true,2.5,3,'); }
    const shown = (q, t, ...spots) => { const [w, ht] = q.size, c = L.canvas(w, ht), g = c.getContext('2d'); V.scene(g, w, ht, V.at(q, t), t, (x) => x.src.picture); return spots.map(([x, y]) => g.getImageData(x, y, 1, 1).data[0]).map((x) => (x > 250 ? 'w' : x < 5 ? 'b' : Math.abs(x - 128) < 4 ? 'g' : x)).join(''); };
    await is('Crossfade, slide and wipe, halfway', ['fade', 'slide', 'wipe'].map((x) => shown(pair(x), 0.75, [20, 60], [140, 60])).join(), 'gg,wb,bw');
    // A picture with a colour in each quarter: red, green, blue, white.
    const four = L.canvas(160, 120, '#ffffff'); { const g = four.getContext('2d'); ['#ff0000', '#00ff00', '#0000ff'].forEach((x, i) => { g.fillStyle = x; g.fillRect((i % 2) * 80, i > 1 ? 60 : 0, 80, 60); }); }
    const corners = (look, w = 160, ht = 120) => { const c = L.canvas(w, ht), g = c.getContext('2d'); V.compose(g, w, ht, four, 1, { ...V.PLAIN, ...look }); return [[5, 5], [w - 5, 5], [5, ht - 5], [w - 5, ht - 5]].map(([x, y]) => { const [r, gr, bl] = g.getImageData(x, y, 1, 1).data; return r > 200 && gr > 200 ? 'w' : r > 200 ? 'r' : gr > 200 ? 'g' : bl > 200 ? 'b' : r + gr + bl < 9 ? '-' : `${r} ${gr} ${bl}`; }).join(''); };
    await is('Turn, mirror and zoom', [corners({}), corners({ turn: 90 }, 120, 160), corners({ flip: true }), corners({ turn: 90, flip: true }, 120, 160), corners({ turn: 180 }), corners({ zoom: 2, px: -1, py: -1 }), corners({ zoom: 2, px: 1, py: 1 }), corners({}, 160, 200), corners({ zoom: 200 / 120 }, 160, 200)].join(), 'rgbw,brwg,grwb,rbgw,wbgr,rrrr,wwww,----,rgbw');
    { const c = L.canvas(4, 4), g = c.getContext('2d'), tone = (look, color) => { V.compose(g, 4, 4, L.canvas(4, 4, color), 1, { ...V.PLAIN, ...look }); return [...g.getImageData(1, 1, 1, 1).data].slice(0, 3); }; const [a, z, k] = [tone({ light: 50 }, '#808080'), tone({ contrast: 0 }, '#ff0000'), tone({ color: 0 }, '#ff0000')]; await is('Brightness, contrast and saturation', [near(a[0], 64, 2), near(z[0], 128, 2), near(z[2], 128, 2), k[0] === k[1] && k[1] === k[2]].join(), 'yes,yes,yes,true'); }
    { // The graphics card has to give what chroma gives. key, in the soft edge, skin, half see-through skin.
      const c = L.canvas(4, 1), g = c.getContext('2d'), look = { key: '#00b140', range: 40, soft: 26 }; ['#00b140', '#64aa64', '#c08060', '#c0806080'].forEach((x, i) => { g.fillStyle = x; g.fillRect(i, 0, 1, 1); });
      const read = (plain) => { const o = L.canvas(4, 1), to = o.getContext('2d'); to.drawImage(V.keyed(c, look, plain), 0, 0); return [...to.getImageData(0, 0, 4, 1).data]; }, [a, z] = [read(false), read(true)];
      await is('The green screen goes, the rest stays', [a[3], a[7] > 60 && a[7] < 140, a.slice(8, 12).join(' '), near(a[15], 128, 2), Math.max(...a.map((x, i) => (a[i - (i % 4) + 3] < 20 ? 0 : Math.abs(x - z[i])))) < 6, !!V.keyed(c, look).getContext('webgl') === !!L.canvas(1, 1).getContext('webgl')].join(), '0,true,192 128 96 255,yes,true,true');
    }
    { const o = { from: 1, to: 3, move: 0.5, x: 40, y: 40, w: 20, h: 0, size: 0 }, say = (more, t) => { const { a, k, x } = V.motion({ ...o, ...more }, t, 160); return [a, k, x].map((n) => Math.round(n * 1000) / 1000).join(' '); }; await is('Fade, slide and pop', [say({ in: 'fade' }, 1.25), say({ out: 'fade' }, 2.9), say({ in: 'slide' }, 1), say({ out: 'slide' }, 3), say({ in: 'pop' }, 1), say({ in: 'pop', out: 'slide' }, 2), say({ in: 'fade', out: 'fade', to: 1.4 }, 1.2)].join(), '0.5 1 0,0.2 1 0,1 1 -60,1 1 120,1 0 0,1 1 0,1 1 0'); }
    { // A saved file: a video on top from second 0.5 on, starting at its own second 1, over a clip that blends into another.
      const q = { ...blank, clips: [{ ...V.clipOf(white), to: 1.5 }, { ...V.clipOf(one), blend: 'fade', mix: 0.5 }], texts: [{ t: 'layer', src: two, own: 1, volume: 0, radius: 0, key: '', x: 100, y: 0, w: 30, h: 30, r: 0, a: 100, in: '', out: '', move: 0.4, from: 0.5, to: 1.2 }] };
      const { file: f } = await V.render(q, { kind: 'webm' }, ctx), s = await V.source(f, 'video'), got = []; for await (const { canvas: c } of V.frames(s, [0.25, 0.55, 1.15, 1.25, 1.9])) { const g = c.getContext('2d'); got.push([115, 40].map((x) => g.getImageData(x, 15, 1, 1).data[0])); }
      const blend = (t) => { const x = 20 + Math.floor((t - 1) * 30) * 7, k = (t - 1) / 0.5; return 255 * (1 - k) + x * k; }, want = [[255, 255], [20 + 26 * 4, 255], [20 + 41 * 4, blend(1.15)], [blend(1.25), blend(1.25)], [20 + 27 * 7, 20 + 27 * 7]];
      await is('A video on top, and a blend, in the saved file', [near(s.length, 2, 0.04), ...got.flatMap((x, i) => x.map((y, j) => near(y, want[i][j], 9)))].join(), Array(11).fill('yes').join());
    }
    // Sounds of their own: the same file twice at once, one of them cut and faded, and nothing where nothing is.
    const beep = await tone(4, 48000, (t) => 0.25 * Math.sin(2 * Math.PI * (t < 2 ? 500 : 1500) * t)), loudAt = (l, hz, t) => { let x = 0, y = 0; for (let i = 0; i < 4800; i++) { const v = l[Math.round(t * 48000) + i], w = (2 * Math.PI * hz * i) / 48000; x += v * Math.cos(w); y += v * Math.sin(w); } return Math.hypot(x, y) / 2400; };
    { const base = { ...blank, clips: [{ ...V.clipOf(card), to: 12 }] }, l = await heard({ ...base, sounds: [{ src: beep, own: 0, from: 9, to: 11, volume: 1, fadeIn: 0, fadeOut: 0 }, { src: beep, own: 2, from: 9.5, to: 11.5, volume: 0.5, fadeIn: 1, fadeOut: 0 }] });
      await is('Sounds anywhere, also at the same time', [near(l.length, 12 * 48000, 1), near(loudAt(l, 500, 8.8), 0, 1e-3), near(loudAt(l, 500, 9.2), 0.25, 3e-3), near(loudAt(l, 500, 10.2), 0.25, 3e-3), near(loudAt(l, 1500, 9.95), 0.0625, 3e-3), near(loudAt(l, 1500, 11.2), 0.125, 3e-3), near(loudAt(l, 1500, 11.6), 0, 1e-3)].join(), Array(7).fill('yes').join());
      const o = { src: beep, own: 0.5, from: 1, to: 3, volume: 1, fadeIn: 0.2, fadeOut: 0.3 }, list = [o], rest = V.halve(list, o, 1.8); await is('A cut sound', [list.length, o.to, o.fadeOut, rest.from, near(rest.own, 1.3, 1e-9), rest.to, rest.fadeIn, rest.fadeOut, V.halve(list, o, 1.05)].join(), '2,1.8,0,1.8,yes,3,0,0.3,'); }
    { const l = await heard({ ...blank, clips: [V.clipOf(long), { ...V.clipOf(long), blend: 'fade', mix: 2 }].map((c) => ({ ...c, to: 6 })) }), top = (t) => { let m = 0; for (let i = 0; i < 4800; i++) m = Math.max(m, Math.abs(l[Math.round(t * 48000) + i])); return m; }; await is('Sound that blends has no hole', [near(l.length, 480000, 1), near(top(2), 0.25, 5e-3), top(4.95) > 0.2 && top(4.95) < 0.37, near(top(8), 0.25, 5e-3)].join(), 'yes,yes,true,yes'); }
    { // Music that gives way to a sound from second 5 to 7.
      const hum = await tone(12, 48000, (t) => 0.25 * Math.sin(2 * Math.PI * 1500 * t)), q = { ...blank, clips: [{ ...V.clipOf(card), to: 12 }], sounds: [{ src: beep, own: 0, from: 5, to: 7, volume: 1, fadeIn: 0, fadeOut: 0 }], music: { src: hum, volume: 1, again: false, duck: true } }, l = await heard(q), all = (t) => near(loudAt(l, 1500, t), t > 4.9 && t < 7.8 ? 0.0625 : 0.25, 5e-3);
      await is('Music gives way and comes back', [2, 4.5, 5, 6, 7.5, 9].map(all).join(), Array(6).fill('yes').join());
      await is('Waves', [near(V.loudest(beep, 1, 0.02), 0.25, 5e-3), await V.listen(late), near(V.loudest(late, 0.5, 0.1), 0, 1e-3), near(V.loudest(late, 1.6, 0.1), 0.5, 5e-3)].join(), 'yes,,yes,yes'); }
    { // A project file there and back, and broken or invented ones.
      const J = await import('/project.js'), top = { t: 'layer', name: 'film.webm', src: two, own: 0.5, volume: 0.5, radius: 9, key: '#00b140', range: 40, soft: 26, x: 1, y: 2, w: 30, h: 40, r: 5, a: 90, in: 'pop', out: '', move: 0.4, from: 0.5, to: 1.5 }, q = { ...plan(), texts: [{ ...p.texts[0], italic: false, line: 0, lc: '#000000', bg: '', sh: false, r: 0, a: 100, in: 'fade', out: '', move: 0.4 }, top], sounds: [{ src: beep, own: 1, from: 0, to: 2, volume: 1, fadeIn: 0, fadeOut: 1 }], music: { ...p.music, duck: true } }; q.clips[1].blend = 'wipe'; q.clips[1].zoom = 2;
      const f = await J.projectFile(q, 'mine'), { edit, media } = await J.readProject(f), srcs = await Promise.all(media.map((x) => V.opened(x.file, x.kind))), back = J.unpack(edit, srcs), flat = (x) => { const { edit: e } = J.pack(x), sort = (o) => (Array.isArray(o) ? o.map(sort) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).sort(([a], [z]) => (a < z ? -1 : 1)).map(([k, v]) => [k, sort(v)])) : o); return JSON.stringify(sort(e)); };
      await is('A project comes back as it was', [f.name, media.map((x) => x.kind).join(' '), flat(back) === flat(q)].join(), 'mine.bkvideo,video video image audio audio,true');
      { const l = media.map((x) => ({ ...x })); await J.shelve(l); await is('Its files are used from the own storage', [l.every((x, i) => x.file.id && x.file !== media[i].file && x.file.name === media[i].name && x.file.size === media[i].file.size), new Uint8Array(await l[0].file.arrayBuffer()).join() === new Uint8Array(await one.f.arrayBuffer()).join()].join(), 'true,true'); }
      const text = await f.slice(0, 300).text(), made = (x) => { const j = new TextEncoder().encode(JSON.stringify(x)); return L.file(['BaiserKit video project 1\n', `${String(j.length).padStart(10, '0')}\n`, j], 'x.bkvideo'); }, item = { name: 'a', type: '', size: 0, kind: 'image' };
      for (const [why, x] of Object.entries({ 'cut off': L.file(f.slice(0, f.size - 5), 'x.bkvideo'), 'something else': L.file('Hello there, this is a text that is long enough', 'x.bkvideo'), 'no parts': made({ edit: {} }), 'a size below 0': made({ edit: {}, media: [{ ...item, size: -5 }, { ...item, size: 5 }] }), 'too big': made({ edit: {}, media: [{ ...item, size: 1e15 }] }), 'too many': made({ edit: {}, media: Array(15002).fill(item) }), 'nothing': made(null) })) await refuses(`A project with ${why}`, () => J.readProject(x));
      const odd = J.unpack({ clips: [{ src: 0, from: -9, to: 1e9, speed: 0, volume: 1e9, zoom: NaN, turn: 45, blend: 'x', mix: -1 }, { src: 99 }, { src: '0' }, null, { src: 3 }], texts: [{ t: 'text', text: { a: 1 }, font: '"; x', color: 'url(x)', size: 1e9, from: 1e9, to: -1 }, { t: 'erase', p: [[0, 0]] }, { t: 'layer', src: 3 }, { t: 'layer', src: 0, own: 1e9, to: 1e9 }], sounds: 'x', music: { src: 2 }, shape: '1e9', size: ['a', 1e9] }, srcs), c = odd.clips[0];
      await is('Invented numbers', [text.startsWith('BaiserKit'), odd.clips.length, c.from, near(c.to, one.length, 1e-6), c.speed, c.volume, c.zoom, c.turn, c.blend, c.mix, odd.texts.length, odd.texts[0].font, odd.texts[0].color, odd.texts[0].size, odd.texts[0].from < odd.texts[0].to, odd.texts[1].own <= one.length && near(odd.texts[1].to, 0.1, 0.02), odd.sounds.length, odd.music, odd.shape, odd.size].join(), 'true,1,0,yes,0.25,2,1,0,,0.1,2,Space Grotesk,#ffffff,2000,true,yes,0,,,720,8192');
      const heap = (n) => ({ clips: [{ src: 0 }], texts: Array(n).fill({ t: 'layer', src: 0, from: 0, to: 1 }) }); await is('Ten on top at the same time', J.unpack(heap(10), srcs).texts.length, 10); await refuses('Eleven on top at the same time', () => J.unpack(heap(11), srcs));
      // The page must not get at a file that nobody gave it.
      await desk.keep({ length: 0, map: () => ['C:\\Windows\\win.ini'] }); await is('No way to a file by its name', [(await desk.kept()).length, window.diskInput.files.length].join(), '0,0');
      await refuses('A project with 5,001 texts', () => J.unpack({ texts: Array(5001).fill({ t: 'text' }) }, []));
    }
    // The screen: a clip goes in, is cut in the middle, and undo, redo and delete follow.
    // An edit that a test left behind would come back by itself.
    await new Promise((ok) => { indexedDB.deleteDatabase('video-editor').onsuccess = ok; }); location.hash = '#/video-editor'; await T.wait(400);
    const all = (s) => [...document.querySelectorAll(`#main ${s}`)], press = (t) => all('.btn').find((x) => x.textContent === t).click(), blocks = () => all('.tl-block').length, seenNow = [];
    await T.give(all('.drop input')[0], [one.s.f]); for (let i = 0; i < 40 && !blocks(); i++) await T.wait(100);
    for (let i = 0; i < 15; i++) all('.tl-ruler')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    { const drawn = () => [...all('.tl-block canvas')[0].getContext('2d').getImageData(20, 8, 1, 1).data]; for (let i = 0; i < 40 && !drawn()[3]; i++) await T.wait(100); await is('Small pictures on the timeline', drawn()[3], 255); }
    seenNow.push(blocks(), all('.tl-clock')[0].textContent);
    for (const x of ['Cut here', 'Delete', 'Undo', 'Undo', 'Redo']) { press(x); seenNow.push(blocks()); }
    await is('The screen: cut, delete, undo and redo', seenNow.join(), '1,00:00.50 / 00:01.01,2,1,2,1,2');
    all('.tl-block')[0].click(); { const [from, to] = all('.side input[type=number]'); from.focus(); from.value = '0.2'; from.dispatchEvent(new Event('change')); await is('A new number keeps the field it was typed in', [document.activeElement === from, from.value, to.value, all('.tl-clock')[0].textContent.split(' / ')[1]].join(), 'true,0.2,0.5,00:00.81'); }
    { const t0 = performance.now(), S2 = await import('/subtitles.js'); S2.readSubs(`1\n00:00:01,000 --> 00:00:02,000\nHello\n${'\n'.repeat(300000)}`); S2.readSubs(`1\n00:00:01,000 --> 00:00:02,000\nHello {${'\\t()x'.repeat(40000)}}\n`); const ms = performance.now() - t0; await is('Odd subtitle files take no time', ms < 1500 || ms, true); }
    { // Subtitles, a sound and a video on top, and the way back to the page.
      const give = async (i, f, n) => { await T.give(all('.bar input[type=file]')[i], [f]); for (let k = 0; k < 40 && blocks() < n; k++) await T.wait(100); return blocks(); }, names = () => all('.tl-block').map((x) => x.getAttribute('aria-label')).join('; '), had = blocks();
      const srt = L.file('1\n00:00:00,100 --> 00:00:00,400\n<i>One</i>\n\n2\n00:00:00,500 --> 00:00:00,700\nTwo <3\n\n3\n00:01:00,000 --> 00:01:01,000\nLate\n', 'a.srt'), counts = [await give(1, two.s.f, had + 1), await give(2, srt, had + 3), await give(4, beep.f, had + 4)];
      await is('Something on top, subtitles and a sound', [counts.map((n) => n - had).join(' '), /On top: film\.webm/.test(names()), /Text: One; .*Text: Two <3/.test(names()), /Sound: tone\.wav/.test(names()), all('.error')[0].textContent].join(), '1 3 4,true,true,true,1 subtitles start after the end of the video and were left out.');
      const left = names(); location.hash = '#/hash-generator'; await T.wait(400); location.hash = '#/video-editor'; for (let k = 0; k < 60 && !blocks(); k++) await T.wait(100); await is('The edit is still there after leaving the page', names() === left || names(), true);
      // After a crash while it opened, the page asks first.
      location.hash = '#/hash-generator'; await T.wait(400); L.store.set('video-editor-opening', true); location.hash = '#/video-editor'; await T.wait(700); const asked = blocks(); press('Open the last edit'); for (let k = 0; k < 60 && !blocks(); k++) await T.wait(100); await is('It asks after a crash', [asked, names() === left].join(), '0,true');
      { // What is pasted while the edit opens comes after it, and a missing file is said before anything is lost.
        const visit = async (n) => {
          location.hash = '#/hash-generator'; await T.wait(400); location.hash = '#/video-editor';
          if (n) { while (!all('.tl-clock').length) await T.wait(1); const dt = new DataTransfer(); dt.items.add(card.f); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }
          for (let k = 0; k < 80 && (n ? blocks() < n : !all('.bar span').some((x) => /can't find these files/.test(x.textContent))); k++) await T.wait(100);
          return blocks();
        }, before = blocks();
        await is('A paste while the last edit opens', [await visit(before + 1), names().startsWith(left.split('; ')[0])].join(), `${before + 1},true`); press('Undo');
        const { kept } = await import('/project.js'); await T.wait(300); const { media } = await kept(), db = await new Promise((ok) => { indexedDB.open('video-editor').onsuccess = (e) => ok(e.target.result); }), store = db.transaction('kept', 'readwrite').objectStore('kept'), at = media.findIndex((x) => x.name === 'tone.wav');
        store.delete(media[at].file.id); await new Promise((ok) => { store.transaction.oncomplete = ok; }); db.close();
        const asked2 = await visit(0), still = (await kept()).media.length; press('Open without these files'); for (let k = 0; k < 60 && !blocks(); k++) await T.wait(100); await is('A missing file', [asked2, still === media.length, /Sound:/.test(names()), all('.error')[0].textContent, all('.error')[0].hidden].join(), '0,true,false,"tone.wav" was moved or deleted, so it is missing here.,false');
        { // The storage is held up, so that the paste is there before the last edit is known.
          location.hash = '#/hash-generator'; await T.wait(400); const db2 = await new Promise((ok) => { indexedDB.open('video-editor').onsuccess = (e) => ok(e.target.result); }), st = db2.transaction('kept', 'readwrite').objectStore('kept'); let free = false; (function spin() { if (!free) st.get('x').onsuccess = spin; })();
          location.hash = '#/video-editor'; await T.wait(400); const dt = new DataTransfer(); dt.items.add(card.f); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); await T.wait(100); free = true; await new Promise((ok) => { st.transaction.oncomplete = ok; }); db2.close();
          for (let k = 0; k < 40 && !all('.btn').some((x) => x.textContent === 'Add to the last edit'); k++) await T.wait(100); const asked3 = blocks(); press('Add to the last edit'); for (let k = 0; k < 60 && blocks() < before; k++) await T.wait(100); await is('A paste before the last edit is known', [asked3, blocks(), / card|pic|png/.test(names()), /is missing here/.test(all('.error')[0].textContent)].join(), `0,${before},true,true`); press('Undo');
        }
        all('.tl-ruler')[0].focus(); press('+'); await is('The ruler keeps the keyboard', document.activeElement === all('.tl-ruler')[0], true); press('Fit');
        await give(4, beep.f, before); await is('The sound again', names() === left || names(), true);
      }
      const layers = () => all('.tl-block').filter((x) => x.dataset.key[0] === 't' && /^On top/.test(x.getAttribute('aria-label'))); for (let i = 0; i < 12; i++) { layers()[0].click(); press('Copy it'); } await is('An eleventh on top is not taken', [layers().length, all('.error')[0].textContent].join(), '10,At most 10 videos and pictures can be on top at the same time.');
      for (let i = 0; i < 9; i++) press('Undo'); await is('Undo after that', names() === left || names(), true);
      press('New video'); const empty = blocks(); press('Undo'); await is('A new video, and undo', [empty, names() === left].join(), '0,true');
    }
    await is('5,000 texts, and one more', [V.crowded({ clips: [], texts: Array(5000).fill({}), sounds: [] }), V.crowded({ clips: [], texts: Array(5001).fill({}), sounds: [] })].join(), ',At most 5,000 clips, texts or sounds fit in one video.');
    { const big = (from, load) => ({ from, to: from + 1, src: { load } }), at2 = (from) => V.crowded({ clips: [], texts: [big(0, 7e7)], sounds: [big(from, 3e7)] }); await is('Large videos at the same time', [at2(0.5)?.slice(0, 26), at2(1), (await V.opened(one.s.f, 'audio')).load > 0].join(), 'These videos are too large,,true');
      const sink = class { async* samplesAtTimestamps(l) { for (const _ of l) yield { draw() {}, close() {} }; } }, sizes = async (w, ht) => { for await (const x of V.tiny({ m: { VideoSampleSink: sink }, video: { getDisplayWidth: () => w, getDisplayHeight: () => ht, getFirstTimestamp: () => 0 } }, [0], 120)) return [x.canvas.width, x.canvas.height].join('x'); }; await is('Small pictures stay small', [await sizes(1920, 1080), await sizes(1080, 1920), await sizes(120, 16300), await sizes(64, 48)].join(), '120x68,120x213,2x240,64x48'); }
    await is('A file that broke while it was read', L.blame(new Error('Assertion failed.'), [{ size: 1, name: 'a.mp4', slice: () => ({ arrayBuffer: () => Promise.reject(new Error('x')) }) }]).then((e) => [e.name, e.message.startsWith('"a.mp4"')].join()), 'UserError,true');
    await is('A chosen button says so', L.h('button', { 'aria-pressed': true }).getAttribute('aria-pressed'), 'true');
    const stop = new AbortController(); await is('A stop while saving', V.render(p, { kind: 'webm' }, { signal: stop.signal, progress: (x) => { if (x > 0.3) stop.abort(); } }), null);
  }

  await is('A sound file of nothing but empty parts', (async () => { const t = performance.now(); await riff(at3(...L.range(20000, () => part('x', [])))); return performance.now() - t < 3000; })(), true);

  /* ---------- Book Maker: the paper is folded by calculation, and the book is read page by page ---------- */
  {
    const K = await import('/book.js'), a4 = { W: 841.89, H: 595.28, per: 0, rtl: false, m: 0, g: 0, t: 0, edge: K.mm(15), holes: 0, marks: true }, same = (n) => L.range(n, () => ({ w: 595.28, h: 841.89 }));
    const half = (o, side, right) => side.pages.find((x) => (x.x + (595.28 * x.k) / 2 > o.W / 2) === right)?.p ?? -1;
    // A sheet lies with its front down and is folded: the right half of the front is seen first, then what is behind it. The left half comes after all sheets inside.
    const readBook = (o, sheets) => Object.values(Object.groupBy(sheets, (x) => x.s)).flatMap((l) => { const first = !o.rtl; return [...l.flatMap((x) => [half(o, x.front, first), half(o, x.back, !first)]), ...l.toReversed().flatMap((x) => [half(o, x.back, first), half(o, x.front, !first)])]; });
    const wrong = [];
    for (let n = 1; n <= 90; n++) for (const per of [0, 1, 3, 4, 7]) for (const rtl of [false, true]) {
      const o = { ...a4, per, rtl, t: 0.3, g: 5 }, sheets = K.layOut(same(n), o), got = readBook(o, sheets), of = sheets.map((x) => x.of);
      if (got.join() !== L.range(Math.ceil(n / 4) * 4, (i) => (i < n ? i : -1)).join() || (per && Math.max(...of) > per) || Math.max(...of) - Math.min(...of) > 1) wrong.push([n, per, rtl]);
    }
    await is('Book Maker: every folded book reads in order', wrong.join(' / '), '');
    const thick = K.layOut(same(64), { ...a4, t: 1, g: 6 }), far = (x) => [x.front, x.back].flatMap((s) => s.pages.map((q) => (q.x > a4.W / 2 ? q.x - a4.W / 2 : a4.W / 2 - q.x - 595.28 * q.k).toFixed(3)));
    await is('Book Maker: inner sheets sit closer to the fold, by one thickness each', thick.map((x) => [...new Set(far(x))].join('/')).join(), L.range(16, (i) => (6 + 15 - i).toFixed(3)).join());
    await is('Book Maker: and stay on the paper', thick.every((x) => [x.front, x.back].every((s) => s.pages.every((q) => q.x > -0.01 && q.y > -0.01 && q.x + 595.28 * q.k < a4.W + 0.01 && q.y + 841.89 * q.k < a4.H + 0.01))), true);
    await is('Book Maker: holes', K.holesAt({ ...a4, holes: 3 }).map((y) => (y / K.mm(1)).toFixed(1)).join(), '15.0,105.0,195.0');
    await refuses('Book Maker: edges larger than the paper', () => K.layOut(same(4), { ...a4, g: 400 })); await refuses('Book Maker: holes off the paper', () => K.layOut(same(4), { ...a4, holes: 3, edge: 300 }));
    // The PDF itself: where the words of each page are, seen the way it is printed.
    const story = await (async () => { const d = await L.newPdf(); for (let i = 1; i <= 10; i++) d.addPage([300, 400]).drawText(`p${i}`, { x: 20, y: 370, size: 12 }); return L.savePdf(d, 'story.pdf'); })();
    const spots = async (f) => { const d = await L.openPdf(f), all = []; for (let i = 1; i <= d.numPages; i++) all.push((await (await d.getPage(i)).getTextContent()).items.filter((x) => x.str).map((x) => `${x.str}${x.transform[4] > a4.W / 2 ? 'R' : 'L'}${x.transform[0] > 0 ? '' : '!'}`).sort().join(' ')); d.loadingTask.destroy(); return all.join(' / '); };
    const booklet = K.layOut(L.range(10, () => ({ w: 300, h: 400 })), a4), sides = booklet.flatMap((x) => [x.front, x.back]);
    await is('Book Maker: the PDF', K.printable(story, sides, a4, 'x.pdf').then(spots), 'p1R / p2L / p10L p3R / p4L p9R / p5R p8L / p6L p7R');
    await is('Book Maker: one side turned round', K.printable(story, [{ ...sides[3], turned: true }], a4, 'x.pdf').then(spots), 'p4R! p9L!');
    // A printer that takes the sheets in the same or the other order, and prints the backs upright or upside down. The letter is read from the test sheets, as a person would.
    const fronts = await spots(await K.testSheets(a4, false, 't.pdf')), backs = (await spots(await K.testSheets(a4, true, 't.pdf'))).split(' / '), sevens = K.layOut(same(26), a4), broken = [];
    await is('Book Maker: the fronts of the test sheets', /(^| )1L.* \/ .*(^| )2L/.test(fronts) && fronts.includes('100 mm'), true);
    for (const reversed of [0, 1]) for (const upside of ['', '!']) {
      const letter = new RegExp(`(?:^| )([A-D])[LR]${upside}(?: |$)`).exec(backs[reversed])[1], [f1, b1] = K.passes(sevens, { letter, dx: 0, dy: 0 }), n = sevens.length;
      if (sevens.some((x, i) => { const b = b1[reversed ? n - 1 - i : i]; return f1[i] !== x.front || b.two !== x.back.two || !!b.turned !== !!upside; })) broken.push(letter + reversed + upside);
    }
    await is('Book Maker: a one-sided printer gets every back onto its front, the right way up', broken.join(), '');
    await is('Book Maker: a printer that flips on the long edge', K.passes(sevens, 'long')[0].map((x) => +!!x.turned).join(''), '01'.repeat(7));
    const at = async (more) => { const d = await L.openPdf(await K.printable(story, [{ ...sides[0], ...more }], a4, 'x.pdf')), t = (await (await d.getPage(1)).getTextContent()).items.find((x) => x.str === 'p1').transform; d.loadingTask.destroy(); return [t[4], t[5]]; };
    const [plain, moved, turned, both] = await Promise.all([{}, { dx: 7, dy: 3 }, { turned: true }, { turned: true, dx: 7, dy: 3 }].map(at)), by = (p, q) => p.map((x, i) => (x - q[i]).toFixed(1)).join();
    await is('Book Maker: moving the backs goes the way the reader sees it', [by(moved, plain), by(both, turned)].join(' '), '7.0,3.0 -7.0,-3.0');
    const few = await K.printable(story, [sides[0]], a4, 'x.pdf'); await is('Book Maker: only the pages that are printed go into the file', Promise.all(['p1', 'p2'].map((w) => T.hidden(few, w))).then((x) => x.map(Boolean).join()), 'true,false');
    // Stories: an EPUB with everything that is easy to get wrong, and a file like those of AO3.
    const Z = await import('/story.js'), { zipSync, strToU8 } = await import('fflate'), dot = new Uint8Array(await (await L.blobOf(L.canvas(40, 60), 'image/png')).arrayBuffer()), look = { font: 'Georgia', size: 11, line: 1.4, margin: 15 };
    const pack = (more = {}) => L.file(zipSync(Object.fromEntries(Object.entries({
      'META-INF/container.xml': '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS 1/book.opf"/></rootfiles></container>',
      'OPS 1/book.opf': '<package xmlns="http://www.idpf.org/2007/opf"><manifest><item id="n" href="nav.xhtml" properties="nav"/><item id="b" href="text/two.xhtml"/><item id="a" href="text/one%20a.xhtml"/><item id="c" href="cover.xhtml"/></manifest><spine><itemref idref="c"/><itemref idref="n"/><itemref idref="a"/><itemref idref="b"/></spine></package>',
      'OPS 1/cover.xhtml': '<html xmlns="http://www.w3.org/1999/xhtml"><body><svg xmlns="http://www.w3.org/2000/svg"><image xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="pics/a%20b.png"/></svg></body></html>', 'OPS 1/nav.xhtml': '<html><body>CONTENTS</body></html>', 'OPS 1/pics/a b.png': dot, 'OPS 1/style.css': '@page{margin:0}body{background:#000;color:#fff}.i{font-style:italic}p{font-size:40px}/* never closed',
      'OPS 1/text/one a.xhtml': '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title/><link rel="stylesheet" href="../style.css"/></head><body><p>First&nbsp;chapter with <span class="i">slanted</span> words.</p><script>document.body.textContent = "RUN"</script><img src="../pics/a%20b.png"/><img src="https://example.com/x.png" alt="a cat"/></body></html>',
      'OPS 1/text/two.xhtml': '<html><body><a id="x"/><p>Second chapter.</p></body></html>', ...more }).map(([n, x]) => [n, typeof x === 'string' ? strToU8(x) : x]))), 'book.epub');
    const tale = await Z.story(pack()), pdf = await Z.storyPdf(tale, look, 420, 595, 's.pdf'), d1 = await L.openPdf(pdf), told = []; for (let i = 1; i <= d1.numPages; i++) { const p = await d1.getPage(i), t = (await p.getTextContent()).items; told.push([Math.round(p.view[2]), Math.round(p.view[3]), t.map((x) => x.str).join('').replace(/\s+/g, ' '), Math.round(t.findLast((x) => x.str.trim())?.height ?? 0)].join(' ')); }
    const seen = await L.renderPage(await d1.getPage(3), 0.5, '#ffffff', 'print'), px = seen.getContext('2d').getImageData(0, 0, seen.width, seen.height).data, dark = px.filter((x, i) => i % 4 === 0 && x < 128).length; d1.loadingTask.destroy();
    await is('Book Maker: black letters on white paper, whatever colours the EPUB has', dark > 20 && dark < px.length / 4 / 50, true);
    await is('Book Maker: an EPUB, in its order, with its pictures and without its contents list', [told.join(' / '), tale.lost].join(' / '), '420 595  0 / 420 595 2First chapter with slanted words.a cat 11 / 420 595 3Second chapter. 11 / 1');
    await is('Book Maker: the pictures and the italics of an EPUB', [(tale.body.match(/data:image\/png/g) ?? []).length, /font-style:italic/.test(tale.css), /@page/.test(tale.css)].join(), '2,true,false');
    await refuses('Book Maker: an EPUB with a missing chapter', () => Z.story(pack({ 'OPS 1/book.opf': '<package><manifest><item id="a" href="gone.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>' })));
    await refuses('Book Maker: a copy-protected EPUB', () => Z.story(pack({ 'META-INF/encryption.xml': '<encryption><CipherReference URI="OPS 1/text/two.xhtml"/></encryption>' })));
    const ao3 = L.file('<html><head><style>p.message{text-align:center}</style></head><body><div id="preface"><p class="message">Posted</p><div class="meta"><dl class="tags"><dt>Rating:</dt><dd>General</dd></dl><h1>The Story</h1><div class="byline">by <a rel="author" href="https://example.com">Someone</a></div></div></div><div id="chapters" class="userstuff"><div class="meta group"><h2 class="heading">Chapter 1</h2></div><div class="userstuff"><p>One.</p></div><div class="meta group"><h2 class="heading">Chapter 2</h2></div><div class="userstuff"><p>Two.</p></div></div><div id="afterword"><p class="message">Thanks</p></div></body></html>', 'story.html', 'text/html');
    const st = await Z.storyPdf(await Z.story(ao3), look, 420, 595, 's.pdf'), d2 = await L.openPdf(st), kept = []; for (let i = 1; i <= d2.numPages; i++) kept.push((await (await d2.getPage(i)).getTextContent()).items.map((x) => x.str).join('')); d2.loadingTask.destroy();
    await is('Book Maker: an AO3 story: title page, tags, chapters on new pages', kept.join(' / '), 'The Storyby Someone / 2PostedRating: General / 3Chapter 1One. / 4Chapter 2Two. / 5Thanks');
    await is('Book Maker: hole template', K.holeTemplate({ ...a4, holes: 3 }, 'h.pdf').then(T.pdfText).then((x) => ['15 mm', '105 mm', '195 mm', 'Top'].every((w) => x.text.includes(w)) && x.pages), 1);
  }

  return out;
})();
