// Qahramonning qo'li: buyum ushlab turish, qo'l cho'zish (tugma, jo'mrak, olish), og'ziga olib borish.
// Animatsiya klipidan keyin suyaklar ikki bo'g'inli IK bilan buriladi; har kadr oldin asl holat tiklanadi.
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const S = V(), E = V(), H = V(), T = V(), aim = V(), dir = V(), pole = V(), a1 = V(), a2 = V(), fwd = V(), right = V(), up = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), wq = new THREE.Quaternion(), goal = new THREE.Quaternion(), yawQ = new THREE.Quaternion(), tiltQ = new THREE.Quaternion();
const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

export function createBody(game) {
  const c = game.player.character;
  if (!c) return null;
  const bone = (n) => c.group.getObjectByName(n);
  const arm = bone('RightArm'), fore = bone('RightForeArm'), hand = bone('RightHand'), spine = bone('Spine'), head = bone('Head');
  const bones = [arm, fore, spine].filter(Boolean), saved = bones.map((b) => b.quaternion.clone());
  const original = c.update;
  let dirty = false, gesture = null, carry = 0;

  function turn(b, from, to, w) { // b suyagini dunyo fazosida from -> to yo'nalishiga buradi
    q.setFromUnitVectors(from.normalize(), to.normalize());
    b.getWorldQuaternion(wq); b.parent.getWorldQuaternion(pq);
    goal.copy(pq).invert().multiply(q).multiply(wq);
    b.quaternion.slerp(goal, w); b.updateWorldMatrix(false, true);
  }
  function reachTo(point, w) {
    if (!arm || !fore || !hand || w <= 0) return;
    const target = aim.copy(point);
    arm.getWorldPosition(S); fore.getWorldPosition(E); hand.getWorldPosition(H);
    const a = S.distanceTo(E), b = E.distanceTo(H);
    dir.subVectors(target, S);
    const d = THREE.MathUtils.clamp(dir.length(), Math.abs(a - b) + .02, a + b - .005);
    dir.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    pole.set(0, -1, 0).addScaledVector(right, .55).addScaledVector(fwd, -.35);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    a1.copy(S).addScaledVector(dir, x).addScaledVector(pole, h); // tirsak
    turn(arm, a2.subVectors(E, S), dir.subVectors(a1, S), w);
    fore.getWorldPosition(E); hand.getWorldPosition(H);
    T.copy(S).addScaledVector(dir.subVectors(target, S).normalize(), d);
    turn(fore, a2.subVectors(H, E), dir.subVectors(T, E), w);
  }

  function pose(dt) {
    const g = c.group, yaw = g.rotation.y;
    g.updateMatrixWorld(true);
    fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    const obj = c.handBone.children[0], type = obj?.userData.type;
    carry += ((obj ? 1 : 0) - carry) * Math.min(1, dt * 9);
    let tilt = 0;
    if (carry > .01 && arm) { // qo'ldagi narsa oldinda ushlab turiladi
      arm.getWorldPosition(S);
      const flat = type === 'plate' || type === 'towel' || type === 'book';
      a2.copy(S).addScaledVector(fwd, flat ? .34 : .28).addScaledVector(right, .02).y -= .27;
      reachTo(a2, carry * .92);
    }
    if (gesture) {
      gesture.t += dt;
      const k = gesture.t / gesture.dur;
      const w = smooth(k / .38) * smooth((1 - k) / .32);
      if (gesture.mouth && head) {
        head.getWorldPosition(E); E.addScaledVector(fwd, .13).addScaledVector(right, .035).y -= .095;
        reachTo(E, w); tilt = w * (gesture.tilt || 0);
      } else if (gesture.target) {
        const low = THREE.MathUtils.clamp((g.position.y + .85 - gesture.target.y) / .8, 0, 1);
        if (low > 0 && spine) { // past narsaga engashadi
          q.setFromAxisAngle(right, -low * .8 * w);
          spine.getWorldQuaternion(wq); spine.parent.getWorldQuaternion(pq);
          spine.quaternion.copy(pq.invert()).multiply(q).multiply(wq); spine.updateWorldMatrix(false, true);
        }
        reachTo(gesture.target, w);
      }
      if (gesture.at && k >= gesture.when) { const f = gesture.at; gesture.at = null; f(); }
      if (gesture && k >= 1) gesture = null;
    }
    if (obj) { // buyum tik turadi (ichayotganda og'ziga qarab engashadi)
      c.handBone.updateWorldMatrix(true, false);
      c.handBone.getWorldQuaternion(wq);
      yawQ.setFromAxisAngle(up, yaw); tiltQ.setFromAxisAngle(a1.set(1, 0, 0), -tilt);
      obj.quaternion.copy(wq).invert().multiply(yawQ).multiply(tiltQ);
      // buyum kaftning oldida va biroz ustida: qo'l ichiga yashirinib qolmaydi
      c.handBone.getWorldPosition(H).addScaledVector(fwd, .045).y += .03;
      obj.position.copy(c.handBone.worldToLocal(H));
    }
  }

  c.update = (dt, speed) => {
    if (dirty) bones.forEach((b, i) => b.quaternion.copy(saved[i]));
    original(dt, speed);
    bones.forEach((b, i) => saved[i].copy(b.quaternion)); dirty = true;
    pose(dt);
  };
  return {
    /** target - dunyo nuqtasi (yoki mouth:true); at() - qo'l yetganda chaqiriladi */
    act({ target, mouth, tilt, dur = .75, at, when = .42 }) { gesture?.at?.(); gesture = { t: 0, target: target?.clone(), mouth, tilt, dur, at, when }; },
    get busy() { return !!gesture; },
    dispose() {
      gesture = null; // tugallanmagan harakat bekor qilinadi
      if (dirty) bones.forEach((b, i) => b.quaternion.copy(saved[i]));
      c.update = original;
      const obj = c.handBone.children[0]; obj?.quaternion.identity();
    },
  };
}
