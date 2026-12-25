import { PHONE } from '../mobile.js';
// Yer: haqiqiy PBR teksturali o't / asfalt / plitka / tosh, bordyurlar, yo'l chiziqlari, hovuz va uning tosh hoshiyasi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKY_GLSL } from '../sky.js';
import { uniforms, emiGLSL, patch } from './shared.js';
import { textures } from './assets.js';
import { Track, DRIVEWAY, BEDS, signedArea } from './layout.js';
import { SUN } from './lights.js';

const TAU = Math.PI * 2;
export const GROUND_TEX = {
  grass_c: { srgb: true }, grass_n: {}, asphalt_c: { srgb: true }, asphalt_n: {},
  cobble_c: { srgb: true }, cobble_n: {}, granite_c: { srgb: true }, soil_c: { srgb: true }, soil_n: {}, stone_c: { srgb: true }, stone_n: {},
};

// sirt turlari: 0 o't, 1 asfalt, 2 plitka, 3 tosh yo'lka, 4 granit, 5 tuproq, 6 oq bo'yoq, 7 sport maydoni, 8 velo yo'lak, 9 uzoq shahar yeri
const GRASS = 0, ASPHALT = 1, PAVING = 2, COBBLE = 3, GRANITE = 4, SOIL = 5, PAINT = 6, COURT = 7, CYCLE = 8, FAR = 9;
function groundMaterial(noise) {
  const T = (n) => ({ value: textures.get(n) });
  return new THREE.ShaderMaterial({
    // qatlamlar bitta geometriyada tartib bilan chiziladi (ustma-ust): chuqurlik testi "har doim o'tadi", z-fighting yo'q
    depthFunc: THREE.AlwaysDepth, side: THREE.DoubleSide,
    uniforms: { uE: uniforms.uE, uN: { value: noise },
      tG: T('grass_c'), tGn: T('grass_n'), tAs: T('asphalt_c'), tAsn: T('asphalt_n'),
      tC: T('cobble_c'), tCn: T('cobble_n'), tGr: T('granite_c'), tS: T('soil_c'), tSn: T('soil_n') },
    vertexShader: `attribute float aS; flat varying float vS; varying vec3 vP; void main(){ vS=aS; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uN,tG,tGn,tAs,tAsn,tC,tCn,tGr,tS,tSn; flat varying float vS; varying vec3 vP; ${SKY_GLSL} ${emiGLSL}
    void main(){
      vec2 p=vP.xz; int k=int(vS+.5);
      vec3 mac=texture2D(uN,p*.0065).rgb, mid=texture2D(uN,p*.037).rgb;
      vec2 pr=mat2(.8,.6,-.6,.8)*p;
      float dist=distance(vP,cameraPosition);
      vec3 al=vec3(.12); vec2 nm=vec2(0.); float rough=.95, hard=1.;
      // teksturalar shartsiz o'qiladi (mip chegaralarida choklar chiqmasin)
      vec3 g1=texture2D(tG,p/2.7).rgb, g2=texture2D(tG,pr/8.3).rgb; vec2 gn=texture2D(tGn,p/2.7).xy;
      vec3 a1=texture2D(tAs,p/2.6).rgb, a2=texture2D(tAs,pr/9.7).rgb; vec2 an=texture2D(tAsn,p/2.6).xy;
      vec3 cb=texture2D(tC,p/2.1).rgb; vec2 cbn=texture2D(tCn,p/2.1).xy;
      vec3 gr1=texture2D(tGr,p/1.3).rgb, so=texture2D(tS,p/1.9).rgb; vec2 son=texture2D(tSn,p/1.9).xy;
      if(k==0){ hard=0.;
        al=mix(g1,g2,.38)*vec3(1.75,1.6,.95)*(.72+.56*mid.g)*mix(vec3(1.),vec3(1.22,1.08,.72),smoothstep(.45,.75,mac.r));
        float sv=dot(p,vec2(.83,.56))/1.6, fw=fwidth(sv); al*=.88+.24*mix(step(.5,fract(sv*.5)),.5,smoothstep(.35,1.,fw));
        nm=(gn*2.-1.)*.45; }
      else if(k==1||k==6){ // asfalt: yamoqlar, siyrak ho'l joylar; 6 - ustidagi oq chiziq
        vec3 c=mix(a1,a2,.3); float l=dot(c,vec3(.3,.6,.1));
        al=vec3(l)*vec3(1.04,1.,.95)*(.86+.34*mid.b)*(.86+.28*mac.g); nm=(an*2.-1.)*.35;
        float wet=smoothstep(.72,.9,texture2D(uN,p*.021).g); rough=mix(.84,.55,wet); al*=1.-.18*wet;
        if(k==6){ al=mix(al,vec3(.55,.54,.50)*(.75+.5*l*3.),1.-.6*smoothstep(150.,600.,dist)); rough=.6; } }
      else if(k==2){ // granit plitkalar (60x30 sm)
        vec2 s=p/vec2(.6,.3); s.x+=.5*mod(floor(s.y),2.); vec2 fw=fwidth(s); vec2 e=(.5-abs(fract(s)-.5))*vec2(.6,.3);
        float far=smoothstep(.12,.45,max(fw.x,fw.y)); float jt=(1.-smoothstep(.004,.012+fw.y*.3,min(e.x,e.y)))*(1.-far);
        float h=mix(hash1(floor(s)),.5,far);
        al=gr1*(.25+.12*h)*mix(vec3(1.02,.98,.93),vec3(.9,.94,1.),step(.7,h))*(.85+.3*mid.r)*(1.-.5*jt);
        nm=(e.x<.012?vec2(sign(fract(s.x)-.5)*.5,0.):e.y<.012?vec2(0.,sign(fract(s.y)-.5)*.5):vec2(0.))*(1.-far); rough=.5; }
      else if(k==3){ al=cb*vec3(.82,.76,.68); nm=cbn*2.-1.; rough=.72; }
      else if(k==4){ vec2 s=p/vec2(1.2,.8); s.x+=.5*mod(floor(s.y),2.); vec2 f=abs(fract(s)-.5), fw=fwidth(s); float jt=max(smoothstep(.5-.008-fw.x,.5,f.x),smoothstep(.5-.012-fw.y,.5,f.y))*(1.-smoothstep(.15,.5,max(fw.x,fw.y)));
        al=gr1*(.32+.16*hash1(floor(s)))*vec3(1.02,.98,.94)*(1.-.45*jt); rough=.3; }
      else if(k==5){ hard=0.; al=so*.85; nm=son*2.-1.; }
      else if(k==7){ al=vec3(.028,.085,.045)*(.85+.3*mid.g); rough=.8; }
      else if(k==8){ al=vec3(.16,.048,.032)*(.8+.4*dot(a1,vec3(.33))*2.); rough=.8; }
      if(k==9){ vec2 b=p/vec2(95.,74.); vec2 f=abs(fract(b)-.5); float s=max(smoothstep(.42,.5,f.x),smoothstep(.40,.5,f.y)); float nn=hash1(floor(b+.5)); vec3 c=vec3(.040,.046,.072)+vec3(1.,.55,.22)*s*s*(.05+.16*nn)*(.5+mid.g);
        gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); return; }
      nm*=1.1*(1.-smoothstep(60.,220.,dist)*.8);
      vec3 n=normalize(vec3(nm.x,1.,nm.y));
      vec3 V=normalize(vP-cameraPosition);
      vec3 em=emi(p+n.xz*.9);
      vec3 sunD=vec3(${SUN.dir.join(',')});
      vec3 amb=mix(vec3(.17,.215,.40),vec3(.215,.225,.27),hard);
      vec3 c=al*(amb*(.75+.25*n.y)+vec3(${SUN.color.join(',')})*${(SUN.intensity / Math.PI).toFixed(3)}*max(dot(n,sunD),0.)+em*2.35);
      // yaltiroq aks: osmon va chiroqlarning cho'zilgan izi
      vec3 r=reflect(V,n); r.y=abs(r.y)+.001; float fr=.025+.975*pow(1.-max(dot(-V,n),0.),5.); float gl=(1.-rough)*(1.-rough);
      vec2 rq=p+r.xz/max(r.y,.09)*2.6;
      vec3 sk=skyBase(r); sk=mix(sk,vec3(dot(sk,vec3(.3,.6,.1))),.45*hard);
      c+=(sk*1.5*fr + emi(rq)*(.10+.9*fr))*gl;
      gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); }`,
  });
}

