"""Premium post-styling applied to a flat INK-coloured frame (1024 RGBA)."""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

def _a(im): return np.asarray(im).astype(np.float32)

def premium(frame, top=(92, 82, 178), bot=(30, 22, 92), shadow=0.28):
    """B: rich navy gradient per glyph height, embossed top highlight, soft realistic shadow."""
    arr = _a(frame); a = arr[..., 3] / 255
    ink = (np.abs(arr[..., 0] - 60) < 40) & (np.abs(arr[..., 2] - 135) < 50) & (arr[..., 1] < 110)
    m = a * ink
    # local vertical position inside each glyph run (column-wise distance from top edge)
    solid = m > 0.5
    dt_top = nd.distance_transform_edt(np.vstack([np.zeros((1, solid.shape[1]), bool), solid])[1:] )
    # gradient: use distance from top edge within stroke + global y blend
    ys = np.linspace(0, 1, arr.shape[0])[:, None]
    lab, n = nd.label(nd.binary_dilation(solid, iterations=6))
    objs = nd.find_objects(lab)
    g = np.zeros(solid.shape, np.float32)
    for i, sl in enumerate(objs):
        if sl is None: continue
        y0, y1 = sl[0].start, sl[0].stop
        yy = np.linspace(0, 1, y1 - y0)[:, None]
        reg = lab[sl] == i + 1
        g[sl][reg] = np.broadcast_to(yy, reg.shape)[reg]
    col = np.array(top)[None, None] * (1 - g[..., None]) + np.array(bot)[None, None] * g[..., None]
    # emboss highlight: top edges lighter
    up = np.roll(m, 3, 0)
    edge = np.clip(m - up, 0, 1)
    col = col + (255 - col) * (edge[..., None] * 0.45)
    rgb = np.where(ink[..., None], col, arr[..., :3])
    out = np.dstack([rgb, arr[..., 3]])
    img = Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')
    # soft shadow
    sh = Image.fromarray((a * 255 * shadow).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))
    sh = sh.transform(sh.size, Image.AFFINE, (1, 0, 0, 0, 1, -8))
    base = Image.new('RGBA', frame.size, (20, 14, 60, 0)); base.putalpha(sh)
    base.alpha_composite(img)
    return base

def realistic(frame, depth=9):
    """C: 3D extruded glossy letters with ground shadow."""
    p = premium(frame, top=(110, 100, 200), bot=(40, 30, 110), shadow=0)
    arr = _a(frame); a = arr[..., 3] / 255
    ext = np.zeros_like(a)
    for k in range(1, depth + 1): ext = np.maximum(ext, np.roll(a, k, 0))
    # gloss: upper 45% of each glyph lighter
    lay = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    sh = Image.fromarray((np.roll(np.maximum(a, ext), 10, 0) * 255 * 0.35).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))
    s = Image.new('RGBA', frame.size, (10, 8, 40, 0)); s.putalpha(sh); lay.alpha_composite(s)
    e = Image.new('RGBA', frame.size, (22, 16, 64, 0)); e.putalpha(Image.fromarray((ext * 255).astype(np.uint8))); lay.alpha_composite(e)
    lay.alpha_composite(p)
    return lay

def soft_shadow(layer, op=0.3, blur=10, dy=10):
    a = layer.getchannel('A')
    sh = a.point(lambda v: int(v * op)).filter(ImageFilter.GaussianBlur(blur))
    sh = sh.transform(sh.size, Image.AFFINE, (1, 0, 0, 0, 1, -dy))
    out = Image.new('RGBA', layer.size, (15, 10, 50, 0)); out.putalpha(sh)
    out.alpha_composite(layer)
    return out

GOLD_STOPS = [(0.00, (255, 241, 186)), (0.22, (240, 200, 95)), (0.45, (196, 142, 38)),
              (0.55, (232, 186, 74)), (0.75, (170, 115, 25)), (1.00, (120, 76, 12))]

def _grad(g, stops):
    out = np.zeros(g.shape + (3,), np.float32)
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        m = (g >= p0) & (g <= p1)
        k = ((g - p0) / (p1 - p0))[..., None]
        out[m] = (np.array(c0) * (1 - k) + np.array(c1) * k)[m]
    return out

def gold(frame, shadow=0.32):
    """metallic gold: multi-stop gradient per glyph run, crisp dark rim, top highlight, soft shadow."""
    arr = _a(frame); a = arr[..., 3] / 255
    ink = (np.abs(arr[..., 0] - 60) < 40) & (np.abs(arr[..., 2] - 135) < 50) & (arr[..., 1] < 110)
    m = a * ink
    solid = m > 0.4
    lab, n = nd.label(nd.binary_dilation(solid, iterations=6))
    g = np.zeros(solid.shape, np.float32)
    for i, sl in enumerate(nd.find_objects(lab)):
        if sl is None: continue
        y0, y1 = sl[0].start, sl[0].stop
        yy = np.linspace(0, 1, y1 - y0)[:, None]
        reg = lab[sl] == i + 1
        g[sl][reg] = np.broadcast_to(yy, reg.shape)[reg]
    col = _grad(g, GOLD_STOPS)
    # inner edge darkening (bevel rim) and top-edge highlight
    inner = nd.distance_transform_edt(solid)
    rim = np.clip(1 - inner / 3.5, 0, 1) * 0.35
    col = col * (1 - rim[..., None])
    edge = np.clip(m - np.roll(m, 3, 0), 0, 1)
    col = col + (255 - col) * (edge[..., None] * 0.55)
    rgb = np.where(ink[..., None], col, arr[..., :3])
    img = Image.fromarray(np.dstack([rgb, arr[..., 3]]).clip(0, 255).astype(np.uint8), 'RGBA')
    sh = Image.fromarray((a * 255 * shadow).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))
    sh = sh.transform(sh.size, Image.AFFINE, (1, 0, 0, 0, 1, -7))
    base = Image.new('RGBA', frame.size, (70, 40, 5, 0)); base.putalpha(sh)
    base.alpha_composite(img)
    return base
