// Lift kabinasi, qavat koridori va foyedagi lift eshigi: geometriya va teksturalar kodda chiziladi (fayl yuklanmaydi).
// Yorug'lik vertexlarga "pishiriladi" (MeshBasicMaterial): telefonda arzon. Har bir qurilgan narsa o'z dispose() ga ega.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { PHONE } from '../mobile.js';
import { BRAND } from '../config.js';

const PI = Math.PI;
/** kabina: eshik tekisligi z=0, ichkari +z; koridor -z tomonda */
export const CAB = { w: 2.2, d: 2.0, h: 2.6, door: 1.42, doorH: 2.3 };
export const HALL = { w: 2.7, len: 14, h: 2.8 };
/** xonalar: side +1 = o'ng devor (x>0). Birinchisi - o'yinchining xonasi */
export const DOORS = [[1, -10.5], [-1, -10.5], [1, -7], [-1, -7], [1, -3.5], [-1, -3.5]].map(([side, z], i) => ({ n: i + 1, side, z }));
export const PANEL = { x: -.925, y: 1.32, z: .012, w: .32, h: .587 };
const PW = 360, PH = 660, ROW = 78, COL = 90;

/** bitta qurilma egaligi: tekstura/material/geometriya hisobi */
function makeKit() {
  const list = new Set(), own = (x) => { list.add(x); return x; };
  /** kanvas teksturasi; redraw(...) qayta chizadi */
  function canvas(w, h, draw, { repeat = false, ...args } = {}) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d'), t = own(new THREE.CanvasTexture(cv));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.redraw = (a) => { x.clearRect(0, 0, w, h); draw(x, w, h, a); t.needsUpdate = true; };
    t.redraw(args);
    return t;
  }
  const basic = (o) => own(new THREE.MeshBasicMaterial(o));
  const baked = (map, color = 0xffffff, o = {}) => basic({ map, color, vertexColors: true, ...o });
  const glow = (r, g, b) => { const m = basic({}); m.color.setRGB(r, g, b); return m; };
  const mesh = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(own(geo), mat); m.position.set(x, y, z); parent.add(m); return m; };
  return { own, canvas, basic, baked, glow, mesh, dispose() { for (const x of list) x.dispose(); list.clear(); } };
}

// ---------------------------------------------------------------- yorug'likni vertexlarga pishirish
const v = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3();
function bake(geo, lights, amb) {
  const p = geo.attributes.position, nr = geo.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); n.fromBufferAttribute(nr, i);
    let r = amb, g = amb * .93, b = amb * .86;
    for (const [x, y, z, I, rad] of lights) {
      d.set(x, y, z).sub(v); const q = d.lengthSq(), k = I * (.3 + .7 * Math.max(0, d.normalize().dot(n))) / (1 + q / (rad * rad));
      r += k; g += k * .86; b += k * .68;
    }
    c.set([r, g, b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
/** tekislik: face - qaysi tomonga qaraydi ('+x','-x','+y','-y','+z','-z'); uv: [kengligi, balandligi] metrda bitta tekstura */
function quad(w, h, x, y, z, face, uv, seg = 5) {
  const g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.ceil(w * seg)), Math.max(1, Math.ceil(h * seg)));
  if (face === '-z') g.rotateY(PI); else if (face === '+x') g.rotateY(PI / 2); else if (face === '-x') g.rotateY(-PI / 2);
  else if (face === '+y') g.rotateX(-PI / 2); else if (face === '-y') g.rotateX(PI / 2);
  g.translate(x, y, z);
  if (uv) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * w / uv[0], a.getY(i) * h / uv[1]); }
  return g;
}
const box = (w, h, dp, x, y, z) => new THREE.BoxGeometry(w, h, dp).translate(x, y, z);
/** material bo'yicha birlashtirib chizish (draw call kam) */
function batch(kit) {
  const by = new Map();
  return {
    add(mat, ...geos) { if (!by.has(mat)) by.set(mat, []); by.get(mat).push(...geos); },
    build(parent) { for (const [mat, geos] of by) { const g = mergeGeometries(geos, false); geos.forEach((x) => x.dispose()); kit.mesh(parent, g, mat); } by.clear(); },
  };
}

