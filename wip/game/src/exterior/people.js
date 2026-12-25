// Odamlar: yo'laklarda yurayotganlar, skameykada va qahvaxonada o'tirganlar, kirishda eshik og'asi va mehmonlar.
// Skeletli modellar (CC BY, public/models/ppl-*). Faqat eng yaqin MAX tasi chiziladi va animatsiya qilinadi.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PARK, rng } from '../config.js';
import { models } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { Track, inLake } from './layout.js';

const TAU = Math.PI * 2, MAX = 26, RANGE = 120;
export const PEOPLE_IDS = ['man-suit', 'man-casual', 'girl', 'woman-stand', 'woman-text', 'woman-sit', 'man-case', 'man-walk', 'doorman'].map((a) => `ppl-${a}`);

/** bitta skelet va material ishlatadigan qismlarni birlashtirish (chizish chaqiruvlari kamayadi) */
function mergeSkinned(scene) {
  const by = new Map();
  scene.traverse((o) => { if (o.isSkinnedMesh) { const k = `${o.skeleton.bones[0]?.uuid}|${o.material.uuid}|${o.bindMatrix.elements.map((v) => v.toFixed(3))}|${Object.keys(o.geometry.attributes).sort()}|${o.parent.uuid}|${o.matrix.elements.map((v) => v.toFixed(4))}`; if (!by.has(k)) by.set(k, []); by.get(k).push(o); } });
  for (const list of by.values()) {
    if (list.length < 2) continue;
    const first = list[0], bones = first.skeleton.bones;
    if (!list.every((m) => m.skeleton.bones.length === bones.length && m.skeleton.bones.every((b, i) => b === bones[i]))) continue;
    try { const g = mergeGeometries(list.map((m) => { const g = m.geometry.index ? m.geometry : m.geometry.clone().setIndex([...Array(m.geometry.attributes.position.count).keys()]); g.morphAttributes = {}; return g; }), false); if (!g) continue; first.geometry = g; first.morphTargetInfluences = first.morphTargetDictionary = undefined; for (const m of list.slice(1)) m.removeFromParent(); } catch (e) { console.warn('odam qismlari birlashmadi', e); }
  }
}
/** yurish klipidan tezlik (m/s): oyoqning oldinga-orqaga yo'li * 2 / davr */
function walkSpeed(g, clip) {
  const o = SkeletonUtils.clone(g.scene); let foot = null; o.traverse((b) => { if (!foot && b.isBone && /foot_?l|l_?foot|leftfoot/i.test(b.name)) foot = b; });
  if (!foot || !clip) return 1.1;
  const mx = new THREE.AnimationMixer(o); mx.clipAction(clip).play(); const v = new THREE.Vector3(); let a = 1e9, b = -1e9;
  for (let i = 0; i <= 24; i++) { mx.setTime(clip.duration * i / 24.001); o.updateMatrixWorld(true); foot.getWorldPosition(v); a = Math.min(a, v.z); b = Math.max(b, v.z); }
  return THREE.MathUtils.clamp((b - a) * 2 / clip.duration, .7, 1.6);
}

