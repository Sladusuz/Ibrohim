// 'drive' rejimi va ko'chadagi mashinalar. Egasi: mashina quruvchisi.
// street.js shu yerdagi streetHooks ni chaqiradi - mashinaga tegishli hamma narsa car*.js da qoladi.
// Kirishdagi 3 ta mashina haydaladi. Haydaladigan nusxa (car-model.js) faqat birinchi o'tirishda quriladi.
import { createDents } from './car-dents.js';
import { createCarFx } from './car-fx.js';
import * as THREE from 'three';
import { HERO_CARS, streetGround, streetCeiling } from './world.js';
import { CARS, SUPERCARS, gearTops, buildCar } from './car-model.js';
import { models, loadModel } from '../exterior/assets.js';
import { createCarHud } from './car-hud.js';

// mashinalar soyabon ostidan yo'lga erkin chiqadigan burchakda qo'yiladi (ustun, ilgak va arqon to'siqlarni aylanib o'tadi)
const turned = (id, ry) => ({ ...HERO_CARS[id], ry });
const HOME = { 'suv-a-hi': turned('suv-a-hi', Math.PI / 2 - .6), 'sedan-a-hi': turned('sedan-a-hi', Math.PI / 2 - .18), 'sport-hi': turned('sport-hi', -Math.PI / 2 + .3) };
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = (k) => k * k * (3 - 2 * k);

let fleet = null; // { list, last } - o'yin davomida saqlanadi (mashina qoldirilgan joyida turadi)

/** mashina o'qlaridagi nuqta -> dunyo (lx: chapga, lz: oldinga) */
const toWorld = (c, lx, lz) => ({ x: c.x + lx * Math.cos(c.ry) + lz * Math.sin(c.ry), z: c.z - lx * Math.sin(c.ry) + lz * Math.cos(c.ry) });
const toLocal = (c, x, z) => ({ x: (x - c.x) * Math.cos(c.ry) - (z - c.z) * Math.sin(c.ry), z: (x - c.x) * Math.sin(c.ry) + (z - c.z) * Math.cos(c.ry) });
const keyOf = (c) => c.key || c.id;
const box = (world, c) => world.obox(c.x, c.z, CARS[c.id].w * 2, CARS[c.id].len, c.ry, { h: 1.6 });

// ---------- urilgan begona mashinalar: alohida nusxaga almashtirilib pachoqlanadi, keyinroq yo'lga qaytadi ----------
const wrecks = [];
function makeWreck(game, o) {
  const traffic = game.host.city.parts.cars, world = game.streetWorld(), m = traffic.copy(o);
  if (!m) return null;
  const solid = m.group.children.filter((q) => q.isMesh && q.scale.x === 1), size = m.size;
  m.group.position.set(o.x, streetGround(o.x, o.z), o.z); m.group.rotation.y = o.ry; game.host.ext.add(m.group); m.setOn(!!o.tr);
  const w = { car: o, m, dents: createDents(solid.map((mesh) => ({ mesh }))), w: size.x / 2, len: size.z, x: o.x, z: o.z, ry: o.ry, vx: 0, vz: 0, vr: 0, age: 0, shape: null, parked: world.named.parked.get(o) || null };
  if (w.parked) { world.remove(w.parked); world.named.parked.delete(o); }
  o.hidden = true; o.dirty = true; wrecks.push(w);
  return w;
}
function dropWreck(game, w) {
  const world = game.streetWorld(), o = w.car;
  world.remove(w.shape); w.m.dispose(); o.hidden = false; o.dirty = true;
  if (w.parked) world.named.parked.set(o, world.obox(o.x, o.z, 1.9, 4.5, o.ry, { h: 1.6 }));
  wrecks.splice(wrecks.indexOf(w), 1);
}
function updateWrecks(game, dt) {
  if (!wrecks.length) return;
  const world = game.streetWorld(), eye = game.host.camera.position;
  for (const w of [...wrecks]) {
    w.age += dt;
    if (w.vx || w.vz) { // zarbadan surilib, aylanib to'xtaydi
      w.x += w.vx * dt; w.z += w.vz * dt; w.ry += w.vr * dt;
      const k = Math.exp(-dt * 3.2); w.vx *= k; w.vz *= k; w.vr *= k;
      if (Math.hypot(w.vx, w.vz) < .15) w.vx = w.vz = w.vr = 0;
      w.m.group.position.set(w.x, streetGround(w.x, w.z), w.z); w.m.group.rotation.y = w.ry;
      world.remove(w.shape); w.shape = null;
    }
    if (!w.shape && !w.vx && !w.vz) w.shape = world.obox(w.x, w.z, w.w * 2, w.len, w.ry, { h: 1.6 });
    // o'yinchi uzoqlashganda (ko'rmayotganda) yo'ldagi asl mashina qaytadi
    if (w.age > 40 && Math.hypot(w.x - eye.x, w.z - eye.z) > 45 && Math.hypot(w.car.x - eye.x, w.car.z - eye.z) > 45) dropWreck(game, w);
  }
}
/** zarbani mashina korpusiga proyeksiyalab, mashina koordinatasida beradi */
function hull(c, half, len, contact, nx, nz) {
  const p = toLocal(c, contact.x, contact.z), cos = Math.cos(c.ry), sin = Math.sin(c.ry), lx = nx * cos - nz * sin, lz = nx * sin + nz * cos;
  let x = Math.max(-half, Math.min(half, p.x)), z = Math.max(-len / 2, Math.min(len / 2, p.z));
  if (Math.abs(lz) > Math.abs(lx)) z = -Math.sign(lz) * len / 2; else x = -Math.sign(lx) * half;
  return { x, z, nx: lx, nz: lz };
}

