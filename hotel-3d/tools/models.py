"""Objaverse modellarini yuklab, metrga keltirib, yengillashtirib public/models/<id>.glb qiladi.
    python tools/models.py tools/models/<guruh>.json [id ...]
Manifest: [{"id":"sedan","uid":"<objaverse uid>","length":4.8 | "height":12 | "width":2,  "rotate":90,
            "tris":12000, "tex":1024, "drop":"regex (keraksiz obyekt/material nomlari)", "anim":false}]
Natija: asos markazi (0,0,0) da, three.js o'qlarida Y - tepaga, "length" o'qi +Z. Mualliflar: public/models/credits.<guruh>.json
Kerak: pip install bpy pillow. Cache: $MODEL_CACHE (standart: tools/.cache)"""
import sys, os, json, re, math, gzip, subprocess, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
CACHE = os.environ.get('MODEL_CACHE', os.path.join(HERE, '.cache'))
OUT = os.environ.get('MODEL_OUT', os.path.join(ROOT, 'public', 'models'))   # xona rekvizitlari uchun boshqa papka berish mumkin
HF = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/'
def fetch(url, out):
    if not os.path.exists(out):
        subprocess.run(['curl', '-sfL', '--retry', '3', '--max-time', '120', '-o', out + '.tmp', url], check=True); os.rename(out + '.tmp', out)
    return out
def paths(): return json.load(gzip.open(fetch(HF + 'object-paths.json.gz', f'{CACHE}/object-paths.json.gz')))
def meta(path):   # path: glbs/000-012/uid.glb
    shard = path.split('/')[1]; return json.load(gzip.open(fetch(HF + f'metadata/{shard}.json.gz', f'{CACHE}/meta-{shard}.json.gz')))
def _edit_materials(e, meshes):
    """Ixtiyoriy kalitlar (bo'lmasa hech narsa o'zgarmaydi):
      "mats": [["regex", {"name":"paint", "color":[r,g,b], "metallic":0.5, "rough":0.3, "alpha":1, "coat":1, "notex":true, "nonormal":true}], ...]
      birinchi mos kelgan qoida qo'llanadi; bir xil "name" olgan materiallar bitta materialga birlashtiriladi."""
    import bpy
    rules = [(re.compile(r, re.I), p) for r, p in e.get('mats', [])]
    if not rules and not e.get('nonormal'): return
    first, hit = {}, []
    for me in list(bpy.data.meshes):
        if not me.users: bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials):
        if not m.users: bpy.data.materials.remove(m)   # egasiz materiallar nomni band qilmasin
    for m in list(bpy.data.materials):
        p = next((p for r, p in rules if r.search(m.name)), {})
        if m.use_nodes:
            nt = m.node_tree; bs = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bs:
                def unlink(k):
                    for l in list(bs.inputs[k].links): nt.links.remove(l)
                if p.get('notex'):
                    for k in ('Base Color', 'Metallic', 'Roughness', 'Normal', 'Alpha', 'Emission Color'): unlink(k)
                if p.get('nonormal') or e.get('nonormal'): unlink('Normal')
                for key, sock in (('color', 'Base Color'), ('metallic', 'Metallic'), ('rough', 'Roughness'), ('alpha', 'Alpha'), ('coat', 'Coat Weight'), ('transmission', 'Transmission Weight'), ('emit', 'Emission Color'), ('strength', 'Emission Strength')):
                    if key in p:
                        unlink(sock); v = p[key]
                        bs.inputs[sock].default_value = (*v, 1) if isinstance(v, list) else v
                if 'coat' in p: bs.inputs['Coat Roughness'].default_value = 0.04 if p['coat'] else 0.03   # 0.03 = standart, clearcoat yozilmaydi
                if p.get('alpha') == 1: m.surface_render_method = 'DITHERED'
                elif 'alpha' in p: m.surface_render_method = 'BLENDED'
        if 'name' in p: hit.append((m, p['name']))
    for m, name in hit:
        if name in first: m.user_remap(first[name]); bpy.data.materials.remove(m)
        else: first[name] = m
    for i, (name, m) in enumerate(first.items()): m.name = f'__tmp{i}'
    for name, m in first.items(): m.name = name
    for o in meshes:   # takroriy slotlarni bitta qilish
        me = o.data; uniq = []; remap = {}
        for i, m in enumerate(me.materials):
            if m not in uniq: uniq.append(m)
            remap[i] = uniq.index(m)
        if len(uniq) == len(me.materials): continue
        idx = [remap.get(p.material_index, 0) for p in me.polygons]
        me.materials.clear()
        for m in uniq: me.materials.append(m)
        me.polygons.foreach_set('material_index', idx); me.update()
