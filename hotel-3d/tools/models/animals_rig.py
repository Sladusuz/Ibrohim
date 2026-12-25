"""Hayvonlar uchun models.py hook'i (manifestda "hook":"animals_rig").
prepare(bpy,e): import'dan keyin - rig/yurish animatsiyasi yasash, meshni yengillashtirish, kesish.
export_args(e): glTF eksport sozlamalari.  post(e,path): animatsiya nomlari va alphaMode'ni to'g'rilash.
Barcha o'lchamlar manba modelining birligida; hayvon yurishi joyida (root motion yo'q)."""
import math, json, struct, re
import bmesh
from mathutils import Matrix, Vector

def smooth(x): x = min(1.0, max(0.0, x)); return x * x * (3 - 2 * x)

# ---------------- umumiy yordamchilar ----------------
def meshes(bpy): return [o for o in bpy.context.scene.objects if o.type == 'MESH']
def tri_count(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def merge_and_decimate(bpy, target, dist=1e-4):
    ms = meshes(bpy); total = sum(tri_count(o) for o in ms)
    for o in ms:
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * dist)
        bm.to_mesh(o.data); bm.free()
    total = sum(tri_count(o) for o in ms)
    if total <= target: return
    for o in ms:
        bpy.context.view_layer.objects.active = o
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = target / total; m.use_collapse_triangulate = True
        while o.modifiers[0].name != m.name: bpy.ops.object.modifier_move_up(modifier=m.name)
        bpy.ops.object.modifier_apply(modifier=m.name)

def freeze(bpy):
    """Mesh transformlarini ma'lumotga yozadi, ierarxiyani olib tashlaydi (statik modellar uchun)."""
    ms = meshes(bpy)
    for o in ms:
        if o.data.users > 1: o.data = o.data.copy()
        mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_world = Matrix()
        o.modifiers.clear()
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH': bpy.data.objects.remove(o)
    return ms

def push_nla(arm, action, name):
    ad = arm.animation_data or arm.animation_data_create()
    slot = ad.action_slot
    tr = ad.nla_tracks.new(); tr.name = name
    st = tr.strips.new(name, int(action.frame_range[0]), action)
    if slot and hasattr(st, 'action_slot'): st.action_slot = slot
    ad.action = None

# ---------------- suzuvchi qushlar: suv chizig'idan pastini kesish ----------------
def cut_below(bpy, frac):
    ms = freeze(bpy)
    zs = [v.co.z for o in ms for v in o.data.vertices]; z0 = min(zs) + frac * (max(zs) - min(zs))
    for o in ms:
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z0), plane_no=(0, 0, 1), clear_inner=True)
        bm.to_mesh(o.data); bm.free()
    for o in list(ms):
        if not o.data.polygons: bpy.data.objects.remove(o)

# ---------------- suyakni dunyo o'qlarida burish ----------------
class Poser:
    def __init__(self, bpy, arm):
        self.bpy, self.arm = bpy, arm
        bpy.context.view_layer.update()
        self.basis = {pb.name: pb.matrix_basis.copy() for pb in arm.pose.bones}
        self.world = {pb.name: arm.matrix_world @ pb.matrix for pb in arm.pose.bones}
        self.prev = {}
    def reset(self):
        for pb in self.arm.pose.bones: pb.matrix_basis = self.basis[pb.name].copy()
        self.bpy.context.view_layer.update()
    def set(self, name, rot=None, move=None):
        """rot: dunyo o'qlaridagi 3x3 burilish (asos holatga nisbatan, absolyut), move: dunyo siljishi."""
        pb = self.arm.pose.bones[name]
        cur = self.arm.matrix_world @ pb.matrix
        h = cur.translation + (move or Vector((0, 0, 0)))
        if rot is None: M = cur.copy(); M.translation = h
        else:
            M = (rot.to_4x4() @ self.world[name].to_3x3().to_4x4()); M.translation = h
        pb.matrix = self.arm.matrix_world.inverted() @ M
        self.bpy.context.view_layer.update()
    def head(self, name): return (self.arm.matrix_world @ self.arm.pose.bones[name].matrix).translation
    def key(self, frame):
        for pb in self.arm.pose.bones:
            q = pb.matrix_basis.to_quaternion()
            if pb.name in self.prev and q.dot(self.prev[pb.name]) < 0: q.negate()
            self.prev[pb.name] = q.copy()
            pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = q
            for p in ('location', 'rotation_quaternion', 'scale'): pb.keyframe_insert(p, frame=frame)

