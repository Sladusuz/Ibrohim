// 'street' rejimi: ko'chada piyoda yurish. Egasi: ko'cha quruvchisi.
import { ENTRANCE, SPAWN, DOORSTEP, streetGround, streetCeiling } from './world.js';
import { streetHooks as cars } from './car.js';
import { createStreetLife } from './street-life.js';
import { createShop } from './shop.js';
import { SHOPFRONTS, MALLGATE } from '../exterior/buildings.js';
import { MOSQUEDOOR } from '../exterior/landmarks.js';
import { NESTGATE } from '../exterior/nestone.js';

export default function createStreet(game) {
  const P = game.player.position, life = createStreetLife(game), shop = createShop(game);
  const nearShop = () => { let best = null, d = 2.4; for (const s of SHOPFRONTS) { const k = Math.hypot(s.x - P.x, s.z - P.z); if (k < d) { d = k; best = s; } } return best; };
  return {
    scene: game.host.ext,
    world: null,
    ground: streetGround,
    step: 'stone',
    speed: { walk: 2.1, run: 5.2 },
    /** sinov va diagnostika uchun */
    get shops() { return SHOPFRONTS; },
    get gate() { return MALLGATE.x === undefined ? null : MALLGATE; },
    get mosque() { return MOSQUEDOOR.x === undefined ? null : MOSQUEDOOR; },
    camera: { dist: 4.2, pivot: 1.55, pitch: .16, ceiling: streetCeiling },
    /** params: {from, at?: {x,z,yaw}} */
    async enter({ from, at } = {}) {
      this.world = game.streetWorld();
      const s = at || (from === 'lobby' ? DOORSTEP : from === 'mall' && MALLGATE.x !== undefined ? MALLGATE : from === 'mosque' && MOSQUEDOOR.x !== undefined ? MOSQUEDOOR : from === 'nest' ? { x: NESTGATE.x, z: NESTGATE.z - 4, yaw: NESTGATE.yaw } : SPAWN);
      game.player.place(s.x, streetGround(s.x, s.z), s.z, s.yaw);
      cars.enter(game); life.enter();
    },
    exit(next) { cars.exit(game, next); life.close(); },
    /** o'yin to'xtaganda */
    dispose() { cars.dispose(game); life.dispose(); shop.dispose(); },
    update(dt, t) {
      cars.update(game, dt, t); life.update(dt);
      const birds = game.host.city.parts.animals?.threats; if (birds) { birds.length = 0; birds.push({ x: P.x, z: P.z, r: game.player.speed > 3 ? 5 : 2.8 }); }
      if (game.busy) return;
      // eshikdan ichkariga yurib kirish (aylanma eshik va ikki yon eshik)
      const revolving = Math.abs(P.x - ENTRANCE.x) < 1.15 && P.z < 45.1 && P.z > 43;
      const side = Math.abs(Math.abs(P.x) - ENTRANCE.sideX) < 1 && P.z < 44.05 && P.z > 43 && life.isOpen(P.x); // yon eshiklar o'zi suriladi
      if (revolving || side) { game.sound.play('door'); game.go('lobby'); }
    },
    /** [{id, label, x, z, radius, run}] */
    callCar() { cars.summon(game); },
    actions() {
      const fight = () => {
        const people = game.host.city.parts.people, P = game.player.position;
        let q = null, best = 1.9;
        for (const o of people?.list || []) {
          if (o.hidden || o.down || o.clip === 'sit' || o.id === 'doorman' || Math.abs(o.x - P.x) > 2 || Math.abs(o.z - P.z) > 2) continue;
          const d = Math.hypot(o.x - P.x, o.z - P.z); if (d < best) { best = d; q = o; }
        }
        return q ? [{ id: 'punch', label: 'Urish', x: q.x, z: q.z, radius: 2.2, run: () => {
          const pl = game.player, dx = q.x - pl.position.x, dz = q.z - pl.position.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d;
          pl.yaw = Math.atan2(fx, fz); pl.speed = 0; pl.character?.emotes?.play('punch');
          setTimeout(() => { if (people.knock(q, fx * 2.4, fz * 2.4, fx, fz)) game.sound.play('bump'); }, 260);
        } }] : [];
      };
      const s = nearShop();
      return [
        ...(MOSQUEDOOR.x !== undefined ? [{ id: 'mosque', label: 'Masjidga kirish', x: MOSQUEDOOR.x, z: MOSQUEDOOR.z, radius: 4, run: () => game.go('mosque') },
          { id: 'to-mosque', label: 'Masjidga borish', x: SPAWN.x, z: SPAWN.z, radius: 4, run: async () => { await game.ui.fade(true); game.player.place(MOSQUEDOOR.x, streetGround(MOSQUEDOOR.x, MOSQUEDOOR.z), MOSQUEDOOR.z, MOSQUEDOOR.yaw + Math.PI); game.ui.fade(false); } }] : []),
        ...(MALLGATE.x !== undefined ? [{ id: 'mall', label: "Tashkent City Mall'ga kirish", x: MALLGATE.x, z: MALLGATE.z, radius: 6, run: () => game.go('mall') }] : []),
        { id: 'nest', label: "Nest One'ga kirish", x: NESTGATE.x, z: NESTGATE.z - 1, radius: 4.5, run: () => { game.sound.play('door'); game.go('nest'); } },
        { id: 'to-nest', label: "Nest One'ga borish", x: SPAWN.x, z: SPAWN.z, radius: 4, run: async () => { await game.ui.fade(true); game.player.place(NESTGATE.x, streetGround(NESTGATE.x, NESTGATE.z - 4), NESTGATE.z - 4, 0); game.ui.fade(false); } },
        ...(s ? [{ id: 'shop', label: `${s.name}: xarid`, x: s.x, z: s.z, radius: 2.4, run: () => shop.open(s.name) }] : []),
        { id: 'enter', label: 'Mehmonxonaga kirish', x: 0, z: 46, radius: 2.2, run: () => { game.sound.play('door'); game.go('lobby'); } },
        ...life.actions(), ...cars.actions(game), ...fight(),
      ];
    },
  };
}
