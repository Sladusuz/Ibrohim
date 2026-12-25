// 'lift' rejimi: lift kabinasi va qavat koridori (bitta uzluksiz sahna). Egasi: lift/xona quruvchisi.
// reception.js foyedagi lift eshigi uchun shu yerdagi lobbyHooks ni chaqiradi. Geometriya: lift-build.js.
import * as THREE from 'three';
import './lift.css';
import { LOBBY } from './world.js';
import { World } from './physics.js';
import { buildLift, buildPortal, panelKey, HALL, DOORS, PANEL } from './lift-build.js';
import { TOWER } from '../config.js';

const PI = Math.PI, clamp = THREE.MathUtils.clamp;
const smooth = (k) => k * k * (3 - 2 * k);
const wrap = (a) => a - Math.round(a / (PI * 2)) * PI * 2;
let cabFloor = 1; // kabina turgan qavat (foye va koridor uchun umumiy)
const STAND = [-.13, .56], STAND_FIRST = [.1, 1.5]; // kabinada turish joyi (ko'zguda ko'rinadi); 1-shaxsda eshikdan uzoqroq

/** ekranga qisqa bosish (surish emas) -> raycaster; qaytgan funksiya tinglovchini olib tashlaydi */
function onTap(game, fn) {
  const { canvas, camera } = game.host, ray = new THREE.Raycaster(), p = new THREE.Vector2(), down = new Map();
  const start = (e) => down.set(e.pointerId, [e.clientX, e.clientY, performance.now()]);
  const end = (e) => {
    const s = down.get(e.pointerId); down.delete(e.pointerId);
    if (!s || e.type !== 'pointerup' || game.busy || Math.hypot(e.clientX - s[0], e.clientY - s[1]) > 14 || performance.now() - s[2] > 900) return;
    const r = canvas.getBoundingClientRect(); p.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    camera.updateMatrixWorld(); ray.setFromCamera(p, camera); fn(ray);
  };
  canvas.addEventListener('pointerdown', start); canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  return () => { canvas.removeEventListener('pointerdown', start); canvas.removeEventListener('pointerup', end); canvas.removeEventListener('pointercancel', end); };
}

/** personajni nuqtalar bo'ylab yurgizish; yetib borganda true */
function follow(game, path, dt, st) {
  const P = game.player.position, speed = 1.35; let left = speed * dt;
  while (path.length && left > 0) {
    const [x, z] = path[0], dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
    if (d <= left) { P.x = x; P.z = z; left -= d; path.shift(); continue; }
    P.x += dx / d * left; P.z += dz / d * left; game.player.yaw += wrap(Math.atan2(dx, dz) - game.player.yaw) * Math.min(1, dt * 12); left = 0;
  }
  game.player.speed = path.length ? speed : 0;
  if (path.length && (st.stride = (st.stride || 0) + speed * dt) > .7) { st.stride = 0; game.sound.step(st.surface, 1); }
  return !path.length;
}

// ================================================================ foyedagi eshik
let lobby = null;
const LX = LOBBY.lift.x, LZ = LOBBY.lift.z, DOOR_Z = LOBBY.minZ + .34;

function callLobby(game) {
  if (!lobby || lobby.state !== 'closed') return;
  if (!game.state.hasKey) { game.sound.play('error'); game.host.toast('Lift kalit bilan ishlaydi: avval qabulxonaga murojaat qiling'); return; }
  const from = cabFloor > 1 ? cabFloor : clamp(game.state.floor, 3, 9);
  lobby.state = 'called'; lobby.from = from; lobby.t = 0; lobby.d = clamp(from * .2, 1.1, 2.6);
  lobby.p.lit(true); game.sound.play('click');
}
function boardLobby() { if (lobby?.state === 'open') { lobby.state = 'board'; lobby.path = [[LX, DOOR_Z + .8], [LX, DOOR_Z + .31]]; } }

