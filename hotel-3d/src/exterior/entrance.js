// Mehmonxonaning kirish qismi: tosh portal, shisha fasad, aylanma eshik, yoritilgan foye, soyabon, zina, gilam.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRAND } from '../config.js';
import { textures } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { podiumXZ } from './layout.js';
import { sweep } from './ground.js';
import { modelProps } from './furniture.js';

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
  const granite = std({ map: tex('granite_c'), color: 0x8a847c, roughness: .28, metalness: .05 }, 'granite');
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
  add([box(2.7, .025, 3.7, 0, .31, 45.35), box(2.7, .025, 8.6, 0, .015, 52.1)], carpet);
  add([box(.08, .028, 8.6, -1.4, .016, 52.1), box(.08, .028, 8.6, 1.4, .016, 52.1)], brass);
  for (const s of [-1, 1]) { const zs = [48.6, 50.6, 52.6, 54.6]; for (const z of zs) G.brass.push(cylinder(.17, .14, .05, s * 1.85, 0, z, 16), cylinder(.028, .028, .95, s * 1.85, .04, z, 8), new THREE.SphereGeometry(.055, 10, 8).translate(s * 1.85, 1.03, z));
    for (let i = 0; i < 3; i++) add([new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(s * 1.85, .94, zs[i]), new V3(s * 1.85, .68, zs[i] + 1), new V3(s * 1.85, .94, zs[i + 1])), 12, .028, 6)], carpet); }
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
    const inMat = (map, color, key) => patch(new THREE.MeshBasicMaterial({ map, color, vertexColors: true }), { key: 'lobby' + key });
    const zb = 33, zf = 43.2, w = 27, d = zf - zb;
    add([baked(plane(w, d, 1.5, -Math.PI / 2, 0, 0, .31, zb + d / 2, 2.6), lights, .25)], inMat(tex('marble_c'), 0xd8cbb8, 'floor'));
    add([baked(plane(w, d, 1, Math.PI / 2, 0, 0, 6.25, zb + d / 2, 3), lights, .34)], inMat(null, 0xb8a892, 'ceil'));
    add([baked(plane(w, 6, 2, 0, 0, 0, 3.3, zb, 2.4), lights, .14), baked(plane(d, 6, 1.5, 0, Math.PI / 2, -w / 2, 3.3, zb + d / 2, 2.4), lights, .2), baked(plane(d, 6, 1.5, 0, -Math.PI / 2, w / 2, 3.3, zb + d / 2, 2.4), lights, .2)], inMat(tex('wood_c'), 0xc59a72, 'wall'));
    // yog'och reykalar, yoritilgan panel, qabulxona
    const slats = []; for (let x = -12.8; x <= 12.8; x += .42) { if (Math.abs(x) < 4.2) continue; slats.push(baked(box(.16, 5.9, .12, x, 3.25, zb + .1, 2), lights, .16)); }
    add(slats, inMat(tex('wood_c'), 0xa9805c, 'slat'));
    add([baked(plane(8, 5.2, 2, 0, 0, 0, 3.3, zb + .06, 3.2), lights, .9)], inMat(tex('marble_c'), 0xffe2bd, 'onyx'));
    const desk = [new THREE.CylinderGeometry(3.6, 3.6, 1.05, 40, 4, true, -.62, 1.24).translate(0, .82, 32.3)];
    add(desk.map((x) => baked(x, lights, .2)), inMat(tex('wood_c'), 0x8c6142, 'desk'));
    G.polished.push(new THREE.CylinderGeometry(3.72, 3.72, .09, 40, 1, true, -.63, 1.26).translate(0, 1.38, 32.3));
    G.light.push(new THREE.CylinderGeometry(3.64, 3.64, .045, 40, 1, true, -.6, 1.2).translate(0, .4, 32.3), new THREE.CylinderGeometry(3.66, 3.66, .03, 40, 1, true, -.6, 1.2).translate(0, 1.3, 32.3));
    for (const x of [-8.6, 8.6]) { add([baked(cylinder(.34, .34, 5.95, x, .3, 40.2, 24), lights, .24)], inMat(tex('marble_c'), 0xe8dccb, 'col')); G.brass.push(cylinder(.4, .4, .16, x, .3, 40.2), cylinder(.4, .4, .16, x, 6.08, 40.2)); }
    // qandil: halqalar va billur donalari
    const bead = new THREE.OctahedronGeometry(.055, 0), beads = [];
    for (const [r, y, n] of [[1.7, 5.0, 46], [1.15, 4.55, 34], [.62, 4.12, 22]]) { G.brass.push(new THREE.TorusGeometry(r, .03, 8, 48).rotateX(Math.PI / 2).translate(0, y, 39), cylinder(.008, .008, 6.2 - y, r, y, 39, 5), cylinder(.008, .008, 6.2 - y, -r, y, 39, 5)); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; for (let k = 0; k < 3; k++) beads.push([Math.cos(a) * r, y - .1 - k * .13 - (i % 2) * .06, 39 + Math.sin(a) * r, 1 - k * .2]); } }
    const bm = new THREE.InstancedMesh(bead, std({ color: 0x555555, emissive: new THREE.Color().setRGB(1, .84, .6), emissiveIntensity: 2.6, roughness: .1 }, 'bead'), beads.length), M = new THREE.Matrix4();
    beads.forEach(([x, y, z, s], i) => bm.setMatrixAt(i, M.makeScale(s, s * 1.8, s).setPosition(x, y, z))); bm.frustumCulled = false; g.add(bm);
    for (let x = -12; x <= 12; x += 3) for (const z of [34.6, 41.6]) G.light.push(cylinder(.1, .1, .02, x, 6.22, z, 10));
    G.strip.push(box(26, .05, .05, 0, 6.16, zb + .25), box(26, .05, .05, 0, .36, zb + .2));
    // yumshoq o'rindiqlar va stol
    const sofa = [], seat = (x, z, ry, w2) => { const parts = [box(w2, .38, .86, 0, .42, 0), box(w2, .55, .22, 0, .83, -.34), box(.2, .34, .86, -w2 / 2 + .1, .72, 0), box(.2, .34, .86, w2 / 2 - .1, .72, 0)]; for (const q of parts) { q.rotateY(ry); q.translate(x, .3, z); sofa.push(baked(q, lights, .22)); } };
    for (const s of [-1, 1]) { seat(s * 7, 38.4, 0, 2.2); seat(s * 7, 41.2, Math.PI, 2.2); seat(s * 9.2, 39.8, -s * Math.PI / 2, 1.0); G.polished.push(cylinder(.55, .55, .05, s * 7, .72, 39.8, 28)); G.brass.push(cylinder(.05, .05, .42, s * 7, .3, 39.8, 8), cylinder(.3, .3, .03, s * 7, .31, 39.8, 20)); }
    add(sofa, inMat(null, 0x8d6f58, 'sofa'));
    const plants = modelProps('veg-laurel-tree'), pots = [];
    for (const [x, z] of [[-11.4, 41.6], [11.4, 41.6], [-4.6, 34.6], [4.6, 34.6]]) { pots.push(cylinder(.34, .46, .62, x, .3, z, 20)); for (const p of plants) { const m = new THREE.Mesh(p.geometry, p.material); m.position.set(x, .7, z); m.scale.setScalar(.82); g.add(m); } }
    G.brass.push(...pots);
  }
  add(G.stone, stone); add(G.granite, granite); add(G.polished, polished); add(G.bronze, bronze); add(G.brass, brass); add(G.dark, darkMetal); add(G.soffit, soffit);
  add(G.light, lightM); add(G.strip, stripM); add(G.pane, paneM, 3);
  // yerdagi soyalar
  const sh = shadowMaterial(shadowTexture(), .6);
  for (const [x, z, w, d] of [[-12.4, 55.3, 1.6, 1.6], [12.4, 55.3, 1.6, 1.6], [-14.3, 45.3, 4.6, 2.6], [14.3, 45.3, 4.6, 2.6]]) { const q = new THREE.Mesh(flatQuad(), sh); q.scale.set(w, 1, d); q.position.set(x, z < 47.2 ? .32 : .02, z); g.add(q); }
  for (let i = -4; i <= 4; i++) warm.push([i * 2.75, 5.44, 51.9, 1, .8, .5, .35]);
  return { group: g, warm, update: (t) => upd.forEach((f) => f(t)) };
}
