import { PHONE } from '../mobile.js';
// O'simliklar: haqiqiy 3D modellar (yaqinda), o'sha modellardan chizilgan impostorlar (uzoqda), dithering bilan o'tish.
import * as THREE from 'three';
import { PARK, rng } from '../config.js';
import { staticParts } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { inLake, lakePt, podiumXZ, Track, CLEAR, blocksView } from './layout.js';

const TAU = Math.PI * 2;
// kind: tree | bush | small ; near: to'liq model masofasi; tint: barg rangi ko'paytmasi
const SPECIES = {
  'archa-column': { kind: 'tree', near: 75, wind: .06, tint: [1.02, 1.08, 1.0] },
  'archa-thuja': { kind: 'tree', near: 75, wind: .05 },
  'archa-tog': { kind: 'tree', near: 85, wind: .05, tint: [1.05, 1.1, 1.05] },
  'spruce-a': { kind: 'tree', near: 65, wind: .1 },
  'fir-b': { kind: 'tree', near: 60, wind: .09, tint: [.8, .9, .85] },
  'spruce-blue': { kind: 'tree', near: 80, wind: .06 },
  'pine': { kind: 'tree', near: 65, wind: .12 },
  'chinar': { kind: 'tree', near: 75, wind: .14 },
  'linden': { kind: 'tree', near: 75, wind: .1 },
  'elm': { kind: 'tree', near: 70, wind: .14 },
  'tree-lite': { kind: 'tree', near: 55, wind: .12 },
  'birch': { kind: 'tree', near: 70, wind: .18 },
  'willow': { kind: 'tree', near: 80, wind: .2 },
  'laurel-tree': { kind: 'tree', near: 55, wind: .05 },
  'archa-shrub-a': { kind: 'bush', near: 55, wind: .015 },
  'archa-shrub-b': { kind: 'bush', near: 55, wind: .015 },
  'archa-shrub-c': { kind: 'bush', near: 55, wind: .012 },
  'bush-round': { kind: 'bush', near: 48, wind: .015 },
  'bush-laurel': { kind: 'bush', near: 48, wind: .02 },
  'flowers-geranium': { kind: 'small', near: 48, wind: .025, tint: [1.15, 1.05, 1.05] },
  'flowers-purple': { kind: 'small', near: 34, wind: .02 },
  'flowers-daisy': { kind: 'small', near: 40, wind: .03, tint: [.82, .82, .82] },
  'grass-a': { kind: 'small', near: 55, wind: .07 },
  'grass-b': { kind: 'small', near: 55, wind: .09 },
  'grass-c': { kind: 'small', near: 40, wind: .06 },
};
export const VEG_IDS = Object.keys(SPECIES).map((s) => `veg-${s}`);
const ELEV = [.12, .52, 1.0, 1.47], AZ = 8;   // oxirgi qator - tepadan qaralganda
// shomgi ko'k yorug'lik barglarni kulrang qilib yubormasligi uchun
const GREEN = { 'archa-column': [1.12, 1.25, .92], 'archa-thuja': [1.15, 1.25, .9], 'archa-tog': [1.15, 1.25, .95], 'spruce-a': [1.1, 1.22, .9], 'fir-b': [.95, 1.08, .8], pine: [1.15, 1.22, .85], chinar: [1.25, 1.35, .75], linden: [1.2, 1.35, .75], elm: [1.2, 1.3, .75], 'tree-lite': [1.15, 1.3, .75], birch: [1.25, 1.35, .7], willow: [1.25, 1.35, .7], 'laurel-tree': [1.15, 1.25, .85], 'bush-round': [1.15, 1.25, .85], 'bush-laurel': [1.1, 1.2, .85], 'archa-shrub-a': [1.15, 1.25, .9], 'archa-shrub-b': [1.15, 1.25, .9], 'archa-shrub-c': [1.15, 1.25, .9], 'grass-a': [1.1, 1.2, .85], 'grass-c': [1.1, 1.2, .85], 'spruce-blue': [1.0, 1.1, 1.05] };

