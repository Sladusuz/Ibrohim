import * as THREE from 'three';
import { TOWER, BRAND, rng } from './config.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from './exterior/shared.js';
import { textures } from './exterior/assets.js';
import { Facades, roundRect } from './facade.js';
import { SKY_GLSL } from './sky.js';
export const glowMaterial = () => new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide,
  vertexShader: `varying vec3 vC,vP; void main(){ vC=color; vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
  fragmentShader: `varying vec3 vC,vP; ${SKY_GLSL} void main(){ gl_FragColor=vec4(fogMix(vC,vP,cameraPosition),1.); }` });
export class Glow { // yorug' lentalar (LED)
  constructor() { this.p = []; this.c = []; }
  quad(a, b, c, d, col) { for (const v of [a, b, c, a, c, d]) { this.p.push(...v); this.c.push(...col); } }
  ledge(path, y, h, out, col, closed) { const N = path.length, M = closed ? N : N - 1; for (let i = 0; i < M; i++) { const a = path[i], b = path[(i + 1) % N]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * out, nz = (b[0] - a[0]) / l * out; const A = [a[0] + nx, a[1] + nz], B = [b[0] + nx, b[1] + nz]; const dk = col.map((v) => v * .22);
    this.quad([A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]], col); this.quad([a[0], y + h, a[1]], [A[0], y + h, A[1]], [B[0], y + h, B[1]], [b[0], y + h, b[1]], dk); this.quad([a[0], y, a[1]], [b[0], y, b[1]], [B[0], y, B[1]], [A[0], y, A[1]], dk); } }
  tube(pts, r, col) { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; for (const [ux, uy, uz] of [[0, r, 0], [r, 0, 0], [0, 0, r]]) this.quad([a[0] - ux, a[1] - uy, a[2] - uz], [b[0] - ux, b[1] - uy, b[2] - uz], [b[0] + ux, b[1] + uy, b[2] + uz], [a[0] + ux, a[1] + uy, a[2] + uz], col); } }
  mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return new THREE.Mesh(g, glowMaterial()); }
}
const { floors, floorH, base, w, d, r } = TOWER, H = floors * floorH, F = d / 2;
const hw = (t) => 4.0 + (t < .6 ? 8.5 * Math.pow((.6 - t) / .6, 2.4) : 2.6 * Math.pow((t - .6) / .4, 1.7));
export function podiumPath(n = 180, s = 1) { const P = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 2 / 4.2; const wob = 1 + .035 * Math.sin(a * 3 + 1) + .025 * Math.sin(a * 5); P.push([Math.sign(c) * Math.abs(c) ** e * 56 * wob * s, Math.sign(q) * Math.abs(q) ** e * (q < 0 ? 30 : 44) * wob * s]); } return P.reverse(); }
/** yopiq kontur bo'ylab yoy uzunligidagi nuqta va tashqi normal */
function walker(path) {
  const S = [0]; for (let i = 1; i <= path.length; i++) { const a = path[i - 1], b = path[i % path.length]; S.push(S[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = S[S.length - 1];
  return { L, at(u) { u = ((u % L) + L) % L; let i = 0; while (S[i + 1] < u) i++; const a = path[i], b = path[(i + 1) % path.length], l = S[i + 1] - S[i] || 1, t = (u - S[i]) / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, nx: -dz, nz: dx, i }; } };
}
/** kontur bo'ylab profil [[chetga, balandlik]...] — tekis qirrali */
function ring(path, profile, y = 0, filter = null) {
  const P = [], U = [], N = path.length, off = (i, o, h) => { const a = path[(i - 1 + N) % N], b = path[(i + 1) % N]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; return [path[i % N][0] - dz / l * o, y + h, path[i % N][1] + dx / l * o]; };
  let u = 0;
  for (let i = 0; i < N; i++) { const j = (i + 1) % N, l = Math.hypot(path[j][0] - path[i][0], path[j][1] - path[i][1]); if (!filter || (filter(path[i]) && filter(path[j]))) for (let k = 0; k < profile.length - 1; k++) { const a = off(i, ...profile[k]), b = off(j, ...profile[k]), c = off(j, ...profile[k + 1]), d = off(i, ...profile[k + 1]); const v0 = profile[k][1] + profile[k][0], v1 = profile[k + 1][1] + profile[k + 1][0]; P.push(...a, ...b, ...c, ...a, ...c, ...d); U.push(u / 2, v0 / 2, (u + l) / 2, v0 / 2, (u + l) / 2, v1 / 2, u / 2, v0 / 2, (u + l) / 2, v1 / 2, u / 2, v1 / 2); } u += l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}
/** minora karkasi: qavat plitalari chetlari va tik impostlar */
function structure(path, hw, F) {
  const metal = patch(new THREE.MeshStandardMaterial({ color: 0x8b95a6, roughness: .32, metalness: .85, side: THREE.DoubleSide }), { key: 'hframe', envK: 1.25, emiK: .3 });
  const geos = [], back = (p) => !(p[1] > F - .01 && Math.abs(p[0]) < w / 2 - r - .01);
  for (let i = 0; i <= floors; i++) {
    const y = base + i * floorH - .2, t = i / floors;
    geos.push(ring(path, [[0, -.14], [.42, -.14], [.46, -.06], [.46, .02], [.02, .06]], y));
    if (i) { const x = hw(t); geos.push(new THREE.BoxGeometry(x * 2, .07, .1).translate(0, y, F + .53)); }
  }
  const wk = walker(path), slab = mergeGeometries(geos.map((g) => { const o = g.index ? g.toNonIndexed() : g; return o; }), false);
  const n = Math.floor(wk.L / 2.9), mull = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, H, .26).translate(0, H / 2 + base, .1), metal, n + 34), M = new THREE.Matrix4();
  let k = 0; for (let i = 0; i < n; i++) { const p = wk.at(i * 2.9); M.makeRotationY(Math.atan2(p.nx, p.nz)).setPosition(p.x, 0, p.z); mull.setMatrixAt(k++, M); }
  // qum soati shishasining tik impostlari (egri qirra ichida qoladiganlari, qavatma-qavat)
  const bars = [];
  for (let x = -12; x <= 12.01; x += 1.5) for (let i = 0; i < floors; i++) { if (Math.abs(x) < Math.min(hw(i / floors), hw((i + 1) / floors)) - .12) bars.push(new THREE.BoxGeometry(.045, floorH, .08).translate(x, base + i * floorH + floorH / 2 - .2, F + .52)); }
  mull.count = k; mull.frustumCulled = false;
  return [new THREE.Mesh(slab, metal), mull, new THREE.Mesh(mergeGeometries(bars, false), metal)];
}
/** podium toshi: karniz, belbog', pilyastrlar va yashirin chiroqlar */
function podiumStone(pp, low, gate, L) {
  const stone = patch(new THREE.MeshStandardMaterial({ map: textures.get('stone_c'), normalMap: textures.get('stone_n'), color: 0xcdbb9e, roughness: .72, side: THREE.DoubleSide }), { key: 'hstone', emiK: .5 });
  const dark = patch(new THREE.MeshStandardMaterial({ color: 0x35302b, roughness: .4, metalness: .7, side: THREE.DoubleSide }), { key: 'hdark', emiK: .4 });
  const geos = [
    ring(pp, [[0, -.62], [.28, -.6], [.34, -.42], [.18, -.36], [.22, -.12], [.55, -.06], [.6, .1], [.5, .16], [.1, .18], [.1, .62], [.2, .66], [.2, .74], [-.35, .74]], base),
    ring(pp, [[0, -1.62], [.09, -1.6], [.09, -1.48], [0, -1.46]], base),
  ];
  const wk = walker(pp), pil = [], fix = [], lens = [];
  for (let u = 0, k = 0; u < wk.L - 2; u += 4.2, k++) {
    const p = wk.at(u), q = wk.at(u + 2.1), ry = Math.atan2(p.nx, p.nz), y0 = low(p.i);
    if (!gate([p.x, p.z]) && k % 2 === 0) {
      const h = base - .6 - y0; if (h > .5) pil.push(new THREE.BoxGeometry(.62, h, .34).rotateY(ry).translate(p.x + p.nx * .12, y0 + h / 2, p.z + p.nz * .12), new THREE.BoxGeometry(.84, .26, .46).rotateY(ry).translate(p.x + p.nx * .14, y0 + .13, p.z + p.nz * .14), new THREE.BoxGeometry(.82, .2, .44).rotateY(ry).translate(p.x + p.nx * .14, base - .72, p.z + p.nz * .14));
    }
    if (!gate([q.x, q.z])) { const r2 = Math.atan2(q.nx, q.nz), yq = low(q.i) + .12; fix.push(new THREE.BoxGeometry(.34, .1, .26).rotateY(r2).translate(q.x + q.nx * .2, yq, q.z + q.nz * .2)); lens.push(new THREE.PlaneGeometry(.2, .14).rotateX(-Math.PI / 2).rotateY(r2).translate(q.x + q.nx * .2, yq + .056, q.z + q.nz * .2)); }
  }
  const lm = patch(new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color().setRGB(1, .74, .42), emissiveIntensity: 2.6 }), { key: 'hlens' });
  const flat = (a) => mergeGeometries(a.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  return [new THREE.Mesh(flat([...geos, ...pil]), stone), new THREE.Mesh(flat(fix), dark), new THREE.Mesh(flat(lens), lm)];
}
/** podium tomi: shag'al, yashil orollar va panjara */
function podiumRoof(pp) {
  const metal = patch(new THREE.MeshStandardMaterial({ color: 0x777d88, roughness: .35, metalness: .8 }), { key: 'hrail', emiK: .2 });
  const geos = [ring(pp, [[-.62, 1.66], [-.56, 1.72], [-.5, 1.66]], base)];
  const wk = walker(pp); for (let u = 0; u < wk.L; u += 2.4) { const p = wk.at(u); geos.push(new THREE.BoxGeometry(.05, .98, .05).translate(p.x - p.nx * .56, base + 1.21, p.z - p.nz * .56)); }
  const rail = new THREE.Mesh(mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals(); return g; }), false), metal);
  const R = rng(5), P = [], add = (x, z, a, b) => { const g = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2).scale(a, 1, b).translate(x, base + .03 + R() * .02, z); P.push(g); };
  for (const [x, z, a, b] of [[-37, 18, 7, 6], [37, 17, 8, 6], [-36, -15, 6, 7], [36, -16, 7, 6], [0, 29, 12, 4]]) add(x, z, a, b);
  const green = new THREE.Mesh(mergeGeometries(P, false), patch(new THREE.MeshStandardMaterial({ map: textures.get('grass_c'), color: 0x9fb27a, roughness: .95 }), { key: 'hgreen', emiK: .2 }));
  return [rail, green];
}
export function buildHotel(mat, warm) {
  const g = new THREE.Group(), f = new Facades(), L = new Glow();
  // --- minora ---
  const path = roundRect(w, d, r, 12);
  f.prism(path, base, base + H, { style: 3, seed: 12.7, lit: .13, cell: [2.9, floorH], win: [.94, .86], wall: [.05, .08, .16], glow: [.2, .5, .9] }, { smooth: true });
  // old tomondagi "qum soati" shisha
  const N = 44, st = { style: 3, seed: 77.3, lit: .035, h: H, cell: [3, floorH], win: [.95, .9], wall: [.03, .06, .15], glow: [.1, .2, .6] };
  const eL = [], eR = [];
  for (let i = 0; i <= N; i++) { const t = i / N, y = base + t * H, x = hw(t); eL.push([-x, y, F + .5]); eR.push([x, y, F + .5]); }
  for (let i = 0; i < N; i++) { const a = eL[i], b = eR[i], c = eR[i + 1], e = eL[i + 1]; const s = f._v(a[0], a[1], a[2], 0, 0, 1, a[0] + 30, a[1] - base, st); f._v(b[0], b[1], b[2], 0, 0, 1, b[0] + 30, b[1] - base, st); f._v(c[0], c[1], c[2], 0, 0, 1, c[0] + 30, c[1] - base, st); f._v(e[0], e[1], e[2], 0, 0, 1, e[0] + 30, e[1] - base, st); f.i.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  L.tube(eL, .055, [.55, .68, 1.05]); L.tube(eR, .055, [.55, .68, 1.05]);
  for (let i = 1; i <= floors; i++) {
    const t = i / floors, y = base + i * floorH - .2, x = hw(t); const red = i === 7 || i === 14;
    const col = red ? [1.1, .07, .12] : i < 7 ? [.05, .55, .46] : i < 14 ? [.55, .62, .85] : [.05, .36, 1.05];
    const back = path.filter(([px, pz]) => !(pz > F - .01 && Math.abs(px) < w / 2 - r - .01)); // tekis old qirradan boshqa hammasi
    let k = back.findIndex((p, j) => { const q = back[(j + back.length - 1) % back.length]; return q[1] > F - .01 && p[1] > F - .01 && Math.abs(q[0] - p[0]) > 5; }); const pts = [...back.slice(k), ...back.slice(0, k)];
    const dir = Math.sign(pts[0][0]); L.ledge([[dir * x, F], ...pts, [-dir * x, F]], y - .02, .085, .5, col, false);
  }
  const frame = structure(path, hw, F); g.add(...frame);
  // tom
  const R2 = roundRect(w - 1.2, d - 1.2, r - .6, 8); f.prism(roundRect(w + .4, d + .4, r, 10), base + H, base + H + 1.3, { ...st, style: 0, seed: 3, lit: 0, cell: [50, 50], win: [0, 0], wall: [.06, .08, .14], glow: [0, 0, 0] });
  f.box(0, -2, 20, 11, base + H + 1.3, base + H + 4.4, 0, { lit: 0, win: [0, 0], wall: [.14, .16, .22], glow: [.3, .4, .6] });
  for (let i = 0; i < 9; i++) f.box(-16 + i * 4, 9.5 - (i % 2) * 20, 2.6, 3, base + H + 1.3, base + H + 2.6, 0, { lit: 0, win: [0, 0], wall: [.2, .22, .27], glow: [0, 0, 0] });
  for (const [x, z, rr] of [[-13, -4, 2.2], [13.5, -5, 1.7], [15, 4, 1.4]]) f.prism(Array.from({ length: 14 }, (_, i) => { const a = -i / 14 * Math.PI * 2; return [x + Math.cos(a) * rr, z + Math.sin(a) * rr]; }), base + H + 1.3, base + H + 3.2, { lit: 0, win: [0, 0], wall: [.24, .25, .29], glow: [0, 0, 0] }, { smooth: true });
  L.ledge(roundRect(w + .4, d + .4, r, 10), base + H + 1.15, .16, .1, [.7, .85, 1.2], true);
  for (let i = 0; i < R2.length; i += 4) warm.push([R2[i][0], base + H + 1.8, R2[i][1], 1, .75, .45, .5]);
  for (const x of [-19, 19]) { L.tube([[x, base + H, -10], [x, base + H + 7, -10]], .06, [.1, .1, .14]); warm.push([x, base + H + 7.2, -10, 1.6, .1, .08, 1.3]); }
  // --- podium: ohaktosh qoplama + pastda vitrina (old o'rtada kirish uchun ochiq) ---
  const pp = podiumPath(), gate = (p) => p[1] > 0 && Math.abs(p[0]) < 14.6;
  const low = (k) => { const a = k / pp.length * Math.PI * 2; return gate(pp[k]) ? 6.3 : 2.6 + 2.6 * Math.pow(.5 + .5 * Math.sin(a * 3 + .5), 2); };
  f.prism(pp, 0, base, { style: 4, seed: 1, lit: 0, h: base, wall: [.62, .50, .38], glow: [.62, .40, .2] }, { yb: low, smooth: true });
  { const v = podiumPath(180, .94), i0 = v.findIndex((p, i) => !gate(p) && gate(v[(i + v.length - 1) % v.length]));
    const open = []; for (let k = 0; k < v.length; k++) { const p = v[(i0 + k) % v.length]; if (gate(p)) break; open.push(p); }
    f.prism(open, 0, 6, { style: 6, seed: 5, lit: .85, cell: [3.4, 5.6], win: [.93, .9], wall: [.12, .1, .09], glow: [.8, .48, .24] }, { smooth: true, roof: false, open: true }); }
  L.ledge(pp, base - .62, .06, .34, [1.05, .6, .27], true);
  g.add(...podiumStone(pp, low, gate, L));
  { const e = []; const i0 = pp.findIndex((p, i) => !gate(p) && gate(pp[(i + pp.length - 1) % pp.length])); for (let k = 0; k < pp.length; k++) { const j = (i0 + k) % pp.length; if (gate(pp[j])) break; e.push([pp[j][0], low(j), pp[j][1]]); } L.tube(e, .07, [1.35, .74, .3]); }
  for (let i = 0; i < pp.length; i += 5) if (!gate(pp[i])) warm.push([pp[i][0] * .97, base + .5, pp[i][1] * .97, 1, .68, .35, .55]);
  const eq = { lit: 0, win: [0, 0], wall: [.17, .2, .27], glow: [.05, .06, .1] };
  g.add(...podiumRoof(pp));
  { const R = rng(31); for (let i = 0; i < 70; i++) { const x = (R() - .5) * 92; let z = (R() - .5) * 70; if (z < 0) z *= .66; if (Math.abs(x) < 26 && Math.abs(z) < 19) continue; if ((x / 50) ** 4 + (z / 38) ** 4 > 1) continue;
      const bw = 1.2 + R() * 3.2, bd = 1 + R() * 2.4, h = .5 + R() * 1.2; f.box(x, z, bw, bd, base, base + h, R() < .5 ? 0 : Math.PI / 2, { ...eq, wall: [.2 + R() * .12, .22 + R() * .12, .28 + R() * .1] }); f.box(x, z, bw * .7, bd * .7, base + h, base + h + .12, 0, { ...eq, wall: [.07, .08, .1] }); if (R() < .3) f.box(x + bw * .8, z, 3 + R() * 4, .5, base + .3, base + .75, 0, { ...eq, wall: [.3, .32, .36] }); } }
  const m = f.mesh(mat), l = L.mesh(); g.add(m, l);
  // --- yozuv ---
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 320; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '250px Marcellus, Georgia, serif'; c.fillText(BRAND.name, 512, 165, 1000);
  const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 8; const sm = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false }); sm.color.setRGB(2.6, 2.6, 2.7);
  for (const [z, ry, x, W] of [[F + 1.05, 0, 0, 20], [-F - .6, Math.PI, 0, 16]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(W, W * .3125), sm); s.position.set(x, base + H - 3.1, z); s.rotation.y = ry; s.renderOrder = 3; g.add(s); }
  const pick = new THREE.Mesh(new THREE.BoxGeometry(w + 2, H, d + 2), new THREE.MeshBasicMaterial({ visible: false })); pick.position.y = base + H / 2; g.add(pick);
  g.traverse((o) => o.layers.enable(1));
  return { group: g, pick };
}
