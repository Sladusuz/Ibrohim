// 'lobby' rejimi: foye va qabulxona. Egasi: qabulxona quruvchisi.
// Devor/pol/mebel - tashqi sahnadagi haqiqiy foye (entrance.js); jihozlar - reception-build.js, suhbatlar -
// reception-talk.js; lift eshigi - lift.js dagi lobbyHooks.
import * as THREE from 'three';
import './reception.css';
import { LOBBY } from './world.js';
import { World } from './physics.js';
import { lobbyHooks as lift } from './lift.js';
import { buildLobby, makeItem, ITEMS } from './reception-build.js';
import { clerkTalk, daytime, GUESTS } from './reception-talk.js';
import { FIRST_FLOOR, TOWER } from '../config.js';

const END = Symbol('suhbat tugadi');
const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const CLERK = LOBBY.receptionist, DILNOZA = { x: -3.1, z: 37.2, yaw: 2.2 };

/** o'tirish joylari: (x,z) - o'rindiq ustidagi oyoq nuqtasi, (sx,sz) - turadigan joy */
const SEATS = [
  { x: -7.9, z: 38.45, yaw: 0, sx: -7.9, sz: 39.12 },
  { x: 6.85, z: 38.45, yaw: 0, sx: 6.85, sz: 39.12 },
  ...[-1, 1].map((s) => { const yaw = Math.PI - s * .25, x = s * 8.3, z = 41.5; return { x, z, yaw, sx: x + Math.sin(yaw) * .8, sz: z + Math.cos(yaw) * .8 }; }),
];
/** tashqi sahnadagi fon odamlari: (px,pz) bo'yicha topiladi; moveTo - foyedagi joyi (o'tirganlar oldinroqqa: oyoqlari divan ichida qolmaydi) */
const SITTERS = [
  { key: 'anvar', px: -7.0, pz: 38.45, moveTo: [-7.0, 38.8, 0], head: 1.5, at: [-6.9, 39.2], radius: 1.0 },
  { key: 'madina', px: 7.9, pz: 38.45, moveTo: [7.9, 38.8, 0], head: 1.5, at: [7.9, 39.15], radius: 1.0, side: -1 /* o'ng tomonda ustun: kamera chapdan qaraydi */ },
  // stol ortidagi kostyumli kishi foyeda taksi kutayotgan mehmonga "ko'chiriladi" (4.6, 40.2 dagi model o'yinchiga o'xshaydi)
  { key: 'rustam', px: -1.4, pz: 34, moveTo: [4.6, 40.2, -2.2], head: 1.95, at: [4.6, 40.2], radius: 1.35, turns: true },
];

function lobbyWorld() {
  const W = new World(4), { minX, maxX, minZ, maxZ, desk } = LOBBY;
  W.box(minX - 2, minZ - 2, minX, maxZ + 2, { h: 9 }); W.box(maxX, minZ - 2, maxX + 2, maxZ + 2, { h: 9 });
  W.box(minX, minZ - 2, maxX, minZ, { h: 9 }); W.box(minX, maxZ, maxX, maxZ + 2, { h: 9 });
  const arc = Array.from({ length: 9 }, (_, i) => { const a = -desk.arc + desk.arc * 2 * i / 8; return [desk.x + Math.sin(a) * desk.r, desk.z + Math.cos(a) * desk.r]; });
  W.poly([[arc[0][0], minZ], ...arc, [arc[8][0], minZ]], { h: desk.top });
  for (const s of [-1, 1]) {
    W.box(Math.min(s * 1.3, s * 1.8), 42.2, Math.max(s * 1.3, s * 1.8), maxZ, { h: 3.4 }); // aylanma eshik
    W.circle(s * 8.6, 40.2, .4, { h: 6 });
    W.box(s * 7.4 - 1.25, 37.7, s * 7.4 + 1.25, 38.75, { h: .9, cam: false });
    W.circle(s * 7.4, 39.8, .55, { h: .5, cam: false });
    W.circle(s * 6.6, 41.5, .5, { h: 1, cam: false }); W.circle(s * 8.3, 41.5, .5, { h: 1, cam: false });
    W.circle(s * 9.4, 38.2, .22, { h: 2, cam: false });
    W.circle(s * 11.4, 41.6, .46, { h: 1.6, cam: false }); W.circle(s * 4.6, 34.6, .46, { h: 1.6, cam: false });
  }
  const low = { cam: false, h: 1.6 };
  W.circle(4.6, 40.2, .28, low); W.circle(DILNOZA.x, DILNOZA.z, .28, low); W.circle(-3.62, 37.42, .28, low); // mehmonlar va chamadon
  W.obox(-5.45, 36.35, 1.25, .75, 0, low); // yuk aravasi
  W.circle(-11.25, 37.05, .52, low); W.circle(11.2, 37.45, .47, low); // choy va meva stoli
  W.circle(-3.25, 42.3, .27, low); W.circle(3.25, 42.15, .34, low); W.circle(6.25, 34.7, .3, low); // javon va yozuvlar
  return W;
}

