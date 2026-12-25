// Foye jihozlari (entrance.js dagi marmar foye ustiga): qo'ng'iroq, chamadonlar, yuk aravasi, choy stoli, meva,
// xaritalar javoni, soat, kalit taxtasi, yozuvlar. Hammasi protsedurali: fayl yuklanmaydi.
// Lobbidan chiqilganda dispose() bilan to'liq o'chiriladi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { patch, shadowTexture, shadowMaterial, flatQuad } from '../exterior/shared.js';
import { BRAND, rng } from '../config.js';
import { LOBBY } from './world.js';

const F = LOBBY.floor, TOP = LOBBY.desk.top;
const V2 = (x, y) => new THREE.Vector2(x, y);
// foyedagi yorug'lik manbalari (entrance.js bilan bir xil): [x, y, z, kuch, radius]
const LIGHTS = [[-7, 5.2, 37.5, 1.0, 3.2], [7, 5.2, 37.5, 1.0, 3.2], [0, 5.3, 39, 1.25, 4], [-11, 5.2, 41, .55, 2.5], [11, 5.2, 41, .55, 2.5], [0, 2.2, 34.4, .8, 2.2]];

/** yorug'likni vertex rangiga "pishirish"; lights = null bo'lsa oddiy yuqoridan soya (qo'ldagi buyumlar uchun) */
function paint(geo, color, amb = .34, lights = LIGHTS) {
  const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose();
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), col = new THREE.Color(color), v = new THREE.Vector3(), d = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i);
    let r, gg, b;
    if (lights) {
      r = amb; gg = amb * .92; b = amb * .84;
      for (const [lx, ly, lz, I, rad] of lights) { d.set(lx, ly, lz).sub(v); const q = d.lengthSq(); const k = I * (.35 + .65 * Math.max(0, d.normalize().dot(nn))) / (1 + q / (rad * rad)); r += k; gg += k * .82; b += k * .6; }
    } else { r = gg = b = .55 + .4 * Math.max(0, nn.y) + .2 * Math.max(0, nn.z); }
    c.set([r * col.r, gg * col.g, b * col.b], i * 3);
  }
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const rbox = (w, h, d, x, y, z, r = .05) => new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z);
const cyl = (rTop, rBot, h, x, y, z, seg = 16) => new THREE.CylinderGeometry(rTop, rBot, h, seg).translate(x, y + h / 2, z);
const ball = (r, x, y, z, seg = 12) => new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1)).translate(x, y, z);
const ring = (R, r, x, y, z) => new THREE.TorusGeometry(R, r, 6, 24).rotateX(Math.PI / 2).translate(x, y, z);
const lathe = (pts, x, y, z, seg = 18) => new THREE.LatheGeometry(pts.map(([a, b]) => V2(a, b)), seg).translate(x, y, z);

