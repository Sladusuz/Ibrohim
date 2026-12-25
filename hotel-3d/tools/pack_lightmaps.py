"""_*.npy bake natijalarini tozalab (OIDN) WebP qiladi. python pack_lightmaps.py <bake_papka> <public/room>"""
import numpy as np, sys, json, os, shutil
from PIL import Image
import oidn, struct
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum, find_objects
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
S,O=sys.argv[1:3]; dev=oidn.NewDevice(); oidn.CommitDevice(dev); meta={}
def denoise(a):
    a=np.ascontiguousarray(a.astype('f')); r=np.zeros_like(a); f=oidn.NewFilter(dev,'RTLightmap')
    oidn.SetSharedFilterImage(f,'color',a,oidn.FORMAT_FLOAT3,a.shape[1],a.shape[0]); oidn.SetSharedFilterImage(f,'output',r,oidn.FORMAT_FLOAT3,a.shape[1],a.shape[0])
    oidn.CommitFilter(f); oidn.ExecuteFilter(f); e=oidn.GetDeviceError(dev); print(e if e and e[0] else 'ok'); return np.maximum(r,0)
def enc(x): return np.where(x<=.0031308,x*12.92,1.055*np.maximum(x,1e-9)**(1/2.4)-.055)
# --- atlas orolchalari: chetdagi piksellar qo'shni orolcha rangini olmasligi uchun ---
def islands(glb):
    d=open(glb,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; J=json.loads(d[20:20+n]); B=d[28+n:]; CT={5123:'<u2',5125:'<u4',5126:'<f4'}; K={'SCALAR':1,'VEC2':2,'VEC3':3}
    def rd(i):
        a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; return np.frombuffer(B,CT[a['componentType']],a['count']*K[a['type']],v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],-1)
    out={}
    for nd in J['nodes']:
        if 'mesh' not in nd: continue
        U=[];P=[];T=[];o=0
        for p in J['meshes'][nd['mesh']]['primitives']:
            u=rd(p['attributes']['TEXCOORD_1']); U.append(u); P.append(rd(p['attributes']['POSITION'])); T.append(rd(p['indices']).reshape(-1,3).astype(int)+o); o+=len(u)
        out.setdefault('curtain' if 'curtain' in nd['name'] else nd['name'],[]).append((np.vstack(P),np.vstack(U).astype(float),np.vstack(T)))
    return out
def labels(parts,size):
    img=np.zeros((size,size),np.int32); base=1
    for pos,uv,T in parts:
        _,w=np.unique(np.round(np.hstack([pos*2e4,uv*3e4])).astype(np.int64),axis=0,return_inverse=True); W=w.ravel()[T]; N=W.max()+1
        lab=connected_components(coo_matrix((np.ones(len(W)*2),(np.r_[W[:,0],W[:,1]],np.r_[W[:,1],W[:,2]])),shape=(N,N)),directed=False)[1][W[:,0]]+base; base=lab.max()+1
        Q=np.stack([uv[:,0],1-uv[:,1]],1)[T]*size-.5; lo=np.ceil(Q.min(1)).astype(int).clip(0); hi=np.floor(Q.max(1)).astype(int).clip(max=size-1)
        for q,l,h,k in zip(Q,lo,hi,lab):
            if (h<l).any(): continue
            y,x=np.mgrid[l[1]:h[1]+1,l[0]:h[0]+1]; e=[(q[(i+1)%3,0]-q[i,0])*(y-q[i,1])-(q[(i+1)%3,1]-q[i,1])*(x-q[i,0]) for i in range(3)]
            m=((e[0]>=0)&(e[1]>=0)&(e[2]>=0))|((e[0]<=0)&(e[1]<=0)&(e[2]<=0)); img[l[1]:h[1]+1,l[0]:h[0]+1][m]=k
    return img
def filler(L):
    I=L>0
    for dy in (-1,0,1):
        for dx in (-1,0,1): I&=np.roll(L,(dy,dx),(0,1))==L
    has=np.zeros(L.max()+1,bool); has[np.unique(L[I])]=True; src=I|((L>0)&~has[L]); iy,ix=distance_transform_edt(~src,return_distances=False,return_indices=True)
    keep=(L>0)&(L[iy,ix]!=L); yy,xx=np.indices(L.shape); iy=np.where(keep,yy,iy); ix=np.where(keep,xx,ix); return lambda a:a[iy,ix]
def pre(L):   # tozalashdan oldin: bo'sh joyga ko'zgu aksi (shovqin chiziqqa aylanmasin), tor orolchalarga ichki blur
    iy,ix=distance_transform_edt(L==0,return_distances=False,return_indices=True); yy,xx=np.indices(L.shape); n=len(L)
    ry,rx=(2*iy-yy).clip(0,n-1),(2*ix-xx).clip(0,n-1); ok=L[ry,rx]==L[iy,ix]; ry=np.where(ok,ry,iy); rx=np.where(ok,rx,ix)
    brd=np.zeros(L.shape,bool)
    for d in ((0,1),(1,0),(0,-1),(-1,0)): brd|=np.roll(L,d,(0,1))!=L
    E=distance_transform_edt(~brd); thick=maximum(E,L,np.arange(L.max()+1)); thin=[k for k in range(1,L.max()+1) if thick[k]<6]; bb=find_objects(L)
    def f(a):
        a=a.copy()
        for k in thin:
            if bb[k-1] is None: continue
            b=bb[k-1]; m=(L[b]==k).astype(float); w=gaussian_filter(m,7,mode='constant')+1e-9; c=a[b]; v=np.stack([gaussian_filter(c[...,i]*m,7,mode='constant')/w for i in range(3)],2); c[m>0]=v[m>0]
        return a[ry,rx]
    return f
rng=np.random.RandomState(0)
def save(a,n):
    r=min(float(np.percentile(a,99.7)),4.); v=enc(np.clip(a/r,0,1))[::-1]*255+rng.rand(*a.shape)-.5
    Image.fromarray(v.round().clip(0,255).astype('u1')).save(f'{O}/{n}.webp',quality=95,method=6,use_sharp_yuv=True); return r
lum=lambda a:a@np.array([.2126,.7152,.0722])
os.makedirs(O,exist_ok=True)
G=islands(f'{S}/room.glb')
for g in ('shell','furn','bath','curtain'):
    L,N,T=[np.load(f'{S}/_{g}_{s}.npy') for s in ('lamp','night','tv')]; M={z:labels(G[g],z) for z in {len(L),len(N)}}; F={z:filler(m) for z,m in M.items()}; R={z:pre(m) for z,m in M.items()}
    L,N,T=[F[len(a)](denoise(R[len(a)](a))) for a in (L,N,T)]
    n,t=lum(N),lum(T); a,b=np.percentile(n,99.7)+1e-6,np.percentile(t,99.7)+1e-6
    meta[g]=dict(lamp=save(L,f'lm_{g}_lamp'),night=float(a),tv=float(b))
    r2=save(np.dstack([n/a,t/b,0*n]),f'lm_{g}_nt'); meta[g]['nt']=r2
json.dump(meta,open(O+'/lm.json','w'),indent=1); print(meta)
for f in ('room.glb','env_room.hdr','env_bath.hdr'): shutil.copy(f'{S}/{f}',O)