export const lobbyHooks = {
  enter(game) {
    this.exit();
    const p = buildPortal({ floor: cabFloor });
    p.group.position.set(LX, LOBBY.floor, LOBBY.minZ); game.host.ext.add(p.group);
    const arriving = game.mode === 'lift'; // hozirgina liftdan tushildi
    lobby = { p, state: arriving ? 'open' : 'closed', k: arriving ? 1 : 0, t: arriving ? 2.4 : 0, shown: cabFloor, surface: 'tile', world: null, walls: [] };
    if (arriving) { cabFloor = 1; p.indicator(1); }
    p.doors.set(lobby.k);
    lobby.off = onTap(game, (ray) => {
      const P = game.player.position;
      if (Math.hypot(P.x - LX, P.z - LZ) < 4 && ray.intersectObject(p.call).length) callLobby(game);
    });
  },
  exit() { if (!lobby) return; lobby.off(); for (const w of lobby.walls) lobby.world.remove(w); lobby.p.dispose(); lobby = null; },
  update(game, dt) {
    const L = lobby; if (!L || game.ui.blocking) return;
    const P = game.player.position;
    if (!L.world && game.area?.world) { // portal ichiga kirib ketilmasin
      L.world = game.area.world; L.walls.push(L.world.box(LX - 1.33, LOBBY.minZ - .5, LX + 1.33, DOOR_Z, { h: 4.3 }));
    }
    if (L.state === 'called') {
      L.t += dt;
      const f = Math.max(1, Math.round(L.from + (1 - L.from) * Math.min(1, L.t / L.d)));
      if (f !== L.shown) { L.shown = f; L.p.indicator(f, -1); }
      if (L.t >= L.d) { L.state = 'open'; L.t = 0; cabFloor = 1; L.p.indicator(1); L.p.lit(false); game.sound.play('ding'); game.sound.play('door'); }
    } else if (L.state === 'open') {
      const a = game.input.axis(), inDoor = Math.abs(P.x - LX) < .65 && P.z < DOOR_Z + .36;
      if (inDoor && L.k > .9 && Math.hypot(a.x, a.y) > .2 && Math.cos(game.player.yaw) < -.5) boardLobby(); // eshikka qarab yurib kirdi
      L.t = inDoor ? 0 : L.t + dt;
      if (L.t > 4) { L.state = 'closed'; game.sound.play('door'); }
    } else if (L.state === 'board') {
      game.player.velocity.set(0, 0, 0);
      if (follow(game, L.path, dt, L)) { L.state = 'gone'; game.go('lift', { at: 'cabin' }); }
    }
    const want = L.state === 'open' || L.state === 'board' || L.state === 'gone' ? 1 : 0;
    if (L.k !== want) { L.k = clamp(L.k + (want ? dt : -dt) / .9, 0, 1); L.p.doors.set(smooth(L.k)); }
  },
  actions(game) {
    const L = lobby; if (!L) return [];
    const at = { id: 'lift', x: LX, z: LZ + .9, radius: 1.7 };
    if (L.state === 'open') return [{ ...at, label: 'Liftga kirish', run: boardLobby }];
    return L.state === 'closed' ? [{ ...at, label: 'Liftni chaqirish', run: () => callLobby(game) }] : [];
  },
};

