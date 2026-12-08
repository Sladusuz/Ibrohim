"""Sladus greeting stickers: animated candy text + emoji, Sladus logo at the bottom."""
import math, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from engine import *

FONT_T = os.path.join(os.path.dirname(__file__), 'fonts', 'LilitaOne.woff')
EMOJI = '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
def blank(): return Image.new('RGBA', (C, C), (0, 0, 0, 0))

def grad_fill(mask, top, bot, hi=0.35):
    """mask L -> RGBA with vertical gradient + glossy top highlight."""
    w, h = mask.size
    y = np.linspace(0, 1, h)[:, None]
    top, bot = np.array(top, float), np.array(bot, float)
    col = top[None, None] * (1 - y[..., None]) + bot[None, None] * y[..., None]
    col = np.repeat(col, w, 1)
    m = np.asarray(mask).astype(float) / 255
    # inner highlight: upper part of glyph lighter
    hl = np.clip(1 - y / 0.42, 0, 1) ** 1.5 * hi
    col = col + (255 - col) * hl[..., None]
    return Image.fromarray(np.dstack([col, m * 255]).clip(0, 255).astype(np.uint8), 'RGBA')

def lighten(c, k): return tuple(int(v + (255 - v) * k) for v in c)
def darken(c, k): return tuple(int(v * (1 - k)) for v in c)

class Word:
    """A line of text split into per-letter sprites (stroke + fill passes)."""
    def __init__(self, txt, size, color, stroke=26):
        f = ImageFont.truetype(FONT_T, size)
        self.chars = []
        asc, desc = f.getmetrics()
        pad = stroke + 6
        x = 0.0
        for k, ch in enumerate(txt):
            adv = f.getlength(txt[:k + 1]) - f.getlength(txt[:k])
            if ch != ' ':
                w = int(adv + 2 * pad + 20); h = asc + desc + 2 * pad
                m = Image.new('L', (w, h)); ImageDraw.Draw(m).text((pad, pad), ch, font=f, fill=255)
                st = Image.new('L', (w, h)); ImageDraw.Draw(st).text((pad, pad), ch, font=f, fill=255,
                                                                     stroke_width=stroke, stroke_fill=255)
                full = Image.new('RGBA', (w, h), WHITE + (0,)); full.putalpha(st)
                core = grad_fill(m, lighten(color, 0.12), darken(color, 0.18))
                self.chars.append(dict(full=full, core=core, x=x - pad, y=-asc - pad,
                                       anchor=(x + adv / 2, 0.0)))
            x += adv
        self.width = x
        self.asc = asc

    def draw(self, layer, cx, base_y, params, scale=1.0, rot=0.0, passes=(0, 1)):
        G = T(cx, base_y) @ Rot(rot) @ S(scale) @ T(-self.width / 2, 0)
        mats = []
        for k, c in enumerate(self.chars):
            p = params(k, len(self.chars)) if callable(params) else {}
            ax, ay = c['anchor']
            L = T(p.get('dx', 0), p.get('dy', 0)) @ about(ax, ay - self.asc * 0.35,
                                                          Rot(p.get('rot', 0)) @ S(p.get('sx', 1), p.get('sy', 1)))
            mats.append(G @ L @ T(c['x'], c['y']))
        return mats

def draw_words(layer, items):
    """items: list of (word, mats). Two passes so strokes never cover neighbouring fills."""
    for w, mats in items:
        for c, M in zip(w.chars, mats): paste(layer, c['full'], M)
    for w, mats in items:
        for c, M in zip(w.chars, mats): paste(layer, c['core'], M)

