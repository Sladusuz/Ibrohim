// Ko'cha jihozlari: chiroq ustunlari, skameyka, urna, ustunchalar, vazalar (instansiyalab, masofa bo'yicha kesib).
import * as THREE from 'three';
import { PHONE } from '../mobile.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { staticParts } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { Track } from './layout.js';

export const PROP_IDS = ['veg-lamp', 'veg-bench', 'veg-bin-classic', 'veg-bollard', 'veg-planter-urn'];
const TAU = Math.PI * 2;

/** ko'rinadiganlarini yig'ib chizadigan instansiya guruhi */
export function makeCuller(group, reach = 1) {
  const sets = [], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), lp = new THREE.Vector3(1e9, 0, 0), lq = new THREE.Quaternion(); let lf = 0;
  function add(parts, xf, { maxDist = 260, radius = 2, cy = 1 } = {}) {
    if (!parts.length || !xf.length) return;
    const n = xf.length, src = new Float32Array(n * 16); xf.forEach((m, i) => m.toArray(src, i * 16));
    const attr = new THREE.InstancedBufferAttribute(src.slice(), 16); attr.setUsage(THREE.DynamicDrawUsage);
    const meshes = parts.map((p) => { const im = new THREE.InstancedMesh(p.geometry, p.material, n); im.instanceMatrix = attr; im.frustumCulled = false; group.add(im); return im; });
    sets.push({ src, attr, meshes, xf, maxDist: maxDist * reach, radius, cy });
  }
  function update(camera) {
    if (camera.position.distanceToSquared(lp) < .6 && Math.abs(camera.quaternion.dot(lq)) > .99995 && Math.abs(camera.fov - lf) < .5) return;
    lp.copy(camera.position); lq.copy(camera.quaternion); lf = camera.fov;
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    for (const s of sets) {
      let n = 0;
      for (let i = 0; i < s.xf.length; i++) {
        const e = s.xf[i].elements; sph.center.set(e[12], e[13] + s.cy, e[14]); sph.radius = s.radius;
        if (sph.center.distanceTo(camera.position) > s.maxDist || !fr.intersectsSphere(sph)) continue;
        s.attr.array.set(s.src.subarray(i * 16, i * 16 + 16), n++ * 16);
      }
      for (const im of s.meshes) im.count = n;
      if (n) { s.attr.clearUpdateRanges(); s.attr.addUpdateRange(0, n * 16); s.attr.needsUpdate = true; }
    }
  }
  return { add, update };
}

export function modelProps(id, tweak) {
  const s = staticParts(id); if (!s) return [];
  return s.parts.map((p) => { const m = p.material.clone(); m.metalness = Math.min(m.metalness, .6); if (m.map) m.map.anisotropy = 8; tweak?.(m, p); return { geometry: p.geometry, material: patch(m, { key: 'prop' + (m.alphaTest ? 'a' : '') + (m.normalMap ? 'n' : ''), emiK: .9 }) }; });
}

