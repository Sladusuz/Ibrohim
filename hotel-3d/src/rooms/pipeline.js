// Render zanjiri (asosiy sayt va tools/preview uchun umumiy): tashqi sahna -> xona -> bloom -> grade -> tone mapping.
// Shahar ACES bilan, xona Blender preview'dagi bilan bir xil (Khronos PBR Neutral yoki AgX) bilan chiqadi.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const VERT = `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export function makePipeline(renderer, { msaa = 4, ext = null, int, camera, showInt = () => true, view = () => null }) {
  class Scenes extends Pass {
    constructor() { super(); this.needsSwap = false; }
    render(r, _, rb) {
      r.setRenderTarget(rb); r.autoClear = false; r.clear();
      const v = view(); // o'yin rejimi: { scene?, near }
      if (v?.scene) { camera.near = v.near ?? .1; camera.updateProjectionMatrix(); r.render(v.scene, camera); r.autoClear = true; return; }
      if (ext) { camera.near = v?.near ?? 1; camera.updateProjectionMatrix(); r.render(ext, camera); }
      if (showInt()) { camera.near = .04; camera.updateProjectionMatrix(); r.clearDepth(); r.render(int, camera); }
      r.autoClear = true;
    }
  }
  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: msaa }));
  comp.renderTarget1.samples = 0; // sahna renderTarget2 ga chiziladi; renderTarget1 faqat to'liq ekranli o'tish natijasini oladi: MSAA kerak emas
  const scenes = new Scenes(); comp.addPass(scenes);
  // bitta NaN/Inf piksel bloom orqali butun kadrni qoraytiradi (ayniqsa telefonlarda) — bloomdan oldin tozalanadi
  comp.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: VERT,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 v; void main(){ vec3 c=texture2D(tDiffuse,v).rgb; c=mix(c,vec3(0.),vec3(isnan(c))); gl_FragColor=vec4(clamp(c,0.,64.),1.); }` }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .55, .92); comp.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uE: { value: 1 }, uT: { value: 0 }, uA: { value: 1.6 }, uIn: { value: 0 } }, vertexShader: VERT,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uE,uT,uA,uIn; varying vec2 v; void main(){ vec3 c=texture2D(tDiffuse,v).rgb*uE; float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,mix(1.10,1.0,uIn))); vec2 p=(v-.5)*vec2(min(uA,1.8)/1.6,1.); c*=1.-mix(.62,.16,uIn)*smoothstep(.28,1.05,dot(p,p)*2.1); float n=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453); c*=1.+(n-.5)*mix(.035,.018,uIn); gl_FragColor=vec4(c,1.); }`,
  });
  comp.addPass(grade);
  const out = new ShaderPass(new THREE.RawShaderMaterial({
    uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, uIn: { value: 0 }, uAgx: { value: 0 } },
    vertexShader: `precision highp float; uniform mat4 modelViewMatrix, projectionMatrix; attribute vec3 position; attribute vec2 uv; varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `precision highp float; uniform sampler2D tDiffuse; uniform float uIn, uAgx; varying vec2 v;
#define saturate(a) clamp(a, 0.0, 1.0)
${THREE.ShaderChunk.tonemapping_pars_fragment}
${THREE.ShaderChunk.colorspace_pars_fragment}
void main(){ vec3 c = texture2D(tDiffuse, v).rgb;
  vec3 o = uIn < 1.0 ? ACESFilmicToneMapping(c) : vec3(0.0);
  if (uIn > 0.0) o = mix(o, uAgx > .5 ? AgXToneMapping(c) : NeutralToneMapping(c), uIn);
  gl_FragColor = sRGBTransferOETF(vec4(o, 1.0)); }`,
  }));
  comp.addPass(out);
  // MSAA yo'q qurilmalarda (telefon) qirralardagi tishlarni yumshatadi
  const fxaa = msaa ? null : new ShaderPass(FXAAShader); if (fxaa) comp.addPass(fxaa);
  return {
    comp,
    direct: false, // true bo'lsa effektlarsiz to'g'ridan-to'g'ri ekranga chiziladi (zaxira rejim)
    setSize(w, h, ratio) { comp.setPixelRatio(ratio); comp.setSize(w, h); grade.uniforms.uA.value = w / h; fxaa?.uniforms.resolution.value.set(1 / (w * ratio), 1 / (h * ratio)); },
    /** inside: 0 = shahar, 1 = xona ichida; room: ochiq turgan xona (yoki null) */
    update(t, inside, room) {
      grade.uniforms.uT.value = t % 1; grade.uniforms.uIn.value = inside;
      grade.uniforms.uE.value = THREE.MathUtils.lerp(1.12, room?.exposure ?? 1, inside);
      bloom.strength = THREE.MathUtils.lerp(.42, .06, inside);
      out.uniforms.uIn.value = inside; out.uniforms.uAgx.value = room?.tonemap === 'agx' ? 1 : 0;
    },
    render(dt) { if (this.direct) return scenes.render(renderer, null, null); comp.readBuffer = comp.renderTarget2; comp.writeBuffer = comp.renderTarget1; comp.render(dt); },
  };
}
