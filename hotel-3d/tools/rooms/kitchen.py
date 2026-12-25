"""Oshxona: ochiq mehmon-ovqatlanish-oshxona (TV devori, peninsula bar, shisha stol, billur qandillar).
    python tools/rooms/kitchen.py <bakeDir> [spp] [--preview] [--cam Umumiy] [--res 1024x666]
Barcha joylar "foto koordinatalari"da yozilgan: kamera (0,0), X - o'ngga, Z - kameraga qarab (deraza Z=-6.9), balandlik y.
P() ularni kutubxona (Blender) koordinatasiga o'giradi."""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import Room                        # noqa: E402  (bpy avval yuklanadi)
from mathutils import Vector, Matrix       # noqa: E402

XC, ZW = -3.05, -6.9                       # xona o'rtasi (X) va deraza devori (Z)
XB, XR, ZB = -7.0, 0.9, 1.2                # oshxona orqa devori, o'ng devor, orqa devor
W, D, H = XR - XB, ZB - ZW, 2.6
L = Room('kitchen', W, D, H, exposure=1.22, night=(7.0, 1.0), curtain=.5, fov=56, wb='4150K')
rng = random.Random(7)
nrng = np.random.RandomState(7)


def P(X, Z, y=0.0):
    return (XC - X, Z - ZW, y)


def NV(nx, nz):
    """photo-space horizontal normal -> library normal"""
    return (-nx, nz, 0)


def yaw_of(dx, dz):
    """library yaw for an object whose front faces photo direction (dx, dz)"""
    return math.degrees(math.atan2(-dx, -dz))


def box(X0, X1, Z0, Z1, y0, y1, mat, bevel=.006, group='furn', solid=False, seg=1, name='box'):
    return L.box(P((X0 + X1) / 2, (Z0 + Z1) / 2, (y0 + y1) / 2), (abs(X1 - X0), abs(Z1 - Z0), y1 - y0), mat,
                 bevel=bevel, seg=seg, group=group, solid=solid, name=name)


def solid(X0, X1, Z0, Z1):
    a, b = P(X0, Z0), P(X1, Z1)
    L.solid(a[0], a[1], b[0], b[1])


