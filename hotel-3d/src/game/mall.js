// 'mall' rejimi: Tashkent City Mall ichi. Haqiqiy suratlar bo'yicha: egri balkonli katta atrium, yog'och reykali va
// o'simlikli qavatlar, oval shisha gumbazlar, yo'l-yo'l marmar va gulsimon naqsh, ko'rgazma mashinalari, archa,
// 3-qavatda food-court (yog'och panjara shift, to'q sariq daraxtlar), 4-qavatda Cinematica va o'yingoh.
// Brendlar tcmall.uz katalogi va suratlardan; do'kon ichi va narxlar o'yin uchun.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { World } from './physics.js';
import { createShop } from './shop.js';
import { buildCar } from './car-model.js';
import { buildPeople } from '../exterior/people.js';
import { shadowTexture, shadowMaterial, flatQuad } from '../exterior/shared.js';
import { rng } from '../config.js';

const PI = Math.PI, W = 24, Z = 38, H = 5.4, TOP = 4 * H, SF = 19; // SF: do'kon peshlavhasi |x|
const VOIDS = [[-26, -7], [-2, 26]]; // orasidagi ko'prik z -7..-2
const ESC = { up: -4.8, down: 4.8, z0: -4.5, z1: -27.5 };
const TREE = [0, 12], MEDAL = [0, -16.5];
/** atrium teshigining yarim kengligi (qavat l, z) - uchlari yumaloq, yon tomonlari to'lqinsimon */
function halfVoid(l, z) {
  for (const [a, b] of VOIDS) {
    if (z <= a || z >= b) continue;
    const e = Math.min(z - a, b - z), r = 5, k = e < r ? Math.sqrt(1 - (1 - e / r) ** 2) : 1;
    return (7.6 + .85 * Math.sin(z * .23 + l * 1.9)) * k;
  }
  return 0;
}
const inVoid = (l, x, z) => Math.abs(x) < halfVoid(l, z);
function outline(l, a, b) {
  const pts = [], n = Math.ceil((b - a) / .5);
  for (let i = 0; i <= n; i++) { // uchlarda zichroq
    const k = (1 - Math.cos(PI * i / n)) / 2, z = a + (b - a) * (i / n * .5 + k * .5);
    pts.push([halfVoid(l, z), z]);
  }
  for (let i = pts.length - 2; i > 0; i--) pts.push([-pts[i][0], pts[i][1]]);
  return pts;
}

// ---------- brendlar: [nom, do'kon turi, fon, yozuv, shrift, ichki rang] ----------
const S = 'Arial, Helvetica, sans-serif', SERIF = 'Georgia, "Times New Roman", serif';
const B = (name, type, bg = '#111114', fg = '#ffffff', font = S, wall = 0xf2efe9) => ({ name, type, bg, fg, font, wall });
const FLOORS = [
  // 1-qavat
  [B('ZARA', 'KIYIM', '#f5f3ef', '#111', SERIF), B('MASSIMO DUTTI', 'KIYIM', '#1b1b1b', '#f1ead9', SERIF, 0xe7dccb), B('BALDININI', 'POYABZAL', '#0e0e0e', '#d9b36a', SERIF, 0x3b2f28),
    B('BOGGI MILANO', 'KIYIM', '#10233f', '#fff', SERIF, 0xd9cdb8), B('MADO', 'QAHVAXONA', '#5a1f1b', '#f7e7c3', SERIF, 0xc9a67a), B('BIG CHEFS', 'CHOYXONA', '#1d1d1b', '#e8c27a', SERIF, 0x8a6a4c),
    B('ALDO', 'POYABZAL', '#111', '#fff'), B('ARMANI EXCHANGE', 'KIYIM', '#fff', '#111'), B('7TECH', 'ELEKTRONIKA', '#0b5bd3', '#fff'), B('CALVIN KLEIN', 'KIYIM', '#fafafa', '#111'), B("DIP'N'DIP", 'SHIRINLIKLAR', '#3d1d12', '#f4d9b0', SERIF, 0x6b3a26), B('ART ATELIER', 'SHIRINLIKLAR', '#f0e3cf', '#4a2c1a', SERIF, 0xe9d6bb)],
  // 2-qavat
  [B('ADIDAS', 'SPORT', '#000', '#fff'), B('NIKE', 'SPORT', '#111', '#fff'), B('BERSHKA', 'KIYIM', '#fff', '#111'), B('H&M', 'KIYIM', '#fff', '#cc0a1e', SERIF),
    B('12 STOREEZ', 'KIYIM', '#e9e4da', '#222', S, 0xd8d0c2), B('DIESEL', 'KIYIM', '#c8102e', '#fff'), B('BYD', 'MARKET', '#4a3426', '#f2e6cf', S, 0x2a2624), B('REEBOK', 'SPORT', '#14213d', '#fff'),
    B('7SABER PARFUME', 'PARFYUMERIYA', '#111', '#e7c678', SERIF, 0x2b2430), B('BLOOM', 'GULLAR', '#f7dfe4', '#7a2540', SERIF, 0xf3e1e4), B('PAUL', 'NONVOYXONA', '#0d0d0d', '#f0e6d0', SERIF, 0x4a3526), B('PIERRE HERMÉ', 'SHIRINLIKLAR', '#f4ede2', '#1c1c1c', SERIF)],
  // 3-qavat: food-court
  [B('BURGER KING', 'FAST FOOD', '#f5ebdc', '#d62300', S), B('KFC', 'FAST FOOD', '#e4002b', '#fff'), B('BELLISSIMO PIZZA', 'FAST FOOD', '#8c1d18', '#ffe8b0', SERIF), B('DODO PIZZA', 'FAST FOOD', '#ff6900', '#fff'),
    B("WENDY'S", 'FAST FOOD', '#e2231a', '#fff', SERIF), B("HARDEE'S", 'FAST FOOD', '#d71920', '#ffd200'), B('PIZZA HUT', 'FAST FOOD', '#c8102e', '#fff', SERIF), B('SUSHI MARKET', 'FAST FOOD', '#111', '#ff5a4f'),
    B('WOK', 'FAST FOOD', '#1a1a1a', '#ffb000'), B('XING FU TANG', 'QAHVAXONA', '#2a1d17', '#f3d9a4', SERIF), B('PINKBERRY', 'SHIRINLIKLAR', '#e11a6f', '#fff'), B('GUNAYDIN', 'CHOYXONA', '#5b1414', '#f5deb3', SERIF)],
  // 4-qavat
  [B('BISTECCA', 'CHOYXONA', '#181410', '#e3c07a', SERIF, 0x4b3628), B('ADL', 'KIYIM', '#111', '#fff'), B('AVVA', 'KIYIM', '#f3f0ea', '#222', SERIF), B('ANTA SPORT', 'SPORT', '#d0021b', '#fff'),
    B('BIBIONA', 'KIYIM', '#efe7dc', '#5b4636', SERIF), B('7SABER SPORT', 'SPORT', '#101820', '#c8ff00'), B('PAPAKHA', 'CHOYXONA', '#2b1a10', '#f0d8a8', SERIF, 0x6a4a30), B('ASKONA', 'MARKET', '#0057a8', '#fff'),
    B('SUPERSTEP', 'POYABZAL', '#111', '#fff'), B('XEP', 'KIYIM', '#c4161c', '#fff'), B('CINEMA SHOP', 'KINO', '#0a0f2e', '#7fd4ff'), B('TOY CITY', 'BOLALAR OLAMI', '#ffcf33', '#1b3a8c')],
];
const MENUS = {
  'BURGER KING': ['Whopper|45 000', 'Cheeseburger|28 000', 'Fri|16 000', 'Kola|12 000'], 'KFC': ['Basket|89 000', 'Twister|32 000', 'Strips|36 000', 'Fri|16 000'],
  'BELLISSIMO PIZZA': ['Pepperoni|85 000', 'Margarita|70 000', 'Assorti|95 000', 'Lagmon|35 000'], 'DODO PIZZA': ['Pepperoni|79 000', 'Dodo|92 000', 'Kofe|18 000', 'Kombo|65 000'],
  "WENDY'S": ['Burger|39 000', 'Nagets|24 000', 'Frosty|18 000', 'Fri|15 000'], "HARDEE'S": ['Angus|55 000', 'Chicken|38 000', 'Onion rings|20 000', 'Kola|12 000'],
  'PIZZA HUT': ['Supreme|96 000', 'Cheese|72 000', 'Pasta|48 000', 'Kola|12 000'], 'SUSHI MARKET': ['Filadelfiya|62 000', 'Kaliforniya|55 000', 'Set|145 000', 'Miso|22 000'],
  'WOK': ['Wok tovuq|48 000', 'Udon|45 000', 'Guruch|38 000', 'Tom yam|52 000'], 'XING FU TANG': ['Bubble tea|32 000', 'Matcha|34 000', 'Mango|30 000', 'Choy|18 000'],
  'PINKBERRY': ['Yogurt S|24 000', 'Yogurt L|36 000', 'Smuzi|30 000', 'Topping|6 000'], 'GUNAYDIN': ['Kofte|58 000', 'Doner|42 000', 'Ayron|10 000', 'Kunefe|36 000'],
};