_EMO = {}
def emoji(ch, outline=12):
    if ch in _EMO: return _EMO[ch]
    f = ImageFont.truetype(EMOJI, 109)
    im = Image.new('RGBA', (180, 160), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((20, 10), ch, font=f, embedded_color=True)
    im = im.crop(im.getbbox())
    im = im.resize((im.width * 3, im.height * 3), Image.LANCZOS)
    pad = outline + 8
    big = Image.new('RGBA', (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0))
    big.alpha_composite(im, (pad, pad))
    a = big.getchannel('A').point(lambda v: 255 if v > 90 else 0)
    o = a.filter(ImageFilter.MaxFilter(2 * outline + 1)).filter(ImageFilter.GaussianBlur(1.2))
    res = Image.new('RGBA', big.size, WHITE + (0,)); res.putalpha(o)
    res.alpha_composite(big)
    _EMO[ch] = res
    return res

def put_emoji(layer, ch, cx, cy, size, rot=0.0, sx=1.0, sy=1.0, pivot=(0.5, 0.5)):
    e = emoji(ch)
    s = size / e.width
    px, py = e.width * pivot[0], e.height * pivot[1]
    M = T(cx, cy) @ Rot(rot) @ S(s * sx, s * sy) @ T(-px, -py)
    paste(layer, e, M)

def logo_bottom(layer, t, y=900, scale=0.5):
    G = logo_matrix(scale=scale, cy=y)
    draw_logo(layer, G)

def say_wave(t, start=0.04, step=0.035, dur=0.22, amp=0.28, lift=42):
    """per-letter 'speaking' pop: each letter pops in sequence, then an idle sway."""
    def fn(k, n):
        u = seg(t, start + k * step, start + k * step + dur)
        pop = math.sin(math.pi * u) * (1 - 0.3 * u) if 0 < u < 1 else 0
        idle = math.sin(2 * math.pi * (2 * t) - k * 0.55)
        return {'sx': 1 + amp * pop * 0.8, 'sy': 1 + amp * pop, 'dy': -lift * pop - 6 * idle,
                'rot': 7 * pop * (1 if k % 2 else -1) + 2.5 * idle}
    return fn

def compose(t, build, gl_at=(0.55, 0.85)):
    lay = blank()
    build(lay)
    g = seg(t, *gl_at)
    if 0 < g < 1:
        lay = gloss(lay, -0.3 + 1.6 * g, width=80, strength=0.55)
    return finish(extrude(lay, depth=14))

# ---------------- stickers ----------------
W_ASS = Word('Assalomu', 195, RED)
W_ALA = Word('alaykum!', 195, NAVY)
def g01(t, i):
    def build(lay):
        wave = 22 * math.sin(2 * math.pi * t * 3)          # hand waves 3x
        u = seg(t, 0.0, 0.18)
        pop = 1 + 0.25 * math.sin(math.pi * u) if u < 1 else 1
        put_emoji(lay, '👋', 540, 305, 225 * pop, rot=wave, pivot=(0.62, 0.92))
        items = [(W_ASS, W_ASS.draw(lay, C / 2, 530, say_wave(t), rot=-3)),
                 (W_ALA, W_ALA.draw(lay, C / 2, 715, say_wave(t, start=0.33), rot=-3))]
        draw_words(lay, items)
        logo_bottom(lay, t)
    return compose(t, build)

W_YAX = Word('Yaxshimisiz?', 150, RED)
def g02(t, i):
    def build(lay):
        bob = math.sin(2 * math.pi * t * 2)
        tilt = 10 * math.sin(2 * math.pi * t)
        sq = 1 + 0.06 * bob
        put_emoji(lay, '😊', C / 2, 285 - 18 * abs(bob), 300, rot=tilt, sx=1 / sq, sy=sq, pivot=(0.5, 0.95))
        # floating hearts around
        for k, (x0, ph) in enumerate([(200, 0.0), (830, 0.35), (260, 0.65), (790, 0.85)]):
            v = (t + ph) % 1.0
            sz = 95 * math.sin(math.pi * v)
            if sz > 8:
                put_emoji(lay, '💖' if k % 2 else '✨', x0 + 25 * math.sin(v * 6), 420 - 260 * v, sz, rot=15 * math.sin(v * 7))
        wf = say_wave(t, step=0.03)
        def params(k, n):
            p = wf(k, n)
            if k == n - 1:   # question mark bounces like it's asking
                p['rot'] = p.get('rot', 0) + 14 * math.sin(2 * math.pi * t * 2)
            return p
        draw_words(lay, [(W_YAX, W_YAX.draw(lay, C / 2, 655, params, rot=-3))])
        logo_bottom(lay, t)
    return compose(t, build)

W_RAH = Word('Rahmat!', 250, RED)
def g03(t, i):
    def build(lay):
        # hearts rising behind
        for k, (x0, ph) in enumerate([(260, 0.0), (760, 0.2), (380, 0.45), (660, 0.62), (520, 0.82)]):
            v = (t + ph) % 1.0
            sz = 110 * math.sin(math.pi * v) ** 0.7
            if sz > 8:
                put_emoji(lay, '❤️', x0 + 40 * math.sin(v * 7 + k), 470 - 380 * v, sz, rot=20 * math.sin(v * 5 + k))
        b = (t * 2) % 1.0
        beat = 1 + 0.12 * math.exp(-((b - 0.1) / 0.06) ** 2) + 0.07 * math.exp(-((b - 0.27) / 0.05) ** 2)
        put_emoji(lay, '🙏', C / 2, 300, 270 * beat, rot=4 * math.sin(2 * math.pi * t))
        draw_words(lay, [(W_RAH, W_RAH.draw(lay, C / 2, 690, say_wave(t, step=0.06, amp=0.2), rot=-4))])
        logo_bottom(lay, t)
    return compose(t, build)

ALLG = {'01_assalomu_alaykum': g01, '02_yaxshimisiz': g02, '03_rahmat': g03}

if __name__ == '__main__':
    if sys.argv[1:2] == ['preview']:
        ts = [0.0, 0.15, 0.3, 0.5, 0.75]
        names = list(ALLG)
        sh = Image.new('RGBA', (300 * len(ts), 300 * len(names)), (255, 255, 255, 255))
        for r, n in enumerate(names):
            for c, tt in enumerate(ts):
                sh.alpha_composite(ALLG[n](tt, 0).resize((300, 300), Image.LANCZOS), (c * 300, r * 300))
        sh.save('build/gpreview.png')
    else:
        for n in (sys.argv[1:] or ALLG):
            render(n, ALLG[n], outdir='salomlashish')
