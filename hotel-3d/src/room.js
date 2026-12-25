import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { BRAND } from './config.js';
// Yorug'lik Blender Cycles'da oldindan hisoblangan: lampalar / tungi osmon / TV - uchta alohida qatlam, shader ularni aralashtiradi.
export const light = { uLamp: { value: 1 }, uNight: { value: 1 }, uTv: { value: 0 }, uSpec: { value: 1 } };
const IBL = THREE.ShaderChunk.envmap_physical_pars_fragment, MAPS = THREE.ShaderChunk.lights_fragment_maps;
function patch(m, set, uv) {
  const box = set.bath ? [[-2.5, 0, -9.3], [2.5, 2.5, -6.35], [.1, 1.45, -7.8]] : [[-2.5, 0, -6.2], [2.5, 2.75, 0], [.6, 1.45, -3.4]];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light, { lmB: { value: set.nt }, uR: { value: new THREE.Vector4(set.m.lamp, set.m.night * set.m.nt, set.m.tv * set.m.nt, 0) }, bMin: { value: new THREE.Vector3(...box[0]) }, bMax: { value: new THREE.Vector3(...box[1]) }, bPos: { value: new THREE.Vector3(...box[2]) }, uOrg: patch.org, uGain: { value: set.bath ? 1.75 : .98 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW;').replace('#include <project_vertex>', '#include <project_vertex>\nvBW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; uniform sampler2D lmB; uniform float uGain,uLamp,uNight,uTv,uSpec; uniform vec4 uR; uniform vec3 bMin,bMax,bPos,uOrg; float gOcc=1.;')
      .replace('#include <envmap_physical_pars_fragment>', IBL.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', `
        vec3 P=vBW-uOrg; vec3 a=(bMax-P)/reflectVec, b=(bMin-P)/reflectVec; vec3 mx=max(a,b); float k=min(min(mx.x,mx.y),mx.z); vec3 rv=normalize(P+reflectVec*max(k,.01)-bPos);
        vec4 envMapColor = textureCubeUV( envMap, rv, roughness ); envMapColor.rgb*=gOcc*mix(.10,1.,uLamp);`))
      .replace('#include <lights_fragment_maps>', MAPS.replace('vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;', `
        vec4 lb=texture2D(lmB,vLightMapUv); vec3 lm=lightMapTexel.rgb*uR.x*uLamp*uGain; vec3 ln=vec3(.42,.60,1.25)*lb.r*uR.y*uNight*1.5; vec3 lt=vec3(.30,.75,1.7)*lb.g*uR.z*uTv*2.4;
        vec3 lightMapIrradiance=(lm+ln+lt)*3.14159; gOcc=smoothstep(.0,.16,dot(lightMapTexel.rgb*uR.x,vec3(.33))+lb.r*uR.y*.5)*uSpec;`)
        .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', ''));
  };
  m.customProgramCacheKey = () => 'room';
}
patch.org = { value: new THREE.Vector3() };
export async function buildRoom(renderer, tl) {
  const base = import.meta.env.BASE_URL, B = base + 'room/', T = base + 'tex/'; const an = 8;
  const tex = async (f, { srgb = false, rep = null, lm = false } = {}) => { const t = await tl.loadAsync(f); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = an; } if (lm) { t.flipY = false; t.channel = 1; t.anisotropy = 4; } return t; };
  const pm = new THREE.PMREMGenerator(renderer), hdr = new HDRLoader(); const env = async (f) => { const t = await hdr.loadAsync(B + f); t.mapping = THREE.EquirectangularReflectionMapping; const r = pm.fromEquirectangular(t).texture; t.dispose(); return r; };
  const sets = {}; const meta = await (await fetch(B + 'lm.json')).json();
  const [gltf, eRoom, eBath, floor, floorN, ven, stone, stoneN, fabN, paint] = await Promise.all([new GLTFLoader().loadAsync(B + 'room.glb'), env('env_room.hdr'), env('env_bath.hdr'),
    tex(T + 'floor.webp', { srgb: true, rep: [1 / 2.4, 1 / 2.4] }), tex(T + 'floor_n.webp', { rep: [1 / 2.4, 1 / 2.4] }), tex(T + 'veneer.webp', { srgb: true, rep: [1 / 1.3, 1 / 2.6] }), tex(T + 'stone.webp', { srgb: true, rep: [1 / 1.2, 1 / 1.2] }), tex(T + 'stone_n.webp', { rep: [1 / 1.2, 1 / 1.2] }), tex(T + 'fabric_n.webp', { rep: [9, 9] }), tex(T + 'painting.webp', { srgb: true }),
    ...Object.keys(meta).map(async (k) => { const [a, b] = await Promise.all([tex(`${B}lm_${k}_lamp.webp`, { srgb: true, lm: true }), tex(`${B}lm_${k}_nt.webp`, { srgb: true, lm: true })]); sets[k] = { lamp: a, nt: b, m: meta[k], bath: k === 'bath' }; })]);
  const D = { // rang, g'adir-budurlik, qo'shimcha
    wood_floor: [[1, 1, 1], .34, { map: floor, normalMap: floorN, ns: .5 }], veneer_red: [[.44, .105, .058], .36, { map: ven }], veneer_dark: [[.215, .046, .034], .33, { map: ven }], orange_wood: [[.66, .27, .06], .4, { map: ven }], oak: [[.62, .37, .19], .42, { map: ven }],
    cream: [[.70, .55, .38], .6], ceiling: [[.82, .78, .71], .9], headboard: [[.60, .29, .065], .55, { normalMap: fabN, ns: .5 }], leather_cream: [[.64, .50, .33], .46], linen_white: [[.86, .83, .79], .92, { normalMap: fabN, ns: .28 }], pillow: [[.66, .58, .50], .9, { normalMap: fabN, ns: .5 }], cushion: [[.050, .058, .072], .7, { normalMap: fabN, ns: .8 }],
    lacquer_red: [[.27, .046, .024], .20], chair_red: [[.52, .036, .022], .36], chrome: [[.86, .86, .88], .12, { metalness: 1 }], brass: [[.80, .58, .30], .26, { metalness: 1 }], ceramic: [[.82, .81, .78], .16], black: [[.018, .018, .02], .32], stone: [[.80, .62, .42], .30, { map: stone, normalMap: stoneN, ns: .6 }], stone_floor: [[.70, .54, .37], .24, { map: stone, normalMap: stoneN, ns: .6 }],
    tub: [[.86, .84, .80], .12], towel: [[.84, .80, .74], .97, { normalMap: fabN, ns: 1.4 }], painting: [[.85, .85, .85], .5, { map: paint }], frame_metal: [[.13, .12, .115], .4], curtain: [[.80, .78, .79], .9, { normalMap: fabN, ns: .3, side: THREE.DoubleSide }], soap: [[.62, .33, .08], .15], pad: [[.035, .04, .055], .5], panel_dark: [[.06, .03, .025], .22], book: [[.12, .2, .3], .6] };
  const E = { lamp_shade: [1.9, 1.2, .68], led: [3.4, 1.9, .75], sconce: [3.6, 2.5, 1.5], downlight: [7, 5.2, 3.3] }, emis = [];
  const cache = {}; const get = (name, k) => { const key = name + k; if (cache[key]) return cache[key]; let m; if (E[name]) { m = new THREE.MeshBasicMaterial(); m.userData.c = new THREE.Color(...E[name]); m.color.copy(m.userData.c); emis.push(m); }
    else { const [c, r, x = {}] = D[name] || [[1, 0, 1], .5], { ns, ...rest } = x, s = sets[k]; m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: r, envMap: s.bath ? eBath : eRoom, lightMap: s.lamp, ...rest }); if (ns) m.normalScale.set(ns, ns); patch(m, s); } return cache[key] = m; };
  const g = new THREE.Group(), cur = {}; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (!o.isMesh) return; const n = o.name + ' ' + (o.parent?.name || ''); const k = /curtain/.test(n) ? 'curtain' : /shell/.test(n) ? 'shell' : /bath/.test(n) ? 'bath' : 'furn'; o.material = get(o.material.name, k); if (/curtain_A/.test(n)) cur.A = o; if (/curtain_B/.test(n)) cur.B = o; });
  g.add(gltf.scene);
  // rasm UV: metrdan 0..1 ga
  gltf.scene.traverse((o) => { if (o.isMesh && o.material.map === paint) { const u = o.geometry.attributes.uv, p = o.geometry.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, (-p.getZ(i) - .545) / .77, (p.getY(i) - 1.005) / 1.09); u.needsUpdate = true; } });
  // --- TV ---
  const cv = document.createElement('canvas'); cv.width = 1536; cv.height = 864; const x = cv.getContext('2d'); { const q = x.createLinearGradient(0, 0, 1536, 864); q.addColorStop(0, '#06284f'); q.addColorStop(.55, '#0b5fa3'); q.addColorStop(1, '#0a3b77'); x.fillStyle = q; x.fillRect(0, 0, 1536, 864);
    for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(0, 700 + i * 30); x.bezierCurveTo(500, 560 + i * 46, 900, 1020 - i * 30, 1536, 250 + i * 70); x.lineTo(1536, 864); x.lineTo(0, 864); x.fillStyle = `rgba(${90 + i * 22},${185 + i * 10},235,.10)`; x.fill(); }
    x.beginPath(); x.moveTo(0, 700); x.bezierCurveTo(500, 560, 900, 1020, 1536, 250); x.lineWidth = 3; x.strokeStyle = 'rgba(210,240,255,.7)'; x.stroke();
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '170px Marcellus, serif'; x.fillText(BRAND.name, 768, 370); x.font = '34px "Instrument Sans Variable", sans-serif'; x.fillText(BRAND.sub.split('').join('\u200a\u200a'), 768, 440); x.font = '40px "Instrument Sans Variable", sans-serif'; x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText('Xush kelibsiz', 768, 560); }
  const tt = new THREE.CanvasTexture(cv); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 8; const tvOn = new THREE.MeshBasicMaterial({ map: tt, transparent: true, opacity: 0 }); tvOn.color.setScalar(1.25);
  const tvOff = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: .16, envMap: eRoom, lightMap: sets.furn.lamp }); tvOff.lightMapIntensity = 0; tvOff.envMapIntensity = .8;
  const pg = new THREE.PlaneGeometry(1.95, 1.09), tv = new THREE.Mesh(pg, tvOff), ts = new THREE.Mesh(pg, tvOn); tvOff.lightMap = null; for (const [m, o] of [[tv, 0], [ts, .002]]) { m.rotation.y = -Math.PI / 2; m.position.set(2.437 - o, 1.38, -3.05); m.name = 'tv'; g.add(m); }
  // --- oyna shishasi, dush shishasi ---
  const sheen = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .04, envMap: eRoom, transparent: true, opacity: .14, depthWrite: false, envMapIntensity: .8 }); const w = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 2.4), sheen); w.rotation.y = Math.PI; w.position.set(0, 1.32, .05); w.renderOrder = 1; g.add(w);
  const sg = new THREE.MeshStandardMaterial({ color: 0x9fc4b4, roughness: .05, envMap: eBath, transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide }), edge = new THREE.MeshBasicMaterial({ color: new THREE.Color(.05, .17, .13) });
  const glass = (w, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.1), sg); m.position.set(x, 1.11, z); m.rotation.y = ry; m.renderOrder = 2; g.add(m); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.006, 2.1, .006), edge); e.position.set(x + Math.cos(ry) * w / 2 * s, 1.11, z - Math.sin(ry) * w / 2 * s); g.add(e); } };
  glass(1.25, 1.22, 0, -8.66, Math.PI / 2); glass(.78, 1.22, 0, -7.61, Math.PI / 2); glass(1.26, 1.86, 0, -7.2, 0);
  // --- ko'zgu (haqiqiy aks) ---
  const mir = new Reflector(new THREE.PlaneGeometry(1.2, 1.15), { textureWidth: 900, textureHeight: 860, color: 0xb8b8b8, multisample: 4 }); mir.position.set(0, 1.63, -9.272); g.add(mir);
  const bd = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 v; void main(){ vec3 c=mix(vec3(.17,.18,.40),vec3(.04,.06,.22),smoothstep(.4,1.,v.y)); vec2 q=v*vec2(60.,44.); float b=step(v.y,.36+.10*fract(sin(floor(v.x*16.)*7.3)*43.)); float l=step(.72,fract(sin(dot(floor(q),vec2(12.9,78.2)))*437.)); c=mix(c,vec3(.02,.025,.05)+vec3(1.,.6,.25)*l*.8,b); gl_FragColor=vec4(c,1.); }` })); bd.position.set(0, 1.6, 1.5); bd.layers.set(2); g.add(bd);
  // --- soya-kontakt uchun ko'rinmas tugma hududlari ---
  const hot = []; const hs = (n, s, p) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(...p); m.name = n; g.add(m); hot.push(m); };
  hs('tv', [.15, 1.2, 2.05], [2.42, 1.38, -3.05]); hs('curtain', [2, 2.5, .2], [1.45, 1.3, -.3]); hs('curtain', [.75, 2.5, .2], [-2.1, 1.3, -.3]); hs('lamp', [.36, .55, .36], [-2.3, .82, -1.4]); hs('lamp', [.36, .55, .36], [-2.3, .82, -4.46]); hs('lamp', [.4, .5, .2], [-1.0, 1.05, -.64]); hs('lamp', [.06, 2, 2.3], [-2.4, 1.45, -2.93]);
  // --- holat ---
  const st = { tv: 0, lamp: 1, cur: .5, T: { tv: 0, lamp: 1, cur: .5 } };
  // parda: 0 ochiq, .5 yarim, 1 yopiq
  const setCur = (c) => { const L = 2.40, wA = c < .5 ? THREE.MathUtils.lerp(.62, 1.74, c * 2) : THREE.MathUtils.lerp(1.74, 2.56, c * 2 - 1), wB = c < .5 ? THREE.MathUtils.lerp(.46, .62, c * 2) : THREE.MathUtils.lerp(.62, 2.36, c * 2 - 1); const a = wA / 1.74, b = wB / .62; cur.A.scale.x = a; cur.A.position.x = 2.36 * (1 - a) + (L - 2.36); cur.B.scale.x = b; cur.B.position.x = -2.42 * (1 - b); };
  const solids = [[-2.5, -1.95, -.30, -3.9], [-.45, -1.75, .55, -4.05], [-2.5, -1.1, -1.9, -1.75], [-2.5, -4.1, -1.9, -4.75], [2.08, -1.2, 2.5, -4.85], [-1.45, -.35, .30, -1.1], [-.72, -1.1, -.18, -1.7], [2.2, 0, 2.5, -.8], [-2.5, -6.2, -.5, -6.35], [.46, -6.2, 2.5, -6.35], [-2.3, -6.8, -.86, -8.4], [-1, -8.72, 1, -9.3], [1.17, -7.9, 1.27, -9.3], [1.27, -7.15, 2.5, -7.25]];
  const RAD = .2; const ok = (x, z) => { if (x < -2.5 + RAD || x > 2.5 - RAD || z > -.16 || z < -9.3 + RAD) return false; for (const [a, b, c, d] of solids) if (x > a - RAD && x < c + RAD && z < b + RAD && z > d - RAD) return false; return true; };
  return { group: g, hot, st, ok, mir, setOrigin: (v) => { g.position.copy(v); patch.org.value.copy(v); }, update(dt, lz) {
    const k = 1 - Math.exp(-dt * 6); st.tv += (st.T.tv - st.tv) * k; st.lamp += (st.T.lamp - st.lamp) * k; const d = st.T.cur - st.cur; st.cur += Math.sign(d) * Math.min(Math.abs(d), dt * .55); setCur(st.cur);
    light.uTv.value = st.tv; light.uLamp.value = st.lamp; const open = st.cur < .5 ? 1 : 1 - (st.cur - .5) * 1.75; light.uNight.value = open * THREE.MathUtils.lerp(2.1, .8, st.lamp); for (const m of emis) m.color.copy(m.userData.c).multiplyScalar(Math.max(.012, st.lamp)); tvOn.opacity = st.tv; ts.visible = st.tv > .01; tvOff.envMapIntensity = .75 * st.lamp + .06; sheen.envMapIntensity = .55 * st.lamp; sg.envMapIntensity = st.lamp; mir.visible = lz < -2.6;
  } };
}
