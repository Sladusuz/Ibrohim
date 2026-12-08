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