// ---------------------------------------------------------------- teksturalar
const rand = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
function grain(x, w, h, count, colors, len, seed) {
  const r = rand(seed);
  for (let i = 0; i < count; i++) { x.fillStyle = colors[i % colors.length]; x.fillRect(r() * w, r() * h, 1 + r() * 1.5, len * (.3 + r())); }
}
const wood = (x, w, h, base = '#7a5236', seed = 5) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  grain(x, w, h, 900, ['rgba(40,20,8,.18)', 'rgba(255,215,160,.09)', 'rgba(30,14,6,.12)'], h * .18, seed);
};
/** fazoviy aks (metallar va qahramon uchun) */
function envTexture(kit) {
  const t = kit.canvas(256, 128, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff3dc'); g.addColorStop(.28, '#d9bd98'); g.addColorStop(.55, '#8a6a4e'); g.addColorStop(1, '#241a15'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (const [px, pw, a] of [[18, 14, .8], [90, 8, .5], [140, 22, .7], [214, 10, .6]]) { x.fillStyle = `rgba(255,240,215,${a})`; x.fillRect(px, 18, pw, 66); }
    x.fillStyle = '#fff'; for (let i = 0; i < 6; i++) x.fillRect(12 + i * 44, 6, 16, 8);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
function metals(kit, env) {
  const steelMap = kit.canvas(128, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#b4bcc6'); g.addColorStop(.35, '#eef2f6'); g.addColorStop(.62, '#c3cbd4'); g.addColorStop(1, '#a6aeb9'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    grain(x, w, h, 500, ['rgba(255,255,255,.1)', 'rgba(40,45,55,.05)'], 90, 9);
  });
  const std = (o) => kit.own(new THREE.MeshStandardMaterial({ envMap: env, metalness: .85, roughness: .32, ...o }));
  return { steel: std({ map: steelMap, color: 0xdbe6f4, envMapIntensity: 1.15, metalness: .72, roughness: .28 }), brass: std({ color: 0xd9ae66, envMapIntensity: 1.25, emissive: 0x1c1204 }), dark: std({ color: 0x3a302a, roughness: .45 }) };
}

/** qavat ko'rsatkichi: redraw({text, dir}) */
const indicator = (kit, floor = 1) => kit.canvas(256, 96, (x, w, h, { text, dir }) => {
  x.fillStyle = '#0b0807'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b08a4e'; x.lineWidth = 5; x.strokeRect(3, 3, w - 6, h - 6);
  x.fillStyle = '#ffb347'; x.shadowColor = '#ff8a00'; x.shadowBlur = 12; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '600 62px "Instrument Sans Variable", monospace'; x.fillText(text, w / 2 + (dir ? 24 : 0), h / 2 + 3);
  if (dir) { x.beginPath(); const cx = 62, cy = h / 2, s = dir > 0 ? -1 : 1; x.moveTo(cx, cy + s * 26); x.lineTo(cx - 22, cy - s * 14); x.lineTo(cx + 22, cy - s * 14); x.fill(); }
  x.shadowBlur = 0;
}, { text: String(floor), dir: 0 });

/** chaqirish tugmasi: redraw({lit}) */
const callPlate = (kit) => kit.canvas(128, 192, (x, w, h, { lit }) => {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#d8d4cc'); g.addColorStop(1, '#8d8880'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#5a4a30'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
  x.fillStyle = '#3a342c'; x.font = '600 24px "Instrument Sans Variable", sans-serif'; x.textAlign = 'center'; x.fillText('LIFT', 64, 40);
  x.beginPath(); x.arc(64, 112, 40, 0, PI * 2); x.fillStyle = lit ? '#ffcf6b' : '#2c2824'; if (lit) { x.shadowColor = '#ffb000'; x.shadowBlur = 24; } x.fill(); x.shadowBlur = 0; x.lineWidth = 5; x.strokeStyle = lit ? '#fff2c8' : '#b9b2a4'; x.stroke();
  x.fillStyle = lit ? '#3a2500' : '#ffd9a0'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(64, 112 + s * 28); x.lineTo(46, 112 + s * 6); x.lineTo(82, 112 + s * 6); x.fill(); }
}, { lit: false });

// ---------------------------------------------------------------- tugmalar paneli
/** pastki qator: ochish, yopish, qo'ng'iroq; keyin 1..22 (pastdan yuqoriga, 4 tadan) */
export function panelKey(u, vv, floors) {
  const px = u * PW, py = (1 - vv) * PH, col = Math.floor(px / COL), row = Math.floor((PH - py) / ROW);
  if (col < 0 || col > 3 || row < 0 || row > 6) return null;
  if (row === 0) return ['open', 'close', 'bell'][col] ?? null;
  const f = (row - 1) * 4 + col + 1; return f <= floors ? f : null;
}
const panelTexture = (kit, floors) => kit.canvas(PW, PH, (x, w, h, { lit, mine }) => {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#cfccc6'); g.addColorStop(.5, '#a9a59e'); g.addColorStop(1, '#7f7a73'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#8a6c3c'; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const button = (col, row, label, key) => {
    const cx = col * COL + COL / 2, cy = h - row * ROW - ROW / 2, on = lit === key;
    x.beginPath(); x.arc(cx, cy, 35, 0, PI * 2); x.fillStyle = on ? '#ffd27a' : '#23201d'; if (on) { x.shadowColor = '#ffa800'; x.shadowBlur = 22; } x.fill(); x.shadowBlur = 0;
    x.lineWidth = 5; x.strokeStyle = on ? '#fff3cc' : key === mine ? '#ffc04d' : key === 1 ? '#57c98a' : '#e9e5dc'; x.stroke();
    x.fillStyle = on ? '#2a1a00' : '#fdf6e8'; x.font = `600 ${label.length > 2 ? 24 : 34}px "Instrument Sans Variable", sans-serif`; x.fillText(label, cx, cy + 2);
  };
  button(0, 0, '◀▶', 'open'); button(1, 0, '▶◀', 'close'); button(2, 0, '!', 'bell');
  for (let f = 1; f <= floors; f++) button((f - 1) % 4, Math.floor((f - 1) / 4) + 1, String(f), f);
}, { lit: null, mine: 0 });