// ---------- joylashtirish ----------
export function plantWorld(L) {
  const R = rng(29), P = [];
  const add = (sp, x, z, s = 1, y = 0, w = 1) => P.push({ sp, x, y, z, s: s * (.9 + R() * .2), w: sp === 'archa-column' ? 1.4 : w, ry: R() * TAU });
  const pick = (a) => a[R() * a.length | 0];
  const clearOK = (x, z) => !CLEAR.some(([a, b, r]) => Math.hypot(x - a, z - b) < r) && !blocksView(x, z, 3);
  // Kirish kamerasi konusi: baland daraxt qo'ymaymiz
  const inCone = (x, z) => z < 100 && z > 30 && Math.abs(x - (25 - 28 * (96 - z) / 76)) < .62 * Math.max(0, 96 - z) + 5;

  // xiyobon: ikki qator ustunsimon archa
  for (const x of [-11.6, 3.6]) for (const z of [72.6, 80.4, 98, 105.5, 119]) add('archa-column', x, z, x > 0 && z < 90 ? .62 : .85);
  // gulzorlar
  L.beds.forEach(([bx, bz, rx, rz, rot], bi) => {
    const c = Math.cos(rot), s = Math.sin(rot); const at = (u, v) => [bx + u * c - v * s, bz + u * s + v * c];
    const long = rz > rx * 2;
    for (let u = -rx; u <= rx; u += .42) for (let v = -rz; v <= rz; v += .42) {
      const ju = u + (R() - .5) * .22, jv = v + (R() - .5) * .22; const e = (ju / rx) ** 2 + (jv / rz) ** 2; if (e > .9) continue;
      const [x, z] = at(ju, jv); const band = long ? Math.floor((jv + rz) / 1.6) % 3 : (e < .22 ? 0 : e < .6 ? 1 : 2);
      if (band === 0) { if (R() < .16) add(pick(['bush-laurel', 'bush-round', 'archa-shrub-a']), x, z, .55); else if (R() < .5) add('flowers-daisy', x, z, 1); }
      else if (band === 1) add(bi % 3 === 1 ? 'flowers-geranium' : 'flowers-purple', x, z, bi % 3 === 1 ? 1.05 : .9);
      else add('flowers-geranium', x, z, .85);
    }
    if (!long) add(bi % 2 ? 'archa-shrub-c' : 'laurel-tree', bx, bz, bi % 2 ? 1.5 : .8);
    else for (const v of [-rz * .55, rz * .55]) { const [x, z] = at(0, v); add('archa-shrub-c', x, z, 1.35); }
  });
  // podium atrofidagi yashil to'siq
  { const t = new Track(podiumXZ(160, 1.085), true); t.each(1.25, (x, z, dx, dz, s) => { if (z > 0 && Math.abs(x) < 24) return; const k = Math.floor(s / 6.25) % 2; add(k ? 'bush-round' : 'archa-shrub-b', x, z, .85); });
    const t2 = new Track(podiumXZ(160, 1.14), true); t2.each(5.2, (x, z) => { if (z > 0 && Math.abs(x) < 26) return; add('archa-shrub-c', x, z, 2.1); }); }
  // kirish yonidagi ko'k archalar
  for (const x of [-25.5, 25.5]) { add('spruce-blue', x, 48.5, .82); add('archa-thuja', x + Math.sign(x) * 4.6, 51, .8); add('archa-shrub-a', x - Math.sign(x) * 1.6, 52.5, 1.1); add('bush-round', x + Math.sign(x) * 1.8, 53, 1); }
  // halqa yo'l bo'ylab xiyobon
  L.hr.each(10.5, (x, z, dx, dz) => {
    const f = L.front(x, z); const o = f ? 7.6 : 14.2; const X = x - dz * L.OUT * o, Z = z + dx * L.OUT * o;
    if (Math.abs(X) < 30 && Z > 0) return; if (!clearOK(X, Z) || inCone(X, Z) || (X > 70 && Math.abs(Z - 6) < 10) || (X < -70 && Math.abs(Z + 4) < 10) || inLake(X, Z, 8)) return;
    add(Z > 40 ? 'archa-column' : pick(['linden', 'elm', 'linden']), X, Z, Z > 40 ? .95 : .8);
  });
  // mehmonxona yon maydoni: archalar qatori (Ko'cha ko'rinishi uchun ramka)
  for (const sx of [-1, 1]) for (const [x, z, sp] of [[33, 54, 'archa-column'], [40, 53.4, 'archa-thuja'], [47, 52, 'spruce-blue'], [54, 48.5, 'archa-column'], [60, 40, 'spruce-blue'], [63, 26, 'archa-thuja'], [63.5, 14, 'archa-column']]) { if (!blocksView(sx * x, z, 1)) add(sp, sx * x, z, sp === 'spruce-blue' ? .75 : .8); }
  // old bog': yirik daraxtlar (kompozitsiya)
  for (const [sp, x, z, s] of [['linden', -33, 97, 1], ['chinar', -47, 88, .95], ['archa-tog', -22, 91, .9], ['birch', -25, 77, .75], ['spruce-blue', -34, 74, .8], ['elm', -55, 74, 1], ['linden', -30, 112, .9], ['birch', -20, 118, .8],
    ['birch', 17, 117, .85], ['linden', 30, 106, .9], ['elm', 44, 98, .95], ['archa-tog', 34, 114, .85], ['chinar', 57, 92, 1], ['spruce-blue', 46, 79, .85], ['pine', 58, 80, .8], ['elm', -12, 126, .8],
    ['willow', -55, 122, 1], ['willow', 47, 122, 1.05], ['willow', 68, 188, 1.1], ['willow', 26, 213, .9], ['birch', 80, 170, .9], ['linden', 46, 232, 1],
    ['archa-thuja', -18, 70.5, .7], ['archa-thuja', -44, 68, .8], ['chinar', 84, 92, 1], ['linden', 92, 64, .95], ['spruce-a', 96, 40, .8], ['pine', 90, 108, .9], ['fir-b', 76, 104, .8]]) add(sp, x, z, s);
  // archa guruhlari (o'rta plan)
  for (const [x, z] of [[-42, 102], [52, 108], [-64, 96], [72, 92], [20, 130], [-34, 126]]) for (let i = 0; i < 7; i++) { const a = R() * TAU, r = R() * 6; const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (inLake(X, Z, 7) || inCone(X, Z) || !L.isGrass(X, Z)) continue; add(pick(['archa-column', 'archa-thuja', 'spruce-blue', 'archa-shrub-a']), X, Z, .55 + R() * .45); }
  // bog': guruh-guruh daraxtlar
  const grassAround = (x, z, m) => L.isGrass(x, z) && L.isGrass(x + m, z) && L.isGrass(x - m, z) && L.isGrass(x, z + m) && L.isGrass(x, z - m);
  const clusters = [];
  for (let i = 0; i < 2400 && clusters.length < 250; i++) { const x = PARK.x + (R() - .5) * 2 * PARK.r, z = PARK.z + (R() - .5) * 2 * PARK.r; if (L.free(x, z, 6) && grassAround(x, z, 3) && clearOK(x, z) && !(z > 62 && z < 128 && Math.abs(x + 4) < 66)) clusters.push([x, z]); }
  let trees = 0;
  for (const [cx, cz] of clusters) {
    const t = R(); const set = t < .22 ? ['spruce-a', 'spruce-a', 'fir-b', 'pine'] : t < .34 ? ['archa-column', 'archa-thuja', 'spruce-blue'] : t < .56 ? ['linden', 'linden', 'elm'] : t < .72 ? ['chinar', 'tree-lite', 'elm'] : t < .82 ? ['birch', 'tree-lite'] : ['tree-lite', 'linden', 'elm', 'fir-b'];
    const n = 4 + R() * 6 | 0;
    for (let i = 0; i < n; i++) { const a = R() * TAU, r = 2 + R() * 11; const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (!L.free(x, z, 3) || !grassAround(x, z, 2) || !clearOK(x, z) || inCone(x, z)) continue; if (P.some((p) => SPECIES[p.sp].kind === 'tree' && Math.abs(p.x - x) < 3.4 && Math.abs(p.z - z) < 3.4)) continue; add(pick(set), x, z, .72 + R() * .45); trees++; }
    if (Math.hypot(cx, cz - 60) < 190) for (let i = 0; i < 4; i++) { const x = cx + (R() - .5) * 14, z = cz + (R() - .5) * 14; if (L.free(x, z, 2) && grassAround(x, z, 1)) add(pick(['bush-round', 'bush-laurel', 'archa-shrub-a', 'archa-shrub-b', 'grass-b']), x, z, 1 + R() * .5); }
  }
  // tashqi halqa
  for (let i = 0; i < 190; i++) { const t = i / 190 * TAU, r = PARK.r + 15; add(['tree-lite', 'spruce-a', 'linden', 'fir-b'][i % 4], PARK.x + Math.cos(t) * r, PARK.z + Math.sin(t) * r, .65 + R() * .2); }
  // ko'l bo'yi: qamishsimon o't va butalar
  for (let i = 0; i < 70; i++) { const a = R() * TAU; const [x, z] = lakePt(a, -.9); const k = 3 + R() * 4 | 0; for (let j = 0; j < k; j++) { const X = x + (R() - .5) * 2, Z = z + (R() - .5) * 2; if (inLake(X, Z, -.35)) add(pick(['grass-b', 'grass-b', 'grass-c', 'grass-a']), X, Z, 1 + R() * .7, -.42); } }
  // Bog' kamerasi oldidagi pastki o'simliklar
  for (let i = 0; i < 150; i++) { const x = 30 + R() * 34, z = 190 + R() * 18; if (inLake(x, z, 8.5) === false && L.isGrass(x, z) && Math.hypot(x - 62, z - 214) > 8) add(pick(['grass-a', 'grass-c', 'bush-round', 'archa-shrub-a', 'flowers-daisy', 'flowers-purple', 'flowers-geranium', 'grass-b']), x, z, .8 + R() * .5); }
  // old bog' maysasidagi butalar
  for (let i = 0; i < 420; i++) { const x = -52 + R() * 112, z = 72 + R() * 52; if (!L.isGrass(x, z) || !L.isGrass(x + 1.2, z) || !L.isGrass(x - 1.2, z) || Math.hypot(x - 25, z - 96) < 9) continue; const n = Math.sin(x * .31 + 2) * Math.cos(z * .27) + R() * .6; if (n < .5) continue; add(pick(['bush-round', 'bush-laurel', 'archa-shrub-a', 'archa-shrub-b', 'grass-a', 'grass-c', 'grass-b']), x, z, .7 + R() * .6); }
  return P;
}

