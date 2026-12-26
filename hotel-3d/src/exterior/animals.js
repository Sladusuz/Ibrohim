// Hayvonlar: yo'lakda yurayotgan itlar, mushuk, don cho'qiyotgan kaptarlar, ko'ldagi o'rdak va oqqushlar, osmondagi qushlar.
import * as THREE from 'three';
import { PHONE } from '../mobile.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { rng } from '../config.js';
import { models, staticParts } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { Track } from './layout.js';

export const ANIMAL_IDS = ['dog-shepherd', 'dog-shiba', 'dog-jackrussell', 'cat', 'pigeon', 'pigeon-rock', 'sparrow', 'seagulls', 'duck', 'duck-swim', 'swan-swim'].map((a) => `ani-${a}`);
const TAU = Math.PI * 2;

export function buildAnimals(L) {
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
  // hovuz (favvora yonidagi eng keng joy) va uning qirg'og'i
  const F = L.fountain, ca = Math.cos(F.a), sa = Math.sin(F.a), K = F.r;
  const lake = (u, v) => [F.x + u * ca - v * sa, F.z + u * sa + v * ca];           // u - hovuz bo'ylab, v - ko'ndalang
  /** (x,z) dan +-r ichidagi quruq joy */
  const dry = (x, z) => !L.inWater(x, z) && !L.inBuilding(x, z) && L.roadNear(x, z).d > .6;
  guard(() => walker('dog-shepherd', lane(8, 40, 58.6, 1.4), .5, { base: .41, s0: .1, shadow: 1.1 }));
  guard(() => walker('dog-shepherd', lane(-46, -14, 58.8, 1.4), .46, { base: .41, s0: .6, shadow: 1.1, s: .92 }));
  guard(() => walker('cat', [[36, 45.6], [40, 46.4], [44, 45.2], [42, 46.8], [38, 46.6]], .32, { base: .35, shadow: .7, s0: 0 }));
  guard(() => walker('cat', [[-40, 45.6], [-46, 47.2], [-52, 46], [-44, 45]], .3, { base: .35, shadow: .7 }));
  // ---- o'tirgan / turgan ----
  const at = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  guard(() => { spawn('dog-shiba', { x: 29.6, z: 50.6, ry: at(29.6, 50.6, 36, 65), clip: 'idle_sit', shadow: .75 }); spawn('dog-shiba', { x: -37.6, z: 53.5, ry: at(-37.6, 53.5, -32, 70), clip: 'idle_stand', shadow: .75 }); });
  guard(() => { still('dog-jackrussell', { x: 33.4, z: 52.2, ry: at(33.4, 52.2, 20, 66), shadow: .6 }); });
  // ---- kaptarlar: to'da-to'da ----
  const pigeons = [], threats = [], flockAt = [[24, 47.5, 2.4, 7], [-24, 47.5, 2.4, 5], [-64, 20, 2.0, 5], [0, 61.5, 2.6, 10], [-13, 58.5, 2.2, 8], [15, 58.8, 2.2, 8]];
  const wingGeo = new THREE.BufferGeometry(); wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .05, .2, 0, -.02, 0, 0, -.07], 3)); wingGeo.computeVertexNormals();
  const wingMat = new THREE.MeshBasicMaterial({ color: 0x6d7078, side: THREE.DoubleSide });
  for (const v of [1, -1]) { for (let k = K - 2; k < K + 40; k += 2) { const [x, z] = lake(6, v * k); if (dry(x, z) && dry(x + 2, z) && dry(x, z + 2)) { flockAt.push([x, z, 2.2, 6]); break; } } }
  for (const [cx, cz, r, n] of flockAt) {
    for (let i = 0; i < n; i++) guard(() => {
      const rock = false; const x = cx + (R() - .5) * r * 1.8, z = cz + (R() - .5) * r;
      if (rock) { still('pigeon-rock', { x, z, ry: R() * TAU, s: 1.15, shadow: .3 }); return; }
      const a = spawn('pigeon', { x, z, ry: R() * TAU, s: 1.05 + R() * .2, shadow: .34, clip: 'idle', tint: [1, .7, 1.25, .5, 1][i % 5] }); if (!a) return; a.far = 75;
      const p = { a, cx, cz, r, t: R() * 2, st: 'idle' }; pigeons.push(p);
      const wings = [1, -1].map((s) => { const w = new THREE.Mesh(wingGeo, wingMat); w.scale.x = s; w.position.y = .16; w.visible = false; a.root.add(w); return w; });
      let flap = R() * 6, away = 0;
      const near = (x, z, k) => threats.find((t) => Math.hypot(t.x - x, t.z - z) < t.r * k);
      a.step = (dt) => {
        const q = a.root.position;
        if (p.st !== 'fly') { const t = near(q.x, q.z, 1); if (t) { p.st = 'fly'; p.t = 0; away = Math.atan2(q.x - t.x, q.z - t.z) + (R() - .5) * 1.4; a.play('walk', 3); wings.forEach((w) => { w.visible = true; }); } }
        if (p.st === 'fly') { // ko'tarilib qochadi, xavf ketgach uyiga qaytib qo'nadi
          p.t += dt; flap += dt * 24; wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * Math.sin(flap) * 1.1; });
          const home = p.t > 3.5 && !near(p.cx, p.cz, 1.6), dx = p.cx - q.x, dz = p.cz - q.z, far = Math.hypot(dx, dz);
          if (home && far > .3) away = Math.atan2(dx, dz);
          a.root.rotation.y = away;
          const v = home ? Math.min(4, far * 1.5 + .5) : p.t < 3 ? 4.2 : 1.2; q.x += Math.sin(away) * v * dt; q.z += Math.cos(away) * v * dt;
          const to = home ? Math.min(3, far * .4) : 3 + r; q.y += Math.max(-2 * dt, Math.min((p.t < 1 ? 3.4 : 2) * dt, to - q.y));
          if (home && far <= .3 && q.y < .05) { q.y = 0; p.st = 'idle'; p.t = 1; a.play('idle'); wings.forEach((w) => { w.visible = false; }); }
          return;
        }
        if ((p.t -= dt) < 0) { const k = R(); p.st = k < .42 ? 'peck' : k < .78 ? 'walk' : 'idle'; p.t = 1.2 + R() * 2.8; a.play(p.st, p.st === 'walk' ? 1.6 : 1); if (p.st === 'walk') { const dx = p.cx - a.root.position.x, dz = p.cz - a.root.position.z; a.root.rotation.y = Math.hypot(dx, dz) > p.r * .7 ? Math.atan2(dx, dz) + (R() - .5) : R() * TAU; } }
        if (p.st === 'walk') { a.root.position.x += Math.sin(a.root.rotation.y) * .24 * dt; a.root.position.z += Math.cos(a.root.rotation.y) * .24 * dt; }
      };
    });
  }
  { // yerga sochilgan don
    const all = flockAt.reduce((t) => t + 60, 0), grain = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.016, 0), new THREE.MeshBasicMaterial({ color: 0xd9b45a }), all), m = new THREE.Matrix4();
    let n = 0; for (const [cx, cz, r] of flockAt) for (let i = 0; i < 60; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * .8; grain.setMatrixAt(n++, m.makeTranslation(cx + Math.cos(a) * d, .012, cz + Math.sin(a) * d)); }
    grain.frustumCulled = false; group.add(grain);
  }
  // ---- ko'l qushlari (suv sathi y=.07) ----
  const swim = (id, u, rx, rz, w, ph, s = 1) => guard(() => { const a = still(id, { s, shadow: 1.1 }); if (!a) return; let t = ph;
    a.step = (dt) => { t += dt * w; const [x, z] = lake(u + Math.cos(t) * rx, Math.sin(t) * rz), [x2, z2] = lake(u + Math.cos(t + .02 * Math.sign(w)) * rx, Math.sin(t + .02 * Math.sign(w)) * rz); if (!L.inWater(x, z)) return; a.root.position.set(x, .075 + Math.sin(t * 17 + ph) * .008, z); a.root.rotation.y = Math.atan2(x2 - x, z2 - z) + Math.sin(t * 9) * .08; }; a.step(0); });
  for (let i = 0; i < 5; i++) swim('duck-swim', K * .5 - i * .8, 6.5 + i * .5, 2.4 + i * .25, .085, i * .55, 1.1 + (i % 3) * .06);
  for (let i = 0; i < 4; i++) swim('duck-swim', -K * .7, 7 + i, 3 + i * .5, -.07, i * 1.3, 1.1);
  swim('swan-swim', K * .2, 5, 8, .055, 1.2, 1.15); swim('swan-swim', K * .22, 5.6, 8.4, .055, .75, 1.05); swim('swan-swim', -K * .3, 12, 7, -.04, 2.4, 1.15);
  // ---- osmondagi qushlar ----
  for (const [x, y, z, s, w] of [[F.x, 24, F.z, 1.0, .08], [F.x + 30, 17, F.z + 20, .85, -.11], [-60, 62, 60, 1.15, .05]]) guard(() => { const a = spawn('seagulls', { x, y, z, s, clip: 'fly' }); if (!a) return; let t = R() * TAU; a.r = 9 * s; a.far = 700;
    a.step = (dt) => { t += dt * w; a.root.position.set(x + Math.cos(t) * 14, y + Math.sin(t * 2.3) * 1.5, z + Math.sin(t) * 9); a.root.rotation.y = -t; }; a.step(0); });
  for (let i = 0; i < 4; i++) guard(() => { const a = spawn('sparrow', { clip: 'fly', s: 1.15 }); if (!a) return; let t = R() * TAU; const cx = [30, -34, 44, F.x][i], cz = [52, 56, 66, F.z][i], rr = 3 + i, y = 2.4 + i * .45;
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
      const vis = d < (a.far || 150) * (PHONE && !a.id.includes('gull') ? .45 : 1) && fr.intersectsSphere(sph);
      a.root.visible = vis;
      if (vis && a.mixer) { a.mixer.update(dt + (acc.get(a) || 0)); acc.set(a, 0); } else acc.set(a, ((acc.get(a) || 0) + dt) % 20);
    }
  }
  return { group, update, list, threats };
}
