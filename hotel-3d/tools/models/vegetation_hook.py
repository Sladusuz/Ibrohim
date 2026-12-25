"""O'simlik va ko'cha jihozlari uchun qo'shimcha ishlov (tools/models.py dagi "hook": "vegetation_hook").
Manifest kalitlari (hammasi ixtiyoriy):
  "thin":  [["material regex", ulush, kattalashtirish], ...] - barg kartochkalarining tasodifiy qismini qoldirib, qolganini kattalashtiradi
  "dec":   [["material regex", uchburchaklar], ...]          - faqat shu materialdagi geometriyani soddalashtiradi (bargga tegmaydi)
  "cutoff": 0.4   - shaffof materiallar glTF alphaMode=MASK qilinadi (saralash muammosiz)
  "bulbs": [[fx, fy, fz, r]] - chiroq ichiga nur sochuvchi sharcha (bbox ulushlarida, Blender o'qlari; r = balandlik ulushi)
  "prune": [["material regex", ulush]] - model o'lchamining shu ulushidan kichik bo'laklarni (mayda shoxchalar) o'chiradi
  "side": 512     - shaffof bo'lmagan teksturalar (po'stloq, normal) shu o'lchamgacha kichraytiriladi
Eksportdan keyin ortiqcha UV qatlamlari va vertex ranglari olib tashlanadi (hajm uchun)."""
import json, random, re, struct


def _split(bpy, o, rx):
    """rx ga mos materialli yuzalarni alohida obyektga ajratadi va shu obyektni qaytaradi."""
    import bmesh
    idx = {i for i, m in enumerate(o.data.materials) if m and rx.search(m.name)}
    if not idx or not any(p.material_index in idx for p in o.data.polygons): return None
    if all(p.material_index in idx for p in o.data.polygons): return o
    new = o.copy(); new.data = o.data.copy(); o.users_collection[0].objects.link(new)
    for ob, keep in ((o, False), (new, True)):
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.material_index in idx) != keep], context='FACES')
        bm.to_mesh(ob.data); bm.free(); ob.data.update()
    return new


def _tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)