// ---------- buyumlar (stol ustida ham, qo'lda ham) ----------
const bowl = (x, y, z, r, h) => lathe([[.001, 0], [r * .45, 0], [r * .5, h * .15], [r * .85, h * .55], [r, h], [r * .92, h], [r * .78, h * .55], [.001, h * .3]], x, y, z);
/** [geometriya, rang] juftliklari; (x,y,z) - buyum ostining markazi */
const PARTS = {
  tea: (x, y, z) => [[bowl(x, y, z, .055, .055), 0xe8eef2], [ring(.052, .004, x, y + .05, z), 0x1f4f9c], [cyl(.045, .045, .004, x, y + .04, z), 0x9a6a1c]],
  coffee: (x, y, z) => [[cyl(.065, .06, .008, x, y, z), 0xf2efe8], [cyl(.038, .03, .065, x, y + .008, z), 0xf2efe8], [cyl(.033, .033, .003, x, y + .072, z), 0x3a1d0c], [new THREE.TorusGeometry(.018, .006, 6, 12).translate(x + .045, y + .042, z), 0xf2efe8]],
  plov: (x, y, z) => [[cyl(.13, .09, .022, x, y, z, 24), 0xeae6dc], [ring(.122, .006, x, y + .022, z), 0x1f4f9c], [new THREE.SphereGeometry(.088, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .5, 1).translate(x, y + .02, z), 0xd89a2b],
    ...[[0, 0], [.035, .02], [-.03, -.025], [-.02, .035]].map(([a, b]) => [rbox(.026, .018, .022, x + a, y + .06 - (a || b ? .008 : 0), z + b, .006), 0x6a2f14]),
    ...[[.05, -.03], [-.055, .01], [.01, -.055]].map(([a, b]) => [box(.035, .006, .007, x + a, y + .045, z + b), 0xe06a18])],
  fruit: (x, y, z) => [[bowl(x, y, z, .11, .05), 0xb8894a], [ball(.04, x - .035, y + .055, z), 0xb3121a], [ball(.038, x + .04, y + .052, z - .01), 0x7fae2c], [ball(.036, x, y + .05, z + .042), 0xe8861c], [ball(.02, x + .005, y + .09, z), 0x4a1e5a], [ball(.02, x + .025, y + .085, z + .02), 0x5a2a6a]],
  apple: (x, y, z) => [[new THREE.SphereGeometry(.04, 16, 12).scale(1, .94, 1).translate(x, y + .037, z), 0xb3121a], [cyl(.004, .003, .022, x, y + .07, z, 5), 0x4a2a12], [new THREE.SphereGeometry(.014, 8, 6).scale(1, .25, .6).translate(x + .014, y + .085, z), 0x3f7a22]],
  map: (x, y, z) => [[box(.1, .15, .005, x, y + .075, z), 0xf0e6d0], [box(.084, .05, .006, x, y + .1, z), 0x5f9a5a], [box(.084, .02, .0062, x, y + .065, z), 0x3f7fc0], [box(.007, .13, .0066, x + .012, y + .075, z), 0xc0562c], [box(.022, .022, .007, x - .022, y + .034, z), 0x8a2430]],
};
export const ITEMS = {
  tea: { label: 'Bir piyola choy', use: 'Choy ichish', done: "Xushbo'y ko'k choy. Charchoq chiqdi!" },
  coffee: { label: 'Qahva', use: 'Qahva ichish', done: 'Qahva ichildi. Tetiklashdingiz!' },
  plov: { label: 'Osh', use: 'Osh yeyish', done: 'Osh tugadi. Juda mazali edi!' },
  fruit: { label: 'Meva kosasi', use: 'Meva yeyish', done: 'Mevalar yeyildi. Shirin ekan!' },
  apple: { label: 'Olma', use: 'Olmani yeyish', done: 'Qarsildoq olma yeyildi.' },
  map: { label: 'Shahar xaritasi' },
};
/** qo'lga olinadigan yangi nusxa (core dispose qiladi) */
export function makeItem(id) {
  const parts = PARTS[id](0, 0, 0).map(([g, c]) => paint(g, c, 0, null));
  const g = mergeGeometries(parts); parts.forEach((p) => p.dispose());
  // kaft o'rtasidan sal oldinroq: barmoqlar ustida ko'rinadi
  g.translate(0, id === 'map' ? -.07 : -.02, id === 'plov' || id === 'fruit' ? .08 : .035);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

// ---------- kanvas yozuvlar ----------
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const serif = 'Marcellus, Georgia, serif', sans = '"Instrument Sans Variable", sans-serif';
function plate(x, w, h, lines) {
  x.fillStyle = '#17120e'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a15e'; x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16);
  for (const [text, y, size, color = '#f0d7a4', font = serif] of lines) { x.fillStyle = color; x.font = `${size}px ${font}`; x.fillText(text, w / 2, y, w - 34); }
}

export function buildLobby() {
  const group = new THREE.Group(); group.name = 'foye-jihozlari';
  const baked = [], brass = [], shadows = [], textures = [], materials = [];
  const P = (list) => { for (const [g, c, amb] of list) baked.push(paint(g, c, amb)); };
  const B = (...g) => brass.push(...g);
  const shadow = (x, z, w, d, y = F + .008) => shadows.push(flatQuad().scale(w, 1, d).translate(x, y, z));
  const mat = (m, key, envK) => { materials.push(m); return patch(m, { key: 'rc' + key, emiK: .7, envK }); };
  const brassM = mat(new THREE.MeshStandardMaterial({ color: 0xd2a75c, roughness: .24, metalness: .95, emissive: 0x2c1c05 }), 'brass', 1.7);
  const bakedM = mat(new THREE.MeshBasicMaterial({ vertexColors: true }), 'baked');
  const sign = (tex, w, h, x, y, z, ry = 0, opts = {}) => {
    textures.push(tex);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(new THREE.MeshBasicMaterial({ map: tex, color: 0xdcd4c8, ...opts }), 'sign' + (opts.transparent ? 't' : '')));
    m.position.set(x, y, z); m.rotation.y = ry; group.add(m); return m;
  };

  // ---------- pol naqshi (sakkiz qirrali yulduz) ----------
  {
    const t = canvas(512, 512, (x) => {
      x.translate(256, 256);
      const star = (R, r, fill) => { x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = i % 2 ? r : R; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fillStyle = fill; x.fill(); };
      const disc = (r, fill) => { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = fill; x.fill(); };
      disc(254, '#8a6a3c'); disc(240, '#d8c7a8'); disc(222, '#3a2a20'); disc(214, '#c9b28c');
      star(212, 150, '#5c2026'); star(168, 122, '#d8c7a8'); disc(112, '#8a6a3c'); star(108, 64, '#24344a'); disc(52, '#d8c7a8'); star(48, 26, '#8a6a3c');
    });
    const m = sign(t, 3.2, 3.2, 0, F + .003, 39.15, 0, { transparent: true, alphaTest: .5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, color: 0xb8ad9c });
    m.rotation.x = -Math.PI / 2;
  }

  // ---------- qabulxona stoli ustida ----------
  // mehmonlar daftari va ruchka
  P([[box(.34, .02, .25, -.38, TOP + .01, 35.76), 0x5a1d22], [box(.15, .006, .22, -.46, TOP + .023, 35.76), 0xf3ead8], [box(.15, .006, .22, -.3, TOP + .023, 35.76), 0xf3ead8], [box(.16, .008, .008, -.2, TOP + .034, 35.84), 0x10131c]]);
  // gul vazasi
  { const x = -1.9, z = 35.27, R = rng(7);
    P([[lathe([[.001, 0], [.07, 0], [.11, .08], [.1, .17], [.045, .27], [.065, .33], [.001, .31]], x, TOP, z), 0x2a5a8a]]);
    for (let i = 0; i < 16; i++) { const a = R() * 7, r = R() * .15, y = TOP + .38 + R() * .2;
      P([[cyl(.004, .004, y - TOP - .28, x + Math.cos(a) * r * .4, TOP + .28, z + Math.sin(a) * r * .4, 4), 0x2f5a26], [ball(.032 + R() * .018, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 8), [0xf4ecd8, 0xc92a3c, 0xf2a0b4, 0xf4ecd8][i % 4]], [new THREE.SphereGeometry(.045, 6, 4).scale(1, .2, .5).rotateY(a).translate(x + Math.cos(a) * r * .9, y - .07, z + Math.sin(a) * r * .9), 0x3d6e2c]]);
    }
  }
  // old devordagi "QABULXONA" yozuvi
  sign(canvas(512, 112, (x, w, h) => plate(x, w, h, [['QABULXONA', 60, 58]])), 1.15, .25, 0, .93, 35.985);
  // qo'ng'iroq: yog'och taglik, jez gumbaz, tugmacha
  const bell = new THREE.Group(); bell.position.set(.72, TOP, 35.86);
  {
    const base = new THREE.Mesh(paint(cyl(.085, .09, .022, .72, TOP, 35.86, 24), 0x2a160c), bakedM); base.geometry.translate(-.72, -TOP, -35.86);
    const dome = new THREE.Mesh(mergeGeometries([new THREE.SphereGeometry(.068, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .85, 1).translate(0, .024, 0), ring(.068, .006, 0, .026, 0)]), brassM);
    const knob = new THREE.Mesh(mergeGeometries([cyl(.008, .008, .022, 0, .08, 0, 8), ball(.015, 0, .106, 0, 10)]), brassM);
    bell.add(base, dome, knob); group.add(bell); shadow(.72, 35.86, .24, .24, TOP + .003);
    bell.userData = { dome, knob };
  }

  // ---------- orqa devor: soat va kalit taxtasi ----------
  const zb = LOBBY.minZ;
  const clock = new THREE.Group(); clock.position.set(3.05, 2.75, zb + .11);
  {
    sign(canvas(256, 256, (x) => {
      x.fillStyle = '#f2ead8'; x.beginPath(); x.arc(128, 128, 122, 0, 7); x.fill(); x.lineWidth = 10; x.strokeStyle = '#9a7434'; x.stroke();
      x.fillStyle = '#2a1c10'; x.font = `26px ${serif}`;
      for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; x.fillText(String(i), 128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); }
      x.font = `16px ${serif}`; x.fillText('TOSHKENT', 128, 170);
    }), .8, .8, 3.05, 2.75, zb + .09, 0, { transparent: true, alphaTest: .5 });
    const hand = (w, len, z, color) => { const g = paint(box(w, len, .006, 0, len / 2 - len * .12, 0).translate(3.05, 2.75, zb + .11), color); g.translate(-3.05, -2.75, -zb - .11); const m = new THREE.Mesh(g, bakedM); m.position.z = z; clock.add(m); return m; };
    clock.userData = { h: hand(.026, .24, 0, 0x14100c), m: hand(.018, .34, .006, 0x14100c), s: hand(.007, .36, .012, 0x8a1a1a) };
    B(new THREE.TorusGeometry(.405, .022, 8, 48).translate(3.05, 2.75, zb + .1), ball(.022, 3.05, 2.75, zb + .14));
    group.add(clock);
  }
  sign(canvas(320, 256, (x, w) => {
    x.fillStyle = '#3c2414'; x.fillRect(0, 0, w, 256); x.strokeStyle = '#b08a4a'; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, 244);
    x.fillStyle = '#e8cf98'; x.font = `26px ${serif}`; x.fillText('XONA KALITLARI', w / 2, 32);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
      const px = 36 + c * 50, py = 70 + r * 62; x.fillStyle = '#d9b46c'; x.fillRect(px - 2, py - 6, 4, 8);
      if ((r * 6 + c) % 5 !== 2) { x.strokeStyle = '#d9b46c'; x.lineWidth = 3; x.beginPath(); x.arc(px, py + 10, 7, 0, 7); x.moveTo(px, py + 17); x.lineTo(px, py + 30); x.lineTo(px + 6, py + 30); x.stroke(); }
      x.fillStyle = '#f0e0c0'; x.font = `13px ${sans}`; x.fillText(`${(r * 7 + c * 1 + 2)}01`, px, py + 44);
    }
  }), 1.15, .92, -3.05, 2.2, zb + .1);

  // ---------- chamadonlar ----------
  const suitcase = (x, z, ry, w, h, d, color, y = F, handle = true) => {
    const at = (g) => g.rotateY(ry).translate(x, y, z), wheel = .035;
    P([[at(rbox(w, h, d, 0, h / 2 + wheel * 2, 0, Math.min(w, d) * .2)), color, .3], [at(box(w * .06, h * .9, d + .012, -w * .22, h / 2 + wheel * 2, 0)), 0x14100e], [at(box(w * .06, h * .9, d + .012, w * .22, h / 2 + wheel * 2, 0)), 0x14100e]]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) P([[at(ball(wheel, a * w * .38, wheel, b * d * .3, 8)), 0x101012]]);
    if (handle) { const top = h + wheel * 2; for (const a of [-1, 1]) B(at(cyl(.008, .008, .2, a * w * .2, top - .02, 0, 6))); P([[at(rbox(w * .48, .032, .045, 0, top + .18, 0, .014)), 0x18120e]]); }
    else P([[at(rbox(w * .34, .035, .05, 0, h + wheel * 2 + .025, 0, .015)), 0x18120e]]);
  };
  // mehmon ayolning yonida
  suitcase(-3.62, 37.42, .5, .46, .62, .27, 0x7a1f2a); shadow(-3.62, 37.42, .75, .55);
  // yuk aravasi
  {
    const cx = -5.45, cz = 36.35, y = F + .2;
    B(rbox(1.2, .06, .7, cx, y, cz, .02));
    P([[box(1.12, .012, .62, cx, y + .036, cz), 0x6a1218]]);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) B(cyl(.018, .018, 1.35, cx + a * .56, y, cz + b * .3, 8));
      B(new THREE.TorusGeometry(.3, .018, 8, 20, Math.PI).rotateY(Math.PI / 2).translate(cx + a * .56, y + 1.35, cz));
    }
    B(cyl(.016, .016, 1.12, 0, -.56, 0, 8).rotateZ(Math.PI / 2).translate(cx, y + 1.65, cz));
    for (const a of [-1, 1]) for (const b of [-1, 1]) { P([[new THREE.CylinderGeometry(.085, .085, .05, 14).rotateX(Math.PI / 2).translate(cx + a * .48, F + .085, cz + b * .28), 0x141416]]); B(box(.03, .09, .08, cx + a * .48, y - .07, cz + b * .28)); }
    suitcase(cx - .22, cz + .02, .06, .56, .42, .34, 0x1c2f55, y + .01, false);
    suitcase(cx - .2, cz, -.08, .46, .2, .3, 0x6b4a2a, y + .5, false);
    suitcase(cx + .34, cz - .02, -.1, .3, .56, .26, 0x2c4a3a, y + .01, false);
    shadow(cx, cz, 1.7, 1.15);
  }

  // ---------- dumaloq stolchalar ----------
  const table = (x, z, r = .42, h = .74) => {
    P([[cyl(r, r, .045, x, F + h, z, 28), 0x4a2a16], [cyl(.035, .05, h, x, F, z, 10), 0x2a1a10], [cyl(r * .55, r * .62, .035, x, F, z, 20), 0x2a1a10]]);
    B(ring(r, .012, x, F + h + .035, z)); shadow(x, z, r * 2.6, r * 2.6);
    return F + h + .045;
  };
  // choy stoli: samovar, choynak, piyolalar
  {
    const x = -11.25, z = 37.05, y = table(x, z, .5);
    B(lathe([[.001, 0], [.11, 0], [.075, .05], [.13, .14], [.14, .28], [.09, .37], [.05, .39], [.07, .43], [.001, .45]], x - .18, y, z - .08), new THREE.TorusGeometry(.05, .009, 6, 14).translate(x - .34, y + .24, z - .08), new THREE.TorusGeometry(.05, .009, 6, 14).translate(x - .02, y + .24, z - .08), new THREE.CylinderGeometry(.012, .012, .09, 8).rotateX(Math.PI / 2).translate(x - .18, y + .12, z + .07));
    P([[lathe([[.001, 0], [.05, 0], [.085, .045], [.085, .085], [.04, .125], [.018, .14], [.001, .15]], x + .17, y, z - .05), 0xe8eef2], [ring(.086, .006, x + .17, y + .065, z - .05), 0x1f4f9c],
      [new THREE.CylinderGeometry(.009, .016, .11, 8).rotateZ(-.9).translate(x + .27, y + .08, z - .05), 0xe8eef2], [new THREE.TorusGeometry(.035, .008, 6, 12).translate(x + .07, y + .075, z - .05), 0xe8eef2]]);
    for (const [a, b] of [[.0, .26], [.15, .2], [.27, .1]]) P(PARTS.tea(x + a, y, z + b));
    sign(canvas(256, 96, (c, w, h) => plate(c, w, h, [['CHOY', 36, 40], ['marhamat', 70, 24, '#d9c49a', sans]])), .3, .11, x - .1, y + .065, z + .36);
  }
  // meva stoli
  {
    const x = 11.2, z = 37.45, y = table(x, z, .45);
    P([[bowl(x, y, z, .24, .1), 0xb8894a]]);
    const colors = [0xb3121a, 0x7fae2c, 0xe8861c, 0xb3121a, 0xd8b020, 0x7fae2c, 0xb3121a];
    colors.forEach((c, i) => { const a = i / 6 * Math.PI * 2, r = i === 6 ? 0 : .12; P([[ball(.055, x + Math.cos(a) * r, y + (i === 6 ? .15 : .09), z + Math.sin(a) * r), c, .4]]); });
  }
  // shahar xaritalari javoni (eshik yonida)
  {
    const x = -3.25, z = 42.3;
    B(cyl(.02, .02, 1.05, x, F, z, 8), cyl(.2, .23, .03, x, F, z, 20));
    P([[box(.5, .62, .04, x, F + .95, z), 0x3c2414]]);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const bx = x - .15 + c * .15, by = F + .7 + r * .19; P([[box(.11, .15, .012, bx, by + .06, z - .03), [0xf0e6d0, 0x3f7fc0, 0x5f9a5a][(r + c) % 3], .5], [box(.08, .03, .014, bx, by + .095, z - .03), 0x8a2430, .5]]); }
    shadow(x, z, .6, .6);
    sign(canvas(256, 64, (c, w, h) => plate(c, w, h, [['SHAHAR XARITASI', 34, 26]])), .5, .125, x, F + 1.34, z - .025, Math.PI);
  }
  // ---------- yozuv ustunchalari ----------
  const easel = (x, z, ry, w, h, tex) => {
    B(cyl(.02, .02, 1.0, x, F, z, 8), cyl(.19, .22, .03, x, F, z, 20));
    P([[box(w + .04, h + .04, .03, 0, 0, 0).rotateY(ry).translate(x, F + 1 + h / 2, z), 0x2a1c10]]);
    sign(tex, w, h, x + Math.sin(ry) * .018, F + 1 + h / 2, z + Math.cos(ry) * .018, ry);
    shadow(x, z, .55, .55);
  };
  easel(3.25, 42.15, Math.PI, .62, .78, canvas(320, 400, (x, w, h) => plate(x, w, h, [['XUSH KELIBSIZ', 62, 36], [BRAND.name.toUpperCase(), 112, 46, '#ffe7bd'], ['Nonushta', 186, 30, '#d9c49a', sans], ['07:00 - 10:30', 222, 32], ['Wi-Fi: qabulxonada', 290, 24, '#d9c49a', sans], ['Choy: bepul', 328, 24, '#d9c49a', sans]])));
  easel(6.25, 34.7, 0, .6, .3, canvas(320, 160, (x, w, h) => plate(x, w, h, [['LIFT  →', 82, 62]])));

  // ---------- xona xizmati patnisi ----------
  const tray = new THREE.Group(); tray.position.set(-.85, TOP, 35.78); tray.visible = false; group.add(tray);
  let trayId = null;
  function setTray(id) {
    if (id === trayId) return; trayId = id;
    for (const m of [...tray.children]) { m.removeFromParent(); m.geometry.dispose(); }
    tray.visible = !!id; if (!id) return;
    const local = [[-.85, 2.2, 34.4, .8, 2.2]].map(([, ly, , I, r]) => [0, ly - TOP, -.9, I, r]).concat([[0, 4, 1.5, 1.1, 4]]);
    const parts = [paint(rbox(.36, .018, .26, 0, .01, 0, .008), 0xb9bcc2, .4, local), ...(PARTS[id]?.(0, .019, 0) || []).map(([g, c]) => paint(g, c, .4, local))];
    tray.add(new THREE.Mesh(mergeGeometries(parts), bakedM)); parts.forEach((p) => p.dispose());
  }

  // ---------- yig'ish ----------
  const merge = (list, m) => { if (!list.length) return; const gs = list.map((g) => (g.index ? g.toNonIndexed() : g)); group.add(new THREE.Mesh(mergeGeometries(gs), m)); gs.forEach((g) => g.dispose()); list.forEach((g) => g.dispose()); };
  merge(baked, bakedM); merge(brass, brassM);
  const shTex = shadowTexture(), shM = shadowMaterial(shTex, .6); textures.push(shTex); materials.push(shM); merge(shadows, shM);

  let ringT = 0;
  return {
    group,
    ringBell() { ringT = .6; },
    setTray,
    update(dt) {
      const { dome, knob } = bell.userData;
      if (ringT > 0) { ringT = Math.max(0, ringT - dt); const k = ringT / .6; dome.rotation.z = Math.sin(ringT * 70) * .09 * k; dome.rotation.x = Math.cos(ringT * 55) * .05 * k; knob.position.y = ringT > .45 ? -.012 : 0; }
      // haqiqiy vaqt (Toshkent, UTC+5)
      const now = Date.now() / 1000 + 5 * 3600, u = clock.userData, a = -Math.PI * 2;
      u.h.rotation.z = a * (now % 43200) / 43200; u.m.rotation.z = a * (now % 3600) / 3600; u.s.rotation.z = a * Math.floor(now % 60) / 60;
    },
    dispose() {
      setTray(null); group.removeFromParent();
      group.traverse((o) => o.geometry?.dispose());
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose(); // envMap umumiy: o'chirilmaydi
    },
  };
}
