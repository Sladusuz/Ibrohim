// 2D to'qnashuv dunyosi: odam (aylana) devor qutilari, ko'pburchaklar va doiralarga qarshi. Kamera nuri ham shu yerda.
// Shakl parametrlari: h - balandligi (kamera undan baland o'tsa to'smaydi), cam:false - kamerani umuman to'smaydi.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class World {
  constructor(cell = 8) { this.cell = cell; this.grid = new Map(); this.big = []; this.solids = []; this.movers = []; this.mark = 0; }
  add(s, x0, z0, x1, z1) {
    s.h ??= 3; s.cam ??= true; s.cells = [];
    const c = this.cell, i0 = Math.floor(x0 / c), i1 = Math.floor(x1 / c), j0 = Math.floor(z0 / c), j1 = Math.floor(z1 / c);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 30) { this.big.push(s); return s; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = `${i},${j}`; let l = this.grid.get(k); if (!l) this.grid.set(k, (l = [])); l.push(s); s.cells.push(l); }
    return s;
  }
  box(x0, z0, x1, z1, o = {}) { return this.add({ ...o, t: 'box', x0, z0, x1, z1 }, x0, z0, x1, z1); }
  circle(x, z, r, o = {}) { return this.add({ ...o, t: 'circle', x, z, r }, x - r, z - r, x + r, z + r); }
  /** points: [[x,z], ...] - to'la (ichiga kirib bo'lmaydigan) ko'pburchak */
  poly(points, o = {}) { const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]); return this.add({ ...o, t: 'poly', p: points }, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); }
  /** burilgan quti: w - lokal x, d - lokal z, ry - three.js rotation.y */
  obox(x, z, w, d, ry, o = {}) {
    const c = Math.cos(ry), s = Math.sin(ry);
    return this.poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const lx = a * w / 2, lz = b * d / 2; return [x + lx * c + lz * s, z - lx * s + lz * c]; }), o);
  }
  /** ixtiyoriy hudud: blocked(x, z) -> true bo'lsa kirib bo'lmaydi */
  solid(blocked) { this.solids.push(blocked); return blocked; }
  remove(s) {
    if (!s) return;
    for (const l of [this.big, this.solids, this.movers, ...(s.cells || [])]) { const i = l.indexOf(s); if (i >= 0) l.splice(i, 1); }
  }
  each(x0, z0, x1, z1, fn) {
    const m = ++this.mark, c = this.cell;
    for (const s of this.big) fn(s);
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) {
      const l = this.grid.get(`${i},${j}`); if (l) for (const s of l) if (s.mark !== m) { s.mark = m; fn(s); }
    }
  }
  blocked(x, z) { for (const f of this.solids) if (f(x, z)) return true; return false; }
  /** p = {x, z} ni shakllardan tashqariga suradi; surilgan bo'lsa true */
  push(p, r) {
    let hit = false;
    const out = (cx, cz, inside) => { // (cx,cz) - shakl chetidagi eng yaqin nuqta
      let dx = p.x - cx, dz = p.z - cz; const d = Math.hypot(dx, dz);
      if (!inside && (d >= r || d < 1e-9)) return;
      if (inside) { if (d < 1e-9) return; dx = -dx; dz = -dz; }
      p.x = cx + dx / d * r; p.z = cz + dz / d * r; hit = true;
    };
    this.each(p.x - r, p.z - r, p.x + r, p.z + r, (s) => {
      if (s.t === 'circle') {
        const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = r + s.r;
        if (d < m) { p.x = s.x + (d > 1e-6 ? dx / d : 1) * m; p.z = s.z + (d > 1e-6 ? dz / d : 0) * m; hit = true; }
      } else if (s.t === 'box') {
        if (p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1) {
          const e = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], k = e.indexOf(Math.min(...e));
          if (k === 0) p.x = s.x0 - r; else if (k === 1) p.x = s.x1 + r; else if (k === 2) p.z = s.z0 - r; else p.z = s.z1 + r; hit = true;
        } else out(clamp(p.x, s.x0, s.x1), clamp(p.z, s.z0, s.z1), false);
      } else {
        const P = s.p; let inside = false, best = 1e18, bx = 0, bz = 0;
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          const [ax, az] = P[j], [cx, cz] = P[i];
          if ((az > p.z) !== (cz > p.z) && p.x < (cx - ax) * (p.z - az) / (cz - az) + ax) inside = !inside;
          const ux = cx - ax, uz = cz - az, t = clamp(((p.x - ax) * ux + (p.z - az) * uz) / (ux * ux + uz * uz || 1), 0, 1);
          const qx = ax + ux * t, qz = az + uz * t, d = (p.x - qx) ** 2 + (p.z - qz) ** 2;
          if (d < best) { best = d; bx = qx; bz = qz; }
        }
        out(bx, bz, inside);
      }
    });
    for (const f of this.movers) if (f(p, r)) hit = true;
    return hit;
  }
  /** p ni (dx,dz) ga yuritadi: kichik qadamlar, devor bo'ylab sirpanish. Devorga tegilsa true. */
  move(p, dx, dz, r) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * .5))); let hit = false;
    for (let k = 0; k < n; k++) {
      const free = this.blocked(p.x, p.z), px = p.x, pz = p.z; // allaqachon ichida qolgan bo'lsa chiqishga ruxsat
      if (free || !this.blocked(p.x + dx / n, p.z)) p.x += dx / n; else hit = true;
      if (free || !this.blocked(p.x, p.z + dz / n)) p.z += dz / n; else hit = true;
      for (let i = 0; i < 3 && this.push(p, r); i++) hit = true;
      if (!free && this.blocked(p.x, p.z)) { p.x = px; p.z = pz; hit = true; }
    }
    return hit;
  }
  /** kamera nuri a -> b (Vector3): birinchi to'siqqacha ulush (0..1) */
  cast(a, b, pad = .2) {
    let best = 1; const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y;
    const take = (t, s) => { if (t > 1e-4 && t < best && a.y + dy * t < s.h) best = t; };
    this.each(Math.min(a.x, b.x) - pad, Math.min(a.z, b.z) - pad, Math.max(a.x, b.x) + pad, Math.max(a.z, b.z) + pad, (s) => {
      if (!s.cam) return;
      if (s.t === 'circle') {
        const ox = a.x - s.x, oz = a.z - s.z, A = dx * dx + dz * dz, B = 2 * (ox * dx + oz * dz), D = B * B - 4 * A * (ox * ox + oz * oz - (s.r + pad) ** 2);
        if (D > 0 && A > 0) take((-B - Math.sqrt(D)) / (2 * A), s);
      } else if (s.t === 'box') {
        let t0 = -1e9, t1 = 1e9;
        for (const [o, d, lo, hi] of [[a.x, dx, s.x0 - pad, s.x1 + pad], [a.z, dz, s.z0 - pad, s.z1 + pad]]) {
          if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return; continue; }
          const u = (lo - o) / d, v = (hi - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
        }
        if (t0 <= t1) take(t0, s);
      } else for (let i = 0, j = s.p.length - 1; i < s.p.length; j = i++) {
        const [px, pz] = s.p[j], ex = s.p[i][0] - px, ez = s.p[i][1] - pz, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
        const t = ((px - a.x) * ez - (pz - a.z) * ex) / den, u = ((px - a.x) * dz - (pz - a.z) * dx) / den;
        if (u >= 0 && u <= 1) take(t, s);
      }
    });
    return best;
  }
}
