import * as THREE from 'three';
// Tashqi muhit: haqiqiy Toshkent City (OpenStreetMap) - yer, ko'chalar, suv, bog', binolar, mashinalar, odamlar.
import { rng } from './config.js';
import { PHONE } from './mobile.js';
import { Facades, facadeMaterial, reflectionTexture } from './facade.js';
import { Glow } from './hotel.js';
import { uniforms, makeEnvironment, makeStreetEnvironment } from './exterior/shared.js';
import { loadAll, failed, textures } from './exterior/assets.js';
import { loadCity, buildLayout, signedArea, inPoly } from './exterior/layout.js';
import { buildGround, GROUND_TEX } from './exterior/ground.js';
import { buildLights } from './exterior/lights.js';
import { buildVegetation, VEG_IDS } from './exterior/vegetation.js';
import { buildTraffic, CAR_IDS } from './exterior/traffic.js';
import { buildAnimals, ANIMAL_IDS } from './exterior/animals.js';
import { buildFurniture, PROP_IDS } from './exterior/furniture.js';
import { buildEntrance, ENTRANCE_TEX, ENTRANCE_IDS } from './exterior/entrance.js';
import { buildGrass } from './exterior/grass.js';
import { buildBuildings, BUILD_TEX } from './exterior/buildings.js';
import { buildPeople, PEOPLE_IDS } from './exterior/people.js';
import { buildExtras } from './exterior/extras.js';
import { buildLandmarks } from './exterior/landmarks.js';
import { MALLGATE } from './exterior/buildings.js';
const TAU = Math.PI * 2;

