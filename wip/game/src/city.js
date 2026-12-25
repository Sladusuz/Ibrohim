import * as THREE from 'three';
// Tashqi muhit: yer, o'simliklar, mashinalar, hayvonlar, jihozlar, kirish qismi va atrofdagi binolar.
import { PARK, rng } from './config.js';
import { Facades, facadeMaterial, roundRect, reflectionTexture } from './facade.js';
import { Glow } from './hotel.js';
import { uniforms, makeEnvironment, makeStreetEnvironment } from './exterior/shared.js';
import { loadAll, failed, textures } from './exterior/assets.js';
import { buildLayout, inLake, NEST, MALL, PAV } from './exterior/layout.js';
import { buildGround, GROUND_TEX } from './exterior/ground.js';
import { buildLights } from './exterior/lights.js';
import { buildVegetation, VEG_IDS } from './exterior/vegetation.js';
import { buildTraffic, CAR_IDS } from './exterior/traffic.js';
import { buildAnimals, ANIMAL_IDS } from './exterior/animals.js';
import { buildFurniture, PROP_IDS } from './exterior/furniture.js';
import { buildEntrance, ENTRANCE_TEX, ENTRANCE_IDS } from './exterior/entrance.js';
import { buildGrass } from './exterior/grass.js';
import { buildBuildings, BUILD_TEX } from './exterior/buildings.js';
import { buildPeople, PEOPLE_IDS } from './exterior/people.js';
export { inLake };
const CX = PARK.x, CZ = PARK.z, TAU = Math.PI * 2;

