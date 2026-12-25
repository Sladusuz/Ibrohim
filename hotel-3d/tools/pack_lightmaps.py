"""_*.npy bake natijalarini tozalab (OIDN) WebP qiladi. python pack_lightmaps.py <bake_papka> <public/room>"""
import numpy as np, sys, json, os, shutil
from PIL import Image
import oidn
S,O=sys.argv[1:3]; dev=oidn.NewDevice(); oidn.CommitDevice(dev); meta={}
def denoise(a):
    a=np.ascontiguousarray(a.astype('f')); r=np.zeros_like(a); f=oidn.NewFilter(dev,'RTLightmap')
    oidn.SetSharedFilterImage(f,'color',a,oidn.FORMAT_FLOAT3,a.shape[1],a.shape[0]); oidn.SetSharedFilterImage(f,'output',r,oidn.FORMAT_FLOAT3,a.shape[1],a.shape[0])
    oidn.CommitFilter(f); oidn.ExecuteFilter(f); e=oidn.GetDeviceError(dev); print(e if e and e[0] else 'ok'); return np.maximum(r,0)
def enc(x): return np.where(x<=.0031308,x*12.92,1.055*np.maximum(x,1e-9)**(1/2.4)-.055)
rng=np.random.RandomState(0)
def save(a,n):
    r=min(float(np.percentile(a,99.7)),4.); v=enc(np.clip(a/r,0,1))[::-1]*255+rng.rand(*a.shape)-.5
    Image.fromarray(v.round().clip(0,255).astype('u1')).save(f'{O}/{n}.webp',quality=93,method=5); return r
lum=lambda a:a@np.array([.2126,.7152,.0722])
os.makedirs(O,exist_ok=True)
for g in ('shell','furn','bath','curtain'):
    L,N,T=[denoise(np.load(f'{S}/_{g}_{s}.npy')) for s in ('lamp','night','tv')]
    n,t=lum(N),lum(T); a,b=np.percentile(n,99.7)+1e-6,np.percentile(t,99.7)+1e-6
    meta[g]=dict(lamp=save(L,f'lm_{g}_lamp'),night=float(a),tv=float(b))
    r2=save(np.dstack([n/a,t/b,0*n]),f'lm_{g}_nt'); meta[g]['nt']=r2
json.dump(meta,open(O+'/lm.json','w'),indent=1); print(meta)
for f in ('room.glb','env_room.hdr','env_bath.hdr'): shutil.copy(f'{S}/{f}',O)
