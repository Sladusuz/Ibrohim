// 'nest' rejimi: Nest One minorasining ichi. 1-qavat lobbi, 2-4 qavatlar klub/SPA/fitnes (nestone.uz interyer
// renderlari bo'yicha), 5-51 qavatlar turar joy: yo'lak va xonadonlar (nestone.uz rejalari bo'yicha).
// Qavatlar bo'yicha joylashuv taxminiy - bunday ma'lumot ochiq e'lon qilinmagan.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { World } from './physics.js';
import { buildPeople } from '../exterior/people.js';
import { rng } from '../config.js';
import PLANS from './nest-plans.json';
import { APTS, floorTypes } from './nest-apts.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createPlay, JOBS } from './nest-play.js';

const PI = Math.PI, S = 'Arial, Helvetica, sans-serif', SERIF = 'Georgia, "Times New Roman", serif';
const FLOOR_NAMES = { 0: 'Ofis markazi', 1: 'Lobbi', 2: 'Nest Club: kino, o‘yinlar, karaoke', 3: 'SPA: hovuz, hammom, massaj', 4: 'Fitnes, pilates, yoga, lounge' };
const DIR = { n: PI, s: 0, e: PI / 2, w: -PI / 2 }; // yaw: 0 = +z (janub)

export default function createNest(game) {
  const P = game.player.position;
  let scene = null, env = null, view = null, level = 1, arriving = false, play = null;

  /** bir ko'rinish (qavat/xonadon) uchun quruvchi */
  function builder() {
    const group = new THREE.Group(), own = [], bins = new Map(), mats = new Map(), texs = new Map(), R = rng(311);
    const world = new World(4), actions = [], anim = [];
    const keep = (x) => { own.push(x); return x; };
    const canvas = (key, w, h, draw, repeat) => {
      if (texs.has(key)) return texs.get(key);
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat) t.repeat.set(...repeat);
      texs.set(key, t); return t;
    };
    const cached = (key, make) => { if (!mats.has(key)) mats.set(key, keep(make())); return mats.get(key); };
    const col = (hex, rough = .7, metal = 0, emissive = 0) => cached(`c${hex}|${rough}|${metal}|${emissive}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, emissive }));
    const glow = (hex, k = 1.6) => cached(`g${hex}|${k}`, () => { const m = new THREE.MeshBasicMaterial({ color: hex }); m.color.multiplyScalar(k); return m; });
    const glassM = () => cached('glass', () => new THREE.MeshStandardMaterial({ color: 0xcfe6f2, roughness: .05, metalness: .3, transparent: true, opacity: .18, depthWrite: false, side: THREE.DoubleSide }));
    const mapped = (key, map, o = {}) => cached(`m${key}`, () => new THREE.MeshStandardMaterial({ map, roughness: .6, ...o }));
    const put = (mat, geo) => { if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(geo.index ? geo.toNonIndexed() : geo); };
    const box = (mat, w, h, d, x, y, z, ry = 0) => { if (w <= 0 || h <= 0 || d <= 0) return; const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); put(mat, g); };
    /** yumaloq qirrali quti (yumshoq mebel) */
    const soft = (mat, w, h, d, x, y, z, ry = 0, r = .06) => { if (w <= .02 || h <= .02 || d <= .02) return box(mat, w, h, d, x, y, z, ry); const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - .005, h / 2 - .005, d / 2 - .005)); if (ry) g.rotateY(ry); g.translate(x, y, z); put(mat, g); };
    /** mebel ostidagi yumshoq soya */
    const contact = (x0, z0, x1, z1, y = .022) => {
      const map = canvas('contact', 128, 128, (c) => { c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 20; c.shadowOffsetX = 400; c.fillStyle = '#000'; c.fillRect(-400 + 24, 24, 80, 80); });
      const mat = cached('contact', () => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: .68, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      const g = new THREE.PlaneGeometry((x1 - x0) * 1.6 + .34, (z1 - z0) * 1.6 + .34); g.rotateX(-PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); put(mat, g);
    };
    const cyl = (mat, r0, r1, h, x, y, z, n = 18) => { const g = new THREE.CylinderGeometry(r0, r1, h, n); g.translate(x, y, z); put(mat, g); };
    const ball = (mat, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 12, 9); g.scale(sx, sy, sz); g.translate(x, y, z); put(mat, g); };
    /** tik tekislik; yaw - yuzi qaragan tomon */
    const plate = (mat, w, h, x, y, z, yaw) => { const g = new THREE.PlaneGeometry(w, h); g.rotateY(yaw); g.translate(x, y, z); put(mat, g); };
    const flat = (mat, w, d, x, y, z, ry = 0, uv = null) => {
      const g = new THREE.PlaneGeometry(w, d); g.rotateX(-PI / 2); if (ry) g.rotateY(ry); g.translate(x, y, z);
      if (uv) { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) / uv, p.getZ(i) / uv); }
      put(mat, g);
    };
    const solid = (x0, z0, x1, z1, h = 1, cam = false) => world.box(x0, z0, x1, z1, { h, cam });
    const basic = (key, map, transparent = false) => cached(`b${key}`, () => new THREE.MeshBasicMaterial({ map, transparent }));
    /** yozuv: tik (yaw) yoki polda (floor) */
    const text = (str, w, x, y, z, yaw, { color = '#fff', bg = null, font = S, floor = false } = {}) => {
      const key = `${str}|${color}|${bg}|${font}`;
      const map = canvas(`t${key}`, 512, 128, (c, W, H) => { if (bg) { c.fillStyle = bg; c.fillRect(0, 0, W, H); } c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 58px ${font}`; c.fillText(str, W / 2, H / 2 + 4, W - 20); });
      if (floor) flat(basic(key, map, !bg), w, w / 4, x, y, z); else plate(basic(key, map, !bg), w, w / 4, x, y, z, yaw);
    };

    // ---------- materiallar ----------
    /** tosh/beton: yumshoq dog'lar + ('h') gorizontal tolalar yoki ('v') ingichka tomirlar. rgb = "r,g,b" */
    const stoneTex = (key, base, rgb, tile = 0, amount = 60, kind = 'v') => canvas(key, 256, 256, (c, W, H) => {
      c.fillStyle = base; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 46; i++) {
        const x = R() * W, y = R() * H, r = 14 + R() * 46, tone = R() < .5 ? rgb : '255,252,246';
        for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); g.addColorStop(0, `rgba(${tone},.09)`); g.addColorStop(1, `rgba(${tone},0)`); c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); }
      }
      if (kind === 'h') for (let i = 0; i < amount * 4; i++) { const x = R() * W, y = R() * H, w = 18 + R() * 90, h = .5 + R() * 1.6; c.fillStyle = `rgba(${R() < .65 ? rgb : '255,250,240'},${.05 + R() * .12})`; c.fillRect(x, y, w, h); c.fillRect(x - W, y, w, h); }
      else for (let i = 0; i < amount / 6; i++) { c.strokeStyle = `rgba(${rgb},${.08 + R() * .14})`; c.lineWidth = .5 + R(); let x = R() * W, y = R() * H; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { const mx = x + 14 + R() * 30, my = y + (R() - .5) * 34; x = mx + 14 + R() * 30; y = my + (R() - .5) * 34; c.quadraticCurveTo(mx, my, x, y); } c.stroke(); }
      if (tile) { c.strokeStyle = 'rgba(0,0,0,.14)'; c.lineWidth = 1.5; for (let i = 0; i <= W; i += tile) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, H); c.moveTo(0, i); c.lineTo(W, i); c.stroke(); } }
    });
    /** archa (chevron) parket */
    const herring = () => mapped('herring', canvas('herring', 256, 256, (c) => {
      c.fillStyle = '#b3967c'; c.fillRect(0, 0, 256, 256);
      const tones = ['#c5a98f', '#b89a80', '#cdb39a', '#ad9076', '#bfa288'];
      for (let col2 = 0; col2 < 4; col2++) for (let row = -6; row < 16; row++) {
        const x = col2 * 64, y = row * 22, dir = col2 % 2 ? -1 : 1; c.fillStyle = tones[(row * 3 + col2 * 7 + 40) % 5];
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + 64, y + dir * 40); c.lineTo(x + 64, y + dir * 40 + 20); c.lineTo(x, y + 20); c.closePath(); c.fill(); c.strokeStyle = 'rgba(80,60,45,.5)'; c.lineWidth = 1; c.stroke();
      }
    }), { roughness: .42 });
    const tileM = () => mapped('tile', stoneTex('tile', '#e4e3e1', '130,130,138', 85, 26), { roughness: .34 });
    const walnut = () => mapped('walnut', canvas('walnut', 256, 256, (c) => { c.fillStyle = '#6a3e24'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${R() < .5 ? '40,20,10' : '150,95,55'},${.25 + R() * .3})`; c.fillRect(R() * 256, 0, 1 + R() * 5, 256); } }), { roughness: .35 });
    const travertine = () => mapped('trav', stoneTex('trav', '#c8b9a3', '120,98,72', 0, 90, 'h'), { roughness: .5 });
    const marbleFloor = () => mapped('marblef', stoneTex('marblef', '#aaa09a', '74,64,66', 128, 70), { roughness: .32 });
    const darkStone = () => mapped('dstone', stoneTex('dstone', '#4a4a4e', '190,190,200', 128, 50), { roughness: .38 });
    const stripeMarble = () => mapped('stripe', canvas('stripe', 256, 256, (c) => { c.fillStyle = '#e6e6e8'; c.fillRect(0, 0, 256, 256); c.save(); c.rotate(-.5); for (let i = -260; i < 420; i += 9 + R() * 16) { c.fillStyle = `rgba(90,95,105,${.15 + R() * .45})`; c.fillRect(-200, i, 700, 2 + R() * 7); } c.restore(); }), { roughness: .2 });
    const concrete = () => mapped('concrete', stoneTex('concrete', '#8b8784', '52,48,46', 0, 110, 'h'), { roughness: .8 });
    const fabric = (hex) => col(hex, .95);
    const velvet = () => fabric(0x1c2f66), greenV = () => fabric(0x6f9a70), creamF = () => fabric(0xd9c8bc), greyF = () => fabric(0x8d8a89), leather = () => col(0x232228, .38, .2, 0x0b0b0e), white = () => col(0xf1efec, .5), black = () => col(0x101012, .35, .3), steel = () => col(0xc4c8ce, .25, .9), gold = () => col(0xc9a25c, .3, .9);

    const b = { group, own, world, actions, anim, R, keep, canvas, cached, col, glow, glassM, mapped, basic, put, box, soft, contact, cyl, ball, plate, flat, solid, text, herring, tileM, walnut, travertine, marbleFloor, darkStone, stripeMarble, concrete, fabric, velvet, greenV, creamF, greyF, leather, white, black, steel, gold, stoneTex };

    b.finish = () => {
      for (const [mat, list] of bins) {
        for (const g of list) for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
        const g = mergeGeometries(list); if (g) group.add(new THREE.Mesh(keep(g), mat)); else console.warn('nest: birlashmadi');
        for (const q of list) q.dispose();
      }
    };
    b.dispose = () => { b.crowd?.group.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); if (o.isMesh) o.material.dispose(); }); for (const x of own) x.dispose(); group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); group.clear(); };
    return b;
  }

  // ---------- umumiy jihozlar ----------
  /** divan: r = [x0,z0,x1,z1], back = suyanchiq tomoni */
  function sofa(b, x0, z0, x1, z1, back, mat) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, horiz = back === 'n' || back === 's', len = horiz ? w : d, dep = horiz ? d : w, yaw = DIR[back];
    const at = (u, v) => (horiz ? [cx + u, cz + v * (back === 'n' ? -1 : 1)] : [cx + v * (back === 'w' ? -1 : 1), cz + u]); // v: orqaga musbat
    const part = (m, lu, h, lv, u, v, y) => { const [x, z] = at(u, v); b.soft(m, horiz ? lu : lv, h, horiz ? lv : lu, x, y, z, 0, .08); };
    part(mat, len, .3, dep, 0, 0, .23); const n = Math.max(1, Math.round(len / .8));
    for (let i = 0; i < n; i++) { const u = -len / 2 + (i + .5) * len / n; part(mat, len / n - .06, .14, dep - .26, u, -.1, .45); part(mat, len / n - .1, .38, .18, u, dep / 2 - .24, .68); }
    part(mat, len, .46, .18, 0, dep / 2 - .09, .6); for (const s of [-1, 1]) part(mat, .14, .28, dep, s * (len / 2 - .07), 0, .5);
    for (const s of [-1, 1]) for (const t of [-1, 1]) part(b.black(), .05, .08, .05, s * (len / 2 - .1), t * (dep / 2 - .1), .04);
    b.solid(x0, z0, x1, z1, .9); b.contact(x0, z0, x1, z1); return yaw;
  }
  function chair(b, cx, cz, back, mat, leg) {
    const [dx, dz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[back];
    b.soft(mat, .46, .09, .46, cx, .46, cz, 0, .035); b.soft(mat, dz ? .46 : .08, .42, dz ? .08 : .46, cx + dx * .22, .71, cz + dz * .22, 0, .035); b.contact(cx - .24, cz - .24, cx + .24, cz + .24);
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(leg, .035, .42, .035, cx + s * .19, .21, cz + t * .19);
  }
  function armchair(b, cx, cz, r, back, mat) {
    const [dx, dz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[back];
    b.cyl(mat, r * .95, r * .85, .3, cx, .3, cz, 20); b.cyl(b.gold(), r * .55, r * .65, .08, cx, .08, cz, 20);
    for (let i = -4; i <= 4; i++) { const a = Math.atan2(dx, dz) + i * .34; b.box(mat, r * .42, .46 - Math.abs(i) * .025, .12, cx + Math.sin(a) * r * .86, .66, cz + Math.cos(a) * r * .86, a); }
  }
  function bed(b, x0, z0, x1, z1, head) {
    const horiz = head === 'e' || head === 'w', cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, len = horiz ? x1 - x0 : z1 - z0, wid = horiz ? z1 - z0 : x1 - x0, s = head === 'e' || head === 's' ? 1 : -1;
    const part = (m, l, h, w, u, v, y) => b.soft(m, horiz ? l : w, h, horiz ? w : l, cx + (horiz ? u * s : v), y, cz + (horiz ? v : u * s), 0, .07);
    part(b.walnut(), len, .24, wid, 0, 0, .18); part(b.white(), len - .06, .22, wid - .08, -.02, 0, .41);
    part(b.fabric(0x8a6a3a), len * .34, .05, wid - .04, -len * .2, 0, .54); part(b.fabric(0xd8c3b0), len * .2, .05, wid - .04, -len * .39, 0, .55);
    const n = wid > 1.3 ? 2 : 1; for (let i = 0; i < n; i++) part(b.white(), .42, .14, wid / n - .14, len / 2 - .36, (i - (n - 1) / 2) * wid / n, .59);
    part(b.fabric(0xb7a393), .12, 1.05, wid + .12, len / 2 - .02, 0, .6);
    b.solid(x0, z0, x1, z1, .7); b.contact(x0, z0, x1, z1);
  }
  function table(b, x0, z0, x1, z1, mat, h = .76) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    b.box(mat, w, .05, d, cx, h, cz); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(b.gold(), .05, h - .02, .05, cx + s * (w / 2 - .08), h / 2 - .01, cz + t * (d / 2 - .08));
    b.solid(x0, z0, x1, z1, h); b.contact(x0, z0, x1, z1);
  }
  function roundTable(b, x0, z0, x1, z1, mat, h) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rx = (x1 - x0) / 2, rz = (z1 - z0) / 2, r = Math.max(rx, rz);
    const g = new THREE.CylinderGeometry(r, r, .045, 28); g.scale(rx / r, 1, rz / r); g.translate(cx, h, cz); b.put(mat, g);
    b.cyl(b.gold(), .03, .03, h, cx, h / 2, cz, 8); b.cyl(b.gold(), r * .5, r * .55, .03, cx, .02, cz, 20); b.contact(x0, z0, x1, z1);
  }
  function plant(b, x, z, h = 1.2, olive = false) {
    b.cyl(b.col(olive ? 0x2a2a2e : 0xe9e4da, .5), .28, .2, .5, x, .25, z);
    if (olive) for (let k = -1; k <= 1; k++) b.box(b.col(0x6d5844, .9), .06, h * .7, .06, x + k * .07, .5 + h * .33, z, k);
    for (let i = 0; i < (olive ? 150 : 90); i++) { const a = b.R() * PI * 2, r = Math.sqrt(b.R()) * (olive ? .55 : .32); b.box(b.col(olive ? (i % 3 ? 0x8a9a78 : 0x6d7d5c) : (i % 3 ? 0x2f6b2a : 0x4c8c34), .9), .13, .018, .06, x + Math.cos(a) * r, (olive ? .6 + h * .6 : .55) + (b.R() - .3) * (olive ? .7 : h * .7), z + Math.sin(a) * r, a); }
    b.solid(x - .28, z - .28, x + .28, z + .28, h); b.contact(x - .3, z - .3, x + .3, z + .3);
  }
  /** devor (to'qnashuv bilan). Old/orqa yuzlariga material */
  function wall(b, x0, z0, x1, z1, h, mat) {
    const horiz = Math.abs(x1 - x0) >= Math.abs(z1 - z0), t = .18;
    const bx0 = horiz ? Math.min(x0, x1) : x0 - t / 2, bx1 = horiz ? Math.max(x0, x1) : x0 + t / 2, bz0 = horiz ? z0 - t / 2 : Math.min(z0, z1), bz1 = horiz ? z0 + t / 2 : Math.max(z0, z1);
    const g = new THREE.BoxGeometry(bx1 - bx0, h, bz1 - bz0); g.translate((bx0 + bx1) / 2, h / 2, (bz0 + bz1) / 2);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i)) / 2.4, p.getY(i) / 2.4);
    b.put(mat, g); b.solid(bx0, bz0, bx1, bz1, h, true);
  }
  function door(b, x, z, yaw, label, color = '#e7c678') {
    b.box(b.walnut(), 1.06, 2.34, .08, x, 1.17, z, yaw); b.box(b.black(), 1.18, .08, .12, x, 2.39, z, yaw);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    b.box(b.gold(), .04, .5, .05, x + fx * .07 + rx * .36, 1.1, z + fz * .07 + rz * .36, yaw);
    b.text(label, 1.3, x + fx * .1, 2.62, z + fz * .1, yaw, { color });
  }
  function liftDoors(b, x, z, yaw) {
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const k of [-1, 1]) { b.box(b.steel(), 1.1, 2.4, .06, x + rx * k * .58, 1.2, z + rz * k * .58, yaw); b.box(b.black(), .02, 2.4, .08, x + rx * k * .58, 1.2, z + rz * k * .58, yaw); }
    b.box(b.black(), 2.6, .3, .1, x, 2.56, z, yaw); b.text(`▲▼  ${level || 'Ofis'}`, 1.1, x + fx * .08, 2.56, z + fz * .08, yaw, { color: '#ffd76a' });
    b.box(b.gold(), .14, .34, .05, x + rx * 1.45 + fx * .03, 1.2, z + rz * 1.45 + fz * .03, yaw);
  }
  /** kechki shahar: deraza ortidagi manzara (qavat balandligiga qarab) */
  function cityOutside(b, floor, radius) {
    const map = b.canvas('sky', 1024, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#1a2c5c'); g.addColorStop(.45, '#8a6a9a'); g.addColorStop(.56, '#e8a574'); g.addColorStop(.6, '#2b2c44'); g.addColorStop(1, '#10121e'); c.fillStyle = g; c.fillRect(0, 0, 1024, 256);
      for (let i = 0; i < 170; i++) { const w = 6 + b.R() * 26, h = 6 + b.R() * b.R() * 70, x = b.R() * 1024, y = 152 + b.R() * 14; c.fillStyle = `rgb(${28 + b.R() * 30},${30 + b.R() * 30},${52 + b.R() * 40})`; c.fillRect(x, y - h, w, h + 90); c.fillStyle = '#ffd99a'; for (let k = 0; k < h * w / 46; k++) c.fillRect(x + 2 + b.R() * (w - 4), y - h + 2 + b.R() * h, 1.6, 2); }
      for (let i = 0; i < 900; i++) { c.fillStyle = b.R() < .7 ? '#ffb45a' : '#dfe9ff'; c.fillRect(b.R() * 1024, 165 + b.R() * 90, 2, 1.6); }
    });
    const cylM = b.cached('skyM', () => new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false }));
    const g = b.keep(new THREE.CylinderGeometry(radius, radius, radius * 1.3, 48, 1, true)), m = new THREE.Mesh(g, cylM); m.position.y = 1.5 - radius * .06; b.group.add(m);
    const ground = b.canvas('gnd', 512, 512, (c) => { c.fillStyle = '#131520'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 20; i++) { c.fillStyle = 'rgba(255,170,80,.55)'; c.fillRect(b.R() * 512, 0, 2, 512); c.fillRect(0, b.R() * 512, 512, 2); } for (let i = 0; i < 2600; i++) { c.fillStyle = b.R() < .7 ? '#ffc476' : '#cfe0ff'; c.fillRect(b.R() * 512, b.R() * 512, 2, 2); } }, [3, 3]);
    const gm = new THREE.Mesh(b.keep(new THREE.CircleGeometry(radius, 40).rotateX(-PI / 2)), b.cached('gndM', () => new THREE.MeshBasicMaterial({ map: ground })));
    gm.position.y = -Math.min(radius * .7, 14 + floor * 1.2); b.group.add(gm);
  }
  function crowdOf(b, list) {
    if (!list.length) return;
    const crowd = buildPeople({ bare: true });
    for (const [id, x, z, ry, clip, y] of list) crowd.person(id, { x, z, ry, y: y || 0, ...(clip ? { clip } : {}) });
    b.group.add(crowd.group); b.crowd = crowd;
  }
  /** to'rtburchak zal: pol, ship (ko'rinishga qarab), tashqi devorlar; shimolda derazali devor ixtiyoriy */
  function hall(b, x0, z0, x1, z1, H, { floorM, wallM, ceilM = null, windows = '', hole = null }) {
    const parts = hole ? [[x0, z0, x1, hole[1]], [x0, hole[3], x1, z1], [x0, hole[1], hole[0], hole[3]], [hole[2], hole[1], x1, hole[3]]] : [[x0, z0, x1, z1]];
    for (const [a, c, d, e] of parts) b.flat(floorM, d - a, e - c, (a + d) / 2, 0, (c + e) / 2, 0, 2.4);
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(PI / 2); g.translate((x0 + x1) / 2, H, (z0 + z1) / 2); b.put(ceilM || b.col(0x17161a, .9), g);
    for (const [side, a, c, d, e] of [['n', x0, z0, x1, z0], ['s', x0, z1, x1, z1], ['w', x0, z0, x0, z1], ['e', x1, z0, x1, z1]]) {
      if (!windows.includes(side)) { wall(b, a, c, d, e, H, wallM); continue; }
      const horiz = c === e, len = horiz ? d - a : e - c, n = Math.round(len / 2);
      b.box(b.glassM(), horiz ? len : .05, H, horiz ? .05 : len, (a + d) / 2, H / 2, (c + e) / 2);
      for (let i = 0; i <= n; i++) b.box(b.black(), .08, H, .1, horiz ? a + i * len / n : a, H / 2, horiz ? c : c + i * len / n);
      for (const y of [.04, H - .04]) b.box(b.black(), horiz ? len : .1, .08, horiz ? .1 : len, (a + d) / 2, y, (c + e) / 2);
      b.solid(horiz ? a : a - .1, horiz ? c - .1 : c, horiz ? d : a + .1, horiz ? c + .1 : e, H, true);
    }
  }
  /** shiftdagi yulduzlar */
  function stars(b, x0, z0, x1, z1, y, n) {
    const pts = []; for (let i = 0; i < n; i++) pts.push(x0 + b.R() * (x1 - x0), y - .01 - b.R() * .03, z0 + b.R() * (z1 - z0));
    const g = b.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    b.group.add(new THREE.Points(g, b.cached('star', () => new THREE.PointsMaterial({ color: 0xffe7b8, size: .05 }))));
  }
  /** billur qandil: to'rtburchak bo'ylab osilgan kristallar */
  function chandelier(b, x, z, w, d, y) {
    b.box(b.gold(), w + .1, .06, d + .1, x, y + .32, z); b.box(b.glow(0xffdcae, 1.5), w, .03, d, x, y + .27, z);
    for (let i = 0; i <= w / .14; i++) for (let j = 0; j <= d / .14; j++) b.box(b.glow(0xffeccd, 1.15), .028, .12 + ((i * 7 + j * 3) % 5) * .045, .028, x - w / 2 + i * .14, y + .2 - ((i * 7 + j * 3) % 5) * .022, z - d / 2 + j * .14);
  }
  /** ko'k-oq portlash uslubidagi surat */
  function painting(b, x, y, z, yaw, w, h, seed) {
    const map = b.canvas(`art${seed}`, 256, 320, (c) => {
      c.fillStyle = '#eef0f4'; c.fillRect(0, 0, 256, 320); const cx = 100 + (seed % 3) * 30, cy = 140;
      for (let i = 0; i < 420; i++) { const a = b.R() * PI * 2, r0 = 8 + b.R() * 60, r1 = r0 + 30 + b.R() * 180; c.strokeStyle = ['#12298a', '#2858c8', '#7fa9e8', '#d9b26a', '#0b1238', '#ffffff'][b.R() * 6 | 0]; c.lineWidth = .6 + b.R() * 3; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke(); }
    });
    b.box(b.black(), w + .08, h + .08, .04, x, y, z, yaw); b.plate(b.basic(`art${seed}`, map), w, h, x + Math.sin(yaw) * .03, y, z + Math.cos(yaw) * .03, yaw);
  }
  const screenM = (b, title, hue) => b.basic(`scr${title}`, b.canvas(`scr${title}`, 512, 288, (c) => { const g = c.createLinearGradient(0, 0, 512, 288); g.addColorStop(0, `hsl(${hue},70%,45%)`); g.addColorStop(1, `hsl(${(hue + 80) % 360},70%,14%)`); c.fillStyle = g; c.fillRect(0, 0, 512, 288); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 52px ${SERIF}`; c.fillText(title, 256, 156, 480); }));

  // ==================== 1-qavat: lobbi ====================
  function lobby(b) {
    const H = 4.4;
    hall(b, -9, -8, 9, 8, H, { floorM: b.marbleFloor(), wallM: b.travertine(), windows: 's' });
    cityOutside(b, 0, 40);
    liftDoors(b, -5, -7.88, 0); liftDoors(b, 5, -7.88, 0);
    // oltin resepshn va "nest is..." devori
    b.box(b.col(0x1a1719, .4, .2), 5, H, .14, 0, H / 2, -7.82); b.text('nest is…', 4.6, 0, 3.2, -7.74, 0, { font: S }); b.text('best', 2.6, 0, 2.3, -7.74, 0, { color: '#e7c678' });
    b.box(b.gold(), 2.8, 1.08, .8, 0, .54, -5.6); b.box(b.white(), 3, .07, .95, 0, 1.12, -5.6); b.box(b.glow(0xffc070), 2.7, .03, .02, 0, .08, -5.19); b.solid(-1.5, -6.1, 1.5, -5.1, 1.1);
    for (const x of [-.7, .7]) b.box(b.black(), .5, .32, .04, x, 1.33, -5.8);
    plant(b, 1.9, -5.6, .9); b.text('Valet', 1.2, -2.9, 2.2, -7.7, 0); b.text('Karaoke', 1.4, 2.9, 2.2, -7.7, 0);
    // yozuvli travertin ustun
    b.box(b.travertine(), 1.5, H, .6, -5.6, H / 2, -1.5); b.solid(-6.35, -1.8, -4.85, -1.2, H, true);
    ['nest is…', 'fun', 'love', 'joy', '…cool'].forEach((t, i) => b.text(t, 2.4, -5.6, 3.1 - i * .52, -1.18, 0, { color: '#17110d' }));
    chandelier(b, 0, -3.4, 2.2, 1.6, H - .75); chandelier(b, 0, 1.6, 3.6, 2.2, H - .75);
    for (const [z, seed] of [[-3.4, 1], [1.6, 2]]) { painting(b, -8.86, 2, z, PI / 2, 2.2, 2.8, seed); painting(b, 8.86, 2, z, -PI / 2, 2.2, 2.8, seed + 2); }
    for (const x of [-8.6, 8.6]) { b.box(b.black(), .5, .42, 2.6, x, .21, 4.6); b.solid(x - .3, 3.3, x + .3, 5.9, .5); }
    // mehmonlar burchagi: ko'k baxmal divanlar va zaytun daraxtlari
    sofa(b, 3.4, 2.2, 6.4, 3.2, 'n', b.velvet()); sofa(b, 3.4, 5.4, 6.4, 6.4, 's', b.velvet()); roundTable(b, 4.3, 3.7, 5.5, 4.9, b.stripeMarble(), .42);
    plant(b, 7.2, 4.3, 1.8, true); plant(b, -7.4, 6.6, 1.8, true); plant(b, -7.4, -6.6, 1.8, true); plant(b, 7.4, -6.6, 1.8, true);
    for (const x of [-7.5, -2.5, 2.5, 7.5]) b.box(b.glow(0xffdfb0), .08, .02, 12, x, H - .02, 0);
    b.text('CHIQISH', 1.6, 0, 3.4, 7.85, PI, { bg: '#0b3d2e' });
    crowdOf(b, [['woman-stand', 0, -6.6, 0], ['man-suit', 2.4, -4.2, -2.4], ['woman-text', 4.6, 2.75, 0, 'sit'], ['doorman', -2.2, 6.8, PI], ['man-casual', -3, 1, 1.2]]);
    b.actions.push({ id: 'nest-exit', label: "Ko'chaga chiqish", x: 0, z: 7, radius: 2.4, run: () => game.go('street') },
      { id: 'lift', label: 'Lift: qavat tanlash', x: -5, z: -7, radius: 2.2, run: lift }, { id: 'lift2', label: 'Lift: qavat tanlash', x: 5, z: -7, radius: 2.2, run: lift });
    return { spawn: [0, 5.6, PI], lift: [-5, -6.4, 0], H, box: [-8.6, -7.6, 8.6, 7.6] };
  }

  // ==================== 2-qavat: Nest Club ====================
  function club(b) {
    const H = 3.6, grey = b.concrete();
    hall(b, -15, -10, 15, 10, H, { floorM: b.darkStone(), wallM: grey });
    // yo'lak devorlari (eshik o'rinlari ochiq)
    const openWall = (z, doors) => { let x = -12.6; for (const d of doors) { wall(b, x, z, d - .9, z, H, grey); b.box(grey, 1.8, H - 2.5, .18, d, 2.5 + (H - 2.5) / 2, z); x = d + .9; } wall(b, x, z, 15, z, H, grey); };
    openWall(-2, [-8, 1.5, 10.5]); openWall(2, [-8.5, 0, 9]);
    wall(b, -3, -10, -3, -2, H, grey); wall(b, 6, -10, 6, -2, H, grey); wall(b, -5, 2, -5, 10, H, grey); wall(b, 4.5, 2, 4.5, 10, H, grey);
    liftDoors(b, -14.88, 0, PI / 2);
    for (let x = -12; x <= 13; x += 5) b.box(b.glow(0xffdfb0), 2.4, .02, .1, x, H - .02, 0);
    b.text('Bilyard', 1.6, -8, 2.9, -1.88, 0); b.text('Karaoke', 1.6, 1.5, 2.9, -1.88, 0); b.text('PlayStation', 1.9, 10.5, 2.9, -1.88, 0);
    b.text('Sinema 1', 1.8, -8.5, 2.9, 1.88, PI); b.text('Sinema 2', 1.8, 0, 2.9, 1.88, PI); b.text('Sinema 3', 1.8, 9, 2.9, 1.88, PI);
    // ---- bilyard zali
    b.flat(b.fabric(0x9a8f95), 6, 4, -9, .012, -6);
    b.box(b.white(), 2.9, .28, 1.6, -9, .72, -6); b.box(b.fabric(0x14603a), 2.6, .06, 1.3, -9, .86, -6);
    for (const [dx, dz] of [[-1.38, -.7], [0, -.73], [1.38, -.7], [-1.38, .7], [0, .73], [1.38, .7]]) b.cyl(b.black(), .09, .09, .03, -9 + dx, .9, -6 + dz, 12);
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.cyl(b.white(), .09, .06, .6, -9 + s * 1.25, .3, -6 + t * .62);
    [0xffd400, 0x1746b8, 0xc4121c, 0x5b2a86, 0xff7a00, 0x0f7a3b, 0x7a1420, 0x101010, 0xffffff].forEach((c, i) => b.ball(b.col(c, .15), .05, -9.4 + (i % 3) * .12 + (i === 8 ? 1.3 : 0), .94, -6.1 + (i / 3 | 0) * .11)); b.solid(-10.5, -6.85, -7.5, -5.15, 1);
    const dart = b.canvas('dart', 256, 256, (c) => { c.translate(128, 128); for (let r = 4; r >= 0; r--) for (let i = 0; i < 20; i++) { c.fillStyle = r % 2 ? (i % 2 ? '#c8202a' : '#117a3c') : (i % 2 ? '#111' : '#eadfc4'); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, [14, 50, 62, 104, 116][r], i * PI / 10, (i + 1) * PI / 10); c.fill(); } });
    const disc = new THREE.CircleGeometry(.42, 32); disc.rotateY(PI / 2); disc.translate(-14.86, 1.75, -6.4); b.put(b.basic('dart', dart), disc); b.box(b.black(), .06, 1.2, 1.2, -14.9, 1.75, -6.4);
    sofa(b, -5, -8.8, -3.3, -4.6, 'e', b.greyF()); for (const [x, z] of [[-6, -4.6], [-5.6, -3.8], [-6.6, -3.6]]) { b.cyl(b.black(), .24, .24, .45, x, .23, z); b.solid(x - .24, z - .24, x + .24, z + .24); }
    painting(b, -12, 1.9, -9.86, 0, 1.5, 1.8, 5); painting(b, -9, 1.9, -9.86, 0, 1.5, 1.8, 6); painting(b, -6, 1.9, -9.86, 0, 1.5, 1.8, 7); chandelier(b, -9, -6, 3.2, .5, H - .7);
    // ---- karaoke
    const tiles = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c, 0xda77f2, 0xffffff];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) b.box(b.glow(tiles[(i * 5 + j * 2) % 6], .75), .62, .04, .62, -.45 + i * .66, .14, -9.3 + j * .66);
    b.box(b.black(), 4.2, .12, 3.4, 1.2, .06, -7.98);
    b.box(b.black(), 1.9, 1.1, .08, 1.2, 1.6, -9.84); b.plate(screenM(b, '♪ Yangi yil qo‘shiqlari ♪', 290), 1.76, .98, 1.2, 1.6, -9.78, 0);
    for (const [x, y, z] of [[-.4, 2.6, -7], [1, 2.9, -6], [2.4, 2.5, -7.4], [1.8, 2.8, -8.4]]) { const g = new THREE.IcosahedronGeometry(.2, 2); g.translate(x, y, z); b.put(b.col(0xe8ecf4, .08, 1), g); b.cyl(b.steel(), .006, .006, H - y, x, y + (H - y) / 2, z, 4); }
    roundTable(b, .2, -4.9, 2.4, -3.3, b.col(0x141210, .2, .3), .7); for (const [x, s] of [[-.3, 'w'], [2.9, 'e']]) chair(b, x, -4.1, s, b.creamF(), b.gold());
    for (let z = -9; z <= -3; z += .9) { b.box(b.glow(0xffb45a, 1.2), .04, H - .3, .06, 5.86, H / 2, z); }
    // ---- PlayStation
    b.text('EAT. SLEEP.', 3, 9.4, 2.9, -9.83, 0, { color: '#151515' }); b.text('GAME!', 3.4, 9.4, 2.2, -9.83, 0, { color: '#101010' }); b.text('REPEAT.', 2.4, 9.4, 1.55, -9.83, 0, { color: '#151515' }); b.text('🎮', 1.8, 9.4, 3.35, -9.83, 0);
    for (let i = 0; i < 4; i++) { b.box(b.walnut(), 2, .05, .34, 13.4, .9 + i * .55, -9.7); for (let k = 0; k < 9; k++) b.box(b.col([0x1746b8, 0xc4121c, 0x111111, 0xf1efec][(i + k) % 4], .5), .07, .26, .2, 12.6 + k * .19, 1.06 + i * .55, -9.72); }
    b.box(b.black(), .08, 1.3, 2.2, 14.86, 1.6, -5.5); b.plate(screenM(b, 'FC 27', 140), 2.08, 1.18, 14.8, 1.6, -5.5, -PI / 2); b.box(b.walnut(), .5, .4, 2.4, 14.6, .2, -5.5); b.solid(14.3, -6.7, 15, -4.3, .5);
    for (const [x, z] of [[10.6, -6.6], [10.6, -4.6], [8.4, -7.2], [8.4, -4]]) { sofa(b, x - .55, z - .55, x + .55, z + .55, 'w', b.leather()); }
    // ---- uchta kinozal
    const quilt = b.mapped('quilt', b.canvas('quilt', 256, 256, (c) => { c.fillStyle = '#e3c3c8'; c.fillRect(0, 0, 256, 256); for (let i = -1; i <= 8; i++) for (let j = -1; j <= 8; j++) { const x = i * 32 + (j % 2) * 16, y = j * 32; const g = c.createRadialGradient(x, y, 2, x, y, 20); g.addColorStop(0, 'rgba(255,240,242,.9)'); g.addColorStop(1, 'rgba(150,100,110,.35)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 18, 0, 7); c.fill(); c.fillStyle = '#8d6670'; c.beginPath(); c.arc(x + 16, y, 2.5, 0, 7); c.fill(); } }), { roughness: .8 });
    [['Sinema 1', -15, -5], ['Sinema 2', -5, 4.5], ['Sinema 3', 4.5, 15]].forEach(([, a, c], hallNo) => {
      const mid = (a + c) / 2, w = c - a;
      for (const [x, yaw] of [[a + .12, PI / 2], [c - .12, -PI / 2]]) { const g = new THREE.PlaneGeometry(7.8, H); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 2.3); g.rotateY(yaw); g.translate(x, H / 2, 6); b.put(quilt, g); }
      b.box(b.black(), w - 3, 2.1, .06, mid, 1.85, 9.82); b.plate(screenM(b, 'Uyda yolg‘iz ▶', 350 - hallNo * 8), w - 3.2, 1.95, mid, 1.85, 9.76, PI);
      b.box(b.black(), w - 1.2, .18, 1.8, mid, .09, 3.9);
      for (const [z, y] of [[5.9, 0], [3.9, .18]]) for (const dx of [-1.5, 0, 1.5]) {
        const x = mid + dx;
        b.soft(b.leather(), .72, .3, .62, x, y + .31, z + .05, 0, .1); b.soft(b.leather(), .74, .66, .24, x, y + .74, z - .36, 0, .11); b.soft(b.leather(), .5, .22, .2, x, y + 1.12, z - .38, 0, .09);
        for (const s of [-1, 1]) b.soft(b.leather(), .22, .34, .8, x + s * .48, y + .46, z - .02, 0, .1); b.cyl(b.steel(), .045, .045, .02, x + .48, y + .64, z + .22, 12); b.box(b.black(), .9, .16, .7, x, y + .08, z - .02);
        if (!y) b.solid(x - .6, z - .48, x + .6, z + .4, 1.1);
        b.actions.push({ id: `seat${hallNo}${z}${dx}`, label: 'O‘tirib kino ko‘rish', x, z: y ? z : z + .75, radius: y ? .7 : .9, run: () => play.watch([x, z + .04, 0, y ? 1 : 0], [x, z + .9, 0]) });
      }
      b.box(b.white(), .42, .2, .5, mid, H - .2, 5); b.cyl(b.black(), .08, .08, .06, mid, H - .2, 5.28, 12);
      stars(b, a + .2, 2.2, c - .2, 9.8, H, 90);
    });
    let watched = false; // kinozalga birinchi kirishda film o'zi ochiladi
    b.anim.push(() => { if (!watched && P.z > 3 && !play.busy) { watched = true; play.film(); } });
    crowdOf(b, [['man-casual', -10.6, -4.6, 2.4], ['girl', -7.4, -7.3, -.8], ['woman-stand', 1.2, -7.6, 0], ['man-suit', -13, .8, 1.5]]);
    b.actions.push({ id: 'lift', label: 'Lift: qavat tanlash', x: -14.2, z: 0, radius: 2.2, run: lift });
    return { spawn: [-12.8, 0, PI / 2], lift: [-13.6, 0, PI / 2], H, box: [-14.7, -9.7, 14.7, 9.7] };
  }

  // ==================== 3-qavat: SPA ====================
  function spa(b) {
    const H = 4, wallM = b.concrete();
    hall(b, -15, -10, 15, 10, H, { floorM: b.darkStone(), wallM, windows: 'n', hole: [-10, -4, 0, 7] });
    cityOutside(b, 3, 45);
    stars(b, -14.8, -9.8, 6.8, 9.8, H, 1500);
    // basseyn: oq hoshiya, harakatlanuvchi suv, zinapoya tutqichlari
    const water = b.canvas('water', 256, 256, (c) => { c.fillStyle = '#2f9fb6'; c.fillRect(0, 0, 256, 256); c.strokeStyle = 'rgba(220,255,255,.4)'; for (let i = 0; i < 140; i++) { c.lineWidth = 1 + b.R() * 2; c.beginPath(); c.ellipse(b.R() * 256, b.R() * 256, 6 + b.R() * 22, 3 + b.R() * 7, b.R() * 3, 0, b.R() * 4 + 1); c.stroke(); } }, [3, 4]);
    b.flat(b.cached('water', () => new THREE.MeshStandardMaterial({ map: water, emissive: 0x0b4652, roughness: .04, metalness: .35, transparent: true, opacity: .62, depthWrite: false, side: THREE.DoubleSide })), 10, 11, -5, -.14, 1.5);
    const tile = b.mapped('pooltile', b.canvas('pooltile', 256, 256, (c) => { c.fillStyle = '#d8f2f4'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { c.fillStyle = `hsl(187,${45 + b.R() * 25}%,${52 + b.R() * 20}%)`; c.fillRect(i * 16 + 1, j * 16 + 1, 14, 14); } }, [5, 5]), { roughness: .25, emissive: new THREE.Color(0x0a3038) });
    b.flat(tile, 10, 11, -5, -1.6, 1.5);
    for (const [x, z, w, yaw] of [[-10, 1.5, 11, PI / 2], [0, 1.5, 11, -PI / 2], [-5, -4, 10, 0], [-5, 7, 10, PI]]) b.plate(tile, w, 1.6, x, -.8, z, yaw);
    for (const z of [-1.5, 1.5, 4.5]) b.box(b.col(0x14365a, .4), 8.6, .01, .18, -5, -1.59, z);
    for (const [w, d, x, z] of [[11, .5, -5, -4.25], [11, .5, -5, 7.25], [.5, 11, -10.25, 1.5], [.5, 11, .25, 1.5]]) { b.box(b.stripeMarble(), w, .16, d, x, .08, z); b.box(b.glow(0x9ff3ff, 1.2), w > d ? w - .6 : .03, .02, w > d ? .03 : d - .6, x + (w > d ? 0 : (x < -5 ? .27 : -.27)), .12, z + (w > d ? (z < 1 ? .27 : -.27) : 0)); }
    b.poolSolid = b.world.box(-10.3, -4.3, .3, 7.3, { h: .3, cam: false });
    b.actions.push({ id: 'swim', label: 'Hovuzga tushib suzish', x: 1, z: 4, radius: 2.4, run: () => play.swim([1.2, 4, -PI / 2], [-10, -4, 0, 7]) }, { id: 'swim2', label: 'Hovuzga tushib suzish', x: -5, z: -5, radius: 2.2, run: () => play.swim([-5, -5.1, 0], [-10, -4, 0, 7]) });
    for (const x of [-9.4, -8.8]) b.cyl(b.steel(), .03, .03, 1, x, .5, 7.2, 8);
    b.anim.push((t) => { water.offset.set(Math.sin(t * .23) * .06 + t * .008, t * .014); });
    // shezlonglar - qora yog'och supada
    b.box(b.col(0x2a1c14, .5), 15, .22, 3, -5, .11, -7.6); b.box(b.glow(0xffc27a, 1.1), 15, .03, .03, -5, .06, -6.08); b.solid(-12.5, -9.1, 2.5, -6.1, .5);
    for (let x = -11; x <= 1; x += 3) { b.box(b.white(), 1.5, .3, 2.2, x, .37, -7.7); b.box(b.white(), 1.5, .5, .25, x, .72, -8.7); for (const s of [-1, 1]) b.box(b.black(), .5, .14, .4, x + s * .4, .62, -8.35); b.box(b.white(), .4, .5, .4, x + 1.35, .47, -8.4); }
    for (const x of [-13.4, 4]) for (const z of [-6, 6]) { b.box(b.stripeMarble(), .7, H, .7, x, H / 2, z); b.box(b.glow(0xffd9a0, 1.2), .04, H, .04, x + .38, H / 2, z + .38); b.solid(x - .35, z - .35, x + .35, z + .35, H, true); }
    // ---- hammom: yo'l-yo'l marmar, qora kurnalar, yulduzli ship
    const hm = b.stripeMarble();
    wall(b, 7, -10, 7, -6.2, H, hm); wall(b, 7, -4.4, 7, 1, H, hm); wall(b, 7, 2.8, 7, 4.6, H, hm); wall(b, 7, 6.4, 7, 10, H, hm);
    wall(b, 7, -1.5, 15, -1.5, H, hm); wall(b, 7, 3.6, 15, 3.6, H, wallM);
    b.flat(hm, 7.8, 8.3, 11, .012, -5.8, 0, 2.4);
    b.box(hm, 2.6, .5, 1.6, 11, .25, -5.8); b.solid(9.7, -6.6, 12.3, -5, .5);
    for (const [x, z, yaw] of [[14.6, -8, -PI / 2], [14.6, -6, -PI / 2], [14.6, -4, -PI / 2], [9, -9.55, 0], [11.5, -9.55, 0]]) { const ry = yaw; b.box(hm, .7, .6, .7, x, .3, z); const g = new THREE.SphereGeometry(.34, 20, 10, 0, PI * 2, PI / 2, PI / 2); g.translate(x, .92, z); b.put(b.black(), g); b.box(b.gold(), .06, .24, .06, x - Math.sin(ry) * .34, 1.06, z - Math.cos(ry) * .34); b.solid(x - .4, z - .4, x + .4, z + .4, .9); }
    stars(b, 7.2, -9.8, 14.8, -1.7, H, 260); for (const z of [-9.82, -1.6]) b.box(b.glow(0xffc27a, 1.2), 7.6, .04, .04, 11, 2.5, z);
    b.text('Hammom', 1.7, 6.86, 2.9, -5.3, -PI / 2);
    // ---- massaj xonasi: oq parda, kushetka, shamlar
    const curtain = b.fabric(0xd9c6c0);
    for (let z = -1.3; z <= 3.4; z += .22) b.cyl(curtain, .11, .11, H - .4, 14.75 + Math.sin(z * 9) * .05, (H - .4) / 2, z, 8);
    for (const x of [9.6, 12.4]) { b.box(b.black(), .8, .08, 2, x, .5, 1); b.box(b.creamF(), .76, .14, 1.9, x, .63, 1); b.box(b.creamF(), .5, .1, .3, x, .75, .2); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(b.black(), .07, .5, .07, x + s * .34, .25, 1 + t * .9); b.solid(x - .45, -.05, x + .45, 2.05, .8); for (let k = 0; k < 3; k++) { b.cyl(b.white(), .04, .04, .1 + k * .04, x + .75, .55, .4 + k * .16, 8); b.ball(b.glow(0xffb13d, 2), .022, x + .75, .64 + k * .02, .4 + k * .16); } b.box(b.walnut(), .5, .5, .9, x + .75, .25, .55); }
    b.text('Massaj', 1.6, 6.86, 2.9, 1.9, -PI / 2);
    // ---- yuvinish xonasi: oq peshtaxta, oynalar, qora kabinalar
    for (let k = 0; k < 4; k++) { const x = 8.4 + k * 1.7; b.box(b.white(), 1.2, .14, .6, x, .86, 4); b.box(b.black(), .6, .04, .34, x, .94, 4); b.box(b.gold(), .04, .2, .04, x, 1.04, 3.82); b.box(b.col(0xdfe8ee, .03, 1), 1, 1.3, .03, x, 1.8, 3.72); b.box(b.glow(0xffc27a, 1.1), 1.08, .03, .02, x, 2.48, 3.73); b.box(b.col(0x141416, .5), 1.55, 2.4, .08, x, 1.2, 9.2); b.box(b.col(0x141416, .5), .08, 2.4, 1.6, x - .82, 1.2, 9.6); b.box(b.gold(), .04, .2, .05, x + .5, 1.1, 9.13); }
    b.solid(7.7, 3.7, 14.4, 4.35, 1); b.solid(7.6, 9.1, 14.5, 10, 2.4);
    b.text('Dush va hojatxona', 2.6, 6.86, 2.9, 5.5, -PI / 2);
    liftDoors(b, -14.88, 8, PI / 2);
    crowdOf(b, [['woman-stand', 2.6, -5.2, -1.6], ['man-casual', -12.6, 3, 1.6], ['girl', 9, -3, 2.6]]);
    b.actions.push({ id: 'lift', label: 'Lift: qavat tanlash', x: -14.2, z: 8, radius: 2.2, run: lift });
    return { spawn: [-12.6, 8.4, PI / 2], lift: [-13.6, 8, PI / 2], H, box: [-14.7, -9.7, 14.7, 9.7], exposure: .95 };
  }

  // ==================== 4-qavat: fitnes, pilates, yoga, lounge ====================
  function fit(b) {
    const H = 4, wallM = b.concrete();
    const oak = b.mapped('plank', b.canvas('plank', 256, 256, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = ['#c9bcae', '#bfb0a0', '#d2c6b8', '#c3b4a5'][i % 4]; c.fillRect(0, i * 32, 256, 32); c.fillStyle = 'rgba(90,70,55,.45)'; c.fillRect(0, i * 32, 256, 1); c.fillRect((i * 97) % 256, i * 32, 1, 32); for (let k = 0; k < 14; k++) { c.fillStyle = 'rgba(120,95,75,.14)'; c.fillRect(b.R() * 256, i * 32 + b.R() * 30, 20 + b.R() * 60, 1); } } }), { roughness: .5 });
    hall(b, -16, -10, 16, 10, H, { floorM: b.mapped('gymf', b.stoneTex('gymf', '#b3aca3', '90,84,78', 0, 20), { roughness: .55 }), wallM, windows: 'n' });
    cityOutside(b, 4, 45);
    // trenajyor zali: yog'och reyka devor, L shaklidagi oq chiroqlar
    for (let z = -9.6; z < 7.2; z += .3) b.box(b.walnut(), .1, H, .18, -15.82, H / 2, z);
    for (let x = -14; x <= -2; x += 3) for (let z = -8; z <= 7; z += 3.4) { const s = (x + z) % 2 > 0 ? 1 : -1; b.box(b.glow(0xfff4e6, 1.3), 1.5, .1, .28, x, H - .5, z); b.box(b.glow(0xfff4e6, 1.3), .28, .1, 1.1, x + s * .61, H - .5, z + .66); b.cyl(b.black(), .01, .01, .45, x, H - .22, z, 4); }
    for (let k = 0; k < 6; k++) { const x = -14 + k * 2.1; // yugurish yo'laklari (deraza tomonda)
      b.box(b.black(), .85, .18, 1.9, x, .12, -8.2); b.box(b.col(0x2b2d31, .8), .6, .02, 1.6, x, .22, -8.15); for (const s of [-1, 1]) b.box(b.steel(), .06, 1.15, .06, x + s * .4, .75, -8.9); b.box(b.black(), .9, .34, .12, x, 1.4, -8.95); b.box(b.glow(0x52c7ff, 1), .5, .2, .02, x, 1.42, -8.88); b.solid(x - .45, -9.2, x + .45, -7.2, 1.4); }
    for (let k = 0; k < 5; k++) { const x = -13.6 + k * 1.7; const g = new THREE.TorusGeometry(.3, .05, 8, 24); g.rotateY(PI / 2); g.translate(x, .36, -4.6); b.put(b.black(), g); b.box(b.steel(), .07, .8, .07, x, .65, -4.2); b.box(b.black(), .24, .1, .32, x, 1.08, -4.15); b.box(b.steel(), .07, 1, .07, x, .75, -5); b.box(b.black(), .5, .06, .06, x, 1.28, -5); b.solid(x - .35, -5.2, x + .35, -4, 1.2); }
    for (const x of [-12.5, -8.5, -4.5]) { for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(b.black(), .1, 2.6, .1, x + s * .8, 1.3, .4 + t * .7); for (const t of [-1, 1]) b.box(b.black(), 1.7, .1, .1, x, 2.6, .4 + t * .7); b.cyl(b.steel(), .025, .025, 2.2, x, 1.5, -.3, 8); b.cyl(b.steel(), .025, .025, 2.2, x, 1.5, 1.1, 8);
      for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(.28, .28, .09, 18); g.rotateX(PI / 2); g.translate(x + s * 1, 1.5, -.3); b.put(b.black(), g); } b.box(b.leather(), .4, .12, 1.3, x, .46, .5); b.box(b.steel(), .08, .4, 1, x, .2, .5); b.solid(x - 1.1, -.45, x + 1.1, 1.25, 1.6); }
    for (let k = 0; k < 8; k++) { const x = -14 + k * .55; b.box(b.black(), .4, .1, .5, x, .75, 6.4); for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(.09 + k * .007, .09 + k * .007, .12, 14); g.rotateZ(PI / 2); g.translate(x + s * .17, .9, 6.4); b.put(b.black(), g); } } b.box(b.steel(), 4.6, .06, .5, -12, .68, 6.4); b.solid(-14.4, 6.1, -9.6, 6.7, 1);
    for (const [x, z] of [[-6.4, 5], [-5.4, 5.6], [-3.6, -2.4], [-2.8, 6]]) { b.cyl(b.col(0xb98a55, .6), .25, .25, .5, x, .25, z); b.solid(x - .25, z - .25, x + .25, z + .25); }
    for (const k of [0, 2, 3, 4, 5]) { const x = -14 + k * 2.1; b.actions.push({ id: `tread${k}`, label: 'Yugurish yo‘lakchasi', x, z: -6.9, radius: 1.1, run: () => play.treadmill([x, -8.05, PI], [x, -6.7, PI]) }); }
    for (let k = 0; k < 5; k++) { const x = -13.6 + k * 1.7; b.actions.push({ id: `bike${k}`, label: 'Velotrenajyor', x, z: -3.5, radius: .9, run: () => play.cycle([x, -4.18, PI], [x, -3.3, PI]) }); }
    for (const x of [-12.5, -8.5, -4.5]) b.actions.push({ id: `bench${x}`, label: 'Shtanga ko‘tarish', x, z: 2, radius: 1.3, run: () => play.bench([x, .85, 0], [x, 2.1, PI]) });
    b.actions.push({ id: 'curl', label: 'Gantel mashqi', x: -11.8, z: 5.3, radius: 1.8, run: () => play.curl([-11.8, 5.3, 0], [-11.8, 5.3, 0]) });
    for (const x of [9.4, 13.4]) b.actions.push({ id: `yoga${x}`, label: 'Yoga qilish', x, z: -4.6, radius: 1.5, run: () => play.yoga([x, -4.6, 0], [x, -3.2, 0]) });
    // bo'lmalar
    wall(b, 0, -10, 0, -6, H, wallM); wall(b, 0, -4, 0, 2, H, wallM); wall(b, 0, 4, 0, 10, H, wallM);
    wall(b, 8, -10, 8, -5.6, H, wallM); wall(b, 8, -3.6, 8, .6, H, wallM); wall(b, 0, .6, 2.6, .6, H, wallM); wall(b, 4.6, .6, 11, .6, H, wallM); wall(b, 13, .6, 16, .6, H, wallM);
    // pilates: ko'k havo gamaklari, reformerlar, bambuk devor
    b.flat(oak, 8, 10.6, 4, .014, -4.7, 0, 2);
    for (let z = -9.4; z < -.2; z += .16) { b.cyl(b.col(0x55752f, .8), .03, .035, H - .3 - b.R() * .5, .22 + b.R() * .14, 1.8, z + (b.R() - .5) * .08, 6); for (let k = 0; k < 5; k++) b.box(b.col(0x6f9638, .9), .02, .03, .24, .34 + b.R() * .1, .8 + b.R() * 2.6, z + b.R() * .1); }
    const silk = b.col(0x1f9ac4, .7);
    for (const [x, z] of [[2.4, -7.6], [4.4, -7.6], [6.4, -7.6], [2.4, -2.4], [6.4, -2.4]]) { const pts = [[-.34, H], [-.3, 1.6], [0, .95], [.3, 1.6], [.34, H]].map(([dx, y]) => new THREE.Vector3(x + dx, y, z)); b.put(silk, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .045, 6)); }
    for (const x of [3, 5.6]) { b.box(b.col(0xc9a67a, .6), .9, .28, 2.3, x, .24, -5); b.box(b.creamF(), .62, .1, 1.2, x, .48, -4.8); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(b.steel(), .05, 1.7, .05, x + s * .42, .85, -5.4 + t * .7); b.box(b.steel(), .9, .05, .05, x, 1.7, -6.1); b.solid(x - .5, -6.2, x + .5, -3.8, 1); }
    b.text('Pilates', 1.7, -.12, 2.9, -5, -PI / 2);
    // yoga: ko'k gilamchalar, sharlar, oyna
    b.flat(oak, 8, 10.6, 12, .014, -4.7, 0, 2);
    for (const x of [9.4, 11.4, 13.4]) for (const z of [-7.4, -4.6, -1.8]) b.box(b.col(0x1f9ac4, .8), .8, .02, 1.9, x, .03, z);
    for (const [x, z, r] of [[15.3, -8.8, .38], [15.3, -7.9, .32], [15.4, -7.1, .34], [14.6, -9.2, .3]]) { b.ball(b.col(0x3f8fa8, .35), r, x, r, z); b.solid(x - r, z - r, x + r, z + r, r * 2); }
    b.box(b.col(0xdfe8ee, .03, 1), .04, 2.6, 7, 15.86, 1.5, -3.4);
    b.text('Yoga', 1.5, 7.86, 2.9, -4.6, -PI / 2);
    // lounge: ko'k baxmal divanlar, zaytun daraxtlari, billur ship; mox devorli burchak
    b.flat(b.marbleFloor(), 16, 9.4, 8, .016, 5.3, 0, 2.4);
    chandelier(b, 5.5, 5.4, 6, 2.6, H - .7);
    sofa(b, 3, 6.4, 8, 7.4, 's', b.velvet()); sofa(b, 3, 3.2, 8, 4.2, 'n', b.velvet()); b.box(b.gold(), 1.6, .4, .9, 5.5, .2, 5.3); b.solid(4.7, 4.85, 6.3, 5.75, .4);
    for (const x of [3.8, 5.5, 7.2]) plant(b, x, 8.4, 2, true);
    const moss = b.col(0x3d6b22, 1, 0, 0x0c1a05), moss2 = b.col(0x63902f, 1, 0, 0x101f07);
    for (let i = 0; i < 700; i++) b.ball(i % 3 ? moss : moss2, .07 + b.R() * .13, 15.86 - b.R() * .08, .9 + b.R() * 2.8, 2 + b.R() * 7.4, .5, 1, 1);
    b.box(b.walnut(), .12, .9, 7.8, 15.86, .45, 5.6); sofa(b, 14.3, 2.4, 15.7, 7.4, 'e', b.greyF()); sofa(b, 11.8, 7.4, 14.3, 8.8, 's', b.greyF()); roundTable(b, 12.4, 4.4, 13.4, 5.4, b.walnut(), .4);
    liftDoors(b, -15.6, 8.6, PI / 2);
    crowdOf(b, [['man-casual', -11.9, -7.9, PI], ['girl', 11.4, -4.6, PI], ['woman-stand', 2.4, -3.4, 1], ['man-suit', 5.5, 6.9, PI, 'sit'], ['woman-text', 13, 3, -.6], ['man-casual', -5, -1.8, -1.2]]);
    b.actions.push({ id: 'lift', label: 'Lift: qavat tanlash', x: -14.8, z: 8.6, radius: 2.2, run: lift });
    return { spawn: [-13.2, 8.8, PI / 2], lift: [-14.4, 8.6, PI / 2], H, box: [-15.7, -9.7, 15.7, 9.7], exposure: 1 };
  }

  // ==================== Ofis markazi (o'yin uchun) ====================
  function office(b) {
    const H = 3.4, oak = b.herring();
    hall(b, -13, -9, 13, 9, H, { floorM: oak, wallM: b.concrete(), ceilM: b.col(0x2a2a30, .9), windows: 'n' });
    cityOutside(b, 6, 42);
    for (let x = -10; x <= 10; x += 4) for (const z of [-5, 0, 5]) b.box(b.glow(0xfff1dc, 1.3), 1.6, .03, .22, x, H - .02, z);
    liftDoors(b, -12.88, 0, PI / 2);
    const screen = (kind) => b.basic(`mon-${kind}`, b.canvas(`mon-${kind}`, 512, 288, (c) => {
      c.fillStyle = { dev: '#10131c', acc: '#f4f7f4', design: '#23232b', sales: '#f3f5fa', boss: '#f7f4ee', admin: '#0f2038' }[kind]; c.fillRect(0, 0, 512, 288);
      if (kind === 'dev') for (let i = 0; i < 13; i++) { let x = 24 + (i % 4) * 18; for (let k = 0; k < 1 + (i * 7) % 4; k++) { const w = 30 + ((i * 31 + k * 17) % 90); c.fillStyle = ['#7fd1ff', '#ffcf6b', '#9be28a', '#d8a0ff'][(i + k) % 4]; c.fillRect(x, 20 + i * 20, w, 8); x += w + 10; } }
      else if (kind === 'acc') { c.fillStyle = '#1f7a45'; c.fillRect(0, 0, 512, 34); c.strokeStyle = '#c8d4c8'; for (let y = 34; y < 288; y += 25) { c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke(); } for (let x = 0; x < 512; x += 102) { c.beginPath(); c.moveTo(x, 34); c.lineTo(x, 288); c.stroke(); } c.fillStyle = '#223'; c.font = '15px monospace'; for (let i = 0; i < 9; i++) for (let k = 0; k < 5; k++) c.fillText(String((i * 913 + k * 377) % 9000 + 100), 14 + k * 102, 52 + i * 25); }
      else if (kind === 'design') { ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2'].forEach((col2, i) => { c.fillStyle = col2; c.beginPath(); c.arc(120 + i * 68, 100 + (i % 2) * 60, 46, 0, 7); c.fill(); }); c.fillStyle = '#fff'; c.fillRect(100, 220, 320, 40); }
      else { c.fillStyle = kind === 'admin' ? '#fff' : '#1d2b4a'; c.font = `600 34px ${S}`; c.fillText({ sales: 'CRM · Mijozlar', boss: 'Hisobotlar', admin: 'Nest One · Qabulxona' }[kind], 28, 52); for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#8aa3d1' : '#c9a25c'; c.fillRect(40 + i * 72, 250 - 40 - ((i * 53) % 130), 46, 40 + ((i * 53) % 130)); } }
    }));
    /** ish stoli: o'tiruvchi -z ga qaraydi */
    const desk = (kind, x, z) => {
      table(b, x - .8, z - .4, x + .8, z + .4, b.walnut(), .74);
      b.soft(b.black(), .72, .44, .035, x, 1.14, z - .2, 0, .015); b.plate(screen(kind), .68, .4, x, 1.14, z - .18, 0); b.box(b.steel(), .05, .2, .05, x, .86, z - .22); b.box(b.steel(), .24, .015, .16, x, .775, z - .22);
      b.soft(b.col(0x2a2a30, .5), .44, .022, .15, x, .776, z + .16, 0, .008); b.soft(b.black(), .07, .03, .11, x + .36, .78, z + .16, 0, .014); b.cyl(b.white(), .045, .038, .1, x - .55, .815, z + .05, 14);
      chair(b, x, z + .66, 's', b.leather(), b.steel());
      const chairZ = z + .64;
      b.actions.push({ id: `job-${kind}`, label: `Ishlash: ${JOBS[kind].label}`, x, z: z + 1.15, radius: .95, run: () => play.work(kind, [x, chairZ, PI], [x, z + 1.35, PI]) });
    };
    desk('dev', -5, -4.6); desk('design', -1.8, -4.6); desk('acc', 1.4, -4.6); desk('sales', 4.6, -4.6);
    desk('boss', 9.8, -4.2); desk('admin', -7.6, 2.6);
    b.text('Direktor xonasi', 1.8, 9.8, 2.6, -1.4, 0);
    for (const [x0, x1] of [[7.2, 8.8], [10.8, 13]]) { b.box(b.glassM(), x1 - x0, H, .06, (x0 + x1) / 2, H / 2, -1.5); b.solid(x0, -1.55, x1, -1.45, H, true); }
    b.box(b.glassM(), .06, H, 7.4, 7.2, H / 2, -5.3); b.solid(7.15, -9, 7.25, -1.5, H, true);
    // qabulxona peshtaxtasi va majlislar stoli
    b.text('Ofis markazi', 2.6, -8.82 + .1, 2.7, 4.6, PI / 2);
    b.soft(b.walnut(), 2.4, 1.05, .34, -7.6, .53, 1.55, 0, .05); b.box(b.glow(0xffc070), 2.3, .03, .02, -7.6, .08, 1.37); b.solid(-8.8, 1.38, -6.4, 1.72, 1.1);
    table(b, 1, 2.6, 6.6, 4.4, b.white());
    for (let x = 1.7; x <= 6; x += 1.4) { chair(b, x, 2.2, 'n', b.velvet(), b.steel()); chair(b, x, 4.8, 's', b.velvet(), b.steel()); }
    b.box(b.black(), .08, 1.3, 2.4, 12.9, 1.7, 3.5); b.plate(screen('sales'), 2.3, 1.2, 12.84, 1.7, 3.5, -PI / 2);
    for (const [x, z] of [[-12.3, -8.3], [12.3, -8.3], [-12.3, 8.3], [12.3, 8.3], [6.4, -.4]]) plant(b, x, z, 1.5);
    painting(b, -3, 1.8, 8.86, PI, 1.6, 2, 21); painting(b, 3, 1.8, 8.86, PI, 1.6, 2, 22);
    crowdOf(b, [['man-suit', 3.1, 4.75, PI, 'sit'], ['woman-sit', 4.5, 2.25, 0, 'sit'], ['woman-stand', -9.4, 4.6, 1.9], ['man-casual', 2.6, -1.6, -2.4]]);
    const pickJob = async () => {
      const v = await game.ui.choose('Qaysi lavozimda ishlaysiz?', Object.entries(JOBS).map(([value, j]) => ({ value, label: `${j.label} · ${j.pay.toLocaleString('ru-RU')} so‘m` })));
      if (v) b.actions.find((a) => a.id === `job-${v}`).run();
    };
    b.actions.push({ id: 'jobs', label: 'Ishga joylashish', x: -9.6, z: .6, radius: 2.4, run: pickJob }, { id: 'lift', label: 'Lift: qavat tanlash', x: -12.2, z: 0, radius: 2, run: lift });
    return { spawn: [-11, 0, PI / 2], lift: [-11.6, 0, PI / 2], H, box: [-12.7, -8.7, 12.7, 8.7] };
  }

  // ==================== 5-51: turar joy yo'lagi ====================
  function corridor(b) {
    const H = 3.1, types = floorTypes(level), n = types.length;
    hall(b, -10, -1.8, 10, 1.8, H, { floorM: b.marbleFloor(), wallM: b.travertine() });
    liftDoors(b, -9.86, 0, PI / 2);
    types.forEach((id, i) => {
      const x = -5 + i * (13 / Math.max(1, n - 1));
      door(b, x, -1.68, 0, `${level}${String(i + 1).padStart(2, '0')} · ${APTS[id].name.replace(/ \(.*\)/, '')}`);
      b.actions.push({ id: `apt-${id}`, label: `${APTS[id].name.replace(/ \(.*\)/, '')} xonadoniga kirish`, x, z: -1.3, radius: 1.5, run: () => travel({ kind: 'apt', id }) });
      b.box(b.glow(0xffd9a0, 1.2), .06, .34, .06, x + .85, 1.9, -1.66);
    });
    for (let x = -8; x <= 8; x += 4) b.box(b.glow(0xffdfb0), 1.8, .02, .08, x, H - .02, .2);
    b.box(b.glow(0xffc27a, 1.1), 19.6, .03, .03, 0, .06, 1.68);
    painting(b, -1.5, 1.7, 1.68, PI, 1.4, 1.7, 11); painting(b, 5, 1.7, 1.68, PI, 1.4, 1.7, 12); plant(b, 9.4, 1.2, 1.1); plant(b, 9.4, -1.2, 1.1);
    b.text(`${level}-qavat`, 2, 9.86, 2.2, 0, -PI / 2, { color: '#3a2a1c' });
    b.actions.push({ id: 'lift', label: 'Lift: qavat tanlash', x: -9.2, z: 0, radius: 2, run: lift });
    return { spawn: [-8.2, 0, PI / 2], lift: [-8.6, 0, PI / 2], H, box: [-9.7, -1.6, 9.7, 1.6] };
  }

  // ==================== xonadon (rejadan) ====================
  function apartment(b, id) {
    const plan = PLANS[id], apt = APTS[id], H = 2.8, k = 1 / plan.s;
    const xs = plan.floor.flatMap((r) => [r[0], r[2]]), zs = plan.floor.flatMap((r) => [r[1], r[3]]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const X = (px) => (px - cx) * k, Z = (pz) => (pz - cz) * k, rect = (r) => [X(r[0]), Z(r[1]), X(r[2]), Z(r[3])];
    const floors = plan.floor.map(rect), voids = (apt.void || []).map(rect);
    const flatRect = (mat, [x0, z0, x1, z1], y, uv) => b.flat(mat, x1 - x0, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, 0, uv);
    for (const f of floors) flatRect(b.herring(), f, 0, 1.6);
    for (const r of apt.tile || []) flatRect(b.tileM(), rect(r), .006, 1.8);
    for (const r of apt.balcony || []) flatRect(b.mapped('balc', b.stoneTex('balc', '#8f9093', '60,60,64', 64, 30)), rect(r), .01, 1.6);
    const wallM = b.col(0xe9e4dc, .85, 0, 0x1a1815), cap = b.col(0x2f2e30, .8), CUT = 1.2, upper = new Map();
    /** 3-shaxsda devor kesilgan (reja ko'rinib tursin), 1-shaxsda to'liq balandlikda */
    const tall = (mat, w, d, mx, mz, h, capped = true) => {
      b.box(mat, w, CUT, d, mx, CUT / 2, mz); if (capped) b.box(cap, w - .006, .02, d - .006, mx, CUT + .002, mz);
      if (!upper.has(mat)) upper.set(mat, []); upper.get(mat).push(new THREE.BoxGeometry(w, h - CUT, d).translate(mx, (h + CUT) / 2, mz));
    };
    for (const r of plan.wall) {
      const [x0, z0, x1, z1] = rect(r);
      tall(wallM, x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2, H); b.solid(x0, z0, x1, z1, H);
    }
    // derazalar: poldan shiftgacha shisha, qora rom
    for (const r of plan.win) {
      const [x0, z0, x1, z1] = rect(r), w = x1 - x0, d = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, horiz = w > d, len = horiz ? w : d;
      if (len < .35 || Math.min(w, d) > .5) continue;
      tall(b.glassM(), horiz ? w : .04, horiz ? .04 : d, mx, mz, H - .05, false);
      b.box(b.black(), horiz ? w : .1, .1, horiz ? .1 : d, mx, .05, mz); b.box(b.black(), horiz ? w : .1, .05, horiz ? .1 : d, mx, CUT, mz);
      if (!upper.has(b.black())) upper.set(b.black(), []); upper.get(b.black()).push(new THREE.BoxGeometry(horiz ? w : .1, .1, horiz ? .1 : d).translate(mx, H - .05, mz));
      for (let i = 0, n = Math.max(1, Math.round(len / .9)); i <= n; i++) tall(b.black(), .06, .06, horiz ? x0 + i * w / n : mx, horiz ? mz : z0 + i * d / n, H, false);
      b.solid(x0 - .03, z0 - .03, x1 + .03, z1 + .03, H);
    }
    for (const [type, px0, pz0, px1, pz1, opt] of apt.items) {
      const [x0, z0, x1, z1] = rect([px0, pz0, px1, pz1]), w = x1 - x0, d = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, side = opt || 'n';
      const block = (h) => { b.solid(x0, z0, x1, z1, h); b.contact(x0, z0, x1, z1); };
      if (type === 'bed') bed(b, x0, z0, x1, z1, side);
      else if (type === 'sofa') sofa(b, x0, z0, x1, z1, side, b.creamF());
      else if (type === 'arm') { armchair(b, mx, mz, Math.min(w, d) / 2, side, b.greenV()); b.solid(mx - w * .35, mz - d * .35, mx + w * .35, mz + d * .35); }
      else if (type === 'chair') chair(b, mx, mz, side, b.creamF(), b.gold());
      else if (type === 'tablew') table(b, x0, z0, x1, z1, opt === 'dark' ? b.walnut() : b.white());
      else if (type === 'rtable') { roundTable(b, x0, z0, x1, z1, b.walnut(), .76); block(.76); }
      else if (type === 'rwood' || type === 'rwhite') { roundTable(b, x0, z0, x1, z1, type === 'rwood' ? b.walnut() : b.white(), .4); block(.4); }
      else if (type === 'glasst') { b.box(b.col(0xd6ecf2, .03, .7), w, .04, d, mx, .4, mz); b.box(b.gold(), w * .7, .38, d * .7, mx, .19, mz); block(.42); }
      else if (type === 'pouf') { b.cyl(b.greyF(), w / 2, w / 2, .42, mx, .21, mz, 24); block(.42); }
      else if (type === 'rug') { if (opt === 'round') { const g = new THREE.CircleGeometry(.5, 40); g.rotateX(-PI / 2); g.scale(w, 1, d); g.translate(mx, .016, mz); b.put(b.fabric(0x8f8985), g); } else b.box(b.fabric(0x8f8985), w, .012, d, mx, .016, mz); }
      else if (type === 'tv' || type === 'screen') {
        const horiz = opt === 'n' || opt === 's', len = horiz ? w : d, sgn = opt === 'n' || opt === 'w' ? -1 : 1;
        if (type === 'tv') { b.box(b.white(), w, .42, d, mx, .21, mz); block(.5); }
        const sx = horiz ? mx : mx + sgn * (w / 2 - .05), sz = horiz ? mz + sgn * (d / 2 - .05) : mz, sw = Math.min(1.5, len * .7);
        b.box(b.black(), horiz ? sw : .05, sw * .56, horiz ? .05 : sw, sx, 1.1, sz);
      }
      else if (type === 'ward') {
        const horiz = w > d, len = horiz ? w : d, n = Math.max(1, Math.round(len / .65));
        tall(b.white(), w, d, mx, mz, 2.3); block(2.3);
        for (let i = 1; i < n; i++) for (const s of [-1, 1]) b.box(b.steel(), horiz ? .02 : .012, CUT - .1, horiz ? .012 : .02, horiz ? x0 + i * w / n : mx + s * (w / 2 + .005), CUT / 2, horiz ? mz + s * (d / 2 + .005) : z0 + i * d / n);
      }
      else if (type === 'wood') { b.box(b.walnut(), w, .78, d, mx, .39, mz); block(.8); if (Math.min(w, d) > .2) { b.cyl(b.gold(), .05, .07, .22, mx - w * .2, .89, mz - d * .2, 10); b.box(b.col(0x2858c8, .6), Math.min(.2, w * .4), .06, Math.min(.2, d * .4), mx + w * .15, .81, mz + d * .15); } }
      else if (type === 'cab') { b.box(b.white(), w, .9, d, mx, .45, mz); b.box(b.walnut(), w + .01, .03, d + .01, mx, .915, mz); block(.95); }
      else if (type === 'counter') { b.box(b.walnut(), w, .84, d, mx, .42, mz); b.box(b.stripeMarble(), w + .02, .05, d + .02, mx, .87, mz); block(.9); }
      else if (type === 'hob') { b.box(b.black(), w * .9, .015, d * .9, mx, .902, mz); for (const s of [-.22, .22]) b.cyl(b.col(0x3a3a40, .2, .6), Math.min(w, d) * .2, Math.min(w, d) * .2, .006, mx + (w > d ? s * w : 0), .913, mz + (w > d ? 0 : s * d), 18); }
      else if (type === 'sink') { b.box(b.steel(), w, .02, d, mx, .9, mz); b.box(b.col(0x5b6068, .3, .8), w * .7, .022, d * .7, mx, .901, mz); b.cyl(b.steel(), .018, .018, .28, mx, 1.04, mz - d * .4, 8); }
      else if (type === 'fridge') { b.box(b.steel(), w, 1.95, d, mx, .975, mz); b.box(b.black(), w + .006, .012, d + .006, mx, 1.25, mz); block(1.95); }
      else if (type === 'shaft') { tall(b.col(0xd8d5cf, .9), w, d, mx, mz, H); block(H); }
      else if (type === 'shower') { b.box(b.white(), w, .08, d, mx, .04, mz); tall(b.glassM(), w > d ? w : .02, w > d ? .02 : d, w > d ? mx : x1, w > d ? z1 : mz, 2.05, false); b.cyl(b.steel(), .015, .015, 1.15, x0 + .08, .65, z0 + .08, 8); b.cyl(b.steel(), .09, .09, .02, x0 + .14, 1.22, z0 + .14, 16); b.cyl(b.black(), .05, .05, .01, mx, .085, mz, 14); }
      else if (type === 'tub') { b.box(b.white(), w, .56, d, mx, .28, mz); b.box(b.col(0x9fdcea, .04, .4), w - .16, .012, d - .16, mx, .565, mz); block(.6); }
      else if (type === 'wc') { const [dx, dz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[side]; b.box(b.white(), dx ? .18 : .4, .5, dx ? .4 : .18, mx + dx * (w / 2 - .1), .6, mz + dz * (d / 2 - .1)); b.cyl(b.white(), .19, .12, .4, mx - dx * .06, .2, mz - dz * .06, 18); b.cyl(b.white(), .2, .2, .04, mx - dx * .06, .42, mz - dz * .06, 18); block(.8); }
      else if (type === 'basin') { b.box(b.walnut(), w, .34, d, mx, .66, mz); b.box(b.white(), w + .01, .05, d + .01, mx, .855, mz); b.cyl(b.white(), Math.min(w, d) * .34, Math.min(w, d) * .28, .12, mx, .93, mz, 22); b.cyl(b.col(0x8c949c, .2, .7), Math.min(w, d) * .26, Math.min(w, d) * .2, .01, mx, .992, mz, 22); b.cyl(b.steel(), .016, .016, .22, mx, 1.01, z0 + .07, 8); block(.9); }
      else if (type === 'night') { b.box(b.walnut(), w, .5, d, mx, .25, mz); b.cyl(b.gold(), .03, .05, .18, mx, .59, mz, 8); b.cyl(b.glow(0xffdcae, 1.3), .09, .14, .18, mx, .76, mz, 16); block(.5); }
      else if (type === 'rail') { const horiz = w > d; b.box(b.glassM(), horiz ? w : .03, 1.05, horiz ? .03 : d, mx, .55, mz); b.box(b.steel(), horiz ? w : .06, .06, horiz ? .06 : d, mx, 1.1, mz); b.solid(x0 - .05, z0 - .05, x1 + .05, z1 + .05, 1.1); }
      else if (type === 'sauna') { b.box(b.col(0xa9693a, .7), w, .45, d, mx, .23, mz); for (let i = 0; i < 7; i++) b.box(b.col(0x8a5128, .7), w - .02, .012, .02, mx, .462, z0 + (i + .5) * d / 7); b.box(b.col(0xa9693a, .7), w, .5, .12, mx, .75, z0 + .06); block(.9); }
      else if (type === 'stairs') { const n = 11; for (let i = 0; i < n; i++) b.box(b.walnut(), w / n, .1 + i * .16, d, x0 + (i + .5) * w / n, (.1 + i * .16) / 2, mz); b.box(b.glassM(), w, .9, .03, mx, 1.5, z1); block(1.2); }
    }
    // xona nomlari polda
    for (const [px, pz, name] of apt.rooms) b.text(name, 1.5, X(px), .024, Z(pz), 0, { color: '#241a12', floor: true });
    // tashqariga chiqib ketmaslik: faqat reja ichidagi pol
    const inside = (x, z) => floors.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1) && !voids.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
    b.world.solid((x, z) => !inside(x, z));
    // birinchi shaxs ko'rinishida shift
    const ceil = new THREE.Group(), cm = b.cached('ceil', () => new THREE.MeshStandardMaterial({ color: 0xf4f2ee, emissive: 0x3a3732, roughness: .9, side: THREE.DoubleSide }));
    for (const [x0, z0, x1, z1] of floors) { const m = new THREE.Mesh(b.keep(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(PI / 2)), cm); m.position.set((x0 + x1) / 2, H, (z0 + z1) / 2); ceil.add(m); }
    for (const [mat, list] of upper) { const g = mergeGeometries(list); if (g) ceil.add(new THREE.Mesh(b.keep(g), mat)); for (const q of list) q.dispose(); }
    let fp = null; // 1-shaxsda ship va to'liq devor; qarash balandligi ham moslanadi
    ceil.visible = false; b.group.add(ceil); b.anim.push(() => { const now = !!game.state.firstPerson; if (now === fp) return; ceil.visible = fp = now; game.rig.pitch = now ? .1 : area.camera.pitch; });
    cityOutside(b, level, 42);
    const [ex, ez, dir] = apt.entry, spawn = [X(ex), Z(ez), DIR[dir]];
    b.actions.push({ id: 'apt-out', label: apt.down ? 'Zinadan pastga tushish' : "Yo'lakka chiqish", x: spawn[0], z: spawn[1], radius: 1.1, run: () => (apt.down ? travel({ kind: 'apt', id: apt.down, at: 'stair' }) : travel({ kind: 'floor', level })) });
    if (apt.up) b.actions.push({ id: 'apt-up', label: 'Zinadan yuqoriga chiqish', x: X(apt.stair[0]), z: Z(apt.stair[1]), radius: 1.4, run: () => travel({ kind: 'apt', id: apt.up }) });
    return { rooms: apt.rooms.map(([px, pz, name]) => [X(px), Z(pz), name]), spawn, stair: apt.stair ? [X(apt.stair[0]), Z(apt.stair[1]), spawn[2]] : spawn, H, dollhouse: true, exposure: .9, title: `${level}-qavat · ${apt.name}` };
  }

  const BUILDERS = { 0: office, 1: lobby, 2: club, 3: spa, 4: fit };
  function make(dest) {
    const b = builder();
    const info = dest.kind === 'apt' ? apartment(b, dest.id) : (BUILDERS[level] || corridor)(b);
    b.finish(); Object.assign(b, { info });
    return b;
  }
  function show(dest) {
    play?.stop(false);
    if (dest.kind === 'floor') level = dest.level;
    if (view) { scene.remove(view.group); view.dispose(); }
    view = make(dest); scene.add(view.group);
    const i = view.info;
    area.world = view.world;
    const cam = area.camera;
    if (i.dollhouse) Object.assign(cam, { dist: 5.4, pivot: 1, pitch: 1.02, ceiling: 12, box: undefined, hideBelow: .4 });
    else Object.assign(cam, { dist: 3.4, pivot: 1.55, pitch: .16, ceiling: i.H - .2, box: i.box && { minX: i.box[0], minZ: i.box[1], maxX: i.box[2], maxZ: i.box[3] }, hideBelow: .55 });
    const at = dest.at === 'stair' ? i.stair : dest.at === 'lift' ? i.lift : i.spawn;
    game.player.place(at[0], 0, at[1], at[2]); game.rig.pitch = cam.pitch;
    game.host.toast(i.title || (level ? `${level}-qavat · ${FLOOR_NAMES[level] || 'turar joy'}` : FLOOR_NAMES[0]));
  }
  async function travel(dest) {
    if (arriving) return;
    arriving = true; await game.ui.fade(true);
    show(dest); game.sound.play('ding'); game.ui.fade(false); arriving = false;
  }
  async function lift() {
    const options = [{ label: 'Ofis', value: 'ofis', disabled: level === 0 }, ...Array.from({ length: 51 }, (_, i) => ({ label: FLOOR_NAMES[i + 1] ? `${i + 1} · ${FLOOR_NAMES[i + 1].split(/[:,]/)[0]}` : `${i + 1}`, value: i + 1, disabled: i + 1 === level }))];
    const l = await game.ui.choose('Nest One lifti: qaysi qavat?', options, { grid: true });
    if (l) await travel({ kind: 'floor', level: l === 'ofis' ? 0 : l, at: 'lift' });
  }

  const area = {
    scene: null,
    world: new World(4),
    ground: () => 0,
    step: 'tile',
    speed: { walk: 1.8, run: 3.8 },
    camera: { dist: 3.4, pivot: 1.55, eye: 1.62, pitch: .16, ceiling: 4 },
    env: () => env,
    envIntensity: .7,
    view: () => ({ scene, near: .08, inside: 1, room: { exposure: view?.info.exposure ?? .92 } }),
    fov: (aspect) => (aspect > 1 ? 66 : 78),
    get level() { return level; },
    get info() { return view?.info; },
    /** sinov uchun */
    show,
    async enter() {
      if (!scene) {
        scene = new THREE.Scene(); scene.background = new THREE.Color(0x141a2e);
        const pm = new THREE.PMREMGenerator(game.host.renderer); env = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
        scene.environment = env; scene.environmentIntensity = .5;
        scene.add(new THREE.HemisphereLight(0xfff4e8, 0x6e645c, .85));
        const sun = new THREE.DirectionalLight(0xffe6c8, .55); sun.position.set(6, 14, 8); scene.add(sun);
      }
      this.scene = scene; level = 1; area.ownsPlayer = false; play = createPlay({ game, area, view: () => view }); show({ kind: 'floor', level: 1 });
    },
    exit() { arriving = false; play?.dispose(); play = null; },
    dispose() { play?.dispose(); play = null; view?.dispose(); view = null; env?.dispose(); env = null; scene?.clear(); scene = null; this.scene = null; },
    update(dt, t) {
      if (!view) return;
      for (const f of view.anim) f(t);
      play?.update(dt);
      view.crowd?.update(dt, game.host.camera);
    },
    get activity() { return play?.busy ? play.kind || 'faol' : null; },
    ownsPlayer: false,
    actions: () => play?.actions() || view?.actions || [],
  };
  return area;
}
