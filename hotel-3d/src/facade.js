import * as THREE from 'three';
import { SKY_GLSL } from './sky.js';
import { TOWER } from './config.js';
// Bitta shader - butun shahar. Oynalar ichida parallaksli "xonalar" (interior mapping).
// style: 0 turar-joy, 1 ko'k LED minora, 2 oq panjarali osmono'par, 3 mehmonxona, 4 podium toshi, 5 savdo markazi vitrinasi,
//        6 podium vitrinasi, 7 lentasimon derazali idora, 8 tik qovurg'ali idora, 9 shisha minora (ko'zgusimon parda devor)
export const facadeUniforms = { uHover: { value: -1 }, uSel: { value: -1 }, uT: { value: 0 }, uN: { value: null }, uStone: { value: null }, uRefl: { value: null } };

/** Oynalardagi aks: silliq (mip'li) shom osmoni + atrofdagi shahar silueti va chiroqlari. u = azimut, v = r.y*1.1+.18 */
export function reflectionTexture() {
  const W = 2048, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const yOf = (ry) => H - (ry * 1.1 + .18) * H;           // ry -> kanvas y
  const srgb = (v) => Math.round(255 * Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  // osmon (sky.js dagi skyBase bilan bir xil), bulutlar bilan
  for (let px = 0; px < W; px += 4) {
    const az = (px / W - .5) * Math.PI * 2, dx = Math.sin(az), dz = Math.cos(az), a = Math.max(0, .5 + .5 * (dx * -.832 + dz * .555));
    const g = x.createLinearGradient(0, 0, 0, H);
    for (let i = 0; i <= 24; i++) {
      const v = i / 24, ry = (1 - v - .18) / 1.1, y = Math.max(ry, 0);
      let col = mix([.140, .190, .450], [.062, .105, .335], sm(0, .3, y)); col = mix(col, [.018, .034, .140], sm(.25, .95, y));
      col = col.map((k, j) => k + [.62, .26, .16][j] * Math.exp(-y * 8) * a ** 3 * .62 + [.20, .10, .14][j] * Math.exp(-y * 5) * a ** 1.5 * .35 + [.12, .09, .10][j] * Math.exp(-y * 20));
      if (ry < 0) col = mix(col, [.035, .038, .045], sm(0, .09, -ry));
      g.addColorStop(v, `rgb(${col.map(srgb)})`);
    }
    x.fillStyle = g; x.fillRect(px, 0, 4, H);
  }
  for (let i = 0; i < 90; i++) { const cx = R() * W, cy = yOf(.12 + R() * .45), rx = 30 + R() * 140, gr = x.createRadialGradient(0, 0, 0, 0, 0, 1), col = R() < .5 ? '190,130,150' : '110,120,190'; gr.addColorStop(0, `rgba(${col},${.07 + R() * .1})`); gr.addColorStop(1, `rgba(${col},0)`); x.save(); x.translate(cx, cy); x.scale(rx, 6 + R() * 14); x.fillStyle = gr; x.fillRect(-1, -1, 2, 2); x.restore(); }
  // shahar silueti: ikki qatlam
  for (const [layer, col, hmax] of [[0, '50,52,84', .16], [1, '24,26,44', .12]]) {
    for (let px = -20; px < W; ) {
      const w = 14 + R() * 46, h = .015 + R() ** 2 * hmax, top = yOf(h), bot = yOf(-.05);
      x.fillStyle = `rgb(${col})`; x.fillRect(px, top, w, bot - top);
      for (let wy = top + 4; wy < yOf(-.01); wy += 6) for (let wx = px + 3; wx < px + w - 4; wx += 6) if (R() < (layer ? .22 : .14)) { x.fillStyle = R() < .8 ? `rgba(255,${170 + R() * 50 | 0},${90 + R() * 50 | 0},${.55 + R() * .4})` : 'rgba(170,205,255,.7)'; x.fillRect(wx, wy, 3, 3); }
      px += w + (layer ? R() * 18 : R() * 4);
    }
  }
  // ko'cha chiroqlari va daraxtlar qorasi
  for (let i = 0; i < 500; i++) { x.fillStyle = R() < .6 ? '#0a100d' : '#121a14'; x.beginPath(); x.arc(R() * W, yOf(-.035 - R() * .02), 5 + R() * 12, 0, 6.3); x.fill(); }
  for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(255,${185 + R() * 45 | 0},${110 + R() * 60 | 0},${.6 + R() * .4})`; x.fillRect(R() * W, yOf(-.02 - R() * .1), 3, 3); }
  // bitta umumiy yumshatish (har chizishda filtr qo'llash sekin)
  const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const y = c2.getContext('2d'); y.filter = 'blur(1.4px)'; y.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c2); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
export const ROOM_GLSL = /* glsl */`
      float band(float x,float a,float b,float w){ return clamp((x-a)/w+.5,0.,1.)*clamp((b-x)/w+.5,0.,1.); }
      // silliq aks: tekstura koordinatasi choksiz (azimut chegarasida mip sakramaydi)
      vec3 envRefl(sampler2D tx, vec3 r){ float u=atan(r.x,r.z)/6.2831853+.5; float v=r.y*1.1+.18;
        vec2 gx=vec2(dFdx(u),dFdx(v)), gy=vec2(dFdy(u),dFdy(v)); if(abs(gx.x)>.5) gx.x=0.; if(abs(gy.x)>.5) gy.x=0.;
        return textureGrad(tx,vec2(u,clamp(v,0.,1.)),gx,gy).rgb; }
      // odam silueti (m: oyoq tagidan, metr): bosh, yelka, bel, oyoqlar
      float person(vec2 m){ float x=abs(m.x); float e=.012;
        float head=smoothstep(e,-e,length(vec2(m.x*1.12,m.y-1.63))-.115); float neck=step(x,.045)*step(1.44,m.y)*step(m.y,1.56);
        float tw=mix(.14,.23,smoothstep(.9,1.38,m.y))*(1.-smoothstep(1.38,1.49,m.y)*.55); float torso=smoothstep(e,-e,x-tw)*step(.86,m.y)*step(m.y,1.49);
        float arm=smoothstep(e,-e,abs(x-(.29-(m.y-.8)*.09))-.04)*step(.78,m.y)*step(m.y,1.38);
        float leg=smoothstep(e,-e,abs(x-(.085+(.86-m.y)*.02))-.062)*step(0.,m.y)*step(m.y,.88);
        return clamp(head+neck+torso+arm+leg,0.,1.); }
      vec3 room(vec2 f, vec2 cs, vec3 d, float h, float h2){
        float D=3.2+h*3.; vec3 p=vec3(f*cs,0.); d.z=max(d.z,.05);
        vec3 inv=1./(abs(d)+1e-4)*sign(d+1e-6);
        float tx=((d.x>0.?cs.x:0.)-p.x)*inv.x, ty=((d.y>0.?cs.y:0.)-p.y)*inv.y, tz=D/d.z;
        float t=min(tx,min(ty,tz)); vec3 q=p+d*t; vec2 b=q.xy/cs;
        float kind=fract(h2*7.31);
        vec3 wall=kind<.3?vec3(.72,.50,.30):kind<.55?vec3(.62,.57,.50):kind<.7?vec3(.34,.40,.38):kind<.82?vec3(.55,.30,.22):vec3(.66,.62,.56);
        vec3 c=wall*(.42+.7*q.y/cs.y)*(1.-.45*q.z/D);
        if(t==ty){ vec2 lp=vec2(q.x/cs.x-.5,q.z/D-.5); c=d.y>0.? vec3(.95,.80,.6)*(1.05-.55*q.z/D)+vec3(1.6,1.2,.7)*smoothstep(.16,.05,length(lp*vec2(1.6,2.4))) : vec3(.17,.10,.06)*(1.+.6*step(.5,kind))*(.8+.2*step(.5,fract(q.x*3.))); }
        if(t==tx) c*=.82;
        if(t==tz){
          // mebel: shkaf, divan yoki karavot, rasm, stol chirog'i, eshik
          float sh=band(b.x,.08+h*.3,.34+h*.34,.02)*step(b.y,.42+.35*step(.6,h)); c=mix(c,wall*.28+vec3(.04,.02,.01),sh);
          float sofa=band(b.x,.50-h*.2,.96-h*.1,.02)*step(b.y,.20); c=mix(c,vec3(.20,.10,.08)+wall*.1,sofa);
          float pic=band(b.x,.60-h*.25,.80-h*.25,.01)*band(b.y,.52,.72,.01)*step(.35,kind); c=mix(c,vec3(.12,.16,.22)+.2*sin(vec3(b.x*40.,b.y*33.,b.x*21.)),pic*.85);
          vec2 lq=b-vec2(.78-h*.55,.34); c+=vec3(1.,.55,.25)*exp(-38.*dot(lq,lq))*1.2;
          float door=band(b.x,.02,.17,.01)*step(b.y,.68)*step(.62,h); c=mix(c,vec3(.24,.14,.08),door);
        }
        // ba'zi xonalarda odam silueti (oyna yonida)
        if(fract(h*13.7+h2*3.1)<.07){ vec2 m=(f-vec2(.3+.4*h,0.))*cs; c=mix(c,vec3(.035,.025,.022),person(m)); }
        return c;
      }
      // deraza pardasi: to'liq tyul, yon pardalar yoki jalyuzi
      vec3 curtains(vec3 c, vec2 f, float h3, float h2, float w){
        float k=fract(h3*5.13);
        if(k<.30){ float side=max(band(f.x,0.,.14+h2*.2,.02),band(f.x,.86-h2*.16,1.,.02)); float fold=.75+.25*sin(f.x*90.)*(1.-smoothstep(.01,.05,w)); c=mix(c,(h2<.5?vec3(.62,.44,.28):vec3(.45,.20,.16))*fold,side*.9); }
        else if(k<.46){ float fold=.82+.18*sin(f.x*55.+h2*9.)*(1.-smoothstep(.01,.06,w)); c=mix(c,vec3(.80,.62,.40)*fold*(.55+.45*f.y),.88); }
        else if(k<.60){ float lim=.45+.4*h2; float sl=step(lim,f.y)*(.72+.28*step(.4,fract(f.y*24.))*(1.-smoothstep(.01,.04,w))); c=mix(c,vec3(.70,.60,.45)*sl,step(lim,f.y)*.9); }
        return c;
      }`;
export const SHOP_GLSL = /* glsl */`
      // podium vitrinasi: chuqur parallaks interyer (shift chiroqlari, yog'och devor, mebel soyalari, marmar pol)
      vec3 shop(vec2 p0, float ch, vec3 d, float lod){
        float D=6.5; d.z=max(d.z,.06); float ty=d.y>0.?(ch-p0.y)/d.y:-p0.y/min(d.y,-1e-4); float tz=D/d.z; float t=min(ty,tz); vec3 q=vec3(p0,0.)+d*t;
        float sect=floor(q.x/6.8), hs=hash1(vec2(sect,4.)); vec3 c;
        if(t==tz){
          float slat=mix(.75+.25*step(.45,fract(q.x*3.)),.88,lod);
          vec3 wall=mix(vec3(.30,.16,.08)*slat, vec3(.55,.45,.33), step(.62,hs));
          float fu=(fract(q.x/1.7)-.5)*1.7; float cone=exp(-fu*fu/(.04+max(ch-q.y,0.)*.12));
          c=wall*(.55+1.5*cone*exp(-(ch-q.y)*.45));
          float shelf=step(.55,hs)*step(hs,.8)*step(1.2,q.y)*step(q.y,3.4); c=mix(c,vec3(1.2,.8,.45),shelf*(1.-smoothstep(.04,.07,abs(fract(q.y*1.4)-.5)))*.55);
          float fx=fract(q.x/3.4+hs)-.5; float tbl=(1.-smoothstep(.22,.26,abs(fx)))*(1.-smoothstep(.85,1.05,q.y)); float chair=(1.-smoothstep(.04,.06,abs(abs(fx)-.33)))*(1.-smoothstep(1.2,1.3,q.y));
          c=mix(c,vec3(.035,.022,.016),max(tbl*step(.35,q.y),chair)*(1.-lod*.6));
          c+=vec3(1.4,.9,.5)*exp(-dot(vec2(fx*3.4,q.y-1.35),vec2(fx*3.4,q.y-1.35))*9.)*step(hs,.55);
        } else if(d.y>0.){ vec2 g=fract(q.xz/1.5)-.5; c=vec3(.20,.14,.09)+vec3(2.2,1.6,1.0)*(1.-smoothstep(.05,.11,length(g)))*(1.-lod)+vec3(.1,.07,.04)*lod; }
        else { c=mix(vec3(.16,.11,.07),vec3(.34,.25,.16),exp(-(fract(q.x/1.7)-.5)*(fract(q.x/1.7)-.5)*12.)); c*=1.-.4*q.z/D; }
        return c;
      }
`;
export function facadeMaterial() {
  facadeUniforms.uRefl.value ||= reflectionTexture();
  return new THREE.ShaderMaterial({
    uniforms: facadeUniforms,
    vertexShader: /* glsl */`
      attribute vec4 aA; attribute vec4 aC; attribute vec3 aW; attribute vec3 aG;
      flat varying vec4 vA,vC; flat varying vec3 vWc,vG; varying vec3 vP,vN; centroid varying vec2 vU;
      void main(){ vA=aA; vC=aC; vWc=aW; vG=aG; vU=uv; vN=normal; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */`
      uniform float uHover,uSel,uT; uniform sampler2D uN,uStone,uRefl; flat varying vec4 vA,vC; flat varying vec3 vWc,vG; varying vec3 vP,vN; centroid varying vec2 vU; ${SKY_GLSL}
      ${ROOM_GLSL}
      ${SHOP_GLSL}
      void main(){
        float st=vA.x, seed=vA.y, litP=vA.z, Hh=vA.w; vec2 cs=vC.xy, win=vC.zw;
        vec3 V=normalize(vP-cameraPosition), n=normalize(vN); vec3 c;
        vec3 up=vG*exp(-vU.y/max(7.,Hh*.22));
        if(st==14.){ // tomdagi yoysimon shisha fonar: osmon aksi, ichkaridan iliq nur, po'lat rom
          vec2 gq=vU/vec2(1.6,1.1), gw=fwidth(gq); float fr_=mix(max(band(fract(gq.x),0.,.07,max(gw.x,.01)),band(fract(gq.y),0.,.09,max(gw.y,.01))),.14,smoothstep(.3,.9,max(gw.x,gw.y)));
          float warm=.35+.65*hash1(vec2(floor(vU.x/4.8),seed));
          c=envRefl(uRefl,reflect(V,n))*.85+vec3(.50,.32,.15)*warm*(1.-.55*max(n.y,0.));
          c=mix(c,vec3(.20,.22,.26),fr_);
          gl_FragColor=vec4(clamp(fogMix(c,vP,cameraPosition),0.,60.),1.); return; }
        if(st==12.){ // nishabli metall tom (tunuka): chokli qovurg'alar, shom yorug'ligi
          float x=vU.x/.62, fx=fwidth(x); float seam=mix(band(fract(x),0.,.14,max(fx,.01)),.14,smoothstep(.25,.8,fx));
          float sun=max(dot(n,normalize(vec3(-.83,.35,.55))),0.);
          c=vWc*(.45+.55*n.y+sun*.9+skyBase(vec3(0.,1.,0.))*4.)*(.82+.3*texture2D(uN,vP.xz*.07).g)*(1.-.3*seam);
          c*=1.-.35*band(vU.y,-.1,.22,max(fwidth(vU.y),.02));
          gl_FragColor=vec4(clamp(fogMix(c,vP,cameraPosition),0.,60.),1.); return; }
        if(abs(n.y)>.5){ // tekis tom: har bir binoning o'z qoplamasi (membrana, bitum, shag'al)
          vec2 rp=vP.xz; float gn=texture2D(uN,rp*.09).g, gf=hash1(floor(rp*7.)), fw=fwidth(rp.x*7.);
          float kind=hash1(vec2(seed,5.3));
          vec3 base=kind<.42?vec3(.150,.148,.150):kind<.68?vec3(.060,.058,.064):kind<.88?vec3(.135,.112,.090):vec3(.120,.062,.046);
          if(st==13.) base=vec3(.175,.172,.170);
          if(st==3.) base=vec3(.075,.072,.078);
          vec3 rc=base*(.72+.56*texture2D(uN,rp*.021).r)*(.85+.3*gn)*mix(.82+.36*gf,1.,smoothstep(.3,1.,fw));
          vec2 sw=st==13.?vec2(2.4,12.):vec2(5.,7.); vec2 q=abs(fract(rp/sw)-.5); vec2 qw=fwidth(rp/sw);
          float seam=max(band(q.x,.5-.04/sw.x,.6,max(qw.x,.002)),band(q.y,.5-.05/sw.y,.6,max(qw.y,.002))); rc*=1.-.28*seam*(1.-smoothstep(.05,.25,max(qw.x,qw.y)));
          float stain=smoothstep(.55,.8,texture2D(uN,rp*.047+seed).g); rc*=1.-.22*stain;
          c=rc*(1.+skyBase(vec3(0.,1.,0.))*5.);
          gl_FragColor=vec4(clamp(fogMix(c,vP,cameraPosition),0.,60.),1.); return; }
        vec2 u=vU/cs, id=floor(u), f=u-id, w=fwidth(u); float lod=smoothstep(.35,.9,max(w.x,w.y));
        float h=hash1(id+seed), h2=hash1(id*1.7+seed+9.), h3=hash1(id+seed*2.+31.);
        vec2 m=(1.-win)*.5; float isW=band(f.x,m.x,1.-m.x,max(w.x,.004))*band(f.y,m.y,1.-m.y*.6,max(w.y,.004)); isW=mix(isW,win.x*win.y,lod);
        vec3 T=normalize(cross(vec3(0.,1.,0.),n)); vec3 d=vec3(dot(V,T),V.y,dot(V,-n));
        float fr=.05+.95*pow(1.-clamp(d.z,0.,1.),5.); vec3 pn=normalize(n+(vec3(hash1(id+seed*3.1),hash1(id+seed*5.7),hash1(id+seed*7.3))-.5)*(st==3.?.035:.02)*(1.-lod)); vec3 r=reflect(V,pn);
        vec3 refl=envRefl(uRefl,r)*1.15+vG*.02*smoothstep(0.,-.2,r.y);
        float lit=step(h,litP);
        // derazaga nisbatan koordinata (parda, ko'rpa oyna chetidan boshlanadi)
        vec2 wf=clamp((f-vec2(m.x,m.y))/vec2(1.-2.*m.x,1.-m.y*1.6),0.,1.);
        float tone=fract(h2*3.77+h3*1.9);
        vec3 lampC=tone<.62?vec3(1.22,.80,.46):tone<.84?vec3(1.05,.95,.82):tone<.93?vec3(.72,.86,1.12):vec3(.45,.55,1.0);
        vec3 inC=room(f,cs,d,h2,h3)*(.30+.95*h3*h3+.2*h)*lampC;
        inC=curtains(inC,wf,h3,h2,max(w.x,w.y));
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
          float fl=id.y; float orn=step(23.5,fl)*step(fl,25.5)+step(24.5+seed*0.,fl)*0.; c=mix(c,vec3(.24,.29,.42)*(.75+.3*sin(vU.y*.02+1.))+refl*.12,g*.8);
          c=mix(c,vec3(.55,.28,.10)*(.25+.55*band(f.x,.1,.9,max(w.x,.01))*band(f.y,.15,.85,max(w.y,.01))),orn*.85); }
        else if(st==3.){ // mehmonxona: to'q ko'k shisha, qavatlar bo'ylab impostlar
          float x=vU.x, fl=floor(vU.y/${TOWER.floorH.toFixed(2)})+1.; float mul=band(f.x,.0,.045,max(w.x,.008)); mul=mix(mul,.045,lod);
          c=mix(glass*vec3(.55,.85,1.25)+vec3(.003,.014,.045),inC*1.1+refl*fr,lit*isW); c=mix(c,vec3(.03,.07,.16)+refl*.1,mul);
          float t3=vU.y/Hh; vec3 lc=t3>.66?vec3(.03,.30,1.):t3>.33?vec3(.42,.52,.85):vec3(.02,.62,.55); c+=lc*.032*exp(-fract(vU.y/${TOWER.floorH.toFixed(2)})*2.6);
          if(vA.y>50.){ c=glass*vec3(.6,1.,1.7)+vec3(.006,.022,.075); vec2 q=vU/vec2(1.5,1.2), qw=fwidth(q); float l=max(band(fract(q.x),0.,.07,max(qw.x,.02)),band(fract(q.y),0.,.07,max(qw.y,.02))); c=mix(c,vec3(.05,.13,.36),mix(l,.13,smoothstep(.4,1.,max(qw.x,qw.y)))); c=mix(c,inC,lit*isW*.8); }
          float hv=step(abs(fl-uHover),.1), sl=step(abs(fl-uSel),.1)*.62; c=mix(c,vec3(1.35,.64,.15)*(.85+.25*mul*8.),max(hv*.82,sl*(.7+.3*sin(uT*2.5)))); }
        else if(st==4.){ // podium: tosh panellar (chokli), pastdan chiroq "yelpig'ichlari"
          vec3 tx=texture2D(uStone,vU/vec2(3.2,3.2)).rgb; vec3 tx2=texture2D(uStone,vU/vec2(19.,11.)+.37).rgb;
          float cellx=vU.x/4.2; float fx=fract(cellx)-.5, fwx=fwidth(cellx);
          float yb=max(vU.y,0.);
          float fan=exp(-fx*fx*4.2*4.2/(.30+yb*.42))*exp(-yb*.30);
          fan=mix(fan,.35*exp(-yb*.30),smoothstep(.25,.7,fwx));
          float cove=exp(-(Hh-vU.y)*.9);
          vec2 pc=vU/vec2(1.4,.72); pc.x+=.5*mod(floor(pc.y),2.); vec2 pw=fwidth(pc); vec2 pe=(.5-abs(fract(pc)-.5))*vec2(1.4,.72);
          float far=smoothstep(.15,.5,max(pw.x,pw.y)); float jt=(1.-smoothstep(.008,.014+fwidth(vU.y),min(pe.x,pe.y)))*(1.-far);
          float tone=mix(.86+.28*hash1(floor(pc)),1.,far);
          vec3 al=tx*(.75+.55*tx2.r)*vWc*1.30*tone*(1.-.55*jt);
          c=al*vec3(1.08,1.,.88)*(amb*vec3(1.3,1.08,.85)+vec3(1.,.68,.38)*(fan*2.6+cove*.9)+vG*.18); }
        else if(st==6.){ vec3 sh=shop(vec2(vU.x,vU.y),Hh-.2,d,smoothstep(.15,.6,max(w.x,w.y)));
          float mull=max(band(fract(vU.x/1.7),0.,.035,max(fwidth(vU.x/1.7),.004)),max(band(vU.y,0.,.35,max(fwidth(vU.y),.02)),band(vU.y,3.45,3.55,max(fwidth(vU.y),.02))));
          float cur=step(.78,hash1(vec2(floor(vU.x/3.4),2.)))*(.55+.45*sin(vU.x*19.)*.6);
          sh=mix(sh,vec3(.75,.55,.36)*(.6+.4*sin(vU.x*19.)),step(.01,cur)*.7);
          c=sh*.92+refl*(fr*.9+.07); c=mix(c,vec3(.05,.036,.022)+refl*.12,mull); }
        else if(st==7.){ // lentasimon derazali idora: tosh belbog'lar va uzluksiz oynalar
          float fy=fract(vU.y/cs.y), wx=fwidth(vU.x/1.5); float gl=band(fy,.34,.95,max(w.y,.004));
          float mull=mix(band(fract(vU.x/1.5),0.,.045,max(wx,.004)),.045,smoothstep(.3,.8,wx));
          float seg=floor(vU.x/6.), fl=id.y; float on=step(hash1(vec2(seg*.7+fl*13.,seed)),litP); float floorOn=step(hash1(vec2(fl,seed*3.)),.16);
          on=max(on,floorOn); on=mix(on,litP+.1,lod);
          vec3 off=vec3(.008,.016,.035)+refl*(fr+.22);
          float ceilL=band(fract(vU.x/2.1),.2,.8,max(fwidth(vU.x/2.1),.01))*smoothstep(.82,.9,fy)*(1.-lod);
          vec3 offC=hash1(vec2(seg,fl+seed))<.7?vec3(.62,.60,.55):vec3(.75,.55,.34);
          vec3 lv=offC*(.34+.30*hash1(vec2(seg,fl*3.+seed)))*(1.-.35*band(fy,.34,.52,.02)*step(.45,fract(vU.x*1.3+hash1(vec2(fl,seg)))))+vec3(1.1,1.0,.85)*ceilL;
          vec3 g2=mix(off,lv+refl*fr*.4,on); g2=mix(g2,vec3(.02,.024,.03),mull);
          c=mix(wall*1.15,g2,gl); }
        else if(st==8.){ // tik qovurg'ali idora
          float x=vU.x/1.8, fx=fwidth(x); float pier=mix(band(fract(x),0.,.22,max(fx,.004)),.22,smoothstep(.3,.8,fx));
          float spd=mix(band(fract(vU.y/cs.y),0.,.2,max(w.y,.004)),.2,lod);
          vec2 cid=vec2(floor(x),id.y); float on=step(hash1(cid*vec2(.31,1.7)+seed),litP); on=max(on,step(hash1(vec2(id.y,seed*5.)),.10)); on=mix(on,litP+.06,lod);
          vec3 off=vec3(.006,.012,.028)+refl*(fr+.2);
          vec3 lv=mix(vec3(.85,.60,.34),vec3(.62,.72,.80),step(.72,hash1(vec2(id.y,seed))))*(.28+.5*hash1(cid+seed))*(.7+.6*fract(vU.y/cs.y));
          c=mix(mix(off,lv,on),wall*.6,spd); c=mix(c,wall*1.35+refl*.05,pier); }
        else if(st==9.){ // ko'zgusimon shisha minora, nozik yorug' qirralar
          float x=vU.x/1.6, fx=fwidth(x); float mu=mix(band(fract(x),0.,.05,max(fx,.004)),.05,smoothstep(.3,.8,fx));
          float fy=fract(vU.y/3.6), fw=fwidth(vU.y/3.6); float sp=mix(band(fy,0.,.22,max(fw,.004)),.22,smoothstep(.3,.8,fw));
          vec3 pn2=normalize(n+(vec3(hash1(vec2(floor(x),floor(vU.y/3.6))+seed),0.,hash1(vec2(floor(vU.y/3.6),floor(x))+seed*2.))-.5)*.02*(1.-lod));
          vec3 r2=reflect(V,pn2); vec3 sky2=envRefl(uRefl,r2);
          float zone=texture2D(uN,vec2(vU.x*.006+seed*.1,vU.y*.0045)).r;
          c=vec3(.008,.016,.032)+sky2*(.42+.75*fr)*vec3(.80,.92,1.08)*(.82+.36*zone);
          vec2 cid=vec2(floor(vU.x/4.8),floor(vU.y/3.6)); float on=step(hash1(cid+seed),.07+.45*step(hash1(vec2(cid.y,seed*7.)),.09));
          on=mix(on,.09,lod); c=mix(c,vec3(.80,.62,.40)*(.35+.4*hash1(cid*1.9))+sky2*.12,on*(1.-sp)*.85);
          c=mix(c,c*.45+vec3(.004,.006,.012),sp); c=mix(c,c*.6+vec3(.05,.065,.09),mu);
          float fin=fract(vU.x/6.4); float fl2=mix(band(fin,.485,.515,max(fwidth(vU.x/6.4),.003)),.03,smoothstep(.15,.5,fwidth(vU.x/6.4)));
          c+=vG*fl2*(.55+.45*smoothstep(.0,.35,vU.y/Hh));
          c+=vG*band(vU.y,Hh-1.1,Hh-.5,max(fwidth(vU.y),.05))*1.1; }
        else if(st==10.){ // kulrang-ko'k shisha minora, oqish tik qovurg'alar (Nest One turi)
          float x=vU.x/1.5, fx=fwidth(x); float fin=mix(band(fract(x),0.,.13,max(fx,.004)),.13,smoothstep(.3,.8,fx));
          float fy=fract(vU.y/3.9), fw=fwidth(vU.y/3.9); float sp=mix(band(fy,0.,.09,max(fw,.004)),.09,smoothstep(.3,.8,fw));
          vec3 r2=reflect(V,normalize(n+(vec3(hash1(vec2(floor(x/3.),id.y)+seed),0.,hash1(vec2(id.y,floor(x/3.))+seed*2.))-.5)*.016*(1.-lod)));
          c=vec3(.016,.034,.060)+envRefl(uRefl,r2)*(.55+.7*fr)*vec3(.74,.92,1.10);
          vec2 cid=vec2(floor(vU.x/4.5),id.y); float on=step(hash1(cid+seed),litP); on=mix(on,litP,lod);
          c=mix(c,vec3(.95,.74,.46)*(.3+.45*hash1(cid*1.7))+c*.3,on*.75);
          c=mix(c,c*.55,sp); c=mix(c,vec3(.42,.48,.58)*(.55+.45*skyBase(vec3(n.x,.3,n.z)).b*3.)+vG*.25,fin*.85);
          c+=vG*band(vU.y,Hh-1.6,Hh-.4,max(fwidth(vU.y),.05))*1.4; }
        else if(st==11.){ // mehmonxona plastinasi: gorizontal alyumin lentalar va shisha
          float fy=fract(vU.y/cs.y); float band_=mix(band(fy,0.,.27,max(w.y,.004)),.27,lod);
          float mull=mix(band(fract(vU.x/cs.x),0.,.04,max(w.x,.004)),.04,lod);
          vec3 g2=mix(vec3(.012,.022,.04)+refl*(fr+.3),inC*1.05+refl*fr*.4,lit);
          g2=mix(g2,vec3(.03,.034,.042),mull);
          vec3 alu=vec3(.40,.42,.47)*(.6+skyBase(vec3(n.x,.35,n.z))*1.6)+vG*.10*exp(-vU.y/30.);
          c=mix(g2,alu,band_); c+=vG*band(vU.y,Hh-.9,Hh-.3,max(fwidth(vU.y),.05)); }
        else if(st==5.){ c=mix(vec3(.05,.03,.12),mix(vec3(.42,.20,1.35),vec3(1.1,.75,1.5),step(.72,h))*(.35+.85*f.y),isW); c+=vec3(1.3,.75,.35)*band(vU.y,Hh-.9,Hh-.2,max(fwidth(vU.y),.05)); }
        // atmosfera chuqurligi: uzoq binolar ufq rangiga singib boradi
        float dist=distance(vP.xz,cameraPosition.xz); float haze=(1.-exp(-max(dist-330.,0.)*.00055))*exp(-max(vP.y,0.)*.007);
        c=mix(c,skyBase(vec3(V.x,.03,V.z))*.95+vec3(.015,.01,.012),haze*.72);
        // MSAA chetida ekstrapolyatsiya manfiy/NaN berishi mumkin: bitta buzuq piksel bloom orqali butun kadrni qoraytiradi
        gl_FragColor=vec4(clamp(fogMix(c,vP,cameraPosition),0.,60.),1.);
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
  /** 4 nuqtali tekislik (uchburchak uchun oxirgi nuqta takrorlanadi); normal (deyarli) yuqoriga/tashqariga hisoblanadi */
  quad(pts, uv, o) {
    const [a, b, c] = pts, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, flip = ny < 0; const k = (flip ? -1 : 1) / l; nx *= k; ny *= k; nz *= k;
    const s = this.p.length / 3; for (let i = 0; i < 4; i++) this._v(...pts[i], nx, ny, nz, uv[i][0], uv[i][1], o);
    if (flip) this.i.push(s, s + 2, s + 1, s, s + 3, s + 2); else this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  /** to'rt nishabli (hip) metall tom: markaz, o'lcham, burilish; y = karniz balandligi */
  hip(cx, cz, w, d, y, rot, color, over = .45) {
    if (d > w) { [w, d] = [d, w]; rot += Math.PI / 2; }
    const c = Math.cos(rot), s = Math.sin(rot), P = (x, z, h) => [cx + x * c + z * s, h, cz - x * s + z * c];
    const hw = w / 2 + over, hd = d / 2 + over, r = Math.max(0, hw - hd), rise = Math.min(4.2, hd * .48), sl = Math.hypot(hd, rise);
    const o = { style: 12, seed: 1, lit: 0, cell: [3, 3], win: [0, 0], wall: color, glow: [0, 0, 0], h: rise };
    for (const k of [1, -1]) {
      this.quad([P(-hw, k * hd, y), P(hw, k * hd, y), P(r, 0, y + rise), P(-r, 0, y + rise)], [[-hw, 0], [hw, 0], [r, sl], [-r, sl]], o);
      this.quad([P(k * hw, -hd, y), P(k * hw, hd, y), P(k * r, 0, y + rise), P(k * r, 0, y + rise)], [[-hd, 0], [hd, 0], [0, sl], [0, sl]], o);
    }
  }
  box(cx, cz, w, d, y0, y1, rot, o, opt) { const c = Math.cos(rot), s = Math.sin(rot); const P = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([x, z]) => [cx + x * c + z * s, cz - x * s + z * c]); return this.prism(P, y0, y1, o, opt); }
  mesh(mat) { const g = new THREE.BufferGeometry(); const f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('aA', this.A, 4); f('aC', this.C, 4); f('aW', this.W, 3); f('aG', this.G, 3); g.setIndex(this.i); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m; }
}
export function roundRect(w, d, r, seg = 10, bulge = 0) {
  const P = [], q = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]];
  for (const [x, z, k] of q) for (let i = 0; i <= seg; i++) { const a = (k + i / seg) * Math.PI / 2; P.push([x + r * Math.cos(a), z + r * Math.sin(a)]); }
  return P.reverse();
}
