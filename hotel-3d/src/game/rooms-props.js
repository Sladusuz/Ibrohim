// Xonaga o'yin davomida qo'shiladigan narsalar: eshiklar, devor tugmalari, unitaz, jo'mrak suvi.
// Geometriya xona koordinatasida; chiqishda hammasi olib tashlanadi (xona modeli o'z holiga qaytadi).
import * as THREE from 'three';
import { add, std, slab, canvasTexture } from './rooms-items.js';

export const lit = (mat, env) => { mat.envMap = env; return mat; };

// ---------------------------------------------------------------- eshik tabaqasini modeldan ajratish
/** d = {pos, normal, width, height}. Tabaqa uchburchaklari asl meshdan olib, ilgak (pivot) ostiga ko'chiriladi. */
export function cutLeaf(model, roomGroup, d) {
  const n = new THREE.Vector3(...d.normal), s = new THREE.Vector3(n.z, 0, -n.x), p0 = new THREE.Vector3(...d.pos);
  const picks = [], v = new THREE.Vector3(), r = new THREE.Vector3();
  let handle = 0, handles = 0;
  model.updateWorldMatrix(true, true);
  const inv = roomGroup.matrixWorld.clone().invert();
  model.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return;
    let top = o; while (top.parent && top.parent !== model) top = top.parent;
    if (/^curtain|^shell|^emit|^vertex/.test(top.name)) return;
    const pos = o.geometry.attributes.position, ix = o.geometry.index;
    if (!ix) return;
    const m = inv.clone().multiply(o.matrixWorld), keep = [], cut = [];
    for (let i = 0; i < ix.count; i += 3) {
      let inside = true, side = 0, depth = -1;
      for (let k = 0; k < 3 && inside; k++) {
        v.fromBufferAttribute(pos, ix.getX(i + k)).applyMatrix4(m);
        r.subVectors(v, p0);
        const a = r.dot(s), c = r.dot(n);
        inside = Math.abs(a) <= d.width / 2 + .004 && r.y >= -.006 && r.y <= d.height + .02 && c >= -.001 && c <= .09;
        side += a / 3; depth = Math.max(depth, c);
      }
      (inside ? cut : keep).push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
      if (inside && depth > .035) { handle += side; handles++; }
    }
    if (cut.length) picks.push({ o, m, keep, cut });
  });
  if (!picks.length) return null;
  const hinge = handles && handle > 0 ? -1 : 1;
  const pivot = new THREE.Group();
  pivot.position.copy(p0).addScaledVector(s, hinge * d.width / 2).addScaledVector(n, .012);
  for (const { o, m, keep, cut } of picks) {
    const part = new THREE.BufferGeometry(), rest = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(o.geometry.attributes)) { part.setAttribute(name, attr); rest.setAttribute(name, attr); }
    part.setIndex(cut); rest.setIndex(keep);
    part.boundingSphere = o.geometry.boundingSphere; part.boundingBox = o.geometry.boundingBox;
    rest.boundingSphere = o.geometry.boundingSphere; rest.boundingBox = o.geometry.boundingBox;
    o.geometry = rest; // atributlar umumiy: eski geometriya dispose qilinmaydi
    const leaf = new THREE.Mesh(part, o.material);
    leaf.matrixAutoUpdate = false;
    leaf.matrix.makeTranslation(-pivot.position.x, -pivot.position.y, -pivot.position.z).multiply(m);
    leaf.frustumCulled = false;
    pivot.add(leaf);
  }
  roomGroup.add(pivot);
  return { pivot, hinge };
}

