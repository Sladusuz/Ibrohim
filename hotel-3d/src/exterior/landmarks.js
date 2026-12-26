// Mashhur binolar: oddiy prizma ustiga o'ziga xos qismlar (gumbaz, peshtoq, minora, ustunlar, peshlavha).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from './shared.js';

const PI = Math.PI;
const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

export function buildLandmarks({ list, gate }) {
  const group = new THREE.Group(), mats = new Map(), bins = new Map();
  const mat = (color, rough = .7, metal = .1, emi = 0) => {
    const k = `${color}|${rough}|${metal}|${emi}`;
    if (!mats.has(k)) { const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive: emi ? color : 0, emissiveIntensity: emi }); mats.set(k, patch(m, { key: 'land' })); }
    return mats.get(k);
  };
  const glow = (c, k = 1.8) => { const key = `g${c}|${k}`; if (!mats.has(key)) mats.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); return mats.get(key); };
  const put = (m, g, x, y, z, ry = 0) => { if (ry) g.rotateY(ry); g.translate(x, y, z); if (!bins.has(m)) bins.set(m, []); bins.get(m).push(g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()])); };
  const box = (m, w, h, d, x, y, z, ry = 0) => put(m, new THREE.BoxGeometry(w, h, d), x, y, z, ry);
  const cyl = (m, r0, r1, h, x, y, z, n = 24) => put(m, new THREE.CylinderGeometry(r0, r1, h, n), x, y, z);
  const dome = (m, r, sy, x, y, z, n = 28) => { const g = new THREE.SphereGeometry(r, n, 12, 0, PI * 2, 0, PI / 2); g.scale(1, sy, 1); put(m, g, x, y, z); };
  const sign = (text, w, h, x, y, z, ry, color = '#ffe9c0', bg = '#14100c') => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const q = c.getContext('2d');
    q.fillStyle = bg; q.fillRect(0, 0, c.width, c.height); q.fillStyle = color; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `700 ${Math.round(c.height * .6)}px Marcellus, Georgia, serif`; q.fillText(text, c.width / 2, c.height / 2, c.width - 40);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5) })); s.position.set(x, y, z); s.rotation.y = ry; group.add(s);
  };
  /** eng uzun tomon: markazi, yo'nalishi (ry: tashqariga qaragan) va uzunligi */
  const facade = (pts) => {
    let best = null;
    const area = pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!best || l > best.l) { const s = area > 0 ? 1 : -1, nx = s * (b[1] - a[1]) / l, nz = -s * (b[0] - a[0]) / l; best = { l, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, nx, nz, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, ry: Math.atan2(nx, nz) }; }
    }
    return best;
  };
  /** fasad koordinatasi: s - yon tomonga, d - tashqariga */
  const at = (f, s, d) => [f.x + f.tx * s + f.nx * d, f.z + f.tz * s + f.nz * d];

  for (const { name, pts, h, c } of list) {
    const f = facade(pts), [cx, cz] = c, area = Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    if (name === 'Orifjonboy Masjidi') {
      const brick = mat(0xc99a63, .9, 0), trim = mat(0xe8d5ae, .8, 0), tile = mat(0x119b9e, .25, .5), deep = mat(0x2a1a10, .9, 0), gold = mat(0xd9ab45, .3, .9);
      // peshtoq va ravoqli eshik
      const w = Math.min(9, f.l * .55), ph = h + 5, P = (s, d) => at(f, s, d);
      for (const s of [-1, 1]) { const [x, z] = P(s * (w / 2 - .9), .7); box(brick, 1.8, ph, 1.4, x, ph / 2, z, f.ry); const [gx, gz] = P(s * (w / 2 + .1), .7); cyl(trim, .28, .34, ph + .6, gx, (ph + .6) / 2, gz, 12); dome(tile, .42, 1.3, gx, ph + .6, gz, 12); }
      { const [x, z] = P(0, .7); box(brick, w - 3.4, ph - 6.4, 1.4, x, ph - (ph - 6.4) / 2, z, f.ry); box(tile, w, .9, 1.55, x, ph - .7, z, f.ry); box(trim, w + .2, .25, 1.7, x, ph + .1, z, f.ry); }
      { const [x, z] = P(0, .12), a = new THREE.Shape(), r = (w - 3.4) / 2; a.moveTo(-r, 0); a.lineTo(-r, 3.9); a.quadraticCurveTo(-r, 5.6, 0, 6.5); a.quadraticCurveTo(r, 5.6, r, 3.9); a.lineTo(r, 0); put(deep, new THREE.ShapeGeometry(a), x, 0, z, f.ry); const [dx, dz] = P(0, .18); box(mat(0x6b3f22, .6, .2), 1.9, 3.2, .1, dx, 1.6, dz, f.ry); const [lx, lz] = P(0, .4); box(glow(0xffc46a, 2), .3, .45, .3, lx, 4.6, lz, f.ry); }
      // gumbaz
      const r = Math.min(4.2, Math.sqrt(area) * .27);
      cyl(brick, r * 1.02, r * 1.08, 2.4, cx, h + 1.2, cz); cyl(tile, r * 1.04, r * 1.04, .5, cx, h + 2.2, cz);
      for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; box(glow(0xffd28a, 1.3), .25, .9, .1, cx + Math.cos(a) * r * 1.05, h + 1.15, cz + Math.sin(a) * r * 1.05, PI / 2 - a); }
      dome(tile, r, 1.25, cx, h + 2.4, cz); cyl(gold, .05, .1, 1.6, cx, h + 2.4 + r * 1.25 + .7, cz, 8); put(gold, new THREE.SphereGeometry(.22, 10, 8), cx, h + 2.4 + r * 1.25 + 1.2, cz);
      // minora
      const [mx, mz] = at(f, f.l / 2 + 1.2, -.6);
      cyl(brick, .8, 1.15, 15, mx, 7.5, mz); for (const y of [4, 9, 13.5]) cyl(tile, 1.16 - y * .024, 1.18 - y * .024, .5, mx, y, mz);
      cyl(trim, 1.25, .85, .7, mx, 15.3, mz); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; cyl(trim, .09, .09, 1.6, mx + Math.cos(a) * .75, 16.4, mz + Math.sin(a) * .75, 8); }
      cyl(glow(0xffc46a, 1.6), .35, .35, 1.2, mx, 16.3, mz, 12); dome(tile, 1, 1.35, mx, 17.2, mz, 16); cyl(gold, .03, .06, 1.1, mx, 19, mz, 8);
    } else if (name === 'Tashkent Planetarium') {
      const r = Math.sqrt(area / PI) * .72, shell = mat(0x9fb4d8, .22, .85);
      cyl(mat(0x2b3550, .5, .4), r * 1.04, r * 1.04, 1.2, cx, h + .6, cz, 40); dome(shell, r, .92, cx, h + 1.2, cz, 40);
      for (const [y, k] of [[h + 1.25, 1.05], [h + 1.2 + r * .46, .875]]) put(glow(0x4aa8ff, 2), new THREE.TorusGeometry(r * k * .99, .09, 6, 64).rotateX(PI / 2), cx, y, cz);
      for (let i = 0; i < 8; i++) put(mat(0x55678c, .4, .8), new THREE.TorusGeometry(r, .07, 5, 40, PI).scale(1, .92, 1), cx, h + 1.2, cz, i / 8 * PI);
      const [x, z] = at(f, 0, .25); sign('PLANETARIY', Math.min(11, f.l * .8), 1.3, x, h - 1.2, z, f.ry, '#bfe0ff', '#101a33');
    } else if (name === 'Hilton Tashkent City') {
      const band = mat(0xe6e2d8, .4, .4), dark = mat(0x222c3d, .15, .8);
      for (let y = 12; y < h; y += 10.65) for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); box(band, .18, .45, l + .3, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1])); }
      for (let s = -f.l / 2 + 2; s < f.l / 2 - 1; s += 4.2) { const [x, z] = at(f, s, .2); box(band, .22, h - 9, .4, x, 9 + (h - 9) / 2, z, f.ry); }
      { const [x, z] = at(f, 0, 2.4); box(dark, f.l * .7, .5, 4.6, x, 6.2, z, f.ry); for (let s = -f.l * .3; s <= f.l * .3; s += f.l * .2) { const [px, pz] = at(f, s, 4.3); cyl(band, .2, .2, 6, px, 3, pz, 12); const [gx, gz] = at(f, s, 2.4); box(glow(0xffd9a0, 2), .5, .06, .5, gx, 5.92, gz, f.ry); } }
      { const [x, z] = at(f, 0, .5); sign('HILTON TASHKENT CITY', Math.min(26, f.l * .85), 2.4, x, h + 1.4, z, f.ry, '#ffffff', '#10151f'); const [sx, sz] = at(f, 0, 4.75); sign('HILTON', 6, 1.1, sx, 6.2, sz, f.ry); }
    } else if (name === 'Оперный театр') {
      const stone = mat(0xe4d3b0, .8, 0), shade = mat(0xbfa57c, .85, 0), W = Math.min(26, f.l * .9), H = h - 2.5;
      { const [x, z] = at(f, 0, 1.7); box(shade, W + 1, .6, 3.8, x, .3, z, f.ry); box(stone, W + .6, 1.3, 3.6, x, H + .65, z, f.ry); }
      for (let i = 0; i <= 7; i++) { const [x, z] = at(f, -W / 2 + W / 7 * i, 2.9); cyl(stone, .42, .5, H - .6, x, .6 + (H - .6) / 2, z, 16); box(shade, 1.2, .35, 1.2, x, H - .15, z, f.ry); box(shade, 1.2, .35, 1.2, x, .75, z, f.ry); const [gx, gz] = at(f, -W / 2 + W / 7 * i, 1.4); box(glow(0xffcf8a, 1.7), .7, .08, .7, gx, H - .05, gz, f.ry); }
      { const tri = new THREE.Shape(); tri.moveTo(-W / 2 - .3, 0); tri.lineTo(0, 4); tri.lineTo(W / 2 + .3, 0); const [x, z] = at(f, 0, .2); put(stone, new THREE.ExtrudeGeometry(tri, { depth: 3.3, bevelEnabled: false }), x, H + 1.3, z, f.ry); const [sx, sz] = at(f, 0, 3.6); sign('OPERA VA BALET TEATRI', W * .7, 1.1, sx, H + .65, sz, f.ry, '#4a3418', '#e4d3b0'); }
    } else if (name === 'Tashkent City Mall') {
      const glass = mat(0x7fb6d6, .08, .7, .35), rib = mat(0xdfe4ea, .3, .8);
      const ax = f.tx, az = f.tz;
      for (const k of [-48, 0, 48]) {
        const x = cx + ax * k, z = cz + az * k; if (!inPoly(pts, x, z)) continue;
        cyl(rib, 15.4, 15.8, 1.4, x, h + .7, z, 40); dome(glass, 15, .52, x, h + 1.4, z, 32);
        for (let i = 0; i < 10; i++) put(rib, new THREE.TorusGeometry(15.05, .12, 5, 36, PI).scale(1, .52, 1), x, h + 1.4, z, i / 10 * PI);
        put(rib, new THREE.TorusGeometry(10.7, .12, 5, 48).rotateX(PI / 2), x, h + 1.4 + 15 * .52 * .7, z);
      }
      if (gate?.x !== undefined) {
        const nx = Math.sin(gate.yaw), nz = Math.cos(gate.yaw);
        sign('TASHKENT CITY MALL', 22, 2.6, gate.x - nx * 3.7, 7.6, gate.z - nz * 3.7, gate.yaw, '#ffffff', '#171224');
        // kirish oldida qizil yangi yil archalari
        for (const s of [-8, 8]) { const x = gate.x + nz * s - nx * 1.5, z = gate.z - nx * s - nz * 1.5; for (let i = 0; i < 6; i++) cyl(mat(0x9b0f22, .9, 0), .05, 1.5 - i * .2, 1.1, x, 1 + i * .68, z, 16); for (let i = 0; i < 40; i++) { const a = i * .9, r = 1.45 * (1 - i / 40) + .1; put(glow(0xffdc8a, 2.2), new THREE.SphereGeometry(.07, 5, 4), x + Math.cos(a) * r, .6 + i * .11, z + Math.sin(a) * r); } }
      }
    }
  }
  for (const [m, l] of bins) { const g = mergeGeometries(l); if (g) group.add(new THREE.Mesh(g, m)); for (const q of l) q.dispose(); }
  return { group };
}
