// Yaqin plandagi maysa: kamera atrofida haqiqiy o't tolalari (faqat yerga yaqin kameralarda).
import * as THREE from 'three';
import { rng, LAKE, lakeR } from '../config.js';
import { patch } from './shared.js';

export function buildGrass(L) {
  const R = rng(91), P = [], N = [], C = [], I = [];
  for (let b = 0; b < 18; b++) {
    const a = R() * Math.PI * 2, r = Math.sqrt(R()) * .28, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .035 + R() * .05, yaw = R() * Math.PI, w = .007 + R() * .004, lean = .02 + R() * .06, la = R() * Math.PI * 2;
    const sx = Math.cos(yaw) * w, sz = Math.sin(yaw) * w, st = P.length / 3, shade = .8 + R() * .5;
    for (let k = 0; k <= 2; k++) { const t = k / 2, wk = 1 - t * .9, ox = x + Math.cos(la) * lean * t * t, oz = z + Math.sin(la) * lean * t * t; P.push(ox - sx * wk, h * t, oz - sz * wk, ox + sx * wk, h * t, oz + sz * wk); for (let s = 0; s < 2; s++) { N.push(Math.cos(la) * .25, 1, Math.sin(la) * .25); const g = (.45 + .75 * t) * shade; C.push(.11 * g, .15 * g, .012 * g); } }
    for (let k = 0; k < 2; k++) { const o = st + k * 2; I.push(o, o + 1, o + 3, o, o + 3, o + 2); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I);
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }), { foliage: true, wind: [.025, .14], key: 'blade', emiK: 1.2, envK: .45 });
  const MAX = 4800, mesh = new THREE.InstancedMesh(geo, mat, MAX); mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const STEP = .46, last = new THREE.Vector3(1e9, 0, 0), lq = new THREE.Quaternion(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), T = new THREE.Vector3(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), .5);
  const hash = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
  function update(camera) {
    if (camera.position.y > 16) { mesh.count = 0; last.x = 1e9; return; }
    if (camera.position.distanceToSquared(last) < 2 && Math.abs(camera.quaternion.dot(lq)) > .9998) return;
    last.copy(camera.position); lq.copy(camera.quaternion);
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const RAD = 30, cx = camera.position.x, cz = camera.position.z; let n = 0;
    const i0 = Math.floor((cx - RAD) / STEP), i1 = Math.ceil((cx + RAD) / STEP), j0 = Math.floor((cz - RAD) / STEP), j1 = Math.ceil((cz + RAD) / STEP);
    for (let i = i0; i <= i1 && n < MAX; i++) for (let j = j0; j <= j1 && n < MAX; j++) {
      const x = (i + hash(i, j) - .5) * STEP, z = (j + hash(j, i + 7) - .5) * STEP, d = Math.hypot(x - cx, z - cz);
      if (d > RAD) continue; sph.center.set(x, .1, z); if (!fr.intersectsSphere(sph)) continue;
      if (d > 15 && hash(i + 3, j + 9) < (d - 15) / (RAD - 15)) continue;   // uzoqda siyraklashadi
      const lx = (x - LAKE.x) / (LAKE.rx + 2.5), lz = (z - LAKE.z) / (LAKE.rz + 2.5); if (Math.hypot(lx, lz) < lakeR(Math.atan2(lz, lx))) continue;
      if (!L.isGrass(x, z) || !L.isGrass(x + .3, z + .3) || !L.isGrass(x - .3, z - .3)) continue;
      const k = .8 + hash(i + 1, j) * .6;
      mesh.setMatrixAt(n++, M.compose(T.set(x, 0, z), Q.setFromAxisAngle(UP, hash(i, j + 5) * 6.28), S.set(k, k * (1 - Math.max(0, d - 21) / 12), k)));
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, update };
}
