// Qo'lga olinadigan buyumlar (hammasi kodda yasaladi). Model boshi: ostki markaz; yuzi +z.
// Har chaqiruvda yangi geometriya va material (core qo'ldagisini dispose qiladi); teksturalar umumiy.
import * as THREE from 'three';
import { BRAND } from '../config.js';

const textures = new Map();
export function canvasTexture(key, w, h, draw) {
  let t = textures.get(key);
  if (!t) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; textures.set(key, t);
  }
  return t;
}
export function disposeTextures() { for (const t of textures.values()) t.dispose(); textures.clear(); }

export const std = (color, roughness = .6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
export { add };
const lathe = (pts, seg = 22) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
/** burchaklari yumaloq quti (ostki yuzi y=0 da) */
export function slab(w, h, d, r = .006) {
  const s = new THREE.Shape(), x = w / 2 - r, z = d / 2 - r;
  s.absarc(x, z, r, 0, Math.PI / 2); s.absarc(-x, z, r, Math.PI / 2, Math.PI); s.absarc(-x, -z, r, Math.PI, Math.PI * 1.5); s.absarc(x, -z, r, Math.PI * 1.5, Math.PI * 2);
  const bevel = Math.min(h * .3, r * .5);
  return new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, bevel, 0);
}
function lumpy(geo, amount, fn) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, amount); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); return geo;
}

