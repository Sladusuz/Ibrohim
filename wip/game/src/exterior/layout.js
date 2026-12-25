import { PHONE } from '../mobile.js';
// Hudud rejasi: yo'llar, yo'laklar, gulzorlar, chiroqlar, avtoturargoh. Niqob va yorug'lik kanvaslari shu yerda chiziladi.
import * as THREE from 'three';
import { LAKE, PARK, lakeR, rng } from '../config.js';
import { EMI } from './shared.js';

const TAU = Math.PI * 2, CX = PARK.x, CZ = PARK.z;
export const inLake = (x, z, m = 0) => { const dx = (x - LAKE.x) / (LAKE.rx + m), dz = (z - LAKE.z) / (LAKE.rz + m), r = Math.hypot(dx, dz); return r < lakeR(Math.atan2(dz, dx)); };
export const lakePt = (a, m = 0) => { const r = lakeR(a); return [LAKE.x + Math.cos(a) * r * (LAKE.rx + m), LAKE.z + Math.sin(a) * r * (LAKE.rz + m)]; };
export const NEST = [-138, -38], MALL = [-172, 92];
export const PAV = [[-70, 222, .15], [-38, 232, .05], [-4, 236, 0], [30, 231, -.1], [62, 220, -.25], [92, 150, 1.4], [84, 105, .5]];
// ko'rinish kameralari atrofida katta daraxt qo'ymaymiz
// kamera oldini to'sib qo'yadigan narsalar (ustun, daraxt) qo'yilmaydi
const CAMS = [[[25, 96], [-3, 20], 34, .24], [[72, 71], [-6, 33], 48, .30], [[62, 214], [-26, 118], 40, .24]];
export const blocksView = (x, z, extra = 0) => CAMS.some(([p, t, dist, ang]) => { const dx = x - p[0], dz = z - p[1], d = Math.hypot(dx, dz); if (d > dist) return false; if (d < 7 + extra) return true; const tx = t[0] - p[0], tz = t[1] - p[1]; return Math.acos((dx * tx + dz * tz) / (d * Math.hypot(tx, tz))) < ang + extra / d; });
export const CLEAR = [[70, 74, 15], [52, 60, 14], [62, 214, 13], [46, 198, 15], [25, 96, 17], [17, 78, 15], [9, 62, 12], [40, 84, 12]];

const arc = (x, z, r, a0, a1, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n; return [x + Math.cos(t) * r, z + Math.sin(t) * r]; });
export function podiumXZ(n = 180, s = 1) { const P = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), q = Math.sin(a), e = 2 / 4.2; const wob = 1 + .035 * Math.sin(a * 3 + 1) + .025 * Math.sin(a * 5); P.push([Math.sign(c) * Math.abs(c) ** e * 56 * wob * s, Math.sign(q) * Math.abs(q) ** e * 44 * wob * s]); } return P.reverse(); }

/** yo'l bo'ylab yoy uzunligi parametrizatsiyasi */
export class Track {
  constructor(pts, closed = false) {
    this.p = closed ? [...pts, pts[0]] : pts; this.closed = closed; this.s = [0];
    for (let i = 1; i < this.p.length; i++) this.s.push(this.s[i - 1] + Math.hypot(this.p[i][0] - this.p[i - 1][0], this.p[i][1] - this.p[i - 1][1]));
    this.length = this.s[this.s.length - 1];
  }
  /** out = [x, z, dx, dz]; off = o'ngga (yo'nalishga nisbatan) siljish */
  at(s, off = 0, out = [0, 0, 0, 0]) {
    const L = this.length; if (this.closed) s = ((s % L) + L) % L; else s = Math.min(L, Math.max(0, s));
    let a = 0, b = this.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m; }
    const p = this.p[a], q = this.p[b], l = this.s[b] - this.s[a] || 1, t = (s - this.s[a]) / l;
    let dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l;
    // burchaklarda silliq yo'nalish
    const tan = (i) => { const n = this.p.length; const i0 = this.closed ? (i - 1 + n - 1) % (n - 1) : Math.max(0, i - 1), i1 = this.closed ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1); const x = this.p[i1][0] - this.p[i0][0], z = this.p[i1][1] - this.p[i0][1], h = Math.hypot(x, z) || 1; return [x / h, z / h]; };
    const ta = tan(a), tb = tan(b); dx = ta[0] + (tb[0] - ta[0]) * t; dz = ta[1] + (tb[1] - ta[1]) * t; const h = Math.hypot(dx, dz) || 1; dx /= h; dz /= h;
    out[0] = p[0] + (q[0] - p[0]) * t - dz * off; out[1] = p[1] + (q[1] - p[1]) * t + dx * off; out[2] = dx; out[3] = dz; return out;
  }
  each(step, fn, off = 0) { const o = [0, 0, 0, 0]; for (let s = 0; s < this.length - step * .5; s += step) { this.at(s, off, o); fn(o[0], o[1], o[2], o[3], s); } }
  points(step, off = 0) { const P = []; const n = Math.max(2, Math.round(this.length / step)); const o = [0, 0, 0, 0]; for (let i = 0; i <= n; i++) { this.at(Math.min(this.length - 1e-4, i / n * this.length), off, o); P.push([o[0], o[1]]); } return P; }
}

