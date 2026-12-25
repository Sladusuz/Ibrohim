import * as THREE from 'three';
import { TOWER, BRAND } from './config.js';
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
export function podiumPath(n = 180, s = 1) { const P = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 2 / 4.2; const wob = 1 + .035 * Math.sin(a * 3 + 1) + .025 * Math.sin(a * 5); P.push([Math.sign(c) * Math.abs(c) ** e * 56 * wob * s, Math.sign(q) * Math.abs(q) ** e * 44 * wob * s]); } return P.reverse(); }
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
  L.tube(eL, .13, [.75, .9, 1.35]); L.tube(eR, .13, [.75, .9, 1.35]);
  for (let i = 1; i <= floors; i++) {
    const t = i / floors, y = base + i * floorH - .2, x = hw(t); const red = i === 7 || i === 14;
    const col = red ? [2.2, .10, .20] : i < 7 ? [.05, 1.25, 1.0] : i < 14 ? [1.05, 1.2, 1.65] : [.06, .72, 2.1];
    const back = path.filter(([px, pz]) => !(pz > F - .01 && Math.abs(px) < w / 2 - r - .01)); // tekis old qirradan boshqa hammasi
    let k = back.findIndex((p, j) => { const q = back[(j + back.length - 1) % back.length]; return q[1] > F - .01 && p[1] > F - .01 && Math.abs(q[0] - p[0]) > 5; }); const pts = [...back.slice(k), ...back.slice(0, k)];
    const dir = Math.sign(pts[0][0]); L.ledge([[dir * x, F], ...pts, [-dir * x, F]], y, .34, .45, col, false);
  }
  // tom
  const R2 = roundRect(w - 1.2, d - 1.2, r - .6, 8); f.prism(roundRect(w + .4, d + .4, r, 10), base + H, base + H + 1.3, { ...st, style: 0, seed: 3, lit: 0, cell: [50, 50], win: [0, 0], wall: [.06, .08, .14], glow: [0, 0, 0] });
  f.box(0, -2, 20, 11, base + H + 1.3, base + H + 4.4, 0, { lit: 0, win: [0, 0], wall: [.14, .16, .22], glow: [.3, .4, .6] });
  for (let i = 0; i < 9; i++) f.box(-16 + i * 4, 9.5 - (i % 2) * 20, 2.6, 3, base + H + 1.3, base + H + 2.6, 0, { lit: 0, win: [0, 0], wall: [.2, .22, .27], glow: [0, 0, 0] });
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
  L.ledge(pp, base - .1, .3, .2, [1.25, .7, .3], true);
  { const e = []; const i0 = pp.findIndex((p, i) => !gate(p) && gate(pp[(i + pp.length - 1) % pp.length])); for (let k = 0; k < pp.length; k++) { const j = (i0 + k) % pp.length; if (gate(pp[j])) break; e.push([pp[j][0], low(j), pp[j][1]]); } L.tube(e, .07, [1.35, .74, .3]); }
  for (let i = 0; i < pp.length; i += 5) if (!gate(pp[i])) warm.push([pp[i][0] * .97, base + .5, pp[i][1] * .97, 1, .68, .35, .55]);
  const eq = { lit: 0, win: [0, 0], wall: [.17, .2, .27], glow: [.05, .06, .1] };
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { f.box(s * 38, -26 + i * 6.4, 5.5, 3.6, base, base + .7, 0, eq); f.box(-30 + i * 7.5, s * 31 + (s > 0 ? -1 : 0), 5, 4, base, base + (i % 3 ? .6 : 1.8), 0, eq); }
  const m = f.mesh(mat), l = L.mesh(); g.add(m, l);
  // --- yozuv ---
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 320; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '250px Marcellus, Georgia, serif'; c.fillText(BRAND.name, 512, 165, 1000);
  const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 8; const sm = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false }); sm.color.setRGB(2.6, 2.6, 2.7);
  for (const [z, ry, x, W] of [[F + 1.05, 0, 0, 20], [-F - .6, Math.PI, 0, 16]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(W, W * .3125), sm); s.position.set(x, base + H - 3.1, z); s.rotation.y = ry; s.renderOrder = 3; g.add(s); }
  const pick = new THREE.Mesh(new THREE.BoxGeometry(w + 2, H, d + 2), new THREE.MeshBasicMaterial({ visible: false })); pick.position.y = base + H / 2; g.add(pick);
  return { group: g, pick };
}
