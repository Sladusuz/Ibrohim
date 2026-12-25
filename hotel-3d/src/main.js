import '@fontsource-variable/instrument-sans'; import '@fontsource/marcellus'; import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BRAND, TOWER, ROOM_X, roomY, FIRST_FLOOR, START_FLOOR } from './config.js';
import { makeSky } from './sky.js'; import { buildCity, lampPoints } from './city.js'; import { buildHotel } from './hotel.js'; import { buildFountain } from './fountain.js'; import { facadeUniforms as FU } from './facade.js';
import { createRooms, ROOM_LIST } from './room.js'; import { makePipeline } from './rooms/pipeline.js'; import { initCredits } from './rooms/credits.js';

const $ = (s) => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ease = (t) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
document.title = BRAND.title; document.querySelectorAll('.logo').forEach((l) => { l.querySelector('b').textContent = BRAND.name; l.querySelector('span').textContent = BRAND.sub; });
const mode = (m) => { S.mode = m; document.body.dataset.mode = m; }; const S = { mode: 'load', floor: START_FLOOR, tween: null, busy: false };
const REDUCED = matchMedia('(prefers-reduced-motion:reduce)').matches, FZ = TOWER.d / 2;
const ENTRY = 'bedroom';

start().catch((e) => { console.error(e); $('#loadmsg').textContent = "Sahna ochilmadi. Brauzeringizda WebGL yoqilganini tekshiring va sahifani yangilang."; });

