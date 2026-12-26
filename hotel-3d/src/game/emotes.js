// Qahramonning erkin harakatlari: skelet suyaklarini animatsiya klipi ustidan buradi.
// Yo'nalishlar qahramon koordinatasida: x = o'ng, y = tepa, z = old.
import * as THREE from 'three';

export const EMOTES = [
  { id: 'jump', label: 'Sakrash', dur: .8 },
  { id: 'kick', label: 'Tepish', dur: .9 },
  { id: 'punch', label: 'Musht', dur: .6 },
  { id: 'wave', label: "Qo'l silkish", dur: 2.6 },
  { id: 'clap', label: 'Qarsak', dur: 2.4 },
  { id: 'up', label: "Qo'l ko'tarish", dur: 2.4 },
  { id: 'point', label: "Ko'rsatish", dur: 2.2 },
  { id: 'nose', label: 'Burun kavlash', dur: 3.2 },
  { id: 'head', label: 'Bosh qashish', dur: 2.8 },
  { id: 'bow', label: "Ta'zim", dur: 2 },
  { id: 'dance', label: 'Raqs', dur: 8 },
  { id: 'squat', label: "Cho'kkalash", dur: Infinity, legs: true },
  { id: 'floor', label: "Yerga o'tirish", dur: Infinity, legs: true },
];

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), dir = V(), pole = V(), tmp = V();
const q = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion(), goal = new THREE.Quaternion();
const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

