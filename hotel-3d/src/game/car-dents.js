// Mashina kuzovini pachoqlash: zarba joyidagi vertexlar ichkariga eziladi, repair() asliga qaytaradi.
// Koordinatalar mashinaniki: yuzi +z, g'ildiraklar y = 0 da.
import * as THREE from 'three';

const hash = (x, y, z, k) => { const s = Math.sin(Math.round(x * 40) * 12.9898 + Math.round(y * 40) * 78.233 + Math.round(z * 40) * 37.719 + k) * 43758.5453; return s - Math.floor(s); };

function normalsOf(geo, pos) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(geo.index); g.computeVertexNormals();
  return g.attributes.normal.array;
}

/** parts: [{ mesh, x, z }] - (x, z) = mesh koordinatasining mashina ichidagi siljishi */
export function createDents(parts) {
  let damage = 0;
  const saved = new Map(); // geometriya -> asl nusxa (faqat ezilganlari)
  const keep = (geo) => {
    let s = saved.get(geo);
    if (!s) {
      const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color;
      s = { pos: P.array.slice(), normal: N?.array.slice(), color: C?.array.slice(), base: N ? normalsOf(geo, P.array.slice()).slice() : null };
      saved.set(geo, s);
    }
    return s;
  };

  return {
    get damage() { return damage; },
    /** (x, z) - tegish nuqtasi, (nx, nz) - ichkariga yo'nalish, speed - zarba tezligi m/s */
    hit(x, z, nx, nz, speed) {
      const depth = THREE.MathUtils.clamp((speed - 1.6) * .032, 0, .3);
      if (!depth) return 0;
      const R = .5 + depth * 1.9, len = Math.hypot(nx, nz) || 1; nx /= len; nz /= len;
      for (const { mesh, x: ox = 0, z: oz = 0 } of parts) {
        const geo = mesh.geometry, P = geo.attributes.position, W = geo.attributes.aWheel;
        const near = [];
        for (let i = 0; i < P.count; i++) {
          if (W && W.getZ(i) > .5 && W.getZ(i) < 1.5) continue; // g'ildirak ezilmaydi
          const vx = P.getX(i) + ox, vy = P.getY(i), vz = P.getZ(i) + oz;
          if (vy < .24) continue;
          const d = Math.hypot(vx - x, vz - z, (vy - .72) * .55);
          if (d < R) near.push([i, 1 - d / R]);
        }
        if (!near.length) continue;
        const s = keep(geo), pos = P.array, col = geo.attributes.color;
        for (const [i, f0] of near) {
          const j = i * 3, ax = s.pos[j] + ox, ay = s.pos[j + 1], az = s.pos[j + 2] + oz;
          const f = f0 * f0 * (3 - 2 * f0), amt = depth * f * (.55 + .9 * hash(ax, ay, az, 1));
          let mx = pos[j] - s.pos[j] + nx * amt, my = pos[j + 1] - s.pos[j + 1] + (hash(ax, ay, az, 2) - .5) * depth * .5 * f, mz = pos[j + 2] - s.pos[j + 2] + nz * amt;
          const m = Math.hypot(mx, my, mz); if (m > .34) { const k = .34 / m; mx *= k; my *= k; mz *= k; }
          pos[j] = s.pos[j] + mx; pos[j + 1] = s.pos[j + 1] + my; pos[j + 2] = s.pos[j + 2] + mz;
          if (col) { const dark = 1 - .55 * f * hash(ax, ay, az, 3) * Math.min(1, depth * 6); for (let c = 0; c < col.itemSize && c < 3; c++) col.array[i * col.itemSize + c] *= dark; col.needsUpdate = true; } // tirnalgan joy
        }
        P.needsUpdate = true;
        if (s.base) {
          // asl soyalash saqlanadi, faqat ezilishdan kelgan farq qo'shiladi
          const now = normalsOf(geo, pos), N = geo.attributes.normal, v = new THREE.Vector3();
          for (const [i] of near) { const j = i * 3; v.set(s.normal[j] + (now[j] - s.base[j]) * 1.3, s.normal[j + 1] + (now[j + 1] - s.base[j + 1]) * 1.3, s.normal[j + 2] + (now[j + 2] - s.base[j + 2]) * 1.3).normalize(); N.setXYZ(i, v.x, v.y, v.z); }
          N.needsUpdate = true;
        }
      }
      damage = Math.min(2, damage + depth);
      return depth;
    },
    repair() {
      for (const [geo, s] of saved) for (const [name, key] of [['position', 'pos'], ['normal', 'normal'], ['color', 'color']]) if (s[key]) { geo.attributes[name].array.set(s[key]); geo.attributes[name].needsUpdate = true; }
      saved.clear(); damage = 0;
    },
  };
}
