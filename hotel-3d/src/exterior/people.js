// Odamlar: yo'laklarda yurayotganlar, skameykada va qahvaxonada o'tirganlar, kirishda eshik og'asi va mehmonlar.
// Skeletli modellar (CC BY, public/models/ppl-*). Faqat eng yaqin MAX tasi chiziladi va animatsiya qilinadi.
import * as THREE from 'three';
import { PHONE } from '../mobile.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../config.js';
import { models } from './assets.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { Track } from './layout.js';

const FALL = .45, RISE = 1.2; // yiqilish va turish davomiyligi (s)
const TAU = Math.PI * 2, MAX = PHONE ? 16 : 38, RANGE = 120;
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

/** bare: tayyor odamlarsiz (mall kabi ichki sahnalar uchun; person/walkers bilan to'ldiriladi) */
export function buildPeople({ L, benches = [], bare = false }) {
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
  // ---------- yuruvchilar ----------
  const WALKERS = ['man-suit', 'girl', 'man-casual', 'girl', 'man-walk', 'girl']; // yarmi ayollar
  let wk = 0;
  const walkers = (pts, n, { closed = false, y = 0, off = .55 } = {}) => {
    if (pts.length < 2) return; const tr = new Track(pts, closed);
    for (let i = 0; i < n; i++) { const id = WALKERS[wk++ % WALKERS.length]; const dir = i % 2 ? -1 : 1; person(id, { clip: 'walk', y, tr, dir, u: (i + R() * .6) / n * tr.length, off: off * dir * (.6 + R() * .7), pace: .88 + R() * .2 }); }
  };
  if (!bare) {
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
  // mehmonxona oldidagi yo'lak va maydon
  walkers([[-46, 57], [-30, 49.5], [-14, 49.8], [-4, 55.5], [8, 49.8], [30, 49.5], [46, 57]], 11, { off: 1.3 });
  walkers([[-57, -32], [-57, 52]], 5, { off: .9 }); walkers([[57, 52], [57, -32], [-20, -36]], 7, { off: .9 });
  // haqiqiy trotuar va bog' yo'laklari (mehmonxonaga yaqinlari ko'proq gavjum)
  { const near = L.paths.map((p) => ({ p, d: Math.min(...p.pts.map((q) => Math.hypot(q[0], q[1]))), len: p.pts.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - p.pts[i - 1][0], q[1] - p.pts[i - 1][1]) : 0), 0) })).filter((q) => q.len > 25 && q.d < 560).sort((a, b) => a.d - b.d);
    let n = 0; for (const q of near) { if (n > 260) break; const k = Math.min(6, Math.max(1, Math.round(q.len / (q.d < 180 ? 17 : 60)))); walkers(q.p.pts, k, { off: Math.min(1.6, q.p.w * .3) }); n += k; } }
  // ---------- skameykalarda o'tirganlar ----------
  const SIT = ['man-casual', 'girl', 'man-suit', 'woman-sit'];
  benches.forEach((b, i) => { if (i % 3 === 2) return; const id = SIT[i % SIT.length]; const c = Math.cos(b.ry), s = Math.sin(b.ry), lx = i % 2 ? .42 : -.42; person(id, { x: b.x + lx * c + .12 * s, z: b.z - lx * s + .12 * c, ry: b.ry, clip: 'sit' }); });
  // turgan juftliklar (bog' va do'konlar oldida)
  for (const [x, z] of [[-38, 52], [42, 53], [-66, 30], [-84, 66], [20, -38], [-90, -40], [70, 76], [-20, 77]]) { if (L.inWater(x, z) || L.roadNear(x, z).d < .5 || L.inBuilding(x, z)) continue; person('woman-stand', { x, z, ry: face(x, z, x + .9, z + .4) }); person('man-suit', { x: x + .9, z: z + .4, ry: face(x + .9, z + .4, x, z), clip: 'talk' }); }

  }
  // ---------- soya ----------
  const shadows = new THREE.InstancedMesh(flatQuad(), shadowMaterial(shadowTexture(), .75), MAX); shadows.frustumCulled = false; shadows.count = 0; group.add(shadows);
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), M = new THREE.Matrix4(), o = [0, 0, 0, 0], shown = new Set(), cand = [];
  let clock = 0;
  const pace = (p) => (kits.get(p.id)?.speed ?? 1.1) * (p.pace ?? 1) * p.s;
  /** odamning yiqilmagandagi joyi */
  const base = (p, t) => {
    if (!p.tr) return p.home;
    let u = p.u + p.dir * pace(p) * t, dir = p.dir; const len = p.tr.length;
    if (!p.tr.closed) { const m = ((u % (2 * len)) + 2 * len) % (2 * len); u = m > len ? 2 * len - m : m; dir = m > len ? -1 : 1; }
    p.tr.at(u, p.off * (p.tr.closed ? 1 : dir * p.dir), o); return { x: o[0], z: o[1], ry: Math.atan2(o[2] * dir, o[3] * dir) };
  };
  const play = (p, name) => { const k = kits.get(p.id); if (!p.mixer || !k) return; p.mixer.stopAllAction(); p.mixer.clipAction(k.clips[name] || k.clips.idle || Object.values(k.clips)[0]).play(); };
  const move = (p, t, dt) => {
    const d = p.down;
    if (d) {
      d.t += dt; p.lag = (p.lag || 0) + dt; // yotganda yo'l "to'xtab turadi"
      d.x += d.vx * dt; d.z += d.vz * dt; const k = Math.exp(-dt * 3.2); d.vx *= k; d.vz *= k;
      p.x = d.x; p.z = d.z; p.ry = d.yaw;
      if (d.t > d.up + RISE) { const b = base(p, t - p.lag); p.ox = d.x - b.x; p.oz = d.z - b.z; p.down = null; play(p, p.back ? 'walk' : p.clip); }
      return;
    }
    const off = p.ox || p.oz;
    if (!p.tr && !off) { if (p.back) { p.back = false; Object.assign(p, p.home); play(p, p.clip); } return; }
    if (off) p.lag = (p.lag || 0) + dt; // avval yiqilgan joyidan yo'liga yurib qaytadi
    const b = base(p, t - (p.lag || 0));
    if (off) { const len = Math.hypot(p.ox, p.oz), s = pace(p) * dt; if (len <= s) p.ox = p.oz = 0; else { p.ox *= 1 - s / len; p.oz *= 1 - s / len; } }
    p.x = b.x + (p.ox || 0); p.z = b.z + (p.oz || 0); p.ry = p.ox || p.oz ? Math.atan2(-p.ox, -p.oz) : b.ry;
  };
  /** mashina urdi: (vx, vz) - uloqtirilgan tezlik (m/s), (fx, fz) - mashina yo'nalishi */
  function knock(p, vx, vz, fx, fz) {
    if (p.down) return false;
    if (!p.tr) p.home ||= { x: p.x, z: p.z, ry: p.ry };
    const force = Math.hypot(vx, vz);
    // mashinaga qarab qoladi va orqasiga yiqiladi
    p.down = { t: 0, x: p.x, z: p.z, vx, vz, yaw: Math.atan2(-fx, -fz) + (R() - .5) * .9, roll: (R() - .5) * .35, up: 3.5 + R() * 2.5, hop: Math.min(.7, force * .07) };
    p.back = true; p.ox = p.oz = 0; play(p, 'idle');
    return true;
  }
  // yiqilganda qo'l-oyoqlar yoyiladi (suyak nomlari modelga bog'liq emas: yo'nalish dunyo o'qlarida hisoblanadi)
  const Q = new THREE.Quaternion(), Qp = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), side = new THREE.Vector3(), head = new THREE.Vector3();
  function sprawl(p, k) {
    if (!p.limbs) {
      p.limbs = [];
      p.obj.traverse((b) => {
        const arm = /upper_?arm|(left|right)arm(_|$)/i.test(b.name), leg = /thigh|upper_?leg|upleg/i.test(b.name);
        if (b.isBone && (arm || leg)) { const next = b.children.find((c) => c.isBone); if (next) p.limbs.push({ b, next, out: arm ? .9 : .22, up: arm ? .25 : -1, s: /_l(_|$)|left/i.test(b.name) ? 1 : -1, q: new THREE.Quaternion() }); }
      });
    }
    p.obj.updateMatrixWorld(true);
    side.set(1, 0, 0).transformDirection(p.obj.matrixWorld); head.set(0, 1, 0).transformDirection(p.obj.matrixWorld);
    for (const l of p.limbs) {
      l.q.copy(l.b.quaternion);
      l.b.getWorldPosition(A); l.next.getWorldPosition(B); B.sub(A).normalize();
      C.copy(side).multiplyScalar(l.s * l.out).addScaledVector(head, l.up).normalize();
      Q.setFromUnitVectors(B, C); Q.slerp(Qp.identity(), 1 - k);
      l.b.parent.getWorldQuaternion(Qp);
      l.b.quaternion.premultiply(Qp.clone().invert().multiply(Q).multiply(Qp));
    }
    p.bent = true;
  }
  function update(dt, camera) {
    clock += dt;
    for (const id of new Set(list.map((p) => p.id))) kit(id);
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const fk = Math.tan(camera.fov * Math.PI / 360) / Math.tan(19 * Math.PI / 180);
    cand.length = 0;
    for (const p of list) { move(p, clock, dt); if (p.hidden) continue; sph.center.set(p.x, p.y + .9, p.z); sph.radius = 1.2; if (!fr.intersectsSphere(sph)) continue; const d = sph.center.distanceTo(camera.position) * fk; if (d < RANGE) { p.d = d; cand.push(p); } }
    cand.sort((a, b) => a.d - b.d); cand.length = Math.min(cand.length, MAX);
    const now = new Set(cand);
    for (const p of shown) if (!now.has(p)) { p.obj.visible = false; shown.delete(p); }
    let n = 0;
    for (const p of cand) {
      if (!p.obj && !make(p)) continue;
      p.obj.visible = true; shown.add(p);
      const d = p.down;
      let tilt = 0;
      if (d) { const fall = Math.min(1, d.t / FALL), rise = THREE.MathUtils.smoothstep((d.t - d.up) / RISE, 0, 1); tilt = fall * fall * (1 - rise); }
      p.obj.position.set(p.x, p.y + tilt * .13 + (d ? Math.sin(Math.min(1, d.t / .55) * Math.PI) * d.hop : 0), p.z);
      p.obj.rotation.set(-tilt * Math.PI / 2 * .97, p.ry, d ? tilt * d.roll : 0, 'YXZ');
      if (p.bent) { for (const l of p.limbs) l.b.quaternion.copy(l.q); p.bent = false; }
      p.acc = (p.acc || 0) + (p.clip === 'walk' ? dt * p.pace : dt);
      if (d || p.d < 45 || p.acc > .066) { p.mixer.update(p.acc); p.acc = 0; }
      if (tilt > .01) sprawl(p, tilt);
      const sit = p.clip === 'sit' && !d, back = sit ? .25 : -tilt * .85;
      M.makeRotationY(p.ry).scale(sph.center.set(.75, 1, sit ? 1.05 : .7 + tilt * 1.2)).setPosition(p.x + Math.sin(p.ry) * back, (p.y > .2 ? p.y : 0) + .022, p.z + Math.cos(p.ry) * back); shadows.setMatrixAt(n++, M);
    }
    shadows.count = n; shadows.instanceMatrix.needsUpdate = true;
  }
  return { group, update, list, knock, person, walkers };
}