export async function buildCity({ noise, waterN, renderer }) {
  const g = new THREE.Group(), R = rng(11), glow = new Glow(), fx = new Facades(), fm = facadeMaterial(), upd = [];
  fm.uniforms.uN.value = noise;
  const msg = typeof document !== 'undefined' ? document.querySelector('#loadmsg') : null, msg0 = msg?.textContent;
  const ids = [...new Set([...VEG_IDS, ...CAR_IDS, ...ANIMAL_IDS, ...PROP_IDS, ...PEOPLE_IDS, ...ENTRANCE_IDS])];
  await loadAll(ids, { ...GROUND_TEX, ...ENTRANCE_TEX, ...BUILD_TEX }, (n, total) => { if (msg) msg.textContent = `Bog', ko'cha va hayvonlar tayyorlanmoqda… ${Math.round(n / total * 100)}%`; });
  if (msg) msg.textContent = msg0;
  if (failed.length) console.warn('yuklanmagan resurslar:', failed.join(', '));
  makeEnvironment(renderer);
  makeStreetEnvironment(renderer, reflectionTexture());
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
  const grass = part('maysa', () => buildGrass(L, noise));
  for (const x of [ground, veg, cars, animals, props, entrance]) if (x) g.add(x.isGroup ? x : x.group);
  if (grass) g.add(grass.mesh);
  if (entrance) lamps.push(...entrance.warm);
  const W1 = [1, .66, .30];
  // ============ BINOLAR ============
  // silueti turlicha minoralar: pog'onali, toj-shpilli, yumaloq, pahlu; tomida texnik jihozlar
  const roofKit = (x, z, w, d, h, rot, tall) => {
    const c = Math.cos(rot), s = Math.sin(rot), dark = { lit: 0, win: [0, 0], glow: [0, 0, 0] };
    fx.box(x, z, w + .7, d + .7, h, h + .7, rot, { ...dark, wall: [.20, .20, .24] });
    for (let i = 0, n = 2 + (R() * 4 | 0); i < n; i++) { const lx = (R() - .5) * w * .7, lz = (R() - .5) * d * .7; fx.box(x + lx * c + lz * s, z - lx * s + lz * c, 2 + R() * w * .16, 2 + R() * d * .16, h + .7, h + 1.6 + R() * 2.6, rot, { ...dark, wall: [.13 + R() * .1, .14 + R() * .1, .17 + R() * .1] }); }
    if (tall && R() < .6) { const ah = 6 + R() * 16; glow.tube([[x, h + .7, z], [x, h + ah, z]], .22, [.10, .11, .16]); lamps.push([x, h + ah + .3, z, 1.6, .08, .06, 1.2, false]); }
  };
  const ngon = (x, z, r, n, rot, stretch = 1) => Array.from({ length: n }, (_, i) => { const a = -i / n * TAU + rot; return [x + Math.cos(a) * r, z + Math.sin(a) * r * stretch]; });
  const tower = (x, z, w, d, h, rot, o, kind = R()) => {
    if (kind < .30) { fx.box(x, z, w, d, 0, h * .62, rot, { ...o, h: h * .62 }); fx.box(x, z, w * .78, d * .78, h * .62, h * .86, rot, { ...o, seed: o.seed + 1, h: h * .24 }); fx.box(x, z, w * .52, d * .52, h * .86, h, rot, { ...o, seed: o.seed + 2, h: h * .14 }); roofKit(x, z, w * .52, d * .52, h, rot, true); fx.box(x, z, w + .8, d + .8, h * .62, h * .62 + .8, rot, { lit: 0, win: [0, 0], wall: [.2, .2, .24] }); }
    else if (kind < .46) { const P = ngon(x, z, Math.min(w, d) * .62, 20, rot, 1); fx.prism(P, 0, h, { ...o, h }, { smooth: true }); fx.prism(ngon(x, z, Math.min(w, d) * .66, 20, rot), h, h + .8, { lit: 0, win: [0, 0], wall: [.22, .22, .27] }, { smooth: true }); fx.prism(ngon(x, z, Math.min(w, d) * .36, 12, rot), h + .8, h + 4.5, { ...o, seed: o.seed + 3, h: 3.7, lit: .5 }); roofKit(x, z, w * .3, d * .3, h + 4.5, rot, true); }
    else if (kind < .60) { fx.prism(ngon(x, z, w * .66, 8, rot + .39, d / w), 0, h, { ...o, h }); roofKit(x, z, w * .72, d * .72, h, rot, h > 50); }
    else if (kind < .74) { fx.box(x, z, w, d, 0, h, rot, { ...o, h }); fx.box(x, z, w * .7, d * .7, h, h + 5, rot, { ...o, seed: o.seed + 4, h: 5, lit: .6 }); glow.ledge([[x - w * .35, z + d * .35], [x + w * .35, z + d * .35], [x + w * .35, z - d * .35], [x - w * .35, z - d * .35]], h + 5, .25, .15, R() < .5 ? [.5, .7, 1.1] : [1.0, .62, .3], true); roofKit(x, z, w * .7, d * .7, h + 5.3, 0, true); }
    else { const c = Math.cos(rot), s = Math.sin(rot); fx.box(x, z, w, d * .62, 0, h, rot, { ...o, h }); fx.box(x + d * .36 * s, z + d * .36 * c, w * .62, d * .34, 0, h * .8, rot, { ...o, seed: o.seed + 5, h: h * .8 }); roofKit(x, z, w, d * .62, h, rot, h > 50); }
  };
  // oq panjarali osmono'par (3 pog'onali)
  const nst = { style: 2, lit: .26, cell: [2.6, 3.6], win: [.86, .84], wall: [.22, .27, .42], glow: [1, .65, .35] };
  f3(-10, 4, 18, 26, 136, 1); f3(8, 0, 20, 30, 166, 2); f3(-2, -10, 26, 14, 151, 3);
  function f3(x, z, w, d, h, s) { const X = NEST[0] + x, Z = NEST[1] + z; fx.box(X, Z, w, d, 8, h, 0, { ...nst, seed: s * .37, h: h - 8 }); fx.box(X, Z, w * .78, d * .78, h, h + 6, 0, { ...nst, seed: s, h: 6, lit: .6 }); roofKit(X, Z, w * .7, d * .7, h + 6, 0, false);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) glow.tube([[X + sx * w / 2, 8, Z + sz * d / 2], [X + sx * w / 2, h + 1.5, Z + sz * d / 2]], .06, [.22, .28, .45]); glow.ledge([[X - w / 2, Z + d / 2], [X + w / 2, Z + d / 2], [X + w / 2, Z - d / 2], [X - w / 2, Z - d / 2]], h, .35, .1, [.6, .7, 1.0], true); }
  glow.tube([[NEST[0] - 2.1, 10, NEST[1] + 17.2], [NEST[0] - 2.1, 136, NEST[1] + 17.2]], .1, [.7, .4, .2]);
  glow.tube([[NEST[0] + 8, 172, NEST[1]], [NEST[0] + 8, 192, NEST[1]]], .3, [.5, .55, .8]); lamps.push([NEST[0] + 8, 193, NEST[1], 1.8, .1, .1, 2.2, false]);
  // savdo markazi minoralari: ko'zgusimon shisha, nozik yorug' qovurg'alar
  const mt = { style: 9, lit: .1, cell: [1.6, 3.6], win: [.95, .9], wall: [.05, .07, .11] };
  { const X = MALL[0] - 6, Z = MALL[1] - 26; fx.box(X, Z, 30, 26, 15, 74, 0, { ...mt, seed: 2, h: 59, glow: [.16, .34, .95] }); fx.box(X - 3, Z, 22, 20, 74, 88, 0, { ...mt, seed: 6, h: 14, glow: [.16, .34, .95] }); roofKit(X - 3, Z, 22, 20, 88, 0, true); }
  { const X = MALL[0] - 12, Z = MALL[1] + 28; fx.prism(roundRect(28, 24, 9, 6).map(([x, z]) => [X + x, Z + z]), 15, 62, { ...mt, seed: 3, h: 47, glow: [.75, .5, .28] }, { smooth: true }); fx.prism(roundRect(20, 17, 7, 6).map(([x, z]) => [X + x, Z + z]), 62, 66, { ...mt, seed: 4, h: 4, glow: [.75, .5, .28] }, { smooth: true }); roofKit(X, Z, 14, 12, 66, 0, true); }
  // turar-joy halqasi: birinchi qator - haqiqiy geometriyali binolar (buildings.js)
  const lots = [];
  { const r0 = PARK.r + 34, n = 34; for (let i = 0; i < n; i++) { const t = (i + R() * .1) / n * TAU, w = TAU * r0 / n * (.82 + R() * .08), split = .38 + R() * .24, tx = -Math.sin(t), tz = Math.cos(t), x = CX + Math.cos(t) * r0, z = CZ + Math.sin(t) * r0;
    for (const [a, b] of [[-.5, -.5 + split], [-.5 + split, .5]]) { const c = (a + b) / 2 * w; lots.push({ x: x + tx * c, z: z + tz * c, t, w: (b - a) * w - .12, d: 13 + R() * 2, floors: 4 + (R() * 4 | 0), style: R() * 6 | 0 }); } } }
  // ikkinchi qator: turli uslubdagi uylar va idoralar
  const warmO = () => { const k = R(); return { style: 0, seed: R() * 40, lit: .2 + R() * .22, cell: [3.0 + R() * .9, 3.2], win: [.48 + R() * .2, .56 + R() * .1], wall: k < .4 ? [.34, .19, .13] : k < .65 ? [.42, .33, .23] : k < .85 ? [.24, .23, .24] : [.30, .17, .15], glow: [.9, .48 + R() * .12, .22] }; };
  const office = () => { const k = R(), st = k < .4 ? 7 : k < .72 ? 8 : 9; return { style: st, seed: R() * 90, lit: .12 + R() * .3, cell: st === 7 ? [1.5, 3.5] : st === 8 ? [1.8, 3.4] : [1.6, 3.6], win: [.9, .8], wall: R() < .5 ? [.20, .21, .25] : R() < .5 ? [.36, .31, .25] : [.10, .11, .14], glow: st === 9 ? [R() < .5 ? .25 : .8, .5, R() < .5 ? .9 : .35] : [.3, .3, .4] }; };
  { const r0 = PARK.r + 86, n = 46; for (let i = 0; i < n; i++) { const t = (i + R() * .2) / n * TAU, w = TAU * r0 / n * (.62 + R() * .2), x = CX + Math.cos(t) * r0, z = CZ + Math.sin(t) * r0, rot = Math.PI / 2 - t, h = 16 + R() * 18, o = R() < .6 ? warmO() : office();
    if (R() < .25) tower(x, z, w * .7, 17, h * 1.7, rot, o); else { fx.box(x, z, w, 15, 0, h, rot, { ...o, h }); roofKit(x, z, w, 15, h, rot, false); if (R() < .6) fx.box(x + Math.cos(t) * 3, z + Math.sin(t) * 3, w * .45, 9, h, h + 3.5 + R() * 6, rot, { ...o, seed: o.seed + 7, h: 8 }); } } }
  // minoralar va uzoq shahar
  const cool = () => ({ style: 0, seed: R() * 90, lit: .1 + R() * .26, cell: [2.8 + R() * 1.6, 3.3], win: [.56 + R() * .3, .55 + R() * .2], wall: [.075 + R() * .09, .08 + R() * .07, .11 + R() * .06], glow: [.7, .45, .25] });
  let cnt = 0; while (cnt < 1150) { const t = R() * TAU, q = R(), r = 385 + q ** 1.6 * 1500, x = CX + Math.cos(t) * r, z = CZ + Math.sin(t) * r; const hi = R() < (r < 700 ? .34 : .10), h = hi ? 45 + R() * R() * 120 : 12 + R() * 28, w = 16 + R() * 22; const gx = Math.round(x / 52.5) * 52.5 + 26 + (R() - .5) * 9, gz = Math.round(z / 41) * 41 + 20 + (R() - .5) * 8; if (Math.hypot(gx - CX, gz - CZ) < 372) continue; const o = hi ? (R() < .55 ? office() : cool()) : R() < .55 ? warmO() : R() < .7 ? cool() : office(), rot = r < 600 ? (R() - .5) * .25 : 0, d = 14 + R() * 16;
    if (r < 900) { if (hi) tower(gx, gz, w, d, h, rot, o); else { fx.box(gx, gz, w, d, 0, h, rot, { ...o, h }); roofKit(gx, gz, w, d, h, rot, false); } }
    else { fx.box(gx, gz, w, d, 0, h, 0, { ...o, h }); if (hi) fx.box(gx, gz, w * .6, d * .6, h, h + 3 + R() * 9, 0, { ...o, h: 8 }); }
    if (hi && R() < .4) lamps.push([gx, h + 8, gz, 1.5, .08, .06, 1.4, false]); cnt++; }
  // teleminora silueti
  { const x = 330, z = 1050; for (const k of [0, 1, 2]) { const t = k / 3 * TAU; glow.tube([[x + Math.cos(t) * 48, 0, z + Math.sin(t) * 48], [x + Math.cos(t) * 5, 96, z + Math.sin(t) * 5]], 1.6, [.25, .42, 1.1]); } glow.tube([[x, 0, z], [x, 210, z]], 4, [.22, .35, 1.0]); glow.tube([[x, 210, z], [x, 375, z]], 1.5, [1.1, .25, .3]); for (const y of [97, 108, 220]) glow.tube([[x - 13, y, z], [x + 13, y, z]], 2.4, [1.5, 1.0, .5]); lamps.push([x, 378, z, 2, .1, .1, 5, false]); }
  // savdo markazi va turar-joy minorasi podiumlari, park qahvaxonalari
  const built = part('binolar', () => buildBuildings({ lots, pavs: PAV.map(([x, z, r]) => [x, z, r + Math.PI]), blocks: [{ x: MALL[0], z: MALL[1], w: 72, d: 100, h: 15, violet: true }, { x: NEST[0], z: NEST[1], w: 50, d: 50, h: 8 }] }));
  if (built) { g.add(built.group); for (const p of built.lamps) lamps.push([...p, ...W1, .16, false]); }
  for (const [x, z] of PAV) lamps.push([x, 3.6, z, ...W1, .2, false]);
  const people = part('odamlar', () => buildPeople({ L, seats: built?.seats, benches: props?.benches }));
  if (people) g.add(people.group);
  // uzoqdagi chiroqlar gilami
  for (let i = 0; i < 7000; i++) { const t = R() * TAU, r = 700 + R() ** .8 * 3100, k = R(); lamps.push([CX + Math.cos(t) * r, 3 + R() * 14 + (r > 2000 ? R() * 22 : 0), CZ + Math.sin(t) * r, ...(k < .72 ? [1, .6, .28] : k < .9 ? [1, .85, .65] : [.6, .8, 1]), .5 + R() * 1.0, false]); }
  const fxm = fx.mesh(fm), glm = glow.mesh(); g.add(fxm, glm);
  // ko'l suvida aks etadigan narsalar (1-qatlam)
  for (const x of [fxm, glm, g.children[0]]) x?.traverse((o) => o.layers.enable(1));
  // birinchi halqa binolarining yengil nusxasi - faqat suv aksida ko'rinadi (1-qatlam)
  { const pr = new Facades(); for (const l of lots) pr.box(l.x, l.z, l.w, l.d, 0, l.floors * 3.15 + 4.2, -l.t + Math.PI / 2, { style: 0, seed: l.x, lit: .45, cell: [2.8, 3.15], win: [.5, .55], wall: [.3, .24, .2], glow: [1, .7, .4], h: l.floors * 3.15 + 4.2 });
    pr.box(MALL[0], MALL[1], 72, 100, 0, 15, 0, { style: 2, seed: 2, lit: .7, cell: [3.4, 5], win: [.86, .84], wall: [.3, .26, .22], glow: [1, .65, .35], h: 15 });
    const m = pr.mesh(fm); m.layers.set(1); g.add(m); }
  // daraxtlardan faqat impostorlar (yengil) aks etadi - byudjet uchun
  for (const k of Object.values(veg?.kinds || {})) if (k.cfg.kind === 'tree') k.far?.layers.enable(2);   // 2-qatlam: faqat past kamerada aksga qo'shiladi
  // shaderlarni yuklash paytida oldindan kompilyatsiya qilish (birinchi kadrda qotib qolmasin)
  if (msg) msg.textContent = 'Shaderlar tayyorlanmoqda…';
  try { const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); const done = renderer.compileAsync(g, new THREE.PerspectiveCamera()); renderer.setRenderTarget(prev); await done; rt.dispose(); } catch (e) { console.warn('oldindan kompilyatsiya bajarilmadi', e); }
  const size = new THREE.Vector2(); let last = null;
  return {
    group: g, lamps, facade: fm, parts: { veg, cars, animals, people, props, layout: L },
    update(t, dt, camera) {
      uniforms.uT.value = t; fm.uniforms.uT.value = t; upd.forEach((f) => f(t));
      const d = last === null ? 0 : Math.min(.1, Math.max(0, dt || 0)); last = t;
      if (!camera) return;
      renderer.getDrawingBufferSize(size); if (cars) cars.uH.value = size.y;
      veg?.update(camera); cars?.update(t, camera); animals?.update(d, camera); people?.update(d, camera); props?.update(camera); entrance?.update(t); grass?.update(camera);
    },
  };
}
export function lampPoints(list, uH) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n); list.forEach((l, i) => { p.set([l[0], l[1], l[2]], i * 3); c.set([l[3], l[4], l[5]], i * 3); s[i] = l[6]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH, uK: { value: 1 } },
    vertexShader: `attribute vec3 col; attribute float size; uniform float uH,uK; varying vec3 vC; void main(){ vec4 v=viewMatrix*vec4(position,1.); float d=-v.z; float s=uK*size*uH*projectionMatrix[1][1]*1.05/d; float m=max(uH/540.,1.); float k=min(1.,s/m); vC=col*(k*.8+.2)*exp(-d*.00045); v.xyz*=(1.-min(1.,.6/d)); gl_Position=projectionMatrix*v; gl_PointSize=clamp(s,m*1.5,uH*.12); }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*28.)*3.2+exp(-r*4.2)*.42*smoothstep(1.,.6,r); gl_FragColor=vec4(vC*a,1.); }` })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
