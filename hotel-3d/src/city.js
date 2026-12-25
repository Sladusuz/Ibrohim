import * as THREE from 'three';
import { LAKE, PARK, lakeR, rng } from './config.js';
import { SKY_GLSL } from './sky.js';
import { Facades, facadeMaterial } from './facade.js';
import { Glow, podiumPath } from './hotel.js';
const S = 680, CX = PARK.x, CZ = PARK.z, PX = 4096, TAU = Math.PI * 2;
export const inLake = (x, z, m = 0) => { const dx = (x - LAKE.x) / (LAKE.rx + m), dz = (z - LAKE.z) / (LAKE.rz + m), r = Math.hypot(dx, dz); return r < lakeR(Math.atan2(dz, dx)); };
const lakePt = (a, m = 0) => { const r = lakeR(a); return [LAKE.x + Math.cos(a) * r * (LAKE.rx + m), LAKE.z + Math.sin(a) * r * (LAKE.rz + m)]; };
const NEST = [-138, -38], MALL = [-172, 92];
const CLEAR = [[70, 74, 13], [52, 60, 13], [62, 214, 12], [46, 198, 14], [23, 92, 14], [15, 78, 12]];
const PAV = [[-70, 222, .15], [-38, 232, .05], [-4, 236, 0], [30, 231, -.1], [62, 220, -.25], [92, 150, 1.4], [84, 105, .5]];

