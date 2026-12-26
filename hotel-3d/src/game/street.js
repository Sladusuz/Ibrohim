// 'street' rejimi: ko'chada piyoda yurish. Egasi: ko'cha quruvchisi.
import { ENTRANCE, SPAWN, DOORSTEP, streetGround, streetCeiling } from './world.js';
import { streetHooks as cars } from './car.js';
import { createStreetLife } from './street-life.js';
import { createShop } from './shop.js';
import { SHOPFRONTS, MALLGATE } from '../exterior/buildings.js';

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
    camera: { dist: 4.2, pivot: 1.55, pitch: .16, ceiling: streetCeiling },
    /** params: {from, at?: {x,z,yaw}} */
    async enter({ from, at } = {}) {
      this.world = game.streetWorld();
      const s = at || (from === 'lobby' ? DOORSTEP : from === 'mall' && MALLGATE.x !== undefined ? MALLGATE : SPAWN);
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
    actions() {
      const s = nearShop();
      return [
        ...(MALLGATE.x !== undefined ? [{ id: 'mall', label: "Tashkent City Mall'ga kirish", x: MALLGATE.x, z: MALLGATE.z, radius: 6, run: () => game.go('mall') }] : []),
        ...(s ? [{ id: 'shop', label: `${s.name}: xarid`, x: s.x, z: s.z, radius: 2.4, run: () => shop.open(s.name) }] : []),
        { id: 'enter', label: 'Mehmonxonaga kirish', x: 0, z: 46, radius: 2.2, run: () => { game.sound.play('door'); game.go('lobby'); } },
        ...life.actions(), ...cars.actions(game),
      ];
    },
  };
}