/** eshik ortidagi ko'rinish: xira yoritilgan yo'lak */
function beyondTexture(corridor) {
  return canvasTexture(corridor ? 'beyond-hall' : 'beyond', 128, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a1210'); g.addColorStop(.5, '#4a3426'); g.addColorStop(1, '#1c120d'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#6b4c34'; x.fillRect(w * .26, h * .26, w * .48, h * .5);
    x.fillStyle = corridor ? '#5c1a22' : '#8a6a48'; x.beginPath(); x.moveTo(0, h); x.lineTo(w * .26, h * .76); x.lineTo(w * .74, h * .76); x.lineTo(w, h); x.fill();
    const lamp = x.createRadialGradient(w / 2, h * .3, 2, w / 2, h * .34, 60); lamp.addColorStop(0, 'rgba(255,220,160,.9)'); lamp.addColorStop(1, 'rgba(255,200,130,0)'); x.fillStyle = lamp; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 2; for (const [a, b, c, d] of [[0, 0, .26, .26], [1, 0, .74, .26], [0, 1, .26, .76], [1, 1, .74, .76]]) { x.beginPath(); x.moveTo(a * w, b * h); x.lineTo(c * w, d * h); x.stroke(); }
  });
}
export function beyondPlane(d, corridor) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(d.width - .02, d.height - .01), new THREE.MeshBasicMaterial({ map: beyondTexture(corridor) }));
  const n = d.normal;
  m.position.set(d.pos[0] + n[0] * .002, d.height / 2, d.pos[2] + n[2] * .002); m.rotation.y = Math.atan2(n[0], n[2]); m.visible = false;
  return m;
}

