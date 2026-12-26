// Mashq, suzish va ish holatlari: skelet suyaklari har kadr animatsiya funksiyasi bo'yicha buriladi.
import * as THREE from 'three';

const NAMES = ['Hips', 'Spine', 'Spine2', 'Head', 'RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'];

export function createBody(character) {
  const g = character.group, B = Object.fromEntries(NAMES.map((n) => [n, g.getObjectByName(n)]));
  const used = Object.values(B).filter(Boolean), base = used.map(() => new THREE.Quaternion());
  const inner = character.update, up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(), fwd = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const q = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion(), goal = new THREE.Quaternion();
  let pose = null, t = 0, dirty = false;

  /** (o'ng, tepa, old) - personajga nisbatan yo'nalish dunyo o'qlarida */
  const world = (x, y, z) => new THREE.Vector3().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(fwd, z);
  const at = (bone, x = 0, y = 0, z = 0) => B[bone].getWorldPosition(new THREE.Vector3()).add(world(x, y, z));
  function apply(bone) { bone.getWorldQuaternion(wq); bone.parent.getWorldQuaternion(pq); goal.copy(pq).invert().multiply(q).multiply(wq); bone.quaternion.copy(goal); bone.updateWorldMatrix(false, true); }
  /** musbat burchak - oldinga egilish */
  const tilt = (name, angle) => { if (!B[name]) return; q.setFromAxisAngle(right, -angle); apply(B[name]); };
  const aim = (name, child, x, y, z) => { const p = B[name], ch = B[child]; if (!p || !ch) return; p.getWorldPosition(a); ch.getWorldPosition(b); q.setFromUnitVectors(b.sub(a).normalize(), world(x, y, z).normalize()); apply(p); };
  /** side: 1 - o'ng, -1 - chap; son va boldir yo'nalishi (tashqariga, tepaga, oldga) */
  const leg = (side, thigh, shin) => { const s = side > 0 ? 'Right' : 'Left'; aim(`${s}UpLeg`, `${s}Leg`, thigh[0] * side, thigh[1], thigh[2]); aim(`${s}Leg`, `${s}Foot`, shin[0] * side, shin[1], shin[2]); };
  /** kaftni nuqtaga yetkazadi (ikki bo'g'inli IK) */
  function reach(side, target, poleDir) {
    const s = side > 0 ? 'Right' : 'Left', arm = B[`${s}Arm`], fore = B[`${s}ForeArm`], end = B[`${s}Hand`]; if (!arm || !fore || !end) return;
    arm.getWorldPosition(a); fore.getWorldPosition(b); end.getWorldPosition(c);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), dir = target.clone().sub(a), d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .005); dir.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const pole = poleDir ? world(poleDir[0] * side, poleDir[1], poleDir[2]) : world(side, -.6, -.1); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = a.clone().addScaledVector(dir, x).addScaledVector(pole, h), wrist = a.clone().addScaledVector(dir, d);
    q.setFromUnitVectors(b.clone().sub(a).normalize(), elbow.sub(a).normalize()); apply(arm);
    fore.getWorldPosition(b); end.getWorldPosition(c);
    q.setFromUnitVectors(c.sub(b).normalize(), wrist.sub(b).normalize()); apply(fore);
  }
  const hand = (side) => B[side > 0 ? 'RightHand' : 'LeftHand'].getWorldPosition(new THREE.Vector3());
  /** tos suyagi dunyo balandligi y ga kelguncha gavdani suradi */
  const hipsTo = (y) => { g.updateMatrixWorld(true); g.position.y += y - B.Hips.getWorldPosition(a).y; g.updateMatrixWorld(true); };
  const tools = { at, tilt, aim, leg, reach, hand, hipsTo, world, g };

  const restore = () => { if (dirty) used.forEach((x, i) => x.quaternion.copy(base[i])); if (g.userData.shadow) g.userData.shadow.visible = true; dirty = false; };
  character.update = (dt, speed) => {
    restore(); inner(dt, speed);
    if (!pose) return;
    used.forEach((x, i) => base[i].copy(x.quaternion)); dirty = true; t += dt;
    const yaw = g.rotation.y; fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    if (g.userData.shadow) g.userData.shadow.visible = false;
    g.updateMatrixWorld(true); pose(tools, t, speed || 0); g.updateMatrixWorld(true);
  };
  return {
    set(fn) { restore(); pose = fn; t = 0; },
    stop() { pose = null; restore(); },
    dispose() { this.stop(); character.update = inner; },
  };
}