function ensureFleet(game) {
  if (fleet) return fleet;
  const traffic = game.host.city.parts.cars, world = game.streetWorld();
  const list = [];
  for (const id of Object.keys(CARS)) {
    const hero = traffic?.hero?.[id]; if (!hero) continue;
    const h = HOME[id], c = { id, x: h.x, z: h.z, ry: h.ry, v: 0, roll: 0, model: null, shape: world.named.hero[id] };
    hero.rotation.y = h.ry; world.remove(c.shape); c.shape = box(world, c);
    list.push(c);
  }
  return (fleet = { list, last: null });
}
function sync(c) { if (c.model) { c.model.group.position.set(c.x, streetGround(c.x, c.z), c.z); c.model.group.rotation.set(0, c.ry, 0); } }
/** birinchi marta o'tirishda: turgan mashina o'rniga haydaladigan nusxa */
function use(game, c) {
  if (c.model) return true;
  const traffic = game.host.city.parts.cars;
  c.model = buildCar(traffic, c.id, c.color || HERO_CARS[c.id]?.color || null);
  if (!c.model) return false;
  if (!c.from && !c.called) traffic.hero[c.id].visible = false;
  game.host.ext.add(c.model.group); sync(c);
  return true;
}
// ko'chadagi mashina turiga mos haydaladigan kuzov (avtobus haydalmaydi)
const BODY = { 'suv-a': 'suv-a-hi', 'suv-b': 'suv-a-hi', van: 'suv-a-hi', sport: 'sport-hi', taxi: 'sedan-a-hi', 'sedan-a': 'sedan-a-hi', 'sedan-b': 'sedan-a-hi', 'sedan-c': 'sedan-a-hi', 'hatch-a': 'sedan-a-hi', 'hatch-b': 'sedan-a-hi' };
let taken = 0;
/** piyoda yonidagi sekin yoki to'xtagan begona mashina */
function nearest(game, p) {
  const traffic = game.host.city.parts.cars;
  let found = null, best = 4;
  for (const o of traffic.cars) {
    if (o.hidden || Math.abs(o.x - p.x) > 4 || Math.abs(o.z - p.z) > 4 || (o.tr && o.vc > 2) || !BODY[traffic.typeOf(o)]) continue;
    const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < best) { best = d; found = o; }
  }
  return found;
}
/** begona mashina haydaladigan nusxaga almashadi (o'sha joyda, o'sha rangda) */
function take(game, o) {
  const traffic = game.host.city.parts.cars, world = game.streetWorld(), type = traffic.typeOf(o);
  const c = { id: BODY[type], key: `npc-${++taken}`, from: o, x: o.x, z: o.z, ry: o.ry, v: 0, roll: 0, model: null, shape: null, color: type === 'taxi' ? [.9, .55, .02] : o.col.slice(0, 3), parked: world.named.parked.get(o) || null };
  if (!use(game, c)) return null;
  if (c.parked) { world.remove(c.parked); world.named.parked.delete(o); }
  o.hidden = true; o.dirty = true; c.shape = box(world, c); fleet.list.push(c);
  // eskilari yo'lga qaytariladi
  const old = fleet.list.filter((q) => q.from && q !== c);
  while (old.length > 3) release(game, old.shift());
  return c;
}
function release(game, c) {
  const world = game.streetWorld(), o = c.from;
  world.remove(c.shape); c.model?.dispose(); o.hidden = false; o.dirty = true;
  if (c.parked) world.named.parked.set(o, world.obox(o.x, o.z, 1.9, 4.5, o.ry, { h: 1.6 }));
  fleet.list.splice(fleet.list.indexOf(c), 1);
}
/** o'yin to'xtaganda (shahar ko'rinishiga qaytish): asl mashinalar qaytariladi */
function disposeFleet(game) {
  if (!fleet) return;
  const traffic = game.host.city.parts.cars, world = game.streetWorld();
  while (wrecks.length) dropWreck(game, wrecks[0]);
  for (const c of fleet.list.filter((q) => q.from)) release(game, c);
  for (const c of fleet.list) {
    if (c.called) { if (c.shape) world.remove(c.shape); c.model?.dispose(); continue; }
    const h = HERO_CARS[c.id], hero = traffic.hero[c.id];
    world.remove(c.shape); c.model?.dispose(); c.model = null;
    hero.visible = true; hero.rotation.y = h.ry; world.named.hero[c.id] = world.obox(h.x, h.z, h.w, h.d, h.ry, { h: 1.6 });
  }
  for (const c of traffic.cars) if (c.tr) c.held = false;
  fleet = null;
}
// ---------- super-mashina chaqirish ----------
let calls = 0, calling = false;
/** o'yinchi yonidagi bo'sh joy (mashina to'liq sig'adigan) */
function freeSpot(world, p, yaw, cfg) {
  const L = cfg.len / 2 + .2, W = cfg.w + .25;
  const clear = (x, z, ry, from, to) => {
    const fx = Math.sin(ry), fz = Math.cos(ry);
    for (let k = from; k <= to; k += 1) for (const s of [-W, 0, W]) {
      const q = { x: x + fx * k + fz * s, z: z + fz * k - fx * s };
      if (world.blocked(q.x, q.z) || world.push(q, .15)) return false;
    }
    return true;
  };
  // avval oldida 40 m yo'l ochiq joy qidiriladi, bo'lmasa qisqaroq
  for (const ahead of [40, 15, 0]) for (const r of [3, 4.5, 6, 8, 11]) for (const a of [Math.PI / 2, -Math.PI / 2, 0, Math.PI / 4, -Math.PI / 4, Math.PI]) for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const x = p.x + Math.sin(yaw + a) * r, z = p.z + Math.cos(yaw + a) * r, ry = yaw + turn;
    if (clear(x, z, ry, -L, L + ahead)) return { x, z, ry };
  }
  return null;
}
async function summon(game) {
  if (calling || game.ui.blocking) return;
  const id = await game.ui.choose('Sport mashinalar (haqiqiy tezlik)', SUPERCARS.map((v) => ({ value: v, label: `${CARS[v].name} · ${CARS[v].kmh} km/soat` })));
  if (!id || calling) return;
  calling = true;
  try {
    if (!models.has(`veh-${id}`)) { game.host.toast(`${CARS[id].name} keltirilmoqda…`); await loadModel(`veh-${id}`); }
    ensureFleet(game);
    const world = game.streetWorld(), P = game.player.position;
    // oldin chaqirilgani olib ketiladi
    for (const old of fleet.list.filter((q) => q.called)) { if (old.shape) world.remove(old.shape); old.model?.dispose(); fleet.list.splice(fleet.list.indexOf(old), 1); }
    const at = freeSpot(world, P, game.player.yaw, CARS[id]);
    if (!at) { game.host.toast("Bu yerga sig'maydi — ochiqroq joyga chiqing"); return; }
    const c = { id, key: `call-${++calls}`, called: true, x: at.x, z: at.z, ry: at.ry, v: 0, roll: 0, model: null, shape: null, color: null };
    if (!use(game, c)) throw new Error('model');
    c.shape = box(world, c); fleet.list.push(c);
    game.go('drive', { seamless: true, car: c.key });
  } catch (e) { console.error(e); game.host.toast('Mashina yuklanmadi, qayta urinib ko‘ring'); }
  finally { calling = false; }
}

