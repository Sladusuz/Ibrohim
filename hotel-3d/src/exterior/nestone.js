// Nest One: nestone.uz renderlari bo'yicha - sariq-bej va bronza vertikal chiziqli minora va shpil, ikki yon minora,
// ustunli podium, shisha ayvonlar, "nestone" kirishi, favvorali maydon, obelisk va qizil yugurish yo'lagi.
// Poydevor shakllari va balandliklari shahar xaritasidan.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../config.js';

export const NESTGATE = { x: 40, z: 289, yaw: Math.PI }; // kirish eshigi, tashqariga qaragan yo'nalish
export const NEST_PLAZA = {
  pools: [[30, 272, 3.4], [50, 272, 3.4], [40, 263, 2.6]],
  obelisk: [20, 270],
  track: [34, 268, 30, 17], // markaz va yarim o'qlar
};

const PI = Math.PI, BAND = [[58, 61.6], [126, 129.6], [194, 197.6]];

export function buildNestOne(list) {
  const R = rng(97), g = new THREE.Group(), bins = new Map();
  const put = (mat, geo) => { if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(geo.index ? geo.toNonIndexed() : geo); };
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  /** 8 ustun x 16 qavat fasad: rang va yonib turgan derazalar xaritasi */
  const facade = (base, cell, litShare, flood) => {
    const lit = [];
    for (let i = 0; i < 128; i++) lit.push(R() < litShare);
    const draw = (night) => (x, w, h) => {
      x.fillStyle = night ? '#000' : base; x.fillRect(0, 0, w, h);
      if (night) { x.globalAlpha = flood; x.fillStyle = base; x.fillRect(0, 0, w, h); x.globalAlpha = 1; }
      for (let r = 0; r < 16; r++) for (let c = 0; c < 8; c++) cell(x, c * 32, r * 32, lit[r * 8 + c], night);
    };
    const m = new THREE.MeshStandardMaterial({ map: canvas(256, 512, draw(false)), emissiveMap: canvas(256, 512, draw(true)), emissive: 0xffffff, roughness: .55, metalness: .15 });
    return m;
  };
  const warm = (x, a, b, w, h) => { x.fillStyle = '#ffd49a'; x.fillRect(a, b, w, h); };
  const tan = facade('#c6a07a', (x, a, b, on, night) => {
    if (!night) { x.fillStyle = '#e2c6a2'; x.fillRect(a, b, 5, 32); x.fillStyle = '#9c7b58'; x.fillRect(a, b + 29, 32, 3); x.fillStyle = '#5b4a3a'; x.fillRect(a + 9, b + 4, 17, 23); x.fillStyle = '#6f8296'; x.fillRect(a + 11, b + 6, 13, 19); }
    if (on && night) warm(x, a + 11, b + 6, 13, 19);
  }, .2, .68);
  const bronze = facade('#a9622f', (x, a, b, on, night) => {
    if (!night) { for (let k = 0; k < 32; k += 8) { x.fillStyle = k % 16 ? '#c98243' : '#84481f'; x.fillRect(a + k, b, 4, 32); } x.fillStyle = '#33363d'; x.fillRect(a + 12, b + 4, 8, 24); x.fillStyle = '#6e3d1c'; x.fillRect(a, b + 30, 32, 2); }
    if (on && night) warm(x, a + 12, b + 4, 8, 24);
  }, .12, .72);
  const glassF = facade('#66798e', (x, a, b, on, night) => {
    if (!night) { const gr = x.createLinearGradient(a, b, a + 32, b + 32); gr.addColorStop(0, '#8ea3b8'); gr.addColorStop(1, '#4d5f74'); x.fillStyle = gr; x.fillRect(a, b, 32, 32); x.fillStyle = '#c9d2dc'; x.fillRect(a, b, 2, 32); x.fillRect(a + 16, b, 1, 32); x.fillRect(a, b + 29, 32, 3); }
    if (on && night) warm(x, a + 3, b + 3, 12, 25);
  }, .16, .5);
  const podium = facade('#d3ba99', (x, a, b, on, night) => {
    if (!night) { x.fillStyle = '#ecdcc3'; x.fillRect(a, b, 9, 32); x.fillStyle = '#b39a7a'; x.fillRect(a + 9, b, 2, 32); x.fillStyle = '#f2e7d4'; x.fillRect(a, b + 28, 32, 4); x.fillStyle = '#4a5866'; x.fillRect(a + 13, b + 3, 15, 24); x.fillStyle = '#2d3640'; x.fillRect(a + 20, b + 3, 1, 24); }
    if (on && night) warm(x, a + 13, b + 3, 15, 24);
  }, .3, .66);
  const dark = facade('#5a4a40', (x, a, b, on, night) => {
    if (!night) { x.fillStyle = '#8a5a36'; x.fillRect(a, b, 4, 32); x.fillStyle = '#2a2f38'; x.fillRect(a + 7, b + 3, 23, 25); x.fillStyle = '#7d6a5c'; x.fillRect(a, b + 29, 32, 3); }
    if (on && night) warm(x, a + 9, b + 5, 19, 21);
  }, .2, .5);
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
  const trim = std(0xe9dcc6, { emissive: 0x8d7a5e }), bandMat = std(0x2c2a2a), roof = std(0x55514c, { roughness: .9 }), steel = std(0xc9ced6, { metalness: .9, roughness: .25, emissive: 0x2a2e36 });
  const railMat = std(0x9fc4dc, { transparent: true, opacity: .4, metalness: .4, roughness: .1, side: THREE.DoubleSide, depthWrite: false });
  const green = std(0x3f6b2c, { roughness: 1, emissive: 0x1c3510 }), stone = std(0x8f8a84, { roughness: .8, emissive: 0x3d3a36 }), black = std(0x17181b, { metalness: .5, roughness: .35 });
  const water = std(0x3aa6d8, { roughness: .05, metalness: .3, emissive: 0x0d4a66 }), track = std(0xb5362a, { roughness: .9, emissive: 0x2a0906, side: THREE.DoubleSide });
  const glow = (c) => new THREE.MeshBasicMaterial({ color: c }), lamp = glow(0xffe0ad), red = glow(0xff3b2a);

  const box = (mat, w, h, d, x, y, z, ry = 0) => { const q = new THREE.BoxGeometry(w, h, d); if (ry) q.rotateY(ry); q.translate(x, y, z); put(mat, q); };
  /** devor parchasi: (ax,az)-(bx,bz), y0..y1, u - perimetr bo'ylab metr; flip - tashqi tomon */
  const wall = (mat, ax, az, bx, bz, y0, y1, u, flip) => {
    const len = Math.hypot(bx - ax, bz - az), u0 = u / 25.6, u1 = (u + len) / 25.6, v0 = y0 / 57.6, v1 = y1 / 57.6;
    const P = [[ax, y0, az, u0, v0], [bx, y0, bz, u1, v0], [bx, y1, bz, u1, v1], [ax, y1, az, u0, v1]], order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => P[i].slice(0, 3)), 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => P[i].slice(3)), 2));
    q.computeVertexNormals(); put(mat, q);
  };
  const ringOf = (b) => { const pts = []; for (let i = 0; i < b.p.length; i += 2) pts.push([b.p[i], b.p[i + 1]]); let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }); return { pts, flip: area > 0 }; };
  const cap = (pts, y, mat) => { const s = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); const q = new THREE.ShapeGeometry(s); q.rotateX(-PI / 2); q.translate(0, y, 0); put(mat, q); };
  const edges = (pts, fn) => { let u = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > .3) fn(a, b, len, u, i); u += len; }); };
  const outward = (a, b, flip) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), s = flip ? 1 : -1; return [(b[1] - a[1]) / len * s, -(b[0] - a[0]) / len * s]; };
  const ledge = (pts, flip, y, h, out, mat) => edges(pts, (a, b, len) => { const [nx, nz] = outward(a, b, flip); box(mat, len + out, h, out * 2, (a[0] + b[0]) / 2 + nx * out * .5, y, (a[1] + b[1]) / 2 + nz * out * .5, Math.atan2(-(b[1] - a[1]), b[0] - a[0])); });

  const towers = [], bases = [];
  for (const b of list) (b.h > 40 ? towers : bases).push(b);
  for (const b of towers) {
    const { pts, flip } = ringOf(b), main = b.h > 150, west = !main && b.p[0] < 40, y1 = b.h;
    edges(pts, (a, c, len, u, i) => {
      const at = (k) => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k];
      if (!main) {
        const upper = west ? glassF : dark, lower = west ? tan : bronze;
        wall(lower, ...a, ...c, 0, y1 * .26, u, flip); wall(upper, ...a, ...c, y1 * .26, y1, u, flip); return;
      }
      // bosh minora: har yuz bo'ylab bej - bronza - shisha - bej vertikal chiziqlar
      const parts = len < 7 ? [[tan, 1]] : i % 2 ? [[glassF, .22], [tan, .46], [bronze, .14], [glassF, .18]] : [[tan, .3], [bronze, .13], [glassF, .29], [tan, .28]];
      let k = 0;
      for (const [mat, share] of parts) {
        const p0 = at(k), p1 = at(Math.min(1, k + share)); let y = 0;
        for (const [lo, hi] of BAND) { if (lo >= y1) break; wall(mat, ...p0, ...p1, y, lo, u + k * len, flip); wall(mat === bronze ? bronze : bandMat, ...p0, ...p1, lo, Math.min(hi, y1), u + k * len, flip); y = hi; }
        const crown = Math.min(y1, 222);
        if (y < crown) wall(mat, ...p0, ...p1, y, crown, u + k * len, flip);
        if (y1 > 222) wall(glassF, ...p0, ...p1, 222, y1, u + k * len, flip);
        k += share;
        if (k < .99 && len >= 7) { const [x, z] = at(k), [nx, nz] = outward(a, c, flip); box(trim, .45, y1 - 6, .7, x + nx * .25, (y1 - 6) / 2 + 6, z + nz * .25, Math.atan2(nx, nz)); }
      }
    });
    cap(pts, y1, roof);
    ledge(pts, flip, y1 + .5, main ? 1 : 1.6, main ? .5 : 1.1, trim);
    if (main) { ledge(pts, flip, 222, .7, .4, trim); for (const [x, z] of pts) box(steel, .35, 5, .35, x, y1 + 2.5, z); }
    else ledge(pts, flip, y1 - 7, .6, .7, trim);
  }
  // shpil: eng baland qism ustida
  {
    const top = towers.reduce((m, b) => (b.h > m.h ? b : m), towers[0]), { pts } = ringOf(top);
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length, y = top.h;
    const spire = (r0, r1, h, at) => { const q = new THREE.CylinderGeometry(r0, r1, h, 8); q.translate(cx, at + h / 2, cz); put(steel, q); };
    box(glassF, 9, 9, 9, cx, y + 4.5, cz, PI / 4); box(trim, 10, .7, 10, cx, y + 9.2, cz, PI / 4);
    spire(.7, 1.5, 14, y + 9); spire(.15, .6, 17, y + 23);
    for (const a of [-1, 1]) box(steel, .25, 16, .25, cx + a * 3.4, y + 17, cz);
    box(red, .9, .9, .9, cx, y + 40.6, cz);
  }
  // podium: ustunli bej binolar, tom bog'lari va shisha panjaralar
  for (const b of bases) {
    const { pts, flip } = ringOf(b), y1 = b.h, office = b.n === 'Nest One office';
    edges(pts, (a, c, len, u) => {
      wall(office ? glassF : podium, ...a, ...c, 0, y1, u, flip);
      const [nx, nz] = outward(a, c, flip), ang = Math.atan2(nx, nz);
      for (let d = 1.6; d < len - 1; d += 4.8) { const k = d / len; box(trim, .55, Math.min(y1, 9), .55, a[0] + (c[0] - a[0]) * k + nx * .35, Math.min(y1, 9) / 2, a[1] + (c[1] - a[1]) * k + nz * .35, ang); }
      // ayvon panjarasi
      box(railMat, len, 1.1, .06, (a[0] + c[0]) / 2 - nx * .15, y1 + .85, (a[1] + c[1]) / 2 - nz * .15, Math.atan2(-(c[1] - a[1]), c[0] - a[0]));
      if (y1 > 6) for (let d = 2.5; d < len - 2; d += 5.5) { const k = d / len, x = a[0] + (c[0] - a[0]) * k - nx * 1.1, z = a[1] + (c[1] - a[1]) * k - nz * 1.1; box(stone, 1.5, .5, 1.5, x, y1 + .25, z, ang); const q = new THREE.IcosahedronGeometry(.75 + R() * .5, 0); q.translate(x, y1 + 1.2, z); put(green, q); }
    });
    cap(pts, y1, y1 < 12 ? green : roof);
    for (let h = 3.6; h < y1; h += y1 > 14 ? 7.2 : 3.6) ledge(pts, flip, h, .28, .35, trim);
    ledge(pts, flip, y1 + .15, .5, .6, trim);
  }
  // ---------- kirish: qora soyabon, "nestone" yozuvi, shisha eshiklar ----------
  {
    const { x, z } = NESTGATE;
    box(black, 15, .5, 4.6, x, 5.2, z - 2.1); box(lamp, 14.4, .06, 4, x, 4.92, z - 2.1);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) box(steel, .18, 5, .18, x + s * (4.4 + k * .9), 2.5, z - 4);
    box(black, 8.6, 4.4, .25, x, 2.2, z - .25);
    for (let k = -3; k <= 3; k++) box(glow(0xffcf8f), 1, 3.6, .05, x + k * 1.15, 1.85, z - .42);
    for (let k = -4; k <= 4; k++) box(black, .1, 3.8, .1, x + (k - .5) * 1.15, 1.9, z - .48);
    const sign = canvas(512, 96, (c) => { c.fillStyle = '#0d0e10'; c.fillRect(0, 0, 512, 96); c.fillStyle = '#fff'; c.font = '300 70px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('nestone', 256, 50); });
    const q = new THREE.PlaneGeometry(8, 1.5); q.rotateY(PI); q.translate(x, 6.2, z - 4.45); put(new THREE.MeshBasicMaterial({ map: sign }), q);
    box(black, 8.2, 1.6, .15, x, 6.2, z - 4.34);
  }
  // ---------- maydon: favvorali hovuzlar, obelisk, qizil yugurish yo'lagi ----------
  {
    const [tx, tz, rx, rz] = NEST_PLAZA.track;
    const ring = new THREE.RingGeometry(.9, 1, 72); ring.rotateX(-PI / 2); ring.scale(rx, 1, rz); ring.translate(tx, .09, tz); put(track, ring);
    for (const [x, z, r] of NEST_PLAZA.pools) {
      const rim = new THREE.TorusGeometry(r, .22, 8, 40); rim.rotateX(PI / 2); rim.translate(x, .2, z); put(trim, rim);
      const d = new THREE.CircleGeometry(r, 40); d.rotateX(-PI / 2); d.translate(x, .17, z); put(water, d);
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; box(glow(0xbfeaff), .05, .7 + R() * .4, .05, x + Math.cos(a) * r * .5, .55, z + Math.sin(a) * r * .5); }
    }
    const [ox, oz] = NEST_PLAZA.obelisk;
    for (let i = 0; i < 7; i++) { const h = 9 + [3, 6, 9, 11, 7, 5, 2][i]; box(black, .34, h, .34, ox + (i - 3) * .42, h / 2, oz + ((i % 2) - .5) * .3); box(lamp, .07, h * .7, .02, ox + (i - 3) * .42, h * .45, oz + ((i % 2) - .5) * .3 - .19); }
    box(stone, 4, .35, 1.8, ox, .17, oz);
    for (let i = 0; i < 12; i++) { const x = tx - 24 + (i % 6) * 9.6, z = i < 6 ? 255 : 282; if (Math.abs(x - NESTGATE.x) < 8 && z > 270) continue; box(stone, 1.6, .55, 1.6, x, .27, z); const q = new THREE.IcosahedronGeometry(1.1, 1); q.translate(x, 2.2, z); put(green, q); box(bandMat, .18, 1.4, .18, x, 1, z); }
  }
  for (const [mat, geos] of bins) {
    for (const q of geos) for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n);
    const m = mergeGeometries(geos); if (m) g.add(new THREE.Mesh(m, mat)); else console.warn('nestone: birlashmadi');
    for (const q of geos) q.dispose();
  }
  return g;
}
