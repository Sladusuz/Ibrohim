// 'mall' rejimi: Tashkent City Mall ichi. Tavsif bo'yicha: 4 qavat, 3 ta baland atrium, shisha gumbaz,
// yuqorida food-court va kinoteatr, bayramda qizil baxmal archa, gumbaz ostida balerinalar, ko'rgazmadagi mashinalar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { World } from './physics.js';
import { createShop } from './shop.js';
import { buildCar } from './car-model.js';
import { buildPeople } from '../exterior/people.js';
import { shadowTexture, shadowMaterial, flatQuad } from '../exterior/shared.js';
import { rng } from '../config.js';

const PI = Math.PI, W = 20, Z = 34, H = 5.2, TOP = 4 * H;
const VOIDS = [[-28, -14], [-7, 7], [14, 28]]; // |x| < 7
const inVoid = (x, z) => Math.abs(x) < 7 && VOIDS.some(([a, b]) => z > a && z < b);
const ESC = { up: -4, down: 4, z0: -12.6, z1: -29.4 }; // eskalator: pastki uchi z0, yuqori uchi z1
const SHOPS = [ // [peshlavha, turi] qavatlar bo'yicha (nomlar o'ylab topilgan)
  [['ORZU MODA', 'KIYIM'], ['QADAM', 'POYABZAL'], ['ZARINA', 'ZARGARLIK'], ['ATIR UYI', 'PARFYUMERIYA'], ['KOFE LAB', 'QAHVAXONA'], ['CHAROS', 'KIYIM'], ['GULBAHOR', 'GULLAR'], ['NAFIS', 'PARFYUMERIYA']],
  [['RAQAM', 'ELEKTRONIKA'], ['SARDOR MEN', 'KIYIM'], ['CHAQQON SPORT', 'SPORT'], ['KITOB OLAMI', 'KITOBLAR'], ['NIGOH', 'OPTIKA'], ['SMART BOZOR', 'ELEKTRONIKA'], ['CHARM', 'POYABZAL'], ['BARBER', 'SARTAROSH']],
  [['BOLAJON', 'BOLALAR OLAMI'], ['KICHKINTOY', 'KIYIM'], ['ATLAS', 'ATELYE'], ['SHIRIN HAYOT', 'SHIRINLIKLAR'], ['FAOL', 'SPORT'], ['UY BEZAK', 'MARKET'], ['SUMKA', 'POYABZAL'], ['DURDONA', 'ZARGARLIK']],
  [['OSH MARKAZI', 'CHOYXONA'], ['BURGER', 'FAST FOOD'], ['SOMSA', 'SOMSAXONA'], ['PITSA', 'FAST FOOD'], ['LAGMONXONA', 'CHOYXONA'], ['MUZQAYMOQ', 'SHIRINLIKLAR'], ['SUSHI', 'FAST FOOD'], ['SHARBAT', 'QAHVAXONA']],
];
const ICONS = { KIYIM: '👗👔🧥👚', POYABZAL: '👠👟👢👜', ZARGARLIK: '💍💎⌚📿', PARFYUMERIYA: '🧴💄🌸✨', QAHVAXONA: '☕🍰🥐🫖', GULLAR: '🌹🌷💐🪴', ELEKTRONIKA: '📱💻🎧📺', SPORT: '⚽🏀🎾🚲', KITOBLAR: '📚📖🖊️🗺️', OPTIKA: '👓🕶️👓🔍', SARTAROSH: '💈✂️🪒🧴', 'BOLALAR OLAMI': '🧸🚂🪀🎨', ATELYE: '🧵👘🎀🧣', SHIRINLIKLAR: '🍬🍫🎂🍨', MARKET: '🏺🕯️🖼️🛋️', CHOYXONA: '🍚🍲🍢🫖', 'FAST FOOD': '🍔🍟🍕🍣', SOMSAXONA: '🥟🫖🥟🍅' };