export function buildPeople({ L, seats = [], benches = [] }) {
  const R = rng(101), group = new THREE.Group(), list = [], kits = new Map(), mats = new Map();
  const mat = (m, tint) => { const k = `${m.uuid}|${tint}`; if (!mats.has(k)) { const c = m.clone(); c.roughness = Math.max(.7, c.roughness ?? .8); c.metalness = 0; c.color.multiplyScalar(tint); if (c.transparent) { c.transparent = false; c.alphaTest = .5; c.depthWrite = true; } if (c.map) c.map.anisotropy = 4; mats.set(k, patch(c, { key: 'ppl' + (c.alphaTest ? 'a' : ''), emiK: .95, envK: .8, mipBoost: c.alphaTest > 0 })); } return mats.get(k); };
  const kit = (id) => {
    if (!kits.has(id)) { const g = models.get(`ppl-${id}`); if (!g) return null; mergeSkinned(g.scene); const clips = Object.fromEntries(g.animations.map((c) => [c.name, c])); kits.set(id, { g, clips, speed: clips.walk ? walkSpeed(g, clips.walk) : 1.1 }); }
    return kits.get(id);
  };
  /** odam yaratadi; obyekt faqat kerak bo'lganda (yaqinda) sahnaga klonlanadi */
  function person(id, o = {}) {
    if (!models.has(`ppl-${id}`)) return null;
    const p = { id, x: 0, y: 0, z: 0, ry: 0, clip: 'idle', s: .96 + R() * .08, tint: [.78, .9, 1.0, 1.08][R() * 4 | 0], phase: R() * 20, sh: 1, ...o, obj: null };
    list.push(p); return p;
  }
  const make = (p) => {
    const k = kit(p.id); if (!k) return false;
    const obj = SkeletonUtils.clone(k.g.scene); const root = new THREE.Group(); root.add(obj); root.scale.setScalar(p.s);
    obj.traverse((o) => { if (o.isMesh) { o.material = mat(o.material, p.tint); o.frustumCulled = false; } });
    p.mixer = new THREE.AnimationMixer(obj); const clip = k.clips[p.clip] || k.clips.idle || Object.values(k.clips)[0]; const a = p.mixer.clipAction(clip); a.play(); p.mixer.update(p.phase % clip.duration);
    p.obj = root; group.add(root); return true;
  };
  const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  const G = .3; // kirish maydonchasi balandligi
  // ---------- kirish ----------
  person('doorman', { x: -2.75, y: G, z: 45.6, ry: .15, tint: .5, s: 1.02 });
  person('doorman', { x: 2.75, y: G, z: 45.6, ry: -.15, tint: .5, s: 1.0 });
  person('man-suit', { x: -8.2, z: 49.4, ry: face(-8.2, 49.4, -7.2, 50.1) });
  person('woman-stand', { x: -7.2, z: 50.1, ry: face(-7.2, 50.1, -8.2, 49.4) });
  person('woman-text', { x: 11.6, z: 49.3, ry: -.5 });
  person('man-case', { x: 6.6, y: 0, z: 48.6, ry: face(6.6, 48.6, 0, 44) });
  person('girl', { x: 13.2, z: 56.3, ry: face(13.2, 56.3, 8, 52), clip: 'talk' });
  person('man-casual', { x: 14.0, z: 55.6, ry: face(14, 55.6, 13.2, 56.3) });
  // foyedagilar
  person('man-suit', { x: -1.4, y: .31, z: 34.0, ry: 0, clip: 'talk', tint: .8 });
  person('woman-stand', { x: 1.35, y: .31, z: 34.0, ry: 0 });
  person('woman-stand', { x: -1.6, y: .31, z: 36.6, ry: Math.PI });
  person('man-casual', { x: -7.0, y: .3, z: 38.45, ry: 0, clip: 'sit' });
  person('girl', { x: 7.9, y: .3, z: 38.45, ry: 0, clip: 'sit' });
  person('man-case', { x: 4.6, y: .31, z: 40.2, ry: -2.2 });
  // ---------- yuruvchilar ----------
  const WALKERS = ['man-suit', 'man-casual', 'girl', 'man-walk'];
  let wk = 0;
  const walkers = (pts, n, { closed = false, y = 0, off = .55 } = {}) => {
    if (pts.length < 2) return; const tr = new Track(pts, closed);
    for (let i = 0; i < n; i++) { const id = WALKERS[wk++ % WALKERS.length]; const dir = i % 2 ? -1 : 1; person(id, { clip: 'walk', y, tr, dir, u: (i + R() * .6) / n * tr.length, off: off * dir * (.6 + R() * .7), pace: .88 + R() * .2 }); }
  };
  walkers([[-48, 82.4], [-30, 85.3], [-4, 85.4], [12, 86.8], [30, 85.9], [48, 84]], 5, { off: .8 });
  walkers([[-4, 73], [-4, 121]], 3, { off: 1.9 });
  walkers([[-25, 55.8], [-12, 56.2], [-4, 56.4], [6, 56.2], [25, 55.5]], 3, { off: .5 });
  walkers([[-46, 70.5], [-12, 70.5], [-4, 70.6], [3, 70.5], [47, 70.5]], 4, { off: .7 });
  { const lake = L.lake; walkers(lake, 9, { closed: true, off: 2.4 }); }
  walkers([[-4, 208], [-4, 260]], 2, { off: .9 });
  for (const p of L.paths.slice(7, 13)) if (p.length > 6) walkers(p, 2, { off: .7 });
  { const r = PARK.r + 21; const arc = (a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [PARK.x + Math.cos(a) * r, PARK.z + Math.sin(a) * r]; }); walkers(arc(0, TAU, 160).slice(0, -1), 40, { closed: true, off: 2.6 }); }
  walkers([[-131, 40], [-131, 148]], 4, { off: 1.8 });
  // ---------- skameykalarda o'tirganlar ----------
  const SIT = ['man-casual', 'girl', 'man-suit', 'woman-sit'];
  benches.forEach((b, i) => { if (i % 3 === 2) return; const id = SIT[i % SIT.length]; const c = Math.cos(b.ry), s = Math.sin(b.ry), lx = i % 2 ? .42 : -.42; person(id, { x: b.x + lx * c + .12 * s, z: b.z - lx * s + .12 * c, ry: b.ry, clip: 'sit' }); });
  // ---------- qahvaxona mehmonlari ----------
  seats.forEach(([x, y, z, sd, ry], i) => { if (i % 3 === 1) return; person(SIT[(i * 7) % SIT.length], { x, y: y - .02, z, ry, clip: 'sit' }); });
  // turgan juftliklar (bog' va do'konlar oldida)
  for (const [x, z] of [[19.5, 92], [-33, 85.8], [30, 196], [-140, 66], [-132, 118], [56, 208]]) { if (inLake(x, z, 2)) continue; person('woman-stand', { x, z, ry: face(x, z, x + .9, z + .4) }); person('man-suit', { x: x + .9, z: z + .4, ry: face(x + .9, z + .4, x, z), clip: 'talk' }); }

  // ---------- soya ----------
  const shadows = new THREE.InstancedMesh(flatQuad(), shadowMaterial(shadowTexture(), .75), MAX); shadows.frustumCulled = false; shadows.count = 0; group.add(shadows);
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), M = new THREE.Matrix4(), o = [0, 0, 0, 0], shown = new Set(), cand = [];
  let clock = 0;
  const move = (p, t) => { if (!p.tr) return; const sp = (kits.get(p.id)?.speed ?? 1.1) * p.pace * p.s; let u = p.u + p.dir * sp * t; const len = p.tr.length; let dir = p.dir;
    if (!p.tr.closed) { const m = ((u % (2 * len)) + 2 * len) % (2 * len); u = m > len ? 2 * len - m : m; dir = m > len ? -1 : 1; }
    p.tr.at(u, p.off * (p.tr.closed ? 1 : dir * p.dir), o); p.x = o[0]; p.z = o[1]; p.ry = Math.atan2(o[2] * dir, o[3] * dir); };
  function update(dt, camera) {
    clock += dt;
    for (const id of new Set(list.map((p) => p.id))) kit(id);
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const fk = Math.tan(camera.fov * Math.PI / 360) / Math.tan(19 * Math.PI / 180);
    cand.length = 0;
    for (const p of list) { move(p, clock); if (p.hidden) continue; sph.center.set(p.x, p.y + .9, p.z); sph.radius = 1.2; if (!fr.intersectsSphere(sph)) continue; const d = sph.center.distanceTo(camera.position) * fk; if (d < RANGE) { p.d = d; cand.push(p); } }
    cand.sort((a, b) => a.d - b.d); cand.length = Math.min(cand.length, MAX);
    const now = new Set(cand);
    for (const p of shown) if (!now.has(p)) { p.obj.visible = false; shown.delete(p); }
    let n = 0;
    for (const p of cand) {
      if (!p.obj && !make(p)) continue;
      p.obj.visible = true; shown.add(p); p.obj.position.set(p.x, p.y, p.z); p.obj.rotation.y = p.ry;
      p.acc = (p.acc || 0) + (p.clip === 'walk' ? dt * p.pace : dt);
      if (p.d < 45 || p.acc > .066) { p.mixer.update(p.acc); p.acc = 0; }
      const sit = p.clip === 'sit'; M.makeRotationY(p.ry).scale(sph.center.set(.75, 1, sit ? 1.05 : .7)).setPosition(p.x + (sit ? Math.sin(p.ry) * .25 : 0), (p.y > .2 && p.y < .4 ? p.y : 0) + .022, p.z + (sit ? Math.cos(p.ry) * .25 : 0)); shadows.setMatrixAt(n++, M);
    }
    shadows.count = n; shadows.instanceMatrix.needsUpdate = true;
  }
  return { group, update, list };
}
