"""Yotoqxona (foto-namuna bo'yicha): yong'oq panellar, krem charm karavot, tutun rangli oynali shkaf, halqali qandil.
    python tools/rooms/bedroom.py <bakeDir> [spp] [--preview] [--cam Foto] [--state lamp|night|tv|all]

Coordinates inside this file are "scene" coords fitted to the reference photo (tools/models/bedroom.notes.md):
x = from the headboard wall into the room, y = height, z = from the wardrobe glass toward the window.
P()/bx() convert them to the Blender room coordinates of lib.Room."""
import math, os, random
import numpy as np
from lib import Room, log          # lib imports bpy, which provides mathutils
from mathutils import Vector, Matrix, noise

XC, ZW = 1.725, 4.70                 # half width, window wall (scene z)
W, D, H = 3.45, 6.34, 2.80
L = Room('bedroom', W, D, H, exposure=1.04, night=(7.0, .8), curtain=.35, fov=64, wb='4050K')
rng = random.Random(11)


# ---------------------------------------------------------------- coordinate helpers
def P(x, y, z):
    return (x - XC, ZW - z, y)


def V(x, y, z):
    """scene direction -> Blender direction"""
    return (x, -z, y)


def bx(x0, x1, y0, y1, z0, z1, mat, bevel=.003, group='furn', **k):
    return L.box(P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, z1 - z0, y1 - y0), mat, bevel=bevel, group=group, **k)


def cyl(x, y, z, r, h, mat, group='probe', seg=24, top=None, bevel=.0015, rot=None):
    return L.cylinder(P(x, y, z), r, h, mat, top=top, bevel=bevel, seg=seg, group=group, rot=rot)


def rod(a, b, r, mat, group='probe', seg=8):
    return L.rod(P(*a), P(*b), r, mat, group=group, seg=seg)


def tube(pts, r, mat, group='probe', seg=6, smooth=True):
    return L.tube([P(*p) for p in pts], r, mat, seg=seg, group=group, smooth_path=smooth)


def mesh(verts, faces, mat, group='vertex', smooth=True, angle=None, name='m', recalc=True):
    """recalc=False keeps the winding as built (needed for soft goods: the bake lights only the normal side)."""
    return L.mesh([P(*v) for v in verts], faces, mat, group=group, smooth=smooth, recalc=recalc, angle=angle, name=name)


def uvoff(ob, du=None, dv=None):
    """Shift the box-projected texture of one panel, so neighbouring veneer sheets do not continue each other."""
    du = rng.random() * 3 if du is None else du
    dv = rng.random() * 3 if dv is None else dv
    me = ob.data
    uv = np.zeros((len(me.loops), 2), np.float32)
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            q = (c.y, c.z) if ax == 0 else (c.x, c.z) if ax == 1 else (c.x, c.y)
            uv[li] = (q[0] + du, q[1] + dv)
    lay = me.uv_layers.new(name='uvm')
    lay.data.foreach_set('uv', uv.ravel())
    return ob


# ---------------------------------------------------------------- textures
def _maps(name, size=1024):
    import materials
    L.used_materials.add(name)
    return materials.fetch(name, size)


def walnut_image():
    """Satin walnut veneer: two scanned wood grains + broad flitch bands, coloured to the reference photo. Tileable."""
    from PIL import Image
    S = 1024

    def lum(n):
        a = np.asarray(Image.open(_maps(n)['basecolor']).convert('RGB').rotate(90), np.float32) / 255
        v = a @ np.array([.2126, .7152, .0722], np.float32)
        return (v - v.mean()) / v.std()
    r = np.random.RandomState(3)
    y, x = np.mgrid[0:S, 0:S] / S * 2 * np.pi
    warp = sum(r.uniform(.3, 1) / k * np.sin(k * y + r.uniform(0, 7) + (k % 2 + 1) * x) for k in (1, 2, 3, 5)) * .010
    xi = ((x / (2 * np.pi) + warp) % 1 * S).astype(int) % S
    yi = (y / (2 * np.pi) * S).astype(int)
    g1, g2 = lum('tc_wood_012')[yi, xi], lum('tc_wood_049')[(yi + 311) % S, (xi + 200) % S]
    xx = x + warp * 2 * np.pi
    band = sum(r.uniform(.5, 1) * np.sin(k * xx + r.uniform(0, 7)) for k in (3, 5, 7, 11, 13)) / 2.2
    streak = sum(r.uniform(.5, 1) * np.sin(k * xx + r.uniform(0, 7) + .6 * np.sin(y * r.randint(1, 3) + k)) for k in (23, 31, 41, 57)) / 1.6
    mott = sum(np.sin(a * x + b * y + r.uniform(0, 7)) for a, b in ((2, 1), (3, 2), (5, 1), (1, 3), (7, 2))) / 1.8
    v = .40 * g1 + .28 * g2 + .55 * band + .26 * streak + .20 * mott
    v = (v - v.mean()) / v.std() * .88
    stops = [-2.6, -1.4, -.4, .5, 1.4, 2.6]
    cols = np.array([[54, 37, 32], [75, 52, 42], [103, 71, 57], [126, 89, 71], [152, 112, 89], [180, 139, 111]], np.float32)
    return np.stack([np.interp(v, stops, cols[:, i]) for i in range(3)], 2).astype('u1')