export function buildLayout() {
  const R = rng(17);
  // ---------- yo'llar ----------
  const ring = new Track(arc(CX, CZ, PARK.r, 0, TAU, 220).slice(0, -1), true);
  const hrPts = podiumXZ(140, 1).map(([x, z]) => [x * 1.36, z * 1.42]); const hr = new Track(hrPts, true);
  // radial yo'l mehmonxona halqasining o'q chizig'idan boshlanadi (yo'lakka "toshib" chiqmaydi)
  let jx = 76; hrPts.forEach(([x, z], i) => { const [x2, z2] = hrPts[(i + 1) % hrPts.length]; if (x > 0 && (z - 6) * (z2 - 6) <= 0 && z2 !== z) jx = x + (x2 - x) * (6 - z) / (z2 - z); });
  const rad1 = new Track([[jx, 6], [160, 0], [238, 6]]), mouth = jx + 10.7, FIL = 4.5;
  // hr uchun "tashqariga" ishorasi
  const probe = hr.at(0, 1), OUT = Math.hypot(probe[0], probe[1]) > Math.hypot(...hr.at(0)) ? 1 : -1;
  const front = (x, z) => z > 0 && Math.abs(x) < 27;
  // ---------- yo'laklar ----------
  const paths = [arc(CX, CZ, 205, 0, TAU, 160), arc(CX, CZ, 165, -1.15, .55, 80), arc(CX, CZ, 165, 2.1, 4.1, 80), arc(120, -30, 34, 0, TAU, 50), arc(140, 60, 26, 0, TAU, 50), arc(60, -120, 26, 0, TAU, 50), arc(-60, -125, 22, 0, TAU, 50)];
  for (let i = 0; i < 11; i++) { const t = i / 11 * TAU + .28, p = []; for (let k = 0; k <= 14; k++) { const r = 74 + k / 14 * 160, w = t + .16 * Math.sin(k / 14 * 5 + i); p.push([Math.cos(w) * r * 1.02, 18 + Math.sin(w) * r + (r - 74) * .12]); } paths.push(p.filter(([x, z]) => !(z > 66 && z < 125 && Math.abs(x + 4) < 46))); }
  paths.push([[-4, 206], [-4, 285]]);
  const lake = arc(0, 0, 1, 0, TAU, 160).slice(0, -1).map((_, i) => lakePt(i / 160 * TAU, 6));
  // kirish bog'i: hovuzga olib boruvchi xiyobon va ko'ndalang sayrgoh
  const alley = [[-4, 70], [-4, 122]], plaza = [16.6, 80.4, 3.6], promenade = [[-52, 82.5], [-30, 85.5], [-4, 85.5], [12, 87], [30, 86], [50, 84]];
  // gulzorlar: [x, z, rx, rz, burchak]
  const beds = [
    [12.5, 75.5, 5.2, 2.1, -.08], [27, 75, 4.6, 2.0, .1], [-16, 75.5, 6.5, 2.2, 0], [40, 74, 3.5, 1.7, .3],
    [-12.5, 95, 1.8, 7, 0], [4.5, 101, 1.8, 7, 0], [-12.5, 112, 1.6, 4.5, 0], [4.5, 116, 1.6, 4, 0],
    [-27, 92, 5, 3, .4], [23, 100, 4, 2.6, -.5], [-40, 74, 4, 2, .2],
  ];
  // ---------- avtoturargoh ----------
  const parked = [], bayLines = [];
  hr.each(3.0, (x, z, dx, dz) => {
    if (front(x, z) || Math.hypot(x - 70, z - 74) < 17 || (x > 62 && Math.abs(z - 6) < 11)) return;
    const nx = -dz * OUT, nz = dx * OUT, X = x + nx * 7.7, Z = z + nz * 7.7;
    bayLines.push([X - dx * 1.5, Z - dz * 1.5, nx, nz, 5.0]);
    if (R() < .62) parked.push({ x: X + nx * (R() - .5) * .3, z: Z + nz * (R() - .5) * .3, ry: Math.atan2(nx, nz) + (R() < .65 ? Math.PI : 0) + (R() - .5) * .05 });
  });
  // ---------- kanvaslar ----------
  const N = PHONE ? 1536 : 3072, S = EMI.S;
  const mk = (n, bg = '#000') => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = bg; x.fillRect(0, 0, n, n); x.setTransform(n / S, 0, 0, n / S, n / 2 - CX * n / S, n / 2 - CZ * n / S); x.lineJoin = x.lineCap = 'round'; return [c, x]; };
  const [cA, a] = mk(N), [cB, b] = mk(N), [cE, e] = mk(1024);
  const COL = { grass: ['#000', '#000'], asphalt: ['#f00', '#000'], paving: ['#0f0', '#000'], cobble: ['#00f', '#000'], granite: ['#000', '#f00'], soil: ['#000', '#0f0'] };
  const poly = (c, P, close) => { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (close) c.closePath(); };
  const both = (fn) => { fn(a, 0); fn(b, 1); };
  const line = (kind, P, w, close = false, cap = 'round') => both((c, i) => { c.lineCap = cap; c.strokeStyle = COL[kind][i]; c.lineWidth = w; poly(c, P, close); c.stroke(); c.lineCap = 'round'; });
  const area = (kind, P) => both((c, i) => { c.fillStyle = COL[kind][i]; poly(c, P, true); c.fill(); });
  const rect = (kind, x, z, w, h, rot = 0) => both((c, i) => { c.save(); c.translate(x, z); c.rotate(rot); c.fillStyle = COL[kind][i]; c.fillRect(-w / 2, -h / 2, w, h); c.restore(); });
  const ell = (kind, x, z, rx, rz, rot) => both((c, i) => { c.fillStyle = COL[kind][i]; c.beginPath(); c.ellipse(x, z, rx, rz, rot, 0, TAU); c.fill(); });

  for (const p of paths) if (p.length > 1) line('cobble', p, 3.6);
  line('paving', lake, 9.5, true);
  // binolar oldidagi trotuar
  line('paving', arc(CX, CZ, PARK.r + 19.5, 0, TAU, 240), 15, true);
  // shahar halqasi va radial yo'llar
  line('paving', ring.p, 24, true);
  line('paving', rad1.p, 14, false, 'butt');
  // mehmonxona halqasi
  line('paving', hr.p, 17, true);
  line('paving', hr.points(3, OUT * 6), 15, true);
  area('granite', hr.p);
  line('paving', alley, 9, false, 'butt'); line('paving', promenade, 3.4); ell('paving', plaza[0], plaza[1], plaza[2], plaza[2] * .8, 0); line('paving', [[16.6, 80], [16, 70]], 2);
  line('cobble', [[29, 71], [31, 78], [33, 86], [38, 96], [50, 108]], 2.4);
  line('paving', [[2, 70.5], [50, 70.5]], 3.4); line('paving', [[-50, 70.5], [-10, 70.5]], 3.4);
  for (const [x, z] of [NEST, MALL]) { const w = x === MALL[0] ? 92 : 62, h = x === MALL[0] ? 116 : 62; rect('granite', x, z, w, h); }
  for (const [x, z, r] of PAV) rect('paving', x, z, 22, 16, -r);
  line('asphalt', ring.p, 17, true);
  line('asphalt', rad1.p, 9, false, 'butt');
  // turargoh asfalti (tashqi tomonda), old tomonda faqat yo'l
  { const P = []; hr.each(2.5, (x, z, dx, dz) => { const o = front(x, z) ? 1.5 : 6.2; P.push([x - dz * OUT * o, z + dx * OUT * o]); }); line('asphalt', P, 9, true); }
  line('asphalt', hr.p, 9.2, true);
  // chorrahaning yumaloqlangan burchaklari
  for (const k of [-1, 1]) both((c, i) => { c.fillStyle = COL.asphalt[i]; const z = 6 + k * 4.45; c.beginPath(); c.moveTo(mouth - .4, z - k * .1); c.lineTo(mouth - .4, z + k * FIL); c.lineTo(mouth, z + k * FIL); c.quadraticCurveTo(mouth, z, mouth + FIL, z); c.lineTo(mouth + FIL, z - k * .1); c.closePath(); c.fill(); });
  // kirish oldidagi tushirish maydonchasi (soyabon osti)
  rect('granite', 0, 51.5, 44, 12.5);
  for (const [x, z, rx, rz, rot] of beds) ell('soil', x, z, rx, rz, rot);

  // ---------- chiroqlar ----------
  const lamps = [], posts = [];
  const pool = (x, z, c, r, k = 1) => { const q = e.createRadialGradient(x, z, 0, x, z, r); const s = c.map((v) => Math.min(255, v * 235 * k | 0)).join(','); q.addColorStop(0, `rgba(${s},.9)`); q.addColorStop(.28, `rgba(${s},.42)`); q.addColorStop(1, `rgba(${s},0)`); e.fillStyle = q; e.fillRect(x - r, z - r, r * 2, r * 2); };
  e.globalCompositeOperation = 'lighter';
  const W1 = [1, .66, .30], W2 = [1, .78, .50], WHITE = [1, .84, .62];
  const lampAt = (x, z, type, ry = 0) => {
    const T = { park: [3.55, W1, 9, .8, .7], road: [8.2, WHITE, 19, 1.1, 1], avenue: [5.0, W1, 12, .95, .85], lantern: [3.25, W1, 10, .8, .9] }[type];
    const [h, c, r, size, k] = T;
    if (type === 'road') { const hx = x + Math.sin(ry) * 1.7, hz = z + Math.cos(ry) * 1.7; lamps.push([hx, h - .12, hz, ...c, size, true]); pool(hx, hz, c, r, k); }
    else if (type === 'lantern') { for (const s of [-.4, .4]) lamps.push([x + Math.cos(ry) * s, h, z - Math.sin(ry) * s, ...c, size * .55, true]); pool(x, z, c, r, k); }
    else { lamps.push([x, h, z, ...c, size, true]); pool(x, z, c, r, k); }
    posts.push({ x, z, type, ry });
  };
  const free = (x, z, m = 0) => !inLake(x, z, m) && !(Math.abs(x) < 80 + m && Math.abs(z) < 66 + m) && !(Math.abs(x - NEST[0]) < 32 + m && Math.abs(z - NEST[1]) < 32 + m) && !(Math.abs(x - MALL[0]) < 47 + m && Math.abs(z - MALL[1]) < 59 + m) && Math.hypot(x - CX, z - CZ) < PARK.r - 14 - m;
  const nearCam = (x, z) => blocksView(x, z);
  for (const p of paths) if (p.length > 1) new Track(p).each(14.5, (x, z, dx, dz) => { const X = x + dz * 2.7, Z = z - dx * 2.7; if (free(X, Z, 2) && !nearCam(X, Z) && !(Z > 66 && Z < 126 && Math.abs(X + 4) < 50)) lampAt(X, Z, 'park'); });
  ring.each(24, (x, z, dx, dz) => { for (const s of [-1, 1]) lampAt(x - dz * 9.6 * s, z + dx * 9.6 * s, 'road', Math.atan2(dz * s, -dx * s)); });
  rad1.each(22, (x, z) => { if (x > 92) lampAt(x, z - 5.6, 'road', 0); });
  hr.each(13, (x, z, dx, dz) => { const o = front(x, z) ? 6.2 : 11.6; const X = x - dz * OUT * o, Z = z + dx * OUT * o; if (!nearCam(X, Z) && !(Z > 40 && Math.abs(X) < 12)) lampAt(X, Z, 'avenue'); });
  for (const x of [-10.2, 2.2]) for (let z = 77; z <= 119; z += 14) lampAt(x, z, 'lantern', Math.PI / 2);
  for (const [x, z, ry] of [[-23, 83, 0], [19.5, 71.8, 0], [36.5, 82, 0], [-38, 80.5, 0], [44, 71.5, 0]]) lampAt(x, z, 'lantern', ry);
  new Track(lake, true).each(17, (x, z, dx, dz) => { if (!nearCam(x, z)) { const X = x + dz * 4.2, Z = z - dx * 4.2, out = inLake(X, Z, 3) ? -1 : 1; lampAt(x + dz * 4.2 * out, z - dx * 4.2 * out, 'park'); } });
  // hovuz chetidagi past chiroqlar (ustunsiz)
  for (let i = 0; i < 64; i++) { const [x, z] = lakePt(i / 64 * TAU, 1.3); lamps.push([x, .42, z, ...W2, .42, false]); pool(x, z, W2, 6, .5); }
  // mehmonxona va binolar atrofidagi nur
  { const q = e.createRadialGradient(0, 0, 40, 0, 0, 80); q.addColorStop(0, 'rgba(255,150,64,.55)'); q.addColorStop(1, 'rgba(255,150,64,0)'); e.fillStyle = q; e.fillRect(-90, -90, 180, 180); }
  for (const [x, z, r, c] of [[MALL[0], MALL[1], 78, '255,170,96'], [NEST[0], NEST[1], 60, '255,150,80']]) { const q = e.createRadialGradient(x, z, 25, x, z, r); q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(1, `rgba(${c},0)`); e.fillStyle = q; e.fillRect(x - r, z - r, r * 2, r * 2); }
  // kirish soyaboni ostidagi iliq yorug'lik
  for (const x of [-9, 0, 9]) pool(x, 50, [1, .72, .42], 13, .5);
  pool(0, 45, [1, .7, .4], 10, .65);
  for (const [x, z] of PAV) pool(x, z, W1, 20, .5);
  // do'kon vitrinalaridan trotuarga tushayotgan nur
  for (let i = 0; i < 300; i++) { const t = i / 300 * TAU, r = PARK.r + 25; pool(CX + Math.cos(t) * r, CZ + Math.sin(t) * r, [1, .68, .36], 5.5, .42); }
  // o't bormi?
  // to'liq ImageData nusxalari xotirada qolmasligi uchun faqat bitta baytli niqob saqlanadi
  const grassMask = new Uint8Array(N * N);
  { const dA = a.getImageData(0, 0, N, N).data, dB = b.getImageData(0, 0, N, N).data; for (let i = 0, k = 0; i < grassMask.length; i++, k += 4) grassMask[i] = dA[k] + dA[k + 1] + dA[k + 2] + dB[k] + dB[k + 1] < 60 ? 1 : 0; }
  const cell = (x, z) => { const u = Math.floor(((x - CX) / S + .5) * N), v = Math.floor(((z - CZ) / S + .5) * N); return u < 0 || v < 0 || u >= N || v >= N ? -1 : v * N + u; };
  const isGrass = (x, z) => { const k = cell(x, z); return k >= 0 && grassMask[k] === 1; };
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; return t; };
  const tA = tex(cA), tB = tex(cB), tE = tex(cE);
  if (PHONE) for (const [t, c] of [[tA, cA], [tB, cB]]) t.onUpdate = () => { c.width = c.height = 1; t.onUpdate = null; }; // GPU ga o'tgach kanvas bo'shatiladi tE.colorSpace = THREE.SRGBColorSpace;
  return { R, ring, hr, rad1, mouth, FIL, OUT, front, paths, lake, alley, plaza, promenade, beds, parked, bayLines, lamps, posts, tA, tB, tE, isGrass, free, nearCam };
}