// ---------- model tayyorlash: barg normallari va "ichki soya" (vertex AO) ----------
function prepare(sp, cfg) {
  const s = staticParts(`veg-${sp}`); if (!s) return null;
  const small = cfg.kind === 'small';
  const isLeaf = (p) => p.material.alphaTest > 0 || p.material.transparent || /leaf|leav|needle|branch|petal|kiparis|flower|grass|Tree_1|geran|material_(25|47|0)|09_|buddle|scene|green|white|yellow/i.test(p.name) && !/bark|trunk|trank|kora/i.test(p.name);
  const leafBox = new THREE.Box3(); for (const p of s.parts) if (isLeaf(p)) leafBox.union(p.geometry.boundingBox);
  if (leafBox.isEmpty()) leafBox.copy(s.box);
  const c = leafBox.getCenter(new THREE.Vector3()), r = leafBox.getSize(new THREE.Vector3()).multiplyScalar(.5);
  const H = s.box.max.y; let rad = .05;
  const parts = s.parts.map((p) => {
    const g = p.geometry, pos = g.attributes.position, nrm = g.attributes.normal, leaf = isLeaf(p), col = new Float32Array(pos.count * 3);
    const old = g.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); rad = Math.max(rad, Math.hypot(x, z));
      let ao;
      if (small) ao = THREE.MathUtils.lerp(.55, 1.1, Math.min(1, y / H * 1.3));
      else if (leaf) { const d = Math.hypot((x - c.x) / r.x, (y - c.y) / r.y, (z - c.z) / r.z); ao = THREE.MathUtils.lerp(.4, 1.12, THREE.MathUtils.smoothstep(d, .25, 1.05)) * THREE.MathUtils.lerp(.7, 1.08, Math.min(1, Math.max(0, (y - leafBox.min.y) / (r.y * 2)))); }
      else ao = THREE.MathUtils.lerp(.55, 1, Math.min(1, y / 1.2)) * (y > leafBox.min.y + r.y * .5 ? .65 : 1);
      for (let k = 0; k < 3; k++) col[i * 3 + k] = ao * (old ? old.getComponent(i, k) : 1) * (leaf ? (GREEN[sp]?.[k] ?? cfg.tint?.[k] ?? 1) : 1);
      if (leaf) {
        let ox = (x - c.x) / (r.x * r.x), oy = (y - c.y) / (r.y * r.y) + (small ? 3 : .25 / r.y), oz = (z - c.z) / (r.z * r.z); const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
        let nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i); if (nx * ox + ny * oy + nz * oz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const m = .74; nx = nx * (1 - m) + ox * m; ny = ny * (1 - m) + oy * m; nz = nz * (1 - m) + oz * m; const l = Math.hypot(nx, ny, nz) || 1; nrm.setXYZ(i, nx / l, ny / l, nz / l);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const src = p.material, map = src.map || null; if (map) map.anisotropy = 4;
    return { geometry: g, leaf, map, color: src.color.clone(), alphaTest: leaf && map ? (src.alphaTest || .5) : 0, tris: g.index.count / 3 };
  });
  return { parts, H, R: rad, tris: parts.reduce((a, p) => a + p.tris, 0) };
}