/** yer qatlamlari: uchburchaklar qo'shilgan tartibda chiziladi */
class Layers {
  constructor() { this.p = []; this.s = []; }
  tri(a, b, c, s) { this.p.push(a[0], 0, a[1], b[0], 0, b[1], c[0], 0, c[1]); this.s.push(s, s, s); }
  quad(a, b, c, d, s) { this.tri(a, b, c, s); this.tri(a, c, d, s); }
  poly(o, holes, s) {
    const v = (l) => l.map((q) => new THREE.Vector2(q[0], q[1])), all = [o, ...holes].flat();
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v(o), holes.map(v))) this.tri(all[a], all[b], all[c], s);
  }
  /** kengligi w bo'lgan tasma, burilishlarda yumaloq */
  ribbon(P, w, s, caps = true) {
    const h = w / 2;
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue; const nx = -(b[1] - a[1]) / l * h, nz = (b[0] - a[0]) / l * h; this.quad([a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz], s); }
    const seg = w > 8 ? 10 : 6;
    for (let i = 0; i < P.length; i++) {
      if (!caps && (i === 0 || i === P.length - 1)) continue;
      if (i && i < P.length - 1) { const ax = P[i][0] - P[i - 1][0], az = P[i][1] - P[i - 1][1], bx = P[i + 1][0] - P[i][0], bz = P[i + 1][1] - P[i][1]; if (Math.abs(ax * bz - az * bx) * h < .12 * Math.hypot(ax, az) * Math.hypot(bx, bz)) continue; }
      const c = P[i]; for (let k = 0; k < seg; k++) { const a = k / seg * TAU, b = (k + 1) / seg * TAU; this.tri(c, [c[0] + Math.cos(a) * h, c[1] + Math.sin(a) * h], [c[0] + Math.cos(b) * h, c[1] + Math.sin(b) * h], s); }
    }
  }
  /** markazi (x,z), yo'nalishi (dx,dz), uzunligi len, eni w */
  bar(x, z, dx, dz, len, w, s = PAINT) { const nx = -dz * w / 2, nz = dx * w / 2, ex = dx * len / 2, ez = dz * len / 2; this.quad([x - ex - nx, z - ez - nz], [x + ex - nx, z + ez - nz], [x + ex + nx, z + ez + nz], [x - ex + nx, z - ez + nz], s); }
  mesh(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(Uint8Array.from(this.s), 1)); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = -9; return m; }
}