export default function createMall(game) {
  const P = game.player.position, shop = createShop(game);
  let built = null, level = 0, ride = null, clock = 0, drawn = -1;
  const worlds = [0, 1, 2, 3].map((l) => {
    const w = new World(4);
    for (const [a, b, c, d] of [[-W, -Z - 3, -SF + .15, Z + 3], [SF - .15, -Z - 3, W, Z + 3], [-W, -Z - 3, W, -Z + .5], [-W, Z - .5, W, Z + 3]]) w.box(a, b, c, d, { h: TOP });
    if (l) for (const [a, b] of VOIDS) for (let z = a; z < b; z += .8) { const h = halfVoid(l, z + .4); if (h > .3) w.box(-h - .1, z, h + .1, z + .8, { h: 1.1, cam: false }); }
    for (const s of [-1, 1]) for (const z of [-30, -18, -6, 6, 18, 30]) w.circle(s * 12.6, z, .42, { h: 5 });
    return w;
  });
  for (const x of [ESC.up, ESC.down]) worlds[0].box(x - .95, -26, x + .95, -8, { h: 2, cam: false });

  function build() {
    const R = rng(523);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x223a63);
    const pm = new THREE.PMREMGenerator(game.host.renderer), env = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
    scene.environment = env; scene.environmentIntensity = .55;
    scene.add(new THREE.HemisphereLight(0xfff6ea, 0x7a7068, .75));
    const sun = new THREE.DirectionalLight(0xfff0d8, .5); sun.position.set(8, 30, 12); scene.add(sun);
    const own = [env], keep = (x) => { own.push(x); return x; };
    const tex = (w, h, draw, repeat) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
      return t;
    };
    const std = (o) => keep(new THREE.MeshStandardMaterial(o));
    const basic = (o) => keep(new THREE.MeshBasicMaterial(o));
    const glow = (r, g, b) => { const m = basic(); m.color.setRGB(r, g, b); return m; };
    const colors = new Map(); const col = (hex, rough = .6, metal = 0) => { const k = `${hex}|${rough}|${metal}`; if (!colors.has(k)) colors.set(k, std({ color: hex, roughness: rough, metalness: metal })); return colors.get(k); };
    const bins = new Map();
    const put = (mat, geo, x = 0, y = 0, z = 0) => { geo.translate(x, y, z); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(geo.index ? geo : geo); };
    const box = (mat, w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); put(mat, g, x, y, z); };
    const cyl = (mat, r0, r1, h, x, y, z, n = 14) => put(mat, new THREE.CylinderGeometry(r0, r1, h, n), x, y, z);
    const ball = (mat, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 12, 9); g.scale(sx, sy, sz); put(mat, g, x, y, z); };
    const tube = (mat, pts, r, closed = false, seg = pts.length * 2) => put(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), seg, r, 6, closed));
    /** yozuvli tekislik; yaw - yuzi qaragan tomon */
    const plateMats = new Map(), labels = new Map(), posters = new Map();
    const plate = (map, w, h, x, y, z, yaw, transparent = false) => { const g = new THREE.PlaneGeometry(w, h); g.rotateY(yaw); if (!plateMats.has(map)) plateMats.set(map, basic({ map, transparent })); put(plateMats.get(map), g, x, y, z); };
    const label = (text, bg, fg, font = S, w = 512, h = 96, size = .56) => { const key = [text, bg, fg, font, w].join(); if (!labels.has(key)) labels.set(key, tex(w, h, (x) => {
      if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
      x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${h * size}px ${font}`; x.fillText(text, w / 2, h / 2 + h * .03, w * .92);
    })); return labels.get(key); };

    // ---------- materiallar ----------
    const veins = (x, w, h, color, n) => { for (let i = 0; i < n; i++) { x.strokeStyle = color; x.lineWidth = .4 + R() * 1.4; x.beginPath(); let px = R() * w, py = R() * h; x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += (R() - .5) * 90; py += (R() - .5) * 90; x.lineTo(px, py); } x.stroke(); } };
    // 1-qavat: to'q kulrang marmar ustida oq-qora yo'l-yo'l bo'laklar (haqiqiy poldek)
    const stripes = tex(1024, 1024, (x, w, h) => {
      x.fillStyle = '#5b5d61'; x.fillRect(0, 0, w, h); veins(x, w, h, 'rgba(215,215,220,.22)', 130);
      for (let c = 0; c < 16; c++) for (let y = R() * 200; y < h; y += 150 + R() * 260) {
        const len = 60 + R() * 220; x.fillStyle = ['#ece9e3', '#ece9e3', '#1c1d20', '#a9abad'][R() * 4 | 0]; x.fillRect(c * 64 + 8 + R() * 8, y, 24 + R() * 18, len);
      }
    }, [1 / 16, 1 / 16]);
    const greyMarble = tex(1024, 1024, (x, w, h) => {
      x.fillStyle = '#86878a'; x.fillRect(0, 0, w, h); veins(x, w, h, 'rgba(240,240,244,.35)', 170); veins(x, w, h, 'rgba(35,36,40,.3)', 90);
      x.strokeStyle = 'rgba(40,40,45,.4)'; x.lineWidth = 2; for (let i = 0; i <= w; i += 128) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    }, [1 / 8, 1 / 8]);
    const beige = tex(512, 512, (x, w, h) => {
      x.fillStyle = '#cfc6b8'; x.fillRect(0, 0, w, h); veins(x, w, h, 'rgba(150,135,115,.25)', 50);
      x.strokeStyle = 'rgba(100,90,75,.45)'; x.lineWidth = 2; for (let i = 0; i <= w; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    }, [1 / 6, 1 / 6]);
    const floorMats = [stripes, greyMarble, beige, greyMarble].map((map, i) => std({ map, roughness: [.32, .36, .6, .36][i], metalness: .02 }));
    const white = col(0xf4f2ee, .55), soffit = std({ color: 0xf2eee7, roughness: .9, emissive: 0x2e2b26 }), dark = col(0x1b1a1e, .45, .4), steel = col(0xc3c7ce, .22, .9), brass = col(0xc9a35a, .28, .9), gold = col(0xffc94d, .18, 1);
    const wood = col(0xb06d34, .45), woodDark = col(0x5b371d, .7), black = col(0x0d0d0f, .35, .2), red = col(0xb3101c, .55), velvet = col(0x8c0d1c, .9);
    const glass = std({ color: 0xcfe8f4, roughness: .03, metalness: .25, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
    const warm = glow(1.8, 1.55, 1.15), led = glow(2.2, 2.2, 2.3), blue = glow(.25, 1.1, 2.6), bulb = glow(2.6, 2.0, 1.1);
    const bulbs = [], leaves = [], needles = [];
    const leaf = (x, y, z, color, s = 1) => leaves.push({ x, y, z, color, s });

    // ---------- pol va qavat plitalari ----------
    const voidPath = (l, a, b) => { const path = new THREE.Path(); outline(l, a, b).forEach(([x, z], i) => (i ? path.lineTo(x, -z) : path.moveTo(x, -z))); return path; };
    const slabShape = (l) => { const s = new THREE.Shape(); s.moveTo(-W, -Z); s.lineTo(W, -Z); s.lineTo(W, Z); s.lineTo(-W, Z); s.closePath(); if (l) for (const [a, b] of VOIDS) s.holes.push(voidPath(l, a, b)); return s; };
    for (let l = 0; l <= 4; l++) {
      if (l < 4) put(floorMats[l], new THREE.ShapeGeometry(slabShape(l), 4).rotateX(-PI / 2), 0, l * H, 0);
      if (!l) continue;
      const slab = new THREE.ExtrudeGeometry(slabShape(l), { depth: .42, bevelEnabled: false, curveSegments: 4 }).rotateX(-PI / 2);
      put(soffit, slab, 0, l * H - .43, 0);
    }
    for (const s of [-1, 1]) { box(white, .3, TOP, Z * 2, s * (W + .1), TOP / 2, 0); box(white, W * 2, TOP, .3, 0, TOP / 2, s * (Z + .1)); }

    // ---------- balkon peshtoqlari: oq egri tasma yoki yog'och reyka + o'simlik, shisha panjara ----------
    const strip = (mat, pts, y0, y1) => {
      const pos = [], uv = [], idx = [];
      pts.forEach(([x, z], i) => { pos.push(x, y0, z, x, y1, z); uv.push(i / 4, 0, i / 4, 1); if (i < pts.length - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(g);
    };
    const both = (m) => { m.side = THREE.DoubleSide; return m; };
    const bandWhite = both(std({ color: 0xf7f5f1, roughness: .4 })), bandWood = both(std({ color: 0x8a5128, roughness: .65 })), planter = both(std({ color: 0x2b2d2a, roughness: .7 }));
    const slats = [];
    /** ko'ndalang nuqtalar: yo'l bo'ylab har `step` metrda [x, z, burchak] */
    const walk = (pts, step, fn) => {
      let acc = 0;
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], len = Math.hypot(bx - ax, bz - az);
        for (; acc < len; acc += step) { const k = acc / len; fn(ax + (bx - ax) * k, az + (bz - az) * k, Math.atan2(bx - ax, bz - az)); }
        acc -= len;
      }
    };
    const runs = (pts, skip) => { const out = [[]]; for (const [x, z] of pts) { if (skip(x, z)) out.push([]); else out[out.length - 1].push([x, z]); } return out.filter((r) => r.length > 1); };
    const inward = (pts, d) => pts.map(([x, z]) => [x - Math.sign(x) * Math.min(d, Math.abs(x)), z]);
    for (let l = 1; l <= 4; l++) for (const [a, b] of VOIDS) {
      const y = l * H, ring = outline(l, a, b), closed = [...ring, ring[0]], wooden = l === 1 || l === 2;
      const north = a < -20, atEsc = (x) => north && Math.abs(Math.abs(x) - ESC.down) < .95;
      const railGap = (x, z) => atEsc(x) && (z > -12 || z < -21), bandGap = (x, z) => atEsc(x) && z < -21;
      for (const part of runs(closed, bandGap)) strip(wooden ? bandWood : bandWhite, part, y - (wooden ? 1.02 : .9), y + .06);
      if (l < 4) for (const part of runs(closed, railGap)) {
        strip(glass, part, y + .06, y + 1.12);
        tube(steel, inward(part, .02).map(([x, z]) => [x, y + 1.15, z]), .045);
      }
      if (wooden) {
        walk(inward(ring, .06), .2, (x, z, r) => { if (!bandGap(x, z)) slats.push([x, y - .5, z, r]); });
        for (const part of runs(closed, railGap)) strip(planter, inward(part, .2), y - .14, y + .1);
        walk(inward(ring, .16), .22, (x, z) => { if (!railGap(x, z)) for (let i = 0; i < 3; i++) leaf(x + (R() - .5) * .2, y + .14 - R() * R() * .75, z + (R() - .5) * .2, R() < .5 ? 0x2f6b2a : 0x4c8c34, .7 + R() * .7); });
      } else tube(led, inward(ring, .04).map(([x, z]) => [x, y - .92, z]), .035, true);
      // shiftdagi yorug' tasma (atrium atrofida)
      tube(led, ring.map(([x, z]) => [x + Math.sign(x) * 1.25, y - .47, z + (z > (a + b) / 2 ? 1 : -1) * .35]), .07, true);
    }
    // ustunlar va shift chiroqlari
    for (let l = 0; l < 4; l++) for (const s of [-1, 1]) {
      for (const z of [-30, -18, -6, 6, 18, 30]) { cyl(white, .36, .36, H - .42, s * 12.6, l * H + (H - .42) / 2, z, 20); cyl(steel, .39, .39, .1, s * 12.6, l * H + .05, z, 20); }
      if (l !== 2) for (let z = -32; z <= 32; z += 8) for (const x of [10.2, 18.2]) box(warm, .14, .03, 5.4, s * x, (l + 1) * H - .45, z);
      if (l !== 2) for (let z = -33; z <= 33; z += 3) for (const x of [11, 16.5]) cyl(warm, .13, .13, .03, s * x, (l + 1) * H - .45, z, 8);
    }

    // ---------- gumbazlar: oval shisha, ko'k halqa, oq qovurg'alar ----------
    for (const [a, b] of VOIDS) {
      const cz = (a + b) / 2, rx = 8.8, rz = (b - a) / 2 + .6;
      const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 32, 8, 0, PI * 2, 0, PI / 2)), glass); dome.scale.set(rx, 3.6, rz); dome.position.set(0, TOP, cz); scene.add(dome);
      const oval = (k, y) => Array.from({ length: 48 }, (_, i) => [Math.cos(i / 48 * PI * 2) * rx * k, y, cz + Math.sin(i / 48 * PI * 2) * rz * k]);
      tube(blue, oval(1.03, TOP + .05), .22, true); tube(white, oval(1.12, TOP - .1), .16, true); tube(white, oval(.62, TOP + 2.82), .06, true);
      for (let i = 0; i < 16; i++) { const t = i / 16 * PI * 2; tube(white, [0, .3, .6, .85, 1].map((k) => [Math.cos(t) * rx * Math.cos(k * PI / 2), TOP + 3.6 * Math.sin(k * PI / 2), cz + Math.sin(t) * rz * Math.cos(k * PI / 2)]), .05, false, 10); }
    }

    // ---------- eskalatorlar: oq yon devorlar, qora tutqich ----------
    const step = keep(new THREE.BoxGeometry(1.2, .2, .42)), run = ESC.z0 - ESC.z1, len = Math.hypot(run, H), tilt = Math.atan2(H, run), COUNT = 56;
    const steps = new THREE.InstancedMesh(step, col(0x50545c, .35, .8), COUNT * 6); steps.frustumCulled = false; scene.add(steps);
    for (let l = 0; l < 3; l++) for (const x of [ESC.up, ESC.down]) {
      const tilted = (mat, w, h, dx, dy) => { const g = new THREE.BoxGeometry(w, h, len + .2); g.rotateX(tilt); put(mat, g, x + dx, l * H + H / 2 + dy, (ESC.z0 + ESC.z1) / 2); };
      tilted(white, 1.72, .62, 0, -.6); tilted(led, .12, .03, 0, -.93);
      for (const e of [-.74, .74]) { tilted(glass, .05, .85, e, .42); tilted(black, .13, .1, e, .9); tilted(white, .16, .3, e * 1.1, -.12); }
      for (const [z, y] of [[ESC.z0 + .45, l * H], [ESC.z1 - .45, (l + 1) * H]]) box(steel, 1.7, .04, .9, x, y + .02, z);
    }

    // ---------- do'kon bo'limlari ----------
    const shops = [], cars = [], traffic = game.host.city.parts.cars, people = [];
    const addCar = (id, color, x, y, z, ry) => { const car = buildCar(traffic, id, color); if (car) { car.group.position.set(x, y, z); car.group.rotation.y = ry; scene.add(car.group); cars.push(car); } };
    const clothes = [0x1d1d22, 0xe9e2d5, 0x8a1f2b, 0x2c4a7a, 0xb98b5e, 0x55624a, 0xd8a7b1, 0x777b84].map((c) => col(c, .9));
    const skin = col(0xd9b9a0, .7);
    const mannequin = (x, y, z, i) => {
      cyl(steel, .2, .22, .04, x, y + .02, z); cyl(clothes[(i + 3) % 8], .09, .07, .85, x - .09, y + .48, z); cyl(clothes[(i + 3) % 8], .09, .07, .85, x + .09, y + .48, z);
      cyl(clothes[i % 8], .2, .15, .65, x, y + 1.22, z); for (const s of [-1, 1]) cyl(clothes[i % 8], .05, .04, .6, x + s * .24, y + 1.2, z); cyl(skin, .045, .05, .12, x, y + 1.6, z); ball(skin, .12, x, y + 1.77, z, 1, 1.15, 1);
    };
    const rack = (x, y, z, i) => {
      box(steel, .05, .05, 2.2, x, y + 1.55, z); for (const d of [-1.08, 1.08]) box(steel, .05, 1.55, .05, x, y + .78, z + d);
      for (let k = 0; k < 13; k++) { const m = clothes[(i + (k >> 2)) % 8], h = .7 + R() * .25; box(m, .5, h, .07, x, y + 1.48 - h / 2, z - .96 + k * .16); }
    };
    const table = (x, y, z, w, d, top = white) => { box(top, w, .06, d, x, y + .78, z); for (const a of [-1, 1]) for (const c of [-1, 1]) box(steel, .06, .76, .06, x + a * (w / 2 - .07), y + .38, z + c * (d / 2 - .07)); };
    function interior(b, s, y, zc, i) {
      const at = (d) => s * (SF + d), back = at(4.6); // d: peshtoqdan ichkariga
      const shelves = (fn) => { for (let r = 0; r < 4; r++) { const sy = y + .5 + r * .6; box(white, .45, .05, 9, at(4.4), sy, zc); for (let k = 0; k < 22; k++) fn(at(4.4), sy + .03, zc - 4.2 + k * .4, r, k); } };
      if (b.type === 'KIYIM') {
        rack(at(2.2), y, zc - 3.2, i); rack(at(3.6), y, zc - .2, i + 2); rack(at(2.2), y, zc + 3.2, i + 4);
        mannequin(at(.6), y, zc - 4.2, i); mannequin(at(.6), y, zc - 3.2, i + 2); mannequin(at(.6), y, zc + 3.8, i + 5);
        table(at(2.4), y, zc + .2, 1.2, 1.6, wood); for (let k = 0; k < 8; k++) box(clothes[(i + k) % 8], .42, .09, .34, at(2.4) - .28 + (k % 2) * .56, y + .86 + (k >> 2) * .09, zc - .4 + (k % 4 >> 1) * .9);
      } else if (b.type === 'POYABZAL' || b.type === 'SPORT') {
        shelves((x, sy, z, r, k) => { const m = clothes[(r + k + i) % 8]; box(m, .34, .09, .15, x - s * .02, sy + .05, z); box(white, .36, .03, .16, x - s * .02, sy + .015, z); ball(m, .08, x + s * .09, sy + .1, z, 1, .9, .85); });
        for (const d of [-2.5, 2.5]) { box(black, .7, .42, 2, at(2.4), y + .21, zc + d); box(clothes[i % 8], .7, .1, 2, at(2.4), y + .47, zc + d); }
        mannequin(at(.6), y, zc - 4, i + 1); mannequin(at(.6), y, zc + 4, i + 4);
        if (b.type === 'SPORT') for (let k = 0; k < 9; k++) ball(k % 2 ? col(0xe86a17, .7) : white, .17, at(1.6) + (k % 3) * .36 * s, y + .17 + (k / 3 | 0) * .02, zc - 1 + (k / 3 | 0) * .36);
      } else if (b.type === 'PARFYUMERIYA' || b.type === 'ZARGARLIK' || b.type === 'GULLAR') {
        if (b.type === 'GULLAR') for (let k = 0; k < 34; k++) { const x = at(1.2 + R() * 3.2), z = zc - 4.4 + R() * 8.8, h = .35 + R() * .5; cyl(col(0x6d5844), .18, .13, h, x, y + h / 2, z, 8); for (let j = 0; j < 14; j++) leaf(x + (R() - .5) * .4, y + h + R() * .35, z + (R() - .5) * .4, [0xd8263f, 0xf4a3bd, 0xffd23f, 0xffffff, 0x3f7a2e][R() * 5 | 0], .6); }
        else {
          shelves((x, sy, z, r, k) => { const h = .12 + ((k * 7 + r) % 5) * .03; cyl([gold, steel, col(0x8fd0e8, .1, .6), col(0xe58fb0, .2, .4)][(k + r) % 4], .045, .06, h, x - s * .08, sy + h / 2, z, 8); box(black, .05, .05, .05, x - s * .08, sy + h + .025, z); });
          for (const d of [-2.6, 0, 2.6]) { box(white, .8, .9, 1.5, at(2), y + .45, zc + d); box(glass, .8, .32, 1.5, at(2), y + 1.07, zc + d); box(warm, .7, .02, 1.4, at(2), y + .91, zc + d); for (let k = 0; k < 12; k++) ball(k % 3 ? gold : steel, .035, at(1.75 + (k % 2) * .4), y + .95, zc + d - .55 + (k >> 1) * .22); }
        }
      } else if (b.type === 'ELEKTRONIKA') {
        for (const d of [-3, 0, 3]) { table(at(2.3), y, zc + d, 1.3, 2.2, wood); for (let k = 0; k < 8; k++) { const x = at(2.3) - .3 + (k % 2) * .6, z = zc + d - .75 + (k >> 1) * .5; box(black, .18, .02, .34, x, y + .83, z); box(blue, .15, .005, .3, x, y + .845, z); } }
        for (const d of [-3, 0, 3]) { box(black, .08, 1.3, 2.3, back - s * .1, y + 2.2, zc + d); box(blue, .02, 1.16, 2.14, back - s * .16, y + 2.2, zc + d); }
      } else if (b.name === 'BYD') {
        addCar('sedan-a-hi', [.75, .76, .78], at(2.3), y + .02, zc - 2.7, 0); addCar('sedan-a-hi', [.012, .014, .018], at(2.3), y + .02, zc + 2.6, PI);
        plate(label('BYD · MEGAWATT rasmiy dileri', null, '#f2e6cf'), 6, 1.1, back - s * .12, y + 2.6, zc, -s * PI / 2, true);
      } else if (b.name === 'ASKONA') {
        for (const d of [-3.4, 0, 3.4]) { box(col(0x4a5568, .8), 2.6, .35, 2.1, at(2.6), y + .18, zc + d); box(white, 2.5, .28, 2, at(2.6), y + .5, zc + d); box(col(0x4a5568, .8), .16, 1.2, 2.1, at(3.9), y + .6, zc + d); for (const e of [-.5, .5]) box(white, .5, .16, .8, at(3.5), y + .72, zc + d + e); box(clothes[3], 1.3, .06, 2.02, at(2), y + .66, zc + d); }
      } else if (b.type === 'BOLALAR OLAMI' || b.type === 'KINO' || b.type === 'MARKET') {
        shelves((x, sy, z, r, k) => { const m = [red, gold, col(0x2f7de1), col(0x35a853), col(0xf59f00)][(r * 3 + k) % 5]; if (k % 3) box(m, .26, .26 + (k % 2) * .1, .26, x - s * .06, sy + .16, z); else { ball(m, .13, x - s * .06, sy + .13, z); ball(m, .09, x - s * .06, sy + .33, z); } });
      } else { // qahvaxona, restoran, shirinlik, nonvoyxona
        const cz = zc - 2.6; box(woodDark, .9, 1.05, 4, at(3.4), y + .53, cz); box(white, 1, .08, 4.1, at(3.4), y + 1.09, cz); box(glass, .7, .45, 2.4, at(3.3), y + 1.36, cz - .6);
        for (let k = 0; k < 18; k++) { const z = cz - 1.6 + (k % 9) * .25, x = at(3.15 + (k / 9 | 0) * .3); cyl([col(0x6b3a22), col(0xe9c48a), col(0xf2a0b5), col(0x9bbf6a)][k % 4], .09, .1, .09, x, y + 1.18, z, 10); ball(red, .022, x, y + 1.25, z); }
        box(steel, .5, .55, .7, at(3.6), y + 1.4, cz + 1.3);
        for (const [d, z] of [[1.2, .9], [1.2, 3.4], [3.2, 2.2], [3.2, 4.4]]) {
          const x = at(d), tz = zc + z; cyl(wood, .42, .42, .05, x, y + .76, tz, 20); cyl(dark, .05, .24, .74, x, y + .37, tz, 8);
          for (const e of [-.68, .68]) { box(velvet, .44, .08, .42, x, y + .45, tz + e); box(velvet, .44, .5, .07, x, y + .72, tz + e * 1.3); cyl(dark, .03, .18, .42, x, y + .21, tz + e, 8); }
          cyl(white, .09, .09, .02, x + .1, y + .8, tz, 12); cyl(white, .045, .035, .09, x - .12, y + .83, tz + .05, 10);
        }
        plate(tex(512, 256, (c) => { c.fillStyle = '#14110f'; c.fillRect(0, 0, 512, 256); c.fillStyle = b.fg; c.font = `700 34px ${b.font}`; c.fillText('MENU', 24, 44); c.fillStyle = '#f4ecdd'; c.font = `24px ${S}`; ['Espresso  18 000', 'Kapuchino  28 000', 'Choy  10 000', 'Desert  35 000', 'Kruassan  16 000'].forEach((t, k) => c.fillText(t, 24, 92 + k * 36)); }), 2.6, 1.3, back - s * .1, y + 2.5, cz, -s * PI / 2);
        people.push(['woman-stand', at(4.1), y, cz, -s * PI / 2]);
      }
    }
    /** orqa devordagi reklama plakatlari */
    const poster = (title, sub, hue, figure = true) => { const key = [title, sub, hue].join(); if (!posters.has(key)) posters.set(key, tex(192, 256, (c) => {
      const w = 384, h = 512; c.scale(.5, .5);
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${hue},45%,72%)`); g.addColorStop(1, `hsl(${(hue + 40) % 360},40%,34%)`); c.fillStyle = g; c.fillRect(0, 0, w, h);
      if (figure) {
        c.fillStyle = `hsl(${(hue + 200) % 360},35%,22%)`; c.beginPath(); c.arc(200, 130, 42, 0, 7); c.fill();
        c.beginPath(); c.moveTo(150, 185); c.quadraticCurveTo(200, 165, 252, 185); c.lineTo(285, 330); c.lineTo(250, 335); c.lineTo(235, 260); c.lineTo(245, 350); c.lineTo(155, 350); c.lineTo(165, 260); c.lineTo(145, 335); c.lineTo(115, 328); c.closePath(); c.fill();
        c.fillRect(162, 345, 32, 110); c.fillRect(208, 345, 32, 110);
      }
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 44px ${SERIF}`; c.fillText(title, w / 2, figure ? 52 : 230, w - 30); c.font = `600 30px ${S}`; c.fillText(sub, w / 2, figure ? 486 : 290, w - 30);
    })); return posters.get(key); };
    function decorate(b, side, y, zc, n) {
      if (b.name === 'BYD' || b.type === 'ELEKTRONIKA' || b.type === 'MARKET') return;
      const x = side * (W - .34), yaw = -side * PI / 2, dressy = b.type === 'KIYIM' || b.type === 'SPORT' || b.type === 'POYABZAL';
      plate(label(b.name, null, b.wall < 0x808080 ? '#f4e6c4' : '#1d1b19', b.font), Math.min(4.6, b.name.length * .42 + 1.4), .75, x, y + 2.95, zc, yaw, true);
      if (dressy) for (const [j, d] of [[0, -3.7], [1, 3.7]]) plate(poster(j ? 'NEW' : 'SALE', j ? 'collection 2027' : '−50%', [345, 205, 30, 155, 270, 95][(n + j * 3) % 6]), 1.9, 2.5, x, y + 1.75, zc + d, yaw);
    }
    FLOORS.forEach((list, l) => list.forEach((b, i) => {
      const side = i < 6 ? -1 : 1, zc = -28.75 + (i % 6) * 11.5, y = l * H;
      shops.push({ l, x: side * (SF - 1.1), z: zc, name: b.type, title: b.name });
      if (l === 2) return counter(b, side, y, zc, i);
      // devorlar, ichki pol, shift chiroqlari
      const wall = col(b.wall, .75);
      box(wall, .15, H - .45, 11.4, side * (W - .25), y + (H - .45) / 2, zc);
      box(white, .18, H - .45, .2, side * (SF + .1), y + (H - .45) / 2, zc - 5.75); box(wall, 5, H - .45, .1, side * (SF + 2.6), y + (H - .45) / 2, zc - 5.75);
      decorate(b, side, y, zc, i + l * 5);
      box(white, .18, H - .45, .2, side * (SF + .1), y + (H - .45) / 2, zc + 5.75);
      box(l === 0 ? col(0xd9d3c8, .25) : col(0xc7b9a2, .35), 5, .02, 11.4, side * (SF + 2.5), y + .012, zc);
      for (const d of [-3.5, 0, 3.5]) box(led, 2.6, .03, .1, side * (SF + 2.4), y + H - .46, zc + d);
      // peshtoq: shisha vitrina (o'rtada ochiq eshik), ramka, peshlavha
      for (const d of [-3.7, 3.7]) { box(glass, .03, 3.3, 3.9, side * (SF + .02), y + 1.65, zc + d); for (const e of [-1.95, 1.95]) box(steel, .07, 3.3, .07, side * SF, y + 1.65, zc + d + e); }
      box(dark, .2, H - 3.75, 11.4, side * (SF + .05), y + 3.3 + (H - 3.75) / 2, zc);
      plate(label(b.name, b.bg, b.fg, b.font), Math.min(7.5, b.name.length * .62 + 1.6), 1.05, side * (SF - .07), y + 4.05, zc, -side * PI / 2);
      interior(b, side, y, zc, i);
    }));

    // ---------- food-court peshtaxtalari ----------
    function counter(b, side, y, zc, i) {
      const at = (d) => side * (SF + d), yaw = -side * PI / 2, bg = col(new THREE.Color(b.bg).getHex(), .5);
      box(bg, .2, H - .5, 11.3, at(3.6), y + (H - .5) / 2, zc);
      box(white, .9, 1.02, 8.6, at(.55), y + .51, zc); box(woodDark, 1.02, .08, 8.8, at(.55), y + 1.08, zc); box(bg, .03, .55, 8.6, at(.09), y + .55, zc);
      box(white, .15, H - .5, .3, at(.3), y + (H - .5) / 2, zc - 5.6); box(dark, 1.4, .5, 11.3, at(.8), y + 3.75, zc);
      plate(label(b.name, b.bg, b.fg, b.font), Math.min(8, b.name.length * .66 + 1.8), 1.1, at(.08), y + 3.78, zc, yaw);
      const items = MENUS[b.name] || [];
      for (let k = 0; k < 3; k++) plate(tex(256, 170, (c) => {
        c.scale(2 / 3, 2 / 3); c.fillStyle = '#15120f'; c.fillRect(0, 0, 384, 256); c.textBaseline = 'middle';
        items.slice(k, k + 2).forEach((it, j) => {
          const [n, p] = it.split('|'), cx = 68, cy = 66 + j * 122;
          c.fillStyle = '#d99a3d'; c.beginPath(); c.arc(cx, cy, 42, 0, 7); c.fill(); c.fillStyle = '#5a2c14'; c.fillRect(cx - 34, cy - 6, 68, 14); c.fillStyle = '#4f8f2a'; c.fillRect(cx - 36, cy + 8, 72, 7);
          c.fillStyle = '#fff'; c.font = `600 30px ${S}`; c.fillText(n, 124, cy - 16, 250); c.fillStyle = b.fg === '#fff' ? '#ffd76a' : '#ffb000'; c.font = `700 30px ${S}`; c.fillText(`${p} so'm`, 124, cy + 24, 250);
        });
      }), 2.5, 1.65, at(3.45), y + 2.45, zc - 2.7 + k * 2.7, yaw);
      for (const d of [-2.4, 2]) { box(black, .25, .28, .4, at(.6), y + 1.26, zc + d); box(blue, .02, .2, .32, at(.46), y + 1.3, zc + d); }
      for (const d of [-3.6, .2, 3.4]) { box(col(0xc8102e, .5), .45, .03, .32, at(.45), y + 1.14, zc + d); ball(col(0xd99a3d, .7), .1, at(.45), y + 1.21, zc + d - .06, 1, .7, 1); cyl(red, .045, .035, .15, at(.45), y + 1.23, zc + d + .1, 8); }
      for (const d of [-3, 0, 3]) box(steel, .8, .9, 1.4, at(2.8), y + .45, zc + d);
      people.push([i % 2 ? 'woman-stand' : 'man-casual', at(1.6), y, zc - 1, yaw], [i % 3 ? 'man-suit' : 'woman-text', at(1.7), y, zc + 2.4, yaw]);
    }

    // ---------- food-court: yog'och panjara shift, stollar, to'q sariq daraxtlar ----------
    const seats = [];
    {
      const y = 2 * H, top = 3 * H - .5, CELL = 1.7;
      const covered = (x, z) => halfVoid(3, z) > 0 && Math.abs(x) < halfVoid(3, z) + 1.6;
      for (let x = -SF + 1; x < SF - .5; x += CELL) for (let z = -Z + 1; z < Z - .5; z += CELL) {
        if (covered(x, z)) continue;
        box(wood, CELL * 1.414, .16, .07, x, top - .1, z, PI / 4); box(wood, CELL * 1.414, .16, .07, x, top - .1, z, -PI / 4);
        if (R() < .045) { const hex = R() < .6; cyl(led, hex ? 1.05 : .8, hex ? 1.05 : .8, .05, x, top - .17, z, hex ? 6 : 3); }
      }
      const planters = [[-13.5, -20], [13.5, -20], [-13.5, 3], [13.5, 3], [-13.5, 24], [13.5, 24], [0, -33], [0, 33]];
      for (const [x, z] of planters) {
        box(black, 1.6, .75, 2.6, x, y + .38, z); box(white, 2.7, .14, 3.7, x, y + .42, z); box(white, 2.3, .36, 3.3, x, y + .18, z);
        for (let k = 0; k < 70; k++) leaf(x + (R() - .5) * 1.3, y + .82 + R() * .2, z + (R() - .5) * 2.3, 0x3f7a30, 1.3);
        cyl(woodDark, .09, .14, 2.2, x, y + 1.85, z, 8);
        for (let k = 0; k < 9; k++) { const a = R() * PI * 2; tube(woodDark, [[x, y + 2 + R() * .6, z], [x + Math.cos(a) * .8, y + 3.2 + R() * .5, z + Math.sin(a) * .8]], .035, false, 3); }
        for (let k = 0; k < 1300; k++) { const a = R() * PI * 2, v = R() * 2 - 1, r = Math.cbrt(R()) * 1.35, q = Math.sqrt(1 - v * v); leaf(x + Math.cos(a) * q * r, y + 3.35 + v * r * .85, z + Math.sin(a) * q * r, [0xe8590c, 0xd9480f, 0xf76707, 0xc92a2a, 0xf08c00][R() * 5 | 0], .95 + R() * .4); }
        worlds[2].box(x - 1.35, z - 1.85, x + 1.35, z + 1.85, { h: 1, cam: false });
      }
      const spots = [];
      for (const s of [-1, 1]) for (let z = -27; z <= 27; z += 4.6) for (const x of [10.6, 15.4]) spots.push([s * x, z]);
      for (const x of [-7, -3.5, 3.5, 7]) spots.push([x, -30.5], [x, 30.5]);
      for (const x of [-4.5, 0, 4.5]) spots.push([x, -4.5]);
      const orange = col(0xd97706, .8), grey = col(0x6b7280, .8);
      spots.forEach(([x, z], i) => {
        if (planters.some(([px, pz]) => Math.abs(x - px) < 2.4 && Math.abs(z - pz) < 2.9) || (Math.abs(x) < 4.4 && z < -26 && z > -29.5) || (inVoid(2, x, z))) return;
        box(white, .82, .05, .82, x, y + .76, z); cyl(steel, .045, .045, .72, x, y + .38, z, 8); box(steel, .5, .03, .5, x, y + .02, z);
        for (const [j, d] of [[0, -.72], [1, .72]]) { cyl(i % 3 ? orange : grey, .24, .21, .46, x + d, y + .23, z, 16); if ((i + j) % 4 === 0) seats.push({ x: x + d, y: y - .02, z, ry: d > 0 ? -PI / 2 : PI / 2 }); }
        if (i % 3 !== 2) { box(red, .42, .025, .3, x - .12, y + .8, z); ball(col(0xd99a3d, .7), .09, x - .18, y + .86, z, 1, .7, 1); box(col(0xf2c94c, .7), .09, .09, .07, x - .02, y + .85, z + .05); cyl(white, .045, .035, .14, x + .02, y + .88, z - .09, 8); cyl(red, .008, .008, .12, x + .02, y + 1, z - .09, 4); }
        if (i % 5 === 0) box(col(0xc9a06b, .9), .42, .05, .42, x + .15, y + .81, z + .08, .4);
        worlds[2].circle(x, z, .5, { h: .8, cam: false });
      });
    }

    // ---------- 4-qavat: Cinematica (shimol) va o'yingoh (janub) ----------
    {
      const y = 3 * H, navy = col(0x0a0f24, .5, .2), z0 = -Z + .3;
      box(navy, SF * 2, H - .5, .15, 0, y + (H - .5) / 2, z0);
      for (const h of [.25, H - .75]) box(blue, SF * 2 - 1, .06, .04, 0, y + h, z0 + .12);
      plate(label('CINEMATICA', null, '#ffffff', S, 1024, 192, .62), 9, 1.7, 0, y + 4, z0 + .2, 0, true);
      plate(tex(512, 384, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 44px ${S}`; c.fillText('PEPSI presents', 256, 90); c.font = `900 150px ${S}`; c.fillText('IMAX', 256, 240); c.strokeStyle = '#fff'; c.lineWidth = 4; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(90 + k * 20, 270 + k * 22); c.lineTo(256, 300 + k * 22); c.lineTo(422 - k * 20, 270 + k * 22); c.stroke(); } }), 4.2, 3.15, -12, y + 2.3, z0 + .2, 0);
      plate(tex(384, 512, (c, w, h) => { c.fillStyle = '#05070d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#cfd6e6'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 70px ${S}`; c.fillText('AVALON', 192, 110); c.font = `900 64px ${S}`; c.fillText('▮◗◖▮', 192, 230); c.fillText('DOLBY.', 192, 360); c.fillText('ATMOS.', 192, 440); }), 2.4, 3.2, 12, y + 2.3, z0 + .2, 0);
      plate(tex(768, 384, (c, w, h) => { c.fillStyle = '#0c1430'; c.fillRect(0, 0, w, h); c.font = `600 24px ${S}`; [['Zootopia 2', '10:20  13:40  17:00'], ['Avatar: Olov va kul', '11:00  14:50  18:40  21:30'], ['Wicked 2', '12:10  16:30  20:10'], ['Elf qishlog\'i', '10:40  12:40  15:20'], ['Yangi yil sarguzashti', '13:00  19:00  22:00']].forEach(([n, t], k) => { c.fillStyle = '#fff'; c.fillText(n, 30, 58 + k * 68); c.fillStyle = '#7fd4ff'; c.fillText(t, 340, 58 + k * 68); c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(20, 74 + k * 68, w - 40, 2); }); }), 6, 3, 0, y + 2.05, z0 + .18, 0);
      // oq egri kassa, ostida ko'k nur; shiftda yumaloq ko'k chiroq
      const curve = Array.from({ length: 13 }, (_, i) => { const t = (i - 6) / 6; return [t * 5.5, -32.6 + t * t * 1.4]; });
      curve.slice(0, -1).forEach(([x, z], i) => { const [x2, z2] = curve[i + 1], r = Math.atan2(x2 - x, z2 - z), cx = (x + x2) / 2, cz = (z + z2) / 2, L = Math.hypot(x2 - x, z2 - z) + .04; box(white, .7, 1.05, L, cx, y + .6, cz, r); box(blue, .74, .07, L, cx, y + .05, cz, r); box(black, .8, .06, L, cx, y + 1.16, cz, r); });
      for (const x of [-3, 0, 3]) { box(black, .4, .3, .06, x, y + 1.4, -32.6); people.push([x ? 'woman-stand' : 'man-suit', x, y, -33.6, 0]); }
      cyl(blue, 2.6, 2.6, .05, 0, y + H - .5, -31.5, 40);
      for (const s of [-1, 1]) { const x = s * 8.5; box(red, .7, 1.1, .7, x, y + .55, -33); box(glass, .72, .8, .72, x, y + 1.5, -33); for (let k = 0; k < 40; k++) ball(col(0xffe9a8, .9), .07, x + (R() - .5) * .55, y + 1.2 + R() * .45, -33 + (R() - .5) * .55); }
      // o'yingoh: qora yaltiroq pol, uchburchak LED chiroqlar, kosmonavtlar, yashil monster-truck, VR
      box(col(0x08080b, .06, .6), SF * 2 - .3, .02, 9.6, 0, y + .014, 33);
      for (let k = 0; k < 26; k++) { const x = -16 + R() * 32, z = 29.5 + R() * 7, a = R() * 6, r = .7 + R() * .8, t = [0, 1, 2].map((j) => [x + Math.cos(a + j * 2.09) * r, y + H - .52, z + Math.sin(a + j * 2.09) * r]); for (let j = 0; j < 3; j++) { const [p, q] = [t[j], t[(j + 1) % 3]], d = Math.hypot(q[0] - p[0], q[2] - p[2]); box(led, .05, .04, d, (p[0] + q[0]) / 2, p[1], (p[2] + q[2]) / 2, Math.atan2(q[0] - p[0], q[2] - p[2])); } }
      for (const [x, z] of [[-13, 31], [-3, 34.5], [9, 30]]) {
        cyl(white, .13, .15, .6, x - .17, y + .42, z); cyl(white, .13, .15, .6, x + .17, y + .42, z); box(white, .7, .7, .42, x, y + 1.05, z); box(col(0x9aa3b2), .5, .55, .22, x, y + 1.1, z + .3);
        for (const s of [-1, 1]) { cyl(white, .1, .12, .65, x + s * .46, y + 1.05, z); ball(col(0x9aa3b2), .11, x + s * .46, y + .7, z); box(white, .28, .14, .42, x + s * .17, y + .08, z - .05); }
        ball(white, .34, x, y + 1.68, z); ball(col(0x0b1220, .05, .9), .25, x, y + 1.68, z - .14, 1, .85, .8); worlds[3].circle(x, z, .6, { h: 2 });
      }
      { const x = 14, z = 33, green = col(0x52c41a, .35, .3);
        for (const a of [-1.3, 1.3]) for (const d of [-1.3, 1.3]) { const g = new THREE.CylinderGeometry(.85, .85, .6, 20).rotateZ(PI / 2); put(black, g, x + a, y + .85, z + d); const h = new THREE.CylinderGeometry(.35, .35, .62, 14).rotateZ(PI / 2); put(steel, h, x + a, y + .85, z + d); }
        box(steel, 1.6, .25, 3.2, x, y + 1.15, z); box(green, 2, .6, 3.7, x, y + 1.75, z); box(green, 1.8, .7, 1.7, x, y + 2.35, z + .3); box(black, 1.82, .45, 1.3, x, y + 2.42, z + .3); box(white, 2.02, .12, 3.72, x, y + 1.5, z); worlds[3].box(x - 2, z - 2.4, x + 2, z + 2.4, { h: 2.5 }); }
      for (const x of [-9, -6, 3, 5.6]) { cyl(white, .9, 1, .25, x, y + .13, 35.5, 24); cyl(blue, 1.02, 1.02, .05, x, y + .04, 35.5, 24); box(black, .8, .7, .8, x, y + .9, 35.5); box(black, .8, .9, .2, x, y + 1.5, 36); ball(white, .2, x, y + 1.9, 35.3); worlds[3].circle(x, 35.5, 1.1, { h: 2 }); }
    }

    // ---------- 1-qavat: gulsimon marmar naqsh va eski bordo mashina ----------
    const rope = (cx, cz, rx, rz, n = 10) => {
      const posts = Array.from({ length: n }, (_, i) => { const a = i / n * PI * 2 + PI / n; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });
      posts.forEach(([x, z], i) => { cyl(gold, .03, .03, .95, x, .48, z, 8); cyl(gold, .17, .18, .05, x, .025, z, 14); ball(gold, .06, x, .99, z); const [x2, z2] = posts[(i + 1) % n]; if (!(cz > 20 && i === 2)) tube(red, [[x, .93, z], [(x + x2) / 2, .7, (z + z2) / 2], [x2, .93, z2]], .028, false, 8); });
    };
    {
      const [mx, mz] = MEDAL;
      const flower = tex(1024, 1024, (c) => {
        c.translate(512, 512); const disc = (r, f) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
        disc(510, '#1d2b27'); disc(495, '#e9e6df');
        const petal = (r0, r1, w, n, off, fill) => { c.fillStyle = fill; c.strokeStyle = '#111814'; c.lineWidth = 7; for (let i = 0; i < n; i++) { c.save(); c.rotate(i / n * PI * 2 + off); c.beginPath(); c.moveTo(0, -r0); c.bezierCurveTo(w, -(r0 + (r1 - r0) * .25), w, -(r0 + (r1 - r0) * .7), 0, -r1); c.bezierCurveTo(-w, -(r0 + (r1 - r0) * .7), -w, -(r0 + (r1 - r0) * .25), 0, -r0); c.fill(); c.stroke(); c.restore(); } };
        petal(230, 492, 150, 8, 0, '#2f4a42'); petal(250, 440, 80, 8, 0, '#d8d4ca'); petal(200, 480, 70, 8, PI / 8, '#14211d'); petal(60, 330, 120, 8, PI / 8, '#4d6b60'); petal(30, 250, 70, 8, 0, '#f1eee8'); disc(80, '#14211d'); disc(48, '#b9b4a8');
      });
      put(std({ map: flower, roughness: .12, metalness: .1 }), new THREE.CircleGeometry(5.6, 56).rotateX(-PI / 2), mx, .02, mz);
      // 1950-yillarning uzun bordo sedani: profil bo'yicha yumaloq kuzov, xrom bamperlar, oq hoshiyali shinalar
      const paint = std({ color: 0x4a0d14, roughness: .12, metalness: .55 }), chrome = col(0xe8ebf0, .08, 1);
      const side = (pts, width, mat, y) => {
        const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p.length > 2) s.quadraticCurveTo(p[2], p[3], p[0], p[1]); else s.lineTo(p[0], p[1]); }
        const g = new THREE.ExtrudeGeometry(s, { depth: width - .24, bevelEnabled: true, bevelThickness: .12, bevelSize: .09, bevelSegments: 4, curveSegments: 12 }); g.translate(0, 0, -(width - .24) / 2); g.rotateY(-PI / 2); put(mat, g, mx, y, mz);
      };
      side([[-2.55, .38], [2.55, .38], [2.62, .72, 2.7, .45], [2.3, .98, 2.62, .95], [.85, 1.08, 1.6, 1.12], [-1.35, 1.06], [-2.45, .92, -2.1, 1.08], [-2.55, .38, -2.68, .6]], 1.95, paint, .02);
      side([[-1.45, 1.04], [.95, 1.04], [.45, 1.58, .78, 1.5], [-.75, 1.62, -.1, 1.72], [-1.45, 1.04, -1.3, 1.55]], 1.62, paint, .02);
      side([[-1.28, 1.1], [.78, 1.1], [.38, 1.5, .62, 1.44], [-.7, 1.53, -.1, 1.62], [-1.28, 1.1, -1.18, 1.46]], 1.66, col(0x1a2630, .03, .9), .02);
      box(chrome, 1.66, .5, .07, mx, 1.32, mz - .12);
      for (const d of [-2.68, 2.72]) box(chrome, 2.05, .13, .16, mx, .48, mz + d);
      for (let k = 0; k < 7; k++) box(chrome, .9, .035, .04, mx, .56 + k * .055, mz + 2.69);
      for (const s of [-1, 1]) {
        ball(chrome, .15, mx + s * .68, .82, mz + 2.56); ball(warm, .1, mx + s * .68, .82, mz + 2.66); box(red, .14, .3, .06, mx + s * .78, .76, mz - 2.62); box(chrome, .02, .04, 4.6, mx + s * .985, .86, mz);
        for (const d of [-1.65, 1.75]) { const w = (r, t, m, dx) => put(m, new THREE.CylinderGeometry(r, r, t, 24).rotateZ(PI / 2), mx + s * dx, .42, mz + d); w(.42, .28, black, .86); w(.3, .05, white, 1.0); w(.2, .08, chrome, 1.02); ball(paint, .52, mx + s * .82, .5, mz + d, .42, .82, 1.08); }
      }
      rope(mx, mz, 2.55, 4.4, 12); worlds[0].box(mx - 2.25, mz - 4, mx + 2.25, mz + 4, { h: 1.2, cam: false });
    }

    // ---------- ko'rgazma mashinalari: qora G-class, feruza Mercedes, qizil Formula-1 ----------
    addCar('suv-a-hi', [.008, .008, .009], 5.2, 0, 23.5, -2.5); rope(5.2, 23.5, 2.6, 3.4); worlds[0].circle(5.2, 23.5, 3, { h: 2 });
    addCar('sedan-a-hi', [.02, .24, .2], -9.5, 0, 21, .5); rope(-9.5, 21, 2.6, 3.4); worlds[0].circle(-9.5, 21, 3, { h: 1.5 });
    {
      const x = -5.5, z = -2.5 + 6, f = std({ color: 0xd1101a, roughness: .18, metalness: .35 }); // ko'prik yonida
      box(f, .55, .3, 3.4, x, .42, z); box(f, .34, .2, 1.3, x, .38, z + 2.2); box(f, 1.5, .26, 1.5, x, .36, z - .2); box(f, .42, .34, 1, x, .72, z - .75); box(black, .36, .16, .6, x, .63, z + .15); ball(white, .13, x, .8, z + .05);
      tube(black, [[x - .28, .62, z + .45], [x, .98, z + .35], [x + .28, .62, z + .45]], .035, false, 10);
      box(f, 1.9, .05, .42, x, .17, z + 2.85); for (const s of [-1, 1]) box(black, .05, .25, .5, x + s * .95, .26, z + 2.85);
      box(f, 1.1, .06, .34, x, .98, z - 1.85); box(black, 1.1, .05, .2, x, .82, z - 1.9); for (const s of [-1, 1]) box(f, .05, .55, .42, x + s * .55, .75, z - 1.85);
      for (const s of [-1, 1]) for (const [d, r, w] of [[1.95, .33, .32], [-1.45, .36, .42]]) { put(black, new THREE.CylinderGeometry(r, r, w, 22).rotateZ(PI / 2), x + s * .82, r, z + d); put(gold, new THREE.CylinderGeometry(r * .5, r * .5, w + .02, 12).rotateZ(PI / 2), x + s * .82, r, z + d); box(dark, .7, .05, .06, x + s * .45, r + .02, z + d); }
      rope(x, z + .3, 2, 3.6); worlds[0].box(x - 1.7, z - 2.9, x + 1.7, z + 3.4, { h: 1.2, cam: false });
    }

    // ---------- archa: yashil, qizil-oltin o'yinchoqlar, bantlar, yulduz, tepadan chiroq iplari ----------
    {
      const [tx, tz] = TREE, HT = 12.5, pine = [0x0f3d1f, 0x145228, 0x1b5e30];
      cyl(woodDark, .3, .45, 1.4, tx, .7, tz);
      for (let k = 0; k < 6500; k++) { const h = Math.pow(R(), 1.25), a = R() * PI * 2, tier = 1 - (h * 9 % 1) * .3, r = (3.5 * (1 - h) + .12) * tier * (.72 + R() * .3); needles.push({ x: tx + Math.cos(a) * r, y: 1 + h * HT, z: tz + Math.sin(a) * r, a, s: (1.2 - h * .55) * (.8 + R() * .5), color: pine[R() * 3 | 0] }); }
      const rad = (h) => (3.5 * (1 - h) + .12) * .98;
      for (let i = 0; i < 260; i++) { const h = R() * .93, a = R() * PI * 2, r = rad(h); ball([red, red, gold, gold, col(0xf1f3f8, .1, 1)][i % 5], .14 - h * .06, tx + Math.cos(a) * r, 1 + h * HT, tz + Math.sin(a) * r); }
      for (let i = 0; i < 300; i++) { const k = i / 300, a = k * PI * 17, r = rad(k * .95) + .05; bulbs.push([tx + Math.cos(a) * r, 1.3 + k * HT * .95, tz + Math.sin(a) * r]); }
      for (let i = 0; i < 16; i++) { const h = .12 + (i % 4) * .2, a = i * 2.4, r = rad(h) + .08, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r, y = 1 + h * HT; for (const e of [-1, 1]) ball(red, .2, x - Math.sin(a) * e * .2, y, z + Math.cos(a) * e * .2, 1, .6, .6); ball(velvet, .09, x, y, z); box(red, .08, .42, .08, x, y - .28, z); }
      const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + PI / 2, r = i % 2 ? .28 : .72; if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      put(bulb, new THREE.ExtrudeGeometry(star, { depth: .14, bevelEnabled: false }), tx, 1 + HT + .65, tz - .07);
      const wire = []; for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2, ex = Math.cos(a) * 7.4, ez = tz + Math.sin(a) * 10, ey = 2.95 * H; wire.push(tx, 1 + HT + .65, tz, ex, ey, ez); for (let k = .1; k < 1; k += .09) bulbs.push([tx + (ex - tx) * k, 1 + HT + .65 + (ey - HT - 1.65) * k, tz + (ez - tz) * k]); }
      const wg = keep(new THREE.BufferGeometry()); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); scene.add(new THREE.LineSegments(wg, keep(new THREE.LineBasicMaterial({ color: 0xbfc8d8, transparent: true, opacity: .35 }))));
      // tagida oltin arkalar va sovg'alar
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2, x = tx + Math.cos(a) * 3.9, z = tz + Math.sin(a) * 3.9, ux = -Math.sin(a), uz = Math.cos(a), pts = []; for (let k = 0; k <= 10; k++) { const t = PI * k / 10; pts.push([x - ux * Math.cos(t) * 1.1, .1 + Math.sin(t) * 1.25, z - uz * Math.cos(t) * 1.1]); } tube(gold, pts, .06, false, 20); for (const p of pts) bulbs.push(p); }
      for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2 + R() * .2, s = .35 + R() * .45, r = 2.9 + R() * .5, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r; box([red, gold, white, col(0x0f5132, .5)][i % 4], s, s, s, x, s / 2, z, a); box(i % 4 === 1 ? red : gold, s * .16, s + .02, s + .02, x, s / 2, z, a); ball(i % 4 === 1 ? red : gold, s * .14, x, s + .03, z); }
      worlds[0].circle(tx, tz, 4.3, { h: 14 });
    }

    // ---------- o'rindiqlar, tuvaklar, info stendlar, lift, kirish ----------
    const bench = col(0x9a6b41, .6);
    for (let l = 0; l < 4; l++) if (l !== 2) for (const s of [-1, 1]) for (const z of [-24, 0, 24]) {
      const x = s * 10.4, y = l * H; box(bench, .9, .12, 2.6, x, y + .48, z); box(dark, .7, .42, .12, x, y + .21, z - 1.1); box(dark, .7, .42, .12, x, y + .21, z + 1.1);
      cyl(white, .45, .34, .7, x, y + .35, z + 2.2); for (let k = 0; k < 90; k++) leaf(x + (R() - .5) * .9, y + .75 + R() * .9, z + 2.2 + (R() - .5) * .9, R() < .5 ? 0x2f6b2a : 0x4c8c34, 1.1);
      worlds[l].box(x - .5, z - 1.4, x + .5, z + 2.7, { h: 1, cam: false });
    }
    for (let l = 0; l < 4; l++) {
      const y = l * H;
      cyl(glass, 1.6, 1.6, H - .5, 12, y + (H - .5) / 2, 34.6, 24); for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; cyl(steel, .05, .05, H - .5, 12 + Math.cos(a) * 1.6, y + (H - .5) / 2, 34.6 + Math.sin(a) * 1.6, 6); }
      plate(label(`LIFT · ${l + 1}-QAVAT`, '#111', '#ffd76a'), 2.6, .5, 12, y + 3.3, 32.9, PI);
      box(dark, .9, 1.7, .12, -9, y + .85, 34); plate(tex(256, 512, (c) => { c.fillStyle = '#10182e'; c.fillRect(0, 0, 256, 512); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 30px ${S}`; c.fillText('TASHKENT CITY', 128, 50); c.fillText('MALL', 128, 86); c.font = `24px ${S}`; ['1 · butiklar', '2 · brendlar', '3 · food-court', '4 · kino, o\'yingoh'].forEach((t, k) => { c.fillStyle = k === l ? '#ffd76a' : '#9fb0d8'; c.fillText(k === l ? `▶ ${t}` : t, 128, 170 + k * 66); }); }), .8, 1.55, -9, y + .88, 33.93, PI);
    }
    for (let k = -3; k <= 3; k++) { box(glass, 1.5, 3.2, .04, k * 1.6, 1.6, Z - .45); box(steel, .08, 3.3, .1, k * 1.6 - .8, 1.65, Z - .45); }
    box(dark, 11.4, .6, .2, 0, 3.6, Z - .45); plate(label('CHIQISH', '#0b3d2e', '#fff'), 2.6, .5, 0, 3.6, Z - .57, PI);

    {
      const ads = [['TASHKENT CITY MALL', 'Muhtasham mavsum', 345], ['YANGI YIL', 'chegirmalar −50%', 150], ['CINEMATICA', 'IMAX · 4-qavat', 220], ['FOOD COURT', '3-qavat', 25]].map(([t, u, h]) => poster(t, u, h, false));
      let n = 0;
      for (let l = 0; l < 3; l++) for (const e of [-1, 1]) for (const x of l && e > 0 ? [-13, 0, 13] : [-13, 13]) {
        box(wood, 4.4, 4.1, .08, x, l * H + 2.35, e * (Z - .1));
        plate(ads[n++ % 4], 3.9, 3.6, x, l * H + 2.35, e * (Z - .16), e > 0 ? PI : 0);
      }
      // 4-qavat: qorong'i kino foyesi va o'yingoh
      const night = col(0x0c0d14, .85);
      box(night, SF * 2 - .3, .04, 10, 0, 4 * H - .47, -33); box(night, SF * 2 - .3, .04, 10, 0, 4 * H - .47, 33);
      box(night, SF * 2 - .3, H - .5, .1, 0, 3 * H + (H - .5) / 2, Z - .3);
    }

    // ---------- shimoliy devor: katta ekran (2-qavat balandligida) ----------
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const screen = keep(new THREE.CanvasTexture(cv)); screen.colorSpace = THREE.SRGBColorSpace;
    put(basic({ map: screen }), new THREE.PlaneGeometry(14, 7), 0, H * 1.55, -Z + .3); box(dark, 14.4, 7.4, .1, 0, H * 1.55, -Z + .2);

    // ---------- yig'ish ----------
    for (const [mat, list] of bins) {
      const mixed = list.some((g) => !g.index) && list.some((g) => g.index);
      const geos = mixed ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list;
      const g = mergeGeometries(geos); if (g) scene.add(new THREE.Mesh(keep(g), mat)); else console.warn('mall: birlashmadi');
      for (const q of new Set([...list, ...geos])) q.dispose();
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), C = new THREE.Color();
    const instanced = (geo, mat, items, set) => {
      const im = new THREE.InstancedMesh(keep(geo), mat, items.length); im.frustumCulled = false;
      items.forEach((it, i) => { set(it); im.setMatrixAt(i, M.compose(V, Q, Sc)); if (it.color !== undefined) im.setColorAt(i, C.set(it.color)); });
      scene.add(im); return im;
    };
    instanced(new THREE.CircleGeometry(.085, 5).scale(1, .62, 1), std({ roughness: .75, side: THREE.DoubleSide }), leaves, (p) => { V.set(p.x, p.y, p.z); Q.setFromEuler(E.set(R() * 3, R() * 6, R() * 3)); Sc.setScalar(p.s); });
    instanced(new THREE.ConeGeometry(.09, .46, 4), std({ roughness: .9 }), needles, (p) => { V.set(p.x, p.y, p.z); Q.setFromEuler(E.set(1.95 + (R() - .5) * .6, PI / 2 - p.a, 0, 'YXZ')); Sc.setScalar(p.s); });
    instanced(new THREE.BoxGeometry(.075, .98, .11), std({ color: 0xc07c3e, roughness: .42 }), slats, ([x, y, z, r]) => { V.set(x, y, z); Q.setFromEuler(E.set(0, r + PI / 2, 0)); Sc.setScalar(1); });
    const lamp = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(.045, 6, 5)), bulb, bulbs.length);
    bulbs.forEach((p, i) => lamp.setMatrixAt(i, M.makeTranslation(...p))); lamp.frustumCulled = false; scene.add(lamp);
    const shade = keep(shadowMaterial(shadowTexture(), .55)), quad = keep(flatQuad());
    for (const [x, z, sx, sz] of [[TREE[0], TREE[1], 10, 10], [MEDAL[0], MEDAL[1], 3.6, 7], [5.2, 23.5, 4, 6.4], [-9.5, 21, 4, 6.4], [-5.5, 3.8, 3.4, 6.4]]) { const m = new THREE.Mesh(quad, shade); m.position.set(x, .03, z); m.scale.set(sx, 1, sz); scene.add(m); }

    // ---------- odamlar ----------
    const crowd = buildPeople({ bare: true });
    for (let l = 0; l < 4; l++) for (const s of [-1, 1]) if (l !== 2) crowd.walkers([[s * 17.6, -35], [s * 17.6, 35], [s * 14.4, 35], [s * 14.4, -35]], l ? 6 : 8, { closed: true, y: l * H, off: .6 });
    crowd.walkers([[-8, 33], [8, 33], [8, 29], [-8, 29]], 4, { closed: true, off: .5 });
    crowd.walkers([[17.6, -35], [17.6, 35], [12.8, 35], [12.8, -35]], 3, { closed: true, y: 2 * H, off: .4 });
    const face = (x, z, tx2, tz2) => Math.atan2(tx2 - x, tz2 - z);
    for (const [x, z, id] of [[-5, 16.5, 'woman-text'], [4.9, 15.5, 'girl'], [4.2, 16.4, 'man-casual']]) crowd.person(id, { x, z, ry: face(x, z, TREE[0], TREE[1]) });
    for (const [x, z, id] of [[3.3, -13, 'man-suit'], [-3, -20.5, 'man-casual'], [8, 20, 'woman-stand'], [-6.6, 2, 'girl']]) crowd.person(id, { x, z, ry: face(x, z, x < -5 ? -5.5 : MEDAL[0], x < -5 ? 3.5 : MEDAL[1]) });
    for (const [x, z, ry] of [[-3.5, 36, PI], [3.5, 36, PI], [2.8, -12, -PI / 2]]) crowd.person('doorman', { x, z, ry, tint: .3 });
    for (const [id, x, y, z, ry] of people) crowd.person(id, { x, y, z, ry });
    seats.slice(0, 26).forEach((s, i) => crowd.person(['man-casual', 'girl', 'man-suit', 'woman-sit'][i % 4], { ...s, clip: 'sit' }));
    scene.add(crowd.group);

    const drawScreen = (t) => {
      const x = cv.getContext('2d'), k = Math.floor(t / 4) % 3, g = x.createLinearGradient(0, 0, 1024, 512);
      g.addColorStop(0, ['#7a0f24', '#0d2c6b', '#0e4b36'][k]); g.addColorStop(1, '#140a20'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${.3 + (i % 5) * .12})`; x.fillRect((i * 173) % 1024, (i * 97 + t * (30 + i % 4 * 14)) % 512, 4, 4); }
      x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = `700 76px ${SERIF}`; x.fillText(['TASHKENT CITY MALL', 'Muhtasham mavsum 🎄', 'Yangi yil muborak!'][k], 512, 270, 980);
      x.font = `38px ${S}`; x.fillText(['Toshkent markazida', 'Bayram chegirmalari', '2027'][k], 512, 350); screen.needsUpdate = true;
    };

    return {
      scene, env, shops, crowd, cars, drawScreen,
      animate(t) {
        Q.identity(); Sc.setScalar(1); let n = 0;
        for (let l = 0; l < 3; l++) for (const x of [ESC.up, ESC.down]) for (let i = 0; i < COUNT; i++) {
          let k = (i / COUNT + (t * .045) * (x === ESC.up ? 1 : -1)) % 1; if (k < 0) k += 1;
          steps.setMatrixAt(n++, M.compose(V.set(x, l * H + k * H - .12, ESC.z0 - k * run), Q, Sc));
        }
        steps.instanceMatrix.needsUpdate = true;
      },
      dispose() { for (const c of cars) c.dispose(); for (const x of own) x.dispose(); scene.clear(); },
    };
  }

  function setLevel(l) { level = l; area.world = worlds[l]; }
  function startRide(up) { ride = { t: 0, up, from: up ? level : level - 1 }; game.player.anim = 'idle'; game.sound.play('click'); }
  async function lift() {
    const l = await game.ui.choose('Qaysi qavat?', ['1-qavat: butiklar, archa, mashinalar', '2-qavat: brendlar, BYD', '3-qavat: food-court', "4-qavat: Cinematica va o'yingoh"].map((text, i) => ({ label: text, value: i, disabled: i === level })));
    if (l === null || l === undefined) return;
    await game.ui.fade(true); setLevel(l); game.player.place(12, l * H, 31.5, PI); game.sound.play('ding'); game.ui.fade(false);
  }

  const area = {
    scene: null,
    world: worlds[0],
    ground: () => (ride ? ride.y : level * H),
    step: 'tile',
    speed: { walk: 2.2, run: 5.4 },
    camera: { dist: 4.2, pivot: 1.6, eye: 1.62, pitch: .06, ceiling: (x, z) => (inVoid(level + 1, x, z) && level < 3 ? TOP - 1 : level * H + 4.6), box: { minX: -SF + .4, maxX: SF - .4, minZ: -Z + .7, maxZ: Z - .7 } },
    env: () => built?.env,
    envIntensity: .7,
    view: () => ({ scene: built?.scene, near: .1, inside: 1, room: { exposure: .95 } }),
    fov: (aspect) => (aspect > 1 ? 64 : 76),
    get level() { return level; },
    setLevel,
    get shops() { return built?.shops; },
    async enter() {
      built ||= build(); this.scene = built.scene; ride = null; setLevel(0);
      game.player.place(0, 0, Z - 3, PI);
      game.host.toast('Tashkent City Mall');
    },
    exit() { ride = null; game.player.anim = null; },
    dispose() { built?.dispose(); built = null; this.scene = null; shop.dispose(); },
    update(dt, t) {
      if (!built) return;
      clock += dt; built.animate(clock);
      if (Math.floor(clock * 4) !== drawn) { drawn = Math.floor(clock * 4); built.drawScreen(clock); }
      built.crowd.update(dt, game.host.camera);
      if (!ride) return;
      ride.t += dt / 7;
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
        ...(near ? [{ id: 'shop', label: `${near.title}: ${level === 2 ? 'buyurtma' : 'xarid'}`, x: near.x, z: near.z, radius: 4, run: () => shop.open(near.name) }] : []),
        ...(level < 3 ? [{ id: 'esc-up', label: `Eskalator: ${level + 2}-qavatga`, x: ESC.up, z: ESC.z0 + .7, radius: 2.2, run: () => startRide(true) }] : []),
        ...(level > 0 ? [{ id: 'esc-down', label: `Eskalator: ${level}-qavatga`, x: ESC.down, z: ESC.z1 - .7, radius: 2.2, run: () => startRide(false) }] : []),
        { id: 'mall-lift', label: 'Lift: qavat tanlash', x: 12, z: 33, radius: 3, run: lift },
        ...(level === 0 ? [{ id: 'mall-exit', label: "Ko'chaga chiqish", x: 0, z: Z - 1.5, radius: 3.2, run: () => game.go('street') }] : []),
      ];
    },
  };
  return area;
}