/** yo'ldagi mashinalar o'yinchi yoki uning mashinasi oldida to'xtab turadi (ustidan o'tib ketmaydi) */
function yieldTraffic(game, t, extra) {
  if (!fleet) return;
  fleet.t = t;
  const cars = game.host.city.parts.cars.cars, stop = [...fleet.list, ...(extra ? [extra] : [])];
  for (let i = 0; i < stop.length; i++) { // to'xtaganlar ro'yxatga qo'shiladi: orqasidagilar navbatda turadi
    const o = stop[i];
    for (const c of cars) {
      if (!c.tr || c.hidden || c === o || c.held === fleet.t) continue;
      const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue;
      const fx = Math.sin(c.ry), fz = Math.cos(c.ry), ahead = dx * fx + dz * fz;
      if ((ahead > 1 && ahead < 8.5 && Math.abs(dx * fz - dz * fx) < 2.1) || (o === extra && dx * dx + dz * dz < 11)) { c.hold = .15; c.held = fleet.t; stop.push(c); }
    }
  }
}

export const streetHooks = {
  enter(game) { ensureFleet(game); },
  dispose(game) { disposeFleet(game); },
  exit() {},
  summon,
  update(game, dt, t) { yieldTraffic(game, t, game.player.position); updateWrecks(game, dt); },
  actions(game) {
    const near = fleet && nearest(game, game.player.position);
    return [...(near ? [{ id: 'car-take', label: "Mashinaga o'tirish", x: near.x, z: near.z, radius: 4.2, run: () => { const c = take(game, near); if (c) game.go('drive', { seamless: true, car: c.key }); } }] : []), ...(fleet?.list || []).flatMap((c) => [
      { id: `car-${keyOf(c)}`, label: `${CARS[c.id].label} o'tirish`, x: c.x, z: c.z, radius: 3.2, run: () => game.go('drive', { seamless: true, car: keyOf(c) }) },
      ...(c.model?.damage ? [{ id: `fix-${keyOf(c)}`, label: "Ta'mirlash", x: c.x, z: c.z, radius: 3.2, run: () => { c.model.repair(); game.sound.play('repair'); game.host.toast("Mashina ta'mirlandi"); } }] : []),
    ])];
  },
};

