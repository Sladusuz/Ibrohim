"""Xona kutubxonasi (Blender bpy). Bitta xona = bitta python fayl: tools/rooms/<id>.py
    python tools/rooms/<id>.py <bakeDir> [spp] [--preview] [--cam a,b] [--state lamp|night|tv|all] [--res 960x600] [--threads 2]
Full API guide: tools/rooms/README.md
Blender axes: x = width (centred), y = depth (window wall at y=0, interior toward +y), z = up.
three.js: (x, z, -y).  Rooms are written to public/rooms/<id>/."""
import sys, os, json, math, random, re, time, struct, hashlib, subprocess, shutil, argparse
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix, noise

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
ROOT = os.path.dirname(TOOLS)
sys.path.insert(0, TOOLS)
T0 = time.time()


def log(*a):
    print(f'[room {time.time() - T0:6.1f}s]', *a, flush=True)


# ---------------------------------------------------------------- colour helpers
def _s2l(a):
    a = np.asarray(a, np.float32)
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def _l2s(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)


def kelvin(k):
    """Approximate linear RGB of a black body, max channel = 1."""
    t = k / 100.0
    r = 255 if t <= 66 else 329.698727446 * (t - 60) ** -.1332047592
    g = 99.4708025861 * math.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * (t - 60) ** -.0755148492
    b = 255 if t >= 66 else (0 if t <= 19 else 138.5177312231 * math.log(t - 10) - 305.0447927307)
    c = _s2l(np.clip([r, g, b], 0, 255) / 255.0)
    return tuple(float(v) for v in c / c.max())


def color(c):
    """'#rrggbb' (sRGB), '3000K', or a linear (r,g,b) tuple -> linear (r,g,b)."""
    if isinstance(c, str):
        if c.startswith('#'):
            return tuple(float(v) for v in _s2l([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]))
        if c[-1] in 'kK':
            return kelvin(float(c[:-1]))
        raise ValueError('bad colour ' + c)
    return tuple(float(v) for v in c[:3])


def t3(p):
    """Blender point -> three.js point."""
    return [round(float(p[0]), 4), round(float(p[2]), 4), round(float(-p[1]), 4)]