def new_action(bpy, arm, name):
    a = bpy.data.actions.new(name)
    ad = arm.animation_data or arm.animation_data_create(); ad.action = a
    return a

# ---------------- it: yurish sikli (oldingi/orqa oyoqlar uchun IK) ----------------
def xz(v): return Vector((v.x, v.z))
def ang(a, b): d = b - a; return math.atan2(d.y, d.x)
def ik2(S, C, l1, l2, sign):
    d = C - S; L = d.length; L = min(max(L, abs(l1 - l2) * 1.001), (l1 + l2) * 0.9995)
    a = math.acos(max(-1, min(1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L))))
    t1 = math.atan2(d.y, d.x) + sign * a
    E = S + Vector((math.cos(t1), math.sin(t1))) * l1
    return t1, ang(E, S + d.normalized() * L)
def yrot(dth): return Matrix.Rotation(-dth, 3, 'Y')   # x-z tekisligida soat miliga teskari (dth>0)

def dog_walk(bpy, e):
    """German Shepherd (c421cc55) skeleti uchun: it +X ga qaragan."""
    sc = bpy.context.scene
    arm = next(o for o in sc.objects if o.type == 'ARMATURE')
    bones = {re.sub(r'_\d+$', '', b.name): b.name for b in arm.pose.bones}
    n = lambda k: bones[k]
    ad = arm.animation_data
    idle = ad.nla_tracks[0].strips[0].action
    # Manba "idle" klipi suyaklarning faqat bir qismini kalitlaydi; qolganlari bind holatiga qaytib qolmasligi uchun
    # hamma suyak bo'yicha qayta "pishiriladi".
    i0, i1 = (int(round(x)) for x in idle.frame_range)
    frames = []
    for f in range(i0, i1 + 1):
        sc.frame_set(f); frames.append({pb.name: pb.matrix_basis.copy() for pb in arm.pose.bones})
    base = frames[0]
    ad.action = None
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    baked = new_action(bpy, arm, 'idle'); prev = {}
    for f, pose in enumerate(frames):
        for pb in arm.pose.bones:
            loc, q, sca = pose[pb.name].decompose()
            if pb.name in prev and q.dot(prev[pb.name]) < 0: q.negate()
            prev[pb.name] = q; pb.rotation_mode = 'QUATERNION'
            pb.location, pb.rotation_quaternion, pb.scale = loc, q, sca
            for p_ in ('location', 'rotation_quaternion', 'scale'): pb.keyframe_insert(p_, frame=f)
    bpy.data.actions.remove(idle)
    push_nla(arm, baked, 'idle')
    for t in ad.nla_tracks: t.mute = True
    for pb in arm.pose.bones: pb.matrix_basis = base[pb.name]
    P = Poser(bpy, arm)
    W = {k: xz(P.world[n(k)].translation) for k in bones}
    legs = []
    T, beta, S = 24, 0.64, 0.17
    for side, ph_front, ph_rear in (('L', 0.25, 0.0), ('R', 0.75, 0.5)):
        legs.append(dict(front=True, ph=ph_front, up=f'front_thigh.{side}', lo=f'front_shin.{side}', ft=f'front_foot.{side}', toe=f'front_toe.{side}', sh=f'shoulder.{side}', x0=0.128, h=0.038, flex=-1.0, swing=1.5))
        legs.append(dict(front=False, ph=ph_rear, up=f'thigh.{side}', lo=f'shin.{side}', ft=f'foot.{side}', toe=f'toe.{side}', sh=None, x0=-0.190, h=0.032, flex=-0.62, swing=0))
    for L in legs:
        U, E, C, Pw = W[L['up']], W[L['lo']], W[L['ft']], W[L['toe']]
        L['l1'], L['l2'], L['l3'] = (E - U).length, (C - E).length, (Pw - C).length
        L['t1'], L['t2'], L['t3'] = ang(U, E), ang(E, C), ang(C, Pw)
        cr = (C - U).x * (E - U).y - (C - U).y * (E - U).x
        L['sign'] = 1 if cr > 0 else -1
        L['z0'] = Pw.y
        L['phi0'] = math.atan2(Pw.x - U.x, U.y - Pw.y)
    a = new_action(bpy, arm, 'walk')
    over = 0.0
    for f in range(T + 1):
        t = (f % T) / T
        P.reset()
        P.set(n('spine.004'), move=Vector((0, 0, -0.009 + 0.0035 * math.sin(4 * math.pi * t))))
        P.set(n('spine.003'), rot=Matrix.Rotation(0.10 * math.sin(2 * math.pi * t), 3, 'Z'))
        P.set(n('spine.009'), rot=yrot(0.035 * math.sin(4 * math.pi * t + 0.8) - 0.03))
        for L in legs:
            p = (t + L['ph']) % 1.0
            if p < beta:
                u = p / beta; q = 0.0
                x = L['x0'] + S / 2 - S * u; z = L['z0']
                flex = -0.22 * smooth((u - 0.7) / 0.3); toe = 0.0
            else:
                q = (p - beta) / (1 - beta)
                x = L['x0'] - S / 2 + S * smooth(q); z = L['z0'] + L['h'] * math.sin(math.pi * q)
                flex = -0.22 * (1 - smooth(q / 0.35)) + L['flex'] * math.sin(math.pi * min(1, q * 1.08))
                toe = -0.55 * math.sin(math.pi * q)
            if L['sh']:   # kurak suyagi oldinga-orqaga
                P.set(n(L['sh']), rot=yrot(max(-0.24, min(0.24, (x - L['x0']) * 2.4))))
            U = xz(P.head(n(L['up'])))
            paw = Vector((x, z))
            phi = math.atan2(x - U.x, U.y - z) - L['phi0']
            t3 = L['t3'] + (0.55 if L['front'] else 0.35) * phi + flex
            C = paw - Vector((math.cos(t3), math.sin(t3))) * L['l3']
            over = max(over, (C - U).length - (L['l1'] + L['l2']))
            t1, t2 = ik2(U, C, L['l1'], L['l2'], L['sign'])
            P.set(n(L['up']), rot=yrot(t1 - L['t1']))
            P.set(n(L['lo']), rot=yrot(t2 - L['t2']))
            P.set(n(L['ft']), rot=yrot(t3 - L['t3']))
            P.set(n(L['toe']), rot=yrot(toe))
        P.key(f)
    push_nla(arm, a, 'walk')
    for t_ in ad.nla_tracks: t_.mute = False
    for pb in arm.pose.bones: pb.matrix_basis = base[pb.name]
    sc.frame_set(0)
    e['_stride_speed'] = S / (beta * T / 24)   # manba birligi/s
    print(f"dog_walk: max IK overreach {over:.4f}, stride speed (source units/s) {e['_stride_speed']:.3f}")

