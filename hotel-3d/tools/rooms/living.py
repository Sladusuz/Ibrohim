"""Mehmonxona: kulrang L-divan, gulli yostiqlar, to'q devor va bralar, ko'p sathli shift, qandil, TV devori, surma eshik.
    python tools/rooms/living.py <bakeDir> [spp] [--preview] [--cam Ref --res 1024x680]

Positions were measured on the reference picture in "picture coordinates" (X right, Y up, Z toward the viewer,
camera at X=0,Z=0). P() turns them into Blender coordinates: x = 1.44 - X, y = Z + 5.6, z = Y.
So the sofa wall is at +x, the TV wall at -x and the window wall at y = 0."""
import math, os, random
import numpy as np
import bpy
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter
from lib import Room

W, D, H = 4.22, 6.6, 2.72
L = Room('living', W, D, H, exposure=1.12, night=(7.0, .8), curtain=0.0, fov=66, wb='5150K', seed=7)
HW = W / 2
LOW = 2.6          # osma shift pasti


def X(Xp):
    return 1.44 - Xp


def Yb(Zp):
    return Zp + 5.6


def P(Xp, Yp, Zp):
    return (1.44 - Xp, Zp + 5.6, Yp)


# ================================================================ own textures
rng = np.random.RandomState(12)


