import { PHONE } from '../mobile.js';
// Hudud rejasi: haqiqiy Toshkent City (public/city/tashkent.json, OpenStreetMap) - yo'llar, yo'laklar, suv, bog', binolar.
// Shu yerda o'qiladi, fazoviy indeks va yorug'lik / maysa niqoblari tayyorlanadi.
import * as THREE from 'three';
import { rng } from '../config.js';
import { EMI } from './shared.js';

const TAU = Math.PI * 2;
export const pairs = (a) => { const P = []; for (let i = 0; i < a.length; i += 2) P.push([a[i], a[i + 1]]); return P; };
/** (x,z) tekisligida ishorali yuza; manfiy = Facades kutgan yo'nalish (normal tashqariga) */
export const signedArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const bbox = (p) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); } return [x0, z0, x1, z1]; };

/** bir xil katakli fazoviy indeks */
function grid(cell = 24) {
  const m = new Map(), key = (i, j) => i * 100003 + j;
  return {
    add(x0, z0, x1, z1, v) { for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const k = key(i, j); if (!m.has(k)) m.set(k, []); m.get(k).push(v); } },
    at(x, z) { return m.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []; },
  };
}
/** kesmalar to'plami: near(x,z) = eng yaqin kesma chetigacha masofa (manfiy = ustida) */
function segIndex(lines, reach = 14) {
  const g = grid();
  lines.forEach((l, li) => { for (let i = 0; i < l.pts.length - 1; i++) { const [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1], r = l.w / 2 + reach; g.add(Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r, [ax, az, bx, bz, l.w / 2, li]); } });
  const out = { d: 1e9, li: -1, dx: 0, dz: 0, px: 0, pz: 0 };
  return (x, z, skip = -1) => {
    out.d = 1e9; out.li = -1;
    for (const [ax, az, bx, bz, hw, li] of g.at(x, z)) {
      if (li === skip) continue;
      const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz) - hw;
      if (d < out.d) { const l = Math.sqrt(L); out.d = d; out.li = li; out.dx = dx / l; out.dz = dz / l; out.px = px; out.pz = pz; }
    }
    return out;
  };
}
function polyIndex(polys) {
  const g = grid(40); polys.forEach((p) => { const b = bbox(p); g.add(...b, p); });
  return (x, z) => g.at(x, z).some((p) => inPoly(p, x, z));
}

export async function loadCity() {
  const r = await fetch(`${import.meta.env.BASE_URL}city/tashkent.json`);
  if (!r.ok) throw new Error(`tashkent.json: ${r.status}`);
  return r.json();
}

// ko'rinish kameralari oldini to'sib qo'yadigan narsalar (ustun, daraxt) qo'yilmaydi: [kamera, nishon, masofa, burchak]
const CAMS = [[[27, 92], [-4, 30], 40, .26], [[96, 69], [0, 57], 55, .42]];
export const blocksView = (x, z, extra = 0) => CAMS.some(([p, t, dist, ang]) => { const dx = x - p[0], dz = z - p[1], d = Math.hypot(dx, dz); if (d > dist) return false; if (d < 7 + extra) return true; const tx = t[0] - p[0], tz = t[1] - p[1]; return Math.acos(Math.max(-1, Math.min(1, (dx * tx + dz * tz) / (d * Math.hypot(tx, tz))))) < ang + extra / d; });

/** mehmonxona podiumi: orqa tomoni qisqa (savdo markazi bilan orasida o'tish joyi qolsin) */
export function podiumXZ(n = 180, s = 1) { const P = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), q = Math.sin(a), e = 2 / 4.2; const wob = 1 + .035 * Math.sin(a * 3 + 1) + .025 * Math.sin(a * 5); P.push([Math.sign(c) * Math.abs(c) ** e * 56 * wob * s, Math.sign(q) * Math.abs(q) ** e * (q < 0 ? 30 : 44) * wob * s]); } return P.reverse(); }

/** svetofor navbati (bitta umumiy sikl, 20 s): 0-guruh 0..8 s, 1-guruh 10..18 s yashil */
export const signalGroup = (dx, dz) => (Math.abs(dz) > Math.abs(dx) ? 1 : 0);
export const isGreen = (group, t) => { const p = ((t % 20) + 20) % 20; return group ? p >= 10 && p < 18 : p < 8; };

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

