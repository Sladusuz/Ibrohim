// Yaqin plandagi maysa: kamera atrofida zich o't tutamlari (alfa-teksturali kartalar, rangi yer teksturasidan) va to'kilgan barglar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, LAKE, lakeR } from '../config.js';
import { patch, uniforms, emiGLSL } from './shared.js';
import { SKY_GLSL } from '../sky.js';
import { SUN } from './lights.js';
import { textures } from './assets.js';

/** bitta tutam rasmi: ingichka, uchi o'tkirlashgan, egilgan barglar (oq-kulrang: rang shaderda beriladi) */
function bladeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), R = rng(7);
  for (let i = 0; i < 70; i++) {
    const bx = 18 + R() * 220, h = 48 + R() ** 1.4 * 78 * (1 - Math.abs(bx - 128) / 210), lean = (R() - .5) * 62 + (bx - 128) * .22, w = 2.6 + R() * 3.2, v = 150 + R() * 105 | 0;
    const g = x.createLinearGradient(0, 128, 0, 128 - h); g.addColorStop(0, `rgb(${v * .45 | 0},${v * .45 | 0},${v * .45 | 0})`); g.addColorStop(1, `rgb(${v},${v},${v})`); x.fillStyle = g;
    x.beginPath(); x.moveTo(bx - w / 2, 128); x.quadraticCurveTo(bx - w / 2 + lean * .25, 128 - h * .62, bx + lean, 128 - h); x.quadraticCurveTo(bx + w / 2 + lean * .25, 128 - h * .62, bx + w / 2, 128); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildGrass(L, noise) {
  // tutam: uchta kesishgan egik karta
  const geo = mergeGeometries([0, 1, 2].map((i) => {
    const g = new THREE.PlaneGeometry(.3, .11, 1, 1).translate(0, .055, 0); const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) > .06) p.setZ(k, .045);
    return g.rotateY(i * Math.PI / 3 + .2).translate(Math.cos(i * 2.1) * .045, 0, Math.sin(i * 2.1) * .045);
  }), false);
  // yorug'lik va rang yer shaderi (ground.js) bilan aynan bir xil - tutamlar yerdan "ajralib" qolmaydi
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true,
    uniforms: { map: { value: bladeTexture() }, tG: { value: textures.get('grass_c') }, uN: { value: noise }, uE: uniforms.uE, uT: uniforms.uT },
    vertexShader: `uniform float uT; varying vec3 vW; varying vec2 vUv; varying vec3 vC;
      void main(){ vUv=uv; vec3 ip=instanceMatrix[3].xyz; vec3 q=position;
        float k=pow(clamp(q.y/.11,0.,1.),2.)*.012; q.x+=sin(uT*1.6+ip.x*.7+ip.z*.4)*k; q.z+=cos(uT*1.3+ip.z*.6)*k*.7;
        vec4 w=modelMatrix*instanceMatrix*vec4(q,1.); vW=w.xyz; vC=vec3(1.);
        #ifdef USE_INSTANCING_COLOR
          vC=instanceColor;
        #endif
        gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D map,tG,uN; varying vec3 vW; varying vec2 vUv; varying vec3 vC; ${SKY_GLSL} ${emiGLSL}
      void main(){
        vec4 t=texture2D(map,vUv); vec2 ts=vec2(256.,128.); vec2 dx=dFdx(vUv*ts), dy=dFdy(vUv*ts); float lv=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
        float a=t.a*(1.+lv*.4); if(a<.35) discard;
        vec2 p=vW.xz; vec2 pr=mat2(.8,.6,-.6,.8)*p;
        vec3 al=mix(texture2D(tG,p/2.7,2.).rgb, texture2D(tG,pr/8.3,1.).rgb,.38);
        vec3 mac=texture2D(uN,p*.0065).rgb, mid=texture2D(uN,p*.037).rgb;
        al*=vec3(1.75,1.6,.95)*(.72+.56*mid.g)*mix(vec3(1.),vec3(1.22,1.08,.72),smoothstep(.45,.75,mac.r));
        al*=vC*(.55+1.25*t.r*t.r+.35*smoothstep(.2,1.,vUv.y));
        vec3 c=al*(vec3(.17,.215,.40)+vec3(${SUN.color.join(',')})*${(SUN.intensity / Math.PI).toFixed(3)}*max(${SUN.dir[1].toFixed(3)},0.)+emi(p)*2.35);
        gl_FragColor=vec4(fogMix(c,vW,cameraPosition),clamp((a-.35)/max(fwidth(a),.01)+.5,0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const MAX = 19000, mesh = new THREE.InstancedMesh(geo, mat, MAX); mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  // to'kilgan barglar
  const lc = document.createElement('canvas'); lc.width = lc.height = 64; { const x = lc.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(32, 3); x.bezierCurveTo(60, 18, 56, 46, 32, 56); x.bezierCurveTo(8, 46, 4, 18, 32, 3); x.fill(); x.strokeStyle = '#999'; x.lineWidth = 2; x.beginPath(); x.moveTo(32, 6); x.lineTo(32, 63); x.stroke(); }
  const leafM = patch(new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(lc), alphaTest: .5, roughness: .9, side: THREE.DoubleSide }), { key: 'fallen', emiK: 1, envK: .5 });
  const NL = 1400, leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(.1, .1).rotateX(-Math.PI / 2), leafM, NL); leaves.frustumCulled = false; leaves.count = 0; leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leaves.setColorAt(0, new THREE.Color(1, 1, 1));
  const group = new THREE.Group(); group.add(mesh, leaves);

  const last = new THREE.Vector3(1e9, 0, 0), lq = new THREE.Quaternion(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), T = new THREE.Vector3(), C = new THREE.Color(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), .3);
  const hash = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
  const grassAt = (x, z) => { const lx = (x - LAKE.x) / (LAKE.rx + 2.5), lz = (z - LAKE.z) / (LAKE.rz + 2.5); if (Math.hypot(lx, lz) < lakeR(Math.atan2(lz, lx))) return false; return L.isGrass(x, z) && L.isGrass(x + .2, z + .2) && L.isGrass(x - .2, z - .2); };
  const LEAF = [[.32, .19, .03], [.22, .09, .02], [.40, .30, .05], [.12, .13, .03]];
  function update(camera) {
    if (camera.position.y > 18) { mesh.count = 0; leaves.count = 0; last.x = 1e9; return; }
    if (camera.position.distanceToSquared(last) < 1 && Math.abs(camera.quaternion.dot(lq)) > .9998) return;
    last.copy(camera.position); lq.copy(camera.quaternion);
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const cx = camera.position.x, cz = camera.position.z; let n = 0;
    const scan = (STEP, r0, r1) => {
      const i0 = Math.floor((cx - r1) / STEP), i1 = Math.ceil((cx + r1) / STEP), j0 = Math.floor((cz - r1) / STEP), j1 = Math.ceil((cz + r1) / STEP);
      for (let i = i0; i <= i1 && n < MAX; i++) for (let j = j0; j <= j1 && n < MAX; j++) {
        const x = (i + hash(i, j) - .5) * STEP, z = (j + hash(j, i + 7) - .5) * STEP, d = Math.hypot(x - cx, z - cz);
        if (d >= r1 || d < r0) continue; sph.center.set(x, .05, z); if (!fr.intersectsSphere(sph) || !grassAt(x, z)) continue;
        // o'roq izlari (1.6 m li yo'laklar) va dog'lar
        const stripe = Math.floor((x * .83 + z * .56) / 1.6) & 1, patchy = Math.sin(x * .9) * Math.sin(z * 1.17) + Math.sin(x * .23 + z * .31);
        const fade = 1 - Math.max(0, d - 22) / 10, wide = r0 ? 1.6 : 1, k = (.7 + hash(i + 1, j) * .6 + patchy * .14) * fade;
        mesh.setMatrixAt(n, M.compose(T.set(x, -.008, z), Q.setFromAxisAngle(UP, hash(i, j + 5) * 6.28), S.set(wide, k * (stripe ? 1 : .78), wide)));
        const v = (stripe ? 1.1 : .9) * (.86 + hash(j + 3, i) * .28); mesh.setColorAt(n++, C.setRGB(v * (hash(i, j + 9) < .12 ? 1.5 : 1), v, v * .9));
      }
    };
    scan(.18, 0, 11); scan(.4, 11, 32);
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    let m = 0; const ST = .75, R1 = 18;
    for (let i = Math.floor((cx - R1) / ST); i <= (cx + R1) / ST && m < NL; i++) for (let j = Math.floor((cz - R1) / ST); j <= (cz + R1) / ST && m < NL; j++) {
      if (hash(i * 3, j * 5) < .45) continue; const x = (i + hash(i + 2, j) * .9) * ST, z = (j + hash(j, i + 2) * .9) * ST; if (Math.hypot(x - cx, z - cz) > R1) continue;
      sph.center.set(x, .03, z); if (!fr.intersectsSphere(sph) || !L.isGrass(x, z)) continue;
      const s = .5 + hash(i, j + 2) * .6;
      leaves.setMatrixAt(m, M.compose(T.set(x, .022 + hash(i + 4, j) * .02, z), Q.setFromEuler(E.set((hash(i, j + 3) - .5) * .5, hash(i + 5, j) * 6.28, (hash(i + 6, j) - .5) * .5)), S.set(s, s, s)));
      const c = LEAF[(hash(i + 8, j + 1) * 4) | 0]; leaves.setColorAt(m++, C.setRGB(...c));
    }
    leaves.count = m; leaves.instanceMatrix.needsUpdate = true; leaves.instanceColor.needsUpdate = true;
  }
  return { mesh: group, update };
}
