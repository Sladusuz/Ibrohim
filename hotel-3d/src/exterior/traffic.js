// Mashinalar: haqiqiy modellar (yaqinda to'liq, uzoqda yengil nusxa), yo'l bo'laklarida harakat,
// old/orqa chiroqlar, yo'ldagi nur dog'lari va kontakt soyalar.
import * as THREE from 'three';
import { PHONE } from '../mobile.js';
import { inPoly, Track, signalGroup, isGreen } from './layout.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../config.js';
import { staticParts, models } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad, uniforms } from './shared.js';
import { SKY_GLSL } from '../sky.js';

const TYPES = ['sedan-a', 'sedan-b', 'sedan-c', 'suv-a', 'suv-b', 'hatch-a', 'hatch-b', 'sport', 'van', 'taxi', 'bus'];
const HI = ['suv-a-hi', 'sedan-a-hi', 'sport-hi'];
export const CAR_IDS = [...TYPES.flatMap((t) => [`veh-${t}`, `veh-${t}-l1`]), ...HI.map((t) => `veh-${t}`)];
// Toshkent ko'chalari: oq ko'p
const PAINT = [[.78, .79, .8], [.78, .79, .8], [.74, .75, .77], [.36, .38, .41], [.42, .44, .46], [.015, .016, .019], [.015, .016, .019], [.075, .08, .09], [.3, .012, .012], [.015, .045, .16], [.55, .5, .42]];

/** matn bo'yicha material turi: chiroqlar, shisha, bo'yoq */
function classify(name) {
  if (/light_head/i.test(name)) return 1; if (/light_tail/i.test(name)) return 2; if (/light_amber/i.test(name)) return 3; if (/^lamps/i.test(name)) return 4; return 0;
}
function sampler(tex) {
  try {
    const img = tex.image, c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data;
    const lin = (v) => Math.pow(v / 255, 2.2);
    return (u, v) => { const i = ((((v % 1) + 1) % 1 * 63 | 0) * 64 + (((u % 1) + 1) % 1 * 63 | 0)) * 4; return [lin(d[i]), lin(d[i + 1]), lin(d[i + 2])]; };
  } catch { return null; }
}