// ---------- impostor atlas ----------
function bake(renderer, m, kind) {
  const chPx = (kind === 'tree' ? 192 : kind === 'bush' ? 112 : 72) / (PHONE ? 2 : 1);
  const Wm = m.R * 2 * 1.04;
  const Hm = Math.max(...ELEV.map((e) => m.H * Math.cos(e) + m.R * 2 * Math.sin(e))) * 1.04;
  const ch = chPx, cw = Math.round(THREE.MathUtils.clamp(chPx * Wm / Hm, chPx * .35, chPx * 1.6) / 4) * 4;
  const rt = new THREE.WebGLRenderTarget(cw * AZ, ch * ELEV.length, { samples: PHONE ? 0 : 4, generateMipmaps: false });
  rt.texture.colorSpace = THREE.SRGBColorSpace; rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; rt.texture.anisotropy = 4;
  const sc = new THREE.Scene();
  for (const p of m.parts) sc.add(new THREE.Mesh(p.geometry, new THREE.MeshBasicMaterial({ map: p.map, color: p.color, vertexColors: true, alphaTest: p.alphaTest, side: THREE.DoubleSide, alphaToCoverage: p.alphaTest > 0, fog: false })));
  const cam = new THREE.OrthographicCamera(-Wm / 2, Wm / 2, Hm / 2, -Hm / 2, .1, 200);
  const center = new THREE.Vector3(0, m.H / 2, 0);
  // fon rangi = o'rtacha barg rangi (mip'da qora hoshiya bo'lmasin)
  const avg = new THREE.Color(.05, .08, .035);
  const old = { c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha() };
  renderer.setClearColor(avg, 0); rt.scissorTest = true;
  for (let j = 0; j < ELEV.length; j++) for (let i = 0; i < AZ; i++) {
    const a = i / AZ * TAU, e = ELEV[j];
    cam.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(80).add(center); cam.lookAt(center);
    rt.viewport.set(i * cw, j * ch, cw, ch); rt.scissor.set(i * cw, j * ch, cw, ch);
    renderer.setRenderTarget(rt); renderer.render(sc, cam);
  }
  renderer.setRenderTarget(null); renderer.setClearColor(old.c, old.a);
  sc.traverse((o) => o.material?.dispose());
  return { tex: rt.texture, Wm, Hm };
}

