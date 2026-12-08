"""Rendering engine for Sladus animated Telegram stickers (512x512 VP9 WebM, alpha)."""
import math, os, pickle, subprocess, shutil, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

C = 1024                 # supersampled canvas
OUT = 512
FPS = 30
NF = 90                  # 3.0 s
SS = 0.5                 # sprite scale (source px -> canvas px)

RED = (227, 32, 37)
NAVY = (60, 50, 135)
DEEP = (30, 22, 84)
CYAN = (14, 195, 255)
YEL = (255, 205, 40)
WHITE = (255, 255, 255)
FONT = '/usr/share/fonts/opentype/inter/Inter-Black.otf'

with open(os.path.join(os.path.dirname(__file__), 'sprites.pkl'), 'rb') as f:
    _SP, (LOGO_W, LOGO_H) = pickle.load(f)

def _prep():
    out = []
    for s in _SP:
        full = s['full'].resize((round(s['full'].width * SS), round(s['full'].height * SS)), Image.LANCZOS)
        core = s['core'].resize(full.size, Image.LANCZOS)
        out.append(dict(name=s['name'], full=full, core=core,
                        off=(s['off'][0] * SS, s['off'][1] * SS),
                        anchor=(s['anchor'][0] * SS, s['anchor'][1] * SS)))
    return out
SPR = _prep()
LW, LH = LOGO_W * SS, LOGO_H * SS       # 907 x 240
N_LET = 6                               # S l a d u s (+ reg)

# ---------- math ----------
def T(dx, dy):
    return np.array([[1, 0, dx], [0, 1, dy], [0, 0, 1.0]])
def S(sx, sy=None):
    sy = sx if sy is None else sy
    return np.array([[sx, 0, 0], [0, sy, 0], [0, 0, 1.0]])
def Rot(deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])
def about(px, py, M):
    return T(px, py) @ M @ T(-px, -py)

def ease_out_back(t, k=1.70158):
    t -= 1; return t * t * ((k + 1) * t + k) + 1
def ease_in_out(t):
    return 0.5 - 0.5 * math.cos(math.pi * max(0, min(1, t)))
def ease_out(t):
    t = max(0, min(1, t)); return 1 - (1 - t) ** 3
def ease_in(t):
    t = max(0, min(1, t)); return t ** 3
def elastic(t, p=0.35):
    t = max(0, min(1, t))
    if t in (0, 1): return t
    return 2 ** (-10 * t) * math.sin((t - p / 4) * 2 * math.pi / p) + 1
def clamp01(x): return max(0.0, min(1.0, x))
def seg(t, a, b): return clamp01((t - a) / (b - a))

def paste(dst, src, M):
    """alpha-composite src onto dst with affine M (src px -> dst px)."""
    if abs(np.linalg.det(M[:2, :2])) < 1e-6:
        return
    inv = np.linalg.inv(M)
    w = src.transform(dst.size, Image.AFFINE, data=tuple(inv[:2].ravel()), resample=Image.BICUBIC)
    dst.alpha_composite(w)

def logo_matrix(cx=C / 2, cy=C / 2, scale=0.98, rot=0.0, sx=1.0, sy=1.0, pivot=None):
    """Global matrix: logo-space (centered on its own centre) -> canvas."""
    px, py = pivot if pivot else (LW / 2, LH / 2)
    return T(cx, cy) @ Rot(rot) @ S(scale * sx, scale * sy) @ T(-px, -py)

def draw_logo(canvas, G, letters=None, reg=None):
    """letters: list of 7 dicts {dx,dy,sx,sy,rot,a} applied about each letter's anchor."""
    mats = []
    for i, sp in enumerate(SPR):
        p = (letters[i] if letters and i < len(letters) else {}) or {}
        if p.get('hide'):
            mats.append(None); continue
        ax, ay = sp['anchor']
        L = T(p.get('dx', 0), p.get('dy', 0)) @ about(ax, ay, Rot(p.get('rot', 0)) @ S(p.get('sx', 1), p.get('sy', 1)))
        mats.append(G @ L @ T(*sp['off']))
    order = list(range(len(SPR)))
    for i in order:
        if mats[i] is not None: paste(canvas, SPR[i]['full'], mats[i])
    for i in order:
        if mats[i] is not None: paste(canvas, SPR[i]['core'], mats[i])

