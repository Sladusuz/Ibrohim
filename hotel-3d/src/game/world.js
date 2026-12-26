// Dunyo koordinatalari (metr; y - yuqoriga; mehmonxona markazi (0,0), oldi +z) va ko'cha to'qnashuv dunyosi.
import { World } from './physics.js';
import { podiumPath } from '../hotel.js';
import { plantWorld } from '../exterior/vegetation.js';
import { NEST_PLAZA, NESTGATE } from '../exterior/nestone.js';

/** kirish: platforma y=.3, aylanma eshik markazi (0, 43.75), shisha fasad z=43.45, yon eshiklar x=±5.4 */
export const ENTRANCE = { x: 0, z: 43.75, r: 1.75, facadeZ: 43.45, sideX: 5.4, platformY: .3 };
/** ko'chada paydo bo'lish joylari (yaw: 0 = +z ga qaraydi) */
export const SPAWN = { x: 0, z: 58.4, yaw: Math.PI };
export const DOORSTEP = { x: 0, z: 46.6, yaw: 0 };
/** mehmonxona ichki foyesi (tashqi sahnadagi haqiqiy geometriya, entrance.js) */
export const LOBBY = {
  minX: -13.5, maxX: 13.5, minZ: 33, maxZ: 43.2, floor: .31, ceil: 6.1,
  desk: { x: 0, z: 32.3, r: 3.8, arc: .65, top: 1.41 },   // yoy: x = sin(a)*r, z = 32.3 + cos(a)*r, |a| <= arc
  receptionist: { x: 0, z: 34.9, yaw: 0 }, talk: { x: 0, z: 36.7 },
  lift: { x: 10.5, z: 33.1 },                                // orqa devordagi lift eshigi o'rni
  spawn: { x: 0, z: 40.8, yaw: Math.PI },
};
/** kirishdagi qimmat mashinalar (traffic.js hero): haydash uchun nomzodlar */
export const HERO_CARS = {
  'suv-a-hi': { x: -11, z: 52.2, ry: Math.PI / 2, w: 2.1, d: 5.0, color: [.012, .013, .016] },
  'sedan-a-hi': { x: 9.6, z: 52.6, ry: -Math.PI / 2, w: 2.0, d: 4.85, color: [.74, .75, .77] },
  'sport-hi': { x: -19.5, z: 53.2, ry: Math.PI / 2 + .12, w: 1.85, d: 4.5, color: null },
};
/** yer balandligi (ko'cha va foye) */
export function streetGround(x, z) {
  if (Math.abs(x) < 13.5 && z < ENTRANCE.facadeZ && z > 32) return LOBBY.floor;
  if (Math.abs(x) <= 17 && z >= 41.6 && z <= 47.2) return ENTRANCE.platformY;
  if (Math.abs(x) <= 17 && z > 47.2 && z <= 47.9) return .15;
  return 0;
}
/** soyabon ostida kamera shiftdan yuqoriga chiqmaydi */
export const streetCeiling = (x, z) => (Math.abs(x) < 13.6 && z > 42 && z < 56.4 ? 5.3 : 60);