def _vehicle_edit(e, o):
    """"cut": [{"box":[x0,x1,y0,y1,z0,z1], "mat":"regex"}] - logotip va h.k. yuzalarni o'chiradi (yakuniy metr, three.js o'qlari).
       "extra": [{"uid":..., "keep":"regex", "width":0.6, "at":[x,y,z]}] - boshqa modeldan qism qo'shadi (at = qism tagining markazi)."""
    import bpy, mathutils, bmesh
    rot = mathutils.Matrix.Rotation(math.radians(e.get('rotate', 0)), 4, 'Z')
    P = [rot @ o.matrix_world @ v.co for v in o.data.vertices]
    lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]
    d = [hi[i] - lo[i] for i in range(3)]
    s = e['height'] / d[2] if 'height' in e else e['length'] / d[1] if 'length' in e else e['width'] / d[0] if 'width' in e else 1
    T = mathutils.Matrix.Scale(s, 4) @ mathutils.Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])) @ rot @ o.matrix_world
    if e.get('cut'):
        bm = bmesh.new(); bm.from_mesh(o.data); dead = []
        names = [m.name if m else '' for m in o.data.materials]
        for f in bm.faces:
            c = T @ f.calc_center_median(); c = (c.x, c.z, -c.y)
            for k in e['cut']:
                if k.get('whole'): continue
                b = k['box']
                if all(b[2 * i] <= c[i] <= b[2 * i + 1] for i in range(3)) and re.search(k.get('mat', ''), names[f.material_index] if names else '', re.I):
                    dead.append(f); break
        seen = set(); gone = set(dead)   # "whole": true - faqat quti ichida to'liq yotgan bog'langan qismlar o'chiriladi
        whole = [k for k in e['cut'] if k.get('whole')]
        for f0 in (bm.faces if whole else []):
            if f0 in seen: continue
            isl = [f0]; seen.add(f0)
            for f in isl:
                for ed in f.edges:
                    for g in ed.link_faces:
                        if g not in seen: seen.add(g); isl.append(g)
            C = [(c.x, c.z, -c.y) for c in (T @ v.co for f in isl for v in f.verts)]
            for k in whole:
                b = k['box']
                if all(b[2 * i] <= c[i] <= b[2 * i + 1] for c in C for i in range(3)) and re.search(k.get('mat', ''), names[f0.material_index] if names else '', re.I):
                    gone.update(isl); break
        dead = list(gone)
        bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.update()
        print(f"{e['id']}: cut {len(dead)} faces")
    for x in e.get('extra', []):
        old = set(bpy.data.objects)
        P2 = paths(); bpy.ops.import_scene.gltf(filepath=fetch(HF + P2[x['uid']], f"{CACHE}/{x['uid']}.glb"))
        new = [n for n in bpy.data.objects if n not in old]; keep = re.compile(x.get('keep', ''), re.I)
        part = [n for n in new if n.type == 'MESH' and keep.search(n.name)]
        bpy.context.view_layer.update()
        for n in part:
            mw = n.matrix_world.copy(); n.parent = None; n.matrix_world = mw
        for n in new:
            if n not in part: bpy.data.objects.remove(n)
        Q = [n.matrix_world @ v.co for n in part for v in n.data.vertices]
        a = [min(p[i] for p in Q) for i in range(3)]; b = [max(p[i] for p in Q) for i in range(3)]
        k = x['width'] / (b[0] - a[0]); at = x['at']
        M = mathutils.Matrix.Translation((at[0], -at[2], at[1])) @ mathutils.Matrix.Scale(k, 4) @ mathutils.Matrix.Translation((-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2, -a[2]))
        inv = T.inverted()
        for n in part: n.matrix_world = o.matrix_world @ inv @ M @ n.matrix_world
        bpy.ops.object.select_all(action='DESELECT')
        for n in part + [o]: n.select_set(True)
        bpy.context.view_layer.objects.active = o; bpy.context.view_layer.update()
        bpy.ops.object.join()
