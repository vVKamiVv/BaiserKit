// Shows a 3D model from every side and takes pictures of it.
import { base, btn, bytesOf, canvas, deutf8, encode, ext, fail, h, handOn, num, save, UserError } from '../lib.js';
import { dropped, dropZone } from '../form.js';
import { png, readDds, readTga } from '../textures.js';

export const MODELS = '.glb,.gltf,.obj,.stl';
const isModel = (f) => /\.(?:glb|gltf|obj|stl)$/i.test(f.name), place = (f) => (f.path || f.webkitRelativePath || f.name).toLowerCase();

// Reads a model with the files that belong to it, such as pictures and materials. Gives { scene, clips, missing, end }.
async function read(T, f, all, changed) {
  const urls = new Map(), missing = new Set(), manager = new T.LoadingManager(), kind = ext(f.name);
  // The model names its files as seen from its own folder, or as on the PC it was made on. So look for the longest end that fits.
  const find = (name) => { const parts = name.toLowerCase().replaceAll('\\', '/').split('/').filter((p) => p && p !== '.' && p !== '..'); for (let i = 0; i < parts.length; i++) { const end = parts.slice(i).join('/'), hit = all.find((x) => place(x) === end || place(x).endsWith(`/${end}`)); if (hit) return hit; } };
  for (const x of all) if (/\.(?:png|jpe?g|webp|avif|bmp|gif|bin|tga|dds)$/i.test(x.name)) { let y = x; if (/\.(?:tga|dds)$/i.test(x.name)) try { const b = await bytesOf(x); y = await png((ext(x.name) === 'dds' ? readDds : readTga)(b).pictures[0], 'x'); } catch { continue; } urls.set(x, URL.createObjectURL(y)); }
  manager.setURLModifier((u) => { if (/^(?:blob|data):/.test(u) || u.startsWith('app://kit/lib/')) return u; let name = u; try { name = decodeURIComponent(u); } catch { /* a % that is only a % */ } const hit = urls.get(find(name)); if (!hit) missing.add(name); return hit ?? 'data:,'; });
  manager.onLoad = changed;
  const helpers = [], end = () => { urls.forEach((u) => URL.revokeObjectURL(u)); helpers.forEach((x) => x.dispose()); };
  try {
    if (kind === 'stl') {
      const { STLLoader } = await import('three/addons/loaders/STLLoader.js'), b = await bytesOf(f);
      // The loader believes the number of triangles in the file, however large. It looks for "solid" in the same 9 letters.
      if (b.length < 84 || (!deutf8(b.subarray(0, 9)).includes('solid') && 84 + new DataView(b.buffer).getUint32(80, true) * 50 > b.length)) fail(`"${f.name}" is cut off, or not an STL file.`);
      const g = new STLLoader().parse(b.buffer), m = new T.Mesh(g, new T.MeshStandardMaterial({ color: g.hasColors ? 0xffffff : 0xb9bdc9, roughness: 0.6, vertexColors: !!g.hasColors, side: T.DoubleSide }));
      m.rotation.x = -Math.PI / 2; const scene = new T.Group(); scene.add(m); return { scene, clips: [], missing, end };
    }
    if (kind === 'obj') {
      const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js'), text = deutf8(await bytesOf(f)), loader = new OBJLoader(manager);
      const libs = [...text.matchAll(/^mtllib[ \t]+(.+?)[ \t]*$/gm)].map(([, n]) => ({ n, f: find(n) })), mtl = libs.map((l) => l.f).filter(Boolean); for (const l of libs) if (!l.f) missing.add(l.n);
      if (mtl.length) { const { MTLLoader } = await import('three/addons/loaders/MTLLoader.js'), made = new MTLLoader(manager).parse((await Promise.all(mtl.map(async (x) => deutf8(await bytesOf(x))))).join('\n'), ''); made.preload(); loader.setMaterials(made); }
      const scene = loader.parse(text); scene.traverse((m) => { if (!m.isMesh) return; if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); for (const x of [m.material].flat()) x.side = T.DoubleSide; }); return { scene, clips: [], missing, end };
    }
    const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all(['loaders/GLTFLoader', 'loaders/DRACOLoader', 'libs/meshopt_decoder.module'].map((x) => import(`three/addons/${x}.js`)));
    const draco = new DRACOLoader(), loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder), data = (await bytesOf(f)).buffer; helpers.push(draco);
    let gltf, bare = false;
    // shortcut: no KTX2 pictures, as their decoder builds code from text, which this app forbids. Worth a decoder of its own when such models turn up.
    try { gltf = await loader.parseAsync(data, ''); } catch (e) { if (!/KTX2/.test(e.message)) throw e; bare = true; gltf = await loader.setKTX2Loader({ load: (u, ok, step, no) => no(e) }).parseAsync(data, ''); }
    return { scene: gltf.scene ?? gltf.scenes[0] ?? fail('This file has no scene in it.'), clips: gltf.animations, missing, bare, end };
  } catch (e) { end(); if (e instanceof UserError) throw e; console.warn(e); return fail(missing.size ? `"${f.name}" needs ${[...missing].slice(0, 3).join(', ')}. Drop the whole folder, or the files together.` : `"${f.name}" could not be read. It may be damaged. (${e.message})`); }
}