/** kirish oldidagi gulzorlar: [x, z, rx, rz] */
export const BEDS = [[-35, 48.5, 6, 2], [35, 48.5, 6, 2], [-47, 45, 3, 2], [47, 45, 3, 2]];
/** mehmonxona oldidagi mashina tushirish yo'lagi (haqiqiy ko'chadan kirib chiqadi) */
export const DRIVEWAY = [[-50, 66], [-40, 63], [-30, 56], [-20, 52.6], [20, 52.6], [30, 56], [40, 63], [50, 66]];

export function buildLayout(data) {
  const R = rng(17);
  const roads = data.roads.map((r) => { const pts = pairs(r.p), tr = new Track(pts); return { ...r, pts, tr, len: tr.length }; }).filter((r) => r.len > 1);
  const paths = data.paths.map((p) => ({ ...p, pts: pairs(p.p) }));
  const areas = {}; for (const [k, list] of Object.entries(data.areas)) areas[k] = list.map((a) => ({ o: pairs(a.o), i: (a.i || []).map(pairs) }));
  const buildings = data.buildings.map((b) => ({ ...b, pts: pairs(b.p), holes: (b.i || []).map(pairs) }));
  const waters = [...(areas.water || []), ...(areas.pool || [])];
  const fountain = data.fountain || { x: -285, z: -95, r: 30, half: 45, a: 0 };
  const lakeArea = waters.reduce((a, w) => (!a || Math.abs(signedArea(w.o)) > Math.abs(signedArea(a.o)) ? w : a), null);

  const roadNear = segIndex(roads), pathNear = segIndex(paths);
  const inWater = polyIndex(waters.map((w) => w.o));
  const inBuilding = polyIndex(buildings.filter((b) => !b.y).map((b) => b.pts));
  const inPlot = (x, z, m = 0) => x > -60 - m && x < 60 + m && z > -40 - m && z < 60 + m;
  const driveNear = segIndex([{ pts: DRIVEWAY, w: 5.4 }]);
  /** daraxt / jihoz qo'yish mumkinmi */
  const free = (x, z, m = 0) => !inPlot(x, z, m) && roadNear(x, z).d > m && pathNear(x, z).d > m * .6 && !inWater(x, z) && !inBuilding(x, z) && !inBuilding(x + m, z) && !inBuilding(x - m, z) && !inBuilding(x, z + m) && !inBuilding(x, z - m) && driveNear(x, z).d > m;

  // ---------- maysa niqobi (bitta bayt / piksel, faqat CPU) ----------
  const N = PHONE ? 1536 : 2048, S = EMI.S;
  const mk = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.setTransform(n / S, 0, 0, n / S, n / 2 - EMI.CX * n / S, n / 2 - EMI.CZ * n / S); x.lineJoin = x.lineCap = 'round'; return [c, x]; };
  const trace = (c, P) => { P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); };
  const fill = (c, o, holes = []) => { c.beginPath(); trace(c, o); c.closePath(); for (const h of holes) { trace(c, h); c.closePath(); } c.fill('evenodd'); };
  const stroke = (c, P, w) => { c.lineWidth = w; c.beginPath(); trace(c, P); c.stroke(); };
  const grassMask = new Uint8Array(N * N);
  { const [c, g] = mk(N);
    g.fillStyle = '#fff'; for (const a of [...(areas.park || []), ...(areas.grass || [])]) fill(g, a.o, a.i);
    g.fillStyle = g.strokeStyle = '#000';
    for (const k of ['plaza', 'parking', 'pitch', 'water', 'pool']) for (const a of areas[k] || []) fill(g, a.o, a.i);
    for (const p of paths) stroke(g, p.pts, p.w + .7); for (const r of roads) stroke(g, r.pts, r.w + (r.c >= 1 ? 6.6 : .8));
    for (const w of waters) { g.beginPath(); trace(g, w.o); g.closePath(); g.lineWidth = 1.6; g.stroke(); }
    for (const b of buildings) if (!b.y) fill(g, b.pts);
    g.fillRect(-60, -40, 119, 100);
    const d = g.getImageData(0, 0, N, N).data; for (let i = 0; i < grassMask.length; i++) grassMask[i] = d[i * 4] > 200 ? 1 : 0; c.width = c.height = 1; }
  const isGrass = (x, z) => { const u = Math.floor(((x - EMI.CX) / S + .5) * N), v = Math.floor(((z - EMI.CZ) / S + .5) * N); return u >= 0 && v >= 0 && u < N && v < N && grassMask[v * N + u] === 1; };

  // ---------- chiroqlar ----------
  const [cE, e] = mk(PHONE ? 1024 : 1536);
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
  const near = (x, z) => Math.hypot(x, z);
  const taken = grid(12);
  const spaced = (x, z, d) => { if (taken.at(x, z).some((q) => Math.hypot(q[0] - x, q[1] - z) < d)) return false; taken.add(x - d, z - d, x + d, z + d, [x, z]); return true; };
  // ko'cha chiroqlari: haqiqiy yo'llarning ikki chetida
  for (const [i, r] of roads.entries()) {
    if (r.c < 1) continue;
    r.tr.each(31, (x, z, dx, dz) => {
      for (const s of [-1, 1]) {
        if (r.ow && s < 0 && r.w < 12) continue;
        const o = r.w / 2 + .9, X = x - dz * o * s, Z = z + dx * o * s;
        if (near(X, Z) > (r.c >= 2 ? 1000 : 520) || roadNear(X, Z, i).d < .6 || inBuilding(X, Z) || inWater(X, Z) || inPlot(X, Z) || blocksView(X, Z) || !spaced(X, Z, 14)) continue;
        lampAt(X, Z, 'road', Math.atan2(dz * s, -dx * s));
      }
    });
  }
  // bog' va yo'lak chiroqlari
  for (const p of paths) {
    if (p.k === 'side' || p.k === 'cycle' || p.pts.length < 2) continue;
    new Track(p.pts).each(19, (x, z, dx, dz) => {
      const o = p.w / 2 + .5, X = x - dz * o, Z = z + dx * o;
      if (near(X, Z) > 520 || roadNear(X, Z).d < 1 || inBuilding(X, Z) || inWater(X, Z) || inPlot(X, Z, 4) || blocksView(X, Z) || !spaced(X, Z, 11)) return;
      lampAt(X, Z, 'park');
    });
  }
  // hovuz chetidagi past chiroqlar (ustunsiz)
  if (lakeArea) new Track(lakeArea.o, true).each(7, (x, z) => { lamps.push([x, .42, z, ...W2, .42, false]); pool(x, z, W2, 6, .5); });
  // mehmonxona maydoni
  for (const x of [-52, -40, -28, 28, 40, 52]) { lampAt(x, 46 + (Math.abs(x) > 34 ? 8 : 10), 'avenue'); }
  for (const x of [-57, 57]) for (let z = -30; z <= 30; z += 15) lampAt(x, z, 'avenue');
  for (const [x, z] of [[-17.5, 57], [17.5, 57]]) lampAt(x, z, 'lantern');
  for (const x of [-9, 0, 9]) pool(x, 50, [1, .72, .42], 13, .5);
  pool(0, 45, [1, .7, .4], 10, .65);
  // binolar atrofidagi vitrina va fasad nuri
  { const q = e.createRadialGradient(0, 0, 40, 0, 0, 80); q.addColorStop(0, 'rgba(255,150,64,.55)'); q.addColorStop(1, 'rgba(255,150,64,0)'); e.fillStyle = q; e.fillRect(-90, -90, 180, 180); }
  for (const b of buildings) {
    if (b.y || near(...b.pts[0]) > 620 || b.k === 'small' || b.k === 'roof') continue;
    e.strokeStyle = b.k === 'mall' ? 'rgba(255,176,104,.16)' : b.k === 'apt' ? 'rgba(255,170,96,.07)' : 'rgba(255,170,96,.10)'; e.lineJoin = 'round';
    for (const w of [11, 6, 3]) { e.lineWidth = w; e.beginPath(); trace(e, b.pts); e.closePath(); e.stroke(); }
  }
  const tE = new THREE.CanvasTexture(cE); tE.flipY = false; tE.anisotropy = 8; tE.colorSpace = THREE.SRGBColorSpace;

  return { R, data, beds: BEDS, roads, paths, areas, buildings, waters, lakeArea, fountain, roadNear, pathNear, inWater, inBuilding, inPlot, free, isGrass, lamps, posts, tE };
}
