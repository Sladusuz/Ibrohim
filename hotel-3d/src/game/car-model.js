// Haydaladigan mashina modeli: tashqi sahnadagi to'liq (hi) modeldan haydovchi eshigi va old g'ildiraklar ajratiladi
// (ochiladi / buriladi), chiroqlar, to'xtash chiroqlari va haydovchi kabinasi (panel, rul, qo'llar) qo'shiladi.
import * as THREE from 'three';
import { createDents } from './car-dents.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uniforms } from '../exterior/shared.js';

/** o'lchovlar metrda, mashina o'qlarida: +z old, +x chap (haydovchi tomoni). door: eshik chizig'i (z, y), qavariq ko'pburchak */
export const CARS = {
  'sedan-a-hi': { label: 'Sedanga', w: .93, len: 4.86, kmh: 250, t0: 6.3, seat: { x: .4, y: .5, z: -.2 }, eye: { x: .39, y: 1.23, z: -.17 }, sill: .98, roof: 1.36, cowl: .93,
    door: [[-.17, .27], [.965, .27], [.965, .99], [.62, 1.2], [.24, 1.385], [-.27, 1.4], [-.27, 1]], xMin: [.56, .72], mirror: [.95, .86, 1.22, .45, 1.08], lamp: [.64, .84], head: [.66, .68], plate: [.84, .44] },
  'suv-a-hi': { label: 'Jipga', w: .98, len: 4.98, kmh: 250, t0: 6.1, seat: { x: .43, y: .74, z: -.16 }, eye: { x: .42, y: 1.49, z: -.13 }, sill: 1.2, roof: 1.62, cowl: 1.02,
    door: [[-.11, .36], [1, .36], [1, 1.2], [.56, 1.48], [.16, 1.625], [-.26, 1.65], [-.22, 1.2]], xMin: [.58, .76], mirror: [.99, 1.05, 1.4, .5, 1.1], lamp: [.68, 1.08], head: [.7, .9], plate: [1.02, .56] },
  'sport-hi': { label: 'Sport mashinaga', w: .93, len: 4.52, kmh: 306, t0: 3.6, seat: { x: .37, y: .36, z: -.36 }, eye: { x: .36, y: 1.08, z: -.36 }, sill: .92, roof: 1.19, cowl: .72,
    door: [[-.56, .3], [.7, .3], [.72, .96], [.32, 1.16], [.02, 1.235], [-.4, 1.235], [-.65, 1.17], [-.65, .94]], xMin: [.48, .68], mirror: [.9, .8, 1.14, .35, .8], lamp: [.6, .8], head: [.66, .66], plate: [.66, .36] },
};
// super-mashinalar: chaqirilganda yuklanadi (public/models/veh-*.glb, tools/models/supercars.json). open: salon ko'rinishida tom va oynalar yashiriladi
const hyper = (name, kmh, t0, o) => {
  const w = o.w, h = o.h, roof = h - .07, sill = o.sill ?? h - .32, sz = o.seatZ ?? -.18, cowl = o.cowl ?? .78;
  return { name, label: name, kmh, t0, w, len: o.len, open: true, seat: { x: .37, y: h - .8, z: sz }, eye: { x: .36, y: h - .12, z: sz }, sill, roof, cowl,
    door: [[sz - .28, .3], [sz + .95, .3], [sz + .97, sill + .04], [sz + .56, h - .1], [sz + .2, h - .02], [sz - .16, h - .02], [sz - .34, h - .1], [sz - .34, sill + .02]],
    xMin: [w - .45, w - .25], mirror: [w - .03, sill - .06, sill + .24, sz + .7, sz + 1.15], lamp: [w - .3, sill - .08], head: [w - .28, h * .5], plate: [h * .5, .3] };
};
export const SUPERCARS = ['chiron', 'agera', 'laferrari', 'sian', 'p1', 'gt3rs', 'ghost'];
Object.assign(CARS, {
  chiron: hyper('Bugatti Chiron', 420, 2.4, { w: 1.02, h: 1.2, len: 4.54 }),
  agera: hyper('Koenigsegg Agera RS', 447, 2.8, { w: 1.02, h: 1.14, len: 4.29 }),
  laferrari: hyper('Ferrari LaFerrari', 350, 2.6, { w: 1, h: 1.14, len: 4.7 }),
  sian: hyper('Lamborghini Sián', 355, 2.8, { w: 1.05, h: 1.14, len: 4.98 }),
  p1: hyper('McLaren P1 GTR', 350, 2.8, { w: .97, h: 1.14, len: 4.59 }),
  gt3rs: hyper('Porsche 911 GT3 RS', 310, 3.3, { w: .95, h: 1.3, len: 4.56, seatZ: -.36, cowl: .66 }),
  ghost: hyper('Rolls-Royce Ghost', 250, 4.9, { w: .99, h: 1.55, len: 5.4, seatZ: -.3, cowl: .9, sill: 1.1 }),
});
/** o'yindagi haydash formulasi (car.js: pedal, quti) bilan 0-100 vaqti - acc shu bo'yicha tanlanadi */
export const gearTops = (vmax) => [.2, .33, .48, .68, 1.03].map((k) => k * vmax);
function to100(acc, vmax) {
  const tops = gearTops(vmax), dt = 1 / 60;
  let v = 0, t = 0, gas = 0, gear = 0, shift = 0;
  for (; v < 100 / 3.6 && t < 20; t += dt) {
    gas = Math.min(1, gas + dt * 3); shift -= dt;
    if (shift <= 0 && gear < 4 && v > tops[gear] * .94) { gear++; shift = .28; }
    v += acc * gas * Math.max(0, 1 - (v / vmax) ** 2) * (shift > 0 ? .25 : 1) * (gear < 2 ? 1.12 : 1) * dt;
  }
  return t;
}
for (const c of Object.values(CARS)) {
  c.vmax = c.kmh / 3.6;
  let lo = 1, hi = 60;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (to100(m, c.vmax) > c.t0) lo = m; else hi = m; }
  c.acc = hi;
}
export const DOOR_OPEN = 1.05;