export function createEmotes(character) {
  const g = character.group, bone = (n) => g.getObjectByName(n);
  const B = Object.fromEntries(['Hips', 'Spine', 'Head', 'RightArm', 'RightForeArm', 'RightHand', 'RightHandIndex4', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'].map((n) => [n, bone(n)]));
  const used = Object.values(B).filter(Boolean), saved = used.map((x) => x.quaternion.clone());
  const original = character.update;
  let cur = null, t = 0, w = 0, ending = false, dirty = false;
  const right = V(), up = new THREE.Vector3(0, 1, 0), fwd = V();
  const world = (x, y, z, out = V()) => out.copy(right).multiplyScalar(x).addScaledVector(up, y).addScaledVector(fwd, z);

  function apply(x, k) { // x suyagini q ga (dunyo fazosida) k ulushda buradi
    x.getWorldQuaternion(wq); x.parent.getWorldQuaternion(pq);
    goal.copy(pq).invert().multiply(q).multiply(wq);
    x.quaternion.slerp(goal, k); x.updateWorldMatrix(false, true);
  }
  /** suyakni farzandi (x,y,z) yo'nalishiga qaraydigan qilib buradi */
  function aim(name, child, x, y, z, k = w) {
    const p = B[name], ch = B[child]; if (!p || !ch || k <= 0) return;
    p.getWorldPosition(a); ch.getWorldPosition(b);
    q.setFromUnitVectors(b.sub(a).normalize(), world(x, y, z, dir).normalize()); apply(p, k);
  }
  function tilt(name, angle, axis) { if (B[name]) { q.setFromAxisAngle(axis || right, (axis ? angle : -angle) * w); apply(B[name], 1); } } // musbat = oldinga
  /** kaftni (yoki ko'rsatkich barmoq uchini) nuqtaga yetkazadi: ikki bo'g'inli IK */
  function reach(side, target, tip) {
    const arm = B[`${side}Arm`], fore = B[`${side}ForeArm`], end = (tip && B[tip]) || B[`${side}Hand`];
    arm.getWorldPosition(a); fore.getWorldPosition(b); end.getWorldPosition(c);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), to = tmp.subVectors(target, a);
    const d = THREE.MathUtils.clamp(to.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .005); to.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    world(side === 'Right' ? .8 : -.8, -1, -.1, pole); pole.addScaledVector(to, -pole.dot(to)).normalize();
    const elbow = a.clone().addScaledVector(to, x).addScaledVector(pole, h), wrist = a.clone().addScaledVector(to, d);
    q.setFromUnitVectors(b.clone().sub(a).normalize(), elbow.sub(a).normalize()); apply(arm, w);
    fore.getWorldPosition(b); end.getWorldPosition(c);
    q.setFromUnitVectors(c.sub(b).normalize(), wrist.sub(b).normalize()); apply(fore, w);
  }
  /** boshga nisbatan nuqta */
  const atHead = (x, y, z) => { B.Head.getWorldPosition(a); return world(x, y, z).add(a); };
  const arms = (x, y, z, fx = x, fy = y, fz = z) => { for (const [s, m] of [['Right', 1], ['Left', -1]]) { aim(`${s}Arm`, `${s}ForeArm`, x * m, y, z); aim(`${s}ForeArm`, `${s}Hand`, fx * m, fy, fz); } };
  const legs = (thigh, shin) => { for (const [s, m] of [['Right', 1], ['Left', -1]]) { aim(`${s}UpLeg`, `${s}Leg`, thigh[0] * m, thigh[1], thigh[2]); aim(`${s}Leg`, `${s}Foot`, shin[0] * m, shin[1], shin[2]); } };
  const drop = (y) => { g.position.y += y; g.updateMatrixWorld(true); };

  const POSE = {
    jump() {
      const k = t / .8, air = Math.sin(Math.PI * THREE.MathUtils.clamp((k - .15) / .7, 0, 1));
      drop(air * .55 - Math.max(0, .15 - k) * .9);
      legs([.05, -1, .15 + air * .55], [0, -1, -.1 - air * .8]); arms(.45, -.6 + air * 1.2, .3);
    },
    kick() {
      const k = Math.sin(Math.PI * smooth(t / .9));
      aim('RightUpLeg', 'RightLeg', .05, -1 + k * .9, k * 1.1); aim('RightLeg', 'RightFoot', 0, -1 + k * 1.05, -.5 + k * 1.6);
      tilt('Spine', -.18 * k); aim('LeftArm', 'LeftForeArm', -.7, -.5, .4 * k); aim('RightArm', 'RightForeArm', .7, -.5, -.4 * k);
    },
    punch() {
      const k = Math.sin(Math.PI * Math.min(1, t / .6));
      aim('RightArm', 'RightForeArm', .4 - .25 * k, -.8 + .8 * k, -.25 + 1.25 * k); aim('RightForeArm', 'RightHand', -.1, .9 - .85 * k, .35 + .65 * k);
      aim('LeftArm', 'LeftForeArm', -.35, -.75, .4); aim('LeftForeArm', 'LeftHand', .25, .8, .55); tilt('Spine', .22 * k);
    },
    wave() { aim('RightArm', 'RightForeArm', .9, .25, .2); aim('RightForeArm', 'RightHand', Math.sin(t * 9) * .5 + .15, 1, .15); },
    clap() { const o = Math.abs(Math.sin(t * 9)) * .13 + .03; B.Spine.getWorldPosition(a); const y = a.y; for (const [s, m] of [['Right', 1], ['Left', -1]]) { B.Hips.getWorldPosition(a); reach(s, world(o * m, 0, .34).add(a.setY(y + .22))); } },
    up() { arms(.4, 1, .1, .15, 1, .1); },
    point() { aim('RightArm', 'RightForeArm', .25, .08, 1); aim('RightForeArm', 'RightHand', .05, .1, 1); },
    nose() { reach('Right', atHead(.015 + Math.sin(t * 11) * .008, .045 + Math.sin(t * 7) * .012, .14), 'RightHandIndex4'); tilt('Head', .08); },
    head() { reach('Right', atHead(.09 + Math.sin(t * 14) * .02, .2, .02), 'RightHandIndex4'); tilt('Head', .14, fwd); },
    bow() { const k = Math.sin(Math.PI * smooth(t / 2)); tilt('Spine', .75 * k); tilt('Head', .2 * k); },
    dance() {
      const s = Math.sin(t * 6), c2 = Math.cos(t * 6);
      drop(-Math.abs(s) * .07); tilt('Spine', s * .16, fwd); tilt('Head', c2 * .14, fwd);
      aim('RightArm', 'RightForeArm', .9, .2 + s * .5, .2); aim('RightForeArm', 'RightHand', .2, 1, .3 + c2 * .5);
      aim('LeftArm', 'LeftForeArm', -.9, .2 - s * .5, .2); aim('LeftForeArm', 'LeftHand', -.2, 1, .3 - c2 * .5);
      aim('RightUpLeg', 'RightLeg', .15, -1, Math.max(0, s) * .5); aim('RightLeg', 'RightFoot', 0, -1, -Math.max(0, s) * .5);
      aim('LeftUpLeg', 'LeftLeg', -.15, -1, Math.max(0, -s) * .5); aim('LeftLeg', 'LeftFoot', 0, -1, -Math.max(0, -s) * .5);
    },
    squat() { drop(-.46 * w); tilt('Spine', .35); legs([.3, -.12, 1], [-.05, -.85, -.55]); arms(.2, -.55, .8, -.1, -.1, 1); },
    floor() { drop(-.8 * w); legs([.75, -.05, .75], [-1, -.06, .2]); arms(.3, -.85, .3, -.15, -.45, .9); },
  };

  function pose(dt) {
    if (!cur) return;
    t += dt;
    const done = ending || t >= cur.dur;
    w = Math.min(1, Math.max(0, w + (done ? -dt / .2 : dt / .2)));
    if (done && w <= 0) { cur = null; return; }
    const yaw = g.rotation.y;
    fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    g.updateMatrixWorld(true);
    const y0 = g.position.y, shadow = g.userData.shadow;
    POSE[cur.id]();
    if (shadow) shadow.position.y = .006 + y0 - g.position.y; // soya polda qoladi
  }

  const api = {
    get current() { return cur?.id ?? null; },
    get legs() { return !!cur?.legs; },
    play(id) { cur = EMOTES.find((e) => e.id === id) || null; t = 0; w = 0; ending = false; },
    stop() { if (cur) ending = true; },
    cancel() { cur = null; restore(); },
    /** har kadr, core player.sync() dan keyin chaqiriladi */
    install() {
      character.update = (dt, speed) => { restore(); original(dt, speed); used.forEach((x, i) => saved[i].copy(x.quaternion)); dirty = true; pose(dt); };
    },
  };
  function restore() { if (g.userData.shadow) g.userData.shadow.position.y = .006; if (dirty) used.forEach((x, i) => x.quaternion.copy(saved[i])); dirty = false; }
  api.install();
  return api;
}