const WHEEL_RE = /tyre|tire|wheel|hankook|brakes/i;
/** g'ildiraklar markazi va radiusi: shina qismlaridan (yo'q bo'lsa yerga tegib turgan nuqtalardan) */
function findWheels(s) {
  const tyres = s.parts.filter((p) => /tyre|tire|wheel|hankook/i.test(p.name)), src = tyres.length ? tyres : s.parts, W = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    let y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, zc = 0, nc = 0;
    for (const p of src) { const a = p.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); if (x * sx <= 0 || z * sz <= .3) continue; if (y < .035) { zc += z; nc++; } if (tyres.length) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } } }
    if (tyres.length && y1 > y0 && z1 - z0 < 1.4) W.push({ sx, sz, cy: (y0 + y1) / 2, cz: (z0 + z1) / 2, r: (y1 - y0) / 2 });
    else if (nc) W.push({ sx, sz, cy: .325, cz: zc / nc, r: .33 });
  }
  return W;
}
/** har vertex uchun aWheel(cy, cz, 1) - faqat butun uchburchagi g'ildirak silindri ichida bo'lsa */
function wheelAttr(g, name, wheels, halfW) {
  const n = g.attributes.position.count, out = new Float32Array(n * 3); if (/^paint|^glass|^lens|light/i.test(name)) return new THREE.BufferAttribute(out, 3);
  const pos = g.attributes.position, idx = g.index.array, inside = new Int8Array(n), tyre = WHEEL_RE.test(name);
  for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const k = wheels.findIndex((w) => x * w.sx > 0 && Math.abs(x) > halfW - (tyre ? .6 : .34) && Math.hypot(y - w.cy, z - w.cz) < w.r * (tyre ? 1.06 : .86)); inside[i] = k + 1; }
  const bad = new Uint8Array(n);
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (!(inside[a] && inside[a] === inside[b] && inside[a] === inside[c])) bad[a] = bad[b] = bad[c] = 1; }
  for (let i = 0; i < n; i++) if (inside[i] && !bad[i]) { const w = wheels[inside[i] - 1]; out.set([w.cy, w.cz, 1], i * 3); }
  return new THREE.BufferAttribute(out, 3);
}
/** salon: pol, o'rindiqlar, rul va haydovchi silueti (aWheel.z=2 - to'xtab turganda ko'rinmaydi) */
function cabin(type, size) {
  const out = [];
  const put = (g, col, rough, flag) => { g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new Float32Array(n * 3), p = new Float32Array(n * 4), w = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c.set(col, i * 3); p.set([rough, 0, 0, 0], i * 4); w[i * 3 + 2] = flag; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aPBR', new THREE.BufferAttribute(p, 4)); g.setAttribute('aWheel', new THREE.BufferAttribute(w, 3)); out.push(g.index ? g : g.setIndex([...Array(n).keys()])); };
  const bus = type === 'bus', van = type === 'van', W = size.x, H = size.y, Len = size.z;
  const hy = bus ? 2.05 : van ? 1.62 : Math.max(.98, H - (type === 'sport' ? .27 : .3)); // bosh balandligi
  const dz = bus ? Len / 2 - 1.25 : van ? Len / 2 - 1.7 : .12, dx = bus ? W * .26 : W * .2, seat = [.028, .026, .028];
  if (!bus) {
    put(new THREE.BoxGeometry(W * .74, .28, Len * .4).translate(0, (van ? .9 : .52), -.15), [.012, .012, .014], .9, 0);
    put(new THREE.BoxGeometry(W * .72, .1, .34).translate(0, hy - .36, dz + .62), [.016, .015, .016], .7, 0); // panel
    for (const x of [-dx, dx]) { put(new THREE.BoxGeometry(.46, .62, .12).rotateX(-.2).translate(x, hy - .45, dz - .3), seat, .8, 0); put(new THREE.BoxGeometry(.24, .18, .09).translate(x, hy - .02, dz - .37), seat, .8, 0); }
  }
  const cloth = [.035, .045, .075], skin = [.30, .16, .10];
  put(new THREE.CapsuleGeometry(.155, .26, 3, 10).scale(1.25, 1, .8).rotateX(-.1).translate(dx, hy - .4, dz - .12), cloth, .85, 2);
  put(new THREE.SphereGeometry(.098, 12, 10).scale(1, 1.18, 1.05).translate(dx, hy - .02, dz - .06), skin, .7, 2);
  put(new THREE.SphereGeometry(.106, 12, 8, 0, 6.29, 0, 1.75).scale(1, 1.15, 1.08).rotateX(-.35).translate(dx, hy, dz - .065), [.02, .012, .008], .6, 2);
  put(new THREE.CylinderGeometry(.045, .055, .09, 8).translate(dx, hy - .17, dz - .08), skin, .7, 2);
  for (const s of [-1, 1]) { put(new THREE.CapsuleGeometry(.045, .3, 2, 6).rotateX(Math.PI / 2 - .5).translate(dx + s * .2, hy - .4, dz + .12), cloth, .85, 2); put(new THREE.SphereGeometry(.04, 8, 6).translate(dx + s * .14, hy - .33, dz + .34), skin, .7, 2); }
  put(new THREE.TorusGeometry(.18, .022, 6, 20).rotateX(-.35).translate(dx, hy - .36, dz + .37), [.01, .01, .011], .5, 0);
  return out;
}

/** model -> { merged (vertex rang + PBR), textured: [{geometry, material}], size } */
function bakeCar(id, { keepPaint, far, translucent, driver }) {
  const s = staticParts(id); if (!s) return null;
  const wheels = findWheels(s), halfW = s.size.x / 2;
  const merged = [], textured = [], glass = [];
  for (const p of s.parts) {
    const m = p.material, g = p.geometry, n = g.attributes.position.count, tris = g.index.count / 3;
    const isGlass = /^glass|^lens/i.test(p.name);
    if (translucent && isGlass) { glass.push(g); continue; }
    if (m.map && !(far && tris < 700) && !isGlass) { g.setAttribute('aWheel', wheelAttr(g, p.name, wheels, halfW)); textured.push({ geometry: g, material: m }); continue; }
    const col = new Float32Array(n * 3), pbr = new Float32Array(n * 4), type = classify(p.name);
    const paint = /^paint/i.test(p.name) && keepPaint ? 1 : 0;
    let c = [m.color.r, m.color.g, m.color.b], rough = m.roughness, metal = m.metalness;
    if (paint) { rough = .27; metal = .55; c = [1, 1, 1]; }
    else if (/^paint/i.test(p.name)) { rough = .3; metal = .35; }
    if (isGlass) { c = [.012, .018, .028]; rough = .04; metal = .65; }
    if (type === 1 || type === 4) { c = [.30, .32, .35]; rough = .24; metal = .6; }
    if (type === 2) { c = [.13, .006, .006]; rough = .28; metal = .15; }
    const smp = m.map ? sampler(m.map) : null, uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < n; i++) {
      const t = smp ? smp(uv.getX(i), uv.getY(i)) : null;
      col.set(t ? [c[0] * t[0], c[1] * t[1], c[2] * t[2]] : c, i * 3);
      pbr.set([rough, metal, type === 4 ? (pos.getZ(i) > 0 ? 1 : 2) : type, paint], i * 4);
    }
    const o = new THREE.BufferGeometry(); o.index = g.index; o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal);
    o.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.setAttribute('aPBR', new THREE.BufferAttribute(pbr, 4)); o.setAttribute('aWheel', wheelAttr(g, p.name, wheels, halfW)); merged.push(o);
  }
  if (driver) merged.push(...cabin(driver, s.size));
  const radius = wheels.length ? wheels.reduce((a, w) => a + w.r, 0) / wheels.length : .33;
  return { merged: merged.length ? mergeGeometries(merged, false) : null, textured, glass: glass.length ? mergeGeometries(glass.map((g) => { const o = new THREE.BufferGeometry(); o.index = g.index; o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); return o; }), false) : null, size: s.size, box: s.box, radius };
}

