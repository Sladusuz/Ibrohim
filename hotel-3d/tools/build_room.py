"""Xona modeli + Cycles lightmap bake.
Ishga tushirish:  python build_room.py <chiqish_papkasi> [spp]     (pip install bpy pillow scipy)
Blender: x - eni, y - ichkariga (three.js z = -y), z - balandlik. Oyna y=0 da."""
import bpy, bmesh, sys, math, random, os
import numpy as np
from mathutils import Vector, Matrix, noise
OUT = os.path.abspath(sys.argv[1]); SPP = int(sys.argv[2]) if len(sys.argv) > 2 else 128
QUICK = SPP < 32
os.makedirs(OUT, exist_ok=True)
random.seed(4); np.random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
W, L, H = 2.5, 6.2, 2.85
BY0, BY1 = 6.35, 9.3

# ---------- materiallar (three.js da nomi bo'yicha almashtiriladi) ----------
MATS = {
 'wood_floor': (.30,.150,.075), 'veneer_red': (.27,.060,.032), 'veneer_dark': (.115,.026,.018),
 'cream': (.66,.52,.36), 'ceiling': (.80,.76,.69), 'headboard': (.62,.33,.09), 'orange_wood': (.45,.19,.045),
 'leather_cream': (.58,.45,.29), 'linen_white': (.80,.77,.72), 'pillow': (.62,.55,.47), 'cushion': (.045,.05,.06),
 'lacquer_red': (.24,.042,.022), 'chair_red': (.46,.035,.022), 'chrome': (.6,.6,.6), 'ceramic': (.8,.79,.76),
 'oak': (.42,.25,.12), 'black': (.018,.018,.02), 'stone': (.56,.42,.27), 'stone_floor': (.50,.37,.24), 'tub': (.82,.80,.76),
 'towel': (.80,.76,.70), 'painting': (.35,.36,.38), 'frame_metal': (.10,.09,.085), 'curtain': (.74,.72,.72),
 'brass': (.5,.36,.17), 'soap': (.55,.30,.08), 'pad': (.03,.035,.045), 'panel_dark': (.05,.026,.022), 'book': (.12,.2,.3),
}
EMIT = {'lamp_shade': ((1,.68,.36), 7.5), 'led': ((1,.63,.27), 0.0), 'sconce': ((1,.76,.48), 11), 'downlight': ((1,.8,.55), 0)}
def mat(n):
    m = bpy.data.materials.get(n)
    if m: return m
    m = bpy.data.materials.new(n); m.use_nodes = True
    p = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    if n in EMIT:
        c, s = EMIT[n]
        p.inputs['Base Color'].default_value = (.7,.6,.5,1)
        p.inputs['Emission Color'].default_value = (*c,1); p.inputs['Emission Strength'].default_value = s
    else:
        p.inputs['Base Color'].default_value = (*MATS[n],1)
    p.inputs['Roughness'].default_value = .6
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.name = 'BAKE'; m.node_tree.nodes.active = t
    return m

groups = {'shell': [], 'furn': [], 'bath': []}
def finish(me, name, material, group, smooth=False, gridlm=False):
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    me.materials.clear(); me.materials.append(mat(material))
    for p in me.polygons: p.use_smooth = smooth; p.material_index = 0
    ob['gridlm'] = gridlm
    if group: groups[group].append(ob)
    return ob
def bake_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    ob.modifiers.clear(); ob.data = me
def quad(ps, material, group, name='q'):
    me = bpy.data.meshes.new(name); me.from_pydata(ps, [], [(0,1,2,3)]); return finish(me, name, material, group)