def _thin(o, keep, scale, rnd):
    import bmesh, mathutils
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * 1e-6)
    seen, dead = set(), []
    bm.verts.ensure_lookup_table()
    for v0 in bm.verts:
        if v0 in seen: continue
        stack, isle = [v0], []
        seen.add(v0)
        while stack:
            v = stack.pop(); isle.append(v)
            for ed in v.link_edges:
                w = ed.other_vert(v)
                if w not in seen: seen.add(w); stack.append(w)
        if rnd.random() > keep: dead += isle
        elif scale != 1:
            c = sum((v.co for v in isle), mathutils.Vector()) / len(isle)
            for v in isle: v.co = c + (v.co - c) * scale
    bmesh.ops.delete(bm, geom=dead, context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.data.update()


def _prune(o, limit):
    """limit dan kichik (bbox diagonali) bog'langan bo'laklarni o'chiradi."""
    import bmesh, mathutils
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=limit * 1e-4)
    seen, dead = set(), []
    for v0 in bm.verts:
        if v0 in seen: continue
        stack, isle = [v0], []
        seen.add(v0)
        while stack:
            v = stack.pop(); isle.append(v)
            for ed in v.link_edges:
                w = ed.other_vert(v)
                if w not in seen: seen.add(w); stack.append(w)
        P = [o.matrix_world @ v.co for v in isle]
        if sum((max(p[i] for p in P) - min(p[i] for p in P)) ** 2 for i in range(3)) ** .5 < limit: dead += isle
    bmesh.ops.delete(bm, geom=dead, context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.data.update()


def prepare(bpy, e):
    import mathutils
    rnd = random.Random(e['id'])
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in meshes:
        if o.data.users > 1: o.data = o.data.copy()
        if o.data.shape_keys: o.shape_key_clear()
    for pat, frac in e.get('prune', []):
        rx = re.compile(pat, re.I)
        bpy.context.view_layer.update()
        parts = [p for p in (_split(bpy, o, rx) for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']) if p]
        bpy.context.view_layer.update()
        size = max(max(p.dimensions) for p in parts)
        for o in parts: _prune(o, size * frac)
    for pat, keep, scale in e.get('thin', []):
        rx = re.compile(pat, re.I)
        for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
            part = _split(bpy, o, rx)
            if part: _thin(part, keep, scale, rnd)
    for pat, target in e.get('dec', []):
        rx = re.compile(pat, re.I)
        parts = [p for p in (_split(bpy, o, rx) for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']) if p]
        total = sum(map(_tris, parts))
        if total <= target: continue
        import bmesh
        for o in parts:
            bm = bmesh.new(); bm.from_mesh(o.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * 1e-5)
            bm.to_mesh(o.data); bm.free()
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / total; m.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = o
            while o.modifiers[0].name != m.name: bpy.ops.object.modifier_move_up(modifier=m.name)
            bpy.ops.object.modifier_apply(modifier=m.name)
    if e.get('bulbs'):
        bpy.context.view_layer.update()
        P = [o.matrix_world @ v.co for o in bpy.context.scene.objects if o.type == 'MESH' for v in o.data.vertices]
        lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]
        mat = bpy.data.materials.new('veg_lamp_bulb'); mat.use_nodes = True
        bs = mat.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = (1, .8, .5, 1)
        bs.inputs['Emission Color'].default_value = (1, .66, .32, 1)
        bs.inputs['Emission Strength'].default_value = 6
        import bmesh
        for fx, fy, fz, r in e['bulbs']:
            me = bpy.data.meshes.new('bulb'); bm = bmesh.new()
            bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r * (hi[2] - lo[2]))
            bm.to_mesh(me); bm.free(); me.materials.append(mat)
            b = bpy.data.objects.new('bulb', me); bpy.context.scene.collection.objects.link(b)
            b.location = [lo[i] + (hi[i] - lo[i]) * f for i, f in enumerate((fx, fy, fz))]
        bpy.context.view_layer.update()   # matrix_world yangilanmasa sharcha markazda qolib ketadi


def export_args(e): return {}


def post(e, out):
    """GLB ni tuzatadi: shaffoflik MASK, ikki tomonlama, emissiyasiz; ortiqcha atributlar va katta teksturalarni kesadi."""
    import io, os
    from PIL import Image
    d = open(out, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n]); blob = d[28 + n:]
    mats = j.get('materials', [])
    cut_imgs = set()
    def img_of(t):
        tx = j['textures'][t['index']]
        return tx.get('source', tx.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
    used_uv = set()
    for m in mats:
        if m.get('alphaMode') in ('BLEND', 'MASK'):
            m['alphaMode'] = 'MASK'; m['alphaCutoff'] = e.get('cutoff', 0.4); m['doubleSided'] = True
        if m.get('name') != 'veg_lamp_bulb':
            m.pop('emissiveFactor', None); m.pop('emissiveTexture', None)
        pbr = m.get('pbrMetallicRoughness', {})
        if m.get('alphaMode') == 'MASK' and 'baseColorTexture' in pbr: cut_imgs.add(img_of(pbr['baseColorTexture']))
        for t in [pbr.get('baseColorTexture'), pbr.get('metallicRoughnessTexture'), m.get('normalTexture'), m.get('occlusionTexture')]:
            if t: used_uv.add(t.get('extensions', {}).get('KHR_texture_transform', {}).get('texCoord', t.get('texCoord', 0)))
    for me in j['meshes']:
        for pr in me['primitives']:
            for k in list(pr['attributes']):
                if k.startswith('COLOR_') or k == 'TANGENT' or (k.startswith('TEXCOORD_') and int(k[9:]) not in (used_uv or {0})):
                    del pr['attributes'][k]
    # ishlatilgan accessor/bufferView larnigina qayta yig'amiz
    accs, views, chunks, size = [], [], [], 0
    def add_view(data, extra):
        nonlocal size
        pad = b'\0' * (-len(data) % 4)
        views.append(dict(extra, buffer=0, byteOffset=size, byteLength=len(data)))
        chunks.append(data + pad); size += len(data) + len(pad)
        return len(views) - 1
    def view_data(i):
        v = j['bufferViews'][i]; o = v.get('byteOffset', 0)
        return blob[o:o + v['byteLength']], {k: v[k] for k in ('byteStride', 'target') if k in v}
    amap, vmap = {}, {}
    def acc(i):
        if i not in amap:
            a = dict(j['accessors'][i]); v = a['bufferView']
            if v not in vmap: vmap[v] = add_view(*view_data(v))
            a['bufferView'] = vmap[v]; amap[i] = len(accs); accs.append(a)
        return amap[i]
    for me in j['meshes']:
        for pr in me['primitives']:
            pr['attributes'] = {k: acc(v) for k, v in pr['attributes'].items()}
            if 'indices' in pr: pr['indices'] = acc(pr['indices'])
    side = e.get('side')
    for i, im in enumerate(j.get('images', [])):
        data, _ = view_data(im['bufferView'])
        if side and i not in cut_imgs:
            g = Image.open(io.BytesIO(data))
            if max(g.size) > side:
                k = side / max(g.size); g = g.resize((max(1, int(g.width * k)), max(1, int(g.height * k))), Image.LANCZOS)
                b = io.BytesIO(); g.save(b, 'WEBP', quality=82); data = b.getvalue(); im['mimeType'] = 'image/webp'
        im['bufferView'] = add_view(data, {})
    j['accessors'], j['bufferViews'] = accs, views
    j['buffers'] = [{'byteLength': size}]
    s = json.dumps(j, separators=(',', ':')).encode(); s += b' ' * (-len(s) % 4)
    body = b''.join(chunks)
    tmp = out + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(s) + len(body)) + struct.pack('<I4s', len(s), b'JSON') + s
                + struct.pack('<I4s', len(body), b'BIN\0') + body)
    os.replace(tmp, out)
