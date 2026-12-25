// Tashqi sahna uchun umumiy narsalar: ko'cha chiroqlari xaritasi, osmon tumani, PBR materiallarni "shomga" moslash.
import * as THREE from 'three';
import { PARK } from '../config.js';
import { SKY_GLSL } from '../sky.js';

export const EMI = { S: 600, CX: PARK.x, CZ: PARK.z };   // emissiya/niqob kanvaslari qamragan kvadrat (metr)
export const uniforms = {
  uE: { value: null },        // ko'cha chiroqlari yorug'ligi (yuqoridan, XZ bo'yicha)
  uT: { value: 0 },
  uEnv: { value: null },      // PMREM osmon
  uEnvCar: { value: null },   // PMREM ko'cha manzarasi (binolar, chiroqlar) - mashina bo'yog'i va oynasi uchun
};
/** ko'cha manzarasidan aks xaritasi (refl - facade.js dagi shahar silueti teksturasi) */
export function makeStreetEnvironment(renderer, refl) {
  const sc = new THREE.Scene();
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(50, 96, 64), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: { value: refl } },
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D t; varying vec3 vD;
      void main(){ vec3 d=normalize(vD); float u=atan(d.x,d.z)/6.2831853+.5;
        vec3 c=textureGrad(t,vec2(u,d.y*1.1+.18),vec2(.001,0.),vec2(0.,.002)).rgb*2.1; c+=vec3(.10,.13,.24)*smoothstep(.15,.9,d.y);
        if(d.y<0.){ c=mix(vec3(.11,.09,.075),vec3(.028,.028,.032),min(1.,-d.y*3.)); c+=vec3(.20,.17,.13)*smoothstep(.012,.0,abs(d.y+.11)); }
        gl_FragColor=vec4(c,1.); }` })));
  // ko'cha chiroqlari va yorug' vitrinalar (bo'yoqda uzun yaltiroq aks)
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + .2, r = 34, m = new THREE.Mesh(new THREE.SphereGeometry(.55, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(7, 4.8, 2.4) })); m.position.set(Math.cos(a) * r, 6 + (i % 3) * 1.5, Math.sin(a) * r); sc.add(m); }
  for (const [x, y, z, w, h, col] of [[-30, 4, 14, 16, 2.4, [1.5, .95, .55]], [26, 3, -28, 12, 2, [1.2, 1.0, .8]], [0, 38, 8, 30, 10, [.34, .4, .62]]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...col), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, y * .6, 0); sc.add(m); }
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(sc, 0, .1, 120); pm.dispose();
  uniforms.uEnvCar.value = rt.texture;
}
export const emiGLSL = /* glsl */`uniform sampler2D uE; vec3 emi(vec2 p){ vec2 q=(p-vec2(${EMI.CX.toFixed(1)},${EMI.CZ.toFixed(1)}))/${EMI.S.toFixed(1)}+.5; vec2 i=step(vec2(0.),q)*step(q,vec2(1.)); return texture2D(uE,q).rgb*i.x*i.y; }`;
const IGN = /* glsl */`float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;

/**
 * MeshStandard/Physical/Basic materialni tashqi sahnaga moslaydi: osmon tumani, chiroq xaritasidan yorug'lik,
 * ixtiyoriy: barg normallari (ikki tomonlama yuzada ag'darilmaydi), shamol, LOD dithering, o'z vertex atributlari.
 * opts: { emiK, foliage, wind:[amp, balandlik], fade, vpbr, key, vertex(shader), fragment(shader) }
 */