// ---------- geometriyani bo'lish ----------
/** har uchburchak: g'ildirak -> wl/wr, eshik chizig'i ichida -> door (chiziq bo'ylab qirqiladi), salon -> inner, qolgani body */
function splitGeometry(geo, cfg) {
  const names = Object.keys(geo.attributes).filter((n) => !geo.attributes[n].isInstancedBufferAttribute);
  const src = names.map((n) => geo.attributes[n]), extra = names.map(() => []);
  const P = geo.attributes.position, W = geo.attributes.aWheel, PBR = geo.attributes.aPBR, N = P.count;
  const idx = geo.index ? geo.index.array : [...Array(N).keys()];
  const out = { body: [], inner: [], door: [], wl: [], wr: [] };
  const mbox = new THREE.Box3();
  let added = 0;
  const addVertex = (tri, w) => {
    const pure = w.indexOf(1); if (pure >= 0 && w[(pure + 1) % 3] === 0 && w[(pure + 2) % 3] === 0) return tri[pure];
    src.forEach((a, k) => { for (let c = 0; c < a.itemSize; c++) extra[k].push(a.getComponent(tri[0], c) * w[0] + a.getComponent(tri[1], c) * w[1] + a.getComponent(tri[2], c) * w[2]); });
    return N + added++;
  };
  const emit = (list, tri, poly) => { if (poly.length < 3) return; const v = poly.map((p) => addVertex(tri, p.w)); for (let i = 1; i + 1 < v.length; i++) list.push(v[0], v[i], v[i + 1]); };
  const clip = (poly, a, b) => {
    const side = (p) => (b[0] - a[0]) * (p.y - a[1]) - (b[1] - a[1]) * (p.z - a[0]);
    const inn = [], outp = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], sp = side(p), sq = side(q);
      (sp >= 0 ? inn : outp).push(p);
      if ((sp >= 0) !== (sq >= 0)) {
        const t = sp / (sp - sq), m = { z: p.z + (q.z - p.z) * t, y: p.y + (q.y - p.y) * t, w: p.w.map((v, k) => v + (q.w[k] - v) * t) };
        inn.push(m); outp.push(m);
      }
    }
    return [inn, outp];
  };
  const zs = cfg.door.map((p) => p[0]), ys = cfg.door.map((p) => p[1]);
  const z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys), [mx, my0, my1, mz0, mz1] = cfg.mirror;
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    const x = (P.getX(tri[0]) + P.getX(tri[1]) + P.getX(tri[2])) / 3, y = (P.getY(tri[0]) + P.getY(tri[1]) + P.getY(tri[2])) / 3, z = (P.getZ(tri[0]) + P.getZ(tri[1]) + P.getZ(tri[2])) / 3;
    const wheel = W && tri.every((i) => W.getZ(i) > .5 && W.getZ(i) < 1.5);
    if (wheel) { (z > .3 ? (x > 0 ? out.wl : out.wr) : out.body).push(...tri); continue; }
    const paint = PBR ? PBR.getW(tri[0]) > .5 : false;
    const roofed = cfg.open && y > cfg.sill && y < cfg.roof + .2 && Math.abs(x) < cfg.w - .14 && z > cfg.seat.z - .9 && z < cfg.cowl + .15; // tom va old oyna
    const inner = roofed || (!paint && Math.abs(x) < cfg.w - .14 && y > .24 && y < cfg.sill + .24 && z > cfg.seat.z - 1.05 && z < cfg.cowl - .06) ? out.inner : out.body;
    // ochiq super-mashinada modelning eshik ichi va salon qoplamasi ham salon ko'rinishida yashirinadi (eshik bilan kesilmaydi)
    if (cfg.open && Math.abs(x) < cfg.w - .17 && y > .2 && y < cfg.roof + .2 && z > cfg.seat.z - .9 && z < cfg.cowl + .1) { out.inner.push(...tri); continue; }
    if (x > mx && y > my0 && y < my1 && z > mz0 && z < mz1) { out.door.push(...tri); if (x > 0) for (const i of tri) mbox.expandByPoint(new THREE.Vector3(P.getX(i), P.getY(i), P.getZ(i))); continue; } // yon oyna
    const vz = tri.map((i) => P.getZ(i)), vy = tri.map((i) => P.getY(i));
    if (x <= (y > 1 ? cfg.xMin[0] : cfg.xMin[1]) || Math.max(...vz) < z0 || Math.min(...vz) > z1 || Math.max(...vy) < y0 || Math.min(...vy) > y1) { inner.push(...tri); continue; }
    let poly = tri.map((i, k) => ({ z: P.getZ(i), y: P.getY(i), w: [0, 1, 2].map((j) => +(j === k)) }));
    for (let e = 0; e < cfg.door.length && poly.length >= 3; e++) { const [inn, outp] = clip(poly, cfg.door[e], cfg.door[(e + 1) % cfg.door.length]); emit(out.body, tri, outp); poly = inn; }
    emit(out.door, tri, poly);
  }
  const full = src.map((a, k) => { const arr = new Float32Array((N + added) * a.itemSize); for (let i = 0; i < N; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.getComponent(i, c); arr.set(extra[k], N * a.itemSize); return new THREE.BufferAttribute(arr, a.itemSize); });
  /** faqat kerakli vertexlardan yangi geometriya; (ox, oz) - o'q markazi */
  const build = (list, ox = 0, oz = 0) => {
    if (!list.length) return null;
    const map = new Map(), order = [], index = list.map((i) => { let j = map.get(i); if (j === undefined) { j = order.push(i) - 1; map.set(i, j); } return j; });
    const g = new THREE.BufferGeometry();
    full.forEach((a, k) => {
      const n = a.itemSize, arr = new Float32Array(order.length * n);
      order.forEach((i, j) => { for (let c = 0; c < n; c++) arr[j * n + c] = a.array[i * n + c]; });
      if (names[k] === 'position') for (let j = 0; j < order.length; j++) { arr[j * 3] -= ox; arr[j * 3 + 2] -= oz; }
      if (names[k] === 'aWheel' && oz) for (let j = 0; j < order.length; j++) arr[j * 3 + 1] -= oz;
      g.setAttribute(names[k], new THREE.BufferAttribute(arr, n));
    });
    g.setIndex(index);
    return g;
  };
  return { mbox, lists: out, build };
}

