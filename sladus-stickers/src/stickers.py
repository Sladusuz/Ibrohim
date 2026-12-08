import math, random, sys
from PIL import Image, ImageDraw
from engine import *

def blank(): return Image.new('RGBA', (C, C), (0, 0, 0, 0))
def base(i): return {}
NL = 7

def logo_frame(G, letters=None, depth=14, gl=None, angle=90):
    lay = blank(); draw_logo(lay, G, letters)
    if gl is not None: lay = gloss(lay, gl)
    return extrude(lay, depth=depth, angle=angle)

# 01 — letters pop in one by one, hold, pop out
def s01(t, i):
    L = []
    for k in range(NL):
        d = 0.045 * k
        tin = seg(t, 0.02 + d, 0.30 + d)
        tout = seg(t, 0.80 + d * 0.5, 0.97 + d * 0.3)
        sc = elastic(tin, 0.45) * (1 - ease_in(tout))
        dy = (1 - ease_out(tin)) * 120 + ease_in(tout) * -40
        L.append({'sx': sc, 'sy': sc, 'dy': dy} if sc > 0.01 else {'hide': 1})
    breathe = 1 + 0.015 * math.sin(2 * math.pi * t * 2)
    return finish(logo_frame(logo_matrix(scale=0.95 * breathe), L))

# 02 — mexican wave
def s02(t, i):
    L = []
    for k in range(NL):
        ph = 2 * math.pi * (2 * t - k * 0.11)
        y = math.sin(ph)
        sq = 1 + 0.07 * math.cos(ph) * (1 if y < 0 else 0.4)
        L.append({'dy': -48 * max(0, y) ** 1.3 + 6 * min(0, y), 'sx': 1 / sq, 'sy': sq, 'rot': 5 * math.cos(ph)})
    return finish(logo_frame(logo_matrix(scale=0.93, cy=C / 2 + 20), L))

# 03 — letters jump in sequence with squash & stretch
def jump(u):
    """u in [0,1] -> (dy, sx, sy) one jump with anticipation & landing squash."""
    if u <= 0 or u >= 1: return 0, 1, 1
    if u < 0.18:  # anticipation squash
        k = math.sin(math.pi * u / 0.18); return 0, 1 + 0.18 * k, 1 - 0.2 * k
    if u < 0.78:  # airborne
        v = (u - 0.18) / 0.6; h = 4 * v * (1 - v)
        st = 0.16 * math.cos(math.pi * v) ** 2 * (1 if v < 0.5 else 0.6)
        return -170 * h, 1 - st, 1 + st
    k = math.sin(math.pi * (u - 0.78) / 0.22)  # landing
    return 0, 1 + 0.2 * k, 1 - 0.22 * k

def s03(t, i):
    L = []
    for k in range(NL):
        u = (t * 1.0 - k * 0.09) % 1.0 / 0.42
        dy, sx, sy = jump(u)
        L.append({'dy': dy, 'sx': sx, 'sy': sy})
    return finish(logo_frame(logo_matrix(scale=0.9, cy=C / 2 + 80), L))

# 04 — float + glossy shine + twinkling sparkles
SPARK = [(150, 300, 0.0, 34), (880, 330, 0.33, 44), (790, 700, 0.6, 30), (240, 690, 0.15, 38),
         (520, 250, 0.8, 26), (960, 560, 0.45, 22), (70, 520, 0.7, 24)]
def s04(t, i):
    fy = 14 * math.sin(2 * math.pi * t)
    rot = 1.6 * math.sin(2 * math.pi * t + 0.8)
    G = logo_matrix(scale=0.92, cy=C / 2 + fy, rot=rot)
    gl = -0.35 + 1.7 * seg(t, 0.12, 0.62)
    img = logo_frame(G, gl=gl)
    sp = blank(); d = ImageDraw.Draw(sp)
    for (x, y, ph, r) in SPARK:
        k = math.sin(math.pi * ((t * 2 + ph) % 1.0)) ** 2
        if k > 0.02:
            star(d, x, y, r * k * 1.3, YEL if r > 30 else WHITE, rot=60 * t)
            star(d, x, y, r * k * 0.55, WHITE, rot=60 * t)
    out = blank(); out.alpha_composite(img); out.alpha_composite(sp)
    return finish(out)

