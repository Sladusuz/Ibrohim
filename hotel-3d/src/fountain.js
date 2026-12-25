import * as THREE from 'three';
import { LAKE } from './config.js';
import { SKY_GLSL } from './sky.js';
// Raqsga tushuvchi favvora: har bir otilma - GPU'da animatsiya qilinadigan tasma + tomchilar. Suvdagi aks - oynalangan nusxa.
const N = 48, D = 64;
const COMMON = /* glsl */`uniform float uT,uM; attribute vec2 jet; varying vec3 vC,vP;
  vec3 hsv(float h){ vec3 k=abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.; return clamp(k,0.,1.); }
  float sq(float v){ return v*v; }
  float ht(float x,float t){ float s=x*2.-1.; float a=9.+15.*exp(-sq((s-sin(t*.35)*.55)*3.))+5.*sin(s*9.+t*1.1); float b=6.+20.*exp(-s*s*9.)+9.*exp(-sq((abs(s)-.72)*7.)); float c=12.+9.*sin(s*6.28*1.5-t*1.4)*cos(t*.4); float d=5.+17.*pow(abs(sin(s*4.7+t*.5)),3.);
    float k=mod(t*.055,4.); float w=smoothstep(.75,1.,fract(k)); float h0=k<1.?a:k<2.?b:k<3.?c:d, h1=k<1.?b:k<2.?c:k<3.?d:a; return max(1.5,mix(h0,h1,w))*(.93+.07*sin(t*7.+x*90.))*.7; }
  vec3 pos(float x){ float s=x*2.-1.; return vec3(${LAKE.x.toFixed(1)}+s*45.,-.3,${LAKE.z.toFixed(1)}+9.*s*s-3.); }`;
export function buildFountain() {
  const g = new THREE.Group(), u = { uT: { value: 0 } };
  const mk = (mir) => {
    const un = { uT: u.uT, uM: { value: mir } };
    const b = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, .5, 0), q = new THREE.InstancedBufferGeometry(); q.index = b.index; q.attributes.position = b.attributes.position; q.attributes.uv = b.attributes.uv; const J = new Float32Array(N * 2); for (let i = 0; i < N; i++) { J[i * 2] = i / (N - 1); J[i * 2 + 1] = (i * .618) % 1; } q.setAttribute('jet', new THREE.InstancedBufferAttribute(J, 2)); q.instanceCount = N;
    const fade = mir < 0 ? '.34' : '1.';
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: un,
      vertexShader: `${COMMON} varying vec2 vU; void main(){ vU=uv; vec3 p=pos(jet.x); float h=ht(jet.x,uT-uv.y*.35); vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); p+=r*position.x*(.16+uv.y*.55); p.y+=position.y*h*uM; ${mir < 0 ? 'p+=r*sin(uv.y*h*1.7+uT*3.+jet.x*50.)*.28*uv.y;' : ''} vP=p; vC=mix(hsv(jet.x*1.25+uT*.035),vec3(.85,.92,1.),.3); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uT; varying vec3 vC,vP; varying vec2 vU; ${SKY_GLSL} void main(){ float x=abs(vU.x-.5)*2.; float a=exp(-x*x*5.)*smoothstep(1.,.55,vU.y)*(1.15-.55*vU.y); a*=.72+.28*sin(vU.y*60.-uT*22.+vP.x*9.); vec3 c=mix(vC,vec3(1.),exp(-vU.y*7.)*.4+.02); gl_FragColor=vec4(c*a*.8*${fade}*exp(-length(vP-cameraPosition)*.0007),1.); }` }));
    m.frustumCulled = false; m.renderOrder = 2; g.add(m);
    const n = N * D, P = new Float32Array(n * 3), A = new Float32Array(n * 2), S = new Float32Array(n * 3); for (let i = 0; i < n; i++) { A[i * 2] = (i % N) / (N - 1); A[i * 2 + 1] = Math.random(); S.set([Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random()], i * 3); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P, 3)); pg.setAttribute('jet', new THREE.BufferAttribute(A, 2)); pg.setAttribute('sd', new THREE.BufferAttribute(S, 3));
    const pt = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...un, uH: u.uH ??= { value: 900 } },
      vertexShader: `${COMMON} attribute vec3 sd; uniform float uH; varying float vA; void main(){ float l=fract(uT*.42*(.8+.4*sd.z)+jet.y); float h=ht(jet.x,uT-l*2.); vec3 p=pos(jet.x); float y=1.-sq(l*2.-1.); p.y+=y*h*uM; p.xz+=sd.xy*(.15+l*l*1.7); vP=p; vC=mix(hsv(jet.x*1.25+uT*.035),vec3(.85,.92,1.),.38); vA=smoothstep(0.,.1,l)*smoothstep(1.,.7,l); vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float s=.24*uH*projectionMatrix[1][1]*.5/-v.z; vA*=min(1.,s/1.5); gl_PointSize=clamp(s,1.5,30.); }`,
      fragmentShader: `varying vec3 vC,vP; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*vA*exp(-r*r*3.)*.28*${fade},1.); }` })); pt.frustumCulled = false; pt.renderOrder = 2; g.add(pt);
  };
  mk(1); mk(-1); return { group: g, u };
}