const { sin, cos, PI } = Math;
export const POSES = {
  /** suzish: yurganda krol, to'xtaganda suvda turish. water - suv sathi */
  swim: (water) => {
    let lean = 0, phase = 0, last = 0;
    return (p, t, speed) => {
      const dt = Math.min(.1, t - last); last = t; lean += ((speed > .25 ? 1 : 0) - lean) * Math.min(1, dt * 4); phase += dt * (2 + lean * 3.4);
      p.hipsTo(water - .62 + lean * .56 + sin(t * 2.3) * .025);
      p.tilt('Hips', .1 + lean * 1.32); p.tilt('Head', -.06 - lean * 1.05);
      for (const s of [1, -1]) {
        const f = phase + (s > 0 ? 0 : PI);
        if (lean > .5) p.reach(s, p.at(s > 0 ? 'RightArm' : 'LeftArm', .12 * s, sin(f) * .42, cos(f) * .52), [1, .5, 0]);
        else p.reach(s, p.at(s > 0 ? 'RightArm' : 'LeftArm', s * (.32 + .14 * cos(f)), -.22, .26 + .1 * sin(f)));
        if (lean > .5) p.leg(s, [.04, sin(phase * 2.2 + (s > 0 ? 0 : PI)) * .2 - .05, -1], [.02, sin(phase * 2.2 + (s > 0 ? .8 : PI + .8)) * .3, -1]);
        else p.leg(s, [.16, -1, .18 * sin(f * 1.6)], [.08, -1, -.3 - .2 * sin(f * 1.6)]);
      }
    };
  },
  /** yotib shtanga ko'tarish: bench - skameyka balandligi */
  bench: (bench, rep) => (p, t) => {
    p.hipsTo(bench + .12); p.tilt('Hips', -1.52); p.tilt('Head', .12);
    for (const s of [1, -1]) p.leg(s, [.24, -.12, 1], [.06, -1, -.12]);
    const k = .5 - .5 * cos(t * 2.4); rep(t * 2.4 / (2 * PI));
    for (const s of [1, -1]) p.reach(s, p.at(s > 0 ? 'RightArm' : 'LeftArm', .2 * s, .12 + .4 * k, .02), [1, -.7, 0]);
  },
  /** gantel bilan bukish */
  curl: (rep) => (p, t) => {
    rep(t * 2.8 / (2 * PI)); const k = .5 - .5 * cos(t * 2.8);
    for (const s of [1, -1]) { const sh = p.at(s > 0 ? 'RightArm' : 'LeftArm'); p.reach(s, sh.clone().add(p.world(.06 * s, -.55 + .42 * k, .06 + .3 * sin(k * PI * .75))), [.2, -.3, -1]); }
  },
  /** velotrenajyor */
  cycle: (seat, rep) => (p, t) => {
    rep(t * 6 / (2 * PI));
    p.hipsTo(seat + .1); p.tilt('Hips', .5); p.tilt('Head', -.3);
    for (const s of [1, -1]) { const f = t * 6 + (s > 0 ? 0 : PI); p.leg(s, [.1, -.55 + .3 * sin(f), .85], [.04, -1, -.28 + .3 * cos(f)]); p.reach(s, p.at('Hips', .2 * s, .3, .62)); }
  },
  /** yoga: daraxt holati -> qo'llar yon tomonga -> oldinga egilish */
  yoga: (name) => (p, t) => {
    const n = Math.floor(t / 7) % 3; name(n);
    if (n === 0) { p.leg(1, [.72, -.7, .16], [-.95, -.34, -.04]); for (const s of [1, -1]) p.reach(s, p.at('Head', .04 * s, .5, .02), [1, 0, 0]); }
    else if (n === 1) { p.leg(1, [.42, -1, 0], [.14, -1, 0]); p.leg(-1, [.42, -1, 0], [.14, -1, 0]); for (const s of [1, -1]) p.reach(s, p.at(s > 0 ? 'RightArm' : 'LeftArm', .8 * s, .02 + .02 * sin(t * 2), 0), [0, -1, -.2]); }
    else { p.tilt('Hips', 1.45); p.tilt('Head', .2); p.leg(1, [.08, -1, 0], [.02, -1, 0]); p.leg(-1, [.08, -1, 0], [.02, -1, 0]); for (const s of [1, -1]) { const h = p.at(s > 0 ? 'RightFoot' : 'LeftFoot', .03 * s, .1, .12); p.reach(s, h); } }
  },
  /** stolda klaviaturada yozish (personaj 'sit' klipida o'tiradi) */
  typing: (desk) => (p, t) => {
    p.tilt('Spine', .12); p.tilt('Head', .08 + sin(t * .7) * .03);
    const hips = p.at('Hips');
    for (const s of [1, -1]) { const h = p.at('Hips', .13 * s + sin(t * 3.1 + s) * .03, 0, .42 + sin(t * 4.7 * s) * .015); h.y = desk + .045 + Math.max(0, sin(t * 11 + s * 1.7)) * .014; if (h.y < hips.y + .08) h.y = hips.y + .08; p.reach(s, h, [.5, -1, -.2]); }
  },
};