function paintLayers(L) {
  const G = new Layers(), A = L.areas, [x0, z0, x1, z1] = L.data.bounds;
  const sq = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
  G.poly(sq(-5200, -5200, 5200, 5200), [], FAR);
  G.poly(sq(x0, z0, x1, z1), [], PAVING);
  // uzoqdagi katta ko'chalar
  for (const r of L.data.far.roads) { const P = []; for (let i = 0; i < r.p.length; i += 2) P.push([r.p[i], r.p[i + 1]]); G.ribbon(P, r.w, ASPHALT); }
  for (const a of A.park || []) G.poly(a.o, a.i, GRASS);
  for (const a of A.plaza || []) G.poly(a.o, a.i, GRANITE);
  for (const a of A.grass || []) G.poly(a.o, a.i, GRASS);
  for (const a of A.parking || []) G.poly(a.o, a.i, ASPHALT);
  for (const a of A.pitch || []) { G.poly(a.o, a.i, COURT); }
  // mehmonxona maydoni
  G.poly(sq(-60, -40, 59.5, 57), [], GRANITE);
  const LOOK = { side: PAVING, foot: COBBLE, ped: GRANITE, cycle: CYCLE };
  for (const k of ['ped', 'side', 'foot', 'cycle']) for (const p of L.paths) if (p.k === k) G.ribbon(p.pts, p.w, LOOK[k]);
  // hovuz tagi (suv shaffof emas, lekin chetida tosh ko'rinadi)
  for (const w of L.waters) G.ribbon([...w.o, w.o[0]], 2.4, GRANITE);
  for (const [x, z, rx, rz] of BEDS) G.poly(Array.from({ length: 28 }, (_, i) => [x + Math.cos(i / 28 * TAU) * rx, z + Math.sin(i / 28 * TAU) * rz]), [], SOIL);
  G.ribbon(DRIVEWAY, 5.4, COBBLE);
  for (const r of L.roads) G.ribbon(r.pts, r.w, ASPHALT);
  return G;
}
/** bo'yoq chiziqlari eng ustki qatlam: bo'laklarga bo'lish tartibni buzmaydi */
function paintChunks(L, mat) {
  const tiles = new Map();
  const at = (x, z) => { const k = `${Math.floor(x / 240)},${Math.floor(z / 240)}`; if (!tiles.has(k)) tiles.set(k, new Layers()); return tiles.get(k); };
  markings({ bar: (x, z, ...a) => at(x, z).bar(x, z, ...a) }, L);
  for (const a of L.areas.pitch || []) at(...a.o[0]).ribbon([...a.o, a.o[0]], .14, PAINT);
  return [...tiles.values()].map((t) => { const m = t.mesh(mat); m.renderOrder = -8; m.frustumCulled = true; m.geometry.computeBoundingSphere(); return m; });
}

