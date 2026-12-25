// Bitta xonani shaharsiz ko'rsatadi (asosiy saytdagi aynan o'sha dvigatel va render zanjiri). shot.mjs ishlatadi.
import '@fontsource-variable/instrument-sans'; import '@fontsource/marcellus';
import * as THREE from 'three';
import { createRooms, skyline } from '../../src/room.js';
import { makePipeline } from '../../src/rooms/pipeline.js';

const q = new URLSearchParams(location.search), id = q.get('room') || 'bath';
const canvas = document.querySelector('#c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
const int = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .04, 100);
let pipe, room;
const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(1); renderer.setSize(w, h, false); pipe.setSize(w, h, 1); camera.aspect = w / h; camera.updateProjectionMatrix(); };

async function main() {
  await Promise.all([document.fonts.load('60px Marcellus'), document.fonts.load('40px "Instrument Sans Variable"')]);
  const rooms = createRooms(renderer, { base: './rooms/' });
  const t0 = performance.now();
  room = await rooms.load(id);
  int.add(room.group); room.setOrigin(new THREE.Vector3());
  const w = room.meta.window; // shahar o'rniga: deraza ortiga tungi manzara
  if (w) { const bg = new THREE.Mesh(new THREE.PlaneGeometry(w.width * 6, w.height * 6), new THREE.MeshBasicMaterial({ map: skyline() })); bg.position.set(w.pos[0], w.pos[1] + w.height * .25, w.pos[2] + 2.5); bg.rotation.y = Math.PI; int.add(bg); }
  camera.fov = room.fov;
  pipe = makePipeline(renderer, { msaa: +(q.get('msaa') || 4), int, camera });
  resize();
  await renderer.compileAsync(int, camera);
  const info = { load: Math.round(performance.now() - t0), spots: room.spots.map((s) => s.name), doors: room.doors.map((d) => d.to), has: room.has };
  /** name: spot nomi yoki "x/y/z:x/y/z" (Blender koordinatasida) */
  window.__shot = (name, state = {}) => {
    let pos, target;
    if (name.includes(':')) [pos, target] = name.split(':').map((p) => { const [x, y, z] = p.split('/').map(Number); return [x, z, -y]; });
    else { const s = room.spots.find((v) => v.name === name); if (!s) return { error: `spot yo'q: ${name}; bor: ${info.spots.join(', ')}` }; ({ pos, target } = s); }
    camera.position.set(...pos); camera.lookAt(...target); camera.updateMatrixWorld();
    const T = { lamp: state.lamp ?? 1, tv: state.tv ?? 0 }; if (state.curtain !== undefined) T.cur = state.curtain; else T.cur = room.meta.curtain;
    room.set(T);
    for (let i = 0; i < 2; i++) { pipe.update(1.3, 1, room); renderer.info.reset(); pipe.render(.016); }
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  };
  window.__info = info; window.__THREE = { room, camera, renderer };
}
main().catch((e) => { console.error(e.message || e); window.__info = { error: String(e.message || e) }; });
