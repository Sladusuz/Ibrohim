// O'yin menejeri: rejimlar ('street','drive','lobby','lift','room'; 'city' - main.js dagi orbit ko'rinish),
// holat (localStorage), qahramon va uchinchi shaxs kamerasi, umumiy boshqaruv/HUD/tovush. Interfeyslar: ./README.md
import { createEmotes, EMOTES } from './emotes.js';
import * as THREE from 'three';
import './game.css';
import { createUI } from './ui.js';
import { createInput } from './input.js';
import { createSound } from './audio.js';
import { buildStreetWorld } from './world.js';
import { uniforms } from '../exterior/shared.js';
import { START_FLOOR, TOWER, FIRST_FLOOR } from '../config.js';

const KEY = 'samo.game.v1';
const fresh = () => ({ v: 1, floor: START_FLOOR, hasKey: false, checkedIn: false, objective: 'checkin', held: null, firstPerson: false, muted: false, flags: {} });
export const OBJECTIVES = {
  checkin: "Mehmonxonaga kiring va qabulxonada ro'yxatdan o'ting",
  lift: "Liftga chiqib, {floor}-qavatga ko'tariling",
  room: "{floor}-qavatda xonangizga kiring",
  explore: "Erkin sayr qiling: shahar, mashina va xonangiz sizniki",
};
const AREAS = {
  street: () => import('./street.js'), drive: () => import('./car.js'), lobby: () => import('./reception.js'),
  lift: () => import('./lift.js'), room: () => import('./rooms.js'), mall: () => import('./mall.js'), mosque: () => import('./mosque.js'), nest: () => import('./nest.js'),
};
const realCharacter = import.meta.glob('./character.js'); // boshqa fayl yo'q bo'lsa ham yig'iladi
/** role: 'player' | 'receptionist' | 'guest' */
export async function makeCharacter(renderer, role) {
  const load = realCharacter['./character.js'];
  if (load) try { return await (await load()).createCharacter({ renderer, role }); } catch (e) { console.error('qahramon yuklanmadi', e); }
  return (await import('./placeholder.js')).createCharacter({ renderer, role });
}
const lerpAngle = (a, b, k) => { let d = b - a; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; return a + d * k; };
const clamp = THREE.MathUtils.clamp;

