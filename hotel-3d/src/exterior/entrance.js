// Mehmonxonaning kirish qismi: tosh portal, shisha fasad, aylanma eshik, yoritilgan foye, soyabon, zina, gilam.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRAND, rng } from '../config.js';
import { textures } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { podiumXZ } from './layout.js';
import { sweep } from './ground.js';
import { modelProps } from './furniture.js';

export const ENTRANCE_IDS = ['lob-sofa', 'lob-chair', 'lob-table', 'lob-lamp'];
export const ENTRANCE_TEX = { marble_c: { srgb: true }, wood_c: { srgb: true } };
const V3 = THREE.Vector3;

/** UV metrda bo'lgan quti (tekstura cho'zilmaydi) */
function box(w, h, d, x, y, z, tile = 1) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g.translate(x, y, z);
}
const cylinder = (r0, r1, h, x, y, z, seg = 24, open = false) => new THREE.CylinderGeometry(r1, r0, h, seg, 1, open).translate(x, y + h / 2, z);

/** foyedagi yumshoq yorug'lik: vertexlarga "pishiriladi" */
function baked(geo, lights, amb = .2) {
  const p = geo.attributes.position, n = geo.attributes.normal, c = new Float32Array(p.count * 3), v = new V3(), d = new V3(), nn = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i);
    let r = amb, g = amb * .92, b = amb * .84;
    for (const [lx, ly, lz, I, rad] of lights) { d.set(lx, ly, lz).sub(v); const q = d.lengthSq(); const k = I * (.35 + .65 * Math.max(0, d.normalize().dot(nn))) / (1 + q / (rad * rad)); r += k; g += k * .82; b += k * .6; }
    c.set([r, g, b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
/** bo'lakchalangan tekislik (pishirilgan yorug'lik ko'rinsin) */
const plane = (w, h, seg, rx, ry, x, y, z, tile = 1) => { const g = new THREE.PlaneGeometry(w, h, Math.ceil(w * seg), Math.ceil(h * seg)); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return g; };

export function buildEntrance() {
  const g = new THREE.Group(), warm = [], upd = [];
  const tex = (n) => textures.get(n);
  const std = (o, key, opts) => patch(new THREE.MeshStandardMaterial(o), { key: 'ent' + key, emiK: .75, ...opts });
  const phys = (o, key) => patch(new THREE.MeshPhysicalMaterial(o), { key: 'ent' + key, emiK: .7, envK: 1.6 });
  const stone = std({ map: tex('stone_c'), normalMap: tex('stone_n'), color: 0xd9c7ab, roughness: .72 }, 'stone');
  const granite = std({ map: tex('granite_c'), color: 0x8a847c, roughness: .28, metalness: .05 }, 'granite', { envK: .55 });
  const polished = std({ map: tex('granite_c'), color: 0x33302d, roughness: .14, metalness: .3 }, 'polish', { envK: 1.4 });
  const bronze = std({ color: 0x3a2c1e, roughness: .32, metalness: .85 }, 'bronze', { envK: 1.5 });
  const brass = std({ color: 0xc79a54, roughness: .26, metalness: .95, emissive: 0x241603 }, 'brass', { envK: 1.6 });
  const darkMetal = std({ color: 0x1c1b1c, roughness: .45, metalness: .7 }, 'dmetal');
  const soffit = std({ map: tex('wood_c'), color: 0xb98a62, roughness: .55, emissive: new THREE.Color(0x3a2210), emissiveMap: tex('wood_c') }, 'soffit');
  const lightM = std({ color: 0x111111, emissive: new THREE.Color().setRGB(1, .76, .46), emissiveIntensity: 3.2 }, 'light');
  const stripM = std({ color: 0x111111, emissive: new THREE.Color().setRGB(1, .7, .38), emissiveIntensity: 1.8 }, 'strip');
  const paneM = phys({ color: 0x1a2430, roughness: .03, metalness: .1, transparent: true, opacity: .16, depthWrite: false, clearcoat: 1, side: THREE.DoubleSide }, 'pane');
  const add = (geos, m, order = 0) => { if (!geos.length) return null; if (geos.some((x) => !x.index)) geos = geos.map((x) => (x.index ? x.toNonIndexed() : x)); const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos, false) : geos[0], m); mesh.renderOrder = order; g.add(mesh); return mesh; };
  const G = { stone: [], granite: [], polished: [], bronze: [], brass: [], dark: [], soffit: [], light: [], strip: [], pane: [] };

  // ---------- maydoncha va zina ----------
  G.granite.push(box(34, .3, 5.6, 0, .15, 44.4, 2.4), box(34, .15, .7, 0, .075, 47.55, 2.4));
  // ---------- tosh portal ----------
  for (const s of [-1, 1]) {
    G.stone.push(box(2.6, 8.4, 2.2, s * 14.3, 4.2, 44.2, 3));
    G.polished.push(box(2.75, .7, 2.35, s * 14.3, .65, 44.2, 2));
    G.strip.push(box(.09, 6.4, .05, s * 14.3 - .55, 4.1, 45.32), box(.09, 6.4, .05, s * 14.3 + .55, 4.1, 45.32));
    G.stone.push(box(2.85, .3, 2.45, s * 14.3, 8.55, 44.2, 3));
  }
  for (const s of [-1, 1]) G.stone.push(box(.5, 6.3, 1.9, s * 14.4, 3.15, 42.3, 3));
  G.stone.push(box(26.2, 1.95, 1.7, 0, 7.3, 43.9, 3), box(26.2, .22, 2.0, 0, 8.38, 43.95, 3));
  G.strip.push(box(26, .06, .05, 0, 6.36, 44.76));
  // ---------- shisha fasad ----------
  const zG = 43.45, H0 = .3, H1 = 6.3;
  for (let x = -12.96; x <= 12.97; x += 2.16) { if (Math.abs(x) < 2) continue; G.bronze.push(box(.09, H1 - H0, .16, x, (H0 + H1) / 2, zG)); }
  for (const y of [3.55, 6.28]) for (const s of [-1, 1]) G.bronze.push(box(11.0, .1, .18, s * 7.55, y, zG));
  for (const s of [-1, 1]) G.bronze.push(box(.16, H1 - H0, .24, s * 2.05, (H0 + H1) / 2, zG), box(11, .14, .2, s * 7.55, H0 + .07, zG));
  G.bronze.push(box(4.2, .16, .24, 0, 3.55, zG), box(4.2, .1, .2, 0, 6.28, zG));
  for (const s of [-1, 1]) G.pane.push(box(10.9, H1 - H0, .02, s * 7.55, (H0 + H1) / 2, zG - .03));
  G.pane.push(box(4.1, 2.65, .02, 0, 4.92, zG - .03));
  // yon eshiklar (ikki tavaqali)
  for (const c of [-5.4, 5.4]) {
    for (const x of [c - 1.08, c, c + 1.08]) G.brass.push(box(.07, 3.0, .08, x, H0 + 1.5, zG + .1));
    G.brass.push(box(2.23, .09, .09, c, H0 + 3.0, zG + .1), box(2.16, .16, .09, c, H0 + .08, zG + .1));
    for (const s of [-1, 1]) G.brass.push(cylinder(.025, .025, 1.0, c + s * .14, H0 + .75, zG + .2, 8), box(.04, .04, .1, c + s * .14, H0 + .82, zG + .15), box(.04, .04, .1, c + s * .14, H0 + 1.68, zG + .15));
  }
  // ---------- aylanma eshik ----------
  const DR = 1.75, DZ = 43.75;
  for (const a0 of [Math.PI * .27, Math.PI * 1.27]) { const c = new THREE.CylinderGeometry(DR, DR, 2.75, 20, 1, true, a0, Math.PI * .46).translate(0, H0 + 1.375, DZ); G.pane.push(c); for (const a of [a0, a0 + Math.PI * .46]) G.brass.push(cylinder(.05, .05, 2.75, Math.sin(a) * DR, H0, DZ + Math.cos(a) * DR, 10)); }
  G.bronze.push(cylinder(DR + .12, DR + .12, .38, 0, H0 + 2.75, DZ, 40)); G.brass.push(new THREE.TorusGeometry(DR + .13, .03, 8, 48).rotateX(Math.PI / 2).translate(0, H0 + 2.78, DZ));
  G.dark.push(cylinder(DR, DR, .03, 0, H0, DZ, 40));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; G.light.push(cylinder(.09, .09, .02, Math.sin(a) * 1.1, H0 + 2.73, DZ + Math.cos(a) * 1.1, 10)); }
  const rotor = new THREE.Group(); rotor.position.set(0, H0, DZ);
  { const fr = [], gl = []; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const w = DR - .12; const rot = (geo) => geo.rotateY(a); fr.push(rot(box(.05, 2.66, .06, w, 1.36, 0)), rot(box(w, .07, .06, w / 2, 2.66, 0)), rot(box(w, .14, .06, w / 2, .1, 0)), rot(box(w * .7, .04, .04, w / 2, 1.05, .07))); gl.push(rot(box(w, 2.6, .012, w / 2, 1.36, 0))); }
    fr.push(cylinder(.07, .07, 2.74, 0, 0, 0, 12));
    rotor.add(new THREE.Mesh(mergeGeometries(fr), brass), new THREE.Mesh(mergeGeometries(gl), paneM)); rotor.children[1].renderOrder = 3; }
  g.add(rotor); upd.push((t) => { rotor.rotation.y = -t * .42; });
  // ---------- soyabon ----------
  const CZ0 = 44.75, CZ1 = 56.2, CW = 27;
  G.dark.push(box(CW, .42, CZ1 - CZ0, 0, 5.82, (CZ0 + CZ1) / 2));
  G.bronze.push(box(CW + .25, .5, .18, 0, 5.72, CZ1), box(.18, .5, CZ1 - CZ0, -CW / 2 - .04, 5.72, (CZ0 + CZ1) / 2), box(.18, .5, CZ1 - CZ0, CW / 2 + .04, 5.72, (CZ0 + CZ1) / 2));
  G.strip.push(box(CW + .3, .05, .05, 0, 5.45, CZ1 + .09), box(.05, .05, CZ1 - CZ0, -CW / 2 - .15, 5.45, (CZ0 + CZ1) / 2), box(.05, .05, CZ1 - CZ0, CW / 2 + .15, 5.45, (CZ0 + CZ1) / 2));
  for (let x = -CW / 2 + .3; x < CW / 2 - .2; x += .36) G.soffit.push(box(.24, .1, CZ1 - CZ0 - .5, x + .1, 5.56, (CZ0 + CZ1) / 2, 1.6));
  for (let x = -11; x <= 11; x += 2.75) for (let z = 46.4; z <= 55; z += 2.8) { G.light.push(cylinder(.11, .11, .03, x, 5.49, z, 14)); G.brass.push(new THREE.TorusGeometry(.13, .018, 6, 18).rotateX(Math.PI / 2).translate(x, 5.49, z)); }
  for (const x of [-12.4, 12.4]) { const z = 55.3; G.polished.push(cylinder(.3, .28, 5.1, x, .3, z, 28)); G.brass.push(cylinder(.42, .34, .3, x, 0, z, 28), cylinder(.3, .42, .24, x, 5.3, z, 28), new THREE.TorusGeometry(.315, .025, 8, 32).rotateX(Math.PI / 2).translate(x, 1.1, z)); }
  // ---------- qizil gilam va to'siqlar ----------
  const carpet = std({ color: 0x5a0b10, roughness: .95 }, 'carpet');
  const red = [box(2.7, .025, 3.7, 0, .31, 45.35), box(2.7, .025, 8.6, 0, .015, 52.1)];
  add([box(.08, .028, 8.6, -1.4, .016, 52.1), box(.08, .028, 8.6, 1.4, .016, 52.1)], brass);
  for (const s of [-1, 1]) { const zs = [48.6, 50.6, 52.6, 54.6]; for (const z of zs) G.brass.push(cylinder(.17, .14, .05, s * 1.85, 0, z, 16), cylinder(.028, .028, .95, s * 1.85, .04, z, 8), new THREE.SphereGeometry(.055, 10, 8).translate(s * 1.85, 1.03, z));
    for (let i = 0; i < 3; i++) red.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(s * 1.85, .94, zs[i]), new V3(s * 1.85, .68, zs[i] + 1), new V3(s * 1.85, .94, zs[i + 1])), 12, .028, 6)); }
  add(red, carpet);
  // ---------- yozuv ----------
  { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const c = cv.getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff'; c.font = '168px Marcellus, Georgia, serif'; c.fillText(BRAND.name.toUpperCase().split('').join(' '), 512, 112); c.font = '38px "Instrument Sans Variable", sans-serif'; c.fillText(`H O T E L   ·   ${BRAND.sub.split('').join(' ')}`, 512, 225, 1000);
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 8;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), std({ map: t, color: 0x000000, emissive: new THREE.Color().setRGB(1, .72, .38), emissiveIntensity: 2.1, emissiveMap: t, alphaTest: .35, transparent: true }, 'sign')); sign.position.set(0, 7.3, 44.77); g.add(sign); }
  // ---------- bayroqlar ----------
  for (const s of [-1, 1]) { const x = s * 17.6, z = 55.6; G.dark.push(cylinder(.07, .045, 7.6, x, 0, z, 10), box(1.05, .05, .05, x + .5, 7.35, z)); G.brass.push(new THREE.SphereGeometry(.09, 10, 8).translate(x, 7.66, z));
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 512; const c = cv.getContext('2d'); const gr = c.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#12306a'); gr.addColorStop(1, '#0a1c42'); c.fillStyle = gr; c.fillRect(0, 0, 128, 512); c.fillStyle = '#e3c17e'; c.fillRect(8, 10, 112, 4); c.fillRect(8, 498, 112, 4); c.save(); c.translate(64, 256); c.rotate(-Math.PI / 2); c.font = '74px Marcellus, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(BRAND.name, 0, 2); c.restore();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    // ikki yuzli: orqa tomondan ham yozuv ko'zguda emas, to'g'ri o'qiladi
    const face = new THREE.PlaneGeometry(.95, 4.2, 6, 20), geo = mergeGeometries([face, face.clone().rotateY(Math.PI)], false); const bm = std({ map: t, roughness: .8, emissive: 0x333333, emissiveMap: t }, 'banner', { foliage: false });
    const fl = new THREE.Mesh(geo, bm); fl.position.set(x + .55, 5.2, z); g.add(fl);
    const base = geo.attributes.position.array.slice(); upd.push((tm) => { const a = geo.attributes.position; for (let i = 0; i < a.count; i++) { const y = base[i * 3 + 1], u = (2.1 - y) / 4.2; a.setZ(i, Math.sin(tm * 2.1 + y * 1.9 + s) * .09 * u); } a.needsUpdate = true; });
  }
  // ---------- podium vitrinasi romlari (yon va orqa tomonlar) ----------
  { const P = podiumXZ(240, .943); const posts = []; let acc = 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; acc += Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc > 2.6) { acc = 0; if (a[1] > 0 && Math.abs(a[0]) < 14.5) continue; posts.push([a, Math.atan2(b[0] - a[0], b[1] - a[1])]); } }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.2, 5.6, .12).translate(0, 2.8, 0), bronze, posts.length), M = new THREE.Matrix4();
    posts.forEach(([p, ry], i) => im.setMatrixAt(i, M.makeRotationY(ry).setPosition(p[0], 0, p[1]))); im.frustumCulled = false; g.add(im);
    // gorizontal romlar: old ochiqlikdan tashqarida
    const back = []; const start = P.findIndex((p, i) => p[1] > 0 && Math.abs(p[0]) >= 14 && Math.abs(P[(i + P.length - 1) % P.length][0]) < 14 && P[(i + P.length - 1) % P.length][1] > 0);
    for (let k = 0; k < P.length; k++) { const p = P[(Math.max(0, start) + k) % P.length]; if (p[1] > 0 && Math.abs(p[0]) < 14) break; back.push(p); }
    for (const [y, h] of [[.02, .4], [3.55, .1], [5.55, .2]]) G.bronze.push(sweep(back, [[-.12, y], [-.12, y + h], [.12, y + h], [.12, y], [-.12, y]]));
  }
  // ---------- foye ----------
  { const lights = [[-7, 5.2, 37.5, 1.0, 3.2], [7, 5.2, 37.5, 1.0, 3.2], [0, 5.3, 39, 1.25, 4], [-11, 5.2, 41, .55, 2.5], [11, 5.2, 41, .55, 2.5], [0, 2.2, 34.4, .8, 2.2]];
    const baskets = new Map(); // tekstura -> geometriyalar
    const lob = (list, map, color) => { const c = new THREE.Color(color); for (let g of list) { const a = g.attributes.color; for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * c.r, a.getY(i) * c.g, a.getZ(i) * c.b); for (const n of Object.keys(g.attributes)) if (!['position', 'uv', 'color'].includes(n)) g.deleteAttribute(n); if (g.index) g = g.toNonIndexed(); if (!baskets.has(map)) baskets.set(map, []); baskets.get(map).push(g); } };
    const zb = 33, zf = 43.2, w = 27, d = zf - zb;
    lob([baked(plane(w, d, 1.5, -Math.PI / 2, 0, 0, .31, zb + d / 2, 2.6), lights, .25)], tex('marble_c'), 0xd8cbb8);
    lob([baked(plane(w, d, 1, Math.PI / 2, 0, 0, 6.25, zb + d / 2, 3), lights, .34)], null, 0xb8a892);
    lob([baked(plane(w, 6, 2, 0, 0, 0, 3.3, zb, 2.4), lights, .14), baked(plane(d, 6, 1.5, 0, Math.PI / 2, -w / 2, 3.3, zb + d / 2, 2.4), lights, .2), baked(plane(d, 6, 1.5, 0, -Math.PI / 2, w / 2, 3.3, zb + d / 2, 2.4), lights, .2)], tex('wood_c'), 0xc59a72);
    // yog'och reykalar, yoritilgan panel, qabulxona
    const slats = []; for (let x = -12.8; x <= 12.8; x += .42) { if (Math.abs(x) < 4.2) continue; slats.push(baked(box(.16, 5.9, .12, x, 3.25, zb + .1, 2), lights, .16)); }
    lob(slats, tex('wood_c'), 0xa9805c);
    lob([baked(plane(8, 5.2, 2, 0, 0, 0, 3.3, zb + .06, 3.2), lights, .9)], tex('marble_c'), 0xffe2bd);
    // ---------- qabulxona: marmar old devor, tik yog'och qirralar, tosh stol usti, monitorlar ----------
    const DC = 32.3, arcG = (r, h, y, a0 = .62, seg = 48) => new THREE.CylinderGeometry(r, r, h, seg, 6, true, -a0, a0 * 2).translate(0, y, DC);
    lob([baked(arcG(3.6, 1.06, .84), lights, .34)], tex('marble_c'), 0xd9c9b0);
    const flutes = []; for (let a = -.6; a <= .601; a += .0285) flutes.push(baked(new THREE.CylinderGeometry(.036, .036, .74, 6, 4, true, -Math.PI / 2, Math.PI).rotateY(a).translate(Math.sin(a) * 3.62, .9, DC + Math.cos(a) * 3.62), lights, .2));
    lob(flutes, tex('wood_c'), 0x9a6c46);
    G.polished.push(new THREE.RingGeometry(3.22, 3.8, 56, 1, -Math.PI / 2 - .65, 1.3).rotateX(-Math.PI / 2).translate(0, 1.41, DC), arcG(3.8, .06, 1.38, .65));
    G.brass.push(arcG(3.625, .035, 1.29), arcG(3.625, .035, .49), arcG(3.64, .12, .37));
    G.light.push(arcG(3.66, .025, 1.33, .61), arcG(3.67, .025, .44, .61));
    for (const x of [-1.25, 1.25]) { const z = DC + 3.2; G.dark.push(box(.52, .32, .025, x, 1.66, z), box(.05, .1, .05, x, 1.47, z), box(.22, .012, .16, x, 1.43, z)); }
    for (const x of [-.25, .25]) G.brass.push(cylinder(.07, .05, .02, x * 8, 1.43, DC + 3.05, 12), cylinder(.008, .008, .28, x * 8, 1.44, DC + 3.05, 6)), G.light.push(cylinder(.09, .06, .07, x * 8, 1.7, DC + 3.05, 12));
    // orqa devorda mehmonxona nomi
    { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const c = cv.getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#6d4a1f'; c.font = '104px Marcellus, serif'; c.fillText(BRAND.name.toUpperCase().split('').join(' '), 256, 74, 500); c.fillRect(150, 138, 212, 3); // uzun nom sig'sin
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.12), patch(new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .2 }), { key: 'lobbyname' })); m.position.set(0, 3.9, zb + .09); g.add(m); }
    for (const x of [-8.6, 8.6]) G.brass.push(cylinder(.4, .4, .16, x, .3, 40.2), cylinder(.4, .4, .16, x, 6.08, 40.2));
    lob([-8.6, 8.6].map((x) => baked(cylinder(.34, .34, 5.95, x, .3, 40.2, 24), lights, .24)), tex('marble_c'), 0xe8dccb);
    // qandil: halqalar va billur donalari
    const bead = new THREE.OctahedronGeometry(.045, 0), beads = [];
    for (const [r, y, n] of [[1.7, 5.0, 46], [1.15, 4.55, 34], [.62, 4.12, 22]]) { G.brass.push(new THREE.TorusGeometry(r, .03, 8, 48).rotateX(Math.PI / 2).translate(0, y, 39), cylinder(.008, .008, 6.2 - y, r, y, 39, 5), cylinder(.008, .008, 6.2 - y, -r, y, 39, 5)); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; for (let k = 0; k < 4; k++) beads.push([Math.cos(a) * r, y - .08 - k * .11 - (i % 2) * .06, 39 + Math.sin(a) * r, 1 - k * .16]); } }
    const bm = new THREE.InstancedMesh(bead, std({ color: 0x8a7f70, emissive: new THREE.Color().setRGB(1, .8, .55), emissiveIntensity: .85, roughness: .08, metalness: .6 }, 'bead', { envK: 2 }), beads.length), M = new THREE.Matrix4();
    beads.forEach(([x, y, z, s], i) => bm.setMatrixAt(i, M.makeScale(s, s * 2.1, s).setPosition(x, y, z))); bm.frustumCulled = false; g.add(bm);
    for (let x = -12; x <= 12; x += 3) for (const z of [34.6, 41.6]) G.light.push(cylinder(.1, .1, .02, x, 6.22, z, 10));
    G.strip.push(box(26, .05, .05, 0, 6.16, zb + .25), box(26, .05, .05, 0, .36, zb + .2));
    // ---------- haqiqiy mebel: divan, kreslo, stol, torsher (yorug'lik vertexlarga pishiriladi) ----------
    { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384; const c = cv.getContext('2d'); c.fillStyle = '#5b1a20'; c.fillRect(0, 0, 512, 384); c.strokeStyle = '#c9a46a'; c.lineWidth = 6; c.strokeRect(20, 20, 472, 344); c.lineWidth = 2; c.strokeRect(36, 36, 440, 312);
      c.strokeStyle = 'rgba(222,190,130,.35)'; for (let x = 66; x < 460; x += 38) for (let y = 66; y < 330; y += 38) { c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 14, y); c.lineTo(x, y + 14); c.lineTo(x - 14, y); c.closePath(); c.stroke(); }
      const R = rng(12); for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,230,200'},.07)`; c.fillRect(R() * 512, R() * 384, 2, 2); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      lob([-7.4, 7.4].map((x) => { const q = new THREE.PlaneGeometry(5.4, 4, 16, 12).rotateX(-Math.PI / 2).translate(x, .322, 39.8); return baked(q, lights, .3); }), t, 0xffffff); }
    const by = new Map(), parts = new Map();
    const put = (id, x, z, ry, y = .31, sc = 1, amb = .38) => {
      if (!parts.has(id)) parts.set(id, modelProps(id));
      for (const p of parts.get(id)) {
        const q = p.geometry.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(ry).scale(new V3(sc, sc, sc)).setPosition(x, y, z));
        for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n);
        const m = p.material; if (!by.has(m)) by.set(m, []); by.get(m).push(baked(q, lights, amb));
      }
    };
    for (const s of [-1, 1]) {
      put('lob-sofa', s * 7.4, 38.2, 0); put('lob-table', s * 7.4, 39.8, s);
      put('lob-chair', s * 6.6, 41.5, Math.PI + s * .25); put('lob-chair', s * 8.3, 41.5, Math.PI - s * .25);
      put('lob-lamp', s * 9.4, 38.2, 0); G.light.push(cylinder(.19, .13, .2, s * 9.4, 1.83, 38.2, 14));
    }
    for (const [x, z] of [[-11.4, 41.6], [11.4, 41.6], [-4.6, 34.6], [4.6, 34.6]]) { G.brass.push(cylinder(.34, .46, .62, x, .3, z, 20)); put('veg-laurel-tree', x, z, x, .7, .82, .42); }
    for (const [m, geos] of by) add(geos, patch(new THREE.MeshBasicMaterial({ map: m.map, color: m.map ? 0xffffff : m.color, vertexColors: true, alphaTest: m.alphaTest, side: m.side }), { key: 'lobbyprop' + (m.alphaTest ? 'a' : '') }));
    // old oynadan ko'rinadigan yon galereyalardagi rasmlar
    for (const x of [-10.5, -6.2, 6.2, 10.5]) { G.brass.push(box(1.7, 2.2, .06, x, 3.2, zb + .2)); lob([baked(plane(1.54, 2.04, 3, 0, 0, x, 3.2, zb + .24, 1.6), lights, .5)], tex('marble_c'), [0x7d8fa6, 0xb98a62, 0x8aa08c, 0xa8767a][(x + 11) / 5.5 & 3]); }
    for (const [map, geos] of baskets) add(geos, patch(new THREE.MeshBasicMaterial({ map, vertexColors: true }), { key: 'lobby' + (map ? 'm' : '') }));
  }
  add(G.stone, stone); add(G.granite, granite); add(G.polished, polished); add(G.bronze, bronze); add(G.brass, brass); add(G.dark, darkMetal); add(G.soffit, soffit);
  add(G.light, lightM); add(G.strip, stripM); add(G.pane, paneM, 3);
  // yerdagi soyalar
  add([[-12.4, 55.3, 1.6, 1.6], [12.4, 55.3, 1.6, 1.6], [-14.3, 45.3, 4.6, 2.6], [14.3, 45.3, 4.6, 2.6]].map(([x, z, w, d]) => flatQuad().scale(w, 1, d).translate(x, z < 47.2 ? .32 : .02, z)), shadowMaterial(shadowTexture(), .6));
  for (let i = -4; i <= 4; i++) warm.push([i * 2.75, 5.44, 51.9, 1, .8, .5, .35]);
  return { group: g, warm, update: (t) => upd.forEach((f) => f(t)) };
}
