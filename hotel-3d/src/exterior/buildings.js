// Haqiqiy geometriyali fasadlar (deraza o'yiqlari, romlar, balkonlar, karnizlar, birinchi qavat do'konlari, savdo markazi
// vitrinalari) - OpenStreetMap konturlari bo'yicha. Teksturalar PBR (g'isht, suvoq, tosh).
import * as THREE from 'three';
import { rng } from '../config.js';
import { SKY_GLSL } from '../sky.js';
import { ROOM_GLSL, SHOP_GLSL, facadeUniforms } from '../facade.js';
import { textures } from './assets.js';
import { patch } from './shared.js';

export const BUILD_TEX = { brick_c: { srgb: true }, brick_n: {}, brickred_c: { srgb: true }, brickred_n: {}, plaster_c: { srgb: true }, plaster_n: {} };
// material: 0 g'isht, 1 qizil g'isht, 2 suvoq, 3 tosh, 4 bo'yalgan metall, 5 peshlavha yozuvi, 6 yorug'lik
const BRICK = 0, RED = 1, PLASTER = 2, STONE = 3, METAL = 4, SIGN = 5, LIGHT = 6;
const TAU = Math.PI * 2;

// ---------- geometriya yig'uvchi ----------
class Mesher {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.g = []; this.w = []; this.i = []; }
  /** 4 nuqta (aylana tartibida), normal n: tartib avtomatik to'g'rilanadi */
  quad(pts, n, uv, col = [1, 1, 1], mat = PLASTER, glow = [0, 0, 0], win = null) {
    const [a, b, c] = pts, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0;
    const s = this.p.length / 3;
    for (let k = 0; k < 4; k++) { this.p.push(...pts[k]); this.n.push(...n); this.u.push(...uv[k]); this.c.push(...col); this.m.push(mat); this.g.push(...(typeof glow[0] === 'number' ? glow : glow[k])); if (win) this.w.push(...win); }
    if (flip) this.i.push(s, s + 2, s + 1, s, s + 3, s + 2); else this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  geometry(glass = false) {
    const g = new THREE.BufferGeometry(), f = (name, a, k) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2);
    if (glass) f('aWin', this.w, 4); else { f('color', this.c, 3); f('aMat', this.m, 1); f('aGlow', this.g, 3); }
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

/** fasad tekisligi: o = chap pastki burchak [x,z], n = tashqi normal. s = bo'ylama, y = balandlik, d = tashqariga */
function facade(mx, o, n) {
  const u = [n[1], -n[0]];
  const P = (s, y, d = 0) => [o[0] + u[0] * s + n[0] * d, y, o[1] + u[1] * s + n[1] * d];
  const N = [n[0], 0, n[1]], U = [u[0], 0, u[1]], Um = [-u[0], 0, -u[1]], UP = [0, 1, 0], DN = [0, -1, 0];
  const F = {
    P, N,
    /** old tomonga qaragan tekislik */
    wall(s0, s1, y0, y1, d, col, mat, glow, m = mx) { if (s1 - s0 < 1e-3 || y1 - y0 < 1e-3) return; m.quad([P(s0, y0, d), P(s1, y0, d), P(s1, y1, d), P(s0, y1, d)], N, [[s0, y0], [s1, y0], [s1, y1], [s0, y1]], col, mat, glow); },
    jamb(s, y0, y1, d0, d1, dir, col, mat, glow) { mx.quad([P(s, y0, d0), P(s, y0, d1), P(s, y1, d1), P(s, y1, d0)], dir > 0 ? U : Um, [[d0, y0], [d1, y0], [d1, y1], [d0, y1]], col, mat, glow); },
    flat(s0, s1, y, d0, d1, up, col, mat, glow) { mx.quad([P(s0, y, d0), P(s1, y, d0), P(s1, y, d1), P(s0, y, d1)], up > 0 ? UP : DN, [[s0, d0], [s1, d0], [s1, d1], [s0, d1]], col, mat, glow); },
    box(s0, s1, y0, y1, d0, d1, col, mat, glow, { top = true, bottom = true, sides = true } = {}) {
      F.wall(s0, s1, y0, y1, d1, col, mat, glow);
      if (sides) { F.jamb(s0, y0, y1, d0, d1, -1, col, mat, glow); F.jamb(s1, y0, y1, d0, d1, 1, col, mat, glow); }
      if (top) F.flat(s0, s1, y1, d0, d1, 1, col, mat, glow);
      if (bottom) F.flat(s0, s1, y0, d0, d1, -1, col, mat, glow);
    },
    /** deraza o'yig'ining ichki yonlari */
    reveal(s0, s1, y0, y1, depth, col, mat, glow) { F.jamb(s0, y0, y1, -depth, 0, 1, col.map((v) => v * .7), mat, glow); F.jamb(s1, y0, y1, -depth, 0, -1, col.map((v) => v * .7), mat, glow); F.flat(s0, s1, y1, -depth, 0, -1, col.map((v) => v * .55), mat, glow); F.flat(s0, s1, y0, -depth, 0, 1, col.map((v) => v * .9), mat, glow); },
    glass(gm, s0, s1, y0, y1, d, seed, kind) { gm.quad([P(s0, y0, d), P(s1, y0, d), P(s1, y1, d), P(s0, y1, d)], N, [[0, 0], [1, 0], [1, 1], [0, 1]], undefined, 0, undefined, [s1 - s0, y1 - y0, seed, kind]); },
  };
  return F;
}

// ---------- oyna romi ----------
function windowUnit(F, gm, s0, s1, y0, y1, seed, st, door = false) {
  const D = .22, fr = st.frame, t = .075;
  F.glass(gm, s0, s1, y0, y1, -D, seed, 0);
  const d = -D + .035;
  F.wall(s0, s0 + t, y0, y1, d, fr, METAL); F.wall(s1 - t, s1, y0, y1, d, fr, METAL);
  F.wall(s0 + t, s1 - t, y1 - t, y1, d, fr, METAL); F.wall(s0 + t, s1 - t, y0, y0 + t, d, fr, METAL);
  const m = (s0 + s1) / 2; F.wall(m - .03, m + .03, y0 + t, y1 - t, d, fr, METAL);
  if (!door && s1 - s0 > 1.2) F.wall(s0 + t, s1 - t, y0 + (y1 - y0) * .72, y0 + (y1 - y0) * .72 + .05, d, fr, METAL);
}

// ---------- turar-joy binosi ----------
const STYLES = [
  { wall: BRICK, tint: [1.06, .98, .9], trim: [.80, .75, .66], trimM: STONE, frame: [.62, .60, .56], lintel: true, bay: 2.9, ww: 1.35, wh: 1.75 },
  { wall: RED, tint: [.86, .82, .80], trim: [.86, .82, .74], trimM: PLASTER, frame: [.75, .73, .68], lintel: true, bay: 2.7, ww: 1.2, wh: 1.8 },
  { wall: PLASTER, tint: [.80, .70, .55], trim: [.90, .86, .78], trimM: PLASTER, frame: [.07, .065, .06], lintel: false, bay: 3.1, ww: 1.65, wh: 1.7 },
  { wall: PLASTER, tint: [.62, .63, .66], trim: [.85, .84, .82], trimM: PLASTER, frame: [.06, .065, .07], lintel: false, bay: 3.3, ww: 2.1, wh: 1.65 },
  { wall: STONE, tint: [1.12, 1.0, .84], trim: [1.0, .92, .80], trimM: STONE, frame: [.10, .08, .06], lintel: true, bay: 3.0, ww: 1.4, wh: 1.9 },
  { wall: PLASTER, tint: [.72, .50, .40], trim: [.92, .86, .76], trimM: PLASTER, frame: [.70, .68, .62], lintel: true, bay: 2.8, ww: 1.3, wh: 1.7 },
];
const SHOPS = ['NONVOYXONA', 'DORIXONA', 'QAHVAXONA', 'KITOBLAR', 'GULLAR', 'MARKET', 'SARTAROSH', 'CHOYXONA', 'SHIRINLIKLAR', 'OPTIKA', 'BOLALAR OLAMI', 'SOMSAXONA', 'MEVALAR', 'ATELYE', 'BANK', 'NON VA SUT'];
const GF = 4.2, FH = 3.15;
/** peshlavhalar oldidagi nuqtalar: o'yinda do'konga kirish uchun */
export const SHOPFRONTS = [];
/** Tashkent City Mall kirishi: nuqta va tashqariga qaragan yo'nalish */
export const MALLGATE = {};
const front_ = (F, s, name) => { const [x, , z] = F.P(s, 0, 1.5); SHOPFRONTS.push({ x, z, name }); };

function signAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  const BG = ['#1d2a24', '#2a1a16', '#161c30', '#20160f', '#2b1430', '#10262a'], FG = ['#ffe9c0', '#ffd79a', '#e8f4ff', '#ffffff'];
  SHOPS.forEach((name, i) => { const X = (i % 2) * 512, Y = (i >> 1) * 128; x.fillStyle = BG[i % BG.length]; x.fillRect(X, Y, 512, 128); x.fillStyle = FG[i % FG.length]; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${i % 3 ? 600 : 400} 64px ${i % 3 ? '"Instrument Sans Variable", sans-serif' : 'Marcellus, serif'}`; x.fillText(name, X + 256, Y + 68, 470); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** bitta tomon. front: do'konli birinchi qavat */
function side(mx, gm, F, W, floors, st, R, { front, balc, lamps }) {
  const H = GF + floors * FH, col = st.tint, ao = (y) => .62 + .38 * Math.min(1, y / 7);
  // karniz ostidagi va yerga yaqin yoritish (vitrinalardan ko'tarilgan iliq nur)
  const up = (y) => { const k = Math.exp(-Math.max(0, y - GF) / 3.2) * .16; return [k * 1.0, k * .66, k * .34]; };
  const wallQ = (s0, s1, y0, y1) => mx.quad([F.P(s0, y0), F.P(s1, y0), F.P(s1, y1), F.P(s0, y1)], F.N, [[s0, y0], [s1, y0], [s1, y1], [s0, y1]], col.map((v) => v * ao((y0 + y1) / 2)), st.wall, [up(y0), up(y0), up(y1), up(y1)]);
  const n = Math.max(1, Math.floor((W - .6) / st.bay)), bw = (W - .6) / n, m = .3, ww = Math.min(st.ww, bw - .5);
  // ---- birinchi qavat ----
  if (front) {
    const nb = Math.max(1, Math.round(W / 4.6)), sw = W / nb, door = (R() * nb) | 0;
    F.box(0, W, 0, .45, -.45, .06, [.55, .52, .48], STONE, undefined, { bottom: false, sides: false });
    for (let i = 0; i <= nb; i++) { const s = Math.min(W - .55, Math.max(0, i * sw - .275)); F.box(s, s + .55, .45, GF - .25, -.45, .1, st.trim.map((v) => v * .78), STONE, undefined, { top: false, bottom: false }); }
    for (let i = 0; i < nb; i++) {
      const s0 = i * sw + .28, s1 = (i + 1) * sw - .28, seed = R() * 90, isDoor = i === door;
      F.glass(gm, s0, s1, isDoor ? 0 : .45, 3.0, -.4, seed, 1);
      F.reveal(s0, s1, .45, 3.0, .4, st.trim.map((v) => v * .5), STONE);
      const d = -.36, fc = [.05, .04, .035];
      F.wall(s0, s1, 2.92, 3.0, d, fc, METAL); F.wall(s0, s1, .45, .55, d, fc, METAL); F.wall(s0, s1, 2.42, 2.48, d, fc, METAL);
      for (let k = 0, q = Math.max(2, Math.round((s1 - s0) / 1.3)); k <= q; k++) { const s = s0 + (s1 - s0 - .07) * k / q; F.wall(s, s + .07, .45, 3.0, d, fc, METAL); }
      if (isDoor) { const c = (s0 + s1) / 2; for (const s of [-.85, -.02, .81]) F.wall(c + s, c + s + .07, 0, 2.45, d + .03, [.55, .4, .2], METAL); for (const s of [-.16, .11]) F.box(c + s, c + s + .05, .85, 1.55, d, d + .1, [.75, .6, .35], METAL); F.box(c - 1.2, c + 1.2, 0, .14, -.45, .55, [.5, .48, .45], STONE); F.box(c - 1.35, c + 1.35, 2.6, 2.72, 0, .85, [.05, .045, .04], METAL); F.flat(c - 1.0, c + 1.0, 2.595, .25, .6, -1, [1.6, 1.15, .65], LIGHT); }
      // peshlavha
      F.box(s0, s1, 3.12, 3.86, 0, .09, [.07, .06, .055], METAL);
      if (R() < .85) { const k = (R() * SHOPS.length) | 0, w = Math.min(s1 - s0 - .3, 2.9), c = (s0 + s1) / 2, u0 = (k % 2) * .5, v0 = 1 - ((k >> 1) + 1) / 8;
        front_(F, c, SHOPS[k]);
        mx.quad([F.P(c - w / 2, 3.16, .095), F.P(c + w / 2, 3.16, .095), F.P(c + w / 2, 3.82, .095), F.P(c - w / 2, 3.82, .095)], F.N, [[u0 + .01, v0 + .003], [u0 + .49, v0 + .003], [u0 + .49, v0 + .122], [u0 + .01, v0 + .122]], [1, 1, 1], SIGN); }
      if (!isDoor && R() < .4) { // soyabon
        const c = [[.22, .04, .035], [.035, .09, .07], [.05, .06, .13], [.45, .33, .18]][(R() * 4) | 0];
        mx.quad([F.P(s0, 3.02, .02), F.P(s1, 3.02, .02), F.P(s1, 2.55, .95), F.P(s0, 2.55, .95)], [F.N[0] * .43, .9, F.N[2] * .43], [[0, 0], [1, 0], [1, 1], [0, 1]], c, PLASTER, [.05, .03, .015]);
        mx.quad([F.P(s0, 3.0, .02), F.P(s1, 3.0, .02), F.P(s1, 2.53, .95), F.P(s0, 2.53, .95)], [-F.N[0] * .43, -.9, -F.N[2] * .43], [[0, 0], [1, 0], [1, 1], [0, 1]], c, PLASTER, c.map((v) => v * 1.2));
        F.wall(s0, s1, 2.38, 2.55, .95, c, PLASTER, c.map((v) => v * .6)); }
      lamps?.push(F.P((s0 + s1) / 2, 3.98, .42));
    }
    wallQ(0, W, 3.0, GF - .25);
  } else {
    wallQ(0, W, 0, GF - .25);
    F.box(0, W, 0, .6, -.1, .08, [.5, .47, .43], STONE, undefined, { bottom: false, sides: false });
    for (let i = 0; i < n; i += 2) { const s = m + i * bw + (bw - ww) / 2; F.glass(gm, s, s + ww, 1.3, 2.9, .012, R() * 90, 0); F.wall(s - .07, s, 1.23, 2.97, .03, st.frame, METAL); F.wall(s + ww, s + ww + .07, 1.23, 2.97, .03, st.frame, METAL); F.wall(s, s + ww, 2.9, 2.97, .03, st.frame, METAL); F.box(s - .1, s + ww + .1, 1.15, 1.3, 0, .1, st.trim, st.trimM); }
  }
  // karniz (birinchi qavat ustida)
  F.box(-.05, W + .05, GF - .25, GF + .05, -.1, .34, st.trim, st.trimM, undefined, { sides: true });
  if (front) F.flat(0, W, GF - .255, .1, .2, -1, [1.5, 1.05, .58], LIGHT);
  // ---- yuqori qavatlar ----
  const balcony = new Set(balc ? [1, n - 2].concat(n > 7 ? [(n / 2) | 0] : []).filter((i) => i >= 0 && R() < .8) : []);
  for (let f = 0; f < floors; f++) {
    const y0 = GF + .05 + f * FH, yn = f === floors - 1 ? H : y0 + FH;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const bal = balcony.has(i), bwid = bal ? Math.min(ww + .3, bw - .4) : ww, a = m + i * bw + (bw - bwid) / 2, s1 = a + bwid;
      const wy0 = y0 + (bal ? .06 : .85), wy1 = y0 + .85 + st.wh;
      wallQ(s, a, y0, yn); wallQ(a, s1, y0, wy0); wallQ(a, s1, wy1, yn);
      F.reveal(a, s1, wy0, wy1, .22, st.trim.map((v) => v * .85), st.trimM, up(wy0));
      windowUnit(F, gm, a, s1, wy0, wy1, R() * 90, st, bal);
      if (!bal) F.box(a - .09, s1 + .09, wy0 - .1, wy0, -.02, .1, st.trim, st.trimM, up(wy0));
      if (st.lintel) F.box(a - .11, s1 + .11, wy1, wy1 + .2, -.02, .05, st.trim, st.trimM, up(wy1), { bottom: false });
      if (bal) {
        const p0 = a - .38, p1 = s1 + .38, D = .95, rc = st.frame[0] > .3 ? [.10, .09, .085] : st.frame;
        F.box(p0, p1, y0 - .12, y0 + .04, 0, D, st.trim, st.trimM);
        F.box(p0, p1, y0 + 1.04, y0 + 1.1, D - .07, D, rc, METAL);
        for (let q = p0; q <= p1 - .02; q += .14) F.wall(q, q + .025, y0 + .04, y0 + 1.05, D - .03, rc, METAL);
        for (const e of [p0, p1 - .03]) { F.box(e, e + .03, y0 + 1.04, y0 + 1.1, 0, D - .05, rc, METAL); for (let q = .12; q < D - .08; q += .16) F.jamb(e + .015, y0 + .04, y0 + 1.05, q, q + .025, e === p0 ? -1 : 1, rc, METAL); }
        if (R() < .4) F.box(p0 + .15, p0 + .5, y0 + .04, y0 + .42, D - .45, D - .12, [.35, .18, .1], PLASTER);
      } else if (R() < .14) F.box(s1 + .12, Math.min(s1 + .92, m + (i + 1) * bw + .3), wy0 + .1, wy0 + .65, 0, .3, [.62, .63, .62], PLASTER); // konditsioner
      s = s1;
    }
    wallQ(s, W, y0, yn);
    if (f > 0 && f % 3 === 0) F.box(0, W, y0 - .1, y0 + .06, -.02, .09, st.trim, st.trimM, undefined, { sides: false });
  }
  // yuqori karniz va parapet
  F.box(-.2, W + .2, H, H + .22, -.1, .42, st.trim, st.trimM);
  F.box(-.05, W + .05, H + .22, H + 1.0, -.28, .02, col.map((v) => v * .9), st.wall, undefined, { bottom: false });
  F.flat(0, W, H + 1.0, -.28, .02, 1, st.trim, st.trimM);
  F.box(-.1, W + .1, H + 1.0, H + 1.1, -.34, .1, st.trim, st.trimM);
  F.wall(0, W, H, H + 1.0, -.28, [.3, .3, .3], PLASTER);
}

// ---------- savdo markazi (katta vitrinalar, soyabon, tik qovurg'alar): bitta tomon ----------
function mallSide(mx, gm, F, w, H, R, lamps, violet, hasGate) {
    const nb = Math.max(2, Math.round(w / 6)), sw = w / nb, G = Math.min(5.0, H * .55), gate = hasGate ? (nb / 2) | 0 : -1;
    F.box(0, w, 0, .35, -.6, .08, [.5, .48, .45], STONE, undefined, { bottom: false, sides: false });
    for (let i = 0; i <= nb; i++) { const s = Math.min(w - .8, Math.max(0, i * sw - .4)); F.box(s, s + .8, .35, G, -.6, .12, [.82, .76, .66], STONE, undefined, { top: false, bottom: false }); }
    for (let i = 0; i < nb; i++) {
      const s0 = i * sw + .4, s1 = (i + 1) * sw - .4;
      F.glass(gm, s0, s1, .35, G - .9, -.55, R() * 90, 1); F.reveal(s0, s1, .35, G - .9, .55, [.3, .28, .25], STONE);
      const fc = [.06, .055, .05];
      for (let k = 0; k <= 3; k++) { const s = s0 + (s1 - s0 - .09) * k / 3; F.wall(s, s + .09, .35, G - .9, -.5, fc, METAL); }
      F.wall(s0, s1, .35, .47, -.5, fc, METAL); F.wall(s0, s1, 2.7, 2.8, -.5, fc, METAL);
      F.box(s0, s1, G - .9, G, -.3, .06, [.09, .08, .075], METAL);
      const k = (R() * SHOPS.length) | 0, c = (s0 + s1) / 2, u0 = (k % 2) * .5, v0 = 1 - ((k >> 1) + 1) / 8;
      front_(F, c, SHOPS[k]);
      mx.quad([F.P(c - 1.6, G - .78, .065), F.P(c + 1.6, G - .78, .065), F.P(c + 1.6, G - .12, .065), F.P(c - 1.6, G - .12, .065)], F.N, [[u0 + .01, v0 + .003], [u0 + .49, v0 + .003], [u0 + .49, v0 + .122], [u0 + .01, v0 + .122]], [1, 1, 1], SIGN);
      if (i === gate) { // kirish soyaboni
        const [gx, , gz] = F.P(c, 0, 4.4); Object.assign(MALLGATE, { x: gx, z: gz, yaw: Math.atan2(F.N[0], F.N[2]) });
        F.box(s0 - 1.5, s1 + 1.5, G - 1.05, G - .75, 0, 3.6, [.08, .075, .07], METAL); F.flat(s0 - 1.2, s1 + 1.2, G - 1.06, .4, 3.2, -1, [.5, .36, .2], PLASTER, [.6, .42, .22]);
        for (let a = s0 - .8; a < s1 + 1; a += 1.4) for (const d of [1.1, 2.6]) F.flat(a, a + .18, G - 1.065, d, d + .18, -1, [2.2, 1.6, .9], LIGHT);
        for (const a of [s0 - 1.3, s1 + 1.18]) F.box(a, a + .12, 0, G - 1.05, 3.3, 3.42, [.55, .42, .22], METAL);
      }
      lamps?.push(F.P(c, G + .25, .5));
    }
    // yuqori qavatlar: oyna lentasi + tik alyumin qovurg'alar
    F.box(-.1, w + .1, G, G + .55, -.2, .45, [.86, .82, .74], STONE);
    F.flat(0, w, G - .005, .15, .28, -1, [1.3, .95, .55], LIGHT);
    const floorsUp = Math.max(1, Math.round((H - G - 1.6) / 4)), fh = (H - G - 1.6) / floorsUp;
    for (let f = 0; f < floorsUp; f++) {
      const y0 = G + .55 + f * fh, y1 = y0 + fh - .45;
      for (let s = 0; s < w - .1; s += 3) F.glass(gm, s + .03, Math.min(w, s + 3) - .03, y0, y1, -.12, R() * 90, 0);
      F.box(0, w, y1, y1 + .45, -.2, .06, [.6, .6, .6], PLASTER, undefined, { sides: false });
    }
    for (let s = .1, k = 0; s < w - .1; s += 1.5, k++) {
      F.box(s, s + .09, G + .55, H - 1.0, -.12, .42, [.55, .57, .62], METAL, undefined, { bottom: false });
      if (violet && k % 6 === 3) F.wall(s + .02, s + .07, G + .8, H - 1.2, .425, [.45, .3, 1.1], LIGHT);
    }
    F.box(-.2, w + .2, H - 1.0, H - .15, -.2, .5, [.82, .79, .73], STONE);
    F.box(-.1, w + .1, H - .15, H + .75, -.4, .1, [.3, .31, .34], METAL, undefined, { bottom: false });
    F.flat(0, w, H - 1.005, .25, .34, -1, [1.3, .95, .55], LIGHT);
    F.wall(0, w, H - .15, H + .75, -.4, [.25, .25, .27], PLASTER);
}

// ---------- materiallar ----------
function arrayTexture(names, srgb) {
  const S = 512, data = new Uint8Array(S * S * 4 * names.length), c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
  names.forEach((n, i) => { x.fillStyle = srgb ? '#b9b4ac' : '#8080ff'; x.fillRect(0, 0, S, S); const img = textures.get(n)?.image; if (img && img.width > 1) x.drawImage(img, 0, 0, S, S); data.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); });
  const t = new THREE.DataArrayTexture(data, S, S, names.length); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function wallMaterial() {
  const tA = arrayTexture(['brick_c', 'brickred_c', 'plaster_c', 'stone_c'], true), tN = arrayTexture(['brick_n', 'brickred_n', 'plaster_n', 'stone_n'], false), tS = signAtlas();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0 });
  return patch(mat, {
    key: 'arch', emiK: .85, envK: .8,
    vertex: (v, head) => { head.push('attribute float aMat; attribute vec3 aGlow; varying float vMat; varying vec3 vGlow; varying vec2 vBU;'); return v.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMat = aMat; vGlow = aGlow; vBU = uv;'); },
    fragment: (f, head) => {
      mat.userData.u = { tA: { value: tA }, tN: { value: tN }, tS: { value: tS } };
      head.push('varying float vMat; varying vec3 vGlow; varying vec2 vBU; uniform highp sampler2DArray tA, tN; uniform sampler2D tS;');
      f = f.replace('#include <map_fragment>', `
        int mt = int(vMat + .5); vec2 tuv = vBU / (mt == 2 ? 3.2 : mt == 3 ? 2.6 : 2.1);
        if (mt < 4) { vec3 tx = texture(tA, vec3(tuv, float(mt))).rgb; if (mt == 3) tx *= 1.25; if (mt == 2) tx *= .92; diffuseColor.rgb *= tx; }
        else if (mt >= 5) diffuseColor.rgb = vec3(.0);`)
        .replace('#include <color_fragment>', 'if (mt < 5) diffuseColor.rgb *= vColor.rgb;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mt == 4 ? .42 : mt == 3 ? .78 : .9;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mt == 4 ? .55 : 0.;')
        .replace('#include <normal_fragment_maps>', `if (mt < 4) {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(tuv), s1 = dFdy(tuv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0); vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
          float det = max(dot(T,T), dot(B,B)); if (det > 1e-20) { float sc = inversesqrt(det); vec3 nm = texture(tN, vec3(tuv, float(mt))).xyz * 2. - 1.; nm.xy *= .9; normal = normalize(mat3(T * sc, B * sc, normal) * nm); } }`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.2;
        if (mt == 5) totalEmissiveRadiance += texture(tS, vBU).rgb * 1.9;
        if (mt == 6) totalEmissiveRadiance += vColor.rgb * 1.5;`);
      return f;
    },
  });
}
function glassMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uRefl: facadeUniforms.uRefl, uN: facadeUniforms.uN },
    vertexShader: `attribute vec4 aWin; varying vec2 vU; flat varying vec4 vW; varying vec3 vP, vN; void main(){ vU=uv; vW=aWin; vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uRefl; varying vec2 vU; flat varying vec4 vW; varying vec3 vP, vN; ${SKY_GLSL} ${ROOM_GLSL} ${SHOP_GLSL}
    void main(){
      vec3 V=normalize(vP-cameraPosition), n=normalize(vN); vec3 T=normalize(cross(vec3(0.,1.,0.),n)); vec3 d=vec3(dot(V,T),V.y,dot(V,-n));
      vec2 cs=vW.xy; float seed=vW.z; vec2 f=clamp(vU,0.,1.); vec2 w=fwidth(vU); float lod=smoothstep(.25,.8,max(w.x,w.y));
      float h=hash1(vec2(seed,3.7)), h2=hash1(vec2(seed,11.3)), h3=hash1(vec2(seed,23.1));
      float fr=.05+.95*pow(1.-clamp(d.z,0.,1.),5.);
      vec3 pn=normalize(n+vec3(h-.5,h2-.5,h3-.5)*.018); vec3 refl=envRefl(uRefl,reflect(V,pn));
      vec3 c;
      if(vW.w<.5){
        float lit=step(h,.36);
        float tone=fract(h2*3.77+h3*1.9); vec3 lampC=tone<.62?vec3(1.22,.80,.46):tone<.84?vec3(1.05,.95,.82):tone<.93?vec3(.72,.86,1.12):vec3(.45,.55,1.0);
        vec3 inC=room(f,cs,d,h2,h3)*(.34+.85*h3*h3+.15*h)*lampC; inC=curtains(inC,f,h3,h2,max(w.x,w.y));
        inC=mix(inC,vec3(.55,.36,.19)*(.5+h3),lod*.7);
        // qorong'i xonada ham parda ko'rinadi
        vec3 dark=vec3(.008,.011,.022)+curtains(vec3(.0),f,h3,h2,max(w.x,w.y))*.035+refl*(fr+.17);
        c=mix(dark,inC+refl*(fr*.55+.035),lit);
      } else {
        vec3 sh=shop(vec2(f.x*cs.x+seed*7.,f.y*cs.y),cs.y+.05,d,smoothstep(.1,.5,max(w.x*cs.x,w.y*cs.y)*.35));
        float open=step(.16,h); sh=mix(sh*.14,sh*(.62+.3*h2),open);
        // xaridor siluetlari
        for(float k=0.;k<2.;k++){ float hx=hash1(vec2(seed+k*5.,1.)); if(hx>.55) continue; vec2 m=vec2(f.x*cs.x-(.4+hx*1.6*(cs.x-.8)),f.y*cs.y)*(1.+.12*k); sh=mix(sh,vec3(.05,.032,.025)*(1.+k),person(m)*.9*(1.-lod)); }
        c=sh+refl*(fr*.75+.05);
      }
      gl_FragColor=vec4(clamp(fogMix(c,vP,cameraPosition),0.,40.),1.);
    }`,
  });
}

