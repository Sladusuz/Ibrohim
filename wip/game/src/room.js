// Ma'lumotlarga asoslangan xona dvigateli: hamma narsa public/rooms/<id>/room.json + room.glb dan olinadi.
// Yorug'lik Blender Cycles'da oldindan hisoblangan: lampalar / tungi osmon / TV - uchta alohida qatlam (lightmap yoki vertex), shader aralashtiradi.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { BRAND } from './config.js';
import { shrink } from './mobile.js';

export const ROOM_LIST = [
  { id: 'bedroom', label: 'Yotoqxona' }, { id: 'living', label: 'Mehmonxona' },
  { id: 'kitchen', label: 'Oshxona' }, { id: 'bath', label: 'Hammom' },
];
const RAD = .2; // yuruvchi radiusi

// ---------------------------------------------------------------- shader qo'shimchalari
const BOX = `vec3 bP = vBW - uOrg; vec3 bA = (bMax - bP) / reflectVec, bB = (bMin - bP) / reflectVec; vec3 bM = max(bA, bB); float bK = min(min(bM.x, bM.y), bM.z);
  vec3 bR = normalize(bP + reflectVec * max(bK, .01) - bPos); vec4 envMapColor = textureCubeUV( envMap, bR, max( roughness, uMinR ) ); envMapColor.rgb *= gOcc;`;
const DIFFUSE = `
#if defined( RE_IndirectDiffuse )
  #if defined( ROOM_LM ) || defined( ROOM_VTX )
    #ifdef ROOM_LM
      vec3 rL = texture2D( lightMap, vLightMapUv ).rgb * uK.x; vec2 rNT = texture2D( lmB, vLightMapUv ).rg * uK.yz;
    #else
      vec3 rL = vLamp; vec2 rNT = vNt;
    #endif
    vec3 rN = uNightTint * rNT.x * uNight;
    irradiance += ( rL * uLamp + rN + uTvTint * rNT.y * uTv ) * PI;
    gOcc = smoothstep( 0.0, .11 * max( uLamp, .12 ), dot( rL * uLamp + rN * .5, vec3( .333 ) ) );
  #elif defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
    iblIrradiance += getIBLIrradiance( geometryNormal );
  #endif
#endif`;

function patch(mat, mode, uniforms, extra) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    const def = mode === 'lm' ? '#define ROOM_LM\n' : mode === 'vtx' ? '#define ROOM_VTX\n' : '';
    s.vertexShader = def + s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBW;\n#ifdef ROOM_VTX\nattribute vec3 _lamp, _nt; varying vec3 vLamp; varying vec2 vNt;\n#endif')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvBW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef ROOM_VTX\nvLamp = _lamp; vNt = _nt.xy;\n#endif');
    let chunk = THREE.ShaderChunk.lights_fragment_maps;
    const a = chunk.indexOf('#if defined( RE_IndirectDiffuse )'), b = chunk.indexOf('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )');
    chunk = DIFFUSE + '\n' + (a >= 0 && b > a ? chunk.slice(b) : '');
    const env = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', BOX);
    s.fragmentShader = def + s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBW; uniform vec3 bMin, bMax, bPos, uOrg, uNightTint, uTvTint; uniform float uLamp, uNight, uTv, uMinR; float gOcc = 1.0;
#ifdef ROOM_LM
uniform sampler2D lmB; uniform vec3 uK;
#endif
#ifdef ROOM_VTX
varying vec3 vLamp; varying vec2 vNt;
#endif`)
      .replace('#include <envmap_physical_pars_fragment>', env)
      .replace('#include <lights_fragment_maps>', chunk);
    extra?.(s);
  };
  mat.customProgramCacheKey = () => `room-${mode}-${extra ? extra.key : ''}`;
}

