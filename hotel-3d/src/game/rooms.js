// 'room' rejimi: xonadon ichida (yotoqxona, mehmonxona, oshxona, hammom) yurish va narsalar bilan ishlash:
// buyumlarni olish/qo'yish/otish/yeyish, eshik ochish, devor tugmalari, o'tirish, jo'mrak, dush, unitaz.
// Egasi: lift/xona quruvchisi. Xona dvigateli: src/room.js; yuklash/bo'shatish: game.host.rooms (main.js).
import * as THREE from 'three';
import { createGrid, RoomWorld } from './rooms-phys.js';
import { SEATS, SWITCHES, TAPS, ENTRANCE, SLIDING, TOILET, HOMES, PASS } from './rooms-data.js';
import { ITEMS, buildItem, buildHeld, disposeTextures } from './rooms-items.js';
import { cutLeaf, beyondPlane, entranceDoor, slidingDoor, wallSwitch, toilet, water, disposeGroup } from './rooms-props.js';
import { createRoutines, BED } from './rooms-routines.js';
import { createBody } from './rooms-body.js';
import { createRoomAudio } from './rooms-audio.js';

const ENTRY = 'living', PREFIX = 'room-';
const TO = { bedroom: 'Yotoqxonaga', living: 'Mehmonxonaga', kitchen: 'Oshxonaga', bath: 'Hammomga' };
const SWITCH = { tv: ['TV ni yoqish', "TV ni o'chirish"], curtain: ['Pardani yopish', 'Pardani ochish'], lamp: ['Chiroqni yoqish', "Chiroqni o'chirish"] };
const clamp = THREE.MathUtils.clamp, smooth = (k) => k * k * (3 - 2 * k);
const lerpAngle = (a, b, k) => { let d = b - a; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; return a + d * k; };
const BOOK = [
  "Toshkent - qadimiy va navqiron shahar. Uning ko'chalarida chinorlar soyasi, choyxonalardan taralgan non hidi bor.",
  "Kechqurun shahar chiroqlari yonganda, baland binolar derazasidan butun vodiy ko'ringandek bo'ladi.",
  "Mehmon - atoyi Xudo, deydi el. Shuning uchun har bir eshik ortida sizni iliq so'z kutadi.",
];