# ---------------- kaptar: skelet + yurish / cho'qish / atrofga qarash ----------------
def pigeon_rig(bpy, e):
    """e3ee0255 kaptari (+X ga qaragan) uchun qo'lda skelet."""
    sc = bpy.context.scene
    ms = freeze(bpy)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    xs = [v.co.x for v in o.data.vertices]; ys = [v.co.y for v in o.data.vertices]; zs = [v.co.z for v in o.data.vertices]
    # o'lchov nuqtalari model koordinatalarida (uzunlik 48.75, balandlik 41.5 birlik)
    ref = Vector((-279.06, 0, 15.01)); yc = (min(ys) + max(ys)) / 2
    off = Vector((min(xs), 0, min(zs))) - ref
    V = lambda x, z, y=0.0: Vector((x + off.x, yc + y, z + off.z))
    ad = bpy.data.armatures.new('pigeon'); arm = bpy.data.objects.new('pigeon_rig', ad); sc.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    def bone(name, h, t, parent=None):
        b = ad.edit_bones.new(name); b.head = h; b.tail = t
        if parent: b.parent = ad.edit_bones[parent]
    bone('base', V(-253, 15), V(-253, 20))
    bone('body', V(-253, 24), V(-243, 40), 'base')
    bone('neck', V(-242.5, 41), V(-238.5, 49), 'body')
    bone('head', V(-238.5, 49), V(-232, 51), 'neck')
    for s, sg in (('L', 1), ('R', -1)):
        bone(f'leg.{s}', V(-254.0, 22.5, sg * 3), V(-251.0, 17.2, sg * 3), 'base')
        bone(f'foot.{s}', V(-251.0, 17.2, sg * 3), V(-245.0, 15.8, sg * 3), f'leg.{s}')
    bpy.ops.object.mode_set(mode='OBJECT')
    groups = {b: o.vertex_groups.new(name=b) for b in ('body', 'neck', 'head', 'leg.L', 'leg.R', 'foot.L', 'foot.R')}
    H, A = Vector((-254.0, 22.5)), Vector((-251.0, 17.2))
    for v in o.data.vertices:
        x, y, z = v.co.x - off.x, v.co.y - yc, v.co.z - off.z
        s = 'L' if y > 0 else 'R'; w = {}
        p = Vector((x, z)); tt = max(0, min(1, (p - H).dot(A - H) / (A - H).length_squared)); d = (p - (H + (A - H) * tt)).length
        if z < 17.6 and x > -258: w[f'foot.{s}'] = 1.0
        elif z < 21.8 and d < 3.0:
            k = smooth((21.8 - z) / 2.0); f = smooth((19.0 - z) / 1.4)
            w[f'foot.{s}'] = k * f; w[f'leg.{s}'] = k * (1 - f)
        # bo'yin va bosh
        if z > 34 and x > -254:
            along = (p - Vector((-243.5, 40))).dot(Vector((0.447, 0.894)))
            nk = smooth((along + 2.5) / 6.0); hd = smooth((along - 6.0) / 4.0)
            w['head'] = hd; w['neck'] = max(0, nk - hd)
        rest = 1 - sum(w.values())
        if rest > 1e-4: w['body'] = rest
        for b, val in w.items():
            if val > 1e-4: groups[b].add([v.index], val, 'REPLACE')
    mod = o.modifiers.new('arm', 'ARMATURE'); mod.object = arm; o.parent = arm
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
    X = lambda a: yrot(a)     # a>0: tumshuq yuqoriga
    U = Vector
    P = Poser(bpy, arm)
    def legs(t, S, lift, beta=0.66):
        for s, ph in (('L', 0.0), ('R', 0.5)):
            p = (t + ph) % 1.0
            if p < beta: dx = S / 2 - S * p / beta; dz = 0
            else: q = (p - beta) / (1 - beta); dx = -S / 2 + S * smooth(q); dz = lift * math.sin(math.pi * q)
            th = math.asin(max(-0.9, min(0.9, dx / 6.1)))
            # oyoq sondan buriladi: uchi dx ga siljiydi, balandlik saqlanadi
            v = A - H; nv = Vector((v.x * math.cos(th) - v.y * math.sin(th), v.x * math.sin(th) + v.y * math.cos(th)))
            P.set(f'leg.{s}', rot=yrot(th), move=U((0, 0, dz + v.y - nv.y)))
            P.set(f'foot.{s}', rot=yrot(-0.5 * math.sin(math.pi * q) if p >= beta else 0.0))
    def clip(name, N, fn):
        a = new_action(bpy, arm, name); P.prev = {}
        for f in range(N + 1):
            P.reset(); fn((f % N) / N); P.key(f)
        push_nla(arm, a, name)
    # yurish: 2 qadam = 0.5 s; bosh har qadamda "qotib turadi" va oldinga otiladi
    T, S, beta = 12, 9.0, 0.66
    speed = S / (beta * T / 24)
    def walk(t):
        u = (t * 2) % 1.0; Ah = speed * (T / 24) / 2 * 0.72
        hx = Ah / 2 - Ah * u / 0.72 if u < 0.72 else -Ah / 2 + Ah * smooth((u - 0.72) / 0.28)
        bob = 0.5 * math.sin(4 * math.pi * t)
        P.set('body', rot=X(-0.04), move=U((0, 0, bob)))
        P.set('neck', move=U((hx * 0.55, 0, 0)))
        P.set('head', move=U((hx * 0.45, 0, -bob * 0.5)))
        legs(t, S, 2.6)
    clip('walk', T, walk)
    def key(t, K):
        for (a, va), (b, vb) in zip(K, K[1:]):
            if a <= t <= b: return va + (vb - va) * smooth((t - a) / (b - a))
        return K[-1][1]
    def peck(t):
        tilt = key(t, [(0, 0), (.12, 0), (.24, .62), (.30, .80), (.36, .62), (.42, .82), (.48, .62), (.56, .78), (.62, .6), (.78, 0), (1, 0)])
        dip = key(t, [(0, 0), (.14, 0), (.24, .45), (.30, .95), (.36, .45), (.42, 1.0), (.48, .45), (.56, .9), (.62, .4), (.76, 0), (1, 0)])
        P.set('body', rot=X(-tilt * 0.75))
        P.set('neck', rot=X(-tilt * 0.75 - dip * 0.85))
        P.set('head', rot=X(-tilt * 0.6 - dip * 0.75))
    clip('peck', 56, peck)
    def look(t):
        yaw = key(t, [(0, 0), (.14, 0), (.18, .9), (.36, .9), (.40, .25), (.52, .25), (.56, -.85), (.78, -.85), (.82, 0), (1, 0)])
        P.set('neck', rot=Matrix.Rotation(yaw * 0.4, 3, 'Z'))
        P.set('head', rot=Matrix.Rotation(yaw, 3, 'Z'))
    clip('idle', 96, look)
    for pb in arm.pose.bones: pb.matrix_basis = Matrix()
    sc.frame_set(0)
    e['_stride_speed'] = speed
    print(f'pigeon_rig: stride speed (source units/s) {speed:.2f}')

