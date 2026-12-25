// Hayvonlar: yo'lakda yurayotgan itlar, mushuk, don cho'qiyotgan kaptarlar, ko'ldagi o'rdak va oqqushlar, osmondagi qushlar.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { rng } from '../config.js';
import { models, staticParts } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { Track } from './layout.js';

export const ANIMAL_IDS = ['dog-shepherd', 'dog-shiba', 'dog-jackrussell', 'cat', 'pigeon', 'pigeon-rock', 'sparrow', 'seagulls', 'duck', 'duck-swim', 'swan-swim'].map((a) => `ani-${a}`);
const TAU = Math.PI * 2;

export function buildAnimals() {
  const R = rng(63), group = new THREE.Group(), list = [], mats = new Map(), shTex = shadowTexture();
  const shMat = shadowMaterial(shTex, .85), quad = flatQuad();
  // tint: patlari / juni rangi (bir xil hayvonlar "nusxa" bo'lib ko'rinmasin); atrofdagidan yorug' ko'rinmasin
  const mat = (m, tint = 1) => {
    const k = `${m.uuid}|${tint}`;
    if (!mats.has(k)) { const c = m.clone(); c.roughness = Math.max(.8, c.roughness ?? 1); c.metalness = 0; if (c.map) c.map.anisotropy = 4; if (Array.isArray(tint)) c.color.setRGB(...tint); else c.color.multiplyScalar(tint); mats.set(k, patch(c, { emiK: .7, envK: .6, key: 'ani' + (c.alphaTest ? 'a' : ''), mipBoost: c.alphaTest > 0 })); }
    return mats.get(k);
  };
  /** nusxa: {obj, mixer, actions} */
  function spawn(id, { x = 0, y = 0, z = 0, ry = 0, s = 1, shadow = 0, clip, speed = 1, tint = 1 } = {}) {
    const g = models.get(`ani-${id}`); if (!g) return null;
    const obj = SkeletonUtils.clone(g.scene); const root = new THREE.Group(); root.add(obj); root.position.set(x, y, z); root.rotation.y = ry; root.scale.setScalar(s);
    obj.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map((m) => mat(m, tint)) : mat(o.material, tint); o.frustumCulled = false; } });
    if (shadow) { const q = new THREE.Mesh(quad, shMat); q.scale.set(shadow * .55, 1, shadow * .8); q.position.y = .012 / s; root.add(q); }
    const a = { root, id, actions: {}, mixer: null, r: (id === 'seagulls' ? 8 : 1.2) * s, ts: speed };
    if (g.animations.length) { a.mixer = new THREE.AnimationMixer(obj); for (const c of g.animations) a.actions[c.name] = a.mixer.clipAction(c); }
    a.play = (name, ts = 1, fade = .35) => { const n = a.actions[name] || Object.values(a.actions)[0]; if (!n || a.cur === n) { if (n) n.timeScale = ts; return; } n.reset(); n.timeScale = ts; n.play(); if (a.cur) a.cur.crossFadeTo(n, fade, false); a.cur = n; };
    if (a.mixer) { a.play(clip, speed, 0); a.mixer.update(R() * 7); }
    group.add(root); list.push(a); return a;
  }
  // skeletsiz hayvonlar bitta InstancedMesh'da (chizish chaqiruvlari tejaladi)
  const flocks = new Map();
  function still(id, { x = 0, y = 0, z = 0, ry = 0, s = 1, shadow = 0, step = null } = {}) {
    if (!models.has(`ani-${id}`)) return null;
    if (!flocks.has(id)) flocks.set(id, []);
    const root = new THREE.Object3D(); root.position.set(x, y, z); root.rotation.y = ry; root.scale.setScalar(s);
    const a = { root, step, shadow }; flocks.get(id).push(a); return a;
  }
  const guard = (f) => { try { f(); } catch (e) { console.warn('hayvon joylashtirilmadi:', e); } };

  // ---- yo'lakda yurayotganlar ----
  const walker = (id, pts, speed, o = {}) => { const a = spawn(id, { clip: 'walk', shadow: o.shadow ?? 1, s: o.s ?? 1 }); if (!a) return; const tr = new Track(pts, true); a.play('walk', speed / (o.base ?? speed), 0); const out = [0, 0, 0, 0]; let s = (o.s0 ?? R()) * tr.length;
    a.step = (dt) => { s += dt * speed; tr.at(s, 0, out); a.root.position.set(out[0], o.y ?? 0, out[1]); a.root.rotation.y = Math.atan2(out[2], out[3]); }; a.step(0); };
  const lane = (x0, x1, z, w = 1.2) => [[x0, z], [(x0 + x1) / 2, z + .25], [x1, z], [x1 + Math.sign(x1 - x0), z + w / 2], [x1, z + w], [(x0 + x1) / 2, z + w - .3], [x0, z + w], [x0 - Math.sign(x1 - x0), z + w / 2]];
  guard(() => walker('dog-shepherd', lane(4, 34, 69.2, 1.6), .5, { base: .41, s0: .1, shadow: 1.1 }));
  guard(() => walker('dog-shepherd', lane(-44, -12, 84.2, 1.8), .46, { base: .41, s0: .6, shadow: 1.1, s: .92 }));
  guard(() => walker('dog-shepherd', [[52, 193], [44, 197], [34, 200.5], [24, 201.8], [24, 203.4], [35, 202.6], [46, 199], [54, 195]], .44, { base: .41, s0: .2, shadow: 1.1 }));
  guard(() => walker('cat', [[21, 79.6], [23.5, 80.4], [27, 79.2], [30, 80.5], [28, 82.2], [23, 82]], .32, { base: .35, shadow: .7, s0: 0 }));
  guard(() => walker('cat', [[-9, 71.6], [-16, 72.2], [-24, 71.4], [-18, 70.7]], .3, { base: .35, shadow: .7 }));
  guard(() => walker('duck', [[24.5, 194.6], [21, 196], [17, 196.4], [19, 197.6], [25, 196.4]], .22, { base: .3, shadow: .5, s0: .1 }));
  // ---- o'tirgan / turgan ----
  const at = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  guard(() => { spawn('dog-shiba', { x: 19.6, z: 80.6, ry: at(19.6, 80.6, 26, 95), clip: 'idle_sit', shadow: .75 }); spawn('dog-shiba', { x: -7.6, z: 93.5, ry: at(-7.6, 93.5, -2, 100), clip: 'idle_stand', shadow: .75 }); });
  guard(() => { still('dog-jackrussell', { x: 33.4, z: 80.2, ry: at(33.4, 80.2, 20, 86), shadow: .6 }); still('dog-jackrussell', { x: 39.5, z: 199.4, ry: at(39.5, 199.4, 55, 210), shadow: .6, s: 1.05 }); });
  // ---- kaptarlar: to'da-to'da ----
  const pigeons = [];
  for (const [cx, cz, r, n] of [[16.5, 80, 2.4, 8], [-4, 89, 2.4, 5], [41, 200.5, 2.0, 5], [-2, 56.5, 1.6, 2]]) {
    for (let i = 0; i < n; i++) guard(() => {
      const rock = i % 5 === 3; const x = cx + (R() - .5) * r * 1.8, z = cz + (R() - .5) * r;
      if (rock) { still('pigeon-rock', { x, z, ry: R() * TAU, s: 1.15, shadow: .3 }); return; }
      const a = spawn('pigeon', { x, z, ry: R() * TAU, s: 1.05 + R() * .2, shadow: .34, clip: 'idle', tint: [1, .7, 1.25, .5, 1][i % 5] }); if (!a) return; a.far = 75;
      const p = { a, cx, cz, r, t: R() * 2, st: 'idle' }; pigeons.push(p);
      a.step = (dt) => {
        if ((p.t -= dt) < 0) { const k = R(); p.st = k < .42 ? 'peck' : k < .78 ? 'walk' : 'idle'; p.t = 1.2 + R() * 2.8; a.play(p.st, p.st === 'walk' ? 1.6 : 1); if (p.st === 'walk') { const dx = p.cx - a.root.position.x, dz = p.cz - a.root.position.z; a.root.rotation.y = Math.hypot(dx, dz) > p.r * .7 ? Math.atan2(dx, dz) + (R() - .5) : R() * TAU; } }
        if (p.st === 'walk') { a.root.position.x += Math.sin(a.root.rotation.y) * .24 * dt; a.root.position.z += Math.cos(a.root.rotation.y) * .24 * dt; }
      };
    });
  }
  // oq kaptarlar: yerda yuradi (uchish klipli model "havoda osilib" qolmasin)
  guard(() => { for (const [x, z] of [[13.2, 80.9], [-6.4, 87.4]]) { const a = spawn('pigeon', { x, z, ry: R() * TAU, s: 1.18, shadow: .34, clip: 'peck', tint: [3.2, 3.2, 3.3] }); if (!a) continue; a.far = 75; let t = R() * 3, st = 'peck'; a.step = (dt) => { if ((t -= dt) < 0) { st = st === 'peck' ? 'idle' : 'peck'; t = 1.5 + R() * 3; a.play(st); } }; } });
  // ---- ko'l qushlari ----
  const swim = (id, cx, cz, rx, rz, w, ph, s = 1) => guard(() => { const a = still(id, { s, shadow: 1.1 }); if (!a) return; let t = ph;
    a.step = (dt) => { t += dt * w; const x = cx + Math.cos(t) * rx, z = cz + Math.sin(t) * rz; a.root.position.set(x, -.345 + Math.sin(t * 17 + ph) * .008, z); a.root.rotation.y = Math.atan2(-Math.sin(t) * rx * Math.sign(w), Math.cos(t) * rz * Math.sign(w)) + Math.sin(t * 9) * .08; }; a.step(0); });
  for (let i = 0; i < 5; i++) swim('duck-swim', 27 - i * .8, 183.5 + (i % 2), 6.5 + i * .5, 2.4 + i * .25, .085, i * .55, 1.1 + (i % 3) * .06);
  for (let i = 0; i < 4; i++) swim('duck-swim', -30, 178, 7 + i, 3 + i * .5, -.07, i * 1.3, 1.1);
  swim('swan-swim', 36, 176, 5, 3, .055, 1.2, 1.15); swim('swan-swim', 36.6, 176.4, 5.6, 3.4, .055, .75, 1.05); swim('swan-swim', 8, 140, 12, 7, -.04, 2.4, 1.15);
  // ---- osmondagi qushlar ----
  for (const [x, y, z, s, w] of [[-4, 24, 160, 1.0, .08], [26, 17, 150, .85, -.11], [-60, 62, 60, 1.15, .05]]) guard(() => { const a = spawn('seagulls', { x, y, z, s, clip: 'fly' }); if (!a) return; let t = R() * TAU; a.r = 9 * s; a.far = 700;
    a.step = (dt) => { t += dt * w; a.root.position.set(x + Math.cos(t) * 14, y + Math.sin(t * 2.3) * 1.5, z + Math.sin(t) * 9); a.root.rotation.y = -t; }; a.step(0); });
  for (let i = 0; i < 4; i++) guard(() => { const a = spawn('sparrow', { clip: 'fly', s: 1.15 }); if (!a) return; let t = R() * TAU; const cx = [4, 12, 40, 44][i], cz = [86, 74, 80, 196][i], rr = 3 + i, y = 2.4 + i * .45;
    a.step = (dt) => { t += dt * .9 / rr * 4; a.root.position.set(cx + Math.cos(t) * rr, y + Math.sin(t * 3) * .5, cz + Math.sin(t) * rr * .6); a.root.rotation.y = Math.atan2(-Math.sin(t) * rr, Math.cos(t) * rr * .6); }; a.step(0); });

  // statik hayvonlarni instansiyalash
  const inst = []; let nSh = 0;
  for (const [id, items] of flocks) {
    const sp = staticParts(`ani-${id}`); if (!sp) continue;
    const meshes = sp.parts.map((p) => { const im = new THREE.InstancedMesh(p.geometry, mat(p.material), items.length); im.frustumCulled = false; if (id.endsWith('swim')) im.layers.enable(1); group.add(im); return im; });
    inst.push({ meshes, items }); nSh += items.length;
  }
  const stShadow = new THREE.InstancedMesh(quad, shMat, Math.max(1, nSh)); stShadow.frustumCulled = false; group.add(stShadow);
  const Ms = new THREE.Matrix4(), Sv = new THREE.Vector3();
  function updateStill(dt, camera) {
    let k = 0;
    for (const f of inst) {
      let n = 0;
      for (const a of f.items) {
        a.step?.(dt);
        sph.center.copy(a.root.position); sph.radius = 1.5;
        if (sph.center.distanceTo(camera.position) > 160 || !fr.intersectsSphere(sph)) continue;
        a.root.updateMatrix(); for (const im of f.meshes) im.setMatrixAt(n, a.root.matrix); n++;
        const sh = (a.shadow || .4) * .85; Ms.copy(a.root.matrix).scale(Sv.set(sh * .6, 1, sh)); Ms.elements[13] += .012; stShadow.setMatrixAt(k++, Ms);
      }
      for (const im of f.meshes) { im.count = n; im.instanceMatrix.needsUpdate = true; }
    }
    stShadow.count = k; stShadow.instanceMatrix.needsUpdate = true;
  }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), acc = new WeakMap();
  function update(dt, camera) {
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    updateStill(dt, camera);
    for (const a of list) {
      a.step?.(dt);
      sph.center.copy(a.root.position); sph.radius = a.r;
      const d = sph.center.distanceTo(camera.position);
      const vis = d < (a.far || 150) && fr.intersectsSphere(sph);
      a.root.visible = vis;
      if (vis && a.mixer) { a.mixer.update(dt + (acc.get(a) || 0)); acc.set(a, 0); } else acc.set(a, ((acc.get(a) || 0) + dt) % 20);
    }
  }
  return { group, update, list };
}
