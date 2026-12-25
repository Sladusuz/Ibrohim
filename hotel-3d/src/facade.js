import * as THREE from 'three';
import { SKY_GLSL } from './sky.js';
import { TOWER } from './config.js';
// Bitta shader - butun shahar. Oynalar ichida parallaksli "xonalar" (interior mapping).
// style: 0 turar-joy, 1 ko'k LED minora, 2 oq panjarali osmono'par, 3 mehmonxona, 4 podium g'ishti, 5 savdo markazi vitrinasi
export const facadeUniforms = { uHover: { value: -1 }, uSel: { value: -1 }, uT: { value: 0 }, uN: { value: null } };
export function facadeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: facadeUniforms,
    vertexShader: /* glsl */`
      attribute vec4 aA; attribute vec4 aC; attribute vec3 aW; attribute vec3 aG;
      flat varying vec4 vA,vC; flat varying vec3 vWc,vG; varying vec3 vP,vN; varying vec2 vU;
      void main(){ vA=aA; vC=aC; vWc=aW; vG=aG; vU=uv; vN=normal; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */`
      uniform float uHover,uSel,uT; uniform sampler2D uN; flat varying vec4 vA,vC; flat varying vec3 vWc,vG; varying vec3 vP,vN; varying vec2 vU; ${SKY_GLSL}
      float band(float x,float a,float b,float w){ return clamp((x-a)/w+.5,0.,1.)*clamp((b-x)/w+.5,0.,1.); }
      vec3 room(vec2 f, vec2 cs, vec3 d, float h, float h2){
        float D=3.2+h*3.; vec3 p=vec3(f*cs,0.); d.z=max(d.z,.05);
        vec3 inv=1./(abs(d)+1e-4)*sign(d+1e-6);
        float tx=((d.x>0.?cs.x:0.)-p.x)*inv.x, ty=((d.y>0.?cs.y:0.)-p.y)*inv.y, tz=D/d.z;
        float t=min(tx,min(ty,tz)); vec3 q=p+d*t;
        vec3 wall=mix(vec3(.75,.52,.30),vec3(.60,.55,.50),step(.6,h2));
        vec3 c=wall*(.45+.75*q.y/cs.y)*(1.-.45*q.z/D);
        if(t==ty) c=d.y>0.? vec3(1.15,.95,.7)*(1.1-.5*q.z/D) : vec3(.20,.12,.07);
        if(t==tz){ vec2 b=q.xy/cs; c*=1.-.65*band(b.x,.15+h*.3,.55+h*.3,.02)*step(b.y,.30); c+=vec3(1.,.55,.25)*exp(-40.*dot(b-vec2(.75-h*.4,.42),b-vec2(.75-h*.4,.42)))*1.3; }
        return c;
      }
      void main(){
        float st=vA.x, seed=vA.y, litP=vA.z, Hh=vA.w; vec2 cs=vC.xy, win=vC.zw;
        vec3 V=normalize(vP-cameraPosition), n=normalize(vN); vec3 c;
        vec3 up=vG*exp(-vU.y/max(7.,Hh*.22));
        if(abs(n.y)>.5){
          float g=texture2D(uN,vP.xz*.02).r; c=(st==3.?vec3(.09,.11,.17):vWc*.35+.02)*(.45+.6*g)*skyBase(vec3(0.,1.,0.))*7.;
          vec2 q=abs(fract(vP.xz/vec2(6.,4.))-.5); c*=.75+.25*step(.02,min(q.x,q.y));
          gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.); return; }
        vec2 u=vU/cs, id=floor(u), f=u-id, w=fwidth(u); float lod=smoothstep(.35,.9,max(w.x,w.y));
        float h=hash1(id+seed), h2=hash1(id*1.7+seed+9.), h3=hash1(id+seed*2.+31.);
        vec2 m=(1.-win)*.5; float isW=band(f.x,m.x,1.-m.x,max(w.x,.004))*band(f.y,m.y,1.-m.y*.6,max(w.y,.004)); isW=mix(isW,win.x*win.y,lod);
        vec3 T=normalize(cross(vec3(0.,1.,0.),n)); vec3 d=vec3(dot(V,T),V.y,dot(V,-n));
        float fr=.05+.95*pow(1.-clamp(d.z,0.,1.),5.); vec3 r=reflect(V,n);
        vec3 refl=r.y>0.?skyBase(r):mix(skyBase(vec3(r.x,0.,r.z)),vec3(.03,.045,.04)+vG*.05,min(1.,-r.y*4.));
        float lit=step(h,litP);
        vec3 inC=room(f,cs,d,h2,h3)*(.40+.95*h3)*mix(vec3(1.25,.80,.46),vec3(.75,.88,1.1),step(.90,h2));
        float cur=h3<.45?band(f.x,0.,.15+h2*.35,.02):0.; inC=mix(inC,vec3(.95,.70,.45)*.6,cur*.85);
        inC=mix(inC,vec3(.66,.42,.21),lod); lit=mix(lit,litP,lod);
        vec3 glass=vec3(.010,.018,.045)+refl*(fr+.16);
        vec3 wn=mix(glass,inC*1.05+refl*fr*.5,lit);
        vec3 amb=skyBase(vec3(0.,1.,0.))*1.7+skyBase(vec3(n.x,.08,n.z))*.55;
        vec3 wall=vWc*(amb+up*1.9); wall*=.86+.28*texture2D(uN,vU*.05+seed).g;
        c=mix(wall,wn,isW);
        if(st==0.){ float k=band(fract(vU.y/cs.y),.0,.07,max(w.y,.01)); c+=vG*k*.35*(1.-lod)*step(.25,Hh/60.*0.+.5); float tp=band(vU.y,Hh-.7,Hh-.25,max(fwidth(vU.y),.05)); c+=vG*tp*1.7; }
        else if(st==1.){ float x=vU.x/1.6, fx=fwidth(x); float l=mix(band(fract(x),.40,.60,max(fx,.02)),.2,smoothstep(.4,1.,fx)); float pulse=.75+.25*sin(vU.y*.06-uT*1.3+floor(x)*.12);
          c=vec3(.006,.018,.09)+refl*(fr*.5+.03)+vec3(.004,.085,1.25)*l*2.*pulse+vec3(.0,.02,.30)*.3; }
        else if(st==2.){ vec2 e=vec2(band(f.x,.0,.09,max(w.x,.01))+band(f.x,.91,1.,max(w.x,.01)), band(f.y,.0,.12,max(w.y,.01))); float g=clamp(mix(max(e.x,e.y),.28,lod),0.,1.);
          float fl=id.y; float orn=step(23.5,fl)*step(fl,25.5)+step(24.5+seed*0.,fl)*0.; c=mix(c,vec3(.62,.72,1.)*(.55+.35*sin(vU.y*.02+1.)),g*.85);
          c=mix(c,vec3(1.5,.17,.02)*(.7+.5*step(.12,f.x)),orn); }
        else if(st==3.){ // mehmonxona: to'q ko'k shisha, qavatlar bo'ylab impostlar
          float x=vU.x, fl=floor(vU.y/${TOWER.floorH.toFixed(2)})+1.; float mul=band(f.x,.0,.045,max(w.x,.008)); mul=mix(mul,.045,lod);
          c=mix(glass*vec3(.55,.85,1.25)+vec3(.003,.014,.045),inC*1.1+refl*fr,lit*isW); c=mix(c,vec3(.03,.07,.16)+refl*.1,mul);
          float t3=vU.y/Hh; vec3 lc=t3>.66?vec3(.03,.30,1.):t3>.33?vec3(.42,.52,.85):vec3(.02,.62,.55); c+=lc*.075*exp(-fract(vU.y/${TOWER.floorH.toFixed(2)})*2.2);
          if(vA.y>50.){ c=glass*vec3(.6,1.,1.7)+vec3(.006,.022,.075); vec2 q=vU/vec2(1.5,1.2), qw=fwidth(q); float l=max(band(fract(q.x),0.,.07,max(qw.x,.02)),band(fract(q.y),0.,.07,max(qw.y,.02))); c=mix(c,vec3(.05,.13,.36),mix(l,.13,smoothstep(.4,1.,max(qw.x,qw.y)))); c=mix(c,inC,lit*isW*.8); }
          float hv=step(abs(fl-uHover),.1), sl=step(abs(fl-uSel),.1)*.62; c=mix(c,vec3(1.35,.64,.15)*(.85+.25*mul*8.),max(hv*.82,sl*(.7+.3*sin(uT*2.5)))); }
        else if(st==4.){ vec2 q=vU/vec2(.9,.45); q.x+=.5*mod(floor(q.y),2.); vec2 qw=fwidth(q); vec2 g=fract(q); float l=smoothstep(.35,.9,max(qw.x,qw.y));
          float hole=mix(band(g.x,.16,.84,max(qw.x,.03))*band(g.y,.2,.8,max(qw.y,.03)),.41,l);
          vec3 br=vWc*(.72+.35*hash1(floor(q)))*(amb+vG*(.55+.75*exp(-(Hh-vU.y)*.32)+.55*exp(-vU.y*.35))); c=mix(br,vG*.62*(.55+.45*texture2D(uN,vU*.012).r),hole*.75); }
        else if(st==5.){ c=mix(vec3(.05,.03,.12),mix(vec3(.42,.20,1.35),vec3(1.1,.75,1.5),step(.72,h))*(.35+.85*f.y),isW); c+=vec3(1.3,.75,.35)*band(vU.y,Hh-.9,Hh-.2,max(fwidth(vU.y),.05)); }
        gl_FragColor=vec4(fogMix(c,vP,cameraPosition),1.);
      }`,
  });
}
// ----- geometriya yig'uvchi -----
export class Facades {
  constructor() { this.p = []; this.n = []; this.u = []; this.A = []; this.C = []; this.W = []; this.G = []; this.i = []; }
  _v(x, y, z, nx, ny, nz, u, v, o) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.A.push(o.style, o.seed, o.lit, o.h); this.C.push(...o.cell, ...o.win); this.W.push(...o.wall); this.G.push(...o.glow); return this.p.length / 3 - 1; }
  // pts: soat miliga teskari kontur [[x,z],...]; smooth=true -> silliq normal
  prism(pts, y0, y1, o, { roof = true, yb = null, open = false, smooth = false } = {}) {
    o = { style: 0, seed: 0, lit: .3, cell: [3, 3.2], win: [.6, .6], wall: [.3, .2, .15], glow: [1, .6, .3], ...o, h: o.h ?? y1 - y0 };
    const N = pts.length, M = open ? N - 1 : N; let U = 0; const nr = [];
    for (let k = 0; k < N; k++) { const a = pts[k], b = pts[(k + 1) % N]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; nr.push([-(b[1] - a[1]) / l, (b[0] - a[0]) / l, l]); }
    const sn = (k) => { const a = nr[(k - 1 + N) % N], b = nr[k % N]; const x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
    for (let k = 0; k < M; k++) {
      const a = pts[k], b = pts[(k + 1) % N], q = nr[k], U1 = U + q[2]; const na = smooth ? sn(k) : q, nb = smooth ? sn(k + 1) : q;
      const ya = yb ? yb(k) : y0, yc = yb ? yb((k + 1) % N) : y0;
      const s = this._v(a[0], ya, a[1], na[0], 0, na[1], U, ya - y0, o); this._v(b[0], yc, b[1], nb[0], 0, nb[1], U1, yc - y0, o);
      this._v(b[0], y1, b[1], nb[0], 0, nb[1], U1, y1 - y0, o); this._v(a[0], y1, a[1], na[0], 0, na[1], U, y1 - y0, o);
      this.i.push(s, s + 1, s + 2, s, s + 2, s + 3); U = U1;
    }
    if (roof) { const sh = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []); const s = this.p.length / 3; for (const p of pts) this._v(p[0], y1, p[1], 0, 1, 0, 0, 0, o);
      for (const t of sh) { const [a, b, c] = t; const cr = (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]); cr > 0 ? this.i.push(s + a, s + c, s + b) : this.i.push(s + a, s + b, s + c); } }
    return this;
  }
  box(cx, cz, w, d, y0, y1, rot, o, opt) { const c = Math.cos(rot), s = Math.sin(rot); const P = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([x, z]) => [cx + x * c + z * s, cz - x * s + z * c]); return this.prism(P, y0, y1, o, opt); }
  mesh(mat) { const g = new THREE.BufferGeometry(); const f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('aA', this.A, 4); f('aC', this.C, 4); f('aW', this.W, 3); f('aG', this.G, 3); g.setIndex(this.i); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m; }
}
export function roundRect(w, d, r, seg = 10, bulge = 0) {
  const P = [], q = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]];
  for (const [x, z, k] of q) for (let i = 0; i <= seg; i++) { const a = (k + i / seg) * Math.PI / 2; P.push([x + r * Math.cos(a), z + r * Math.sin(a)]); }
  return P.reverse();
}
