// Tashqi sahnaning alohida preview sahifasi: main.js dagi composer va VIEWS takrorlanadi (xona kodisiz).
import '@fontsource/marcellus';
import * as THREE from 'three';
import { makeSky } from '../../src/sky.js'; import { buildCity, lampPoints } from '../../src/city.js'; import { buildHotel } from '../../src/hotel.js'; import { buildFountain } from '../../src/fountain.js';
import { makePipeline } from '../../src/rooms/pipeline.js';

const VIEWS = { Umumiy: [[222, 96, 288], [-26, 46, 24]], Old: [[34, 40, 226], [0, 44, 0]], Yon: [[212, 70, 34], [0, 40, 0]], Orqa: [[-96, 78, -212], [0, 38, 0]], Kirish: [[25, 3.2, 96], [-3, 15, 20]], "Ko'cha": [[72, 2.6, 71], [-6, 33, 0]], "Bog'": [[62, 7, 214], [-26, 21, 118]] };
(async () => {
  const q = new URLSearchParams(location.search);
  const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#c'), antialias: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.info.autoReset = false;
  await document.fonts.load('60px Marcellus');
  const tl = new THREE.TextureLoader(), T = 'tex/'; const rp = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const [noise, waterN, leaf] = await Promise.all([tl.loadAsync(T + 'noise.webp').then(rp), tl.loadAsync(T + 'water_n.webp').then(rp), tl.loadAsync(T + 'leaf.png')]);
  const ext = new THREE.Scene(), int = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 9000);
  const sky = makeSky(noise); ext.add(sky);
  let t0 = performance.now();
  const city = await buildCity({ noise, waterN, leaf, renderer }), warm = [], hotel = buildHotel(city.facade, warm), fount = buildFountain(), uH = { value: 900 };
  console.log('buildCity ms', Math.round(performance.now() - t0));
  ext.add(city.group, hotel.group, fount.group, lampPoints([...city.lamps, ...warm], uH));
  ext.traverse((o) => { if (o !== sky) o.updateMatrix(); });
  const pipe = makePipeline(renderer, { msaa: +(q.get('msaa') || 4), ext, int, camera, showInt: () => false });
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(1); renderer.setSize(w, h, false); pipe.setSize(w, h, 1); camera.aspect = w / h; uH.value = h; fount.u.uH.value = h; camera.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);
  let T0 = 24;
  const step = (dt) => { T0 += dt; city.update(T0, dt, camera); fount.u.uT.value = T0; sky.material.uniforms.uT.value = T0; pipe.update(T0, 0, null); };
  window.__shot = (spec, sim = 0, fov = 38) => {
    const [p, t] = typeof spec === 'string' ? VIEWS[spec] : [spec.slice(0, 3), spec.slice(3, 6)];
    camera.fov = fov; camera.position.set(...p); camera.lookAt(...t); camera.updateProjectionMatrix();
    for (let i = 0; i < sim; i++) step(.1); step(.05);
    renderer.info.reset(); pipe.render(.02);
    const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    // buzuq (NaN) piksel bloom orqali kadrni qoraytiradi - markaziy qatorni tekshiramiz
    const gl = renderer.getContext(), px = new Uint8Array(gl.drawingBufferWidth * 4);
    gl.readPixels(0, gl.drawingBufferHeight >> 1, gl.drawingBufferWidth, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    r.black = !px.some((v, i) => i % 4 !== 3 && v > 0);
    return r;
  };
  window.__renderer = renderer; window.__city = city; window.__ext = ext; window.__camera = camera;
  // ext sahnaning o'zi (post-effektlarsiz) necha chaqiruv
  window.__extInfo = () => { renderer.info.reset(); renderer.render(ext, camera); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs.length, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }; };
  window.__ready = true;
})().catch((e) => { console.error(e.stack || e.message); window.__ready = { error: String(e) }; });
