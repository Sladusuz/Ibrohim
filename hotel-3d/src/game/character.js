// Skeletli personajlar: o'yinchi, qabulxona xodimi, mehmon (public/models/char-*.glb).
// Model faqat kerak bo'lganda yuklanadi; oxirgi nusxasi dispose() qilinganda xotiradan to'liq o'chiriladi.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { PHONE, shrink } from '../mobile.js'; // import tartibi muhim: telefonda GLB teksturalarini kichraytiradi

const ROLES = ['player', 'receptionist', 'guest'];
const FALLBACK = { run: 'walk', walk: 'idle', sit: 'idle', talk: 'idle' };
const FADE = .25, STILL = .06; // s; shundan sekin yursa (devorga tiralganda) joyida qadam tashlamaydi
const kits = new Map(); // rol -> { refs, promise }
const loader = new GLTFLoader();

async function loadKit(role) {
  const g = await loader.loadAsync(`${import.meta.env.BASE_URL}models/char-${role}.glb`);
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.map) { m.map.anisotropy = 4; m.map.image = shrink(m.map.image); } // shrink: ImageBitmap ishlatmaydigan eski Safari uchun
    if (PHONE && m.normalMap) { m.normalMap.source.data?.close?.(); m.normalMap.dispose(); m.normalMap = null; }
    // chegara bir marta beriladi: har kadrda skeletdan hisoblanmaydi, qo'l-oyoq harakati ham sig'adi
    o.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.35);
    o.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -.1, -1), new THREE.Vector3(1, 1.95, 1));
  });
  // telefonda GLB rasmlari 512 ga kichrayadi: o'yinchining yuzi xira bo'lmasligi uchun atlasi to'liq o'lchamda alohida olinadi
  if (PHONE && role === 'player') {
    try {
      const map = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}models/char-player-atlas.webp`);
      map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      g.scene.traverse((o) => { if (!o.isMesh || !o.material.map) return; map.wrapS = o.material.map.wrapS; map.wrapT = o.material.map.wrapT; o.material.map.source.data?.close?.(); o.material.map.dispose(); o.material.map = map; });
    } catch (e) { console.warn('yuz teksturasi yuklanmadi', e); }
  }
  // GLB parser va xom bufer endi kerak emas
  return { scene: g.scene, clips: g.animations };
}

function freeKit(kit) {
  kit.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const v of Object.values(o.material)) if (v?.isTexture) { v.source.data?.close?.(); v.dispose(); }
    o.material.dispose();
    o.skeleton?.dispose();
  });
}

let blob = null; // oyoq ostidagi yumshoq soya (hamma personaj uchun bitta)
function contactShadow() {
  if (!blob) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(.55, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    blob = { geo: new THREE.PlaneGeometry(.8, .8).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
  }
  const m = new THREE.Mesh(blob.geo, blob.mat); m.position.y = .006; m.renderOrder = 1; m.name = 'soya';
  return m;
}

/**
 * userData.speeds: walk ~1.55 m/s, run ~5.7 m/s (shu tezliklarda qadam eng tabiiy; boshqa tezlikda klip mos tezlashadi).
 * role: 'player' | 'receptionist' | 'guest'
 * group: oyoqlar (0,0,0) da, yuzi +z ga. play('idle'|'walk'|'run'|'sit'|'talk'); update(dt, speed m/s).
 * sit: group polda, tos ostida turadi; o'rindiq balandligi group.userData.seatHeight (~0.46 m).
 * handBone: o'ng kaft markazi; tik turganda o'qlari personajniki bilan bir xil (+y tepa, +z old), o'lchov 1:1.
 */
export async function createCharacter({ renderer, role = 'player' } = {}) {
  if (!ROLES.includes(role)) role = 'guest';
  let kit = kits.get(role);
  if (!kit) { kit = { refs: 0, promise: loadKit(role) }; kits.set(role, kit); }
  kit.refs++;
  let data;
  try { data = await kit.promise; }
  catch (e) { kit.refs--; if (kits.get(role) === kit) kits.delete(role); throw e; } // keyingi urinishda qayta yuklanadi

  const model = SkeletonUtils.clone(data.scene), group = new THREE.Group(), meshes = [];
  group.name = `char-${role}`; group.add(model);
  model.traverse((o) => { if (!o.isMesh) return; o.material = o.material.clone(); o.castShadow = o.receiveShadow = true; meshes.push(o); });
  const shadow = contactShadow(); group.add(shadow);

  const mixer = new THREE.AnimationMixer(model), acts = {};
  for (const clip of data.clips) {
    const a = mixer.clipAction(clip); a.play(); a.setEffectiveWeight(0);
    acts[clip.name] = { a, w: 0, dur: clip.duration, speed: clip.userData?.speed || 0 };
  }
  // birinchi kadrdanoq idle holatida: T-poza hech qachon ko'rinmaydi
  let current = 'idle', disposed = false;
  acts.idle.w = 1; acts.idle.a.setEffectiveWeight(1); mixer.update(0); group.updateMatrixWorld(true);

  const hand = model.getObjectByName('RightHand'), handBone = new THREE.Group();
  {
    const q = hand.getWorldQuaternion(new THREE.Quaternion()).invert(), mid = model.getObjectByName('RightHandMiddle1');
    handBone.name = 'kaft'; handBone.quaternion.copy(q);
    if (mid) handBone.position.copy(mid.position).multiplyScalar(.75);
    handBone.position.add(new THREE.Vector3(.028, 0, 0).applyQuaternion(q)); // kaft ichkari (tanaga) tomonda
    hand.add(handBone);
  }

  // yugurish/yurish klipida qo'llar tanadan kerilib ketadi: tirsaklar yaqinlashtiriladi, gavda oldinga egiladi
  const bone = (n) => model.getObjectByName(n);
  const limbs = ['Left', 'Right'].flatMap((s) => [[bone(`${s}Arm`), bone(`${s}ForeArm`)], [bone(`${s}ForeArm`), bone(`${s}Hand`)]]).filter(([a, b]) => a && b);
  const spine = bone('Spine'), saved = [];
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), side = new THREE.Vector3(), fix = new THREE.Quaternion(), pq = new THREE.Quaternion();
  const turn = (o, q) => { saved.push([o, o.quaternion.clone()]); o.parent.getWorldQuaternion(pq); o.quaternion.premultiply(pq).premultiply(q).premultiply(pq.invert()); };
  // mixer o'zgarmagan qiymatni qayta yozmaydi, shuning uchun tuzatish har kadr oldidan qaytarib olinadi
  const restore = () => { while (saved.length) { const [o, q] = saved.pop(); o.quaternion.copy(q); } };
  function posture(run, walk) {
    if (run + walk <= .001) return;
    group.updateWorldMatrix(true, false); side.set(1, 0, 0).transformDirection(group.matrixWorld);
    if (spine) turn(spine, fix.setFromAxisAngle(side, .16 * run + .02 * walk));
    const k = Math.min(1, run + walk * .45);
    for (const [a, b] of limbs) {
      a.getWorldPosition(va); b.getWorldPosition(vb); vb.sub(va).normalize();
      const lat = vb.dot(side), over = Math.abs(lat) - .16;
      if (over <= 0) continue;
      va.copy(vb).addScaledVector(side, -Math.sign(lat) * over * k).normalize();
      turn(a, fix.setFromUnitVectors(vb, va));
    }
  }

  const has = (n) => { while (n && !acts[n]) n = FALLBACK[n]; return n || 'idle'; };

  function play(name) { if (!disposed) current = has(name); }

  function update(dt, speed) {
    if (disposed || !(dt >= 0)) return;
    const moving = current === 'walk' || current === 'run';
    const want = moving && speed !== undefined && Math.abs(speed) < STILL ? 'idle' : current;
    let sum = 0;
    for (const [n, s] of Object.entries(acts)) {
      const to = n === want ? 1 : 0;
      if (to && s.w === 0) { // qaytadan boshlanadi; yurish <-> yugurishda qadam fazasi saqlanadi
        const other = n === 'walk' ? acts.run : n === 'run' ? acts.walk : null;
        if (other?.w > 0) s.a.time = (other.a.time / other.dur) % 1 * s.dur; else if (n !== 'idle') s.a.time = 0;
      }
      s.w = to ? Math.min(1, s.w + dt / FADE) : Math.max(0, s.w - dt / FADE);
      sum += s.w;
      // qadam tezligi yurish tezligiga moslanadi (oyoq sirpanmaydi)
      if (s.speed) s.a.timeScale = speed === undefined || Math.abs(speed) < STILL ? 1 : THREE.MathUtils.clamp(speed / (s.speed * group.scale.y), -2.2, 2.2);
    }
    if (!sum) { acts[want].w = sum = 1; }
    for (const s of Object.values(acts)) s.a.setEffectiveWeight(s.w / sum);
    restore();
    mixer.update(dt);
    posture((acts.run?.w || 0) / sum, (acts.walk?.w || 0) / sum);
  }

  function setLighting(envMap, intensity = 1) {
    for (const o of meshes) {
      const m = o.material, changed = !m.envMap !== !envMap || m.envMap?.mapping !== envMap?.mapping;
      m.envMap = envMap || null; m.envMapIntensity = intensity;
      if (changed) m.needsUpdate = true;
    }
  }

  function dispose() {
    if (disposed) return; disposed = true;
    mixer.stopAllAction(); mixer.uncacheRoot(model); group.removeFromParent();
    handBone.removeFromParent(); // ushlab turilgan buyum chaqiruvchiniki: u yo'q qilinmaydi
    for (const o of meshes) { o.material.dispose(); o.skeleton.dispose(); }
    if (--kit.refs <= 0 && kits.get(role) === kit) { kits.delete(role); freeKit(data); }
  }

  const sit = data.clips.find((c) => c.name === 'sit');
  const speeds = { walk: acts.walk?.speed, run: acts.run?.speed }; // qadamning tabiiy tezligi, m/s
  Object.assign(group.userData, { speeds, role, height: { player: 1.77, receptionist: 1.78, guest: 1.69 }[role], seatHeight: sit?.userData?.seat ?? .46, shadow, head: model.getObjectByName('Head') });
  // renderer berilsa teksturalar oldindan GPU'ga yuklanadi (birinchi ko'rinishda qotmaydi)
  if (renderer) for (const o of meshes) for (const v of Object.values(o.material)) if (v?.isTexture) renderer.initTexture(v);

  return { group, play, update, handBone, setLighting, dispose, get current() { return current; } };
}
