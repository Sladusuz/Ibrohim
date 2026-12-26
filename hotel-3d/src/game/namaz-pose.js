// Namoz va tahorat holatlari: skelet suyaklari ikki holat orasida yumshoq aralashtiriladi.
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), tmp = V();
const q = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion(), goal = new THREE.Quaternion();
const NAMES = ['Hips', 'Spine', 'Head', 'HeadTop_End', 'RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'];

export function createPoser(character) {
  const g = character.group, B = Object.fromEntries(NAMES.map((n) => [n, g.getObjectByName(n)]));
  const used = Object.values(B).filter(Boolean), base = used.map(() => new THREE.Quaternion()), qa = used.map(() => new THREE.Quaternion());
  const inner = character.update, up = V().set(0, 1, 0), right = V(), fwd = V();
  let from = 'stand', to = 'stand', k = 1, dur = .8, dirty = false, on = false;
  const world = (x, y, z, out = V()) => out.copy(right).multiplyScalar(x).addScaledVector(up, y).addScaledVector(fwd, z);
  const at = (bone, x = 0, y = 0, z = 0) => { const p = B[bone].getWorldPosition(V()); return p.add(world(x, y, z)); };
  function apply(bone) { bone.getWorldQuaternion(wq); bone.parent.getWorldQuaternion(pq); goal.copy(pq).invert().multiply(q).multiply(wq); bone.quaternion.copy(goal); bone.updateWorldMatrix(false, true); }
  const tilt = (name, angle, axis = right) => { if (!B[name]) return; q.setFromAxisAngle(axis, axis === right ? -angle : angle); apply(B[name]); };
  const aim = (name, child, x, y, z) => { const p = B[name], ch = B[child]; if (!p || !ch) return; p.getWorldPosition(a); ch.getWorldPosition(b); q.setFromUnitVectors(b.sub(a).normalize(), world(x, y, z, tmp).normalize()); apply(p); };
  const legs = (thigh, shin) => { for (const [s, m] of [['Right', 1], ['Left', -1]]) { aim(`${s}UpLeg`, `${s}Leg`, thigh[0] * m, thigh[1], thigh[2]); aim(`${s}Leg`, `${s}Foot`, shin[0] * m, shin[1], shin[2]); } };
  /** kaftni nuqtaga yetkazadi (ikki bo'g'inli IK) */
  function reach(side, target) {
    const arm = B[`${side}Arm`], fore = B[`${side}ForeArm`], end = B[`${side}Hand`]; if (!arm || !fore || !end) return;
    arm.getWorldPosition(a); fore.getWorldPosition(b); end.getWorldPosition(c);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), dir = target.clone().sub(a), d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .005); dir.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const pole = world(side === 'Right' ? 1 : -1, -.6, -.1); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = a.clone().addScaledVector(dir, x).addScaledVector(pole, h), wrist = a.clone().addScaledVector(dir, d);
    q.setFromUnitVectors(b.clone().sub(a).normalize(), elbow.sub(a).normalize()); apply(arm);
    fore.getWorldPosition(b); end.getWorldPosition(c);
    q.setFromUnitVectors(c.sub(b).normalize(), wrist.sub(b).normalize()); apply(fore);
  }
  const both = (fn) => { for (const [s, m] of [['Right', 1], ['Left', -1]]) reach(s, fn(m, s)); };
  const drop = (y) => { g.position.y += y; g.updateMatrixWorld(true); };

  /** tizzani polga tushiradi */
  const kneel = (floor) => drop(floor + .075 - Math.min(at('RightLeg').y, at('LeftLeg').y));
  const sit = (floor) => {
    tilt('Hips', .06); legs([.13, -.16, 1], [.02, -.03, -1]); kneel(floor);
    both((m, s) => at(`${s}Leg`, 0, .1, -.17));
  };
  const POSE = {
    stand() {},
    takbir() { both((m) => at('Head', .19 * m, .03, .05)); },
    qiyam() { reach('Right', at('Hips', -.06, .1, .14)); reach('Left', at('Hips', .06, .08, .12)); },
    ruku() { tilt('Hips', 1.3); legs([.06, -1, 0], [0, -1, 0]); tilt('Head', -.35); both((m, s) => at(`${s}Leg`, 0, .04, .07)); },
    sujud(floor) {
      tilt('Hips', 1.7); legs([.1, -1, .28], [.02, -.02, -1]); kneel(floor); tilt('Head', -.45);
      const from = at('Spine'), len = from.distanceTo(at('Head'));
      const sin = THREE.MathUtils.clamp((from.y - floor - .13) / len, -.2, .85);
      aim('Spine', 'Head', 0, -sin, Math.sqrt(1 - sin * sin));
      both((m) => { const p = at('Head', .2 * m, 0, -.04); p.y = floor + .05; return p; });
    },
    sit,
    salamR(floor) { sit(floor); tilt('Head', -1.15, up); },
    salamL(floor) { sit(floor); tilt('Head', 1.15, up); },
    dua(floor) { sit(floor); both((m) => at('Head', .11 * m, -.3, .27)); },
    wash() { tilt('Hips', .45); tilt('Head', .15); both((m) => at('Hips', .05 * m, .16, .42)); },
    face() { tilt('Hips', .25); both((m) => at('Head', .06 * m, .03, .15)); },
    arm() { tilt('Hips', .35); reach('Left', at('Hips', -.05, .2, .38)); reach('Right', at('LeftForeArm', .02, .04, .02)); },
    masah() { both((m) => at('Head', .09 * m, .22, 0)); },
    feet() { tilt('Hips', 1.25); legs([.12, -1, .45], [0, -1, -.35]); drop(-.1); tilt('Spine', .35); both((m, s) => at(`${s}Foot`, 0, .08, .06)); },
  };

  function evaluate(name) { g.updateMatrixWorld(true); POSE[name](g.position.y); }
  function restore() { if (dirty) used.forEach((x, i) => x.quaternion.copy(base[i])); if (g.userData.shadow) g.userData.shadow.position.y = .006; dirty = false; }
  character.update = (dt, speed) => {
    restore(); inner(dt, speed);
    if (!on) return;
    used.forEach((x, i) => base[i].copy(x.quaternion)); dirty = true;
    const yaw = g.rotation.y; fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    k = Math.min(1, k + dt / dur); const s = k * k * (3 - 2 * k), y0 = g.position.y;
    evaluate(from); const ya = g.position.y; used.forEach((x, i) => qa[i].copy(x.quaternion));
    used.forEach((x, i) => x.quaternion.copy(base[i])); g.position.y = y0;
    evaluate(to); const yb = g.position.y;
    used.forEach((x, i) => x.quaternion.slerpQuaternions(qa[i], x.quaternion.clone(), s));
    g.position.y = ya + (yb - ya) * s; g.updateMatrixWorld(true);
    if (g.userData.shadow) g.userData.shadow.position.y = .006 + y0 - g.position.y;
  };
  return {
    set(name, time = .9) { if (name === to) return; from = k > .5 ? to : from; to = name; k = 0; dur = time; on = true; },
    stop() { on = false; from = to = 'stand'; k = 1; restore(); },
    dispose() { this.stop(); character.update = inner; },
  };
}
