// Kirish oldidagi hayot: avtomatik suriladigan yon eshiklar, eshik og'asi bilan suhbat, sayr qilayotgan mehmonlar.
// Tashqi sahnaga qo'shganlarining hammasi dispose() da qaytariladi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ENTRANCE } from './world.js';
import { uniforms } from '../exterior/shared.js';
import { Track } from '../exterior/layout.js';

const DOORS = [-ENTRANCE.sideX, ENTRANCE.sideX], Y0 = ENTRANCE.platformY;

/** fasaddagi qo'zg'almas yon eshik romlari (birlashtirilgan jez mesh ichida) olib tashlanadi; qaytadi: tiklash funksiyasi */
function cutStaticDoors(scene) {
  const inside = (p, i) => { const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); return x > 4.24 && x < 6.56 && y > .27 && y < 3.37 && z > 43.495 && z < 43.76; };
  const region = new THREE.Box3(new THREE.Vector3(-6.6, .27, 43.49), new THREE.Vector3(6.6, 3.37, 43.76)), undo = [];
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    const g = o.geometry, p = g.attributes.position; if (!p) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingBox.intersectsBox(region)) return;
    const idx = g.index ? g.index.array : null, n = idx ? idx.length : p.count, keep = [];
    for (let t = 0; t < n; t += 3) { const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2; if (!(inside(p, a) && inside(p, b) && inside(p, c))) keep.push(a, b, c); }
    if (keep.length === n || n - keep.length > 1500) return; // juda ko'p bo'lsa - bu boshqa narsa, tegilmaydi
    const old = g.index; g.setIndex(keep); undo.push(() => { g.setIndex(old); });
  });
  return () => undo.forEach((f) => f());
}

function buildDoors() {
  const group = new THREE.Group(), env = uniforms.uEnv.value;
  const brass = new THREE.MeshStandardMaterial({ color: 0xc79a54, roughness: .28, metalness: .95, emissive: 0x241603, envMap: env, envMapIntensity: 1.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x25364a, roughness: .04, metalness: .3, envMap: env, envMapIntensity: 1.6, transparent: true, opacity: .2, depthWrite: false });
  const b = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const leaf = (s) => mergeGeometries([b(.06, 3, .06, -.51, 1.5, 0), b(.06, 3, .06, .51, 1.5, 0), b(1.08, .08, .06, 0, 2.98, 0), b(1.08, .18, .06, 0, .09, 0), b(.035, .9, .035, -s * .4, 1.2, .07), b(.03, .03, .07, -s * .4, .8, .04), b(.03, .03, .07, -s * .4, 1.6, .04)], false);
  const geos = [leaf(-1), leaf(1), new THREE.PlaneGeometry(.98, 2.86).translate(0, 1.55, 0)];
  const header = mergeGeometries(DOORS.map((c) => b(2.3, .14, .16, c, Y0 + 3.08, 43.56)), false);
  group.add(new THREE.Mesh(header, brass)); geos.push(header);
  const doors = DOORS.map((c) => {
    const leaves = [-1, 1].map((s) => {
      const g = new THREE.Group(); g.position.set(c + s * .545, Y0, 43.565);
      const pane = new THREE.Mesh(geos[2], glass); pane.renderOrder = 3;
      g.add(new THREE.Mesh(geos[s < 0 ? 0 : 1], brass), pane); group.add(g);
      return { g, x: c + s * .545, s };
    });
    return { x: c, leaves, open: 0 };
  });
  const set = (d) => { const k = d.open * d.open * (3 - 2 * d.open); for (const l of d.leaves) l.g.position.x = l.x + l.s * k * .98; };
  return { group, doors, set, dispose() { group.removeFromParent(); for (const g of geos) g.dispose(); brass.dispose(); glass.dispose(); } };
}

const DOORMAN_TALK = {
  car: "Kumushrang sedan, qora jip va sport mashina soyabon ostida turibdi. Yoniga borib «o'tirish» tugmasini bosing - kalit ichida. Ehtiyot bo'lib haydang!",
  desk: "Aylanma eshikdan kiring yoki yon eshiklardan - ular o'zi ochiladi. Qabulxona to'g'ridan-to'g'ri oldingizda.",
  city: "Old tomonda favvora va hovuz bor, yo'lning narigi tomonida xiyobon. Kechqurun juda chiroyli - bemalol sayr qiling.",
};
const HELLO = ['Assalomu alaykum!', 'Xayrli kech!', 'Bugun havo ajoyib, a?', 'Mehmonxonamiz juda shinam ekan!', "Sizga ham yaxshi dam olish tilayman!"];

