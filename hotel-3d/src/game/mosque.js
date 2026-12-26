// 'mosque' rejimi: Orifjonboy masjidi ichi. Tahorat olish va jamoat bilan namoz o'qish (hanafiy tartib).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './mosque.css';
import { World } from './physics.js';
import { createPoser } from './namaz-pose.js';

const PI = Math.PI, W = 8, Z = 11, H = 5.4;
const SPOT = [0, -3], WUDU = [6.1, 7.4];
const TAHORAT = [
  ['wash', 'Niyat', "Tahorat olishni niyat qilib, «Bismillah» aytiladi"], ['wash', "Qo'llar", 'Bilakkacha 3 marta yuviladi'], ['face', "Og'iz va burun", "Og'iz 3 marta chayiladi, burunga 3 marta suv olinadi"],
  ['face', 'Yuz', '3 marta yuviladi'], ['arm', "Qo'llar", "Avval o'ng, keyin chap qo'l tirsakkacha 3 marta"], ['masah', "Mas'h", "Bosh, quloq va bo'yinga mas'h tortiladi"], ['feet', 'Oyoqlar', "To'piqlar bilan 3 martadan yuviladi"],
];
/** n rakatli farz namozi bosqichlari: [holat, sarlavha, matn, soniya] */
function namaz(n) {
  const s = [['stand', 'Niyat', `${n} rakat farz namoziga, qiblaga yuzlanib niyat qilinadi`, 3], ['takbir', 'Takbiri tahrima', 'Allohu akbar', 2.5]];
  for (let r = 1; r <= n; r++) {
    s.push(['qiyam', `${r}-rakat · Qiyom`, r === 1 ? 'Sano, Fotiha surasi va zam sura' : r === 2 ? 'Fotiha surasi va zam sura' : 'Fotiha surasi', 6],
      ['ruku', 'Ruku', 'Subhana robbiyal aziym (3 marta)', 4], ['stand', 'Qavma', "Sami'allohu liman hamidah · Robbana lakal hamd", 2.5],
      ['sujud', 'Sajda', "Subhana robbiyal a'la (3 marta)", 4], ['sit', 'Jalsa', 'Allohu akbar', 2.2], ['sujud', 'Ikkinchi sajda', "Subhana robbiyal a'la (3 marta)", 4]);
    if (r === n) s.push(['sit', "Oxirgi qa'da", 'Attahiyyot, Salovot va duo', 7]);
    else if (r === 2) s.push(['sit', "Qa'da", 'Attahiyyot', 5]);
  }
  s.push(['salamR', 'Salom', 'Assalomu alaykum va rohmatulloh', 2.5], ['salamL', 'Salom', 'Assalomu alaykum va rohmatulloh', 2.5], ['dua', 'Duo', "Namoz tugadi. Qabul bo'lsin!", 5]);
  return s;
}