/** haqiqiy yo'llar bo'yicha chiziqlar va piyodalar o'tish joylari */
function markings(G, L) {
  const o = [0, 0, 0, 0];
  L.roads.forEach((r, i) => {
    if (r.c < 1 || r.len < 12) return;
    const clear = (x, z) => L.roadNear(x, z, i).d > 1.2;
    const line = (off, w, dash, gap) => { for (let s = dash / 2; s < r.len - dash / 2; s += dash + gap) { r.tr.at(s, off, o); if (clear(o[0], o[1])) G.bar(o[0], o[1], o[2], o[3], dash + (gap ? 0 : .06), w); } };
    const near = Math.hypot(r.pts[0][0], r.pts[0][1]) < 500, step = near ? 3.4 : 9;
    const half = r.w / 2 - .3;
    line(half, .15, step, 0); line(-half, .15, step, 0);
    if (r.ow) { for (let k = 1; k < r.l; k++) line(-r.w / 2 + k * r.w / r.l, .13, 3, 5); }
    else if (r.l >= 4) { line(.14, .13, step, 0); line(-.14, .13, step, 0); const each = r.w / r.l; for (let k = 1; k < r.l / 2; k++) { line(k * each, .13, 3, 5); line(-k * each, .13, 3, 5); } }
    else line(0, .13, 3, 4);
  });
  // "zebra": OSM dagi footway=crossing kesmalari
  for (const [ax, az, bx, bz] of L.data.crossings) {
    const l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
    for (let s = .5; s < l - .4; s += 1.05) { const x = ax + dx * s, z = az + dz * s; if (L.roadNear(x, z).d < -.3) G.bar(x, z, -dz, dx, 4, .52); }
  }
}

function kerbs(L) {
  const tiles = new Map(), RANGE = PHONE ? 140 : 340, PROF = [[-.11, 0], [-.11, .12], [-.07, .14], [.09, .14], [.11, 0]], o = [0, 0, 0, 0];
  const cross = (x, z) => L.data.crossings.some(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < 2.4; });
  L.roads.forEach((r, i) => {
    if (r.c < 1 && r.w < 4.8) return;
    for (const side of [-1, 1]) {
      let cur = [];
      const flush = () => { if (cur.length > 1) { const k = `${Math.floor(cur[0][0] / 160)},${Math.floor(cur[0][1] / 160)}`; if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(sweep(cur, PROF, { uvScale: 1.2 })); } cur = []; };
      for (let s = 0; s <= r.len; s += 4) {
        if (cur.length > 12) { const last = cur[cur.length - 1]; flush(); cur.push(last); }
        r.tr.at(s, side * (r.w / 2 + .1), o);
        const d = Math.hypot(o[0], o[1] - 40);
        if (d > (r.c >= 2 ? RANGE : RANGE * .75) || L.roadNear(o[0], o[1], i).d < .25 || cross(o[0], o[1]) || (Math.abs(o[0]) < 52 && o[1] > 57 && o[1] < 72)) { flush(); continue; }
        cur.push([o[0], o[1]]);
      }
      flush();
    }
  });
  const group = new THREE.Group(), mat = patch(new THREE.MeshStandardMaterial({ map: textures.get('granite_c'), color: 0xa29e98, roughness: .7, side: THREE.DoubleSide }), { key: 'kerb' });
  for (const geos of tiles.values()) group.add(new THREE.Mesh(mergeGeometries(geos, false), mat));
  return group;
}