// shisha: diffuz qism shaffoflikka ko'paytiriladi, aks (specular) to'liq qoladi
function glassExtra(uOpacity) {
  const f = (s) => {
    s.uniforms.uOp = uOpacity;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uOp;')
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'float gF = pow(max(0.0, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 4.0); diffuseColor.a = clamp(uOp + gF * .3, 0.0, 1.0); vec3 outgoingLight = totalDiffuse * diffuseColor.a + totalSpecular + totalEmissiveRadiance;');
  };
  f.key = 'glass';
  return f;
}
const sheerExtra = (() => {
  const f = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = mix(diffuseColor.a, 1.0, .75 * pow(max(0.0, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 1.6));\n#include <opaque_fragment>'); };
  f.key = 'sheer';
  return f;
})();

// ---------------------------------------------------------------- TV ekrani
let tvTexture = null;
function tvScreen() {
  if (tvTexture) return tvTexture;
  const W = 1536, H = 864, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#071a3a'); g.addColorStop(.6, '#1d3f73'); g.addColorStop(.78, '#c27a5a'); g.addColorStop(1, '#2a1a2a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let layer = 0; layer < 2; layer++) for (let px = 0; px < W;) { const w = 34 + r() * 70, h = 70 + r() * (layer ? 130 : 230); x.fillStyle = layer ? '#0a0e1d' : '#141c36'; x.fillRect(px, H * .84 - h, w, h + H * .2);
    x.fillStyle = 'rgba(255,205,130,.75)'; for (let wy = H * .84 - h + 10; wy < H * .84; wy += 16) for (let wx = px + 7; wx < px + w - 8; wx += 12) if (r() < .16) x.fillRect(wx, wy, 5, 7); px += w + 3; }
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 24; x.font = '180px Marcellus, serif'; x.fillText(BRAND.name, W / 2, 300);
  x.font = '34px "Instrument Sans Variable", sans-serif'; x.fillText(BRAND.sub.split('').join('\u200a\u200a'), W / 2, 368); x.font = '44px "Instrument Sans Variable", sans-serif'; x.fillText('Xush kelibsiz', W / 2, 462); x.shadowBlur = 0;
  ['Xona xizmati', 'Restoran', 'SPA va hovuz', 'Ob-havo'].forEach((t, i) => { const bw = 290, bx = W / 2 - 2 * bw - 30 + i * (bw + 20), by = 756; x.fillStyle = i ? 'rgba(255,255,255,.14)' : '#ffd9a0'; x.beginPath(); x.roundRect(bx, by, bw, 68, 14); x.fill(); x.fillStyle = i ? '#fff' : '#2a1a08'; x.font = '30px "Instrument Sans Variable", sans-serif'; x.fillText(t, bx + bw / 2, by + 45); });
  tvTexture = new THREE.CanvasTexture(cv); tvTexture.colorSpace = THREE.SRGBColorSpace; tvTexture.anisotropy = 8; return tvTexture;
}

// deraza ortidagi tungi shahar: ko'zgu aksida va shaharsiz preview'da ko'rinadi (asosiy saytda derazadan haqiqiy shahar ko'rinadi)
let skyTexture = null;
export function skyline() {
  if (skyTexture) return skyTexture;
  const W = 1024, H = 640, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b2763'); g.addColorStop(.45, '#46599c'); g.addColorStop(.66, '#b98a86'); g.addColorStop(.8, '#53364f'); g.addColorStop(1, '#171226'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [base, hMin, hVar, col, lit] of [[.74, 20, 90, '#2b2b52', .07], [.82, 30, 150, '#1a1a35', .1], [.95, 20, 110, '#0c0c18', .12]]) for (let px = 0; px < W;) {
    const w = 18 + r() * 46, h = hMin + r() * r() * hVar; x.fillStyle = col; x.fillRect(px, H * base - h, w, h + H);
    for (let wy = H * base - h + 5; wy < H * base + 40; wy += 7) for (let wx = px + 3; wx < px + w - 4; wx += 5) if (r() < lit) { x.fillStyle = r() < .8 ? 'rgba(255,196,120,.8)' : 'rgba(190,215,255,.7)'; x.fillRect(wx, wy, 2, 3); }
    px += w + r() * 6; }
  skyTexture = new THREE.CanvasTexture(cv); skyTexture.colorSpace = THREE.SRGBColorSpace; skyTexture.anisotropy = 4; return skyTexture;
}

