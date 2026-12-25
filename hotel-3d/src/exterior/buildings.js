// Haqiqiy geometriyali binolar: park atrofidagi turar-joy halqasi (deraza o'yiqlari, romlar, balkonlar, karnizlar,
// birinchi qavat do'konlari), savdo markazi podiumi va park pavilyon-qahvaxonalari. Teksturalar PBR (g'isht, suvoq, tosh).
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

/** c = markaz [x,z], out = bog'ga qaragan tomon normali */
function house(mx, gm, c, out, W, D, floors, st, R, lamps) {
  const u = [out[1], -out[0]], H = GF + floors * FH;
  const corner = (n, w, depth) => { const t = [n[1], -n[0]]; return [c[0] + n[0] * depth / 2 - t[0] * w / 2, c[1] + n[1] * depth / 2 - t[1] * w / 2]; };
  const faces = [[out, W, D, { front: true, balc: true, lamps }], [[-out[0], -out[1]], W, D, { front: false, balc: true }], [u, D, W, { front: false }], [[-u[0], -u[1]], D, W, { front: false }]];
  for (const [n, w, depth, o] of faces) side(mx, gm, facade(mx, corner(n, w, depth), n), w, floors, st, R, o);
  // tom: ruberoid, zinapoya xonasi, konditsionerlar, antennalar
  const F = facade(mx, corner(out, W, D), out);
  F.flat(0, W, H + .05, -D, 0, 1, [.13, .135, .14], PLASTER);
  const s = 2 + R() * (W - 8); F.box(s, s + 3.4, H, H + 2.7, -D * .72, -D * .42, st.tint.map((v) => v * .75), st.wall, undefined, { bottom: false }); F.box(s - .15, s + 3.55, H + 2.7, H + 2.85, -D * .74, -D * .40, st.trim, st.trimM);
  for (let k = 0, q = 2 + (R() * 4 | 0); k < q; k++) { const a = 1 + R() * (W - 3), d = -D + 1.5 + R() * (D - 3.5); F.box(a, a + 1.3, H + .05, H + .85, d, d + .9, [.45, .46, .47], PLASTER, undefined, { bottom: false }); F.flat(a + .15, a + 1.15, H + .86, d + .15, d + .75, 1, [.06, .065, .07], METAL); }
  if (R() < .6) { const a = 1 + R() * (W - 2); F.box(a, a + .07, H, H + 4.5, -D / 2, -D / 2 + .07, [.2, .2, .22], METAL); F.box(a - .6, a + .66, H + 3.9, H + 3.96, -D / 2, -D / 2 + .05, [.2, .2, .22], METAL); }
}