/** city = buildCity() natijasi. Qaytadi: World; world.named = { hero: {id: shakl}, parked: Map(mashina -> shakl) } */
export function buildStreetWorld(city) {
  const W = new World(8), { layout: L, cars, people, props } = city.parts;
  const low = { cam: false, h: 1 };
  // podium: kirish oldidagi oraliq shisha fasad tekisligi bilan yopiladi
  const pp = podiumPath(), gate = (p) => p[1] > 0 && Math.abs(p[0]) < 14.6, i0 = pp.findIndex((p, i) => !gate(p) && gate(pp[(i + pp.length - 1) % pp.length])), outline = [];
  for (let k = 0; k < pp.length; k++) { const p = pp[(i0 + k) % pp.length]; if (gate(p)) break; outline.push(p); }
  const s = Math.sign(outline[outline.length - 1][0]) || 1;
  outline.push([s * 14.6, ENTRANCE.facadeZ], [-s * 14.6, ENTRANCE.facadeZ]);
  W.poly(outline, { h: 11 });
  for (const sx of [-1, 1]) {
    W.box(sx * 14.3 - 1.4, 41.3, sx * 14.3 + 1.4, 45.35, { h: 8.6 });                       // tosh portal
    W.box(Math.min(sx * 1.3, sx * 1.8), 43.4, Math.max(sx * 1.3, sx * 1.8), 44.95, { h: 3.4 }); // aylanma eshik devori
    W.circle(sx * 2.75, 45.6, .3, low);                                                       // eshik og'asi
    W.circle(sx * 12.4, 55.3, .42, { h: 5.6 });                                               // soyabon ustuni
    W.circle(sx * 17.6, 55.6, .14, { cam: false, h: 7 });                                     // bayroq
    W.box(sx * 1.85 - .07, 48.55, sx * 1.85 + .07, 54.65, low);                               // arqon to'siq
  }
  for (const [x, z] of [[-5.6, 47.3], [5.6, 47.3], [-12.4, 47.6], [12.4, 47.6], [-30, 49.5], [30, 49.5]]) W.circle(x, z, .5, low);
  for (const [x, z] of [[-8.2, 49.4], [-7.2, 50.1], [11.6, 49.3], [6.6, 48.6], [13.2, 56.3], [14, 55.6]]) W.circle(x, z, .25, low); // turgan mehmonlar
  for (let x = -26; x <= 26; x += 2.2) if (Math.abs(x) > 3.4) W.circle(x, 56.3, .12, low);
  for (let x = -38; x <= 38; x += 2.9) W.circle(x, 60.6, .12, low);
  for (const p of L.posts) W.circle(p.x, p.z, p.type === 'road' ? .2 : .15, { cam: false, h: 5 });
  for (const b of props?.benches || []) W.obox(b.x, b.z, 2, .7, b.ry, low);
  for (const t of plantWorld(L)) {
    if (t.y < -.1) continue;
    if (/^(archa-(column|thuja|tog)|spruce|fir|pine|chinar|linden|elm|tree|birch|willow|laurel)/.test(t.sp)) W.circle(t.x, t.z, (t.sp === 'archa-column' ? .45 : .32) * t.s, { cam: false, h: 6 });
    else if (/^(bush|archa-shrub)/.test(t.sp)) W.circle(t.x, t.z, .3 * t.s, low);
  }
  // xaritadagi binolar (ayvonlar tagidan o'tiladi), suv va hudud chegarasi
  for (const bld of L.buildings) if (!bld.y && bld.k !== 'roof') W.poly(bld.pts, { h: bld.h });
  W.solid((x, z) => L.inWater(x, z) || x < -1045 || x > 560 || z < -810 || z > 740); // xarita chegarasi
  for (const o of city.parts.extras?.solids || []) W.circle(o.x, o.z, o.r, { h: 4 });
  // Nest One maydoni: kirish eshigi, soyabon ustunlari, hovuzlar va obelisk
  W.box(NESTGATE.x - 4.4, NESTGATE.z - .5, NESTGATE.x + 4.4, NESTGATE.z, { h: 4.6 });
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) W.circle(NESTGATE.x + s * (4.4 + k * .9), NESTGATE.z - 4, .14, { h: 5, cam: false });
  for (const [x, z, r] of NEST_PLAZA.pools) W.circle(x, z, r + .2, low);
  W.box(NEST_PLAZA.obelisk[0] - 1.7, NEST_PLAZA.obelisk[1] - .7, NEST_PLAZA.obelisk[0] + 1.7, NEST_PLAZA.obelisk[1] + .7, { h: 9 });
  // mashinalar
  W.named = { hero: {}, parked: new Map() };
  for (const [id, c] of Object.entries(HERO_CARS)) W.named.hero[id] = W.obox(c.x, c.z, c.w, c.d, c.ry, { h: 1.6 });
  for (const c of cars?.cars || []) if (!c.tr) W.named.parked.set(c, W.obox(c.x, c.z, 1.9, 4.5, c.ry, { h: 1.6 }));
  // harakatdagi mashinalar va piyodalar (har kadr joyi o'zgaradi)
  const bump = (p, x, z, m) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d >= m || d < 1e-6) return false; p.x = x + dx / d * m; p.z = z + dz / d * m; return true; };
  W.carMover = (p, r) => {
    let hit = false;
    for (const c of cars?.cars || []) {
      if (!c.tr || c.hidden || Math.abs(c.x - p.x) > 8 || Math.abs(c.z - p.z) > 8) continue;
      const fx = Math.sin(c.ry), fz = Math.cos(c.ry);
      for (const k of [-1.4, 0, 1.4]) if (bump(p, c.x + fx * k, c.z + fz * k, r + 1)) hit = true;
    }
    return hit;
  };
  W.movers.push(W.carMover, (p, r) => {
    let hit = false;
    if (W.ramming) return false; // tez kelayotgan mashinani odam to'xtata olmaydi
    for (const q of people?.list || []) if (q.tr && !q.hidden && !q.down && Math.abs(q.x - p.x) < 1 && Math.abs(q.z - p.z) < 1 && bump(p, q.x, q.z, r + .25)) hit = true;
    return hit;
  });
  return W;
}