# 05 — 3D coin flip
def s05(t, i):
    u = seg(t, 0.15, 0.75)
    ang = 360 * ease_in_out(u) ** 1.0
    cx = math.cos(math.radians(ang))
    sx = abs(cx) if abs(cx) > 0.02 else 0.02
    hop = -70 * math.sin(math.pi * u)
    G = logo_matrix(scale=0.95, sx=sx, cy=C / 2 + hop)
    side = math.sin(math.radians(ang))
    img = logo_frame(G, depth=int(10 + 14 * abs(side)), angle=90 - 60 * side if abs(side) > 0.05 else 90)
    land = seg(t, 0.75, 0.95)
    if 0 < land < 1:
        s = 1 + 0.08 * math.sin(math.pi * land) * (1 - land)
        img2 = blank(); paste(img2, img, about(C / 2, C / 2 + 120, S(1 / s, s))); img = img2
    return finish(img)

# 06 — heartbeat with rings and hearts
HEARTS = [(-1, 0.0), (1, 0.2), (-0.5, 0.45), (0.6, 0.65), (0.0, 0.85)]
def beat(t):
    v = 0
    for c, a in ((0.0, 0.14), (0.17, 0.09)):
        x = (t - c)
        v += a * math.exp(-((x) / 0.045) ** 2)
    return v
def s06(t, i):
    tt = t * 2 % 1.0
    sc = 0.86 * (1 + beat(tt) + beat(tt - 1) + beat(tt + 1))
    out = blank(); d = ImageDraw.Draw(out)
    for k in range(2):
        rp = (tt - 0.05 - k * 0.17) % 1.0
        if rp < 0.7:
            r = 300 + rp * 420; a = int(150 * (1 - rp / 0.7))
            d.ellipse([C / 2 - r, C / 2 - r * 0.62, C / 2 + r, C / 2 + r * 0.62], outline=CYAN + (a,), width=14)
    hl = blank(); hd = ImageDraw.Draw(hl)
    for (xs, ph) in HEARTS:
        u = (t + ph) % 1.0
        x = C / 2 + xs * 380 + 30 * math.sin(u * 8)
        y = C - 60 - u * 900
        r = 46 * (1 - abs(u - 0.5) * 1.2)
        a = int(255 * math.sin(math.pi * u))
        heart(hd, x, y, max(r, 1), RED + (a,))
    out.alpha_composite(hl)
    out.alpha_composite(logo_frame(logo_matrix(scale=sc)))
    return finish(out)

# 07 — confetti burst
CONF_COLS = [RED, NAVY, CYAN, YEL, WHITE, (255, 120, 170)]
random.seed(7)
CONF = [dict(a=random.uniform(0, 2 * math.pi), v=random.uniform(420, 900), col=random.choice(CONF_COLS),
             w=random.uniform(16, 30), h=random.uniform(8, 16), spin=random.uniform(-900, 900),
             flip=random.uniform(4, 10), d=random.uniform(0, 0.08)) for _ in range(70)]
