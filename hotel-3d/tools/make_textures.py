"""Protsedural teksturalar (hammasi choksiz takrorlanadi). python make_textures.py <public/tex>"""
import numpy as np, sys, os
from PIL import Image, ImageDraw, ImageFilter
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True); R=np.random.RandomState(7)
def noise(n,ax=1.,ay=1.,p=1.6,lo=1,seed=None):
    r=np.random.RandomState(seed) if seed is not None else R
    fx=np.fft.fftfreq(n)*n; fy=fx[:,None]; k=np.sqrt((fx*ax)**2+(fy*ay)**2); k[k<lo]=1e9
    s=np.fft.ifft2(np.fft.fft2(r.randn(n,n))*k**-p).real; return (s-s.mean())/s.std()
def nrm(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s
    n=np.dstack([-dx,dy,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True); return n*.5+.5
def save(a,name,q=90): Image.fromarray((np.clip(a,0,1)*255+R.rand(*a.shape)*.9).clip(0,255).astype('u1')).save(f'{OUT}/{name}.webp',quality=q,method=5)
def mix(a,b,t): return a[None,None]*(1-t[...,None])+b[None,None]*t[...,None]
def grain(n,freq,seed):   # tolalar y bo'ylab
    w=noise(n,1.,9.,1.7,1,seed); f=noise(n,1.,60.,1.0,8,seed+1); x=np.arange(n)/n
    rings=.5+.5*np.sin((x[None]*freq+w*1.7)*2*np.pi); return rings**1.6, f
# parket: 2.4 x 2.4 m, 12 taxta
n=2048; g,f=grain(n,10,1); P=12; w=n//P
y,x=np.mgrid[0:n,0:n]; col=np.zeros((n,n)); fin=np.zeros((n,n)); tone=np.zeros((n,n)); gap=np.ones((n,n))
for i in range(P):
    x0=i*n//P; x1=(i+1)*n//P; off=R.randint(n); cut=[R.randint(n)]; cut.append((cut[0]+int(n*(.4+.2*R.rand())))%n); cut.sort()
    seg=((np.arange(n)>=cut[0])&(np.arange(n)<cut[1])).astype(int)
    for s in (0,1):
        sx=R.randint(n); sy=R.randint(n); sel=seg==s; sh=np.roll(np.roll(g,sx,1),sy,0)[:,x0:x1]; ff=np.roll(np.roll(f,sx,1),sy,0)[:,x0:x1]
        col[sel,x0:x1]=sh[sel]; fin[sel,x0:x1]=ff[sel]; tone[sel,x0:x1]=R.randn()
    gap[:,x0:x0+2]=.25
    for c in cut: gap[c:c+2,x0:x1]=.3
t=np.clip(.45+.32*(col-.5)+.10*fin+.13*tone,0,1)
c=mix(np.array([.30,.155,.085]),np.array([.66,.40,.235]),t)*(.35+.65*gap[...,None]); save(c,'floor')
h=gap*2+.12*fin+.25*col; save(nrm(h,.55),'floor_n',85)
# shpon (kulrang, rang materialdan)
g,f=grain(1024,7,11); t=np.clip(.80+.13*(g-.5)+.055*f,0,1); save(np.dstack([t]*3),'veneer')
# tosh plitka 1.2x1.2 m, 2x4
n=1024; a=noise(n,1,1.6,1.5,1,21); b=noise(n,1,3,1.1,4,22); t=np.zeros((n,n)); gr=np.ones((n,n))
for j in range(4):
    for i in range(2):
        s=(slice(j*256,j*256+256),slice(i*512,i*512+512)); r=R.randint(n,size=2); t[s]=np.roll(a,tuple(r),(0,1))[s]*.045+np.roll(b,tuple(r),(0,1))[s]*.03+R.randn()*.03
    gr[j*256:j*256+2]=.0
gr[:,0:2]=0; gr[:,512:514]=0
c=np.clip(.84+t,0,1)[...,None]*np.array([1,.985,.96])*(.72+.28*gr[...,None]); save(c,'stone'); save(nrm(gr*1.6+noise(n,1,1,1.2,8,5)*.05,.6),'stone_n',85)
# mato
n=512; y,x=np.mgrid[0:n,0:n]; k=64; wv=np.where(((x*k//n)+(y*k//n))%2==0,np.abs(np.sin(np.pi*x*k/n)),np.abs(np.sin(np.pi*y*k/n)))+noise(n,1,1,.6,10,3)*.1; save(nrm(wv,.8),'fabric_n',85)
# suv normali
n=512; save(nrm(noise(n,1,1,2.1,3,31)*2.2+noise(n,1,1,1.9,12,32)*.5,1.),'water_n',88)
# shovqin (RGBA mustaqil fbm)
n=512; save(np.dstack([np.clip(.5+.19*noise(n,1,1,p,1,40+i),0,1) for i,p in enumerate((1.7,1.5,1.2))]),'noise',92)
# barglar
n=512; im=Image.new('L',(n*2,n*2),0); d=ImageDraw.Draw(im); sh=Image.new('L',(n*2,n*2),0); ds=ImageDraw.Draw(sh)
for i in range(520):
    a=R.rand()*6.28; r=(R.rand()**.6)*n*.86; cx,cy=n+r*np.cos(a),n+r*np.sin(a); L=30+R.rand()*32; w=L*.42; b=a+R.randn()*.9
    pts=[(cx+np.cos(b)*L*u-np.sin(b)*w*v, cy+np.sin(b)*L*u+np.cos(b)*w*v) for u,v in ((-1,0),(-.4,.8),(.3,.7),(1,0),(.3,-.7),(-.4,-.8))]
    d.polygon(pts,fill=255); ds.polygon(pts,fill=int(110+R.rand()*145))
im=im.resize((n,n),3); sh=sh.resize((n,n),3); Image.merge('RGBA',(sh,sh,sh,im)).save(OUT+'/leaf.png')
# rasm: tog'lar va quyosh botishi
n=768; H=1075; yy=np.linspace(0,1,H)[:,None]*np.ones((1,n)); xx=np.linspace(0,1,n)[None]*np.ones((H,1))
stops=[(0,(.13,.24,.38)),(.25,(.36,.48,.56)),(.42,(.90,.68,.44)),(.52,(.95,.55,.30)),(.6,(.80,.62,.52)),(1,(.72,.76,.78))]
im=np.dstack([np.interp(yy,[s[0] for s in stops],[s[1][i] for s in stops]) for i in range(3)])
def ridge(b,a,s): r=np.random.RandomState(s); return b-a*sum(np.sin(xx[0]*f*6.28+r.rand()*6.28)/f**.9 for f in (1,2,3.3,5.7,9.1,17))*.4
for b,a,s,c in ((.56,.07,1,(.50,.42,.46)),(.60,.06,3,(.25,.28,.38)),(.63,.035,8,(.10,.14,.22))):
    m=((yy>ridge(b,a,s)[None])&(yy<.655))[...,None]; im=np.where(m,np.array(c),im)
im+=noise(1075,1,1,1.4,3,9)[:,:n,None]*.012; save(im,'painting')
print({f:os.path.getsize(OUT+'/'+f)//1024 for f in os.listdir(OUT)})
