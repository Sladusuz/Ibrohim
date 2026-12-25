# Mashinalarning yengil (LOD1) nusxalari: src/exterior/assets/veh-*-l1.glb.
# Asosiy usul: vehlod.json manifesti bilan tools/models.py (MODEL_OUT=src/exterior/assets).
# sedan-a, bus, taxi manbadan kuchli decimate qilinganda teshilib qoladi, shuning uchun ular tayyor LOD0 dan olinadi:
#   python tools/preview-city/lod.py -- public/models/veh-bus.glb src/exterior/assets/veh-bus-l1.glb 7000
#   (sedan-a: 7000, taxi: 5000)
import bpy, sys, bmesh
src, out, target = sys.argv[-3], sys.argv[-2], int(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
tri = lambda: sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
for o in meshes:
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004); bm.to_mesh(o.data); bm.free()
before = tri()
if before > target:
    for o in meshes:
        bpy.context.view_layer.objects.active = o
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / before; m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=m.name)
for o in meshes:
    for p in o.data.polygons: p.use_smooth = False
    o.data.set_sharp_from_angle(angle=0.7) if hasattr(o.data, 'set_sharp_from_angle') else None
    for p in o.data.polygons: p.use_smooth = True
print('tris', before, '->', tri())
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP')
