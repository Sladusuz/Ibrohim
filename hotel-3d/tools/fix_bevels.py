"""Lightmap'da juda tor chiqqan orolchalarni (faska qirralari) eng yaqin katta yuzaning yorug'ligiga bog'laydi.
python fix_bevels.py <kirish.glb> <chiqish.glb>"""
import sys, json, struct, numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
d=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',d[12:16])[0]; J=json.loads(d[20:20+n]); B=d[28+n:]
CT={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def rd(i):
    a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; assert 'byteStride' not in v
    return np.frombuffer(B,CT[a['componentType']],a['count']*NC[a['type']],v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],-1).copy()
blobs=[]; views=[]; acc=[]; off=0
def wr(a,t,ct,target,mm=False):
    global off; b=a.tobytes(); b+=b'\0'*(-len(b)%4); views.append(dict(buffer=0,byteOffset=off,byteLength=len(b),target=target)); blobs.append(b); off+=len(b)
    x=dict(bufferView=len(views)-1,componentType=ct,count=len(a),type=t)
    if mm: x.update(min=a.min(0).tolist(),max=a.max(0).tolist())
    acc.append(x); return len(acc)-1
for m in J['meshes']:
    P=[]
    for p in m['primitives']: P.append(({k:rd(i) for k,i in p['attributes'].items()}, rd(p['indices']).reshape(-1,3).astype(int)))
    if 'curtain' not in m['name'] and 'grid' not in m['name'].lower():
        base=np.cumsum([0]+[len(a['POSITION']) for a,_ in P]); pos=np.vstack([a['POSITION'] for a,_ in P]); uv=np.vstack([a['TEXCOORD_1'] for a,_ in P]); T=np.vstack([t+b for (_,t),b in zip(P,base)])
        _,w=np.unique(np.round(np.hstack([pos*2e4,uv*3e4])).astype(np.int64),axis=0,return_inverse=True); w=w.ravel(); N=w.max()+1; W=w[T]
        lab=connected_components(coo_matrix((np.ones(len(W)*2),(np.r_[W[:,0],W[:,1]],np.r_[W[:,1],W[:,2]])),shape=(N,N)),directed=False)[1][W[:,0]]
        k=lab.max()+1; X=uv[T].reshape(-1,2).astype(float); L=np.repeat(lab,3); c=np.bincount(L,minlength=k).clip(1); mu=np.stack([np.bincount(L,X[:,i],k)/c for i in (0,1)],1); Y=X-mu[L]
        C=np.stack([np.stack([np.bincount(L,Y[:,i]*Y[:,j],k)/c for j in (0,1)],1) for i in (0,1)],1); wid=np.sqrt(np.maximum(np.linalg.eigvalsh(C)[:,0],0))*2*2048
        sm=wid[lab]<4.5; FN=np.cross(pos[T[:,1]]-pos[T[:,0]],pos[T[:,2]]-pos[T[:,0]]); FN/=np.linalg.norm(FN,axis=1,keepdims=True)+1e-12
        big=T[~sm]; bp=pos[big].reshape(-1,3); bu=uv[big]; cu=bu.mean(1,keepdims=True); dv=cu-bu; ln=np.linalg.norm(dv,axis=2,keepdims=True)+1e-9; bu=(bu+dv*np.minimum(.6,2.5/2048/ln)).reshape(-1,2); bn=np.repeat(FN[~sm],3,0)
        S=np.where(sm)[0]; cen=pos[T[S]].mean(1); D,I=cKDTree(bp).query(cen,k=24); sc=D+.02*(1-np.einsum('ij,ikj->ik',FN[S],bn[I])); b=np.argmin(sc,1); good=D[np.arange(len(S)),b]<.3; tgt=bu[I[np.arange(len(S)),b]]
        print(m['name'],'uchburchak',len(T),'tor',len(S),'bog\'landi',int(good.sum())); o=np.cumsum([0]+[len(t) for _,t in P])
        for q,(a,t) in enumerate(P):
            s=(S>=o[q])&(S<o[q+1])&good; ti=S[s]-o[q]
            if not len(ti): continue
            vi=t[ti].ravel(); n0=len(a['POSITION'])
            for key in a: a[key]=np.vstack([a[key],a[key][vi]])
            a['TEXCOORD_1'][n0:]=np.repeat(tgt[s],3,0); t[ti]=n0+np.arange(len(vi)).reshape(-1,3)
            u,inv=np.unique(t,return_inverse=True); 
            for key in a: a[key]=a[key][u]
            t[:]=inv.reshape(-1,3)
    for p,(a,t) in zip(m['primitives'],P):
        p['attributes']={k:wr(v,{2:'VEC2',3:'VEC3',4:'VEC4'}[v.shape[1]],5126,34962,k=='POSITION') for k,v in a.items()}
        u2=len(a['POSITION'])<65536; p['indices']=wr(t.astype('<u2' if u2 else '<u4').reshape(-1,1),'SCALAR',5123 if u2 else 5125,34963)
J['accessors']=acc; J['bufferViews']=views; J['buffers']=[dict(byteLength=off)]; j=json.dumps(J,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); b=b''.join(blobs)
open(sys.argv[2],'wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(b))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(b),b'BIN\0')+b)