function split(root, cfg) {
  const mbox = new THREE.Box3();
  const own = [], inner = [], hinge = new THREE.Vector3(cfg.w - .04, 0, Math.max(...cfg.door.map((p) => p[0])) - .02);
  const door = new THREE.Group(); door.position.copy(hinge); root.add(door);
  const meshes = root.children.filter((o) => o.isMesh && o.scale.x === 1); // soya tekisligi o'lchami o'zgartirilgan
  // old g'ildiraklar o'qi: barcha qismlar bo'yicha umumiy markaz
  const wheel = [1, -1].map((s) => {
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const o of meshes) { const P = o.geometry.attributes.position, W = o.geometry.attributes.aWheel; if (!W) continue; for (let i = 0; i < P.count; i++) if (W.getZ(i) > .5 && W.getZ(i) < 1.5 && P.getZ(i) > .3 && P.getX(i) * s > 0) box.expandByPoint(v.fromBufferAttribute(P, i)); }
    if (box.isEmpty()) return null;
    const g = new THREE.Group(); box.getCenter(g.position); g.position.y = 0; root.add(g); return g;
  });
  for (const o of meshes) {
    const inst = o.isInstancedMesh;
    const mesh = (geo, parent) => {
      if (!geo) return null;
      let m;
      if (inst) { geo.setAttribute('aRoll', o.geometry.attributes.aRoll); geo.setAttribute('aTint', o.geometry.attributes.aTint); m = new THREE.InstancedMesh(geo, o.material, 1); m.setMatrixAt(0, new THREE.Matrix4()); }
      else m = new THREE.Mesh(geo, o.material);
      m.renderOrder = o.renderOrder; m.frustumCulled = false; parent.add(m); own.push(geo); return m;
    };
    const { lists, build, mbox: part } = splitGeometry(o.geometry, cfg);
    mbox.union(part);
    mesh(build(lists.body), root);
    const im = mesh(build(lists.inner), root); if (im) inner.push(im);
    mesh(build(lists.door, hinge.x, hinge.z), door);
    wheel.forEach((g, k) => { if (g) mesh(build(k ? lists.wr : lists.wl, g.position.x, g.position.z), g); else mesh(build(k ? lists.wr : lists.wl), root); });
    root.remove(o); o.geometry.dispose();
  }
  return { door, hinge, wheel, inner, own, mbox };
}