export function modelViewer(root, { files = [] }) {
  let T, renderer, scene, camera, controls, light, mixer, model, hub, due = 0, last = 0, gone = false, job = 0, playing = false, list = [], name = 'model';
  const view = h('canvas', { class: 'model', tabIndex: 0, role: 'img', 'aria-label': 'The model. Drag to turn it.' }), msg = h('div', { role: 'status' }), facts = h('div', { class: 'muted' }), bar = h('div', { class: 'bar' }), page = h('div', { class: 'studio', hidden: true }, bar, view, facts);
  const drop = dropZone({ label: 'Drop a 3D model', hint: 'GLB, glTF, OBJ or STL. Drop its pictures and material files with it, or the whole folder.', accept: `${MODELS},.mtl,.bin,.dds,.tga,image/*`, multiple: true, onfiles: (l) => take(l) });
  const problem = (m) => msg.replaceChildren(...(m ? [h('div', { class: 'error', role: 'alert' }, m)] : []));
  const draw = () => { if (!due && !gone) due = requestAnimationFrame(frame); };
  function frame(now) {
    due = 0; if (gone || !model) return; const step = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) { mixer.update(step); time.value = String((clip.time / clip.getClip().duration) * 1000); }
    if (controls.update() || playing) draw(); renderer.render(scene, camera);
  }
  async function start() {
    T = await import('three'); const [{ OrbitControls }, { RoomEnvironment }] = await Promise.all([import('three/addons/controls/OrbitControls.js'), import('three/addons/environments/RoomEnvironment.js')]); if (gone) return;
    try { renderer = new T.WebGLRenderer({ canvas: view, antialias: true, alpha: true }); } catch { fail('This PC cannot show 3D here: WebGL is not available.'); }
    scene = new T.Scene(); camera = new T.PerspectiveCamera(35, 1.6, 0.01, 100); hub = new T.Group(); scene.add(hub);
    const maker = new T.PMREMGenerator(renderer); scene.environment = maker.fromScene(new RoomEnvironment(), 0.04).texture; maker.dispose();
    // Materials of OBJ files don't take light from the surroundings, so there are two lamps as well. One goes with the camera.
    const lamp = new T.DirectionalLight(0xffffff), sky = new T.HemisphereLight(0xffffff, 0x8088a0); lamp.position.set(0.6, 1, 1); camera.add(lamp); scene.add(camera, sky);
    controls = new OrbitControls(camera, view); controls.enableDamping = !matchMedia('(prefers-reduced-motion: reduce)').matches; controls.addEventListener('change', draw); controls.listenToKeyEvents(view);
    light = (k) => { lamp.intensity = 1.5 * k; sky.intensity = 0.3 * k; scene.environmentIntensity = 0.3 * k; }; light(1);
    new ResizeObserver(fitSize).observe(view);
  }
  function fitSize() { if (gone || !renderer || !view.clientWidth) return; renderer.setPixelRatio(devicePixelRatio); renderer.setSize(view.clientWidth, view.clientHeight, false); camera.aspect = view.clientWidth / view.clientHeight; camera.updateProjectionMatrix(); draw(); }
  // Puts the camera so far away that the whole model is in the picture, at an angle or straight from one side.
  function look(x, y, z) {
    const box = new T.Box3().setFromObject(hub), r = Math.max(1e-6, box.getSize(new T.Vector3()).length() / 2), mid = box.getCenter(new T.Vector3()), half = Math.min(camera.fov, 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) * (180 / Math.PI)) * (Math.PI / 360), far = (1.05 * r) / Math.sin(half);
    camera.near = r / 100; camera.far = far * 20; camera.updateProjectionMatrix(); controls.target.copy(mid); controls.minDistance = r / 20; controls.maxDistance = far * 10; camera.position.copy(mid).add(new T.Vector3(x, y, z).normalize().multiplyScalar(far)); controls.update(); draw();
  }
  let clip = null; const time = h('input', { type: 'range', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Place in the movement', oninput: () => { pause(); clip.time = (time.value / 1000) * clip.getClip().duration; mixer.update(0); draw(); } }), play = btn('Pause', () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; last = performance.now(); draw(); }, { class: 'btn small' });
  const pause = () => { playing = false; play.textContent = 'Play'; };
  function move(i) { mixer.stopAllAction(); clip = model.clips[i] ? mixer.clipAction(model.clips[i]) : null; time.hidden = play.hidden = !clip; playing = !!clip; play.textContent = 'Pause'; clip?.play(); if (!clip) mixer.update(0); last = performance.now(); draw(); }
  const free = () => { if (!model) return; mixer.stopAllAction(); hub.clear(); hub.rotation.set(0, 0, 0); model.scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { for (const x of Object.values(m)) if (x?.isTexture) x.dispose(); m.dispose(); } }); model.end(); model = null; };
  async function take(l, which) {
    const models = l.filter(isModel), f = which ?? models[0], mine = ++job; if (!f) { problem(l.length ? 'There is no GLB, glTF, OBJ or STL file among these.' : ''); return; }
    list = l; name = base(f.name); msg.replaceChildren(h('div', { class: 'busy' }, h('span', {}, `Opening ${f.name}…`)));
    try {
      if (!renderer) await start(); if (gone) return;
      const m = await read(T, f, l, draw); if (gone || mine !== job) { m.end(); return; }
      free(); model = m; mixer = new T.AnimationMixer(m.scene); hub.add(m.scene); drop.hidden = true; page.hidden = false; problem(''); fitSize(); panel(models, f); look(0.7, 0.45, 1); tell(f);
    } catch (e) { if (mine !== job) return; if (!(e instanceof UserError)) console.error(e); problem(e.message); drop.hidden = false; }
  }
  function tell(f) {
    let faces = 0, points = 0, parts = 0; const mats = new Set(); model.scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, n = g.attributes.position?.count ?? 0; parts++; points += n; faces += (g.index?.count ?? n) / 3; for (const m of [o.material].flat()) mats.add(m); });
    const s = new T.Box3().setFromObject(hub).getSize(new T.Vector3());
    facts.replaceChildren(h('div', {}, [f.name, `${num(faces, 0)} ${faces === 1 ? 'triangle' : 'triangles'}`, `${num(points)} points`, `${num(parts)} ${parts === 1 ? 'part' : 'parts'}`, `${num(mats.size)} ${mats.size === 1 ? 'material' : 'materials'}`, `${[s.x, s.y, s.z].map((x, i, all) => num(x < Math.max(...all) / 1e6 ? 0 : x, 3)).join(' × ')} units`].join(' · ')), ...(model.missing.size ? [h('div', { class: 'note warn' }, `Not found: ${[...model.missing].slice(0, 8).join(', ')}${model.missing.size > 8 ? ' and more' : ''}. Drop the whole folder to see the model with them.`)] : []), ...(model.bare ? [h('div', { class: 'note' }, 'The pictures on this model are KTX2 files, which this viewer does not read. So it is shown without them.')] : []));
  }
  const S = { class: 'btn small' }, wide = h('select', { 'aria-label': 'Size of the picture' }, ...[['1', 'As shown'], ['2', '2 × as big'], ['4', '4 × as big']].map(([v, t]) => h('option', { value: v }, t)));
  async function picture() {
    const w = Math.round(view.clientWidth * wide.value), ht = Math.round(view.clientHeight * wide.value), c = canvas(w, ht);
    renderer.setPixelRatio(1); renderer.setSize(w, ht, false); renderer.render(scene, camera); c.getContext('2d').drawImage(view, 0, 0); fitSize();
    return encode(c, 'png', 100, name);
  }
  function panel(models, f) {
    const back = h('input', { type: 'color', value: '#20242f', oninput: () => paint() }), solid = h('input', { type: 'checkbox', onchange: () => paint() }), paint = () => { scene.background = solid.checked ? new T.Color(back.value) : null; back.hidden = !solid.checked; draw(); }; paint();
    const lines = h('input', { type: 'checkbox', onchange: () => { model.scene.traverse((o) => { for (const m of [o.material].flat()) if (m) m.wireframe = lines.checked; }); draw(); } });
    bar.replaceChildren(btn('Open another', () => { drop.hidden = false; drop.scrollIntoView({ block: 'nearest' }); drop.click(); }, S),
      ...(models.length > 1 ? [h('select', { 'aria-label': 'Model', onchange: (e) => take(list, models[e.target.value]) }, ...models.map((m, i) => h('option', { value: String(i), selected: m === f }, m.path || m.webkitRelativePath || m.name)))] : []),
      h('span', { class: 'sep' }), btn('Corner', () => look(0.7, 0.45, 1), S), btn('Front', () => look(0, 0, 1), S), btn('Side', () => look(1, 0, 0), S), btn('Top', () => look(0, 1, 0.001), S), btn('Tip over', () => { hub.rotation.x = (hub.rotation.x + Math.PI / 2) % (2 * Math.PI); hub.updateMatrixWorld(true); look(0.7, 0.45, 1); }, S),
      h('span', { class: 'sep' }), h('label', {}, lines, 'Wireframe'), h('label', {}, solid, 'Background'), back, h('label', {}, 'Light', h('input', { type: 'range', min: 0.2, max: 3, step: 0.1, value: 1, oninput: (e) => { light(+e.target.value); draw(); } })),
      ...(model.clips.length ? [h('span', { class: 'sep' }), h('select', { 'aria-label': 'Movement', onchange: (e) => move(+e.target.value) }, h('option', { value: '-1' }, 'Standing still'), ...model.clips.map((c, i) => h('option', { value: String(i) }, c.name || `Movement ${i + 1}`))), play, time] : []),
      h('span', { class: 'sep' }), wide, btn('Save picture', async () => save(await picture()), { class: 'btn main' }), btn('Use picture in…', async () => handOn(await picture()), S));
    light(1); move(-1);
  }
  root.append(drop, msg, page);
  root.ondragover = (e) => e.preventDefault(); root.ondrop = async (e) => { e.preventDefault(); e.stopPropagation(); take(await dropped(e.dataTransfer)); };
  if (files.length) take(files);
  return () => { gone = true; cancelAnimationFrame(due); if (!renderer) return; free(); controls.dispose(); scene.environment?.dispose(); renderer.dispose(); renderer.forceContextLoss(); };
}