/**
 * Haqiqiy kontur bo'yicha geometriyali fasadlar. houses: [{pts, floors, style, front}] (pts soat miliga teskari: normal tashqariga),
 * malls: [{pts, h, gate}]. Qisqa qirralar tekis devor bo'ladi.
 */
export function buildBuildings({ houses, malls, maxTris = 260000 }) {
  const group = new THREE.Group(), R = rng(67), lamps = [];
  SHOPFRONTS.length = 0;
  const wall = wallMaterial(), glass = glassMaterial();
  // uniformlarni shader bilan bog'lash
  const hook = wall.onBeforeCompile; wall.onBeforeCompile = (sh) => { hook(sh); Object.assign(sh.uniforms, wall.userData.u); };
  const add = (mx, gm) => { if (mx.i.length) { const m = new THREE.Mesh(mx.geometry(), wall); m.matrixAutoUpdate = false; group.add(m); } if (gm?.i.length) { const m = new THREE.Mesh(gm.geometry(true), glass); m.matrixAutoUpdate = false; group.add(m); } };
  // 8 ta sektor (ko'rinmaganlari chizilmaydi)
  const SEC = 8, sec = Array.from({ length: SEC }, () => [new Mesher(), new Mesher()]);
  const tris = () => sec.reduce((t, [a, b]) => t + (a.i.length + b.i.length) / 3, 0);
  const at = (p) => sec[(Math.floor((Math.atan2(p[1], p[0]) / TAU + .5) * SEC)) % SEC];
  const edges = (pts, fn) => { for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > .2) fn(a, l, [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], i); } };
  const done = new Set();
  for (const [bi, m] of malls.entries()) {
    const [mx, gm] = at(m.pts[0]);
    let longest = -1, best = 0; edges(m.pts, (a, l, n, i) => { if (l > best) { best = l; longest = i; } });
    edges(m.pts, (a, l, n, i) => { const F = facade(mx, a, n); if (l < 7) F.wall(0, l, 0, m.h + .6, 0, [.62, .58, .52], STONE); else mallSide(mx, gm, F, l, m.h, R, lamps, true, m.gate && i === longest); });
  }
  for (const [bi, h] of houses.entries()) {
    if (tris() > maxTris) break;
    const [mx, gm] = at(h.pts[0]), st = STYLES[h.style % STYLES.length], H = GF + h.floors * FH;
    edges(h.pts, (a, l, n) => {
      const F = facade(mx, a, n);
      if (l < 4.2) { F.wall(0, l, 0, H + 1.0, 0, st.tint.map((v) => v * .9), st.wall); F.box(0, l, H, H + .22, -.1, .3, st.trim, st.trimM); }
      else side(mx, gm, F, l, h.floors, st, R, { front: h.front && l > 7, balc: l > 9, lamps });
    });
    done.add(bi);
  }
  for (const [mx, gm] of sec) add(mx, gm);
  return { group, lamps, done, heightOf: (floors) => GF + floors * FH, tris: tris() };
}