def _noise(n, cell, r=rng):
    """Tileable value noise 0..1."""
    k = max(2, n // cell)
    a = r.rand(k, k).astype('f')
    a = np.pad(a, ((0, 1), (0, 1)), mode='wrap')
    im = Image.fromarray(a, mode='F').resize((n + n // k, n + n // k), Image.BILINEAR)
    return np.asarray(im)[:n, :n]


def _normal(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * strength
    n = np.dstack([-dx, -dy, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return ((n * .5 + .5) * 255).astype('u1')


def _half(a):
    return np.asarray(Image.fromarray(a).resize((a.shape[1] // 2, a.shape[0] // 2), Image.LANCZOS))


def _rgb(hexc):
    return np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)], 'f')


def speckle(base, dark, light, n=1024, nd=5200, nl=3600, rd=(1.0, 3.4), seed=3):
    """Vinyl wallpaper: fine grain + small irregular flecks."""
    r = np.random.RandomState(seed)
    ss = n * 2
    mask_d, mask_l = Image.new('L', (ss, ss), 0), Image.new('L', (ss, ss), 0)
    for mask, count in ((mask_d, nd), (mask_l, nl)):
        dr = ImageDraw.Draw(mask)
        for _ in range(count):
            x, y = r.rand(2) * ss
            a = r.uniform(*rd) * 2
            b = a * r.uniform(.45, 1.0)
            v = int(r.uniform(90, 255))
            for ox in (-ss, 0, ss):
                for oy in (-ss, 0, ss):
                    if -20 < x + ox < ss + 20 and -20 < y + oy < ss + 20:
                        dr.ellipse([x + ox - a, y + oy - b, x + ox + a, y + oy + b], fill=v)
    md = np.asarray(mask_d.resize((n, n), Image.LANCZOS), 'f')[..., None] / 255
    ml = np.asarray(mask_l.resize((n, n), Image.LANCZOS), 'f')[..., None] / 255
    g = (_noise(n, 3, r) - .5)[..., None] * 7 + (_noise(n, 40, r) - .5)[..., None] * 5
    img = _rgb(base) + g
    img = img * (1 - md) + _rgb(dark) * md
    img = img * (1 - ml) + _rgb(light) * ml
    h = _noise(n, 4, r) * .5 + _noise(n, 9, r) * .3 + md[..., 0] * .35 + ml[..., 0] * .45
    return img.clip(0, 255).astype('u1'), _half(_normal(h, 1.3))


def floral(n=1024, seed=5):
    """Cushion print: grey hydrangea heads, big veined leaves and thin stems on off-white linen (tileable)."""
    r = random.Random(seed)
    ss = n * 2
    base = (236, 233, 227)
    im = Image.new('RGB', (ss, ss), base)
    d = ImageDraw.Draw(im)
    offs = [(ox, oy) for ox in (-ss, 0, ss) for oy in (-ss, 0, ss)]

    def poly(pts, col):
        for ox, oy in offs:
            d.polygon([(x + ox, y + oy) for x, y in pts], fill=col)

    def line(pts, col, w):
        for ox, oy in offs:
            d.line([(x + ox, y + oy) for x, y in pts], fill=col, width=w, joint='curve')

    def leaf(x, y, ang, ln, wd, col, vein=True):
        c, s = math.cos(ang), math.sin(ang)
        L_, R_, mid = [], [], []
        for i in range(21):
            t = i / 20
            half = wd * math.sin(math.pi * min(1, t ** .8)) * (1 + .09 * math.sin(t * 26))
            bend = math.sin(t * 2.6) * ln * .09
            px, py = t * ln, bend
            mid.append((x + c * px - s * py, y + s * px + c * py))
            L_.append((x + c * px - s * (py + half), y + s * px + c * (py + half)))
            R_.append((x + c * px - s * (py - half), y + s * px + c * (py - half)))
        poly(L_ + R_[::-1], col)
        if vein:
            line(mid, base, max(3, int(wd * .07)))
            for i in range(3, 17, 3):
                for edge in (L_, R_):
                    line([mid[i], edge[min(20, i + 4)]], base, max(2, int(wd * .04)))

    def bloom(x, y, rad, col):
        for i in range(34):
            a, q = r.uniform(0, 6.283), math.sqrt(r.random()) * rad
            fx, fy = x + math.cos(a) * q, y + math.sin(a) * q
            fr = rad * r.uniform(.17, .25)
            rot = r.uniform(0, 1.6)
            shade = r.randint(-12, 14)
            cc = tuple(min(255, max(0, v + shade)) for v in col)
            for k in range(4):
                an = rot + k * math.pi / 2
                pts = []
                for j in range(12):
                    u = j / 12 * 6.283
                    ex, ey = fr * .62 + math.cos(u) * fr * .62, math.sin(u) * fr * .44
                    pts.append((fx + math.cos(an) * ex - math.sin(an) * ey, fy + math.sin(an) * ex + math.cos(an) * ey))
                poly(pts, cc)
                line(pts + pts[:1], base, 3)
            for ox, oy in offs:
                d.ellipse([fx + ox - fr * .13, fy + oy - fr * .13, fx + ox + fr * .13, fy + oy + fr * .13], fill=base)

    greys = [(150, 149, 146), (164, 162, 159), (136, 136, 134), (176, 174, 170)]
    cells = [(.17, .18), (.63, .08), (.40, .44), (.86, .37), (.12, .66), (.66, .63), (.40, .86), (.92, .82)]
    for i, (cx, cy) in enumerate(cells):
        x, y = cx * ss, cy * ss
        a0 = r.uniform(0, 6.283)
        # stem
        pts = [(x, y)]
        a, px, py = a0 + 3.14, x, y
        for k in range(8):
            a += r.uniform(-.28, .28)
            px += math.cos(a) * ss * .035
            py += math.sin(a) * ss * .035
            pts.append((px, py))
        line(pts, (160, 158, 153), 9)
        for k in (2, 5):
            leaf(*pts[k], a0 + 3.14 + r.choice((-1, 1)) * r.uniform(.7, 1.2), ss * r.uniform(.12, .17), ss * .034, r.choice(greys))
        for k in range(2):
            leaf(x, y, a0 + k * 2.2 + r.uniform(-.3, .3), ss * r.uniform(.15, .2), ss * .045, r.choice(greys))
        bloom(x, y, ss * r.uniform(.085, .115), greys[(i + 1) % 4])
    im = im.resize((n, n), Image.LANCZOS)
    a = np.asarray(im, 'f')
    weave = (_noise(n, 2, rng) - .5) * 14 + (np.repeat(rng.rand(n // 2, 1), n, 1).repeat(2, 0)[:n] - .5) * 7 + (np.repeat(rng.rand(1, n // 2), n, 0).repeat(2, 1)[:, :n] - .5) * 7
    a += weave[..., None]
    h = _noise(n, 3, rng) * .7 + _noise(n, 7, rng) * .3
    return a.clip(0, 255).astype('u1'), _half(_normal(h, 1.6))


def striped(col, stripe, n=1024, seed=9, period=34):
    """Woven drape / panel fabric with fine vertical stripes."""
    r = np.random.RandomState(seed)
    x = np.arange(n)
    k = n // period
    ph = x * k / n * 2 * np.pi
    s = .5 + .5 * np.sign(np.sin(ph)) * np.abs(np.sin(ph)) ** .3
    s = s * (.65 + .35 * np.sin(ph * 3.0) ** 2)
    col_noise = r.rand(n)
    t = np.clip(s + (col_noise - .5) * .5, 0, 1)[None, :, None]
    img = _rgb(col) * (1 - t) + _rgb(stripe) * t
    weft = np.repeat(r.rand(n // 2, 1), n, 1).repeat(2, 0)[:n]
    img = img + ((weft - .5) * 9 + (_noise(n, 2, r) - .5) * 10)[..., None]
    h = weft * .5 + t[0, :, 0][None, :] * .4 + _noise(n, 3, r) * .3
    return img.clip(0, 255).astype('u1'), _half(_normal(h, 1.0))


def art_picture(n=768, hn=512, seed=44):
    """Quiet abstract canvas in the room's greys with an orange accent."""
    r = random.Random(seed)
    im = Image.new('RGB', (n, hn), (222, 218, 210))
    d = ImageDraw.Draw(im, 'RGBA')
    for col, cnt, sz in (((110, 118, 120, 70), 46, 150), ((60, 66, 68, 90), 22, 90), ((244, 241, 235, 120), 40, 110), ((205, 122, 52, 170), 7, 62)):
        for _ in range(cnt):
            cx_, cy_ = r.gauss(n * .5, n * .2), r.gauss(hn * .52, hn * .17)
            w_, h_ = r.uniform(.25, 1) * sz, r.uniform(.08, .35) * sz
            d.polygon([(cx_ - w_, cy_ - h_ * r.random()), (cx_ + w_ * r.random(), cy_ - h_), (cx_ + w_, cy_ + h_ * r.random()), (cx_ - w_ * r.random(), cy_ + h_)], fill=col)
    im = im.filter(ImageFilter.GaussianBlur(1.2))
    a = np.asarray(im, 'f') + ((_noise(max(n, hn), 3, rng)[:hn, :n] - .5) * 22)[..., None]
    return a.clip(0, 255).astype('u1')


# ================================================================ materials
floor = L.pbr('oak_floor', 'th_laminate_floor_002', tile=1.35, color='#b9a498', contrast=.9, sat=.95, rough=.36, normal=.5, rotate=90)
wp, wpn = speckle('#c7c3bc', '#9e978e', '#e4e1db', nd=2600, nl=3000)
wall = L.image('wall_paper', wp, tile=.8, rough=.82, normal_img=wpn, normal=.7)
dp, dpn = speckle('#4f5457', '#2b2f32', '#8f989d', nd=4600, nl=3800, rd=(1.1, 3.6), seed=8)
darkwp = L.image('wall_dark', dp, tile=.75, rough=.55, normal_img=dpn, normal=.9)
lp, lpn = speckle('#bcbdb9', '#989893', '#d6d6d1', nd=4200, nl=3400, seed=15)
ledge = L.image('wall_ledge', lp, tile=.8, rough=.7, normal_img=lpn, normal=.8)
ceil = L.plain('ceil_white', '#d9d8d5', rough=.88)
stretch = L.plain('ceil_stretch', '#eceeec', rough=.22, spec=.5)
sofa = L.pbr('sofa_grey', 'acg_fabric_030', tile=.42, color='#555b5f', rough=.93, sheen=.25, normal=1.4, size=512)
sofa_pipe = L.plain('sofa_seam', '#474d51', rough=.92)
ci, cin = floral()
cush = L.image('cushion_print', ci, tile=.62, rough=.9, normal_img=cin, normal=.8)
di, din = striped('#4a504e', '#69706d', period=38)
drape = L.image('drape_green', di, tile=.55, rough=.72, normal_img=din, normal=.8)
pi_, pin = striped('#6b7270', '#9aa19e', seed=21, period=30)
panel = L.image('panel_stripe', pi_, tile=.4, rough=.75, normal_img=pin, normal=.6)
sheer = L.sheer('voile', '#fbfbf9', opacity=.93)
wenge = L.pbr('wenge', 'acg_wood_067', tile=1.1, color='#36241b', rough=.22, normal=0, rotate=90, size=512)
wenge_h = L.pbr('wenge_h', 'acg_wood_067', tile=1.1, color='#36241b', rough=.16, normal=0, size=512)
gloss_grey = L.plain('gloss_grey', '#9fa4a1', rough=.09, spec=.55, coat=.4)
matte_grey = L.plain('front_grey', '#a09e99', rough=.2, spec=.5)
black = L.plain('black_gloss', '#0c0c0d', rough=.1, spec=.5)
black_m = L.plain('black_matte', '#111112', rough=.55)
chrome = L.metal('chrome', 'chrome', .12)
silver = L.plain('silver_white', '#f2f3f6', rough=.17, metal=.8)
white = L.plain('white_paint', '#e8e6e1', rough=.4)
alu = L.metal('alu', 'steel', .3)
led_g = L.emit('av_led', '12000K', 4, group='none', web=2)

# ================================================================ shell
WIN = (-1.15, 1.0, .86, 2.34)
DOOR = (Yb(-2.17), Yb(-.55), 0.0, 2.04)          # y0,y1,z0,z1 on the TV wall
L.shell(floor, dict(left=wall, right=darkwp, front=wall, back=wall), None, holes=dict(front=[WIN], left=[DOOR]))

# -------- multi level ceiling
O = (X(2.58), X(0.0), Yb(-4.52), Yb(-.30))       # outer recess (x0,x1,y0,y1)
I = (X(2.42), X(.53), Yb(-4.10), Yb(-.75))       # floating white frame
N = (X(1.93), X(1.10), Yb(-3.72), Yb(-1.45))     # inner recess


def ring(z, outer, inner, mat, name):
    L.rect('z', z, outer[0], outer[1], outer[2], outer[3], mat, -1, holes=[inner], name=name)


def sides(r, z0, z1, mat, inward):
    x0, x1, y0, y1 = r
    s = 1 if inward else -1
    L.rect('x', x0, y0, y1, z0, z1, mat, s)
    L.rect('x', x1, y0, y1, z0, z1, mat, -s)
    L.rect('y', y0, x0, x1, z0, z1, mat, s)
    L.rect('y', y1, x0, x1, z0, z1, mat, -s)


ring(LOW, (-HW, HW, 0, D), O, ceil, 'ceil_low')
sides(O, LOW + .0006, H, ceil, True)
ring(H, O, I, stretch, 'ceil_gloss_a')
ring(LOW, I, N, ceil, 'ceil_frame')
sides(I, LOW + .0006, H, ceil, False)
sides(N, LOW + .0006, H, ceil, True)
L.rect('z', H, N[0], N[1], N[2], N[3], stretch, -1, name='ceil_gloss_b')
# thin white step around the outer recess
for a, b in (((O[0] + .012, (O[2] + O[3]) / 2), (.024, O[3] - O[2])), ((O[1] - .012, (O[2] + O[3]) / 2), (.024, O[3] - O[2])),
             (((O[0] + O[1]) / 2, O[2] + .012), (O[1] - O[0] - .048, .024)), (((O[0] + O[1]) / 2, O[3] - .012), (O[1] - O[0] - .048, .024))):
    L.box((a[0], a[1], H - .03), (b[0], b[1], .028), ceil, bevel=.002, group='shell')
L.mirror(((O[0] + O[1]) / 2, (O[2] + O[3]) / 2, H - .003), (0, 0, -1), O[1] - O[0] - .05, O[3] - O[2] - .05, strength=.27, tint='#ffffff')

# square recessed spots
lens = L.emit('spot_lens', '4200K', 22, web=12)
lens.cycles.emission_sampling = 'NONE'


def spot(Xp, Zp, power=24, z=LOW):
    x, y = X(Xp), Yb(Zp)
    for dx, dy, sx, sy in ((0, .037, .092, .018), (0, -.037, .092, .018), (.037, 0, .018, .056), (-.037, 0, .018, .056)):
        L.box((x + dx, y + dy, z - .0045), (sx, sy, .009), chrome, .002, seg=1, group='probe')
    o = L.mesh([(x - .028, y - .028, z - .004), (x - .028, y + .028, z - .004), (x + .028, y + .028, z - .004), (x + .028, y - .028, z - .004)], [(0, 1, 2, 3)], lens, 'probe', name='spotlens')
    o['nodiffuse'] = True
    L.spot_light((x, y, z - .03), power, '5000K', 125, .9, radius=.03)


for s in ((-.10, -2.48), (2.17, -1.22), (.79, -3.94), (3.07, -2.71), (-.11, -4.84), (1.47, -4.93), (3.03, -5.02), (-.10, -.20), (1.5, .35), (3.07, -.55)):
    spot(*s)

# ================================================================ sofa wall: dark niche, ledge, light column
niche_y = Yb(-1.80)
L.box(((X(-.47) + HW) / 2, niche_y / 2, .505), (HW - X(-.47), niche_y, 1.01), ledge, 0, group='shell')
L.box(((X(-.47) - .012 + HW) / 2, niche_y / 2, 1.03), (HW - X(-.47) + .012, niche_y, .04), black, .004, group='furn')
L.box(((X(-.47) + HW) / 2, (niche_y + D) / 2, LOW / 2), (HW - X(-.47), D - niche_y, LOW), ledge, 0, group='shell')
# socket plate on the ledge face
L.box((X(-.47) - .006, Yb(-3.3), .77), (.012, .085, .085), alu, .004, group='probe')
L.box((X(-.47) - .0125, Yb(-3.3), .77), (.004, .05, .05), white, .006, group='probe')
# striped corner panel with three round fittings
L.box(((X(-.45) + HW) / 2, .135, LOW / 2), (HW - X(-.45), .27, LOW), panel, .002, group='furn')
for z in (2.42, 1.62, 1.34):
    c = ((X(-.45) + HW) / 2 + .01, .272, z)
    L.torus(c, .030, .007, silver, rot=(90, 0, 0), seg=28, rseg=8, group='probe')
    L.sphere((c[0], c[1] - .002, z), .023, black, seg=16, scale=(1, .25, 1), group='probe')


# ================================================================ pleated shade (chandelier + sconces)
def shade_mats():
    a = L.emit('shade_a', '3900K', .62, base='#8d7b76', web=.55)
    b = L.emit('shade_b', '3700K', .26, base='#665652', web=.25)
    a.cycles.emission_sampling = 'NONE'
    b.cycles.emission_sampling = 'NONE'
    return a, b


def pleated(c, rb, rt, h, pleats=30):
    """Pleated fabric lampshade standing on c (bottom centre)."""
    a, b = shade_mats()
    n = pleats * 2
    for k, m in enumerate((a, b)):
        V, F = [], []
        for i in range(k, n, 2):
            base = len(V)
            for j, (r, z) in enumerate(((rb, 0), (rt, h))):
                for q in (i, i + 1):
                    an = 2 * math.pi * q / n
                    rr = r * (1.04 if q % 2 else .97)
                    V.append((c[0] + rr * math.cos(an), c[1] + rr * math.sin(an), c[2] + z))
            F.append((base, base + 1, base + 3, base + 2))
        L.mesh(V, F, m, 'probe', name='shade')
    glow = L.emit('shade_glow', '4200K', 2.4, base='#d9cfc6', web=1.5)
    glow.cycles.emission_sampling = 'NONE'
    ring_v = [(c[0] + rb * q * math.cos(2 * math.pi * i / 32), c[1] + rb * q * math.sin(2 * math.pi * i / 32), c[2] + z_)
              for q, z_ in ((.93, .004), (.62, .03)) for i in range(32)]
    o = L.mesh(ring_v, [(i, (i + 1) % 32, 32 + (i + 1) % 32, 32 + i) for i in range(32)], glow, 'probe', name='shadeglow')
    o['nodiffuse'] = True                     # lit inner lining seen from below
    trim = L.plain('shade_trim', '#4a3d3a', rough=.6)
    L.torus((c[0], c[1], c[2] + .003), rb * 1.005, .0038, trim, seg=48, rseg=6, group='probe')
    L.torus((c[0], c[1], c[2] + h - .003), rt * 1.005, .0032, trim, seg=36, rseg=6, group='probe')


bulb = L.emit('bulb_warm', '3900K', 40, web=28)
bulb.cycles.emission_sampling = 'NONE'
crystal = L.glass('crystal', '#f4f8fa', opacity=.4, rough=.02)
smoke = L.plain('crystal_smoke', '#2a2a30', rough=.04, metal=.9)
bead = L.plain('crystal_bead', '#f4f8fc', rough=.03, metal=.72)      # small cut crystals: mirror-like sparkle


def drop(c, r, mat):
    """Faceted pendant hanging below c."""
    L.lathe((c[0], c[1], c[2] - r * 3.2), [(0, 0), (r * .55, r * .5), (r, r * 1.2), (r * .7, r * 2.1), (r * .2, r * 2.8), (0, r * 3.0)], mat, seg=8, group='probe', smooth=False)
    L.sphere((c[0], c[1], c[2] - .004), r * .42, crystal, seg=8, group='probe')


# ================================================================ sconces
def sconce(y):
    xw = HW - .002

    def S(d, z):
        return (xw - d, y, z)
    L.lathe((xw, y, 1.79), [(0, 0), (.055, 0), (.052, .008), (.035, .016), (.012, .022), (0, .022)], silver, seg=32, rot=(0, -90, 0), group='probe')
    L.tube([S(.015, 1.785), S(.05, 1.70), S(.10, 1.652), S(.19, 1.642), S(.255, 1.668), S(.282, 1.72), S(.280, 1.75)], .0125, silver, 12, group='probe')
    L.tube([S(.015, 1.80), S(.028, 1.90), S(.07, 1.962), S(.13, 1.978), S(.172, 1.952), S(.165, 1.915), S(.138, 1.915), S(.137, 1.936)], .0102, silver, 12, group='probe')
    L.tube([S(.02, 1.77), S(.075, 1.755), S(.10, 1.72), S(.085, 1.695), S(.062, 1.705), S(.064, 1.722)], .0055, silver, 8, group='probe')
    L.tube([S(.05, 1.955), S(.046, 2.0), S(.068, 2.02)], .0062, silver, 8, group='probe')
    L.sphere(S(.070, 2.022), .0115, silver, seg=12, group='probe')
    # cup with leaves, candle, bulb, shade
    d = .28
    L.lathe((xw - d, y, 1.742), [(0, 0), (.014, 0), (.036, .012), (.038, .016), (.012, .012), (0, .012)], silver, seg=24, group='probe')
    for k in range(6):
        a = k * math.pi / 3 + .3
        L.tube([S(d, 1.748), (xw - d + .038 * math.cos(a), y + .038 * math.sin(a), 1.742), (xw - d + .055 * math.cos(a), y + .055 * math.sin(a), 1.757)], .0035, silver, 6, group='probe')
    L.cylinder((xw - d, y, 1.754), .0125, .06, white, seg=16, group='probe')
    L.sphere((xw - d, y, 1.832), .017, bulb, seg=14, scale=(1, 1, 1.35), group='probe')
    pleated((xw - d, y, 1.788), .083, .050, .118)
    for k in range(3):
        a = k * 2.1 + .5
        drop((xw - d + .03 * math.cos(a), y + .03 * math.sin(a), 1.742), .006, crystal)
    L.point_light((xw - d, y, 1.845), 9.0, '3800K', radius=.022)
    L.point_light((xw - .09, y, 1.90), 3.0, '3800K', radius=.035)
    L.point_light((xw - d - .02, y, 1.74), 1.0, '4000K', radius=.02)


sconce(Yb(-1.96))
sconce(Yb(-3.97))

# ================================================================ chandelier
CX, CY = X(1.50), Yb(-2.60)
L.lathe((CX, CY, H - .045), [(0, 0), (.018, 0), (.03, .012), (.062, .026), (.07, .04), (.07, .045), (0, .045)], silver, seg=40, group='probe')
L.rod((CX, CY, 2.22), (CX, CY, H - .04), .007, chrome, group='probe')
for z, r in ((2.60, .016), (2.565, .011), (2.535, .014)):
    L.sphere((CX, CY, z), r, crystal, seg=16, group='probe')
L.lathe((CX, CY, 2.33), [(0, 0), (.022, .004), (.050, .035), (.056, .06), (.040, .09), (.018, .11), (.016, .125), (.030, .15), (.022, .17), (.008, .185), (0, .185)], crystal, seg=32, group='probe')
L.lathe((CX, CY, 2.285), [(0, 0), (.03, 0), (.055, .012), (.075, .035), (.078, .04), (.05, .028), (.02, .02), (0, .02)], crystal, seg=40, group='probe')
L.lathe((CX, CY, 2.262), [(0, 0), (.028, .006), (.032, .016), (.012, .026), (0, .026)], silver, seg=24, group='probe')
L.sphere((CX, CY, 2.232), .026, crystal, seg=16, group='probe')
drop((CX, CY, 2.21), .017, crystal)
for i in range(5):
    a = math.radians(240 + 72 * i)
    u = Vector((math.cos(a), math.sin(a), 0))

    def A(r, z):
        return (CX + u.x * r, CY + u.y * r, z)
    L.tube([A(.035, 2.315), A(.07, 2.262), A(.14, 2.228), A(.21, 2.235), A(.262, 2.285), A(.268, 2.348)], .0092, silver, 10, group='probe')
    L.tube([A(.04, 2.34), A(.085, 2.385), A(.14, 2.365), A(.15, 2.32), A(.122, 2.30), A(.105, 2.317)], .0055, silver, 8, group='probe')
    L.tube([A(.20, 2.232), A(.235, 2.20), A(.27, 2.205), A(.275, 2.23), A(.258, 2.238)], .0048, silver, 8, group='probe')
    L.tube([A(.05, 2.51), A(.10, 2.545), A(.13, 2.515), A(.115, 2.49)], .0045, silver, 8, group='probe')
    c = A(.268, 0)
    L.lathe((c[0], c[1], 2.345), [(0, 0), (.012, 0), (.038, .012), (.042, .018), (.015, .014), (0, .014)], silver, seg=28, group='probe')
    L.cylinder((c[0], c[1], 2.358), .012, .052, white, seg=14, group='probe')
    L.sphere((c[0], c[1], 2.428), .015, bulb, seg=12, scale=(1, 1, 1.4), group='probe')
    pleated((c[0], c[1], 2.39), .086, .050, .122)
    for k, (r, z) in enumerate(((.268, 2.343), (.21, 2.232), (.135, 2.228))):
        q = A(r + (.035 if k == 0 else 0), z)
        for n in range(2):
            L.sphere((q[0], q[1], q[2] - .012 - n * .016), .0062, bead, seg=8, group='probe')
        drop((q[0], q[1], q[2] - .040), .0105 if k != 1 else .008, smoke if k != 2 else bead)
    # bead swag from the top crown to the arm cup
    p0, p1 = Vector(A(.115, 2.49)), Vector(A(.255, 2.352))
    for n in range(1, 9):
        t = n / 9
        q = p0.lerp(p1, t) - Vector((0, 0, .05 * math.sin(math.pi * t)))
        L.sphere(tuple(q), .0056, bead, seg=7, group='probe')
    for r0, z0, r1, z1, sag, nb in ((.262, 2.345, .06, 2.285, .06, 11), (.12, 2.515, .03, 2.61, .012, 6)):
        q0, q1 = Vector(A(r0, z0)), Vector(A(r1, z1))
        for n in range(1, nb):
            t = n / nb
            q = q0.lerp(q1, t) - Vector((0, 0, sag * math.sin(math.pi * t)))
            L.sphere(tuple(q), .0052, bead, seg=7, group='probe')
            if n == nb // 2:
                drop((q[0], q[1], q[2] - .006), .0095, bead)
    am = a + math.radians(36)
    qm = (CX + .10 * math.cos(am), CY + .10 * math.sin(am), 2.285)
    drop(qm, .012, smoke if i % 2 else bead)
    L.point_light((c[0], c[1], 2.455), 8.0, '4300K', radius=.02)

# ================================================================ window wall
def face_room(ob):
    """Vertex light is baked on the side the normals point to: make sure that is +y (into the room)."""
    me = ob.data
    if sum(p.normal.y for p in me.polygons) < 0:
        me.flip_normals()


L.window(*WIN, mullions=(-.45, .35), frame=L.plain('win_white', '#e6e4df', rough=.35))
L.box(((WIN[0] + WIN[1]) / 2, .025, WIN[2] - .02), (WIN[1] - WIN[0] + .1, .11, .035), white, .004, group='furn')
for i in range(12):                                    # panel radiator hidden behind the voile
    L.box((-.62 + i * .1, .045, .47), (.085, .06, .5), white, .016, seg=2, group='furn')
for x0, x1, folds, op, yc in ((X(-.45), X(1.46), 9, .47, .212), (X(3.14), X(1.20), 8, .29, .238)):
    ob = L.curtain(x0, x1, drape, y=yc, z1=LOW - .004, folds=folds, amp=.072, open=op, closed=1.0)
    face_room(ob)
    if L.args.preview:                       # the web starts fully open (curtain=0)
        k = op / ((op + 1.0) / 2)
        for v in ob.data.vertices:
            v.co.x = x0 + (v.co.x - x0) * k
face_room(L.curtain(X(.20), X(2.80), sheer, y=.085, z1=LOW - .004, folds=25, amp=.026, static=True))
L.box((0, .13, LOW - .012), (W - .5, .19, .016), white, .002, group='furn')

# ================================================================ sofa
CHROME_SKID = L.metal('skid', 'chrome', .2)


def block(x0, x1, y0, y1, z0, z1, radius=.035, puff=.006, mat=None, puff_faces='all', wr=.0018):
    """Upholstered block from its min/max corners, with a 4 mm gap to its neighbours."""
    g = .0025
    return L.soft_box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0 - 2 * g, y1 - y0 - 2 * g, z1 - z0), mat or sofa,
                      radius=radius, puff=puff, res=.056, wrinkle=wr, puff_faces=puff_faces)


def seam(x0, x1, y0, y1, z, r=.03):
    """Piping around the top edge of a cushion block."""
    g = .0025 + r * .3
    a, b, c, d_ = x0 + g, x1 - g, y0 + g, y1 - g
    q = r
    pts = []
    for cx_, cy_, a0 in ((b - q, d_ - q, 0), (a + q, d_ - q, 90), (a + q, c + q, 180), (b - q, c + q, 270)):
        for k in range(5):
            an = math.radians(a0 + k * 22.5)
            pts.append((cx_ + q * math.cos(an), cy_ + q * math.sin(an), z))
    pts.append(pts[0])
    L.tube(pts, .0042, sofa_pipe, 6, group='vertex', smooth_path=False)


def module(x0, x1, y0, y1, seat=.43, base=.265, top=True):
    block(x0, x1, y0, y1, .045, base, radius=.022, puff=.003)
    block(x0, x1, y0, y1, base + .004, seat, radius=.045, puff=.016)
    if top:
        seam(x0, x1, y0, y1, seat - .016)


XB0, XB1 = X(-.17), X(-.45)          # backrest front / back  (x)
XF = X(.55)                          # seat front of the long run
XFN = X(.71)                         # near module is deeper
# long run seats
module(XFN, XB0, Yb(-1.50), Yb(-.62))
module(XF, XB0, Yb(-3.21), Yb(-2.20))
module(XF, XB0, Yb(-4.22), Yb(-3.21))
# corner + far run
module(XF, XB0, Yb(-4.92), Yb(-4.22), top=False)
module(X(1.40), XF, Yb(-4.92), Yb(-4.22))
# backrests
for y0, y1 in ((Yb(-1.50), Yb(-.62)), (Yb(-3.21), Yb(-2.20)), (Yb(-4.22), Yb(-3.21)), (Yb(-4.92), Yb(-4.22))):
    block(XB0, XB1, y0, y1, .045, .685, radius=.05, puff=.008)
    seam(XB0, XB1, y0, y1, .665, .035)
for x0, x1 in ((X(.40), XB1), (X(1.40), X(.40))):
    block(x0, x1, Yb(-5.20), Yb(-4.92), .045, .685, radius=.05, puff=.008)
    seam(x0, x1, Yb(-5.20), Yb(-4.92), .665, .035)
# end arm of the far run
block(X(1.71), X(1.40), Yb(-5.20), Yb(-4.215), .045, .625, radius=.038, puff=.006)
seam(X(1.71), X(1.40), Yb(-5.20), Yb(-4.215), .607)
# wide bolster arm between the near module and the middle ones
block(X(.57), XB0, Yb(-1.84), Yb(-1.50), .045, .60, radius=.045, puff=.01)
seam(X(.57), XB0, Yb(-1.84), Yb(-1.50), .58, .035)
block(XB0, XB1, Yb(-2.20), Yb(-1.50), .045, .685, radius=.05, puff=.008)
# black gloss side shelf
L.box(((X(.20) + XB0) / 2, Yb(-2.02), .29), (XB0 - X(.20) - .006, .34, .49), black, .006, group='furn')
L.box(((X(.24) + XB0) / 2, Yb(-2.02), .548), (XB0 - X(.24), .352, .022), black, .004, group='furn')
# a remote and a book on it
L.box((X(.07), Yb(-2.02), .568), (.045, .16, .018), black_m, .007, group='probe')
for i in range(5):
    L.box((X(.07), Yb(-2.065) + i * .022, .578), (.022, .012, .004), alu, .0015, seg=1, group='probe')
# chrome skids
for a, b in (((X(1.69), Yb(-4.235)), (XF - .03, Yb(-4.235))), ((XF - .015, Yb(-4.20)), (XF - .015, Yb(-2.23))), ((XFN - .015, Yb(-1.48)), (XFN - .015, Yb(-.64)))):
    L.rod((a[0], a[1], .030), (b[0], b[1], .030), .009, CHROME_SKID, group='probe')
    for t in (.04, .96):
        L.box((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, .019), (.03, .03, .036), black_m, .004, group='furn')
L.solid(X(.55), Yb(-5.2), HW, Yb(-2.2))
L.solid(X(.71), Yb(-2.2), HW, Yb(-.62))
L.solid(X(1.71), 0, XF, Yb(-4.215))


# -------- scatter cushions (cloth simulated) with the floral print
def cushion(Xp, Zp, w, h, face, z=None, lean=17, roll=0, pressure=4.2):
    """face: 0 = front toward the room (+X of the picture, sofa long run), 90 = toward the viewer (far run)."""
    z = .43 + h * .5 * math.cos(math.radians(lean)) - .008 if z is None else z
    L.pillow((w, h), (X(Xp), Yb(Zp), z), cush, rot=(90 - lean, roll, -90 - face), pressure=pressure, res=30, frames=24, stiffness=18)


cushion(.33, -4.72, .66, .53, 90, lean=18, roll=1)
cushion(1.07, -4.72, .64, .53, 90, lean=17, roll=-2)
cushion(.60, -4.57, .44, .39, 93, lean=22, roll=4)
cushion(-.01, -4.55, .56, .52, 45, lean=20)
cushion(-.02, -3.93, .62, .58, 6, lean=19, roll=3)
cushion(-.03, -3.30, .64, .58, -5, lean=22, roll=-4)
cushion(.13, -3.02, .44, .39, -14, lean=27, roll=8)
cushion(-.02, -2.62, .63, .57, 4, lean=18, roll=2)
cushion(-.01, -1.27, .62, .55, -8, lean=21, roll=-6)

L.prop('liv-teddy', P(.91, .426, -4.46), yaw=170, scale=1.0, group='vertex')

# ================================================================ TV wall
# low stand
SX = X(3.03)            # front plane
BX = -HW + .002         # wall


def wbox(Xa, Za, Zb, za, zb, mat, depth_to=None, bevel=.004, group='furn'):
    """Box on the TV wall: front at picture X=Xa, from Za..Zb, height za..zb."""
    x0 = BX if depth_to is None else X(depth_to)
    x1 = X(Xa)
    L.box(((x0 + x1) / 2, (Yb(Za) + Yb(Zb)) / 2, (za + zb) / 2), (abs(x1 - x0), abs(Zb - Za), zb - za), mat, bevel, group=group)


wbox(3.02, -5.22, -2.60, .468, .522, wenge_h)                    # top slab
wbox(3.05, -2.635, -2.60, .0, .469, wenge)                       # near side
wbox(3.05, -5.22, -5.18, .0, .469, wenge)                        # far side
wbox(3.40, -5.18, -2.635, .03, .468, black_m)                    # back panel
wbox(3.06, -5.18, -2.64, .03, .052, wenge_h)                     # bottom
for za, zb in ((-5.18, -4.555), (-3.365, -2.855)):
    wbox(3.035, za, zb - .003, .026, .463, matte_grey, depth_to=3.055, bevel=.003)
wbox(3.035, -4.549, -3.371, .026, .262, matte_grey, depth_to=3.055, bevel=.003)
wbox(3.06, -4.56, -3.36, .265, .286, wenge_h, depth_to=3.45)     # niche shelf
for za in (-4.562, -3.372, -2.875):
    wbox(3.06, za, za + .018, .05, .469, wenge, depth_to=3.45)
# AV devices
for z0, z1, zz in ((-4.50, -3.98, .288), (-3.92, -3.45, .288)):
    wbox(3.08, z0, z1, zz, zz + .075, black, depth_to=3.36, bevel=.008)
    wbox(3.0785, z0 + .03, z0 + .20, zz + .028, zz + .046, black_m, depth_to=3.081, bevel=0)
    o = L.mesh([(X(3.077), Yb(z1 - .05), zz + .034), (X(3.077), Yb(z1 - .035), zz + .034), (X(3.077), Yb(z1 - .035), zz + .042), (X(3.077), Yb(z1 - .05), zz + .042)], [(0, 1, 2, 3)], led_g, 'probe', name='avled')
    for k in range(3):
        L.cylinder((X(3.078), Yb(z0 + .25 + k * .045), zz + .037), .007, .006, alu, seg=10, rot=(0, 90, 0), group='probe')
# floor shelf for the vase
wbox(3.00, -2.86, -2.24, .0, .062, wenge_h)
L.solid(-HW, Yb(-5.22), X(3.02), Yb(-2.60))
L.solid(-HW, Yb(-2.62), X(3.0), Yb(-2.24))

# oranges on the stand
r_ = random.Random(3)
for Zp, dX in ((-4.66, .24), (-4.42, .20), (-4.33, .28), (-4.12, .17), (-4.01, .23), (-3.63, .24), (-3.35, .19), (-3.26, .26), (-3.12, .17)):
    L.prop('liv-orange', P(3.03 + dX, .521, Zp), yaw=r_.uniform(0, 360), scale=r_.uniform(.9, 1.06), group='vertex', max_edge=.05)

# glass vase with oranges
vx, vz = X(3.13), Yb(-2.50)
vg = L.glass('vase_glass', '#ffffff', opacity=.03, rough=.015)
L.lathe((vx, vz, .062), [(0, 0), (.058, 0), (.062, .004), (.06, .02), (.066, .1), (.078, .34), (.082, .385), (.079, .387), (.074, .34), (.062, .10), (.055, .026), (0, .022)], vg, seg=40, group='probe')
for i, (dx, dy, dz, s) in enumerate(((.0, .0, .085, .9), (.012, -.008, .150, .86), (-.012, .01, .214, .88), (.01, .012, .280, .92), (-.02, -.015, .345, 1.0), (.028, .02, .356, .95), (.02, -.035, .398, .88))):
    L.prop('liv-orange', (vx + dx, vz + dy, dz), yaw=i * 77, scale=s, rot=(r_.uniform(-20, 20), r_.uniform(-20, 20)), group='vertex', max_edge=.05)

# wall cabinet: wenge carcass, 2 x 2 gloss grey fronts
wbox(3.225, -3.55, -2.47, 1.145, 2.155, wenge, bevel=.003)
for za, zb in ((-3.535, -3.012), (-3.008, -2.488)):
    for y0, y1 in ((1.16, 1.648), (1.653, 2.14)):
        wbox(3.20, za, zb, y0, y1, gloss_grey, depth_to=3.224, bevel=.003)

# TV + speakers + AC + sockets
L.tv((X(3.475), Yb(-4.61), 1.53), (1, 0, 0), 1.33, .765, power=22, depth=.04)
L.box((X(3.51), Yb(-4.61), 1.53), (.07, .42, .3), black_m, .004, group='furn')
L.box((X(3.431), Yb(-4.61), 1.53 - .392), (.006, .09, .012), alu, .002, group='probe')
for Xp, Zp in ((3.13, -5.30), (-.20, -5.27)):
    x, y = X(Xp), Yb(Zp) + .05
    L.box((x, y, .635), (.17, .14, 1.17), black, .012, group='furn')
    L.box((x, y, .03), (.21, .18, .025), black_m, .006, group='furn')
    for z, rr in ((1.10, .028), (.95, .052), (.78, .052)):
        L.torus((x, y + .072, z), rr, .007, black_m, rot=(90, 0, 0), seg=28, rseg=8, group='probe')
        L.sphere((x, y + .069, z), rr * .85, black_m, seg=20, scale=(1, .18, 1), group='probe')
L.prop('liv-ac', (X(3.385), Yb(-4.70), 2.215), yaw=90, size=(.98, .34, .31), group='probe')
L.box((X(3.36), Yb(-4.70) + .495, 2.37), (.21, .012, .24), alu, .004, group='probe')
for dz in (-.038, .038):
    L.box((-HW + .008, Yb(-2.50) + dz, .87), (.012, .075, .082), alu, .004, group='probe')
    L.box((-HW + .0145, Yb(-2.50) + dz, .87), (.003, .046, .046), white, .012, seg=2, group='probe')
    for s in (-.011, .011):
        L.cylinder((-HW + .0145, Yb(-2.50) + dz + s, .87), .0042, .004, black_m, seg=8, rot=(0, 90, 0), group='probe')

# ================================================================ doorway, sliding door, hallway
# reveal (wall thickness) lined with wenge
T = .2
xr = -HW - T
L.box((-HW - T / 2, DOOR[0] - .012, DOOR[3] / 2), (T + .004, .026, DOOR[3]), wenge, .002, group='furn')
L.box((-HW - T / 2, DOOR[1] + .012, DOOR[3] / 2), (T + .004, .026, DOOR[3]), wenge, .002, group='furn')
L.box((-HW - T / 2, (DOOR[0] + DOOR[1]) / 2, DOOR[3] + .012), (T + .004, DOOR[1] - DOOR[0] + .05, .026), wenge, .002, group='furn')
# casing and sliding track
L.box((-HW + .016, (Yb(-2.38) + DOOR[0]) / 2, 1.02), (.032, DOOR[0] - Yb(-2.38), 2.04), wenge, .004, group='furn')
L.box((-HW + .034, (Yb(-2.38) + Yb(-.30)) / 2, 2.108), (.068, Yb(-.30) - Yb(-2.38), .136), wenge_h, .005, group='furn')
L.box((-HW + .016, DOOR[1] + .045, 1.02), (.032, .09, 2.04), wenge, .004, group='furn')

# the sliding leaf
fp, fpn = speckle('#a7b2ac', '#99a59f', '#bcc5c0', nd=900, nl=1100, rd=(1.6, 4.5), seed=31)
frost = L.image('frost_glass', fp, tile=.5, rough=.17, normal_img=fpn, normal=.25)
smoked = L.plain('smoked_glass', '#333d3b', rough=.06, spec=.7)
dx0 = -HW + .072
ya, yb = Yb(-1.40), Yb(-.45)
for y, wdt in ((ya + .035, .07), (ya + .19, .055), (yb - .045, .09)):
    L.box((dx0, y, 1.026), (.042, wdt, 2.025), wenge, .003, group='furn')
for z, hgt in ((.064, .10), (1.996, .086)):
    L.box((dx0, (ya + yb) / 2, z), (.040, yb - ya - .02, hgt), wenge_h, .003, group='furn')
L.box((dx0 - .004, ya + .117, 1.03), (.012, .10, 1.86), smoked, 0, group='furn')
L.box((dx0 - .004, (ya + .215 + yb - .09) / 2, 1.03), (.014, yb - .09 - ya - .215, 1.86), frost, 0, group='furn')
L.box((dx0 + .023, ya + .035, 1.02), (.005, .034, .16), alu, .002, group='probe')
L.box((dx0 + .026, ya + .035, 1.02), (.002, .014, .12), black_m, 0, group='probe')

# hallway beyond
HY0, HY1, HX = Yb(-2.55), Yb(-.20), X(6.85)
hall = L.pbr('hall_plaster', 'acg_plaster_003', tile=1.1, color='#d8c394', contrast=.75, rough=.7, normal=.8, size=512)
L.rect('z', 0, HX, -HW, HY0, HY1, floor, 1, name='hall_floor')
L.rect('z', LOW, HX, xr, HY0, HY1, ceil, -1, name='hall_ceil')
L.rect('y', HY0, HX, xr, 0, LOW, hall, 1, name='hall_back')
L.rect('y', HY1, HX, xr, 0, LOW, hall, -1, name='hall_near')
L.rect('x', HX, HY0, HY1, 0, LOW, hall, 1, name='hall_end')
L.rect('x', xr, HY0, DOOR[0], 0, LOW, hall, -1, name='hall_inner')
L.rect('x', xr, DOOR[0], HY1, DOOR[3], LOW, hall, -1, name='hall_lintel')
# stone veneer column: staggered thin stones
stones = [L.pbr('stone%d' % i, 'acg_plaster_003', tile=.3 + .04 * i, color=c, contrast=.9, rough=.85, normal=2.0, size=512)
          for i, c in enumerate(('#d6ab78', '#c89a66', '#b9875a', '#deb888'))]
rs = random.Random(11)
z, row = 0.075, 0
sx_c = X(4.55)
while z < 2.17:
    hh = rs.uniform(.026, .042)
    block_i = int(z / .235)
    shift = (.055 if block_i % 2 else -.045)
    x, end = sx_c - .17 + shift, sx_c + .17 + shift
    while x < end - .02:
        wd = min(rs.uniform(.07, .19), end - x)
        dp_ = rs.uniform(.014, .034)
        L.box((x + wd / 2, HY0 + dp_ / 2, z + hh / 2), (wd - .004, dp_, hh - .003), stones[rs.randrange(4)], .005, seg=1, group='probe')
        x += wd
    z += hh
    row += 1
L.box((sx_c + .02, HY0 + .03, 2.10), (.15, .05, .085), L.plain('vent', '#b9a688', rough=.45), .008, group='furn')
L.box((X(5.19), HY0 + .008, .90), (.085, .012, .085), L.metal('hall_brass', 'brass', .28), .004, group='probe')
L.box((X(5.19), HY0 + .016, .90), (.045, .006, .055), white, .006, group='probe')
# dark skirting + far door
for a, b in ((HX, X(5.82)), (X(5.72), sx_c - .25), (sx_c + .25, xr)):
    if b - a > .05:
        L.box(((a + b) / 2, HY0 + .008, .035), (b - a, .016, .07), wenge, .003, group='furn')
L.door_leaf((X(6.27), HY0), (0, 1), width=.80, height=2.06, mat=wenge, frame=wenge, style='flat')
L.box((X(6.27), HY0 + .016, 1.15), (.16, .008, 1.55), frost, .001, group='furn')
L.area_light((X(5.0), (HY0 + HY1) / 2 + .2, LOW - .02), (0, 0, -1), 1.2, .5, 52, '5000K')
L.spot_light((X(4.55), HY0 + .35, LOW - .05), 24, '4800K', 80, .8, aim=(0, -.18, -1))
hp, hpn = speckle('#d8d2c4', '#8d8677', '#efebe2', n=512, nd=700, nl=900, rd=(2, 9), seed=77)
L.art((HX, Yb(-1.55), 1.52), (1, 0, 0), .62, .86, L.image('hall_art', art_picture(512, 700, 91), tile=None, rough=.7), frame=wenge, frame_w=.04)
L.box((HX + .2, Yb(-1.55), .43), (.36, .9, .045), wenge_h, .006, group='furn')
L.soft_box((HX + .2, Yb(-1.55), .50), (.34, .86, .095), sofa, radius=.035, puff=.01)
for dy_ in (-.40, .40):
    L.box((HX + .2, Yb(-1.55) + dy_, .205), (.32, .05, .41), wenge, .004, group='furn')
L.art((X(4.62), HY1, 1.50), (0, -1, 0), .70, .52, L.image('hall_art2', art_picture(640, 480, 17), tile=None, rough=.7), frame=wenge, frame_w=.035)
L.lathe((X(5.55), HY1 - .2, 0), [(0, 0), (.09, 0), (.14, .1), (.15, .26), (.1, .46), (.055, .56), (.075, .64), (.066, .645), (.045, .57), (0, .05)], L.plain('hall_vase', '#8d7a64', rough=.25), seg=40, group='vertex')
L.box((X(4.62), HY1 - .008, .035), (2.1, .016, .07), wenge, .003, group='furn')
L.door('bedroom', (-HW, (DOOR[0] + ya) / 2), (1, 0), width=ya - DOOR[0], height=DOOR[3])

# skirting
sk = L.plain('skirting', '#dedbd5', rough=.4)
for y0, y1 in ((0, Yb(-5.22)), (Yb(-2.24), Yb(-2.38)), (DOOR[1] + .09, D)):
    L.box((-HW + .007, (y0 + y1) / 2, .028), (.014, y1 - y0, .056), sk, .004, group='furn')
L.box((-.2, D - .007, .028), (W - .4, .014, .056), sk, .004, group='furn')

# ================================================================ pouf at the viewer's side
block(X(1.82), X(1.30), Yb(-.82), Yb(-.30), .05, .40, radius=.06, puff=.02)
seam(X(1.82), X(1.30), Yb(-.82), Yb(-.30), .383, .045)
L.box((X(1.56), Yb(-.56), .028), (.44, .44, .045), black_m, .006, group='furn')
L.solid(X(1.82), Yb(-.82), X(1.30), Yb(-.30))

# ================================================================ rear wall (behind the viewer): door to the kitchen, art, console
kx = X(2.55)
L.door_leaf((kx, D), (0, -1), width=.98, height=2.12, mat=wenge, frame=wenge, style='flat', hinge='right')
L.box((kx, D - .016, 1.12), (.52, .006, 1.72), frost, .001, group='furn')
for z in (.55, .98, 1.41, 1.84):
    L.box((kx, D - .021, z), (.53, .006, .014), alu, .001, group='probe')
L.door('kitchen', (kx, D), (0, -1), width=.98, height=2.12)

gx = X(.90)


canvas = L.image('canvas_art', art_picture(), tile=None, rough=.75)
L.art((gx, D, 1.55), (0, -1, 0), 1.15, .76, canvas, frame=wenge, frame_w=.035)
L.box((gx, D - .19, .74), (1.3, .36, .04), wenge_h, .005, group='furn')
L.box((gx, D - .19, .50), (1.22, .32, .022), wenge_h, .004, group='furn')
for s in (-.62, .62):
    L.box((gx + s, D - .19, .36), (.035, .34, .72), wenge, .004, group='furn')
L.books((gx - .52, D - .30, .512), (1, 0), .42, depth=.19, h=(.15, .2), seed=4, normal=(0, -1))
L.books((gx + .12, D - .30, .762), (1, 0), .14, depth=.2, h=(.2, .25), seed=9, lean=False, normal=(0, -1))
vase_m = L.plain('ceramic_white', '#e9e5dd', rough=.18)
L.lathe((gx - .35, D - .19, .76), [(0, 0), (.055, 0), (.09, .06), (.095, .13), (.06, .22), (.028, .28), (.036, .33), (.03, .335), (.02, .28), (0, .02)], vase_m, seg=48, group='vertex')
L.lathe((gx + .44, D - .19, .76), [(0, 0), (.07, 0), (.12, .045), (.135, .09), (.128, .092), (.11, .05), (.06, .018), (0, .015)], L.plain('ceramic_dark', '#23262a', rough=.2), seg=48, group='vertex')
for i, (dx, dy, dz) in enumerate(((-.04, 0, .80), (.045, .02, .802), (.0, -.04, .803), (.008, .012, .855))):
    L.prop('liv-orange', (gx + .44 + dx, D - .19 + dy, dz), yaw=i * 90, scale=.95, group='vertex', max_edge=.05)
L.solid(gx - .68, D - .4, gx + .68, D)
# plant in the corner
L.prop('liv-plant', (HW - .57, D - .40, 0), yaw=25, scale=.9, group='vertex')
L.solid(HW - .95, D - .75, HW - .2, D)

# ================================================================ lights, views, walking
# soft photographer's fill: from behind the viewer, and two bounce panels toward the ceiling
L.fill((-.1, D - .25, 1.9), (0, -1, -.18), 2.6, 1.2, 50, '5400K')
L.fill((.0, 4.2, LOW - .06), (0, 0, -1), 1.8, 2.2, 28, '5200K')
L.fill((-.35, 1.7, LOW - .06), (0, 0, -1), 1.8, 1.6, 24, '5200K')
L.fill((.1, 2.3, 1.95), (0, -1, -.12), 2.0, .9, 16, '5600K')            # keeps the drapes and the voile bright
L.area_light((0, 3.6, 1.75), (0, -.2, 1), 2.4, 2.6, 4, '5000K', glossy=False)

L.hotspot('lamp', (CX, CY, 2.42), (.66, .66, .42))
L.hotspot('curtain', (X(.0), .2, 1.3), (.9, .12, 2.4))
L.hotspot('curtain', (X(2.85), .2, 1.3), (.55, .12, 2.4))
L.walk(-HW + .2, .35, HW - .25, D - .2)

eye = (X(0.0), Yb(0.0), 1.38)
fwd = (-.515, -.857, 0)
ref_target = tuple(eye[i] + 3 * fwd[i] for i in range(3))
L.spot('Umumiy', eye, ref_target)
L.camera('Ref', eye, ref_target, lens=17.2)
L.spot('Divan', (-1.05, 3.55, 1.52), (1.25, 1.35, .72))
L.spot('TV devori', (.45, 2.75, 1.45), (-2.1, 1.75, 1.02))
L.spot('Eshik', (.55, 2.05, 1.55), (-1.55, 5.0, 1.05))
L.probe((-.15, 3.1, 1.45))
if L.args.preview:                                   # close-ups for checking the small things
    L.camera('cu_chand', (CX + .55, CY + 1.45, 2.02), (CX, CY, 2.40), lens=50)
    L.camera('cu_sconce', (HW - 1.05, Yb(-1.96) + .55, 1.72), (HW - .2, Yb(-1.96), 1.82), lens=55)
    L.camera('cu_sofa', (X(1.6), Yb(-2.9), 1.35), (X(.6), Yb(-4.6), .62), lens=45)


def _ref_shift(scene, *a):
    cam = scene.camera.data if scene.camera else None
    if cam and cam.type == 'PERSP':
        cam.shift_y = .0098 if abs(cam.lens - 17.2) < .01 and cam.sensor_fit == 'AUTO' else 0.0


if L.args.preview:
    bpy.app.handlers.render_pre.append(_ref_shift)
_join = L._join


def _join_open_drapes():
    """The drapes are baked at mid-travel width and the web slides them open: they must not shade the voile."""
    out, extra = _join()
    for o in out:
        if o['bk'] == 'curtain':
            o.visible_diffuse = False
    return out, extra


L._join = _join_open_drapes
L.finish()