export default function createMall(game) {
  const P = game.player.position, R = rng(523), shop = createShop(game);
  let built = null, level = 0, ride = null, clock = 0, drawn = -1;
  const world0 = new World(4), worldUp = new World(4);
  for (const w of [world0, worldUp]) for (const [a, b, c, d] of [[-W - 3, -Z - 3, -W + .5, Z + 3], [W - .5, -Z - 3, W + 3, Z + 3], [-W, -Z - 3, W, -Z + .5], [-W, Z - .5, W, Z + 3]]) w.box(a, b, c, d, { h: TOP });
  for (const [a, b] of VOIDS) worldUp.box(-7, a, 7, b, { h: 1, cam: false });
  for (const s of [ESC.up, ESC.down]) world0.box(s - .95, VOIDS[0][0], s + .95, VOIDS[0][1], { h: 2, cam: false });

  function build() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x14213f);
    const pm = new THREE.PMREMGenerator(game.host.renderer), env = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
    scene.environment = env; scene.environmentIntensity = .45;
    scene.add(new THREE.HemisphereLight(0xfff2dd, 0x6b5846, .8));
    const sun = new THREE.DirectionalLight(0xffe2b8, .9); sun.position.set(8, 30, 12); scene.add(sun);
    const own = [env];
    const keep = (x) => { own.push(x); return x; };
    const tex = (w, h, draw, repeat) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t; };
    const std = (o) => keep(new THREE.MeshStandardMaterial(o));
    const glow = (r, g, b) => { const m = keep(new THREE.MeshBasicMaterial()); m.color.setRGB(r, g, b); return m; };
    const bins = new Map();
    const put = (mat, geo, x = 0, y = 0, z = 0) => { geo.translate(x, y, z); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(geo); };
    const box = (mat, w, h, d, x, y, z) => put(mat, new THREE.BoxGeometry(w, h, d), x, y, z);
    const cyl = (mat, r0, r1, h, x, y, z, n = 16) => put(mat, new THREE.CylinderGeometry(r0, r1, h, n), x, y, z);
    const ball = (mat, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(sx, sy, sz); put(mat, g, x, y, z); };

    // ---------- materiallar ----------
    const marble = (base, vein) => tex(512, 512, (x, w, h) => {
      x.fillStyle = base; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { x.strokeStyle = vein; x.lineWidth = .4 + R() * 1.6; x.beginPath(); let px = R() * w, py = R() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (R() - .5) * 140; py += (R() - .3) * 90; x.lineTo(px, py); } x.stroke(); }
      x.strokeStyle = 'rgba(80,66,50,.45)'; x.lineWidth = 2; for (let i = 0; i <= w; i += 128) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    }, [8, 14]);
    const floorMat = std({ map: marble('#d9cdb9', 'rgba(150,120,90,.28)'), roughness: .16, metalness: .05 });
    const cream = std({ color: 0xe9dfcd, roughness: .8 }), white = std({ color: 0xf6f3ec, roughness: .6 }), dark = std({ color: 0x1b1a1e, roughness: .5, metalness: .4 });
    const brass = std({ color: 0xc9a35a, roughness: .28, metalness: .9 }), steel = std({ color: 0xb9bec6, roughness: .3, metalness: .85 });
    const glass = std({ color: 0xbfe0f0, roughness: .05, metalness: .2, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide });
    const warm = glow(1.9, 1.55, 1.1), bulb = glow(2.6, 2.0, 1.1);

    // ---------- pol, qavat plitalari, devorlar ----------
    { const f = new THREE.PlaneGeometry(W * 2, Z * 2).rotateX(-PI / 2); put(floorMat, f); }
    const slabs = [[-W, -7, -Z, Z], [7, W, -Z, Z], [-7, 7, -Z, -28], [-7, 7, -14, -7], [-7, 7, 7, 14], [-7, 7, 28, Z]];
    for (let l = 1; l <= 4; l++) for (const [x0, x1, z0, z1] of slabs) {
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      box(cream, w, .36, d, cx, l * H - .22, cz);
      if (l < 4) { const g = new THREE.PlaneGeometry(w, d).rotateX(-PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w + x0) / (W * 2), (uv.getY(i) * d + z0) / (Z * 2)); put(floorMat, g, cx, l * H, cz); }
    }
    for (let l = 0; l < 4; l++) for (const s of [-1, 1]) for (const x of [9.5, 16.5]) box(warm, .28, .05, Z * 2 - 3, s * x, (l + 1) * H - .43, 0);
    for (const s of [-1, 1]) { box(cream, .4, TOP, Z * 2, s * (W + .2), TOP / 2, 0); box(cream, W * 2, TOP, .4, 0, TOP / 2, s * (Z + .2)); }
    for (let l = 0; l < 4; l++) for (const s of [-1, 1]) for (const z of [-24, -10.5, 0, 10.5, 24]) { cyl(white, .34, .34, H - .4, s * 8.2, l * H + (H - .4) / 2, z); cyl(brass, .4, .4, .18, s * 8.2, l * H + .09, z); }

    // ---------- panjaralar va bayram chiroqlari ----------
    const lights = [];
    const rail = (x0, z0, x1, z1, y) => {
      const len = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      box(glass, along ? len : .04, .95, along ? .04 : len, cx, y + .55, cz); box(brass, along ? len : .09, .08, along ? .09 : len, cx, y + 1.08, cz);
      for (let d = 0; d <= len; d += .55) { const k = d / len; lights.push([x0 + (x1 - x0) * k, y - .28 - Math.abs(Math.sin(d * 2.1)) * .22, z0 + (z1 - z0) * k]); }
    };
    for (let l = 1; l <= 3; l++) for (const [i, [a, b]] of VOIDS.entries()) {
      const y = l * H; rail(-7, a, -7, b, y); rail(7, a, 7, b, y);
      for (const z of [a, b]) if (i) rail(-7, z, 7, z, y); else for (const [p, q] of [[-7, ESC.up - 1], [ESC.up + 1, ESC.down - 1], [ESC.down + 1, 7]]) rail(p, z, q, z, y);
    }

    // ---------- do'konlar ----------
    const shops = [];
    const front = (name, type, hue) => tex(512, 256, (x, w, h) => {
      x.fillStyle = '#17141a'; x.fillRect(0, 0, w, h);
      const g = x.createLinearGradient(0, 62, 0, h); g.addColorStop(0, '#fff3da'); g.addColorStop(1, `hsl(${hue},38%,62%)`); x.fillStyle = g; x.fillRect(10, 62, w - 20, h - 68);
      const icons = [...new Intl.Segmenter().segment(ICONS[type] || '🛍️')].map((s) => s.segment);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let row = 0; row < 2; row++) { x.fillStyle = 'rgba(70,45,25,.55)'; x.fillRect(22, 138 + row * 66, w - 44, 6); x.font = '42px sans-serif'; for (let i = 0; i < 8; i++) { if (i === 3 || i === 4) continue; x.fillStyle = '#000'; x.fillText(icons[(i + row) % icons.length], 56 + i * 57, 112 + row * 66); } }
      x.fillStyle = 'rgba(40,30,30,.85)'; x.fillRect(w / 2 - 54, 92, 4, h - 98); x.fillRect(w / 2 + 50, 92, 4, h - 98); x.fillRect(w / 2 - 2, 92, 3, h - 98);
      x.fillStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.moveTo(40, h); x.lineTo(150, 62); x.lineTo(200, 62); x.lineTo(90, h); x.fill();
      x.fillStyle = '#fff6e2'; x.font = '700 38px Marcellus, Georgia, serif'; x.fillText(name, w / 2, 33, w - 30);
    });
    SHOPS.forEach((list, l) => list.forEach(([name, type], i) => {
      const side = i < 4 ? -1 : 1, z = -24 + (i % 4) * 16.4, mat = keep(new THREE.MeshBasicMaterial({ map: front(name, type, (l * 90 + i * 47) % 360), color: 0xdddddd }));
      { const s = side, dz = 0;
        const g = new THREE.PlaneGeometry(13.5, H - .9).rotateY(-s * PI / 2); put(mat, g, s * (W - .02), l * H + (H - .9) / 2, z + dz);
        box(brass, .16, H - .5, .22, s * (W - .1), l * H + (H - .5) / 2, z + 7.4);
        shops.push({ l, x: s * (W - 1.6), z, name: type, title: name });
      }
    }));

    // ---------- gumbazlar ----------
    const frame = keep(new THREE.LineBasicMaterial({ color: 0xd8c9a4, transparent: true, opacity: .75 }));
    for (const [a, b] of VOIDS) {
      const g = keep(new THREE.SphereGeometry(1, 20, 7, 0, PI * 2, 0, PI / 2)), dome = new THREE.Mesh(g, glass); dome.scale.set(9.8, 5.5, 9.8); dome.position.set(0, TOP - .1, (a + b) / 2); scene.add(dome);
      const lines = new THREE.LineSegments(keep(new THREE.WireframeGeometry(g)), frame); lines.scale.copy(dome.scale); lines.position.copy(dome.position); scene.add(lines);
    }

    // ---------- eskalatorlar ----------
    const step = keep(new THREE.BoxGeometry(1.25, .2, .42)), run = ESC.z0 - ESC.z1, len = Math.hypot(run, H), tilt = Math.atan2(H, run), COUNT = 40;
    const steps = new THREE.InstancedMesh(step, std({ color: 0x3a3c42, roughness: .45, metalness: .7 }), COUNT * 6); steps.frustumCulled = false; scene.add(steps);
    for (let l = 0; l < 3; l++) for (const s of [ESC.up, ESC.down]) {
      const tilted = (mat, w, h, x, dy) => { const g = new THREE.BoxGeometry(w, h, len); g.rotateX(tilt); put(mat, g, x, l * H + H / 2 + dy, (ESC.z0 + ESC.z1) / 2); };
      tilted(steel, 1.6, .5, s, -.5);
      for (const e of [-.74, .74]) { tilted(glass, .05, .85, s + e, .4); tilted(dark, .11, .09, s + e, .87); }
    }

    // ---------- o'rta atrium: qizil baxmal archa ----------
    const velvet = std({ color: 0x8c0d1c, roughness: .95 }), gold = std({ color: 0xffcf5e, roughness: .2, metalness: .95 }), silver = std({ color: 0xe8ecf4, roughness: .12, metalness: 1 });
    cyl(brass, 3.3, 3.5, .45, 0, .22, 0, 40); cyl(dark, .35, .45, 1.6, 0, 1.2, 0);
    for (let i = 0; i < 9; i++) cyl(velvet, .05, 3.1 - i * .31, 2.1, 0, 2.6 + i * 1.22, 0, 24);
    for (let i = 0; i < 150; i++) { const k = i / 150, a = k * PI * 22, r = 2.95 * (1 - k) + .22, y = 1.8 + k * 11.2; if (i % 3 === 0) lights.push([Math.cos(a) * r, y, Math.sin(a) * r]); else ball(i % 2 ? gold : silver, .13 + .05 * (i % 4 === 1), Math.cos(a) * r, y, Math.sin(a) * r); }
    put(bulb, new THREE.OctahedronGeometry(.6), 0, 13.6, 0);
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, s = .4 + R() * .35, m = [velvet, gold, silver, white][i % 4]; box(m, s, s, s, Math.cos(a) * 2.8, .45 + s / 2, Math.sin(a) * 2.8); box(brass, s * .18, s + .02, s + .02, Math.cos(a) * 2.8, .45 + s / 2, Math.sin(a) * 2.8); }
    world0.circle(0, 0, 3.7, { h: 14 });

    // ---------- janubiy atrium: ko'rgazmadagi mashinalar va ulkan mushuk ----------
    const cars = [], traffic = game.host.city.parts.cars, shade = keep(shadowMaterial(shadowTexture(), .6));
    for (const [x, z, ry, color] of [[-3.4, 18.5, .7, [.34, .008, .012]], [3.4, 24, -2.4, [.006, .007, .01]]]) {
      cyl(white, 3, 3.1, .22, x, .11, z, 40); cyl(warm, 3.12, 3.12, .05, x, .03, z, 40);
      const car = buildCar(traffic, 'sport-hi', color);
      if (car) { car.group.position.set(x, .22, z); car.group.rotation.y = ry; scene.add(car.group); cars.push(car); }
      world0.circle(x, z, 3.1, { h: 1.5 });
    }
    const fur = std({ color: 0xf0b060, roughness: 1 }), red = std({ color: 0xc4121c, roughness: .8 }), black = std({ color: 0x14120f, roughness: .2 });
    { const x = -3.4, z = 18.5, y = 1.55; // mushuk mashina tomida
      ball(fur, .62, x, y + .5, z, 1, 1.1, 1); ball(fur, .46, x, y + 1.36, z); ball(white, .3, x, y + .55, z + .42);
      for (const s of [-1, 1]) { const ear = new THREE.ConeGeometry(.16, .3, 10); ear.rotateZ(-s * .3); put(fur, ear, x + s * .28, y + 1.75, z); ball(black, .065, x + s * .17, y + 1.43, z + .41); ball(fur, .2, x + s * .34, y + .12, z + .36); }
      ball(red, .055, x, y + 1.3, z + .47); cyl(red, .02, .3, .55, x, y + 2.02, z, 14); ball(white, .11, x, y + 2.32, z); cyl(white, .33, .33, .1, x, y + 1.76, z, 16); }
    for (const [x, z] of [[-9.5, 30.5], [-7.6, 17], [7.6, 25]]) { cyl(dark, .35, .28, .5, x, .25, z); for (let i = 0; i < 3; i++) cyl(std({ color: 0x14502c, roughness: .9 }), .03, .8 - i * .18, 1, x, 1 + i * .55, z, 14); for (let i = 0; i < 12; i++) lights.push([x + Math.cos(i * 2.4) * (.65 - i * .045), .75 + i * .17, z + Math.sin(i * 2.4) * (.65 - i * .045)]); world0.circle(x, z, .9, { h: 3 }); }
    for (const s of [-1, 1]) for (const z of [-10, 10]) { box(std({ color: 0x7a5434, roughness: .7 }), 1, .14, 2.6, s * 11, .5, z); box(dark, .8, .46, .14, s * 11, .23, z - 1.1); box(dark, .8, .46, .14, s * 11, .23, z + 1.1); world0.box(s * 11 - .6, z - 1.4, s * 11 + .6, z + 1.4, { h: .6, cam: false }); }

    // ---------- shimoliy devor: katta ekran; 4-qavat: kinoteatr ----------
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const screen = keep(new THREE.CanvasTexture(cv)); screen.colorSpace = THREE.SRGBColorSpace;
    put(keep(new THREE.MeshBasicMaterial({ map: screen })), new THREE.PlaneGeometry(14, 7), 0, H * 1.9, -Z + .06);
    box(dark, 14.4, 7.4, .1, 0, H * 1.9, -Z);
    const cinema = tex(1024, 256, (x, w, h) => { x.fillStyle = '#16071c'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.fillStyle = '#ffd76a'; x.font = '700 78px Georgia, serif'; x.fillText('KINOTEATR · IMAX', w / 2, 88); x.font = '64px sans-serif'; ['🎬', '🍿', '🎞️', '🎟️', '🎥', '🍿', '🎬'].forEach((c, i) => x.fillText(c, 100 + i * 137, 190)); x.strokeStyle = '#ff4fa0'; x.lineWidth = 10; x.strokeRect(8, 8, w - 16, h - 16); });
    put(keep(new THREE.MeshBasicMaterial({ map: cinema })), new THREE.PlaneGeometry(14, 3.6), 0, 3 * H + 2.2, -Z + .07);
    shops.push({ l: 3, x: 0, z: -Z + 2, name: 'KINO', title: 'KINOTEATR' });

    // ---------- food-court: stollar ----------
    const seats = [], wood = std({ color: 0xb98a58, roughness: .5 });
    for (const s of [-1, 1]) for (let z = -22; z <= 22; z += 7.3) {
      const x = s * 12.5, y = 3 * H;
      cyl(wood, .65, .65, .07, x, y + .76, z, 24); cyl(dark, .06, .3, .74, x, y + .38, z, 8);
      for (const dz of [-1, 1]) { box(red, .5, .08, .5, x, y + .46, z + dz); box(red, .5, .55, .07, x, y + .75, z + dz * 1.24); cyl(dark, .04, .2, .44, x, y + .22, z + dz, 8); seats.push({ x, y, z: z + dz * .95, ry: dz > 0 ? PI : 0 }); }
      worldUp.circle(x, z, .8, { h: .8, cam: false });
    }

    // ---------- yig'ish ----------
    for (const [mat, list] of bins) { const g = keep(mergeGeometries(list)); for (const q of list) q.dispose(); scene.add(new THREE.Mesh(g, mat)); }
    const lamp = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(.055, 6, 5)), bulb, lights.length), M = new THREE.Matrix4();
    lights.forEach((p, i) => lamp.setMatrixAt(i, M.makeTranslation(...p))); lamp.frustumCulled = false; scene.add(lamp);
    const quad = keep(flatQuad()); for (const [x, z, s] of [[0, 0, 9], [-3.4, 18.5, 7], [3.4, 24, 7]]) { const m = new THREE.Mesh(quad, shade); m.position.set(x, .012, z); m.scale.set(s, 1, s); scene.add(m); }

    // ---------- balerinalar (o'rta gumbaz ostida aylanadi) ----------
    const dancers = new THREE.Group(); scene.add(dancers);
    const skin = std({ color: 0xf1c3a5, roughness: .7 }), tutu = std({ color: 0xffe9f2, roughness: .9, side: THREE.DoubleSide });
    const part = (g, m, x, y, z, to) => { const o = new THREE.Mesh(keep(g), m); o.position.set(x, y, z); to.add(o); return o; };
    for (let i = 0; i < 7; i++) {
      const d = new THREE.Group(), a = i / 7 * PI * 2; d.position.set(Math.cos(a) * 4.6, 15 + (i % 3) * 1.3, Math.sin(a) * 4.6); dancers.add(d);
      part(new THREE.CylinderGeometry(.1, .14, .55, 10), tutu, 0, .28, 0, d); part(new THREE.SphereGeometry(.13, 12, 8), skin, 0, .7, 0, d);
      part(new THREE.ConeGeometry(.62, .22, 22, 1, true), tutu, 0, .04, 0, d); part(new THREE.TorusGeometry(.33, .035, 6, 20, PI), skin, 0, .48, 0, d);
      part(new THREE.CylinderGeometry(.055, .03, .8, 8), skin, -.08, -.38, 0, d); part(new THREE.CylinderGeometry(.055, .03, .8, 8), skin, .34, -.14, 0, d).rotation.z = 1.15;
      part(new THREE.CylinderGeometry(.008, .008, 4, 4), steel, 0, 2.8, 0, d);
    }

    // ---------- odamlar ----------
    const crowd = buildPeople({ bare: true });
    for (let l = 0; l < 4; l++) for (const s of [-1, 1]) crowd.walkers([[s * 16, -31], [s * 16, 31], [s * 10, 31], [s * 10, -31]], l ? 7 : 9, { closed: true, y: l * H, off: .7 });
    crowd.walkers([[-9, 11], [9, 11], [9, -11], [-9, -11]], 6, { closed: true, off: .6 });
    const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
    for (const [x, z, id] of [[-4.6, 3, 'woman-text'], [4.3, 2.6, 'girl'], [3.8, 3.6, 'man-casual'], [-1, 16, 'man-suit'], [1.2, 27, 'woman-stand'], [-6.5, 24, 'man-casual']]) crowd.person(id, { x, z, ry: face(x, z, 0, z - 4) });
    for (const [x, z] of [[-5, 31.5], [5, 31.5], [-7.5, -11]]) crowd.person('doorman', { x, z, ry: 0, tint: .3 });
    seats.forEach((s, i) => { if (i % 3 !== 1) crowd.person(['man-casual', 'girl', 'man-suit', 'woman-sit'][i % 4], { ...s, clip: 'sit' }); });
    scene.add(crowd.group);

    const drawScreen = (t) => {
      const x = cv.getContext('2d'), k = Math.floor(t / 4) % 3, g = x.createLinearGradient(0, 0, 1024, 512);
      g.addColorStop(0, ['#7a0f24', '#0d2c6b', '#0e4b36'][k]); g.addColorStop(1, '#140a20'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${.3 + (i % 5) * .12})`; x.fillRect((i * 173) % 1024, (i * 97 + t * (30 + i % 4 * 14)) % 512, 4, 4); }
      x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '700 76px Georgia, serif'; x.fillText(['TASHKENT CITY MALL', 'Yangi yil muborak! 🎄', 'Chegirmalar −50%'][k], 512, 270, 980);
      x.font = '38px sans-serif'; x.fillText(['4 qavat · 3 atrium · kinoteatr', '2027', "Do'konlar har kuni ochiq"][k], 512, 350); screen.needsUpdate = true;
    };

    return {
      scene, env, shops, crowd, cars, dancers, steps, drawScreen,
      animate(t) {
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(); let n = 0;
        for (let l = 0; l < 3; l++) for (const s of [ESC.up, ESC.down]) for (let i = 0; i < COUNT; i++) {
          let k = (i / COUNT + (t * .045) * (s === ESC.up ? 1 : -1)) % 1; if (k < 0) k += 1;
          steps.setMatrixAt(n++, m.compose(v.set(s, l * H + k * H - .12, ESC.z0 - k * run), q, one));
        }
        steps.instanceMatrix.needsUpdate = true;
      },
      dispose() { for (const c of cars) c.dispose(); for (const x of own) x.dispose(); scene.clear(); },
    };
  }

  const world = () => (level ? worldUp : world0);
  function setLevel(l) { level = l; area.world = world(); }
  function startRide(up) {
    const from = up ? level : level - 1; // pastki qavat
    ride = { t: 0, up, from };
    game.player.anim = 'idle'; game.sound.play('click');
  }
  async function lift() {
    const l = await game.ui.choose('Qaysi qavat?', ['1-qavat: moda', '2-qavat: elektronika va sport', '3-qavat: bolalar', '4-qavat: food-court va kino'].map((label, i) => ({ label, value: i, disabled: i === level })));
    if (l === null || l === undefined) return;
    await game.ui.fade(true); setLevel(l); game.player.place(14, l * H, 30, PI); game.sound.play('ding'); game.ui.fade(false);
  }

  const area = {
    scene: null,
    world: world0,
    ground: () => (ride ? ride.y : level * H),
    step: 'tile',
    speed: { walk: 2, run: 4.8 },
    camera: { dist: 4.2, pivot: 1.6, eye: 1.62, pitch: .1, ceiling: (x, z) => (inVoid(x, z) && level < 3 ? TOP - 1 : level * H + 4.4), box: { minX: -W + .7, maxX: W - .7, minZ: -Z + .7, maxZ: Z - .7 } },
    env: () => built?.env,
    envIntensity: .7,
    view: () => ({ scene: built?.scene, near: .1, inside: 1, room: { exposure: .9 } }),
    fov: (aspect) => (aspect > 1 ? 62 : 74),
    get level() { return level; },
    get shops() { return built?.shops; },
    async enter() {
      built ||= build(); this.scene = built.scene; ride = null; setLevel(0);
      game.player.place(0, 0, Z - 2.5, PI);
      game.host.toast('Tashkent City Mall');
    },
    exit() { ride = null; game.player.anim = null; },
    dispose() { built?.dispose(); built = null; this.scene = null; shop.dispose(); },
    update(dt, t) {
      if (!built) return;
      clock += dt; built.animate(clock); built.dancers.rotation.y = clock * .16;
      built.dancers.children.forEach((d, i) => { d.rotation.y = clock * (1 + i * .1); });
      if (Math.floor(clock * 4) !== drawn) { drawn = Math.floor(clock * 4); built.drawScreen(clock); }
      built.crowd.update(dt, game.host.camera);
      if (!ride) return;
      ride.t += dt / 6;
      const k = Math.min(1, ride.t), up = ride.up, a = up ? k : 1 - k;
      ride.y = ride.from * H + a * H;
      P.set(up ? ESC.up : ESC.down, ride.y, ESC.z0 + (ESC.z1 - ESC.z0) * a);
      game.player.yaw = up ? PI : 0; game.player.speed = 0; game.player.velocity.set(0, 0, 0);
      if (k >= 1) { const l = up ? ride.from + 1 : ride.from; ride = null; game.player.anim = null; setLevel(l); P.set(up ? ESC.up : ESC.down, l * H, up ? ESC.z1 - 1 : ESC.z0 + 1); }
    },
    actions() {
      if (ride || !built) return [];
      const near = built.shops.filter((s) => s.l === level).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
      return [
        ...(near ? [{ id: 'shop', label: `${near.title}: xarid`, x: near.x, z: near.z, radius: 4, run: () => shop.open(near.name) }] : []),
        ...(level < 3 ? [{ id: 'esc-up', label: `Eskalator: ${level + 2}-qavatga`, x: ESC.up, z: ESC.z0 + .7, radius: 2.2, run: () => startRide(true) }] : []),
        ...(level > 0 ? [{ id: 'esc-down', label: `Eskalator: ${level}-qavatga`, x: ESC.down, z: ESC.z1 - .7, radius: 2.2, run: () => startRide(false) }] : []),
        { id: 'mall-lift', label: 'Lift: qavat tanlash', x: 14, z: 31.5, radius: 3, run: lift },
        ...(level === 0 ? [{ id: 'mall-exit', label: "Ko'chaga chiqish", x: 0, z: Z - 1.5, radius: 3.2, run: () => game.go('street') }] : []),
      ];
    },
  };
  return area;
}
