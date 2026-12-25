// Xona geometriyasi bo'yicha nur kesishmalari: uchburchaklar 25 sm lik kataklarga bo'linadi.
// Buyumlar qo'yiladigan yuzalar, otilgan narsaning uchishi va kameraning devordan o'tmasligi shunga tayanadi.
import * as THREE from 'three';
import { World } from './physics.js';

const CELL = .25;
const NO_CAM = /crystal|chrome|gold|silver|shade|bulb|dl_ring|brass|glass|hanger|socket|label|lamp_base/i;

/** model: xona GLB sahnasi; origin: xona guruhining dunyodagi o'rni; extra: qo'shimcha meshlar */
export function createGrid(model, origin, extra = []) {
  const meshes = [];
  model.updateWorldMatrix(true, true);
  model.traverse((o) => {
    if (!o.isMesh) return;
    let n = o; while (n.parent && n.parent !== model) n = n.parent;
    if (/^curtain|^emit_nd/.test(n.name)) return;
    meshes.push([o, !o.material.transparent && n.name !== 'emit' && !NO_CAM.test(o.material.name || '')]);
  });
  for (const o of extra) { o.updateWorldMatrix(true, true); o.traverse((m) => { if (m.isMesh) meshes.push([m, true]); }); }
  let total = 0;
  for (const [o] of meshes) total += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
  const T = new Float32Array(total * 9), cam = new Uint8Array(total), v = new THREE.Vector3();
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  let n = 0;
  for (const [o, block] of meshes) {
    const pos = o.geometry.attributes.position, ix = o.geometry.index, count = ix ? ix.count : pos.count;
    for (let i = 0; i < count; i += 3, n++) {
      cam[n] = block ? 1 : 0;
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(pos, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld).sub(origin);
        const a = [v.x, v.y, v.z];
        for (let d = 0; d < 3; d++) { T[n * 9 + k * 3 + d] = a[d]; if (a[d] < min[d]) min[d] = a[d]; if (a[d] > max[d]) max[d] = a[d]; }
      }
    }
  }
  const lo = min.map((m) => m - .01), size = max.map((m, d) => Math.max(1, Math.ceil((m + .01 - lo[d]) / CELL)));
  const [nx, ny, nz] = size, cells = nx * ny * nz, start = new Int32Array(cells + 1);
  const range = new Int32Array(6);
  const span = (t) => {
    for (let d = 0; d < 3; d++) {
      const a = T[t * 9 + d], b = T[t * 9 + 3 + d], c = T[t * 9 + 6 + d];
      range[d] = Math.floor((Math.min(a, b, c) - lo[d]) / CELL); range[d + 3] = Math.floor((Math.max(a, b, c) - lo[d]) / CELL);
    }
  };
  const each = (fn) => {
    for (let t = 0; t < n; t++) { span(t); for (let x = range[0]; x <= range[3]; x++) for (let y = range[1]; y <= range[4]; y++) for (let z = range[2]; z <= range[5]; z++) fn((x * ny + y) * nz + z, t); }
  };
  each((c) => { start[c + 1]++; });
  for (let c = 0; c < cells; c++) start[c + 1] += start[c];
  const list = new Int32Array(start[cells]), fill = start.slice(0, cells);
  each((c, t) => { list[fill[c]++] = t; });
  const seen = new Int32Array(n);
  let stamp = 0;

  /** a -> b kesmadagi birinchi urilish: {t: 0..1, nx, ny, nz} yoki null. camOnly - faqat kamerani to'sadiganlar */
  function cast(ax, ay, az, bx, by, bz, camOnly = false) {
    const o = [ax, ay, az], d = [bx - ax, by - ay, bz - az];
    stamp++;
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 3; k++) {
      const hi = lo[k] + size[k] * CELL;
      if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo[k] || o[k] > hi) return null; continue; }
      const u = (lo[k] - o[k]) / d[k], w = (hi - o[k]) / d[k];
      t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
    }
    if (t0 > t1) return null;
    const c = [0, 0, 0], step = [0, 0, 0], next = [1e9, 1e9, 1e9], delta = [1e9, 1e9, 1e9];
    for (let k = 0; k < 3; k++) {
      c[k] = Math.min(size[k] - 1, Math.max(0, Math.floor((o[k] + d[k] * t0 - lo[k]) / CELL)));
      if (Math.abs(d[k]) < 1e-9) continue;
      step[k] = d[k] > 0 ? 1 : -1; delta[k] = CELL / Math.abs(d[k]);
      next[k] = (lo[k] + (c[k] + (d[k] > 0 ? 1 : 0)) * CELL - o[k]) / d[k];
    }
    let best = 1.0000001, hit = -1;
    for (;;) {
      const cell = (c[0] * ny + c[1]) * nz + c[2];
      for (let i = start[cell]; i < start[cell + 1]; i++) {
        const t = list[i];
        if (seen[t] === stamp) continue;
        seen[t] = stamp;
        if (camOnly && !cam[t]) continue;
        const p = t * 9, e1x = T[p + 3] - T[p], e1y = T[p + 4] - T[p + 1], e1z = T[p + 5] - T[p + 2], e2x = T[p + 6] - T[p], e2y = T[p + 7] - T[p + 1], e2z = T[p + 8] - T[p + 2];
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-12 && det < 1e-12) continue;
        const sx = ax - T[p], sy = ay - T[p + 1], sz = az - T[p + 2], u = (sx * px + sy * py + sz * pz) / det;
        if (u < -1e-5 || u > 1.00001) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
        if (w < -1e-5 || u + w > 1.00001) continue;
        const tt = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (tt > 1e-5 && tt < best) { best = tt; hit = t; }
      }
      const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2);
      if (best <= next[k] || next[k] > t1) break;
      c[k] += step[k]; next[k] += delta[k];
      if (c[k] < 0 || c[k] >= size[k]) break;
    }
    if (hit < 0) return null;
    const p = hit * 9;
    const e1x = T[p + 3] - T[p], e1y = T[p + 4] - T[p + 1], e1z = T[p + 5] - T[p + 2], e2x = T[p + 6] - T[p], e2y = T[p + 7] - T[p + 1], e2z = T[p + 8] - T[p + 2];
    let mx = e1y * e2z - e1z * e2y, my = e1z * e2x - e1x * e2z, mz = e1x * e2y - e1y * e2x;
    const l = (Math.hypot(mx, my, mz) || 1) * (mx * d[0] + my * d[1] + mz * d[2] > 0 ? -1 : 1); // normal nurga qarshi
    return { t: best, nx: mx / l, ny: my / l, nz: mz / l };
  }
  /** (x, y, z) dan pastdagi birinchi yuza: {y, ny} yoki null */
  function down(x, y, z, depth = y + .5) { const h = cast(x, y, z, x, y - depth, z); return h && { y: y - depth * h.t, ny: h.ny }; }
  return { cast, down, triangles: n };
}

