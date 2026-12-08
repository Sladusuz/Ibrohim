"""Split the Sladus logo into per-letter sprites (each with its own white outline)."""
from PIL import Image
import numpy as np
from scipy import ndimage as nd

SRC = 'src/sladus_logo.png'
R_OUT = 42      # outline radius in source px
GROUPS = ['S', 'l', 'a', 'd', 'u', 's', 'reg']

def build():
    a = np.array(Image.open(SRC)).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3] / 255.0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    fill = (al > 0.5) & ~((r > 180) & (g > 180) & (b > 180))
    lab, n = nd.label(fill)
    sizes = nd.sum(fill, lab, range(1, n + 1))
    big = [i + 1 for i, s in enumerate(sizes) if s > 20000]
    # order big comps left->right
    big.sort(key=lambda k: nd.find_objects((lab == k).astype(int))[0][1].start)
    assert len(big) == 6, big
    core = np.zeros(lab.shape, np.int32)
    for gi, k in enumerate(big):
        core[lab == k] = gi + 1
    # registered mark: largest remaining comp on the right
    rest = [i + 1 for i, s in enumerate(sizes) if 300 < s <= 20000]
    regmask = np.zeros_like(fill)
    for k in rest:
        regmask |= lab == k
    regmask = nd.binary_fill_holes(nd.binary_closing(regmask, iterations=3))
    core[regmask] = 7
    _, (iy, ix) = nd.distance_transform_edt(core == 0, return_indices=True)
    vor = core[iy, ix]
    sprites = []
    for gi in range(1, 8):
        m = core == gi
        dist = nd.distance_transform_edt(~m)
        synth = np.clip(R_OUT - dist + 0.5, 0, 1)
        own = (vor == gi).astype(np.float32)
        alpha_full = al * np.maximum(own, synth)
        col = np.where(own[..., None] > 0, rgb, 255.0)
        full = np.dstack([col, alpha_full * 255])
        core_a = al * np.clip(5.5 - dist, 0, 1)
        corei = np.dstack([rgb, core_a * 255])
        ys, xs = np.nonzero(alpha_full > 0.01)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        fy, fx = np.nonzero(m)
        anchor = ((fx.min() + fx.max()) / 2.0, float(fy.max()))
        sprites.append(dict(
            name=GROUPS[gi - 1],
            full=Image.fromarray(full[y0:y1, x0:x1].astype(np.uint8), 'RGBA'),
            core=Image.fromarray(corei[y0:y1, x0:x1].astype(np.uint8), 'RGBA'),
            off=(x0, y0), anchor=anchor))
    return sprites, (a.shape[1], a.shape[0])

if __name__ == '__main__':
    import pickle
    sp, size = build()
    with open('src/sprites.pkl', 'wb') as f:
        pickle.dump((sp, size), f)
    for s in sp:
        print(s['name'], s['off'], s['full'].size, s['anchor'])