/** kirish eshigi: chorcho'p, tabaqa, tutqich, raqam */
export function entranceDoor(e, env, number) {
  const n = new THREE.Vector3(e.n[0], 0, e.n[1]), s = new THREE.Vector3(n.z, 0, -n.x), w = e.width, h = e.height;
  const root = new THREE.Group(); root.position.set(...e.pos); root.rotation.y = Math.atan2(n.x, n.z); // lokal +z - xonaga, +x = s
  const frame = lit(std(0x2e1c12, .45), env), wood = lit(std(0x5a3520, .38), env), brass = lit(std(0xd0a95c, .25, .9), env);
  for (const x of [-w / 2 - .035, w / 2 + .035]) add(root, new THREE.BoxGeometry(.07, h + .07, .05), frame, x, (h + .07) / 2, .02);
  add(root, new THREE.BoxGeometry(w + .14, .07, .05), frame, 0, h + .035, .02);
  const pivot = new THREE.Group(); pivot.position.set(e.hinge * w / 2, 0, .025); root.add(pivot);
  const cx = -e.hinge * w / 2;
  add(pivot, new THREE.BoxGeometry(w - .008, h - .006, .036), wood, cx, h / 2, 0);
  for (const [y, ph] of [[.55, .7], [1.5, .8]]) add(pivot, new THREE.BoxGeometry(w - .24, ph, .008), lit(std(0x4a2a19, .42), env), cx, y, .021);
  add(pivot, new THREE.CylinderGeometry(.026, .026, .012, 16).rotateX(Math.PI / 2), brass, -e.hinge * (w - .09), 1.0, .026);
  add(pivot, new THREE.BoxGeometry(.13, .018, .018), brass, -e.hinge * (w - .14), 1.0, .055);
  const plate = canvasTexture(`plate-${number}`, 192, 80, (x, cw, ch) => { x.fillStyle = '#1a1410'; x.fillRect(0, 0, cw, ch); x.fillStyle = '#ffd9a0'; x.font = '52px Marcellus, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(number), cw / 2, ch / 2 + 3); });
  add(pivot, new THREE.PlaneGeometry(.17, .07), new THREE.MeshBasicMaterial({ map: plate }), cx, 1.68, .027);
  return { root, pivot, hinge: e.hinge };
}

/** surma eshik tabaqasi */
export function slidingDoor(d, env) {
  const n = d.normal, root = new THREE.Group();
  root.position.set(d.pos[0], 0, d.pos[2]); root.rotation.y = Math.atan2(n[0], n[2]);
  const leaf = new THREE.Group(); root.add(leaf); leaf.position.z = .072;
  const w = d.width + .05, h = d.height;
  add(leaf, new THREE.BoxGeometry(w, h, .032), lit(std(0x3a271c, .4), env), 0, h / 2, 0);
  add(leaf, new THREE.BoxGeometry(w * .5, h * .8, .006), lit(std(0x9fb0b8, .2, .1), env), 0, h / 2, .018);
  add(leaf, new THREE.BoxGeometry(.018, .18, .024), lit(std(0xc8ccd2, .25, .9), env), -w / 2 + .06, 1.0, .03);
  return { root, leaf, slide: d.width + .03 };
}

// ---------------------------------------------------------------- devor tugmasi
const ICON = {
  lamp: (x) => { x.beginPath(); x.arc(64, 52, 24, 0, Math.PI * 2); x.stroke(); x.strokeRect(52, 78, 24, 20); x.beginPath(); x.moveTo(54, 108); x.lineTo(74, 108); x.stroke(); },
  curtain: (x) => { x.beginPath(); x.moveTo(20, 24); x.lineTo(108, 24); for (const [a, c] of [[28, 44], [100, 84]]) { x.moveTo(a, 24); x.quadraticCurveTo(c, 60, a, 104); } x.moveTo(54, 66); x.lineTo(74, 66); x.stroke(); },
  tv: (x) => { x.strokeRect(20, 32, 88, 58); x.beginPath(); x.moveTo(44, 104); x.lineTo(84, 104); x.stroke(); x.font = 'bold 28px sans-serif'; x.textAlign = 'center'; x.fillStyle = '#222'; x.fillText('TV', 64, 72); },
};
export function wallSwitch(sw, env) {
  const root = new THREE.Group(), [nx, nz] = sw.n;
  root.position.set(...sw.pos); root.rotation.y = Math.atan2(nx, nz);
  add(root, slab(.092, .012, .092, .012).rotateX(Math.PI / 2), lit(std(0xeceae4, .35), env));
  const face = canvasTexture(`sw-${sw.type}`, 128, 128, (x) => { x.fillStyle = '#f7f6f2'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#2b2b2b'; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round'; ICON[sw.type](x); });
  const key = new THREE.Group(); key.position.z = .017; root.add(key);
  add(key, new THREE.BoxGeometry(.06, .06, .01), lit(std(0xf7f6f2, .3), env));
  add(key, new THREE.PlaneGeometry(.056, .056), lit(std(0xffffff, .3, 0, { map: face }), env), 0, 0, .0056);
  const led = add(root, new THREE.CircleGeometry(.0042, 10), new THREE.MeshBasicMaterial({ color: 0x555555 }), 0, -.0378, .0128);
  let t = 1, on = false;
  return {
    root, sw,
    press() { t = 0; },
    update(dt, state) {
      on = state; t = Math.min(1, t + dt / .28);
      key.position.z = .017 - Math.sin(t * Math.PI) * .007;
      key.rotation.x = on ? -.09 : .09;
      led.material.color.setHex(on ? 0x46e07a : 0x6a6a6a);
    },
  };
}

// ---------------------------------------------------------------- unitaz
export function toilet(at, env) {
  const root = new THREE.Group(); root.position.set(at.x, 0, at.z);
  const white = lit(std(0xf6f5f2, .1), env), chrome = lit(std(0xd8dde2, .15, 1), env);
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 28);
  add(root, lathe([[0, 0], [.13, 0], [.12, .08], [.105, .18], [.15, .28]]), white, 0, 0, .36).scale.z = 1.25;
  const bowl = add(root, lathe([[.15, .27], [.185, .34], [.195, .395], [.155, .4], [.13, .32], [.06, .25], [0, .24]]), white, 0, 0, .4); bowl.scale.z = 1.32; white.side = THREE.DoubleSide;
  add(root, new THREE.CircleGeometry(.09, 24).rotateX(-Math.PI / 2), lit(std(0x9cc4d8, .05), env), 0, .285, .4).scale.z = 1.3;
  add(root, new THREE.TorusGeometry(.163, .03, 10, 32).rotateX(Math.PI / 2), white, 0, .41, .405).scale.set(1, .55, 1.3);
  add(root, slab(.3, .14, .2, .04), white, 0, .26, .13);
  add(root, slab(.42, .36, .18, .035), white, 0, .42, .095);
  add(root, slab(.445, .035, .2, .016), white, 0, .78, .1);
  const lid = add(root, new THREE.CylinderGeometry(.18, .18, .022, 28).rotateX(Math.PI / 2), white, 0, .62, .205); lid.scale.set(1, 1.2, 1);
  const button = add(root, new THREE.CylinderGeometry(.033, .033, .016, 20), chrome, 0, .822, .11);
  let t = 1;
  return {
    root, button,
    press() { t = 0; },
    update(dt) { t = Math.min(1, t + dt / .4); button.position.y = .822 - Math.sin(t * Math.PI) * .01; },
  };
}

// ---------------------------------------------------------------- suv
function streakTexture() {
  const t = canvasTexture('water', 32, 128, (x, w, h) => {
    x.fillStyle = 'rgba(190,225,255,.45)'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${.25 + Math.random() * .65})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 8 + Math.random() * 22); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const dot = () => canvasTexture('dot', 32, 32, (x) => { const g = x.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });

export function water(tap) {
  const root = new THREE.Group(), [fx, fy, fz] = tap.from, drop = fy - tap.to;
  root.position.set(fx, 0, fz); root.visible = false;
  let stream = null, lines = null, drops = null, tub = null, level = 0;
  if (tap.shower) {
    const N = 260, pos = new Float32Array(N * 6); drops = [];
    for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * .14; drops.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, k: Math.random(), sp: .9 + Math.random() * .4 }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: .55, depthWrite: false })); lines.frustumCulled = false; root.add(lines);
  } else {
    stream = new THREE.Mesh(new THREE.CylinderGeometry(.006, .0095, drop, 10, 1, true).translate(0, -drop / 2, 0), new THREE.MeshBasicMaterial({ map: streakTexture(), transparent: true, opacity: .8, depthWrite: false }));
    stream.position.y = fy; root.add(stream);
  }
  const SP = 36, sp = new Float32Array(SP * 3), bits = [...Array(SP)].map(() => ({ a: Math.random() * 6.283, k: Math.random() }));
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const splash = new THREE.Points(sg, new THREE.PointsMaterial({ map: dot(), color: 0xdff0ff, size: tap.shower ? .03 : .018, transparent: true, opacity: .8, depthWrite: false })); splash.frustumCulled = false; root.add(splash);
  if (tap.tub) {
    tub = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8fc4dc, transparent: true, opacity: .5, depthWrite: false }));
    tub.position.set(tap.tub.x - fx, tap.tub.y0, tap.tub.z - fz); tub.visible = false;
  }
  return {
    root, tub, tap, on: false,
    set(v) { this.on = v; root.visible = v; },
    update(dt, t) {
      if (tub) { // vanna asta to'ladi, jo'mrak yopilsa asta bo'shaydi
        level = Math.min(1, Math.max(0, level + dt * (this.on ? .06 : -.09)));
        tub.visible = level > .01;
        const T = tap.tub, k = .86 + level * .14;
        tub.position.y = T.y0 + (T.y1 - T.y0) * level + Math.sin(t * 6) * .0015 * (this.on ? 1 : 0); tub.scale.set(T.a * k, 1, T.b * k);
      }
      if (!this.on) return;
      const floor = tub ? Math.max(tap.to, tub.position.y) : tap.to;
      if (stream) { stream.material.map.offset.y += dt * 3.5; stream.scale.y = (fy - floor) / drop; }
      if (lines) {
        const p = lines.geometry.attributes.position, h = fy - tap.to;
        drops.forEach((d, i) => { d.k = (d.k + dt * d.sp * 1.9) % 1; const y = fy - h * d.k * d.k, spread = 1 + d.k * .9; p.setXYZ(i * 2, d.x * spread, y, d.z * spread); p.setXYZ(i * 2 + 1, d.x * spread, Math.max(tap.to, y - .03 - d.k * .09), d.z * spread); });
        p.needsUpdate = true;
      }
      const p = sg.attributes.position, R = tap.shower ? .3 : .06;
      bits.forEach((b, i) => { b.k += dt * 3.2; if (b.k > 1) { b.k %= 1; b.a = Math.random() * 6.283; } const r = (tap.shower ? .08 : .008) + b.k * R; p.setXYZ(i, Math.cos(b.a) * r, floor + Math.sin(b.k * Math.PI) * (tap.shower ? .07 : .035), Math.sin(b.a) * r); });
      p.needsUpdate = true;
    },
  };
}

export function disposeGroup(root) {
  root.removeFromParent();
  root.traverse((o) => { if (o.geometry) o.geometry.dispose(); o.material?.dispose(); });
}