const OFF = [[0, 0, 0], [.12, 0, 0], [-.12, 0, 0], [0, .09, 0], [0, -.09, 0]];
/** yurish dunyosi: kamera nuri xona geometriyasiga ham uriladi (devor, shkaf, shiftdan o'tmaydi) */
export class RoomWorld extends World {
  constructor(grid, origin) { super(4); this.gridTri = grid; this.origin = origin; }
  cast(a, b) {
    const o = this.origin, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l;
    let best = 1;
    for (const [s, u] of OFF) {
      const h = this.gridTri.cast(a.x - o.x, a.y - o.y, a.z - o.z, b.x - o.x + rx * s, b.y - o.y + u, b.z - o.z + rz * s, true);
      if (h && h.t < best) best = h.t;
    }
    // ochiq eshik tabaqalari ham kamerani to'sadi: [hx, hz, ex, ez, balandlik]
    for (const [hx, hz, ex, ez, top] of this.leaves?.() || []) {
      const den = dx * ez - (b.z - a.z) * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((hx - a.x) * ez - (hz - a.z) * ex) / den, u = ((hx - a.x) * dz - (hz - a.z) * dx) / den;
      if (t > 0 && t < best && u >= -.05 && u <= 1.05 && a.y + (b.y - a.y) * t < top) best = t;
    }
    return best;
  }
}
