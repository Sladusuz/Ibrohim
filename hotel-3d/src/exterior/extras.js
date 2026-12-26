// Shahar hayoti: yangi yil archalari, qurilish maydoni (ekskavator, kran), qo'riqchilar va fotograflar.
import * as THREE from 'three';
import { patch, shadowTexture, shadowMaterial, flatQuad } from './shared.js';
import { rng } from '../config.js';

const XMAS = [[-33, 46, 1], [33, 46, 1], [-24, 58, 1.35]];
const GUARDS = [[-4.4, 46.9, 0], [4.4, 46.9, 0], [-31, 44.6, .3], [31, 44.6, -.3]];
const SNAPPERS = [[-15.5, 57.6], [18, 57.8], [-27, 63]];

export function buildExtras({ L, people }) {
  const R = rng(311), group = new THREE.Group(), solids = [];
  const mats = new Map();
  const mat = (color, roughness = .6, metalness = .2) => { const k = `${color}|${roughness}|${metalness}`; if (!mats.has(k)) mats.set(k, patch(new THREE.MeshStandardMaterial({ color, roughness, metalness }), { key: 'extra' })); return mats.get(k); };
  const glowMat = new Map(), glow = (c) => { if (!glowMat.has(c)) glowMat.set(c, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.4) })); return glowMat.get(c); };
  const add = (geo, m, x, y, z, parent = group) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const box = (w, h, d, m, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent);
  const shade = shadowMaterial(shadowTexture(), .7), quad = flatQuad();
  const shadow = (x, z, w, d) => { const s = add(quad, shade, x, .02, z); s.scale.set(w, 1, d); };

  // ---------- yangi yil archalari ----------
  const balls = [0xff2a2a, 0xffc53d, 0x2f7bff, 0xffffff], ball = new THREE.SphereGeometry(.09, 8, 6), bulbs = [];
  const green = mat(0x0f3d24, .9, 0);
  for (const [x, z, s] of XMAS) {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); group.add(t);
    add(new THREE.CylinderGeometry(.18, .24, .8, 10), mat(0x4a2e1c, .9, 0), 0, .4, 0, t);
    const tiers = 6;
    for (let i = 0; i < tiers; i++) add(new THREE.ConeGeometry(1.75 - i * .24, 1.25, 16), green, 0, 1.15 + i * .6, 0, t);
    for (let i = 0; i < 90; i++) { // o'yinchoqlar va chiroqlar spiral bo'ylab
      const k = i / 90, a = k * Math.PI * 14, r = 1.62 * (1 - k) + .14, y = .75 + k * 3.7;
      const o = add(ball, i % 3 ? mat(balls[i % 4], .2, .7) : glow(balls[(i / 3) % 4 | 0]), Math.cos(a) * r, y, Math.sin(a) * r, t);
      if (!(i % 3)) bulbs.push(o);
    }
    add(new THREE.OctahedronGeometry(.3), glow(0xffd35a), 0, 4.95, 0, t);
    for (let i = 0; i < 5; i++) { const a = R() * 6.28; box(.35, .3, .35, mat(balls[i % 3], .4, .3), Math.cos(a) * 1.7, .15, Math.sin(a) * 1.7, t); }
    shadow(x, z, 4.4 * s, 4.4 * s); solids.push({ x, z, r: 1.5 * s });
  }

  // ---------- qurilish maydoni: bo'sh joy qidiriladi ----------
  const clear = (x, z, r) => { for (let dx = -r; dx <= r; dx += r / 3) for (let dz = -r; dz <= r; dz += r / 3) if (L.inWater(x + dx, z + dz) || L.inBuilding(x + dx, z + dz) || L.roadNear(x + dx, z + dz).d < 2) return false; return true; };
  let site = null;
  for (let d = 85; d < 260 && !site; d += 12) for (let a = 0; a < 6.28 && !site; a += .2) { const x = Math.cos(a) * d, z = 50 + Math.sin(a) * d; if (clear(x, z, 11)) site = { x, z }; }
  let arm = null, stick = null, bucket = null, cab = null, jib = null, hook = null;
  if (site) {
    const g = new THREE.Group(); g.position.set(site.x, 0, site.z); group.add(g);
    const yellow = mat(0xe3a616, .45, .4), dark = mat(0x1b1c20, .7, .3), glass = mat(0x1d2b3c, .1, .8), dirt = mat(0x5a432c, 1, 0), fence = mat(0x2b6b86, .6, .3);
    for (let i = -10; i < 10; i += 2) for (const [fx, fz, w, d] of [[i + 1, -10, 1.9, .08], [i + 1, 10, 1.9, .08], [-10, i + 1, .08, 1.9], [10, i + 1, .08, 1.9]]) box(w, 1.3, d, fence, fx, .65, fz, g);
    for (let i = 0; i < 14; i++) { const m = add(new THREE.DodecahedronGeometry(.5 + R() * .7), dirt, 3 + R() * 3, .2 + R() * .3, -3 + R() * 3, g); m.rotation.set(R() * 3, R() * 3, R() * 3); }
    // ekskavator
    const ex = new THREE.Group(); ex.position.set(-1, 0, 1); g.add(ex);
    for (const s of [-1, 1]) { box(3.6, .7, .55, dark, 0, .38, s * 1.05, ex); for (const x of [-1.5, -.5, .5, 1.5]) add(new THREE.CylinderGeometry(.33, .33, .6, 12).rotateX(Math.PI / 2), mat(0x34353a, .5, .7), x, .36, s * 1.05, ex); }
    cab = new THREE.Group(); cab.position.y = .85; ex.add(cab);
    box(2.6, .8, 2, yellow, -.35, .4, 0, cab); box(1.1, 1.15, .9, glass, .35, 1.35, .5, cab); box(1.2, .1, 1, yellow, .35, 1.98, .5, cab); box(.9, .55, 1.9, yellow, -1.4, 1.05, 0, cab);
    arm = new THREE.Group(); arm.position.set(.9, .7, -.35); cab.add(arm); box(3.2, .34, .34, yellow, 1.6, 0, 0, arm);
    stick = new THREE.Group(); stick.position.x = 3.2; arm.add(stick); box(2.3, .26, .26, yellow, 1.15, 0, 0, stick);
    bucket = new THREE.Group(); bucket.position.x = 2.3; stick.add(bucket); box(.75, .12, .9, dark, .3, -.25, 0, bucket); box(.12, .6, .9, dark, -.05, 0, 0, bucket); for (const s of [-1, 1]) box(.75, .55, .08, dark, .3, 0, s * .45, bucket);
    // minorali kran
    const mast = new THREE.Group(); mast.position.set(-6.5, 0, -6.5); g.add(mast);
    for (const sx of [-.6, .6]) for (const sz of [-.6, .6]) box(.14, 30, .14, yellow, sx, 15, sz, mast);
    for (let y = 1; y < 30; y += 1.6) for (const s of [-.6, .6]) { box(1.2, .08, .08, yellow, 0, y, s, mast); box(.08, .08, 1.2, yellow, s, y, 0, mast); const d = box(.06, 2, .06, yellow, 0, y + .8, s, mast); d.rotation.z = y % 3.2 < 1.6 ? .64 : -.64; }
    jib = new THREE.Group(); jib.position.y = 30.3; mast.add(jib);
    box(19, .18, .18, yellow, 7, 0, -.4, jib); box(19, .18, .18, yellow, 7, 0, .4, jib); box(18, .14, .14, yellow, 6.5, .9, 0, jib);
    for (let x = -2; x < 16; x += 1.5) for (const s of [-.4, .4]) { const d = box(.07, 1.1, .07, yellow, x, .45, s * .5, jib); d.rotation.z = .6; }
    box(2.4, 1.2, 1.3, dark, -3.4, -.3, 0, jib); box(1.3, 1.4, 1.1, glass, .9, -.9, .9, jib); add(new THREE.SphereGeometry(.16, 8, 6), glow(0xff2020), 0, 1.4, 0, jib);
    hook = new THREE.Group(); hook.position.set(12, 0, 0); jib.add(hook);
    box(.05, 12, .05, dark, 0, -6, 0, hook); box(2.4, .5, .9, mat(0x8a8d92, .5, .6), 0, -12.3, 0, hook);
    shadow(site.x - 1, site.z + 1, 6, 4); solids.push({ x: site.x - 1, z: site.z + 1, r: 2.4 }, { x: site.x - 6.5, z: site.z - 6.5, r: 1.2 }, { x: site.x + 4.5, z: site.z - 1.5, r: 2.6 });
  }

  // ---------- qo'riqchilar va fotograflar (odamlar ro'yxatiga qo'shiladi) ----------
  const snaps = [];
  if (people) {
    const who = (id, x, z, ry, tint = 1, s = 1) => { const p = { id, x, y: 0, z, ry, clip: 'idle', s, tint, phase: R() * 9, sh: 1, obj: null }; people.list.push(p); return p; };
    GUARDS.forEach(([x, z, ry]) => who('doorman', x, z, ry, .28, 1.03));
    if (site) who('man-case', site.x + 8, site.z + 11.2, 0, .9);
    SNAPPERS.forEach(([x, z], i) => {
      const p = who(i % 2 ? 'woman-stand' : 'man-casual', x, z, Math.atan2(-x, 40 - z), 1);
      const cam = new THREE.Group(); group.add(cam);
      box(.17, .11, .07, mat(0x0b0b0d, .4, .5), 0, 0, 0, cam); add(new THREE.CylinderGeometry(.036, .04, .07, 12).rotateX(Math.PI / 2), mat(0x16171a, .2, .8), 0, 0, .06, cam);
      const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: shadowTexture(), color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      flash.material.map = dotTexture(); flash.position.set(.05, .09, .06); flash.scale.setScalar(.9); flash.visible = false; cam.add(flash);
      snaps.push({ p, cam, flash, t: 1 + R() * 4 });
    });
  }

  let clock = 0;
  function update(t, dt) {
    clock += dt;
    for (let i = 0; i < bulbs.length; i++) bulbs[i].visible = Math.sin(clock * 3 + i * 1.7) > -.6;
    if (arm) { // qazish sikli: tushadi, to'ldiradi, ko'taradi, buriladi, to'kadi
      const k = (clock % 9) / 9, w = (a, b) => THREE.MathUtils.smoothstep(k, a, b);
      const dig = w(0, .22) - w(.3, .5), turn = w(.45, .65) - w(.82, 1), dump = w(.62, .72) - w(.82, .92);
      arm.rotation.z = .65 - dig * .75; stick.rotation.z = -1.45 + dig * .25 + dump * .5; bucket.rotation.z = -.3 - w(.18, .32) + dump * 2 + w(.84, 1); cab.rotation.y = turn * 1.5 - .35;
      jib.rotation.y = Math.sin(clock * .08) * 1.6; hook.position.x = 10 + Math.sin(clock * .21) * 4;
    }
    for (const s of snaps) {
      const p = s.p; s.cam.visible = !p.down && !p.ox && !p.oz;
      s.cam.position.set(p.x + Math.sin(p.ry) * .28, p.y + 1.5 * p.s, p.z + Math.cos(p.ry) * .28); s.cam.rotation.y = p.ry;
      if ((s.t -= dt) < 0) s.t = 2.5 + R() * 5;
      s.flash.visible = s.t < .09;
    }
  }
  function dotTexture() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.3, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
  return { group, update, solids };
}