def s07(t, i):
    out = blank()
    cl = blank(); d = ImageDraw.Draw(cl)
    for p in CONF:
        u = t - p['d']
        if u <= 0: continue
        drag = (1 - math.exp(-4 * u)) / 4
        x = C / 2 + math.cos(p['a']) * p['v'] * drag * 1.2
        y = C / 2 + math.sin(p['a']) * p['v'] * drag * 0.9 + 520 * u * u
        if y > C + 40: continue
        w = p['w']; h = p['h'] * abs(math.cos(p['flip'] * u * 6))
        ang = math.radians(p['spin'] * u)
        pts = [(x + (dx * math.cos(ang) - dy * math.sin(ang)), y + (dx * math.sin(ang) + dy * math.cos(ang)))
               for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
        a = int(255 * (1 - seg(t, 0.75, 1.0)))
        d.polygon(pts, fill=p['col'] + (a,))
    out.alpha_composite(cl)
    pop = 1 + 0.16 * math.sin(math.pi * seg(t, 0.0, 0.12)) * 1 - 0.05 * math.sin(math.pi * seg(t, 0.12, 0.25))
    out.alpha_composite(logo_frame(logo_matrix(scale=0.9 * pop)))
    return finish(out)

# 08 — jelly wobble
def s08(t, i):
    k = math.sin(2 * math.pi * t * 2)
    sx, sy = 1 + 0.07 * k, 1 - 0.09 * k
    G = T(C / 2, C / 2 + 120) @ S(sx, sy) @ T(-C / 2, -C / 2 - 120) @ logo_matrix(scale=0.92)
    L = [{'rot': 4 * math.sin(2 * math.pi * (2 * t) - j * 0.6)} for j in range(NL)]
    return finish(logo_frame(G, L))

# 09 — dancing letters
def s09(t, i):
    L = []
    for k in range(NL):
        s = 1 if k % 2 == 0 else -1
        ph = 2 * math.pi * t * 3
        L.append({'rot': 10 * s * math.sin(ph), 'dy': -22 * abs(math.sin(ph + (0 if s > 0 else math.pi / 2))),
                  'sy': 1 + 0.05 * math.sin(2 * ph)})
    sway = 3 * math.sin(2 * math.pi * t * 1.5)
    return finish(logo_frame(logo_matrix(scale=0.9, rot=sway), L))

# 10.. — caption stickers
def caption_sticker(txt, col=RED, stroke=WHITE):
    tl = text_layer(txt, 210, fill=col, stroke=stroke, maxw=900)
    def fn(t, i):
        out = blank()
        L = []
        for k in range(NL):
            ph = 2 * math.pi * (t - k * 0.06)
            L.append({'dy': -18 * max(0, math.sin(ph))})
        lay = blank()
        draw_logo(lay, logo_matrix(scale=0.78, cy=330), L)
        # caption pop + wiggle
        u = seg(t, 0.06, 0.4)
        sc = ease_out_back(u, 2.6) if u < 1 else 1
        sc *= 1 - ease_in(seg(t, 0.9, 1.0)) * 0.0
        rot = -4 + 3 * math.sin(2 * math.pi * t * 2) if u >= 1 else -4
        if sc > 0.01:
            M = T(C / 2, 700) @ Rot(rot) @ S(sc) @ T(-tl.width / 2, -tl.height / 2)
            paste(lay, tl, M)
        out.alpha_composite(extrude(lay, depth=13))
        return finish(out)
    return fn

ALL = {
    '01_pop_in': s01, '02_wave': s02, '03_jump': s03, '04_shine': s04, '05_flip': s05,
    '06_heartbeat': s06, '07_confetti': s07, '08_jelly': s08, '09_dance': s09,
    '10_salom': caption_sticker('Salom!'),
    '11_rahmat': caption_sticker('Rahmat!', NAVY),
    '12_zor': caption_sticker("Zo'r!"),
    '13_mazali': caption_sticker('Mazali!', NAVY),
}

if __name__ == '__main__':
    names = sys.argv[1:] or list(ALL)
    if names and names[0] == 'preview':
        # contact sheet of mid frames
        names = sys.argv[2:] or list(ALL)
        ts = [0.1, 0.3, 0.5, 0.7]
        sheet = Image.new('RGBA', (256 * len(ts), 256 * len(names)), (235, 235, 235, 255))
        for r, n in enumerate(names):
            for c, tt in enumerate(ts):
                im = ALL[n](tt, int(tt * NF)).resize((256, 256), Image.LANCZOS)
                sheet.alpha_composite(im, (c * 256, r * 256))
        sheet.save('build/preview.png'); print('preview saved')
    else:
        for n in names:
            render(n, ALL[n])