// ---------- yordamchi teksturalar ----------
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const dot = () => canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.18, 'rgba(255,255,255,.8)'); g.addColorStop(.5, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const beam = () => canvasTex(128, 256, (x) => {
  // ikki farning yo'lga tushgan nuri: pastki chet - mashina oldi
  x.globalCompositeOperation = 'lighter';
  for (const cx of [48, 80]) {
    x.save(); x.translate(cx, 250); x.scale(1, 5.2);
    const g = x.createRadialGradient(0, -14, 0, 0, -20, 27); g.addColorStop(0, 'rgba(255,238,205,.62)'); g.addColorStop(.5, 'rgba(255,226,180,.25)'); g.addColorStop(1, 'rgba(255,220,170,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, -20, 27, 0, 7); x.fill(); x.restore();
  }
});

/** chiroqlar: old nur, orqa (to'xtash) va orqaga yurish chiroqlari */
function lights(root, cfg, own) {
  const spot = dot(), road = beam(); own.push(spot, road);
  const glow = (color, x, y, z, s) => { const m = new THREE.SpriteMaterial({ map: spot, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); const p = new THREE.Sprite(m); p.position.set(x, y, z); p.scale.setScalar(s); p.renderOrder = 4; root.add(p); own.push(m); return p; };
  const flat = (map, color, w, d, z, opacity) => {
    const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(Math.PI), m = new THREE.MeshBasicMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    const p = new THREE.Mesh(geo, m); p.position.set(0, .05, z); p.renderOrder = 2; root.add(p); own.push(geo, m); return p;
  };
  const L = cfg.len / 2, [lx, ly] = cfg.lamp, [hx, hy] = cfg.head;
  const heads = [-hx, hx].map((x) => glow(0xffeccc, x, hy, L + .02, .42));
  const tails = [-lx, lx].map((x) => glow(0xff1a10, x, ly, -L - .04, .32));
  const rev = [-lx + .2, lx - .2].map((x) => glow(0xffffff, x, ly - .08, -L - .04, .26));
  const ahead = flat(road, 0xffffff, 8, 15, L + 7.2, .5), behind = flat(spot, 0xff1a10, 3.2, 2.6, -L - .6, .2);
  let on = false, brake = 0, reverse = false;
  const broken = new Set();
  const apply = () => {
    for (const s of heads) s.visible = on; ahead.visible = on;
    for (const s of tails) { s.visible = on || brake > 0; s.scale.setScalar(brake ? .72 : .3); s.material.opacity = brake ? 1 : .6; }
    behind.visible = on || brake > 0; behind.material.opacity = brake ? .55 : .14;
    for (const s of rev) s.visible = reverse;
    for (const s of broken) s.visible = false;
    ahead.visible = on && heads.some((s) => !broken.has(s));
  };
  apply();
  const set = (o = {}) => {
    const a = o.on ?? on, b = o.brake ?? brake, c = o.reverse ?? reverse;
    if (a === on && b === brake && c === reverse) return false;
    on = a; brake = b; reverse = c; apply(); return true;
  };
  /** zarba nuqtasiga yaqin chiroqlar sinadi */
  set.smash = (x, z, r) => { for (const s of [...heads, ...tails]) if (Math.hypot(s.position.x - x, s.position.z - z) < r) broken.add(s); apply(); };
  set.fix = () => { broken.clear(); apply(); };
  return set;
}

/** o'zbekcha davlat raqami: orqa va old tomonda, sirt qayerdaligi nur bilan topiladi */
function plates(group, body, cfg, own) {
  const tex = canvasTex(520, 114, (x, w, h) => {
    x.fillStyle = '#f4f5f7'; x.fillRect(0, 0, w, h); x.strokeStyle = '#111'; x.lineWidth = 8; x.strokeRect(5, 5, w - 10, h - 10);
    x.fillStyle = '#111'; x.fillRect(104, 9, 5, h - 18); x.textBaseline = 'middle'; x.textAlign = 'center';
    x.font = 'bold 66px Arial, sans-serif'; x.fillText('01', 57, 60); x.fillText('A 777 AA', 290, 60);
    x.fillStyle = '#1e90d6'; x.fillRect(466, 22, 34, 12); x.fillStyle = '#fff'; x.fillRect(466, 36, 34, 12); x.fillStyle = '#1c9c4a'; x.fillRect(466, 50, 34, 12);
    x.fillStyle = '#1b3a8c'; x.font = 'bold 26px Arial, sans-serif'; x.fillText('UZ', 483, 86);
  });
  tex.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(.52, .114), mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .45, envMap: uniforms.uEnv.value, envMapIntensity: .8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .22 });
  own.push(tex, geo, mat);
  group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), dir = new THREE.Vector3();
  for (const [end, y] of [[-1, cfg.plate[0]], [1, cfg.plate[1]]]) {
    let out = -1;
    for (const dx of [-.22, 0, .22]) for (const dy of [-.045, .045]) {
      ray.set(from.set(dx, y + dy, end * 4), dir.set(0, 0, -end));
      const hit = ray.intersectObject(body, true)[0]; if (hit) out = Math.max(out, hit.point.z * end);
    }
    if (out < 0) continue;
    const m = new THREE.Mesh(geo, mat); m.position.set(0, y, end * (out + .008)); m.rotation.y = end > 0 ? 0 : Math.PI; group.add(m);
  }
}

// ---------- kabina ----------
/** ikki nuqta orasiga silindr/kapsula qo'yadi (geometriya y o'qi bo'ylab, uzunligi 1) */
const up = new THREE.Vector3(0, 1, 0), dv = new THREE.Vector3();
function span(mesh, a, b) { dv.subVectors(b, a); const len = dv.length(); mesh.position.copy(a).addScaledVector(dv, .5); mesh.scale.y = len; mesh.quaternion.setFromUnitVectors(up, dv.multiplyScalar(1 / (len || 1))); }