// ================================================================ lift + koridor
export default function createLift(game) {
  const P = game.player.position, camera = () => game.host.camera;
  const world = new World(4);
  const X = HALL.w / 2;
  world.box(-3, -HALL.len - 1, -X, .2, { h: 3 }); world.box(X, -HALL.len - 1, 3, .2, { h: 3 });
  world.box(-X, -HALL.len - 1, X, -HALL.len, { h: 3 });
  world.box(-X, -.12, X, 1, { cam: false }); // lift eshigi: piyoda o'zi kirmaydi, kirish avtomatik
  world.box(-.45, -HALL.len, .45, -HALL.len + .4, { h: .8, cam: false }); // stolcha

  let L = null; // qurilgan sahna
  let view = 'hall';            // 'hall' | 'cabin' | 'panel'
  let script = null;            // avtomatik harakat
  let ride = null, pending = null, called = null, lit = null;
  let here = 2;                 // koridor qaysi qavatniki
  let k = 0, want = 0;          // eshiklar: 0 yopiq .. 1 ochiq
  let idle = 0, closeIn = 0, exitIn = 0, leafK = 0, leafWant = 0, shown = '';
  let blend = null, offTap = null, hint = null, camLit = 0, armed = false, fresh = false;
  const step = { surface: 'carpet' };
  const cvec = new THREE.Vector3(), tvec = new THREE.Vector3();

  const fovFor = (aspect) => (view === 'cabin' ? (aspect < 1 ? 72 : 56) : aspect < 1 ? 66 : 54);
  const show = (text, dir = 0) => { const key = `${text}|${dir}`; if (key !== shown) { shown = key; L.indicator(text, dir); } };
  const light = (key, hold = 0) => { lit = key; camLit = hold; L.lights(lit, game.state.floor); };
  function setView(v, dur = 0) {
    if (dur) blend = { pos: camera().position.clone(), q: camera().quaternion.clone(), t: 0, d: dur };
    view = v;
    game.ui.root.classList.toggle('lift-panel', v === 'panel');
    if (v === 'cabin') aim();
  }
  function aim() { const first = game.state.firstPerson; game.rig.yaw = PI + (first ? .38 : 0); game.rig.pitch = first ? -.05 : .08; }
  function setHere(f) { here = f; L.corridor.setFloor(f, f === game.state.floor); }
  const floorName = (f) => (f === 1 ? 'foye' : `${f}-qavat`);

  // ---------- tugmalar ----------
  function press(key) {
    if (!L || script || ride) return;
    game.sound.play('click');
    if (key === 'bell') { light(key, .7); game.sound.play('ding'); game.host.toast("Dispetcher: eshitaman, lift soz ishlayapti!"); return; }
    if (key === 'open') { light(key, .7); pending = null; openDoors(); return; }
    if (key === 'close') { light(key, .7); want = 0; exitIn = 0; closeIn = 0; return; }
    if (key === cabFloor) { light(key, .8); pending = null; openDoors(); if (view === 'panel') closeIn = 0; back(); return; }
    light(key); pending = key; want = 0; exitIn = 0; closeIn = 0;
    back(.55);
  }
  let backIn = 0;
  function back(delay = .35) { if (view === 'panel') backIn = delay; }
  function openDoors() { if (want !== 1) game.sound.play('door'); want = 1; closeIn = 0; exitIn = 1.8; }
  function openPanel() {
    if (view !== 'cabin' || script || ride) return;
    exitIn = 0; closeIn = 0; backIn = 0; setView('panel', .6);
  }
  function closePanel() { if (view === 'panel') { backIn = 0; setView('cabin', .5); } }

  // ---------- kirish / chiqish ----------
  function board() {
    if (script || view !== 'hall' || k < .9) return;
    setView('cabin', 1.5); closeIn = 0; exitIn = 0; armed = false;
    const path = [[0, -.55], STAND]; if (P.z < -1.3 || Math.abs(P.x) > .45) path.unshift([0, -1.0]);
    script = { type: 'board', path };
  }
  function leaveCab() {
    if (script || ride || view === 'hall' || k < .9) return;
    if (view === 'panel') setView('cabin');
    exitIn = 0; pending = null; light(null);
    if (cabFloor === 1) script = { type: 'lobby', path: [[0, .05]] };
    else { setView('hall', 1.3); game.rig.yaw = PI; game.rig.pitch = .2; game.rig.snap = true; script = { type: 'out', path: [[0, -.5], [0, -1.9]] }; }
  }
  function call() {
    if (script || view !== 'hall' || called || want === 1) return;
    game.sound.play('click'); L.corridor.lit(true);
    called = { from: cabFloor, t: 0, d: cabFloor === here ? .5 : clamp(Math.abs(here - cabFloor) * .18, 1, 2.8) };
  }
  function unlock() {
    if (script || view !== 'hall') return;
    if (!game.state.hasKey) { game.sound.play('error'); L.corridor.deny(0); game.host.toast('Eshik qulflangan: kalit kerak'); return; }
    if (!game.state.held) game.hold('keycard');
    if (game.state.objective === 'lift') game.setObjective('room');
    setView('hall', .8);
    script = { type: 'unlock', path: [[.78, DOORS[0].z]], phase: 0, t: 0 };
  }
  function locked(i) {
    game.sound.play('error'); L.corridor.deny(i);
    game.host.toast(i === 0 ? "Bu qavatda sizning xonangiz yo'q" : "Qulflangan: bu boshqa mehmonning xonasi");
  }

  // ---------- kamera ----------
  function cabinCamera() {
    const c = camera(), aspect = c.aspect;
    if (view === 'panel') {
      const tan = Math.tan(THREE.MathUtils.degToRad(fovFor(aspect)) / 2);
      const dist = Math.max(PANEL.h / (.68 * 2 * tan), PANEL.w / (.74 * 2 * tan * aspect)), y = PANEL.y - .065; // pastdagi tugmacha panelni to'smasin
      c.position.set(PANEL.x, y, dist); c.lookAt(PANEL.x, y, 0);
    } else if (game.state.firstPerson) {
      const yaw = game.rig.yaw, pitch = game.rig.pitch, cp = Math.cos(pitch);
      c.position.set(P.x, 1.6, P.z);
      c.lookAt(tvec.set(P.x + Math.sin(yaw) * cp, 1.6 - Math.sin(pitch), P.z + Math.cos(yaw) * cp));
    } else {
      // chap oldingi panel, ko'zgu, eshik va qahramon bir kadrda; barmoq bilan biroz buriladi
      const off = clamp(wrap(game.rig.yaw - PI), -.75, .75); game.rig.yaw = PI + off;
      const pitch = game.rig.pitch = clamp(game.rig.pitch, -.12, .32);
      const px = -.2, pz = .55, co = Math.cos(off), si = Math.sin(off), ox = 1.1, oz = 2.3;
      c.position.set(px + ox * co + oz * si, 1.68 + (pitch - .08) * 1.6, pz - ox * si + oz * co);
      c.lookAt(cvec.set(px - .17 * co, 1.29, pz + .17 * si));
    }
    if (ride) { // tezlanish silkinishi va mayin titrash
      const r = ride, up = Math.sign(r.to - r.from);
      const jolt = Math.sin(Math.min(1, r.t / .7) * PI) * -.022 + Math.sin(clamp((r.t - r.d + .7) / .7, 0, 1) * PI) * .018;
      c.position.y += up * jolt + Math.sin(r.t * 47) * .0022;
    }
  }
  function doorCamera() { const c = camera(); c.position.set(-1.02, 1.78, DOORS[0].z + 1.75); c.lookAt(1.3, 1.08, DOORS[0].z - .12); }

  return {
    scene: null,
    world,
    ground: () => 0,
    step: 'carpet',
    speed: { walk: 1.7, run: 3.2 },
    camera: { dist: 2.4, pivot: 1.66, shoulder: .26, pitch: .2, hideBelow: .8, ceiling: 2.7, box: { minX: -1.2, maxX: 1.2, minZ: -HALL.len + .15, maxZ: -.2 } },
    env: () => L?.env,
    envIntensity: .8,
    ownsPlayer: false,
    view: () => ({ scene: L?.scene, near: .05, inside: 1 }),
    fov: (aspect) => fovFor(aspect),
    /** params: {from, at?: 'cabin'} - foyedan kabinaga, xonadan o'z eshigimiz oldiga */
    async enter({ from, at } = {}) {
      L = buildLift({ floors: TOWER.floors }); this.scene = L.scene;
      const render = L.mirror.onBeforeRender;
      L.mirror.onBeforeRender = function (...a) { // 1-shaxsda qahramon yashirin, lekin ko'zguda ko'rinadi
        const g = game.player.character?.group, was = g?.visible;
        if (g && view === 'cabin') g.visible = true;
        render.apply(this, a);
        if (g) g.visible = was;
      };
      script = ride = called = blend = null; pending = lit = null; shown = ''; armed = false; idle = closeIn = exitIn = backIn = camLit = 0; leafK = leafWant = 0; k = want = 0;
      const mine = game.state.floor;
      const inCab = at === 'cabin' || from === 'lobby';
      if (inCab) {
        cabFloor = 1; setHere(mine); view = 'cabin';
        game.player.place(STAND[0], 0, STAND[1], PI); k = .7;
      } else {
        setHere(mine); view = 'hall';
        if (from === 'room') { game.player.place(.55, 0, DOORS[0].z, 0); leafK = 1; }
        else { cabFloor = mine; game.player.place(0, 0, -1.9, PI); }
      }
      this.ownsPlayer = inCab; setView(view);
      L.corridor.open(leafK); L.doors.set(k); L.lights(null, mine); show(cabFloor);
      hint ||= game.ui.el('div', 'lift-hint', game.ui.root, 'Qavat tugmasini bosing');
      offTap = onTap(game, (ray) => {
        if (!L) return;
        if (view === 'hall') { if (!script && P.z > -3 && ray.intersectObject(L.corridor.call).length) call(); return; }
        const hit = ray.intersectObject(L.panel)[0]; if (!hit) return;
        if (view === 'cabin') openPanel();
        else { const key = panelKey(hit.uv.x, hit.uv.y, TOWER.floors); if (key !== null) press(key); }
      });
      fresh = true; // core enter() dan keyin kamerani o'zi qo'yadi: birinchi kadrda qayta to'g'rilanadi
    },
    exit() {
      offTap?.(); offTap = null; hint?.remove(); hint = null; game.ui.root.classList.remove('lift-panel');
      game.sound.engine(null); game.player.character?.group && (game.player.character.group.visible = true);
      this.ownsPlayer = false;
      if (L) L.dispose(); L = null; this.scene = null; script = ride = called = null;
    },
    update(dt) {
      if (!L) return;
      if (game.ui.blocking) dt = 0; // menyu ochiq: lift kutadi
      if (fresh) { fresh = false; if (view === 'cabin') aim(); }
      const ch = game.player.character, axis = game.input.axis(), push = Math.hypot(axis.x, axis.y);
      if (this.ownsPlayer) game.player.speed = 0;

      // eshiklar
      if (k !== want) { k = clamp(k + (want ? dt : -dt) / .95, 0, 1); L.doors.set(smooth(k)); }
      // koridordan chaqirish
      if (called) {
        called.t += dt;
        const f = Math.round(called.from + (here - called.from) * Math.min(1, called.t / called.d));
        show(f, called.from === here ? 0 : Math.sign(here - called.from));
        if (called.t >= called.d) { called = null; cabFloor = here; show(here); L.corridor.lit(false); want = 1; idle = 0; game.sound.play('ding'); game.sound.play('door'); }
      }
      // safar
      if (pending !== null && !ride && !script && k === 0 && view !== 'hall') {
        ride = { from: cabFloor, to: pending, t: 0, d: clamp(1.7 + Math.abs(pending - cabFloor) * .2, 2.2, 5.6) }; pending = null;
      }
      if (ride) {
        const r = ride; r.t += dt;
        const u = clamp((r.t - .25) / (r.d - .5), 0, 1), f = Math.round(r.from + (r.to - r.from) * smooth(u)), dir = Math.sign(r.to - r.from);
        show(f, dir);
        const v = Math.sin(u * PI); game.sound.engine(r.t < r.d && !game.ui.blocking ? .04 + v * .14 : null);
        L.slit.visible = v > .2; L.slit.position.y = (((dir > 0 ? -1 : 1) * r.t * (1.4 + v * 2.4)) % 2.2 + 2.2) % 2.2 + .1;
        L.corridor.group.visible = false; L.lobbyGlow.visible = false;
        if (r.t >= r.d) {
          ride = null; cabFloor = r.to; L.slit.visible = false; game.sound.engine(null); game.sound.play('ding');
          show(r.to); light(null);
          if (r.to > 1) { setHere(r.to); if (r.to === game.state.floor && game.state.objective === 'lift') game.setObjective('room'); }
          if (view === 'panel') setView('cabin', .5);
          openDoors();
        }
      } else { L.corridor.group.visible = cabFloor > 1 || view === 'hall'; L.lobbyGlow.visible = cabFloor === 1 && view !== 'hall'; }

      // kabinada turish joyi ko'rinishga mos
      if (view !== 'hall' && !script) {
        const [sx, sz] = game.state.firstPerson ? STAND_FIRST : STAND, m = Math.min(1, dt * 6);
        P.x += (sx - P.x) * m; P.z += (sz - P.z) * m; game.player.yaw = game.state.firstPerson ? game.rig.yaw : PI;
      }

      // vaqtlar
      if (backIn > 0 && (backIn -= dt) <= 0) closePanel();
      if (camLit > 0 && (camLit -= dt) <= 0) light(pending);
      if (closeIn > 0 && (closeIn -= dt) <= 0 && want) { want = 0; game.sound.play('door'); }
      if (push < .15) armed = true; // yurib kirilgan joystik qo'yib yuborilgandan keyingina chiqishga o'tadi
      if (view === 'cabin' && !script && !ride && k === 1 && want === 1) {
        if (armed && push > .4) leaveCab(); else if (exitIn > 0 && (exitIn -= dt) <= 0) leaveCab();
      }

      // koridorda: eshik ochiq bo'lsa ostonadan kirish; uzoqlashilsa yopiladi
      if (view === 'hall' && !script) {
        if (want === 1) {
          if (k > .9 && P.z > -.6 && Math.abs(P.x) < .62 && push > .2 && Math.cos(game.player.yaw) > .5) board(); // eshikka qarab yurilsa
          idle = P.z < -1.5 ? idle + dt : 0; if (idle > 3) { want = 0; idle = 0; game.sound.play('door'); }
        }
        if (want === 0 && k > 0 && P.z > -.9 && Math.abs(P.x) < .75) want = 1; // sensor
      }
      this.camera.box.maxZ = view === 'hall' && k > .6 ? 1.7 : -.2;

      // o'z eshigimiz
      if (leafWant !== leafK) { leafK = clamp(leafK + (leafWant ? dt : -dt) / .9, 0, 1); L.corridor.open(smooth(leafK)); }
      L.corridor.update(dt);

      // avtomatik harakatlar
      const s = script;
      if (s) {
        this.ownsPlayer = true; game.player.velocity.set(0, 0, 0);
        if (s.type === 'unlock') {
          if (s.phase === 0 && follow(game, s.path, dt, step)) { s.phase = 1; s.t = 0; }
          if (s.phase >= 1) {
            s.t += dt;
            if (s.phase === 1) game.player.yaw += wrap(PI / 2 - game.player.yaw) * Math.min(1, dt * 9);
            if (s.phase === 1 && s.t > .35) { s.phase = 2; L.corridor.unlock(true); game.sound.play('pickup'); }
            if (s.phase === 2 && s.t > .8) { s.phase = 3; leafWant = 1; game.sound.play('door'); }
            if (s.phase === 3 && s.t > 1.8) { s.phase = 4; s.path = [[1.75, DOORS[0].z]]; }
            if (s.phase === 4 && follow(game, s.path, dt, step)) { s.phase = 5; game.go('room'); }
          }
        } else if (follow(game, s.path, dt, step)) {
          if (s.type === 'board') { game.player.yaw += wrap(PI - game.player.yaw) * Math.min(1, dt * 9); if (Math.abs(wrap(PI - game.player.yaw)) < .06) { game.player.yaw = PI; script = null; closeIn = 1.1; } }
          else if (s.type === 'out') { script = null; this.ownsPlayer = false; game.rig.yaw = PI; game.rig.snap = false; idle = 0; }
          else if (s.type === 'lobby') { s.type = 'wait'; game.go('lobby'); }
        }
      } else this.ownsPlayer = view !== 'hall';

      // kamera (ownsPlayer): kabina, panel yoki eshik ochish sahnasi
      const aspect = camera().aspect, f = fovFor(aspect);
      if (Math.abs(camera().fov - f) > .05) { camera().fov += (f - camera().fov) * Math.min(1, dt * 7); camera().updateProjectionMatrix(); }
      if (this.ownsPlayer) {
        const moving = game.player.speed > .2;
        ch.play(moving ? 'walk' : 'idle'); game.player._name = ''; // core keyin qaytadan tanlaydi
        if (view !== 'hall') cabinCamera();
        else if (s?.type === 'unlock') doorCamera();
        else game.rig.follow(dt, P, { ...this.camera, world, ground: this.ground });
        if (blend) {
          blend.t += dt; const e = smooth(Math.min(1, blend.t / blend.d));
          camera().position.lerpVectors(blend.pos, cvec.copy(camera().position), e);
          camera().quaternion.slerpQuaternions(blend.q, camera().quaternion.clone(), e);
          if (blend.t >= blend.d) blend = null;
        }
        ch.group.visible = view !== 'panel' && !(game.state.firstPerson && view === 'cabin');
      } else blend = null;
    },
    actions() {
      if (!L || script || ride) return [];
      if (view === 'panel') return [{ id: 'panel-close', label: 'Panelni yopish', run: closePanel }];
      if (view === 'cabin') {
        const list = [], mine = game.state.floor;
        if (pending !== null) return list;
        if (k === 1) list.push({ id: 'out', label: 'Liftdan chiqish', run: leaveCab });
        list.push({ id: 'panel', label: 'Tugmalar paneli', run: openPanel });
        for (const f of [mine, 1]) if (f !== cabFloor) list.push({ id: `floor-${f}`, label: f === 1 ? "Foyega (1-qavat)" : `${floorName(f)}ga (xonam)`, run: () => press(f) });
        if (k < 1) list.push({ id: 'open', label: 'Eshikni ochish', run: () => press('open') });
        return list;
      }
      const list = [];
      if (want === 1) list.push({ id: 'board', label: 'Liftga kirish', x: 0, z: -.6, radius: 1.8, run: board });
      else if (!called) list.push({ id: 'call', label: 'Liftni chaqirish', x: .7, z: -.55, radius: 1.5, run: call });
      DOORS.forEach((d, i) => {
        const x = d.side * (X - .35);
        if (i === 0 && here === game.state.floor) list.push({ id: 'room', label: 'Kalit bilan ochish', x, z: d.z, radius: 1.25, run: unlock });
        else list.push({ id: `door-${d.n}`, label: `${here}0${d.n}-xona eshigi`, x, z: d.z, radius: .85, run: () => locked(i) });
      });
      return list;
    },
    /** sinov/diagnostika uchun */
    get debug() { return { view, k, want, cabFloor, here, ride: !!ride, script: script?.type, press, L }; },
  };
}