function impostorMaterial(im) {
  const mat = new THREE.MeshStandardMaterial({ map: im.tex, alphaTest: .42, alphaToCoverage: true, roughness: .9, metalness: 0 });
  // o'lchamlar uniform: barcha turlar bitta shader dasturini ishlatadi
  const u = { uImH: { value: im.H }, uImW: { value: im.Wm }, uImHm: { value: im.Hm } };
  patch(mat, {
    fade: 'inv', mipBoost: true, emiK: 1, envK: .65, key: 'imp',
    vertex: (v, head) => {
      head.push('varying vec2 vImpQ; uniform float uImH, uImW, uImHm;');
      return v.replace('vExtW = (modelMatrix * w).xyz; }', `vExtW = (modelMatrix * w).xyz; }
      { vec3 base = instanceMatrix[3].xyz; float sc = length(instanceMatrix[1].xyz); float wd = length(instanceMatrix[0].xyz);
        vec3 ctr = base + vec3(0., uImH*.5*sc, 0.);
        vec3 tc = cameraPosition - ctr; float dist = length(tc); tc /= dist;
        float el = asin(clamp(tc.y,-1.,1.)); float row = el < ${((ELEV[0] + ELEV[1]) / 2).toFixed(3)} ? 0. : el < ${((ELEV[1] + ELEV[2]) / 2).toFixed(3)} ? 1. : el < ${((ELEV[2] + ELEV[3]) / 2).toFixed(3)} ? 2. : 3.;
        float az = atan(tc.x, tc.z) - atan(instanceMatrix[2].x, instanceMatrix[2].z);
        float col = mod(floor(az/6.2831853*${AZ}. + .5), ${AZ}.);
        vec3 rt_ = normalize(cross(vec3(0.,1.,0.), tc) + vec3(1e-5,0.,0.)); vec3 up_ = cross(tc, rt_);
        vec3 wp = ctr + rt_*position.x*uImW*wd + up_*position.y*uImHm*sc;
        // yerga kirib qolmasligi uchun kamera tomon suramiz (ekrandagi o'rni o'zgarmaydi)
        float pull = min(.5, uImW*.45*sc/dist);
        wp = cameraPosition + (wp - cameraPosition)*(1. - pull);
        vImpQ = position.xy;
        #ifdef USE_MAP
          vMapUv = vec2((col + uv.x)/${AZ}., (row + uv.y)/${ELEV.length}.);
        #endif
        mvPosition = viewMatrix * vec4(wp,1.); gl_Position = projectionMatrix * mvPosition; vExtW = base + vec3(0., (position.y+.5)*uImH*sc, 0.); }`);
    },
    fragment: (f, head) => {
      head.push('varying vec2 vImpQ;');
      return f.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vec3(vImpQ.x*2.1, vImpQ.y*1.7+.2, .72)); vec3 nonPerturbedNormal = normal;');
    },
  });
  const hook = mat.onBeforeCompile; mat.onBeforeCompile = (sh) => { hook(sh); Object.assign(sh.uniforms, u); };
  return mat;
}