export default function createRoom(game) {
  const host = game.host.rooms, player = game.player, P = player.position, rig = game.rig;
  const audio = createRoomAudio(() => game.state.muted);
  let room = null, O = null, grid = null, world = null, props = null, body = null;
  let doors = [], switches = [], taps = [], wc = null, seats = [];
  const items = new Map(), shadow = {};
  let routines = null, sit = null, glide = null, lock = 0, wet = 0, fp = null, leaving = false, time = 0, consumed = null, thrown = null, unflushed = false, inShower = false;

  const flags = () => { const f = game.state.flags; f.items ||= {}; f.left ||= {}; f.fx ||= {}; return f; };
  const heldId = () => (game.state.held?.id?.startsWith(PREFIX) ? game.state.held.id.slice(PREFIX.length) : null);
  const heldType = () => (heldId() ? HOMES[heldId()]?.[0] : null);
  const heldObj = () => player.character?.handBone?.children[0] || null;
  const leftOf = (id) => flags().left[id] ?? 1;
  const local = (v) => v.clone().sub(O);
  const toWorld = (x, y, z) => new THREE.Vector3(O.x + x, O.y + y, O.z + z);
  const walkable = (x, z) => (room.ok(x, z) || !!PASS[room.id]?.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d)) && !(TOILET[room.id] && Math.abs(x - TOILET[room.id].x) < .42 && z < TOILET[room.id].z + .86);

  // ---------- buyumlarni ro'yxatga olish (qo'lda ushlash uchun) ----------
  for (const [id, [type]] of Object.entries(HOMES)) {
    game.registerItem(PREFIX + id, {
      label: ITEMS[type].label,
      make: () => held(id),
      dropped: () => dropped(id),
    });
  }
  /** yeyilgan buyum kichrayadi (world - dunyodagi, held - qo'ldagi: o'rtasi ushlash nuqtasida qoladi) */
  const bitten = (id) => (ITEMS[HOMES[id][0]].use === 'eat' ? .45 + .55 * leftOf(id) : 1);
  function shrinkHeld(o, id) { const k = bitten(id), b = o?.userData.body; if (b) { b.scale.setScalar(k); b.position.y = -ITEMS[HOMES[id][0]].h * k / 2; } }
  function held(id) { const o = buildHeld(HOMES[id][0], room?.envMap || game.env(), leftOf(id)); shrinkHeld(o, id); return o; }
  /** core.release() dan keyin: buyum qayerga ketadi */
  function dropped(id) {
    const f = flags();
    if (consumed === id) { f.items[id] = { gone: true }; consumed = null; game.save(); return; }
    if (!room || game.mode !== 'room') { delete f.items[id]; game.save(); return; } // xonadan tashqarida qo'yilsa - joyiga qaytadi
    const item = spawn(id, handLocal());
    if (thrown === id) { thrown = null; launch(item); return; }
    const spot = findSpot(item.def, id);
    item.anim = { from: item.mesh.position.clone(), to: spot, t: 0 };
    remember(item, spot);
  }
  function remember(item, at = item.mesh.position) {
    flags().items[item.id] = { room: room.id, p: [+at.x.toFixed(3), +at.y.toFixed(3), +at.z.toFixed(3)], ry: +item.mesh.rotation.y.toFixed(2) };
    game.save();
  }

  // ---------- buyumlar ----------
  function itemShadow(r) {
    if (!shadow.geo) {
      const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 1, 16, 16, 15);
      g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
      shadow.geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      shadow.mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    }
    const m = new THREE.Mesh(shadow.geo, shadow.mat); m.scale.setScalar(r * 2.7); m.position.y = .0015; m.renderOrder = 1; m.name = 'soya';
    return m;
  }
  function spawn(id, at, ry) {
    const type = HOMES[id][0], def = ITEMS[type];
    let item = items.get(id);
    if (item) removeItem(item);
    const mesh = buildItem(type, room.envMap, leftOf(id));
    const sh = itemShadow(def.r); mesh.add(sh);
    mesh.scale.setScalar(bitten(id));
    mesh.position.copy(at); mesh.rotation.y = ry ?? player.yaw + Math.PI;
    props.add(mesh);
    item = { id, type, def, mesh, sh, anim: null, fly: null };
    items.set(id, item);
    return item;
  }
  function removeItem(item) {
    item.mesh.removeFromParent();
    item.mesh.traverse((o) => { if (o.isMesh && o !== item.sh) { o.geometry.dispose(); o.material.dispose(); } });
    items.delete(item.id);
  }
  function placeItems() {
    const f = flags(), held = heldId();
    for (const [id, [type, home, x, z, y, ry]] of Object.entries(HOMES)) {
      let rec = f.items[id];
      if (rec?.gone || (rec?.held && held !== id)) { delete f.items[id]; delete f.left[id]; rec = undefined; }
      if (held === id || rec?.held) continue;
      if (rec) { if (rec.room === room.id) spawn(id, new THREE.Vector3(...rec.p), rec.ry); continue; }
      if (home !== room.id) continue;
      const h = grid.down(x, y, z);
      spawn(id, new THREE.Vector3(x, h ? h.y : 0, z), ry);
    }
  }
  function handLocal() {
    const c = player.character, v = new THREE.Vector3();
    if (rig.first || !c?.group.visible) return v.set(P.x - O.x + Math.sin(rig.yaw) * .3, 1.15, P.z - O.z + Math.cos(rig.yaw) * .3);
    c.group.updateMatrixWorld(true); c.handBone.getWorldPosition(v);
    return v.sub(O);
  }
  const chest = () => new THREE.Vector3(P.x - O.x, 1.25, P.z - O.z);
  const clearPath = (a, b) => { const h = grid.cast(a.x, a.y, a.z, b.x, b.y, b.z); return !h || h.t > .92; };
  const crowded = (x, y, z, r, id) => [...items.values()].some((o) => o.id !== id && Math.abs(o.mesh.position.y - y) < .12 && Math.hypot(o.mesh.position.x - x, o.mesh.position.z - z) < (r + o.def.r) * .9);
  /** qahramon oldidagi eng qulay tekis yuza (stol, tokcha ...), bo'lmasa pol */
  function findSpot(def, id) {
    const yaw = rig.first ? rig.yaw : player.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), c = chest(), r = def.r * .7;
    let low = null;
    for (const d of [.5, .66, .38, .82, .24]) for (const off of [0, .18, -.18, .34, -.34]) {
      const x = P.x - O.x + fx * d - fz * off, z = P.z - O.z + fz * d + fx * off, h = grid.down(x, 1.42, z);
      if (!h || h.ny < .8 || h.y < -.02 || h.y > 1.34 || crowded(x, h.y, z, def.r, id)) continue;
      if (![[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => { const s = grid.down(x + a, h.y + .06, z + b, .14); return s && Math.abs(s.y - h.y) < .03; })) continue;
      const to = new THREE.Vector3(x, h.y, z);
      if (!clearPath(c, to.clone().setY(h.y + def.h + .03))) continue;
      if (h.y > .28) return to;
      low ||= to;
    }
    return low || new THREE.Vector3(P.x - O.x, 0, P.z - O.z);
  }
  function launch(item) {
    const c = chest(), from = item.mesh.position;
    if (!clearPath(c, from)) from.copy(c);
    from.y -= item.def.h / 2;
    const yaw = rig.first ? rig.yaw : player.yaw, pitch = rig.first ? rig.pitch : 0, cp = Math.cos(pitch);
    item.fly = { v: new THREE.Vector3(Math.sin(yaw) * cp * 2.6, 1.5 - Math.sin(pitch) * 2.6, Math.cos(yaw) * cp * 2.6), t: 0, spin: (Math.random() - .5) * 8 };
    flags().items[item.id] = { room: room.id, p: [P.x - O.x, 0, P.z - O.z], ry: 0 }; // uchayotganda xonadan chiqilsa - oyoq oldida qoladi
  }
  /** tushgan buyumga qo'l yetadimi (yurish joyidan 1 m ichida) */
  function reachable(p) {
    if (p.y > 1.7) return false;
    if (walkable(p.x, p.z)) return true;
    for (const r of [.25, .45, .65, .85, 1.02]) for (let a = 0; a < 6.28; a += .4) if (walkable(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r)) return true;
    return false;
  }
  function land(item) {
    const p = item.mesh.position, w = room.meta.walk;
    item.fly = null;
    p.x = clamp(p.x, w[0], w[2]); p.z = clamp(p.z, w[1], w[3]);
    if (p.y < 0) p.y = 0;
    if (!reachable(p)) {
      const [, home, x, z, y, ry] = HOMES[item.id];
      game.host.toast("Qo'l yetmaydigan joyga tushdi - buyum joyiga qaytdi");
      if (home === room.id) { const h = grid.down(x, y, z); p.set(x, h ? h.y : 0, z); item.mesh.rotation.y = ry; delete flags().items[item.id]; game.save(); } else { delete flags().items[item.id]; game.save(); removeItem(item); }
      return;
    }
    remember(item);
  }
  function fly(item, dt) {
    const f = item.fly, p = item.mesh.position, hy = item.def.h / 2, r = Math.min(item.def.r, .08), w = room.meta.walk;
    f.t += dt;
    for (let i = 0, n = Math.max(1, Math.ceil(dt / .012)); i < n && item.fly; i++) {
      const h = dt / n;
      f.v.y -= 9.8 * h;
      let mx = f.v.x * h, mz = f.v.z * h;
      const my = f.v.y * h, len = Math.hypot(mx, mz);
      if (len > 1e-6) {
        const k = 1 + r / len, hit = grid.cast(p.x, p.y + hy, p.z, p.x + mx * k, p.y + hy, p.z + mz * k);
        if (hit && Math.abs(hit.ny) < .7) { // devor / mebel yoni: qaytadi
          const vn = f.v.x * hit.nx + f.v.z * hit.nz;
          if (vn < 0) { f.v.x = (f.v.x - 1.35 * vn * hit.nx) * .6; f.v.z = (f.v.z - 1.35 * vn * hit.nz) * .6; }
          mx = mz = 0; audio.play('thud');
        }
      }
      p.x += mx; p.z += mz;
      if (p.x < w[0] || p.x > w[2]) { p.x = clamp(p.x, w[0], w[2]); f.v.x *= -.3; }
      if (p.z < w[1] || p.z > w[3]) { p.z = clamp(p.z, w[1], w[3]); f.v.z *= -.3; }
      const under = f.v.y <= 0 ? grid.down(p.x, p.y + hy, p.z, hy - my + .004) : null;
      if (under) {
        p.y = under.y;
        if (f.v.y < -.9) { audio.play('thud'); f.v.y *= -.22; f.v.x *= .65; f.v.z *= .65; }
        else {
          f.v.y = 0; const k = Math.exp(-h * 9); f.v.x *= k; f.v.z *= k;
          if (under.ny < .6) { f.v.x += under.nx * h * 4; f.v.z += under.nz * h * 4; }
          else if (Math.hypot(f.v.x, f.v.z) < .08) land(item);
        }
      } else p.y += my;
      if (item.fly && (f.t > 4 || p.y < -.2)) { const g = grid.down(p.x, Math.max(.3, p.y + .3), p.z); p.y = g ? g.y : 0; land(item); }
    }
    if (item.fly) item.mesh.rotation.y += f.spin * dt;
  }

  // ---------- qo'l harakati ----------
  /** nishonga yuzlanib, kerak bo'lsa yaqinroq borib, qo'l cho'zadi */
  function reach(target, then, { stand, dur = .8, ...rest } = {}) {
    if (lock > 0) return;
    lock = dur * .75;
    let fx = P.x, fz = P.z;
    if (stand && !sit) {
      const d = Math.hypot(stand.x - P.x, stand.z - P.z);
      if (d > .12 && walkable(stand.x - O.x, stand.z - O.z)) { glide = { x: stand.x, z: stand.z, t: 0, x0: P.x, z0: P.z }; fx = stand.x; fz = stand.z; }
    }
    if (target && !sit && Math.hypot(target.x - fx, target.z - fz) > .08) { player.yaw = Math.atan2(target.x - fx, target.z - fz); if (rig.first) rig.yaw = player.yaw; }
    if (body) body.act({ target, dur, at: then, ...rest }); else then?.();
  }
  function itemStand(p) { // buyumga .6 m qolguncha yaqinlashish
    const d = Math.hypot(p.x - P.x, p.z - P.z);
    return d > .7 ? { x: p.x + (P.x - p.x) / d * .65, z: p.z + (P.z - p.z) / d * .65 } : null;
  }
  function take(item) {
    const at = toWorld(item.mesh.position.x, item.mesh.position.y + item.def.h / 2, item.mesh.position.z);
    reach(at, () => {
      if (!room || !items.has(item.id)) return;
      const swap = heldId();
      item = items.get(item.id);
      const where = item.mesh.position.clone(), ry = item.mesh.rotation.y;
      removeItem(item);
      if (swap) { // qo'ldagisi shu joyga qo'yiladi
        game.release();
        const other = items.get(swap);
        if (other) { other.anim = null; other.mesh.position.copy(where); other.mesh.rotation.y = ry; remember(other); }
      }
      flags().items[item.id] = { held: true };
      game.hold(PREFIX + item.id);
    }, { stand: itemStand(at), dur: .8 });
  }

  // ---------- yeyish, ichish va h.k. ----------
  function consume(type, id) {
    const def = ITEMS[type];
    if (def.use === 'eat') {
      reach(null, () => {
        if (heldId() !== id) return;
        const left = leftOf(id) - 1 / def.sips;
        flags().left[id] = left; audio.play('bite');
        if (left < .05) { consumed = id; delete flags().left[id]; game.release(); game.host.toast(`${def.label} yeb bo'lindi. Mazali ekan!`); return; }
        shrinkHeld(heldObj(), id);
        game.save();
      }, { mouth: true, dur: 1.15 });
    } else if (def.use === 'drink') {
      if (leftOf(id) <= .01) { game.sound.play('error'); game.host.toast("Bo'sh. Jo'mrakni oching va to'ldiring"); return; }
      reach(null, () => {
        if (heldId() !== id) return;
        const left = Math.max(0, leftOf(id) - 1 / def.sips);
        flags().left[id] = left < .01 ? 0 : left; audio.play('gulp'); game.save();
        heldObj()?.userData.body.userData.setFill?.(flags().left[id]);
        if (left < .01) game.host.toast("Ichib bo'ldingiz");
      }, { mouth: true, tilt: type === 'bottle' ? 1.9 : .9, dur: 1.3 });
    } else if (def.use === 'read') {
      game.ui.dialogue({ name: 'Kitob: Toshkent hikoyalari', text: BOOK });
    } else if (def.use === 'phone') {
      reach(null, () => { const d = new Date(); game.host.toast(`Telefon: soat ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}. Yangi xabar yo'q`); }, { mouth: true, dur: 1 });
    } else if (def.use === 'dry') {
      reach(null, () => { audio.play('rustle'); game.host.toast(wet >= 9 ? "Artindingiz. Endi qup-quruqsiz" : "Yuz-qo'lingizni artdingiz"); wet = 0; }, { mouth: true, dur: 1.4 });
    }
  }

  // ---------- eshiklar ----------
  function buildDoors(via, from) {
    doors = [];
    for (const d of room.doors) {
      const n = { x: d.normal[0], z: d.normal[2] };
      const door = { id: d.to, to: d.to, x: d.pos[0], z: d.pos[2], n, width: d.width, open: 0, want: false };
      if (SLIDING[room.id]?.includes(d.to)) { door.slide = slidingDoor(d, room.envMap); props.add(door.slide.root); }
      else {
        room.leaves ||= new Map();
        if (!room.leaves.has(d.to)) room.leaves.set(d.to, cutLeaf(room.model, room.group, d));
        door.leaf = room.leaves.get(d.to);
        door.beyond = beyondPlane(d, false); props.add(door.beyond);
      }
      doors.push(door);
    }
    const e = ENTRANCE[room.id];
    if (e) {
      const made = entranceDoor(e, room.envMap, `${game.state.floor}01`); props.add(made.root);
      const d = { pos: e.pos, normal: [e.n[0], 0, e.n[1]], width: e.width, height: e.height };
      const beyond = beyondPlane(d, true); props.add(beyond);
      doors.push({ id: 'out', to: null, x: e.pos[0], z: e.pos[2], n: { x: e.n[0], z: e.n[1] }, width: e.width, open: 0, want: false, leaf: made, beyond, root: made.root });
    }
    // qaysi eshikdan kirdik (xonadan tashqaridan - kirish eshigi): u ochiq turadi, uzoqlashganda yopiladi
    const came = via ? doors.find((d) => d.to === via) : from !== 'room' && doors.find((d) => d.id === 'out');
    if (came) { came.want = true; came.open = 1; came.closeIn = .5; } // ortingizdan yopiladi
    for (const d of doors) swing(d, 0);
    return came;
  }
  function swing(d, dt) {
    const speed = d.slide ? 2.2 : 2.6;
    d.open = clamp(d.open + (d.want ? 1 : -1) * speed * dt, 0, 1);
    const k = smooth(d.open);
    if (d.slide) { d.slide.leaf.position.x = k * d.slide.slide; d.slide.leaf.visible = d.open < .99; }
    else if (d.leaf) d.leaf.pivot.rotation.y = d.leaf.hinge * k * 1.64;
    if (d.beyond) d.beyond.visible = d.open > .01;
  }
  function toggleDoor(d, want) {
    d.want = want; d.closeIn = 0;
    audio.play(d.slide ? 'slide' : want ? 'open' : 'close');
  }
  /** tabaqa aylanadigan joydan chetda turish nuqtasi (turgan joyi xavfsiz bo'lsa null) */
  function clearOfLeaf(d) {
    if (!d.leaf) return null;
    const h = d.leaf.hinge, sx = d.n.z, sz = -d.n.x, hx = d.x + sx * h * d.width / 2, hz = d.z + sz * h * d.width / 2;
    const safe = (x, z) => Math.hypot(x - hx, z - hz) > d.width + .16;
    if (safe(P.x - O.x, P.z - O.z)) return null;
    for (const [out, side] of [[d.width + .28, 0], [d.width + .2, .2], [.75, d.width / 2 + .3], [.45, d.width / 2 + .4], [d.width, .35]]) {
      const x = d.x + d.n.x * out - sx * h * side, z = d.z + d.n.z * out - sz * h * side; // side: tutqich tomonga
      if (walkable(x, z) && safe(x, z)) return toWorld(x, 0, z);
    }
    return null;
  }
  function openDoor(d) {
    const at = toWorld(d.x + d.n.x * .08, 1.0, d.z + d.n.z * .08);
    reach(at, () => toggleDoor(d, true), { stand: clearOfLeaf(d), dur: .7 });
  }
  /** ochiq tabaqalar dunyoda: [ilgak x, z, uchiga vektor x, z, balandlik] */
  function leaves() {
    const out = [];
    for (const d of doors) {
      if (!d.leaf || d.open < .05) continue;
      const h = d.leaf.hinge, sx = d.n.z, sz = -d.n.x, a = smooth(d.open) * 1.64;
      out.push([O.x + d.x + sx * h * d.width / 2, O.z + d.z + sz * h * d.width / 2,
        (-h * sx * Math.cos(a) + d.n.x * Math.sin(a)) * d.width, (-h * sz * Math.cos(a) + d.n.z * Math.sin(a)) * d.width, O.y + 2.15, d.width]);
    }
    return out;
  }
  /** ochilayotgan / ochiq tabaqa odamni itaradi */
  function leafPush(p, r) {
    let hit = false;
    for (const [hx, hz, ex, ez, , width] of leaves()) {
      const t = clamp(((p.x - hx) * ex + (p.z - hz) * ez) / (width * width), 0, 1), dx = p.x - hx - ex * t, dz = p.z - hz - ez * t, dist = Math.hypot(dx, dz), m = r * .6 + .04;
      if (dist < m && dist > 1e-5) { p.x = hx + ex * t + dx / dist * m; p.z = hz + ez * t + dz / dist * m; hit = true; }
    }
    return hit;
  }
  function through(d) {
    if (leaving || game.busy) return;
    leaving = true;
    const run = d.to ? game.go('room', { room: d.to, via: room.id }) : game.go('lift');
    Promise.resolve(run).then((ok) => { if (!ok) leaving = false; });
  }
  function updateDoors(dt) {
    const px = P.x - O.x, pz = P.z - O.z, a = game.input.axis(), fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw);
    const wx = fx * a.y - fz * a.x, wz = fz * a.y + fx * a.x;
    for (const d of doors) {
      swing(d, dt);
      const dist = (px - d.x) * d.n.x + (pz - d.z) * d.n.z, side = Math.abs((px - d.x) * d.n.z - (pz - d.z) * d.n.x), far = Math.hypot(px - d.x, pz - d.z);
      if (d.closeIn > 0 && !game.busy) { d.closeIn -= dt; if (d.closeIn <= 0) toggleDoor(d, false); }
      if (d.want && far > 1.75) toggleDoor(d, false);
      // ochiq eshikka qarab yurib borilsa - o'tiladi
      if (d.open > .75 && !sit && !game.busy && dist < .56 && side < d.width / 2 - .04 && -(wx * d.n.x + wz * d.n.z) > .45) through(d);
    }
  }

  const underHead = (w) => Math.hypot(P.x - O.x - w.tap.from[0], P.z - O.z - w.tap.from[2]) < .36;

  // ---------- o'tirish ----------
  function sitDown(seat) {
    const hipY = seat.top - (player.character.group.userData.seatHeight ?? .46);
    sit = { seat, t: 0, up: false, hipY, x0: P.x - O.x, z0: P.z - O.z, yaw0: player.yaw, cam0: rig.yaw, cam1: rig.first ? seat.yaw : seat.yaw + Math.PI - .5 };
    player.anim = 'sit'; world.ghost = true; glide = null;
    const s = player.character.group.userData.shadow; if (s) s.visible = false;
    audio.play('rustle');
  }
  function standUp() {
    if (!sit || sit.up) return;
    sit.up = true; sit.t = 1; player.anim = null; audio.play('rustle');
  }
  function updateSit(dt) {
    const s = sit, seat = s.seat;
    s.t = clamp(s.t + (s.up ? -1 : 1) * dt / .5, 0, 1);
    const k = smooth(s.t), bx = s.up ? seat.stand[0] : s.x0, bz = s.up ? seat.stand[1] : s.z0;
    P.set(O.x + bx + (seat.hip[0] - bx) * k, O.y + s.hipY * k, O.z + bz + (seat.hip[1] - bz) * k);
    player.yaw = s.up ? seat.yaw : lerpAngle(s.yaw0, seat.yaw, k);
    player.velocity.set(0, 0, 0); player.speed = 0;
    if (!s.up && s.t < 1) rig.yaw = lerpAngle(s.cam0, s.cam1, k);
    const a = game.input.axis();
    if (!s.up && s.t >= 1 && !game.busy && Math.hypot(a.x, a.y) > .6) standUp();
    if (s.up && s.t <= 0) {
      P.set(O.x + seat.stand[0], O.y, O.z + seat.stand[1]); sit = null; world.ghost = false;
      const sh = player.character.group.userData.shadow; if (sh) sh.visible = true;
      if (seat.toilet) unflushed = true; // eslatma rooms-routines.js da; asosiy tugma - suvni tushirish
    }
  }

  // ---------- birinchi shaxsda qo'ldagi buyum ----------
  function updateView() {
    const id = heldId();
    if (fp && (fp.userData.id !== id || !rig.first || fp.userData.left !== leftOf(id))) { disposeGroup(fp); fp = null; }
    if (!rig.first || !id) return;
    if (!fp) { fp = held(id); fp.userData.id = id; fp.userData.left = leftOf(id); props.add(fp); }
    const cp = Math.cos(rig.pitch), d = new THREE.Vector3(Math.sin(rig.yaw) * cp, -Math.sin(rig.pitch), Math.cos(rig.yaw) * cp), right = new THREE.Vector3(-Math.cos(rig.yaw), 0, Math.sin(rig.yaw)), up = new THREE.Vector3().crossVectors(right, d);
    const use = body?.busy && lock > 0 ? Math.sin(clamp(lock, 0, 1) * Math.PI) : 0;
    fp.position.set(P.x - O.x, P.y - O.y + (sit ? 1.15 : 1.62), P.z - O.z).addScaledVector(d, .46 - use * .14).addScaledVector(right, .15 - use * .11).addScaledVector(up, -.17 + use * .09);
    fp.rotation.set(0, rig.yaw, 0);
  }

  const area = {
    scene: game.host.int,
    world: null,
    ground: () => (O?.y ?? 0) + (sit ? sit.hipY * smooth(sit.t) : 0),
    step: () => (room?.id === 'bath' || room?.id === 'kitchen' ? 'tile' : 'wood'),
    speed: { walk: 1.4, run: 2.4 },
    camera: { dist: 1.9, pivot: 1.72, shoulder: .32, pitch: .34, hideBelow: .62, eye: 1.62 },
    env: () => room?.envMap,
    view: () => ({ near: 1, inside: 1, room }),
    fov: (aspect) => (room?.fov ?? 62) + (aspect < 1 ? 14 : 0),
    /** params: {room?: id, via?: oldingi xona, from} */
    async enter(params = {}) {
      let { room: id = ENTRY, via, from } = params;
      if (!host.list().some((r) => r.id === id)) id = host.list()[0]?.id;
      room = id && (await host.load(id, game.state.floor));
      if (!room) throw new Error('xona yuklanmadi');
      host.show(true); O = room.group.position;
      const saved = flags().fx[room.id]; if (saved) room.set(saved);
      sit = glide = null; leaving = false; lock = 0; inShower = false;
      props = new THREE.Group(); props.name = 'oyin-buyumlari'; props.position.copy(O); game.host.int.add(props); props.updateMatrixWorld(true);
      const came = buildDoors(via, from);

      switches = (SWITCHES[room.id] || []).filter((s) => room.has[s.type]).map((s) => { const w = wallSwitch(s, room.envMap); props.add(w.root); w.update(1, room.pressed()[s.type]); return w; });
      wc = TOILET[room.id] ? toilet(TOILET[room.id], room.envMap) : null; if (wc) props.add(wc.root);
      // nurlar uchun to'r: xona + qo'shilgan qo'zg'almas narsalar (tabaqalar yopiq holatda hisoblanadi)
      const solid = [...(wc ? [wc.root] : [])];
      for (const d of doors) swingTo(d, 0);
      grid = createGrid(room.model, O, solid);
      for (const d of doors) swing(d, 0);
      taps = (TAPS[room.id] || []).map((t) => { const w = water(t); props.add(w.root); if (w.tub) props.add(w.tub); return w; });
      seats = SEATS[room.id] || [];
      routines = createRoutines({ game, props, audio, origin: O, envMap: room.envMap, standUp, closeDoors: () => { for (const d of doors) if (d.want) toggleDoor(d, false); },
        onWake: () => { if (room.has.lamp && !room.pressed().lamp) toggle('lamp'); } });

      const w = room.meta.walk;
      world = new RoomWorld(grid, O);
      world.solid((x, z) => !world.ghost && !walkable(x - O.x, z - O.z));
      world.movers.push((p, r) => !world.ghost && leafPush(p, r));
      world.leaves = leaves;
      this.world = world;
      this.camera.ceiling = O.y + 2.58;
      this.camera.box = { minX: O.x + w[0] + .08, maxX: O.x + w[2] - .08, minZ: O.z + w[1] + .08, maxZ: O.z + w[3] - .08 };

      // paydo bo'lish joyi
      const spot = room.spots[0];
      let x = spot.pos[0], z = spot.pos[2], yaw = Math.atan2(spot.target[0] - x, spot.target[2] - z), found = false, best = 0;
      // eshikdan sal ichkarida: kamera devorga tiralib qahramon yo'qolib qolsa, bir-ikki qadam narida
      if (came) for (let k of [.95, 1.2, 1.5, 1.9, .8, .65]) {
        const dx = came.x + came.n.x * k, dz = came.z + came.n.z * k, face = Math.atan2(came.n.x, came.n.z);
        if (!walkable(dx, dz) || (k > .95 && !walkable(came.x + came.n.x * (k - .3), came.z + came.n.z * (k - .3)))) continue;
        P.set(O.x + dx, O.y, O.z + dz);
        const c = cameraYaw(face), score = Math.min(c.d, 1.35) - Math.abs(c.yaw - face) * .2;
        if (!found || score > best + .05) { x = dx; z = dz; yaw = face; best = score; found = true; }
        if (score >= 1.1) break;
      }
      if (!found && !walkable(x, z)) { // ko'rinish nuqtasi mebel ustida bo'lsa: markazga eng yaqin bo'sh joy
        const cx = (w[0] + w[2]) / 2, cz = (w[1] + w[3]) / 2;
        search: for (let r = 0; r < 4; r += .25) for (let a = 0; a < 6.28; a += .5) if (walkable(cx + Math.cos(a) * r, cz + Math.sin(a) * r)) { x = cx + Math.cos(a) * r; z = cz + Math.sin(a) * r; break search; }
      }
      body = createBody(game);
      player.place(O.x + x, O.y, O.z + z, yaw);
      params.yaw = cameraYaw(yaw).yaw; // core kamerani shu burchakka qo'yadi
      placeItems();
      if (game.state.objective === 'room') game.setObjective('explore');
    },
    exit(next) {
      if (!room) return;
      for (const item of [...items.values()]) { if (item.fly) { item.fly = null; const p = item.mesh.position, g = grid.down(p.x, p.y + .2, p.z); p.y = g ? g.y : 0; remember(item); } removeItem(item); }
      for (const d of doors) { d.want = false; swingTo(d, 0); }
      for (const t of taps) t.set(false);
      audio.stop();
      body?.dispose(); body = null;
      const sh = player.character?.group.userData.shadow; if (sh) sh.visible = true;
      // qo'ldagi buyum xona yorug'lik xaritasiga bog'liq qolmasin (xona xotiradan chiqariladi)
      heldObj()?.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.material.envMap = game.env(); o.material.needsUpdate = true; } });
      if (fp) { disposeGroup(fp); fp = null; }
      routines?.dispose(); routines = null;
      disposeGroup(props); props = null;
      sit = glide = null; world = this.world = null; grid = null; doors = []; switches = []; taps = []; wc = null;
      host.show(false); room = null;
      if (next !== 'room') host.release();
    },
    dispose() {
      audio.dispose(); disposeTextures();
      shadow.geo?.dispose(); shadow.mat?.map.dispose(); shadow.mat?.dispose(); shadow.geo = shadow.mat = null;
    },
    update(dt, t) {
      if (!room) return;
      time += dt; lock = Math.max(0, lock - dt);
      audio.sync();
      if (glide) {
        glide.t = Math.min(1, glide.t + dt / .3); const k = smooth(glide.t);
        P.x = glide.x0 + (glide.x - glide.x0) * k; P.z = glide.z0 + (glide.z - glide.z0) * k; player.speed = .7;
        if (glide.t >= 1) { glide = null; player.speed = 0; }
      }
      if (sit) updateSit(dt); else P.y = O.y;
      updateDoors(dt);
      if (!room) return;
      for (const s of switches) s.update(dt, room.pressed()[s.sw.type]);
      wc?.update(dt);
      for (const w of taps) w.update(dt, t ?? time);
      const shower = taps.find((w) => w.tap.shower), under = !!shower?.on && underHead(shower);
      // dush ostiga kirilganda kamera burchakka tiralib bug' ichida qolmaydi
      if (under && !inShower && !rig.first) { rig.yaw = cameraYaw(rig.yaw).yaw; rig.snap = true; }
      inShower = under;
      routines.update(dt, sit, under);
      if (under && wet < 9) {
        wet += dt; if (wet >= 2.5) { wet = 9; game.host.toast("Dushda yuvindingiz! Sochiq bilan artining"); }
      }
      for (const item of [...items.values()]) {
        const a = item.anim;
        if (a) {
          a.t = Math.min(1, a.t + dt / .28);
          item.mesh.position.lerpVectors(a.from, a.to, smooth(a.t)).y += Math.sin(a.t * Math.PI) * .07;
          if (a.t >= 1) { item.anim = null; audio.play('thud'); }
        } else if (item.fly) fly(item, dt);
        if (items.has(item.id)) item.sh.visible = !item.fly && !item.anim;
      }
      // qo'ldagi buyum xonaning hozirgi yorug'ligida
      const held = heldObj();
      if (held && room.envMap) held.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial && o.material.envMap !== room.envMap) { o.material.envMap = room.envMap; o.material.needsUpdate = true; } });
      updateView();
      // yelka osha kamera devor ortiga o'tib ketmasin
      const cam = this.camera;
      cam.pivot = routines.sleeping ? .8 : sit ? 1.32 : 1.72; cam.eye = sit ? 1.16 : 1.62; cam.dist = sit ? 1.7 : 1.9;
      let shoulder = sit ? 0 : .32;
      if (shoulder) {
        const y = 1.6, x = P.x - O.x, z = P.z - O.z, h = grid.cast(x, y, z, x - Math.cos(rig.yaw) * .46, y, z + Math.sin(rig.yaw) * .46, true);
        if (h) shoulder = Math.max(0, h.t * .46 - .14);
      }
      cam.shoulder = shoulder;
    },
    actions() {
      if (!room || leaving || lock > 0 || glide || routines.sleeping) return [];
      const list = [], id = heldId(), type = heldType();
      // qo'ldagi narsa bilan ishlar: yaqin atrofdagi nuqtalardan keyin turadi
      const mine = (aid, label, run, rank = .55) => list.push({ id: aid, label, x: P.x + rank, z: P.z, radius: 1, run });
      if (id) {
        const use = ITEMS[type].use, name = ITEMS[type].label;
        const tap = taps.find((w) => w.on && !w.tap.shower && Math.hypot(P.x - O.x - w.tap.at[0], P.z - O.z - w.tap.at[1]) < 1);
        const under = () => toWorld(tap.tap.from[0], tap.tap.from[1] - .12, tap.tap.from[2]);
        if (tap && use === 'drink' && leftOf(id) < .99) mine('fill', `${name}ni to'ldirish`, () => reach(under(), () => { flags().left[id] = 1; heldObj()?.userData.body.userData.setFill?.(1); audio.play('gulp'); game.save(); }, { dur: 1.2 }), .02);
        if (tap && use === 'wash') mine('wash', "Qo'l yuvish", () => reach(under(), () => { audio.play('rustle'); game.host.toast("Qo'llaringiz top-toza bo'ldi"); }, { dur: 1.6 }), .02);
        if (use === 'eat') mine('use', `Yeyish: ${name}`, () => consume(type, id));
        if (use === 'drink') mine('use', `Ichish: ${name}`, () => consume(type, id));
        if (use === 'read') mine('use', "Kitobni o'qish", () => consume(type, id));
        if (use === 'phone') mine('use', 'Telefonga qarash', () => consume(type, id));
        if (use === 'dry') mine('use', 'Artinish', () => consume(type, id));
        if (use === 'tv' && room.has.tv) mine('use', `Pult: ${SWITCH.tv[room.pressed().tv ? 1 : 0]}`, () => reach(toWorld(P.x - O.x + Math.sin(player.yaw), 1.15, P.z - O.z + Math.cos(player.yaw)), () => { audio.play('switch'); toggle('tv'); }, { dur: .8 }));
        if (!sit) mine('toss', 'Otish', () => { const yaw = rig.first ? rig.yaw : player.yaw; reach(toWorld(P.x - O.x + Math.sin(yaw) * .8, 1.45, P.z - O.z + Math.cos(yaw) * .8), () => { if (heldId() !== id) return; thrown = id; game.release(); }, { dur: .5, when: .4 }); }, .6);
      }
      if (sit) { if (sit.t >= 1 && !sit.up) list.push({ id: 'stand', label: "O'rnimdan turish", x: P.x, z: P.z, radius: 1, run: standUp }); return list; }

      const near = (aid, label, x, z, radius, run) => list.push({ id: aid, label, x: O.x + x, z: O.z + z, radius, run });
      for (const d of doors) {
        const x = d.x + d.n.x * .45, z = d.z + d.n.z * .45;
        if (!d.want) near(`open-${d.id}`, d.to ? `${TO[d.to]?.slice(0, -2) || d.to} eshigini ochish` : 'Kirish eshigini ochish', x, z, .85, () => openDoor(d));
        else if (d.open > .6) {
          near(`go-${d.id}`, d.to ? `${TO[d.to] || d.to} o'tish` : 'Koridorga chiqish', x, z, .9, () => through(d));
          near(`close-${d.id}`, 'Eshikni yopish', x, z, .8, () => toggleDoor(d, false));
        }
      }
      for (const s of switches) {
        const { type: k, at, pos, n } = s.sw;
        near(`sw-${k}`, SWITCH[k][room.pressed()[k] ? 1 : 0], at[0], at[1], .9, () => reach(toWorld(pos[0] + n[0] * .03, pos[1], pos[2] + n[1] * .03), () => { s.press(); audio.play('switch'); toggle(k); }, { stand: toWorld(at[0], 0, at[1]) }));
      }
      if (room.id === 'bedroom') near('sleep', 'Uxlash', BED.stand[0], BED.stand[1], .9, () => routines.sleep());
      const basin = flags().needWash && taps.find((w) => !w.tap.shower && !w.tap.tub);
      if (basin) near('wash-hands', "Qo'l yuvish", basin.tap.at[0], basin.tap.at[1], .9, () => {
        basin.set(true); audio.water(basin.tap.id, true, false);
        reach(toWorld(basin.tap.from[0], basin.tap.from[1] - .12, basin.tap.from[2]), () => { basin.set(false); audio.water(basin.tap.id, false, false); flags().needWash = false; game.save(); game.host.toast("Qo'llaringiz top-toza bo'ldi"); }, { dur: 1.8, when: .8, stand: toWorld(basin.tap.at[0], 0, basin.tap.at[1]) });
      });
      const dist = (s) => Math.hypot(P.x - O.x - s.stand[0], P.z - O.z - s.stand[1]);
      for (const [i, seat] of seats.entries()) { // bir xil nomli joylardan faqat eng yaqini (ikkita bir xil tugma chiqmaydi)
        if (seat.toilet && unflushed) continue; // avval suv tushiriladi
        if (!seats.some((s) => s.label === seat.label && dist(s) < dist(seat))) near(`sit-${i}`, seat.label, seat.stand[0], seat.stand[1], .8, () => sitDown(seat));
      }
      for (const [i, w] of taps.entries()) {
        const T = w.tap, label = T.shower ? (w.on ? "Dushni o'chirish" : 'Dushni yoqish') : T.tub ? (w.on ? 'Vanna suvini yopish' : 'Vannaga suv quyish') : (w.on ? "Jo'mrakni yopish" : "Jo'mrakni ochish");
        near(`tap-${i}`, label, T.at[0], T.at[1], .75, () => reach(toWorld(...T.knob), () => { w.set(!w.on); audio.play('switch'); audio.water(T.id, w.on, !!T.shower); }, { stand: T.shower ? null : toWorld(T.at[0], 0, T.at[1]) }));
      }
      const head = taps.find((w) => w.tap.shower && w.on);
      if (head && !underHead(head)) near('shower-in', 'Dush ostiga kirish', head.tap.at[0], head.tap.at[1], 1.2, () => { glide = { x: O.x + head.tap.from[0], z: O.z + head.tap.from[2], t: 0, x0: P.x, z0: P.z }; });
      if (wc) { const t = TOILET[room.id]; near('flush', 'Suvni tushirish', t.x, t.z + 1.0, unflushed ? 1.2 : .65, () => reach(toWorld(t.x, .84, t.z + .11), () => { wc.press(); audio.play('flush'); unflushed = false; }, { stand: toWorld(t.x, 0, t.z + .98) })); }
      // buyumlar: eng yaqin ikkitasi
      const from = chest();
      const close = [...items.values()].filter((o) => !o.fly && !o.anim)
        .map((o) => [Math.hypot(P.x - O.x - o.mesh.position.x, P.z - O.z - o.mesh.position.z), o])
        .filter(([d, o]) => d < 1.15 && clearPath(from, o.mesh.position.clone().setY(o.mesh.position.y + o.def.h + .02))).sort((a, b) => a[0] - b[0]).slice(0, 2);
      for (const [d, o] of close) {
        if (id) list.push({ id: `take-${o.id}`, label: `Almashtirish: ${o.def.label}`, x: P.x + .6 + d * .1, z: P.z, radius: 1, run: () => take(o) }); // asosiy tugma - qo'ldagi narsa bilan ish
        else near(`take-${o.id}`, `Olish: ${o.def.label}`, o.mesh.position.x, o.mesh.position.z, 1.15, () => take(o));
      }
      return list;
    },
  };

  /** kamera devorga tiralib qolmaydigan burchak (orqada eng ko'p bo'sh joy) */
  function cameraYaw(yaw) {
    const a = new THREE.Vector3(P.x, P.y + 1.72, P.z), b = new THREE.Vector3();
    let best = yaw, most = 0;
    for (const off of [0, .4, -.4, .8, -.8, 1.25, -1.25, 1.7, -1.7, 2.35, -2.35, Math.PI]) {
      const y = yaw + off; b.set(a.x - Math.sin(y) * 1.9, a.y + .55, a.z - Math.cos(y) * 1.9);
      const box = area.camera.box; b.x = clamp(b.x, box.minX, box.maxX); b.z = clamp(b.z, box.minZ, box.maxZ);
      const d = world.cast(a, b) * a.distanceTo(b);
      if (d > 1.35) return { yaw: y, d };
      if (d > most) { most = d; best = y; }
    }
    return { yaw: best, d: most };
  }
  function swingTo(d, v) { const w = d.open; d.open = v; swing(d, 0); d.open = w; }
  function toggle(k) { room.act(k); const T = room.st.T; flags().fx[room.id] = { lamp: T.lamp, tv: T.tv, cur: T.cur }; game.save(); }

  return area;
}