// ---------------------------------------------------------------- eshik tavaqalari
/** ikki tavaqa; set(k): 0 yopiq, 1 ochiq */
function slidingDoors(kit, parent, mat, trim, width, height, z) {
  const half = width / 2 + .01, leaves = [-1, 1].map((s) => {
    const g = new THREE.Group(); g.position.set(s * half, 0, z); parent.add(g);
    kit.mesh(g, box(half, height, .025, -s * half / 2, height / 2, 0), mat);
    const edge = kit.mesh(parent, box(.014, height, .03, 0, height / 2, 0), trim, 0, 0, z);
    return { g, edge, s };
  });
  const set = (k) => { for (const l of leaves) { const sc = 1 - .94 * k; l.g.scale.x = sc; l.edge.position.x = l.s * (half * (1 - sc) + .007); } };
  set(0);
  return { set };
}

// ---------------------------------------------------------------- kabina + koridor
export function buildLift({ floors }) {
  const kit = makeKit(), scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c0908);
  const env = envTexture(kit), M = metals(kit, env);
  const hemi = new THREE.HemisphereLight(0xfff0da, 0x54382a, 1.5), sun = new THREE.DirectionalLight(0xffe6c4, 1.1); sun.position.set(.6, 2.5, 1.2); scene.add(hemi, sun);

  // ----- kabina -----
  const cabin = new THREE.Group(); scene.add(cabin);
  const veneer = kit.baked(kit.canvas(256, 512, (x, w, h) => {
    wood(x, w, h, '#8a5c3b'); x.fillStyle = 'rgba(20,8,2,.5)'; for (const px of [0, 127, 254]) x.fillRect(px, 0, 2, h);
    x.fillStyle = '#c9a365'; x.fillRect(0, h * .63, w, 5); x.fillRect(0, h * .9, w, 4);
    x.fillStyle = 'rgba(25,12,5,.45)'; x.fillRect(0, h * .9 + 4, w, h);
  }, { repeat: true }));
  const marble = kit.baked(kit.canvas(256, 256, (x, w, h) => {
    x.fillStyle = '#4a3f38'; x.fillRect(0, 0, w, h); grain(x, w, h, 700, ['rgba(255,235,210,.12)', 'rgba(0,0,0,.18)'], 6, 3);
    const r = rand(17); x.strokeStyle = 'rgba(255,230,200,.18)'; for (let i = 0; i < 14; i++) { x.lineWidth = .5 + r() * 2; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (r() - .3) * 60; py += (r() - .5) * 40; x.lineTo(px, py); } x.stroke(); }
    x.strokeStyle = '#c9a365'; x.lineWidth = 4; x.strokeRect(22, 22, w - 44, h - 44); x.translate(w / 2, h / 2); x.rotate(PI / 4); x.strokeRect(-34, -34, 68, 68);
  }, { repeat: true }));
  const cream = kit.baked(null, 0xcdbda3), trimDark = kit.baked(null, 0x2a1b12);
  const panelGlow = kit.glow(1.25, 1.12, .92), lampGlow = kit.glow(2.2, 1.8, 1.3);
  const W = CAB.w / 2, D = CAB.d, H = CAB.h, OW = CAB.door / 2, OH = CAB.doorH;
  const CL = [[0, H - .12, 1.0, .62, 1.3], [-.6, H - .1, .35, .22, .9], [.6, H - .1, 1.65, .22, .9]];
  const cb = batch(kit), q = (mat, ...a) => cb.add(mat, bake(quad(...a), CL, .42)), b = (mat, ...a) => cb.add(mat, bake(box(...a), CL, .42));
  // pol, shift va yon devorlar orqa devordan narigacha davom etadi: kamera u yerda turadi (keng ekranda qora bo'shliq qolmasin)
  const EX = 3.6;
  q(marble, CAB.w, D, 0, 0, D / 2, '+y', [CAB.w, D], 8); q(marble, CAB.w, EX - D, 0, 0, (D + EX) / 2, '+y', [CAB.w, D], 8);
  q(cream, CAB.w, EX, 0, H, EX / 2, '-y', null);
  for (const s of [-1, 1]) { q(veneer, D, H, s * W, H / 2, D / 2, s > 0 ? '-x' : '+x', [1.1, H], 7); q(veneer, EX - D, H, s * W, H / 2, (D + EX) / 2, s > 0 ? '-x' : '+x', [1.1, H], 7); }
  q(veneer, CAB.w, H, 0, H / 2, D, '-z', [1.1, H], 7);
  // old devor (eshik ikki yonida va tepasida)
  for (const s of [-1, 1]) q(veneer, W - OW, H, s * (W + OW) / 2, H / 2, 0, '+z', [1.1, H], 10);
  q(veneer, CAB.door, H - OH, 0, (H + OH) / 2, 0, '+z', [1.1, H], 8);
  b(trimDark, CAB.door, .02, .1, 0, .008, -.02);
  cb.build(cabin);
  kit.mesh(cabin, quad(1.2, 1.0, 0, H - .004, 1.0, '-y'), panelGlow);
  for (const x of [-.82, .82]) for (const z of [.3, 1.7]) kit.mesh(cabin, new THREE.CircleGeometry(.055, 14).rotateX(PI / 2), lampGlow, x, H - .005, z);
  const mb = batch(kit);
  // eshik romi (mis), tutqichlar, karniz
  for (const s of [-1, 1]) mb.add(M.brass, box(.04, OH + .04, .02, s * (OW + .02), OH / 2, .01));
  mb.add(M.brass, box(CAB.door + .08, .04, .02, 0, OH + .02, .01), box(CAB.w, .03, .03, 0, H - .03, D - .02), box(.03, .03, D, -W + .02, H - .03, D / 2), box(.03, .03, D, W - .02, H - .03, D / 2));
  const rail = (len, x, y, z, ry) => new THREE.CylinderGeometry(.022, .022, len, 10).rotateZ(PI / 2).rotateY(ry).translate(x, y, z);
  mb.add(M.brass, rail(D - .4, W - .07, .92, D / 2, PI / 2), rail(CAB.w - .4, 0, .92, D - .07, 0), rail(D - .4, -W + .07, .86, D / 2, PI / 2));
  for (const z of [.35, 1.65]) mb.add(M.brass, box(.07, .02, .02, W - .035, .92, z), box(.07, .02, .02, -W + .035, .86, z));
  // ko'zgu romi (chap devor)
  const MZ0 = .14, MZ1 = 1.86, MY0 = .94, MY1 = 2.34;
  for (const y of [MY0, MY1]) mb.add(M.brass, box(.025, .035, MZ1 - MZ0 + .035, -W + .012, y, (MZ0 + MZ1) / 2));
  for (const z of [MZ0, MZ1]) mb.add(M.brass, box(.025, MY1 - MY0, .035, -W + .012, (MY0 + MY1) / 2, z));
  mb.build(cabin);

  // ko'zgu: haqiqiy aks (kichik bufer)
  const res = PHONE ? 384 : 768;
  const mirrorGeo = new THREE.PlaneGeometry(MZ1 - MZ0, MY1 - MY0);
  const mirror = new Reflector(mirrorGeo, {
    textureWidth: res, textureHeight: Math.round(res * .82), multisample: PHONE ? 0 : 4, clipBias: .002,
    shader: {
      name: 'LiftMirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; void main(){ vUv = textureMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv;
        void main(){ gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * .86 + color * .025, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    },
    color: 0xbfd0e0,
  });
  mirror.rotation.y = PI / 2; mirror.position.set(-W + .004, (MY0 + MY1) / 2, (MZ0 + MZ1) / 2); cabin.add(mirror);
  kit.own(mirrorGeo); kit.own(mirror); // Reflector.dispose(): render target + material

  // tugmalar paneli va ko'rsatkichlar
  const ind = indicator(kit), indMat = kit.basic({ map: ind });
  const panelTex = panelTexture(kit, floors);
  kit.mesh(cabin, box(PANEL.w + .03, PANEL.h + .03, .012, PANEL.x, PANEL.y, .006), M.dark);
  const panel = kit.mesh(cabin, new THREE.PlaneGeometry(PANEL.w, PANEL.h), kit.basic({ map: panelTex }), PANEL.x, PANEL.y, PANEL.z + .002);
  // panel tepasidagi kichik ekran va eshik ustidagi katta ko'rsatkich
  kit.mesh(cabin, new THREE.PlaneGeometry(.24, .09), indMat, PANEL.x, PANEL.y + PANEL.h / 2 - .056, PANEL.z + .004);
  kit.mesh(cabin, new THREE.PlaneGeometry(.52, .195), indMat, 0, (OH + H) / 2 + .02, .015);

  // eshiklar (yopiq holatda z=-0.03)
  const doors = slidingDoors(kit, scene, M.steel, M.dark, CAB.door, OH, -.035);
  // safar paytida tirqishdan o'tayotgan qavat chirog'i
  const slit = kit.mesh(scene, new THREE.PlaneGeometry(.012, .3), kit.glow(2.4, 2.0, 1.4), 0, 1, -.018); slit.visible = false;

  // 1-qavatda eshik ortida: foye nuri
  const lobbyGlow = kit.mesh(scene, new THREE.PlaneGeometry(2.4, 2.7), kit.basic({ map: kit.canvas(128, 160, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#b99a74'); g.addColorStop(.45, '#f6dcae'); g.addColorStop(.72, '#d8b487'); g.addColorStop(1, '#8a735a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(120,80,48,.55)'; for (let i = 0; i < w; i += 10) x.fillRect(i, h * .2, 3, h * .5);
    x.fillStyle = 'rgba(255,250,230,.8)'; x.fillRect(w * .2, h * .66, w * .6, 3);
  }) }), 0, 1.3, -.6);

  const corridor = buildHall(kit, M, ind);
  scene.add(corridor.group);

  return {
    scene, env, doors, slit, mirror, panel, lobbyGlow, corridor,
    indicator(text, dir = 0) { ind.redraw({ text: String(text), dir }); },
    lights(lit, mine) { panelTex.redraw({ lit, mine }); },
    dispose() { kit.dispose(); scene.clear(); },
  };
}

