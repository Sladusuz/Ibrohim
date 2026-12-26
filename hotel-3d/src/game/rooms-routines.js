// Kundalik odatlar: hojatxona (mozaika bilan yopiladi), qo'l yuvish eslatmasi, dush bug'i, karavotda uxlash.
// Qoida: yalang'ochlik va noo'rin narsa hech qachon modellanmaydi - qahramon doim kiyimda, pastki qismi yopiladi.
import * as THREE from 'three';

/** karavot (yotoqxona koordinatasi, room.glb dan o'lchangan): boshi -x tomonda, matras usti y=top.
 *  feet - yotgan qahramonning oyog'i (boshi chap yostiqqa tushadi), stand - yonida turiladigan joy */
export const BED = { feet: [.27, -3.35], top: .53, stand: [.82, -3.0] };
const QUILT = { foot: .49, chest: -.84, z: -3.0, half: .76 };

/** tana shaklini takrorlaydigan ko'rpa: chetlari matrasdan biroz osilib turadi */
function quilt() {
  const nx = 48, nz = 48, { foot, chest, z, half } = QUILT, geo = new THREE.PlaneGeometry(1, 1, nx, nz), p = geo.attributes.position;
  const step = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + .5, v = p.getY(i) + .5; // u: oyoqdan ko'krakka, v: chapdan o'ngga
    const x = foot + (chest - foot) * u, dz = (v - .5) * 2 * half, side = Math.abs(dz) / half;
    const b = Math.abs(z + dz - BED.feet[1]) / (.42 + .06 * step(.35, .8, u)); // qo'llar ham ko'rpa ostida qoladi
    const body = Math.exp(-b * b * b * b) * (.245 + .095 * Math.max(0, BED.feet[0] - x) + .015 * step(.3, .9, u)) * step(0, .08, u);
    const toes = Math.exp(-(((x - BED.feet[0] + .0) / .24) ** 2) - b * b) * .2;
    const fold = Math.sin(x * 23 + dz * 9) * Math.sin(dz * 17 - x * 5) * .004;
    p.setXYZ(i, x, BED.top + .022 + body + toes + fold - step(.9, 1, side) * .11, z + dz);
  }
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) { geo.index.array.reverse(); geo.computeVertexNormals(); }
  return geo;
}