const mirrorShader = {
  name: 'RoomMirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, opacity: { value: 1 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; void main(){ vUv = textureMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 color; uniform float opacity; uniform sampler2D tDiffuse; varying vec4 vUv;
    void main(){ gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * color, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
};

// ---------------------------------------------------------------- menejer
export function createRooms(renderer, { base = './rooms/', mirrorSize = 1024 } = {}) {
  const manifests = new Map(), loaded = new Map(), pmrems = new Map();
  // har bir env o'lchamiga alohida PMREM: bitta generator eski target bilan boshqa o'lchamni buzib chiqaradi
  const pmremFor = (w) => pmrems.get(w) || pmrems.set(w, new THREE.PMREMGenerator(renderer)).get(w);
  // equirect aralashtirgich (lamp + tun + TV -> bitta env)
  const blitMat = new THREE.ShaderMaterial({ uniforms: { t0: { value: null }, t1: { value: null }, t2: { value: null }, w: { value: new THREE.Vector3(1, 0, 0) } }, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D t0, t1, t2; uniform vec3 w; varying vec2 v; void main(){ gl_FragColor = vec4(min(texture2D(t0, v).rgb * w.x + texture2D(t1, v).rgb * w.y + texture2D(t2, v).rgb * w.z, vec3(8.0)), 1.0); }` }); // 8 dan yorqin nuqtalar (LED) sayqallangan toshda keskin chiziq bo'lib ko'rinadi
  const blit = new THREE.Scene(), blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); blit.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMat));

  function manifest(id) {
    if (!manifests.has(id)) manifests.set(id, fetch(`${base}${id}/room.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => (m && m.glb && m.id ? m : null)).catch(() => null));
    return manifests.get(id);
  }
  function load(id, onProgress) {
    let e = loaded.get(id);
    if (!e) {
      const listeners = new Set();
      e = { listeners, p: build(id, (f) => listeners.forEach((l) => l(f))) };
      e.p.catch((err) => { console.error(`Xona "${id}" yuklanmadi`, err); listeners.clear(); loaded.delete(id); }); // qolgan yuklamalar spinnerni qayta yoqmasin
      loaded.set(id, e);
    }
    if (onProgress) e.listeners.add(onProgress);
    return e.p;
  }

  async function build(id, progress) {
    const meta = await manifest(id);
    if (!meta) throw new Error(`rooms/${id}/room.json topilmadi yoki buzilgan`);
    const dir = `${base}${id}/`, url = (f) => `${dir}${f}?v=${meta.stamp || 0}`;
    const an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const tl = new THREE.TextureLoader(), hl = new HDRLoader();
    const files = [];
    let glbFrac = 0, done = 0;
    const report = () => progress(glbFrac * .7 + (files.length ? done / files.length : 0) * .3);
    const track = (p) => { files.push(p); p.then(() => { done++; report(); }, () => {}); return p; };
    const lmTex = async (f) => { const t = await tl.loadAsync(url(f)); t.image = shrink(t.image, 1024); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.channel = 1; t.anisotropy = 4; return t; };
    const atlases = {}; const probes = [];
    for (const [name, a] of Object.entries(meta.atlases || {})) atlases[name] = { lamp: track(lmTex(a.lamp)), nt: track(lmTex(a.nt)), k: new THREE.Vector3(...a.k) };
    for (const p of meta.probes) probes.push({ ...p, tex: ['lamp', 'night', 'tv'].map((s) => (p[s] ? track(hl.loadAsync(url(p[s]))) : null)) });
    const gltfP = new GLTFLoader().loadAsync(url(meta.glb), (ev) => { if (ev.total) { glbFrac = ev.loaded / ev.total; report(); } });
    const gltf = await gltfP; glbFrac = 1; report();
    for (const a of Object.values(atlases)) { a.lamp = await a.lamp; a.nt = await a.nt; }

    const org = { value: new THREE.Vector3() };
    const U = { uLamp: { value: 1 }, uNight: { value: meta.night?.[1] ?? .8 }, uTv: { value: 0 }, uOrg: org,
      uNightTint: { value: new THREE.Vector3(...(meta.tint?.night || [1, 1, 1.6])) }, uTvTint: { value: new THREE.Vector3(...(meta.tint?.tv || [.4, .9, 2])) } };
    for (const p of probes) {
      p.tex = await Promise.all(p.tex);
      p.rt = new THREE.WebGLRenderTarget(p.tex[0].image.width, p.tex[0].image.height, { type: THREE.HalfFloatType, depthBuffer: false });
      p.rt.texture.mapping = THREE.EquirectangularReflectionMapping; p.rt.texture.wrapS = THREE.RepeatWrapping;
      p.pm = null;
      p.u = { bMin: { value: new THREE.Vector3(...p.min) }, bMax: { value: new THREE.Vector3(...p.max) }, bPos: { value: new THREE.Vector3(...p.pos) } };
    }
    const group = new THREE.Group(); group.name = `room-${id}`;
    const emis = [], envUsers = probes.map(() => []), curtains = [];

    // ---- materiallar
    const cache = new Map();
    function material(src, info, geo) {
      const pi = Math.min(info.probe || 0, probes.length - 1), ud = src.userData || {};
      let mode = atlases[info.bk] && geo.attributes.uv1 ? 'lm' : geo.attributes._lamp ? 'vtx' : 'probe';
      const transmissive = src.transmission > 0;
      const kind = ud.kind || (transmissive ? 'glass' : null);
      if (kind === 'emit' || kind === 'glass') mode = 'probe';
      const key = `${src.uuid}|${mode}|${mode === 'lm' ? info.bk : ''}|${pi}`;
      if (cache.has(key)) return cache.get(key);
      let m, extra = null;
      if (kind === 'glass') {
        const tint = ud.tint || (src.color ? src.color.toArray() : [1, 1, 1]), op = ud.opacity ?? .08;
        const lum = .21 * tint[0] + .72 * tint[1] + .07 * tint[2];
        m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...tint), roughness: ud.roughness ?? .03, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: .55 }); // yupqa quti: ikkala yuzi ham aks beradi, jami ~5%
        m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
        extra = glassExtra({ value: Math.min(1, op + (1 - lum) * .45) });
      } else if (kind === 'sheer') {
        m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...(ud.tint || [.9, .9, .87])), roughness: .95, transparent: true, opacity: ud.opacity ?? .55, depthWrite: false, side: THREE.DoubleSide });
        extra = sheerExtra;
      } else {
        m = src.clone();
        if (kind === 'emit') {
          m.emissive = new THREE.Color(...(ud.emit || [1, .8, .6])); m.emissiveIntensity = ud.web ?? 4;
          emis.push({ m, base: ud.web ?? 4, group: ud.group || 'lamp' });
        }
      }
      if (mode === 'lm') { m.lightMap = atlases[info.bk].lamp; m.lightMapIntensity = 1; }
      if (info.bk === 'shell') m.side = THREE.FrontSide;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k]) m[k].anisotropy = an;
      // devor/pol kabi katta yuzalarda env aksi biroz yumshatiladi: LED'lar keskin chiziq bo'lib qolmasin
      const uni = { ...U, ...probes[pi].u, uMinR: { value: info.bk === 'shell' ? .2 : 0 } };
      if (mode === 'lm') { uni.lmB = { value: atlases[info.bk].nt }; uni.uK = { value: atlases[info.bk].k }; }
      patch(m, mode, uni, extra);
      envUsers[pi].push(m);
      cache.set(key, m);
      return m;
    }
    const meshes = [];
    gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const info = o.userData.bk ? o.userData : o.parent?.userData || {};
      o.material = material(o.material, info, o.geometry);
      if (o.material.transparent) o.renderOrder = 2;
    }
    group.add(gltf.scene);
    for (const c of meta.curtains || []) { const node = gltf.scene.getObjectByName(c.node); if (node) curtains.push({ ...c, node }); else console.warn('parda topilmadi', c.node); }

    // ---- TV
    const screens = [];
    for (const t of meta.tv || []) {
      const geo = new THREE.PlaneGeometry(t.width, t.height);
      const off = new THREE.MeshStandardMaterial({ color: 0x030304, roughness: .12, metalness: 0 }); envUsers[0].push(off); patch(off, 'probe', { ...U, ...probes[0].u });
      const on = new THREE.MeshBasicMaterial({ map: tvScreen(), transparent: true, opacity: 0, depthWrite: false }); on.color.setScalar(1.15);
      const n = new THREE.Vector3(...t.normal), up = new THREE.Vector3(...t.up), rot = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, n), up, n);
      for (const [m, lift] of [[off, 0], [on, .0015]]) { const mesh = new THREE.Mesh(geo, m); mesh.quaternion.setFromRotationMatrix(rot); mesh.position.set(...t.pos).addScaledVector(n, lift); mesh.name = 'tv'; group.add(mesh); if (m === on) { mesh.renderOrder = 3; screens.push(mesh); } }
    }
    // ---- ko'zgular (haqiqiy aks)
    const mirrors = []; let inMirror = false;
    for (const q of meta.mirrors || []) {
      const h = Math.round(mirrorSize * .62);
      const mir = new Reflector(new THREE.PlaneGeometry(q.width, q.height), { textureWidth: mirrorSize, textureHeight: h, color: new THREE.Color(...q.tint), shader: mirrorShader, multisample: mirrorSize > 768 ? 4 : 2, clipBias: 0 });
      mir.material.uniforms.opacity.value = q.strength;
      if (q.strength < 1) { mir.material.transparent = true; mir.material.depthWrite = false; mir.renderOrder = 1; }
      const n = new THREE.Vector3(...q.normal), up = new THREE.Vector3(...q.up);
      mir.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, n), up, n));
      mir.position.set(...q.pos).addScaledVector(n, .002);
      const render = mir.onBeforeRender;
      mir.onBeforeRender = function (r, s, cam) { if (inMirror) return; inMirror = true; this.getReflectionCamera(cam).layers.enable(2); render.call(this, r, s, cam); inMirror = false; };
      group.add(mir); mirrors.push(mir);
    }
    // ---- deraza oynasi + ko'zguda ko'rinadigan tungi shahar
    let sheen = null;
    if (meta.window) {
      const w = meta.window;
      if (w.glass !== false) {
        sheen = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .03, transparent: true, depthWrite: false });
        sheen.blending = THREE.CustomBlending; sheen.blendSrc = THREE.OneFactor; sheen.blendDst = THREE.OneMinusSrcAlphaFactor; sheen.opacity = .04;
        envUsers[0].push(sheen); patch(sheen, 'probe', { ...U, ...probes[0].u }, glassExtra({ value: .03 }));
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w.width, w.height), sheen); pane.rotation.y = Math.PI; pane.position.set(...w.pos); pane.renderOrder = 4; group.add(pane);
      }
      if (mirrors.length) {
        const bd = new THREE.Mesh(new THREE.PlaneGeometry(w.width + 3, w.height + 2), new THREE.MeshBasicMaterial({ map: skyline(), side: THREE.DoubleSide }));
        bd.position.set(w.pos[0], w.pos[1], w.pos[2] + .9); bd.layers.set(2); group.add(bd);
      }
    }
    // ---- bosiladigan hududlar
    const hot = [], hidden = new THREE.MeshBasicMaterial({ visible: false });
    const hs = (name, size, pos, data, rotY = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), hidden); m.position.set(...pos); m.rotation.y = rotY; m.name = name; Object.assign(m.userData, data); group.add(m); hot.push(m); };
    for (const h of meta.hotspots || []) hs(h.type, h.size.map((v) => Math.max(v, .06)), h.pos);
    for (const d of meta.doors || []) hs('door', [d.width, d.height, .1], [d.pos[0] + d.normal[0] * .04, d.height / 2, d.pos[2] + d.normal[2] * .04], { door: d }, Math.atan2(d.normal[0], d.normal[2])); // qiya devordagi eshik ham
    const opaque = meshes.filter((o) => !o.material.transparent);

    // ---- holat
    const has = { tv: screens.length > 0, curtain: curtains.length > 0, lamp: true }; // har bir xonada chiroq bor
    const def = { tv: 0, lamp: 1, cur: meta.curtain ?? .5 };
    const st = { ...def, T: { ...def } };
    const nightK = meta.night || [2, .8];
    let envKey = null, envAt = 0;
    function blend() {
      const night = U.uNight.value, key = `${st.lamp.toFixed(2)}|${night.toFixed(2)}|${st.tv.toFixed(2)}`;
      if (key === envKey) return;
      // animatsiya davomida PMREM (qimmat) har ~120 ms da, oxirgi qiymatda esa darhol
      const moving = st.tv !== st.T.tv || st.lamp !== st.T.lamp || Math.abs(st.cur - st.T.cur) > 1e-6, now = performance.now();
      if (envKey !== null && moving && now - envAt < 120) return; envKey = key; envAt = now;
      const prev = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = true;
      probes.forEach((p, i) => {
        blitMat.uniforms.t0.value = p.tex[0]; blitMat.uniforms.t1.value = p.tex[1] || p.tex[0]; blitMat.uniforms.t2.value = p.tex[2] || p.tex[0];
        blitMat.uniforms.w.value.set(st.lamp, p.tex[1] ? night : 0, p.tex[2] ? st.tv : 0);
        renderer.setRenderTarget(p.rt); renderer.render(blit, blitCam);
        const first = !p.pm; p.pm = pmremFor(p.rt.width).fromEquirectangular(p.rt.texture, p.pm);
        if (first) for (const m of envUsers[i]) { m.envMap = p.pm.texture; m.needsUpdate = true; }
      });
      renderer.setRenderTarget(prev); renderer.autoClear = auto;
    }
    function setCurtains(c) {
      for (const q of curtains) {
        const k = c < .5 ? THREE.MathUtils.lerp(q.open, 1, c * 2) : THREE.MathUtils.lerp(1, q.closed, c * 2 - 1);
        q.node.scale[q.axis] = k; q.node.position[q.axis] = q.anchor * (1 - k);
      }
    }
    function apply() {
      U.uLamp.value = st.lamp; U.uTv.value = st.tv;
      const shade = curtains.length ? 1 - Math.max(0, st.cur - .5) * 1.7 : 1;
      U.uNight.value = shade * THREE.MathUtils.lerp(nightK[0], nightK[1], st.lamp);
      for (const e of emis) e.m.emissiveIntensity = e.base * (e.group === 'lamp' ? st.lamp : e.group === 'tv' ? st.tv : 1);
      for (const s of screens) { s.material.opacity = st.tv; s.visible = st.tv > .01; }
      setCurtains(st.cur); blend();
    }
    const walk = meta.walk, solids = meta.solids || [];
    function textures() {
      const set = new Set(Object.values(atlases).flatMap((a) => [a.lamp, a.nt]));
      group.traverse((o) => { if (o.isMesh) for (const v of Object.values(o.material)) if (v?.isTexture && !v.isRenderTargetTexture) set.add(v); });
      return set;
    }
    /** GPU xotirasini bo'shatish (TV va shahar teksturalari umumiy: keyin o'zi qayta yuklanadi) */
    function dispose() {
      for (const t of textures()) { t.dispose(); t.image?.close?.(); }
      group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      for (const p of probes) { for (const t of p.tex) t?.dispose(); p.rt.dispose(); p.pm?.dispose(); }
      for (const m of mirrors) m.dispose();
      group.removeFromParent();
    }
    const room = {
      textures, dispose,
      /** xona GLB sahnasi (o'yin: nur kesishmalari va eshik tabaqalari) */
      model: gltf.scene,
      /** xonaning aks/yorug'lik xaritasi (o'yin qahramoni uchun) */
      get envMap() { return probes[0]?.pm?.texture ?? null; },
      /** nur bo'yicha bosiladigan hudud; devor/mebel ortidagisi hisoblanmaydi */
      pick(ray) {
        const h = ray.intersectObjects(hot, false)[0]; if (!h) return null;
        ray.far = h.distance - .2; const behind = ray.far > 0 && ray.intersectObjects(opaque, false).length > 0; ray.far = Infinity;
        return behind ? null : h;
      },
      id, meta, group, hot, st, has, spots: meta.spots, doors: meta.doors || [], mirrors, exposure: meta.exposure ?? 1, tonemap: meta.tonemap || 'neutral', fov: meta.fov || 62,
      /** yurish mumkinmi (xona koordinatasi: x, z) */
      ok(x, z) {
        if (x < walk[0] + RAD || x > walk[2] - RAD || z < walk[1] + RAD || z > walk[3] - RAD) return false;
        for (const [a, b, c, d] of solids) if (x > a - RAD && x < c + RAD && z > b - RAD && z < d + RAD) return false;
        return true;
      },
      setOrigin(v) { group.position.copy(v); group.updateMatrixWorld(true); org.value.copy(v); },
      act(a) {
        const T = st.T;
        if (a === 'tv' && has.tv) T.tv = T.tv ? 0 : 1;
        if (a === 'lamp') T.lamp = T.lamp ? 0 : 1;
        if (a === 'curtain' && has.curtain) T.cur = T.cur < .75 ? 1 : 0;
      },
      pressed: () => ({ tv: !!st.T.tv, lamp: !!st.T.lamp, curtain: st.T.cur === 1 }),
      /** holatni darhol qo'yish (test / preview) */
      set(s) { Object.assign(st.T, s); Object.assign(st, st.T); envKey = null; apply(); },
      update(dt) {
        const k = 1 - Math.exp(-dt * 6), near = (v, t) => (Math.abs(t - v) < .004 ? t : v + (t - v) * k);
        st.tv = near(st.tv, st.T.tv); st.lamp = near(st.lamp, st.T.lamp);
        const d = st.T.cur - st.cur; st.cur += Math.sign(d) * Math.min(Math.abs(d), dt * .55);
        apply();
      },
    };
    apply();
    progress(1);
    return room;
  }
  return { manifest, load, drop: (id) => loaded.delete(id) };
}