// ---------------------------------------------------------------- koridor
function buildHall(kit, M, ind) {
  const group = new THREE.Group(), X = HALL.w / 2, H = HALL.h, L = HALL.len;
  const wall = kit.baked(kit.canvas(256, 512, (x, w, h) => {
    x.fillStyle = '#d9c7a8'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 32) { x.fillStyle = 'rgba(150,115,70,.16)'; x.fillRect(i, 0, 14, h); x.fillStyle = 'rgba(255,245,220,.3)'; x.fillRect(i + 20, 0, 2, h); }
    grain(x, w, h, 500, ['rgba(120,90,50,.1)', 'rgba(255,250,235,.14)'], 4, 21);
    const y0 = h * (1 - 1.0 / H); x.save(); x.translate(0, y0); wood(x, w, h - y0, '#6e4630', 11); x.restore();
    x.strokeStyle = 'rgba(20,8,2,.45)'; x.lineWidth = 4; for (const px of [14, 142]) x.strokeRect(px, y0 + 24, 100, h - y0 - 52);
    x.fillStyle = '#c9a365'; x.fillRect(0, y0 - 5, w, 7); x.fillStyle = '#3a2416'; x.fillRect(0, h - 20, w, 20); x.fillRect(0, 0, w, 10);
  }, { repeat: true }));
  const carpet = kit.baked(kit.canvas(256, 256, (x, w, h) => {
    x.fillStyle = '#5b1620'; x.fillRect(0, 0, w, h); grain(x, w, h, 1600, ['rgba(0,0,0,.25)', 'rgba(255,170,150,.1)'], 3, 31);
    for (const [px, c, pw] of [[14, '#c59a55', 5], [26, '#22102a', 12], [42, '#c59a55', 2]]) { x.fillStyle = c; x.fillRect(px, 0, pw, h); x.fillRect(w - px - pw, 0, pw, h); }
    x.strokeStyle = 'rgba(214,170,96,.55)'; x.lineWidth = 3; for (const cy of [64, 192]) { x.save(); x.translate(w / 2, cy); x.rotate(PI / 4); x.strokeRect(-30, -30, 60, 60); x.strokeRect(-14, -14, 28, 28); x.restore(); }
  }, { repeat: true }));
  const ceil = kit.baked(null, 0xd8ccb6), dark = kit.baked(null, 0x3a2416), foyer = kit.baked(null, 0xd9b48a);
  const doorTex = kit.canvas(256, 512, (x, w, h) => {
    wood(x, w, h, '#7b4a2c', 41);
    for (const [y, ph] of [[34, 150], [206, 70], [298, 180]]) { x.strokeStyle = 'rgba(25,10,3,.6)'; x.lineWidth = 7; x.strokeRect(36, y, w - 72, ph); x.strokeStyle = 'rgba(255,215,160,.25)'; x.lineWidth = 2; x.strokeRect(43, y + 7, w - 86, ph - 14); }
  });
  const door = kit.baked(doorTex);
  const lamp = kit.glow(2.4, 1.9, 1.2), red = kit.glow(1.6, .08, .06), green = kit.glow(.1, 1.8, .4), redOff = kit.glow(.35, .03, .03);

  const lights = [];
  for (let z = -1.4; z > -L; z -= 2.8) lights.push([0, H - .15, z, .72, 1.25]);
  const sconces = []; for (const z of [-1.75, -5.25, -8.75, -12.25]) for (const s of [-1, 1]) { sconces.push([s, z]); lights.push([s * (X - .14), 1.95, z, .3, .5]); }
  const hb = batch(kit), q = (mat, ...a) => hb.add(mat, bake(quad(...a), lights, .3)), bx = (mat, ...a) => hb.add(mat, bake(box(...a), lights, .3));
  const zMid = (-.08 - L) / 2, zLen = L - .08;
  q(carpet, HALL.w, zLen, 0, 0, zMid, '+y', [HALL.w, HALL.w], 5);
  q(ceil, HALL.w, zLen, 0, H, zMid, '-y', null, 4);
  q(wall, zLen, H, -X, H / 2, zMid, '+x', [1.2, H]);
  // o'ng devor: o'z xonamiz eshigi uchun teshik bilan
  const me = DOORS[0].z, hole = .5, holeH = 2.18;
  const seg = (z0, z1) => q(wall, z1 - z0, H, X, H / 2, (z0 + z1) / 2, '-x', [1.2, H]);
  seg(-L, me - hole); seg(me + hole, -.08);
  q(wall, hole * 2, H - holeH, X, holeH + (H - holeH) / 2, me, '-x', [1.2, (H - holeH)], 8);
  q(wall, HALL.w, H, 0, H / 2, -L, '+z', [1.2, H]);
  // lift devori (koridor tomoni)
  const OW = CAB.door / 2, OH = CAB.doorH;
  for (const s of [-1, 1]) q(wall, X - OW, H, s * (X + OW) / 2, H / 2, -.08, '-z', [1.2, H], 9);
  q(wall, CAB.door, H - OH, 0, (H + OH) / 2, -.08, '-z', [1.2, (H - OH)], 8);
  // o'z xonamiz dahlizi (eshik ortida)
  q(foyer, 1.1, 1, X + .55, .002, me, '+y', null);
  q(foyer, 1.1, 1, X + .55, holeH, me, '-y', null);
  q(foyer, 1.1, holeH, X + .55, holeH / 2, me - hole, '+z', null);
  q(foyer, 1.1, holeH, X + .55, holeH / 2, me + hole, '-z', null);
  q(foyer, 1, holeH, X + 1.1, holeH / 2, me, '-x', null);
  bx(dark, .02, .66, .5, X + 1.08, 1.45, me + .08);
  q(carpet, .7, .8, X + .55, .006, me, '+y', [HALL.w, HALL.w], 6);
  // eshik romlari va yopiq eshiklar
  for (const dr of DOORS) {
    const x = dr.side * (X - .02);
    for (const s of [-1, 1]) bx(dark, .06, holeH + .08, .08, x, (holeH + .08) / 2, dr.z + s * (hole + .03));
    bx(dark, .06, .09, hole * 2 + .14, x, holeH + .045, dr.z);
    if (dr.n > 1) q(door, hole * 2, holeH, dr.side * (X - .012), holeH / 2, dr.z, dr.side > 0 ? '-x' : '+x', [hole * 2, holeH], 6);
  }
  // koridor oxiri: deraza romi va stolcha
  bx(dark, 1.36, 1.46, .05, 0, 1.6, -L + .025);
  bx(dark, .9, .05, .34, 0, .74, -L + .2);
  for (const s of [-1, 1]) bx(dark, .05, .72, .05, s * .4, .36, -L + .2);
  hb.build(group);
  // deraza: tungi shahar
  kit.mesh(group, new THREE.PlaneGeometry(1.24, 1.34), kit.basic({ map: kit.canvas(256, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#141d4c'); g.addColorStop(.62, '#6a5f93'); g.addColorStop(.8, '#d08a70'); g.addColorStop(1, '#241a30'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const r = rand(61); for (let px = 0; px < w;) { const bw = 14 + r() * 26, bh = 30 + r() * 110; x.fillStyle = '#121229'; x.fillRect(px, h - bh, bw, bh); x.fillStyle = 'rgba(255,205,130,.85)'; for (let wy = h - bh + 6; wy < h - 4; wy += 9) for (let wx = px + 3; wx < px + bw - 4; wx += 6) if (r() < .2) x.fillRect(wx, wy, 3, 4); px += bw + 2; }
    x.fillStyle = '#3a2416'; x.fillRect(w / 2 - 3, 0, 6, h);
  }) }), 0, 1.6, -L + .052);
  { const art = kit.mesh(group, new THREE.PlaneGeometry(.42, .58), kit.basic({ map: kit.canvas(128, 176, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f2c48a'); g.addColorStop(.55, '#c9746a'); g.addColorStop(1, '#41325a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff1cf'; x.beginPath(); x.arc(w * .62, h * .34, 20, 0, PI * 2); x.fill(); x.fillStyle = '#2c2240'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * .72); x.lineTo(w * .35, h * .5); x.lineTo(w * .62, h * .74); x.lineTo(w * .8, h * .62); x.lineTo(w, h * .76); x.lineTo(w, h); x.fill();
  }) }), X + 1.065, 1.45, me + .08); art.rotation.y = -PI / 2; }
  kit.mesh(group, new THREE.CircleGeometry(.16, 20).rotateX(PI / 2), lamp, X + .55, holeH - .004, me);
  // guldon va gullar
  kit.mesh(group, new THREE.LatheGeometry([[0, 0], [.07, 0], [.11, .1], [.09, .2], [.045, .27], [.065, .31]].map((p) => new THREE.Vector2(...p)), 16), M.brass, -.2, .765, -L + .2);
  const bloom = [kit.basic({ color: 0xf2e4d8 }), kit.basic({ color: 0xc05068 }), kit.basic({ color: 0x3f5c34 })];
  { const r = rand(5); for (let i = 0; i < 18; i++) kit.mesh(group, new THREE.IcosahedronGeometry(.035 + r() * .02, 0), bloom[i % 3], -.2 + (r() - .5) * .26, 1.14 + (r() - .5) * .18, -L + .2 + (r() - .5) * .18); }
  // chiroqlar va bralar
  const mb = batch(kit), lb = batch(kit);
  for (const [, , z] of lights.slice(0, 5)) { lb.add(lamp, new THREE.CircleGeometry(.11, 16).rotateX(PI / 2).translate(0, H - .006, z)); mb.add(M.brass, new THREE.TorusGeometry(.125, .012, 6, 20).rotateX(PI / 2).translate(0, H - .008, z)); }
  for (const [s, z] of sconces) { mb.add(M.brass, box(.03, .2, .08, s * (X - .015), 1.84, z), box(.09, .02, .02, s * (X - .06), 1.86, z)); lb.add(lamp, new THREE.CylinderGeometry(.05, .075, .14, 12, 1, true).translate(s * (X - .11), 1.93, z)); }
  // lift romi
  for (const s of [-1, 1]) mb.add(M.brass, box(.07, OH + .07, .03, s * (OW + .035), (OH + .07) / 2, -.095));
  mb.add(M.brass, box(CAB.door + .14, .07, .03, 0, OH + .035, -.095));
  // eshik tutqichlari
  for (const dr of DOORS) if (dr.n > 1) { const x = dr.side * (X - .06), z = dr.z - dr.side * .36; mb.add(M.brass, box(.02, .02, .13, x, 1.02, z + dr.side * .05), box(.06, .03, .03, x + dr.side * .025, 1.02, z)); }
  mb.build(group); lb.build(group);

  // o'z eshigimiz: oshiq-moshiqli tavaqa
  const leaf = new THREE.Group(); leaf.position.set(X - .006, 0, me - hole); group.add(leaf);
  kit.mesh(leaf, bake(box(.04, holeH - .012, hole * 2 - .012, .02, holeH / 2, hole), [[-.9, 2.2, hole, .75, 1.3]], .34), door);
  for (const x of [-.03, .07]) kit.mesh(leaf, box(.02, .025, .13, x, 1.02, hole * 2 - .17), M.brass);
  kit.mesh(leaf, new THREE.CylinderGeometry(.018, .018, .12, 8).rotateZ(PI / 2), M.brass, .02, 1.02, hole * 2 - .11);

  // raqamlar (bitta atlas), karta o'qigichlar
  const atlas = kit.canvas(384, 192, (x, w, h, { floor }) => {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '56px Marcellus, Georgia, serif';
    DOORS.forEach((dr, i) => { const px = (i % 2) * 192, py = Math.floor(i / 2) * 64; x.fillStyle = '#1b130d'; x.fillRect(px, py, 192, 64); x.strokeStyle = '#c9a365'; x.lineWidth = 4; x.strokeRect(px + 4, py + 4, 184, 56); x.fillStyle = '#ffdfa8'; x.fillText(`${floor}0${dr.n}`, px + 96, py + 35); });
  }, { floor: 2 });
  const plates = batch(kit), plateMat = kit.basic({ map: atlas });
  const readers = DOORS.map((dr, i) => {
    const face = dr.side > 0 ? '-x' : '+x', x = dr.side * (X - .015), g = quad(.24, .08, x, 1.62, dr.z - dr.side * .72, face, null, 1);
    const a = g.attributes.uv; for (let k = 0; k < a.count; k++) a.setXY(k, ((i % 2) + a.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - a.getY(k)) / 3);
    plates.add(plateMat, g);
    const rz = dr.z - dr.side * .66;
    kit.mesh(group, box(.025, .13, .08, x, 1.12, rz), M.dark);
    return kit.mesh(group, box(.006, .018, .05, x - dr.side * .016, 1.16, rz), redOff);
  });
  plates.build(group);
  // o'z xonamiz belgisi
  const mine = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(.56, .12)), kit.basic({ transparent: true, map: kit.canvas(512, 112, (x, w, h) => {
    x.fillStyle = '#c9a365'; x.beginPath(); x.roundRect(2, 2, w - 4, h - 4, 50); x.fill(); x.fillStyle = '#2a1a08'; x.font = '600 48px "Instrument Sans Variable", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('★ Sizning xonangiz', w / 2, h / 2 + 2, w - 40);
  }) }));
  mine.rotation.y = -PI / 2; mine.position.set(X - .06, 2.4, me); group.add(mine);
  // qavat yozuvi: koridor oxirida va lift yonida
  const sign = kit.canvas(512, 128, (x, w, h, { floor }) => {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#5a3a1c'; x.font = '76px Marcellus, Georgia, serif'; x.fillText(`${floor}-qavat`, w / 2, h / 2 - 8, w - 20);
    x.font = '24px "Instrument Sans Variable", sans-serif'; x.fillText(`${BRAND.name}  ·  ${floor}01 – ${floor}0${DOORS.length}`, w / 2, h - 18, w - 20);
  }, { floor: 2 });
  const signMat = kit.basic({ map: sign, transparent: true, depthWrite: false });
  kit.mesh(group, new THREE.PlaneGeometry(1.2, .3), signMat, 0, 2.52, -L + .012);
  const s2 = kit.mesh(group, new THREE.PlaneGeometry(.56, .14), signMat, -1.02, 1.7, -.092); s2.rotation.y = PI;
  // chaqirish tugmasi va koridor tomonidagi ko'rsatkich
  const plate = callPlate(kit);
  const call = kit.mesh(group, new THREE.PlaneGeometry(.14, .21), kit.basic({ map: plate }), .98, 1.15, -.1); call.rotation.y = PI;
  const top = kit.mesh(group, new THREE.PlaneGeometry(.52, .195), kit.basic({ map: ind }), 0, (CAB.doorH + HALL.h) / 2 + .05, -.1); top.rotation.y = PI;

  let flash = 0, flashed = null;
  return {
    group, call,
    /** qavat raqamlarini yangilash; own: shu qavatda o'z xonamiz bormi */
    setFloor(floor, own) { atlas.redraw({ floor }); sign.redraw({ floor }); mine.visible = own; },
    lit(on) { plate.redraw({ lit: on }); },
    open(k) { leaf.rotation.y = 1.45 * k; },
    unlock(ok) { readers[0].material = ok ? green : redOff; },
    deny(i) { if (flashed) flashed.material = redOff; flashed = readers[i]; flashed.material = red; flash = .9; },
    update(dt) { if (flash > 0 && (flash -= dt) <= 0 && flashed) { flashed.material = redOff; flashed = null; } },
  };
}

