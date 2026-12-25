import * as THREE from 'three';
import { SKY_GLSL } from './sky.js';
// Raqsga tushuvchi favvora: qalin suv ustunlari (tepada tomchilarga parchalanadi), ballistik sachratqilar,
// pastda ko'pik va suv changi, pastdan iliq chiroqlar. Suvdagi aks - to'lqinlangan oynalangan nusxa.
// favvora o'z mahalliy tizimida quriladi (halqa markazi 0,0), sahnaga group orqali joylashtiriladi
const LAKE = { x: 0, z: -8 };
const ARC = 36, RING = 14, N = ARC + RING + 1, DROPS = 150, MIST = 14;
const f = (v) => v.toFixed(1);
const COMMON = /* glsl */`uniform float uT,uM; attribute vec2 jet; // x: nozul raqami, y: tasodifiy faza
  float sq(float v){ return v*v; }
  float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float ns(vec2 p){ vec2 i=floor(p), g=fract(p); g=g*g*(3.-2.*g); return mix(mix(hs(i),hs(i+vec2(1,0)),g.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),g.x),g.y); }
  // balandlik: yoy bo'ylab to'lqin naqshlari, halqa navbatma-navbat, markaziy otilma
  float ht(float i,float t){
    if(i<${f(ARC)}){ float x=i/${f(ARC - 1)}, s=x*2.-1.;
      float a=6.+11.*exp(-sq((s-sin(t*.35)*.55)*3.))+3.*sin(s*9.+t*1.1); float b=4.+13.*exp(-s*s*9.)+7.*exp(-sq((abs(s)-.72)*7.)); float c=8.+6.*sin(s*9.4-t*1.4)*cos(t*.4); float d=3.5+11.*pow(abs(sin(s*4.7+t*.5)),3.);
      float k=mod(t*.055,4.); float w=smoothstep(.75,1.,fract(k)); float h0=k<1.?a:k<2.?b:k<3.?c:d, h1=k<1.?b:k<2.?c:k<3.?d:a; return max(1.2,mix(h0,h1,w))*(.93+.07*sin(t*3.+i*1.7))*.72; }
    if(i<${f(ARC + RING)}) return 2.2+2.6*sq(.5+.5*sin(t*1.3+(i-${f(ARC)})*${(Math.PI * 4 / RING).toFixed(4)}));
    return 11.+7.*smoothstep(-.2,.8,sin(t*.23)); }
  vec3 base(float i){
    if(i<${f(ARC)}){ float s=i/${f(ARC - 1)}*2.-1.; return vec3(${f(LAKE.x)}+s*42.,-.33,${f(LAKE.z)}+10.*s*s-4.); }
    if(i<${f(ARC + RING)}){ float a=(i-${f(ARC)})*${(Math.PI * 2 / RING).toFixed(4)}; return vec3(${f(LAKE.x)}+cos(a)*8.,-.33,${f(LAKE.z + 8)}+sin(a)*5.); }
    return vec3(${f(LAKE.x)},-.33,${f(LAKE.z + 8)}); }
  // chiroq rangi: iliq oq asosiy, sekin almashadigan qahrabo va firuza to'lqinlari
  vec3 lamp(float i,float t){ float k=.5+.5*sin(i*.17-t*.21); float j=.5+.5*sin(i*.11+t*.13+2.);
    return mix(mix(vec3(1.,.70,.38),vec3(.30,.78,.95),smoothstep(.55,.9,k)),vec3(1.,.42,.30),smoothstep(.7,.96,j)*.7); }
  vec3 water(vec3 p,float h,float y,float i,float t){ float up=clamp(y/max(h,1.),0.,1.);
    return mix(vec3(.50,.60,.82), lamp(i,t)*1.25, exp(-up*2.1)); }`;