// ---------- tizim ----------
export function buildVegetation(renderer, L) {
  const group = new THREE.Group(), plants = plantWorld(L);
  const kinds = {};
  for (const [sp, cfg] of Object.entries(SPECIES)) {
    const list = plants.filter((p) => p.sp === sp); if (!list.length) continue;
    let m; try { m = prepare(sp, cfg); } catch (e) { console.warn('o\'simlik tayyorlanmadi:', sp, e); }
    if (!m) continue;
    const n = list.length;
    const mats = new Float32Array(n * 16); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), T = new THREE.Vector3();
    list.forEach((p, i) => { M.compose(T.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.ry), S.set(p.s * p.w, p.s, p.s * p.w)); M.toArray(mats, i * 16); });
    const mkAttr = (size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const nearM = mkAttr(16), nearF = mkAttr(1), farM = mkAttr(16), farF = mkAttr(1);
    const near = m.parts.map((p) => {
      const g = new THREE.BufferGeometry(); g.index = p.geometry.index; for (const k of Object.keys(p.geometry.attributes)) g.setAttribute(k, p.geometry.attributes[k]); g.setAttribute('aFade', nearF);
      const mat = patch(new THREE.MeshStandardMaterial({ map: p.map, color: p.color, vertexColors: true, alphaTest: p.alphaTest, alphaToCoverage: p.alphaTest > 0, side: p.leaf ? THREE.DoubleSide : THREE.FrontSide, roughness: .88, metalness: 0 }),
        { foliage: p.leaf, fade: 'in', wind: cfg.wind ? [cfg.wind, +m.H.toFixed(2)] : null, key: 'veg', envK: .6 });
      const im = new THREE.InstancedMesh(g, mat, n); im.instanceMatrix = nearM; im.count = 0; im.frustumCulled = false; group.add(im); return im;
    });
    let far = null;
    try {
      const atlas = bake(renderer, m, cfg.kind); atlas.H = m.H;
      const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('aFade', farF);
      far = new THREE.InstancedMesh(g, impostorMaterial(atlas), n); far.instanceMatrix = farM; far.count = 0; far.frustumCulled = false; group.add(far);
    } catch (e) { console.warn('impostor chizilmadi:', sp, e); }
    kinds[sp] = { cfg, m, list, mats, near, far, nearM, nearF, farM, farF };
  }
  // kontakt soyalar (bitta chizish chaqiruvi)
  const sh = plants.filter((p) => kinds[p.sp] && kinds[p.sp].cfg.kind !== 'small');
  if (sh.length) {
    const im = new THREE.InstancedMesh(flatQuad(), shadowMaterial(shadowTexture(), .62), sh.length); const M = new THREE.Matrix4();
    sh.forEach((p, i) => { const k = kinds[p.sp]; const d = Math.min(k.m.R * 2 * p.s * p.w * (k.cfg.kind === 'tree' ? 1.15 : 1.5), 12); M.makeScale(d, 1, d).setPosition(p.x, p.y + .02 + (i % 7) * .0006, p.z); im.setMatrixAt(i, M); });
    im.frustumCulled = false; im.renderOrder = 0; group.add(im);
  }
  // ---------- LOD: kameraga qarab ----------
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), lastP = new THREE.Vector3(1e9, 0, 0), lastQ = new THREE.Quaternion(); let lastFov = 0, budgetK = 1;
  const info = { near: 0, far: 0, tris: 0 };
  function update(camera, force) {
    if (!force && camera.position.distanceToSquared(lastP) < .6 && Math.abs(camera.quaternion.dot(lastQ)) > .99995 && Math.abs(camera.fov - lastFov) < .5) return;
    lastP.copy(camera.position); lastQ.copy(camera.quaternion); lastFov = camera.fov;
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const fk = Math.tan(19 * Math.PI / 180) / Math.tan(camera.fov * Math.PI / 360), cp = camera.position;
    info.near = info.far = info.tris = 0;
    for (const [name, k] of Object.entries(kinds)) {
      const { list, mats, m, cfg } = k; let nn = 0, nf = 0;
      const nearD = cfg.near * fk * budgetK, band = nearD * .16, maxD = cfg.kind === 'small' ? (name.startsWith('grass') ? 120 : 420) : cfg.kind === 'bush' ? 520 : 1e9;
      for (let i = 0; i < list.length; i++) {
        const p = list[i]; const h = m.H * p.s;
        sph.center.set(p.x, p.y + h / 2, p.z); sph.radius = Math.max(h / 2, m.R * p.s) * 1.25;
        if (!fr.intersectsSphere(sph)) continue;
        const d = sph.center.distanceTo(cp); if (d > maxD) continue;
        const w = k.far ? THREE.MathUtils.clamp((nearD + band - d) / band, 0, 1) : 1;
        if (w > 0) { k.nearM.array.set(mats.subarray(i * 16, i * 16 + 16), nn * 16); k.nearF.array[nn] = w; nn++; }
        if (w < 1 && k.far) { k.farM.array.set(mats.subarray(i * 16, i * 16 + 16), nf * 16); k.farF.array[nf] = w; nf++; }
      }
      for (const im of k.near) im.count = nn; if (k.far) k.far.count = nf;
      const up = (a, c) => { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = true; };
      if (nn) { up(k.nearM, nn); up(k.nearF, nn); } if (nf) { up(k.farM, nf); up(k.farF, nf); }
      info.near += nn; info.far += nf; info.tris += nn * m.tris;
    }
    // uchburchak byudjeti
    if (info.tris > 700000 && budgetK > .45) { budgetK *= Math.max(.7, Math.sqrt(700000 / info.tris)); update(camera, true); }
    else if (info.tris < 400000 && budgetK < 1) budgetK = Math.min(1, budgetK * 1.12);
  }
  return { group, update, info, plants, kinds };
}