class Room:
    def __init__(self, id, width, depth, height, exposure=1.0, tonemap='neutral', seed=4, fov=62, night=(6.0, .9), curtain=.5, wb='4300K', argv=None):
        ap = argparse.ArgumentParser()
        ap.add_argument('bake_dir')
        ap.add_argument('spp', nargs='?', type=int, default=None)
        ap.add_argument('--preview', action='store_true')
        ap.add_argument('--cam', default=None, help='comma separated camera names for --preview')
        ap.add_argument('--state', default='lamp', help='preview state: lamp|night|tv|all')
        ap.add_argument('--res', default='960x600')
        ap.add_argument('--threads', type=int, default=int(os.environ.get('ROOM_THREADS', 2)))
        ap.add_argument('--out', default=None, help='output folder (default public/rooms/<id>)')
        a = ap.parse_args(argv)
        self.args = a
        self.id, self.W, self.D, self.H = id, float(width), float(depth), float(height)
        self.spp = a.spp if a.spp is not None else (32 if a.preview else 64)
        self.draft = self.spp < 16
        self.exposure, self.tonemap, self.fov, self.night, self.curtain_default = exposure, tonemap, fov, list(night), curtain
        w = np.array(color(wb))
        self._wb = w / float(w @ [.2126, .7152, .0722])     # white balance: light of this colour looks white
        self.bake_dir = os.path.abspath(a.bake_dir)
        self.out = os.path.abspath(a.out or os.path.join(ROOT, 'public', 'rooms', id))
        os.makedirs(self.bake_dir, exist_ok=True)
        random.seed(seed)
        np.random.seed(seed)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.sc = bpy.context.scene
        sc = self.sc
        sc.render.engine = 'CYCLES'
        sc.cycles.device = 'CPU'
        sc.render.threads_mode = 'FIXED'
        sc.render.threads = a.threads
        self._mats = {}      # material name -> info
        self._objs = []      # our mesh objects
        self._lights = {'lamp': [], 'tv': []}
        self._cams = {}
        self._props = {}     # id -> template object
        self._manifest = None
        self.used_props = {}
        self.used_materials = set()
        self.meta = dict(spots=[], walk=None, solids=[], hotspots=[], doors=[], tv=[], mirrors=[], curtains=[], window=None, probes=[])
        self._n = 0

    def lightcolor(self, col):
        c = np.array(color(col)) / self._wb
        return tuple(float(v) for v in c / c.max())

    # ================================================================ materials
    def _new_mat(self, name, kind='std', tile=None, rotate=0, extras=None):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        info = dict(m=m, kind=kind, tile=tile, rotate=rotate, emit=None, group=None)
        self._mats[m.name] = info
        if kind != 'std':
            m['kind'] = kind
        for k, v in (extras or {}).items():
            m[k] = v
        return m

    @staticmethod
    def _bsdf(m):
        return next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')

    def _set(self, p, names, value):
        for n in names:
            if n in p.inputs:
                p.inputs[n].default_value = value
                return

    def plain(self, name, col, rough=.5, metal=0.0, coat=0.0, coat_rough=.05, spec=.5, sheen=0.0):
        """Solid colour PBR material."""
        if name in self._mats:
            return self._mats[name]['m']
        m = self._new_mat(name)
        p = self._bsdf(m)
        c = color(col)
        p.inputs['Base Color'].default_value = (*c, 1)
        p.inputs['Roughness'].default_value = rough
        p.inputs['Metallic'].default_value = metal
        self._set(p, ['Specular IOR Level', 'Specular'], spec)
        if coat:
            self._set(p, ['Coat Weight', 'Clearcoat'], coat)
            self._set(p, ['Coat Roughness', 'Clearcoat Roughness'], coat_rough)
        if sheen:
            self._set(p, ['Sheen Weight', 'Sheen'], sheen)
        return m

    def metal(self, name, kind='chrome', rough=None):
        """chrome|steel|brass|gold|bronze|black|copper or a colour."""
        P = dict(chrome=((.82, .83, .85), .08), steel=((.56, .57, .58), .32), brass=((.78, .57, .28), .26),
                 gold=((1.0, .72, .32), .18), bronze=((.30, .19, .10), .33), black=((.018, .018, .02), .36), copper=((.93, .55, .42), .25))
        c, r = P.get(kind, (None, .25))
        return self.plain(name, c or color(kind), rough=r if rough is None else rough, metal=1.0)

    def _img(self, path, data=False):
        im = bpy.data.images.load(path, check_existing=True)
        if data:
            im.colorspace_settings.name = 'Non-Color'
        return im

    def _tex_nodes(self, m, base=None, orm=None, normal=None, normal_strength=1.0):
        nt = m.node_tree
        p = self._bsdf(m)

        def node(img, y):
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = img
            t.location = (-600, y)
            return t
        if base is not None:
            nt.links.new(node(base, 300).outputs['Color'], p.inputs['Base Color'])
        if orm is not None:
            s = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(node(orm, 0).outputs['Color'], s.inputs['Color'])
            nt.links.new(s.outputs['Green'], p.inputs['Roughness'])
            nt.links.new(s.outputs['Blue'], p.inputs['Metallic'])
        if normal is not None:
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nm.inputs['Strength'].default_value = normal_strength
            nt.links.new(node(normal, -300).outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])

    def pbr(self, name, src, tile=1.0, color=None, tint=None, bright=1.0, sat=1.0, contrast=1.0, rough=None, rough_mul=1.0,
            normal=1.0, rotate=0, size=1024, metal=0.0, coat=0.0, coat_rough=.05, sheen=0.0, joint=0.0, joint_color='#8c8478'):
        """MatSynth (CC0) material. tile = metres covered by one texture repeat (float or (u,v)).
        color='#..' recolours so the average equals that colour (keeps the grain); tint multiplies;
        rough=constant override, rough_mul scales the map; rotate=90 turns the grain."""
        if name in self._mats:
            return self._mats[name]['m']
        import materials
        from PIL import Image
        maps = materials.fetch(src, size)
        self.used_materials.add(src)
        tile = (tile, tile) if np.isscalar(tile) else tuple(tile)
        key = hashlib.md5(json.dumps([src, size, color if not isinstance(color, tuple) else list(color), tint, bright, sat, contrast, rough, rough_mul, metal, joint, joint_color, list(tile)], default=str).encode()).hexdigest()[:10]
        cdir = os.path.join(self.bake_dir, 'mat')
        os.makedirs(cdir, exist_ok=True)
        fb, fo, fn = f'{cdir}/{src}_{key}_c.png', f'{cdir}/{src}_{key}_orm.png', maps['normal']
        if not os.path.exists(fb):
            a = _s2l(np.asarray(Image.open(maps['basecolor']).convert('RGB'), np.float32) / 255)
            lw = np.array([.2126, .7152, .0722], np.float32)
            if sat != 1:
                L = (a @ lw)[..., None]
                a = np.maximum(L + (a - L) * sat, 0)
            if contrast != 1:
                mean = a.mean((0, 1))
                a = np.maximum(mean + (a - mean) * contrast, 0)
            if color is not None:
                a = a * (np.array(globals()['color'](color), np.float32) / np.maximum(a.mean((0, 1)), 1e-4))
            if tint is not None:
                a = a * np.array(globals()['color'](tint), np.float32)
            a = a * bright
            if joint:      # grout line on two edges = one joint per repeat
                jx, jy = (max(1, int(round(joint / t * size))) for t in tile)
                gc = np.array(globals()['color'](joint_color), np.float32)
                a[:, :jx] = gc
                a[-jy:, :] = gc
            Image.fromarray((_l2s(a) * 255 + .5).astype('u1')).save(fb)
        if not os.path.exists(fo):
            r = np.asarray(Image.open(maps['roughness']).convert('L'), np.float32) / 255
            r = np.full_like(r, rough) if rough is not None else np.clip(r * rough_mul, .02, 1)
            if joint:
                jx, jy = (max(1, int(round(joint / t * size))) for t in tile)
                r[:, :jx] = .7
                r[-jy:, :] = .7
            o = np.dstack([np.ones_like(r), r, np.full_like(r, metal)])
            Image.fromarray((o * 255 + .5).astype('u1')).save(fo)
        m = self._new_mat(name, tile=tile, rotate=rotate)
        self._tex_nodes(m, self._img(fb), self._img(fo, True), self._img(fn, True) if normal else None, normal)
        p = self._bsdf(m)
        if coat:
            self._set(p, ['Coat Weight', 'Clearcoat'], coat)
            self._set(p, ['Coat Roughness', 'Clearcoat Roughness'], coat_rough)
        if sheen:
            self._set(p, ['Sheen Weight', 'Sheen'], sheen)
        return m

    def image(self, name, img, tile=None, rough=.5, metal=0.0, normal_img=None, normal=1.0, coat=0.0):
        """Material from your own picture (PIL image or HxWx3 uint8 array): paintings, wallpaper, book spines, fabric prints.
        tile=None -> 0..1 UVs of the object (L.art / L.rect); else metres per repeat."""
        if name in self._mats:
            return self._mats[name]['m']
        from PIL import Image
        cdir = os.path.join(self.bake_dir, 'mat')
        os.makedirs(cdir, exist_ok=True)

        def save(x, suffix):
            x = x if isinstance(x, Image.Image) else Image.fromarray(np.asarray(x).astype('u1'))
            f = f'{cdir}/img_{self.id}_{name}{suffix}.png'
            x.convert('RGB').save(f)
            return f
        if tile is not None and np.isscalar(tile):
            tile = (tile, tile)
        m = self._new_mat(name, tile=tile or 'own')
        base = self._img(save(img, ''))
        nim = self._img(save(normal_img, '_n'), True) if normal_img is not None else None
        self._tex_nodes(m, base, None, nim, normal)
        p = self._bsdf(m)
        p.inputs['Roughness'].default_value = rough
        p.inputs['Metallic'].default_value = metal
        if coat:
            self._set(p, ['Coat Weight', 'Clearcoat'], coat)
        return m

    def glass(self, name, tint='#ffffff', opacity=.06, rough=.02, ior=1.45):
        """Thin glass: lets light through in the bake; transparent + reflective on the web.
        opacity = how much the glass body itself shows (0 clear .. 1 solid); tint colours what is behind."""
        if name in self._mats:
            return self._mats[name]['m']
        c = color(tint)
        m = self._new_mat(name, 'glass', extras=dict(tint=list(c), opacity=float(opacity), roughness=float(rough)))
        nt = m.node_tree
        nt.nodes.remove(self._bsdf(m))
        out = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL')
        tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        tr.inputs[0].default_value = (*c, 1)
        df = nt.nodes.new('ShaderNodeBsdfDiffuse')
        df.inputs[0].default_value = (*c, 1)
        body = nt.nodes.new('ShaderNodeMixShader')
        body.inputs[0].default_value = opacity
        nt.links.new(tr.outputs[0], body.inputs[1])
        nt.links.new(df.outputs[0], body.inputs[2])
        gl = nt.nodes.new('ShaderNodeBsdfGlossy')
        gl.inputs['Roughness'].default_value = rough
        fr = nt.nodes.new('ShaderNodeFresnel')
        fr.inputs[0].default_value = ior
        mix = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(fr.outputs[0], mix.inputs[0])
        nt.links.new(body.outputs[0], mix.inputs[1])
        nt.links.new(gl.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs[0])
        return m

    def sheer(self, name, col='#f2f0ea', opacity=.55):
        """Sheer curtain fabric (translucent, lets night light through)."""
        if name in self._mats:
            return self._mats[name]['m']
        c = color(col)
        m = self._new_mat(name, 'sheer', extras=dict(tint=list(c), opacity=float(opacity)))
        nt = m.node_tree
        nt.nodes.remove(self._bsdf(m))
        out = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL')
        tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        df = nt.nodes.new('ShaderNodeBsdfDiffuse')
        df.inputs[0].default_value = (*c, 1)
        tl = nt.nodes.new('ShaderNodeBsdfTranslucent')
        tl.inputs[0].default_value = (*c, 1)
        a = nt.nodes.new('ShaderNodeMixShader')
        a.inputs[0].default_value = .45
        nt.links.new(df.outputs[0], a.inputs[1])
        nt.links.new(tl.outputs[0], a.inputs[2])
        mix = nt.nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value = opacity
        nt.links.new(tr.outputs[0], mix.inputs[1])
        nt.links.new(a.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs[0])
        return m

    def emit(self, name, col='3000K', strength=6.0, group='lamp', base='#d8d2c8', web=None):
        """Glowing material. group 'lamp' | 'tv' | 'none' (always on, does not light the bake).
        strength = Cycles emission; web = brightness on the web (default min(strength, 6))."""
        if name in self._mats:
            return self._mats[name]['m']
        c = self.lightcolor(col)
        m = self._new_mat(name, 'emit', extras=dict(group=group, emit=list(c), web=float(min(strength, 6) if web is None else web)))
        p = self._bsdf(m)
        p.inputs['Base Color'].default_value = (*color(base), 1)
        p.inputs['Roughness'].default_value = .5
        self._set(p, ['Emission Color', 'Emission'], (*c, 1))
        p.inputs['Emission Strength'].default_value = strength
        self._mats[m.name].update(emit=strength, group=group)
        return m

    # ================================================================ objects
    def _finish_obj(self, me, name, mat, group, smooth=False, uvm=None):
        self._n += 1
        ob = bpy.data.objects.new(f'{name}_{self._n}', me)
        self.sc.collection.objects.link(ob)
        if mat is not None:
            me.materials.clear()
            me.materials.append(mat)
            for p in me.polygons:
                p.material_index = 0
        for p in me.polygons:
            p.use_smooth = smooth
        if uvm is not None:      # per-loop UVs in metres
            uv = me.uv_layers.new(name='uvm')
            uv.data.foreach_set('uv', np.asarray(uvm, np.float32).ravel())
        ob['bk'] = group
        self._objs.append(ob)
        return ob

    def _bake_mods(self, ob):
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
        ob.modifiers.clear()
        ob.data = me
        return ob

    def _autosmooth(self, ob, angle=40, weighted=True):
        me = ob.data
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(angle))
        if weighted and len(me.polygons) < 4000:
            m = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
            m.keep_sharp = True
            self._bake_mods(ob)

    @staticmethod
    def _rot(rot):
        rx, ry, rz = (math.radians(v) for v in rot)
        return Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')

    def bounds(self, ob):
        n = len(ob.data.vertices)
        a = np.empty(n * 3, np.float32)
        ob.data.vertices.foreach_get('co', a)
        a = a.reshape(n, 3)
        M = np.array(ob.matrix_world)
        a = a @ M[:3, :3].T + M[:3, 3]
        return a.min(0), a.max(0)

    def mesh(self, verts, faces, mat, group='furn', smooth=False, name='mesh', recalc=False, angle=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
        if recalc:
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(me)
            bm.free()
        ob = self._finish_obj(me, name, mat, group, smooth)
        if angle is not None:
            self._autosmooth(ob, angle)
        return ob

    def quad(self, p0, p1, p2, p3, mat, group='shell', name='quad'):
        return self.mesh([p0, p1, p2, p3], [(0, 1, 2, 3)], mat, group, name=name)

    def rect(self, axis, at, u0, u1, v0, v1, mat, facing, group='shell', holes=(), name='rect'):
        """Flat rectangle in the plane axis=at, normal = facing (+1/-1) along that axis, with rectangular holes.
        axis 'x': u=y, v=z.  axis 'y': u=x, v=z.  axis 'z': u=x, v=y."""
        us = sorted({u0, u1, *[min(max(h[i], u0), u1) for h in holes for i in (0, 1)]})
        vs = sorted({v0, v1, *[min(max(h[i], v0), v1) for h in holes for i in (2, 3)]})
        P = (lambda u, v: (at, u, v)) if axis == 'x' else (lambda u, v: (u, at, v)) if axis == 'y' else (lambda u, v: (u, v, at))
        V, F, index, uvm = [], [], {}, []
        flip = facing < 0 if axis != 'y' else facing > 0
        for i in range(len(us) - 1):
            for j in range(len(vs) - 1):
                cu, cv = (us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2
                if any(h[0] < cu < h[1] and h[2] < cv < h[3] for h in holes):
                    continue
                q = [(us[i], vs[j]), (us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), (us[i], vs[j + 1])]
                if flip:
                    q = q[::-1]
                f = []
                for u, v in q:
                    if (u, v) not in index:
                        index[(u, v)] = len(V)
                        V.append(P(u, v))
                    f.append(index[(u, v)])
                    uvm.append(((u - u0) / (u1 - u0), (v - v0) / (v1 - v0)))
                F.append(f)
        me = bpy.data.meshes.new(name)
        me.from_pydata(V, [], F)
        info = self._mats.get(mat.name, {})
        return self._finish_obj(me, name, mat, group, uvm=uvm if info.get('tile') == 'own' else None)

    def wall(self, side, mat, holes=(), group='shell'):
        """side: 'left'|'right'|'front' (window, y=0)|'back' (y=D)|'floor'|'ceiling'. holes: [(u0,u1,v0,v1), ...]."""
        W, D, H = self.W / 2, self.D, self.H
        A = dict(left=('x', -W, 0, D, 0, H, 1), right=('x', W, 0, D, 0, H, -1), front=('y', 0, -W, W, 0, H, 1),
                 back=('y', D, -W, W, 0, H, -1), floor=('z', 0, -W, W, 0, D, 1), ceiling=('z', H, -W, W, 0, D, -1))[side]
        axis, at, u0, u1, v0, v1, f = A
        return self.rect(axis, at, u0, u1, v0, v1, mat, f, group, holes, name=side)

    def shell(self, floor, walls, ceiling=None, holes=None):
        """floor + 4 walls + (ceiling). walls: one material or dict side->material. holes: side->[(u0,u1,v0,v1)]."""
        holes = holes or {}
        out = {'floor': self.wall('floor', floor, holes.get('floor', ()))}
        for s in ('left', 'right', 'front', 'back'):
            m = walls.get(s) if isinstance(walls, dict) else walls
            if m is not None:
                out[s] = self.wall(s, m, holes.get(s, ()))
        if ceiling is not None:
            out['ceiling'] = self.wall('ceiling', ceiling, holes.get('ceiling', ()))
        return out

    def recess(self, side, u0, u1, v0, v1, depth, mat, back=None, group='shell', sides='lrtb'):
        """Niche / reveal behind a wall hole: 4 inner faces going `depth` metres outward, + optional back face."""
        W, D, H = self.W / 2, self.D, self.H
        axis, at, out = dict(left=('x', -W, -1), right=('x', W, 1), front=('y', 0, -1), back=('y', D, 1),
                             floor=('z', 0, -1), ceiling=('z', H, 1))[side]
        a, b = sorted((at, at + out * depth))
        r = []
        if axis == 'x':
            if 'l' in sides: r.append(self.rect('y', u0, a, b, v0, v1, mat, 1, group))
            if 'r' in sides: r.append(self.rect('y', u1, a, b, v0, v1, mat, -1, group))
            if 'b' in sides: r.append(self.rect('z', v0, a, b, u0, u1, mat, 1, group))
            if 't' in sides: r.append(self.rect('z', v1, a, b, u0, u1, mat, -1, group))
        elif axis == 'y':
            if 'l' in sides: r.append(self.rect('x', u0, a, b, v0, v1, mat, 1, group))
            if 'r' in sides: r.append(self.rect('x', u1, a, b, v0, v1, mat, -1, group))
            if 'b' in sides: r.append(self.rect('z', v0, u0, u1, a, b, mat, 1, group))
            if 't' in sides: r.append(self.rect('z', v1, u0, u1, a, b, mat, -1, group))
        else:
            if 'l' in sides: r.append(self.rect('x', u0, v0, v1, a, b, mat, 1, group))
            if 'r' in sides: r.append(self.rect('x', u1, v0, v1, a, b, mat, -1, group))
            if 'b' in sides: r.append(self.rect('y', v0, u0, u1, a, b, mat, 1, group))
            if 't' in sides: r.append(self.rect('y', v1, u0, u1, a, b, mat, -1, group))
        if back is not None:
            r.append(self.rect(axis, at + out * depth, u0, u1, v0, v1, back, -out, group))
        return r

    def box(self, center, size, mat, bevel=.006, seg=2, rot=None, group='furn', name='box', solid=False):
        """Bevelled box. rot = (rx,ry,rz) degrees about its centre."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * .49), segments=seg, affect='EDGES', profile=.5, clamp_overlap=True)
        M = Matrix.Translation(center) @ (self._rot(rot) if rot else Matrix.Identity(4))
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        ob = self._finish_obj(me, name, mat, group)
        if bevel:
            self._autosmooth(ob)
        ob.data.transform(M)
        if solid:
            self._solid_of(ob)
        return ob

    def soft_box(self, center, size, mat, radius=.05, puff=.02, rot=None, res=.035, wrinkle=.003, seed=None, group='vertex', name='soft', solid=False, puff_faces='all'):
        """Upholstery: rounded box with puffed faces and light wrinkles (sofa seats, mattresses, headboards)."""
        h = np.array(size) / 2
        r = min(radius, h.min() * .98)
        V, F = [], []
        seed = self._n * 1.37 if seed is None else seed
        for ax in range(3):
            for s in (-1, 1):
                a, b = (ax + 1) % 3, (ax + 2) % 3
                na, nb = (max(4, int(math.ceil(size[i] / res)) + 1) for i in (a, b))

                def ticks(i, n):   # denser near the rounded edges
                    inner = max(h[i] - r, 0)
                    k = max(3, int(math.ceil(r * 1.6 / res)) + 1)
                    e = np.linspace(inner, h[i], k)
                    mid = np.linspace(-inner, inner, max(2, n - 2 * k))
                    return np.unique(np.round(np.concatenate([-e[::-1], mid, e]), 5))
                A, B = ticks(a, na), ticks(b, nb)
                base = len(V)
                for u in A:
                    for v in B:
                        p = np.zeros(3)
                        p[ax], p[a], p[b] = s * h[ax], u, v
                        q = np.clip(p, -(h - r), h - r)
                        d = p - q
                        d /= np.linalg.norm(d) + 1e-12
                        p2 = q + d * r
                        un, vn = u / h[a], v / h[b]
                        face_ok = puff_faces == 'all' or (ax == 2 and s > 0)
                        bulge = puff * max(0, 1 - un * un) ** .6 * max(0, 1 - vn * vn) ** .6 if face_ok else 0
                        w = wrinkle * (noise.noise(Vector((p2[0] * 7 + seed, p2[1] * 7, p2[2] * 7))) + .4 * noise.noise(Vector((p2[0] * 19, p2[1] * 19 + seed, p2[2] * 19))))
                        V.append(p2 + d * (bulge + w))
                nB = len(B)
                for i in range(len(A) - 1):
                    for j in range(nB - 1):
                        k = base + i * nB + j
                        f = (k, k + nB, k + nB + 1, k + 1)
                        F.append(f if s > 0 else f[::-1])
        ob = self.mesh(V, F, mat, group, smooth=True, name=name, recalc=True)
        M = Matrix.Translation(center) @ (self._rot(rot) if rot else Matrix.Identity(4))
        ob.data.transform(M)
        if solid:
            self._solid_of(ob)
        return ob

    def prism(self, outline, z0, z1, mat, bevel=.004, group='furn', name='prism', solid=False, seg=2):
        """Extrude a 2D outline [(x,y),...] from z0 to z1 (round tables, rugs, L-shaped counters, plinths)."""
        bm = bmesh.new()
        vs = [bm.verts.new((x, y, z0)) for x, y in outline]
        f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, vec=(0, 0, z1 - z0), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(35)]
            bmesh.ops.bevel(bm, geom=edges, offset=min(bevel, (z1 - z0) * .45), segments=seg, affect='EDGES', profile=.5, clamp_overlap=True)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        ob = self._finish_obj(me, name, mat, group)
        self._autosmooth(ob, 35, weighted=False)
        if solid:
            self._solid_of(ob)
        return ob

    @staticmethod
    def ellipse(cx, cy, rx, ry=None, n=64):
        ry = rx if ry is None else ry
        return [(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n)) for i in range(n)]

    @staticmethod
    def roundrect(cx, cy, w, d, r, n=10):
        P = []
        for k, (x, y) in enumerate(((w / 2 - r, d / 2 - r), (-w / 2 + r, d / 2 - r), (-w / 2 + r, -d / 2 + r), (w / 2 - r, -d / 2 + r))):
            for i in range(n + 1):
                a = (k + i / n) * math.pi / 2
                P.append((cx + x + r * math.cos(a), cy + y + r * math.sin(a)))
        return P

    def lathe(self, center, profile, mat, seg=40, scale=(1, 1), group='furn', name='lathe', smooth=True, rot=None):
        """Surface of revolution. profile = [(radius, z), ...] relative to center, bottom -> top (outside)."""
        V, F, rings = [], [], []
        n = len(profile)
        for r, z in profile:
            if r < 1e-6:                                    # pole: one shared vertex
                rings.append([len(V)] * seg)
                V.append((0.0, 0.0, z))
                continue
            rings.append(list(range(len(V), len(V) + seg)))
            for i in range(seg):
                a = 2 * math.pi * i / seg
                V.append((r * math.cos(a) * scale[0], r * math.sin(a) * scale[1], z))
        for j in range(n - 1):
            for i in range(seg):
                k = (i + 1) % seg
                f = list(dict.fromkeys((rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i])))
                if len(f) > 2:
                    F.append(tuple(f))
        if profile[0][0] > 1e-4:
            F.append(tuple(reversed(rings[0])))
        if profile[-1][0] > 1e-4:
            F.append(tuple(rings[-1]))
        ob = self.mesh(V, F, mat, group, name=name, recalc=True)
        if smooth:
            self._autosmooth(ob, 50)
        ob.data.transform(Matrix.Translation(center) @ (self._rot(rot) if rot else Matrix.Identity(4)))
        return ob

    def cylinder(self, center, radius, height, mat, top=None, bevel=.003, seg=32, group='furn', rot=None, name='cyl'):
        """Cylinder / cone standing on `center`."""
        t = radius if top is None else top
        b = min(bevel, radius * .4, t * .4 if t > 0 else radius, height * .4)
        prof = [(0, 0), (radius - b, 0), (radius, b), (t, height - b), (t - b, height), (0, height)] if b > 0 else [(radius, 0), (t, height)]
        return self.lathe(center, prof, mat, seg, group=group, rot=rot, name=name)

    def sphere(self, center, r, mat, seg=32, group='furn', scale=(1, 1, 1), name='sphere'):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
        bmesh.ops.translate(bm, vec=center, verts=bm.verts)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        return self._finish_obj(me, name, mat, group, smooth=True)

    def torus(self, center, R, r, mat, rot=None, seg=64, rseg=12, arc=360, group='furn', name='torus'):
        V, F = [], []
        closed = arc >= 360
        ns = seg if closed else seg + 1
        for i in range(ns):
            a = math.radians(arc) * i / seg
            for j in range(rseg):
                b = 2 * math.pi * j / rseg
                V.append(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
        for i in range(seg):
            k = (i + 1) % ns
            for j in range(rseg):
                l = (j + 1) % rseg
                F.append((i * rseg + j, k * rseg + j, k * rseg + l, i * rseg + l))
        ob = self.mesh(V, F, mat, group, smooth=True, name=name)
        ob.data.transform(Matrix.Translation(center) @ (self._rot(rot) if rot else Matrix.Identity(4)))
        return ob

    def tube(self, pts, r, mat, seg=12, group='furn', name='tube', smooth_path=True):
        """Pipe along points (bezier when smooth_path, else straight segments)."""
        cu = bpy.data.curves.new(name, 'CURVE')
        cu.dimensions = '3D'
        cu.bevel_depth = r
        cu.bevel_resolution = max(1, seg // 4)
        cu.resolution_u = 10
        cu.use_fill_caps = True
        if smooth_path and len(pts) > 2:
            sp = cu.splines.new('BEZIER')
            sp.bezier_points.add(len(pts) - 1)
            for b, p in zip(sp.bezier_points, pts):
                b.co = p
                b.handle_left_type = b.handle_right_type = 'AUTO'
        else:
            sp = cu.splines.new('POLY')
            sp.points.add(len(pts) - 1)
            for b, p in zip(sp.points, pts):
                b.co = (*p, 1)
        ob = bpy.data.objects.new(name, cu)
        self.sc.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob)
        for l in list(me.uv_layers):
            me.uv_layers.remove(l)
        return self._finish_obj(me, name, mat, group, True)

    def rod(self, a, b, r, mat, group='furn', seg=12, name='rod'):
        return self.tube([a, b], r, mat, seg, group, name, smooth_path=False)

    def duplicate(self, ob, offset=(0, 0, 0), rot_z=0, pivot=None):
        o = ob.copy()
        o.data = ob.data.copy()
        self.sc.collection.objects.link(o)
        M = Matrix.Translation(offset)
        if rot_z:
            p = Vector(pivot if pivot is not None else np.mean(self.bounds(ob), axis=0))
            M = M @ Matrix.Translation(p) @ Matrix.Rotation(math.radians(rot_z), 4, 'Z') @ Matrix.Translation(-p)
        o.data.transform(M)
        self._objs.append(o)
        return o

    def remove(self, ob):
        self._objs.remove(ob)
        bpy.data.objects.remove(ob)

    # ---------------------------------------------------------------- cloth
    def _grid(self, nx, ny, sx, sy, loc):
        v = [((i / nx - .5) * sx + loc[0], (j / ny - .5) * sy + loc[1], loc[2]) for j in range(ny + 1) for i in range(nx + 1)]
        f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
        me = bpy.data.meshes.new('grid')
        me.from_pydata(v, [], f)
        uv = me.uv_layers.new(name='uvm')
        for l in me.loops:
            k = l.vertex_index
            uv.data[l.index].uv = ((k % (nx + 1)) / nx * sx, (k // (nx + 1)) / ny * sy)
        return me

    def _simulate(self, ob, frames):
        sc = self.sc
        for m in ob.modifiers:
            if m.type == 'CLOTH':
                m.point_cache.frame_start = 1
                m.point_cache.frame_end = frames
        sc.frame_start = 1
        sc.frame_end = frames
        for f in range(1, frames + 1):
            sc.frame_set(f)
        self._bake_mods(ob)
        sc.frame_set(1)

    def pillow(self, size, pos, mat, rot=(0, 0, 0), pressure=4.0, frames=26, stiffness=14, group='vertex', res=30, piping=None, name='pillow'):
        """Cloth-simulated cushion. size=(w,h) lies in local x,y (thickness along local z); rot in degrees.
        Standing against a wall facing -y: rot=(75,0,0). piping = material of the seam cord (optional)."""
        sx, sy = size
        n = res
        top = self._grid(n, max(8, int(n * sy / sx)), sx, sy, (0, 0, .012))
        bot = self._grid(n, max(8, int(n * sy / sx)), sx, sy, (0, 0, -.012))
        bm = bmesh.new()
        bm.from_mesh(top)
        nb = len(bm.faces)
        bm.from_mesh(bot)
        bm.faces.ensure_lookup_table()
        for f in bm.faces[nb:]:
            f.normal_flip()
        uv = bm.loops.layers.uv['uvm']
        for f in bm.faces[nb:]:
            for l in f.loops:
                l[uv].uv.x += sx * 1.05
        be = [e for e in bm.edges if e.is_boundary]
        bmesh.ops.bridge_loops(bm, edges=be)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        others = [(o, o.hide_viewport) for o in self.sc.objects]
        for o, _ in others:
            o.hide_viewport = True
        ob = self._finish_obj(me, name, mat, group, True)
        c = ob.modifiers.new('c', 'CLOTH')
        s = c.settings
        s.quality = 5
        s.mass = .25
        s.use_pressure = True
        s.uniform_pressure_force = pressure
        s.tension_stiffness = stiffness
        s.compression_stiffness = 8
        s.bending_stiffness = .3
        s.effector_weights.gravity = 0
        s.shrink_min = -.02
        self._simulate(ob, frames)
        for o, h in others:
            o.hide_viewport = h
        m = ob.modifiers.new('s', 'SMOOTH')
        m.factor = .5
        m.iterations = 2
        self._bake_mods(ob)
        M = Matrix.Translation(pos) @ self._rot(rot)
        ob.data.transform(M)
        if piping is not None:      # seam cord around the edge
            nx_, ny_ = n, max(8, int(n * sy / sx))
            co = [v.co.copy() for v in ob.data.vertices]
            inv = M.inverted()
            loc = [inv @ c for c in co]
            mx = max(abs(p.x) for p in loc)
            my = max(abs(p.y) for p in loc)
            ring = sorted([p for p in loc if abs(p.z) < .004 and (abs(p.x) > mx * .86 or abs(p.y) > my * .86)], key=lambda p: math.atan2(p.y / my, p.x / mx))
            if len(ring) > 12:
                pts = [M @ p for p in ring[::max(1, len(ring) // 48)]]
                self.tube([tuple(p) for p in pts] + [tuple(pts[0])], .004, piping, 6, group, name + '_pipe', smooth_path=False)
        return ob

    def drape(self, center, size, mat, colliders, z=None, thickness=.025, frames=45, res=.022, noise_amp=.025, stiffness=16, bending=1.2, group='vertex', rot_z=0, name='drape', seed=3):
        """Cloth dropped on colliders: duvet, bedspread, throw, tablecloth. center=(x,y), size=(sx,sy), z = drop height."""
        cx, cy = center[0], center[1]
        if z is None:
            z = max(self.bounds(o)[1][2] for o in colliders) + .04
        sx, sy = size
        nx, ny = int(sx / res), int(sy / res)
        if self.draft or self.args.preview:
            nx, ny = max(20, int(nx * .75)), max(20, int(ny * .75))
        me = self._grid(nx, ny, sx, sy, (0, 0, 0))
        ob = self._finish_obj(me, name, mat, group, True)
        M = Matrix.Translation((cx, cy, z)) @ Matrix.Rotation(math.radians(rot_z), 4, 'Z')
        ob.data.transform(M)
        for v in ob.data.vertices:
            v.co.z += noise_amp * noise.noise(Vector((v.co.x * 2.2 + seed, v.co.y * 2.2, seed))) + noise_amp * .35 * noise.noise(Vector((v.co.x * 7, v.co.y * 7 + seed, 9)))
        others = [(o, o.hide_viewport) for o in self.sc.objects]
        for o, _ in others:
            o.hide_viewport = o not in colliders and o is not ob
        for o in colliders:
            o.modifiers.new('col', 'COLLISION')
            o.collision.thickness_outer = .012
            o.collision.cloth_friction = 20
        c = ob.modifiers.new('c', 'CLOTH')
        s = c.settings
        s.quality = 7
        s.mass = .4
        s.tension_stiffness = stiffness
        s.compression_stiffness = stiffness
        s.shear_stiffness = stiffness * .45
        s.bending_stiffness = bending
        s.air_damping = 2
        c.collision_settings.distance_min = .01
        c.collision_settings.collision_quality = 3
        self._simulate(ob, frames)
        for o in colliders:
            o.modifiers.clear()
        for o, h in others:
            o.hide_viewport = h
        m = ob.modifiers.new('s', 'SMOOTH')
        m.factor = .5
        m.iterations = 3
        m = ob.modifiers.new('t', 'SOLIDIFY')
        m.thickness = thickness
        m.offset = 1
        self._bake_mods(ob)
        for p in ob.data.polygons:
            p.use_smooth = True
        return ob

    def curtain(self, x0, x1, mat, y=.2, z0=.015, z1=None, folds=None, amp=.05, open=.28, closed=1.0, static=False, axis='x', seed=None, name='curtain'):
        """Curtain hanging along x (on the window wall) from the fixed edge x0 to x1 (its far edge when drawn).
        open/closed = width factors for the two extreme states (1.0 = x0..x1). static=True: never moves (use x0,x1 as is).
        axis='y': curtain runs along y instead (x0,x1 are y coordinates, `y` is the x position).  mat: fabric or L.sheer()."""
        z1 = self.H - .03 if z1 is None else z1
        k = 1.0 if static else (open + closed) / 2
        xe = x0 + (x1 - x0) * k
        width = abs(x1 - x0)
        folds = folds or max(3, int(round(width / .14)))
        seed = len(self.meta['curtains']) * 3.7 + 1 if seed is None else seed
        nx, nz = folds * 14, 18
        V, F, uvm = [], [], []
        for j in range(nz + 1):
            t = j / nz
            z = z0 + t * (z1 - z0)
            for i in range(nx + 1):
                s = i / nx
                ph = s * folds * 2 * math.pi
                a = amp * (1 - .3 * t ** 3) * (1 + .35 * noise.noise(Vector((s * folds * .7, t * 1.2, seed))))
                u = x0 + (xe - x0) * s + .012 * math.sin(ph * 2) * (1 - t)
                w = y + a * math.sin(ph + .5 * noise.noise(Vector((s * 5 + seed, t * 1.5, 1))))
                V.append((u, w, z) if axis == 'x' else (w, u, z))
        for j in range(nz):
            for i in range(nx):
                a = j * (nx + 1) + i
                q = (a, a + 1, a + nx + 2, a + nx + 1)
                if (axis == 'x') != (xe > x0):
                    q = q[::-1]
                F.append(q)
                uvm += [((v % (nx + 1)) / nx * width * 1.7, (v // (nx + 1)) / nz * (z1 - z0)) for v in q]
        me = bpy.data.meshes.new(name)
        me.from_pydata(V, [], F)
        ob = self._finish_obj(me, name, mat, 'curtain', True, uvm=uvm)
        if static:
            ob['bk'] = 'vertex'
        else:
            node = f'curtain{len(self.meta["curtains"])}'
            ob['cname'] = node
            self.meta['curtains'].append(dict(node=node, axis='x' if axis == 'x' else 'z', anchor=round(x0 if axis == 'x' else -x0, 4), open=round(open / k, 4), closed=round(closed / k, 4)))
        return ob

    # ---------------------------------------------------------------- small helpers
    def art(self, center, normal, width, height, mat, frame=None, frame_w=.025, depth=.03, group='furn'):
        """Framed picture on a wall. mat = L.image(..., tile=None) (or any material). normal points into the room."""
        t, v, n = self._basis(normal)
        c = Vector(center)

        def P(u, w, d):
            return c + t * u + v * w + n * d
        pts = [P(-width / 2, -height / 2, depth), P(width / 2, -height / 2, depth), P(width / 2, height / 2, depth), P(-width / 2, height / 2, depth)]
        me = bpy.data.meshes.new('art')
        me.from_pydata(pts, [], [(0, 1, 2, 3)])
        own = self._mats.get(mat.name, {}).get('tile') == 'own'
        self._finish_obj(me, 'art', mat, group, uvm=[(0, 0), (1, 0), (1, 1), (0, 1)] if own else None)
        fm = frame or self.plain('art_frame', '#171513', rough=.35)
        for du, dw, w, h in ((0, height / 2 + frame_w / 2, width + 2 * frame_w, frame_w), (0, -height / 2 - frame_w / 2, width + 2 * frame_w, frame_w),
                             (width / 2 + frame_w / 2, 0, frame_w, height), (-width / 2 - frame_w / 2, 0, frame_w, height)):
            self.oriented_box(P(du, dw, (depth + .008) / 2), normal, (w, h, depth + .008), fm, group=group, bevel=.003)

    def _basis(self, normal):
        n = Vector(normal).normalized() if len(normal) == 3 else Vector((normal[0], normal[1], 0)).normalized()
        up = Vector((0, 0, 1)) if abs(n.z) < .9 else Vector((0, 1, 0))
        t = up.cross(n).normalized()
        return t, n.cross(t).normalized(), n

    def oriented_box(self, center, normal, size, mat, bevel=.004, group='furn', name='obox'):
        """Box whose size = (along-wall width, height, thickness along normal)."""
        t, v, n = self._basis(normal)
        ob = self.box((0, 0, 0), size, mat, bevel=bevel, group=group, name=name)
        M = Matrix(((t.x, v.x, n.x, center[0]), (t.y, v.y, n.y, center[1]), (t.z, v.z, n.z, center[2]), (0, 0, 0, 1)))
        ob.data.transform(M)
        return ob

    def door_leaf(self, center, normal, width=.9, height=2.1, mat=None, frame=None, handle=None, style='panel', hinge='left'):
        """White panel door (or style='glass'/'flat') with casing and lever handle, flush on a wall.
        center=(x,y) on the wall plane, normal into the room. Does not register a door: call L.door too."""
        mat = mat or self.plain('door_white', '#e9e6e0', rough=.35)
        frame = frame or mat
        handle = handle or self.metal('door_steel', 'steel', .28)
        t, v, n = self._basis(normal)
        c = Vector((center[0], center[1], 0))

        def P(u, z, d):
            return c + t * u + Vector((0, 0, z)) + n * d
        cw = .08
        for u in (-(width + cw) / 2, (width + cw) / 2):
            self.oriented_box(P(u, (height + cw) / 2, .012), normal, (cw, height + cw, .024), frame, group='furn')
        self.oriented_box(P(0, height + cw / 2, .012), normal, (width, cw, .024), frame)
        leaf = mat if style != 'glass' else self.glass('door_frost', '#dfe6e4', opacity=.55, rough=.35)
        self.oriented_box(P(0, height / 2, .006), normal, (width - .006, height - .006, .012), leaf, bevel=.002)
        if style == 'panel':
            for z0, z1 in ((.16, height * .42), (height * .50, height - .16)):
                w2 = width - .26
                for du, dz, w, h in ((0, z0, w2, .022), (0, z1, w2, .022), (-w2 / 2, (z0 + z1) / 2, .022, z1 - z0), (w2 / 2, (z0 + z1) / 2, .022, z1 - z0)):
                    self.oriented_box(P(du, dz, .016), normal, (w, h, .010), mat, bevel=.004)
        s = 1 if hinge == 'left' else -1
        hu = s * (width / 2 - .08)
        self.tube([tuple(P(hu, 1.0, .012)), tuple(P(hu, 1.0, .062))], .009, handle, 8, smooth_path=False)
        self.tube([tuple(P(hu, 1.0, .060)), tuple(P(hu - s * .12, 1.0, .062))], .008, handle, 8, smooth_path=False)
        for z in (1.0, .93):
            self.oriented_box(P(hu, z, .0145), normal, (.045, .045, .005), handle, bevel=.002)

    def books(self, start, direction, length, depth=.16, h=(.17, .27), seed=1, group='furn', lean=True, normal=None):
        """Row of books standing on a shelf from `start` (front-bottom corner) along `direction` (x,y)."""
        rng = random.Random(seed)
        h = (h * .8, h) if isinstance(h, (int, float)) else h
        d = Vector((direction[0], direction[1], 0)).normalized()
        nrm = Vector((-d.y, d.x, 0)) if normal is None else Vector((normal[0], normal[1], 0)).normalized()
        cols = ['#6e2b23', '#1f3552', '#d8cfbd', '#2f4a3a', '#b0803c', '#222226', '#8f8a82', '#e7e2d6', '#54322a']
        yaw = math.degrees(math.atan2(d.y, d.x))
        x = 0.0
        while x < length - .02:
            w = rng.uniform(.018, .045)
            hh = rng.uniform(*h)
            col = rng.choice(cols)
            m = self.plain('book_' + col[1:], col, rough=.6)
            p = Vector(start) + d * (x + w / 2) - nrm * (depth / 2) * (1 if normal else -1) + Vector((0, 0, hh / 2))
            self.box(tuple(p), (w * .94, depth * rng.uniform(.85, 1), hh), m, bevel=.0025, seg=1, rot=(0, 0, yaw), group=group, name='book')
            x += w
            if lean and rng.random() < .07:
                x += .03

    def towel_stack(self, pos, size, mat, n=3, group='vertex', rot_z=0):
        """Folded towels, pos = bottom centre, size=(w,d,h of one towel)."""
        w, d, h = size
        for i in range(n):
            self.soft_box((pos[0], pos[1], pos[2] + h * (i + .5) * .98), (w - .012 * i, d - .008 * i, h), mat, radius=h * .48, puff=.004, rot=(0, 0, rot_z + (i % 2) * 1.5 - .7), res=.02, wrinkle=.0025, group=group, name='towel')
            self.soft_box((pos[0], pos[1], pos[2] + h * (i + .5) * .98), (w * .99 - .012 * i, d * 1.005 - .008 * i, h * .12), mat, radius=h * .05, puff=0, rot=(0, 0, rot_z + (i % 2) * 1.5 - .7), res=.03, wrinkle=.001, group=group, name='towelfold')

    def towel_roll(self, pos, length, radius, mat, axis='y', turns=4, group='vertex'):
        """Rolled towel; pos = centre."""
        V, F, uvm = [], [], []
        n = 160
        th = radius / (turns + 1) * .92
        for s in (-1, 1):
            for i in range(n + 1):
                a = i / n * 2 * math.pi * turns
                r = th * .6 + (radius - th) * i / n
                p = (r * math.cos(a), s * length / 2, r * math.sin(a))
                V.append(p)
        for i in range(n):
            F.append((i, i + 1, n + 2 + i, n + 1 + i))
        ob = self.mesh(V, F, mat, group, smooth=True, name='roll')
        m = ob.modifiers.new('s', 'SOLIDIFY')
        m.thickness = th
        m.offset = 0
        self._bake_mods(ob)
        M = Matrix.Translation(pos) @ (Matrix.Rotation(math.radians(90), 4, 'Z') if axis == 'x' else Matrix.Identity(4))
        ob.data.transform(M)
        for p in ob.data.polygons:
            p.use_smooth = True
        ob.data.set_sharp_from_angle(angle=math.radians(50))
        return ob

    # ================================================================ props (Objaverse, CC0 / CC-BY)
    def _prop_template(self, pid):
        if pid in self._props:
            return self._props[pid]
        man = os.path.join(TOOLS, 'models', self.id + '.json')
        if self._manifest is None:
            self._manifest = {e['id']: e for e in json.load(open(man))}
        e = self._manifest[pid]
        pdir = os.path.join(TOOLS, '.cache', 'props', self.id)
        os.makedirs(pdir, exist_ok=True)
        glb, stamp = f'{pdir}/{pid}.glb', f'{pdir}/{pid}.hash'
        h = hashlib.md5(json.dumps(e, sort_keys=True).encode()).hexdigest()
        cred = f'{pdir}/credits.json'
        have = os.path.exists(glb) and os.path.exists(stamp) and open(stamp).read() == h and os.path.exists(cred) and any(c['id'] == pid for c in json.load(open(cred)))
        if not have:
            log('building prop', pid)
            env = dict(os.environ, MODEL_OUT=pdir, MODEL_CREDITS=cred)
            r = subprocess.run([sys.executable, os.path.join(TOOLS, 'models.py'), man, pid], env=env, capture_output=True, text=True)
            if r.returncode or not os.path.exists(glb):
                raise RuntimeError(f'models.py failed for {pid}:\n{r.stdout[-1500:]}\n{r.stderr[-2500:]}')
            log(next((l for l in r.stdout.splitlines() if l.startswith(pid + ':')), pid))
            open(stamp, 'w').write(h)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=glb)
        new = [o for o in bpy.data.objects if o not in before]
        dg = bpy.context.evaluated_depsgraph_get()
        parts = []
        for o in new:
            if o.type != 'MESH':
                continue
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
            M = o.matrix_world.copy()
            me.transform(M)
            if M.determinant() < 0:
                me.flip_normals()
            # one UV layer called UVMap (the one the textures use)
            act = next((l.name for l in me.uv_layers if l.active_render), me.uv_layers[0].name if me.uv_layers else None)
            for name in [l.name for l in me.uv_layers if l.name != act]:
                me.uv_layers.remove(me.uv_layers[name])
            if act:
                me.uv_layers[0].name = 'UVMap'
            parts.append(me)
        for o in new:
            bpy.data.objects.remove(o)
        obs = []
        for me in parts:
            o = bpy.data.objects.new(pid, me)
            self.sc.collection.objects.link(o)
            obs.append(o)
        if len(obs) > 1:
            self._select(obs)
            bpy.ops.object.join()
            obs = [bpy.context.view_layer.objects.active]
        tmpl = obs[0]
        self.sc.collection.objects.unlink(tmpl)
        for i, m in enumerate(tmpl.data.materials):
            if m is None:
                tmpl.data.materials[i] = self.plain('prop_default', '#b0aca4', rough=.6)
            elif m.name not in self._mats:
                self._register_prop_mat(m)
        self._props[pid] = tmpl
        return tmpl

    def _register_prop_mat(self, m):
        info = dict(m=m, kind='std', tile='own', rotate=0, emit=None, group=None, prop=True)
        if not m.use_nodes:
            m.use_nodes = True
        p = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
        if p is not None:
            get = lambda *n: next((p.inputs[k] for k in n if k in p.inputs), None)
            tw = get('Transmission Weight', 'Transmission')
            al = get('Alpha')
            if (tw is not None and tw.default_value > .5) or (al is not None and not al.is_linked and al.default_value < .6):
                base = p.inputs['Base Color'].default_value
                self._mats[m.name] = info
                g = self.glass(m.name + '_glass', tuple(min(1, .25 + .75 * v) for v in base[:3]), opacity=.08, rough=p.inputs['Roughness'].default_value * .5)
                info['replace'] = g
                return
            es = get('Emission Strength')
            if es is not None:      # models often carry junk emission; use prop(emit=...) to light parts
                es.default_value = 0
        self._mats[m.name] = info

    def prop(self, pid, pos, yaw=0, scale=1.0, size=None, rot=(0, 0), group='vertex', material=None, emit=None, rough=None, metal=None, solid=False, max_edge=.07, name=None):
        """Place a model from tools/models/<room>.json. pos = centre of its base. yaw 0 = front faces the window (-y),
        90 = faces +x, 180 = faces +y, -90 = faces -x. size=(w,d,h) stretches to exact size (None keeps a ratio).
        group: 'vertex' (baked per vertex; default, soft/organic), 'furn' (lightmap atlas; boxy), 'probe' (not baked, lit
        at runtime; small shiny things). material: material or {regex: material} overriding the model's own (box UVs).
        emit: {regex: material from L.emit}. rough/metal: override for all own materials."""
        t = self._prop_template(pid)
        ob = t.copy()
        ob.data = t.data.copy()
        ob.name = f'{name or pid}_{self._n}'
        self._n += 1
        self.sc.collection.objects.link(ob)
        self._objs.append(ob)
        ob['bk'] = group
        self.used_props[pid] = True
        me = ob.data
        lo, hi = self.bounds(ob)
        sc = [scale] * 3 if np.isscalar(scale) else list(scale)
        if size is not None:
            d = hi - lo
            given = [size[i] / d[i] for i in range(3) if size[i] is not None]
            base = given[0] if given else 1
            sc = [size[i] / d[i] if size[i] is not None else base for i in range(3)]
        M = Matrix.Translation(pos) @ self._rot((rot[0], rot[1], yaw)) @ Matrix.Diagonal((*sc, 1))
        me.transform(M)
        if M.determinant() < 0:
            me.flip_normals()
        # materials
        over = material
        if over is not None and not isinstance(over, dict):
            over = {'.*': over}
        changed = set()
        for i, m in enumerate(list(me.materials)):
            info = self._mats.get(m.name, {})
            src = m.name
            new = info.get('replace')
            for table in (over, emit):
                for rx, mm in (table or {}).items():
                    if re.search(rx, src, re.I):
                        new = mm
                        if table is over:
                            changed.add(i)
                        break
            if new is None and (rough is not None or metal is not None):
                new = m.copy()
                self._mats[new.name] = dict(info, m=new)
                p = self._bsdf(new)
                for key, val in (('Roughness', rough), ('Metallic', metal)):
                    if val is not None:
                        for l in list(p.inputs[key].links):
                            new.node_tree.links.remove(l)
                        p.inputs[key].default_value = val
            if new is not None:
                me.materials[i] = new
        if changed:     # override materials use metre UVs
            self._box_uv(ob, only=changed)
        if group == 'vertex':
            self._subdivide(ob, max_edge)
        if solid:
            self._solid_of(ob)
        lo, hi = self.bounds(ob)
        log(f'prop {pid}: materials {[m.name for m in me.materials]} box x {lo[0]:.2f}..{hi[0]:.2f} y {lo[1]:.2f}..{hi[1]:.2f} z {lo[2]:.2f}..{hi[2]:.2f} tris {sum(len(p.vertices) - 2 for p in me.polygons)}')
        return ob

    def _subdivide(self, ob, max_edge, cap=60000):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        for _ in range(5):
            long = [e for e in bm.edges if e.calc_length() > max_edge]
            if not long or len(bm.verts) + len(long) > cap:
                break
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.to_mesh(ob.data)
        bm.free()

    # ================================================================ lights
    def _light(self, typ, pos, power, col, group, **k):
        d = bpy.data.lights.new('l', typ)
        d.energy = power
        d.color = self.lightcolor(col)
        o = bpy.data.objects.new('l', d)
        o.location = pos
        self.sc.collection.objects.link(o)
        for a, b in k.items():
            setattr(d, a, b)
        self._lights[group].append(o)
        return o

    @staticmethod
    def _aim(o, aim):
        o.rotation_euler = Vector(aim).normalized().to_track_quat('-Z', 'Y').to_euler()

    def point_light(self, pos, power, col='2800K', radius=.04, group='lamp'):
        o = self._light('POINT', pos, power, col, group, shadow_soft_size=radius)
        o.visible_camera = False
        return o

    def spot_light(self, pos, power, col='3000K', angle=95, blend=.8, aim=(0, 0, -1), radius=.03, group='lamp'):
        o = self._light('SPOT', pos, power, col, group, shadow_soft_size=radius, spot_size=math.radians(angle), spot_blend=blend)
        self._aim(o, aim)
        o.visible_camera = False
        return o

    def area_light(self, pos, aim, sx, sy, power, col='3500K', group='lamp', glossy=True, spread=180):
        """Rectangle light. sx/sy are its sides (for aim=(0,0,-1): sx along x, sy along y)."""
        o = self._light('AREA', pos, power, col, group, shape='RECTANGLE', size=sx, size_y=sy, spread=math.radians(spread))
        self._aim(o, aim)
        o.visible_camera = False
        o.visible_glossy = glossy
        return o

    def fill(self, pos, aim, sx, sy, power, col='4500K', group='lamp'):
        """Invisible soft light (photographer's fill): brightens without appearing in reflections."""
        return self.area_light(pos, aim, sx, sy, power, col, group, glossy=False)

    def downlight(self, x, y, z=None, power=45, angle=115, col='4000K', r=.045, ring=None, group='lamp'):
        """Recessed ceiling spot: trim ring + glowing lens + spot light."""
        z = self.H if z is None else z
        ring = ring or self.metal('dl_ring', 'chrome', .25)
        lens = self.emit('dl_lens', '3600K', 14, web=5)
        self.lathe((x, y, z - .012), [(r + .016, .012), (r + .014, .003), (r + .006, 0), (r, .006)], ring, 28, group='probe', name='dl')
        ring_v = [(x + r * math.cos(-a * math.pi / 12), y + r * math.sin(-a * math.pi / 12), z - .006) for a in range(24)]
        d = self.mesh(ring_v, [tuple(range(24))], lens, 'probe', name='dllens')     # one flat disc facing down
        d['nodiffuse'] = True
        lens.cycles.emission_sampling = 'NONE'
        self.spot_light((x, y, z - .03), power, col, angle, .85, group=group, radius=.035)

    def led(self, p0, p1, aim=(0, 0, -1), width=.012, power=9.0, col='3000K', strength=9.0, group='lamp', emit=True, light=True):
        """LED strip from p0 to p1 shining toward aim. power = watts per metre."""
        a, b = Vector(p0), Vector(p1)
        d = b - a
        L = d.length
        d.normalize()
        n = Vector(aim).normalized()
        side = d.cross(n).normalized()
        if emit:
            m = self.emit(f'led_{col}_{strength}_{group}'.replace('.', '_'), col, strength, group=group, web=min(strength, 4.5))
            q = [a - side * width / 2, b - side * width / 2, b + side * width / 2, a + side * width / 2]
            o = self.mesh([tuple(v + n * .001) for v in q], [(0, 1, 2, 3)], m, 'probe', name='led')
            o['nodiffuse'] = True
            m.cycles.emission_sampling = 'NONE'     # its area light does the lighting
        if light:
            c = (a + b) / 2 + n * .012
            l = self._light('AREA', tuple(c), power * L, col, group, shape='RECTANGLE', size=L, size_y=max(width, .01))
            z = -n
            x = d - z * d.dot(z)
            x.normalize()
            y = z.cross(x)
            l.rotation_euler = Matrix(((x.x, y.x, z.x), (x.y, y.y, z.y), (x.z, y.z, z.z))).to_euler()
            l.visible_camera = False
            l.visible_glossy = not emit

    # ================================================================ registration
    def spot(self, name, pos, target, camera=True, lens=None):
        """Camera spot (web button + preview camera). The first one is where the visitor arrives."""
        self.meta['spots'].append(dict(name=name, pos=t3(pos), target=t3(target)))
        if camera:
            self.camera(name, pos, target, lens)

    def camera(self, name, pos, target, lens=None):
        """Preview-only camera. lens in mm; default = the web's vertical field of view."""
        self._cams[name] = (tuple(pos), tuple(target), lens)

    def walk(self, x0, y0, x1, y1):
        self.meta['walk'] = [round(min(x0, x1), 3), round(-max(y0, y1), 3), round(max(x0, x1), 3), round(-min(y0, y1), 3)]

    def solid(self, x0, y0, x1, y1):
        """Rectangle (Blender x,y) the visitor cannot walk into."""
        self.meta['solids'].append([round(min(x0, x1), 3), round(-max(y0, y1), 3), round(max(x0, x1), 3), round(-min(y0, y1), 3)])

    def _solid_of(self, ob):
        lo, hi = self.bounds(ob)
        self.solid(float(lo[0]), float(lo[1]), float(hi[0]), float(hi[1]))

    def hotspot(self, kind, center, size):
        """Clickable box. kind: 'lamp' | 'tv' | 'curtain'."""
        assert kind in ('lamp', 'tv', 'curtain')
        self.meta['hotspots'].append(dict(type=kind, pos=t3(center), size=[round(size[0], 3), round(size[2], 3), round(size[1], 3)]))

    def door(self, to, center, normal, width=.9, height=2.1, label=None):
        """Door to another room. center=(x,y) on the wall, normal=(nx,ny) pointing into this room."""
        names = dict(bedroom='Yotoqxona', living='Mehmonxona', kitchen='Oshxona', bath='Hammom')
        self.meta['doors'].append(dict(to=to, pos=t3((center[0], center[1], 0)), normal=t3((normal[0], normal[1], 0)), width=width, height=height, label=label or names.get(to, to)))

    def tv(self, center, normal, width, height, power=None, body=True, depth=.035):
        """TV screen (centre of the glass, normal into the room). Adds the set, its light (tv group) and a click area."""
        t, v, n = self._basis(normal)
        c = Vector(center)
        if body:
            self.oriented_box(tuple(c - n * (depth / 2 + .001)), normal, (width + .016, height + .016, depth), self.plain('tv_body', '#08080a', rough=.3), bevel=.004)
        q = [c - t * width / 2 - v * height / 2, c + t * width / 2 - v * height / 2, c + t * width / 2 + v * height / 2, c - t * width / 2 + v * height / 2]
        scr = self.plain('tv_glass', '#050506', rough=.08, spec=.6)
        o = self.mesh([tuple(p + n * .0012) for p in q], [(0, 1, 2, 3)], scr, 'probe', name='tvscreen')
        o['noexport'] = True
        l = self._light('AREA', tuple(c + n * .06), power or 14 * width * height, (.22, .46, 1.0), 'tv', shape='RECTANGLE', size=width, size_y=height)
        l.rotation_euler = Matrix(((-t.x, v.x, -n.x), (-t.y, v.y, -n.y), (-t.z, v.z, -n.z))).to_euler()
        l.visible_camera = False
        self.meta['tv'].append(dict(pos=t3(c + n * .002), normal=t3(n), up=t3(v), width=round(width, 3), height=round(height, 3)))
        ext = [abs(t[i]) * width + abs(v[i]) * height + abs(n[i]) * .12 for i in range(3)]
        self.hotspot('tv', tuple(c), ext)

    def mirror(self, center, normal, width, height, strength=1.0, tint='#d8d8d8', frame=None):
        """Planar mirror (web: true reflection). strength<1 = a glossy sheet over whatever is behind it
        (stretch ceiling, lacquered panel, black glass): place it 2 mm in front of that surface. normal may be (0,0,-1)."""
        t, v, n = self._basis(normal)
        c = Vector(center)
        q = [c - t * width / 2 - v * height / 2, c + t * width / 2 - v * height / 2, c + t * width / 2 + v * height / 2, c - t * width / 2 + v * height / 2]
        name = f'mirror{len(self.meta["mirrors"])}'
        m = self._new_mat(name + '_m', 'mirror')
        nt = m.node_tree
        nt.nodes.remove(self._bsdf(m))
        out = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL')
        gl = nt.nodes.new('ShaderNodeBsdfGlossy')
        gl.inputs['Color'].default_value = (*color(tint), 1)
        gl.inputs['Roughness'].default_value = 0
        tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        mix = nt.nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value = strength
        nt.links.new(tr.outputs[0], mix.inputs[1])
        nt.links.new(gl.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs[0])
        o = self.mesh([tuple(p) for p in q], [(0, 1, 2, 3)], m, 'probe', name=name)
        o['noexport'] = True
        self.meta['mirrors'].append(dict(pos=t3(c), normal=t3(n), up=t3(v), width=round(width, 3), height=round(height, 3), strength=strength, tint=[round(x, 4) for x in color(tint)]))

    def window(self, x0, x1, z0, z1, mullions=(), transoms=(), frame=None, glass=True, depth=.12):
        """Window in the front wall (cut the same hole with shell(holes={'front': [(x0,x1,z0,z1)]})): reveal, frame, glass."""
        frame = frame or self.plain('win_frame', '#2b2a29', rough=.4)
        rev = self.plain('win_reveal', '#d9d6cf', rough=.7)
        self.recess('front', x0, x1, z0, z1, depth, rev)
        y = -depth + .03
        for x in [x0 + .025, x1 - .025, *mullions]:
            self.box((x, y, (z0 + z1) / 2), (.05, .07, z1 - z0), frame, .004, group='furn')
        for z in [z0 + .025, z1 - .025, *transoms]:
            self.box(((x0 + x1) / 2, y, z), (x1 - x0, .065, .05), frame, .004, group='furn')
        if glass:
            g = self.mesh([(x0, y - .01, z0), (x1, y - .01, z0), (x1, y - .01, z1), (x0, y - .01, z1)], [(0, 1, 2, 3)], self.glass('win_glass', '#ffffff', 0.0, 0.0), 'probe', name='winglass')
            g['noexport'] = True
        self.meta['window'] = dict(pos=t3(((x0 + x1) / 2, y, (z0 + z1) / 2)), width=round(x1 - x0, 3), height=round(z1 - z0, 3), glass=glass)

    def probe(self, pos, bmin=None, bmax=None):
        """Reflection probe + its box (for parallax). Several allowed; each mesh uses the nearest one."""
        W, D, H = self.W / 2, self.D, self.H
        bmin, bmax = bmin or (-W, 0, 0), bmax or (W, D, H)
        a, b = t3(bmin), t3(bmax)
        self.meta['probes'].append(dict(p=tuple(pos), pos=t3(pos), min=[min(a[i], b[i]) for i in range(3)], max=[max(a[i], b[i]) for i in range(3)]))

    # ================================================================ finishing
    def _select(self, obs, act=None):
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs:
            o.hide_set(False)
            o.select_set(True)
        bpy.context.view_layer.objects.active = act or obs[0]

    def _box_uv(self, ob, only=None):
        """Metre-based box projection into UVMap (per material tile/rotation)."""
        me = ob.data
        if 'UVMap' not in me.uv_layers:
            me.uv_layers.new(name='UVMap')
        nl = len(me.loops)
        uv = np.empty(nl * 2, np.float32)
        me.uv_layers['UVMap'].data.foreach_get('uv', uv)
        uv = uv.reshape(nl, 2)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        lv = np.empty(nl, np.int32)
        me.loops.foreach_get('vertex_index', lv)
        uvm = None
        if 'uvm' in me.uv_layers:
            uvm = np.empty(nl * 2, np.float32)
            me.uv_layers['uvm'].data.foreach_get('uv', uvm)
            uvm = uvm.reshape(nl, 2)
        tiles = []
        for m in me.materials:
            info = self._mats.get(m.name, {}) if m else {}
            t = info.get('tile')
            tiles.append((t if isinstance(t, tuple) else (1.0, 1.0), info.get('rotate', 0), t == 'own'))
        for p in me.polygons:
            if only is not None and p.material_index not in only:
                continue
            (tx, ty), rot, own = tiles[p.material_index] if tiles else ((1, 1), 0, False)
            li = np.arange(p.loop_start, p.loop_start + p.loop_total)
            if uvm is not None and only is None:
                q = uvm[li].copy()
            else:
                n = p.normal
                ax = max(range(3), key=lambda i: abs(n[i]))
                c = co[lv[li]]
                s = 1 if n[ax] >= 0 else -1
                if ax == 0:
                    q = np.stack([c[:, 1] * s, c[:, 2]], 1)
                elif ax == 1:
                    q = np.stack([c[:, 0] * -s, c[:, 2]], 1)
                else:
                    q = np.stack([c[:, 0], c[:, 1] * s], 1)
            if not own:
                if rot:
                    a = math.radians(rot)
                    q = q @ np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]], np.float32).T
                q = q / np.array([tx, ty], np.float32)
            uv[li] = q
        me.uv_layers['UVMap'].data.foreach_set('uv', uv.ravel())

    def _prepare_uvs(self):
        for ob in self._objs:
            me = ob.data
            if 'uvm' in me.uv_layers:
                if 'UVMap' not in me.uv_layers:
                    self._box_uv(ob)
                me.uv_layers.remove(me.uv_layers['uvm'])
            elif 'UVMap' not in me.uv_layers:
                if any(self._mats.get(m.name, {}).get('tile') == 'own' for m in me.materials if m):
                    me.uv_layers.new(name='UVMap')
                else:
                    self._box_uv(ob)

    def _world(self, strength):
        sc = self.sc
        wd = sc.world
        if wd is None:
            wd = sc.world = bpy.data.worlds.new('w')
            wd.use_nodes = True
            nt = wd.node_tree
            bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
            tc = nt.nodes.new('ShaderNodeTexCoord')
            sep = nt.nodes.new('ShaderNodeSeparateXYZ')
            nt.links.new(tc.outputs['Generated'], sep.inputs[0])
            ramp = nt.nodes.new('ShaderNodeValToRGB')
            mr = nt.nodes.new('ShaderNodeMapRange')
            mr.inputs['From Min'].default_value = -1
            nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
            nt.links.new(mr.outputs[0], ramp.inputs[0])
            el = ramp.color_ramp.elements
            el[0].position, el[0].color = .30, (.05, .045, .05, 1)
            el[1].position, el[1].color = .50, (.30, .22, .30, 1)
            e = el.new(.58)
            e.color = (.14, .24, .62, 1)
            e = el.new(1.0)
            e.color = (.05, .11, .40, 1)
            nt.links.new(ramp.outputs[0], bg.inputs[0])
        next(n for n in wd.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = strength

    def _state(self, s):
        """'lamp' = only lamps, 'night' = only the sky, 'tv' = only TVs, 'view' = lamps + sky (preview)."""
        lamp = s in ('lamp', 'view')
        for k, ls in self._lights.items():
            for o in ls:
                o.hide_render = not ((k == 'lamp' and lamp) or (k == 'tv' and s == 'tv'))
        for info in self._mats.values():
            if info['kind'] == 'emit':
                p = self._bsdf(info['m'])
                on = (info['group'] == 'lamp' and lamp) or (info['group'] == 'tv' and s == 'tv') or (info['group'] == 'none' and s in ('view', 'tv', 'night', 'lamp'))
                p.inputs['Emission Strength'].default_value = info['emit'] if on else 0
        # web bilan bir xil: chiroq o'chiq = tun * night[0], yoniq = tun * night[1]
        self._world(dict(lamp=0.0, night=1.1 * (self.night[0] if self.args.preview else 1.0), tv=0.0, view=1.1 * self.night[1])[s])

    def finish(self):
        if not self.meta['probes']:
            self.probe((0, self.D / 2, min(1.5, self.H * .55)))
        if not self.meta['spots']:
            self.spot('Umumiy', (self.W / 2 - .4, self.D - .4, 1.6), (-self.W / 4, self.D / 4, 1.0))
        for o in self._objs:
            if o.get('nodiffuse'):
                o.visible_diffuse = False
        self._prepare_uvs()
        log(f'scene ready: {len(self._objs)} objects, {sum(len(p.vertices) - 2 for o in self._objs for p in o.data.polygons)} tris')
        if self.args.preview:
            self._preview()
        else:
            self._bake()

    # ---------------------------------------------------------------- preview
    def _view_settings(self):
        sc = self.sc
        vt = dict(neutral='Khronos PBR Neutral', agx='AgX', aces='ACES 1.3')[self.tonemap]
        try:
            sc.view_settings.view_transform = vt
        except TypeError:
            sc.view_settings.view_transform = 'AgX'
        sc.view_settings.exposure = math.log2(self.exposure)

    def _render_setup(self, samples, denoise=True):
        cy = self.sc.cycles
        cy.samples = samples
        cy.use_adaptive_sampling = True
        cy.adaptive_threshold = .05
        cy.max_bounces = 5
        cy.diffuse_bounces = 3
        cy.glossy_bounces = 3
        cy.transmission_bounces = 4
        cy.transparent_max_bounces = 16
        cy.caustics_reflective = False
        cy.caustics_refractive = False
        cy.sample_clamp_indirect = 6
        cy.use_denoising = denoise

    def _preview(self):
        sc = self.sc
        self._render_setup(self.spp)
        sc.cycles.use_fast_gi = False
        sc.render.use_persistent_data = True
        w, h = (int(v) for v in self.args.res.split('x'))
        sc.render.resolution_x, sc.render.resolution_y = w, h
        sc.render.image_settings.file_format = 'PNG'
        self._view_settings()
        cam = bpy.data.cameras.new('c')
        co = bpy.data.objects.new('c', cam)
        sc.collection.objects.link(co)
        sc.camera = co
        cam.clip_start = .04
        names = self.args.cam.split(',') if self.args.cam else list(self._cams)
        states = ['view', 'night', 'tv'] if self.args.state == 'all' else [dict(lamp='view').get(self.args.state, self.args.state)]
        for s in states:
            self._state(s)
            for n in names:
                pos, target, lens = self._cams[n]
                if lens:
                    cam.sensor_fit = 'AUTO'
                    cam.lens = lens
                else:
                    cam.sensor_fit = 'VERTICAL'
                    cam.angle_y = math.radians(self.fov)
                cam.shift_y = getattr(self, 'cam_shift', {}).get(n, 0.0)     # optional lens shift per preview camera
                co.location = pos
                co.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
                suffix = '' if s == 'view' else f'_{s}'
                sc.render.filepath = f'{self.bake_dir}/preview_{n}{suffix}.png'
                t = time.time()
                bpy.ops.render.render(write_still=True)
                log(f'preview {sc.render.filepath} ({time.time() - t:.0f}s)')

    # ---------------------------------------------------------------- bake
    def _join(self):
        """Group objects into the meshes that will be exported."""
        probes = self.meta['probes']
        groups, extra = {}, []
        for o in self._objs:
            if o.get('noexport'):
                extra.append(o)
                continue
            me = o.data
            kinds = {self._mats.get(m.name, {}).get('kind', 'std') for m in me.materials if m}
            mode = o['bk']
            if kinds == {'emit'}:
                mode = 'emit'
            elif kinds == {'glass'}:
                mode = 'glass'
            elif kinds == {'sheer'} and mode != 'curtain':
                mode = 'vertex'
            lo, hi = self.bounds(o)
            c = (lo + hi) / 2
            pi = min(range(len(probes)), key=lambda i: float(np.sum((np.array(probes[i]['p']) - c) ** 2))) if len(probes) > 1 else 0
            nd = bool(o.get('nodiffuse'))
            key = ('curtain', pi, o['cname']) if mode == 'curtain' else (mode, pi, 'nd' if nd else '')
            groups.setdefault(key, []).append(o)
        out = []
        for (mode, pi, tag), obs in groups.items():
            # a common UV / colour attribute set, so joining keeps everything
            cols = {a.name for o in obs for a in o.data.color_attributes}
            for o in obs:
                me = o.data
                for name in cols:
                    if name not in me.color_attributes:
                        a = me.color_attributes.new(name, 'BYTE_COLOR', 'CORNER')
                        a.data.foreach_set('color', np.ones(len(me.loops) * 4, np.float32))
                if 'UVMap' not in me.uv_layers:
                    me.uv_layers.new(name='UVMap')
                for n in [l.name for l in me.uv_layers if l.name != 'UVMap']:
                    me.uv_layers.remove(me.uv_layers[n])
                me.uv_layers['UVMap'].active_render = True
            nd = tag == 'nd'
            self._select(obs)
            if len(obs) > 1:
                bpy.ops.object.join()
            ob = bpy.context.view_layer.objects.active
            name = tag if mode == 'curtain' else (mode if len(probes) == 1 else f'{mode}_p{pi}') + ('_nd' if nd else '')
            ob.name = name
            ob.data.name = name
            for k in list(ob.keys()):
                del ob[k]
            ob['bk'] = mode
            ob['probe'] = pi
            ob.visible_diffuse = not nd
            out.append(ob)
        return out, extra

    def _bake(self):
        import oidn
        sc = self.sc
        obs, extra = self._join()
        self._objs = obs + extra
        atlases = [o for o in obs if o['bk'] not in ('vertex', 'curtain', 'probe', 'emit', 'glass')]
        vertex = [o for o in obs if o['bk'] in ('vertex', 'curtain')]
        for o in atlases:
            me = o.data
            me.uv_layers.new(name='lm')
            me.uv_layers.active = me.uv_layers['lm']
            me.uv_layers['UVMap'].active_render = True
            self._select([o])
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0015, area_weight=.3, correct_aspect=True, scale_to_bounds=False)
            bpy.ops.object.mode_set(mode='OBJECT')
            me.uv_layers['UVMap'].active_render = True
            log('unwrapped', o.name, len(me.vertices), 'verts')
        # an image node in every material: bake target (atlases) - harmless elsewhere
        nodes = {}
        for m in bpy.data.materials:
            if not m.use_nodes:
                continue
            t = m.node_tree.nodes.new('ShaderNodeTexImage')
            t.name = 'BAKE'
            t.select = True
            m.node_tree.nodes.active = t
            nodes[m.name] = t
        self._render_setup(self.spp, False)
        cy = sc.cycles
        cy.max_bounces = 7
        cy.diffuse_bounces = 5
        cy.adaptive_threshold = .02 if self.draft else .008
        bk = sc.render.bake
        bk.use_pass_direct = True
        bk.use_pass_indirect = True
        bk.use_pass_color = False
        bk.margin = 4
        bk.margin_type = 'EXTEND'
        states = ['lamp', 'night'] + (['tv'] if self._lights['tv'] else [])
        sizes = {}
        for o in atlases:
            big = o['bk'] in ('shell', 'furn')
            s = 2048 if big else 1024
            sizes[o.name] = (s // 4 if self.draft else s, s // 4 if self.draft else s // 2)
        raw = {}
        vraw = {}
        for o in vertex:
            a = o.data.color_attributes.new('_bk', 'FLOAT_COLOR', 'CORNER')
            o['_prevcol'] = o.data.color_attributes.active_color_index
        for s in states:
            self._state(s)
            for o in atlases:
                size = sizes[o.name][0 if s == 'lamp' else 1]
                im = bpy.data.images.new(f'{o.name}_{s}', size, size, float_buffer=True, alpha=False)
                for m in o.data.materials:
                    nodes[m.name].image = im
                    m.node_tree.nodes.active = nodes[m.name]
                o.data.uv_layers.active = o.data.uv_layers['lm']
                self._select([o])
                cy.samples = self.spp
                t = time.time()
                bpy.ops.object.bake(type='DIFFUSE', target='IMAGE_TEXTURES')
                a = np.empty(size * size * 4, 'f')
                im.pixels.foreach_get(a)
                raw[o.name, s] = a.reshape(size, size, 4)[..., :3].copy()
                bpy.data.images.remove(im)
                log(f'baked {o.name} {s} {size}px ({time.time() - t:.0f}s)')
            if vertex:
                for o in vertex:
                    o.data.color_attributes.active_color = o.data.color_attributes['_bk']
                self._select(vertex)
                cy.samples = min(1024, max(128, self.spp * 6))  # vertex bake arzon; kam namunada mato dog'li chiqadi
                t = time.time()
                bpy.ops.object.bake(type='DIFFUSE', target='VERTEX_COLORS')
                for o in vertex:
                    a = np.empty(len(o.data.loops) * 4, 'f')
                    o.data.color_attributes['_bk'].data.foreach_get('color', a)
                    vraw[o.name, s] = a.reshape(-1, 4)[:, :3].copy()
                log(f'baked vertex light {s}: {sum(len(o.data.loops) for o in vertex)} corners ({time.time() - t:.0f}s)')
        for m in bpy.data.materials:
            if m.use_nodes and 'BAKE' in m.node_tree.nodes:
                m.node_tree.nodes.remove(m.node_tree.nodes['BAKE'])
        # light tints of the night / tv layers (stored as luminance in one image)
        lum = np.array([.2126, .7152, .0722], 'f')
        tint = {}
        for s in ('night', 'tv'):
            acc = np.zeros(3)
            for d in (raw, vraw):
                for (n, st), a in d.items():
                    if st == s:
                        acc += a.reshape(-1, 3).sum(0)
            L = float(acc @ lum)
            tint[s] = [round(float(v), 4) for v in (acc / L if L > 1e-6 else np.ones(3))]
        # vertex light -> attributes
        for o in vertex:
            o.data.color_attributes.remove(o.data.color_attributes['_bk'])
            if len(o.data.color_attributes):
                o.data.color_attributes.active_color_index = 0
            del o['_prevcol']
            W = _VertexWeld(o.data)
            L = W.smooth(vraw[o.name, 'lamp'])
            N = W.smooth(vraw[o.name, 'night']) @ lum
            T = W.smooth(vraw[o.name, 'tv']) @ lum if 'tv' in states else np.zeros_like(N)
            for an, data in (('_LAMP', L), ('_NT', np.stack([N, T, np.zeros_like(N)], 1))):
                a = o.data.attributes.new(an, 'FLOAT_VECTOR', 'CORNER')
                a.data.foreach_set('vector', data.astype('f').ravel())
        # export
        if os.path.isdir(self.out):
            for f in os.listdir(self.out):
                if re.match(r'(lm_|env|room\.)', f):
                    os.remove(os.path.join(self.out, f))
        os.makedirs(self.out, exist_ok=True)
        glb = os.path.join(self.bake_dir, 'export.glb')
        self._select(obs)
        for o in obs:
            if o.data.uv_layers:
                o.data.uv_layers['UVMap'].active_render = True
        bpy.ops.export_scene.gltf(filepath=glb, use_selection=True, export_format='GLB', export_materials='EXPORT', export_image_format='WEBP', export_image_quality=86,
                                  export_yup=True, export_animations=False, export_extras=True, export_attributes=True, export_cameras=False, export_lights=False)
        log('exported', os.path.getsize(glb) // 1024, 'KB')
        # denoise + pack atlases
        J, bin_ = _glb_read(glb)
        islands = _glb_islands(J, bin_)
        den = _Denoiser(oidn)
        meta_at = {}
        lit = {}      # denoised lamp light per atlas (only used when self.bevel_light_aware)
        rng = np.random.RandomState(0)
        for o in atlases:
            name = o.name
            L_, N_ = raw[name, 'lamp'], raw[name, 'night']
            T_ = raw.get((name, 'tv'), np.zeros_like(N_))
            M = {z: _label_image(islands[name], z) for z in {len(L_), len(N_)}}
            F = {z: _filler(m) for z, m in M.items()}
            R = {z: _pre(m) for z, m in M.items()}
            L_, N_, T_ = [F[len(a)](den(R[len(a)](a))) for a in (L_, N_, T_)]
            n, t = N_ @ lum, T_ @ lum
            a, b = np.percentile(n, 99.7) + 1e-6, np.percentile(t, 99.7) + 1e-6
            lit[name] = L_
            r1 = _save_lm(L_, f'{self.out}/lm_{name}_lamp.webp', rng)
            r2 = _save_lm(np.dstack([n / a, t / b, 0 * n]), f'{self.out}/lm_{name}_nt.webp', rng)
            meta_at[name] = dict(lamp=f'lm_{name}_lamp.webp', nt=f'lm_{name}_nt.webp', k=[r1, float(a) * r2, float(b) * r2])
        _bevel_fix(J, bin_, {o.name: sizes[o.name][0] for o in atlases}, os.path.join(self.out, 'room.glb'),
                   light=lit if getattr(self, 'bevel_light_aware', False) else None)
        log('atlases packed, room.glb', os.path.getsize(os.path.join(self.out, 'room.glb')) // 1024, 'KB')
        # environment probes
        self._state('lamp')
        cam = bpy.data.cameras.new('c')
        co = bpy.data.objects.new('c', cam)
        sc.collection.objects.link(co)
        sc.camera = co
        cam.type = 'PANO'
        try:
            cam.panorama_type = 'EQUIRECTANGULAR'
        except Exception:
            cam.cycles.panorama_type = 'EQUIRECTANGULAR'
        co.rotation_euler = (math.radians(90), 0, math.radians(-90))     # image centre = +X, matching three.js
        sc.render.image_settings.file_format = 'HDR'
        sc.view_settings.view_transform = 'Standard'
        sc.view_settings.exposure = 0
        probes = []
        for i, p in enumerate(self.meta['probes']):
            e = dict(pos=p['pos'], min=p['min'], max=p['max'])
            co.location = p['p']
            for s in states:
                self._state(s)
                big = s == 'lamp'
                w = (1024 if big else 512) // (2 if self.draft else 1)
                sc.render.resolution_x, sc.render.resolution_y = w, w // 2
                self._render_setup(max(16, min(self.spp, 96)) if big else max(12, min(self.spp, 48)))
                sc.render.filepath = f'{self.out}/env{i}_{s}.hdr'
                bpy.ops.render.render(write_still=True)
                e[s] = f'env{i}_{s}.hdr'
            probes.append(e)
            log('probe', i, 'done')
        # room.json
        W, D, H = self.W / 2, self.D, self.H
        meta = dict(self.meta, version=1, id=self.id, box=dict(min=[-W, 0, -D], max=[W, H, 0]), exposure=self.exposure, tonemap=self.tonemap, fov=self.fov,
                    night=self.night, curtain=self.curtain_default, glb='room.glb', atlases=meta_at, tint=tint, probes=probes, stamp=int(time.time()), draft=self.draft, spp=self.spp)
        if meta['walk'] is None:
            meta['walk'] = [-W, -D, W, 0]
        json.dump(meta, open(f'{self.out}/room.json', 'w'), ensure_ascii=False, indent=1)
        self._credits()
        log('DONE ->', self.out, f'{sum(os.path.getsize(os.path.join(self.out, f)) for f in os.listdir(self.out)) / 1e6:.1f} MB')

    def _credits(self):
        out = []
        f = os.path.join(TOOLS, '.cache', 'props', self.id, 'credits.json')
        if os.path.exists(f):
            out = [c for c in json.load(open(f)) if c['id'] in self.used_props]
        if self.used_materials:
            out.append(dict(id='materials', title='PBR materiallar: ' + ', '.join(sorted(self.used_materials)), author='MatSynth (Vecchio, Deschaintre)', license='CC0', url='https://huggingface.co/datasets/gvecchio/MatSynth'))
        json.dump(out, open(f'{self.out}/credits.json', 'w'), ensure_ascii=False, indent=1)


# ==================================================================== post-processing helpers
class _VertexWeld:
    """Average / smooth per-corner baked light over corners that share position and normal."""

    def __init__(self, me):
        nl = len(me.loops)
        co = np.empty(len(me.vertices) * 3, 'f')
        me.vertices.foreach_get('co', co)
        lv = np.empty(nl, np.int32)
        me.loops.foreach_get('vertex_index', lv)
        nr = np.empty(nl * 3, 'f')
        me.corner_normals.foreach_get('vector', nr)
        P = co.reshape(-1, 3)[lv]
        N = nr.reshape(-1, 3)
        key = np.concatenate([np.round(P * 1000), np.round(N * 2.2)], 1).astype(np.int64)
        _, self.w = np.unique(key, axis=0, return_inverse=True)
        self.w = self.w.ravel()
        self.n = int(self.w.max()) + 1
        self.cnt = np.bincount(self.w, minlength=self.n).astype('f')
        start = np.empty(len(me.polygons), np.int32)
        total = np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get('loop_start', start)
        me.polygons.foreach_get('loop_total', total)
        nxt = np.arange(nl) + 1
        nxt[start + total - 1] = start
        a, b = self.w, self.w[nxt]
        ok = a != b
        self.a = np.concatenate([a[ok], b[ok]])
        self.b = np.concatenate([b[ok], a[ok]])
        length = np.linalg.norm(P - P[nxt], axis=1)[ok]
        self.len = np.concatenate([length, length])

    def smooth(self, val, iters=4):
        v = np.stack([np.bincount(self.w, val[:, i], self.n) / self.cnt for i in range(3)], 1)
        lum = v @ np.array([.2126, .7152, .0722])
        bad = lum < max(1e-5, np.percentile(lum, 60) * .004)     # buried inside other geometry
        wgt = 1.0 / (self.len + .01)
        for it in range(3 + iters):
            fill = it < 3
            good = (~bad[self.b]) if fill else np.ones(len(self.b), bool)
            s = np.bincount(self.a[good], wgt[good], self.n)
            acc = np.stack([np.bincount(self.a[good], wgt[good] * v[self.b[good], i], self.n) for i in range(3)], 1)
            has = s > 0
            if fill:
                m = bad & has
                v[m] = acc[m] / s[m, None]
                bad = bad & ~has
            else:
                v[has] = .5 * v[has] + .5 * acc[has] / s[has, None]
        return v[self.w]


class _Denoiser:
    def __init__(self, oidn):
        self.o = oidn
        self.dev = oidn.NewDevice()
        oidn.CommitDevice(self.dev)

    def __call__(self, a):
        o = self.o
        a = np.ascontiguousarray(a.astype('f'))
        r = np.zeros_like(a)
        f = o.NewFilter(self.dev, 'RTLightmap')
        o.SetSharedFilterImage(f, 'color', a, o.FORMAT_FLOAT3, a.shape[1], a.shape[0])
        o.SetSharedFilterImage(f, 'output', r, o.FORMAT_FLOAT3, a.shape[1], a.shape[0])
        o.CommitFilter(f)
        o.ExecuteFilter(f)
        e = o.GetDeviceError(self.dev)
        if e and e[0]:
            print('OIDN', e)
        o.ReleaseFilter(f)
        return np.maximum(r, 0)


def _glb_read(path):
    d = open(path, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    J = json.loads(d[20:20 + n])
    return J, d[28 + n:]


_CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
_NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def _rd(J, B, i):
    a = J['accessors'][i]
    v = J['bufferViews'][a['bufferView']]
    assert 'byteStride' not in v or v['byteStride'] == np.dtype(_CT[a['componentType']]).itemsize * _NC[a['type']]
    return np.frombuffer(B, _CT[a['componentType']], a['count'] * _NC[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1).copy()


def _glb_islands(J, B):
    out = {}
    for nd in J['nodes']:
        if 'mesh' not in nd:
            continue
        U, P, T, off = [], [], [], 0
        for p in J['meshes'][nd['mesh']]['primitives']:
            if 'TEXCOORD_1' not in p['attributes']:
                continue
            u = _rd(J, B, p['attributes']['TEXCOORD_1'])
            U.append(u)
            P.append(_rd(J, B, p['attributes']['POSITION']))
            T.append(_rd(J, B, p['indices']).reshape(-1, 3).astype(int) + off)
            off += len(u)
        if U:
            out[nd['name']] = [(np.vstack(P), np.vstack(U).astype(float), np.vstack(T))]
    return out


def _label_image(parts, size):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    img = np.zeros((size, size), np.int32)
    base = 1
    for pos, uv, T in parts:
        _, w = np.unique(np.round(np.hstack([pos * 2e4, uv * 3e4])).astype(np.int64), axis=0, return_inverse=True)
        W = w.ravel()[T]
        N = W.max() + 1
        lab = connected_components(coo_matrix((np.ones(len(W) * 2), (np.r_[W[:, 0], W[:, 1]], np.r_[W[:, 1], W[:, 2]])), shape=(N, N)), directed=False)[1][W[:, 0]] + base
        base = lab.max() + 1
        Q = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)[T] * size - .5
        lo = np.ceil(Q.min(1)).astype(int).clip(0)
        hi = np.floor(Q.max(1)).astype(int).clip(max=size - 1)
        for q, l, h, k in zip(Q, lo, hi, lab):
            if (h < l).any():
                continue
            y, x = np.mgrid[l[1]:h[1] + 1, l[0]:h[0] + 1]
            e = [(q[(i + 1) % 3, 0] - q[i, 0]) * (y - q[i, 1]) - (q[(i + 1) % 3, 1] - q[i, 1]) * (x - q[i, 0]) for i in range(3)]
            m = ((e[0] >= 0) & (e[1] >= 0) & (e[2] >= 0)) | ((e[0] <= 0) & (e[1] <= 0) & (e[2] <= 0))
            img[l[1]:h[1] + 1, l[0]:h[0] + 1][m] = k
    return img


def _filler(L):
    """Pixels outside / on the rim of an island take the value of the nearest inner pixel of the same island."""
    from scipy.ndimage import distance_transform_edt
    I = L > 0
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            I &= np.roll(L, (dy, dx), (0, 1)) == L
    has = np.zeros(L.max() + 1, bool)
    has[np.unique(L[I])] = True
    src = I | ((L > 0) & ~has[L])
    iy, ix = distance_transform_edt(~src, return_distances=False, return_indices=True)
    keep = (L > 0) & (L[iy, ix] != L)
    yy, xx = np.indices(L.shape)
    iy = np.where(keep, yy, iy)
    ix = np.where(keep, xx, ix)
    return lambda a: a[iy, ix]


def _pre(L):
    """Before denoising: mirror islands into the gaps; blur inside very thin islands."""
    from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum, find_objects
    iy, ix = distance_transform_edt(L == 0, return_distances=False, return_indices=True)
    yy, xx = np.indices(L.shape)
    n = len(L)
    ry, rx = (2 * iy - yy).clip(0, n - 1), (2 * ix - xx).clip(0, n - 1)
    ok = L[ry, rx] == L[iy, ix]
    ry = np.where(ok, ry, iy)
    rx = np.where(ok, rx, ix)
    brd = np.zeros(L.shape, bool)
    for d in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        brd |= np.roll(L, d, (0, 1)) != L
    E = distance_transform_edt(~brd)
    thick = maximum(E, L, np.arange(L.max() + 1))
    thin = [k for k in range(1, L.max() + 1) if thick[k] < 6]
    bb = find_objects(L)

    def f(a):
        a = a.copy()
        for k in thin:
            if bb[k - 1] is None:
                continue
            b = tuple(slice(max(0, s.start - 1), s.stop + 1) for s in bb[k - 1])
            m = (L[b] == k).astype(float)
            w = gaussian_filter(m, 3, mode='constant') + 1e-9
            c = a[b]
            v = np.stack([gaussian_filter(c[..., i] * m, 3, mode='constant') / w for i in range(3)], 2)
            c[m > 0] = v[m > 0]
        return a[ry, rx]
    return f


def _save_lm(a, path, rng):
    from PIL import Image
    r = float(np.clip(np.percentile(a, 99.7), .02, 4.0))
    v = _l2s(a / r)[::-1] * 255 + rng.rand(*a.shape) - .5
    Image.fromarray(v.round().clip(0, 255).astype('u1')).save(path, quality=94, method=6, use_sharp_yuv=True)
    return r


def _bevel_fix(J, B, sizes, out, light=None):
    """Lightmap islands that came out very thin (bevel strips) sample the light of the nearest large face instead.
    light (opt-in, L.bevel_light_aware = True): {atlas: lamp light}; large faces that baked black (hidden back / under sides)
    are then never used as the source, and faces with a matching normal are preferred more strongly."""
    from scipy.spatial import cKDTree
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    new = []     # appended binary chunks
    off = len(B) + (-len(B) % 4)

    def wr(a, typ, ct, target, mm=False):
        nonlocal off
        b = a.tobytes()
        b += b'\0' * (-len(b) % 4)
        J['bufferViews'].append(dict(buffer=0, byteOffset=off, byteLength=a.nbytes, target=target))
        new.append(b)
        off += len(b)
        x = dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=len(a), type=typ)
        if mm:
            x.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        J['accessors'].append(x)
        return len(J['accessors']) - 1

    for nd in J['nodes']:
        if 'mesh' not in nd or nd['name'] not in sizes:
            continue
        S_ = sizes[nd['name']]
        m = J['meshes'][nd['mesh']]
        P = [({k: _rd(J, B, i) for k, i in p['attributes'].items()}, _rd(J, B, p['indices']).reshape(-1, 3).astype(int)) for p in m['primitives']]
        base = np.cumsum([0] + [len(a['POSITION']) for a, _ in P])
        pos = np.vstack([a['POSITION'] for a, _ in P])
        uv = np.vstack([a['TEXCOORD_1'] for a, _ in P])
        T = np.vstack([t + b for (_, t), b in zip(P, base)])
        _, w = np.unique(np.round(np.hstack([pos * 2e4, uv * 3e4])).astype(np.int64), axis=0, return_inverse=True)
        w = w.ravel()
        N = w.max() + 1
        W = w[T]
        lab = connected_components(coo_matrix((np.ones(len(W) * 2), (np.r_[W[:, 0], W[:, 1]], np.r_[W[:, 1], W[:, 2]])), shape=(N, N)), directed=False)[1][W[:, 0]]
        k = lab.max() + 1
        X = uv[T].reshape(-1, 2).astype(float)
        L = np.repeat(lab, 3)
        c = np.bincount(L, minlength=k).clip(1)
        mu = np.stack([np.bincount(L, X[:, i], k) / c for i in (0, 1)], 1)
        Y = X - mu[L]
        C = np.stack([np.stack([np.bincount(L, Y[:, i] * Y[:, j], k) / c for j in (0, 1)], 1) for i in (0, 1)], 1)
        wid = np.sqrt(np.maximum(np.linalg.eigvalsh(C)[:, 0], 0)) * 2 * S_
        sm = wid[lab] < 4.5
        if sm.all() or not sm.any():
            continue
        FN = np.cross(pos[T[:, 1]] - pos[T[:, 0]], pos[T[:, 2]] - pos[T[:, 0]])
        FN /= np.linalg.norm(FN, axis=1, keepdims=True) + 1e-12
        big = T[~sm]
        bfn = FN[~sm]
        wn_ = .02
        if light is not None and nd['name'] in light:
            im = light[nd['name']]
            n_ = len(im)
            bc = np.array([[1 / 3, 1 / 3, 1 / 3], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6]])
            q = np.einsum('kj,tjc->tkc', bc, uv[big])
            x = np.clip((q[..., 0] * n_).astype(int), 0, n_ - 1)
            y = np.clip(((1 - q[..., 1]) * n_).astype(int), 0, n_ - 1)
            v = np.median(im[y, x] @ np.array([.2126, .7152, .0722]), axis=1)
            keep = v > max(.004, .1 * float(np.median(v[v > 0])) if (v > 0).any() else 0)
            if keep.any():
                big, bfn, wn_ = big[keep], bfn[keep], .25
        bp = pos[big].reshape(-1, 3)
        bu = uv[big]
        cu = bu.mean(1, keepdims=True)
        dv = cu - bu
        ln = np.linalg.norm(dv, axis=2, keepdims=True) + 1e-9
        bu = (bu + dv * np.minimum(.6, 2.5 / S_ / ln)).reshape(-1, 2)
        bn = np.repeat(bfn, 3, 0)
        S = np.where(sm)[0]
        cen = pos[T[S]].mean(1)
        kk = min(24, len(bp))
        D, I = cKDTree(bp).query(cen, k=kk)
        score = D + wn_ * (1 - np.einsum('ij,ikj->ik', FN[S], bn[I]))
        best = np.argmin(score, 1)
        good = D[np.arange(len(S)), best] < .3
        tgt = bu[I[np.arange(len(S)), best]]
        o = np.cumsum([0] + [len(t) for _, t in P])
        for q, (a, t) in enumerate(P):
            s = (S >= o[q]) & (S < o[q + 1]) & good
            ti = S[s] - o[q]
            if not len(ti):
                continue
            vi = t[ti].ravel()
            n0 = len(a['POSITION'])
            for key in a:
                a[key] = np.vstack([a[key], a[key][vi]])
            a['TEXCOORD_1'][n0:] = np.repeat(tgt[s], 3, 0)
            t[ti] = n0 + np.arange(len(vi)).reshape(-1, 3)
            u, inv = np.unique(t, return_inverse=True)
            for key in a:
                a[key] = a[key][u]
            t[:] = inv.reshape(-1, 3)
            p = m['primitives'][q]
            attrs = {}
            for key, v in a.items():
                old = J['accessors'][p['attributes'][key]]
                x = wr(v, old['type'], old['componentType'], 34962, key == 'POSITION')
                if old.get('normalized'):
                    J['accessors'][x]['normalized'] = True
                attrs[key] = x
            p['attributes'] = attrs
            u2 = len(a['POSITION']) < 65536
            p['indices'] = wr(t.astype('<u2' if u2 else '<u4').reshape(-1, 1), 'SCALAR', 5123 if u2 else 5125, 34963)
    _glb_write(J, B + b'\0' * (-len(B) % 4) + b''.join(new), out)


def _glb_write(J, B, out):
    """Write a GLB keeping only the accessors / bufferViews still referenced."""
    used = []
    for m in J['meshes']:
        for p in m['primitives']:
            used += list(p['attributes'].values()) + ([p['indices']] if 'indices' in p else [])
    used = sorted(set(used))
    amap = {a: i for i, a in enumerate(used)}
    views = sorted({J['accessors'][a]['bufferView'] for a in used} | {im['bufferView'] for im in J.get('images', []) if 'bufferView' in im})
    vmap = {v: i for i, v in enumerate(views)}
    blob, nv, off = [], [], 0
    for v in views:
        bv = dict(J['bufferViews'][v])
        b = B[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
        b += b'\0' * (-len(b) % 4)
        bv['byteOffset'] = off
        off += len(b)
        blob.append(b)
        nv.append(bv)
    J['accessors'] = [dict(J['accessors'][a], bufferView=vmap[J['accessors'][a]['bufferView']]) for a in used]
    for m in J['meshes']:
        for p in m['primitives']:
            p['attributes'] = {k: amap[a] for k, a in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = amap[p['indices']]
    for im in J.get('images', []):
        if 'bufferView' in im:
            im['bufferView'] = vmap[im['bufferView']]
    J['bufferViews'] = nv
    J['buffers'] = [dict(byteLength=off)]
    j = json.dumps(J, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    b = b''.join(blob)
    open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