# ---------------- ot: morph (shape key) animatsiyasi - yengillashtirish va siyraklashtirish ----------------
def morph_reduce(bpy, e):
    sc = bpy.context.scene
    o = max(meshes(bpy), key=tri_count)
    kb = o.data.shape_keys.key_blocks
    act = o.data.shape_keys.animation_data.action or o.data.shape_keys.animation_data.nla_tracks[0].strips[0].action
    f0, f1 = (int(round(x)) for x in act.frame_range)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * 1e-5)
    bm.to_mesh(o.data); bm.free()
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    ratio = e.get('tris', 14000) / tri_count(o)
    if ratio < 1:
        o.active_shape_key_index = 0
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='VERT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.decimate(ratio=ratio); bpy.ops.object.mode_set(mode='OBJECT')
    kb = o.data.shape_keys.key_blocks
    n = len(o.data.vertices)
    def sample(f):
        sc.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
        ev = o.evaluated_get(dg); me = ev.to_mesh(); co = [v.co.copy() for v in me.vertices]; ev.to_mesh_clear(); assert len(co) == n; return co
    step = e.get('morph_step', 2)
    period = f1 - f0
    last = sample(f1); first = sample(f0)
    loop_err = max((a - b).length for a, b in zip(first, last)) / max(o.dimensions)
    if loop_err > 0.01: period += 1
    frames = [f0 + round(period * i / round(period / step)) for i in range(round(period / step))]
    S = [sample(f) for f in frames]
    o.shape_key_clear()
    o.data.vertices.foreach_set('co', [c for v in S[0] for c in v])
    o.shape_key_add(name='Basis', from_mix=False)
    for i, co in enumerate(S[1:], 1):
        k = o.shape_key_add(name=f'p{i:02d}', from_mix=False); k.data.foreach_set('co', [c for v in co for c in v])
    keys = o.data.shape_keys
    keys.animation_data_create(); a = bpy.data.actions.new(e.get('clip', 'trot')); keys.animation_data.action = a
    times = [f - f0 for f in frames] + [period]
    for i in range(1, len(frames)):
        kbk = keys.key_blocks[i]
        for j, t in enumerate(times):
            kbk.value = 1.0 if j == i else 0.0; kbk.keyframe_insert('value', frame=t)
    push_nla(keys, a, e.get('clip', 'trot'))
    # tuyoqlar yer ostiga kirmasligi uchun o'lchov eng past kadrda olinadi
    low = {t: min(v.z for v in co) for t, co in zip(times, S)}
    sc.frame_set(min(low, key=low.get))
    print(f'morph_reduce: {n} verts, {len(frames)} poses, period {period / 24:.3f}s, loop_err {loop_err:.4f}')