def melange_image(base, seed, fleck=1.0, out=768):
    """Melange weave: scanned linen detail + light/dark flecks around one colour."""
    from PIL import Image
    from scipy.ndimage import gaussian_filter
    S = 1024
    a = np.asarray(Image.open(_maps('acg_fabric_030')['basecolor']).convert('L'), np.float32) / 255
    a = a / a.mean() - 1
    r = np.random.RandomState(seed)

    def speck(sig, sx=1.0):
        n = gaussian_filter(r.standard_normal((S, S)), (sig, sig * sx), mode='wrap')
        return n / n.std()
    v = 1 + a * 1.1 + fleck * (.085 * speck(1.1) + .06 * speck(.8, 5) + .05 * speck(4, .25) + .035 * speck(12))
    c = np.array([int(base[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    return Image.fromarray((c * v[..., None]).clip(0, 255).astype('u1')).resize((out, out), Image.LANCZOS)


def normal_of(name, size=512):
    from PIL import Image
    return Image.open(_maps(name, size)['normal']).convert('RGB')


def ac_front_image():
    from PIL import Image, ImageDraw
    w, h = 1024, 320
    y = np.linspace(0, 1, h)[:, None]
    base = (np.array([62, 65, 70]) * (1 - y[..., None]) + np.array([38, 40, 44]) * y[..., None]) * np.ones((h, w, 3))
    im = Image.fromarray(base.astype('u1'))
    d = ImageDraw.Draw(im)
    for j in range(40, 210, 9):                     # perforated intake pattern
        for i in range(150 + (j // 9 % 2) * 5, 880, 10):
            d.ellipse((i, j, i + 3, j + 3), fill=(92, 96, 102))
    d.rectangle((0, 262, w, 266), fill=(120, 122, 126))
    d.rectangle((470, 236, 554, 242), fill=(95, 97, 102))
    d.ellipse((925, 225, 937, 237), fill=(190, 215, 225))
    return im


def painting_image(seed=5):
    """Original abstract canvas (generated): warm neutral washes, one dark arch, gold line."""
    from PIL import Image, ImageDraw, ImageFilter
    r = random.Random(seed)
    w, h = 768, 1024
    im = Image.new('RGB', (w, h), (222, 214, 201))
    d = ImageDraw.Draw(im)
    d.pieslice((140, 250, 630, 740), 180, 360, fill=(92, 62, 47))
    d.rectangle((140, 494, 630, 860), fill=(92, 62, 47))
    d.ellipse((350, 140, 660, 450), fill=(190, 150, 108))
    d.polygon([(0, 790), (260, 700), (520, 770), (768, 690), (768, 1024), (0, 1024)], fill=(172, 160, 146))
    d.arc((90, 190, 690, 790), 195, 345, fill=(196, 158, 84), width=7)
    d.line((140, 860, 690, 852), fill=(40, 34, 30), width=4)
    im = im.filter(ImageFilter.GaussianBlur(1.2))
    n = np.random.RandomState(seed).standard_normal((h // 4, w // 4))
    n = np.asarray(Image.fromarray((n * 40 + 128).clip(0, 255).astype('u1')).resize((w, h), Image.BICUBIC), np.float32) - 128
    g = np.random.RandomState(seed + 1).standard_normal((h, w)) * 5
    return (np.asarray(im, np.float32) + (n * .22 + g)[..., None]).clip(0, 255).astype('u1')


# ---------------------------------------------------------------- materials
walnut = L.image('walnut', walnut_image(), tile=(1.5, 3.1), rough=.23, coat=.3)
walnut_edge = L.plain('walnut_edge', '#a87d5e', rough=.28)
floor = L.pbr('floor', 'cgbc_herringbone_parquet_flooring_005', tile=1.35, color='#6e5244', contrast=1.85, rough=.3, normal=.8)
paint = L.plain('paint', '#c6c6c1', rough=.82)
niche = L.plain('niche', '#c0c1bf', rough=.62)
ceil = L.plain('ceiling', '#e4e2de', rough=.9)
white = L.plain('white_lacquer', '#e6e7e8', rough=.32)
plastic = L.plain('white_plastic', '#e9e9e6', rough=.28)
hole = L.plain('socket_hole', '#121212', rough=.6)
black = L.plain('black_metal', '#141416', rough=.38, metal=.8)
blackm = L.plain('black_matte', '#101011', rough=.7)
gap = L.plain('shadow_gap', '#160d09', rough=.8)
chrome_dk = L.plain('black_chrome', (.075, .065, .055), rough=.14, metal=1)
brass = L.plain('brass', (.80, .55, .26), rough=.22, metal=1)
gold = L.plain('gold', (.88, .68, .34), rough=.3, metal=1)
nickel = L.plain('nickel', (.55, .52, .47), rough=.3, metal=1)
silver = L.plain('silver', (.78, .78, .76), rough=.25, metal=1)
stone = L.pbr('black_stone', 'st_marble_038', tile=(1.2, 2.2), rough=.14, normal=.2)
leather = L.pbr('leather', 'acg_leather_037', tile=.55, color='#ccc9bd', rough=.42, normal=.55, size=512)
leather_seam = L.plain('leather_seam', '#aaa293', rough=.5)
cover = L.image('cover', melange_image('#66686c', 1, .8), tile=.55, rough=.93, normal_img=normal_of('acg_fabric_030'), normal=1.3)
cover_seam = L.plain('cover_seam', '#57595d', rough=.95)
pil_g = L.image('pillow_grey', melange_image('#555559', 2, .9), tile=.45, rough=.93, normal_img=normal_of('acg_fabric_030'), normal=1.2)
pil_w = L.pbr('pillow_linen', 'acg_fabric_036', tile=.42, color='#d4d2cc', rough=.92, normal=1.3, size=512)
rug = L.pbr('rug', 'acg_carpet_012', tile=.7, color='#e8e2d6', contrast=.3, rough=.97, normal=1.6, size=512)
curt = L.pbr('curtain', 'acg_fabric_036', tile=.5, color='#6e5a54', rough=.9, normal=1.0, size=512)
sheer = L.sheer('sheer', '#f3f0ea', .5)
opal = L.emit('opal', '3900K', 1.5, base='#eeeae2', web=.55)
# warm, not clipped to white on the web: pre-register the materials L.led() looks up by name
L.emit('led_3000K_20_lamp', '2600K', 20, web=2.3)
L.emit('led_3000K_14_lamp', '2600K', 14, web=2.0)

# ---------------------------------------------------------------- shell
WIN = (.45 - XC, 3.15 - XC, .12, 2.52)
L.shell(floor, dict(left=None, right=paint, front=paint, back=paint), ceil, holes=dict(front=[WIN]))
# closes the room behind the wall panelling (never seen, keeps the night sky out)
L.rect('x', -W / 2 - .34, 0, D, 0, H, gap, 1)


# ---------------------------------------------------------------- left wall: walnut panelling
def panel(z0, z1, y0, y1, x0=-.02, x1=0.0, off=True):
    o = bx(x0, x1, y0, y1, z0, z1, walnut, .0015)
    return uvoff(o) if off else o


bx(-.34, -.30, 0, H, 0, ZW, gap, 0, group='shell')                 # dark backing seen in the shadow gaps
panel(0, .616, 0, H, x0=-.30)                                       # sheet next to the wardrobe
panel(.622, .80, 0, H, x0=-.30, x1=.028)                            # niche frame, right jamb
panel(.80, 2.515, 2.47, H, x0=-.30, x1=.028)                        # niche lintel
panel(2.515, 2.975, 0, H, x0=-.30, x1=.002)                         # pilaster
bx(-.14, -.12, 0, 2.47, .80, 2.515, niche, 0)                       # recessed grey panel behind the bed
# open shelving
SZ0, SZ1 = 2.975, 3.56
bx(-.30, -.28, 0, 1.97, SZ0, SZ1, walnut, .001)                     # back
bx(-.30, .002, 0, .07, SZ0, SZ1, walnut, .0015)                     # plinth
uvoff(bx(-.30, .002, 1.97, 2.02, SZ0, SZ1, walnut, .0015))          # top board
for yt in (.12, .47, .79, 1.13, 1.46, 1.83):
    uvoff(bx(-.281, .004, yt - .026, yt, SZ0 + .0005, SZ1 - .0005, walnut, .0012))
    bx(.0035, .0062, yt - .0245, yt - .0015, SZ0 + .001, SZ1 - .001, walnut_edge, .0008)
# above the shelves: AC recess
panel(2.975, 3.126, 2.02, H, x0=-.30)
panel(3.129, 4.0, 2.40, H, x0=-.30)
bx(-.30, -.12, 2.02, 2.40, 3.129, 4.0, walnut, .001)
panel(4.0, ZW, 2.02, H, x0=-.30)
panel(3.563, ZW, 0, 2.02, x0=-.30)


# ---------------------------------------------------------------- split air conditioner
def ac():
    body = L.plain('ac_body', '#54585e', rough=.3)
    front = L.image('ac_front', ac_front_image(), tile=None, rough=.07, coat=.5)
    bx(-.12, .19, 2.075, 2.352, 3.15, 3.965, body, .035)
    bx(.17, .218, 2.105, 2.352, 3.165, 3.95, chrome_dk, .016)
    L.art(P(.219, 2.23, 3.5575), V(1, 0, 0), .755, .225, front, frame=chrome_dk, frame_w=.004, depth=.002, group='probe')
    # outlet: dark slot with the open louvre
    bx(.02, .185, 2.052, 2.078, 3.18, 3.935, blackm, .004)
    L.box(P(.172, 2.052, 3.5575), (.095, .76, .011), L.plain('ac_flap', '#8e9196', rough=.3, metal=.4), bevel=.004, rot=(0, 30, 0), group='furn')
    bx(.19, .214, 2.092, 2.116, 3.17, 3.945, L.plain('ac_trim', '#a9acb0', rough=.28, metal=.6), .008)
    for z in (3.158, 3.957):
        bx(-.12, .195, 2.085, 2.345, z - .006, z + .006, L.plain('ac_side', '#55585c', rough=.35), .004)
    for i in range(14):                                       # intake slats on top
        bx(-.09 + i * .019, -.082 + i * .019, 2.352, 2.356, 3.19, 3.925, blackm, .001, group='probe')


ac()


# ---------------------------------------------------------------- wall sockets and switches
def schuko(x, y, z, normal):
    """One earthed socket insert on a plate whose face is at `x/z` with normal +x or +z (scene)."""
    nx, nz = normal
    tx, tz = (0, -1) if nx else (1, 0)
    rot = (0, 90, 0) if nx else (90, 0, 0)
    def at(u, v, d):
        return (x + nx * d + tx * u, y + v, z + nz * d + tz * u)
    L.torus(P(*at(0, 0, .0018)), .0192, .0022, plastic, rot=rot, seg=24, rseg=6, group='probe')
    L.cylinder(P(*at(0, 0, .0002)), .0178, .0006, L.plain('socket_cup', '#c2c2bd', rough=.35), bevel=0, seg=32, rot=rot, group='probe')
    for u in (-.0085, .0085):
        L.cylinder(P(*at(u, 0, .0008)), .0036, .0008, hole, bevel=0, seg=12, rot=rot, group='probe')
    for v in (-.0172, .0172):
        obox(at(0, v, .0016), normal, .006, .0035, .002, silver)


def obox(c, normal, w, h, t, mat, bevel=.0006, group='probe'):
    nx, nz = normal
    size = (t, h, w) if nx else (w, h, t)
    return bx(c[0] - size[0] / 2, c[0] + size[0] / 2, c[1] - size[1] / 2, c[1] + size[1] / 2, c[2] - size[2] / 2, c[2] + size[2] / 2, mat, bevel, group=group)


# double socket on the shelf back
obox((-.2765, .652, 3.21), (1, 0), .168, .086, .009, plastic, .003)
for dz in (-.038, .038):
    obox((-.2715, .652, 3.21 + dz), (1, 0), .058, .06, .0015, plastic, .002)
    schuko(-.2707, .652, 3.21 + dz, (1, 0))
# small socket next to the pillows
obox((.0045, .57, .30), (1, 0), .084, .084, .009, plastic, .003)
schuko(.0092, .57, .30, (1, 0))
# light switch and socket on the hallway corner wall
obox((2.1045, .86, -.17), (1, 0), .086, .086, .009, plastic, .003)
obox((2.1105, .86, -.17), (1, 0), .052, .062, .004, plastic, .0018)
obox((2.1045, .33, -.17), (1, 0), .086, .086, .009, plastic, .003)
schuko(2.1092, .33, -.17, (1, 0))


# ---------------------------------------------------------------- shelf ornaments
def ginkgo_leaf(stem, up, side, radius, spread, normal_x=1.0, cup=.012, notch=.22, thick=.0022, mat=None, seed=0, res=(40, 7)):
    """Fan leaf. stem = petiole tip (scene), up/side = unit directions in the leaf plane, facing +x."""
    mat = mat or gold
    nth, nr = res
    S, U, Sd = Vector(stem), Vector(up).normalized(), Vector(side).normalized()
    N = Vector((normal_x, 0, 0))
    r_ = random.Random(seed)
    ph = [r_.uniform(0, 6) for _ in range(4)]
    verts, faces = [], []
    for layer, off in ((0, thick / 2), (1, -thick / 2)):
        for i in range(nth + 1):
            th = -spread + 2 * spread * i / nth
            R = radius * (1 + .045 * math.sin(th * 17 + ph[0]) + .025 * math.sin(th * 39 + ph[1]) - notch * math.exp(-(th / .075) ** 2)
                          - .10 * (abs(th) / spread) ** 6)
            for j in range(nr + 1):
                t = j / nr
                rr = .006 + (R - .006) * t
                th2 = th * (.35 + .65 * t ** .5)              # narrow neck opening into the fan
                p = S + U * (rr * math.cos(th2)) + Sd * (rr * math.sin(th2))
                vein = .0007 * math.sin(th * 58 + ph[2]) * t
                p += N * (cup * t * t * math.cos(th * 2.2) + .004 * math.sin(th * 5 + ph[3]) * t + vein + off * (1 - .5 * t))
                verts.append(tuple(p))
    k = (nth + 1) * (nr + 1)
    for i in range(nth):
        for j in range(nr):
            a = i * (nr + 1) + j
            faces.append((a, a + nr + 1, a + nr + 2, a + 1))
            faces.append((k + a, k + a + 1, k + a + nr + 2, k + a + nr + 1))
    for i in range(nth):
        a = i * (nr + 1) + nr
        faces.append((a, k + a, k + a + nr + 1, a + nr + 1))
    for j in range(nr):
        for i, flip in ((0, False), (nth, True)):
            a = i * (nr + 1) + j
            f = (a, a + 1, k + a + 1, k + a)
            faces.append(f[::-1] if flip else f)
    return mesh(verts, faces, mat, group='probe', smooth=True, angle=60, name='ginkgo')


def ring_ornament(x, y, z, s=1.0):
    marble = stone
    cyl(x, y, z, .036 * s, .036 * s, blackm, group='furn', seg=36, bevel=.003)
    cyl(x, y + .036 * s, z, .012 * s, .006 * s, gold)
    cy = y + (.042 + .087) * s
    L.torus(P(x, cy, z), .085 * s, .0058 * s, gold, rot=(0, 90, 0), seg=72, rseg=12, group='probe')
    tube([(x, y + .04 * s, z), (x, cy - .045 * s, z + .006 * s), (x, cy + .002 * s, z + .026 * s)], .0026 * s, gold)
    tube([(x, cy - .06 * s, z + .004 * s), (x, cy - .048 * s, z - .022 * s), (x, cy - .028 * s, z - .03 * s)], .0022 * s, gold)
    ginkgo_leaf((x, cy, z + .024 * s), (0, 1, .18), (0, 0, -1), .06 * s, 1.0, cup=.006, seed=2)
    ginkgo_leaf((x + .001, cy - .029 * s, z - .03 * s), (0, .75, -.62), (0, -.62, -.75), .047 * s, 1.0, cup=.005, seed=5)
    L.sphere(P(x, cy + .094 * s, z), .0095 * s, gold, seg=16, group='probe')
    cyl(x, cy + .087 * s, z, .004 * s, .01 * s, gold)


def fan_ornament(x, y, z):
    bx(x - .035, x + .035, y, y + .03, z - .068, z + .068, stone, .004, group='furn')
    tube([(x, y + .03, z - .02), (x, y + .038, z + .012), (x, y + .05, z + .022), (x, y + .062, z + .008), (x, y + .078, z - .004)], .0052, gold)
    L.sphere(P(x, y + .034, z - .024), .008, gold, seg=12, group='probe')
    ginkgo_leaf((x, y + .066, z + .001), (0, 1, 0), (0, 0, -1), .098, 1.32, cup=.016, notch=.14, thick=.004, seed=9)


ring_ornament(-.135, 1.46, 3.25)
fan_ornament(-.135, .79, 3.235)
# glass cloche with a silver sprig
petal = L.plain('petal', '#f1efe8', rough=.35, metal=.3)
cyl(-.135, 1.13, 3.075, .064, .022, blackm, group='furn', seg=40, bevel=.004)
L.lathe(P(-.135, 1.151, 3.075), [(.056, 0), (.0555, .085)] + [(.0555 * math.cos(a), .085 + .055 * math.sin(a)) for a in (.26, .52, .79, 1.05, 1.31, 1.45)] + [(0, .1405)],
        L.glass('dome_glass', '#f4f7f7', opacity=.02, rough=.008), seg=40, group='probe')
tube([(-.135, 1.152, 3.075), (-.135, 1.19, 3.08), (-.13, 1.235, 3.07)], .0016, silver)
for k_, (dx, dy, dz) in enumerate(((0, .09, -.02), (.012, .105, .012), (-.008, .07, .028), (.006, .055, -.026), (-.01, .115, -.004))):
    tip = (-.135 + dx, 1.152 + dy, 3.075 + dz)
    tube([(-.135, 1.19, 3.078), ((-.135 + tip[0]) / 2, (1.19 + tip[1]) / 2 + .006, (3.078 + tip[2]) / 2), tip], .001, silver, seg=6)
    for q in range(5):                                        # small five-petal blossom
        a = q * 1.2566 + k_
        L.sphere(P(tip[0] + .002, tip[1] + .008 * math.sin(a), tip[2] + .008 * math.cos(a)), .0064, petal, seg=8, scale=(.45, 1, 1), group='probe')
    L.sphere(P(tip[0] + .004, tip[1], tip[2]), .0028, gold, seg=8, group='probe')
# black vase with gold twigs (its tips reach into the photo's left edge)
L.lathe(P(-.15, 1.13, 3.47), [(0, 0), (.028, 0), (.046, .03), (.043, .07), (.018, .11), (.016, .135), (.02, .14), (.014, .141), (0, .12)], chrome_dk, seg=36, group='probe')
for k_, (dx, dy, dz) in enumerate(((.02, .27, -.075), (.0, .30, .02), (-.02, .24, .055), (.035, .22, -.04))):
    tip = (-.15 + dx, 1.13 + dy, 3.47 + dz)
    tube([(-.15, 1.25, 3.47), (-.15 + dx * .5, 1.13 + dy * .72, 3.47 + dz * .35), tip], .0017, gold, seg=6)
    for q in (.62, .8, .96):
        px, py, pz = -.15 + dx * q, 1.25 + (tip[1] - 1.25) * q, 3.47 + dz * q
        ginkgo_leaf((px, py, pz), (0, 1, .7 if (k_ + int(q * 10)) % 2 else -.7), (0, -.5, 1), .022, .9, cup=.002, thick=.001, seed=k_ + int(q * 20), res=(14, 3))
# books and a box on the shelves (mostly outside the photo frame)
L.books(P(-.03, .471, 3.555), (0, 1), .14, depth=.17, h=(.2, .27), seed=3, lean=False)
L.books(P(-.04, 1.831, 3.555), (0, 1), .15, depth=.16, h=(.09, .12), seed=8)
L.lathe(P(-.14, .12, 3.47), [(0, 0), (.05, 0), (.075, .05), (.068, .11), (.035, .16), (.028, .19), (.034, .2), (.026, .198), (0, .17)], L.plain('vase_stone', '#cfc6b6', rough=.55), seg=32, group='vertex')


# ---------------------------------------------------------------- bed
def headboard():
    """Three padded leather sections with a rolled top: a side profile swept along z with seam grooves."""
    prof = [(.008, .09), (.115, .09), (.124, .14), (.128, .35), (.130, .55), (.134, .75), (.142, .87)]
    cx, cy, r = .083, .948, .072
    for i in range(0, 11):
        a = math.radians(-22 + i * 16)
        prof.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    prof += [(.022, 1.0), (.012, .93), (.008, .7), (.008, .4)]
    n = len(prof)
    z0, z1, seams = .815, 2.565, (1.29, 1.87)
    zs = {z0, z1}
    for e, s in ((z0, 1), (z1, -1)):
        zs |= {e + s * .05 * (1 - math.cos(i / 8 * math.pi / 2)) for i in range(9)}
    for s in seams:
        zs |= {s + d for d in (-.035, -.02, -.01, -.004, 0, .004, .01, .02, .035)}
    zs |= {z0 + i * (z1 - z0) / 44 for i in range(45)}
    zs = sorted(zs)
    verts, faces = [], []
    mx, my = .06, .55
    for z in zs:
        d = 0.0
        e = min(z - z0, z1 - z)
        if e < .05:
            d = .042 * (1 - math.sqrt(max(0, 1 - ((.05 - e) / .05) ** 2)))
        for s in seams:
            t = abs(z - s)
            if t < .035:
                d += .0075 * (1 - t / .035) ** 2.2
        for i, (x, y) in enumerate(prof):
            front = x > .03
            x2 = x - d * (1 if front else 0) * min(1, (x - .03) / .06)
            y2 = y - d * max(0, min(1, (y - .85) / .12))
            w = .0016 * noise.noise(Vector((x * 9, y * 9, z * 9))) if front else 0
            verts.append((x2 + w, y2 + w, z))
    for k in range(len(zs) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    faces.append(tuple(range(n))[::-1])
    faces.append(tuple((len(zs) - 1) * n + i for i in range(n)))
    mesh(verts, faces, leather, angle=50, name='headboard')
    for z in seams:                                                     # stitched seam in each groove
        tube([(prof[i][0] - .0072, prof[i][1] - (.009 if prof[i][1] > .9 else 0), z) for i in range(3, 18)], .0022, leather_seam, group='vertex')
    tube([(.1525, .93, z0 + .045), (.1525, .93, 1.29 - .03)], .0017, leather_seam, group='vertex')
    tube([(.1525, .93, 1.29 + .03), (.1525, .93, 1.87 - .03)], .0017, leather_seam, group='vertex')
    tube([(.1525, .93, 1.87 + .03), (.1525, .93, z1 - .045)], .0017, leather_seam, group='vertex')
    tube([(.012, .76, z1 + .0002), (.06, .76, z1 + .0004), (.118, .77, z1 - .003)], .0018, leather_seam, group='vertex')


headboard()


def drop_bottom(ob, z):
    """Remove the never-seen underside of a soft box."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z < z + .02 for v in f.verts) and f.normal.z < -.9], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()


def leather_block(x0, x1, y0, y1, z0, z1, radius=.028):
    drop_bottom(L.soft_box(P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, z1 - z0, y1 - y0), leather, radius=radius, puff=.004, wrinkle=.0008, res=.06, name='bedbase'), y0)


leather_block(.135, 1.158, .085, .325, .818, 2.535)
leather_block(1.162, 2.155, .085, .325, .818, 2.535)
for z in (.819, 2.534):                                              # stitch line along the base
    tube([(.16, .292, z), (1.14, .292, z)], .0016, leather_seam, group='vertex')
    tube([(1.18, .292, z), (2.13, .292, z)], .0016, leather_seam, group='vertex')
tube([(2.1545, .292, .85), (2.1545, .292, 2.50)], .0016, leather_seam, group='vertex')
bx(.22, 2.05, .012, .09, .90, 2.45, blackm, .004)
for x in (.25, 2.02):
    for z in (.93, 2.42):
        cyl(x, .012, z, .028, .075, black, group='furn')


def coverlet():
    """Mattress in a fitted melange cover: soft box + creases, piped edge."""
    x0, x1, y0, y1, z0, z1 = .135, 2.165, .305, .528, .838, 2.515
    ob = L.soft_box(P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, z1 - z0, y1 - y0), cover, radius=.062, puff=.006, wrinkle=.0022, res=.033, seed=2.0, name='cover')
    drop_bottom(ob, y0 + .004)
    me = ob.data
    cx, cz = (x0 + x1) / 2 - XC, ZW - (z0 + z1) / 2
    hx, hz = (x1 - x0) / 2, (z1 - z0) / 2
    for v in me.vertices:
        u, w = (v.co.x - cx) / hx, (v.co.y - cz) / hz
        top = max(0.0, min(1.0, (v.co.z - y0 - .1) / .1))
        # broad soft folds, stronger toward the edges; pulls near the corners
        a = noise.noise(Vector((v.co.x * 2.1, v.co.y * 5.0, 4.2)))
        b = noise.noise(Vector((v.co.x * 6.5 + v.co.y * 4, v.co.y * 2.0, 1.3)))
        edge = max(abs(u), abs(w)) ** 3
        v.co.z += top * (.010 * a * (.45 + edge) + .0045 * b)
        corner = max(0, abs(u) - .72) * max(0, abs(w) - .72) / .0784
        v.co.z += top * .012 * corner * math.sin((abs(u) - abs(w)) * 38)
        side = max(0.0, 1 - abs(v.co.z - (y0 + .06)) / .09)
        if side > 0:                                                   # little vertical tucks on the drop
            k = .0045 * side * math.sin((v.co.x * 17 + v.co.y * 23) + 3 * a)
            if abs(u) > .97:
                v.co.x += k * (1 if u > 0 else -1)
            if abs(w) > .97:
                v.co.y += k * (1 if w > 0 else -1)
    r = .062
    ring = [(x0 + r * .6, z0 + r * .29), (x1 - r, z0 + r * .29)]
    ring += [(x1 - r + (r - .019) * math.sin(a), z0 + r - (r - .019) * math.cos(a)) for a in (math.pi / 8, math.pi / 4, 3 * math.pi / 8)]
    ring += [(x1 - r * .29, z0 + r), (x1 - r * .29, z1 - r)]
    ring += [(x1 - r + (r - .019) * math.cos(a), z1 - r + (r - .019) * math.sin(a)) for a in (math.pi / 8, math.pi / 4, 3 * math.pi / 8)]
    ring += [(x1 - r, z1 - r * .29), (x0 + r * .6, z1 - r * .29)]
    pts = []
    for (ax, az), (bx_, bz) in zip(ring, ring[1:]):
        m = max(1, int(math.hypot(bx_ - ax, bz - az) / .06))
        for i in range(m):
            t = i / m
            x, z = ax + (bx_ - ax) * t, az + (bz - az) * t
            pts.append((x, y1 - r * .29 + .001 + .002 * noise.noise(Vector((x * 6, z * 6, 2))), z))
    tube(pts, .0032, cover_seam, group='vertex', smooth=False)


coverlet()


def cushion(w, h, T, base, lean, yaw, mat, flange=0.0, seed=1):
    """Soft pillow standing on `base` (bottom centre, scene) facing +x, leaning back `lean` degrees."""
    r_ = random.Random(seed)
    nu, nv = 26, 20
    a, yw = math.radians(lean), math.radians(yaw)
    Yl = Vector((-math.sin(a), math.cos(a), 0))                       # local up
    Zl = Vector((math.cos(a), math.sin(a), 0))                        # local front
    Xl = Vector((0, 0, -1))
    R = Matrix.Rotation(yw, 3, 'Y')
    Yl, Zl, Xl = R @ Yl, R @ Zl, R @ Xl
    C = Vector(base) + Yl * (h / 2)
    ph = [r_.uniform(0, 9) for _ in range(6)]

    def shape(u, v, s):
        # outline: pointed corners, edges drawn in, a little belly at the bottom
        x = u * w / 2 * (1 - .065 * (1 - v * v) * abs(u) ** 2)
        y = v * h / 2 * (1 - .085 * (1 - u * u) * abs(v) ** 2)
        y -= .014 * max(0, -v) * (1 - u * u)
        core = max(0.0, 1 - abs(u) ** 2.4) ** .52 * max(0.0, 1 - abs(v) ** 2.4) ** .52
        t = T / 2 * core * (1 - .18 * v)
        ang = math.atan2(v, u)
        rim = max(abs(u), abs(v))
        crease = .0075 * math.sin(ang * 11 + ph[0] + 2.0 * noise.noise(Vector((u * 2, v * 2, ph[1])))) * max(0, rim - .45) * (1 - rim * rim * .7)
        lump = .010 * noise.noise(Vector((u * 1.7 + ph[2], v * 1.7, s * 3))) * core + .004 * noise.noise(Vector((u * 5, v * 5 + ph[3], s))) * core
        chop = .020 * math.exp(-((u - .06) / .28) ** 2) * max(0, v) ** 3       # dent in the top edge
        y -= chop
        z = s * (t + lump + crease * (1 if s > 0 else .5))
        return C + Xl * x + Yl * y + Zl * z

    verts, faces, idx = [], [], {}

    def vid(i, j, s):
        u, v = -1 + 2 * i / nu, -1 + 2 * j / nv
        u = math.copysign(abs(u) ** .8, u)
        v = math.copysign(abs(v) ** .8, v)
        key = (i, j, 0 if (i in (0, nu) or j in (0, nv)) else s)
        if key not in idx:
            idx[key] = len(verts)
            verts.append(tuple(shape(u, v, key[2])))
        return idx[key]
    for s in (1, -1):
        for i in range(nu):
            for j in range(nv):
                f = (vid(i, j, s), vid(i + 1, j, s), vid(i + 1, j + 1, s), vid(i, j + 1, s))
                faces.append(f if s > 0 else f[::-1])
    mesh(verts, faces, mat, name='pillow', recalc=False)
    ring = ([(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)])
    edge = [Vector(verts[idx[(i, j, 0)]]) for i, j in ring]
    if flange:
        out_v, out_f = [], []
        m = len(edge)
        for k, p in enumerate(edge):
            d = p - C
            lx, ly = d.dot(Xl), d.dot(Yl)
            ex = Xl * (math.copysign(1, lx) if abs(lx) > w / 2 * .80 else 0) + Yl * (math.copysign(1, ly) if abs(ly) > h / 2 * .76 else 0)
            if ex.length < .1:
                ex = d.normalized()
            wav = .0045 * math.sin(k * .55 + ph[4]) + .003 * noise.noise(Vector((k * .23, ph[5], 0)))
            q = p + ex * flange + Zl * wav
            for s in (1, -1):
                out_v.append(tuple(p + Zl * s * .0045))
                out_v.append(tuple(p + ex * flange * .5 + Zl * (s * .0032 + wav * .5)))
                out_v.append(tuple(q + Zl * s * .0018))
        for k in range(m):
            a_, b_ = k * 6, ((k + 1) % m) * 6
            for s0, flip in ((0, True), (3, False)):
                for t in range(2):
                    f = (a_ + s0 + t, b_ + s0 + t, b_ + s0 + t + 1, a_ + s0 + t + 1)
                    out_f.append(f[::-1] if flip else f)
            out_f.append((a_ + 2, a_ + 5, b_ + 5, b_ + 2))
        mesh(out_v, out_f, mat, name='flange', recalc=False)
    else:                                                              # corded seam
        tube([tuple(p) for p in edge[::4]] + [tuple(edge[0])], .0036, mat, group='vertex', smooth=False)


cushion(.56, .40, .17, (.29, .522, 2.24), 19, 3, pil_g, flange=.032, seed=2)
cushion(.56, .40, .17, (.29, .522, 1.27), 18, -2, pil_g, flange=.032, seed=7)
cushion(.43, .41, .15, (.455, .524, 2.05), 25, 7, pil_w, seed=4)
cushion(.43, .41, .15, (.45, .524, 1.02), 24, -4, pil_w, seed=12)

# ---------------------------------------------------------------- rug
L.prism(L.roundrect((.55 + 2.93) / 2 - XC, ZW - (.42 + 3.62) / 2, 2.38, 3.2, .025), 0, .0135, rug, bevel=.006, group='furn')
for z in (.42, 3.62):
    tube([(.575, .006, z), (2.905, .006, z)], .0062, rug, group='vertex', smooth=False)
for x in (.55, 2.93):
    tube([(x, .006, .445), (x, .006, 3.595)], .0062, rug, group='vertex', smooth=False)


# ---------------------------------------------------------------- chandelier
CHC, CHR, CHY = (1.395, 1.784), .235, 2.25
_F = np.array([-math.sin(math.radians(40.6)), 0, -math.cos(math.radians(40.6))])
_R = np.array([math.cos(math.radians(40.6)), 0, -math.sin(math.radians(40.6))])


def atF(u, v, F):
    """Point seen at photo pixel (u,v) at view depth F."""
    d = _F + _R * (u - 640) / 643.6 + np.array([0, (464.6 - v) / 643.6, 0])
    return np.array([2.37, 1.32, 3.58]) + F * d


def chandelier():
    cx, cz = CHC
    # ring: flat black-chrome band
    seg = 96
    sec = [(-.012, -.0085), (-.0105, -.0125), (.0105, -.0125), (.012, -.0085), (.012, .0085), (.0105, .0125), (-.0105, .0125), (-.012, .0085)]
    verts, faces = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for dr, dy in sec:
            verts.append((cx + (CHR + dr) * math.cos(a), CHY + dy, cz + (CHR + dr) * math.sin(a)))
    m = len(sec)
    for i in range(seg):
        k = (i + 1) % seg
        for j in range(m):
            l = (j + 1) % m
            faces.append((i * m + j, k * m + j, k * m + l, i * m + l))
    mesh(verts, faces, chrome_dk, group='probe', smooth=True, angle=40, name='ring')
    # canopy, rod, three cables
    cyl(cx, H - .006, cz, .05, .006, chrome_dk, seg=32)
    rod((cx, 2.71, cz), (cx, H - .004, cz), .0065, chrome_dk)
    cyl(cx, 2.594, cz, .036, .122, L.plain('gunmetal', (.11, .09, .075), rough=.28, metal=1), seg=36, bevel=.004)
    cyl(cx, 2.588, cz, .0365, .008, brass, seg=36)
    for k in range(3):
        a = math.radians(100 + 120 * k)
        rod((cx + .024 * math.cos(a), 2.592, cz + .024 * math.sin(a)), (cx + (CHR - .008) * math.cos(a), CHY + .012, cz + (CHR - .008) * math.sin(a)), .0017, blackm, seg=6)
        cyl(cx + (CHR - .008) * math.cos(a), CHY + .01, cz + (CHR - .008) * math.sin(a), .0045, .012, chrome_dk, seg=10)
    # seven opal globes: (photo pixel, view depth, mount)
    F0 = float((np.array([cx, CHY, cz]) - (2.37, 1.32, 3.58)) @ _F)
    globes = [((662, 152), F0 - .085, 'side'), ((885, 169), F0 + .02, 'side'), ((726, 142), F0 + .19, 'up'),
              ((837, 82), F0 - .06, 'up'), ((768, 174), F0 - .235, 'down'), ((788, 232), F0 + .10, 'down'), ((766, 170), F0 + .42, 'up')]
    rg = .074
    for n_, ((u, v), F, mount) in enumerate(globes):
        g = atF(u, v, F)
        d = np.array([g[0] - cx, g[2] - cz])
        d = d / np.linalg.norm(d)
        a = np.array([cx + CHR * d[0], CHY, cz + CHR * d[1]])
        o = L.sphere(P(*g), rg, opal, seg=32, group='furn')
        o.visible_shadow = False
        if mount == 'side':
            y = float(g[1])
            start = np.array([cx + (CHR - .065) * d[0], y, cz + (CHR - .065) * d[1]])
            end = np.array([g[0] - d[0] * rg, y, g[2] - d[1] * rg])
            rod(tuple(start), tuple(end), .0105, brass, seg=12)
            for p, q in ((start, .014), (end, .0)):
                L.sphere(P(*p), .0125, brass, seg=12, group='probe')
            rod(tuple(end - np.array([d[0], 0, d[1]]) * .022), tuple(end + np.array([d[0], 0, d[1]]) * .004), .019, brass, seg=20)
            if abs(y - CHY) > .02:
                rod((a[0], CHY, a[2]), (a[0], y, a[2]), .008, brass)
        else:
            s = 1 if mount == 'up' else -1
            foot = np.array([g[0], g[1] - s * (rg - .002), g[2]])
            far = CHY - s * .075
            rod(tuple(foot), (g[0], far, g[2]), .0105, brass, seg=12)
            rod((g[0], foot[1] - s * .02, g[2]), (g[0], foot[1] + s * .006, g[2]), .019, brass, seg=20)
            cyl(g[0], far - .012, g[2], .0135, .022, brass, seg=16)
            cyl(g[0], g[1] - s * (rg + .012) if mount == 'none' else g[1] + s * (rg - .003) - (.012 if s < 0 else 0), g[2], .014, .015, brass, seg=16)
            if np.linalg.norm(g[[0, 2]] - a[[0, 2]]) > .015:
                rod((g[0], CHY, g[2]), (a[0], CHY, a[2]), .0085, brass)
        L.point_light(P(*g), 4.2, '3900K', radius=rg * .9)


chandelier()


# ---------------------------------------------------------------- ceiling tracks
def track(x, z0, z1):
    bx(x - .0185, x + .0185, H - .0055, H + .01, z0, z1, black, .0012, group='furn')
    bx(x - .011, x + .011, H - .0062, H - .005, z0 + .01, z1 - .01, blackm, 0, group='probe')


track(.42, .60, 4.2)
for a, b in ((1.22, 1.43), (1.82, 2.14), (2.95, 3.25)):
    L.led(P(.42, H - .0075, a), P(.42, H - .0075, b), aim=(0, 0, -1), power=13, col='4200K', width=.022, strength=14)
    bx(.403, .437, H - .0072, H - .005, a - .006, b + .006, blackm, 0, group='probe')


def spot_head(x, z, tilt_to, power, size=(.062, .062, .19)):
    """Black box spot head hanging from a track."""
    bx(x - size[0] / 2, x + size[0] / 2, H - .085, H - .03, z - size[2] / 2, z + size[2] / 2, black, .006, group='furn')
    rod((x, H - .03, z), (x, H - .004, z), .008, black)
    lens = L.emit('spot_lens', '4000K', 22, web=5)
    lens.cycles.emission_sampling = 'NONE'
    o = cyl(x, H - .089, z, .019, .004, lens, seg=20)
    o['nodiffuse'] = True
    L.torus(P(x, H - .089, z), .022, .003, chrome_dk, seg=24, rseg=8, group='probe')
    L.spot_light(P(x, H - .095, z), power, '4200K', 105, .8, aim=V(*tilt_to), radius=.03)


spot_head(.465, .84, (.15, -1, .1), 16)
track(2.52, -1.42, .85)
for z, pw in ((-.22, 30), (-1.28, 22)):
    lens = L.emit('spot_lens', '4000K', 22, web=5)
    cyl(2.52, H - .065, z, .032, .06, black, group='furn', seg=28, bevel=.004)
    o = cyl(2.52, H - .068, z, .024, .004, lens, seg=20)
    o['nodiffuse'] = True
    lens.cycles.emission_sampling = 'NONE'
    L.spot_light(P(2.52, H - .09, z), pw, '4200K', 130, .85, radius=.035)

# ---------------------------------------------------------------- wardrobe
WZ = -.60
bx(0, 1.96, 0, H, WZ - .02, WZ, walnut, 0)                               # back
for x0, x1 in ((0, .06), (1.87, 1.96)):
    uvoff(bx(x0, x1, 0, H, WZ, .032, walnut, .002))
uvoff(bx(.0605, 1.8695, 2.72, H, WZ, .032, walnut, .002))
bx(.06, 1.87, 0, .05, WZ, .012, walnut, .002)
bx(.06, 1.87, .05, .058, -.05, .006, black, .001)                        # floor track
bx(.06, 1.87, 2.708, 2.72, -.05, .006, black, .001)
BAYS = ((.06, .652), (.672, 1.248), (1.268, 1.87))
for x0, x1 in ((.652, .672), (1.248, 1.268)):
    bx(x0, x1, .05, 2.72, WZ, -.075, walnut, .0015)
SHELVES = (1.48, 1.84, 2.18, 2.52)
for i, (x0, x1) in enumerate(BAYS):
    for y in SHELVES:
        uvoff(bx(x0, x1, y - .026, y, WZ, -.078, walnut, .0015))
        bx(x0 + .004, x1 - .004, y - .0265, y - .0255, -.135, -.11, L.plain('led_alu', '#8d8a85', rough=.35, metal=1), 0, group='probe')
        L.led(P(x0 + .012, y - .029, -.122), P(x1 - .012, y - .029, -.122), aim=(0, .55, -1), power=6.5, col='3000K', width=.02, strength=20)
    L.led(P(x0 + .012, 2.706, -.122), P(x1 - .012, 2.706, -.122), aim=(0, .55, -1), power=5, col='3000K', width=.02, strength=14)
    # soft vertical glow strips at the sides of each bay
    for x, s in ((x0 + .006, 1), (x1 - .006, -1)):
        L.led(P(x, .55, -.135), P(x, 1.43, -.135), aim=(s, .5, 0), power=2.6, col='3000K', width=.01, strength=6)
    rod((x0, 1.385, -.33), (x1, 1.385, -.33), .0125, black, seg=12)
    for x in (x0 + .006, x1 - .006):
        cyl(x, 1.373, -.33, .019, .025, black, seg=16)

# lower part: drawers in the middle bay, a shelf in the others
for k in range(2):
    y = .06 + k * .19
    uvoff(bx(.678, 1.242, y, y + .182, WZ + .02, -.09, walnut, .002))
    bx(.86, 1.06, y + .158, y + .17, -.092, -.076, black, .003, group='probe')
for x0, x1 in (BAYS[0], BAYS[2]):
    uvoff(bx(x0, x1, .40, .425, WZ, -.078, walnut, .0015))


def garment(x, mat, length=.78, width=.42, seed=0, th=.052):
    """Shirt / jacket hanging on the rail (rail along x, so the garment's width runs along z)."""
    r_ = random.Random(seed)
    ry, zc = 1.385, -.33
    nt, ns = 14, 12
    top = ry - .075
    ph = r_.uniform(0, 7)
    hw = width / 2
    verts, faces, idx = [], [], {}

    def point(i, j, s):
        t, q = -1 + 2 * i / nt, j / ns
        shoulder = .085 * abs(t) ** 1.5 + .0
        neck = .022 * math.exp(-(t / .16) ** 2)
        y = top - shoulder + neck - q * (length - shoulder * .3)
        z = zc + t * hw * (1 - .10 * math.sin(math.pi * min(1, q * 1.6)) * .6) * (1 + .05 * q)
        tk = th / 2 * max(0, 1 - t ** 6) ** .5 * (.45 + .55 * min(1, q * 3))
        fold = .007 * math.sin(t * 8.5 + ph + 2 * noise.noise(Vector((t, q * 2, ph)))) * q + .004 * noise.noise(Vector((t * 4, q * 5, ph + s)))
        return (x + s * max(.002, tk) + fold, y + .006 * noise.noise(Vector((t * 3, ph, 0))) * q, z)

    def vid(i, j, s):
        if (i, j, s) not in idx:
            idx[(i, j, s)] = len(verts)
            verts.append(point(i, j, s))
        return idx[(i, j, s)]
    for s in (1, -1):
        for i in range(nt):
            for j in range(ns):
                f = (vid(i, j, s), vid(i + 1, j, s), vid(i + 1, j + 1, s), vid(i, j + 1, s))
                faces.append(f if s > 0 else f[::-1])
    border = [(i, 0) for i in range(nt)] + [(nt, j) for j in range(ns)] + [(i, ns) for i in range(nt, 0, -1)] + [(0, j) for j in range(ns, 0, -1)]
    for (a, b), (c, d) in zip(border, border[1:] + border[:1]):
        faces.append((vid(a, b, 1), vid(a, b, -1), vid(c, d, -1), vid(c, d, 1)))
    mesh(verts, faces, mat, angle=55, name='garment', recalc=False)
    for sgn in (1, -1):                                                  # sleeves
        pts = [(x, top - .1, zc + sgn * (hw - .035)), (x + .004, top - .3, zc + sgn * (hw - .005)), (x - .003, top - .55, zc + sgn * (hw - .012))]
        tube(pts, .022, mat, group='vertex', seg=10)
    # wooden hanger shoulders and metal hook
    tube([(x, top - .075, zc - hw + .03), (x, top - .005, zc - .07), (x, top + .024, zc), (x, top - .005, zc + .07), (x, top - .075, zc + hw - .03)], .0065,
         L.plain('hanger_wood', '#8a5a34', rough=.35), seg=8)
    tube([(x, top + .02, zc), (x, ry + .004, zc), (x, ry + .021, zc + .012), (x, ry + .012, zc + .024), (x, ry - .006, zc + .018)], .0022, silver, seg=4, smooth=False)


cloth_cols = ['#e8e6e1', '#26304a', '#3a3d42', '#c9b9a0', '#14161a', '#8d9096', '#5a2f2a', '#dcd9d2', '#4a5544', '#1f2227']
cloths = [L.plain(f'cloth{i}', c, rough=.88, sheen=.25) for i, c in enumerate(cloth_cols)]      # seen behind smoked glass: flat colour
for k, (x, ci, ln) in enumerate(((.13, 1, .82), (.20, 0, .76), (.275, 2, .86), (.345, 3, .72), (.46, 7, .74))):
    garment(x, cloths[ci], length=ln, width=.40 + .03 * (k % 2), seed=20 + k)
for k, (x, ci, ln) in enumerate(((1.47, 7, .72), (1.55, 9, .86), (1.625, 5, .80), (1.70, 4, .84), (1.775, 6, .74))):
    garment(x, cloths[ci], length=ln, width=.40 + .03 * ((k + 1) % 2), seed=40 + k)
garment(1.11, cloths[8], length=.8, seed=61)
garment(1.175, cloths[0], length=.74, seed=62)

# things on the shelves
def towel_stack(pos, size, mat, n=3):
    """Folded textiles seen behind smoked glass: a few soft rounded layers."""
    w, d, h = size
    for i in range(n):
        x, y, z = pos[0], pos[1] + h * i, pos[2]
        bx(x - w / 2 + .006 * i, x + w / 2 - .006 * i, y, y + h * .94, z - d / 2, z + d / 2 - .004 * i, mat, h * .4, group='vertex')


linen = L.pbr('box_fabric', 'acg_fabric_036', tile=.3, color='#b7ab98', rough=.9, normal=.8, size=512)
folded = [L.pbr('fold_a', 'acg_fabric_066', tile=.3, color='#d9d5cc', rough=.95, normal=1.0, size=512), L.pbr('fold_b', 'acg_fabric_066', tile=.3, color='#5b6068', rough=.95, normal=1.0, size=512)]


def storage_box(x, y, z, w, h, d, mat=linen):
    bx(x - w / 2, x + w / 2, y, y + h * .8, z - d / 2, z + d / 2, mat, .008)
    bx(x - w / 2 - .004, x + w / 2 + .004, y + h * .8 - .004, y + h, z - d / 2 - .004, z + d / 2 + .004, mat, .007)
    obox((x, y + h * .42, z + d / 2 + .002), (0, 1), .06, .032, .004, brass)
    obox((x, y + h * .42, z + d / 2 + .0045), (0, 1), .048, .022, .002, L.plain('label', '#e9e3d6', rough=.6))


storage_box(.22, 2.18, -.32, .24, .2, .34)
storage_box(.49, 2.18, -.33, .22, .17, .34, L.plain('box_dark', '#3b2a20', rough=.4))
towel_stack((.36, 1.84, -.30), (.3, .32, .045), folded[0], n=3)
towel_stack((.22, 1.48, -.29), (.24, .32, .04), folded[1], n=3)
L.prop('bed-books-row', P(.95, 2.18, -.30), yaw=0, size=(.40, None, None), group='furn')
L.prop('bed-books-stack', P(.93, 1.84, -.30), yaw=0, group='furn')
L.lathe(P(1.11, 1.84, -.29), [(0, 0), (.04, 0), (.066, .05), (.05, .13), (.024, .17), (.028, .19), (.02, .188), (0, .16)], chrome_dk, seg=36, group='probe')
towel_stack((.96, 1.48, -.30), (.34, .33, .042), folded[0], n=2)
storage_box(1.45, 2.18, -.32, .26, .19, .34)
storage_box(1.71, 2.18, -.33, .2, .24, .32)
towel_stack((1.48, 1.84, -.30), (.28, .32, .045), folded[1], n=2)
ring_ornament(1.73, 1.84, -.30, .8)
towel_stack((1.62, 1.48, -.29), (.32, .32, .04), folded[0], n=3)
# bottom: spare pillows and a blanket in the middle bay, boxes at the sides
cushion(.46, .30, .15, (.96, .444, -.34), 4, 90 + 3, pil_w, seed=30)
towel_stack((.34, .425, -.31), (.4, .36, .07), folded[1], n=2)
storage_box(.34, .058, -.32, .46, .3, .4)
storage_box(1.55, .058, -.32, .42, .3, .4, L.plain('box_dk', '#2c2520', rough=.5))
towel_stack((1.55, .425, -.31), (.38, .36, .065), folded[0], n=2)

# sliding doors: smoked glass in thin black frames
smoke = L.glass('ward_glass', '#b9aca2', opacity=.05, rough=.015)
for i, (x0, x1, z) in enumerate(((.06, .668, -.012), (.652, 1.268, -.038), (1.252, 1.87, -.012))):
    y0, y1 = .056, 2.71
    for a, b in ((x0, x0 + .022), (x1 - .022, x1)):
        bx(a, b, y0, y1, z - .011, z + .011, black, .0025)
    for a, b in ((y0, y0 + .03), (y1 - .022, y1)):
        bx(x0 + .0222, x1 - .0222, a, b, z - .01, z + .01, black, .002)
    g = L.mesh([P(x0 + .02, y0 + .028, z), P(x1 - .02, y0 + .028, z), P(x1 - .02, y1 - .02, z), P(x0 + .02, y1 - .02, z)], [(0, 1, 2, 3)], smoke, group='probe', name='wglass')
L.mirror(P(.965, 1.383, .0035), V(0, 0, 1), 1.805, 2.65, strength=.09, tint='#d0cac4')

# ---------------------------------------------------------------- hallway: corner wall, bulkhead, doors, skirting
bx(1.961, 2.1, 0, H, -1.64, .05, paint, .002, group='shell')
bx(2.101, W, 2.36, H, -1.638, -1.40, paint, .002, group='shell')


def door(pos, normal, width=.82, height=2.125, hinge=1):
    """White panelled door with stepped casing, two raised mouldings, lever handle and lock rose.
    pos = (x, z) centre on the wall face, normal = (nx, nz) into the room."""
    nx, nz = normal
    tx, tz = (0.0, -1.0) if nx else (1.0, 0.0)
    ox, oz = pos

    def ob(u0, u1, y0, y1, d0, d1, mat=white, bevel=.003, group='furn'):
        xs = sorted((ox + tx * u0 + nx * d0, ox + tx * u1 + nx * d1))
        zs = sorted((oz + tz * u0 + nz * d0, oz + tz * u1 + nz * d1))
        return bx(xs[0], xs[1], y0, y1, zs[0], zs[1], mat, bevel, group=group)
    w2, cw = width / 2, .075
    for s in (-1, 1):
        ob(s * w2 + (0 if s > 0 else -cw), s * w2 + (cw if s > 0 else 0), 0, height + cw, 0, .016)
        ob(s * (w2 + cw * .55) - .016, s * (w2 + cw * .55) + .016, 0, height + cw - .012, .0165, .022, bevel=.004)
    ob(-w2 + .0004, w2 - .0004, height, height + cw, 0, .0158)
    ob(-w2 - cw + .014, w2 + cw - .014, height + cw * .55 - .016, height + cw * .55 + .016, .0165, .0222, bevel=.004)
    ob(-w2 + .004, w2 - .004, .008, height - .004, 0, .009, bevel=.0015)
    for y0, y1 in ((.17, .86), (1.05, height - .14)):
        m = w2 - .115
        for a, b, c, d in ((-m, m, y1 - .028, y1), (-m, m, y0, y0 + .028), (-m, -m + .028, y0 + .0282, y1 - .0282), (m - .028, m, y0 + .0282, y1 - .0282)):
            ob(a, b, c, d, .0092, .019, bevel=.0085)
        ob(-m + .05, m - .05, y0 + .05, y1 - .05, .0092, .0135, bevel=.004)
    hu = -hinge * (w2 - .085)
    ob(hu - .026, hu + .026, .922, .974, .0092, .018, nickel, .004, 'probe')
    ob(hu - .026, hu + .026, .835, .887, .0092, .016, nickel, .004, 'probe')
    ob(hu - .003, hu + .003, .848, .872, .0161, .0168, hole, 0, 'probe')

    def q(u, y, d):
        return (ox + tx * u + nx * d, y, oz + tz * u + nz * d)
    tube([q(hu, .948, .016), q(hu, .948, .058), q(hu + hinge * .018, .948, .064), q(hu + hinge * .13, .948, .062)], .0085, nickel, seg=12, smooth=False)
    for y in (.28, 1.07, 1.85):
        rod(q(hinge * (w2 - .002), y, .012), q(hinge * (w2 - .002), y + .09, .012), .007, nickel)


door((2.725, -1.64), (0, 1), width=.82, hinge=1)
door((2.1, -1.12), (1, 0), width=.76, hinge=-1)


def skirting(x0, x1, z0, z1):
    bx(x0, x1, 0, .08, z0, z1, white, .004, group='shell')


skirting(2.1005, 2.116, -.645, .066)
skirting(1.961, 2.0995, .0505, .066)
skirting(2.116, 2.24, -1.6395, -1.624)
skirting(3.21, W - .001, -1.6395, -1.624)
skirting(W - .016, W - .0005, -1.62, .60)
skirting(W - .016, W - .0005, 2.80, ZW - .002)
skirting(.002, .45, ZW - .016, ZW - .0005)
skirting(3.15, W - .02, ZW - .016, ZW - .0005)

# ---------------------------------------------------------------- TV wall
bx(3.418, W + .002, .0, H - .0005, .62, 2.78, gap, 0, group='shell')
for a, b in ((.625, 1.162), (1.167, 2.232), (2.237, 2.775)):
    uvoff(bx(3.398, 3.4175, .002, H - .002, a, b, walnut, .0015))
L.led(P(3.425, .05, .607), P(3.425, H - .05, .607), aim=(.9, .45, 0), power=3, col='3000K', width=.012, strength=7)
L.led(P(3.425, .05, 2.793), P(3.425, H - .05, 2.793), aim=(.9, -.45, 0), power=3, col='3000K', width=.012, strength=7)
# floating console
bx(3.05, 3.397, .30, .53, .74, 2.66, walnut, .004, solid=False)
bx(3.04, 3.397, .531, .553, .73, 2.67, stone, .003)
for k in range(4):
    z0 = .745 + k * .4775
    uvoff(bx(3.034, 3.0495, .308, .522, z0, z0 + .473, walnut, .002))
    bx(3.0325, 3.035, .505, .512, z0 + .14, z0 + .333, black, .001, group='probe')
L.led(P(3.2, .295, .80), P(3.2, .295, 2.6), aim=(0, 0, -1), power=3.5, col='3000K', width=.02, strength=6)
L.tv(P(3.358, 1.21, 1.70), V(-1, 0, 0), 1.33, .75, power=18, depth=.038)
L.books(P(3.07, .554, 2.52), (0, 1), .02, depth=.2, h=(.02, .022), seed=4, lean=False)
for k, (w, d, h, c) in enumerate(((.24, .18, .03, '#2f4a3a'), (.22, .17, .026, '#d8cfbd'), (.19, .15, .022, '#6e2b23'))):
    y = .554 + sum((.03, .026, .022)[:k])
    L.box(P(3.21, y + h / 2, 2.42), (d, w, h), L.plain('book_' + c[1:], c, rough=.55), bevel=.003, rot=(0, 0, k * 6 - 5), group='furn')
ring_ornament(3.22, .632, 2.42, .72)
L.prop('bed-succulent', P(3.22, .554, .93), group='vertex')
L.lathe(P(3.22, .554, 1.16), [(0, 0), (.04, 0), (.085, .05), (.09, .11), (.06, .2), (.028, .25), (.033, .28), (.024, .278), (0, .25)], L.plain('vase_stone', '#cfc6b6', rough=.55), seg=44, group='vertex')
for k, (dx, dy, dz) in enumerate(((-.03, .36, -.09), (.0, .45, .02), (.02, .33, .11), (-.05, .28, .04))):
    tip = (3.22 + dx, .80 + dy, 1.16 + dz)
    tube([(3.22, .80, 1.16), (3.22 + dx * .25, .80 + dy * .6, 1.16 + dz * .35), tip], .0022, L.plain('twig', '#4a3526', rough=.8), group='vertex', seg=6)
    for q in (.55, .75, .92, 1.0):
        L.sphere(P(3.22 + dx * q + .006, .80 + dy * q, 1.16 + dz * q + .008), .0085, L.plain('bud', '#d9cbb0', rough=.9), seg=8, scale=(.8, .8, 1.5), group='vertex')

# painting by the window
art = L.image('painting', painting_image(), tile=None, rough=.6)
L.art(P(W - .002, 1.52, 3.55), V(-1, 0, 0), .62, .84, art, frame=brass, frame_w=.016, depth=.032)

# ---------------------------------------------------------------- window wall
frame = L.plain('win_frame', '#2a2b2d', rough=.35, metal=.6)
L.window(*WIN, mullions=(WIN[0] + .9, WIN[0] + 1.8), transoms=(), frame=frame)
bx(.43, 3.17, .095, .12, ZW - .13, ZW + .01, stone, .004, group='shell')       # sill
# curtain box: a lip hiding the track and a LED cove
bx(0.001, W - .001, 2.60, H - .001, ZW - .42, ZW - .395, ceil, .002, group='shell')
bx(0.001, W - .001, 2.60, 2.62, ZW - .394, ZW - .33, ceil, .002, group='shell')
L.led(P(.05, 2.63, ZW - .37), P(W - .05, 2.63, ZW - .37), aim=(0, -.5, -1), power=2.5, col='3500K', width=.02, strength=6)
cur = [L.curtain(-1.52, 1.52, sheer, y=.19, z0=.02, z1=2.77, static=True, amp=.035, folds=18, name='sheer'),
       L.curtain(-1.70, .02, curt, y=.31, z0=.02, z1=2.77, amp=.055, open=.24, closed=1.0, folds=9),
       L.curtain(1.70, -.02, curt, y=.31, z0=.02, z1=2.77, amp=.055, open=.24, closed=1.0, folds=9)]
for ob_ in cur:
    ob_.data.flip_normals()
L.hotspot('curtain', P(1.75, 1.35, ZW - .28), (2.6, .2, 2.3))

# ---------------------------------------------------------------- reading corner by the window
def armchair(cx, cz, yaw):
    """Curved-back lounge chair: walnut legs, boucle seat and wrap-around back. yaw as in L.prop."""
    boucle = L.pbr('boucle', 'acg_fabric_030', tile=.22, color='#d6cfc2', rough=.95, normal=1.3, size=512)
    fx, fz = math.sin(math.radians(yaw)), math.cos(math.radians(yaw))       # front direction (scene x, z)

    def at(u, y, w):
        return (cx - fz * u + fx * w, y, cz + fx * u + fz * w)
    for u in (-.25, .25):
        for w in (-.23, .23):
            rod(at(u * 1.08, 0, w * 1.1), at(u, .24, w), .019, walnut, group='furn', seg=12)
    drop_bottom(L.soft_box(P(*at(0, .29, .01)), (.62, .60, .16), boucle, radius=.075, puff=.006, rot=(0, 0, yaw), res=.04, wrinkle=.001, name='chairseat'), .21)
    L.soft_box(P(*at(0, .415, .05)), (.50, .48, .11), boucle, radius=.05, puff=.022, rot=(0, 0, yaw), res=.03, wrinkle=.002, name='chaircush')
    # wrap-around back: superellipse section swept along an arc, rounded ends
    span, n, m = math.radians(112), 34, 18
    stations = [(-span - .10, .45), (-span - .06, .80)] + [(-span + 2 * span * i / n, 1.0) for i in range(n + 1)] + [(span + .06, .80), (span + .10, .45)]
    verts, faces = [], []
    for phi, k in stations:
        t_ = min(1.0, abs(phi) / span)
        top = .80 - .15 * t_ ** 2.2
        mid, hh = (top + .25) / 2, (top - .25) / 2
        for j in range(m):
            t = 2 * math.pi * j / m
            ct, st = math.cos(t), math.sin(t)
            rr = .315 + .055 * k * math.copysign(abs(ct) ** .7, ct)
            y = mid + hh * (.55 + .45 * k) * math.copysign(abs(st) ** .45, st)
            verts.append(at(rr * math.sin(phi), y, -rr * math.cos(phi)))
    S = len(stations)
    for i in range(S - 1):
        for j in range(m):
            a_, b_ = i * m + j, i * m + (j + 1) % m
            faces.append((a_, b_, b_ + m, a_ + m))
    faces.append(tuple(range(m))[::-1])
    faces.append(tuple(range((S - 1) * m, S * m)))
    mesh(verts, faces, boucle, angle=60, name='chairback')
    cushion(.40, .27, .12, at(0, .465, -.15), 14, math.degrees(math.atan2(-fz, fx)), pil_g, seed=41)


armchair(2.72, 3.98, 218)
# side table
cyl(2.16, 0, 4.22, .16, .016, brass, group='furn', seg=40, bevel=.004)
cyl(2.16, .016, 4.22, .018, .50, brass, group='furn', seg=16)
cyl(2.16, .516, 4.22, .22, .026, stone, group='furn', seg=56, bevel=.006)
L.box(P(2.11, .553, 4.25), (.16, .22, .022), L.plain('book_1f3552', '#1f3552', rough=.55), bevel=.003, rot=(0, 0, 25), group='furn')
L.lathe(P(2.22, .542, 4.16), [(0, 0), (.028, 0), (.036, .008), (.04, .075), (.036, .078), (.033, .074), (.03, .012), (0, .01)], L.plain('porcelain', '#f1efe9', rough=.1), seg=32, group='probe')
# floor lamp
lx, lz = 3.19, 4.30
cyl(lx, 0, lz, .15, .022, stone, group='furn', seg=40, bevel=.006)
rod((lx, .02, lz), (lx, 1.36, lz), .011, brass, seg=12)
shade = L.emit('lamp_shade', '3000K', 1.6, base='#e7ddca', web=.75)
o = L.lathe(P(lx, 1.30, lz), [(.17, 0), (.172, .004), (.135, .24), (.132, .244), (.129, .24), (.163, .006)], shade, seg=48, group='furn')
o.visible_shadow = False
L.point_light(P(lx, 1.43, lz), 16, '2900K', radius=.06)
# plant in the other corner
L.lathe(P(.36, 0, 4.30), [(0, 0), (.13, 0), (.19, .36), (.195, .38), (.175, .385), (.165, .36), (0, .34)], L.plain('planter', '#2b2a28', rough=.45), seg=40, group='vertex')
L.prop('bed-plant', P(.36, .34, 4.30), yaw=30, group='vertex')

# ---------------------------------------------------------------- lights
for x, z, pw in ((2.75, 3.35, 48), (1.2, 3.75, 48), (2.85, 1.15, 34), (2.85, 2.35, 34), (1.0, 4.05, 30)):
    L.downlight(*P(x, 0, z)[:2], power=pw, angle=118, col='4200K')
L.fill(P(2.55, 2.45, 4.15), V(-.45, -.45, -1), 1.3, .9, 26, '4600K')          # photographer's soft box by the window
L.fill(P(2.9, 1.3, 3.5), V(-1, -.45, -.55), .9, .9, 12, '4600K')
L.fill(P(1.55, H - .03, 1.9), (0, 0, -1), 1.6, 1.8, 20, '4500K')
L.fill(P(2.8, H - .04, -.55), (0, 0, -1), .8, .9, 9, '4500K')
L.fill(P(3.1, 2.0, 1.6), V(-1, -.25, -.15), 1.1, .9, 8, '4500K')              # lifts the panelled wall
L.hotspot('lamp', P(CHC[0], CHY, CHC[1]), (.75, .75, .6))

# ---------------------------------------------------------------- views, walking, doors, probes
L.cam_shift = {'Foto': -.012}
s40, c40 = math.sin(math.radians(40.6)), math.cos(math.radians(40.6))
L.camera('Foto', P(2.37, 1.32, 3.58), P(2.37 - 2 * s40, 1.32, 3.58 - 2 * c40), lens=18.1)
L.camera('D_shelf', P(.95, 1.25, 3.55), P(-.2, 1.05, 3.12), lens=32)
L.camera('D_bed', P(1.75, 1.45, 2.95), P(.35, .65, 1.65), lens=28)
L.camera('D_ward', P(1.75, 1.45, 1.55), P(.85, 1.2, -.3), lens=24)
L.camera('D_door', P(2.7, 1.3, .9), P(2.45, 1.0, -1.6), lens=24)
L.camera('D_chair', P(1.55, 1.15, 2.95), P(2.72, .5, 3.98), lens=40)
L.spot('Umumiy', P(2.27, 1.38, 3.38), P(2.27 - 2 * s40, 1.30, 3.38 - 2 * c40))     # photo view, stepped clear of the armchair
L.spot('Karavot', P(2.72, 1.55, .62), P(.35, .70, 2.35))
L.spot('Shkaf', P(2.62, 1.45, 2.05), P(.55, 1.22, -.35))
L.spot('TV', P(.62, 1.48, 3.28), P(3.45, .98, 1.45))
L.spot('Deraza', P(2.62, 1.52, .62), P(1.25, 1.05, 4.5))
L.walk(-W / 2 + .2, .5, W / 2 - .2, D - .22)


def solid(x0, z0, x1, z1):
    L.solid(x0 - XC, ZW - z1, x1 - XC, ZW - z0)


solid(0, .80, 2.17, 2.58)                # bed
solid(0, -1.64, 2.1, .06)                # wardrobe and corner wall
solid(3.02, .70, W, 2.70)                # TV console
solid(2.35, 3.62, 3.15, 4.36)            # armchair
solid(1.92, 4.0, 2.4, 4.45)              # side table
solid(3.02, 4.12, 3.36, 4.48)            # floor lamp
solid(.12, 4.05, .6, 4.55)               # plant
L.door('living', P(2.725, 0, -1.64)[:2], (0, -1), width=.82, height=2.125)
L.door('bath', P(2.1, 0, -1.12)[:2], (1, 0), width=.76, height=2.125)
L.probe(P(1.75, 1.45, 2.3), P(0, 0, ZW), P(W, H, 0))
# ONE probe only: with two or more, lib.py names the atlases furn_p0.. while the meshes keep bk='furn', and the
# web engine (atlases[bk]) then silently drops every lightmap.
L.finish()