export function createStreetLife(game) {
  const people = game.host.city.parts.people;
  let doors = null, restore = null, guests = [], doormen = [], crouched = null, hi = 0, greeted = false;

  function ensure() {
    if (doors) return;
    restore = cutStaticDoors(game.host.ext);
    doors = buildDoors(); game.host.ext.add(doors.group);
    if (!people) return;
    // 'woman-text' modeli tik turgan joyda cho'kkalagandek ko'rinadi: o'yin davomida boshqa modelga almashtiriladi
    crouched = people.list.find((p) => p.id === 'woman-text' && !p.tr && p.z > 47 && p.z < 52) || null;
    if (crouched) { crouched.obj?.removeFromParent(); crouched.obj = null; crouched.id = 'woman-stand'; }
    doormen = people.list.filter((p) => p.id === 'doorman' && p.z > 44 && p.z < 47).map((p) => ({ p, ry: p.ry }));
    // kirish oldida u yoqdan bu yoqqa yurib turgan mehmonlar
    guests = [['girl', [[3.9, 46.15], [11, 46.15]], Y0, .8, 1.5], ['man-suit', [[-11, 46.2], [-3.9, 46.2]], Y0, .86, 4], ['man-casual', [[3.4, 48.8], [3.4, 55]], 0, .78, 2]]
      .map(([id, pts, y, pace, u]) => ({ id, x: pts[0][0], y, z: pts[0][1], ry: 0, clip: 'walk', s: 1, tint: 1, phase: u, sh: 1, tr: new Track(pts), dir: 1, u, off: 0, pace, obj: null }));
    people.list.push(...guests);
  }

  function talk(p) {
    const P = game.player.position; game.player.face(p.x, p.z); game.player.anim = 'talk';
    const done = () => { game.player.anim = null; };
    game.ui.dialogue({
      name: "Eshik og'asi",
      text: game.state.checkedIn ? "Xush kelibsiz! Xonangiz yoqdimi? Nima bilan yordam beray?" : 'Assalomu alaykum, mehmonxonamizga xush kelibsiz! Nima bilan yordam beray?',
      choices: [{ label: 'Mashinalar qayerda?', value: 'car' }, { label: 'Qabulxonaga qanday boraman?', value: 'desk' }, { label: "Atrofda nima bor?", value: 'city' }, { label: 'Rahmat, hammasi yaxshi', value: 'bye' }],
    }).then((v) => (v && DOORMAN_TALK[v] ? game.ui.dialogue({ name: "Eshik og'asi", text: DOORMAN_TALK[v] }) : v === 'bye' ? game.ui.dialogue({ name: "Eshik og'asi", text: 'Marhamat! Yaxshi dam oling.' }) : null)).then(done, done);
  }

  return {
    enter: ensure,
    /** side door ochiqmi (piyoda ichkariga kira oladi) */
    isOpen: (x) => !doors || doors.doors.some((d) => Math.abs(d.x - x) < 1.2 && d.open > .7),
    update(dt) {
      if (!doors) return;
      const P = game.player.position;
      for (const d of doors.doors) {
        const near = (x, z) => Math.abs(x - d.x) < 1.8 && z > 43 && z < 46.4;
        const want = near(P.x, P.z) ? 1 : 0;
        if (want && d.open === 0) game.sound.play('click');
        const k = d.open; d.open = THREE.MathUtils.clamp(d.open + (want ? dt * 1.8 : -dt * 1.2), 0, 1);
        if (k !== d.open) doors.set(d);
      }
      for (const m of doormen) {
        const dx = P.x - m.p.x, dz = P.z - m.p.z, dist = Math.hypot(dx, dz);
        const to = dist < 4.5 && dz > -1.5 ? Math.atan2(dx, dz) : m.ry;
        let d = to - m.p.ry; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; m.p.ry += d * Math.min(1, dt * 3);
        if (!greeted && dist < 3 && !game.busy) { greeted = true; game.host.toast("Eshik og'asi: «Xush kelibsiz!»"); }
      }
    },
    actions() {
      const P = game.player.position, out = [];
      for (const { p } of doormen) out.push({ id: 'doorman', label: "Eshik og'asi bilan gaplashish", x: p.x, z: p.z, radius: 1.5, run: () => talk(p) });
      for (const p of [...guests]) if (Math.hypot(p.x - P.x, p.z - P.z) < 1.7) out.push({ id: 'hello', label: 'Salomlashish', x: p.x, z: p.z, radius: 1.7, run: () => { game.sound.play('talk'); game.host.toast(`Mehmon: «${HELLO[hi++ % HELLO.length]}»`); } });
      return out;
    },
    /** boshqa rejimga o'tganda eshiklar yopiladi */
    close() { if (doors) for (const d of doors.doors) { d.open = 0; doors.set(d); } },
    dispose() {
      if (!doors) return;
      doors.dispose(); doors = null; restore(); restore = null;
      for (const m of doormen) m.p.ry = m.ry;
      if (crouched) { crouched.obj?.removeFromParent(); crouched.obj = null; crouched.id = 'woman-text'; crouched = null; }
      for (const g of guests) { g.hidden = true; g.obj?.removeFromParent(); const i = people.list.indexOf(g); if (i >= 0) people.list.splice(i, 1); }
      guests = []; doormen = []; greeted = false;
    },
  };
}
