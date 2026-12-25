import * as THREE from 'three';
// Tashqi muhit: yer, o'simliklar, mashinalar, hayvonlar, jihozlar, kirish qismi va atrofdagi binolar.
import { PARK, rng } from './config.js';
import { Facades, facadeMaterial } from './facade.js';
import { Glow } from './hotel.js';
import { uniforms, makeEnvironment } from './exterior/shared.js';
import { loadAll, failed, textures } from './exterior/assets.js';
import { buildLayout, inLake, NEST, MALL, PAV } from './exterior/layout.js';
import { buildGround, GROUND_TEX } from './exterior/ground.js';
import { buildLights } from './exterior/lights.js';
import { buildVegetation, VEG_IDS } from './exterior/vegetation.js';
import { buildTraffic, CAR_IDS } from './exterior/traffic.js';
import { buildAnimals, ANIMAL_IDS } from './exterior/animals.js';
import { buildFurniture, PROP_IDS } from './exterior/furniture.js';
import { buildEntrance, ENTRANCE_TEX } from './exterior/entrance.js';
import { buildGrass } from './exterior/grass.js';
export { inLake };
const CX = PARK.x, CZ = PARK.z, TAU = Math.PI * 2;

export async function buildCity({ noise, waterN, renderer }) {
  const g = new THREE.Group(), R = rng(11), glow = new Glow(), fx = new Facades(), fm = facadeMaterial(), upd = [];
  fm.uniforms.uN.value = noise;
  const msg = typeof document !== 'undefined' ? document.querySelector('#loadmsg') : null, msg0 = msg?.textContent;
  const ids = [...new Set([...VEG_IDS, ...CAR_IDS, ...ANIMAL_IDS, ...PROP_IDS])];
  await loadAll(ids, { ...GROUND_TEX, ...ENTRANCE_TEX }, (n, total) => { if (msg) msg.textContent = `Bog', ko'cha va hayvonlar tayyorlanmoqda… ${Math.round(n / total * 100)}%`; });
  if (msg) msg.textContent = msg0;
  if (failed.length) console.warn('yuklanmagan resurslar:', failed.join(', '));
  makeEnvironment(renderer);
  const L = buildLayout(), lamps = L.lamps;
  uniforms.uE.value = L.tE;
  fm.uniforms.uStone.value = textures.get('stone_c');
  g.add(buildLights());
  const part = (name, fn) => { try { return fn(); } catch (e) { console.error(`tashqi qism yaratilmadi: ${name}`, e); return null; } };
  const ground = part('yer', () => buildGround(L, noise, waterN));
  const veg = part('o\'simliklar', () => buildVegetation(renderer, L));
  const cars = part('mashinalar', () => buildTraffic(L));
  const animals = part('hayvonlar', () => buildAnimals());
  const props = part('jihozlar', () => buildFurniture(L));
  const entrance = part('kirish', () => buildEntrance());
  const grass = part('maysa', () => buildGrass(L));
  for (const x of [ground, veg, cars, animals, props, entrance]) if (x) g.add(x.isGroup ? x : x.group);
  if (grass) g.add(grass.mesh);
  if (entrance) lamps.push(...entrance.warm);
  const W1 = [1, .66, .30];
  // ============ BINOLAR ============
  // oq panjarali osmono'par (3 pog'onali)
  const nst = { style: 2, lit: .30, cell: [2.6, 3.6], win: [.86, .84], wall: [.35, .4, .55], glow: [1, .65, .35] };
  f3(-10, 4, 18, 26, 136, 1); f3(8, 0, 20, 30, 166, 2); f3(-2, -10, 26, 14, 151, 3);
  function f3(x, z, w, d, h, s) { fx.box(NEST[0] + x, NEST[1] + z, w, d, 8, h, 0, { ...nst, seed: s * .37, h }); const X = NEST[0] + x, Z = NEST[1] + z; for (const sx of [-1, 1]) for (const sz of [-1, 1]) glow.tube([[X + sx * w / 2, 8, Z + sz * d / 2], [X + sx * w / 2, h + 1.5, Z + sz * d / 2]], .22, [.9, 1.0, 1.4]); glow.ledge([[X - w / 2, Z + d / 2], [X + w / 2, Z + d / 2], [X + w / 2, Z - d / 2], [X - w / 2, Z - d / 2]], h, .5, .1, [1.1, 1.2, 1.6], true); }
  glow.tube([[NEST[0] - 2.1, 10, NEST[1] + 17.2], [NEST[0] - 2.1, 136, NEST[1] + 17.2]], .3, [2.4, .4, .12]);
  glow.tube([[NEST[0] + 8, 166, NEST[1]], [NEST[0] + 8, 190, NEST[1]]], .3, [1.1, 1.2, 1.7]); lamps.push([NEST[0] + 8, 191, NEST[1], 1.8, .1, .1, 2.2, false]);
  fx.box(NEST[0], NEST[1], 50, 50, 0, 8, 0, { style: 0, seed: 4, lit: .8, cell: [4, 4], win: [.8, .75], wall: [.5, .33, .2], glow: [1.3, .75, .35] });
  // ko'k LED markaz
  fx.box(MALL[0], MALL[1], 72, 100, 0, 15, 0, { style: 5, seed: 8, lit: 1, cell: [6, 12], win: [.9, .8], wall: [.1, .08, .3], glow: [.4, .25, 1.2] });
  for (let i = 0; i < 24; i++) glow.quad([MALL[0] - 34, 15.1, MALL[1] - 47 + i * 4], [MALL[0] + 34, 15.1, MALL[1] - 47 + i * 4], [MALL[0] + 34, 15.1, MALL[1] - 46.8 + i * 4], [MALL[0] - 34, 15.1, MALL[1] - 46.8 + i * 4], [.25, .2, .9]);
  fx.box(MALL[0] - 6, MALL[1] - 26, 30, 26, 15, 82, 0, { style: 1, seed: 2, lit: 0, wall: [.02, .05, .2], glow: [.1, .3, 1] }); fx.box(MALL[0] - 12, MALL[1] + 28, 28, 24, 15, 58, 0, { style: 1, seed: 3, lit: 0, wall: [.02, .05, .2], glow: [.1, .3, 1] });
  // turar-joy halqasi: iliq yoritilgan
  const warmO = () => { const k = R(); return { style: 0, seed: R() * 40, lit: .26 + R() * .2, cell: [3.1 + R() * .6, 3.2], win: [.52 + R() * .15, .56], wall: k < .5 ? [.40, .22, .14] : k < .8 ? [.46, .33, .22] : [.34, .20, .17], glow: [1, .52 + R() * .1, .22] }; };
  for (let ringI = 0; ringI < 2; ringI++) { const r0 = PARK.r + 34 + ringI * 48, n = 34 + ringI * 8; for (let i = 0; i < n; i++) { const t = (i + R() * .15) / n * TAU, w = TAU * r0 / n * (.70 + R() * .12), h = (6 + (R() * 4 | 0) + ringI) * 3.2 + 1, x = CX + Math.cos(t) * r0, z = CZ + Math.sin(t) * r0, rot = Math.PI / 2 - t, o = warmO(); fx.box(x, z, w, 15, 0, h, rot, o);
    const c = Math.cos(rot), s = Math.sin(rot); for (const k of [-1, 0, 1]) { const X = k * w * .34, Z = -8.2; fx.box(x + X * c + Z * s, z - X * s + Z * c, w * .16, 2.4, 0, h + (k ? 0 : 2.2), rot, { ...o, seed: o.seed + k, lit: .5 }); }
    fx.box(x, z, w * .3, 6, h, h + 2.6, rot, { lit: 0, win: [0, 0], wall: [.12, .13, .18], glow: [.1, .1, .12] }); } }
  // minoralar va uzoq shahar
  const cool = () => ({ style: 0, seed: R() * 90, lit: .16 + R() * .24, cell: [2.8 + R() * 1.6, 3.3], win: [.66 + R() * .24, .62], wall: [.075 + R() * .06, .08 + R() * .05, .12 + R() * .05], glow: [.7, .45, .25] });
  let cnt = 0; while (cnt < 1150) { const t = R() * TAU, q = R(), r = 365 + q ** 1.6 * 1500, x = CX + Math.cos(t) * r, z = CZ + Math.sin(t) * r; const hi = R() < (r < 700 ? .34 : .10), h = hi ? 45 + R() * 75 : 14 + R() * 26, w = 18 + R() * 20; const gx = Math.round(x / 52.5) * 52.5 + 26, gz = Math.round(z / 41) * 41 + 20; if (Math.hypot(gx - CX, gz - CZ) < 352) continue; fx.box(gx, gz, w, 15 + R() * 14, 0, h, r < 600 ? (R() - .5) * .2 : 0, hi ? cool() : R() < .55 ? warmO() : cool()); if (hi && R() < .5) lamps.push([gx, h + 2, gz, 1.5, .08, .06, 1.4, false]); cnt++; }
  // teleminora silueti
  { const x = 330, z = 1050; for (const k of [0, 1, 2]) { const t = k / 3 * TAU; glow.tube([[x + Math.cos(t) * 48, 0, z + Math.sin(t) * 48], [x + Math.cos(t) * 5, 96, z + Math.sin(t) * 5]], 1.6, [.25, .42, 1.1]); } glow.tube([[x, 0, z], [x, 210, z]], 4, [.22, .35, 1.0]); glow.tube([[x, 210, z], [x, 375, z]], 1.5, [1.1, .25, .3]); for (const y of [97, 108, 220]) glow.tube([[x - 13, y, z], [x + 13, y, z]], 2.4, [1.5, 1.0, .5]); lamps.push([x, 378, z, 2, .1, .1, 5, false]); }
  // pavilyonlar
  for (const [x, z, r] of PAV) { fx.box(x, z, 15, 9, 0, 4.2, r, { style: 0, seed: x * .1, lit: .95, cell: [2.5, 4], win: [.9, .82], wall: [.35, .24, .15], glow: [1.2, .7, .3] }); fx.box(x, z, 18, 12, 4.2, 4.8, r, { lit: 0, win: [0, 0], wall: [.30, .36, .50], glow: [1, .6, .3] }); lamps.push([x, 4, z, ...W1, .2, false]); }
  // uzoqdagi chiroqlar gilami
  for (let i = 0; i < 7000; i++) { const t = R() * TAU, r = 700 + R() ** .8 * 3100, k = R(); lamps.push([CX + Math.cos(t) * r, 3 + R() * 14 + (r > 2000 ? R() * 22 : 0), CZ + Math.sin(t) * r, ...(k < .72 ? [1, .6, .28] : k < .9 ? [1, .85, .65] : [.6, .8, 1]), .5 + R() * 1.0, false]); }
  g.add(fx.mesh(fm), glow.mesh());
  const size = new THREE.Vector2(); let last = null;
  return {
    group: g, lamps, facade: fm, parts: { veg, cars, animals, layout: L },
    update(t, dt, camera) {
      uniforms.uT.value = t; fm.uniforms.uT.value = t; upd.forEach((f) => f(t));
      const d = last === null ? 0 : Math.min(.1, Math.max(0, dt || 0)); last = t;
      if (!camera) return;
      renderer.getDrawingBufferSize(size); if (cars) cars.uH.value = size.y;
      veg?.update(camera); cars?.update(t, camera); animals?.update(d, camera); props?.update(camera); entrance?.update(t); grass?.update(camera);
    },
  };
}
export function lampPoints(list, uH) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n); list.forEach((l, i) => { p.set([l[0], l[1], l[2]], i * 3); c.set([l[3], l[4], l[5]], i * 3); s[i] = l[6]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH },
    vertexShader: `attribute vec3 col; attribute float size; uniform float uH; varying vec3 vC; void main(){ vec4 v=viewMatrix*vec4(position,1.); float d=-v.z; float s=size*uH*projectionMatrix[1][1]*1.05/d; float m=max(uH/540.,1.); float k=min(1.,s/m); vC=col*(k*.8+.2)*exp(-d*.00045); v.xyz*=(1.-min(1.,.6/d)); gl_Position=projectionMatrix*v; gl_PointSize=clamp(s,m*1.5,uH*.12); }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*28.)*3.2+exp(-r*4.2)*.42*smoothstep(1.,.6,r); gl_FragColor=vec4(vC*a,1.); }` })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