// ---------- savdo markazi podiumi (katta vitrinalar, soyabon, tik qovurg'alar) ----------
function mallBlock(mx, gm, cx, cz, W, D, H, lamps, violet = true) {
  const faces = [[[0, 1], W, D], [[0, -1], W, D], [[1, 0], D, W], [[-1, 0], D, W]];
  const R = rng(5);
  for (const [n, w, depth] of faces) {
    const t = [n[1], -n[0]], F = facade(mx, [cx + n[0] * depth / 2 - t[0] * w / 2, cz + n[1] * depth / 2 - t[1] * w / 2], n);
    const nb = Math.max(2, Math.round(w / 6)), sw = w / nb, G = Math.min(5.0, H * .55), gate = (nb / 2) | 0;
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
      mx.quad([F.P(c - 1.6, G - .78, .065), F.P(c + 1.6, G - .78, .065), F.P(c + 1.6, G - .12, .065), F.P(c - 1.6, G - .12, .065)], F.N, [[u0 + .01, v0 + .003], [u0 + .49, v0 + .003], [u0 + .49, v0 + .122], [u0 + .01, v0 + .122]], [1, 1, 1], SIGN);
      if (i === gate) { // kirish soyaboni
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
  const F = facade(mx, [cx - W / 2, cz + D / 2], [0, 1]);
  F.flat(0, W, H - .12, -D, 0, 1, [.16, .165, .175], PLASTER);
  for (let i = 0; i < 46; i++) { const a = 2 + R() * (W - 6), d = -D + 2 + R() * (D - 6), w = 1.4 + R() * 3, q = 1 + R() * 2.2, h = .6 + R() * 1.4; F.box(a, a + w, H - .12, H + h, d, d + q, [.38, .39, .41], PLASTER, undefined, { bottom: false }); }
}

// ---------- pavilyon-qahvaxona ----------
function pavilion(mx, pane, x, z, rot, R) {
  const c = Math.cos(rot), s = Math.sin(rot), W = 15, D = 9, H = 3.9;
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const F = (n) => { const w = n[0] ? D : W, depth = n[0] ? W : D, t = [n[1], -n[0]], nw = [n[0] * c + n[1] * s, -n[0] * s + n[1] * c]; return [facade(mx, at(n[0] * depth / 2 - t[0] * w / 2, n[1] * depth / 2 - t[1] * w / 2), nw), w]; };
  const [fr] = F([0, 1]);
  // pol, tom plitasi, shift
  fr.box(-.3, W + .3, 0, .18, -D - .3, .3, [.62, .58, .52], STONE, [.05, .035, .02], { bottom: false });
  fr.box(-1.3, W + 1.3, H, H + .42, -D - 1.3, 1.7, [.10, .095, .09], METAL, undefined, { bottom: false });
  fr.box(-1.1, W + 1.1, H + .42, H + .47, -D - 1.1, 1.5, [.13, .125, .12], PLASTER, undefined, { bottom: false });
  // tom: parapet, shag'al chetlar, yog'och pergola reykalari, zenit derazalar va konditsioner
  for (const [a0, a1, d0, d1] of [[-1.3, W + 1.3, 1.5, 1.7], [-1.3, W + 1.3, -D - 1.3, -D - 1.1], [-1.3, -1.1, -D - 1.1, 1.5], [W + 1.1, W + 1.3, -D - 1.1, 1.5]]) fr.box(a0, a1, H + .42, H + .72, d0, d1, [.2, .19, .18], METAL, undefined, { bottom: false });
  for (let a = .4; a < 6.4; a += .42) fr.box(a, a + .16, H + .5, H + .58, -D + .4, .6, [.34, .2, .1], PLASTER, undefined, { bottom: false });
  for (const a of [7.6, 10.4]) { fr.box(a, a + 1.8, H + .47, H + .66, -6.4, -3.6, [.1, .1, .11], METAL, undefined, { bottom: false }); fr.flat(a + .12, a + 1.68, H + .665, -6.28, -3.72, 1, [.75, .5, .28], LIGHT); }
  for (const [a, d] of [[13, -7], [13, -2.2], [8, -.9]]) { fr.box(a, a + 1.3, H + .47, H + 1.05, d, d + .9, [.45, .46, .47], METAL, undefined, { bottom: false }); fr.box(a + .15, a + 1.15, H + 1.05, H + 1.09, d + .1, d + .8, [.08, .08, .09], METAL, undefined, { bottom: false }); }
  fr.flat(-1.3, W + 1.3, H - .002, -D - 1.3, 1.7, -1, [.55, .36, .2], PLASTER, [.22, .14, .07]);
  for (let a = .6; a < W; a += 1.7) for (let d = -D + 1; d < 1.6; d += 2.2) fr.flat(a, a + .14, H - .006, d, d + .14, -1, [2.0, 1.45, .8], LIGHT);
  // shisha devorlar va romlar
  for (const n of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    const [f, w] = F(n), back = n[1] < 0;
    if (back) {
      f.wall(0, w, .18, H, 0, [.55, .34, .2], PLASTER, [.06, .04, .02]);
      fr.wall(0, W, .18, H, -D + .03, [.62, .42, .26], PLASTER, [.30, .19, .09]);
      for (let a = 1; a < W - 1.6; a += 2.2) for (const y of [1.6, 2.15, 2.7]) { fr.box(a, a + 1.6, y, y + .05, -D + .03, -D + .34, [.25, .15, .08], PLASTER, [.2, .12, .05]); for (let q = a + .08; q < a + 1.5; q += .16 + R() * .09) fr.box(q, q + .09, y + .05, y + .2 + R() * .18, -D + .1, -D + .24, [.2 + R() * .5, .1 + R() * .3, .05 + R() * .2], PLASTER, [.18, .1, .05]); }
      continue; }
    for (let a = 0; a <= w + .01; a += w / Math.round(w / 1.9)) f.box(Math.max(0, a - .04), Math.min(w, a + .04), .18, H, -.05, .05, [.05, .045, .04], METAL, undefined, { top: false, bottom: false });
    f.box(0, w, 2.75, 2.82, -.04, .04, [.05, .045, .04], METAL); f.box(0, w, .18, .3, -.05, .05, [.05, .045, .04], METAL);
    f.wall(0, w, .18, H, -.015, [1, 1, 1], PLASTER, undefined, pane);
  }
  // ichkarida: peshtaxta, stollar, stullar; tashqarida: ayvon stollari
  fr.box(3, 10, .18, 1.25, -D + 1.3, -D + 2.0, [.28, .16, .09], PLASTER, [.10, .06, .03]);
  fr.box(2.9, 10.1, 1.25, 1.32, -D + 1.25, -D + 2.1, [.75, .7, .62], STONE, [.12, .09, .05]);
  fr.box(7.6, 8.3, 1.32, 1.8, -D + 1.45, -D + 1.85, [.55, .57, .6], METAL, [.04, .03, .02]);
  const seats = [];
  const table = (a, d, y, warm) => {
    const g = warm ? [.10, .065, .032] : [.02, .013, .007];
    fr.box(a - .36, a + .36, y + .72, y + .76, d - .36, d + .36, [.55, .4, .26], PLASTER, g);
    fr.box(a - .035, a + .035, y, y + .72, d - .035, d + .035, [.07, .065, .06], METAL, undefined, { top: false, bottom: false });
    for (const sd of [-1, 1]) { const q = a + sd * .62; fr.box(q - .23, q + .23, y + .44, y + .49, d - .23, d + .23, [.16, .09, .05], PLASTER, g); fr.box(q + sd * .19, q + sd * .23, y + .49, y + .95, d - .23, d + .23, [.16, .09, .05], PLASTER, g); for (const l of [-.19, .16]) for (const k of [-.19, .16]) fr.box(q + l, q + l + .035, y, y + .44, d + k, d + k + .035, [.07, .065, .06], METAL, undefined, { top: false, bottom: false }); seats.push([...fr.P(q, y, d), sd, Math.atan2(-sd * c, sd * s)]); }
    fr.box(a - .06, a + .06, y + .76, y + .9, d - .06, d + .06, [1.4, .95, .45], LIGHT);
  };
  for (const a of [2.4, 6.4, 11.2]) table(a, -2.2, .18, true);
  table(12.8, -5.2, .18, true);
  for (const a of [1.6, 5.4, 9.6, 13.4]) table(a, 2.9, 0, false);
  for (const a of [-.9, W + .9]) { fr.box(a - .35, a + .35, 0, .7, 1.6, 2.3, [.3, .29, .28], STONE); }
  return seats;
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
 * lots: [{x, z, t (burchak), w, floors, style}] — PARK markazi atrofida; old tomoni bog'ga qaragan.
 * blocks: [{x,z,w,d,h}] savdo markazi podiumlari; pavs: [[x,z,rot]]
 */
export function buildBuildings({ lots, blocks, pavs }) {
  const group = new THREE.Group(), R = rng(67), lamps = [], seats = [];
  const wall = wallMaterial(), glass = glassMaterial();
  // uniformlarni shader bilan bog'lash
  const hook = wall.onBeforeCompile; wall.onBeforeCompile = (sh) => { hook(sh); Object.assign(sh.uniforms, wall.userData.u); };
  const add = (mx, gm, order = 0) => { if (mx.i.length) { const m = new THREE.Mesh(mx.geometry(), wall); m.matrixAutoUpdate = false; group.add(m); } if (gm?.i.length) { const m = new THREE.Mesh(gm.geometry(true), glass); m.matrixAutoUpdate = false; m.renderOrder = order; group.add(m); } };
  // halqa: 8 ta sektor (ko'rinmaganlari chizilmaydi)
  const SEC = 8, sec = Array.from({ length: SEC }, () => [new Mesher(), new Mesher()]);
  for (const l of lots) {
    const k = ((Math.floor(((l.t % TAU) + TAU) % TAU / TAU * SEC)) % SEC); const [mx, gm] = sec[k];
    const out = [-Math.cos(l.t), -Math.sin(l.t)];
    house(mx, gm, [l.x, l.z], out, l.w, l.d || 14, l.floors, STYLES[l.style % STYLES.length], R, lamps);
  }
  for (const [mx, gm] of sec) add(mx, gm);
  { const mx = new Mesher(), gm = new Mesher(); for (const b of blocks) mallBlock(mx, gm, b.x, b.z, b.w, b.d, b.h, lamps, b.violet); add(mx, gm); }
  { const mx = new Mesher(), pane = new Mesher(); for (const [x, z, r] of pavs) seats.push(...pavilion(mx, pane, x, z, r, R));
    add(mx, null);
    const m = new THREE.Mesh(pane.geometry(), patch(new THREE.MeshStandardMaterial({ color: 0x223040, roughness: .04, metalness: .2, transparent: true, opacity: .16, depthWrite: false }), { key: 'pavglass', envK: 2.2 })); m.renderOrder = 3; group.add(m); }
  return { group, lamps, seats };
}