export default function createMosque(game) {
  const world = new World(4), P = game.player.position, camera = game.host.camera;
  for (const [a, b, c, d] of [[-W - 2, -Z - 2, -W + .25, Z + 2], [W - .25, -Z - 2, W + 2, Z + 2], [-W, -Z - 2, W, -Z + .3], [-W, Z - .25, W, Z + 2]]) world.box(a, b, c, d, { h: H });
  let built = null, npcs = [], poser = null, cap = null, seq = null, step = 0, left = 0, clean = false;
  let box = null;
  const look = new THREE.Vector3(), eye = new THREE.Vector3();

  function build() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0d1b1a);
    const pm = new THREE.PMREMGenerator(game.host.renderer), env = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
    scene.environment = env; scene.environmentIntensity = .35;
    scene.add(new THREE.HemisphereLight(0xfff0d6, 0x4a3a30, .9));
    const sun = new THREE.DirectionalLight(0xffdfae, .8); sun.position.set(4, 9, 3); scene.add(sun);
    const own = [env], keep = (x) => { own.push(x); return x; };
    const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
    const std = (o) => keep(new THREE.MeshStandardMaterial(o)), flat = (o) => keep(new THREE.MeshBasicMaterial(o));
    const bins = new Map();
    const put = (m, g, x = 0, y = 0, z = 0) => { g.translate(x, y, z); if (!bins.has(m)) bins.set(m, []); bins.get(m).push(g); };
    const bx = (m, w, h, d, x, y, z) => put(m, new THREE.BoxGeometry(w, h, d), x, y, z);
    const cyl = (m, r0, r1, h, x, y, z, n = 20) => put(m, new THREE.CylinderGeometry(r0, r1, h, n), x, y, z);
    const plane = (m, w, h, x, y, z, ry = 0) => { const g = new THREE.PlaneGeometry(w, h); g.rotateY(ry); put(m, g, x, y, z); };

    // gilam: har 1,25 m da bitta saf, mehrobchali joynamozlar
    const carpet = tex(256, 320, (x, w, h) => {
      x.fillStyle = '#0f5f52'; x.fillRect(0, 0, w, h); x.fillStyle = '#0b4a40'; for (let i = 0; i < 900; i++) x.fillRect((i * 97) % w, (i * 57) % h, 2, 2);
      x.strokeStyle = '#d9bd78'; x.lineWidth = 7; x.beginPath(); x.moveTo(26, h - 22); x.lineTo(26, 110); x.quadraticCurveTo(40, 52, w / 2, 26); x.quadraticCurveTo(w - 40, 52, w - 26, 110); x.lineTo(w - 26, h - 22); x.stroke();
      x.lineWidth = 3; x.strokeRect(6, 6, w - 12, h - 12); x.fillStyle = '#d9bd78'; x.fillRect(0, h - 10, w, 4);
    }, [W * 2 / 1.0, Z * 2 / 1.25]);
    put(std({ map: carpet, roughness: 1 }), new THREE.PlaneGeometry(W * 2, Z * 2).rotateX(-PI / 2));
    const plaster = std({ color: 0xf0e6cf, roughness: .9, side: THREE.DoubleSide }), wood = std({ color: 0x6b4226, roughness: .55 }), gold = std({ color: 0xd6ab4e, roughness: .3, metalness: .9 }), stone = std({ color: 0xd9d2c3, roughness: .35 });
    const tile = tex(256, 256, (x, w, h) => {
      x.fillStyle = '#0d5e78'; x.fillRect(0, 0, w, h);
      for (let y = 0; y <= h; y += 64) for (let px = 0; px <= w; px += 64) { x.save(); x.translate(px, y); x.fillStyle = '#19a6a0'; x.fillRect(-20, -20, 40, 40); x.rotate(PI / 4); x.fillStyle = '#19a6a0'; x.fillRect(-20, -20, 40, 40); x.fillStyle = '#f3e7c4'; x.fillRect(-9, -9, 18, 18); x.restore(); }
    }, [10, 1.4]);
    const tiles = std({ map: tile, roughness: .25, metalness: .2 });
    for (const [w, x, z, ry] of [[Z * 2, -W, 0, PI / 2], [Z * 2, W, 0, -PI / 2], [W * 2, 0, -Z, 0], [W * 2, 0, Z, PI]]) {
      plane(plaster, w, H, x, H / 2, z, ry); const d = .02;
      plane(tiles, w, 1.5, x + Math.sin(ry) * d, .75, z + Math.cos(ry) * d, ry); plane(gold, w, .1, x + Math.sin(ry) * d * 2, 1.55, z + Math.cos(ry) * d * 2, ry); plane(tiles, w, .5, x + Math.sin(ry) * d, H - .35, z + Math.cos(ry) * d, ry);
    }
    // ravoqli derazalar
    const win = tex(256, 512, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2b4a86'); g.addColorStop(1, '#f3b36b');
      x.beginPath(); x.moveTo(20, h); x.lineTo(20, 190); x.quadraticCurveTo(30, 70, w / 2, 16); x.quadraticCurveTo(w - 30, 70, w - 20, 190); x.lineTo(w - 20, h); x.closePath(); x.fillStyle = g; x.fill(); x.save(); x.clip();
      x.strokeStyle = '#5a3a22'; x.lineWidth = 7; for (let i = -h; i < h; i += 58) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i + w * 1.4); x.moveTo(w, i); x.lineTo(0, i + w * 1.4); x.stroke(); } x.restore();
      x.strokeStyle = '#d6ab4e'; x.lineWidth = 14; x.stroke();
    });
    const glass = flat({ map: win, transparent: true });
    for (const s of [-1, 1]) for (const z of [-7, -2.5, 2, 6.5]) plane(glass, 1.6, 3, s * (W - .04), 3.2, z, -s * PI / 2);
    // shift va gumbaz (teshik o'rtada)
    const R = 4.4, hole = new THREE.Shape(); hole.moveTo(-W, -Z); hole.lineTo(W, -Z); hole.lineTo(W, Z); hole.lineTo(-W, Z); const ring = new THREE.Path(); ring.absarc(0, 0, R, 0, PI * 2, true); hole.holes.push(ring);
    put(plaster, new THREE.ShapeGeometry(hole, 48).rotateX(PI / 2), 0, H, 0);
    const paint = tex(1024, 512, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b3a5c'); g.addColorStop(1, '#f0e6cf'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#d6ab4e'; x.lineWidth = 3; for (let i = 0; i < 32; i++) { const px = i * w / 32; x.beginPath(); x.moveTo(px, h); x.quadraticCurveTo(px + 46, h * .55, px + 16, 40); x.moveTo(px + 32, h); x.quadraticCurveTo(px - 14, h * .55, px + 16, 40); x.stroke(); }
      for (let i = 0; i < 16; i++) { x.fillStyle = '#ffd99a'; x.beginPath(); x.ellipse(i * w / 16 + 32, h - 46, 14, 30, 0, 0, PI * 2); x.fill(); } x.fillStyle = '#d6ab4e'; x.fillRect(0, h - 12, w, 12);
    });
    put(flat({ map: paint, side: THREE.BackSide }), new THREE.SphereGeometry(R, 48, 16, 0, PI * 2, 0, PI / 2), 0, H, 0);
    // qandil
    const lamp = flat({ color: new THREE.Color(2.4, 1.9, 1.1) });
    for (const [r, y, n] of [[2.1, 4.5, 28], [1.2, 5.1, 16]]) { put(gold, new THREE.TorusGeometry(r, .05, 8, 56).rotateX(PI / 2), 0, y, 0); for (let i = 0; i < n; i++) { const a = i / n * PI * 2; put(lamp, new THREE.SphereGeometry(.07, 8, 6), Math.cos(a) * r, y + .1, Math.sin(a) * r); } for (let i = 0; i < 4; i++) cyl(gold, .012, .012, H + R - y, Math.cos(i * PI / 2) * r, y + (H + R - y) / 2, Math.sin(i * PI / 2) * r, 5); }
    // o'ymakor yog'och ustunlar
    for (const s of [-1, 1]) for (const z of [-5.5, 0, 5.5]) {
      const x = s * 5.2; cyl(stone, .34, .42, .4, x, .2, z); cyl(wood, .18, .28, H - 1.1, x, .4 + (H - 1.1) / 2, z, 14);
      for (const y of [.75, 1.25, H - 1.3]) cyl(gold, .3, .3, .07, x, y, z, 14); cyl(wood, .5, .2, .45, x, H - .48, z, 8); bx(wood, 1.3, .24, 1.3, x, H - .13, z); world.circle(x, z, .45, { h: H });
    }
    // mehrob (qibla devori)
    const arch = (w, h, color, z) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h * .62); s.quadraticCurveTo(-w * .46, h * .86, 0, h); s.quadraticCurveTo(w * .46, h * .86, w / 2, h * .62); s.lineTo(w / 2, 0); put(color, new THREE.ShapeGeometry(s, 16), 0, 0, z); };
    bx(tiles, 4.2, 4.5, .16, 0, 2.25, -Z + .08); arch(2.9, 4, gold, -Z + .18); arch(2.6, 3.8, std({ color: 0x0b3f38, roughness: .5 }), -Z + .19); arch(1.6, 2.8, flat({ color: 0xc79a55 }), -Z + .2);
    // minbar
    for (let i = 0; i < 5; i++) bx(wood, 1.1, .26 * (i + 1), .36, 3.6, .13 * (i + 1), -Z + 2.3 - i * .36);
    for (const s of [-1, 1]) bx(gold, .06, .06, 2.1, 3.6 + s * .56, 1.55, -Z + 1.55); world.box(3, -Z, 4.2, -Z + 2.5, { h: 2 });
    // kitob javonlari
    for (const z of [-9, 9]) { bx(wood, .4, 1.3, 1.8, -W + .22, .65, z); for (let i = 0; i < 16; i++) bx(std({ color: [0x14503c, 0x6e1f28, 0x1d3461][i % 3], roughness: .6 }), .26, .28 + (i % 3) * .03, .085, -W + .36, i < 8 ? .62 : 1.45, z - .72 + (i % 8) * .205); world.box(-W, z - 1, -W + .5, z + 1, { h: 1.5 }); }
    // poyabzal javoni va eshik
    for (let i = 0; i < 3; i++) { bx(wood, 2.4, .06, .4, -4.4, .25 + i * .38, Z - .25); for (let j = 0; j < 6; j++) bx(std({ color: j % 2 ? 0x1b1411 : 0x4a2c1a, roughness: .4 }), .26, .1, .3, -5.4 + j * .4, .33 + i * .38, Z - .26); }
    world.box(-5.7, Z - .6, -3.1, Z, { h: 1.3 });
    bx(wood, 2.2, 3, .14, 0, 1.5, Z - .08); bx(gold, .08, 2.9, .16, 0, 1.45, Z - .09);
    // tahoratxona: tosh hovuzcha, jo'mraklar, kursilar
    const water = std({ color: 0x7fd4e8, roughness: .05, metalness: .3, transparent: true, opacity: .75 });
    bx(stone, .9, .5, 3.6, W - .7, .25, WUDU[1]); bx(water, .7, .04, 3.4, W - .7, .5, WUDU[1]);
    for (const dz of [-1.2, 0, 1.2]) { bx(gold, .34, .05, .05, W - .25, 1, WUDU[1] + dz); cyl(gold, .025, .025, .18, W - .42, .93, WUDU[1] + dz, 8); cyl(water, .012, .012, .4, W - .42, .66, WUDU[1] + dz, 6); cyl(stone, .2, .24, .34, W - 1.5, .17, WUDU[1] + dz); }
    world.box(W - 1.25, WUDU[1] - 1.9, W, WUDU[1] + 1.9, { h: .6, cam: false });
    for (const [m, l] of bins) { const g = keep(mergeGeometries(l.map((x) => (x.index ? x.toNonIndexed() : x)))); for (const q of l) q.dispose(); scene.add(new THREE.Mesh(g, m)); }
    return { scene, env, dispose() { for (const x of own) x.dispose(); scene.clear(); } };
  }

  /** do'ppi: bosh suyagiga biriktiriladi */
  function doppi(character) {
    const head = character.group.getObjectByName('Head'); if (!head) return null;
    const g = new THREE.Group(), black = new THREE.MeshStandardMaterial({ color: 0x0e0d10, roughness: .8 }), white = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: .7 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(.084, .098, .07, 20), black), band = new THREE.Mesh(new THREE.TorusGeometry(.096, .007, 6, 32).rotateX(Math.PI / 2), white);
    band.position.y = -.022; g.add(top, band);
    character.group.updateMatrixWorld(true);
    head.getWorldPosition(g.position); g.position.y += .168; character.group.parent?.add(g); if (!g.parent) built.scene.add(g); g.updateMatrixWorld(true); head.attach(g);
    return { dispose() { g.removeFromParent(); for (const m of [top, band]) m.geometry.dispose(); black.dispose(); white.dispose(); } };
  }

  const caption = (title, text, foot = '') => { box.hidden = false; box.innerHTML = ''; for (const [tag, t] of [['b', title], ['span', text], ['i', foot]]) { if (!t) continue; const e = document.createElement(tag); e.textContent = t; box.append(e); } };
  const everyone = (pose, time) => { poser?.set(pose, time); if (seq?.jamoat) for (const n of npcs) n.poser.set(pose, time); };
  function show() {
    const s = seq.list[step]; left = s[3]; everyone(s[0], s[0] === 'sujud' ? 1.2 : .9);
    caption(s[1], s[2], `${step + 1}/${seq.list.length}${seq.jamoat ? ' · imomga iqtido' : ''}`);
    if (s[0] !== 'stand' && step) game.sound.play('click');
  }
  function begin(list, jamoat, spot, yaw, side) {
    game.player.place(spot[0], 0, spot[1], yaw); game.player.speed = 0; game.player.anim = null; game.player._name = 'idle'; game.player.character.play('idle');
    area.ownsPlayer = true; game.ui.walking(false); game.ui.stick.hidden = true; game.player.character.group.visible = true;
    seq = { list, jamoat, side }; step = 0; eye.copy(camera.position); show();
  }
  function end(done) {
    if (!seq) return;
    const jamoat = seq.jamoat; seq = null; area.ownsPlayer = false; game.ui.walking(true); game.ui.stick.hidden = false; poser?.stop(); for (const n of npcs) n.poser.set('qiyam'); box.hidden = true;
    if (!done) return;
    if (jamoat) game.host.toast("Namoz qabul bo'lsin!");
    else { clean = true; game.host.toast("Tahorat tayyor. Endi namoz o'qishingiz mumkin"); }
  }
  async function pray() {
    if (!clean) { game.host.toast('Avval tahorat oling'); return; }
    const n = await game.ui.choose('Qaysi namoz?', [{ label: 'Bomdod farzi (2 rakat)', value: 2 }, { label: 'Shom farzi (3 rakat)', value: 3 }, { label: 'Peshin, Asr yoki Xufton farzi (4 rakat)', value: 4 }]);
    if (n) begin(namaz(n), true, SPOT, PI, 1);
  }

  const area = {
    scene: null,
    world,
    quiet: true, // masjidda raqs, sakrash kabi harakatlar yo'q
    ground: () => 0,
    step: 'carpet',
    speed: { walk: 1.4, run: 2 },
    camera: { dist: 3.6, pivot: 1.55, eye: 1.62, pitch: .2, ceiling: H - .2, box: { minX: -W + .5, maxX: W - .5, minZ: -Z + .5, maxZ: Z - .5 } },
    env: () => built?.env,
    envIntensity: .55,
    ownsPlayer: false,
    view: () => ({ scene: built?.scene, near: .1, inside: 1, room: { exposure: .95 } }),
    fov: (aspect) => (aspect > 1 ? 60 : 72),
    get praying() { return seq ? seq.list[step][0] : null; },
    /** sinov: holatni alohida ko'rsatadi */
    pose(name) { poser?.set(name, .01); },
    async enter() {
      built ||= build(); this.scene = built.scene; seq = null; clean = false; area.ownsPlayer = false;
      box ||= Object.assign(document.createElement('div'), { className: 'namoz' }); box.hidden = true; document.body.append(box);
      game.player.place(0, 0, Z - 2, PI);
      poser = createPoser(game.player.character); built.scene.add(game.player.character.group);
      cap = doppi(game.player.character);
      // imom va ikki namozxon
      for (const [x, z] of [[0, -8.6], [-1.3, -3], [1.3, -3]]) {
        const ch = await game.makeCharacter('receptionist');
        ch.setLighting?.(built.env, .55); built.scene.add(ch.group); ch.group.position.set(x, 0, z); ch.group.rotation.y = PI; ch.play('idle');
        const n = { ch, z, poser: createPoser(ch), cap: doppi(ch) }; n.poser.set('qiyam', .1); npcs.push(n);
      }
      game.host.toast('Orifjonboy masjidi');
    },
    exit() {
      game.ui.stick.hidden = false; seq = null; area.ownsPlayer = false; box?.remove(); cap?.dispose(); cap = null; poser?.dispose(); poser = null;
      for (const n of npcs) { n.cap?.dispose(); n.poser.dispose(); n.ch.dispose(); } npcs = [];
    },
    dispose() { built?.dispose(); built = null; this.scene = null; },
    update(dt) {
      for (const n of npcs) { n.ch.group.position.y = 0; n.ch.update(dt, 0); }
      if (!seq) return;
      game.player.speed = 0;
      // kamera yon-orqadan sokin kuzatadi
      const s = seq.side, k = 1 - Math.exp(-dt * 3);
      look.set(P.x, .75, P.z - .5);
      eye.lerp(look.clone().set(P.x + 2.6 * s, 1.55, P.z + 1.9), k); camera.position.copy(eye); camera.lookAt(look);
      if ((left -= dt) <= 0) { if (++step >= seq.list.length) end(true); else show(); }
    },
    actions() {
      if (seq) return [{ id: 'nz-next', label: 'Keyingi', run: () => { left = 0; } }, { id: 'nz-stop', label: "To'xtatish", run: () => end(false) }];
      return [
        { id: 'wudu', label: 'Tahorat olish', x: WUDU[0], z: WUDU[1], radius: 2.4, run: () => begin(TAHORAT.map(([p, t, m]) => [p, t, m, 3.2]), false, [W - 1.75, WUDU[1]], PI / 2, -1) },
        { id: 'pray', label: "Namoz o'qish", x: SPOT[0], z: SPOT[1], radius: 2.6, run: pray },
        { id: 'mosque-exit', label: "Ko'chaga chiqish", x: 0, z: Z - 1, radius: 2.4, run: () => game.go('street') },
      ];
    },
  };
  return area;
}