/** yo'lakning suv ustidan o'tadigan qismlari - ko'prik (yog'och to'shama va panjara) */
function bridges(L) {
  const runs = [], o = [0, 0, 0, 0];
  for (const p of L.paths) {
    if (p.pts.length < 2) continue;
    const t = new Track(p.pts); let cur = null;
    for (let s = 0; s <= t.length; s += 1.5) {
      t.at(s, 0, o);
      if (L.inWater(o[0], o[1])) { if (!cur) { cur = []; const b = [0, 0, 0, 0]; t.at(Math.max(0, s - 3), 0, b); cur.push([b[0], b[1]]); } cur.push([o[0], o[1]]); }
      else if (cur) { cur.push([o[0], o[1]]); t.at(Math.min(t.length, s + 2.5), 0, o); cur.push([o[0], o[1]]); runs.push({ pts: cur, w: Math.max(2.4, p.w) }); cur = null; }
    }
    if (cur && cur.length > 2) runs.push({ pts: cur, w: Math.max(2.4, p.w) });
  }
  if (!runs.length) return [];
  const deck = [], rail = [];
  for (const { pts, w } of runs) {
    const h = w / 2;
    deck.push(sweep(pts, [[-h, .05], [-h, .42], [h, .42], [h, .05]], { uvScale: 1.6 }));
    for (const s of [-1, 1]) { rail.push(sweep(pts, [[s * h - .05, 1.38], [s * h - .05, 1.45], [s * h + .05, 1.45], [s * h + .05, 1.38]], { uvScale: 1 }));
      new Track(pts).each(2.2, (x, z) => rail.push(new THREE.BoxGeometry(.08, 1.0, .08).translate(x, .92, z).toNonIndexed()), s * h); }
  }
  const m = (geos, p, key) => new THREE.Mesh(mergeGeometries(geos, false), patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...p }), { key }));
  return [m(deck, { map: textures.get('stone_c'), color: 0x9a8266, roughness: .7 }, 'deck'), m(rail, { color: 0x24262b, roughness: .4, metalness: .75 }, 'bridgerail')];
}

/** OSM dagi svetoforlar (highway=traffic_signals) */
function signals(L) {
  const metal = [], red = [], green = [], S = L.data.signals, o = new THREE.Vector2();
  const post = (x, z, face, lit) => {
    metal.push(new THREE.CylinderGeometry(.07, .09, 3.3, 8).translate(x, 1.65, z), new THREE.BoxGeometry(.28, .9, .28).rotateY(face).translate(x, 3.6, z));
    for (let i = 0; i < 3; i++) { const y = 3.87 - i * .27; (i === lit ? (lit ? green : red) : metal).push(new THREE.CircleGeometry(.09, 10).translate(0, 0, .146).rotateY(face).translate(x, y, z)); }
  };
  for (let i = 0; i < S.length; i += 2) {
    o.set(S[i], S[i + 1]); if (o.length() > 700) continue;
    const n = L.roadNear(o.x, o.y); if (n.li < 0 || n.d > 4) continue;
    const r = L.roads[n.li], side = r.ow ? 1 : (i % 4 ? 1 : -1), off = (r.w / 2 + .7) * side;
    const x = n.px - n.dz * off, z = n.pz + n.dx * off; if (L.roadNear(x, z, n.li).d < .3) continue;
    post(x, z, Math.atan2(-n.dx * side, -n.dz * side), i % 6 < 3 ? 0 : 2);
  }
  const mk = (geos, p, key) => geos.length ? new THREE.Mesh(mergeGeometries(geos.map((q) => (q.index ? q.toNonIndexed() : q)), false), patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...p }), { key })) : new THREE.Group();
  return [mk(metal, { color: 0x1a1c20, roughness: .45, metalness: .75 }, 'sigm'), mk(red, { color: 0x300000, emissive: 0xff2010, emissiveIntensity: 2.2 }, 'sigr'), mk(green, { color: 0x002008, emissive: 0x20ff80, emissiveIntensity: 1.8 }, 'sigg')];
}