def _edit_textures(e, out):
    """"texedit": [["material regex", [["fill", [x0,y0,x1,y1], [r,g,b]], ["swap", [x0,y0,x1,y1], "white"|"red", [r,g,b]],
       ["text", [x0,y0,x1,y1], "matn", [r,g,b]]]]] - asosiy rang teksturasini tahrirlaydi (logotip/yozuvlarni olib tashlash).
       Koordinatalar 0..1, chap-yuqoridan."""
    import bpy
    from PIL import Image, ImageDraw, ImageFont
    done = set()
    for r, ops in e.get('texedit', []):
        for m in bpy.data.materials:
            if not (m.use_nodes and re.search(r, m.name, re.I)): continue
            bs = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not bs or not bs.inputs['Base Color'].links: continue
            n = bs.inputs['Base Color'].links[0].from_node
            while n and n.type != 'TEX_IMAGE':
                n = next((i.links[0].from_node for i in n.inputs if i.links), None)
            if not n or n.image.name in done: continue
            done.add(n.image.name)
            tmp = f"{out}.{os.getpid()}.png"; src = n.image.copy(); src.filepath_raw = tmp; src.file_format = 'PNG'; src.save()
            im = Image.open(tmp).convert('RGBA'); W, H = im.size
            for op in ops:
                x0, y0, x1, y1 = [int(v * (W, H)[i % 2]) for i, v in enumerate(op[1])]
                dr = ImageDraw.Draw(im)
                if op[0] == 'fill': dr.rectangle([x0, y0, x1, y1], fill=(*op[2], 255))
                elif op[0] == 'swap':
                    import numpy as np
                    a = np.array(im); reg = a[y0:y1, x0:x1]; R, G, B = [reg[..., i].astype(int) for i in range(3)]
                    sel = (np.minimum(np.minimum(R, G), B) > 150) if op[2] == 'white' else ((R > 50) & (G < 0.45 * R) & (B < 0.45 * R))
                    reg[sel, :3] = op[3]; im = Image.fromarray(a)
                elif op[0] == 'text':
                    f = ImageFont.load_default(size=max(8, int((y1 - y0) * 0.8)))
                    t = Image.new('RGBA', (int(dr.textlength(op[2], font=f)) + 4, y1 - y0), (0, 0, 0, 0))
                    ImageDraw.Draw(t).text((2, 0), op[2], font=f, fill=(*op[3], 255))
                    t = t.resize((min(x1 - x0, t.width), y1 - y0))
                    if op[4:] == ['flip']: t = t.rotate(180)
                    if op[4:] == ['vflip']: t = t.transpose(Image.FLIP_TOP_BOTTOM)
                    im.alpha_composite(t, (x0 + (x1 - x0 - t.width) // 2, y0))
            im.save(tmp)
            new = bpy.data.images.load(tmp); new.pack(); os.remove(tmp); old = n.image; done.add(new.name)
            old.user_remap(new)   # shu rasmni ishlatadigan barcha materiallar yangisiga o'tadi
def _resmooth(e, o):
    """"smooth": 35 - import qilingan custom normallarni tashlab, shu burchakdan keskin qirralarni qayta belgilaydi
       (kuchli decimate qilingan qattiq sirtlar, masalan mashinalar, "g'ijimlanib" qolmaydi)."""
    import bpy
    bpy.context.view_layer.objects.active = o
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    o.data.set_sharp_from_angle(angle=math.radians(e['smooth']))
    o.data.shade_smooth() if hasattr(o.data, 'shade_smooth') else None
    o.data.set_sharp_from_angle(angle=math.radians(e['smooth']))
def _drop_broken_textures(out):
    """Blender ba'zi rasmlarni yoza olmaydi: manbasiz tekstura GLTFLoader'ni yiqitadi - olib tashlab, to'q rang qo'yiladi."""
    b = open(out, 'rb').read(); n = int.from_bytes(b[12:16], 'little'); j = json.loads(b[20:20 + n]); rest = b[20 + n:]
    bad = {i for i, t in enumerate(j.get('textures', [])) if t.get('source') is None and not t.get('extensions')}
    if not bad: return
    remap = {}
    for i in range(len(j['textures'])):
        if i not in bad: remap[i] = len(remap)
    for m in j['materials']:
        pbr = m.setdefault('pbrMetallicRoughness', {})
        for owner, key in [(pbr, 'baseColorTexture'), (pbr, 'metallicRoughnessTexture'), (m, 'normalTexture'), (m, 'occlusionTexture'), (m, 'emissiveTexture')]:
            d = owner.get(key)
            if not d: continue
            if d['index'] in bad:
                del owner[key]
                if key == 'baseColorTexture': pbr['baseColorFactor'] = [.03, .03, .035, 1]
            else: d['index'] = remap[d['index']]
    j['textures'] = [t for i, t in enumerate(j['textures']) if i not in bad]
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    body = len(js).to_bytes(4, 'little') + b'JSON' + js + rest
    open(out, 'wb').write(b[:8] + (12 + len(body)).to_bytes(4, 'little') + body)
def build(e, src, out):
    import bpy, mathutils
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    hook = None
    if e.get('hook'):   # guruhga xos qo'shimcha ishlov: tools/models/<hook>.py (prepare / export_args / post)
        sys.path.insert(0, os.path.join(HERE, 'models')); hook = __import__(e['hook'])
    bpy.ops.import_scene.gltf(filepath=src, disable_bone_shape=True)   # suyak shakllari (Icosphere) modelga qo'shilib ketmasin
    drop = re.compile(e['drop'], re.I) if e.get('drop') else None
    for o in list(sc.objects):
        if o.type == 'MESH' and drop and (drop.search(o.name) or any(m and drop.search(m.name) for m in o.data.materials)): bpy.data.objects.remove(o)
    if hook: hook.prepare(bpy, e)
    anim = e.get('anim', False)
    meshes = [o for o in sc.objects if o.type == 'MESH']
    if not anim:
        # ierarxiyani tekislab, hammasini bitta obyektga (materiallar saqlanadi)
        for o in meshes:
            if o.data.users > 1: o.data = o.data.copy()
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
            for m in list(o.modifiers):
                if m.type == 'ARMATURE': o.modifiers.remove(m)
        for o in list(sc.objects):
            if o.type != 'MESH': bpy.data.objects.remove(o)
        bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if len(meshes) > 1: bpy.ops.object.join()
        meshes = [bpy.context.view_layer.objects.active]
        meshes[0].data.validate()
        if e.get('cut') or e.get('extra'): _vehicle_edit(e, meshes[0])
    _edit_textures(e, out)
    _edit_materials(e, meshes)
    if e.get('smooth') and not anim:
        for o in meshes: _resmooth(e, o)
    tris = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
    target = e.get('tris', 15000)
    if tris > target:
        for o in meshes:
            bpy.context.view_layer.objects.active = o
            if not anim:
                import bmesh
                bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * 1e-5); bm.to_mesh(o.data); bm.free()
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / tris; m.use_collapse_triangulate = True
            while o.modifiers[0].name != m.name: bpy.ops.object.modifier_move_up(modifier=m.name)
            bpy.ops.object.modifier_apply(modifier=m.name)
            if e.get('smooth') and not anim: _resmooth(e, o)
    # o'lcham va joylashuv
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    def bounds():
        P = []
        for o in meshes:
            ev = o.evaluated_get(dg); me = ev.to_mesh(); P += [ev.matrix_world @ v.co for v in me.vertices]; ev.to_mesh_clear()
        return [min(p[i] for p in P) for i in range(3)], [max(p[i] for p in P) for i in range(3)]
    rot = mathutils.Matrix.Rotation(math.radians(e.get('rotate', 0)), 4, 'Z')
    roots = [o for o in sc.objects if o.parent is None]
    for o in roots: o.matrix_world = rot @ o.matrix_world
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    lo, hi = bounds(); d = [hi[i] - lo[i] for i in range(3)]
    # Blender: Z tepaga, -Y oldinga (= three.js +Z). "length" = Y o'qi
    if 'height' in e: s = e['height'] / d[2]
    elif 'length' in e: s = e['length'] / d[1]
    elif 'width' in e: s = e['width'] / d[0]
    else: s = 1
    M = mathutils.Matrix.Scale(s, 4) @ mathutils.Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
    for o in roots: o.matrix_world = M @ o.matrix_world
    if not anim:
        bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    tex = e.get('tex', 1024)
    for im in bpy.data.images:
        if im.size[0] and max(im.size) > tex:
            k = tex / max(im.size); im.scale(max(1, int(im.size[0] * k)), max(1, int(im.size[1] * k))); im.pack()
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=85, export_animations=anim, export_yup=True, export_cameras=False, export_lights=False, **(hook.export_args(e) if hook else {}))
    _drop_broken_textures(out)
    if hook: hook.post(e, out)
    after = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
    print(f"{e['id']}: tris {tris} -> {after}, o'lcham(x,y_tepa,z) = {d[0]*s:.2f} x {d[2]*s:.2f} x {d[1]*s:.2f} m, {os.path.getsize(out)//1024} KB")
