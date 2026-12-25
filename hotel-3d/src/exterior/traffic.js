// Mashinalar: haqiqiy modellar (yaqinda to'liq, uzoqda yengil nusxa), yo'l bo'laklarida harakat,
// old/orqa chiroqlar, yo'ldagi nur dog'lari va kontakt soyalar.
import * as THREE from 'three';
import { Track } from './layout.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../config.js';
import { staticParts, models } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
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

/** model -> { merged (vertex rang + PBR), textured: [{geometry, material}], size } */
function bakeCar(id, { keepPaint, far, translucent }) {
  const s = staticParts(id); if (!s) return null;
  const merged = [], textured = [], glass = [];
  for (const p of s.parts) {
    const m = p.material, g = p.geometry, n = g.attributes.position.count, tris = g.index.count / 3;
    const isGlass = /^glass|^lens/i.test(p.name);
    if (translucent && isGlass) { glass.push(g); continue; }
    if (m.map && !(far && tris < 700) && !isGlass) { textured.push({ geometry: g, material: m }); continue; }
    const col = new Float32Array(n * 3), pbr = new Float32Array(n * 4), type = classify(p.name);
    const paint = /^paint/i.test(p.name) && keepPaint ? 1 : 0;
    let c = [m.color.r, m.color.g, m.color.b], rough = m.roughness, metal = m.metalness;
    if (paint) { rough = .27; metal = .55; c = [1, 1, 1]; }
    else if (/^paint/i.test(p.name)) { rough = .3; metal = .35; }
    if (isGlass) { c = [.012, .018, .028]; rough = .04; metal = .65; }
    if (type === 1 || type === 4) { c = [.55, .58, .62]; rough = .12; metal = .7; }
    if (type === 2) { c = [.16, .006, .006]; rough = .18; metal = .2; }
    const smp = m.map ? sampler(m.map) : null, uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < n; i++) {
      const t = smp ? smp(uv.getX(i), uv.getY(i)) : null;
      col.set(t ? [c[0] * t[0], c[1] * t[1], c[2] * t[2]] : c, i * 3);
      pbr.set([rough, metal, type === 4 ? (pos.getZ(i) > 0 ? 1 : 2) : type, paint], i * 4);
    }
    const o = new THREE.BufferGeometry(); o.index = g.index; o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal);
    o.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.setAttribute('aPBR', new THREE.BufferAttribute(pbr, 4)); merged.push(o);
  }
  return { merged: merged.length ? mergeGeometries(merged, false) : null, textured, glass: glass.length ? mergeGeometries(glass.map((g) => { const o = new THREE.BufferGeometry(); o.index = g.index; o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); return o; }), false) : null, size: s.size, box: s.box };
}