/** g'ildirak aylanishi (aRoll - instansiya burchagi) va to'xtab turganda haydovchini yashirish */
function spin(v, head, roll) {
  head.push('attribute vec3 aWheel;' + (roll ? ' attribute float aRoll;' : ''));
  if (!roll) return v;
  v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
    float wc = cos(aRoll), ws = sin(aRoll);
    if (aWheel.z > .5 && aWheel.z < 1.5) objectNormal.yz = vec2(objectNormal.y*wc - objectNormal.z*ws, objectNormal.y*ws + objectNormal.z*wc);`);
  return v.replace('#include <begin_vertex>', `#include <begin_vertex>
    if (aWheel.z > .5 && aWheel.z < 1.5) { vec2 q = transformed.yz - aWheel.xy; transformed.yz = aWheel.xy + vec2(q.x*wc - q.y*ws, q.x*ws + q.y*wc); }`);
}
const softClip = (f) => f.replace('#include <opaque_fragment>', `{ float mx = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); float K = .72; if (mx > K && dot(totalEmissiveRadiance, vec3(1.)) < .5) outgoingLight *= (K + (mx-K)/(1.+(mx-K)*2.6))/mx; }
  #include <opaque_fragment>`);
const carEnv = (m, k) => { if (uniforms.uEnvCar.value) { m.envMap = uniforms.uEnvCar.value; m.envMapIntensity = k; } return m; };