export function patch(mat, opts = {}) {
  const o = { emiK: 1, ...opts };
  if (uniforms.uEnv.value && 'envMapIntensity' in mat) { mat.envMap = uniforms.uEnv.value; mat.envMapIntensity = o.envK ?? 1; }
  mat.fog = false;
  const key = ['ext', o.foliage ? 'f' : '', o.wind ? 'w' : '', o.fade ? 'd' + o.fade : '', o.mipBoost ? 'm' : '', o.vpbr ? 'v' : '', o.emiK, o.key || ''].join('|');
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uE = uniforms.uE; sh.uniforms.uT = uniforms.uT;
    let v = sh.vertexShader, f = sh.fragmentShader;
    if (o.wind) sh.uniforms.uWind = { value: new THREE.Vector2(...o.wind) };
    const vHead = ['varying vec3 vExtW; uniform float uT;' + (o.wind ? ' uniform vec2 uWind;' : '')], fHead = ['varying vec3 vExtW; uniform float uT;', SKY_GLSL, emiGLSL];
    if (o.fade) {
      vHead.push('attribute float aFade; varying float vFade;');
      v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFade = aFade;');
      fHead.push('varying float vFade;', IGN);
      // 'inv' - impostor: mesh bilan bir-birini to'ldiradigan dithering
      f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n if (ign(gl_FragCoord.xy) ${o.fade === 'inv' ? '<' : '>='} vFade) discard;`);
    }
    if (o.wind) {
            v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float k = pow(clamp(position.y/uWind.y,0.,1.2),2.)*uWind.x;
          float ph = ip.x*.31+ip.z*.17;
          transformed.x += (sin(uT*1.15+ph+position.y*.35)+.35*sin(uT*3.1+ph*2.+position.z*2.1))*k;
          transformed.z += (cos(uT*.93+ph*1.3+position.y*.3)*.6+.3*sin(uT*2.6+position.x*2.4))*k; }`);
    }
    v = v.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        vExtW = (modelMatrix * w).xyz; }`);
    if (o.vertex) v = o.vertex(v, vHead);
    if (o.foliage) {
      f = f.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    }
    if (o.foliage || o.mipBoost) {
      // mip pastlaganda barglar "yeyilib" ketmasin
      f = f.replace('#include <alphatest_fragment>', `#ifdef USE_MAP
          { vec2 ts = vec2(textureSize(map,0)); vec2 dx = dFdx(vMapUv*ts), dy = dFdy(vMapUv*ts); float lv = max(0., .5*log2(max(dot(dx,dx),dot(dy,dy)))); diffuseColor.a *= 1. + lv*.34; }
        #endif
        #include <alphatest_fragment>`);
    }
    if (sh.shaderType !== 'MeshBasicMaterial') {
      f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        { vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
          vec3 e = emi(vExtW.xz + wn.xz*1.6);
          irradiance += e * ${(o.emiK * 6.2).toFixed(2)} * (.62 + .38*wn.y) * exp(-max(vExtW.y-2.5,0.)/5.5); }`);
    }
    if (o.fragment) f = o.fragment(f, fHead);
    f = f.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = fogMix(gl_FragColor.rgb, vExtW, cameraPosition);\n#include <tonemapping_fragment>');
    sh.vertexShader = vHead.join('\n') + '\n' + v;
    sh.fragmentShader = fHead.join('\n') + '\n' + f;
  };
  return mat;
}

/** Shom osmoni + atrofdagi chiroqlardan atrof-muhit xaritasi (aks va umumiy yorug'lik uchun). */
export function makeEnvironment(renderer) {
  const sc = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; ${SKY_GLSL}
      void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d)*2.1;
        c+=vec3(.16,.2,.34)*smoothstep(0.,.8,d.y);                       // yuqoridan yumshoq to'ldirish
        if(d.y<0.){ c=mix(vec3(.10,.075,.055),vec3(.035,.035,.04),min(1.,-d.y*2.5)); }
        float a=atan(d.x,d.z)*40., h=d.y*70.; vec2 id=floor(vec2(a,h)); float r=hash1(id);
        if(d.y>-.02&&d.y<.11&&r>.80) c+=mix(vec3(1.6,.95,.45),vec3(.6,.8,1.4),step(.95,r))*(r-.8)*7.*(1.-d.y*8.);
        gl_FragColor=vec4(c,1.); }` }));
  sc.add(sky);
  // bir nechta yorqin "softbox" - mashina va shishada jonli aks
  for (const [x, y, z, w, h, col] of [[-30, 12, 24, 14, 5, [1.2, .7, .5]], [28, 8, -30, 10, 3, [.55, .75, 1.3]], [34, 5, 18, 5, 2, [1.4, .95, .5]], [-20, 6, -34, 6, 2, [1.4, 1.05, .6]], [0, 40, 6, 22, 14, [.5, .56, .78]]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...col), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(sc, 0.015, .1, 120); pm.dispose();
  uniforms.uEnv.value = rt.texture;
  return rt.texture;
}

/** Yumshoq kontakt-soya (ko'paytiruvchi emas, qora shaffof) - daraxt, mashina, hayvon va jihozlar ostiga. */
export function shadowTexture(kind = 'round') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  if (kind === 'round') {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.35, 'rgba(0,0,0,.6)'); g.addColorStop(.7, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  } else { // mashina: yumaloq burchakli to'rtburchak
    x.filter = 'blur(9px)'; x.fillStyle = 'rgba(0,0,0,.92)'; x.beginPath(); x.roundRect(22, 14, 84, 100, 20); x.fill();
  }
  const t = new THREE.CanvasTexture(c); return t;
}
export function shadowMaterial(tex, opacity = 1) {
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false });
}
export const flatQuad = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