export function buildFountain(spot) {
  const g = new THREE.Group(), u = { uT: { value: 0 }, uH: { value: 900 } };
  const jets = (n, per) => { const J = new Float32Array(n * per * 2), R = (a) => (Math.sin(a * 91.7) * 43758.5) % 1; for (let i = 0; i < n * per; i++) { J[i * 2] = i % n; J[i * 2 + 1] = Math.abs(R(i + 1)); } return J; };
  const mk = (mir) => {
    const un = { uT: u.uT, uH: u.uH, uM: { value: mir } }, refl = mir < 0, k = refl ? '.26' : '1.';
    const wob = refl ? 'p.x+=sin(p.y*2.3+uT*2.6+jet.x*7.)*.22+sin(p.y*6.1-uT*3.4)*.08; p.z+=cos(p.y*3.1+uT*2.1)*.12;' : '';
    const mat = (vs, fs, o = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: un, vertexShader: vs, fragmentShader: fs, ...o });
    const add = (m) => { m.frustumCulled = false; m.renderOrder = 2; g.add(m); };
    // ---- suv ustunlari ----
    const b = new THREE.PlaneGeometry(1, 1, 2, 16).translate(0, .5, 0), q = new THREE.InstancedBufferGeometry(); q.index = b.index; q.attributes.position = b.attributes.position; q.attributes.uv = b.attributes.uv;
    q.setAttribute('jet', new THREE.InstancedBufferAttribute(jets(N, 1), 2)); q.instanceCount = N;
    add(new THREE.Mesh(q, mat(`${COMMON} varying vec2 vU; varying vec3 vC,vP; varying float vH,vI;
      void main(){ vU=uv; float i=jet.x; float h=ht(i,uT-uv.y*.45); vec3 p=base(i); vec3 r=normalize(vec3(modelViewMatrix[0][0],0.,modelViewMatrix[2][0]));
        float thick=i>${f(ARC + RING - .5)}?2.1:i<${f(ARC - .5)}?1.:.7;
        p+=r*position.x*(.22+pow(uv.y,1.6)*1.05)*thick; p.y+=position.y*h*uM;
        p+=r*(sin(uv.y*9.-uT*5.+i*2.3)*.09+sin(uT*.8+i)*.5*uv.y)*uv.y; ${wob}
        vP=(modelMatrix*vec4(p,1.)).xyz; vH=h; vI=i; vC=water(p,h,uv.y*h,i,uT); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      `uniform float uT; varying vec2 vU; varying vec3 vC,vP; varying float vH,vI;
      float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p), g=fract(p); g=g*g*(3.-2.*g); return mix(mix(hs(i),hs(i+vec2(1,0)),g.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),g.x),g.y); }
      void main(){ float x=(vU.x-.5)*2.; float y=vU.y*vH;
        // yuqoriga oqayotgan suv: uzun tolalar + parchalanish
        float n1=ns(vec2(x*3.+vI*13., y*1.3-uT*11.)), n2=ns(vec2(x*9.+vI*7., y*3.7-uT*19.));
        float n=n1*.6+n2*.4;
        float edge=1.-smoothstep(.25,1.,abs(x)+(n1-.5)*.7);
        float brk=smoothstep(.30+.0*vU.y, .62, n+.42-vU.y*vU.y*.62);
        float a=edge*brk*(.55+.9*n2)*smoothstep(1.,.82,vU.y)*(1.-.45*vU.y);
        float core=exp(-x*x*22.)*(1.-vU.y)*.7;
        gl_FragColor=vec4(vC*(a+core*brk)*.60*${k}*exp(-length(vP-cameraPosition)*.0007),1.); }`)));
    // ---- tomchilar va suv changi ----
    const points = (per, vs, fs) => { const n = N * per, pg = new THREE.BufferGeometry(), S = new Float32Array(n * 4); let s = 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n * 4; i++) S[i] = rnd();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); pg.setAttribute('jet', new THREE.BufferAttribute(jets(N, per), 2)); pg.setAttribute('sd', new THREE.BufferAttribute(S, 4)); add(new THREE.Points(pg, mat(vs, fs))); };
    points(DROPS, `${COMMON} attribute vec4 sd; uniform float uH; varying vec3 vC; varying float vA;
      void main(){ float i=jet.x; float h0=ht(i,uT); float T=2.*sqrt(2.*max(h0,.5)/9.8);
        float l=fract(uT/T*(.9+.2*sd.w)+jet.y); float h=ht(i,uT-l*T)*(.86+.2*sd.z);
        float t2=l*2.; vec3 p=base(i); float y=max(0.,1.-sq(t2-1.));
        float a=sd.x*6.2831; float spread=(.12+sd.y*sd.y*.11*h)*(i>${f(ARC + RING - .5)}?1.6:1.);
        p.xz+=vec2(cos(a),sin(a))*spread*pow(l,1.4)*1.3; p.x+=sin(uT*.8+i)*.5*y; p.y+=y*h*uM; ${wob}
        vC=water(p,h,y*h,i,uT); vA=smoothstep(.02,.16,l)*smoothstep(1.,.86,l)*(.45+.55*sd.z);
        vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float s=(.07+.13*sd.y*sd.y)*uH*projectionMatrix[1][1]*.5/-v.z; vA*=clamp(s/1.6,.25,1.); gl_PointSize=clamp(s,1.3,22.); }`,
      `varying vec3 vC; varying float vA; void main(){ vec2 c=(gl_PointCoord-.5)*2.; c.x*=1.7; float r=length(c); gl_FragColor=vec4(vC*vA*smoothstep(1.,.2,r)*.50*${k},1.); }`);
    if (!refl) points(MIST, `${COMMON} attribute vec4 sd; uniform float uH; varying vec3 vC; varying float vA;
      void main(){ float i=jet.x; float h=ht(i,uT-1.); float l=fract(uT*(.10+.08*sd.w)+jet.y); vec3 p=base(i);
        float a=sd.x*6.2831+uT*.1; float rr=(.3+l*2.6)*(.5+sd.y); p.xz+=vec2(cos(a),sin(a))*rr; p.x+=l*1.6; p.y+=.3+sd.z*sd.z*(.8+h*.16)*(.4+l);
        vC=mix(vec3(.45,.52,.70),lamp(i,uT),.55); vA=smoothstep(0.,.25,l)*smoothstep(1.,.45,l);
        vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float s=(1.2+2.2*sd.y)*uH*projectionMatrix[1][1]*.5/-v.z; gl_PointSize=clamp(s,2.,uH*.16); vA*=smoothstep(4.,14.,-v.z); }`,
      `varying vec3 vC; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*vA*exp(-r*r*3.2)*smoothstep(1.,.7,r)*.045,1.); }`);
    // ---- pastdagi ko'pik halqalari va chiroq dog'i ----
    if (!refl) {
      const pl = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fq = new THREE.InstancedBufferGeometry(); fq.index = pl.index; fq.attributes.position = pl.attributes.position; fq.attributes.uv = pl.attributes.uv;
      fq.setAttribute('jet', new THREE.InstancedBufferAttribute(jets(N, 1), 2)); fq.instanceCount = N;
      add(new THREE.Mesh(fq, mat(`${COMMON} varying vec2 vU; varying vec3 vC; varying float vS;
        void main(){ vU=uv; float i=jet.x; float h=ht(i,uT-.8); vS=2.4+h*.24; vec3 p=base(i)+position*vS; p.y+=.012; vC=lamp(i,uT); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
        `uniform float uT; varying vec2 vU; varying vec3 vC; varying float vS;
        float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float ns(vec2 p){ vec2 i=floor(p), g=fract(p); g=g*g*(3.-2.*g); return mix(mix(hs(i),hs(i+vec2(1,0)),g.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),g.x),g.y); }
        void main(){ vec2 c=(vU-.5)*2.; float r=length(c); vec2 q=c*vS*.5;
          float foam=smoothstep(.52,.85,ns(q*4.+vec2(uT*1.7,-uT))*.6+ns(q*9.-uT*2.3)*.4)*smoothstep(.75,.15,r);
          float rip=max(0.,sin(r*vS*7.-uT*7.))*smoothstep(1.,.35,r)*smoothstep(.15,.4,r);
          gl_FragColor=vec4(mix(vC,vec3(.75,.8,.95),.5)*(foam*.42+rip*.035)+vC*exp(-r*r*5.)*.16,1.)*step(r,1.); }`)));
    }
  };
  mk(1); g.traverse((o) => o.layers.enable(1));   // suvdagi aks haqiqiy oyna kamerasidan
  if (spot) { const s = Math.min(.8, spot.half / 46, spot.r / 17); g.position.set(spot.x, .07 + .33 * s, spot.z); g.rotation.y = -spot.a; g.scale.setScalar(s); }
  return { group: g, u };
}
