import '@fontsource-variable/instrument-sans'; import '@fontsource/marcellus'; import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BRAND, TOWER, ROOM_X, roomY, FIRST_FLOOR, START_FLOOR, LAKE } from './config.js';
import { makeSky } from './sky.js'; import { buildCity, lampPoints } from './city.js'; import { buildHotel } from './hotel.js'; import { buildFountain } from './fountain.js'; import { buildRoom } from './room.js'; import { facadeUniforms as FU } from './facade.js';
const $ = (s) => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ease = (t) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
document.title = BRAND.title; document.querySelectorAll('.logo').forEach((l) => { l.querySelector('b').textContent = BRAND.name; l.querySelector('span').textContent = BRAND.sub; });
const mode = (m) => { S.mode = m; document.body.dataset.mode = m; }; const S = { mode: 'load', floor: START_FLOOR, tween: null };
const REDUCED = matchMedia('(prefers-reduced-motion:reduce)').matches, FZ = TOWER.d / 2;

start().catch((e) => { console.error(e); $('#loadmsg').textContent = "Sahna ochilmadi. Brauzeringizda WebGL yoqilganini tekshiring va sahifani yangilang."; });

async function start() {
  const canvas = $('#c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.info.autoReset = false;
  const q = new URLSearchParams(location.search), DPR = Math.min(devicePixelRatio, 2); let ratio = +(q.get('dpr') || Math.min(DPR, 1.5));
  await Promise.all([document.fonts.load('60px Marcellus'), document.fonts.load('40px "Instrument Sans Variable"')]);
  const mgr = new THREE.LoadingManager(); mgr.onProgress = (_, a, b) => { $('.bar i').style.width = `${Math.min(92, a / Math.max(b, 24) * 100)}%`; };
  const tl = new THREE.TextureLoader(mgr), T = import.meta.env.BASE_URL + 'tex/'; const rp = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const [noise, waterN, leaf, room] = await Promise.all([tl.loadAsync(T + 'noise.webp').then(rp), tl.loadAsync(T + 'water_n.webp').then(rp), tl.loadAsync(T + 'leaf.png'), buildRoom(renderer, tl)]);
  const ext = new THREE.Scene(), int = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 1, 9000);
  const sky = makeSky(noise); ext.add(sky); await new Promise((r) => setTimeout(r, 20));
  const city = buildCity({ noise, waterN, leaf }), warm = [], hotel = buildHotel(city.facade, warm), fount = buildFountain(), uH = { value: 900 };
  ext.add(city.group, hotel.group, fount.group, lampPoints([...city.lamps, ...warm], uH)); int.add(room.group); int.visible = true; let showRoom = false; room.mir.getReflectionCamera(camera).layers.enable(2);
  ext.traverse((o) => { if (o !== sky) { o.updateMatrix(); } });
  const placeRoom = () => { room.setOrigin(V(ROOM_X, roomY(S.floor), FZ)); }; placeRoom();
  // ---------- render zanjiri ----------
  class Scenes extends Pass { constructor() { super(); this.needsSwap = false; } render(r, _, rb) {
    r.setRenderTarget(rb); r.autoClear = false; r.clear(); camera.near = 1; camera.updateProjectionMatrix(); r.render(ext, camera);
    if (showRoom) { camera.near = .04; camera.updateProjectionMatrix(); r.clearDepth(); r.render(int, camera); } r.autoClear = true; } }
  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: +(q.get('msaa') || 4) })); comp.addPass(new Scenes());
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .55, .92); comp.addPass(bloom);
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uE: { value: 1 }, uT: { value: 0 }, uA: { value: 1.6 } }, vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uE,uT,uA; varying vec2 v; void main(){ vec3 c=texture2D(tDiffuse,v).rgb*uE; float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,1.10)); vec2 p=(v-.5)*vec2(min(uA,1.8)/1.6,1.); c*=1.-.62*smoothstep(.28,1.05,dot(p,p)*2.1); float n=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453); c*=1.+(n-.5)*.035; gl_FragColor=vec4(c,1.); }` }); comp.addPass(grade); comp.addPass(new OutputPass());
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); comp.setPixelRatio(ratio); comp.setSize(w, h); camera.aspect = w / h; uH.value = h * ratio; fount.u.uH.value = h * ratio; grade.uniforms.uA.value = w / h; if (S.mode !== 'fly') camera.fov = S.mode === 'room' ? fovR() : fovC(); camera.updateProjectionMatrix(); };
  const fovC = () => camera.aspect < 1 ? 58 : 38, fovR = () => camera.aspect < 1 ? 78 : 62; addEventListener('resize', resize);
  // ---------- shahar kamerasi ----------
  const MID = TOWER.base + 38, VIEWS = { Umumiy: [[222, 96, 288], [-26, 46, 24]], Old: [[34, 40, 226], [0, 44, 0]], Yon: [[212, 70, 34], [0, 40, 0]], Orqa: [[-96, 78, -212], [0, 38, 0]], Kirish: [[25, 3.2, 96], [-3, 15, 20]], "Ko'cha": [[72, 2.6, 71], [-6, 33, 0]], "Bog'": [[62, 7, 214], [-26, 21, 118]] };
  const oc = new OrbitControls(camera, canvas); oc.enableDamping = true; oc.dampingFactor = .06; oc.minDistance = 18; oc.maxDistance = 620; oc.maxPolarAngle = 3; oc.enablePan = false; oc.rotateSpeed = .55; oc.zoomSpeed = .7; oc.autoRotateSpeed = .35;
  const pose = (n) => { const [p, t] = VIEWS[n], a = camera.aspect < 1 ? 1.04 : 1; const P = V(...p), Q = V(...t); return [Q.clone().add(P.sub(Q).multiplyScalar(n === 'Umumiy' ? a : 1)).add(V(0, a > 1 ? 30 : 0, 0)), Q]; };
  const vb = $('#views'); for (const n in VIEWS) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => goView(n); vb.append(b); }
  const cur = (nav, n) => nav.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', b.textContent === n));
  const orbit = (dt) => { oc.maxPolarAngle = Math.acos(clamp((2.4 - oc.target.y) / camera.position.distanceTo(oc.target), -1, 1)); oc.update(dt); };
  function goView(n, d = 2.2) { const [p, t] = pose(n); cur(vb, n); oc.enabled = false; const p0 = camera.position.clone(), t0 = oc.target.clone(); // aylana bo'ylab o'tish: bino ichidan o'tmaydi
    const a = new THREE.Spherical().setFromVector3(p0.clone().sub(t0)), b = new THREE.Spherical().setFromVector3(p.clone().sub(t)); let dt = b.theta - a.theta; dt -= Math.round(dt / (Math.PI * 2)) * Math.PI * 2; const s = new THREE.Spherical();
    S.tween = { t: 0, d: REDUCED ? .01 : d, f(k) { const e = ease(k); s.set(THREE.MathUtils.lerp(a.radius, b.radius, e) + Math.sin(k * Math.PI) * Math.abs(dt) * 14, THREE.MathUtils.lerp(a.phi, b.phi, e), a.theta + dt * e); oc.target.lerpVectors(t0, t, e); camera.position.setFromSpherical(s).add(oc.target); camera.lookAt(oc.target); }, end() { oc.enabled = true; orbit(); } }; }
  oc.addEventListener('start', () => cur(vb, ''));
  const setFloor = (f) => { S.floor = clamp(f, FIRST_FLOOR, TOWER.floors); $('#fl').textContent = `${S.floor}-qavat`; FU.uSel.value = S.floor; }; setFloor(S.floor);
  $('#fm').onclick = () => setFloor(S.floor - 1); $('#fp').onclick = () => setFloor(S.floor + 1); $('#enter').onclick = () => enter();
  const zoom = (k) => { const d = camera.position.clone().sub(oc.target), l = clamp(d.length() * k, oc.minDistance, oc.maxDistance), l0 = d.length(); d.normalize(); S.tween = { t: 0, d: .45, f: (k) => camera.position.copy(oc.target).addScaledVector(d, THREE.MathUtils.lerp(l0, l, ease(k))) }; };
  $('#zi').onclick = () => zoom(.75); $('#zo').onclick = () => zoom(1.33); $('#rot').onclick = (e) => { oc.autoRotate = !oc.autoRotate; e.currentTarget.setAttribute('aria-pressed', oc.autoRotate); }; $('#fs').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  // ---------- xona kamerasi ----------
  const SPOTS = { Yotoqxona: [[1.45, 1.6, -.95], [-1.25, 1.02, -3.6]], Hammom: [[.12, 1.58, -6.75], [.62, 1.12, -9.2]], Deraza: [[.05, 1.72, -.17], [-1.5, -3.4, 14]], Vanna: [[-.28, 1.62, -6.72], [-1.72, .55, -8.05]], TV: [[-.1, 1.5, -5.75], [.75, 1.12, 0]] };
  const rb = $('#rooms'); for (const n of ['Tashqariga', 'Yotoqxona', 'Hammom', 'Deraza', 'Vanna']) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => n === 'Tashqariga' ? leave() : goSpot(n); rb.append(b); }
  const P = V(0, 1.6, -2), look = { y: 0, p: 0, ty: 0, tp: 0 }, vel = V(0, 0, 0); let bob = 0; // xona ichidagi mahalliy koordinata
  const ang = (a, b) => { const d = V(...b).sub(a.isVector3 ? a : V(...a)); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
  const qOf = (y, p) => new THREE.Quaternion().setFromEuler(new THREE.Euler(p, y, 0, 'YXZ'));
  const applyRoom = () => { camera.position.copy(room.group.position).add(P); camera.quaternion.copy(qOf(look.y, look.p)); };
  function goSpot(n) { const [p, t] = SPOTS[n], e = V(...p), [y, pt] = ang(p, t); cur(rb, n); vel.set(0, 0, 0); const pts = [P.clone()]; const b0 = P.z < -6.25, b1 = e.z < -6.25; if (b0 !== b1) { const w = [V(0, 1.6, -5.75), V(0, 1.6, -6.75)]; if (!b0 && P.z > -4) pts.push(V(1.35, 1.6, Math.max(-4.2, P.z - 1.5))); pts.push(...(b0 ? w.reverse() : w)); if (b0 && e.z > -4) pts.push(V(1.35, 1.6, -4)); }
    else if (!b0 && Math.abs(P.z - e.z) > 1.5) pts.push(V(1.3, 1.6, (P.z + e.z) / 2));
    pts.push(e); const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const y0 = look.y, p0 = look.p; let dy = y - y0; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI; S.tween = { t: 0, d: REDUCED ? .01 : 1 + c.getLength() * .26, f(k) { const s = k * k * (3 - 2 * k); c.getPointAt(s, P); look.y = look.ty = y0 + dy * s; look.p = look.tp = p0 + (pt - p0) * s; } }; }
  const back = { p: V(0, 0, 0), t: V(0, 0, 0) };
  function flight(rev) { const O = room.group.position, [sp, st] = SPOTS.Yotoqxona, end = V(...sp).add(O), A = rev ? pose('Umumiy') : [camera.position.clone(), oc.target.clone()]; if (rev) { A[0].copy(back.p); A[1].copy(back.t); }
    const s = A[0], pts = [s.clone()]; if (s.z < 60) { const sd = Math.sign(s.x || 1); if (s.z < -20) pts.push(V(sd * 118, Math.max(s.y, O.y), -10)); pts.push(V(sd * 92, (s.y + O.y) / 2 + 6, 74)); } pts.push(V(O.x + 5, O.y + 4, FZ + 62), V(O.x + 1.3, O.y + 1.75, FZ + 12), V(O.x + 1.0, O.y + 1.6, FZ + 1.0), end); const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(A[0], A[1], V(0, 1, 0))), [y, p] = ang(sp, st), q1 = qOf(y, p), m = new THREE.Matrix4(), qa = new THREE.Quaternion(), tg = V(O.x - .2, O.y + 1.35, FZ - 6);
    return (k) => { const e = clamp(k, 0, 1); c.getPointAt(e, camera.position); m.lookAt(camera.position, tg, camera.up); qa.setFromRotationMatrix(m); camera.quaternion.copy(q0).slerp(qa, THREE.MathUtils.smoothstep(e, 0, .55)); camera.quaternion.slerp(q1, THREE.MathUtils.smoothstep(1 - (1 - e) * c.getLength() / 14, 0, 1)); camera.fov = THREE.MathUtils.lerp(fovC(), fovR(), THREE.MathUtils.smoothstep(e, .55, 1)); showRoom = camera.position.distanceTo(end) < 60; if (rev && e < .05) showRoom = false; }; }
  function enter() { if (S.mode !== 'city') return; back.p.copy(camera.position); back.t.copy(oc.target); placeRoom(); oc.enabled = false; mode('fly'); hover(-1); const f = flight(false); S.tween = { t: 0, d: REDUCED ? .01 : 4.2, f: (k) => f(k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2.6 / 2), end() { const [p, t] = SPOTS.Yotoqxona; P.set(...p); [look.y, look.p] = ang(p, t); look.ty = look.y; look.tp = look.p; mode('room'); cur(rb, 'Yotoqxona'); $('#keys').classList.remove('off'); setTimeout(() => $('#keys').classList.add('off'), 9000); } }; }
  function leave() { if (S.mode !== 'room') return; mode('fly'); const [sp] = SPOTS.Yotoqxona, go = () => { const f = flight(true); S.tween = { t: 0, d: REDUCED ? .01 : 3.6, f: (k) => f(1 - ease(k)), end() { showRoom = false; camera.fov = fovC(); camera.position.copy(back.p); oc.target.copy(back.t); oc.enabled = true; orbit(); mode('city'); } }; };
    if (P.distanceTo(V(...sp)) > .3) { goSpot('Yotoqxona'); S.tween.d = Math.min(S.tween.d, 1.6); S.tween.inRoom = true; S.tween.end = go; } else go(); }
  // ---------- xona boshqaruvi ----------
  const act = (a) => { const T = room.st.T; if (a === 'tv') T.tv = T.tv ? 0 : 1; if (a === 'lamp') T.lamp = T.lamp ? 0 : 1; if (a === 'curtain') T.cur = T.cur < .75 ? 1 : 0; const on = { tv: T.tv, lamp: T.lamp, curtain: T.cur === 1 }; document.querySelectorAll('.acts button').forEach((b) => b.setAttribute('aria-pressed', !!on[b.dataset.a])); };
  document.querySelectorAll('.acts button').forEach((b) => b.onclick = () => act(b.dataset.a));
  const keys = {}; const MAP = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run' };
  addEventListener('keydown', (e) => { if (MAP[e.code]) { keys[MAP[e.code]] = 1; if (S.mode === 'room') { e.preventDefault(); if (S.tween && !S.tween.inRoom && MAP[e.code] !== 'run') S.tween = null; } } if (S.mode === 'room' && !e.repeat) { if (e.code === 'KeyT') act('tv'); if (e.code === 'KeyP') act('curtain'); if (e.code === 'KeyL') act('lamp'); if (e.code === 'Escape') leave(); } }); addEventListener('keyup', (e) => { if (MAP[e.code]) keys[MAP[e.code]] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  const st = $('#stick'), nub = st.firstElementChild, joy = { x: 0, y: 0, id: null }; const jm = (e) => { if (e.pointerId !== joy.id) return; const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 34, y = (e.clientY - r.top - r.height / 2) / 34; const l = Math.max(1, Math.hypot(x, y)); joy.x = x / l; joy.y = y / l; nub.style.transform = `translate(${joy.x * 28}px,${joy.y * 28}px)`; };
  st.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; st.setPointerCapture(e.pointerId); if (S.mode === 'room') S.tween = null; jm(e); }); st.addEventListener('pointermove', jm); for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, () => { joy.id = null; joy.x = joy.y = 0; nub.style.transform = ''; });
  // ---------- sichqoncha / barmoq ----------
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), tip = $('#tip'); let down = null, moved = 0;
  const cast = (e, l) => { nd.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(nd, camera); return ray.intersectObjects(l, false)[0]; };
  const floorAt = (e) => { const h = cast(e, [hotel.pick]); if (!h) return -1; const f = Math.floor((h.point.y - TOWER.base) / TOWER.floorH) + 1; return f >= FIRST_FLOOR && f <= TOWER.floors ? f : -1; };
  function hover(f, e) { FU.uHover.value = f; canvas.classList.toggle('hot', f > 0); tip.style.opacity = f > 0 ? 1 : 0; if (f > 0) { tip.textContent = `${f}-qavat`; tip.style.transform = `translate(${e.clientX + 16}px,${e.clientY - 34}px)`; } }
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, id: e.pointerId, t: e.pointerType }; moved = 0; canvas.classList.add('drag'); if (S.mode === 'room') { canvas.setPointerCapture(e.pointerId); if (S.tween && !S.tween.inRoom) S.tween = null; } });
  canvas.addEventListener('pointermove', (e) => { if (down && e.pointerId === down.id) { const dx = e.clientX - down.x, dy = e.clientY - down.y; moved += Math.abs(dx) + Math.abs(dy); down.x = e.clientX; down.y = e.clientY; if (S.mode === 'room') { look.ty += dx * .0034; look.tp = clamp(look.tp + dy * .0034, -1.35, 1.35); } else if (moved > 6) hover(-1); return; } if (S.mode === 'city') hover(floorAt(e), e); else if (S.mode === 'room') canvas.classList.toggle('hot', !!cast(e, room.hot)); });
  addEventListener('pointerup', (e) => { if (!down || e.pointerId !== down.id) return; const d = down; down = null; canvas.classList.remove('drag'); if (e.target !== canvas || moved > 6) return; if (S.mode === 'city') { const f = floorAt(e); if (f > 0) { const same = f === S.floor; setFloor(f); if (d.t === 'mouse' || same) enter(); else hover(f, e); } } else if (S.mode === 'room') { const h = cast(e, room.hot); if (h) act(h.object.name); } });
  addEventListener('pointercancel', () => { down = null; }); canvas.addEventListener('pointerleave', () => S.mode === 'city' && hover(-1));
  // ---------- sikl ----------
  const timer = new THREE.Timer(); timer.connect(document); const fwd = V(0, 0, 0); let acc = 0, cnt = 0;
  function step(dt, t) {
    if (S.tween) { const w = S.tween; w.t += dt; const k = Math.min(1, w.t / w.d); w.f(k); if (k >= 1 && S.tween === w) { S.tween = null; w.end?.(); } }
    if (S.mode === 'city') { if (oc.enabled) orbit(dt); if (camera.position.y < 2) camera.position.y = 2; }
    if (S.mode === 'room' || S.tween?.inRoom) {
      if (!S.tween) { const f = (keys.f || 0) - (keys.b || 0) - joy.y, r = (keys.r || 0) - (keys.l || 0) + joy.x, sp = keys.run ? 2.9 : 1.75; const l = Math.max(1, Math.hypot(f, r)), s = Math.sin(look.y), c = Math.cos(look.y); fwd.set((-s * f + c * r) / l * sp, 0, (-c * f - s * r) / l * sp); vel.lerp(fwd, 1 - Math.exp(-dt * 9));
        const nx = P.x + vel.x * dt, nz = P.z + vel.z * dt, free = !room.ok(P.x, P.z); if (free || room.ok(nx, P.z)) { if (!free || (nx > -2.3 && nx < 2.3)) P.x = nx; } if (free || room.ok(P.x, nz)) { if (!free || (nz < -.16 && nz > -9.1)) P.z = nz; } const v = vel.length(); bob += v * dt * 4.2; P.y += (1.6 + Math.sin(bob) * .012 * Math.min(1, v) - P.y) * Math.min(1, dt * 8); if (v > .3) cur(rb, P.z < -6.25 ? 'Hammom' : 'Yotoqxona'); }
      const k = 1 - Math.exp(-dt * 16); look.y += (look.ty - look.y) * k; look.p += (look.tp - look.p) * k; applyRoom();
    }
    if (showRoom) room.update(dt, camera.position.z - room.group.position.z); city.update(t); fount.u.uT.value = t; sky.material.uniforms.uT.value = t; grade.uniforms.uT.value = t % 1;
    const inside = showRoom ? THREE.MathUtils.smoothstep(room.group.position.z + 6 - camera.position.z, 0, 6) : 0; grade.uniforms.uE.value = THREE.MathUtils.lerp(1.12, 1.0, inside); bloom.strength = THREE.MathUtils.lerp(.42, .10, inside);
  }
  const frame = () => { timer.update(); const dt = Math.min(timer.getDelta(), .05); step(dt, timer.getElapsed() + 20); renderer.info.reset(); comp.render(dt);
    if (!q.has('dpr') && S.mode !== 'load') { acc += timer.getDelta(); if (++cnt === 50) { const m = acc / cnt; acc = cnt = 0; const n = m > .027 ? Math.max(.65, ratio * .85) : m < .0172 ? Math.min(DPR, ratio * 1.08) : ratio; if (Math.abs(n - ratio) > .04) { ratio = n; resize(); } } } };
  resize(); { const [p, t] = pose('Umumiy'); camera.position.copy(p).multiplyScalar(1.45); camera.position.y += 50; oc.target.copy(t); camera.lookAt(t); }
  showRoom = true; room.update(.01, -8); $('.bar i').style.width = '96%'; await renderer.compileAsync(ext, camera); await renderer.compileAsync(int, camera); step(.01, 20); comp.render(.01); showRoom = false;
  if (q.has('test')) { window.__t = { S, orbit, camera, oc, room, P, look, VIEWS, SPOTS, pose, act, enter, leave, renderer, setFloor, show: (v) => { showRoom = v; }, applyRoom, ang, draw(t = 24, n = 1) { for (let i = 0; i < n; i++) step(.05, t); renderer.info.reset(); comp.render(.02); }, step, placeRoom, resize }; mode('city'); $('#load').remove(); document.head.insertAdjacentHTML('beforeend','<style>*{transition:none!important}</style>'); return; }
  $('#load').classList.add('done'); mode('city'); goView('Umumiy', 3.6); renderer.setAnimationLoop(frame);
}