class Local:
    """Objects built inside the block use local coords (front = -y) and are then moved to photo (X,Z) with yaw."""

    def __init__(self, X, Z, yaw, y=0.0):
        self.M = Matrix.Translation(P(X, Z, y)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')

    def __enter__(self):
        self.n = len(L._objs)

    def __exit__(self, *a):
        for ob in L._objs[self.n:]:
            ob.data.transform(self.M)


def font(size, bold=False):
    for f in (f'/usr/share/fonts/truetype/dejavu/DejaVuSans{"-Bold" if bold else ""}.ttf',):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default(size=size)


# ================================================================ procedural textures
def pnoise(n, scale, seed):
    """periodic smooth noise, unit variance; scale = feature size in pixels"""
    r = np.random.RandomState(seed).randn(n, n)
    fx = np.fft.fftfreq(n)
    f = np.hypot(*np.meshgrid(fx, fx))
    r = np.real(np.fft.ifft2(np.fft.fft2(r) * np.exp(-(f * scale) ** 2 * 2.0)))
    return (r - r.mean()) / (r.std() + 1e-9)


def normal_from(h, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * strength
    n = np.dstack([-gx, -gy, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return ((n * .5 + .5) * 255).astype('u1')


def smooth01(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def stucco():
    """mottled beige/gold decorative plaster of the TV wall (1.2 m repeat)"""
    n = 1024
    warp = pnoise(n, 14, 1) * 5
    yy, xx = np.indices((n, n))
    a = pnoise(n, 10, 2) * .95 + pnoise(n, 3.4, 3) * .65
    a = a[(yy + warp.astype(int)) % n, (xx + (pnoise(n, 14, 4) * 5).astype(int)) % n]
    big = pnoise(n, 60, 5)
    m = smooth01(a + .25 * big, -.15, .75)[..., None]
    c0 = np.array([168, 163, 154.])          # greyish beige ground
    c1 = np.array([192, 178, 146.])          # golden patches
    col = c0 + (c1 - c0) * m
    light = smooth01(pnoise(n, 4.2, 6) + .3 * big, .85, 1.9)[..., None]
    col = col + (np.array([212, 204, 188.]) - col) * light * .8
    col *= (1 + .035 * pnoise(n, 1.1, 8))[..., None]
    h = m[..., 0] * .8 + .35 * light[..., 0] + .1 * pnoise(n, 1.6, 9)
    nm = np.asarray(Image.fromarray(normal_from(h, 2.8)).resize((768, 768), Image.LANCZOS))
    return np.clip(col, 0, 255), nm


def mosaic():
    """2 cm glass mosaic, 8x8 tiles = 16 cm repeat"""
    n, t = 512, 64
    col = np.full((n, n, 3), 122.)
    h = np.zeros((n, n))
    pal = [(196, 192, 182), (164, 158, 146), (214, 210, 202), (140, 134, 124), (182, 170, 148), (172, 176, 174), (228, 226, 220)]
    for i in range(8):
        for j in range(8):
            c = np.array(pal[nrng.randint(len(pal))], float) * nrng.uniform(.93, 1.07)
            s = slice(j * t + 3, j * t + t - 3), slice(i * t + 3, i * t + t - 3)
            g = np.linspace(1.08, .92, t - 6)[:, None, None]
            col[s] = c * g
            h[s] = 1
    from scipy.ndimage import gaussian_filter
    h = gaussian_filter(h, 2.0, mode='wrap')
    return np.clip(col, 0, 255), normal_from(h, 3.0)


def spine_atlas(specs, n=64, hh=384):
    """one image with all book spines side by side"""
    im = Image.new('RGB', (n * len(specs), hh), '#000')
    for i, (bg, fg, title) in enumerate(specs):
        s = Image.new('RGB', (hh, n), bg)
        d = ImageDraw.Draw(s)
        f = font(22 if len(title) < 16 else 18, True)
        tw = d.textlength(title, font=f)
        d.text(((hh - tw) / 2, n / 2 - 14), title, font=f, fill=fg)
        for x in (26, 36, hh - 40):
            d.line([(x, 6), (x, n - 6)], fill=fg, width=3)
        im.paste(s.rotate(-90, expand=True), (i * n, 0))
    a = np.asarray(im, np.float32)
    x = (np.arange(n * len(specs)) % n + .5) / n
    a = a * (.72 + .28 * np.sin(np.pi * x) ** .35)[None, :, None]     # rounded spine shading
    a *= 1 + nrng.randn(hh, 1, 1) * .012
    return np.clip(a, 0, 255)


def panel_image(kind):
    """front panel of an AV device"""
    w, h = 1024, 200 if kind == 'recv' else 110
    y = np.linspace(0, 1, h)[:, None, None]
    a = np.array([196, 197, 199.]) * (1 - .14 * y) + nrng.randn(h, 1, 1) * 3 + nrng.randn(h, w, 1) * 1.5
    a = np.broadcast_to(a, (h, w, 3))
    im = Image.fromarray(np.clip(a, 0, 255).astype('u1'))
    d = ImageDraw.Draw(im)
    if kind == 'recv':
        d.rectangle([300, 40, 720, 112], fill=(12, 16, 18))
        d.text((330, 50), 'FM 104.5  STEREO', font=font(34, True), fill=(120, 220, 230))
        d.ellipse([820, 36, 946, 162], fill=(150, 151, 154), outline=(80, 80, 84), width=6)
        d.ellipse([842, 58, 924, 140], fill=(205, 206, 208))
        d.line([883, 62, 883, 96], fill=(60, 60, 64), width=5)
        for k in range(9):
            d.rounded_rectangle([300 + k * 48, 140, 336 + k * 48, 156], 5, fill=(120, 121, 124))
        d.text((44, 50), 'IBROHIM AUDIO', font=font(28, True), fill=(40, 40, 44))
        d.ellipse([60, 120, 100, 160], fill=(150, 151, 154), outline=(70, 70, 74), width=3)
    else:
        d.rectangle([250, 30, 620, 46], fill=(40, 42, 44))
        d.rectangle([660, 34, 790, 78], fill=(16, 18, 20))
        d.text((678, 40), '01:24', font=font(28, True), fill=(110, 200, 240))
        d.text((44, 36), 'IBROHIM  DVD', font=font(26, True), fill=(40, 40, 44))
        for k in range(4):
            d.ellipse([830 + k * 42, 44, 858 + k * 42, 72], fill=(150, 151, 154), outline=(70, 70, 74), width=3)
    return np.asarray(im)


def hob_image():
    im = Image.new('RGB', (512, 650), (9, 9, 10))
    d = ImageDraw.Draw(im)
    for cx, cy, r in ((150, 160, 100), (370, 150, 72), (150, 420, 72), (366, 410, 108)):
        for k, c in ((0, 70), (14, 40)):
            d.ellipse([cx - r + k, cy - r + k, cx + r - k, cy + r - k], outline=(c, c, c + 4), width=3)
    for k in range(5):
        d.ellipse([140 + k * 52, 590, 164 + k * 52, 614], outline=(120, 120, 126), width=3)
    return np.asarray(im)


def frame_picture():
    im = Image.new('RGB', (340, 440), (226, 224, 219))
    d = ImageDraw.Draw(im)
    d.rectangle([46, 56, 294, 384], fill=(188, 188, 186))
    x = 48
    while x < 292:
        w = rng.randint(14, 34)
        hh = rng.randint(60, 230)
        g = rng.randint(50, 125)
        d.rectangle([x, 330 - hh, min(x + w, 292), 330], fill=(g, g, g))
        for yy in range(338 - hh, 324, 12):
            d.line([x + 3, yy, min(x + w, 292) - 3, yy], fill=(g + 60, g + 60, g + 60), width=2)
        x += w + 2
    d.rectangle([46, 330, 294, 384], fill=(104, 104, 102))
    for k in range(14):
        yy = 336 + k * 3.4
        d.line([rng.randint(48, 160), yy, rng.randint(170, 292), yy], fill=(140, 140, 138), width=1)
    return np.asarray(im)


def abstract(seed, w=768, h=1024):
    """calm painterly abstract: broad dry-brush strokes on a warm canvas"""
    from scipy.ndimage import map_coordinates, gaussian_filter
    n = 1024
    yy, xx = np.indices((n, n)).astype(float)
    a = np.array([226., 220, 208]) + pnoise(n, 70, seed)[..., None] * 7
    r = random.Random(seed)
    streak = gaussian_filter(np.random.RandomState(seed).randn(n, n), (.6, 14), mode='wrap')
    streak /= streak.std()
    strokes = [((196, 184, 164), 5, 200, 520), ((150, 140, 126), 4, 110, 420), ((74, 72, 72), 2, 46, 380), ((186, 148, 88), 3, 30, 340), ((240, 237, 230), 5, 80, 420)]
    for col, count, thick, length in strokes:
        for k in range(count):
            cx, cy = r.uniform(.15, .85) * n, r.uniform(.15, .85) * n
            an = r.uniform(-.35, .35) + (math.pi / 2 if seed % 2 else 0)
            u = (xx - cx) * math.cos(an) + (yy - cy) * math.sin(an)
            v = -(xx - cx) * math.sin(an) + (yy - cy) * math.cos(an)
            v = v + 30 * np.sin(u / 180 + k)
            L_, T_ = length * r.uniform(.6, 1.1) / 2, thick * r.uniform(.6, 1.2) / 2
            st = map_coordinates(streak, [v % n, u % n], order=1)
            d = np.maximum(np.abs(u) / L_, np.abs(v) / T_) + st * .09
            m = smooth01(1.0 - d, -.02, .12) * np.clip(.8 + .25 * st, 0, 1) * r.uniform(.75, .95)
            a = a + (np.array(col) - a) * m[..., None]
    a *= (1 + .022 * pnoise(n, 1.3, seed + 30))[..., None]
    return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype('u1')).resize((w, h)))


def cover_image(title, sub, bg, seed):
    im = Image.new('RGB', (440, 320), bg)
    d = ImageDraw.Draw(im)
    d.rectangle([24, 120, 416, 296], fill=(120, 168, 205))
    x = 24
    r = random.Random(seed)
    while x < 410:
        w = r.randint(16, 40)
        hh = r.randint(30, 130)
        d.rectangle([x, 296 - hh, min(416, x + w), 296], fill=(28 + r.randint(0, 30), 52 + r.randint(0, 30), 88 + r.randint(0, 30)))
        x += w + 3
    d.text((26, 26), title, font=font(50, True), fill=(242, 244, 248))
    d.text((28, 86), sub, font=font(20), fill=(196, 212, 230))
    return np.asarray(im)


# ================================================================ materials
st_col, st_n = stucco()
m_stucco = L.image('stucco', st_col, tile=(1.2, 1.2), rough=.62, normal_img=st_n, normal=.9)
mo_col, mo_n = mosaic()
m_mosaic = L.image('mosaic', mo_col, tile=(.16, .16), rough=.14, normal_img=mo_n, normal=1.0)
floor_wood = L.pbr('floor_wood', 'cgbc_light_wooden_parquet_flooring_001', tile=2.0, color='#c3bab0', contrast=.85, rough_mul=.55, normal=.5, rotate=90, coat=.25, coat_rough=.12)
floor_tile = L.pbr('floor_tile', 'acg_marble_020', tile=(.9, .9), color='#8f7c64', contrast=.55, rough=.09, joint=.0022, joint_color='#6c5e4e', normal=.15, size=512)
wall = L.pbr('wall_cream', 'acg_plaster_003', tile=1.4, color='#dcd5c5', contrast=.35, rough=.75, normal=.28, size=512)
ceil = L.plain('ceiling', '#e9e7e2', rough=.88)
tan = L.plain('wall_tan', '#bfb09a', rough=.13)
shelfwood = L.pbr('shelf_ash', 'acg_wood_049', tile=.8, color='#c9b797', contrast=.7, rough=.4, normal=.4, size=512)
beige = L.plain('skirt_beige', '#c2b398', rough=.35)
white = L.plain('white_satin', '#ebe8e2', rough=.3)
gloss = L.plain('gloss_grey', '#605d58', rough=.06, spec=.6)
gloss2 = L.plain('gloss_grey2', '#77746d', rough=.11)
carcass = L.plain('cab_dark', '#2a2927', rough=.4)
stone = L.pbr('stone_grey', 'acg_marble_016', tile=1.0, color='#817e78', contrast=.14, rough=.08, normal=.15, size=512)
plinth = L.plain('plinth_alu', '#8e8f91', rough=.38, metal=.85)
fridge = L.plain('fridge_steel', '#a9abad', rough=.36, metal=1.0)
steel = L.pbr('brushed', 'acg_metal_009', tile=.5, color='#d2d4d6', contrast=.35, rough=.3, metal=1.0, normal=.3, size=512)
chrome = L.metal('chrome', 'chrome', .12)
satin = L.metal('satin_steel', 'steel', .3)
gold = L.metal('gold', '#c9a15a', .22)
silver = L.metal('silver', '#c4c5c8', .25)
black = L.plain('black_gloss', '#0c0c0e', rough=.18, coat=.3)
black_m = L.plain('black_satin', '#1a1918', rough=.38)
leg_dark = L.plain('leg_dark', '#26231f', rough=.3, metal=.3)
cream = L.pbr('leather_cream', 'acg_leather_026', tile=.45, color='#d6c9ac', contrast=.3, rough=.42, normal=.5, size=512)
pad = L.pbr('leather_pad', 'acg_leather_026', tile=.45, color='#b9b1a0', contrast=.3, rough=.38, normal=.5, size=512)
sofa_fab = L.pbr('sofa_fabric', 'acg_fabric_030', tile=.45, color='#cdc4b3', contrast=.7, rough=.95, normal=1.0, sheen=.3, size=512)
pil_fab = L.pbr('pillow_fabric', 'acg_fabric_066', tile=.35, color='#77736d', rough=.95, normal=1.3, sheen=.3, size=512)
pil_fab2 = L.pbr('pillow_fabric2', 'acg_fabric_036', tile=.3, color='#e3dccd', rough=.95, normal=1.0, sheen=.3, size=512)
redmat = L.pbr('placemat_red', 'acg_fabric_036', tile=.2, color='#5e1a1c', rough=.85, normal=1.2, size=512)
olive = L.pbr('blind_olive', 'acg_fabric_036', tile=.5, color='#8e8b78', rough=.9, normal=.6, size=512)
blindc = L.pbr('blind_cream', 'acg_fabric_036', tile=.5, color='#d9d3c4', rough=.9, normal=.6, size=512)
niche = L.plain('niche_dark', '#24221f', rough=.45)
winframe = L.plain('win_frame_grey', '#8b8a86', rough=.35, metal=.6)
crystal = L.glass('crystal', '#f4f7f8', opacity=.22, rough=.02, ior=1.7)
crystal_lit = L.emit('crystal_lit', '4200K', .34, base='#d4d9dc', web=.32)
crystal_dim = L.glass('crystal_dim', '#d3dade', opacity=.16, rough=.02, ior=1.9)
bulb = L.emit('bulb', '3600K', 14, web=4)
for _m in (crystal_lit, bulb):
    _m.cycles.emission_sampling = 'NONE'
crystal_lit.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .08
tableglass = L.glass('table_glass', '#f0f8f5', opacity=.0, rough=.0, ior=1.38)
glassedge = L.plain('glass_edge', '#5e8078', rough=.06, metal=.7)
clear = L.glass('drink_glass', '#f4f9f8', opacity=.05, rough=.0)
hoodglass = L.glass('hood_glass', '#e4ecec', opacity=.2, rough=.03)
whisky = L.glass('whisky', '#c07818', opacity=.6, rough=.02)
wine = L.glass('red_wine', '#5a0710', opacity=.85, rough=.02)


def thin(m):
    """single sheets of glass: back faces must not mirror (Fresnel would do total internal reflection there)"""
    nt = m.node_tree
    fr = next(n for n in nt.nodes if n.type == 'FRESNEL')
    ior = fr.inputs[0].default_value
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY_ADD'
    mul.inputs[1].default_value = 1 / ior - ior
    mul.inputs[2].default_value = ior
    nt.links.new(geo.outputs['Backfacing'], mul.inputs[0])
    nt.links.new(mul.outputs[0], fr.inputs[0])


for _m in (crystal, crystal_dim, tableglass, clear, hoodglass, whisky, wine):
    thin(_m)


# ================================================================ shell
def poly_floor(pts, mat, y=0.0, up=True, name='floor'):
    V = [P(X, Z, y) for X, Z in pts]
    area = sum(V[i][0] * V[(i + 1) % len(V)][1] - V[(i + 1) % len(V)][0] * V[i][1] for i in range(len(V)))
    if (area > 0) != up:
        V = V[::-1]
    return L.mesh(V, [tuple(range(len(V)))], mat, 'shell', name=name)


def wall_seg(a, b, inward, mat, y0=0.0, y1=H, holes=(), group='shell', name='wallseg'):
    """vertical wall from photo point a to b; inward = photo (nx,nz) normal; holes = [(s0,s1,y0,y1)] s = metres from a"""
    A, B = Vector(P(*a)), Vector(P(*b))
    t = B - A
    ln = t.length
    t /= ln
    n = Vector(NV(*inward)).normalized()
    ss = sorted({0.0, ln, *[h[i] for h in holes for i in (0, 1)]})
    ys = sorted({y0, y1, *[min(max(h[i], y0), y1) for h in holes for i in (2, 3)]})
    flip = t.cross(Vector((0, 0, 1))).dot(n) < 0
    V, F = [], []
    for i in range(len(ss) - 1):
        for j in range(len(ys) - 1):
            cs, cy = (ss[i] + ss[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if any(h[0] < cs < h[1] and h[2] < cy < h[3] for h in holes):
                continue
            q = [(ss[i], ys[j]), (ss[i + 1], ys[j]), (ss[i + 1], ys[j + 1]), (ss[i], ys[j + 1])]
            if flip:
                q = q[::-1]
            F.append(tuple(range(len(V), len(V) + 4)))
            V += [tuple(A + t * s + Vector((0, 0, z))) for s, z in q]
    return L.mesh(V, F, mat, group, name=name, recalc=False)


BORDER = [(-4.22, -2.7), (-4.55, -5.0), (-4.66, -6.2)]
# floors
poly_floor([(-4.22, ZB), (XR, ZB), (XR, -4.75), (-2.0, -6.75), (-2.0, ZW), (-4.66, ZW), (-4.66, -6.2), (-4.55, -5.0), (-4.22, -2.7)], floor_wood)
poly_floor([(XB, -6.45), (-4.66, -6.45), (-4.66, -6.2), (-4.55, -5.0), (-4.22, -2.7), (-4.22, -2.5), (XB, -2.5)], floor_tile)
for (ax, az), (bx, bz) in zip(BORDER[:-1], BORDER[1:]):     # mosaic strip on the floor boundary
    poly_floor([(ax - .05, az), (ax + .05, az), (bx + .05, bz), (bx - .05, bz)], m_mosaic, y=.0015, name='border')

# ceiling with a shallow recessed lighting slot over the kitchen edge
SLOT = (-4.82, -4.44, -6.0, -3.0)      # X0,X1,Z0,Z1
sx0, sx1, sy0, sy1 = XC - SLOT[1], XC - SLOT[0], SLOT[2] - ZW, SLOT[3] - ZW
L.rect('z', H, -W / 2, W / 2, 0, D, ceil, -1, holes=[(sx0, sx1, sy0, sy1)])
L.recess('ceiling', sx0, sx1, sy0, sy1, .045, ceil, back=ceil)

# window wall (Z = ZW) + jogs
WX0, WX1 = -4.40, -2.10                      # photo X of the glazing
WIN = (XC - WX1, XC - WX0, .06, 2.5)
L.rect('y', 0, XC + 2.0, XC + 4.66, 0, H, wall, 1, holes=[WIN], name='front')
wall_seg((-2.0, ZW), (-2.0, -6.75), (-1, 0), wall)
wall_seg((-4.66, ZW), (-4.66, -6.45), (1, 0), wall)
# diagonal wall with the flush door, right wall, back wall
dA, dB = (-2.0, -6.75), (XR, -4.75)
dlen = math.hypot(dB[0] - dA[0], dB[1] - dA[1])
dt = ((dB[0] - dA[0]) / dlen, (dB[1] - dA[1]) / dlen)
dn = (-dt[1], dt[0])
wall_seg(dA, dB, dn, wall)
wall_seg((XR, -4.75), (XR, ZB), (-1, 0), wall)
wall_seg((XR, ZB), (-4.18, ZB), (0, -1), wall)
# kitchen walls
KWIN = (-6.45, -5.80, 1.08, 2.40)
wall_seg((XB, -6.45), (-4.72, -6.45), (0, 1), tan, holes=[(KWIN[0] - XB, KWIN[1] - XB, KWIN[2], KWIN[3])])
wall_seg((XB, -2.5), (XB, -6.45), (1, 0), wall)
wall_seg((XB, -2.5), (-4.35, -2.5), (0, -1), wall)
wall_seg((-4.35, -2.5), (-4.35, ZB), (-1, 0), wall)
# kitchen window: deep reveal to the outside
reveal = L.plain('reveal', '#c9c3b6', rough=.6)
z0r = ZW + .02
for (X, sgn) in ((KWIN[0], 1), (KWIN[1], -1)):
    wall_seg((X, -6.45), (X, z0r), (sgn, 0), reveal, KWIN[2], KWIN[3])
for y, up in ((KWIN[2], True), (KWIN[3], False)):
    poly_floor([(KWIN[0], -6.45), (KWIN[1], -6.45), (KWIN[1], z0r), (KWIN[0], z0r)], reveal, y=y, up=up, name='revealh')
for X in (KWIN[0] + .02, KWIN[1] - .02, (KWIN[0] + KWIN[1]) / 2):
    box(X - .018, X + .018, -6.68, -6.63, KWIN[2], KWIN[3], white, .003)
for y in (KWIN[2] + .02, KWIN[3] - .02):
    box(KWIN[0], KWIN[1], -6.68, -6.63, y - .02, y + .02, white, .003)
# roman blind of the kitchen window
for k, (a, b) in enumerate(((2.40, 2.18), (2.19, 2.02), (2.03, 1.90))):
    box(KWIN[0] - .02, KWIN[1] + .02, -6.47 - k * .006, -6.44 - k * .006, b, a, olive, .012)

# mosaic pilaster between kitchen and window bay
box(-4.74, -4.58, -6.47, -6.20, 0, H - .002, m_mosaic, .003, group='shell')
box(-4.75, -4.735, -6.215, -6.19, 0, H - .003, chrome, .002, group='probe')

# ---------------------------------------------------------------- big window + curtains + blinds
L.window(*WIN, mullions=(XC + 3.45, XC + 2.86), transoms=(.78,), frame=winframe)
for X0, X1, y0, mat in ((-4.06, -3.46, 1.62, olive), (-3.44, -2.86, 1.22, blindc)):
    box(X0, X1, -6.845, -6.835, y0, 2.52, mat, .001, group='furn')
    L.rod(P(X0, -6.83, y0), P(X1, -6.83, y0), .012, chrome, group='probe')
    L.cylinder(P((X0 + X1) / 2, -6.82, 2.53), .03, abs(X1 - X0), white, rot=(0, 90, 0), group='furn') if False else \
        L.rod(P(X0, -6.83, 2.53), P(X1, -6.83, 2.53), .028, white, group='furn')
box(-4.56, -2.0, -6.9, -6.62, H - .055, H - .001, ceil, .004, group='shell')       # curtain pelmet

sheer_a = L.sheer('tulle_a', '#fbfaf6', opacity=.90)
sheer_b = L.sheer('tulle_b', '#efeee9', opacity=.52)


def striped(ob, mat2):
    """vertical stripes: alternate two sheer materials by mesh column"""
    ob.data.materials.append(mat2)
    nz = 18
    nx = len(ob.data.polygons) // nz
    cols, i, k = [], 0, 0
    while i < nx:
        w = rng.randint(2, 5) if k % 2 == 0 else rng.randint(1, 3)
        cols += [k % 2] * w
        i += w
        k += 1
    for p in ob.data.polygons:
        p.material_index = cols[p.index % nx]


for fixed, far, opn in ((XC + 4.60, XC + 4.60 - 1.40, .36), (XC + 2.02, XC + 2.02 + 1.40, .215)):
    ob = L.curtain(fixed, far, sheer_a, y=.20, z0=.02, z1=H - .05, folds=13, amp=.045, open=opn, closed=1.0)
    striped(ob, sheer_b)
L.hotspot('curtain', P(-3.3, -6.75, 1.25), (2.4, .25, 2.4))

# ---------------------------------------------------------------- flush door on the diagonal wall -> bedroom
def on_wall(s, off, y):
    return (dA[0] + dt[0] * s + dn[0] * off, dA[1] + dt[1] * s + dn[1] * off, y)


def wbox(s, off, y, w, h, th, mat, bevel=.003, group='furn'):
    X, Z, yy = on_wall(s, off, y)
    return L.oriented_box(P(X, Z, yy), NV(*dn), (w, h, th), mat, bevel=bevel, group=group)


DOOR_S = math.hypot(-1.35 - dA[0], -6.30 - dA[1])
door_mat = L.pbr('door_cream', 'acg_plaster_003', tile=1.0, color='#d3c5a8', contrast=.3, rough=.42, normal=.15, size=512)
wbox(DOOR_S, .004, 1.075, .875, 2.155, .006, carcass, .001)
wbox(DOOR_S, .011, 1.072, .855, 2.136, .012, door_mat, .002)
for s, y, wdt, hgt in ((-.455, 1.09, .045, 2.19), (.455, 1.09, .045, 2.19), (0, 2.175, .955, .035)):
    wbox(DOOR_S + s, .009, y, wdt, hgt, .018, wall, .003)
hs = DOOR_S - .34
L.tube([P(*[on_wall(hs, .016, 1.02)[i] for i in (0, 1)], 1.02), P(*[on_wall(hs, .065, 1.02)[i] for i in (0, 1)], 1.02)], .010, chrome, 10, group='probe', smooth_path=False)
L.tube([P(*[on_wall(hs - .005, .065, 1.02)[i] for i in (0, 1)], 1.02), P(*[on_wall(hs + .12, .062, 1.02)[i] for i in (0, 1)], 1.02)], .009, chrome, 10, group='probe', smooth_path=False)
wbox(hs, .019, 1.02, .05, .05, .006, chrome, .002, 'probe')
wbox(hs, .019, .92, .045, .045, .006, chrome, .002, 'probe')
X, Z, _ = on_wall(DOOR_S, 0, 0)
L.door('bedroom', P(X, Z)[:2], NV(*dn)[:2], width=.86, height=2.14)
# skirting on the cream walls
for a, b, n in ((dA, on_wall(DOOR_S - .48, 0, 0)[:2], dn), (on_wall(DOOR_S + .48, 0, 0)[:2], dB, dn)):
    ln = math.hypot(b[0] - a[0], b[1] - a[1])
    L.oriented_box(P((a[0] + b[0]) / 2 + n[0] * .007, (a[1] + b[1]) / 2 + n[1] * .007, .04), NV(*n), (ln, .08, .012), beige, bevel=.002)
box(XR - .013, XR, -4.75, ZB, 0, .08, beige, .002)
box(-4.18, XR, ZB - .013, ZB, 0, .08, beige, .002)

# ================================================================ TV wall (stucco slab with AV niche)
TX = -4.18                      # face of the wall
NZ0, NZ1, NY0, NY1 = -1.93, -1.20, .06, .87
wall_seg((TX, -2.85), (TX, ZB), (1, 0), m_stucco, holes=[(NZ0 + 2.85, NZ1 + 2.85, NY0, NY1)], name='tvwall')
wall_seg((-4.35, -2.85), (TX, -2.85), (0, -1), m_stucco)
wall_seg((-4.35, ZB), (-4.35, -2.85), (-1, 0), wall)
solid(-4.4, TX, -2.85, ZB)
# niche
wall_seg((-4.34, NZ0), (-4.34, NZ1), (1, 0), niche, NY0, NY1)
wall_seg((-4.34, NZ0), (TX, NZ0), (0, 1), niche, NY0, NY1)
wall_seg((TX, NZ1), (-4.34, NZ1), (0, -1), niche, NY0, NY1)
for y, up in ((NY0, True), (NY1, False)):
    poly_floor([(-4.34, NZ0), (TX, NZ0), (TX, NZ1), (-4.34, NZ1)], niche, y=y, up=up, name='nicheh')
for y in (.305, .585):
    box(-4.335, -4.145, NZ0 + .004, NZ1 - .004, y - .016, y, L.plain('niche_shelf', '#3a3834', rough=.12), .002)
# silver devices with printed fronts
for y0, hgt, kind in ((.585, .082, 'dvd'), (.305, .15, 'recv')):
    box(-4.33, -4.156, NZ0 + .10, NZ1 - .10, y0 + .012, y0 + .012 + hgt, silver, .006, group='furn')
    for Z in (NZ0 + .14, NZ1 - .14):
        box(-4.20, -4.17, Z - .02, Z + .02, y0, y0 + .012, black_m, .003, group='probe')
    m = L.image('av_' + kind, panel_image(kind), rough=.28, metal=.6)
    L.art(P(-4.1565, (NZ0 + NZ1) / 2, y0 + .012 + hgt / 2), NV(1, 0), (NZ1 - NZ0) - .21, hgt - .008, m, frame=silver, frame_w=.002, depth=.002)
box(-4.32, -4.158, NZ0 + .14, NZ1 - .14, NY0 + .012, NY0 + .092, black_m, .006)         # player on the niche floor
for Z in (NZ0 + .18, NZ1 - .18):
    box(-4.20, -4.17, Z - .02, Z + .02, NY0, NY0 + .012, black, .003, group='probe')
L.art(P(-4.1585, (NZ0 + NZ1) / 2, NY0 + .052), NV(1, 0), (NZ1 - NZ0) - .30, .06, L.image('av_player', (panel_image('dvd') * [.16, .16, .17]).astype('u1'), rough=.2, metal=.3), frame=black, frame_w=.002, depth=.002)
# light skirting
box(TX, TX + .016, -2.85, NZ0, 0, .09, beige, .003)
box(TX, TX + .016, NZ1, ZB, 0, .09, beige, .003)
box(TX, TX + .016, NZ0, NZ1, 0, NY0 - .002, beige, .002)
# cove: ceiling lip with hidden warm LED washing the wall
box(TX + .14, TX + .16, -2.85, ZB, H - .065, H - .001, ceil, .002, group='shell')
L.led(P(TX + .11, -2.83, H - .03), P(TX + .11, ZB - .03, H - .03), aim=(1, 0, -1.0), power=6.0, col='3400K', strength=11, width=.025)

# ---------------------------------------------------------------- TV (silver bezel + speaker bar)
TZ0, TZ1 = -2.74, -1.36
tzc = (TZ0 + TZ1) / 2
box(TX + .001, TX + .03, tzc - .3, tzc + .3, 1.38, 1.75, black_m, .004)                 # wall bracket
box(TX + .03, TX + .082, TZ0, TZ1, 1.215, 1.965, L.metal('tv_silver', '#96979a', .34), .012, group='furn')
box(TX + .079, TX + .086, TZ0 + .032, TZ1 - .032, 1.246, 1.933, black, .003, group='probe')
L.tv(P(TX + .0875, tzc, 1.59), NV(1, 0), (TZ1 - TZ0) - .085, .665, body=False)
# curved speaker bar under the screen
bar = L.metal('tv_bar', '#b9babd', .3)
pts = [(TX + .078 + .022 * math.sin(math.pi * i / 16), TZ0 + (TZ1 - TZ0) * i / 16, 1.19 - .008 * math.sin(math.pi * i / 16)) for i in range(17)]
L.tube([P(*p) for p in pts], .021, bar, 12, group='probe', smooth_path=False)
logo = Image.new('RGB', (256, 64), (185, 186, 189))
ImageDraw.Draw(logo).text((18, 8), 'IBROHIM', font=font(40, True), fill=(60, 60, 66))
L.art(P(TX + .0862, tzc, 1.2315), NV(1, 0), .11, .0275, L.image('tv_logo', logo, rough=.3, metal=.5), frame=bar, frame_w=.001, depth=.001, group='probe')

# ---------------------------------------------------------------- floating shelves + decor
SZ0, SZ1 = -2.78, -2.02
for y in (.87, .545):
    box(TX + .001, TX + .225, SZ0, SZ1, y - .052, y, shelfwood, .004)
# books on the lower shelf
BOOKS = [('#e9e6df', '#333333', 'ARXITEKTURA'), ('#e9e6df', '#8a2a22', 'DIZAYN'), ('#e9e6df', '#333333', 'INTERYER'), ('#a3232a', '#f3e7d0', 'SAMARQAND'),
         ('#c0392b', '#ffffff', 'OSHXONA SIRLARI'), ('#d8702c', '#201008', 'SAYOHAT'), ('#1d1c1e', '#d8c48a', 'BUXORO'), ('#ece7da', '#1f3552', 'SHE\'RLAR'),
         ('#1f3552', '#e8d9a8', 'TARIX'), ('#f1efe9', '#222222', 'FOTO SAN\'ATI'), ('#222226', '#e6e6e6', 'XIVA'), ('#6e2b57', '#f0dfe8', 'ROMAN')]
atlas = L.image('book_spines', spine_atlas(BOOKS), rough=.45)
z = -2.56
for i, (bg, fg, title) in enumerate(BOOKS):
    th = rng.uniform(.028, .045) if i else .05
    hh = rng.uniform(.19, .235) if i != 5 else .255
    dp = rng.uniform(.145, .165)
    xf = TX + .19 - rng.uniform(0, .012)
    box(xf - dp, xf - .002, z + .001, z + th - .001, .545, .545 + hh, L.plain('bk_' + bg[1:], bg, rough=.55), .0025, seg=1)
    V = [P(xf, z + .0015, .547), P(xf, z + th - .0015, .547), P(xf, z + th - .0015, .545 + hh - .002), P(xf, z + .0015, .545 + hh - .002)]
    me = L.mesh(V, [(0, 1, 2, 3)], atlas, 'furn', name='spine')
    u0, u1 = i / len(BOOKS) + .004, (i + 1) / len(BOOKS) - .004
    uv = me.data.uv_layers.new(name='uvm')
    for li, (u, v) in enumerate(((u0, 0), (u1, 0), (u1, 1), (u0, 1))):
        uv.data[li].uv = (u, v)
    z += th + .001
    if z > -2.08:
        break
# photo frame leaning on the upper shelf
fr = L.image('frame_pic', frame_picture(), rough=.35)
with Local(TX + .085, -2.62, yaw_of(.93, .36), .87):
    n0 = len(L._objs)
    L.box((0, 0, .112), (.175, .016, .222), black, .003, group='furn')
    L.art((0, -.0085, .112), (0, -1, 0), .148, .192, fr, frame=black, frame_w=.006, depth=.002)
    for ob in L._objs[n0:]:
        ob.data.transform(Matrix.Rotation(math.radians(-9), 4, 'X'))
    L.box((0, .045, .062), (.03, .075, .004), black_m, .001, rot=(55, 0, 0), group='probe')
# silver cubes / figurines
for X, Z, s, hh, rz in ((TX + .10, -2.28, .05, .085, 12), (TX + .13, -2.215, .062, .062, -20), (TX + .09, -2.155, .042, .11, 5), (TX + .15, -2.14, .04, .04, 30)):
    L.box(P(X, Z, .87 + hh / 2), (s, s, hh), silver, .004, rot=(0, 0, rz), group='furn')
L.sphere(P(TX + .09, -2.155, .87 + .11 + .018), .018, chrome, group='probe', seg=20)
# stainless bin with a black stripe and ring mark
bx, bz = -4.02, -1.50
L.lathe(P(bx, bz, 0), [(0, 0), (.112, 0), (.12, .008), (.12, .03), (.114, .034), (.116, .42), (.12, .424), (.12, .44), (.108, .452), (.04, .458), (0, .458)], satin, seg=48, group='furn')
for a in np.linspace(-.22, .22, 7):
    an = a + math.radians(12)
    X, Z = bx + .1165 * math.cos(an), bz - .1165 * math.sin(an)
    L.box(P(X, Z, .228), (.004, .0095, .385), black, .001, rot=(0, 0, yaw_of(math.cos(an), -math.sin(an)) - 90), group='probe')
an = math.radians(12)
L.torus(P(bx + .121 * math.cos(an), bz - .121 * math.sin(an), .385), .028, .0045, white, rot=(90, 0, yaw_of(math.cos(an), -math.sin(an))), seg=32, rseg=8, group='probe')
solid(-4.2, -3.9, -1.65, -1.35)

# ================================================================ kitchen
CT = .89                                   # worktop height


def bar_handle(X, Z, y, length, axis, nx, nz):
    """steel bar handle proud of a cabinet front; axis 'z' (vertical) or 'h' (horizontal)"""
    off = .032
    cx, cz = X + nx * off, Z + nz * off
    if axis == 'z':
        L.rod(P(cx, cz, y - length / 2), P(cx, cz, y + length / 2), .0075, satin, group='probe')
        ends = [(0, y - length / 2 + .03), (0, y + length / 2 - .03)]
        for _, yy in ends:
            L.rod(P(X, Z, yy), P(cx, cz, yy), .005, satin, group='probe')
    else:
        tx, tz = -nz, nx
        L.rod(P(cx + tx * length / 2, cz + tz * length / 2, y), P(cx - tx * length / 2, cz - tz * length / 2, y), .0075, satin, group='probe')
        for s in (-1, 1):
            k = s * (length / 2 - .025)
            L.rod(P(X + tx * k, Z + tz * k, y), P(cx + tx * k, cz + tz * k, y), .005, satin, group='probe')


# ---- peninsula
box(-5.93, -4.875, -5.85, -4.22, .10, CT - .04, carcass, .002)
box(-5.89, -4.91, -5.85, -4.26, 0, .10, plinth, .002)
box(-5.90, -4.90, -5.85, -4.25, .098, .106, chrome, .001, group='probe')
for i in range(3):                     # gloss front panels facing the living room (+X)
    a, b = -5.85 + i * (1.63 / 3), -5.85 + (i + 1) * (1.63 / 3)
    box(-4.877, -4.855, a + .0025, b - .0025, .108, .845, gloss, .002)
box(-5.93, -4.857, -4.222, -4.20, .108, .848, gloss, .002)            # end panel toward the camera
for i, (a, b) in enumerate(((-5.85, -5.31), (-5.31, -4.77), (-4.77, -4.22))):      # doors on the cook side
    box(-5.955, -5.933, a + .002, b - .002, .11, .66, gloss2, .002)
    box(-5.955, -5.933, a + .002, b - .002, .664, .845, gloss2, .002)
    bar_handle(-5.955, (a + b) / 2, .76, .26, 'h', -1, 0)
    bar_handle(-5.955, b - .07, .48, .24, 'z', -1, 0)
box(-6.0, -5.12, -5.9, -4.18, CT - .04, CT, stone, .006)               # worktop
box(-5.15, -4.66, -5.93, -4.17, .862, .928, stone, .008)               # raised bar ledge
box(-5.152, -4.658, -5.932, -4.168, .888, .896, chrome, .001, group='probe')
L.mirror(P(-4.8535, -5.035, .48), NV(1, 0), 1.62, .72, strength=.13, tint='#c9c7c2')
solid(-6.03, -4.64, -6.45, -4.16)

# ---- sink counter under the kitchen window
box(XB + .62, -5.95, -6.45, -5.88, .10, CT - .04, carcass, .002)
box(XB + .62, -5.95, -6.45, -5.91, 0, .10, plinth, .002)
for a, b in ((-6.38, -5.95),):
    box(a + .002, b - .002, -5.882, -5.86, .11, .845, gloss2, .002)
    bar_handle((a + b) / 2, -5.86, .77, .22, 'h', 0, 1)
box(XB + .02, -5.98, -6.45, -5.85, CT - .04, CT, stone, .006)
box(-5.72, -5.20, -6.37, -5.99, CT - .002, CT + .004, satin, .002)     # sink rim
box(-5.69, -5.23, -6.34, -6.02, CT + .0035, CT + .0055, L.metal('sink_in', '#55575a', .35), .001)
L.prop('kit-tap', P(-5.47, -6.38, CT), yaw=yaw_of(0, 1), height=None, group='probe') if False else \
    L.prop('kit-tap', P(-5.50, -6.33, CT), yaw=yaw_of(.45, .9), scale=1.22, group='probe')

# ---- back wall: counter, appliance garages with roller shutters, tall units
FX = -6.42                                 # front plane of the tall units
box(XB, FX, -6.45, -5.0, .10, CT - .04, carcass, .002)
box(XB, FX - .04, -6.45, -5.0, 0, .10, plinth, .002)
for a, b in ((-6.45, -5.97), (-5.97, -5.49), (-5.49, -5.01)):
    box(FX - .002, FX + .02, a + .002, b - .002, .11, .845, gloss2, .002)
    bar_handle(FX + .02, (a + b) / 2, .76, .2, 'h', 1, 0)
box(XB, FX + .03, -6.45, -5.0, CT - .04, CT, stone, .005)
box(XB, XB + .02, -6.45, -5.0, CT, 1.36, L.plain('splash', '#77746d', rough=.08), .001)
slat = L.pbr('slat_alu', 'acg_metal_009', tile=.5, color='#c9cbcb', contrast=.3, rough=.34, metal=1.0, normal=.2, size=512)
for a, b in ((-6.24, -5.66), (-5.62, -5.04)):
    y = 1.16
    while y < 2.05:
        box(XB + .24, XB + .262, a, b, y, y + .034, slat, .009)
        y += .037
    box(XB + .225, XB + .24, a, b, 1.15, 2.07, carcass, .001)
    box(XB + .24, XB + .29, a, b, 1.135, 1.165, satin, .004)
    for za in (a - .035, b + .005):
        box(XB, XB + .30, za, za + .03, CT, 2.08, gloss2, .004)
box(XB, XB + .36, -6.45, -5.0, 2.08, 2.34, gloss2, .004)
for Z in (-5.97, -5.49):
    box(XB + .36, XB + .361, Z - .002, Z + .002, 2.082, 2.338, carcass, 0, group='probe')
# open nook under the shutters is lit
L.led(P(XB + .12, -6.2, 1.13), P(XB + .12, -5.05, 1.13), aim=(0, 0, -1), power=4, col='3500K')
# oven column
box(XB, FX - .02, -5.0, -4.38, 0, 2.34, carcass, .002)
for y0, y1 in ((.10, .60), (1.74, 2.34)):
    box(FX - .02, FX, -4.998, -4.382, y0, y1, gloss, .003)
    bar_handle(FX, -4.69, y1 - .07, .34, 'h', 1, 0)
ovenglass = L.plain('oven_glass', '#0b0b0d', rough=.04, spec=.7)
for y0, y1 in ((.62, 1.22), (1.26, 1.72)):
    box(FX - .02, FX, -4.99, -4.39, y0, y1, satin, .003)
    box(FX - .001, FX + .006, -4.95, -4.43, y0 + .04, y1 - .12, ovenglass, .002)
    bar_handle(FX, -4.69, y1 - .095, .46, 'h', 1, 0)
    box(FX - .001, FX + .004, -4.83, -4.55, y1 - .06, y1 - .02, ovenglass, .001, group='probe')
    box(FX + .004, FX + .005, -4.73, -4.66, y1 - .048, y1 - .032, L.emit('lcd', '#58c8e0', 2.0, group='none', web=1.2), 0, group='probe')
    for Z in (-4.92, -4.87, -4.51, -4.46):
        L.rod(P(FX, Z, y1 - .04), P(FX + .02, Z, y1 - .04), .013, chrome, group='probe')
# fridge and pantry
for a, b, hz in ((-4.38, -3.80, -3.86), (-3.80, -3.22, -3.74)):
    box(FX - .02, FX, a + .002, b - .002, .10, 2.34, fridge, .006)
    bar_handle(FX, hz, 1.25, .9, 'z', 1, 0)
box(XB, FX - .02, -4.38, -2.5, 0, 2.34, carcass, .002)
for y0, y1 in ((.10, .86), (.865, 2.34)):
    box(FX - .02, FX, -3.215, -2.505, y0, y1, gloss2, .003)
    bar_handle(FX, -3.15, (y0 + y1) / 2, .4, 'z', 1, 0)
box(FX - .03, FX - .02, -5.0, -2.5, 0, .10, steel, .001)
# tall units on the return wall behind the TV wall
for i in range(3):
    a = -6.42 + i * .68
    box(a, a + .675, -3.08, -2.5, .10, 2.34, gloss2, .003)
    bar_handle(a + .60, -3.08, 1.25, .42, 'z', 0, -1)
box(-6.42, -4.38, -3.04, -2.5, 0, .10, steel, .001)
solid(XB, FX + .02, -6.45, -2.5)
solid(XB, -4.38, -3.1, -2.5)
solid(XB, -5.95, -6.45, -5.84)
# soffit over the back units with a cove
box(XB, FX + .10, -6.45, -2.5, 2.44, H - .001, ceil, .004, group='shell')
L.led(P(XB + .12, -6.4, 2.40), P(XB + .12, -2.6, 2.40), aim=(.4, 0, 1), power=7, col='3800K', strength=12)
box(FX + .03, FX + .05, -6.45, -5.0, 2.34, 2.37, white, .002, group='shell')

# ---- cooker hood (curved glass canopy + stainless chimney)
HX, HZ = -5.47, -4.76
box(HX - .19, HX + .19, HZ - .17, HZ + .17, H - .03, H - .001, satin, .004)
box(HX - .17, HX + .17, HZ - .15, HZ + .15, 1.70, H - .02, steel, .006)
box(HX - .24, HX + .24, HZ - .30, HZ + .30, 1.645, 1.712, steel, .012)
for Z in (HZ - .14, HZ + .14):
    box(HX - .12, HX + .12, Z - .09, Z + .09, 1.641, 1.646, L.emit('hoodlamp', '3800K', 7, web=2.5), .001, group='probe')
    L.area_light(P(HX, Z, 1.63), (0, 0, -1), .12, .12, 3.5, '3800K')


def arch(Z):
    return 1.585 + .10 * (1 - ((Z - HZ) / .57) ** 2)


n = 24
V, F = [], []
for i in range(n + 1):
    Z = HZ - .57 + 1.14 * i / n
    for X, dy in ((HX - .33, 0), (HX + .33, 0), (HX + .33, -.008), (HX - .33, -.008)):
        V.append(P(X, Z, arch(Z) + dy))
for i in range(n):
    for k in range(4):
        a, b = i * 4 + k, i * 4 + (k + 1) % 4
        F.append((a, b, b + 4, a + 4))
F += [(0, 1, 2, 3), tuple(n * 4 + k for k in (3, 2, 1, 0))]
L.mesh(V, F, hoodglass, 'probe', name='canopy', recalc=True)
for X in (HX - .332, HX + .332):
    L.tube([P(X, HZ - .57 + 1.14 * i / n, arch(HZ - .57 + 1.14 * i / n) - .004) for i in range(n + 1)], .016, chrome, 8, group='probe', smooth_path=False)
for Z in (HZ - .57, HZ + .57):
    L.rod(P(HX - .332, Z, arch(Z) - .004), P(HX + .332, Z, arch(Z) - .004), .008, chrome, group='probe')

# ---- hob, pot, placemats
hob = L.image('hob', hob_image(), rough=.04)
box(HX - .26, HX + .26, HZ - .33, HZ + .33, CT, CT + .006, black, .002)
L.quad(P(HX + .25, HZ - .32, CT + .0064), P(HX + .25, HZ + .32, CT + .0064), P(HX - .25, HZ + .32, CT + .0064), P(HX - .25, HZ - .32, CT + .0064), hob, 'furn')
uv = L._objs[-1].data.uv_layers.new(name='uvm')
for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
    uv.data[i].uv = c
pot = P(HX - .1, HZ - .16, CT + .0065)
L.lathe(pot, [(0, 0), (.085, 0), (.095, .008), (.095, .11), (.101, .115), (.101, .12), (.094, .123), (.05, .136), (0, .14)], chrome, seg=48, group='probe')
L.cylinder((pot[0], pot[1], pot[2] + .139), .016, .022, black_m, group='probe')
for s in (-1, 1):
    L.tube([(pot[0] - .035, pot[1] + s * .095, pot[2] + .095), (pot[0], pot[1] + s * .13, pot[2] + .095), (pot[0] + .035, pot[1] + s * .095, pot[2] + .095)], .008, black_m, 8, group='probe')
for X, Z, rz in ((-5.30, -4.34, 4), (-5.75, -4.36, -3)):
    L.box(P(X, Z, CT + .003), (.40, .27, .005), redmat, .002, rot=(0, 0, rz), group='furn')
    c = P(X - .03, Z, CT + .0056)
    L.lathe(c, [(0, 0), (.072, 0), (.085, .004), (.115, .015), (.117, .018), (.112, .019), (.084, .009), (.07, .006), (0, .006)],
            L.plain('porcelain', '#eeece7', rough=.06), seg=48, group='furn')
    for dx, wdt in ((.155, .016), (.178, .012)):     # fork and knife
        L.box(P(X - .03 + dx, Z + .045, CT + .008), (wdt * .55, .095, .003), silver, .001, group='probe')
        L.box(P(X - .03 + dx, Z - .04, CT + .008), (wdt, .085, .0025), silver, .001, group='probe')
# knife block
kx, kz = -5.27, -5.33
lightwood = L.pbr('knife_wood', 'acg_wood_049', tile=.5, color='#d3c5a8', contrast=.6, rough=.35, rotate=90, size=512)
L.box(P(kx, kz, CT + .115), (.09, .12, .215), lightwood, .008, rot=(16, 0, 0))
L.box(P(kx, kz - .03, CT + .012), (.095, .15, .024), lightwood, .004)
tilt = math.radians(16)
for i, (dx, dz, ln) in enumerate(((-.025, -.025, .11), (.0, -.028, .125), (.026, -.022, .10), (-.012, .022, .085), (.016, .025, .08))):
    base = Vector(P(kx, kz, CT + .115)) + Matrix.Rotation(tilt, 4, 'X') @ Vector((dx, dz, .105))
    axis = Matrix.Rotation(tilt, 4, 'X') @ Vector((0, 0, 1))
    L.rod(tuple(base), tuple(base + axis * .018), .007, satin, group='probe')
    L.rod(tuple(base + axis * .018), tuple(base + axis * ln), .0105, black, group='probe')
# wine bottles, glasses, tray
L.box(P(-4.95, -5.28, .932), (.24, .46, .008), black, .003, rot=(0, 0, 3))
L.prop('kit-bottle-red', P(-4.99, -5.45, .936), yaw=yaw_of(1, .5), group='probe')
L.prop('kit-bottle-green', P(-5.04, -5.62, .928), yaw=yaw_of(1, .7), group='probe')


def wine_glass(X, Z, y):
    c = P(X, Z, y)
    L.lathe(c, [(0, 0), (.034, 0), (.035, .002), (.008, .006), (.0038, .012), (.0038, .085), (.01, .092), (.03, .106), (.039, .135), (.037, .165), (.031, .185),
                (.0298, .185), (.0355, .164), (.0373, .136), (.029, .109), (.006, .096), (0, .095)], clear, seg=32, group='probe')
    L.lathe(c, [(0, .0965), (.012, .099), (.0285, .11), (.0362, .134), (.036, .14), (0, .14)], wine, seg=32, group='probe')


wine_glass(-4.84, -5.30, .936)
wine_glass(-4.80, -5.46, .928)
# herb pot (basil) and steel canisters
herb = P(-5.30, -5.72, CT)
L.lathe(herb, [(0, 0), (.05, 0), (.062, .10), (.066, .102), (.066, .115), (.06, .115), (.056, .10), (0, .095)], white, seg=32, group='furn')
greens = [L.plain('basil_a', '#3f7a2c', rough=.45), L.plain('basil_b', '#5b9438', rough=.45), L.plain('basil_c', '#2f5f24', rough=.5)]
leafV = [[], [], []]
leafF = [[], [], []]
for i in range(170):
    a, rr, hh = rng.uniform(0, 6.283), abs(rng.gauss(0, .038)), rng.uniform(.105, .235)
    c = Vector((herb[0] + rr * math.cos(a), herb[1] + rr * math.sin(a), herb[2] + hh - rr * .5))
    d = Vector((math.cos(a) + rng.uniform(-.5, .5), math.sin(a) + rng.uniform(-.5, .5), rng.uniform(-.2, .5))).normalized()
    s = d.cross(Vector((0, 0, 1))).normalized()
    ln, wd = rng.uniform(.028, .048), rng.uniform(.010, .017)
    k = rng.randrange(3)
    b = len(leafV[k])
    up = s.cross(d).normalized()
    leafV[k] += [c, c + d * ln * .45 + s * wd - up * .003, c + d * ln, c + d * ln * .45 - s * wd - up * .003, c + d * ln * .5 + up * .005]
    leafF[k] += [(b, b + 1, b + 4), (b + 1, b + 2, b + 4), (b + 2, b + 3, b + 4), (b + 3, b, b + 4)]
for k in range(3):
    L.mesh(leafV[k], leafF[k], greens[k], 'vertex', name='basil')
for X, Z, hh in ((-5.78, -5.62, .17), (-5.70, -5.76, .135)):
    L.lathe(P(X, Z, CT), [(0, 0), (.052, 0), (.056, .006), (.056, hh), (.058, hh + .004), (.058, hh + .026), (.048, hh + .032), (.012, hh + .034), (.014, hh + .05), (0, hh + .052)], satin, seg=40, group='probe')
L.prop('kit-shakers', P(-5.82, -5.3, CT), yaw=yaw_of(1, .6), group='probe')
# back counter appliances and jars
L.prop('kit-coffee', P(-6.72, -5.22, CT), yaw=yaw_of(1, 0), group='probe')
L.prop('kit-kettle', P(-6.68, -6.12, CT), yaw=yaw_of(1, .8), group='probe')
jar_glass = L.glass('jar_glass', '#dfeae6', opacity=.12, rough=.02)
spices = ['#6b3a1e', '#9a6a24', '#3d4a22', '#7e1f14', '#c9b284', '#2e2018']
for i in range(9):
    X, Z, hh = -6.62 - (i % 2) * .06, -5.92 + i * .058, .075 + .02 * ((i * 5) % 3)
    L.cylinder(P(X, Z, CT), .022, hh * .72, L.plain('spice' + spices[i % 6][1:], spices[i % 6], rough=.8), group='vertex', seg=16)
    L.cylinder(P(X, Z, CT), .025, hh, jar_glass, group='probe', seg=20)
    L.cylinder(P(X, Z, CT + hh), .026, .016, satin, group='probe', seg=20)

# ---- small kitchen TV on the side wall
tvn = (.34, .94)
kc = (-5.20, -6.33, 1.86)
L.oriented_box(P(kc[0] - tvn[0] * .03, kc[1] - tvn[1] * .03, kc[2]), NV(*tvn), (.50, .35, .035), silver, bevel=.008)
L.rod(P(kc[0] - tvn[0] * .04, kc[1] - tvn[1] * .04, kc[2]), P(kc[0], -6.45, kc[2]), .022, satin, group='probe')
L.oriented_box(P(kc[0] - tvn[0] * .0115, kc[1] - tvn[1] * .0115, kc[2] + .008), NV(*tvn), (.455, .29, .004), black, bevel=.001, group='probe')
L.tv(P(kc[0] - tvn[0] * .0085, kc[1] - tvn[1] * .0085, kc[2] + .008), NV(*tvn), .45, .284, power=2.0, body=False)

# ---- bar stools
def stool(X, Z, yaw):
    with Local(X, Z, yaw):
        L.lathe((0, 0, .642), [(0, 0), (.165, 0), (.178, .006), (.18, .014), (0, .014)], leg_dark, seg=48, group='furn')
        L.lathe((0, 0, .655), [(0, 0), (.176, 0), (.187, .012), (.189, .034), (.182, .052), (.165, .061), (.11, .068), (0, .071)], pad, seg=56, group='vertex')
        L.torus((0, 0, .668), .186, .0028, pad, seg=64, rseg=6, group='vertex')
        for a in range(4):
            an = math.pi / 4 + a * math.pi / 2
            L.rod((.228 * math.cos(an), .228 * math.sin(an), 0), (.118 * math.cos(an), .118 * math.sin(an), .645), .0145, leg_dark, group='furn')
        r = .228 - (.228 - .118) * .28 / .645
        c = [(r * math.cos(math.pi / 4 + a * math.pi / 2), r * math.sin(math.pi / 4 + a * math.pi / 2), .28) for a in range(4)]
        for i in range(4):
            L.rod(c[i], c[(i + 1) % 4], .008, chrome, group='probe')
    solid(X - .2, X + .2, Z - .2, Z + .2)


stool(-4.37, -4.47, 12)
stool(-4.40, -5.27, -7)


# ================================================================ dining table + tall-back chairs
def interp(z, keys):
    zs = [k[0] for k in keys]
    return float(np.interp(z, zs, [k[1] for k in keys]))


def chair(X, Z, dx, dz):
    """tall-back chair facing photo direction (dx,dz); seat centre at (X,Z)"""
    ky = [(0, .305), (.12, .262), (.3, .222), (.47, .208), (.68, .212), (.9, .233), (1.18, .300)]
    kw = [(0, .27), (.2, .34), (.45, .405), (.75, .385), (1.0, .355), (1.18, .34)]
    with Local(X, Z, yaw_of(dx, dz)):
        zs = np.linspace(0, 1.18, 40)
        for part, z0, z1, off, th, wsub, mat in (('back', 0, 1.18, 0, .030, 0, black), ('front', .50, 1.155, -.024, .022, .028, cream)):
            V, F = [], []
            seq = np.linspace(z0, z1, 36)
            for i, z in enumerate(seq):
                y = float(np.interp(z, zs, [interp(v, ky) for v in zs])) + off
                w = interp(z, kw) - wsub
                t = th
                e = min(z - z0, z1 - z, .012) / .012 if part == 'front' else 1
                w, t = w - .012 * (1 - e), t * (.45 + .55 * e)
                r = min(.009, t * .45)
                sec = [(-w / 2 + r, -t / 2), (w / 2 - r, -t / 2), (w / 2, -t / 2 + r), (w / 2, t / 2 - r), (w / 2 - r, t / 2), (-w / 2 + r, t / 2), (-w / 2, t / 2 - r), (-w / 2, -t / 2 + r)]
                V += [(a, y + b, z) for a, b in sec]
            for i in range(len(seq) - 1):
                for k in range(8):
                    a, b = i * 8 + k, i * 8 + (k + 1) % 8
                    F.append((a, b, b + 8, a + 8))
            F += [tuple(range(7, -1, -1)), tuple((len(seq) - 1) * 8 + k for k in range(8))]
            L.mesh(V, F, mat, 'furn', name='chair' + part, recalc=True, angle=40)
        L.soft_box((0, -.01, .452), (.425, .43, .066), cream, radius=.026, puff=.011, res=.03, wrinkle=.0008, puff_faces='top')
        L.box((0, -.005, .405), (.41, .41, .032), black_m, .004)
        for s in (-1, 1):
            L.mesh([(s * .20 + a, -.195 + b, z) for z, q, yy in ((0, .013, -.006), (.41, .021, 0)) for a, b in ((-q, -q + yy), (q, -q + yy), (q, q + yy), (-q, q + yy))],
                   [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], black, 'furn', name='leg', recalc=True)


DT = (-3.05, -5.55)
for cx, cz, fx, fz in ((-3.31, -5.05, None, None), (-3.60, -5.95, None, None), (-2.53, -5.52, -.72, -.70), (-2.66, -6.20, None, None)):
    chair(cx, cz, DT[0] - cx if fx is None else fx, DT[1] - cz if fz is None else fz)
solid(-3.75, -2.35, -6.45, -4.85)
# glass table on chrome legs
L.lathe(P(*DT, .708), [(0, 0), (.447, 0), (.452, .006), (.447, .012), (0, .012)], tableglass, seg=72, group='probe')
L.torus(P(*DT, .714), .4495, .0052, glassedge, seg=96, rseg=8, group='probe')
for a in range(4):
    an = math.radians(45 + a * 90 + 14)
    X, Z = DT[0] + .235 * math.cos(an), DT[1] + .235 * math.sin(an)
    L.cylinder(P(X, Z, 0), .027, .70, chrome, group='probe', bevel=.004)
    L.cylinder(P(X, Z, .699), .045, .009, chrome, group='probe')
    L.cylinder(P(X, Z, 0), .036, .012, chrome, group='probe')
L.torus(P(*DT, .22), .235, .011, chrome, seg=80, rseg=10, group='probe')
# gold tray with long objects
with Local(DT[0] + .03, DT[1] + .02, 28, .72):
    L.box((0, 0, .006), (.37, .17, .008), gold, .002)
    for s in (-1, 1):
        L.box((0, s * .085, .017), (.385, .012, .022), gold, .004)
        L.box((s * .188, 0, .017), (.012, .17, .022), gold, .004)
    for i, (y, ln, a) in enumerate(((-.035, .29, 2), (.005, .25, -5), (.042, .27, 4))):
        L.tube([(-ln / 2, y, .019), (0, y + .006 * (i - 1), .026), (ln / 2, y + .002 * a, .019)], .011, gold if i != 1 else L.metal('bronze_d', '#7d5c2e', .3), 10, group='probe')

# ================================================================ glass drum coffee table + objects
CX, CZ = -1.57, -3.40
L.lathe(P(CX, CZ, .024), [(0, 0), (.385, 0), (.392, .008), (.386, .017), (0, .017)], L.plain('mirror_base', '#e6e9e8', rough=.06, metal=.7, coat=.3), seg=72, group='probe')
L.lathe(P(CX, CZ, .478), [(0, 0), (.507, 0), (.513, .006), (.507, .013), (0, .013)], tableglass, seg=80, group='probe')
L.torus(P(CX, CZ, .4845), .5105, .0058, glassedge, seg=120, rseg=8, group='probe')


def rib_r(t):
    return .365 + .185 * math.sin(math.pi * (.08 + .84 * t)) ** 1.0 - .02 * t


for k in range(10):
    a0 = math.radians(k * 36 + 9)
    V, F = [], []
    nh, na = 16, 6
    for j in range(nh + 1):
        t = j / nh
        r, z = rib_r(t), .038 + .44 * t
        half = math.radians(14.5)
        for i in range(na + 1):
            a = a0 - half + 2 * half * i / na
            V.append(P(CX + r * math.cos(a), CZ + r * math.sin(a), z))
    for j in range(nh):
        for i in range(na):
            q = j * (na + 1) + i
            F.append((q, q + 1, q + na + 2, q + na + 1))
    L.mesh(V, F, tableglass, 'probe', smooth=True, name='rib')
    for i in (0, na):
        L.tube([V[j * (na + 1) + i] for j in range(nh + 1)], .0028, glassedge, 4, group='probe', smooth_path=False)
    for r_, z_ in ((rib_r(0), .046), (rib_r(1), .47)):
        L.cylinder(P(CX + r_ * math.cos(a0), CZ + r_ * math.sin(a0), z_ - .008), .012, .016, chrome, group='probe')
solid(CX - .52, CX + .52, CZ - .52, CZ + .52)
TOP = .491
# two magazines
for i, (title, sub, bg, rz, th) in enumerate((('SHAHAR', 'me\'morchilik jurnali', (34, 66, 110), 24, .024), ('MANZARA', 'sayohat va dizayn', (46, 92, 138), 33, .018))):
    y = TOP + (0 if i == 0 else .024)
    with Local(CX - .33, CZ - .07, rz, y):
        L.box((0, 0, th / 2), (.30, .22, th - .004), L.plain('pages', '#e8e4da', rough=.8), .002)
        L.box((0, 0, th - .0012), (.304, .224, .003), L.plain(f'cover{i}', '#%02x%02x%02x' % bg, rough=.3), .0005)
        L.box((0, 0, .0012), (.304, .224, .0026), L.plain(f'cover{i}', '#000000'), .0005)
        L.box((-.151, 0, th / 2), (.005, .224, th), L.plain(f'cover{i}', '#000000'), .0015)
        m = L.image(f'mag{i}', cover_image(title, sub, bg, i), rough=.22)
        L.quad((-.148, -.108, th + .0006), (.148, -.108, th + .0006), (.148, .108, th + .0006), (-.148, .108, th + .0006), m, 'furn')
        uv = L._objs[-1].data.uv_layers.new(name='uvm')
        for li, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
            uv.data[li].uv = c
# hexagonal silver tray with metal ornaments
hx, hz = CX + .07, CZ - .03
hexa = lambda r: [(r * math.cos(math.pi / 3 * i + .25), r * math.sin(math.pi / 3 * i + .25)) for i in range(6)]
c = P(hx, hz)
L.prism([(c[0] + a, c[1] + b) for a, b in hexa(.155)], TOP, TOP + .008, silver, bevel=.002)
rim = hexa(.152)
for i in range(6):
    a, b = rim[i], rim[(i + 1) % 6]
    L.rod((c[0] + a[0], c[1] + a[1], TOP + .016), (c[0] + b[0], c[1] + b[1], TOP + .016), .0095, silver, group='probe')


def knot(center, R, r, p, q, mat, n=120, rot=(0, 0, 0)):
    M = L._rot(rot)
    pts = []
    for i in range(n + 1):
        t = 2 * math.pi * i / n
        rr = R * (1 + .42 * math.cos(q * t))
        v = M @ Vector((rr * math.cos(p * t), rr * math.sin(p * t), R * .42 * math.sin(q * t)))
        pts.append(tuple(Vector(center) + v))
    L.tube(pts, r, mat, 8, group='probe', smooth_path=False)


knot((c[0] - .025, c[1] - .01, TOP + .048), .045, .0085, 2, 3, chrome)
knot((c[0] + .055, c[1] + .03, TOP + .034), .028, .006, 3, 4, silver, rot=(35, 20, 0))
L.sphere((c[0] + .03, c[1] - .06, TOP + .032), .024, chrome, group='probe', seg=28)
L.sphere((c[0] - .075, c[1] + .05, TOP + .027), .019, L.metal('pewter', '#8f9296', .28), group='probe', seg=24)


def tumbler(X, Z):
    c = P(X, Z, TOP)
    L.lathe(c, [(0, 0), (.035, 0), (.038, .004), (.041, .092), (.0398, .094), (.0385, .092), (.0352, .022), (.031, .018), (0, .018)], clear, seg=40, group='probe')
    L.lathe(c, [(0, .0185), (.0335, .022), (.0362, .046), (0, .046)], whisky, seg=40, group='probe')
    L.torus((c[0], c[1], c[2] + .093), .0399, .0013, glassedge, seg=48, rseg=6, group='probe')


tumbler(CX + .03, CZ + .35)
tumbler(CX + .36, CZ + .03)

# ================================================================ shaggy round rug
RX, RZ, RR = -1.55, -3.45, 1.15
rc = P(RX, RZ)
rugbase = L.pbr('rug_base', 'acg_carpet_012', tile=.6, color='#d2cfc9', sat=0.0, contrast=.35, rough=.97, normal=1.6, size=512)
L.prism(L.ellipse(rc[0], rc[1], RR - .012, n=96), 0, .014, rugbase, bevel=.008)
cols = [L.plain('tuft_a', '#d3d0ca', rough=.95), L.plain('tuft_b', '#cbc8c1', rough=.95), L.plain('tuft_c', '#d9d6d0', rough=.95)]
TV_, TF_ = [[], [], []], [[], [], []]
ntuft = 10500
for i in range(ntuft):
    rr = RR * math.sqrt((i + .5) / ntuft) + nrng.uniform(-.012, .012)
    a = i * 2.39996 + nrng.uniform(-.15, .15)
    x, y = rc[0] + rr * math.cos(a), rc[1] + rr * math.sin(a)
    hh = nrng.uniform(.017, .025)
    la = nrng.uniform(0, 6.283)
    lean = nrng.uniform(.014, .030)
    wa = la + nrng.uniform(1.0, 2.1)
    w = nrng.uniform(.0062, .0088)
    k = 0 if nrng.rand() < .55 else (1 if nrng.rand() < .55 else 2)
    b = len(TV_[k])
    pa = Vector((x - w * math.cos(wa), y - w * math.sin(wa), .0145))
    pb = Vector((x + w * math.cos(wa), y + w * math.sin(wa), .0145))
    pc = Vector((x + lean * math.cos(la), y + lean * math.sin(la), hh))
    TV_[k] += [pa, pb, pc]
    # front face always upward: a flipped (down-facing) blade with an up normal would shade black
    TF_[k].append((b, b + 1, b + 2) if (pb - pa).cross(pc - pa).z > 0 else (b, b + 2, b + 1))
for k in range(3):
    ob = L.mesh(TV_[k], TF_[k], cols[k], 'vertex', smooth=True, name='tufts')
    ob.data.normals_split_custom_set_from_vertices([(0, 0, 1)] * len(ob.data.vertices))


# ================================================================ chandeliers
class Leaves:
    def __init__(self):
        self.V, self.F = [], []

    def add(self, root, down, side, length, width, twist, bend, seg=2):
        """faceted glass leaf from `root` along `down`; `side` = width direction"""
        down = Vector(down).normalized()
        side = Vector(side)
        side = (side - down * side.dot(down)).normalized()
        nrm = down.cross(side).normalized()
        base = len(self.V)
        root = Vector(root)
        for i, (t, k) in enumerate(((0, .45), (.55, 1.0), (1.0, .06))):
            w = width / 2 * k
            ang = twist * t
            s = side * math.cos(ang) + nrm * math.sin(ang)
            m = nrm * math.cos(ang) - side * math.sin(ang)
            c = root + down * length * t + nrm * bend * math.sin(math.pi * t)
            self.V += [c - s * w, c + m * w * .5, c + s * w * .85]
        for i in range(seg):
            for k in range(3):
                a, b = base + i * 3 + k, base + i * 3 + (k + 1) % 3
                self.F.append((a, b, b + 3, a + 3))
        self.F.append((base + 2, base + 1, base))
        self.F.append((base + 6, base + 7, base + 8))

    def make(self, mat, name):
        if self.F:
            L.mesh(self.V, self.F, mat, 'probe', name=name, recalc=False)


# A: cascading flush chandelier
AX, AZ = -1.66, -3.53
ac = P(AX, AZ)
L.lathe((ac[0], ac[1], H - .05), [(0, 0), (.315, 0), (.33, .006), (.335, .03), (.32, .05), (0, .05)], black_m, seg=72, group='probe')
L.torus((ac[0], ac[1], H - .046), .327, .009, chrome, seg=96, rseg=10, group='probe')
L.cylinder((ac[0], ac[1], H - .058), .29, .008, L.metal('ch_plate', '#d8dadd', .12), group='probe', seg=64)
clearL, litL, dimL = Leaves(), Leaves(), Leaves()
tiers = [(.295, 64, H - .075, 3), (.245, 54, H - .10, 4), (.19, 40, H - .14, 4), (.13, 28, H - .20, 4), (.07, 14, H - .26, 4), (.01, 4, H - .30, 3)]
for R, num, ztop, stack in tiers:
    for i in range(num):
        a = 2 * math.pi * i / num + nrng.uniform(-.06, .06) + R * 9
        rr = R + nrng.uniform(-.015, .015)
        x, y = ac[0] + rr * math.cos(a), ac[1] + rr * math.sin(a)
        if i % 3 == 0:
            L.rod((x, y, ztop + .005), (x, y, H - .055), .0009, chrome, group='probe', seg=4)
        z = ztop + nrng.uniform(-.02, .02)
        for s in range(stack):
            ln = nrng.uniform(.062, .10)
            out = Vector((math.cos(a), math.sin(a), 0))
            tan_ = Vector((-math.sin(a), math.cos(a), 0))
            d = Vector((0, 0, -1)) + out * nrng.uniform(-.12, .28) + tan_ * nrng.uniform(-.2, .2)
            sd = tan_ * math.cos(nrng.uniform(-1.1, 1.1)) + out * nrng.uniform(-.8, .8)
            u_ = nrng.rand()
            tgt = litL if u_ < .24 else (dimL if u_ > .80 else clearL)
            tgt.add((x + out.x * nrng.uniform(-.015, .02), y + out.y * nrng.uniform(-.015, .02), z), d, sd, ln, nrng.uniform(.018, .032),
                    nrng.uniform(-1.6, 1.6), nrng.uniform(-.014, .014))
            z -= ln * .6
clearL.make(crystal, 'crystalA')
litL.make(crystal_lit, 'crystalA_lit')
dimL.make(crystal_dim, 'crystalA_dim')
for i in range(3):
    a = i * 2.094
    L.sphere((ac[0] + .1 * math.cos(a), ac[1] + .1 * math.sin(a), H - .17), .028, bulb, group='probe', seg=16)
    L.point_light((ac[0] + .11 * math.cos(a), ac[1] + .11 * math.sin(a), H - .2), 11, '4200K', radius=.05)

# B: glass-petal sphere on wires
BX_, BZ_, BY_, BR = -3.30, -6.18, 1.83, .255
bc = Vector(P(BX_, BZ_, BY_))
L.lathe((bc.x, bc.y, H - .03), [(0, 0), (.215, 0), (.227, .006), (.227, .03), (0, .03)], chrome, seg=64, group='probe')
L.torus((bc.x, bc.y, H - .006), .226, .006, black_m, seg=80, rseg=8, group='probe')
for i in range(11):
    a = i * 2.39996
    r0 = .19 if i % 2 else .11
    L.rod((bc.x + r0 * math.cos(a), bc.y + r0 * math.sin(a), H - .03), (bc.x + r0 * .55 * math.cos(a), bc.y + r0 * .55 * math.sin(a), BY_ + BR * .75), .0011, satin, group='probe', seg=4)
L.cylinder((bc.x, bc.y, BY_ + .08), .006, H - BY_ - .11, chrome, group='probe')
clearB, litB, dimB = Leaves(), Leaves(), Leaves()
ga = math.pi * (3 - 5 ** .5)
NB = 260
for i in range(NB):
    zz = 1 - 2 * (i + .5) / NB
    rr = math.sqrt(1 - zz * zz)
    nv = Vector((rr * math.cos(i * ga), rr * math.sin(i * ga), zz))
    dn_ = Vector((0, 0, -1)) - nv * (-nv.z)
    if dn_.length < .1:
        dn_ = Vector((1, 0, 0))
    dn_.normalize()
    dn_ = (dn_ + nv * .22 + nv.cross(dn_) * nrng.uniform(-.35, .35)).normalized()
    ln = nrng.uniform(.07, .095)
    root = bc + nv * (BR * nrng.uniform(.88, .98)) - dn_ * ln * .5
    u_ = nrng.rand()
    tgt = litB if u_ < .14 else (dimB if u_ > .72 else clearB)
    tgt.add(root, dn_, nv.cross(dn_), ln, nrng.uniform(.038, .052), nrng.uniform(-.7, .7), nrng.uniform(-.008, .016))
clearB.make(crystal, 'crystalB')
litB.make(crystal_lit, 'crystalB_lit')
dimB.make(crystal_dim, 'crystalB_dim')
L.sphere(tuple(bc), .048, bulb, group='probe', seg=20)
L.point_light(tuple(bc), 16, '4200K', radius=.06)

# ================================================================ sofa, console, decor behind the camera
sofa = L.prop('kit-sofa', P(-.13, -3.50, 0), yaw=yaw_of(-1, 0), group='vertex', material=sofa_fab, max_edge=.13)
lo, hi = L.bounds(sofa)
L.solid(float(lo[0]), float(lo[1]), float(hi[0]), float(hi[1]))
L.pillow((.46, .46), P(.02, -4.28, .60), pil_fab, rot=(72, 0, yaw_of(-1, .35)), pressure=4.5)
L.pillow((.44, .44), P(.05, -2.75, .59), pil_fab2, rot=(72, 0, yaw_of(-1, -.3)), pressure=4.5)
# console behind the sofa side, table lamp, vase
box(.50, XR - .01, -2.0, -.7, .70, .74, shelfwood, .005)
for Z in (-1.97, -.73):
    box(.52, XR - .03, Z - .02, Z + .02, 0, .70, leg_dark, .004)
box(.52, XR - .03, -1.97, -.73, .22, .245, shelfwood, .004)
solid(.45, XR, -2.05, -.65)
lc = P(.70, -1.05, .74)
L.lathe(lc, [(0, 0), (.085, 0), (.09, .01), (.05, .03), (.085, .11), (.075, .19), (.015, .24), (.012, .30), (0, .30)], L.plain('lamp_base', '#c9c2b4', rough=.15), seg=48, group='furn')
L.lathe((lc[0], lc[1], lc[2] + .25), [(.17, 0), (.115, .22), (.112, .22), (.167, 0), (.17, 0)], L.emit('shade', '3200K', 1.4, base='#efe8da', web=.8), seg=48, group='probe', smooth=True)
L.point_light((lc[0], lc[1], lc[2] + .34), 7, '3000K', radius=.04)
vc = P(.70, -1.7, .74)
L.lathe(vc, [(0, 0), (.055, 0), (.095, .07), (.10, .13), (.06, .22), (.035, .27), (.045, .30), (.038, .30), (.028, .27), (0, .25)], L.plain('vase', '#d9d4c8', rough=.08), seg=48, group='vertex')
L.books(P(.62, -1.45, .245), (0, 1), .42, depth=.17, h=(.18, .25), seed=11, lean=False)
# art above console and on the back wall
art1 = L.image('art1', abstract(40, 900, 640), rough=.55)
L.art(P(XR - .001, -1.35, 1.55), NV(-1, 0), 1.0, .72, art1, frame=L.plain('frame_gold', '#8d7346', rough=.3, metal=1.0), frame_w=.03)
art2 = L.image('art2', abstract(91, 768, 1024), rough=.55)
L.art(P(-1.05, ZB - .001, 1.45), NV(0, -1), .9, 1.2, art2, frame=black_m, frame_w=.028)
# sideboard on the back wall
box(-1.85, -.25, ZB - .44, ZB - .01, .14, .62, gloss2, .006, solid=True)
box(-1.87, -.23, ZB - .46, ZB - .005, .62, .655, stone, .004)
for i in range(1, 3):
    box(-1.85 + i * .533 - .002, -1.85 + i * .533 + .002, ZB - .443, ZB - .44, .15, .61, carcass, 0, group='probe')
for i in range(3):
    bar_handle(-1.85 + (i + .5) * .533, ZB - .44, .54, .18, 'h', 0, -1)
for X in (-1.78, -.32):
    for Z in (ZB - .4, ZB - .06):
        L.rod(P(X, Z, 0), P(X, Z, .14), .016, chrome, group='probe')
for X, r, hh in ((-1.55, .07, .34), (-1.34, .055, .22)):
    L.lathe(P(X, ZB - .24, .655), [(0, 0), (r * .6, 0), (r, hh * .25), (r * .85, hh * .7), (r * .35, hh * .9), (r * .45, hh), (r * .36, hh), (r * .25, hh * .9), (0, hh * .85)],
            L.plain('vase2', '#3c3a37', rough=.1), seg=40, group='vertex')
L.prop('kit-plant', P(.48, .76, 0), yaw=yaw_of(-.5, -.8), group='vertex')
solid(.22, XR, .56, ZB)

# doors to the other rooms (behind the camera)
door_white = L.plain('door_ivory', '#e2dac8', rough=.3)
X = -3.1
L.door_leaf(P(X, ZB)[:2], NV(0, -1)[:2], width=.92, height=2.14, mat=door_white, handle=chrome, style='panel', hinge='right')
L.door('living', P(X, ZB)[:2], NV(0, -1)[:2], width=.92, height=2.14)
L.door_leaf(P(XR, .0)[:2], NV(-1, 0)[:2], width=.86, height=2.14, mat=door_white, handle=chrome, style='panel')
L.door('bath', P(XR, .0)[:2], NV(-1, 0)[:2], width=.86, height=2.14)

# diagonal wall: walk blockers
for i in range(10):
    xa = -2.0 + i * .29
    za = dA[1] + (xa + .29 - dA[0]) * dt[1] / dt[0]
    solid(xa, xa + .29, ZW, za - .06)
solid(-4.8, -4.5, -6.5, -6.15)

# ================================================================ lights
slot_y = H + .045
for Z in (-5.65, -5.12, -4.58, -4.05, -3.45):
    c = P(-4.63, Z)
    L.downlight(c[0], c[1], slot_y, power=34, angle=110, col='4200K')
for X, Z in ((-2.9, .55), (-.9, .55)):
    c = P(X, Z)
    L.downlight(c[0], c[1], H, power=26, angle=120, col='4200K')
for X, Z in ((-6.0, -3.75), (-5.95, -5.35), (-5.2, -3.4)):
    c = P(X, Z)
    L.downlight(c[0], c[1], H, power=40, angle=125, col='4200K')
# soft studio fill (invisible): bright, neutral daylight feeling
L.fill(P(-2.2, -3.6, H - .02), (0, 0, -1), 2.6, 2.6, 34, col='4600K')
L.fill(P(-1.2, -.6, H - .02), (0, 0, -1), 2.0, 2.2, 30, col='4400K')
L.fill(P(-5.4, -4.3, H - .06), (0, 0, -1), 1.0, 2.6, 24, col='4600K')
L.fill(P(-5.0, -5.6, 2.1), (-1, 0, -.35), .9, .6, 16, col='4600K')                # shutters and back units
L.fill(P(-2.8, -4.4, 1.9), (0, 0, 1), 2.4, 2.4, 9, col='4800K')                 # ceiling bounce
L.fill(P(-.4, -.4, 1.9), (-.75, -1, -.15), 1.4, 1.0, 13, col='4600K')           # from the photographer
# daylight-like glow of the window bay
L.area_light(P((WX0 + WX1) / 2, -6.30, H - .1), (0, -.55, -1), 2.5, .14, 22, '5600K', glossy=False)   # washes the tulle
L.area_light(P((WX0 + WX1) / 2, -6.80, 1.45), (0, 1, 0), 2.2, 2.0, 22, '6000K', glossy=False)
L.area_light(P((WX0 + WX1) / 2, -6.45, H - .08), (0, .15, -1), 2.2, .12, 12, '5600K', glossy=False)
L.area_light(P((KWIN[0] + KWIN[1]) / 2, -6.55, 1.75), (0, 1, 0), .5, 1.1, 8, '6000K', glossy=False)
L.hotspot('lamp', P(AX, AZ, H - .28), (.7, .7, .55))
L.hotspot('lamp', P(BX_, BZ_, BY_), (.55, .55, .6))

# ================================================================ views and walking
a, b = P(XB + .05, ZB - .05), P(XR - .05, ZW + .3)
L.walk(a[0], a[1], b[0], b[1])
FWD = (-math.sin(math.radians(39)), -math.cos(math.radians(39)))
L.spot('Umumiy', P(0, 0, 1.42), P(FWD[0] * 6, FWD[1] * 6, 1.42 - .20))
L.spot('Oshxona', P(-3.15, -3.35, 1.55), P(-5.75, -5.25, 1.05))
L.spot('Ovqatlanish', P(-1.75, -4.55, 1.45), P(-3.45, -5.95, .95))
L.spot('TV devori', P(-1.55, -1.30, 1.40), P(-4.3, -2.25, 1.0))
L.spot('Oshxona ichi', P(-5.0, -3.3, 1.60), P(-6.15, -6.1, 1.05))
L.spot('Qandil', P(-.35, -1.75, 1.35), P(-2.35, -4.6, 1.95))
L.camera('Ref', P(0, 0, 1.42), P(FWD[0] * 10, FWD[1] * 10, 1.42 - .32), lens=30.5)
L.camera('Back', P(-3.6, -3.4, 1.55), P(.2, -.2, .9))
L.camera('Back2', P(.1, -3.9 + 3.0, 1.55), P(-2.6, 1.2, .9))
# BITTA probe: bir nechta probe bo'lsa lib atlaslarni 'shell_p0' deb nomlaydi, web esa ularni topa olmaydi (lightmap yo'qoladi)
L.probe(P(-3.3, -3.9, 1.45), (-W / 2, 0, 0), (W / 2, D, H))
# web'da sof metall lightmap ololmaydi (diffuz bake = qora -> shader env aksini ham o'chiradi): ular env probe bilan yoritiladi
def _is_metal(m):
    n = m.node_tree.nodes.get('Principled BSDF') if m and m.use_nodes else None
    if n is None:
        n = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None) if m and m.use_nodes else None
    if m in (steel, slat):          # textured metals: Metallic is linked to a map
        return True
    return bool(n) and not n.inputs['Metallic'].is_linked and n.inputs['Metallic'].default_value >= .6


for o in L._objs:
    mats = [m for m in o.data.materials if m]
    if o['bk'] in ('shell', 'furn', 'vertex') and mats and all(_is_metal(m) for m in mats):
        o['bk'] = 'probe'
    elif o['bk'] in ('shell', 'furn'):
        lo, hi = L.bounds(o)
        if max(hi - lo) < .34:      # mayda buyumlar (likopcha, ramka, quti): atlasda 1-2 teksel, env probe toza ko'rinadi
            o['bk'] = 'probe'
L.bevel_light_aware = True          # ingichka yuzalar qora (ko'rinmaydigan) tomondan yorug'lik olmasin
if not L.args.preview:
    L.exposure = 1.3       # web: lampalarning to'g'ridan-to'g'ri aksi yo'q, preview'dan sal qorong'iroq chiqadi
if os.environ.get('TRIS'):
    from collections import Counter
    C = Counter()
    for o in L._objs:
        key = (o['bk'], o.name.rsplit('_', 1)[0])
        me = o.data
        nv = len({(l.vertex_index, tuple(round(x, 2) for x in me.corner_normals[l.index].vector)) for l in me.loops})   # ~glTF vertices
        C[key] += nv
    for k, v in C.most_common(45):
        print('[room] VERTS', k, v)
    sys.exit()
L.finish()