export default function createDrive(game) {
  const camera = game.host.camera;
  let car = null, cfg = null, hud = null, curb = null, world = null;
  let phase = 'drive', pt = 0, path = [], from = null, stepAt = 0;
  let steer = 0, throttle = 0, accel = 0, braking = false, hold = 0, horn = 0, bumped = 0, lightsOn = true;
  let lastYaw = 0, lastPitch = 0, lastRy = 0, looked = 9, cockpit = false, keys = {}, gear = 0, rpm = .14, shift = 0, turning = 0, tick = 0, mapped = 0;
  let gasP = 0, brakeP = 0, slip = 0, drifting = false, pitch = 0, pv = 0, lean = 0, rv = 0, shake = 0, contact = null, fx = null;
  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantAt = new THREE.Vector3(), target = new THREE.Vector3(), prevAt = new THREE.Vector3();
  const player = game.player, P = player.position, probe = { x: 0, z: 0 };
  const ch = () => player.character;

  const anim = (name) => { if (ch() && ch().current !== name) ch().play(name); };
  const seatPos = () => { const s = toWorld(car, cfg.seat.x, cfg.seat.z); return { x: s.x, y: streetGround(car.x, car.z) + cfg.seat.y - (ch().group.userData.seatHeight ?? .46), z: s.z }; };
  const doorPos = () => { const s = toWorld(car, cfg.w + .6, cfg.seat.z + .12); return { x: s.x, y: streetGround(s.x, s.z), z: s.z }; };
  const free = (p) => { probe.x = p.x; probe.z = p.z; if (world.blocked(p.x, p.z)) return false; world.push(probe, .28); return Math.hypot(probe.x - p.x, probe.z - p.z) < .08; };
  const begin = (name) => { phase = name; pt = 0; };
  const toggleLights = () => { lightsOn = !lightsOn; car?.model.lights({ on: lightsOn }); hud.lights(lightsOn); game.sound.play('click'); };

  function repair() { if (!car?.model.damage) return; car.model.repair(); hud.damaged(false); game.sound.play('repair'); game.host.toast("Mashina ta'mirlandi"); }
  const toggleView = () => { game.state.flags.carOut = !game.state.flags.carOut; game.save(); game.rig.snap = true; game.sound.play('click'); };

  /** eshik tomonga aylanib o'tish yo'li (mashina ichidan o'tmaydi) */
  function approach() {
    const l = toLocal(car, P.x, P.z), W = cfg.w + .65, end = cfg.len / 2 + .55, door = { x: cfg.w + .6, z: cfg.seat.z + .12 }, pts = [];
    if (l.x < cfg.w + .25) {
      const s = l.z >= 0 ? end : -end;
      if (l.x < -cfg.w - .1 || Math.abs(l.z) < end - .2) pts.push({ x: clamp(l.x, -W - .2, -W), z: s });
      pts.push({ x: W, z: s });
    }
    pts.push(door);
    const out = pts.map((p) => toWorld(car, p.x, p.z));
    let length = 0, a = P; for (const b of out) { length += Math.hypot(b.x - a.x, b.z - a.z); a = b; }
    return length < 9 && out.every(free) ? out : []; // yo'l to'silgan bo'lsa yurmasdan o'tiramiz
  }

  function startDriving() {
    begin('drive'); car.model.setDoor(0); car.model.lights({ on: lightsOn }); hud.lights(lightsOn); hud.active(true);
    game.rig.yaw = car.ry; game.rig.pitch = .22; game.rig.snap = true; lastYaw = car.ry; lastPitch = .22; lastRy = car.ry; looked = 9; cockpit = false;
    if (!game.state.flags.carHint) { game.state.flags.carHint = true; game.save(); game.host.toast("Gaz - oldinga. Tormozni bosib tursangiz - orqaga. «Salon / Tashqi»: ko'rinish"); }
    else if (!game.state.flags.driftHint) { game.state.flags.driftHint = true; game.save(); game.host.toast("Drift: tezlikda rulni burib, DRIFT tugmasini bosib turing"); }
  }

  /** mashina yonidagi bo'sh joy: avval haydovchi eshigi, keyin o'ng eshik, orqa, old */
  function exitSpot() {
    const spots = [[cfg.w + .6, cfg.seat.z + .12, true], [-cfg.w - .6, cfg.seat.z], [0, -cfg.len / 2 - .7], [0, cfg.len / 2 + .7], [cfg.w + 1.6, 0], [-cfg.w - 1.6, 0], [0, -cfg.len / 2 - 2], [0, cfg.len / 2 + 2]];
    for (const [lx, lz, driver] of spots) { const p = toWorld(car, lx, lz); if (free(p)) return { ...p, driver: !!driver }; }
    return null;
  }
  function getOut() {
    if (phase !== 'drive' || Math.abs(car.v) > 1) return;
    car.v = 0; const spot = exitSpot();
    if (!spot) { game.host.toast("Bu yerda eshik ochilmaydi - biroz oldinga yoki orqaga yuring"); game.sound.play('error'); return; }
    hud.active(false); game.sound.engine(null); game.sound.tyres(0); car.model.lights({ on: false, brake: 0, reverse: false }); sync(car);
    if (!spot.driver) { game.go('street', { at: { x: spot.x, z: spot.z, yaw: car.ry } }); return; }
    enterCinematic(); begin('openOut'); game.sound.play('carOpen');
  }

  /** kamera bilan eshik orasida ustun yo'qmi (ingichka ustunlar kamera nurida hisoblanmaydi) */
  function clear(a, b) {
    if (world.cast(a, b) < .95) return false;
    let ok = true; const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    world.each(Math.min(a.x, b.x) - 1, Math.min(a.z, b.z) - 1, Math.max(a.x, b.x) + 1, Math.max(a.z, b.z) + 1, (o) => {
      if (o.t !== 'circle' || o.r > .7 || o.h < 1.5) return;
      const u = clamp(((o.x - a.x) * dx + (o.z - a.z) * dz) / l2, 0, 1);
      if (Math.hypot(a.x + dx * u - o.x, a.z + dz * u - o.z) < o.r + .45) ok = false;
    });
    return ok;
  }
  function enterCinematic() {
    car.model.inside(false); cockpit = false;
    camPos.copy(camera.position); camera.getWorldDirection(wantAt); camAt.copy(camera.position).addScaledVector(wantAt, 4);
    // haydovchi tomondan qaraydigan joy bir marta tanlanadi (o'tish davomida sakramaydi)
    const gy = streetGround(car.x, car.z), at = toWorld(car, cfg.w - .1, .1); wantAt.set(at.x, gy + .95, at.z);
    for (const [lx, lz, y] of [[cfg.w + 3.5, -2.6, 2.05], [cfg.w + 3.3, 2.2, 2.1], [cfg.w + 1.4, -4.6, 2.7], [cfg.w + 4.2, -.4, 3.2], [cfg.w + .3, -3.6, 3.6]]) {
      const p = toWorld(car, lx, lz); wantPos.set(p.x, gy + y, p.z);
      if (clear(wantAt, wantPos)) break;
    }
  }
  /** o'tirish/tushish paytida haydovchi tomondan qaraydigan kamera */
  function cinematic(dt) {
    const k = 1 - Math.exp(-dt * 4.5);
    camPos.lerp(wantPos, k); camAt.lerp(wantAt, k);
    camera.position.copy(camPos); camera.up.set(0, 1, 0); camera.lookAt(camAt);
  }

  function animate(dt) {
    pt += dt * 2.4; player.speed = 0; // eshik va o'tirish animatsiyasi tezlashtirilgan
    const face = () => Math.atan2(-Math.cos(car.ry), Math.sin(car.ry)); // eshikdan mashinaga qarab
    if (phase === 'walk') {
      const q = path[0];
      if (!q) { begin('open'); game.sound.play('carOpen'); return; }
      const dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz), s = 4.2 * dt;
      if (d <= s) { P.x = q.x; P.z = q.z; path.shift(); }
      else { P.x += dx / d * s; P.z += dz / d * s; player.yaw = Math.atan2(dx, dz); }
      P.y = streetGround(P.x, P.z); player.speed = 2.4; anim('walk');
      stepAt += s; if (stepAt > .75) { stepAt = 0; game.sound.step('stone'); }
    } else if (phase === 'open') {
      anim('idle'); const d = doorPos(); P.set(d.x, d.y, d.z);
      player.yaw = face(); car.model.setDoor(smooth(Math.min(1, pt / .55)));
      if (pt >= .65) { begin('sit'); from = { x: P.x, y: P.y, z: P.z, yaw: player.yaw }; anim('sit'); ch().group.userData.shadow.visible = false; }
    } else if (phase === 'sit' || phase === 'stand') {
      const k = smooth(Math.min(1, pt / .95)), s = seatPos();
      const a = phase === 'sit' ? from : { ...s, yaw: car.ry }, b = phase === 'sit' ? { ...s, yaw: car.ry } : { ...doorPos(), yaw: face() + Math.PI };
      let turn = b.yaw - a.yaw; turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
      // avval tos o'rindiqqa suriladi, oyoqlar keyin buriladi
      P.set(lerp(a.x, b.x, k), lerp(a.y, b.y, k) + Math.sin(k * Math.PI) * .06, lerp(a.z, b.z, k)); player.yaw = a.yaw + turn * k;
      if (phase === 'stand' && pt > .45) { anim('idle'); ch().group.userData.shadow.visible = true; }
      if (pt >= 1.05) { begin(phase === 'sit' ? 'close' : 'closeOut'); }
    } else if (phase === 'openOut') {
      car.model.setDoor(smooth(Math.min(1, pt / .5)));
      const s = seatPos(); P.set(s.x, s.y, s.z); player.yaw = car.ry; anim('sit');
      if (pt >= .55) begin('stand');
    } else if (phase === 'close' || phase === 'closeOut') {
      car.model.setDoor(1 - smooth(Math.min(1, pt / .4)));
      if (phase === 'close') { const s = seatPos(); P.set(s.x, s.y, s.z); player.yaw = car.ry; }
      if (pt >= .4) {
        game.sound.play('carClose');
        if (phase === 'close') { startDriving(); game.sound.play('carStart'); game.sound.engine(.25); }
        else { begin('done'); game.go('street', { seamless: true, at: { x: P.x, z: P.z, yaw: car.ry } }); }
      }
    }
    cinematic(dt);
  }

  /** bitta kichik qadam: harakat + 3 ta aylana bilan to'qnashuv */
  function integrate(h, yaw) {
    const c = car, px = c.x, pz = c.z, pry = c.ry;
    c.ry -= yaw * h; c.x += Math.sin(c.ry + slip) * c.v * h; c.z += Math.cos(c.ry + slip) * c.v * h; // slip: nos yo'nalishi bilan harakat yo'nalishi orasidagi burchak
    let best = 0;
    const r = cfg.w + .02, f = cfg.len / 2 - r + .04;
    let sx = 0, sz = 0, hit = false;
    for (let it = 0; it < 3; it++) {
      let again = false;
      for (const k of [f, -f, 0]) {
        const fx = Math.sin(c.ry), fz = Math.cos(c.ry);
        probe.x = c.x + fx * k; probe.z = c.z + fz * k;
        const bx = probe.x, bz = probe.z;
        world.ramming = Math.abs(c.v) > 1.5; const pushed = world.push(probe, r); world.ramming = false;
        if (!pushed) continue;
        let dx = probe.x - bx, dz = probe.z - bz; const d = Math.hypot(dx, dz);
        if (d < 1e-4) continue;
        if (d > best) { best = d; contact = { x: bx - dx / d * r, z: bz - dz / d * r, nx: dx / d, nz: dz / d }; }
        if (d > .35) { dx *= .35 / d; dz *= .35 / d; } // harakatdagi mashina urilsa bir zumda uloqtirib yubormaydi
        c.x += dx; c.z += dz; sx += dx; sz += dz; hit = again = true;
        if (k) c.ry += clamp((dx * Math.cos(c.ry) - dz * Math.sin(c.ry)) / k * .4, -.04, .04);
      }
      if (!again) break;
    }
    const fx = Math.sin(c.ry), fz = Math.cos(c.ry);
    if (world.blocked(c.x + fx * f, c.z + fz * f) || world.blocked(c.x - fx * f, c.z - fz * f)) {
      const s = Math.sign(c.v) || 1; contact = { x: c.x + fx * f * s, z: c.z + fz * f * s, nx: -fx * s, nz: -fz * s };
      c.x = px; c.z = pz; c.ry = pry; const impact = Math.abs(c.v); c.v = 0; slip = 0; drifting = false; return impact;
    }
    if (!hit) return 0;
    const n = Math.hypot(sx, sz) || 1, into = -(sx * fx + sz * fz) / n * Math.sign(c.v);
    if (into <= 0) return 0;
    const impact = Math.abs(c.v) * into;
    c.v *= 1 - into * into * .9;
    return impact;
  }

  /** yo'lda duch kelgan odamlar yiqiladi (tezlik yetarli bo'lsa) */
  function mowDown() {
    const c = car, people = game.host.city.parts.people, sp = Math.abs(c.v);
    if (!people?.knock || sp < 1.5) return;
    const fx = Math.sin(c.ry), fz = Math.cos(c.ry), way = Math.sign(c.v);
    for (const q of people.list) {
      if (q.hidden || q.down || q.clip === 'sit' || q.id === 'doorman' || Math.abs(q.x - c.x) > 5 || Math.abs(q.z - c.z) > 5) continue;
      const dx = q.x - c.x, dz = q.z - c.z, ahead = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (Math.abs(ahead) > cfg.len / 2 + .3 || Math.abs(side) > cfg.w + .28 || ahead * way < -.5) continue;
      // oldinga va yonga uloqtiriladi: mashina ustidan bosib o'tmaydi
      const on = way * sp * .45, out = (side < 0 ? -1 : 1) * (1.6 + sp * .28);
      if (!people.knock(q, fx * on + fz * out, fz * on - fx * out, fx * way, fz * way)) continue;
      game.sound.play('crashSoft'); shake = Math.max(shake, Math.min(.07, sp * .006));
      if (sp > 7) c.model.crash(clamp(side, -cfg.w, cfg.w), way * cfg.len / 2, 0, -way, sp * .35); // kuzovda yengil ezik
      c.v *= .88;
    }
  }

  /** urilgan boshqa mashina: nuqtaga eng yaqini */
  function other(at) {
    const traffic = game.host.city.parts.cars;
    let found = null, near = 3.8;
    const look = (x, z, v) => { const d = Math.hypot(x - at.x, z - at.z); if (d < near) { near = d; found = v; } };
    for (const w of wrecks) look(w.x, w.z, { wreck: w });
    for (const o of fleet.list) if (o !== car) look(o.x, o.z, { own: o });
    for (const o of traffic.cars) if (!o.hidden && Math.abs(o.x - at.x) < 6 && Math.abs(o.z - at.z) < 6) look(o.x, o.z, { npc: o });
    return found;
  }
  function crash(impact) {
    const at = contact; if (!at) return;
    const y = streetGround(at.x, at.z) + .75;
    // piyodaga tegilganda shunchaki to'xtaydi
    if ((game.host.city.parts.people?.list || []).some((q) => q.tr && !q.hidden && Math.hypot(q.x - at.x, q.z - at.z) < 1.4)) { game.sound.play('crashSoft'); return; }
    const mine = hull(car, cfg.w, cfg.len, at, at.nx, at.nz);
    car.model.crash(mine.x, mine.z, mine.nx, mine.nz, impact);
    const hit = other(at);
    if (hit?.own) {
      const o = hit.own;
      if (use(game, o)) {
        const p = hull(o, CARS[o.id].w, CARS[o.id].len, at, -at.nx, -at.nz);
        o.model.crash(p.x, p.z, p.nx, p.nz, impact);
        o.x -= at.nx * Math.min(.5, impact * .035); o.z -= at.nz * Math.min(.5, impact * .035); world.remove(o.shape); o.shape = box(world, o); sync(o);
      }
    } else if (hit) {
      const w = hit.wreck || makeWreck(game, hit.npc);
      if (w) {
        const p = hull(w, w.w, w.len, at, -at.nx, -at.nz);
        w.dents.hit(p.x, p.z, p.nx, p.nz, impact);
        const push = impact * (w.len > 7 ? .1 : .45);
        w.vx = -at.nx * push; w.vz = -at.nz * push; w.vr = (Math.random() - .5) * impact * .12; w.age = 0;
      }
    }
    game.sound.play(impact > 5 ? 'crash' : 'crashSoft');
    fx.crash(at.x, y, at.z, at.nx, at.nz, impact);
    shake = Math.min(.16, impact * .014);
    pv += mine.nz * impact * .02; rv += mine.nx * impact * .03;
  }

  function drive(dt, frozen) {
    const c = car, s = hud.state, a = frozen ? { x: 0, y: 0 } : game.input.axis(), held = (k) => !frozen && game.input.held(k);
    const pull = !frozen && s.drift, gas = frozen ? 0 : Math.max(s.gas || pull ? 1 : 0, a.y > .15 ? a.y : 0), brake = !frozen && (s.brake || a.y < -.15), hand = held('Space');
    const keysTurn = frozen ? 0 : clamp((s.right ? 1 : 0) - (s.left ? 1 : 0) || a.x, -1, 1);
    const turn = keysTurn;
    // drift: tezlikda rul + DRIFT (yoki Probel); qo'yib yuborilsa ham gaz va rul ushlab turilsa davom etadi
    if (!drifting) drifting = (pull || hand) && c.v > 6 && Math.abs(turn) > .25;
    else drifting = c.v > 4 && !brake && (pull || hand || (gas > 0 && turn * slip > .12)); // rul qo'yib yuborilsa yoki teskari burilsa tugaydi
    for (const [code, fn] of [['KeyL', toggleLights], ['KeyC', toggleView]]) { const d = held(code); if (d && !keys[code]) fn(); keys[code] = d; }
    const hurt = 1 - Math.min(.45, c.model.damage * .3); // shikastlangan motor sekinroq tortadi
    if (!frozen) {
      const v0 = c.v;
      braking = false;
      // pedallar birdan emas, bosilgan sari kuchayadi
      gasP += clamp(gas - gasP, -dt * 7, dt * 3); brakeP += clamp((brake ? 1 : 0) - brakeP, -dt * 8, dt * 4);
      if (hand && !drifting) { c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 8 * dt); braking = true; }
      else if (brake) {
        if (c.v > .05) { c.v = Math.max(0, c.v - (4 + 9 * brakeP) * dt); braking = true; hold = .3; }
        else if (hold > 0) { hold -= dt; braking = true; } // to'xtagach biroz turadi, keyin orqaga yuradi
        else c.v = Math.max(-6 * hurt, c.v - 3.6 * brakeP * dt);
      } else if (gas) {
        if (c.v < -.05) { c.v = Math.min(0, c.v + 11 * dt); braking = true; }
        else c.v += cfg.acc * gasP * hurt * Math.max(0, 1 - (c.v / (cfg.vmax * hurt)) ** 2) * (shift > 0 ? .25 : 1) * (gear < 2 ? 1.12 : 1) * dt;
      } else { hold = 0; c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), ((c.v < 0 ? 2.2 : .8) + Math.abs(c.v) * .045) * dt); }
      if (drifting) c.v = Math.max(0, c.v - Math.abs(slip) * (gas ? 1.4 : 5) * dt); // sirpanish tezlikni biroz yeydi
      accel += ((dt > 0 ? (c.v - v0) / dt : 0) - accel) * Math.min(1, dt * 8);
      throttle = gas ? gasP : brake && c.v < -.1 ? .5 : 0;
    }
    const sp0 = Math.abs(c.v);
    const rate = (turn === 0 || turn * steer < 0 ? 11 : 6) * dt;
    steer += clamp(turn - steer, -rate, rate);
    // tezlik oshgani sari rul burchagi kichrayadi; yon tezlanish cheklangan (arkada: 19 m/s²)
    const delta = steer * .74 / (1 + sp0 / 34), max = 19 / Math.max(1, sp0);
    const path = drifting ? steer * Math.min(1.7, 18 / Math.max(1, sp0)) : clamp(c.v * Math.tan(delta) / 2.5, -max, max); // harakat yo'lining burilishi
    const was = slip, lead = drifting ? turn * (pull || hand ? .72 : .55) : 0; // nos yo'ldan shuncha oldinroq buriladi
    if (!frozen) slip += (lead - slip) * Math.min(1, dt * (drifting ? 3.4 : 5));
    if (sp0 < .5) slip = 0;
    const yaw = path + (dt > 0 ? (slip - was) / dt : 0);
    bumped -= dt;
    if (!frozen) {
      const n = Math.max(1, Math.ceil(Math.abs(c.v) * dt / .3));
      let impact = 0; contact = null;
      for (let i = 0; i < n; i++) { impact = Math.max(impact, integrate(dt / n, yaw)); mowDown(); }
      const birds = game.host.city.parts.animals?.threats; if (birds) { birds.length = 0; birds.push({ x: c.x, z: c.z, r: 7 }); }
      if (impact > 2.2 && bumped <= 0) { bumped = .6; crash(Math.min(impact, 24)); if (impact > 6) c.v = -Math.sign(c.v) * Math.min(5, Math.abs(c.v) * .2); }
    }
    c.roll = (c.roll + c.v * dt / c.model.radius) % (Math.PI * 2);
    // kuzov qiyaligi: burilishda tashqariga, tormozda oldinga
    const m = c.model;
    m.group.position.set(c.x, streetGround(c.x, c.z), c.z);
    // osma prujinasi: kuzov tezlanish va burilishda og'ib, yengil tebranib tiklanadi
    pv += ((clamp(-accel * .0028, -.03, .036) - pitch) * 90 - pv * 11) * dt; pitch = clamp(pitch + pv * dt, -.06, .06);
    rv += ((clamp(-yaw * c.v * .0045, -.045, .045) - lean) * 90 - rv * 11) * dt; lean = clamp(lean + rv * dt, -.08, .08);
    m.group.rotation.set(pitch, c.ry, lean);
    hud.damaged(m.damage > 0);
    m.setRoll(c.roll); m.setSteer(Math.abs(slip) > .12 ? clamp(slip, -.6, .6) : -delta); // driftda old g'ildiraklar teskari buriladi
    const sliding = !frozen && Math.abs(slip) > .16 && sp0 > 4;
    fx.tyre(dt, sliding, sliding ? [-1, 1].map((side) => toWorld(c, side * (cfg.w - .14), -cfg.len * .31)) : null, streetGround(c.x, c.z));
    const stopped = Math.abs(c.v) < .05;
    m.lights({ on: lightsOn, brake: braking && (!stopped || brake || hand) ? 1 : 0, reverse: c.v < -.1 });
    horn -= dt;
    if (!frozen && (s.horn || held('KeyH')) && horn <= 0) { horn = .42; game.sound.play('horn'); }
    // motor: 5 pog'onali avtomat quti; aylanishlar har pog'onada ko'tarilib, almashganda tushadi
    const sp = Math.abs(c.v), tops = gearTops(cfg.vmax);
    shift -= dt;
    if (shift <= 0) {
      if (gear < 4 && sp > tops[gear] * (throttle > .6 ? .94 : .8)) { gear++; shift = .28; }
      else if (gear > 0 && sp < tops[gear - 1] * .62) { gear--; shift = .2; }
    }
    const want = frozen ? .14 : clamp(Math.max(.14 + throttle * (sp < 1 ? .22 : .06), sp / tops[gear]) - (shift > 0 ? .12 : 0), .12, 1);
    rpm += (want - rpm) * Math.min(1, dt * 10);
    game.sound.engine(rpm, frozen ? 0 : throttle, sp);
    game.sound.tyres(frozen ? 0 : clamp(Math.max((Math.abs(path * c.v) - 16) / 5, Math.abs(slip) > .16 && sp > 4 ? .55 + Math.abs(slip) * .6 : 0, (brake || (hand && !drifting)) && sp > 10 ? .75 : 0), 0, 1));
    turning = yaw;
    const letter = c.v < -.1 ? 'R' : stopped && !throttle ? 'P' : `D${gear + 1}`, kmh = Math.round(sp * 3.6);
    hud.speed(kmh, letter);
    return { kmh, letter, rpm, wheel: Math.abs(slip) > .12 ? clamp(-slip * 1.4, -1, 1) : steer };
  }

  const seen = new camera.position.constructor();
  /** kamerani baland devorlardan bir metrcha chetga suradi (do'kon soyabonlari devordan 0.95 m chiqqan) */
  function offWalls(p, r = 1.15) {
    world.each(p.x - r, p.z - r, p.x + r, p.z + r, (o) => {
      if (o.t !== 'poly' || o.h < 6) return;
      for (let i = 0, j = o.p.length - 1; i < o.p.length; j = i++) {
        const [ax, az] = o.p[j], ux = o.p[i][0] - ax, uz = o.p[i][1] - az;
        const u = clamp(((p.x - ax) * ux + (p.z - az) * uz) / (ux * ux + uz * uz || 1), 0, 1), dx = p.x - ax - ux * u, dz = p.z - az - uz * u, d = Math.hypot(dx, dz);
        if (d < r && d > 1e-6) { p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
      }
    });
  }

  function driverView(dt, info) {
    const c = car, rig = game.rig, first = !game.state.flags.carOut;
    const s = seatPos(); P.set(s.x, s.y, s.z); player.yaw = c.ry; player.speed = 0; anim('sit');
    if (first !== cockpit) { cockpit = first; rig.yaw = c.ry; rig.pitch = first ? .25 : .22; rig.snap = true; lastYaw = rig.yaw; lastPitch = rig.pitch; lastRy = c.ry; looked = 9; c.model.inside(first); }
    ch().group.visible = !first;
    const cab = c.model.cockpit();
    cab.update(info.wheel ?? steer, info.kmh, info.letter, info.rpm);
    tick++;
    if (first) {
      mapped -= dt; if (mapped <= 0) { mapped = .2; cab.map(world, c.x, c.z, c.ry); }
      if (tick % 3 === 0) cab.reflect(game.host.renderer, game.host.ext);
    }
    // barmoq bilan qaralgan bo'lsa kamera biroz kutadi, keyin mashina ortiga (old tomonga) qaytadi
    if (Math.abs(rig.yaw - lastYaw) > 1e-4 || Math.abs(rig.pitch - lastPitch) > 1e-4) looked = 0; else looked += dt;
    let dry = c.ry - lastRy; dry -= Math.round(dry / (Math.PI * 2)) * Math.PI * 2; lastRy = c.ry;
    if (first) rig.yaw += dry; // salonda ko'rinish mashina bilan birga buriladi
    let d = c.ry + (first ? 0 : slip * .7) - rig.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    if (first) {
      if (Math.abs(d) > 2.3) rig.yaw = c.ry - Math.sign(d) * 2.3;
      if (looked > 1.2 && Math.abs(c.v) > 1) { rig.yaw += d * (1 - Math.exp(-dt * 3)); rig.pitch += (.25 - rig.pitch) * (1 - Math.exp(-dt * 3)); }
      const e = toWorld(c, cfg.eye.x, cfg.eye.z), cp = Math.cos(rig.pitch);
      // bosh harakati: gazda orqaga, tormozda oldinga, burilishda tashqariga; yo'ldagi mayda titrash
      const fx = Math.sin(c.ry), fz = Math.cos(c.ry), back = clamp(accel * .0035, -.045, .035), out = clamp(turning * c.v * .0045, -.04, .04);
      const shake = Math.sin(tick * 2.3) * .0022 * Math.min(1, Math.abs(c.v) / 14);
      camera.position.set(e.x - fx * back - fz * out, streetGround(c.x, c.z) + cfg.eye.y + shake, e.z - fz * back + fx * out); camera.up.set(0, 1, 0);
      camera.lookAt(camera.position.x + Math.sin(rig.yaw) * cp, camera.position.y - Math.sin(rig.pitch), camera.position.z + Math.cos(rig.yaw) * cp);
    } else {
      if (looked > 1.4 && Math.abs(c.v) > .6) rig.yaw += d * (1 - Math.exp(-dt * (2.8 + Math.abs(c.v) * .16)));
      target.set(c.x, streetGround(c.x, c.z), c.z);
      rig.follow(dt, target, { dist: camera.aspect < 1 ? 7.6 : 6.6, pivot: 1.25, world, ground: streetGround, ceiling: streetCeiling });
      // devorga yaqin bo'lsa soyabonlar ichida qolmaydi; orqada devor bo'lsa tepadan qaraydi
      camera.getWorldDirection(seen).multiplyScalar(rig.cur + 1).add(camera.position);
      offWalls(camera.position);
      const near = clamp((4 - rig.cur) / 2, 0, 1);
      if (near > 0) {
        camera.position.y = Math.min(camera.position.y + (4 - rig.cur) * 1.6, streetCeiling(camera.position.x, camera.position.z));
        seen.lerp(wantAt.set(target.x + Math.sin(rig.yaw) * 1.4, target.y + .9, target.z + Math.cos(rig.yaw) * 1.4), near);
      }
      camera.lookAt(seen);
    }
    lastYaw = rig.yaw; lastPitch = rig.pitch;
  }

  const area = {
    scene: game.host.ext,
    world: null,
    ownsPlayer: true, // core qahramon va kamerani boshqarmaydi
    camera: { pitch: .2 },
    view: () => ({ near: cockpit ? .08 : .25, inside: 0 }),
    fov: (aspect) => (cockpit ? (aspect < 1 ? 78 : 64) : aspect < 1 ? 66 : 54),
    async enter({ car: id, from: mode } = {}) {
      ensureFleet(game);
      const chosen = fleet.list.find((c) => keyOf(c) === (id || fleet.last)) || fleet.list[0];
      if (!chosen || !use(game, chosen)) throw new Error('mashina modeli yo\'q');
      car = chosen; cfg = CARS[car.id]; fleet.last = keyOf(car);
      world = this.world = game.streetWorld();
      world.remove(car.shape); car.shape = null; car.v = 0; sync(car);
      // zina va kirish maydonchasiga mashina chiqmaydi
      curb = world.box(-17.2, 40, 17.2, 47.95, { cam: false, h: .4 });
      car.model.cockpit();
      hud ||= createCarHud(game, { onLights: toggleLights, onView: toggleView, onRepair: repair }); hud.show(); hud.active(false); hud.speed(0, 'P'); hud.lights(lightsOn);
      steer = throttle = accel = 0; hold = 0; braking = false; keys = {}; cockpit = false;
      drifting = false; gasP = brakeP = slip = pitch = pv = lean = rv = shake = 0; contact = null; fx ||= createCarFx(game.host.ext);
      if (!ch()) throw new Error('qahramon yo\'q');
      ch().group.visible = true;
      // piyoda kelgan bo'lsa eshikka yurib boradi; aks holda eshik oldidan boshlaydi
      if (mode !== 'street') { const d = doorPos(); P.set(d.x, d.y, d.z); }
      path = approach(); stepAt = 0;
      enterCinematic(); begin('walk'); player.yaw = car.ry;
      if (mode === 'street' && !path.length) { const d = doorPos(); P.set(d.x, d.y, d.z); }
    },
    update(dt, t) {
      if (!car) return;
      yieldTraffic(game, t);
      const frozen = game.ui.blocking || game.host.credits.open();
      if (frozen) hud.clear(); // menyu ochilganda bosib turilgan tugmalar qo'yib yuboriladi
      if (phase !== 'drive') { if (!frozen && phase !== 'done') animate(dt); else cinematic(dt); }
      else driverView(dt, drive(dt, frozen || game.busy));
      updateWrecks(game, dt);
      if (fx) { const h = toWorld(car, 0, cfg.len / 2 - .7); fx.update(dt, car.model.damage > .3 ? Math.min(1, car.model.damage - .3) : 0, h.x, streetGround(car.x, car.z) + cfg.cowl, h.z); }
      if (shake > .002) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; camera.position.z += (Math.random() - .5) * shake; shake *= Math.exp(-dt * 7); }
      const fov = area.fov(camera.aspect);
      if (Math.abs(camera.fov - fov) > .1) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
    exit() {
      if (!car) return;
      game.sound.engine(null); game.sound.tyres(0); hud?.hide(); fx?.dispose(); fx = null;
      world.remove(curb); curb = null;
      car.v = 0; car.model.setDoor(0); car.model.setSteer(0); car.model.lights({ on: false, brake: 0, reverse: false }); car.model.dropCockpit(); sync(car);
      car.shape = box(world, car); // to'xtab turgan mashina piyoda uchun to'siq
      if (ch()) { ch().group.userData.shadow.visible = true; ch().group.visible = true; }
      cockpit = false; car = null; phase = 'drive';
    },
    dispose() { disposeFleet(game); },
    actions() { return car && phase === 'drive' && Math.abs(car.v) < 1 ? [{ id: 'out', label: 'Mashinadan tushish', run: getOut }] : []; },
    /** sinov va diagnostika uchun */
    get debug() { return { damage: car && +car.model.damage.toFixed(3), wrecks: wrecks.length }; },
    /** sinov: mashinani berilgan joy va tezlikka qo'yadi */
    place(x, z, ry, v = 0) { if (car) Object.assign(car, { x, z, ry, v }); },
    get car() { return car && { id: car.id, x: car.x, z: car.z, ry: car.ry, v: car.v, phase }; },
  };
  return area;
}
