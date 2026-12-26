// Avariya effektlari: uchqun, shisha/plastik parchalari va shikastlangan motor tutuni.
import * as THREE from 'three';

const N = 70;

function puff() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 3, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createCarFx(scene) {
  const make = (size, additive) => {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3).fill(-99), col = new Float32Array(N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const points = new THREE.Points(geo, mat); points.frustumCulled = false; scene.add(points);
    return { geo, mat, points, pos, col, p: [], next: 0 };
  };
  const sparks = make(.07, true), bits = make(.09, false);
  const tex = puff();
  const smoke = Array.from({ length: 10 }, (_, i) => { const m = new THREE.SpriteMaterial({ map: tex, color: 0x6c6c70, transparent: true, opacity: 0, depthWrite: false }); const s = new THREE.Sprite(m); s.visible = false; scene.add(s); return { s, t: i / 10 }; });

  function emit(set, n, x, y, z, nx, nz, speed, color, life) {
    for (let k = 0; k < n; k++) {
      const i = set.next++ % N, v = 1 + Math.random() * speed * .45;
      set.p[i] = { x, y: y + Math.random() * .3, z, vx: nx * v * (.4 + Math.random()) + (Math.random() - .5) * 3, vy: 1 + Math.random() * 3, vz: nz * v * (.4 + Math.random()) + (Math.random() - .5) * 3, t: life * (.5 + Math.random() * .5), floor: y - .68 };
      set.col.set(color, i * 3);
    }
    set.geo.attributes.color.needsUpdate = true;
  }
  function fly(set, dt) {
    let any = false;
    for (let i = 0; i < N; i++) {
      const q = set.p[i]; if (!q) continue;
      q.t -= dt; q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < q.floor) { q.y = q.floor; q.vy *= -.3; q.vx *= .6; q.vz *= .6; }
      if (q.t <= 0) { set.p[i] = null; set.pos[i * 3 + 1] = -99; } else set.pos.set([q.x, q.y, q.z], i * 3);
      any = true;
    }
    if (any) set.geo.attributes.position.needsUpdate = true;
    set.points.visible = any;
  }

  return {
    /** (x, y, z) - zarba nuqtasi, (nx, nz) - to'siqdan mashinaga yo'nalish */
    crash(x, y, z, nx, nz, speed) {
      emit(sparks, Math.min(30, 6 + speed * 2), x, y, z, -nx, -nz, speed, [1, .66, .25], .55);
      if (speed > 4) emit(bits, Math.min(40, speed * 3), x, y, z, -nx, -nz, speed * .6, [.72, .8, .86], 2.6);
    },
    /** kapotdan tutun: k 0..1 */
    update(dt, k, x, y, z) {
      fly(sparks, dt); fly(bits, dt);
      for (const q of smoke) {
        q.t += dt * .55;
        if (q.t >= 1) { q.t -= 1; q.from = k > 0 ? { x, y, z } : null; }
        const s = q.s; s.visible = !!q.from;
        if (!q.from) continue;
        s.position.set(q.from.x + Math.sin(q.t * 7) * .12, q.from.y + q.t * 1.7, q.from.z + Math.cos(q.t * 5) * .1);
        s.scale.setScalar(.25 + q.t * 1.1); s.material.opacity = Math.sin(q.t * Math.PI) * .5 * Math.min(1, k + .3);
      }
    },
    dispose() {
      for (const set of [sparks, bits]) { set.points.removeFromParent(); set.geo.dispose(); set.mat.dispose(); }
      for (const { s } of smoke) { s.removeFromParent(); s.material.dispose(); }
      tex.dispose();
    },
  };
}