function carMaterial(physical, instanced = true) {
  const P = { color: 0xffffff, vertexColors: true, roughness: .3, metalness: .5 };
  const mat = physical ? new THREE.MeshPhysicalMaterial({ ...P, clearcoat: .55, clearcoatRoughness: .24 }) : new THREE.MeshStandardMaterial(P);
  return patch(mat, {
    vpbr: true, envK: 1.15, key: 'car' + physical + instanced, emiK: .8,
    vertex: (v, head) => {
      head.push('attribute vec4 aPBR; attribute vec4 aTint; varying vec4 vPBR; varying float vOn;');
      return v.replace('#include <color_vertex>', '#include <color_vertex>\n vPBR = aPBR; vOn = aTint.w; vColor.rgb = mix(color.rgb, aTint.rgb, aPBR.w);');
    },
    fragment: (f, head) => {
      head.push('varying vec4 vPBR; varying float vOn;');
      f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPBR.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPBR.y;');
      f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float k = vPBR.z; if (k > .5) { vec3 lc = k < 1.5 ? vec3(3.2,2.9,2.3) : k < 2.5 ? vec3(2.6,.06,.03) : vec3(.5,.22,.02); totalEmissiveRadiance += lc * mix(.035, 1., vOn) * (k > 2.5 ? .35 : 1.); } }`);
      if (physical) f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= vPBR.w;');
      return f;
    },
  });
}

export function buildTraffic(L) {
  const R = rng(41), group = new THREE.Group();
  const types = [];
  for (const t of TYPES) {
    const keepPaint = !['taxi', 'bus'].includes(t);
    let a, b; try { a = models.has(`veh-${t}`) ? bakeCar(`veh-${t}`, { keepPaint }) : null; b = models.has(`veh-${t}-l1`) ? bakeCar(`veh-${t}-l1`, { keepPaint, far: true }) : null; } catch (e) { console.warn('mashina tayyorlanmadi:', t, e); }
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
    for (const p of L.parked) { if (Math.hypot(p.x - 25, p.z - 96) < 14) continue; cars.push({ k: rnd(), x: p.x, z: p.z, ry: p.ry, col: paint(), on: 0 }); }
    const lane = (tr, off, dir, n, v, busEvery = 0) => { const ph = R() * tr.length; for (let i = 0; i < n; i++) cars.push({ k: busEvery && i % busEvery === 3 && byName.bus !== undefined ? byName.bus : rnd(), tr, off, dir, s: ph + i * tr.length / n + (R() - .5) * tr.length / n * .45, v, col: paint(), on: 1 }); };
    lane(L.ring, 2.3, 1, 19, 11.5); lane(L.ring, 6.0, 1, 13, 10, 7); lane(L.ring, -2.3, -1, 19, 12); lane(L.ring, -6.0, -1, 13, 10.5, 8);
    // ochiq yo'llar uchida mashinalar to'planib qolmasligi uchun: borish + burilish + qaytish = yopiq halqa
    const loop = (tr, off) => {
      const n = Math.max(8, Math.round(tr.length / 4)), A = [], B = [], o = [0, 0, 0, 0];
      for (let i = 0; i <= n; i++) { const s = 3 + (tr.length - 6) * i / n; tr.at(s, off, o); A.push([o[0], o[1]]); tr.at(s, -off, o); B.push([o[0], o[1]]); }
      const turn = (s, sign) => { tr.at(s, 0, o); const [x, z, dx, dz] = o, P = []; for (let i = 1; i < 6; i++) { const a = i / 6 * Math.PI, c = Math.cos(a) * off * sign, f = Math.sin(a) * Math.abs(off) * sign; P.push([x - dz * c + dx * f, z + dx * c + dz * f]); } return P; };
      return new Track([...A, ...turn(tr.length - 3, 1), ...B.reverse(), ...turn(3, -1)], true);
    };
    lane(loop(L.hr, 2.25), 0, 1, 6, 6.2);
    lane(loop(L.rad1, 2.2), 0, 1, 7, 9);
  }
  // ---------- instansiyalar ----------
  const count = types.map((_, k) => cars.filter((c) => c.k === k).length);
  const merged0 = carMaterial(true), merged1 = carMaterial(false);
  const sets = types.map((ty, k) => [0, 1].map((l) => {
    const n = Math.max(1, count[k]), lod = ty.lod[l];
    const mats = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); mats.setUsage(THREE.DynamicDrawUsage);
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); tint.setUsage(THREE.DynamicDrawUsage);
    const meshes = [];
    const add = (geo, mat) => { const g = new THREE.BufferGeometry(); g.index = geo.index; for (const a of Object.keys(geo.attributes)) g.setAttribute(a, geo.attributes[a]); g.setAttribute('aTint', tint); const im = new THREE.InstancedMesh(g, mat, n); im.instanceMatrix = mats; im.count = 0; im.frustumCulled = false; group.add(im); meshes.push(im); };
    if (lod.merged) add(lod.merged, l ? merged1 : merged0);
    for (const p of lod.textured) add(p.geometry, patch(new THREE.MeshStandardMaterial({ map: p.material.map, color: p.material.color, roughness: .28, metalness: .35 }), { envK: 1.3, key: 'cartex' }));
    return { meshes, mats, tint, tris: (lod.merged?.index.count || 0) / 3 + lod.textured.reduce((s, p) => s + p.geometry.index.count / 3, 0) };
  }));
  // juda uzoq: ikki qutili siluet
  const farGeo = (() => {
    const box = (w, h, d, y, z, rough, metal, col, paintK) => { const g = new THREE.BoxGeometry(w, h, d).translate(0, y, z); g.deleteAttribute('uv'); const n = g.attributes.position.count; const c = new Float32Array(n * 3), p = new Float32Array(n * 4); for (let i = 0; i < n; i++) { c.set(col, i * 3); p.set([rough, metal, 0, paintK], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aPBR', new THREE.BufferAttribute(p, 4)); return g; };
    return mergeGeometries([box(1.82, .62, 4.4, .6, 0, .3, .5, [1, 1, 1], 1), box(1.6, .5, 2.3, 1.16, -.25, .08, .6, [.015, .02, .03], 0), box(1.62, .08, 1.7, 1.43, -.35, .3, .5, [1, 1, 1], 1)], false);
  })();
  const farM = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cars.length) * 16), 16), farT = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cars.length) * 4), 4); farM.setUsage(THREE.DynamicDrawUsage); farT.setUsage(THREE.DynamicDrawUsage);
  farGeo.setAttribute('aTint', farT); const farMesh = new THREE.InstancedMesh(farGeo, merged1, Math.max(1, cars.length)); farMesh.instanceMatrix = farM; farMesh.count = 0; farMesh.frustumCulled = false; group.add(farMesh);
  // ---------- kontakt soya ----------
  const nC = Math.max(1, cars.length);
  const shadows = new THREE.InstancedMesh(flatQuad(), shadowMaterial(shadowTexture('car'), .8), nC); shadows.frustumCulled = false; group.add(shadows);
  // ---------- yo'ldagi fara nuri ----------
  const moving = cars.filter((c) => c.tr); const nM = Math.max(1, moving.length);
  const beamMat = (frag) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    vertexShader: `varying vec2 vU; varying float vD; void main(){ vU=uv; vec4 w=instanceMatrix*vec4(position,1.); vD=distance(w.xyz,cameraPosition); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `varying vec2 vU; varying float vD; void main(){ ${frag} }` });
  const head = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 15).rotateX(-Math.PI / 2).translate(0, .045, 9.2), beamMat(`float x=(vU.x-.5)*5.; float t=1.-vU.y; float l=exp(-pow((abs(x)-.62*(1.-t*.7))/(.35+t*1.1),2.))+exp(-x*x/(.5+t*3.))*.35; float f=smoothstep(0.,.14,t)*pow(1.-t,1.6); gl_FragColor=vec4(vec3(1.,.9,.72)*l*f*.34*exp(-vD*.0012),1.);`), nM);
  const tail = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.8, 4).rotateX(-Math.PI / 2).translate(0, .046, -3.6), beamMat(`vec2 p=(vU-.5)*2.; gl_FragColor=vec4(vec3(1.,.04,.02)*.14*max(0.,1.-dot(p,p)),1.);`), nM);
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
  moving.forEach((c, i) => { for (let j = 0; j < 4; j++) gc.set(j < 2 ? [2.4, 2.2, 1.8] : [1.7, .05, .03], (i * 4 + j) * 3); });
  // ---------- kirish oldidagi "premium" mashinalar ----------
  const hero = [];
  for (const [id, x, z, ry, col] of [['suv-a-hi', -11, 52.2, Math.PI / 2, [.012, .013, .016]], ['sedan-a-hi', 9.6, 52.6, -Math.PI / 2, [.74, .75, .77]], ['sport-hi', -19.5, 53.2, Math.PI / 2 + .12, null]]) {
    if (!models.has(`veh-${id}`)) continue;
    try {
      const b = bakeCar(`veh-${id}`, { keepPaint: true, translucent: true }); const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      if (b.merged) { const n = b.merged.attributes.position.count; b.merged.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array([...(col || [1, 1, 1]), 0]), 4)); const im = new THREE.InstancedMesh(b.merged, carMaterial(true), 1); im.setMatrixAt(0, new THREE.Matrix4()); im.frustumCulled = false; g.add(im); }
      for (const p of b.textured) g.add(new THREE.Mesh(p.geometry, patch(new THREE.MeshPhysicalMaterial({ map: p.material.map, color: p.material.color, roughness: .22, metalness: .4, clearcoat: 1, clearcoatRoughness: .05 }), { envK: 1.1, key: 'herotex' })));
      if (b.glass) { const gm = new THREE.Mesh(b.glass, patch(new THREE.MeshPhysicalMaterial({ color: 0x0b1018, roughness: .02, metalness: .2, transparent: true, opacity: .55, clearcoat: 1, depthWrite: false }), { envK: 1.6, key: 'herog' })); gm.renderOrder = 2; g.add(gm); }
      const sh = new THREE.Mesh(flatQuad(), shadowMaterial(shadowTexture('car'), .85)); sh.scale.set(b.size.x * 1.35, 1, b.size.z * 1.22); sh.position.y = .015; g.add(sh);
      group.add(g); hero.push(g);
    } catch (e) { console.warn('mashina tayyorlanmadi:', id, e); }
  }
  // ---------- yangilash ----------
  const M = new THREE.Matrix4(), o = [0, 0, 0, 0], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
  const info = { tris: 0, shown: 0 };
  let init = true;
  function update(t, camera) {
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const fk = Math.tan(camera.fov * Math.PI / 360) / Math.tan(19 * Math.PI / 180);
    const cnt = types.map(() => [0, 0]); let nf = 0, mi = 0; info.tris = 0;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.tr) { c.tr.at(c.s + c.dir * c.v * t, c.off, o); c.x = o[0]; c.z = o[1]; c.ry = Math.atan2(o[2] * c.dir, o[3] * c.dir); }
      M.makeRotationY(c.ry).setPosition(c.x, 0, c.z);
      if (c.tr) {
        head.setMatrixAt(mi, M); tail.setMatrixAt(mi, M);
        const s = Math.sin(c.ry), co = Math.cos(c.ry), sz = types[c.k].size, hl = sz.z / 2 + .02, hw = sz.x * .31;
        for (let j = 0; j < 4; j++) { const side = j % 2 ? 1 : -1, fwd = j < 2 ? 1 : -1, lx = side * hw, lz = fwd * hl, q = (mi * 4 + j) * 3; gp[q] = c.x + lx * co + lz * s; gp[q + 1] = j < 2 ? .68 : .82; gp[q + 2] = c.z - lx * s + lz * co; gd[q] = s * fwd; gd[q + 1] = 0; gd[q + 2] = co * fwd; }
        mi++;
      }
      if (c.tr || init) { const sz = types[c.k].size; const S = M.clone().scale(new THREE.Vector3(sz.x * 1.32, 1, sz.z * 1.22)); S.elements[13] = .016; shadows.setMatrixAt(i, S); }
      sph.center.set(c.x, .9, c.z); sph.radius = types[c.k].size.z * .6;
      if (!fr.intersectsSphere(sph)) continue;
      const d = sph.center.distanceTo(camera.position) * fk;
      if (d > 230) { farM.array.set(M.elements, nf * 16); farT.array.set([...c.col, c.on], nf * 4); if (types[c.k].t === 'taxi') farT.array.set([.9, .55, .02, c.on], nf * 4); nf++; info.tris += 36; continue; }
      const l = d < 48 ? 0 : 1, set = sets[c.k][l], n = cnt[c.k][l]++;
      set.mats.array.set(M.elements, n * 16); set.tint.array.set([...c.col, c.on], n * 4); info.tris += set.tris;
    }
    init = false;
    const up = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * a.itemSize); a.needsUpdate = true; };
    sets.forEach((s, k) => s.forEach((set, l) => { const n = cnt[k][l]; for (const im of set.meshes) im.count = n; if (n) { up(set.mats, n); up(set.tint, n); } }));
    farMesh.count = nf; if (nf) { up(farM, nf); up(farT, nf); }
    head.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = shadows.instanceMatrix.needsUpdate = true; gPos.needsUpdate = gDir.needsUpdate = true;
    head.count = tail.count = mi; gg.setDrawRange(0, mi * 4); shadows.count = cars.length;
    info.shown = cnt.reduce((a, b) => a + b[0] + b[1], nf);
  }
  return { group, update, info, uH, cars };
}