# ---------- post effects ----------
def extrude(layer, depth=14, color=DEEP, shadow=True, angle=90):
    """3D candy extrusion + soft drop shadow under a RGBA layer."""
    a = np.asarray(layer)[..., 3].astype(np.float32) / 255.0
    if a.max() == 0:
        return layer
    ext = np.zeros_like(a)
    dx, dy = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    for k in range(1, depth + 1):
        sh = np.roll(np.roll(a, int(round(k * dy)), 0), int(round(k * dx)), 1)
        ext = np.maximum(ext, sh)
    out = Image.new('RGBA', layer.size, (0, 0, 0, 0))
    if shadow:
        sa = np.roll(a, depth + 14, 0)
        sa = np.maximum(sa, ext)
        sh = Image.fromarray((sa * 255 * 0.32).astype(np.uint8)).filter(ImageFilter.GaussianBlur(16))
        sl = Image.new('RGBA', layer.size, (10, 8, 40, 0)); sl.putalpha(sh)
        out.alpha_composite(sl)
    el = Image.new('RGBA', layer.size, color + (0,))
    el.putalpha(Image.fromarray((ext * 255).astype(np.uint8)))
    out.alpha_composite(el)
    out.alpha_composite(layer)
    return out

def gloss(layer, pos, width=90, strength=0.75, angle=20):
    """diagonal shine sweep clipped to layer's alpha. pos in [-0.3,1.3] across canvas."""
    w, h = layer.size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t = math.tan(math.radians(angle))
    u = xx + yy * t
    c = pos * (w + h * t)
    band = np.exp(-((u - c) / width) ** 2) * strength
    arr = np.asarray(layer).astype(np.float32)
    rgb = arr[..., :3] + (255 - arr[..., :3]) * band[..., None]
    arr[..., :3] = rgb
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA')

def star(draw, cx, cy, r, color, rot=0.0, k=0.28):
    """4-point sparkle."""
    pts = []
    for i in range(8):
        ang = math.radians(rot + i * 45)
        rr = r if i % 2 == 0 else r * k
        pts.append((cx + rr * math.sin(ang), cy - rr * math.cos(ang)))
    draw.polygon(pts, fill=color)

def heart(draw, cx, cy, r, color):
    pts = []
    for i in range(60):
        t = 2 * math.pi * i / 60
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * r / 16, cy - y * r / 16))
    draw.polygon(pts, fill=color)

def text_layer(txt, size, fill=RED, stroke=WHITE, sw=None, maxw=None):
    f = ImageFont.truetype(FONT, size)
    sw = sw or max(6, size // 7)
    d = ImageDraw.Draw(Image.new('RGBA', (1, 1)))
    l, t, r, b = d.textbbox((0, 0), txt, font=f, stroke_width=sw)
    im = Image.new('RGBA', (r - l + 8, b - t + 8), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((4 - l, 4 - t), txt, font=f, fill=fill, stroke_width=sw, stroke_fill=stroke)
    if maxw and im.width > maxw:
        return text_layer(txt, int(size * maxw / im.width), fill, stroke, None, None)
    return im

# ---------- output ----------
def finish(canvas):
    return canvas.resize((OUT, OUT), Image.LANCZOS)

def render(name, frame_fn, outdir='stickers', nf=NF, fps=FPS, size=OUT, maxkb=250, frames_only=False):
    tmp = os.path.join('build', name)
    shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp)
    os.makedirs(outdir, exist_ok=True)
    for i in range(nf):
        im = frame_fn(i / nf, i)
        if im.size != (size, size):
            im = im.resize((size, size), Image.LANCZOS)
        im.save(os.path.join(tmp, f'{i:03d}.png'))
    out = os.path.join(outdir, f'{name}.webm')
    if frames_only:
        return tmp
    encode(tmp, out, fps, maxkb)
    return tmp

def encode(tmp, out, fps=FPS, maxkb=250):
    """2-pass VP9 with alpha, highest bitrate that fits Telegram's 256 KB limit."""
    kbps = int(maxkb * 8 / 3.0 * 0.97)
    for _ in range(6):
        base = ['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps), '-i', os.path.join(tmp, '%03d.png'),
                '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', f'{kbps}k', '-maxrate', f'{int(kbps*1.3)}k',
                '-deadline', 'good', '-cpu-used', '0', '-row-mt', '1', '-auto-alt-ref', '0', '-an',
                '-passlogfile', os.path.join(tmp, 'pass')]
        subprocess.run(base + ['-pass', '1', '-f', 'webm', '/dev/null'], check=True)
        subprocess.run(base + ['-pass', '2', out], check=True)
        kb = os.path.getsize(out) / 1024
        if kb <= maxkb: break
        kbps = int(kbps * maxkb / kb * 0.95)
    print(f'{os.path.basename(out)}: {kb:.0f} KB @ {kbps} kbps')