async function start() {
  const canvas = $('#c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.info.autoReset = false;
  const q = new URLSearchParams(location.search), DPR = Math.min(devicePixelRatio, 2); let ratio = +(q.get('dpr') || Math.min(DPR, 1.5));
  await Promise.all([document.fonts.load('60px Marcellus'), document.fonts.load('40px "Instrument Sans Variable"')]);
  const mgr = new THREE.LoadingManager(); mgr.onProgress = (_, a, b) => { $('.bar i').style.width = `${Math.min(92, a / Math.max(b, 24) * 100)}%`; };
  const tl = new THREE.TextureLoader(mgr), T = import.meta.env.BASE_URL + 'tex/'; const rp = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const rooms = createRooms(renderer, { base: import.meta.env.BASE_URL + 'rooms/', mirrorSize: innerWidth < 800 ? 640 : 1024 });
  const [noise, waterN, leaf, ...manifests] = await Promise.all([tl.loadAsync(T + 'noise.webp').then(rp), tl.loadAsync(T + 'water_n.webp').then(rp), tl.loadAsync(T + 'leaf.png'), ...ROOM_LIST.map((r) => rooms.manifest(r.id))]);
  let avail = ROOM_LIST.filter((_, i) => manifests[i]);
  const entryId = () => (avail.find((r) => r.id === ENTRY) || avail[0])?.id;

  const ext = new THREE.Scene(), int = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 1, 9000);
  const sky = makeSky(noise); ext.add(sky); await new Promise((r) => setTimeout(r, 20));
  const city = await buildCity({ noise, waterN, leaf, renderer }), warm = [], hotel = buildHotel(city.facade, warm), fount = buildFountain(), uH = { value: 900 };
  ext.add(city.group, hotel.group, fount.group, lampPoints([...city.lamps, ...warm], uH)); let showRoom = false;
  // ---------- render zanjiri ----------
  const pipe = makePipeline(renderer, { msaa: +(q.get('msaa') || 4), ext, int, camera, showInt: () => showRoom });
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); pipe.setSize(w, h, ratio); camera.aspect = w / h; uH.value = h * ratio; fount.u.uH.value = h * ratio; if (S.mode !== 'fly') camera.fov = S.mode === 'room' ? fovR() : fovC(); camera.updateProjectionMatrix(); };
  const fovC = () => camera.aspect < 1 ? 58 : 38, fovR = () => (R ? R.fov : 62) + (camera.aspect < 1 ? 16 : 0); addEventListener('resize', resize);

  // ---------- xonalar ----------
  let R = null; // hozirgi xona
  const P = V(0, 1.6, -2), look = { y: 0, p: 0, ty: 0, tp: 0 }, vel = V(0, 0, 0); let bob = 0; // xona ichidagi mahalliy koordinata
  const placeRoom = () => R?.setOrigin(V(ROOM_X, roomY(S.floor), FZ));
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 4000); };
  const loader = (f) => { const l = $('#roomload'); if (f === null) { l.classList.remove('on'); return; } l.classList.add('on'); l.querySelector('span').textContent = `Xona yuklanmoqda… ${Math.round(f * 100)}%`; };
  const ready = new Map(); // id -> tayyor xona
  async function ensure(id, show = true) {
    if (ready.has(id)) return ready.get(id);
    if (show) loader(0);
    try {
      const room = await rooms.load(id, show ? loader : undefined);
      if (!ready.has(id)) {
        int.add(room.group); room.setOrigin(V(ROOM_X, roomY(S.floor), FZ));
        await renderer.compileAsync(int, camera); if (R !== room) room.group.visible = false; ready.set(id, room);
      }
      return room;
    } catch (e) {
      console.error(e); avail = avail.filter((r) => r.id !== id); buildTabs(); toast("Bu xonani yuklab bo'lmadi"); return null;
    } finally { if (show) loader(null); }
  }
  const rb = $('#rooms'), sb = $('#spots');
  const cur = (nav, n) => nav.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', (b.dataset.id || b.textContent) === n));
  function buildTabs() {
    rb.textContent = '';
    for (const r of [{ id: 'out', label: 'Tashqariga' }, ...avail]) { const b = document.createElement('button'); b.textContent = r.label; b.dataset.id = r.id; b.onclick = () => (r.id === 'out' ? leave() : goRoom(r.id)); rb.append(b); }
    if (R) cur(rb, R.id);
    $('#enter').disabled = !avail.length;
  }
  function setRoom(room) {
    R = room; for (const r of ready.values()) r.group.visible = r === room; placeRoom();
    sb.textContent = ''; for (const s of room.spots) { const b = document.createElement('button'); b.textContent = s.name; b.onclick = () => goSpot(s.name); sb.append(b); }
    sb.hidden = room.spots.length < 2;
    cur(rb, room.id); syncActs();
  }
  const ang = (a, b) => { const d = V(...(b.isVector3 ? b.toArray() : b)).sub(a.isVector3 ? a : V(...a)); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
  const qOf = (y, p) => new THREE.Quaternion().setFromEuler(new THREE.Euler(p, y, 0, 'YXZ'));
  const applyRoom = () => { camera.position.copy(R.group.position).add(P); camera.quaternion.copy(qOf(look.y, look.p)); };
  const placeAt = (pos, target) => { P.set(...pos); [look.y, look.p] = ang(P, target); look.ty = look.y; look.tp = look.p; vel.set(0, 0, 0); };
  // xona ichida ko'rinish nuqtasiga silliq o'tish
  function goSpot(name, dur) {
    if (!R || S.mode !== 'room') return;
    const s = R.spots.find((x) => x.name === name) || R.spots[0], e = V(...s.pos), [y, pt] = ang(e, s.target); cur(sb, s.name); vel.set(0, 0, 0);
    const pts = [P.clone()], blocked = () => { for (let i = 1; i < 12; i++) { const m = P.clone().lerp(e, i / 12); if (!R.ok(m.x, m.z)) return true; } return false; };
    if (P.distanceTo(e) > 1.2 && blocked()) { const w = R.meta.walk, c = V((w[0] + w[2]) / 2, 1.65, (w[1] + w[3]) / 2); pts.push(P.clone().add(e).multiplyScalar(.5).lerp(c, .6).setY(1.68)); }
    pts.push(e); const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), y0 = look.y, p0 = look.p; let dy = y - y0; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
    S.tween = { t: 0, d: REDUCED ? .01 : dur ?? .9 + c.getLength() * .28, inRoom: true, spot: true, f(k) { const s = k * k * (3 - 2 * k); c.getPointAt(s, P); look.y = look.ty = y0 + dy * s; look.p = look.tp = p0 + (pt - p0) * s; } };
  }
  // boshqa xonaga: qorayish -> yuklash -> almashtirish -> yorishish
  const fade = (on) => new Promise((res) => { const f = $('#fade'); f.style.opacity = on ? 1 : 0; setTimeout(res, REDUCED || q.has('test') ? 0 : 340); });
  async function goRoom(id, viaDoor = false) {
    if (S.busy || S.mode !== 'room') return;
    if (R.id === id) { goSpot(R.spots[0].name); return; }
    if (!avail.some((r) => r.id === id)) { toast('Bu xona hozircha yopiq'); return; }
    S.busy = true; S.tween = null; const from = R.id;
    try {
      await fade(true);
      const room = await ensure(id);
      if (room && S.mode === 'room') {
        setRoom(room);
        const d = viaDoor && room.doors.find((x) => x.to === from);
        if (d) { const p = [d.pos[0] + d.normal[0] * .75, 1.6, d.pos[2] + d.normal[2] * .75]; placeAt(p, [p[0] + d.normal[0], 1.45, p[2] + d.normal[2]]); cur(sb, ''); }
        else { placeAt(room.spots[0].pos, room.spots[0].target); cur(sb, room.spots[0].name); }
        applyRoom(); room.update(.01);
      }
    } finally { S.busy = false; await fade(false); }
  }

  // ---------- shahar kamerasi ----------
  const VIEWS = { Umumiy: [[222, 96, 288], [-26, 46, 24]], Old: [[34, 40, 226], [0, 44, 0]], Yon: [[212, 70, 34], [0, 40, 0]], Orqa: [[-96, 78, -212], [0, 38, 0]], Kirish: [[25, 3.2, 96], [-3, 15, 20]], "Ko'cha": [[72, 2.6, 71], [-6, 33, 0]], "Bog'": [[62, 7, 214], [-26, 21, 118]] };
  const oc = new OrbitControls(camera, canvas); oc.enableDamping = true; oc.dampingFactor = .06; oc.minDistance = 18; oc.maxDistance = 620; oc.maxPolarAngle = 3; oc.enablePan = false; oc.rotateSpeed = .55; oc.zoomSpeed = .7; oc.autoRotateSpeed = .35;
  const pose = (n) => { const [p, t] = VIEWS[n], a = camera.aspect < 1 ? 1.04 : 1; const P = V(...p), Q = V(...t); return [Q.clone().add(P.sub(Q).multiplyScalar(n === 'Umumiy' ? a : 1)).add(V(0, a > 1 ? 30 : 0, 0)), Q]; };
  const vb = $('#views'); for (const n in VIEWS) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => goView(n); vb.append(b); }
  const orbit = (dt) => { oc.maxPolarAngle = Math.acos(clamp((2.4 - oc.target.y) / camera.position.distanceTo(oc.target), -1, 1)); oc.update(dt); };
  function goView(n, d = 2.2) { const [p, t] = pose(n); cur(vb, n); oc.enabled = false; const p0 = camera.position.clone(), t0 = oc.target.clone(); // aylana bo'ylab o'tish: bino ichidan o'tmaydi
    const a = new THREE.Spherical().setFromVector3(p0.clone().sub(t0)), b = new THREE.Spherical().setFromVector3(p.clone().sub(t)); let dt = b.theta - a.theta; dt -= Math.round(dt / (Math.PI * 2)) * Math.PI * 2; const s = new THREE.Spherical();
    S.tween = { t: 0, d: REDUCED ? .01 : d, f(k) { const e = ease(k); s.set(THREE.MathUtils.lerp(a.radius, b.radius, e) + Math.sin(k * Math.PI) * Math.abs(dt) * 14, THREE.MathUtils.lerp(a.phi, b.phi, e), a.theta + dt * e); oc.target.lerpVectors(t0, t, e); camera.position.setFromSpherical(s).add(oc.target); camera.lookAt(oc.target); }, end() { oc.enabled = true; orbit(); } }; }
  oc.addEventListener('start', () => cur(vb, ''));
  const setFloor = (f) => { S.floor = clamp(f, FIRST_FLOOR, TOWER.floors); $('#fl').textContent = `${S.floor}-qavat`; FU.uSel.value = S.floor; }; setFloor(S.floor);
  $('#fm').onclick = () => setFloor(S.floor - 1); $('#fp').onclick = () => setFloor(S.floor + 1); $('#enter').onclick = () => enter();
  const zoom = (k) => { const d = camera.position.clone().sub(oc.target), l = clamp(d.length() * k, oc.minDistance, oc.maxDistance), l0 = d.length(); d.normalize(); S.tween = { t: 0, d: .45, f: (k) => camera.position.copy(oc.target).addScaledVector(d, THREE.MathUtils.lerp(l0, l, ease(k))) }; };
  $('#zi').onclick = () => zoom(.75); $('#zo').onclick = () => zoom(1.33); $('#rot').onclick = (e) => { oc.autoRotate = !oc.autoRotate; e.currentTarget.setAttribute('aria-pressed', oc.autoRotate); }; $('#fs').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();

  // ---------- parvoz (deraza orqali kirish / chiqish) ----------
  const back = { p: V(0, 0, 0), t: V(0, 0, 0) };
  function flight(rev) {
    const O = R.group.position, spot = R.spots[0], end = V(...spot.pos).add(O), w = R.meta.window?.pos || [1, 1.6, 0], wx = w[0], wy = clamp(w[1], 1.2, 2.0);
    const A = rev ? pose('Umumiy') : [camera.position.clone(), oc.target.clone()]; if (rev) { A[0].copy(back.p); A[1].copy(back.t); }
    const s = A[0], pts = [s.clone()]; if (s.z < 60) { const sd = Math.sign(s.x || 1); if (s.z < -20) pts.push(V(sd * 118, Math.max(s.y, O.y), -10)); pts.push(V(sd * 92, (s.y + O.y) / 2 + 6, 74)); }
    pts.push(V(O.x + wx + 4, O.y + 4, FZ + 62), V(O.x + wx + .3, O.y + wy + .2, FZ + 12), V(O.x + wx, O.y + wy, FZ + 1.0), end); const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(A[0], A[1], V(0, 1, 0))), [y, p] = ang(spot.pos, spot.target), q1 = qOf(y, p), m = new THREE.Matrix4(), qa = new THREE.Quaternion(), tg = V(O.x + wx - .4, O.y + wy - .25, FZ - 6);
    return (k) => { const e = clamp(k, 0, 1); c.getPointAt(e, camera.position); m.lookAt(camera.position, tg, camera.up); qa.setFromRotationMatrix(m); camera.quaternion.copy(q0).slerp(qa, THREE.MathUtils.smoothstep(e, 0, .55)); camera.quaternion.slerp(q1, THREE.MathUtils.smoothstep(1 - (1 - e) * c.getLength() / 14, 0, 1)); camera.fov = THREE.MathUtils.lerp(fovC(), fovR(), THREE.MathUtils.smoothstep(e, .55, 1)); showRoom = camera.position.distanceTo(end) < 60; if (rev && e < .05) showRoom = false; };
  }
  function enter() {
    if (S.mode !== 'city' || S.busy) return;
    const id = entryId(); if (!id) { toast('Xonalar hozircha yopiq'); return; }
    const go = (room) => {
      setRoom(room); back.p.copy(camera.position); back.t.copy(oc.target); oc.enabled = false; mode('fly'); hover(-1); const f = flight(false);
      S.tween = { t: 0, d: REDUCED ? .01 : 4.2, f: (k) => f(k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2.6 / 2), end() { const s = room.spots[0]; placeAt(s.pos, s.target); mode('room'); camera.fov = fovR(); camera.updateProjectionMatrix(); cur(sb, s.name); $('#keys').classList.remove('off'); setTimeout(() => $('#keys').classList.add('off'), 9000); } };
    };
    if (ready.has(id)) { go(ready.get(id)); return; }
    S.busy = true; ensure(id).then((room) => { S.busy = false; if (room && S.mode === 'city') go(room); });
  }
  async function leave() {
    if (S.mode !== 'room' || S.busy) return;
    // derazasiz yoki boshqa xonadan chiqilsa, avval kirish xonasiga qaytamiz
    if (R.id !== entryId()) { await goRoom(entryId()); if (S.mode !== 'room') return; }
    const room = R, s = room.spots[0]; mode('fly');
    const go = () => { const f = flight(true); S.tween = { t: 0, d: REDUCED ? .01 : 3.6, f: (k) => f(1 - ease(k)), end() { showRoom = false; camera.fov = fovC(); camera.updateProjectionMatrix(); camera.position.copy(back.p); oc.target.copy(back.t); oc.enabled = true; orbit(); mode('city'); } }; };
    if (P.distanceTo(V(...s.pos)) > .3) { mode('room'); goSpot(s.name); mode('fly'); S.tween.d = Math.min(S.tween.d, 1.6); S.tween.end = go; } else go();
  }

  // ---------- xona boshqaruvi ----------
  function syncActs() {
    if (!R) return; const on = R.pressed();
    document.querySelectorAll('.acts button').forEach((b) => { b.hidden = !R.has[b.dataset.a]; b.setAttribute('aria-pressed', on[b.dataset.a]); });
  }
  const act = (a) => { if (!R) return; R.act(a); syncActs(); };
  document.querySelectorAll('.acts button').forEach((b) => b.onclick = () => act(b.dataset.a));
  const keys = {}; const MAP = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run' };
  const credits = initCredits(import.meta.env.BASE_URL, ROOM_LIST.map((r) => r.id));
  addEventListener('keydown', (e) => {
    if (credits.open()) { if (e.code === 'Escape') credits.close(); return; }
    if (MAP[e.code]) { keys[MAP[e.code]] = 1; if (S.mode === 'room') { e.preventDefault(); if (S.tween?.spot && MAP[e.code] !== 'run') S.tween = null; } }
    if (S.mode === 'room' && !e.repeat) { if (e.code === 'KeyT') act('tv'); if (e.code === 'KeyP') act('curtain'); if (e.code === 'KeyL') act('lamp'); if (e.code === 'Escape') leave(); }
  });
  addEventListener('keyup', (e) => { if (MAP[e.code]) keys[MAP[e.code]] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  const st = $('#stick'), nub = st.firstElementChild, joy = { x: 0, y: 0, id: null }; const jm = (e) => { if (e.pointerId !== joy.id) return; const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 34, y = (e.clientY - r.top - r.height / 2) / 34; const l = Math.max(1, Math.hypot(x, y)); joy.x = x / l; joy.y = y / l; nub.style.transform = `translate(${joy.x * 28}px,${joy.y * 28}px)`; };
  st.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; st.setPointerCapture(e.pointerId); if (S.mode === 'room' && S.tween?.spot) S.tween = null; jm(e); }); st.addEventListener('pointermove', jm); for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, () => { joy.id = null; joy.x = joy.y = 0; nub.style.transform = ''; });

  // ---------- sichqoncha / barmoq ----------
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), tip = $('#tip'); let down = null, moved = 0;
  const cast = (e, l) => { nd.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(nd, camera); return ray.intersectObjects(l, false)[0]; };
  const floorAt = (e) => { const h = cast(e, [hotel.pick]); if (!h) return -1; const f = Math.floor((h.point.y - TOWER.base) / TOWER.floorH) + 1; return f >= FIRST_FLOOR && f <= TOWER.floors ? f : -1; };
  const showTip = (text, e) => { tip.style.opacity = text ? 1 : 0; if (text) { tip.textContent = text; tip.style.transform = `translate(${e.clientX + 16}px,${e.clientY - 34}px)`; } };
  function hover(f, e) { FU.uHover.value = f; canvas.classList.toggle('hot', f > 0); showTip(f > 0 ? `${f}-qavat` : '', e); }
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, id: e.pointerId, t: e.pointerType }; moved = 0; canvas.classList.add('drag'); if (S.mode === 'room') { canvas.setPointerCapture(e.pointerId); if (S.tween?.spot) S.tween = null; } });
  canvas.addEventListener('pointermove', (e) => {
    if (down && e.pointerId === down.id) { const dx = e.clientX - down.x, dy = e.clientY - down.y; moved += Math.abs(dx) + Math.abs(dy); down.x = e.clientX; down.y = e.clientY; if (S.mode === 'room') { look.ty += dx * .0034; look.tp = clamp(look.tp + dy * .0034, -1.35, 1.35); showTip(''); } else if (moved > 6) hover(-1); return; }
    if (S.mode === 'city') hover(floorAt(e), e); else if (S.mode === 'room' && R) { const h = cast(e, R.hot); canvas.classList.toggle('hot', !!h); showTip(h?.object.name === 'door' && e.pointerType === 'mouse' ? `${h.object.userData.door.label} →` : '', e); }
  });
  addEventListener('pointerup', (e) => { if (!down || e.pointerId !== down.id) return; const d = down; down = null; canvas.classList.remove('drag'); if (e.target !== canvas || moved > 6) return;
    if (S.mode === 'city') { const f = floorAt(e); if (f > 0) { const same = f === S.floor; setFloor(f); if (d.t === 'mouse' || same) enter(); else hover(f, e); } }
    else if (S.mode === 'room' && R) { const h = cast(e, R.hot); if (!h) return; if (h.object.name === 'door') { showTip(''); goRoom(h.object.userData.door.to, true); } else act(h.object.name); } });
  addEventListener('pointercancel', () => { down = null; }); canvas.addEventListener('pointerleave', () => { if (S.mode === 'city') hover(-1); else showTip(''); });

  // ---------- sikl ----------
  const timer = new THREE.Timer(); timer.connect(document); const fwd = V(0, 0, 0); let acc = 0, cnt = 0;
  function walk(dt) {
    const f = (keys.f || 0) - (keys.b || 0) - joy.y, r = (keys.r || 0) - (keys.l || 0) + joy.x, sp = keys.run ? 2.9 : 1.6; const l = Math.max(1, Math.hypot(f, r)), s = Math.sin(look.y), c = Math.cos(look.y);
    fwd.set((-s * f + c * r) / l * sp, 0, (-c * f - s * r) / l * sp); vel.lerp(fwd, 1 - Math.exp(-dt * 9));
    const nx = P.x + vel.x * dt, nz = P.z + vel.z * dt, free = !R.ok(P.x, P.z), w = R.meta.walk; // free: nuqta to'siq ichida bo'lsa chiqib ketishga ruxsat
    const inW = (x, z) => x > w[0] + .15 && x < w[2] - .15 && z > w[1] + .15 && z < w[3] - .15;
    if (free ? inW(nx, P.z) : R.ok(nx, P.z)) P.x = nx; if (free ? inW(P.x, nz) : R.ok(P.x, nz)) P.z = nz;
    const v = vel.length(); bob += v * dt * 4.2; P.y += (1.6 + Math.sin(bob) * .012 * Math.min(1, v) - P.y) * Math.min(1, dt * 8);
    if (v > .3) cur(sb, '');
    // eshikka qarab yurib borilsa - o'sha xonaga o'tish
    if (v > .4) for (const d of R.doors) { const dx = P.x - d.pos[0], dz = P.z - d.pos[2], dist = dx * d.normal[0] + dz * d.normal[2], side = Math.abs(dx * d.normal[2] - dz * d.normal[0]);
      if (dist < .45 && dist > -.1 && side < d.width / 2 && (vel.x * d.normal[0] + vel.z * d.normal[2]) < -.5 && avail.some((x) => x.id === d.to)) { vel.set(0, 0, 0); goRoom(d.to, true); break; } }
  }
  function step(dt, t) {
    if (S.tween) { const w = S.tween; w.t += dt; const k = Math.min(1, w.t / w.d); w.f(k); if (k >= 1 && S.tween === w) { S.tween = null; w.end?.(); } }
    if (S.mode === 'city') { if (oc.enabled) orbit(dt); if (camera.position.y < 2) camera.position.y = 2; }
    if (R && (S.mode === 'room' || S.tween?.inRoom)) {
      if (!S.tween && !S.busy) walk(dt);
      const k = 1 - Math.exp(-dt * 16); look.y += (look.ty - look.y) * k; look.p += (look.tp - look.p) * k; applyRoom();
    }
    if (showRoom && R) R.update(dt); city.update(t, dt, camera); fount.u.uT.value = t; sky.material.uniforms.uT.value = t;
    const inside = showRoom && R ? THREE.MathUtils.smoothstep(R.group.position.z + 6 - camera.position.z, 0, 6) : 0; pipe.update(t, inside, R);
  }
  const frame = () => { timer.update(); const dt = Math.min(timer.getDelta(), .05); step(dt, timer.getElapsed() + 20); renderer.info.reset(); pipe.render(dt);
    if (!q.has('dpr') && S.mode !== 'load') { acc += timer.getDelta(); if (++cnt === 50) { const m = acc / cnt; acc = cnt = 0; const n = m > .027 ? Math.max(.65, ratio * .85) : m < .0172 ? Math.min(DPR, ratio * 1.08) : ratio; if (Math.abs(n - ratio) > .04) { ratio = n; resize(); } } } };
  buildTabs();
  resize(); { const [p, t] = pose('Umumiy'); camera.position.copy(p).multiplyScalar(1.45); camera.position.y += 50; oc.target.copy(t); camera.lookAt(t); }
  $('.bar i').style.width = '96%'; await renderer.compileAsync(ext, camera); step(.01, 20); pipe.render(.01);
  if (q.has('test')) {
    const room = entryId() ? await ensure(entryId(), false) : null; if (room) setRoom(room);
    window.__t = { S, orbit, camera, oc, P, look, VIEWS, pose, act, enter, leave, goRoom, goSpot, ensure, setRoom, renderer, setFloor, rooms, get room() { return R; }, get SPOTS() { return Object.fromEntries((R?.spots || []).map((s) => [s.name, [s.pos, s.target]])); },
      show: (v) => { showRoom = v; }, applyRoom, ang, draw(t = 24, n = 1) { for (let i = 0; i < n; i++) step(.05, t); renderer.info.reset(); pipe.render(.02); }, step, placeRoom, resize };
    mode('city'); $('#load').remove(); document.head.insertAdjacentHTML('beforeend', '<style>*{transition:none!important}</style>'); return;
  }
  $('#load').classList.add('done'); mode('city'); goView('Umumiy', 3.6); renderer.setAnimationLoop(frame);
  // birinchi xona fonda yuklanadi
  if (entryId()) setTimeout(() => ensure(entryId(), false), 1500);
}