export function buildCockpit(cfg, mbox) {
  const group = new THREE.Group(), own = [], env = uniforms.uEnv.value;
  const mat = (color, roughness = .8, metalness = 0, k = .7) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: k }); own.push(m); return m; };
  const trim = mat(0x17181d, .75), soft = mat(0x0e0f13, .95), leather = mat(0x2a221d, .65), chrome = mat(0x8d9098, .3, .9, 1.2), skin = mat(0x9a6e54, .7), shirt = mat(0xdfe1e6, .8), liner = mat(0x34312e, .95);
  const fixed = new Map(); // material -> geometriyalar (chizish chaqiruvlari kam bo'lsin)
  const put = (m, g) => { if (!fixed.has(m)) fixed.set(m, []); fixed.get(m).push(g.index ? g.toNonIndexed() : g); };
  const box = (m, w, h, d, x, y, z, rx = 0) => put(m, new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z));
  const beamGeo = (m, a, b, w, d) => { const g = new THREE.BoxGeometry(w, 1, d), o = new THREE.Object3D(); span(o, new THREE.Vector3(...a), new THREE.Vector3(...b)); o.updateMatrix(); put(m, g.applyMatrix4(o.matrix)); };
  const mesh = (geo, m, parent = group) => { const o = new THREE.Mesh(geo, m); parent.add(o); own.push(geo); return o; };
  const { seat, eye, sill, roof, cowl } = cfg, w = cfg.w - .13, rear = seat.z - .95, floor = Math.max(.24, seat.y - .24);
  // pol, orqa devor, yo'lovchi tomon va orqa yon devorlar (haydovchi eshigi o'z devori bilan ochiladi)
  box(soft, w * 2, .04, cowl - rear, 0, floor, (cowl + rear) / 2);
  box(trim, w * 2, sill - floor, .05, 0, (sill + floor) / 2, rear);
  box(trim, .05, sill - floor - .04, cowl - rear, -w - .02, (sill + floor) / 2 - .02, (cowl + rear) / 2);
  box(trim, .05, sill - floor - .04, seat.z - .24 - rear, w + .02, (sill + floor) / 2 - .02, (seat.z - .24 + rear) / 2);
  box(leather, .09, .05, cowl - rear - .5, -w - .02, sill - .24, (cowl + rear) / 2);
  box(soft, .07, .1, cowl - rear, w + .02, floor + .04, (cowl + rear) / 2); // ostona
  // old panel: ko'ndalang profil
  {
    const zf = seat.z + .8, s = new THREE.Shape([[cowl, sill - .03], [zf, sill - .02], [zf - .09, sill - .09], [zf - .05, sill - .34], [cowl, sill - .34]].map(([z, y]) => new THREE.Vector2(z, y)));
    put(trim, new THREE.ExtrudeGeometry(s, { depth: w * 2, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(w, 0, 0));
    box(leather, w * 2, .03, .03, 0, sill - .1, zf - .085); box(chrome, w * 2, .008, .012, 0, sill - .135, zf - .09);
    for (const x of [-w + .14, -.14, .14, w - .14]) { box(soft, .16, .055, .03, x, sill - .075, zf - .09); box(chrome, .1, .008, .012, x, sill - .075, zf - .108); }
    box(trim, .34, .035, .12, eye.x, sill + .065, zf - .02); // asboblar soyaboni
    box(trim, .22, .3, .2, 0, sill - .42, zf - .12, .35); // markaziy konsol
    box(trim, .2, .12, .75, 0, floor + .14, seat.z + .2);
    box(chrome, .035, .11, .035, 0, floor + .26, seat.z + .32, .2); box(leather, .07, .06, .08, 0, floor + .32, seat.z + .335);
  }
  // ustunlar, shift, ko'zgu
  const zTop = seat.z + .42;
  for (const s of [-1, 1]) { beamGeo(trim, [s * (w + .02), sill - .04, cowl - .03], [s * (w - .2), roof + .02, zTop], .045, .06); beamGeo(trim, [s * (w + .01), sill - .04, seat.z - .33], [s * (w - .2), roof + .02, seat.z - .3], .05, .08); beamGeo(liner, [s * (w - .2), roof + .02, zTop], [s * (w - .2), roof + .02, rear + .1], .07, .05); }
  box(liner, (w - .2) * 2, .02, zTop - rear - .1, 0, roof + .045, (zTop + rear + .1) / 2);
  box(liner, (w - .18) * 2, .05, .07, 0, roof + .02, zTop);
  box(soft, .03, .07, .03, 0, roof - .02, zTop + .02); // ko'zgu oyog'i; oynaning o'zi pastda (jonli)
  // o'rindiqlar
  for (const x of [seat.x, -seat.x]) {
    box(leather, .48, .12, .48, x, seat.y - .09, seat.z + .08);
    box(leather, .46, .6, .11, x, seat.y + .27, seat.z - .27, -.2);
    box(leather, .24, .15, .09, x, seat.y + .66, seat.z - .37, -.1);
    for (const s of [-1, 1]) box(soft, .06, .52, .1, x + s * .22, seat.y + .24, seat.z - .24, -.2);
  }
  box(leather, w * 1.8, .14, .42, 0, seat.y - .08, rear + .34); box(leather, w * 1.8, .46, .1, 0, seat.y + .2, rear + .1, -.18);
  for (const [m, geos] of fixed) { const g = mergeGeometries(geos, false); mesh(g, m); for (const x of geos) x.dispose(); }

  // ---------- rul ----------
  const R = .165, column = new THREE.Group(), wheel = new THREE.Group();
  column.position.set(eye.x, sill - .15, seat.z + .53); column.rotation.x = .38; column.add(wheel); group.add(column);
  mesh(new THREE.TorusGeometry(R, .021, 10, 40), leather, wheel);
  mesh(new THREE.CylinderGeometry(.052, .058, .04, 20).rotateX(Math.PI / 2), trim, wheel);
  mesh(new THREE.TorusGeometry(.03, .004, 6, 24), chrome, wheel).position.z = -.024;
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) { const s = mesh(new THREE.BoxGeometry(.03, R, .016), trim, wheel); s.position.set(Math.sin(a) * R / 2, Math.cos(a) * R / 2, 0); s.rotation.z = -a; }
  mesh(new THREE.BoxGeometry(.012, .035, .006), mat(0xd9a94e, .4, .4), wheel).position.set(0, R, -.021); // yuqori belgi
  mesh(new THREE.CylinderGeometry(.035, .045, .2, 10).rotateX(Math.PI / 2), soft, column).position.z = .11;
  // qo'llar (faqat kabina ko'rinishida): kaft rul bilan aylanadi, bilak tirsakdan kaftga cho'ziladi
  const hands = new THREE.Group(); group.add(hands);
  const arm = [1, -1].map((s) => {
    const hand = new THREE.Group(); hands.add(hand);
    mesh(new THREE.SphereGeometry(.038, 12, 10).scale(1, 1.15, .85), skin, hand);
    mesh(new THREE.CapsuleGeometry(.013, .045, 3, 8).rotateZ(Math.PI / 2 - s * .5), skin, hand).position.set(-s * .028, -.012, .02);
    for (let i = 0; i < 4; i++) mesh(new THREE.CapsuleGeometry(.0105, .035, 3, 6).rotateX(Math.PI / 2), skin, hand).position.set(-s * .006, .03 - i * .019, .03);
    const fore = mesh(new THREE.CylinderGeometry(.032, .05, 1, 10), shirt, hands);
    const cuff = mesh(new THREE.CylinderGeometry(.035, .037, .035, 12), shirt, hands);
    const upper = mesh(new THREE.CylinderGeometry(.052, .062, 1, 10), shirt, hands);
    const joint = mesh(new THREE.SphereGeometry(.052, 10, 8), shirt, hands);
    const elbow = new THREE.Vector3(eye.x + s * .25, sill - .2, seat.z + .14), shoulder = new THREE.Vector3(eye.x + s * .24, sill + .02, seat.z - .2);
    joint.position.copy(elbow); span(upper, shoulder, elbow);
    return { s, hand, fore, cuff, elbow };
  });
  // ---------- asboblar paneli ----------
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 112; const cx = cv.getContext('2d'); const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; own.push(ct);
  const cm = new THREE.MeshBasicMaterial({ map: ct }); own.push(cm);
  const cluster = mesh(new THREE.PlaneGeometry(.27, .118), cm); cluster.position.set(eye.x, sill + .004, seat.z + .72);
  cluster.rotation.set(-.22, Math.PI, 0, 'YXZ');
  const sv = document.createElement('canvas'); sv.width = 256; sv.height = 144;
  { const c = sv.getContext('2d'); c.fillStyle = '#0a1226'; c.fillRect(0, 0, 256, 144); c.strokeStyle = 'rgba(120,160,230,.35)'; c.lineWidth = 3; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 20 + i * 24); c.lineTo(256, 4 + i * 30); c.moveTo(i * 52, 0); c.lineTo(i * 44 + 20, 144); c.stroke(); } c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(128, 84, 7, 0, 7); c.fill(); c.font = '600 19px sans-serif'; c.fillText('Toshkent City', 12, 28); c.font = '14px sans-serif'; c.fillStyle = '#9fb0d8'; c.fillText('Mehmonxona yaqinida', 12, 130); }
  const st = new THREE.CanvasTexture(sv); st.colorSpace = THREE.SRGBColorSpace; const sm = new THREE.MeshBasicMaterial({ map: st }); own.push(st, sm);
  const screen = mesh(new THREE.PlaneGeometry(.25, .14), sm); screen.position.set(0, sill - .005, seat.z + .72); screen.rotation.y = Math.PI - .25;

  // ---------- jonli ko'zgular ----------
  const [mx, my0, my1, mz0] = cfg.mirror, mirrors = [];
  const mirror = (w, h, px, pos, look, fov, size) => {
    const rt = new THREE.WebGLRenderTarget(size[0], size[1], { type: THREE.HalfFloatType });
    rt.texture.wrapS = THREE.ClampToEdgeWrapping; rt.texture.repeat.x = -1; rt.texture.offset.x = 1; // ko'zgudagi aks chapdan o'ngga teskari
    const m = new THREE.MeshBasicMaterial({ map: rt.texture }); own.push(rt, m);
    const face = Math.atan2(eye.x - px[0], eye.z - px[2]);
    const frame = mesh(new THREE.BoxGeometry(w + .018, h + .018, .02), soft); frame.position.set(...px); frame.rotation.y = face;
    const glass = mesh(new THREE.PlaneGeometry(w, h), m); glass.position.set(px[0] + Math.sin(face) * .012, px[1], px[2] + Math.cos(face) * .012); glass.rotation.y = face;
    const cam = new THREE.PerspectiveCamera(fov, size[0] / size[1], .3, 160); cam.position.set(...pos); cam.rotation.y = look; group.add(cam);
    mirrors.push({ rt, cam });
  };
  mirror(.2, .062, [0, roof - .07, zTop - .02], [0, roof - .1, -cfg.len / 2 - .2], 0, 19, [320, 100]);
  // yon ko'zgu modeldagi ko'zgu korpusining haydovchiga qaragan tomonini to'liq yopadi
  const box3 = mbox && !mbox.isEmpty() ? mbox : new THREE.Box3(new THREE.Vector3(mx, my0 + .1, mz0 + .1), new THREE.Vector3(mx + .2, my1 - .1, mz0 + .3));
  const mw = Math.min(.24, box3.max.x - box3.min.x), mh = Math.min(.15, box3.max.y - box3.min.y), c3 = box3.getCenter(new THREE.Vector3());
  mirror(mw, mh, [c3.x, c3.y, box3.min.z - .015], [box3.max.x + .08, c3.y, box3.min.z], -.2, 34, [192, 124]);
  let turnOf = 0;
  /** navbatdagi bitta ko'zguni chizadi */
  const reflect = (renderer, scene) => {
    const m = mirrors[turnOf++ % mirrors.length], prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(m.rt); renderer.clear(); renderer.render(scene, m.cam);
    renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = auto;
  };

  // ---------- jonli xarita ----------
  const mc = sv.getContext('2d');
  const map = (world, x, z, ry) => {
    const s = 1.35, R = 110, fx = Math.sin(ry), fz = Math.cos(ry), rx = -fz, rz = fx;
    const to = (px, pz) => [128 + ((px - x) * rx + (pz - z) * rz) * s, 100 - ((px - x) * fx + (pz - z) * fz) * s];
    mc.fillStyle = '#10182e'; mc.fillRect(0, 0, 256, 144);
    mc.fillStyle = '#3a4a75'; mc.strokeStyle = '#7f95cf'; mc.lineWidth = 1;
    world.each(x - R, z - R, x + R, z + R, (o) => {
      if (o.t !== 'poly' || o.h < 3) return;
      mc.beginPath(); o.p.forEach(([px, pz], i) => { const [a, b] = to(px, pz); if (i) mc.lineTo(a, b); else mc.moveTo(a, b); }); mc.closePath(); mc.fill(); mc.stroke();
    });
    const [hx, hy] = to(0, 45); mc.fillStyle = '#ffd9a0'; mc.beginPath(); mc.arc(Math.max(10, Math.min(246, hx)), Math.max(10, Math.min(134, hy)), 6, 0, 7); mc.fill();
    mc.font = '600 13px sans-serif'; mc.fillText('Mehmonxona', Math.max(6, Math.min(160, hx + 9)), Math.max(14, Math.min(138, hy + 4)));
    mc.fillStyle = '#6fe0a8'; mc.beginPath(); mc.moveTo(128, 90); mc.lineTo(121, 108); mc.lineTo(135, 108); mc.closePath(); mc.fill();
    st.needsUpdate = true;
  };

  let last = '', revs = 0;
  const draw = (kmh, gear) => {
    const key = `${kmh}|${gear}|${Math.round(revs * 30)}`; if (key === last) return; last = key;
    cx.fillStyle = '#070a14'; cx.fillRect(0, 0, 256, 112);
    cx.lineCap = 'round';
    const a0 = Math.PI * .8, a1 = Math.PI * 2.2, a = a0 + (a1 - a0) * Math.min(1, revs); // taxometr
    cx.lineWidth = 6; cx.strokeStyle = '#27304d'; cx.beginPath(); cx.arc(70, 66, 48, a0, a1); cx.stroke();
    cx.strokeStyle = '#ffd9a0'; cx.beginPath(); cx.arc(70, 66, 48, a0, a + .001); cx.stroke();
    cx.strokeStyle = '#ff5340'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(70, 66); cx.lineTo(70 + Math.cos(a) * 42, 66 + Math.sin(a) * 42); cx.stroke();
    cx.fillStyle = '#eef1ff'; cx.textAlign = 'center'; cx.font = '700 46px sans-serif'; cx.fillText(String(kmh), 184, 62);
    cx.font = '15px sans-serif'; cx.fillStyle = '#9fb0d8'; cx.fillText('km/soat', 184, 82);
    cx.font = '700 22px sans-serif'; cx.fillStyle = '#ffd9a0'; cx.fillText(gear, 70, 104);
    ct.needsUpdate = true;
  };
  draw(0, 'P');
  const q = new THREE.Vector3(), tip = new THREE.Vector3();
  let prev = null;
  /** steer: -1..1 (o'ngga +) */
  const update = (steer, kmh, gear, rpm = 0) => {
    revs = rpm; draw(kmh, gear);
    if (steer === prev) return; prev = steer;
    const turn = steer * 1.9; wheel.rotation.z = turn; // haydovchi +z ga qaraydi: soat yo'nalishi = +z atrofida musbat
    column.updateMatrix(); wheel.updateMatrix();
    for (const a of arm) {
      // o'q: haydovchidan qaraganda +x chapda; qo'l ko'pi bilan ~70 gradus aylanadi, keyin rul qo'l ichida sirpanadi
      const ang = a.s * 1.05 - Math.max(-1.1, Math.min(1.1, turn));
      q.set(Math.sin(ang) * R, Math.cos(ang) * R, -.012).applyMatrix4(column.matrix);
      a.hand.position.copy(q); a.hand.rotation.set(.38, 0, -ang);
      tip.copy(q).lerp(a.elbow, .16); span(a.fore, a.elbow, tip); span(a.cuff, tip, q.lerp(tip, .72)); a.cuff.scale.y = 1.4;
    }
  };
  update(0, 0, 'P');
  return { group, hands, update, reflect, map, dispose() { group.removeFromParent(); for (const x of own) x.dispose(); } };
}