if __name__ == '__main__':
    man = sys.argv[1]; group = os.path.splitext(os.path.basename(man))[0]; only = sys.argv[2:]
    os.makedirs(CACHE, exist_ok=True); os.makedirs(f'{ROOT}/public/models', exist_ok=True); os.makedirs(OUT, exist_ok=True)
    P = paths(); cred_f = os.environ.get('MODEL_CREDITS') or f'{ROOT}/public/models/credits.{group}.json'   # xona rekvizitlari mualliflar faylini boshqa joyga yozadi
    cred = {c['id']: c for c in (json.load(open(cred_f)) if os.path.exists(cred_f) else [])}
    E = json.load(open(man))
    for e in E:
        if only and e['id'] not in only: continue
        m = meta(P[e['uid']])[e['uid']]; lic = m['license']
        assert lic in ('by', 'cc0'), f"{e['id']}: litsenziya {lic} - faqat by/cc0 ishlatiladi"
        build(e, fetch(HF + P[e['uid']], f"{CACHE}/{e['uid']}.glb"), f"{OUT}/{e['id']}.glb")
        cred[e['id']] = dict(id=e['id'], title=m.get('name'), author=(m.get('user') or {}).get('displayName') or (m.get('user') or {}).get('username'), license={'by': 'CC BY 4.0', 'cc0': 'CC0'}[lic], url=m.get('viewerUrl'), **({'changes': e['changes']} if e.get('changes') else {}))
    keep = {e['id'] for e in E}
    json.dump([c for k, c in cred.items() if k in keep], open(cred_f, 'w'), ensure_ascii=False, indent=1)
