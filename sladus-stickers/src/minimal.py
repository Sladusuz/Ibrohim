"""Sladus minimal phrase stickers: flat serif text, thin line icon, small logo below. No decorations."""
import math, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from engine import C, NF, render, draw_logo, logo_matrix, seg, ease_out, ease_in_out, finish

FONT = os.path.join(os.path.dirname(__file__), 'fonts', 'PTSerif-Bold.woff')
INK = (60, 50, 135)          # Sladus navy
def blank(): return Image.new('RGBA', (C, C), (0, 0, 0, 0))

def text_block(lines, y_center, gap=1.12):
    """lines: [(text, size)] centred. Returns RGBA layer and bbox (y0,y1)."""
    lay = blank(); d = ImageDraw.Draw(lay)
    metrics = []
    for txt, size in lines:
        f = ImageFont.truetype(FONT, size)
        l, t, r, b = d.textbbox((0, 0), txt, font=f)
        metrics.append((txt, f, l, t, r, b, size))
    total = sum(m[6] * gap for m in metrics)
    y = y_center - total / 2
    for txt, f, l, t, r, b, size in metrics:
        d.text(((C - (r - l)) / 2 - l, y + (size * gap - size) / 2), txt, font=f, fill=INK + (255,))
        y += size * gap
    a = np.asarray(lay)[..., 3]
    ys = np.nonzero(a.max(1))[0]; xs = np.nonzero(a.max(0))[0]
    return lay, (xs.min(), xs.max(), ys.min(), ys.max())

def reveal(layer, bbox, u, feather=90):
    """soft left-to-right write-on reveal, u in [0,1]."""
    if u >= 1: return layer
    x0, x1 = bbox[0] - feather, bbox[1] + feather
    edge = x0 + (x1 - x0) * u
    xx = np.arange(C, dtype=np.float32)
    m = np.clip((edge - xx) / feather + 0.5, 0, 1)[None, :]
    arr = np.asarray(layer).astype(np.float32)
    arr[..., 3] *= m
    return Image.fromarray(arr.astype(np.uint8), 'RGBA')

def fade(layer, k):
    if k >= 1: return layer
    arr = np.asarray(layer).astype(np.float32); arr[..., 3] *= k
    return Image.fromarray(arr.astype(np.uint8), 'RGBA')

def stroke_path(d, pts, w, col=INK):
    for p, q in zip(pts, pts[1:]):
        d.line([p, q], fill=col + (255,), width=w)
    for p in pts:
        d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=col + (255,))

def arc_pts(cx, cy, rx, ry, a0, a1, frac, n=80):
    m = max(2, int(n * frac))
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * frac * i / (m - 1))),
             cy + ry * math.sin(math.radians(a0 + (a1 - a0) * frac * i / (m - 1)))) for i in range(m)]

def logo_small(layer, y):
    draw_logo(layer, logo_matrix(scale=0.3, cy=y))

def timeline(t):
    """write-on 0..0.4, hold, gentle fade-out 0.9..1 (first frames fade back in)."""
    u = ease_in_out(seg(t, 0.02, 0.42))
    k = 1 - ease_in_out(seg(t, 0.92, 1.0))
    return u, k

# ---- stickers ----
def phrase(lines, y, logo_y, icon=None):
    txt, bb = text_block(lines, y)
    def fn(t, i):
        u, k = timeline(t)
        out = blank()
        if icon: icon(out, t, bb)
        out.alpha_composite(fade(reveal(txt, bb, u), k))
        logo_small(out, logo_y)
        return finish(out)
    return fn

def smile_icon(out, t, bb):
    """smile arc under the text that draws itself."""
    d = ImageDraw.Draw(out)
    f = ease_out(seg(t, 0.35, 0.65))
    k = 1 - ease_in_out(seg(t, 0.92, 1.0))
    if f > 0.01:
        pts = arc_pts(C / 2, bb[3] + 30, 120, 70, 20, 160, f)
        lay = blank(); stroke_path(ImageDraw.Draw(lay), pts, 14)
        out.alpha_composite(fade(lay, k))

def typewriter(txt, size, y, logo_y):
    f = ImageFont.truetype(FONT, size)
    d0 = ImageDraw.Draw(blank())
    l, t_, r, b = d0.textbbox((0, 0), txt, font=f)
    x0 = (C - (r - l)) / 2 - l
    n = len(txt)
    def fn(t, i):
        out = blank()
        u = seg(t, 0.03, 0.55)
        shown = int(round(u * n))
        k = 1 - ease_in_out(seg(t, 0.92, 1.0))
        lay = blank(); d = ImageDraw.Draw(lay)
        d.text((x0, y - size / 2), txt[:shown], font=f, fill=INK + (255,))
        out.alpha_composite(fade(lay, k))
        logo_small(out, logo_y)
        return finish(out)
    return fn

STICKERS = {
    '01_assalomu_alaykum': phrase([('Assalomu', 150), ('alaykum', 150), (' ', 26),
                                   ('va rohmatullohi va barokatuh', 54)], 470, 790),
    '02_yaxshimisiz': phrase([('Yaxshimisiz?', 140)], 430, 790, icon=smile_icon),
    '03_rahmat': phrase([('Rahmat', 190)], 470, 700),
    '04_telefon': typewriter('+998 99 880 99 90', 100, 470, 640),
}

if __name__ == '__main__':
    if sys.argv[1:2] == ['preview']:
        ts = [0.1, 0.25, 0.5, 0.8]
        sh = Image.new('RGBA', (300 * len(ts), 300 * len(STICKERS)), (255, 255, 255, 255))
        for r, n in enumerate(STICKERS):
            for c, tt in enumerate(ts):
                sh.alpha_composite(STICKERS[n](tt, 0).resize((300, 300), Image.LANCZOS), (c * 300, r * 300))
        d = ImageDraw.Draw(sh)
        for x in range(1, len(ts)): d.line([(x * 300, 0), (x * 300, sh.height)], fill=(220, 220, 220, 255))
        sh.save('build/mpreview.png')
    else:
        for n in (sys.argv[1:] or STICKERS):
            render(n, STICKERS[n], outdir='minimal')