export function createGame(host) {
  const { renderer, canvas, camera } = host;
  let state = fresh();
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1) state = { ...state, ...s, flags: { ...s.flags } }; } catch { /* shaxsiy rejim */ }
  state.floor = clamp(state.floor | 0, FIRST_FLOOR, TOWER.floors);

  const sound = createSound({ muted: state.muted });
  const ui = createUI({ sound, toast: host.toast });
  const items = new Map(), areas = new Map(), leaving = [];
  let area = null, mode = 'city', switching = false, running = false, epoch = 0, streetWorld = null, heldObject = null, stride = 0, idle = 9;

  const input = createInput({ canvas, stick: ui.stick, onKey(e) {
    if (host.credits.open()) return false;
    if (ui.blocking) return ui.key(e);
    if (switching) return false;
    if (e.repeat) return false;
    if (e.code === 'KeyE') { ui.run(0); return true; }
    if (e.code === 'KeyV') { toggleView(); return true; }
    if (e.code === 'KeyG') { if (!e.repeat) emoteMenu(); return true; }
    if (e.code === 'Space' && !area?.ownsPlayer) { if (!e.repeat) emote('jump'); return true; }
    if (e.code === 'KeyM') { toggleMute(); return true; }
    if (e.code === 'Escape') { menu(); return true; }
    return false;
  } });
  // iOS tovushi birinchi teginishda ochiladi
  for (const n of ['pointerdown', 'touchend', 'keydown']) addEventListener(n, () => { if (running) sound.unlock(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { input.clear(); sound.suspend(); } else if (running) sound.unlock(); });

  // ---------- qahramon ----------
  const player = {
    position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, speed: 0, radius: .3, character: null, anim: null, visible: true, _name: '',
    place(x, y, z, yaw = this.yaw) { this.position.set(x, y, z); this.yaw = yaw; this.velocity.set(0, 0, 0); this.speed = 0; rig.yaw = yaw; rig.snap = true; this.sync(); },
    face(x, z) { this.yaw = Math.atan2(x - this.position.x, z - this.position.z); this.sync(); },
    mount(scene) { if (this.character && scene) scene.add(this.character.group); },
    sync() { const g = this.character?.group; if (!g) return; g.position.copy(this.position); g.rotation.y = this.yaw; },
  };

  // ---------- kamera ----------
  const piv = new THREE.Vector3(), want = new THREE.Vector3(), dir = new THREE.Vector3();
  const rig = {
    yaw: 0, pitch: .2, zoom: 1, cur: 4, snap: true,
    get first() { return state.firstPerson; },
    /** nishon (oyoq nuqtasi) ortidan kuzatish. o: {dist, pivot, shoulder, ceiling, box, world, ground, eye} */
    follow(dt, target, o = {}) {
      const { dist = 4, pivot = 1.55, eye = 1.62, shoulder = 0 } = o, cp = Math.cos(this.pitch);
      dir.set(Math.sin(this.yaw) * cp, -Math.sin(this.pitch), Math.cos(this.yaw) * cp);
      camera.up.set(0, 1, 0);
      if (state.firstPerson) {
        camera.position.set(target.x, target.y + eye, target.z); camera.lookAt(piv.copy(camera.position).add(dir)); this.cur = 0; return;
      }
      piv.set(target.x - Math.cos(this.yaw) * shoulder, target.y + pivot, target.z + Math.sin(this.yaw) * shoulder); // yelka osha
      const b = o.box; if (b) { piv.x = clamp(piv.x, b.minX, b.maxX); piv.z = clamp(piv.z, b.minZ, b.maxZ); }
      const D = dist * this.zoom; want.copy(piv).addScaledVector(dir, -D);
      let t = o.world ? o.world.cast(piv, want) : 1;
      const lim = (a, b, v) => { if (b !== a) { const u = (v - a) / (b - a); if (u >= 0 && u < t) t = u; } };
      const ceil = typeof o.ceiling === 'function' ? o.ceiling(want.x, want.z) : o.ceiling;
      if (ceil !== undefined && want.y > ceil) lim(piv.y, want.y, ceil);
      const floor = (o.ground ? o.ground(want.x, want.z) : target.y) + .3; if (want.y < floor) lim(piv.y, want.y, floor);
      if (b) { if (want.x < b.minX) lim(piv.x, want.x, b.minX); if (want.x > b.maxX) lim(piv.x, want.x, b.maxX); if (want.z < b.minZ) lim(piv.z, want.z, b.minZ); if (want.z > b.maxZ) lim(piv.z, want.z, b.maxZ); }
      const free = t >= 1 ? D : Math.max(.15, D * t - .15);
      // to'siq oldida darhol yaqinlashadi, bo'shaganda sekin uzoqlashadi
      this.cur = this.snap || free < this.cur ? free : this.cur + (free - this.cur) * (1 - Math.exp(-dt * 4)); this.snap = false;
      camera.position.copy(piv).addScaledVector(dir, -this.cur);
      camera.lookAt(want.copy(piv).addScaledVector(dir, 1));
    },
    /** barmoq/sichqoncha bilan burish; core har kadr chaqiradi */
    look(l) {
      this.yaw -= l.dx * .0055; this.pitch = clamp(this.pitch + l.dy * .0045, state.firstPerson ? -1.2 : -.45, state.firstPerson ? 1.2 : 1.1);
      if (l.zoom) this.zoom = clamp(this.zoom * Math.exp(l.zoom * .001), .55, 1.8);
    },
  };

  // ---------- holat, maqsad, buyumlar ----------
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* joy yo'q / shaxsiy rejim */ } };
  const hud = () => { ui.objective((OBJECTIVES[state.objective] || state.objective || '').replace('{floor}', state.floor)); ui.held(state.held?.label); ui.muted(state.muted); ui.view(state.firstPerson); };
  const setState = (patch) => { Object.assign(state, patch); save(); hud(); };
  function registerItem(id, def) { items.set(id, def); if (running && state.held?.id === id && !heldObject) attachHeld(); }
  function detachHeld() {
    if (!heldObject) return;
    heldObject.removeFromParent(); heldObject.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); heldObject = null;
  }
  function attachHeld() {
    detachHeld();
    const def = items.get(state.held?.id), hand = player.character?.handBone; if (!def?.make || !hand) return;
    heldObject = def.make(); hand.add(heldObject); hand.updateWorldMatrix(true, false);
    const s = hand.getWorldScale(new THREE.Vector3()); heldObject.scale.divide(s); heldObject.position.divide(s);
  }
  /** buyumni qo'lga olish (avval registerItem qilingan bo'lishi kerak) */
  function hold(id) { const def = items.get(id); setState({ held: { id, label: def?.label || id } }); attachHeld(); sound.play('pickup'); }
  /** qo'ldagini qo'yish; qaytadi: avvalgi {id,label} yoki null */
  function release() { const h = state.held; detachHeld(); setState({ held: null }); if (h) items.get(h.id)?.dropped?.(game); return h; }
  registerItem('keycard', { label: 'Xona kaliti', make() {
    const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(.086, .054, .004), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); g.add(m); return g;
  } });

  function toggleView() { setState({ firstPerson: !state.firstPerson }); rig.pitch = clamp(rig.pitch, -.45, 1.1); rig.snap = true; }
  function toggleMute() { sound.unlock(); sound.muted = !state.muted; setState({ muted: sound.muted }); }
  // ---------- erkin harakatlar ----------
  const canEmote = () => !!player.character && !!area && !area.ownsPlayer && !area.quiet && !switching && !player.locked;
  function emote(id) {
    const m = player.character?.emotes; if (!m || !canEmote()) return;
    const needsFeet = ['jump', 'kick', 'dance'].includes(id) || EMOTES.find((x) => x.id === id)?.legs;
    if (player.anim && needsFeet) { host.toast("Avval o'rningizdan turing"); return; }
    m.play(id);
  }
  async function emoteMenu() {
    if (!canEmote() || ui.blocking) return;
    const m = player.character.emotes;
    const id = await ui.choose('Harakatlar', [...(m.current ? [{ label: "To'xtatish", value: 'stop' }] : []), ...EMOTES.map((x) => ({ label: x.label, value: x.id }))], { grid: true });
    if (id === 'stop') m.stop(); else if (id) emote(id);
  }
  ui.button('g-round g-emote', ui.root.querySelector('.g-row'), '☺', 'Harakatlar', emoteMenu);
  ui.button('g-round g-emote g-cars', ui.root.querySelector('.g-row'), '🏎', 'Sport mashinalar', () => area?.callCar?.()).hidden = true;
  async function menu() {
    const v = await ui.choose('Menyu', [{ label: 'Davom etish', value: 'go' }, { label: state.muted ? 'Tovushni yoqish' : "Tovushni o'chirish", value: 'mute' }, { label: state.firstPerson ? "3-shaxs ko'rinishi" : "1-shaxs ko'rinishi", value: 'view' }, { label: "Shahar ko'rinishi", value: 'city' }, { label: 'Ko\'chaga qaytish', value: 'street' }, { label: 'Mualliflar', value: 'credits' }, { label: 'Boshidan boshlash', value: 'reset' }]);
    if (v === 'mute') toggleMute();
    else if (v === 'view') toggleView();
    else if (v === 'city') host.quit();
    else if (v === 'street') go('street');
    else if (v === 'credits') host.showCredits();
    else if (v === 'reset') { release(); setState({ ...fresh(), muted: state.muted, firstPerson: state.firstPerson, floor: host.floor() }); go('street'); }
  }
  ui.onMenu = menu; ui.onView = toggleView; ui.onMute = toggleMute; ui.onDrop = release;
  ui.onRun = () => ui.running(input.toggleRun());

  // ---------- rejimlar ----------
  async function loadArea(name) {
    if (!areas.has(name)) {
      const m = await AREAS[name]();
      areas.set(name, m.default(game));
    }
    return areas.get(name);
  }
  function leave(next) { player.character?.emotes?.cancel(); if (!area) return; const a = area; area = null; ui.actions([]); try { a.exit?.(next); } catch (e) { console.error(e); } }
  function light() {
    const env = typeof area.env === 'function' ? area.env() : area.env;
    player.character.setLighting(env === undefined ? uniforms.uEnv.value : env, area.envIntensity ?? 1);
  }
  async function enter(name, next, params) {
    await next.enter(params);
    area = next; mode = name; document.body.dataset.area = name;
    sound.ambience({ street: .3, drive: .14 }[name] || 0);
    player.anim = null; player._name = ''; player.velocity.set(0, 0, 0); player.speed = 0;
    player.mount(area.scene); light(); player.sync();
    rig.yaw = params.yaw ?? player.yaw; rig.pitch = area.camera?.pitch ?? .2; rig.snap = true; idle = 9;
    ui.walking(!area.ownsPlayer); ui.root.querySelector('.g-emote').hidden = !!(area.ownsPlayer || area.quiet); ui.root.querySelector('.g-cars').hidden = !area.callCar; input.clear(); host.resize(); hud();
  }
  /** boshqa rejimga o'tish. params.seamless - qorayishsiz (ko'cha <-> mashina); params.from avtomatik qo'yiladi */
  async function go(name, params = {}) {
    if (switching || !running) return false;
    if (name === 'city') { host.quit(); return true; }
    const run = epoch, from = mode; switching = true; ui.close(); ui.actions([]);
    try {
      if (!params.seamless) await ui.fade(true);
      const next = await loadArea(name);
      if (run !== epoch) return false;
      leave(name);
      await enter(name, next, { ...params, from });
      if (run !== epoch) { leave('city'); return false; }
      return true;
    } catch (e) {
      console.error(e); host.toast("Bu joyni ochib bo'lmadi");
      // avval kelgan joyga qaytamiz, bo'lmasa ko'chaga
      for (const back of [from !== name && AREAS[from] ? from : 'street', 'street']) {
        if (run !== epoch || area) break;
        try { await enter(back, await loadArea(back), { from: name }); } catch (err) { console.error(err); }
      }
      if (run === epoch && !area) host.quit();
      return false;
    } finally {
      if (run === epoch) { switching = false; update(0, 0); ui.fade(false); }
    }
  }
  async function start() {
    if (running) return;
    running = true; const run = ++epoch;
    sound.unlock(); ui.show(true); ui.fade(true); input.enabled = true; ui.running(input.toggleRun(false));
    if (!state.checkedIn) state.floor = host.floor();
    player.character ||= await makeCharacter(renderer, 'player');
    player.character.emotes ||= createEmotes(player.character);
    if (run !== epoch) return;
    player.character.group.visible = true; attachHeld();
    await go('street');
    for (const load of Object.values(AREAS)) load().catch(() => {}); // keyingi joylarning kodi oldindan olinadi
  }
  function stop() {
    if (!running) return;
    running = false; epoch++; switching = false;
    leave('city');
    for (const a of areas.values()) try { a.dispose?.(); } catch (e) { console.error(e); }
    areas.clear(); detachHeld(); player.character?.group.removeFromParent();
    input.enabled = false; ui.show(false); sound.engine(null); sound.ambience(0); host.rooms.release(); delete document.body.dataset.area;
    mode = 'city'; save();
  }

  // ---------- har kadr ----------
  function move(dt, frozen) {
    const a = frozen ? { x: 0, y: 0 } : input.axis(), mag = Math.min(1, Math.hypot(a.x, a.y));
    const sp = area.speed || { walk: 2, run: 4.6 }, v = input.run ? sp.run : sp.walk;
    const fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw), wx = fx * a.y - fz * a.x, wz = fz * a.y + fx * a.x;
    const k = 1 - Math.exp(-dt * 10), vel = player.velocity; vel.x += (wx * v - vel.x) * k; vel.z += (wz * v - vel.z) * k;
    const P = player.position, px = P.x, pz = P.z;
    if (vel.x * vel.x + vel.z * vel.z > 1e-4 || area.world?.movers.length) area.world?.move(P, vel.x * dt, vel.z * dt, player.radius);
    const real = dt > 0 ? Math.hypot(P.x - px, P.z - pz) / dt : 0; player.speed += (Math.min(real, v * 1.2) - player.speed) * Math.min(1, dt * 12);
    if (mag > .05) player.yaw = lerpAngle(player.yaw, state.firstPerson ? rig.yaw : Math.atan2(wx, wz), 1 - Math.exp(-dt * 12));
    else if (state.firstPerson) player.yaw = rig.yaw;
    const gy = area.ground ? area.ground(P.x, P.z) : 0; P.y += (gy - P.y) * Math.min(1, dt * 14);
    // oldinga yurganda, barmoq tegmayotgan bo'lsa, kamera asta orqaga o'tadi
    if (idle > .9 && mag > .3 && a.y > -.2 && !state.firstPerson) rig.yaw = lerpAngle(rig.yaw, player.yaw, 1 - Math.exp(-dt * (a.y > .5 ? 1.4 : .7)));
    if (player.speed > .35) { stride += real * dt; if (stride > (input.run ? 1.05 : .72)) { stride = 0; sound.step(typeof area.step === 'function' ? area.step(P.x, P.z) : area.step, input.run ? 1.3 : 1); } }
  }
  function nearby() {
    const P = player.position, out = [];
    for (const a of area.actions?.() || []) {
      if (a.x === undefined) { out.push([2, a]); continue; }
      const d = Math.hypot(P.x - a.x, P.z - a.z) / (a.radius || 1.6); if (d <= 1) out.push([d, a]);
    }
    return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  function update(dt, t) {
    if (!running || !area) return;
    const frozen = switching || ui.blocking || host.credits.open();
    const l = input.takeLook(); idle = l.active ? 0 : idle + dt;
    if (!frozen) rig.look(l); else input.clear();
    if (!area.ownsPlayer) move(dt, frozen);
    area.update?.(dt, t);
    if (!area) return;
    const c = player.character, P = player.position;
    player.sync();
    if (!area.ownsPlayer) {
      const name = player.anim || (player.speed < .2 ? 'idle' : input.run ? 'run' : 'walk');
      if (name !== player._name) { player._name = name; c.play(name); }
      rig.follow(dt, P, { dist: 4, ...area.camera, world: area.world, ground: area.ground });
      c.group.visible = player.visible && !state.firstPerson && rig.cur > (area.camera?.hideBelow ?? .55); // juda yaqinda bosh ichi ko'rinmasin
    }
    // yura boshlasa harakat tugaydi (sakrash bundan mustasno)
    if (c.emotes?.current && c.emotes.current !== 'jump' && player.speed > .35) c.emotes.stop();
    c.update(dt, player.speed);
    ui.actions(switching || ui.blocking ? [] : nearby());
  }

  const game = {
    host, sound, ui, input, rig, player, items,
    get state() { return state; }, setState, save,
    setObjective: (o) => setState({ objective: o }),
    registerItem, hold, release,
    get mode() { return mode; }, get area() { return area; }, get busy() { return switching || ui.blocking; }, get running() { return running; },
    go, start, stop, update, menu,
    makeCharacter: (role) => makeCharacter(renderer, role),
    /** tashqi sahnaning atrof-muhit xaritasi (qahramon yorug'ligi uchun) */
    env: () => uniforms.uEnv.value,
    /** ko'cha to'qnashuv dunyosi (bir marta quriladi; street va drive uchun umumiy) */
    streetWorld: () => (streetWorld ||= buildStreetWorld(host.city)),
    /** render zanjiri uchun: {scene?} o'z sahnasi, aks holda tashqi sahna (+ int xona) */
    view: () => area?.view?.() || { near: .25, inside: 0 },
    fov: (aspect) => area?.fov?.(aspect) ?? (aspect < 1 ? 66 : 54),
  };
  return game;
}
