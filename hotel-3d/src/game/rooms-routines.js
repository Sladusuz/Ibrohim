// Kundalik odatlar: hojatxona (mozaika bilan yopiladi), qo'l yuvish eslatmasi, dush bug'i, karavotda uxlash.
// Qoida: yalang'ochlik va noo'rin narsa hech qachon modellanmaydi - qahramon doim kiyimda, pastki qismi yopiladi.
import * as THREE from 'three';

/** karavot (yotoqxona koordinatasi): feet - oyoq turadigan uchi (boshi -x tomonda), stand - yonida turiladigan joy */
export const BED = { feet: [.05, -3.0], top: .53, stand: [.82, -3.0] };

function canvasTexture(size, paint) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  paint(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createRoutines({ game, props, audio, origin, closeDoors, standUp }) {
  const { player } = game, P = player.position;
  let toilet = 0, bed = null, steam = 0;

  const mosaicTex = canvasTexture(10, (x, n) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const l = 120 + Math.random() * 90; x.fillStyle = `rgb(${l},${l * .94 | 0},${l * .88 | 0})`; x.fillRect(i, j, 1, 1); }
  });
  mosaicTex.magFilter = mosaicTex.minFilter = THREE.NearestFilter; mosaicTex.generateMipmaps = false;
  const mosaic = new THREE.Sprite(new THREE.SpriteMaterial({ map: mosaicTex, depthTest: false, depthWrite: false, toneMapped: false }));
  mosaic.scale.set(.66, .7, 1); mosaic.renderOrder = 20; mosaic.visible = false; props.add(mosaic);

  const fogTex = canvasTexture(64, (x, n) => {
    const g = x.createRadialGradient(n / 2, n / 2, n * .2, n / 2, n / 2, n / 2);
    g.addColorStop(0, 'rgba(226,232,236,1)'); g.addColorStop(.7, 'rgba(226,232,236,.96)'); g.addColorStop(1, 'rgba(226,232,236,0)');
    x.fillStyle = g; x.fillRect(0, 0, n, n);
  });
  const fog = new THREE.Sprite(new THREE.SpriteMaterial({ map: fogTex, transparent: true, depthTest: false, depthWrite: false }));
  fog.renderOrder = 20; fog.visible = false; props.add(fog);

  function getUp() {
    const g = player.character?.group;
    if (g) { g.rotation.x = 0; g.rotation.order = 'XYZ'; }
    if (bed) P.set(origin.x + BED.stand[0], origin.y, origin.z + BED.stand[1]);
    bed = null;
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
        fog.material.opacity = steam;
        if (showering) fog.position.set(P.x - origin.x, .95, P.z - origin.z);
        const s = 1 + Math.sin(performance.now() / 600) * .03;
        fog.scale.set(1.25 * s, 2.3 * s, 1);
      }
      // uyqu: yotadi -> qorong'i -> uyg'onadi
      if (!bed) return;
      bed.t += dt; game.rig.pitch = .85; game.rig.yaw = -Math.PI / 2; player.yaw = Math.PI / 2; player.speed = 0; player.velocity.set(0, 0, 0);
      P.set(origin.x + BED.feet[0], origin.y + BED.top + .12, origin.z + BED.feet[1]);
      const g = player.character?.group;
      if (g) { g.position.copy(P); g.rotation.order = 'YXZ'; g.rotation.set(-Math.PI / 2, player.yaw, 0); }
      if (bed.stage === 0 && bed.t > 1.6) { bed.stage = 1; game.ui.fade(true); }
      else if (bed.stage === 1 && bed.t > 3.6) { bed.stage = 2; game.ui.fade(false); game.sound.play('ding'); game.host.toast('Xayrli tong! Yaxshi dam oldingiz'); }
      else if (bed.stage === 2 && bed.t > 5) getUp();
    },
    dispose() {
      if (bed) { game.ui.fade(false); getUp(); }
      mosaic.removeFromParent(); fog.removeFromParent();
      for (const s of [mosaic, fog]) { s.material.map.dispose(); s.material.dispose(); }
    },
  };
}