function canvasTexture(size, paint) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  paint(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createRoutines({ game, props, audio, origin, envMap, closeDoors, standUp, onWake }) {
  const { player } = game, P = player.position;
  let toilet = 0, bed = null, steam = 0;

  const mosaicTex = canvasTexture(10, (x, n) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const l = 120 + Math.random() * 90; x.fillStyle = `rgb(${l},${l * .94 | 0},${l * .88 | 0})`; x.fillRect(i, j, 1, 1); }
  });
  mosaicTex.magFilter = mosaicTex.minFilter = THREE.NearestFilter; mosaicTex.generateMipmaps = false;
  const mosaic = new THREE.Sprite(new THREE.SpriteMaterial({ map: mosaicTex, depthTest: false, depthWrite: false, toneMapped: false }));
  mosaic.scale.set(.66, .7, 1); mosaic.renderOrder = 20; mosaic.visible = false; props.add(mosaic);

  // bug': o'rtada zich o'zak (tanani to'liq yopadi) + atrofida asta ko'tarilayotgan yumshoq bulutchalar
  const fogTex = canvasTexture(64, (x, n) => {
    const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, 'rgba(230,236,240,1)'); g.addColorStop(.55, 'rgba(230,236,240,.93)'); g.addColorStop(.8, 'rgba(230,236,240,.45)'); g.addColorStop(1, 'rgba(230,236,240,0)');
    x.fillStyle = g; x.fillRect(0, 0, n, n);
  });
  const fog = new THREE.Group(); fog.visible = false; props.add(fog);
  const puff = (order) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fogTex, transparent: true, depthTest: false, depthWrite: false })); s.renderOrder = order; fog.add(s); return s; };
  const core = [-.62, -.2, .22, .62].map((y) => ({ s: puff(20), y }));
  const drift = Array.from({ length: 10 }, (_, i) => ({ s: puff(21), k: i / 10, a: i * 2.4 }));

  const cloth = new THREE.MeshStandardMaterial({ color: 0xded8cc, roughness: .96, side: THREE.DoubleSide, envMap, envMapIntensity: .7 });
  const cover = new THREE.Group(); cover.position.set(0, 0, 0); cover.visible = false; props.add(cover);
  const sheet = new THREE.Mesh(quilt(), cloth); cover.add(sheet);
  // ko'krakdagi qaytarilgan mag'iz
  const hem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => {
    const p = sheet.geometry.attributes.position, row = 49, k = Math.round(i * 2); return new THREE.Vector3().fromBufferAttribute(p, row * k + 48);
  })), 64, .028, 8), cloth);
  cover.add(hem);

  function getUp() {
    const g = player.character?.group;
    if (g) { g.rotation.x = 0; g.rotation.order = 'XYZ'; if (g.userData.shadow) g.userData.shadow.visible = true; }
    if (bed) { P.set(origin.x + BED.stand[0], origin.y, origin.z + BED.stand[1]); player.yaw = 0; game.rig.yaw = Math.PI; game.rig.pitch = .2; game.rig.snap = true; }
    cover.visible = false; bed = null; player.locked = false;
  }

  return {
    get sleeping() { return !!bed; },
    sleep() {
      if (bed) return;
      bed = { t: 0, stage: 0 }; audio.play('rustle');
    },
    /** sit - rooms.js dagi o'tirish holati; showering - qahramon yoqilgan dush ostida */
    update(dt, sit, showering) {
      // hojatxona
      if (sit?.seat.toilet) {
        if (!toilet) closeDoors();
        toilet += dt;
        mosaic.visible = sit.t > .6 && !game.rig.first;
        mosaic.position.set(P.x - origin.x, .42, P.z - origin.z + .12);
        mosaicTex.offset.x = Math.floor(toilet * 4) % 2 * .1;
        if (toilet > 5 && !sit.up) standUp();
      } else if (toilet) {
        toilet = 0; mosaic.visible = false;
        game.state.flags.needWash = true; game.save();
        game.host.toast("Suvni tushiring, keyin qo'lingizni yuving");
      }
      // dush: zich bug' tanani to'liq yopadi
      steam = Math.min(1, Math.max(0, steam + dt * (showering ? 1.4 : -.8)));
      fog.visible = steam > .01;
      if (fog.visible) {
        if (showering) fog.position.set(P.x - origin.x, .95, P.z - origin.z);
        const t = performance.now() / 1000;
        core.forEach(({ s: c, y }, i) => { c.material.opacity = steam; c.position.set(Math.sin(t * .9 + i) * .03, y, 0); c.scale.setScalar(.98 + Math.sin(t * 1.3 + i * 2) * .05); });
        drift.forEach(({ s: d, k, a }) => {
          const u = (k + t * .16) % 1;
          d.position.set(Math.sin(a + t * .5) * (.28 + u * .22), -.8 + u * 2, Math.cos(a + t * .4) * .1);
          d.scale.setScalar(.38 + u * .5); d.material.opacity = steam * .55 * Math.sin(u * Math.PI);
        });
      }
      // uyqu: qorayadi -> ko'rpa ostida yotibdi -> ko'z yumadi -> tong, karavot yonida turibdi
      if (!bed) return;
      bed.t += dt; player.speed = 0; player.velocity.set(0, 0, 0);
      if (bed.stage === 0) { bed.stage = 1; player.locked = true; player.character?.emotes?.cancel(); game.ui.fade(true); }
      if (bed.stage === 1 && bed.t > .45) { bed.stage = 2; cover.visible = true; game.rig.snap = true; game.ui.fade(false); }
      if (bed.stage === 3 && bed.t > 7) { bed.stage = 4; getUp(); onWake?.(); game.ui.fade(false); game.sound.play('ding'); game.host.toast('Xayrli tong! Yaxshi dam oldingiz'); return; }
      if (bed.stage === 2 && bed.t > 4) { bed.stage = 3; game.ui.fade(true); }
      if (bed.stage < 2) return;
      player.yaw = Math.PI / 2; game.rig.yaw = -Math.PI / 2 + .55; game.rig.pitch = .78;
      P.set(origin.x + BED.feet[0], origin.y + BED.top + .035, origin.z + BED.feet[1]);
      const g = player.character?.group;
      if (g?.userData.shadow) g.userData.shadow.visible = false; // soya disk tana bilan ag'darilib qolmasin
      // bosh yostiqda bo'lishi uchun tana bosh tomonga biroz ko'tarilgan
      if (g) { g.position.copy(P); g.rotation.order = 'YXZ'; g.rotation.set(-Math.PI / 2 + .11, player.yaw, 0); }
    },
    dispose() {
      if (bed) { game.ui.fade(false); getUp(); }
      player.locked = false; mosaic.removeFromParent(); fog.removeFromParent(); cover.removeFromParent();
      sheet.geometry.dispose(); hem.geometry.dispose(); cloth.dispose();
      for (const s of [mosaic, ...fog.children]) s.material.dispose();
      mosaicTex.dispose(); fogTex.dispose();
    },
  };
}