export function buildCity({ noise, waterN, leaf }) {
  const g = new THREE.Group(), R = rng(11), lamps = [], glow = new Glow(), fx = new Facades(), fm = facadeMaterial(), upd = [];
  fm.uniforms.uN.value = noise;
  // ============ YER: albedo + yorug'lik kanvasi ============
  const mk = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(n / S, 0, 0, n / S, n / 2 - CX * n / S, n / 2 - CZ * n / S); return [c, x]; };
  const [cA, a] = mk(PX), [cE, e] = mk(1024);
  a.fillStyle = '#4a4744'; a.fillRect(-999, -999, 2999, 2999); e.fillStyle = '#000'; e.fillRect(-999, -999, 2999, 2999);
  const circ = (c, x, z, r) => { c.beginPath(); c.arc(x, z, r, 0, TAU); };
  a.fillStyle = '#2f5a1d'; circ(a, CX, CZ, PARK.r - 7); a.fill();
  for (let i = 0; i < 260; i++) { const x = CX + (R() - .5) * 500, z = CZ + (R() - .5) * 500, r = 6 + R() * 20; const q = a.createRadialGradient(x, z, 0, x, z, r); const c = R() < .5 ? '74,112,34' : '32,74,26'; q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(1, `rgba(${c},0)`); a.fillStyle = q; if (Math.hypot(x - CX, z - CZ) < PARK.r - 28) { a.fillRect(x - r, z - r, r * 2, r * 2); } }
  const poly = (c, P, close) => { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (close) c.closePath(); };
  const arc = (x, z, r, a0, a1, n = 60, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n; return [x + Math.cos(t) * r, z + Math.sin(t) * r * k]; });
  const road = (P, w, close) => { a.lineJoin = a.lineCap = 'round'; for (const [ww, c] of [[w + 5, '#8a7a68'], [w + .7, '#c9c0b0'], [w, '#26272b']]) { a.lineWidth = ww; a.strokeStyle = c; poly(a, P, close); a.stroke(); } a.lineWidth = .22; a.strokeStyle = '#cfcfc8'; a.setLineDash([3, 5]); poly(a, P, close); a.stroke(); a.setLineDash([]); };
  const path = (P, w, close, col = '#a58b6c') => { a.lineJoin = a.lineCap = 'round'; a.lineWidth = w + .7; a.strokeStyle = '#d8c6a4'; poly(a, P, close); a.stroke(); a.lineWidth = w; a.strokeStyle = col; poly(a, P, close); a.stroke(); };
  const along = (P, step, fn) => { let acc = 0; for (let i = 1; i < P.length; i++) { const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], l = Math.hypot(dx, dz) || 1e-6; while (acc < l) { fn(P[i - 1][0] + dx * acc / l, P[i - 1][1] + dz * acc / l, dx / l, dz / l); acc += step; } acc -= l; } };
  // yo'llar
  const ring = arc(CX, CZ, PARK.r, 0, TAU, 200), hr = podiumPath(120, 1).map(([x, z]) => [x * 1.36, z * 1.42]); hr.push(hr[0]);
  // piyoda yo'laklari
  const paths = [arc(CX, CZ, 205, 0, TAU, 160), arc(CX, CZ, 165, -1.15, .55, 80), arc(CX, CZ, 165, 2.1, 4.1, 80), arc(120, -30, 34, 0, TAU, 50), arc(140, 60, 26, 0, TAU, 50), arc(60, -120, 26, 0, TAU, 50), arc(-60, -125, 22, 0, TAU, 50)];
  for (let i = 0; i < 11; i++) { const t = i / 11 * TAU + .28, p = []; for (let k = 0; k <= 14; k++) { const r = 74 + k / 14 * 160, w = t + .16 * Math.sin(k / 14 * 5 + i); p.push([Math.cos(w) * r * 1.02, 18 + Math.sin(w) * r + (r - 74) * .12]); } paths.push(p); }
  paths.push([[-4, 68], [-4, 112]], [[-4, 206], [-4, 285]]);
  for (const p of paths) path(p, 3.2);
  path(Array.from({ length: 121 }, (_, i) => lakePt(i / 120 * TAU, 6)), 9, true, '#b09472');
  for (const [x, z] of [NEST, MALL]) { a.fillStyle = '#8d8172'; const w = x === MALL[0] ? 92 : 62, h = x === MALL[0] ? 116 : 62; a.fillRect(x - w / 2, z - h / 2, w, h); }
  for (const [x, z, r] of PAV) { a.save(); a.translate(x, z); a.rotate(-r); a.fillStyle = '#a08a70'; a.fillRect(-11, -8, 22, 16); a.restore(); }
  road(ring, 17, true); road([[82, 6], [160, 0], [238, 6]], 9); road([[-78, -4], [-108, -4]], 8);
  a.fillStyle = '#7d6d5c'; poly(a, podiumPath(120, 1).map(([x, z]) => [x * 1.55, z * 1.66]), true); a.fill();
  road(hr, 9, true); a.fillStyle = '#6d6157'; poly(a, podiumPath(120, 1.13), true); a.fill();
  // avtoturargoh chiziqlari, zebra
  const parked = []; a.strokeStyle = '#d6d2c6'; a.lineWidth = .16;
  along(hr, 3.1, (x, z, dx, dz) => { if (Math.abs(x) < 20 && z > 0) return; for (const s of [-1, 1]) { const o = 8.0; const X = x + dz * o * s, Z = z - dx * o * s; a.beginPath(); a.moveTo(X - dz * 2.6 - dx * 1.5, Z + dx * 2.6 - dz * 1.5); a.lineTo(X + dz * 2.6 - dx * 1.5, Z - dx * 2.6 - dz * 1.5); a.stroke(); if (R() < (s > 0 ? .62 : .12)) parked.push([X, Z, Math.atan2(dz, -dx) + (R() < .5 ? Math.PI : 0)]); } });
  a.fillStyle = '#e4e0d6'; for (let i = -8; i <= 8; i++) a.fillRect(i * 1.3 - .35, 58, .7, 8.5);
  for (const t of [.3, 1.57, 2.9, 4.2, 5.4]) { a.save(); a.translate(CX + Math.cos(t) * PARK.r, CZ + Math.sin(t) * PARK.r); a.rotate(t); for (let i = -4; i <= 4; i++) a.fillRect(-8, i * 1.3 - .35, 16, .7); a.restore(); }
  // chiroqlar
  const lampAt = (x, z, h, c, r, k, post = true) => { lamps.push([x, h, z, ...c, k, post]); const q = e.createRadialGradient(x, z, 0, x, z, r); const s = c.map((v) => Math.min(255, v * 235 | 0)).join(','); q.addColorStop(0, `rgba(${s},.95)`); q.addColorStop(.25, `rgba(${s},.45)`); q.addColorStop(1, `rgba(${s},0)`); e.fillStyle = q; e.fillRect(x - r, z - r, r * 2, r * 2); };
  e.globalCompositeOperation = 'lighter'; const W1 = [1, .66, .30], W2 = [1, .78, .48];
  const free = (x, z, m = 0) => !inLake(x, z, m) && !(Math.abs(x) < 74 + m && Math.abs(z) < 58 + m) && !(Math.abs(x - NEST[0]) < 32 + m && Math.abs(z - NEST[1]) < 32 + m) && !(Math.abs(x - MALL[0]) < 47 + m && Math.abs(z - MALL[1]) < 59 + m) && Math.hypot(x - CX, z - CZ) < PARK.r - 13 - m;
  for (const p of paths) along(p, 13.5, (x, z, dx, dz) => { const X = x + dz * 2.4, Z = z - dx * 2.4; if (free(X, Z, 2)) lampAt(X, Z, 3.6, W1, 10, .85); });
  along(ring, 21, (x, z) => { const t = Math.atan2(z - CZ, x - CX); for (const s of [-11, 11]) lampAt(CX + Math.cos(t) * (PARK.r + s), CZ + Math.sin(t) * (PARK.r + s), 8, W2, 19, 1.15); });
  along(hr, 11, (x, z, dx, dz) => lampAt(x - dz * 11.6, z + dx * 11.6, 5, W1, 13, .9));
  for (let i = 0; i < 64; i++) { const [x, z] = lakePt(i / 64 * TAU, 2.5); lampAt(x, z, 1.1, W2, 7, .6, false); }
  { const q = e.createRadialGradient(0, 0, 44, 0, 0, 84); q.addColorStop(0, 'rgba(255,150,64,.75)'); q.addColorStop(1, 'rgba(255,150,64,0)'); e.fillStyle = q; e.fillRect(-90, -90, 180, 180); }
  for (const [x, z, r, c] of [[MALL[0], MALL[1], 78, '110,70,255'], [NEST[0], NEST[1], 60, '255,150,80']]) { const q = e.createRadialGradient(x, z, 25, x, z, r); q.addColorStop(0, `rgba(${c},.6)`); q.addColorStop(1, `rgba(${c},0)`); e.fillStyle = q; e.fillRect(x - r, z - r, r * 2, r * 2); }
  const tA = new THREE.CanvasTexture(cA); tA.colorSpace = THREE.SRGBColorSpace; tA.anisotropy = 16; const tE = new THREE.CanvasTexture(cE); tE.colorSpace = THREE.SRGBColorSpace; tA.flipY = tE.flipY = false;
  const LIT = /* glsl */`uniform sampler2D uE; vec3 emi(vec2 p){ vec2 q=(p-vec2(${CX.toFixed(1)},${CZ.toFixed(1)}))/${S.toFixed(1)}+.5; vec2 i=step(vec2(0.),q)*step(q,vec2(1.)); return texture2D(uE,q).rgb*i.x*i.y; }`;
  const uE = { value: tE }, uT = { value: 0 }, uN = { value: noise };
  const sh = new THREE.Shape(); sh.absarc(0, 0, 4200, 0, TAU); const ho = new THREE.Path(); for (let i = 0; i <= 120; i++) { const [x, z] = lakePt(i / 120 * TAU); i ? ho.lineTo(x, -z) : ho.moveTo(x, -z); } sh.holes.push(ho);
  const gg = new THREE.ShapeGeometry(sh, 48); gg.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(gg, new THREE.ShaderMaterial({ uniforms: { uA: { value: tA }, uE, uN }, vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uA,uN; varying vec3 vP; ${SKY_GLSL} ${LIT}
    void main(){ vec2 q=(vP.xz-vec2(${CX.toFixed(1)},${CZ.toFixed(1)}))/${S.toFixed(1)}+.5; vec3 al; vec3 L=vec3(.105,.125,.185); float ins=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
      vec3 det=texture2D(uN,vP.xz*.35).rgb, d2=texture2D(uN,vP.xz*.021).rgb; al=texture2D(uA,q).rgb; float gr=smoothstep(.01,.05,al.g-al.r); al*=mix(.80+.4*det.g,.35+1.3*det.b*(.5+d2.r),gr);
      vec3 em=emi(vP.xz); vec3 c=al*(L*(1.4+gr*1.5)+em*(2.6+gr*1.6))+em*.018;
      if(ins<.5){ vec2 b=vP.xz/vec2(105.,82.); vec2 f=abs(fract(b)-.5); float s=max(smoothstep(.40,.5,f.x),smoothstep(.38,.5,f.y)); float n=hash1(floor(b+.5)); c=vec3(.030,.034,.055)+vec3(1.,.55,.22)*s*s*(.10+.30*n)*(.5+d2.g); }
      gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); }` }));
  g.add(ground);
  // ============ KO'L ============
  const ls = new THREE.Shape(); for (let i = 0; i <= 120; i++) { const [x, z] = lakePt(i / 120 * TAU, .3); i ? ls.lineTo(x, -z) : ls.moveTo(x, -z); }
  const lg = new THREE.ShapeGeometry(ls); lg.rotateX(-Math.PI / 2); lg.translate(0, -.35, 0);
  const water = new THREE.Mesh(lg, new THREE.ShaderMaterial({ depthWrite: false, uniforms: { uW: { value: waterN }, uT, uE, uF: { value: 1 } }, vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uW; uniform float uT; varying vec3 vP; ${SKY_GLSL} ${LIT}
    void main(){ vec3 V=normalize(vP-cameraPosition); vec2 p=vP.xz; vec3 n=(texture2D(uW,p*.045+uT*vec2(.012,.008)).xyz-.5)+(texture2D(uW,p*.12-uT*vec2(.018,.011)).xyz-.5)*.8; n=normalize(vec3(n.x*.55,1.,n.y*.55));
      float fr=.03+.97*pow(1.-max(dot(-V,n),0.),4.); vec3 r=reflect(V,n); r.y=abs(r.y); vec3 c=vec3(.004,.022,.060)+skyBase(r)*(fr*.9+.10);
      vec2 q=p+r.xz/max(r.y,.12)*2.2; c+=emi(q)*(.12+.65*fr); c+=vec3(.0,.09,.16)*(.35+.4*n.x);
      gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); }` })); water.renderOrder = 1; water.material.transparent = true; g.add(water);
  { const P = [], Q = []; for (let i = 0; i <= 120; i++) { const [x, z] = lakePt(i / 120 * TAU, .2); P.push([x, .12, z]); Q.push([x, z]); } glow.tube(P, .16, [2.2, 1.35, .62]);
    for (let i = 0; i < 120; i++) { const A = Q[i], B = Q[i + 1]; glow.quad([A[0], -.4, A[1]], [B[0], -.4, B[1]], [B[0], .1, B[1]], [A[0], .1, A[1]], [.5, .3, .15]); } }
  // ============ BINOLAR ============
  // oq panjarali osmono'par (3 pog'onali)
  const nst = { style: 2, lit: .30, cell: [2.6, 3.6], win: [.86, .84], wall: [.35, .4, .55], glow: [1, .65, .35] };
  f3(-10, 4, 18, 26, 136, 1); f3(8, 0, 20, 30, 166, 2); f3(-2, -10, 26, 14, 151, 3);
  function f3(x, z, w, d, h, s) { fx.box(NEST[0] + x, NEST[1] + z, w, d, 8, h, 0, { ...nst, seed: s * .37, h }); const X = NEST[0] + x, Z = NEST[1] + z; for (const sx of [-1, 1]) for (const sz of [-1, 1]) glow.tube([[X + sx * w / 2, 8, Z + sz * d / 2], [X + sx * w / 2, h + 1.5, Z + sz * d / 2]], .22, [.9, 1.0, 1.4]); glow.ledge([[X - w / 2, Z + d / 2], [X + w / 2, Z + d / 2], [X + w / 2, Z - d / 2], [X - w / 2, Z - d / 2]], h, .5, .1, [1.1, 1.2, 1.6], true); }
  glow.tube([[NEST[0] - 2.1, 10, NEST[1] + 17.2], [NEST[0] - 2.1, 136, NEST[1] + 17.2]], .3, [2.4, .4, .12]);
  glow.tube([[NEST[0] + 8, 166, NEST[1]], [NEST[0] + 8, 190, NEST[1]]], .3, [1.1, 1.2, 1.7]); lamps.push([NEST[0] + 8, 191, NEST[1], 1.8, .1, .1, 2.2, false]);
  fx.box(NEST[0], NEST[1], 50, 50, 0, 8, 0, { style: 0, seed: 4, lit: .8, cell: [4, 4], win: [.8, .75], wall: [.5, .33, .2], glow: [1.3, .75, .35] });
  // ko'k LED markaz
  fx.box(MALL[0], MALL[1], 72, 100, 0, 15, 0, { style: 5, seed: 8, lit: 1, cell: [6, 12], win: [.9, .8], wall: [.1, .08, .3], glow: [.4, .25, 1.2] });
  for (let i = 0; i < 24; i++) glow.quad([MALL[0] - 34, 15.1, MALL[1] - 47 + i * 4], [MALL[0] + 34, 15.1, MALL[1] - 47 + i * 4], [MALL[0] + 34, 15.1, MALL[1] - 46.8 + i * 4], [MALL[0] - 34, 15.1, MALL[1] - 46.8 + i * 4], [.25, .2, .9]);
  fx.box(MALL[0] - 6, MALL[1] - 26, 30, 26, 15, 82, 0, { style: 1, seed: 2, lit: 0, wall: [.02, .05, .2], glow: [.1, .3, 1] }); fx.box(MALL[0] - 12, MALL[1] + 28, 28, 24, 15, 58, 0, { style: 1, seed: 3, lit: 0, wall: [.02, .05, .2], glow: [.1, .3, 1] });
  // turar-joy halqasi: iliq yoritilgan
  const warmO = () => { const k = R(); return { style: 0, seed: R() * 40, lit: .26 + R() * .2, cell: [3.1 + R() * .6, 3.2], win: [.52 + R() * .15, .56], wall: k < .5 ? [.40, .22, .14] : k < .8 ? [.46, .33, .22] : [.34, .20, .17], glow: [1, .52 + R() * .1, .22] }; };
  for (let ringI = 0; ringI < 2; ringI++) { const r0 = PARK.r + 34 + ringI * 48, n = 34 + ringI * 8; for (let i = 0; i < n; i++) { const t = (i + R() * .15) / n * TAU, w = TAU * r0 / n * (.70 + R() * .12), h = (6 + (R() * 4 | 0) + ringI) * 3.2 + 1, x = CX + Math.cos(t) * r0, z = CZ + Math.sin(t) * r0, rot = Math.PI / 2 - t, o = warmO(); fx.box(x, z, w, 15, 0, h, rot, o);
    const c = Math.cos(rot), s = Math.sin(rot); for (const k of [-1, 0, 1]) { const X = k * w * .34, Z = -8.2; fx.box(x + X * c + Z * s, z - X * s + Z * c, w * .16, 2.4, 0, h + (k ? 0 : 2.2), rot, { ...o, seed: o.seed + k, lit: .5 }); }
    fx.box(x, z, w * .3, 6, h, h + 2.6, rot, { lit: 0, win: [0, 0], wall: [.12, .13, .18], glow: [.1, .1, .12] }); } }
  // minoralar va uzoq shahar
  const cool = () => ({ style: 0, seed: R() * 90, lit: .16 + R() * .24, cell: [2.8 + R() * 1.6, 3.3], win: [.66 + R() * .24, .62], wall: [.075 + R() * .06, .08 + R() * .05, .12 + R() * .05], glow: [.7, .45, .25] });
  let cnt = 0; while (cnt < 1150) { const t = R() * TAU, q = R(), r = 365 + q ** 1.6 * 1500, x = CX + Math.cos(t) * r, z = CZ + Math.sin(t) * r; const hi = R() < (r < 700 ? .34 : .10), h = hi ? 45 + R() * 75 : 14 + R() * 26, w = 18 + R() * 20; const gx = Math.round(x / 52.5) * 52.5 + 26, gz = Math.round(z / 41) * 41 + 20; if (Math.hypot(gx - CX, gz - CZ) < 352) continue; fx.box(gx, gz, w, 15 + R() * 14, 0, h, r < 600 ? (R() - .5) * .2 : 0, hi ? cool() : R() < .55 ? warmO() : cool()); if (hi && R() < .5) lamps.push([gx, h + 2, gz, 1.5, .08, .06, 1.4, false]); cnt++; }
  // teleminora silueti
  { const x = 330, z = 1050; for (const k of [0, 1, 2]) { const t = k / 3 * TAU; glow.tube([[x + Math.cos(t) * 48, 0, z + Math.sin(t) * 48], [x + Math.cos(t) * 5, 96, z + Math.sin(t) * 5]], 1.6, [.25, .42, 1.1]); } glow.tube([[x, 0, z], [x, 210, z]], 4, [.22, .35, 1.0]); glow.tube([[x, 210, z], [x, 375, z]], 1.5, [1.1, .25, .3]); for (const y of [97, 108, 220]) glow.tube([[x - 13, y, z], [x + 13, y, z]], 2.4, [1.5, 1.0, .5]); lamps.push([x, 378, z, 2, .1, .1, 5, false]); }
  // pavilyonlar
  for (const [x, z, r] of PAV) { fx.box(x, z, 15, 9, 0, 4.2, r, { style: 0, seed: x * .1, lit: .95, cell: [2.5, 4], win: [.9, .82], wall: [.35, .24, .15], glow: [1.2, .7, .3] }); fx.box(x, z, 18, 12, 4.2, 4.8, r, { lit: 0, win: [0, 0], wall: [.30, .36, .50], glow: [1, .6, .3] }); lampAt(x, z, 4, W1, 22, .2, false); }
  // uzoqdagi chiroqlar gilami
  for (let i = 0; i < 7000; i++) { const t = R() * TAU, r = 700 + R() ** .8 * 3100, k = R(); lamps.push([CX + Math.cos(t) * r, 3 + R() * 14 + (r > 2000 ? R() * 22 : 0), CZ + Math.sin(t) * r, ...(k < .72 ? [1, .6, .28] : k < .9 ? [1, .85, .65] : [.6, .8, 1]), .5 + R() * 1.0, false]); }
  tE.needsUpdate = true;
  // ============ DARAXTLAR ============
  const img = a.getImageData(0, 0, PX, PX).data, isGrass = (x, z) => { const u = ((x - CX) / S + .5) * PX | 0, v = ((z - CZ) / S + .5) * PX | 0; if (u < 0 || v < 0 || u >= PX || v >= PX) return false; const k = (v * PX + u) * 4; return img[k + 1] > img[k] + 14; };
  const variants = [0, 1, 2].map((v) => { const Q = rng(50 + v), P = [], N = [], U = [], I = [], B = []; const cl = []; for (let i = 0; i < 7; i++) { const t = Q() * TAU, y = Q(); cl.push([Math.cos(t) * .30 * (1 - y * .5), .50 + y * .36, Math.sin(t) * .30 * (1 - y * .5), .17 + Q() * .10]); } cl.push([0, .66, 0, .30]);
    for (const [x, y, z, r] of cl) for (let i = 0; i < 9; i++) { const t = Q() * TAU, c = Q() * 2 - 1, s = Math.sqrt(1 - c * c), n = new THREE.Vector3(Math.cos(t) * s, c, Math.sin(t) * s); const o = new THREE.Vector3(x, y, z).addScaledVector(n, r * .62); const ax = new THREE.Vector3(Q() - .5, Q() - .5, Q() - .5).normalize(), b = new THREE.Vector3().crossVectors(ax, n).normalize(), d = new THREE.Vector3().crossVectors(b, n).addScaledVector(n, (Q() - .5) * .7).normalize(); const k = r * .74, st = P.length / 3; for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = o.clone().addScaledVector(b, u * k).addScaledVector(d, w * k); P.push(q.x, q.y, q.z); const nn = q.clone().sub(new THREE.Vector3(0, .6, 0)).normalize(); N.push(nn.x, nn.y, nn.z); U.push(u * .5 + .5, w * .5 + .5); B.push(0); } I.push(st, st + 1, st + 2, st, st + 2, st + 3); }
    for (let k = 0; k < 5; k++) { const t = k / 5 * TAU, t2 = (k + 1) / 5 * TAU, st = P.length / 3; for (const [q, y, r] of [[t, 0, .03], [t2, 0, .03], [t2, .6, .014], [t, .6, .014]]) { P.push(Math.cos(q) * r, y, Math.sin(q) * r); N.push(Math.cos(q), 0, Math.sin(q)); U.push(0, 0); B.push(1); } I.push(st, st + 1, st + 2, st, st + 2, st + 3); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setAttribute('bark', new THREE.Float32BufferAttribute(B, 1)); G.setIndex(I); return G; });
  const tm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uL: { value: leaf }, uE, uT }, vertexShader: `attribute float bark; uniform float uT; varying vec2 vU; varying vec3 vN,vP,vE; varying float vB,vY,vH; ${LIT}
      void main(){ vec4 p=modelMatrix*instanceMatrix*vec4(position,1.); vec3 o=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; p.x+=sin(uT*1.1+o.x*.3+p.y*.5)*.06*position.y*2.; vP=p.xyz; vU=uv; vB=bark; vY=position.y; vH=fract(o.x*.37+o.z*.71); vN=normalize(mat3(instanceMatrix)*normal); vE=emi(mix(o.xz,p.xz,.7)+vN.xz*1.5); gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `uniform sampler2D uL; varying vec2 vU; varying vec3 vN,vP,vE; varying float vB,vY,vH; ${SKY_GLSL}
      void main(){ vec4 t=vB>.5?vec4(.8,.8,.8,1.):texture2D(uL,vU); if(t.a<.45) discard; vec3 al=vB>.5?vec3(.12,.08,.05):mix(vec3(.11,.24,.040),vec3(.25,.34,.06),vH)*(.45+.85*t.r);
      vec3 l=vec3(.17,.20,.27)*(.65+.55*vN.y)+vE*3.0*(1.05-.75*vY)*(.75-.35*vN.y); vec3 c=al*l*1.35*(.55+.7*smoothstep(.35,.95,vY+.25*vB)); gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); }` });
  const spots = []; let tr = 0; while (spots.length < 980 && tr++ < 40000) { const x = CX + (R() - .5) * 2 * PARK.r, z = CZ + (R() - .5) * 2 * PARK.r; if (CLEAR.some(([a, b, r]) => Math.hypot(x - a, z - b) < r) || !free(x, z, 3) || !isGrass(x, z) || !isGrass(x + 2, z) || !isGrass(x, z + 2) || !isGrass(x - 2, z - 2)) continue; if (z > 60 && z < 125 && Math.abs(x) < 62 && R() < .75) continue; const cl = Math.sin(x * .045 + 1) * Math.cos(z * .05) + R() * 1.3; if (cl < .5) continue; spots.push([x, z, 5.5 + R() * 5.5]); }
  for (let i = 0; i < 170; i++) { const t = i / 170 * TAU; for (const r of [PARK.r + 15]) spots.push([CX + Math.cos(t) * r, CZ + Math.sin(t) * r, 6 + R() * 3]); }
  const M = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  variants.forEach((G, v) => { const l = spots.filter((_, i) => i % 3 === v), m = new THREE.InstancedMesh(G, tm, l.length); l.forEach(([x, z, h], i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(x, 0, z), Q4.setFromAxisAngle(UP, R() * TAU), new THREE.Vector3(h * 1.02, h, h * 1.02)))); m.frustumCulled = false; g.add(m); });
  // ============ MASHINALAR ============
  const cg = carGeometry(), cm = new THREE.ShaderMaterial({ vertexColors: true, uniforms: { uE }, vertexShader: `varying vec3 vC,vN,vP,vI,vE; ${LIT} void main(){ vC=color; vI=instanceColor; vec4 p=instanceMatrix*vec4(position,1.); vP=p.xyz; vN=normalize(mat3(instanceMatrix)*normal); vE=emi(p.xz); gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `varying vec3 vC,vN,vP,vI,vE; ${SKY_GLSL} void main(){ vec3 n=normalize(vN),V=normalize(vP-cameraPosition); vec3 r=reflect(V,n); r.y=abs(r.y); float fr=.05+.6*pow(1.-max(dot(-V,n),0.),4.); vec3 c; if(vC.r>1.) c=vC; else { vec3 al=vC.b>.5?vI:vC; c=al*(vec3(.12,.14,.26)*(.6+.4*n.y)+vE*1.1)+skyBase(r)*fr; } gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); }` });
  const pal = [[.75, .76, .78], [.8, .8, .8], [.05, .05, .06], [.25, .27, .3], [.35, .04, .04], [.05, .1, .28], [.55, .56, .58]], NM = 74, cars = new THREE.InstancedMesh(cg, cm, parked.length + NM); cars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((parked.length + NM) * 3), 3); const col = new THREE.Color();
  parked.forEach(([x, z, r], i) => cars.setMatrixAt(i, M.makeRotationY(r).setPosition(x, 0, z))); for (let i = 0; i < cars.count; i++) cars.setColorAt(i, col.setRGB(...pal[R() * pal.length | 0]));
  const mov = Array.from({ length: NM }, (_, i) => ({ a: R() * TAU, d: i % 2 ? 1 : -1, l: (R() < .5 ? 2.4 : 5.9), v: 9 + R() * 5 })); cars.frustumCulled = false; g.add(cars);
  // yo'ldagi fara dog'lari
  const beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.5, 13).rotateX(-Math.PI / 2).translate(0, .06, 8.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vU; void main(){ float x=(vU.x-.5)*2.; gl_FragColor=vec4(vec3(1.,.9,.72)*.30*pow(max(0.,1.-x*x),2.)*pow(vU.y,2.)*smoothstep(1.,.9,vU.y),1.); }` }), NM); beam.frustumCulled = false; beam.renderOrder = 2; g.add(beam);
  upd.push((t) => { mov.forEach((c, i) => { const r = PARK.r + c.l * c.d, A = c.a + c.d * c.v * t / r; M.makeRotationY(-A + (c.d > 0 ? 0 : Math.PI)).setPosition(CX + Math.cos(A) * r, 0, CZ + Math.sin(A) * r); cars.setMatrixAt(parked.length + i, M); beam.setMatrixAt(i, M); }); cars.instanceMatrix.needsUpdate = beam.instanceMatrix.needsUpdate = true; });
  // ============ CHIROQ USTUNLARI ============
  const posts = lamps.filter((l) => l[7]), pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(.05, .08, 1, 6).translate(0, .5, 0), new THREE.MeshBasicMaterial({ color: 0x14151c }), posts.length); posts.forEach((l, i) => pm.setMatrixAt(i, M.makeScale(1, l[1], 1).setPosition(l[0], 0, l[2]))); pm.frustumCulled = false; g.add(pm);
  g.add(fx.mesh(fm), glow.mesh());
  return { group: g, lamps, update(t) { uT.value = t; fm.uniforms.uT.value = t; upd.forEach((f) => f(t)); }, facade: fm };
}
export function lampPoints(list, uH) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n); list.forEach((l, i) => { p.set([l[0], l[1], l[2]], i * 3); c.set([l[3], l[4], l[5]], i * 3); s[i] = l[6]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH },
    vertexShader: `attribute vec3 col; attribute float size; uniform float uH; varying vec3 vC; void main(){ vec4 v=viewMatrix*vec4(position,1.); float d=-v.z; float s=size*uH*projectionMatrix[1][1]*1.05/d; float m=max(uH/540.,1.); float k=min(1.,s/m); vC=col*(k*.8+.2)*exp(-d*.00045); v.xyz*=(1.-min(1.,.6/d)); gl_Position=projectionMatrix*v; gl_PointSize=clamp(s,m*1.5,uH*.12); }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*28.)*3.2+exp(-r*4.2)*.42*smoothstep(1.,.6,r); gl_FragColor=vec4(vC*a,1.); }` })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
function carGeometry() {
  const prof = [[-2.25, .3], [-2.3, .72], [-2.05, .92], [-1.5, .98], [-.9, 1.42], [.45, 1.45], [1.15, .98], [2.05, .82], [2.28, .6], [2.25, .3]]; const P = [], C = [], w = (y) => y > 1 ? .72 : .9; const put = (v, c) => { P.push(...v); C.push(...c); };
  const col = (i) => i === 3 || i === 5 ? [.02, .025, .035] : [.1, .1, 1];
  for (let i = 0; i < prof.length - 1; i++) { const [z, y] = prof[i], [z2, y2] = prof[i + 1], a = w(y), b = w(y2), c = col(i); for (const v of [[-a, y, z], [-b, y2, z2], [b, y2, z2], [-a, y, z], [b, y2, z2], [a, y, z]]) put(v, c); }
  for (const s of [-1, 1]) { const T = THREE.ShapeUtils.triangulateShape(prof.map((p) => new THREE.Vector2(...p)), []); for (const t of T) { const o = s > 0 ? [t[0], t[1], t[2]] : [t[0], t[2], t[1]]; const pp = o.map((k) => [s * w(prof[k][1]), prof[k][1], prof[k][0]]); const u = (pp[1][1] - pp[0][1]) * (pp[2][2] - pp[0][2]) - (pp[1][2] - pp[0][2]) * (pp[2][1] - pp[0][1]); if (u * s < 0) pp.reverse(); for (const v of pp) put(v, [.1, .1, 1]); }
    const q = [[-1.3, 1.02], [-.8, 1.36], [.38, 1.38], [.95, 1.02]].map(([z, y]) => [s * (w(y) + (y > 1.2 ? .015 : .19) - (y < 1.2 ? .10 : 0)), y, z]); const tri = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (const k of tri) put(q[k], [.02, .025, .035]); }
  const add = (cx, cy, cz, sx, sy, sz, c) => { const b = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed().attributes.position; for (let i = 0; i < b.count; i++) put([b.getX(i) + cx, b.getY(i) + cy, b.getZ(i) + cz], c); };
  for (const s of [-1, 1]) { add(s * .62, .70, 2.2, .36, .12, .12, [3.2, 2.9, 2.3]); add(s * .62, .78, -2.24, .40, .10, .1, [2.4, .05, .04]); for (const z of [-1.4, 1.42]) { const c = new THREE.CylinderGeometry(.33, .33, .22, 14).rotateZ(Math.PI / 2).toNonIndexed().attributes.position; for (let i = 0; i < c.count; i++) put([c.getX(i) + s * .82, c.getY(i) + .33, c.getZ(i) + z], [.02, .02, .025]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