/** tashqi sahnadagi modelning haydaladigan nusxasi. traffic = city.parts.cars */
export function buildCar(traffic, id, color) {
  const cfg = CARS[id], car = traffic?.makeCar?.(id, { color });
  if (!car) return null;
  const group = new THREE.Group(); group.add(car.group); group.rotation.order = 'YXZ';
  const parts = split(car.group, cfg), extra = [];
  const setLights = lights(group, cfg, extra);
  // pachoqlanadigan qismlar: kuzov va eshik (g'ildirak guruhlari va soya emas)
  const solid = (o) => o.isMesh && o.scale.x === 1;
  const dents = createDents([...car.group.children.filter((o) => solid(o) && o !== parts.door).map((mesh) => ({ mesh })), ...parts.door.children.filter(solid).map((mesh) => ({ mesh, x: parts.hinge.x, z: parts.hinge.z }))]);
  // eshikning ichki qoplamasi (ochilganda orqasi bo'sh ko'rinmaydi): eshik chizig'ining derazadan pastki qismi
  {
    const zs = cfg.door.map((p) => p[0]), y0 = Math.min(...cfg.door.map((p) => p[1])) + .04, z0 = Math.min(...zs) + .05, z1 = Math.max(...zs) - .05, y1 = cfg.sill;
    const m = new THREE.MeshStandardMaterial({ color: 0x1b1a1d, roughness: .7, envMap: uniforms.uEnv.value, envMapIntensity: .6, side: THREE.DoubleSide });
    const arm = new THREE.MeshStandardMaterial({ color: 0x3a2e26, roughness: .6, envMap: uniforms.uEnv.value, envMapIntensity: .6 });
    const panel = new THREE.PlaneGeometry(z1 - z0, y1 - y0).rotateY(-Math.PI / 2), rest = new THREE.BoxGeometry(.06, .06, (z1 - z0) * .55);
    const a = new THREE.Mesh(panel, m), b = new THREE.Mesh(rest, arm);
    a.position.set(cfg.w - .095 - parts.hinge.x, (y0 + y1) / 2, (z0 + z1) / 2 - parts.hinge.z); b.position.set(cfg.w - .12 - parts.hinge.x, y1 - .22, (z0 + z1) / 2 - .05 - parts.hinge.z);
    parts.door.add(a, b); extra.push(m, arm, panel, rest);
  }
  plates(group, car.group, cfg, extra);
  let cockpit = null, door = 0, within = false;
  // o'zimiz qo'shgan salon faqat salon ko'rinishida yoki eshik ochiqda: tashqaridan kuzovni teshib chiqmaydi
  const peek = () => { if (cockpit) cockpit.group.visible = within || door > .02; };
  return {
    id, cfg, group, radius: car.radius,
    /** (x, z) mashina koordinatasida, (nx, nz) ichkariga */
    crash(x, z, nx, nz, speed) { const d = dents.hit(x, z, nx, nz, speed); if (speed > 4.5) setLights.smash(x, z, speed > 8 ? .95 : .55); return d; }, // kuchli zarbada ikkala fara sinadi
    repair() { dents.repair(); setLights.fix(); },
    get damage() { return dents.damage; },
    setRoll: car.setRoll,
    /** 0 = yopiq, 1 = to'liq ochiq */
    setDoor(k) { door = k; peek(); parts.door.rotation.y = -DOOR_OPEN * k; },
    get door() { return door; },
    /** old g'ildiraklar burchagi (rad, chapga +) */
    setSteer(a) { for (const w of parts.wheel) if (w) w.rotation.y = a; },
    lights(o) { if (setLights(o) && o.on !== undefined) car.setOn(o.on); },
    /** kabina (haydovchi o'tirganda) */
    cockpit() { if (!cockpit) { cockpit = buildCockpit(cfg, parts.mbox); group.add(cockpit.group); peek(); } return cockpit; },
    dropCockpit() { cockpit?.dispose(); cockpit = null; this.inside(false); },
    /** kabina ko'rinishi: modelning o'z saloni yashiriladi, qo'llar ko'rinadi */
    inside(v) { within = v; peek(); for (const m of parts.inner) m.visible = !v; if (cockpit) cockpit.hands.visible = v; },
    dispose() { cockpit?.dispose(); cockpit = null; group.removeFromParent(); for (const g of parts.own) g.dispose(); for (const x of extra) x.dispose(); car.dispose(); },
  };
}
