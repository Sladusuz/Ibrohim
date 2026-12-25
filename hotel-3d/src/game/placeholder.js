// Vaqtinchalik qahramon (character.js bo'lmasa yoki yuklanmasa): oddiy kapsula, bir xil interfeys bilan.
import * as THREE from 'three';

export async function createCharacter({ role = 'player' } = {}) {
  const color = { player: 0x2f5d9e, receptionist: 0x7a2432, guest: 0x3d6b4f }[role] || 0x666666;
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: .8, emissive: color, emissiveIntensity: .12 }), skin = new THREE.MeshStandardMaterial({ color: 0xc99878, roughness: .7, emissive: 0x2a1a12 });
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); body.add(o); return o; };
  add(new THREE.CapsuleGeometry(.23, .55, 4, 12), cloth, 0, 1.12, 0);
  add(new THREE.SphereGeometry(.14, 16, 12), skin, 0, 1.6, 0);
  add(new THREE.BoxGeometry(.06, .05, .06), skin, 0, 1.59, .14); // burun: qaysi tomonga qaragani ko'rinadi
  const legs = [-.11, .11].map((x) => { const g = new THREE.CapsuleGeometry(.08, .6, 3, 8).translate(0, -.38, 0); return add(g, cloth, x, .76, 0); });
  const handBone = new THREE.Object3D(); handBone.position.set(-.3, .95, .14); body.add(handBone);
  let name = 'idle', t = 0;
  return {
    group, handBone,
    play(n) { name = n; },
    update(dt, speed = 0) {
      t += dt * (2 + speed * 2.4);
      const k = name === 'walk' || name === 'run' ? Math.min(.8, speed * .3) : 0;
      legs[0].rotation.x = Math.sin(t * 1.6) * k; legs[1].rotation.x = -legs[0].rotation.x;
      body.position.y = name === 'sit' ? -.45 : Math.abs(Math.sin(t * 1.6)) * k * .05;
    },
    setLighting(envMap, intensity = 1) { for (const m of [cloth, skin]) { m.envMap = envMap || null; m.envMapIntensity = intensity; m.needsUpdate = true; } },
    dispose() { group.removeFromParent(); body.traverse((o) => o.geometry?.dispose()); cloth.dispose(); skin.dispose(); },
  };
}
