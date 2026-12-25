import { PHONE } from '../mobile.js';
// Yer: haqiqiy PBR teksturali o't / asfalt / plitka / tosh, bordyurlar, yo'l chiziqlari, hovuz va uning tosh hoshiyasi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAKE, PARK } from '../config.js';
import { SKY_GLSL } from '../sky.js';
import { EMI, uniforms, emiGLSL, patch } from './shared.js';
import { textures } from './assets.js';
import { lakePt, Track } from './layout.js';
import { SUN } from './lights.js';

const TAU = Math.PI * 2;
export const GROUND_TEX = {
  grass_c: { srgb: true }, grass_n: {}, asphalt_c: { srgb: true }, asphalt_n: {}, asphalt_r: {},
  cobble_c: { srgb: true }, cobble_n: {}, granite_c: { srgb: true }, soil_c: { srgb: true }, soil_n: {}, stone_c: { srgb: true }, stone_n: {},
};

function groundMaterial(L, noise) {
  const T = (n) => ({ value: textures.get(n) });
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: L.tA }, uB: { value: L.tB }, uE: uniforms.uE, uN: { value: noise },
      tG: T('grass_c'), tGn: T('grass_n'), tAs: T('asphalt_c'), tAsn: T('asphalt_n'), tAsr: T('asphalt_r'), 
      tC: T('cobble_c'), tCn: T('cobble_n'), tGr: T('granite_c'), tS: T('soil_c'), tSn: T('soil_n') },
    vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uA,uB,uN,tG,tGn,tAs,tAsn,tAsr,tC,tCn,tGr,tS,tSn; varying vec3 vP; ${SKY_GLSL} ${emiGLSL}
    float ew(float v){ float w=clamp(fwidth(v)*.8,.02,.45); return smoothstep(.5-w,.5+w,v); }
    void main(){
      vec2 p=vP.xz; vec2 q=(p-vec2(${EMI.CX.toFixed(1)},${EMI.CZ.toFixed(1)}))/${EMI.S.toFixed(1)}+.5;
      float ins=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
      vec3 A=texture2D(uA,q).rgb*ins, B=texture2D(uB,q).rgb*ins;
      float wAs=ew(A.r), wPv=ew(A.g), wCb=ew(A.b), wGr=ew(B.r), wSo=ew(B.g);
      vec3 mac=texture2D(uN,p*.0065).rgb, mid=texture2D(uN,p*.037).rgb;
      vec2 pr=mat2(.8,.6,-.6,.8)*p;
      // o't
      vec3 al=mix(texture2D(tG,p/2.7).rgb, texture2D(tG,pr/8.3).rgb,.38);
      al*=vec3(1.75,1.6,.95)*(.72+.56*mid.g)*mix(vec3(1.),vec3(1.22,1.08,.72),smoothstep(.45,.75,mac.r));
      // o'roq izlari: navbatma-navbat och va to'q yo'laklar
      { float sv=dot(p,vec2(.83,.56))/1.6, fw=fwidth(sv); float st=mix(step(.5,fract(sv*.5)),.5,smoothstep(.35,1.,fw)); al*=.88+.24*st; }
      vec2 nm=(texture2D(tGn,p/2.7).xy*2.-1.)*.45; float ns=1.1, rough=.95;
      if(wSo>0.){ al=mix(al,texture2D(tS,p/1.9).rgb*.85,wSo); nm=mix(nm,texture2D(tSn,p/1.9).xy*2.-1.,wSo); }
      if(wPv>0.){ // granit plitkalar (60x30 sm, choklar bilan)
        vec2 s=p/vec2(.6,.3); s.x+=.5*mod(floor(s.y),2.); vec2 fw=fwidth(s); vec2 e=(.5-abs(fract(s)-.5))*vec2(.6,.3);
        float far=smoothstep(.12,.45,max(fw.x,fw.y)); float jt=(1.-smoothstep(.004,.012+fw.y*.3,min(e.x,e.y)))*(1.-far);
        float h=mix(hash1(floor(s)),.5,far);
        vec3 c=texture2D(tGr,p/1.3).rgb*(.27+.13*h)*mix(vec3(1.02,.98,.93),vec3(.9,.94,1.),step(.7,h))*(.85+.3*mid.r)*(1.-.5*jt);
        al=mix(al,c,wPv); nm=mix(nm,(e.x<.012?vec2(sign(fract(s.x)-.5)*.5,0.):e.y<.012?vec2(0.,sign(fract(s.y)-.5)*.5):vec2(0.))*(1.-far),wPv); rough=mix(rough,.5,wPv); }
      if(wCb>0.){ vec3 c=texture2D(tC,p/2.1).rgb*vec3(.82,.76,.68); al=mix(al,c,wCb); nm=mix(nm,texture2D(tCn,p/2.1).xy*2.-1.,wCb); rough=mix(rough,.72,wCb); }
      if(wGr>0.){ vec2 s=p/vec2(1.2,.8); s.x+=.5*mod(floor(s.y),2.); vec2 f=abs(fract(s)-.5), fw=fwidth(s); float jt=max(smoothstep(.5-.008-fw.x,.5,f.x),smoothstep(.5-.012-fw.y,.5,f.y))*(1.-smoothstep(.15,.5,max(fw.x,fw.y)));
        vec3 c=texture2D(tGr,p/1.7).rgb*(.32+.16*hash1(floor(s)))*vec3(1.02,.98,.94)*(1.-.45*jt); al=mix(al,c,wGr); nm=mix(nm,vec2(0.),wGr); rough=mix(rough,.24,wGr); }
      if(wAs>0.){ // mayda shag'alli asfalt: yamoqlar, g'ildirak izlari (silliqroq), siyrak ko'lmaklar
        vec3 c=mix(texture2D(tAs,p/2.6).rgb,texture2D(tAs,pr/9.7).rgb,.3); float l=dot(c,vec3(.3,.6,.1));
        c=vec3(l)*vec3(1.04,1.,.95)*(.86+.34*mid.b)*(.86+.28*mac.g);
        al=mix(al,c,wAs); nm=mix(nm,(texture2D(tAsn,p/2.6).xy*2.-1.)*.35,wAs);
        float wet=smoothstep(.66,.8,texture2D(uN,p*.021).g); rough=mix(rough,mix(.84,.2,wet),wAs); al*=1.-.3*wet*wAs; }
      float dist=distance(vP,cameraPosition);
      nm*=ns*(1.-smoothstep(60.,220.,dist)*.8);
      vec3 n=normalize(vec3(nm.x,1.,nm.y));
      vec3 V=normalize(vP-cameraPosition);
      vec3 em=emi(p+n.xz*.9);
      vec3 sunD=vec3(${SUN.dir.join(',')});
      float hard=clamp(wAs+wPv+wCb+wGr,0.,1.);
      vec3 amb=mix(vec3(.17,.215,.40),vec3(.215,.225,.27),hard);
      vec3 c=al*(amb*(.75+.25*n.y)+vec3(${SUN.color.join(',')})*${(SUN.intensity / Math.PI).toFixed(3)}*max(dot(n,sunD),0.)+em*2.35);
      // yaltiroq aks: osmon va chiroqlarning cho'zilgan izi
      vec3 r=reflect(V,n); r.y=abs(r.y)+.001; float fr=.025+.975*pow(1.-max(dot(-V,n),0.),5.); float gl=(1.-rough)*(1.-rough);
      vec2 rq=p+r.xz/max(r.y,.09)*2.6;
      vec3 sk=skyBase(r); sk=mix(sk,vec3(dot(sk,vec3(.3,.6,.1))),.45*hard);
      c+=(sk*1.5*fr + emi(rq)*(.10+.9*fr))*gl;
      if(ins<.5){ vec2 b=p/vec2(105.,82.); vec2 f=abs(fract(b)-.5); float s=max(smoothstep(.40,.5,f.x),smoothstep(.38,.5,f.y)); float nn=hash1(floor(b+.5)); c=vec3(.040,.046,.072)+vec3(1.,.55,.22)*s*s*(.10+.30*nn)*(.5+mid.g); }
      gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); }`,
  });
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

function markings(L) {
  const P = []; // oq bo'yoq to'rtburchaklari
  const quad = (x, z, dx, dz, len, w) => { const nx = -dz * w / 2, nz = dx * w / 2, ex = dx * len / 2, ez = dz * len / 2; const a = [x - ex - nx, z - ez - nz], b = [x + ex - nx, z + ez - nz], c = [x + ex + nx, z + ez + nz], d = [x - ex + nx, z - ez + nz]; for (const [u, v, w2] of [[a, c, b], [a, d, c]]) P.push(u[0], 0.012, u[1], v[0], 0.012, v[1], w2[0], 0.012, w2[1]); };
  const dashed = (tr, off, len, gap, w, skip) => tr.each(len + gap, (x, z, dx, dz) => { if (!skip?.(x, z)) quad(x, z, dx, dz, len, w); }, off);
  const solid = (tr, off, w, skip) => tr.each(2.4, (x, z, dx, dz) => { if (!skip?.(x, z)) quad(x, z, dx, dz, 2.46, w); }, off);
  const zebra = (x, z) => (Math.abs(x + 4) < 4 && z > 55 && z < 72);
  dashed(L.ring, 0, 4, 0.001, .14); dashed(L.ring, .34, 4, .001, .14);
  dashed(L.ring, 4.2, 3, 5, .14); dashed(L.ring, -4.2, 3, 5, .14); solid(L.ring, 8.0, .16); solid(L.ring, -8.0, .16);
  dashed(L.hr, 0, 2.4, 2.6, .13, zebra); solid(L.hr, -4.15 * L.OUT, .12, zebra);
  const m0 = L.mouth, inJ = (x) => x < m0 + 7;
  dashed(L.rad1, 0, 3, 4, .14, inJ); solid(L.rad1, 4.1, .13, (x) => x < m0 + L.FIL); solid(L.rad1, -4.1, .13, (x) => x < m0 + L.FIL);
  // to'xtash chizig'i va piyodalar o'tish joyi
  quad(m0 + 6.4, 3.9, 0, 1, 4.1, .4);
  for (let z = 2.2; z < 10; z += 1.0) quad(m0 + 3.7, z, 1, 0, 3.6, .5);
  for (const [x, z, nx, nz, l] of L.bayLines) quad(x, z, nx, nz, l, .1);
  // piyodalar o'tish joyi (chiziqlar yo'l bo'ylab)
  for (let z = 58.9; z < 67.4; z += 1.05) quad(-4, z, 1, 0, 6.4, .52);
  for (const s of [-1, 1]) quad(-4 + s * 5.2, s < 0 ? 60.8 : 65.2, 0, 1, 4.4, .3);
  for (const t of [.3, 1.57, 2.9, 4.2, 5.4]) { const cx = PARK.x + Math.cos(t) * PARK.r, cz = PARK.z + Math.sin(t) * PARK.r, dx = -Math.sin(t), dz = Math.cos(t); for (let i = -7; i <= 7; i++) quad(cx + Math.cos(t) * i * 1.1, cz + Math.sin(t) * i * 1.1, dx, dz, 4.5, .55); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const nrm = new Float32Array(P.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  const m = patch(new THREE.MeshStandardMaterial({ color: 0xb9b6ac, roughness: .55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { key: 'mark' });
  return new THREE.Mesh(g, m);
}

function kerbs(L) {
  const geos = [];
  const PROF = [[-.11, 0], [-.11, .12], [-.07, .14], [.09, .14], [.11, 0]];
  const run = (tr, offFn, step, skip) => { const pts = []; let cur = []; const n = Math.round(tr.length / step); const o = [0, 0, 0, 0];
    for (let i = 0; i <= n; i++) { const s = i / n * tr.length; tr.at(Math.min(s, tr.length - 1e-3), 0, o); tr.at(Math.min(s, tr.length - 1e-3), offFn(o[0], o[1]), o); if (skip?.(o[0], o[1])) { if (cur.length > 1) pts.push(cur); cur = []; } else cur.push([o[0], o[1]]); }
    if (cur.length > 1) pts.push(cur); for (const c of pts) geos.push(sweep(c, PROF, { uvScale: 1.2 })); };
  const cross = (x, z) => (Math.abs(x + 4) < 3.4 && z > 52 && z < 75);
  const junction = (x, z) => x > 60 && Math.abs(z - 6) < 4.5 + L.FIL;
  // burchak bordyurlari
  for (const k of [-1, 1]) { const z = 6 + k * 4.7, P = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = 1 - t; P.push([a * a * L.mouth + 2 * a * t * L.mouth + t * t * (L.mouth + L.FIL), a * a * (z + k * L.FIL) + 2 * a * t * z + t * t * z]); } geos.push(sweep(P, PROF, { uvScale: 1.2 })); }
  run(L.hr, () => -4.75 * L.OUT, 1.6, (x, z) => cross(x, z) || (z > 0 && Math.abs(x) < 22));
  run(L.hr, (x, z) => (L.front(x, z) ? 4.75 : 10.8) * L.OUT, 1.6, (x, z) => cross(x, z) || junction(x, z));
  for (const off of [-8.7, 8.7]) run(L.ring, () => off, 4, junctionRing);
  function junctionRing(x, z) { return Math.abs(z - 6) < 5 && x > 200; }
  for (const off of [-4.7, 4.7]) run(L.rad1, () => off, 2, (x) => x < L.mouth + L.FIL || x > 232);
  const g = mergeGeometries(geos, false);
  const tex = textures.get('granite_c');
  return new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ map: tex, color: 0xa29e98, roughness: .7, side: THREE.DoubleSide }), { key: 'kerb' }));
}

/** chorrahadagi svetoforlar va "yo'l bering" belgisi */
function signals(L) {
  const metal = [], red = [], green = [], white = [], m0 = L.mouth;
  const post = (x, z, face, lit) => {
    metal.push(new THREE.CylinderGeometry(.06, .08, 3.3, 10).translate(x, 1.65, z), new THREE.CylinderGeometry(.14, .16, .1, 10).translate(x, .05, z), new THREE.BoxGeometry(.26, .86, .3).translate(x, 3.6, z));
    for (let i = 0; i < 3; i++) { const y = 3.87 - i * .27; const lens = new THREE.CircleGeometry(.085, 14).rotateY(face).translate(x + Math.sin(face) * .156, y, z + Math.cos(face) * .156); (i === lit ? (lit ? green : red) : metal).push(lens);
      metal.push(new THREE.CylinderGeometry(.11, .11, .14, 12, 1, true, -1.3, 2.6).rotateX(Math.PI / 2).rotateY(face).translate(x + Math.sin(face) * .2, y, z + Math.cos(face) * .2)); }
  };
  post(m0 + 6.6, 1.0, Math.PI / 2, 0); post(m0 + .9, 11.2, -Math.PI / 2, 2);
  for (const [x, z, face] of [[m0 + 8, 11.2, Math.PI / 2]]) { metal.push(new THREE.CylinderGeometry(.04, .04, 2.4, 8).translate(x, 1.2, z)); white.push(new THREE.CircleGeometry(.42, 3, -Math.PI / 2).rotateY(face).translate(x + Math.sin(face) * .05, 2.55, z)); red.push(new THREE.RingGeometry(.42, .54, 3, 1, -Math.PI / 2).rotateY(face).translate(x + Math.sin(face) * .055, 2.55, z)); }
  const mk = (geos, o, key) => new THREE.Mesh(mergeGeometries(geos.map((q) => (q.index ? q.toNonIndexed() : q)), false), patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), { key }));
  return [mk(metal, { color: 0x1a1c20, roughness: .45, metalness: .75 }, 'sigm'), mk(red, { color: 0x300000, emissive: 0xff2010, emissiveIntensity: 2.2 }, 'sigr'), mk(green, { color: 0x002008, emissive: 0x20ff80, emissiveIntensity: 1.8 }, 'sigg'), mk(white, { color: 0xdedad2, roughness: .5, emissive: 0x222222 }, 'sigw')];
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
  // ---- yer tekisligi (ko'l o'yig'i bilan) ----
  const sh = new THREE.Shape(); sh.absarc(0, 0, 4200, 0, TAU);
  const ho = new THREE.Path(); for (let i = 0; i <= 160; i++) { const [x, z] = lakePt(i / 160 * TAU); i ? ho.lineTo(x, -z) : ho.moveTo(x, -z); } sh.holes.push(ho);
  const gg = new THREE.ShapeGeometry(sh, 64); gg.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(gg, groundMaterial(L, noise)); ground.renderOrder = -1; g.add(ground);
  g.add(markings(L), kerbs(L), ...signals(L));
  // ---- tosh hoshiyalar: ko'l va gulzorlar ----
  const lp = []; for (let i = 0; i < 200; i++) lp.push(lakePt(i / 200 * TAU, 0));
  const stoneMat = patch(new THREE.MeshStandardMaterial({ map: textures.get('granite_c'), color: 0xaaa49a, roughness: .55, side: THREE.DoubleSide }), { key: 'coping' });
  const s0 = lp[0], s1 = lp[1], side = ((s1[0] - s0[0]) * (s0[1] - LAKE.z) - (s1[1] - s0[1]) * (s0[0] - LAKE.x)) > 0 ? -1 : 1; // tashqariga
  const cop = sweep(lp, [[-.06 * side, -.7], [-.06 * side, .16], [0, .22], [.62 * side, .22], [.68 * side, .16], [.68 * side, 0]], { closed: true, uvScale: 1.4 });
  const bedGeos = [cop];
  for (const [x, z, rx, rz, rot] of L.beds) {
    const c = Math.cos(rot), s = Math.sin(rot); const P = [];
    for (let i = 0; i < 56; i++) { const a = i / 56 * TAU, u = Math.cos(a) * (rx + .06), v = Math.sin(a) * (rz + .06); P.push([x + u * c - v * s, z + u * s + v * c]); }
    bedGeos.push(sweep(P, [[-.09, 0], [-.09, .15], [-.05, .18], [.07, .18], [.09, 0]], { closed: true, uvScale: 1.1 }));
  }
  { const [x, z, r] = L.plaza; const P = []; for (let i = 0; i < 64; i++) { const a = i / 64 * TAU; P.push([x + Math.cos(a) * r, z + Math.sin(a) * r * .8]); } bedGeos.push(sweep(P, [[-.09, 0], [-.09, .035], [.09, .04], [.09, 0]], { closed: true, uvScale: 1.1 })); }
  g.add(new THREE.Mesh(mergeGeometries(bedGeos, false), stoneMat));
  // ---- suv ----
  const ls = new THREE.Shape(); for (let i = 0; i <= 160; i++) { const [x, z] = lakePt(i / 160 * TAU, .05); i ? ls.lineTo(x, -z) : ls.moveTo(x, -z); }
  const lg = new THREE.ShapeGeometry(ls); lg.rotateX(-Math.PI / 2); lg.translate(0, -.35, 0);
  lg.computeBoundingBox();
  const refl = lakeMirror(-.35, lg.boundingBox);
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
