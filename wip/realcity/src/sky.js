import * as THREE from 'three';
// Barcha tashqi shaderlar uchun umumiy osmon, tuman va xesh
export const SKY_GLSL = /* glsl */`
float hash1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 skyBase(vec3 d){
  float y=max(d.y,0.);
  vec3 c=mix(vec3(.140,.190,.450),vec3(.062,.105,.335),smoothstep(0.,.30,y));
  c=mix(c,vec3(.018,.034,.140),smoothstep(.25,.95,y));
  float az=clamp(.5+.5*dot(normalize(d.xz+1e-4),normalize(vec2(-.75,.5))),0.,1.);
  c+=vec3(.62,.26,.16)*exp(-y*8.)*pow(az,3.)*.62;
  c+=vec3(.20,.10,.14)*exp(-y*5.)*pow(az,1.5)*.35;
  c+=vec3(.12,.09,.10)*exp(-y*20.);
  return c;
}
vec3 fogMix(vec3 c, vec3 wp, vec3 cam){
  vec3 v=wp-cam; float d=length(v); float f=1.-exp(-pow(d*.00056,1.5));
  return mix(c, skyBase(vec3(v.x,max(v.y,0.)*.4,v.z)/d)*.92, f);
}`;
export function makeSky(noise) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uN: { value: noise }, uT: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `uniform sampler2D uN; uniform float uT; varying vec3 vD; ${SKY_GLSL}
    float cl(vec2 p){ return texture2D(uN,p).r*.55+texture2D(uN,p*2.3+.3).g*.3+texture2D(uN,p*6.1).b*.15; }
    void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d);
      if(d.y>.01){ vec2 p=d.xz/(d.y+.16)*.085; float a=cl(p+uT*.0006); float b=cl(p+vec2(.012,-.008)+uT*.0006);
        float k=smoothstep(.47,.72,a)*smoothstep(.01,.16,d.y); float rim=clamp((a-b)*7.+.5,0.,1.);
        vec3 cc=mix(vec3(.060,.070,.180),vec3(.38,.22,.34),rim*exp(-d.y*1.4)*(.45+.55*(.5+.5*dot(normalize(d.xz+1e-4),normalize(vec2(-.75,.5)))))); c=mix(c,cc,k*.72); 
        // dumaloq, yumshoq yulduzlar (katak ichida tasodifiy nuqta)
        vec2 sp=d.xz/(d.y+.5)*170., g=floor(sp); if(hash1(g)>.994){ vec2 o=vec2(hash1(g+7.),hash1(g+13.))*.6+.2; float r=length(sp-g-o); float aa=max(fwidth(sp.x)+fwidth(sp.y),.04);
          c+=vec3(.85,.9,1.)*smoothstep(aa,0.,r-.03)*(1.-k)*smoothstep(.25,.7,d.y)*(.12+.5*pow(hash1(g+3.),3.)); } }
      gl_FragColor=vec4(c,1.); }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); o.frustumCulled = false; o.renderOrder = -10; o.layers.enable(1); return o;
}