/** animatsiyali personaj boshini o'yinchiga buradi (mikser yozgan qiymat ustiga) */
function looker(ch) {
  const head = ch.group.userData.head, saved = new THREE.Quaternion(), pq = new THREE.Quaternion(), q = new THREE.Quaternion();
  let has = false, angle = 0;
  return (dt, want) => {
    if (has) head.quaternion.copy(saved);
    ch.update(dt, 0);
    if (!head) return;
    saved.copy(head.quaternion); has = true;
    angle += (want - angle) * (1 - Math.exp(-dt * 5));
    head.parent.getWorldQuaternion(pq); q.setFromAxisAngle(UP, angle);
    head.quaternion.premultiply(pq).premultiply(q).premultiply(pq.invert());
  };
}

export default function createLobby(game) {
  const world = lobbyWorld(), P = game.player.position;
  const camera = game.host.camera;
  let deco = null, npcs = [], hidden = [], sitters = [], bubbles = [];
  let conv = null, seat = null, gen = 0, clock = 0, lastLen = 0, greeted = false, bellAt = -9;

  for (const [id, def] of Object.entries(ITEMS)) game.registerItem(id, { label: def.label, make: () => makeItem(id) });

  // ---------- gap pufakchalari ----------
  const tmp = new THREE.Vector3();
  function bubble(npc, text, seconds = 3.2) {
    bubbles.find((b) => b.npc === npc)?.el.remove(); bubbles = bubbles.filter((b) => b.npc !== npc);
    const el = game.ui.el('div', 'rc-bubble', game.ui.root, text);
    bubbles.push({ npc, el, until: clock + seconds });
    npc.talkUntil = clock + Math.min(seconds, .6 + text.length * .05);
    game.sound.play('talk');
  }
  function placeBubbles() {
    bubbles = bubbles.filter((b) => { if (clock < b.until) return true; b.el.remove(); return false; });
    for (const b of bubbles) {
      tmp.set(b.npc.x, b.npc.head + .28, b.npc.z).project(camera);
      const show = !conv && !game.busy && tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2;
      b.el.hidden = !show;
      if (show) { const w = innerWidth, x = clamp((tmp.x + 1) / 2 * w, 115, w - 115), y = clamp((1 - tmp.y) / 2 * innerHeight, 150, innerHeight - 40); b.el.style.transform = `translate(${x}px,${y}px)`; }
    }
  }

  // ---------- suhbat ----------
  function askName() {
    let value = null;
    const closed = game.ui.choose('Ismingiz nima?', []);
    const panel = game.ui.root.querySelector('.g-panel'); panel.classList.add('rc-name');
    const form = game.ui.el('form', '', null); panel.insertBefore(form, panel.querySelector('.g-cancel'));
    const input = game.ui.el('input', '', form);
    Object.assign(input, { type: 'text', maxLength: 18, placeholder: 'Ismingizni yozing', autocomplete: 'given-name', autocapitalize: 'words', spellcheck: false, enterKeyHint: 'done' });
    input.setAttribute('aria-label', 'Ismingiz');
    const hint = game.ui.el('small', '', form);
    game.ui.el('button', '', form, 'Tasdiqlash').type = 'submit';
    // o'yin klavishlari (WASD, E, Esc) yozishga xalaqit bermasin
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') game.ui.close(); });
    form.onsubmit = (e) => {
      e.preventDefault();
      const v = input.value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
      if (!v) { hint.textContent = 'Avval ismingizni yozing'; game.sound.play('error'); input.focus(); return; }
      value = v; game.sound.play('click'); game.ui.close();
    };
    if (matchMedia('(pointer:fine)').matches) input.focus();
    return closed.then(() => { input.blur(); scrollTo(0, 0); return value; }); // iOS klaviaturasi sahifani surib qo'yadi
  }
  async function pickFloor(current) {
    const options = [];
    for (let f = FIRST_FLOOR; f <= TOWER.floors; f++) options.push({ label: f === current ? `★ ${f}` : `${f}`, value: f });
    return await game.ui.choose('Qavatni tanlang', options, { grid: true });
  }

  /** suhbat: kamera yelka osha, o'yinchi joyida turadi. run(say) istalgan payt yopilishi mumkin */
  async function converse(area, npc, speaker, run, stand) {
    if (conv || seat || game.busy) return;
    const token = gen;
    if (stand) game.player.place(stand[0], LOBBY.floor, stand[1], game.player.yaw);
    else { // juda yaqin yoki uzoq bo'lsa, qulay masofaga
      const dx = P.x - npc.x, dz = P.z - npc.z, d = Math.hypot(dx, dz) || 1;
      if (d < 1.1) { const p = { x: npc.x + dx / d * 1.3, z: npc.z + dz / d * 1.3 }; world.push(p, game.player.radius); game.player.place(p.x, LOBBY.floor, p.z, game.player.yaw); }
    }
    game.player.face(npc.x, npc.z);
    conv = { npc, cam: camera.position.clone(), look: camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(2).add(camera.position), first: true };
    area.ownsPlayer = true; game.player.speed = 0; game.player._name = ''; game.player.character.play('idle');
    game.ui.root.classList.add('rc-conv');
    const say = async (text, choices) => {
      const v = await game.ui.dialogue({ name: speaker, text, choices });
      if (v === null || token !== gen) throw END;
      return v;
    };
    const guard = (v) => { if (token !== gen || game.busy) throw END; return v; };
    try { await run({ game, say,
      // game.busy: oynani boshqa oyna (menyu) almashtirgan bo'lsa suhbat tugaydi, menyu yopilib qolmaydi
      askName: () => askName().then(guard), pickFloor: (f) => pickFloor(f).then(guard) }); }
    catch (e) { if (e !== END) { console.error(e); game.ui.close(); } }
    finally { if (token === gen) endConversation(area); }
  }
  function endConversation(area) {
    if (!conv) return;
    const npc = conv.npc; conv = null; area.ownsPlayer = false;
    game.ui.root.classList.remove('rc-conv');
    if (npc.person) npc.person.ry = npc.ry0;
    game.rig.yaw = game.player.yaw; game.rig.pitch = .18; game.rig.snap = true;
  }
  const want = new THREE.Vector3(), aim = new THREE.Vector3();
  function conversationCamera(dt) {
    const npc = conv.npc, dx = npc.x - P.x, dz = npc.z - P.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, rx = -uz, rz = ux;
    const wide = camera.aspect > 1, back = wide ? 1.0 : 1.25, side = (wide ? .7 : .72) * (npc.side || 1);
    want.set(clamp(P.x - ux * back + rx * side, LOBBY.minX + .3, LOBBY.maxX - .3), Math.max(npc.head + .12, LOBBY.floor + 1.75), clamp(P.z - uz * back + rz * side, LOBBY.minZ + .3, LOBBY.maxZ - .15));
    // tik ekranda suhbatdosh tepada (pastda oyna), yotiq ekranda chapda (o'ngda oyna) ko'rinadi
    aim.set(npc.x + (wide ? rx * .95 : 0), npc.head - (wide ? .35 : .8), npc.z + (wide ? rz * .95 : 0));
    const k = 1 - Math.exp(-dt * 7);
    conv.cam.lerp(want, k); conv.look.lerp(aim, k);
    camera.up.set(0, 1, 0); camera.position.copy(conv.cam); camera.lookAt(conv.look);
    game.player.character.group.visible = !game.state.firstPerson && Math.hypot(conv.cam.x - P.x, conv.cam.z - P.z) > .6;
  }

  // ---------- o'tirish ----------
  function sit(area, s) {
    if (game.busy) return;
    seat = s; game.player.place(s.x, LOBBY.floor, s.z, s.yaw); game.player.anim = 'sit';
    game.rig.yaw = game.state.firstPerson ? s.yaw : s.yaw + Math.PI - .65; game.rig.pitch = .2;
    area.camera.pivot = 1.15; area.camera.eye = 1.17;
    game.input.clear();
  }
  function standUp(area) {
    if (!seat) return;
    const s = seat; seat = null; game.player.anim = null;
    area.camera.pivot = 1.55; area.camera.eye = 1.62;
    game.player.place(s.sx, LOBBY.floor, s.sz, s.yaw);
  }

  // ---------- harakatlar ----------
  function ringBell(clerk) {
    if (clock - bellAt < .5) return;
    bellAt = clock; deco.ringBell(); game.sound.play('ding');
    const flags = game.state.flags; flags.rings = (flags.rings || 0) + 1; game.save();
    bubble(clerk, flags.rings % 4 === 0 ? "Eshityapman, eshityapman! Qo'ng'iroq juda jarangdor-a?" : game.state.checkedIn ? `Eshitaman${flags.name ? `, ${flags.name}` : ''}!` : 'Eshitaman, marhamat!');
  }
  function take(id, toast) { game.hold(id); game.state.flags.bites = 0; game.save(); if (toast) game.host.toast(toast); }
  function consume() {
    const id = game.state.held?.id, def = ITEMS[id]; if (!def?.use) return;
    const flags = game.state.flags; flags.bites = (flags.bites || 0) + 1;
    game.sound.play('click');
    if (flags.bites >= 3) { flags.bites = 0; game.release(); game.host.toast(def.done); }
    else { game.save(); game.host.toast(flags.bites === 1 ? 'Mmm, mazali!' : 'Yana ozgina qoldi'); }
  }
  function readMap() {
    game.ui.dialogue({ name: 'Shahar xaritasi', text: ["Mehmonxona eshigidan chiqsangiz: maydoncha, avtoturargoh va halqa yo'l.", "Yo'lning narigi tomonida bog' va ko'l. Atrofdagi katta halqa yo'lda mashinada bemalol aylansa bo'ladi."] });
  }

  const area = {
    scene: game.host.ext,
    world,
    ownsPlayer: false, // faqat suhbat paytida true (kamerani shu modul boshqaradi)
    ground: () => LOBBY.floor,
    step: 'tile',
    speed: { walk: 1.8, run: 3.8 },
    camera: { dist: 3.2, pivot: 1.55, eye: 1.62, pitch: .18, ceiling: LOBBY.ceil, box: { minX: LOBBY.minX + .2, maxX: LOBBY.maxX - .2, minZ: LOBBY.minZ + .2, maxZ: LOBBY.maxZ - .15 } },
    envIntensity: 1.5,
    /** params: {from: 'street' | 'lift' | ...} */
    async enter({ from } = {}) {
      const [clerkCh, guestCh] = await Promise.all([game.makeCharacter('receptionist'), game.makeCharacter('guest')]);
      deco = buildLobby(); game.host.ext.add(deco.group);
      npcs = [[clerkCh, CLERK, 1.68], [guestCh, DILNOZA, 1.6]].map(([ch, at, h]) => {
        ch.group.position.set(at.x, LOBBY.floor, at.z); ch.group.rotation.y = at.yaw;
        ch.setLighting(game.env(), 1.5); ch.play('idle'); game.host.ext.add(ch.group);
        return { ch, x: at.x, z: at.z, yaw: at.yaw, head: LOBBY.floor + h, look: looker(ch), talkUntil: 0 };
      });
      const people = game.host.city.parts.people?.list || [];
      const find = (x, z) => people.find((p) => !p.tr && Math.abs(p.x - x) < .1 && Math.abs(p.z - z) < .1);
      sitters = SITTERS.map((s) => { const p = find(s.px, s.pz); return p && { ...s, person: p, home: [p.x, p.z, p.ry], talkUntil: 0 }; }).filter(Boolean);
      // stol ortidagi ikkinchi fon odam, Dilnoza va taksi kutayotgan mehmon o'rnidagilar yashiriladi
      hidden = [find(1.35, 34), find(-1.6, 36.6), find(4.6, 40.2)].filter((p) => p && !p.hidden);
      for (const p of hidden) p.hidden = true;
      for (const n of sitters) {
        const p = n.person; if (n.moveTo) [p.x, p.z, p.ry] = n.moveTo;
        n.x = p.x; n.z = p.z; n.ry0 = p.ry;
      }
      conv = seat = null; greeted = false; bubbles = []; area.ownsPlayer = false; area.camera.pivot = 1.55; area.camera.eye = 1.62;

      if (from === 'lift') game.player.place(LOBBY.lift.x, LOBBY.floor, LOBBY.lift.z + 2.6, 0); // kamera lift eshigiga siqilmasin
      else game.player.place(LOBBY.spawn.x, LOBBY.floor, LOBBY.spawn.z, LOBBY.spawn.yaw);
      const s = game.state;
      if (!s.checkedIn && s.objective === 'checkin') game.setObjective("Qabulxonaga boring va xodim bilan gaplashib ro'yxatdan o'ting");
      else if (s.checkedIn && s.objective === 'checkin') game.setObjective('lift');
      lift.enter(game);
    },
    exit(next) {
      gen++;
      if (conv) { game.ui.close(); endConversation(area); }
      if (seat) { seat = null; game.player.anim = null; }
      if (game.state.objective.startsWith?.('Qabulxonaga boring')) game.setObjective('checkin');
      lift.exit(game, next);
      for (const b of bubbles) b.el.remove(); bubbles = [];
      for (const n of npcs) n.ch.dispose(); npcs = [];
      deco?.dispose(); deco = null;
      for (const p of hidden) p.hidden = false; hidden = [];
      for (const s of sitters) [s.person.x, s.person.z, s.person.ry] = s.home; sitters = [];
    },
    update(dt, t) {
      clock += dt;
      const [clerk, guest] = npcs;
      // gapirayotgan payt: matn yozilayotgan bo'lsa qo'l harakatlari
      if (conv) {
        const len = game.ui.root.querySelector('.g-dialog p')?.textContent.length || 0;
        if (len !== lastLen) { lastLen = len; if (len) conv.npc.talkUntil = clock + .45; }
      }
      for (const n of npcs) {
        const talking = clock < n.talkUntil;
        n.ch.play(talking ? 'talk' : 'idle');
        // yaqindagi o'yinchiga qaraydi: avval bosh, katta burchakda tana ham
        const near = Math.hypot(P.x - n.x, P.z - n.z) < (n === clerk ? 9 : 3.6);
        let turn = near ? wrap(Math.atan2(P.x - n.x, P.z - n.z) - n.yaw) : 0;
        if (Math.abs(turn) > 2.2) turn = 0;
        const body = clamp(turn * (conv?.npc === n ? .9 : .5), -1.1, 1.1), g = n.ch.group;
        g.rotation.y += wrap(n.yaw + body - g.rotation.y) * (1 - Math.exp(-dt * 4));
        n.look(dt, clamp(turn - (g.rotation.y - n.yaw), -.65, .65));
      }
      if (conv?.npc.turns) { const p = conv.npc.person; p.ry += wrap(Math.atan2(P.x - p.x, P.z - p.z) - p.ry) * (1 - Math.exp(-dt * 5)); }

      // salomlashuv
      if (!conv && !game.busy && clerk) {
        if (!greeted && Math.hypot(P.x - LOBBY.talk.x, P.z - LOBBY.talk.z) < 3.4) {
          greeted = true;
          const s = game.state, name = s.flags.name;
          bubble(clerk, s.checkedIn ? `${daytime()}${name ? `, ${name}` : ''}!` : 'Assalomu alaykum! Marhamat, yaqinroq keling.');
        }
        if (guest && !guest.hailed && Math.hypot(P.x - guest.x, P.z - guest.z) < 2.3) { guest.hailed = true; bubble(guest, GUESTS.dilnoza.hail, 2.4); }
      }

      // xona xizmati
      const order = game.state.flags.order;
      if (order && !order.ready && !game.busy) {
        order.left -= dt;
        if (order.left <= 0) { order.ready = true; game.save(); game.sound.play('ding'); game.host.toast('Buyurtmangiz tayyor: qabulxona stolida'); if (clerk) bubble(clerk, 'Buyurtmangiz tayyor, marhamat!'); }
      }
      deco.setTray(order?.ready ? order.id : null);
      deco.update(dt);

      lift.update(game, dt, t);
      if (conv) conversationCamera(dt);
      else if (seat) { const a = game.input.axis(); if (!game.busy && Math.hypot(a.x, a.y) > .35) standUp(area); }
      else if (!game.busy && Math.abs(P.x) < 1.15 && P.z > 42.45) { game.sound.play('door'); game.go('street'); }
      placeBubbles();
    },
    actions() {
      if (conv || !npcs.length) return [];
      const s = game.state, [clerk, guest] = npcs, held = s.held?.id, use = ITEMS[held]?.use;
      const own = use ? [{ id: 'use', label: use, run: consume }] : held === 'map' ? [{ id: 'read', label: "Xaritani o'qish", run: readMap }] : [];
      if (seat) return [{ id: 'stand', label: "O'rindan turish", x: P.x, z: P.z, run: () => standUp(area) }, ...own];
      const list = [
        { id: 'talk', label: 'Gaplashish', x: LOBBY.talk.x, z: LOBBY.talk.z, radius: 1.8, run: () => converse(area, clerk, 'Sardor, qabulxona', clerkTalk, [-.25, 36.65]) },
        { id: 'bell', label: "Qo'ng'iroqni chalish", x: .75, z: 36.55, radius: 1.15, run: () => ringBell(clerk) },
        { id: 'guest-dilnoza', label: 'Salomlashish', x: guest.x, z: guest.z, radius: 1.5, run: () => converse(area, guest, GUESTS.dilnoza.name, GUESTS.dilnoza.talk) },
        ...sitters.map((n) => ({ id: `guest-${n.key}`, label: 'Salomlashish', x: n.at[0], z: n.at[1], radius: n.radius, run: () => {
          // divanda o'tirgan mehmonning orqasidan salom berilsa - oldiga o'tamiz (kamera divan ortida qolmasin)
          let stand = null;
          if (!n.turns && (n.side || P.z < n.z + .7)) { const q = { x: n.x + (n.side || (P.x < n.x ? -1 : 1)) * .55, z: n.z + 1.15 }; world.push(q, game.player.radius); stand = [q.x, q.z]; }
          converse(area, n, GUESTS[n.key].name, GUESTS[n.key].talk, stand);
        } })),
        ...SEATS.map((q, i) => ({ id: `sit-${i}`, label: "O'tirish", x: q.sx, z: q.sz, radius: .95, run: () => sit(area, q) })),
        { id: 'tea', label: 'Choy quyib olish', x: -11.25, z: 37.05, radius: 1.45, run: () => take('tea', "Issiq ko'k choy qo'lingizda") },
        { id: 'apple', label: 'Olma olish', x: 11.2, z: 37.45, radius: 1.4, run: () => take('apple', "Olma qo'lingizda") },
        { id: 'map', label: 'Xarita olish', x: -3.25, z: 42.3, radius: 1.25, run: () => take('map', "Shahar xaritasi qo'lingizda") },
        { id: 'exit', label: 'Tashqariga chiqish', x: 0, z: 41.8, radius: 1.3, run: () => { game.sound.play('door'); game.go('street'); } },
        ...lift.actions(game),
        ...own,
      ];
      const order = s.flags.order;
      if (order?.ready) list.push({ id: 'tray', label: 'Buyurtmani olish', x: -.85, z: 36.55, radius: 1.3, run: () => { delete s.flags.order; take(order.id, 'Yoqimli ishtaha!'); } });
      return list;
    },
  };
  return area;
}