/** label - nomi; r - tag aylanasi radiusi; h - balandligi; use - 'eat' | 'drink' | 'read' | 'phone' | 'dry' | 'wash' | 'tv' */
export const ITEMS = {
  remote: { label: 'Pult', r: .07, h: .022, use: 'tv', build(g) {
    add(g, slab(.048, .02, .17, .018), std(0x15161a, .35));
    const key = std(0xb9bec8, .5);
    for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++) add(g, new THREE.CylinderGeometry(.0042, .0042, .004, 8), key, j * .012, .021, -.01 + i * .017);
    add(g, new THREE.CylinderGeometry(.006, .006, .005, 10), std(0xd8352a, .4), 0, .021, -.062);
  } },
  cup: { label: 'Finjon', r: .048, h: .095, use: 'drink', sips: 3, build(g, { fill }) {
    add(g, lathe([[0, 0], [.03, 0], [.038, .01], [.042, .095], [.037, .095], [.034, .012], [0, .012]]), std(0xf4efe6, .18, 0, { side: THREE.DoubleSide }));
    add(g, new THREE.TorusGeometry(.025, .007, 8, 16, Math.PI), std(0xf4efe6, .18), .041, .05, 0).rotation.z = -Math.PI / 2;
    const tea = add(g, new THREE.CircleGeometry(.0355, 20).rotateX(-Math.PI / 2), std(0x8a4a1c, .08), 0, .02 + .062 * fill, 0);
    tea.visible = fill > 0; g.userData.liquid = tea; g.userData.setFill = (f) => { tea.visible = f > .01; tea.position.y = .02 + .062 * f; };
  } },
  apple: { label: 'Olma', r: .042, h: .078, use: 'eat', sips: 3, build(g) {
    const geo = lumpy(new THREE.SphereGeometry(.041, 22, 16), 1, (v) => { const k = Math.hypot(v.x, v.z) / .041; v.y *= .95; v.y -= Math.sign(v.y) * .007 * Math.pow(Math.max(0, 1 - k), 2); v.x *= v.y < 0 ? 1 + v.y * 2.2 : 1; v.z *= v.y < 0 ? 1 + v.y * 2.2 : 1; });
    add(g, geo, std(0xb8231c, .28), 0, .037, 0);
    add(g, new THREE.CylinderGeometry(.0016, .0022, .022, 6), std(0x5a3a1c, .8), .002, .075, 0).rotation.z = -.25;
    const leaf = add(g, new THREE.SphereGeometry(.01, 8, 6), std(0x3f7a24, .6), .013, .08, 0); leaf.scale.set(1.3, .18, .7); leaf.rotation.z = .4;
  } },
  orange: { label: 'Apelsin', r: .042, h: .08, use: 'eat', sips: 3, build(g) {
    const geo = lumpy(new THREE.SphereGeometry(.04, 26, 20), .0007, (v, a) => { v.multiplyScalar(1 + Math.sin(v.x * 900) * Math.sin(v.y * 800) * Math.sin(v.z * 850) * a * 25); });
    add(g, geo, std(0xf08a14, .5), 0, .04, 0);
    add(g, new THREE.CylinderGeometry(.005, .006, .004, 7), std(0x4c6b22, .8), 0, .08, 0);
  } },
  book: { label: 'Kitob', r: .11, h: .034, use: 'read', build(g) {
    add(g, slab(.15, .007, .21, .003), std(0x1f3a63, .55));
    add(g, new THREE.BoxGeometry(.138, .02, .198), std(0xefe7d4, .9), .003, .017, 0);
    add(g, slab(.15, .007, .21, .003), std(0x1f3a63, .55), 0, .027, 0);
    add(g, new THREE.BoxGeometry(.008, .034, .21), std(0x1f3a63, .55), -.071, .017, 0);
    const title = canvasTexture('book', 192, 256, (x, w, h) => { x.fillStyle = '#1f3a63'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d9b36a'; x.lineWidth = 6; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = '#f1d79c'; x.textAlign = 'center'; x.font = 'bold 34px Georgia, serif'; x.fillText('TOSHKENT', w / 2, 96); x.font = 'italic 24px Georgia, serif'; x.fillText('hikoyalari', w / 2, 132); });
    add(g, new THREE.PlaneGeometry(.14, .2).rotateX(-Math.PI / 2), std(0xffffff, .55, 0, { map: title }), 0, .0345, 0);
  } },
  phone: { label: 'Telefon', r: .08, h: .01, use: 'phone', build(g) {
    add(g, slab(.074, .009, .152, .012), std(0x20232b, .25, .6));
    const scr = canvasTexture('phone', 128, 264, (x, w, h) => { const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1c3f8f'); gr.addColorStop(.6, '#8a4a9e'); gr.addColorStop(1, '#f0a06a'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '26px sans-serif'; x.fillText(BRAND.name, w / 2, 70); x.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 8; i++) x.fillRect(16 + (i % 4) * 26, 190 + Math.floor(i / 4) * 30, 18, 18); });
    add(g, new THREE.PlaneGeometry(.066, .142).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: scr, color: 0x999999 }), 0, .0096, 0);
  } },
  bottle: { label: 'Suv shishasi', r: .036, h: .23, use: 'drink', sips: 4, build(g, { fill }) {
    const water = add(g, new THREE.CylinderGeometry(.029, .029, .15, 16).translate(0, .075, 0), std(0x9fd4ff, .1, 0, { transparent: true, opacity: .4, depthWrite: false }), 0, .008, 0);
    add(g, lathe([[0, 0], [.03, 0], [.034, .012], [.031, .03], [.033, .05], [.033, .14], [.03, .165], [.013, .2], [.013, .215], [0, .215]]), std(0xd6ecff, .05, 0, { transparent: true, opacity: .3, depthWrite: false }));
    add(g, new THREE.CylinderGeometry(.015, .015, .018, 14), std(0x1f63c8, .4), 0, .222, 0);
    const label = canvasTexture('bottle', 256, 64, (x, w, h) => { x.fillStyle = '#1f63c8'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = 'bold 30px Georgia, serif'; x.fillText(BRAND.name, w * .25, 42); x.fillText(BRAND.name, w * .75, 42); });
    add(g, new THREE.CylinderGeometry(.0336, .0336, .045, 18, 1, true), std(0xffffff, .4, 0, { map: label }), 0, .1, 0);
    g.userData.setFill = (f) => { water.visible = f > .01; water.scale.y = Math.max(.01, f); }; g.userData.setFill(fill);
  } },
  plate: { label: 'Likopcha', r: .11, h: .022, build(g) {
    add(g, lathe([[0, .004], [.062, .002], [.07, 0], [.11, .02], [.108, .023], [.072, .009], [0, .009]], 30), std(0xf7f5f0, .12, 0, { side: THREE.DoubleSide }));
    add(g, new THREE.TorusGeometry(.1, .0022, 6, 40).rotateX(Math.PI / 2), std(0xc99b45, .3, .8), 0, .019, 0);
  } },
  towel: { label: 'Sochiq', r: .13, h: .075, use: 'dry', build(g) {
    const cloth = std(0xf2eee8, 1), stripe = std(0x5c87b8, 1);
    const wave = (w, h, d) => lumpy(slab(w, h, d, .016), .0022, (v, a) => { v.y += Math.sin(v.x * 70) * Math.sin(v.z * 95) * a; });
    add(g, wave(.26, .026, .19), cloth); add(g, wave(.255, .025, .185), cloth, 0, .025, 0); add(g, wave(.25, .024, .18), cloth, 0, .05, 0);
    add(g, new THREE.BoxGeometry(.028, .004, .178), stripe, .07, .075, 0);
  } },
  soap: { label: 'Sovun', r: .045, h: .028, use: 'wash', build(g) {
    add(g, new THREE.SphereGeometry(.014, 18, 12).scale(3, 1, 2), std(0xf2b6c4, .35), 0, .014, 0);
  } },
};

/** dunyodagi buyum (boshi - ostki markaz) */
export function buildItem(type, env, fill = 1) {
  const def = ITEMS[type], g = new THREE.Group();
  def.build(g, { fill });
  g.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.material.envMap = env || null; o.material.envMapIntensity = 1; } });
  return g;
}
/** qo'ldagi nusxa (boshi - ushlash nuqtasi: buyum o'rtasi) */
export function buildHeld(type, env, fill) {
  const def = ITEMS[type], wrap = new THREE.Group(), body = buildItem(type, env, fill);
  body.position.y = -def.h / 2;
  if (type === 'plate' || type === 'towel' || type === 'book') body.position.z = def.r * .5;
  wrap.add(body); wrap.userData.body = body; wrap.userData.type = type;
  return wrap;
}