function carMaterial(physical, instanced = true) {
  const P = { color: 0xffffff, vertexColors: true, roughness: .3, metalness: .5 };
  const mat = physical ? new THREE.MeshPhysicalMaterial({ ...P, clearcoat: .7, clearcoatRoughness: .2 }) : new THREE.MeshStandardMaterial(P);
  return carEnv(patch(mat, {
    vpbr: true, envK: 1.15, key: 'car' + physical + instanced, emiK: .8,
    vertex: (v, head) => {
      head.push('attribute vec4 aPBR; attribute vec4 aTint; varying vec4 vPBR; varying float vOn;');
      v = v.replace('#include <color_vertex>', '#include <color_vertex>\n vPBR = aPBR; vOn = aTint.w; vColor.rgb = mix(color.rgb, aTint.rgb, aPBR.w);');
      v = spin(v, head, instanced);
      return v.replace('#include <project_vertex>', 'if (aWheel.z > 1.5 && aTint.w < .5) transformed = vec3(0.);\n#include <project_vertex>');
    },
    fragment: (f, head) => {
      head.push('varying vec4 vPBR; varying float vOn;');
      f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPBR.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPBR.y;');
      f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float k = vPBR.z; if (k > .5) { vec3 lc = k < 1.5 ? vec3(2.4,2.2,1.8) : k < 2.5 ? vec3(1.7,.04,.02) : vec3(.4,.18,.015); totalEmissiveRadiance += lc * mix(.006, 1., vOn) * (k > 2.5 ? .35 : 1.); } }`);
      if (physical) f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= vPBR.w;');
      return softClip(f);
    },
  }), 1.35);
}
/** teksturali qismlar (salon, g'ildirak disklari...) */
function carTexMaterial(p, instanced, hero) {
  const o = { map: p.material.map, color: p.material.color, roughness: hero ? .3 : .34, metalness: .35 };
  const m = hero ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: .7, clearcoatRoughness: .2 }) : new THREE.MeshStandardMaterial(o);
  return carEnv(patch(m, { key: 'cartex' + (instanced ? 'i' : '') + (hero ? 'h' : ''), vertex: (v, head) => spin(v, head, instanced), fragment: softClip }), 1.1);
}
const glassMaterial = () => carEnv(patch(new THREE.MeshPhysicalMaterial({ color: 0x0b1018, roughness: .04, metalness: .25, transparent: true, opacity: .5, clearcoat: .5, clearcoatRoughness: .08, depthWrite: false }), { key: 'carglass', fragment: softClip }), 2.2);

export function buildTraffic(L) {
  const R = rng(41), group = new THREE.Group();
  const types = [];
  for (const t of TYPES) {
    const keepPaint = !['taxi', 'bus'].includes(t);
    let a, b; try { a = models.has(`veh-${t}`) ? bakeCar(`veh-${t}`, { keepPaint, translucent: true, driver: t }) : null; b = models.has(`veh-${t}-l1`) ? bakeCar(`veh-${t}-l1`, { keepPaint, far: true }) : null; } catch (e) { console.warn('mashina tayyorlanmadi:', t, e); }
    if (!a && !b) continue;
    types.push({ t, lod: [a || b, b || a], size: (a || b).size });
  }
  const byName = Object.fromEntries(types.map((t, i) => [t.t, i]));
  // ---------- mashinalar ro'yxati ----------
  const cars = [];
  const common = types.filter((t) => !['bus', 'sport', 'van'].includes(t.t));
  const rnd = () => { const k = R(); if (k < .035 && byName.sport !== undefined) return byName.sport; if (k < .09 && byName.van !== undefined) return byName.van; return types.indexOf(common[R() * common.length | 0]); };
  const paint = () => PAINT[R() * PAINT.length | 0];
  if (common.length) {
    // ---------- harakat: haqiqiy ko'chalar, tasmalar bo'yicha (o'ng tomonlama) ----------
    // bir ko'chaning ketma-ket bo'laklari bitta trekka ulanadi (mashinalar bo'lak oxirida "yo'qolib" qolmaydi)
    const rest = new Set(L.roads.filter((r) => r.c >= 1)), chains = [];
    const meet = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < .6;
    for (const first of [...rest]) {
      if (!rest.delete(first)) continue;
      let pts = [...first.pts];
      for (let grow = true; grow;) { grow = false; for (const q of rest) { if (q.ow !== first.ow || q.l !== first.l || q.c !== first.c) continue; if (meet(pts[pts.length - 1], q.pts[0])) pts.push(...q.pts.slice(1)); else if (meet(q.pts[q.pts.length - 1], pts[0])) pts = [...q.pts, ...pts.slice(1)]; else continue; rest.delete(q); grow = true; break; } }
      const tr = new Track(pts); chains.push({ ...first, pts, tr, len: tr.length });
    }
    // svetofor turgan joylar: har trek bo'ylab masofa va navbat guruhi
    for (const r of chains) {
      const S = L.data.signals; r.stops = [];
      for (let k = 0; k < r.pts.length - 1; k++) {
        const [px, pz] = r.pts[k], rx = r.pts[k + 1][0] - px, rz = r.pts[k + 1][1] - pz, l2 = rx * rx + rz * rz || 1;
        for (let j = 0; j < S.length; j += 2) { const t = ((S[j] - px) * rx + (S[j + 1] - pz) * rz) / l2; if (t < 0 || t > 1 || Math.hypot(S[j] - px - rx * t, S[j + 1] - pz - rz * t) > 2.5) continue; const at = r.tr.s[k] + t * Math.sqrt(l2); if (!r.stops.some((q) => Math.abs(q.s - at) < 9)) r.stops.push({ s: at, g: signalGroup(rx, rz) }); }
      }
    }
    const busy = chains.filter((r) => r.len > 90).map((r) => {
      const o = [0, 0, 0, 0]; let d = 1e9; for (let s = 0; s <= r.len; s += 25) { r.tr.at(s, 0, o); d = Math.min(d, Math.hypot(o[0], o[1])); }
      return { r, d };
    }).filter((q) => q.d < 800).sort((a, b) => a.d - b.d);
    let moving = 0;
    const lane = (r, off, dir, gap, v) => {
      const n = Math.min(14, Math.floor(r.len / gap + R() * .7)), ph = R() * r.len;
      for (let i = 0; i < n && moving < 190; i++, moving++) cars.push({ k: r.c >= 2 && moving % 17 === 5 && byName.bus !== undefined ? byName.bus : rnd(), tr: r.tr, stops: r.stops, off, dir, wrap: true, s: ph + i * r.len / n + (R() - .5) * r.len / n * .4, v: v * (.94 + (Math.abs(off) % 3) * .03), col: paint(), on: 1 });
    };
    for (const { r, d } of busy) {
      const gap = (r.c >= 3 ? 48 : r.c === 2 ? 70 : 105) * (d < 150 ? .8 : d < 400 ? 1 : 1.6), v = r.c >= 3 ? 12 : r.c === 2 ? 10 : 7.5, w = r.w / r.l;
      if (r.ow) { for (let k = 0; k < r.l; k++) lane(r, -r.w / 2 + (k + .5) * w, 1, gap * (1 + .15 * k), v); }
      else if (r.l < 2) lane(r, 0, 1, gap * 2, v);
      else for (let k = 0; k < Math.floor(r.l / 2); k++) { lane(r, (k + .5) * w, 1, gap * (1 + .2 * k), v); lane(r, -(k + .5) * w, -1, gap * (1 + .2 * k), v); }
    }
    // ---------- turargohlar: xaritadagi amenity=parking maydonlari ----------
    const lots = (L.areas.parking || []).map((a) => ({ o: a.o, d: Math.hypot(...a.o[0]) })).filter((a) => a.d < 620).sort((a, b) => a.d - b.d);
    let parked = 0;
    for (const { o } of lots) {
      if (parked > 120) break;
      let best = 0, ang = 0; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
      const c = Math.cos(ang), sn = Math.sin(ang), U = o.map(([x, z]) => x * c + z * sn), V = o.map(([x, z]) => -x * sn + z * c);
      for (let v = Math.min(...V) + 2.6; v < Math.max(...V) - 2; v += 8.5) for (let u = Math.min(...U) + 1.6; u < Math.max(...U) - 1.4; u += 2.9) {
        const x = u * c - v * sn, z = u * sn + v * c;
        if (R() > .5 || parked > 120 || !inPoly(o, x, z) || L.inPlot(x, z, 1) || L.roadNear(x, z).d < 1.6 || L.inBuilding(x, z)) continue;
        cars.push({ k: rnd(), x, z, ry: Math.atan2(-sn, c) + (R() < .5 ? Math.PI : 0) + (R() - .5) * .05, col: paint(), on: 0 }); parked++;
      }
    }
  }
  // kuzov = 3 ta doira: ikki mashina bir-biriga kirib qolganini shu bilan aniqlaymiz
  const body = (c, x, z, fx, fz) => { const h = types[c.k].size.z * .34; c.px = [x - fx * h, x, x + fx * h]; c.pz = [z - fz * h, z, z + fz * h]; };
  const touches = (a, b) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((a.px[i] - b.px[j]) ** 2 + (a.pz[i] - b.pz[j]) ** 2 < 3.4) return true; return false; };
  // boshlang'ich joyi band bo'lgan harakatdagi mashina umuman qo'yilmaydi
  { const q = [0, 0, 0, 0], kept = []; for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (!c.tr) continue; c.tr.at(c.s, c.off, q); const ry = Math.atan2(q[2] * c.dir, q[3] * c.dir); c.x = q[0]; c.z = q[1]; body(c, c.x, c.z, Math.sin(ry), Math.cos(ry)); if (kept.some((o) => Math.abs(o.x - c.x) < 9 && Math.abs(o.z - c.z) < 9 && touches(c, o))) cars.splice(i, 1); else kept.push(c); } }
  for (const c of cars) if (c.tr) Object.assign(c, { vc: c.v, dist: 0, hold: 0, stuck: 0, over: 0, by: null });
  // ---------- instansiyalar ----------
  const count = types.map((_, k) => cars.filter((c) => c.k === k).length);
  const merged0 = carMaterial(true), merged1 = carMaterial(false), glassM = glassMaterial();
  const sets = types.map((ty, k) => [0, 1].map((l) => {
    const n = Math.max(1, count[k]), lod = ty.lod[l];
    const mats = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); mats.setUsage(THREE.DynamicDrawUsage);
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); tint.setUsage(THREE.DynamicDrawUsage);
    const roll = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); roll.setUsage(THREE.DynamicDrawUsage);
    const meshes = [];
    const add = (geo, mat) => { const g = new THREE.BufferGeometry(); g.index = geo.index; for (const a of Object.keys(geo.attributes)) g.setAttribute(a, geo.attributes[a]); g.setAttribute('aTint', tint); g.setAttribute('aRoll', roll); const im = new THREE.InstancedMesh(g, mat, n); im.instanceMatrix = mats; im.count = 0; im.frustumCulled = false; group.add(im); meshes.push(im); return im; };
    if (lod.merged) add(lod.merged, l ? merged1 : merged0);
    for (const p of lod.textured) add(p.geometry, carTexMaterial(p, true));
    if (lod.glass) add(lod.glass, glassM).renderOrder = 2;
    return { meshes, mats, tint, roll, radius: lod.radius, tris: (lod.merged?.index.count || 0) / 3 + lod.textured.reduce((s, p) => s + p.geometry.index.count / 3, 0) };
  }));
  // juda uzoq: ikki qutili siluet
  const farGeo = (() => {
    const box = (w, h, d, y, z, rough, metal, col, paintK) => { const g = new THREE.BoxGeometry(w, h, d).translate(0, y, z); g.deleteAttribute('uv'); const n = g.attributes.position.count; const c = new Float32Array(n * 3), p = new Float32Array(n * 4); for (let i = 0; i < n; i++) { c.set(col, i * 3); p.set([rough, metal, 0, paintK], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aPBR', new THREE.BufferAttribute(p, 4)); g.setAttribute('aWheel', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g; };
    return mergeGeometries([box(1.82, .62, 4.4, .6, 0, .3, .5, [1, 1, 1], 1), box(1.6, .5, 2.3, 1.16, -.25, .08, .6, [.015, .02, .03], 0), box(1.62, .08, 1.7, 1.43, -.35, .3, .5, [1, 1, 1], 1)], false);
  })();
  const farM = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cars.length) * 16), 16), farT = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cars.length) * 4), 4); farM.setUsage(THREE.DynamicDrawUsage); farT.setUsage(THREE.DynamicDrawUsage);
  farGeo.setAttribute('aTint', farT); farGeo.setAttribute('aRoll', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cars.length)), 1)); const farMesh = new THREE.InstancedMesh(farGeo, merged1, Math.max(1, cars.length)); farMesh.instanceMatrix = farM; farMesh.count = 0; farMesh.frustumCulled = false; group.add(farMesh);
  // ---------- kontakt soya ----------
  const nC = Math.max(1, cars.length);
  const shadows = new THREE.InstancedMesh(flatQuad(), shadowMaterial(shadowTexture('car'), .8), nC); shadows.frustumCulled = false; group.add(shadows);
  // ---------- yo'ldagi fara nuri ----------
  const moving = cars.filter((c) => c.tr); const nM = Math.max(1, moving.length);
  const beamMat = (frag) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    vertexShader: `varying vec2 vU; varying float vD; varying vec2 vW; void main(){ vU=uv; vec4 w=instanceMatrix*vec4(position,1.); vD=distance(w.xyz,cameraPosition); vW=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 vU; varying float vD; varying vec2 vW;
      float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
      void main(){ // asfalt donadorligi nurni bir tekis qilmaydi
        float grain=mix(.55+.9*ns(vW*7.), 1., smoothstep(12.,45.,vD))*(.75+.5*ns(vW*.9)); ${frag} }` });
  const head = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 14).rotateX(-Math.PI / 2).translate(0, .045, 7), beamMat(`float x=(vU.x-.5)*6.; float t=1.-vU.y; float l=exp(-pow((abs(x)-.58*(1.-t*.8))/(.3+t*1.3),2.))+exp(-x*x/(.6+t*4.))*.3; float f=smoothstep(.02,.22,t)*pow(1.-t,2.); gl_FragColor=vec4(vec3(1.,.88,.68)*l*f*grain*.21*smoothstep(1.,.6,abs(vU.x-.5)*2.)*exp(-vD*.0012),1.);`), nM);
  const tail = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 1.7).rotateX(-Math.PI / 2).translate(0, .046, -.7), beamMat(`vec2 p=vec2((abs(vU.x-.5)*2.4-.6)/.55, (vU.y-.62)*2.3); float g=exp(-dot(p,p)*1.7)*smoothstep(1.,.7,abs(vU.x-.5)*2.); gl_FragColor=vec4(vec3(1.,.04,.015)*.055*g*grain,1.);`), nM);
  for (const m of [head, tail]) { m.frustumCulled = false; m.renderOrder = 2; group.add(m); }
  // ---------- chiroq porlashi ----------
  const gn = nM * 4, gp = new Float32Array(gn * 3), gd = new Float32Array(gn * 3), gc = new Float32Array(gn * 3);
  const gg = new THREE.BufferGeometry(); const ga = (n, a) => { const at = new THREE.BufferAttribute(a, 3); at.setUsage(THREE.DynamicDrawUsage); gg.setAttribute(n, at); return at; };
  const gPos = ga('position', gp), gDir = ga('dir', gd); ga('col', gc);
  const uH = { value: 900 };
  const glows = new THREE.Points(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH },
    vertexShader: `attribute vec3 col, dir; uniform float uH; varying vec3 vC; void main(){ vec3 tc=normalize(cameraPosition-position); float f=pow(max(0.,dot(tc,dir)),2.); vec4 v=viewMatrix*vec4(position,1.); float d=-v.z; float s=(.35+.75*f)*uH*projectionMatrix[1][1]*.55/d; vC=col*(.08+f)*exp(-d*.0006)*min(1.,s/3.+.25); v.xyz*=(1.-min(1.,.35/d)); gl_Position=projectionMatrix*v; gl_PointSize=clamp(s,2.,uH*.09); }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(exp(-r*r*24.)*.75+exp(-r*4.5)*.22*smoothstep(1.,.6,r)),1.); }` }));
  glows.frustumCulled = false; glows.renderOrder = 4; group.add(glows);
  moving.forEach((c, i) => { for (let j = 0; j < 4; j++) gc.set(j < 2 ? [1.5, 1.36, 1.1] : [.9, .03, .02], (i * 4 + j) * 3); });
  // ---------- kirish oldidagi "premium" mashinalar ----------
  const hero = {}; // id -> Group
  for (const [id, x, z, ry, col] of [['suv-a-hi', -11, 52.2, Math.PI / 2, [.012, .013, .016]], ['sedan-a-hi', 9.6, 52.6, -Math.PI / 2, [.74, .75, .77]], ['sport-hi', -19.5, 53.2, Math.PI / 2 + .12, null]]) {
    if (!models.has(`veh-${id}`)) continue;
    try {
      const b = bakeCar(`veh-${id}`, { keepPaint: true, translucent: true }); const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      if (b.merged) { const n = b.merged.attributes.position.count; b.merged.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array([...(col || [1, 1, 1]), 0]), 4)); const im = new THREE.InstancedMesh(b.merged, merged0, 1); b.merged.setAttribute('aRoll', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); im.setMatrixAt(0, new THREE.Matrix4()); im.frustumCulled = false; g.add(im); }
      for (const p of b.textured) g.add(new THREE.Mesh(p.geometry, carTexMaterial(p, false, true)));
      if (b.glass) { const gm = new THREE.Mesh(b.glass, glassM); gm.renderOrder = 2; g.add(gm); }
      const sh = new THREE.Mesh(flatQuad(), shadowMaterial(shadowTexture('car'), .85)); sh.scale.set(b.size.x * 1.35, 1, b.size.z * 1.22); sh.position.y = .015; g.add(sh);
      group.add(g); hero[id] = g;
    } catch (e) { console.warn('mashina tayyorlanmadi:', id, e); }
  }
  // ---------- yangilash ----------
  const M = new THREE.Matrix4(), H = new THREE.Matrix4(), o = [0, 0, 0, 0], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
  const info = { tris: 0, shown: 0 };
  let init = true, lastT = null;
  const driving = cars.filter((c) => c.tr), half = (c) => types[c.k].size.z / 2, o2 = [0, 0, 0, 0];
  const place = (c) => { if (c.wrap) c.s = ((c.s % c.tr.length) + c.tr.length) % c.tr.length; c.tr.at(c.s, c.off, o2); c.x = o2[0]; c.z = o2[1]; c.ry = Math.atan2(o2[2] * c.dir, o2[3] * c.dir); c.fx = Math.sin(c.ry); c.fz = Math.cos(c.ry); body(c, c.x, c.z, c.fx, c.fz); };
  for (const c of driving) place(c);
  function relocate(c) {
    const s0 = c.s;
    for (let n = 1; n <= 6; n++) {
      c.s = s0 + c.tr.length * .137 * n; place(c);
      if (driving.some((o) => o !== c && Math.abs(o.x - c.x) < 12 && Math.abs(o.z - c.z) < 12 && (touches(c, o) || Math.hypot(o.x - c.x, o.z - c.z) < 7))) continue;
      Object.assign(c, { vc: 0, stuck: 0, over: 0, by: null }); return true;
    }
    c.s = s0; place(c); c.stuck = c.over = 0; return false;
  }
  /** harakat: qizil chiroqda to'xtash va oldindagi mashinaga masofa saqlash */
  function drive(t, dt) {
    for (const c of driving) {
      let k = 1; // tezlik ulushi
      const len = c.tr.length;
      for (const q of c.stops) {
        if (isGreen(q.g, t)) continue;
        let d = c.dir * (q.s - c.s) - 3.7 - half(c); d = ((d % len) + len * 1.5) % len - len / 2;
        if (d > -.6 && d < 24 && d >= c.vc * c.vc / 18 - 1) k = Math.min(k, d < .15 ? 0 : Math.sqrt(Math.min(1, d / 14)));
      }
      let by = null, gap = 1e9;
      for (const o of driving) {
        if (o === c || o.hidden) continue;
        const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
        const ahead = dx * c.fx + dz * c.fz; if (ahead <= 0) continue;
        const along = c.fx * o.fx + c.fz * o.fz, cross = Math.abs(c.fx * o.fz - c.fz * o.fx);
        if (along < -.7 || Math.abs(dx * c.fz - dz * c.fx) > 2 + cross * 1.8) continue; // qarama-qarshi tasma yoki yon tomonda
        const g = ahead - half(c) - half(o) * along * along - 1.1 * cross - 1.3;
        if (g < gap) { gap = g; by = o; }
      }
      c.by = by;
      // ikkalasi bir-birini kutib qolsa, bittasi o'tadi
      if (by && by.by === c && cars.indexOf(c) < cars.indexOf(by) && c.fx * by.fx + c.fz * by.fz < .7) by = null;
      if (by) k = Math.min(k, gap <= 0 ? 0 : Math.sqrt(Math.min(1, gap / 11)));
      if (c.hold > 0) { c.hold -= dt; k = 0; c.vc = 0; }
      const want = c.v * k;
      c.vc = k === 0 && by ? 0 : c.vc + Math.max(-14 * dt, Math.min(3.5 * dt, want - c.vc));
      // uzoq tiqilib yoki ustma-ust qolgan mashina trekning boshqa bo'sh joyiga ko'chiriladi
      c.stuck = (by || c.by) && c.vc < .3 ? c.stuck + dt : 0; c.over = by && gap < -1.5 ? c.over + dt : 0;
      if ((c.stuck > 22 || c.over > 2) && relocate(c)) continue;
      if (!c.vc) continue;
      // qadam boshqa mashinaning ichiga olib kirsa, yurmaydi (chorraha, tasma boshiga qaytish)
      const s0 = c.s; c.s += c.dir * c.vc * dt; place(c);
      let hit = false;
      for (const o of driving) if (o !== c && !o.hidden && Math.abs(o.x - c.x) < 9 && Math.abs(o.z - c.z) < 9 && touches(c, o) && (o.x - c.x) * c.fx + (o.z - c.z) * c.fz > 0) { hit = o; break; }
      if (hit) { c.s = s0; place(c); c.vc = 0; c.by = hit; } else c.dist += c.vc * dt;
    }
  }
  function update(t, camera) {
    const dt = lastT === null ? 0 : Math.max(0, Math.min(.1, t - lastT)); lastT = t; if (dt) drive(t, dt);
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const fk = Math.tan(camera.fov * Math.PI / 360) / Math.tan(19 * Math.PI / 180);
    const cnt = types.map(() => [0, 0]); let nf = 0, mi = 0; info.tris = 0;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      M.makeRotationY(c.ry).setPosition(c.x, 0, c.z);
      if (c.hidden) { shadows.setMatrixAt(i, H.makeScale(0, 0, 0)); c.dirty = true; continue; }
      if (c.tr) {
        const s = Math.sin(c.ry), co = Math.cos(c.ry), sz = types[c.k].size, hl = sz.z / 2 + .02, hw = sz.x * .31;
        head.setMatrixAt(mi, H.copy(M).setPosition(c.x + s * hl, 0, c.z + co * hl)); tail.setMatrixAt(mi, H.copy(M).setPosition(c.x - s * hl, 0, c.z - co * hl));
        for (let j = 0; j < 4; j++) { const side = j % 2 ? 1 : -1, fwd = j < 2 ? 1 : -1, lx = side * hw, lz = fwd * hl, q = (mi * 4 + j) * 3; gp[q] = c.x + lx * co + lz * s; gp[q + 1] = j < 2 ? .68 : .82; gp[q + 2] = c.z - lx * s + lz * co; gd[q] = s * fwd; gd[q + 1] = 0; gd[q + 2] = co * fwd; }
        mi++;
      }
      if (c.tr || init || c.dirty) { c.dirty = false; const sz = types[c.k].size; const S = M.clone().scale(new THREE.Vector3(sz.x * 1.32, 1, sz.z * 1.22)); S.elements[13] = .016; shadows.setMatrixAt(i, S); }
      sph.center.set(c.x, .9, c.z); sph.radius = types[c.k].size.z * .6;
      if (!fr.intersectsSphere(sph)) continue;
      const d = sph.center.distanceTo(camera.position) * fk;
      if (d > (PHONE ? 110 : 210)) { farM.array.set(M.elements, nf * 16); farT.array.set([...c.col, c.on], nf * 4); if (types[c.k].t === 'taxi') farT.array.set([.9, .55, .02, c.on], nf * 4); nf++; info.tris += 36; continue; }
      const l = d < (PHONE ? 20 : 32) ? 0 : 1, set = sets[c.k][l], n = cnt[c.k][l]++;
      set.mats.array.set(M.elements, n * 16); set.tint.array.set([...c.col, c.on], n * 4); set.roll.array[n] = c.tr ? (c.dist / set.radius) % (Math.PI * 2) : 0; info.tris += set.tris;
    }
    init = false;
    const up = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * a.itemSize); a.needsUpdate = true; };
    sets.forEach((s, k) => s.forEach((set, l) => { const n = cnt[k][l]; for (const im of set.meshes) im.count = n; if (n) { up(set.mats, n); up(set.tint, n); up(set.roll, n); } }));
    farMesh.count = nf; if (nf) { up(farM, nf); up(farT, nf); }
    head.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = shadows.instanceMatrix.needsUpdate = true; gPos.needsUpdate = gDir.needsUpdate = true;
    head.count = tail.count = mi; gg.setDrawRange(0, mi * 4); shadows.count = cars.length;
    info.shown = cnt.reduce((a, b) => a + b[0] + b[1], nf);
  }
  /** alohida (instansiyasiz) mashina, masalan haydash uchun. id: 'sedan-a', 'sedan-a-hi', ... (veh-<id>.glb yuklangan bo'lishi kerak).
   *  Qaytadi: { group (yuzi +z, g'ildiraklar y=0 da), size, radius (g'ildirak), setRoll(rad), setOn(chiroqlar va haydovchi silueti), dispose() } */
  function makeCar(id, { color = [.74, .75, .77], driver } = {}) {
    if (!models.has(`veh-${id}`)) return null;
    const b = bakeCar(`veh-${id}`, { keepPaint: !!color, translucent: true, driver }); if (!b) return null;
    const g = new THREE.Group(), rolls = [], own = [];
    const tint = new THREE.InstancedBufferAttribute(new Float32Array([...(color || [1, 1, 1]), 0]), 4);
    const add = (geo, mat) => {
      const roll = new THREE.InstancedBufferAttribute(new Float32Array(1), 1); geo.setAttribute('aRoll', roll); geo.setAttribute('aTint', tint); rolls.push(roll);
      const im = new THREE.InstancedMesh(geo, mat, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.frustumCulled = false; g.add(im); own.push(geo); return im;
    };
    if (b.merged) add(b.merged, merged0);
    const texm = b.textured.map((p) => { const m = carTexMaterial(p, true, false); add(p.geometry, m); return m; });
    if (b.glass) { const gm = new THREE.Mesh(b.glass, glassM); gm.renderOrder = 2; g.add(gm); own.push(b.glass); }
    const sh = new THREE.Mesh(flatQuad(), shadowMaterial(shadowTexture('car'), .85)); sh.scale.set(b.size.x * 1.35, 1, b.size.z * 1.22); sh.position.y = .015; g.add(sh);
    return {
      group: g, size: b.size, radius: b.radius,
      setRoll(a) { for (const r of rolls) { r.array[0] = a; r.needsUpdate = true; } },
      setOn(on) { tint.array[3] = on ? 1 : 0; tint.needsUpdate = true; },
      dispose() { g.removeFromParent(); for (const x of own) x.dispose(); for (const m of texm) m.dispose(); sh.geometry.dispose(); sh.material.map.dispose(); sh.material.dispose(); },
    };
  }
  /** yo'ldagi mashinaning alohida nusxasi (avariyada pachoqlash uchun) */
  const copy = (c) => makeCar(types[c.k].t, { color: ['taxi', 'bus'].includes(types[c.k].t) ? null : c.col.slice(0, 3) });
  const typeOf = (c) => types[c.k].t;
  return { group, update, info, uH, cars, hero, makeCar, copy, typeOf };
}