// ---------------------------------------------------------------- foyedagi lift eshigi (tashqi sahnada)
/** mahalliy koordinata: orqa devor z=0, pol y=0, old tomon +z */
export function buildPortal({ floor }) {
  const kit = makeKit(), group = new THREE.Group(), env = envTexture(kit), M = metals(kit, env);
  const stone = kit.baked(kit.canvas(256, 256, (x, w, h) => {
    x.fillStyle = '#5a4a3e'; x.fillRect(0, 0, w, h); grain(x, w, h, 500, ['rgba(255,230,200,.1)', 'rgba(0,0,0,.15)'], 8, 13);
    const r = rand(29); x.strokeStyle = 'rgba(255,225,190,.22)'; for (let i = 0; i < 12; i++) { x.lineWidth = .5 + r() * 2; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += r() * 40; py += (r() - .5) * 70; x.lineTo(px, py); } x.stroke(); }
  }, { repeat: true }));
  const lights = [[0, 3.1, 1.1, .9, 1.5], [-1.6, 2.8, 1.4, .25, 1.5]];
  const b = batch(kit), OW = .75, OH = 2.4, TOP = 4.3, DP = .34;
  for (const s of [-1, 1]) b.add(stone, bake(box(.56, TOP, DP, s * (OW + .28), TOP / 2, DP / 2), lights, .42));
  b.add(stone, bake(box(OW * 2, TOP - OH, DP, 0, (TOP + OH) / 2, DP / 2), lights, .42));
  b.build(group);
  const mb = batch(kit);
  for (const s of [-1, 1]) mb.add(M.brass, box(.07, OH + .07, .025, s * (OW + .035), (OH + .07) / 2, DP + .008));
  mb.add(M.brass, box(OW * 2 + .14, .07, .025, 0, OH + .035, DP + .008), box(2.7, .09, DP + .06, 0, TOP + .02, (DP + .06) / 2), box(.64, .24, .012, 0, 2.78, DP + .005));
  mb.build(group);
  // eshik ortidagi kabina (chizilgan perspektiva)
  kit.mesh(group, new THREE.PlaneGeometry(OW * 2, OH), kit.basic({ map: kit.canvas(256, 410, (x, w, h) => {
    const poly = (c, ...p) => { x.fillStyle = c; x.beginPath(); p.forEach(([a, bb], i) => (i ? x.lineTo(a, bb) : x.moveTo(a, bb))); x.closePath(); x.fill(); };
    const l = 46, r = w - 46, t = 56, bt = h - 72;
    poly('#e8d8ba', [0, 0], [w, 0], [r, t], [l, t]); poly('#4a3b32', [0, h], [w, h], [r, bt], [l, bt]);
    poly('#7a5034', [0, 0], [l, t], [l, bt], [0, h]); poly('#8c5e3d', [w, 0], [r, t], [r, bt], [w, h]);
    x.save(); x.translate(l, t); wood(x, r - l, bt - t, '#9a6b47', 71); x.restore();
    const m = x.createLinearGradient(l, t, r, bt); m.addColorStop(0, '#7f93a6'); m.addColorStop(.5, '#d7e0e6'); m.addColorStop(1, '#6b7a8c'); x.fillStyle = m; x.fillRect(l + 16, t + 30, r - l - 32, 180);
    x.strokeStyle = '#d5ad68'; x.lineWidth = 5; x.strokeRect(l + 16, t + 30, r - l - 32, 180); x.fillStyle = '#d5ad68'; x.fillRect(l, t + 238, r - l, 7);
    x.fillStyle = '#fff6dd'; x.shadowColor = '#fff1c8'; x.shadowBlur = 18; poly('#fff6dd', [w * .32, 14], [w * .68, 14], [w * .62, 42], [w * .38, 42]); x.shadowBlur = 0;
  }) }), 0, OH / 2, DP - .09);
  const doors = slidingDoors(kit, group, M.steel, M.dark, OW * 2, OH, DP - .035);
  const ind = indicator(kit, floor);
  kit.mesh(group, new THREE.PlaneGeometry(.56, .21), kit.basic({ map: ind }), 0, 2.78, DP + .016);
  kit.mesh(group, new THREE.PlaneGeometry(1.3, .42), kit.basic({ transparent: true, depthWrite: false, map: kit.canvas(512, 168, (x, w, h) => {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffdfa8'; x.font = '120px Marcellus, Georgia, serif'; x.fillText('L I F T', w / 2, h / 2 + 6, w - 20);
  }) }), 0, 3.6, DP + .012);
  const plate = callPlate(kit);
  const call = kit.mesh(group, new THREE.PlaneGeometry(.16, .24), kit.basic({ map: plate }), OW + .31, 1.15, DP + .012);
  return {
    group, doors, call,
    indicator(text, dir = 0) { ind.redraw({ text: String(text), dir }); },
    lit(on) { plate.redraw({ lit: on }); },
    dispose() { group.removeFromParent(); kit.dispose(); },
  };
}