# ---------------- hook ----------------
def prepare(bpy, e):
    sc = bpy.context.scene
    # sahnadagi keraksiz chiroq/kamera obyektlari
    for o in list(sc.objects):
        if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o)
    if e.get('waterline') is not None: cut_below(bpy, e['waterline'])
    if e.get('keep_clips'):
        kc = re.compile(e['keep_clips'])
        owners = [o for o in sc.objects if o.animation_data]
        for o in owners:
            ad = o.animation_data
            if ad.action and not kc.search(ad.action.name): ad.action = None
            for t in list(ad.nla_tracks):
                if not kc.search(t.name): ad.nla_tracks.remove(t)
        for a in list(bpy.data.actions):
            if not kc.search(a.name): bpy.data.actions.remove(a)
        for o in owners:
            ad = o.animation_data
            if ad.nla_tracks and not ad.action:
                st = ad.nla_tracks[0].strips[0]; ad.action = st.action
                if st.action_slot: ad.action_slot = st.action_slot
    rig = e.get('rig')
    if rig == 'dog_walk':
        merge_and_decimate(bpy, e.get('tris', 14000)); dog_walk(bpy, e)
    elif rig == 'pigeon': pigeon_rig(bpy, e)
    elif rig == 'morph': morph_reduce(bpy, e)
    elif e.get('anim') and e.get('merge'): merge_and_decimate(bpy, e.get('tris', 14000))
    if e.get('pitch'):   # yon o'q atrofida og'dirish (burni pastga: musbat), -Y ga qaragan model uchun
        R = Matrix.Rotation(math.radians(e['pitch']), 4, 'X')
        for o in [o for o in sc.objects if o.parent is None]: o.matrix_world = R @ o.matrix_world
        bpy.context.view_layer.update()
    if e.get('frame') is not None: sc.frame_set(e['frame'])
    bpy.context.view_layer.update()

def export_args(e):
    if not e.get('anim'): return {}
    a = dict(export_optimize_animation_size=True, export_frame_step=e.get('step', 1), export_force_sampling=True,
             export_optimize_animation_keep_anim_armature=False, export_def_bones=False, export_rest_position_armature=False)
    if e.get('rig') == 'morph': a.update(export_morph_normal=True, export_morph_tangent=False, export_optimize_animation_size=False)
    return a

def post(e, path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); rest = b[20 + n:]
    for a in j.get('animations', []):
        for pat, new in (e.get('rename') or {}).items():
            if re.search(pat, a.get('name', '')): a['name'] = new; break
    for m in j.get('materials', []):
        if m.get('alphaMode') == 'BLEND' and not (e.get('keep_blend') and re.search(e['keep_blend'], m.get('name', ''))):
            m['alphaMode'] = 'MASK'; m['alphaCutoff'] = 0.45
    js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest
    open(path, 'wb').write(out)
    print(f"{e['id']}: animatsiyalar {[a.get('name') for a in j.get('animations', [])]}")