export async function buildCity({ noise, waterN, renderer }) {
  const g = new THREE.Group(), R = rng(11), glow = new Glow(), fx = new Facades(), fm = facadeMaterial(), upd = [];
  fm.uniforms.uN.value = noise;
  const msg = typeof document !== 'undefined' ? document.querySelector('#loadmsg') : null, msg0 = msg?.textContent;
  const ids = [...new Set([...VEG_IDS, ...CAR_IDS, ...ANIMAL_IDS, ...PROP_IDS, ...PEOPLE_IDS, ...ENTRANCE_IDS])];
  const [data] = await Promise.all([loadCity(), loadAll(ids, { ...GROUND_TEX, ...ENTRANCE_TEX, ...BUILD_TEX }, (n, total) => { if (msg) msg.textContent = `Toshkent City tayyorlanmoqda… ${Math.round(n / total * 100)}%`; })]);
  if (msg) msg.textContent = msg0;
  if (failed.length) console.warn('yuklanmagan resurslar:', failed.join(', '));
  makeEnvironment(renderer);
  makeStreetEnvironment(renderer, reflectionTexture());
  const L = buildLayout(data), lamps = L.lamps;
  uniforms.uE.value = L.tE;
  fm.uniforms.uStone.value = textures.get('stone_c');
  g.add(buildLights());
  const part = (name, fn) => { try { return fn(); } catch (e) { console.error(`tashqi qism yaratilmadi: ${name}`, e); return null; } };
  const ground = part('yer', () => buildGround(L, noise, waterN));
  const veg = part('o\'simliklar', () => buildVegetation(renderer, L));
  const cars = part('mashinalar', () => buildTraffic(L));
  const animals = part('hayvonlar', () => buildAnimals(L));
  const props = part('jihozlar', () => buildFurniture(L));
  const entrance = part('kirish', () => buildEntrance());
  const grass = part('maysa', () => buildGrass(L, noise));
  for (const x of [ground, veg, cars, animals, props, entrance]) if (x) g.add(x.isGroup ? x : x.group);
  if (grass) g.add(grass.mesh);
  if (entrance) lamps.push(...entrance.warm);

  // ============ BINOLAR: haqiqiy kontur va balandliklar ============
  const pick = (a, k) => a[Math.abs(k) % a.length];
  const dark = { lit: 0, win: [0, 0], glow: [0, 0, 0] };
  const WARM = [[.46, .37, .26], [.44, .43, .44], [.36, .20, .13], [.52, .40, .26], [.30, .29, .31], [.55, .50, .42]];
  const centroid = (p) => p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]);
  const wind = (p, neg) => ((signedArea(p) < 0) === neg ? p : p.slice().reverse());
  /** kontur d metr tashqariga (manfiy - ichkariga) */
  const offset = (p, d) => p.map((q, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    const n1 = [-(q[1] - a[1]), q[0] - a[0]], n2 = [-(b[1] - q[1]), b[0] - q[0]], l1 = Math.hypot(...n1) || 1, l2 = Math.hypot(...n2) || 1;
    const x = n1[0] / l1 + n2[0] / l2, z = n1[1] / l1 + n2[1] / l2, k = d * 2 / Math.max(.6, x * x + z * z);
    return [q[0] + x * k, q[1] + z * k];
  });
  const solid = (pts, holes, y0, y1, o, opt = {}) => {
    fx.prism(pts, y0, y1, o, { ...opt, roof: !holes.length && opt.roof !== false });
    if (!holes.length) return;
    for (const h of holes) fx.prism(h, y0, y1, o, { roof: false });
    // hovlili tom: uchburchaklash teshiklar bilan
    const v = (l) => l.map((q) => new THREE.Vector2(q[0], q[1])), all = [pts, ...holes].flat(), s = fx.p.length / 3, ro = { style: 0, seed: 0, lit: 0, cell: [3, 3], win: [0, 0], wall: o.wall, glow: [0, 0, 0], h: y1 - y0 };
    for (const q of all) fx._v(q[0], y1, q[1], 0, 1, 0, 0, 0, ro);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v(pts), holes.map(v))) { const cr = (all[b][0] - all[a][0]) * (all[c][1] - all[a][1]) - (all[b][1] - all[a][1]) * (all[c][0] - all[a][0]); cr > 0 ? fx.i.push(s + a, s + c, s + b) : fx.i.push(s + a, s + b, s + c); }
  };
  /** tomdagi texnik jihozlar */
  const roofKit = (pts, h, n) => {
    const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]), w = Math.max(...xs) - Math.min(...xs), d = Math.max(...zs) - Math.min(...zs), c = centroid(pts);
    for (let i = 0, k = 0; i < n * 4 && k < n; i++) { const x = c[0] + (R() - .5) * w * .7, z = c[1] + (R() - .5) * d * .7, bw = 1.5 + R() * Math.min(4, w * .1), bd = 1.5 + R() * Math.min(4, d * .1);
      if (!inPoly(pts, x - bw / 2, z - bd / 2) || !inPoly(pts, x + bw / 2, z + bd / 2) || !inPoly(pts, x - bw / 2, z + bd / 2) || !inPoly(pts, x + bw / 2, z - bd / 2)) continue;
      k++; fx.box(x, z, bw, bd, h, h + .8 + R() * 1.8, 0, { ...dark, wall: [.14 + R() * .12, .15 + R() * .12, .18 + R() * .12] }); }
  };
  const parapet = (pts, h, col, ph = 1) => fx.prism(offset(pts, .25), h - .3, h + ph, { ...dark, wall: col }, { roof: false });
  const columns = (pts, h, step, out, size, col) => {
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < step) continue; const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, rot = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let k = 0, n = Math.round(l / step); k <= n; k++) { const t = (k + .15) / (n + .3); fx.box(a[0] + (b[0] - a[0]) * t + nx * out, a[1] + (b[1] - a[1]) * t + nz * out, size, size, 0, h, rot, { style: 4, seed: 1, lit: 0, win: [0, 0], wall: col, glow: [.55, .36, .18], h }); } }
  };
  const dome = (c, r, y, col, n = 7) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI / 2, b = (i + 1) / n * Math.PI / 2, rr = r * Math.cos(a), m = 18; fx.prism(Array.from({ length: m }, (_, k) => { const t = -k / m * TAU; return [c[0] + Math.cos(t) * rr, c[1] + Math.sin(t) * rr]; }), y + r * .75 * Math.sin(a), y + r * .75 * Math.sin(b), { ...dark, wall: col.map((v) => v * (1 + i * .08)) }, { smooth: true }); } };

  // Toshkent tomlari: qizil, yashil, ko'k, kulrang va jigarrang tunuka
  const ROOFS = [[.23, .055, .035], [.20, .075, .045], [.045, .115, .08], [.05, .09, .17], [.15, .16, .18], [.12, .065, .042], [.26, .24, .22]];
  /** konturga eng zich tushadigan to'rtburchak */
  const obb = (p) => {
    let best = null;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1) continue;
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const q of p) { const u = q[0] * ux + q[1] * uz, v = -q[0] * uz + q[1] * ux; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); }
      const A = (x1 - x0) * (z1 - z0); if (best && A >= best.A) continue;
      const u = (x0 + x1) / 2, v = (z0 + z1) / 2; best = { A, cx: u * ux - v * uz, cz: u * uz + v * ux, w: x1 - x0, d: z1 - z0, rot: Math.atan2(-uz, ux) };
    }
    if (best) best.fill = Math.abs(signedArea(p)) / best.A;
    return best;
  };
  /** past bino to'rtburchakka yaqin bo'lsa - nishabli tom (true) */
  const pitched = (pts, y, s) => { const r = obb(pts); if (!r || r.fill < .82 || Math.min(r.w, r.d) > 22 || Math.max(r.w, r.d) > 70) return false; fx.hip(r.cx, r.cz, r.w, r.d, y, r.rot, ROOFS[Math.abs(s) % ROOFS.length]); return true; };

  /** savdo markazi tomidagi yoritilgan zenit derazalar */
  const skylights = (pts, h) => {
    const r = obb(pts); if (!r) return;
    const c = Math.cos(r.rot), sn = Math.sin(r.rot), P = (x, z) => [r.cx + x * c + z * sn, r.cz - x * sn + z * c];
    const alongX = r.w >= r.d, L = alongX ? r.w : r.d, S = alongX ? r.d : r.w, Q = (a, b) => (alongX ? P(a, b) : P(b, a));
    const inside = (a, b, ha, hb) => [[-ha, -hb], [ha, -hb], [ha, hb], [-ha, hb]].every(([u, v]) => inPoly(pts, ...Q(a + u, b + v)));
    const glass = { style: 14, seed: (r.cx * 7 + r.cz) % 31, lit: 0, cell: [3, 3], win: [0, 0], wall: [.1, .1, .1], glow: [0, 0, 0], h: 2 };
    const metal = (v) => ({ style: 13, seed: 1, lit: 0, cell: [3, 3], win: [0, 0], wall: [v, v, v * 1.08], glow: [0, 0, 0], h: 2 });
    const unit = (v) => ({ ...dark, wall: [v, v * 1.03, v * 1.1] });
    const rows = Math.max(1, Math.floor(S / 17)), gap = S / rows;
    for (let j = 0; j < rows; j++) {
      const b = -S / 2 + gap * (j + .5), vault = j % 2 === 0 && S > 9;
      for (let a = -L / 2 + 3; a < L / 2 - 5;) {
        if (vault) { // yoysimon fonar
          const len = Math.min(15, L / 2 - 3 - a), hw = Math.min(3.2, gap * .3);
          if (len > 5 && inside(a + len / 2, b, len / 2 + .5, hw + .5)) {
            const arc = (k) => { const t = k / 6 * Math.PI; return [-Math.cos(t) * hw, h + .25 + Math.sin(t) * hw * .55]; };
            const V = (u, k) => { const [db, y] = arc(k), q = Q(u, b + db); return [q[0], y, q[1]]; };
            for (let k = 0; k < 6; k++) fx.quad([V(a, k), V(a + len, k), V(a + len, k + 1), V(a, k + 1)], [[0, k * hw * .5], [len, k * hw * .5], [len, (k + 1) * hw * .5], [0, (k + 1) * hw * .5]], glass);
            for (const u of [a, a + len]) for (let k = 0; k < 3; k++) fx.quad([V(u, k * 2), V(u, k * 2 + 1), V(u, k * 2 + 2), V(u, k * 2 + 2)], [[0, 0], [1, 0], [1, 1], [1, 1]], glass);
            const m = Q(a + len / 2, b); fx.box(m[0], m[1], alongX ? len + .6 : hw * 2 + .6, alongX ? hw * 2 + .6 : len + .6, h, h + .25, r.rot, metal(.22));
          }
          a += len + 3;
        } else { // konditsioner bloklari va havo quvurlari qatori
          const m = Q(a + 2, b);
          if (inside(a + 2, b, 2.6, 2.6) && R() < .8) {
            const v = .20 + R() * .14, t = 1.1 + R() * .9;
            fx.box(m[0], m[1], alongX ? 3.4 : 2.2, alongX ? 2.2 : 3.4, h, h + t, r.rot, unit(v));
            fx.box(m[0], m[1], 1.5, 1.5, h + t, h + t + .18, r.rot, unit(.06));
            const e = Q(a + 2, b + 2.4); fx.box(e[0], e[1], alongX ? .7 : 2.8, alongX ? 2.8 : .7, h + .25, h + .75, r.rot, unit(.27));
          }
          a += 6.2;
        }
      }
    }
  };
  const houses = [], malls = [];
  const list = L.buildings.map((b) => ({ ...b, pts: wind(b.pts, true), holes: b.holes.map((h) => wind(h, false)), c: centroid(b.pts) }));
  let mallGate = false;
  const marks = [];
  for (const b of list) {
    const d = Math.hypot(...b.c), area = Math.abs(signedArea(b.pts)), y0 = b.y || 0, h = b.h, s = b.s, pts = b.pts;
    const tall = h >= 45;
    const o = (style, wall, extra = {}) => ({ style, seed: s % 97 * .37, lit: .18 + (s % 13) * .015, cell: [3.1, 3.2], win: [.55, .6], wall, glow: [.8, .5, .25], h: h - y0, ...extra });
    let k = b.k;
    // oddiy (nomsiz) yaqin binolar: haqiqiy geometriyali fasad
    if ((k === 'apt' || k === 'com') && !y0 && !b.holes.length && h >= 6 && h <= 36 && area > 110 && d < (PHONE ? 330 : 450)) {
      const floors = Math.max(1, Math.round((h - 5.3) / 3.15)), style = k === 'apt' ? pick([4, 2, 3, 4, 5, 0], s) : pick([3, 2, 4, 3, 1], s);
      houses.push({ b, pts, floors, style, front: k === 'com' || s % 3 === 0, d });
      continue;
    }
    if (['Orifjonboy Masjidi', 'Tashkent Planetarium', 'Hilton Tashkent City', 'Оперный театр', 'Tashkent City Mall', 'Congress Hall'].includes(b.n)) marks.push({ name: b.n, pts, h, c: b.c });
    if (k === 'mall' && !y0 && d < 520) { malls.push({ pts, h, gate: b.n === 'Tashkent City Mall' || (!mallGate && !data.buildings.some((q) => q.n === 'Tashkent City Mall') && area > 8000) }); mallGate ||= area > 8000; fx.prism(pts, h - .1, h, o(13, [.25, .26, .3])); skylights(pts, h); parapet(pts, h, [.42, .39, .34], .9); continue; }
    switch (k) {
      case 'mall': solid(pts, b.holes, y0, h, o(9, [.05, .07, .11], { cell: [1.6, 3.6], win: [.95, .9], glow: [.2, .36, .9] })); if (area > 700) skylights(pts, h); roofKit(pts, h, 3); parapet(pts, h, [.3, .31, .36], .8); break;
      case 'nestone': {
        solid(pts, b.holes, y0, h, o(10, [.3, .36, .46], { lit: .13, glow: [.35, .5, .8] }));
        if (h > 200) { glow.ledge(pts, h - .2, .5, .15, [.85, .95, 1.35], true); parapet(pts, h, [.34, .4, .52], 2.2); }
        if (h > 262) { const [cx, cz] = b.c; glow.tube([[cx, h, cz], [cx, h + 14, cz]], .35, [.35, .4, .55]); lamps.push([cx, h + 14.5, cz, 1.8, .1, .08, 2.4, false]); }
        break;
      }
      case 'nestbase': solid(pts, b.holes, y0, h, o(y0 ? 9 : 6, [.1, .1, .12], { lit: .5, cell: [3.4, 4], win: [.93, .9] })); break;
      case 'res115': solid(pts, b.holes, y0, h, o(2, [.46, .48, .55], { lit: .24, cell: [3.0, 3.4], win: [.8, .78], glow: [1, .7, .4] })); parapet(pts, h, [.5, .52, .6], 2); roofKit(pts, h, 7); glow.ledge(pts, h + 1.6, .25, .35, [.8, .85, 1.1], true); break;
      case 'office119': solid(pts, b.holes, y0, h, o(9, [.06, .09, .14], { cell: [1.6, 3.6], win: [.95, .9], glow: [.22, .46, 1.0] })); parapet(pts, h, [.3, .34, .44], 2.5); roofKit(pts, h, 6); glow.ledge(pts, h + 2.2, .3, .35, [.45, .65, 1.2], true); break;
      case 'hilton': solid(pts, b.holes, y0, h, o(9, [.05, .12, .24], { lit: .24, cell: [1.7, 3.5], win: [.95, .88], glow: [.55, .72, 1.0] })); parapet(pts, h, [.5, .55, .66], 3); roofKit(pts, h, 8); glow.ledge(pts, h + 2.6, .25, .35, [1.0, .9, .7], true); break;
      case 'bomi': case 'sqb': case 'asaka': case 'aloqa': {
        const st = { bomi: [9, [.07, .08, .1], [.95, .62, .3]], sqb: [9, [.05, .09, .09], [.18, .72, .55]], asaka: [8, [.34, .36, .42], [.3, .5, .9]], aloqa: [7, [.4, .4, .43], [.35, .45, .8]] }[k];
        solid(pts, b.holes, y0, h, o(st[0], st[1], { lit: .2, cell: st[0] === 9 ? [1.6, 3.6] : st[0] === 8 ? [1.8, 3.4] : [1.5, 3.5], win: [.9, .8], glow: st[2] }));
        parapet(pts, h, [.28, .3, .36], 1.8); roofKit(pts, h, 5); glow.ledge(pts, h + 1.5, .3, .35, st[2].map((v) => v * 1.3), true); lamps.push([b.c[0], h + 5, b.c[1], 1.6, .08, .06, 1.6, false]); break;
      }
      case 'congress': case 'conservatory': case 'palace': {
        const stone = k === 'congress' ? [.74, .66, .52] : k === 'palace' ? [.6, .55, .48] : [.55, .42, .3];
        solid(pts, b.holes, y0, h, o(4, stone, { lit: 0, win: [0, 0], glow: [.75, .5, .24] }));
        if (area > 900 && !y0) { columns(pts, h - 1.6, 5.2, 2.2, .9, stone); fx.prism(offset(pts, 3.3), h - 1.6, h + .2, { ...dark, wall: stone.map((v) => v * .6) }); glow.ledge(offset(pts, 3.3), h - 1.55, .18, .05, [1.2, .82, .42], true); }
        break;
      }
      case 'planetarium': solid(pts, b.holes, y0, h, o(4, [.5, .5, .55], { win: [0, 0] })); glow.ledge(pts, h + .1, .2, .12, [.4, .7, 1.2], true); break;
      case 'mosque': solid(pts, b.holes, y0, h, o(4, [.62, .48, .32], { win: [0, 0] })); if (area > 120 && b.n !== 'Orifjonboy Masjidi') dome(b.c, Math.sqrt(area / Math.PI) * .55, h, [.05, .2, .26]); break;
      case 'roof': if (pts.some((p) => L.roadNear(p[0] * .8 + b.c[0] * .2, p[1] * .8 + b.c[1] * .2).d < 1) || L.roadNear(...b.c).d < 1) break; fx.prism(pts, Math.max(2.6, h - .35), h, { ...dark, wall: [.26, .27, .3] }); if (d < 420) for (let i = 0; i < pts.length; i += Math.max(1, pts.length >> 2)) fx.box(pts[i][0] * .96 + b.c[0] * .04, pts[i][1] * .96 + b.c[1] * .04, .24, .24, 0, h - .3, 0, { ...dark, wall: [.2, .2, .22] }); break;
      case 'small': solid(pts, b.holes, y0, h, o(0, pick(WARM, s), { lit: .3, cell: [2.6, h], win: [s % 3 ? .5 : 0, .5] })); if (!(h < 9 && !b.holes.length && pitched(pts, h, s)) && d < 300) parapet(pts, h, [.2, .2, .23], .25); break;
      case 'civic': solid(pts, b.holes, y0, h, o(0, pick([[.58, .5, .38], [.5, .5, .52], [.55, .42, .28]], s), { lit: .14, cell: [3.3, 3.9], win: [.46, .68] })); if (d < 700) { parapet(pts, h, [.32, .29, .25], .9); roofKit(pts, h, 5); } break;
      case 'glass': {
        const st = pick([8, 0, 7, 9, 2, 0], s);
        solid(pts, b.holes, y0, h, o(st, st === 0 ? pick(WARM, s >> 2) : st === 2 ? [.3, .34, .46] : [.22, .24, .3], { lit: .2, cell: st === 9 ? [1.6, 3.6] : st === 8 ? [1.8, 3.4] : st === 7 ? [1.5, 3.5] : [3, 3.3], win: st === 0 ? [.6, .62] : [.88, .84], glow: [.35, .45, .75] }));
        parapet(pts, h, [.26, .28, .34], 1.4); roofKit(pts, h, 4); if (tall) lamps.push([b.c[0], h + 3, b.c[1], 1.5, .08, .06, 1.4, false]); break;
      }
      default: {   // apt / com: uzoqroqdagilar
        if (k === 'apt' || s % 3 === 0) solid(pts, b.holes, y0, h, o(0, pick(WARM, s), { cell: [3 + (s % 5) * .2, 3.2] }));
        else if (h > 13) solid(pts, b.holes, y0, h, o(s % 2 ? 7 : 8, pick([[.4, .36, .3], [.3, .31, .36], [.5, .46, .4]], s), { cell: s % 2 ? [1.5, 3.5] : [1.8, 3.4], win: [.9, .8] }));
        else solid(pts, b.holes, y0, h, o(0, pick(WARM, s >> 1), { cell: [3.6, 3.8], win: [.66, .6], lit: .3 }));
        if (h < 17 && !y0 && !b.holes.length && pitched(pts, h, s >> 1)) break;
        if (d < 700 && !y0) { parapet(pts, h, [.2, .19, .2], .7); roofKit(pts, h, Math.min(5, 1 + area / 400 | 0)); }
      }
    }
  }
  // geometriyali fasadlar (byudjet: yaqinlari birinchi)
  houses.sort((a, b) => a.d - b.d);
  const built = part('binolar', () => buildBuildings({ houses, malls, maxTris: PHONE ? 120000 : 210000 }));
  if (built) { g.add(built.group); for (const p of built.lamps) if (lamps.length < 9000) lamps.push([...p, 1, .66, .30, .16, false]); }
  const land = part('mashhur binolar', () => buildLandmarks({ list: marks, gate: MALLGATE })); if (land) g.add(land.group);
  // geometriyali binolarning tomi; byudjetga sig'may qolganlari oddiy fasad bilan
  const mirror = new Facades();
  houses.forEach((q, i) => {
    const H = built?.heightOf(q.floors) ?? q.b.h, wall = pick(WARM, q.b.s), o = { style: 0, seed: q.b.s % 97 * .37, lit: .3, cell: [2.9, 3.15], win: [.52, .56], wall, glow: [1, .7, .4], h: H };
    if (built?.done.has(i)) { fx.prism(q.pts, H - .05, H + .05, o); if (!(q.floors <= 4 && pitched(q.pts, H + 1.05, q.b.s))) roofKit(q.pts, H + .05, Math.min(5, 1 + Math.abs(signedArea(q.pts)) / 350 | 0)); mirror.prism(q.pts, 0, H, o); }
    else { solid(q.pts, [], 0, H, o); if (q.floors <= 4) pitched(q.pts, H, q.b.s); }
  });
  for (const m of malls) mirror.prism(m.pts, 0, m.h, { style: 2, seed: 2, lit: .7, cell: [3.4, 5], win: [.86, .84], wall: [.3, .26, .22], glow: [1, .65, .35], h: m.h }, { roof: false });
  if (mirror.i.length) { const m = mirror.mesh(fm); m.layers.set(1); g.add(m); }

  // ---------- eski teleminora (xaritadagi qismlar o'rnida panjarali minora) ----------
  if (data.tvTower) {
    const [x, z, th] = data.tvTower, H = th || 175, steel = [.16, .18, .26];
    const rad = (y) => 3 + 19 * Math.pow(1 - y / (H * .8), 2.2);
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + .4, c = Math.cos(a), s = Math.sin(a), c2 = Math.cos(a + TAU / 4), s2 = Math.sin(a + TAU / 4);
      for (let y = 0; y < H * .78; y += 11) { const r0 = rad(y), r1 = rad(Math.min(H * .8, y + 11)); glow.tube([[x + c * r0, y, z + s * r0], [x + c * r1, y + 11, z + s * r1]], .45, steel); glow.tube([[x + c * r0, y, z + s * r0], [x + c2 * r1, y + 11, z + s2 * r1]], .14, steel); glow.tube([[x + c * r1, y + 11, z + s * r1], [x + c2 * r1, y + 11, z + s2 * r1]], .14, steel); } }
    glow.tube([[x, H * .78, z], [x, H, z]], .7, [.7, .2, .22]); for (const y of [H * .4, H * .78, H]) lamps.push([x, y + .5, z, 1.8, .1, .08, 1.8, false]);
  }

  // ---------- uzoq shahar: xaritadagi qo'shni hududlarning haqiqiy binolari ----------
  // Toshkent ranglari: oq-sarg'ish panel uylar, g'isht, pushti va kulrang suvoq
  const FAR = [[.34, .30, .24], [.40, .39, .37], [.30, .17, .11], [.36, .25, .19], [.22, .23, .26], [.38, .32, .20], [.18, .24, .25]];
  for (const [x, z, w, d, rot, h] of data.far.buildings.slice(0, PHONE ? 1200 : 2000)) {
    const s = Math.abs((x * 31 + z * 17) | 0), st = h > 30 ? pick([8, 9, 0, 7], s) : 0;
    fx.box(x, z, w, d, 0, h, rot, { style: st, seed: s % 89 * .41, lit: .12 + (s % 11) * .018, cell: st === 9 ? [1.6, 3.6] : st === 7 ? [1.5, 3.5] : [3.2, 3.2], win: st ? [.9, .8] : [.55, .58], wall: st ? [.18, .2, .26] : pick(FAR, s >> 1), glow: [.55, .36, .22], h });
    if (h <= 14 && Math.min(w, d) < 20) fx.hip(x, z, w, d, h, rot, pick(ROOFS, s >> 3), .35);
    else if (s % 3) fx.box(x, z, Math.min(6, w * .35), Math.min(5, d * .5), h, h + 2.2, rot, { ...dark, wall: pick(FAR, s).map((v) => v * .7) });
  }
  { const step = 46; let n = 0;
    for (const r of data.far.roads) for (let i = 0; i + 3 < r.p.length; i += 2) { const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], l = Math.hypot(bx - ax, bz - az) || 1; for (let s = R() * step; s < l && n < 2600; s += step, n++) { const k = (R() < .5 ? -1 : 1) * r.w * .55; lamps.push([ax + (bx - ax) * s / l - (bz - az) / l * k, 8, az + (bz - az) * s / l + (bx - ax) / l * k, 1, .74, .44, 1.0, false]); } }
  }
  // uzoqdagi chiroqlar gilami (xarita olingan hududdan tashqarida)
  for (let i = 0; i < 4200; i++) { const t = R() * TAU, r = 2000 + R() ** .8 * 2600, k = R(); lamps.push([-200 + Math.cos(t) * r, 3 + R() * 14, Math.sin(t) * r, ...(k < .72 ? [1, .6, .28] : k < .9 ? [1, .85, .65] : [.6, .8, 1]), .5 + R(), false]); }
  // Toshkent teleminorasi (375 m) haqiqiy yo'nalishi va masofasida: 41.3456 N, 69.2847 E
  { const o = data.origin, a = o.angleDeg * Math.PI / 180, mx = (69.2847 - o.lon0) * 111320 * Math.cos(o.lat0 * Math.PI / 180) - o.center[0], mz = -(41.3456 - o.lat0) * 110950 - o.center[1];
    const x = mx * Math.cos(a) + mz * Math.sin(a) + o.shift[0], z = -mx * Math.sin(a) + mz * Math.cos(a) + o.shift[1];
    for (const k of [0, 1, 2]) { const t = k / 3 * TAU; glow.tube([[x + Math.cos(t) * 48, 0, z + Math.sin(t) * 48], [x + Math.cos(t) * 5, 96, z + Math.sin(t) * 5]], 1.6, [.25, .42, 1.1]); } glow.tube([[x, 0, z], [x, 210, z]], 4, [.22, .35, 1.0]); glow.tube([[x, 210, z], [x, 375, z]], 1.5, [1.1, .25, .3]); for (const y of [97, 108, 220]) glow.tube([[x - 13, y, z], [x + 13, y, z]], 2.4, [1.5, 1.0, .5]); lamps.push([x, 378, z, 2, .1, .1, 5, false]); }

  const people = part('odamlar', () => buildPeople({ L, benches: props?.benches }));
  const extras = part('shahar hayoti', () => buildExtras({ L, people }));
  if (extras) g.add(extras.group);
  if (people) g.add(people.group);
  const fxm = fx.mesh(fm), glm = glow.mesh(); g.add(fxm, glm);
  // ko'l suvida aks etadigan narsalar (1-qatlam)
  for (const x of [fxm, glm, g.children[0]]) x?.traverse((o) => o.layers.enable(1));
  // daraxtlardan faqat impostorlar (yengil) aks etadi - byudjet uchun
  for (const k of Object.values(veg?.kinds || {})) if (k.cfg.kind === 'tree') k.far?.layers.enable(2);   // 2-qatlam: faqat past kamerada aksga qo'shiladi
  // shaderlarni yuklash paytida oldindan kompilyatsiya qilish (birinchi kadrda qotib qolmasin)
  if (msg) msg.textContent = 'Shaderlar tayyorlanmoqda…';
  try { const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); const done = renderer.compileAsync(g, new THREE.PerspectiveCamera()); renderer.setRenderTarget(prev); await done; rt.dispose(); } catch (e) { console.warn('oldindan kompilyatsiya bajarilmadi', e); }
  const size = new THREE.Vector2(); let last = null;
  return {
    group: g, lamps, facade: fm, parts: { veg, cars, animals, people, props, extras, layout: L },
    update(t, dt, camera) {
      uniforms.uT.value = t; fm.uniforms.uT.value = t; upd.forEach((f) => f(t)); ground?.userData.tick?.(t);
      const d = last === null ? 0 : Math.min(.1, Math.max(0, dt || 0)); last = t;
      if (!camera) return;
      renderer.getDrawingBufferSize(size); if (cars) cars.uH.value = size.y;
      veg?.update(camera); cars?.update(t, camera); animals?.update(d, camera); people?.update(d, camera); extras?.update(t, d); props?.update(camera); entrance?.update(t); grass?.update(camera);
    },
  };
}
export function lampPoints(list, uH) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n); list.forEach((l, i) => { p.set([l[0], l[1], l[2]], i * 3); c.set([l[3], l[4], l[5]], i * 3); s[i] = l[6]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH, uK: { value: 1 } },
    vertexShader: `attribute vec3 col; attribute float size; uniform float uH,uK; varying vec3 vC; void main(){ vec4 v=viewMatrix*vec4(position,1.); float d=-v.z; float s=uK*size*uH*projectionMatrix[1][1]*1.05/d; float m=max(uH/540.,1.); float k=min(1.,s/m); vC=col*(k*.8+.2)*exp(-d*.00045); v.xyz*=(1.-min(1.,.6/d)); gl_Position=projectionMatrix*v; gl_PointSize=clamp(s,m*1.5,uH*.12); }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*28.)*3.2+exp(-r*4.2)*.42*smoothstep(1.,.6,r); gl_FragColor=vec4(vC*a,1.); }` })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