def box(c, s, material, group, bevel=.006, seg=2, rot=None, name='box'):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(s)*.49), segments=seg, affect='EDGES', profile=.5)
    if rot: bmesh.ops.rotate(bm, matrix=Matrix.Rotation(rot[1], 3, rot[0]), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = finish(me, name, material, group, smooth=bool(bevel) )
    if bevel: autosmooth(ob)
    return ob
def autosmooth(ob, ang=40):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for e in bm.edges: e.smooth = e.calc_face_angle(0) < math.radians(ang)
    bm.to_mesh(ob.data); bm.free()
    if len(ob.data.polygons) < 4000:
        m = ob.modifiers.new('wn','WEIGHTED_NORMAL'); m.keep_sharp = True; bake_mods(ob)
def lathe(c, prof, material, group, seg=40, scale=(1,1), name='lathe', smooth=True):
    v=[]; f=[]
    for r,z in prof:
        for i in range(seg):
            a = 2*math.pi*i/seg; v.append((c[0]+r*math.cos(a)*scale[0], c[1]+r*math.sin(a)*scale[1], c[2]+z))
    for j in range(len(prof)-1):
        for i in range(seg):
            k=(i+1)%seg; f.append((j*seg+i, j*seg+k, (j+1)*seg+k, (j+1)*seg+i))
    if prof[0][0] > 1e-4: f.append(tuple(reversed(range(seg))))
    if prof[-1][0] > 1e-4: f.append(tuple((len(prof)-1)*seg+i for i in range(seg)))
    me = bpy.data.meshes.new(name); me.from_pydata(v,[],f)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    ob = finish(me, name, material, group, smooth); 
    if smooth: autosmooth(ob, 50)
    return ob
def tube(pts, r, material, group, seg=12, name='tube'):
    cu = bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=max(1,seg//4); cu.resolution_u=8; cu.use_fill_caps=True
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
    for b,p in zip(sp.bezier_points, pts): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    ob = bpy.data.objects.new(name, cu); sc.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); bpy.data.objects.remove(ob)
    return finish(me, name, material, group, True)
def rod(a,b,r,material,group): 
    return tube([a, tuple((Vector(a)+Vector(b))/2), b], r, material, group)
# devor bo'lagi: ichkariga qaragan to'rtburchak
def wx(x, y0,y1,z0,z1, nx, m, g):   # x=const
    p=[(x,y0,z0),(x,y1,z0),(x,y1,z1),(x,y0,z1)]; return quad(p if nx>0 else p[::-1], m, g)
def wy(y, x0,x1,z0,z1, ny, m, g):
    p=[(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)]; return quad(p if ny<0 else p[::-1], m, g)
def wz(z, x0,x1,y0,y1, nz, m, g):
    p=[(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)]; return quad(p if nz>0 else p[::-1], m, g)

# ---------- mato simulyatsiyasi ----------
def grid(nx, ny, sx, sy, loc):
    v=[((i/nx-.5)*sx+loc[0], (j/ny-.5)*sy+loc[1], loc[2]) for j in range(ny+1) for i in range(nx+1)]
    f=[(j*(nx+1)+i, j*(nx+1)+i+1, (j+1)*(nx+1)+i+1, (j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    me=bpy.data.meshes.new('grid'); me.from_pydata(v,[],f)
    uv=me.uv_layers.new(name='lm')
    for l in me.loops:
        k=l.vertex_index; uv.data[l.index].uv=((k%(nx+1))/nx*sx, (k//(nx+1))/ny*sy)
    return me
def simulate(ob, frames):
    for m in ob.modifiers:
        if m.type=='CLOTH': m.point_cache.frame_start=1; m.point_cache.frame_end=frames
    sc.frame_start=1; sc.frame_end=frames
    for f in range(1, frames+1): sc.frame_set(f)
    bake_mods(ob); sc.frame_set(1)
def pillow(size, loc, rot, material, group, pressure=4.0, frames=26, name='pillow'):
    n=30; sx,sy=size
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    bm.free()
    top=grid(n, int(n*sy/sx), sx, sy, (0,0,.012)); bot=grid(n, int(n*sy/sx), sx, sy, (0,0,-.012))
    bm=bmesh.new(); bm.from_mesh(top); nb=len(bm.faces); bm.from_mesh(bot); bm.faces.ensure_lookup_table()
    for f in bm.faces[nb:]: f.normal_flip()
    uv=bm.loops.layers.uv['lm']
    for f in bm.faces[nb:]:
        for l in f.loops: l[uv].uv.x += sx*1.05
    be=[e for e in bm.edges if e.is_boundary]; bmesh.ops.bridge_loops(bm, edges=be)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob=finish(me,name,material,None,True)
    c=ob.modifiers.new('c','CLOTH'); s=c.settings; s.quality=5; s.mass=.25; s.use_pressure=True; s.uniform_pressure_force=pressure
    s.tension_stiffness=14; s.compression_stiffness=8; s.bending_stiffness=.3; s.effector_weights.gravity=0; s.shrink_min=-.02
    simulate(ob, frames)
    m=ob.modifiers.new('s','SMOOTH'); m.factor=.5; m.iterations=2; bake_mods(ob)
    M = Matrix.Translation(loc) @ rot.to_4x4(); ob.data.transform(M)
    ob['gridlm']=False; groups[group].append(ob); return ob

# ================= XONA =================
g='shell'
wz(0,-W,W,0,L+.15,1,'wood_floor',g)
# yon devorlar
wx(-W,0,L,0,2.6,1,'veneer_red',g); wx(W,0,L,0,2.6,-1,'veneer_red',g)
# oyna devori (yuqori/past chetlar)
wy(0,-W,W,0,.12,1,'cream',g); wy(0,-W,W,2.52,2.6,1,'cream',g)
quad([(-W,0,.12),(W,0,.12),(W,-.18,.12),(-W,-.18,.12)][::-1],'cream',g)
# ichki devor + eshik o'rni
OX0,OX1,OZ=-.52,.48,2.25
wy(L,-W,OX0,0,2.6,-1,'cream',g); wy(L,OX1,W,0,2.6,-1,'cream',g); wy(L,OX0,OX1,OZ,2.6,-1,'cream',g)
wx(OX0,L,BY0,0,OZ,1,'veneer_dark',g); wx(OX1,L,BY0,0,OZ,-1,'veneer_dark',g); wz(OZ,OX0,OX1,L,BY0,-1,'veneer_dark',g)
for x in (OX0-.035,OX1+.035): box((x,L-.01,OZ/2),(.07,.05,OZ),'veneer_dark',g,.004)
box(((OX0+OX1)/2,L-.01,OZ+.035),(OX1-OX0+.14,.05,.07),'veneer_dark',g,.004)
# shkaf eshiklari
for x0,x1 in ((-2.42,-1.60),(-1.58,-.76),(.72,1.55),(1.57,2.42)):
    box(((x0+x1)/2,L-.02,1.17),(x1-x0,.045,2.30),'veneer_dark',g,.004)
for x in (-1.66,-1.52,1.49,1.63): box((x,L-.065,1.12),(.014,.022,.42),'brass',g,.003)
# shift: atrofi past, o'rtasi "patnis"
cx0,cx1,cy0,cy1=-1.9,1.9,.8,5.55; gp=.17
for a in ((-W,cx0,0,L),(cx1,W,0,L),(cx0,cx1,0,cy0),(cx0,cx1,cy1,L)): wz(2.6,a[0],a[1],a[2],a[3],-1,'ceiling',g)
for a in ((cx0,cy0,cy1,1),(cx1,cy0,cy1,-1)): wx(a[0],a[1],a[2],2.6,2.67,a[3],'ceiling',g); 
wy(cy0,cx0,cx1,2.6,2.67,1,'ceiling',g); wy(cy1,cx0,cx1,2.6,2.67,-1,'ceiling',g)
for a in ((cx0-gp,cx0,cy0-gp,cy1+gp),(cx1,cx1+gp,cy0-gp,cy1+gp),(cx0,cx1,cy0-gp,cy0),(cx0,cx1,cy1,cy1+gp)): wz(2.67,a[0],a[1],a[2],a[3],1,'ceiling',g)
wx(cx0-gp,cy0-gp,cy1+gp,2.67,H,1,'ceiling',g); wx(cx1+gp,cy0-gp,cy1+gp,2.67,H,-1,'ceiling',g)
wy(cy0-gp,cx0-gp,cx1+gp,2.67,H,1,'ceiling',g); wy(cy1+gp,cx0-gp,cx1+gp,2.67,H,-1,'ceiling',g)
wz(H,cx0-gp,cx1+gp,cy0-gp,cy1+gp,-1,'ceiling',g)
# pardozlar
box((-W+.012,L/2,.06),(.024,L,.12),'black',g,.003); box((W-.012,L/2,.06),(.024,L,.12),'black',g,.003)
for x0,x1 in ((-W,OX0-.07),(OX1+.07,W)): box(((x0+x1)/2,L-.05,.03),(x1-x0,.02,.06),'black',g,.003)
box((W-.09,.62,1.3),(.18,.26,2.6),'cream',g,.02)
box((0,.30,2.585),(2*W-.05,.05,.03),'frame_metal',g,.004)   # parda karnizi
for y in (1.75,4.1): box((-W+.008,y,1.36),(.016,.012,2.48),'black',g,0)
# downlight halqalari
DL=[(-2.2,.55),(-2.2,2.0),(-2.2,3.9),(-2.2,5.6),(2.2,.95),(2.2,2.4),(2.2,4.2),(2.2,5.6),(0,5.9)]
for x,y in DL:
    lathe((x,y,2.585),[(.058,.016),(.058,.004),(.05,0),(.042,.004)],'ceramic',g,24); 
    lathe((x,y,2.592),[(.0,0),(.042,0)],'downlight',g,24)

g='furn'
# deraza romi
for x in (-W+.03,-.95,1.05,W-.03): box((x,-.07,1.32),(.055,.09,2.42),'frame_metal',g,.004)
for z in (.14,.78,2.5): box((0,-.07,z),(2*W,.08,.05),'frame_metal',g,.004)
# bosh tomondagi panel + LED chiziqlar
hy0,hy1=1.78,4.08
box((-W+.045,(hy0+hy1)/2,1.45),(.09,hy1-hy0,1.90),'orange_wood',g,.01)
for i in range(4):
    z0=.74+i*.40; box((-W+.105,(hy0+hy1)/2,z0+.19),(.04,hy1-hy0-.20,.355),'headboard',g,.012)
for i in range(3): box((-W+.098,(hy0+hy1)/2,1.12+i*.40+.012),(.018,hy1-hy0-.20,.016),'led',g,0)
# krovat
yc=2.93
box((-1.40,yc,.21),(2.05,1.92,.28),'leather_cream',g,.03,4); box((-1.40,yc,.04),(1.9,1.75,.08),'black',g,0)
matt=box((-1.40,yc,.48),(2.03,1.88,.28),'linen_white',g,.07,6)
duv=grid(130 if not QUICK else 70,150 if not QUICK else 80,1.56,2.62,(-1.15,yc,.70))
dob=finish(duv,'duvet','linen_white',None,True,True)
rng=np.random.RandomState(2)
for v in dob.data.vertices: v.co.z += .035*noise.noise(Vector((v.co.x*2.2,v.co.y*2.2,3)))+.012*noise.noise(Vector((v.co.x*7,v.co.y*7,9)))
coll=[]
for o in [matt]+[x for x in groups['furn'] if x.data.materials[0].name=='leather_cream']:
    m=o.modifiers.new('col','COLLISION'); o.collision.thickness_outer=.018; o.collision.cloth_friction=18; coll.append(o)
c=dob.modifiers.new('c','CLOTH'); s=c.settings; s.quality=7; s.mass=.45; s.tension_stiffness=18; s.compression_stiffness=18; s.shear_stiffness=8; s.bending_stiffness=1.6; s.air_damping=2
c.collision_settings.distance_min=.012; c.collision_settings.collision_quality=3
simulate(dob, 45)
for o in coll: o.modifiers.clear()
m=dob.modifiers.new('s','SMOOTH'); m.factor=.5; m.iterations=2
m=dob.modifiers.new('t','SOLIDIFY'); m.thickness=.03; m.offset=1; bake_mods(dob); dob['gridlm']=False; groups['furn'].append(dob)
E=lambda x,y,z: (Matrix.Rotation(math.radians(z),3,'Z')@Matrix.Rotation(math.radians(y),3,'Y')@Matrix.Rotation(math.radians(x),3,'X'))
for i,y in enumerate((yc-.47,yc+.47)):
    pillow((.50,.82),(-2.21,y,.84),E(0,-66,1.5-3*i),'pillow',g)
    pillow((.48,.78),(-2.00,y+.01,.80),E(0,-52,-2+3*i),'linen_white',g)
# tungi stolchalar, lampalar
for y in (1.45,4.41):
    box((-2.23,y,.52),(.50,.56,.045),'oak',g,.006); box((-2.23,y,.29),(.48,.54,.035),'oak',g,.006)
    box((-2.23,y,.40),(.44,.50,.20),'ceramic',g,.01); box((-2.005,y,.40),(.01,.40,.12),'black',g,.002)
    for dx in (-.17,.17):
        for dy in (-.2,.2): rod((-2.23+dx,y+dy,.28),(-2.23+dx*1.15,y+dy*1.12,0),.014,'oak',g)
    ly=y+(-.05 if y<3 else .05)
    lathe((-2.30,ly,.543),[(.0,0),(.07,0),(.085,.02),(.088,.05),(.07,.10),(.042,.145),(.025,.18),(.016,.21),(.016,.25)],'ceramic',g)
    lathe((-2.30,ly,.76),[(.150,0),(.132,.20),(.128,.20),(.146,0)],'lamp_shade',g,48)
    box((-2.10,y+.17,.575),(.075,.10,.07),'black',g,.012,3,('Y',.5))
# rasm
box((-W+.02,.93,1.55),(.035,.80,1.12),'black',g,.004); wx(-W+.040,.545,1.315,1.005,2.095,1,'painting',g)
# oyoq tomondagi divancha
bx=.02
box((bx,2.93,.25),(.70,1.90,.30),'leather_cream',g,.035,5); box((bx-.01,2.90,.43),(.68,1.80,.11),'leather_cream',g,.045,6)
box((bx,2.93,.05),(.62,1.8,.10),'black',g,.0)
# egri tirsak
pts=[]; N=18
for i in range(N+1):
    t=i/N; pts.append((bx-.36+.74*t, .40+.33*math.sin(math.pi*(.18+.62*t))**1.0))
v=[];f=[]
for y in (3.78,3.94):
    for (x,z) in pts: v.append((x,y,z))
    for (x,z) in pts: v.append((x,y,.09))
n1=N+1
for i in range(N):
    f.append((i,i+1,n1+i+1,n1+i)); f.append((2*n1+i,3*n1+i,3*n1+i+1,2*n1+i+1)); f.append((i,2*n1+i,2*n1+i+1,i+1)); f.append((n1+i,n1+i+1,3*n1+i+1,3*n1+i))
f.append((0,n1,3*n1,2*n1)); f.append((N,2*n1+N,3*n1+N,n1+N))
me=bpy.data.meshes.new('arm'); me.from_pydata(v,[],f); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_face_angle(0)>.9],offset=.03,segments=4,affect='EDGES',profile=.5); bm.to_mesh(me); bm.free()
arm=finish(me,'arm','leather_cream',g,True); autosmooth(arm,35)
pillow((.44,.44),(.02,3.56,.69),E(0,0,8)@E(62,0,0)@E(0,0,45),'cushion',g,5)
pillow((.42,.42),(-.05,3.36,.68),E(0,0,-9)@E(57,0,0)@E(0,0,45),'cushion',g,5)
box((bx,2.12,.63),(.86,.56,.05),'lacquer_red',g,.008,3)
for dx in (-.40,.40):
    for dy in (-.24,.24): box((bx+dx,2.12+dy,.30),(.045,.045,.61),'lacquer_red',g,.005)
    box((bx+dx,2.12,.57),(.03,.45,.06),'lacquer_red',g,.004)
# oval ish stoli
dx0,dy0=-.55,.72
lathe((dx0,dy0,.725),[(.0,0),(.94,0),(.985,.012),(1,.03),(.985,.044),(0,.045)],'lacquer_red',g,72,(.82,.40))
for x in (-.42,.42):
    box((dx0+x,dy0,.36),(.10,.30,.72),'veneer_dark',g,.02,3); box((dx0+x,dy0,.015),(.16,.42,.03),'veneer_dark',g,.006)
lathe((dx0-.45,dy0-.08,.77),[(0,0),(.085,0),(.085,.015),(.012,.02),(.01,.30)],'brass',g)
box((dx0-.45,dy0-.08,1.13),(.36,.13,.17),'lamp_shade',g,.004)
box((dx0+.02,dy0+.12,.775),(.46,.30,.008),'pad',g,.003)
lathe((dx0+.50,dy0+.05,.77),[(0,0),(.05,.002),(.085,.014),(.082,.017),(.05,.006),(0,.005)],'ceramic',g)
lathe((dx0+.50,dy0+.05,.777),[(0,0),(.026,0),(.03,.012),(.043,.045),(.046,.07),(.042,.07),(.038,.045),(.026,.014),(0,.01)],'ceramic',g)
tube([(dx0+.544,dy0+.05,.832),(dx0+.572,dy0+.05,.828),(dx0+.568,dy0+.05,.803),(dx0+.536,dy0+.05,.797)],.0045,'ceramic',g)
# qizil kreslo
chx,chy=-.45,1.42
lathe((chx,chy,0),[(0,0),(.24,0),(.24,.012),(.05,.035),(.028,.06),(.026,.40),(.09,.42),(0,.42)],'chrome',g,48)
nu,nv=40,18; v=[];f=[]
for j in range(nv+1):
    t=j/nv
    for i in range(nu+1):
        a=math.radians(-118+236*i/nu); back=max(0,math.cos(a))**.7
        if t<.45:
            r=t/.45*.235; z=.445+.02*(t/.45)**3
        else:
            q=(t-.45)/.55; r=.235+.035*math.sin(q*1.5); z=.465+q*(.10+.34*back)
        v.append((chx+r*math.sin(a)*1.02, chy+r*math.cos(a)*(1.0) , z))
for j in range(nv):
    for i in range(nu): a=j*(nu+1)+i; f.append((a,a+1,a+nu+2,a+nu+1))
me=bpy.data.meshes.new('chair'); me.from_pydata(v,[],f); ch=finish(me,'chair','chair_red',None,True)
m=ch.modifiers.new('s','SOLIDIFY'); m.thickness=.05; m.offset=0; m=ch.modifiers.new('b','SUBSURF'); m.levels=1; m.render_levels=1; bake_mods(ch); groups['furn'].append(ch)
lathe((chx,chy-.01,.43),[(0,0),(.20,0),(.235,.02),(.24,.05),(.215,.075),(0,.085)],'chair_red',g,40)
# TV korpusi + konsol
box((W-.035,3.05,1.38),(.05,2.02,1.16),'black',g,.008)
box((W-.17,3.05,.36),(.34,3.4,.05),'cream',g,.008); box((W-.16,3.05,.24),(.30,3.34,.19),'veneer_dark',g,.006)
for i in range(3): box((W-.315,1.98+i*1.08,.24),(.008,1.04,.17),'veneer_red',g,.002)
lathe((W-.18,1.65,.385),[(0,0),(.05,0),(.075,.06),(.07,.15),(.035,.21),(.028,.25),(.036,.27),(.03,.27)],'ceramic',g)
for i,(w,h) in enumerate(((.26,.03),(.24,.025),(.2,.03))): box((W-.18,4.45,.40+i*.029),(w*.8,w,h),('book','cream','lacquer_red')[i],g,.003,2,('Z',.12*i))

# ================= HAMMOM =================
g='bath'
wz(0,-W,W,BY0-.0,BY1,1,'stone_floor',g); wz(2.5,-W,W,BY0,BY1,-1,'ceiling',g)
wx(-W,BY0,BY1,0,2.5,1,'stone',g); wx(W,BY0,BY1,0,2.5,-1,'stone',g); wy(BY1,-W,W,0,2.5,-1,'stone',g)
wy(BY0,-W,OX0,0,2.5,1,'cream',g); wy(BY0,OX1,W,0,2.5,1,'cream',g); wy(BY0,OX0,OX1,OZ,2.5,1,'cream',g)
box((-W+.02,7.62,1.55),(.03,1.9,1.15),'panel_dark',g,.006); 
for y in (6.65,8.59): box((-W+.02,y,1.55),(.045,.05,1.24),'brass',g,.004)
# vanna
tx,ty=-1.58,7.62
prof=[(0,.0),(.62,.0),(.70,.02),(.80,.16),(.90,.36),(1.0,.56),(1.02,.575),(1.0,.585),(.955,.575),(.90,.50),(.80,.26),(.68,.13),(.4,.10),(0,.095)]
lathe((tx,ty,0),prof,'tub',g,72,(.42,.86))
tube([(-.98,7.55,0),(-.98,7.55,.55),(-.98,7.55,.82),(-1.05,7.55,.90),(-1.20,7.55,.88),(-1.24,7.55,.82)],.016,'chrome',g)
box((-.98,7.55,.62),(.05,.16,.03),'chrome',g,.008); lathe((-.98,7.55,0),[(0,0),(.05,0),(.05,.012),(0,.012)],'chrome',g)
box((tx,7.25,.595),(.80,.17,.02),'oak',g,.005)
for i in range(3): lathe((tx-.2+.09*i,7.25,.606),[(0,0),(.022,0),(.022,.075),(.01,.085),(.01,.105),(0,.105)],('soap','ceramic','soap')[i],g,20)
# lavabo
box((0,9.03,.84),(1.96,.54,.05),'stone',g,.006); box((0,8.80,.77),(1.94,.03,.10),'veneer_red',g,.004)
for x in (-.94,.94): box((x,9.03,.40),(.045,.50,.82),'veneer_red',g,.004)
for i in range(11): box((0,8.80+i*.045,.24),(1.84,.022,.022),'oak',g,.003)
# rakovina: tosh ustidagi kosa
lathe((.0,9.03,.865),[(0,.02),(.70,.02),(.9,.05),(1,.115),(1.02,.12),(1.0,.12),(.86,.045),(.6,.012),(0,.010)][0:0] or [(.5,0),(.8,.0),(.93,.05),(1,.12),(.97,.123),(.88,.055),(.7,.025),(0,.02)],'ceramic',g,56,(.27,.18))
tube([(0,9.245,.865),(0,9.245,1.06),(0,9.20,1.12),(0,9.11,1.12),(0,9.08,1.07)],.012,'chrome',g)
for x in (-.1,.1): lathe((x,9.24,.865),[(0,0),(.018,0),(.015,.05),(.02,.055),(.02,.07),(0,.07)],'chrome',g,20)
# sochiqlar
for i in range(3): box((-.52,9.02,.295+i*.062),(.46-.01*i,.34,.058),'towel',g,.027,5)
for i in range(3): box((.45,9.02,.295+i*.062),(.46,.34-.01*i,.058),'towel',g,.027,5)
def roll(c,ax=.3):
    v=[];f=[];n=110
    for s in (-1,1):
        for i in range(n+1):
            a=i/n*2*math.pi*4; r=.012+.055*i/n; v.append((c[0]+r*math.cos(a), c[1]+s*ax/2, c[2]+r*math.sin(a)))
    for i in range(n): f.append((i,i+1,n+2+i,n+1+i))
    me=bpy.data.meshes.new('roll'); me.from_pydata(v,[],f); o=finish(me,'roll','towel',None,True); m=o.modifiers.new('s','SOLIDIFY'); m.thickness=.011; bake_mods(o); groups['bath'].append(o)
roll((-.72,9.02,.935)); roll((-.57,9.02,.935)); roll((-.645,9.02,1.058))
for i,(x,h) in enumerate(((.62,.13),(.70,.10),(.78,.13))): lathe((x,9.1,.865),[(0,0),(.026,0),(.026,h*.7),(.012,h*.8),(.012,h),(0,h)],('soap','ceramic','soap')[i],g,20)
# oyna ramkasi, bralar
box((0,BY1-.012,1.63),(1.30,.022,1.24),'brass',g,.004)
for x in (-.83,.83):
    box((x,BY1-.02,1.62),(.08,.04,.50),'brass',g,.006); lathe((x,BY1-.075,1.40),[(0,0),(.034,0),(.034,.44),(0,.44)],'sconce',g,24)
# dush
box((1.22,8.25,.03),(.06,2.10,.06),'stone',g,.005); wz(.012,1.25,W,7.2,BY1,1,'stone_floor',g)
box((1.86,7.2,.03),(1.28,.06,.06),'stone',g,.005)
rod((2.44,8.5,2.12),(2.05,8.5,2.12),.012,'chrome',g); lathe((2.0,8.5,2.07),[(0,0),(.14,0),(.14,.012),(.02,.03),(.015,.05),(0,.05)],'chrome',g,40)
rod((2.45,8.8,.9),(2.45,8.8,1.9),.010,'chrome',g); box((2.45,8.5,1.12),(.04,.24,.08),'chrome',g,.01)
tube([(2.44,8.8,.95),(2.36,8.86,.7),(2.38,8.80,.9),(2.41,8.8,1.66)],.007,'chrome',g); lathe((2.38,8.8,1.66),[(0,0),(.045,0),(.05,.02),(.015,.04),(0,.05)],'chrome',g,24)
rod((1.17,7.42,.95),(1.17,7.42,1.35),.011,'chrome',g); box((1.17,7.42,1.10),(.012,.05,.30),'towel',g,.004)
for x,y in ((-1.6,6.9),(-1.6,8.5),(0,7.2),(0,8.75),(1.85,8.3)):
    lathe((x,y,2.485),[(.058,.016),(.058,.004),(.05,0),(.042,.004)],'ceramic',g,24); lathe((x,y,2.492),[(0,0),(.042,0)],'downlight',g,24)
BDL=((-1.6,6.9),(-1.6,8.5),(0,7.2),(0,8.75),(1.85,8.3))

# ---------- pardalar ----------
def curtain(name,x0,x1,u0,folds):
    nx,nz=folds*14,16; v=[];f=[]
    for j in range(nz+1):
        t=j/nz; z=.02+t*2.55
        for i in range(nx+1):
            s=i/nx; ph=s*folds*2*math.pi
            amp=.052*(1-.25*t)*(1+.35*noise.noise(Vector((s*folds*.7,t*1.2,u0*9))))
            v.append((x0+(x1-x0)*s+.012*math.sin(ph*2)*(1-t), .30+amp*math.sin(ph+.5*noise.noise(Vector((s*5,t*1.5,1)))) , z))
    for j in range(nz):
        for i in range(nx): a=j*(nx+1)+i; f.append((a,a+1,a+nx+2,a+nx+1))
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f)
    uv0=me.uv_layers.new(name='UVMap'); uv=me.uv_layers.new(name='lm')
    for l in me.loops:
        k=l.vertex_index; s=(k%(nx+1))/nx; t=(k//(nx+1))/nz
        uv0.data[l.index].uv=(s*folds*.22,t*2.5); uv.data[l.index].uv=(u0+.01+s*.48, .01+t*.98)
    ob=finish(me,name,'curtain',None,True); return ob
curA=curtain('curtain_A',2.36,.62,0,15); curB=curtain('curtain_B',-2.42,-1.80,.5,6)

# ---------- chiroqlar ----------
LIGHTS={'lamp':[],'tv':[]}
def light(kind,typ,loc,energy,color,key,rot=(0,0,0),size=.05,sy=None,**k):
    d=bpy.data.lights.new('l',typ); d.energy=energy; d.color=color
    if typ=='AREA': d.size=size; 
    if sy: d.shape='RECTANGLE'; d.size_y=sy
    if typ in('POINT','SPOT'): d.shadow_soft_size=size
    for a,b in k.items(): setattr(d,a,b)
    o=bpy.data.objects.new('l',d); o.location=loc; o.rotation_euler=rot; sc.collection.objects.link(o); LIGHTS[key].append(o); return o
WARM=(1,.72,.42); CO=(1,.80,.55)
def strip(x0,x1,y0,y1,z,e):
    light(0,'AREA',((x0+x1)/2,(y0+y1)/2,z),e,CO,'lamp',(math.pi,0,0),max(x1-x0,.05),max(y1-y0,.05))
strip(cx0-gp+.03,cx0-gp+.08,cy0,cy1,2.685,20); strip(cx1+gp-.08,cx1+gp-.03,cy0,cy1,2.685,20)
strip(cx0,cx1,cy0-gp+.03,cy0-gp+.08,2.685,14); strip(cx0,cx1,cy1+gp-.08,cy1+gp-.03,2.685,14)
for i in range(3):   # panel LED: pastga/yuqoriga
    z=1.12+i*.40+.012
    light(0,'AREA',(-W+.155,(hy0+hy1)/2,z),7.5,(1,.62,.26),'lamp',(0,math.radians(90),0),.02,hy1-hy0-.22)
for x,y in DL: light(0,'SPOT',(x,y,2.57),26,CO,'lamp',size=.03,spot_size=math.radians(82),spot_blend=.9)
for x,y in BDL: light(0,'SPOT',(x,y,2.47),34,CO,'lamp',size=.03,spot_size=math.radians(95),spot_blend=.9)
for y in (1.40,4.46): light(0,'POINT',(-2.30,y,.88),5.5,WARM,'lamp',size=.04)
light(0,'POINT',(dx0-.45,dy0-.08,1.12),4,WARM,'lamp',size=.04)
light(0,'AREA',(W-.08,3.05,1.38),26,(.16,.45,1),'tv',(0,math.radians(90),0),1.05,1.85)

# ---------- UV ----------
def select(obs,act=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=act or obs[0]
def boxuv(ob):
    me=ob.data
    if 'UVMap' in me.uv_layers: return
    uv=me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n=p.normal; ax=max(range(3),key=lambda i:abs(n[i]))
        for li in p.loop_indices:
            c=me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (c.y,c.z) if ax==0 else ((c.x,c.z) if ax==1 else (c.x,c.y))
JO={}
for gn,obs in groups.items():
    for o in obs:
        boxuv(o)
        if 'lm' not in o.data.uv_layers: o.data.uv_layers.new(name='lm')
        o.data.uv_layers.active=o.data.uv_layers['lm']
    flat=[o for o in obs]
    for o in flat:
        # UVMap birinchi qatlam bo'lsin
        if o.data.uv_layers[0].name!='UVMap':
            me=o.data; n=len(me.loops)*2; a=np.empty(n,'f'); b=np.empty(n,'f'); me.uv_layers['lm'].data.foreach_get('uv',a); me.uv_layers['UVMap'].data.foreach_get('uv',b)
            me.uv_layers.remove(me.uv_layers['lm']); me.uv_layers.new(name='lm'); me.uv_layers['lm'].data.foreach_set('uv',a)
            me.uv_layers.active=me.uv_layers['lm']
    select(flat); bpy.ops.object.join(); ob=bpy.context.view_layer.objects.active; ob.name=gn; JO[gn]=ob
    ob.data.uv_layers.active=ob.data.uv_layers['lm']
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.0015,area_weight=.3,correct_aspect=True,scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT'); print(gn,len(ob.data.vertices),'verts',flush=True)

# ---------- eksport ----------
allobs=list(JO.values())+[curA,curB]
select(allobs)
bpy.ops.export_scene.gltf(filepath=OUT+'/room.glb',use_selection=True,export_format='GLB',export_materials='EXPORT',export_image_format='NONE',export_yup=True,export_animations=False)

# ---------- bake ----------
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.max_bounces=7; cy.diffuse_bounces=6; cy.caustics_reflective=False; cy.caustics_refractive=False; cy.sample_clamp_indirect=6; cy.use_denoising=False
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; bg=next(n for n in wd.node_tree.nodes if n.type=='BACKGROUND')
def state(s):
    for k,ls in LIGHTS.items():
        for o in ls: o.hide_render=(k!=s)
    for n,(c,st) in EMIT.items():
        m=bpy.data.materials.get(n); p=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'); p.inputs['Emission Strength'].default_value=st if s=='lamp' else 0
    bg.inputs[0].default_value=(.12,.24,.72,1); bg.inputs[1].default_value={'night':1.1,'lamp':0.0,'tv':0}[s]
sc.render.bake.use_pass_direct=True; sc.render.bake.use_pass_indirect=True; sc.render.bake.use_pass_color=False; sc.render.bake.margin=6; sc.render.bake.margin_type='EXTEND'
def bake(name,obs,size,s):
    im=bpy.data.images.new(name+s,size,size,float_buffer=True,alpha=False)
    for m in bpy.data.materials:
        if m.use_nodes and 'BAKE' in m.node_tree.nodes: m.node_tree.nodes['BAKE'].image=im; m.node_tree.nodes.active=m.node_tree.nodes['BAKE']
    for o in obs: o.data.uv_layers.active=o.data.uv_layers['lm']; 
    select(obs); state(s); bpy.ops.object.bake(type='DIFFUSE')
    a=np.empty(size*size*4,'f'); im.pixels.foreach_get(a); np.save(f'{OUT}/_{name}_{s}.npy',a.reshape(size,size,4)[...,:3]); print('baked',name,s,flush=True)
K=4 if QUICK else 1
for s in ('lamp','night','tv'):
    for n,ob in JO.items(): bake(n,[ob],(2048 if s=='lamp' else 1024)//K,s)
    bake('curtain',[curA,curB],1024//K,s)
# ---------- env (aks) panoramalar ----------
state('lamp'); bg.inputs[1].default_value=.8
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; cam.type='PANO'
try: cam.panorama_type='EQUIRECTANGULAR'
except Exception: cam.cycles.panorama_type='EQUIRECTANGULAR'
sc.render.resolution_x=1024; sc.render.resolution_y=512; cy.samples=max(16,SPP); cy.use_denoising=not QUICK
sc.render.image_settings.file_format='HDR'
for n,p in (('env_room',(.6,3.4,1.45)),('env_bath',(.1,7.8,1.45))):
    co.location=p; co.rotation_euler=(math.radians(90),0,0); sc.render.filepath=f'{OUT}/{n}.hdr'; bpy.ops.render.render(write_still=True)
# tekshiruv kadri
cam.type='PERSP'; cam.lens=20; co.location=(1.9,5.6,1.6); co.rotation_euler=(Vector((-1.2,1.6,.7))-co.location).to_track_quat('-Z','Y').to_euler()
sc.render.image_settings.file_format='PNG'; sc.view_settings.view_transform='AgX'; sc.render.filepath=OUT+'/_check.png'; bpy.ops.render.render(write_still=True)