/** trek bo'ylab profil (chetga siljish, balandlik) tasmasi */
export function sweep(pts, profile, { closed = false, uvScale = 1.5 } = {}) {
  const n = pts.length, P = [], U = [], I = []; const m = profile.length; let s = 0;
  const M = closed ? n + 1 : n;
  for (let i = 0; i < M; i++) {
    const p = pts[i % n], a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const h = Math.hypot(dx, dz) || 1; dx /= h; dz /= h;
    if (i) s += Math.hypot(p[0] - pts[(i - 1) % n][0], p[1] - pts[(i - 1) % n][1]);
    let v = 0;
    profile.forEach(([o, y], k) => { if (k) v += Math.hypot(o - profile[k - 1][0], y - profile[k - 1][1]); P.push(p[0] - dz * o, y, p[1] + dx * o); U.push(s / uvScale, v / uvScale); });
    if (i) for (let k = 0; k < m - 1; k++) { const A = (i - 1) * m + k, B = i * m + k; I.push(A, B + 1, B, A, A + 1, B + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const flat = g.toNonIndexed(); flat.computeVertexNormals(); // qirralar keskin
  // yuqoriga qaramagan normal tekshiruvi (profil yo'nalishi teskari bo'lsa)
  const N = flat.attributes.normal; let up = 0; for (let i = 0; i < N.count; i++) up += N.getY(i);
  if (up < 0) { const A = flat.attributes.position.array, V = flat.attributes.uv.array; for (let t = 0; t < A.length / 9; t++) { for (let c = 0; c < 3; c++) { const i1 = t * 9 + 3 + c, i2 = t * 9 + 6 + c; const x = A[i1]; A[i1] = A[i2]; A[i2] = x; } for (let c = 0; c < 2; c++) { const i1 = t * 6 + 2 + c, i2 = t * 6 + 4 + c; const x = V[i1]; V[i1] = V[i2]; V[i2] = x; } } flat.computeVertexNormals(); }
  return flat;
}

/** tekis suv aksi: sahnaning 1-qatlami oynalangan kameradan past o'lchamli nishonga chiziladi */
function lakeMirror(height, box) {
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4();
  const target = new THREE.WebGLRenderTarget(PHONE ? 320 : 640, PHONE ? 180 : 360, { type: THREE.HalfFloatType });
  const matrix = new THREE.Matrix4(), cam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const N = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(0, height, 0), eye = new THREE.Vector3(), view = new THREE.Vector3(), look = new THREE.Vector3(), tgt = new THREE.Vector3(), rot = new THREE.Matrix4(), size = new THREE.Vector2();
  function render(renderer, scene, camera) {
    if (camera === cam || camera.userData.mirrorK) return;
    if (!fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsBox(box)) return; // hovuz ko'rinmasa chizilmaydi
    eye.setFromMatrixPosition(camera.matrixWorld); at.set(eye.x, height, eye.z); if (eye.y <= height) return;
    view.subVectors(at, eye).reflect(N).negate().add(at);
    rot.extractRotation(camera.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(eye); tgt.subVectors(at, look).reflect(N).negate().add(at);
    cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N); cam.lookAt(tgt); cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
    matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // suv ostidagi narsalar aksga tushmasin (qiya kesish tekisligi)
    plane.setFromNormalAndCoplanarPoint(N, at).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = cam.projectionMatrix.elements; q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    cam.layers.set(1); if (eye.y < 30) cam.layers.enable(2); renderer.getDrawingBufferSize(size); cam.userData.mirrorK = target.height / Math.max(1, size.y);
    const rt = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, ac = renderer.autoClear;
    renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam);
    renderer.setRenderTarget(rt); renderer.shadowMap.autoUpdate = auto; renderer.autoClear = ac;
  }
  return { target, matrix, render };
}

export function buildGround(L, noise, waterN) {
  const g = new THREE.Group();
  const gm = groundMaterial(noise);
  g.add(paintLayers(L).mesh(gm), ...paintChunks(L, gm));
  g.add(kerbs(L), ...signals(L), ...bridges(L));
  { const geos = BEDS.map(([x, z, rx, rz]) => sweep(Array.from({ length: 40 }, (_, i) => [x + Math.cos(i / 40 * TAU) * (rx + .06), z + Math.sin(i / 40 * TAU) * (rz + .06)]), [[-.09, 0], [-.09, .15], [-.05, .18], [.07, .18], [.09, 0]], { closed: true, uvScale: 1.1 }));
    g.add(new THREE.Mesh(mergeGeometries(geos, false), patch(new THREE.MeshStandardMaterial({ map: textures.get('granite_c'), color: 0xaaa49a, roughness: .55, side: THREE.DoubleSide }), { key: 'coping' }))); }
  // ---- suv: haqiqiy hovuz va favvora havzalari konturi bo'yicha, tosh hoshiya bilan ----
  if (!L.waters.length) return g;
  const stoneMat = patch(new THREE.MeshStandardMaterial({ map: textures.get('granite_c'), color: 0xaaa49a, roughness: .55, side: THREE.DoubleSide }), { key: 'coping' });
  const cop = [], surf = [], Y = .07;
  for (const w of L.waters) {
    const P = w.o, side = signedArea(P) < 0 ? 1 : -1;       // profil tashqariga
    const big = Math.abs(signedArea(P)) > 900, k = big ? 1 : .6;
    cop.push(sweep(P, [[-.08 * side, 0], [-.08 * side, .2 * k], [0, .26 * k], [.55 * k * side, .26 * k], [.6 * k * side, .2 * k], [.6 * k * side, 0]], { closed: true, uvScale: 1.4 }));
    const sh = new THREE.Shape(P.map((q) => new THREE.Vector2(q[0], -q[1])));
    for (const h of w.i) sh.holes.push(new THREE.Path(h.map((q) => new THREE.Vector2(q[0], -q[1]))));
    surf.push(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, Y, 0));
  }
  g.add(new THREE.Mesh(mergeGeometries(cop, false), stoneMat));
  const lg = mergeGeometries(surf, false); lg.computeBoundingBox();
  const refl = lakeMirror(Y, lg.boundingBox);
  const water = new THREE.Mesh(lg, new THREE.ShaderMaterial({ depthWrite: false, transparent: true, uniforms: { uW: { value: waterN }, uT: uniforms.uT, uE: uniforms.uE, uR: { value: refl.target.texture }, uM: { value: refl.matrix } },
    vertexShader: `uniform mat4 uM; varying vec3 vP; varying vec4 vR; void main(){ vP=position; vR=uM*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uW,uR; uniform float uT; varying vec3 vP; varying vec4 vR; ${SKY_GLSL} ${emiGLSL}
    void main(){ vec3 V=normalize(vP-cameraPosition); vec2 p=vP.xz; float d=distance(vP,cameraPosition);
      vec3 n=(texture2D(uW,p*.043+uT*vec2(.012,.008)).xyz-.5)+(texture2D(uW,p*.117-uT*vec2(.018,.011)).xyz-.5)*.8+(texture2D(uW,p*.37+uT*vec2(-.02,.03)).xyz-.5)*.45*(1.-smoothstep(30.,120.,d));
      n=normalize(vec3(n.x*.22,1.,n.y*.22));
      float fr=.03+.97*pow(1.-max(dot(-V,n),0.),4.); vec3 r=reflect(V,n); r.y=abs(r.y);
      // haqiqiy aks (binolar, daraxtlar, chiroqlar): to'lqin bo'yicha buzilgan, tik yo'nalishda cho'zilgan
      vec2 uv=vR.xy/max(vR.w,.001)+n.xz*vec2(.022,.05); float st=.005+.012*smoothstep(8.,60.,d);
      vec3 m=texture2D(uR,uv).rgb*.32; for(float k=1.;k<=2.;k++) m+=(texture2D(uR,uv+vec2(n.x*.012*k,st*k)).rgb+texture2D(uR,uv-vec2(n.z*.012*k,st*k)).rgb)*(k<1.5?.22:.12);
      vec3 c=mix(vec3(.003,.012,.017),m*.86,clamp(fr*1.05+.12,0.,.92));
      c+=(emi(p+r.xz/max(r.y,.05)*1.4)*.22)*(.15+fr); // qirg'oq chiroqlari
      gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); }` }));
  water.onBeforeRender = refl.render;
  water.renderOrder = 1; g.add(water);
  return g;
}