export function buildFurniture(L) {
  const group = new THREE.Group(), cull = makeCuller(group, PHONE ? .32 : .7);
  const M = (x, z, ry = 0, s = 1, y = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s));
  // ---------- ustunlar ----------
  const metal = patch(new THREE.MeshStandardMaterial({ color: 0x2a2c31, metalness: .6, roughness: .42 }), { key: 'pole', emiK: .5 });
  const glass = (c, k) => patch(new THREE.MeshStandardMaterial({ color: 0x222222, roughness: .3, emissive: new THREE.Color().setRGB(...c), emissiveIntensity: k }), { key: 'lampg' });
  const cyl = (r0, r1, h, y, seg = 10) => new THREE.CylinderGeometry(r1, r0, h, PHONE ? Math.min(6, seg) : seg).translate(0, y + h / 2, 0);
  const road = (() => {
    const arm = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 7.6, 0), new THREE.Vector3(0, 8.45, .25), new THREE.Vector3(0, 8.32, 1.55)), PHONE ? 4 : 10, .055, PHONE ? 4 : 6);
    const head = new THREE.SphereGeometry(.2, PHONE ? 7 : 12, PHONE ? 3 : 6, 0, TAU, 0, Math.PI / 2).scale(1.05, .55, 2.1).translate(0, 8.26, 1.72);
    const g = mergeGeometries([cyl(.13, .075, 7.7, 0), cyl(.2, .16, .5, 0), arm, head]);
    const lens = new THREE.CircleGeometry(.19, 12).rotateX(Math.PI / 2).scale(1, 1, 1.9).translate(0, 8.255, 1.72);
    return [{ geometry: g, material: metal }, { geometry: lens, material: glass([1, .82, .55], 4.5) }];
  })();
  const avenue = [
    { geometry: mergeGeometries([cyl(.09, .055, 4.6, 0), cyl(.17, .1, .45, 0), cyl(.075, .075, .06, 4.55), new THREE.ConeGeometry(.33, .16, 14).translate(0, 5.3, 0), cyl(.015, .015, .14, 5.37)]), material: metal },
    { geometry: cyl(.14, .24, .58, 4.62, 14), material: glass([1, .7, .36], 1.7) },
  ];
  const park = [
    { geometry: mergeGeometries([cyl(.07, .045, 3.3, 0), cyl(.13, .08, .3, 0), cyl(.19, .19, .05, 3.72), new THREE.ConeGeometry(.2, .1, 12).translate(0, 3.82, 0)]), material: metal },
    { geometry: cyl(.12, .155, .42, 3.31, 12), material: glass([1, .68, .34], 1.7) },
  ];
  const byType = (t) => L.posts.filter((p) => p.type === t).map((p) => M(p.x, p.z, p.ry));
  cull.add(road, byType('road'), { maxDist: 520, radius: 6, cy: 4 });
  cull.add(avenue, byType('avenue'), { maxDist: 420, radius: 3, cy: 2.7 });
  cull.add(park, byType('park'), { maxDist: 330, radius: 2.5, cy: 2 });
  const lantern = modelProps('veg-lamp', (m) => { if (/bulb/i.test(m.name)) m.emissiveIntensity = 1.7; });
  cull.add(lantern.length ? lantern : avenue, byType('lantern'), { maxDist: 320, radius: 3, cy: 2 });
  // ---------- skameyka, urna ----------
  const benches = [], bins = [], sitAt = [];
  const bench = (x, z, tx, tz, bin = true) => { const ry = Math.atan2(tx - x, tz - z);
    // ustun/chiroq ustiga tushib qolmasin: skameyka yon tomonga suriladi (urna ham hisobda)
    for (let k = 1; k <= 8 && L.posts.some((p) => [0, .7, -.7, 1.35].some((u) => Math.hypot(x + Math.cos(ry) * u - p.x, z - Math.sin(ry) * u - p.z) < .75)); k++) { const d = (k % 2 ? 1 : -1) * k * .55; x += Math.cos(ry) * d; z -= Math.sin(ry) * d; }
    benches.push(M(x, z, ry, 1.05)); sitAt.push({ x, z, ry }); if (bin) bins.push(M(x + Math.cos(ry) * 1.35, z - Math.sin(ry) * 1.35, ry)); };
  // xaritadagi skameykalar (amenity=bench): eng yaqin yo'lakka qaratiladi
  { const B = L.data.benches; for (let i = 0; i < B.length; i += 2) { const x = B[i], z = B[i + 1]; if (Math.hypot(x, z) > 600 || L.inBuilding(x, z) || L.inWater(x, z)) continue; const n = L.pathNear(x, z); const has = n.li >= 0 && Math.hypot(n.px - x, n.pz - z) > .2; bench(x, z, has ? n.px : x, has ? n.pz : z + 1, i % 6 === 0); } }
  // hovuz bo'yi va mehmonxona maydonidagi skameykalar
  if (L.lakeArea) new Track(L.lakeArea.o, true).each(34, (x, z, dx, dz) => { for (const s of [1, -1]) { const X = x - dz * 4.6 * s, Z = z + dx * 4.6 * s; if (!L.inWater(X, Z) && L.roadNear(X, Z).d > 2) { bench(X, Z, x, z, false); break; } } });
  for (const [x, z] of [[-44, 53], [44, 53], [-28, 48.6], [28, 48.6]]) bench(x, z, x, z + 5, true);
  cull.add(modelProps('veg-bench'), benches, { maxDist: 220, radius: 1.4, cy: .5 });
  cull.add(modelProps('veg-bin-classic'), bins, { maxDist: 170, radius: .8, cy: .4 });
  // ---------- yo'l chetidagi ustunchalar ----------
  const boll = [];
  for (let x = -26; x <= 26; x += 2.2) if (Math.abs(x) > 3.4) boll.push(M(x, 56.3));
  for (let x = -38; x <= 38; x += 2.9) boll.push(M(x, 60.6));
  // bekatlar (highway=bus_stop)
  { const st = [], lit = [], S = L.data.stops;
    for (let i = 0; i < S.length; i += 2) {
      const n = L.roadNear(S[i], S[i + 1]); if (n.li < 0 || n.d > 6 || Math.hypot(S[i], S[i + 1]) > 700) continue;
      const r = L.roads[n.li], side = ((S[i] - n.px) * -n.dz + (S[i + 1] - n.pz) * n.dx) >= 0 ? 1 : -1, off = (r.w / 2 + 1.9) * side;
      const x = n.px - n.dz * off, z = n.pz + n.dx * off; if (L.inBuilding(x, z) || L.roadNear(x, z, n.li).d < 1) continue;
      const ry = Math.atan2(n.dz * side, -n.dx * side); // ochiq tomoni yo'lga
      const put = (arr, g, lx, y, lz) => arr.push(g.translate(lx, y, lz).rotateY(ry).translate(x, 0, z));
      put(st, new THREE.BoxGeometry(4.4, .14, 1.7), 0, 2.55, 0); for (const sx of [-2.1, 2.1]) put(st, new THREE.BoxGeometry(.09, 2.5, .09), sx, 1.25, -.7);
      put(st, new THREE.BoxGeometry(4.3, .1, .45), 0, .48, -.4); put(lit, new THREE.BoxGeometry(4.0, 1.5, .05), 0, 1.45, -.72); put(lit, new THREE.BoxGeometry(3.8, .04, .12), 0, 2.46, .2);
    }
    if (st.length) group.add(new THREE.Mesh(mergeGeometries(st, false), metal), new THREE.Mesh(mergeGeometries(lit, false), glass([.55, .68, .9], .7))); }
  cull.add(modelProps('veg-bollard'), boll, { maxDist: 190, radius: .7, cy: .5 });
  // ---------- gulli vazalar ----------
  const urns = [];
  for (const x of [-30, 30]) urns.push(M(x, 49.5, 0, 1.1));
  for (const x of [-5.6, 5.6]) urns.push(M(x, 47.3, 0, 1.2));
  for (const x of [-12.4, 12.4]) urns.push(M(x, 47.6, 0, 1.05));
  cull.add(modelProps('veg-planter-urn'), urns, { maxDist: 240, radius: 1.2, cy: .7 });
  // soyalar
  const all = [...benches.map((m) => [m, 2.3, 1.2]), ...urns.map((m) => [m, 1.4, 1.4]), ...boll.map((m) => [m, .55, .55]), ...L.posts.filter((p) => p.type !== 'road').map((p) => [M(p.x, p.z), .9, .9])];
  const sh = new THREE.InstancedMesh(flatQuad(), shadowMaterial(shadowTexture(), .65), all.length); const S = new THREE.Vector3();
  all.forEach(([m, w, d], i) => { const c = m.clone().scale(S.set(w, 1, d)); c.elements[13] = .018; sh.setMatrixAt(i, c); }); sh.frustumCulled = false; group.add(sh);
  return { group, update: cull.update, benches: sitAt };
}
