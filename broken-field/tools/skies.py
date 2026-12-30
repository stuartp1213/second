"""Cuts the clouds out of three photographed skies, so that a level can put its own colours behind them.
python3 -I tools/skies.py DIR   where DIR holds Poly Haven's 4K HDRs (CC0, polyhaven.com):
kloofendal_48d_partly_cloudy_puresky, kloppenheim_06_puresky, overcast_soil_puresky. Needs numpy, scipy and pillow.
art/sky-*.jpg   all the way round, from the horizon up to 60 degrees. red: how much cloud, green: how light it is there."""
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, percentile_filter as rank
D, ART = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')

def hdr(path):
    b = open(path, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); h, w = [int(x) for x in b[i:j].split()[1::2]]; d = np.frombuffer(b, np.uint8, offset=j + 1); out = np.zeros((h // 2, w, 4), np.uint8); p = 0
    for y in range(h // 2):
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[p])
                if n > 128: out[y, x:x + n - 128, c] = d[p + 1]; x += n - 128; p += 2
                else: out[y, x:x + n, c] = d[p + 1:p + 1 + n]; x += n; p += n + 1
    return (out[..., :3] * np.ldexp(1.0, out[..., 3].astype(int) - 136)[..., None]).astype(np.float32)
round_ = lambda f, x, k: f(np.concatenate([x[:, -k:], x, x[:, :k]], 1))[:, k:-k]
def small(x, k=8): h, w = x.shape; return x[:h // k * k, :w // k * k].reshape(h // k, k, w // k, k).mean((1, 3))
def like(x, y): return np.asarray(Image.fromarray(x.astype(np.float32)).resize((y.shape[1], y.shape[0]), Image.BICUBIC))

for name, src in (('fair', 'kloofendal_48d_partly_cloudy_puresky'), ('evening', 'kloppenheim_06_puresky'), ('heavy', 'overcast_soil_puresky')):
    a = hdr(f'{D}/{src}.hdr')[341:]; lum = a @ np.array([.2, .7, .1], np.float32); r = a[..., 0] / np.maximum(a[..., 2], 1e-4)
    if name == 'heavy': c = np.ones_like(lum)
    else: # cloud is whiter than the clear sky round it; against the sun it may be darker instead
        wide = 61 if name == 'fair' else 41; clear = like(round_(lambda x: blur(rank(x, 6, size=(9, wide)), (4, 14)), small(r), 40), r); hi = float(np.percentile(r, 96)); c = np.clip((r - clear - .05) / np.maximum(hi - clear - .12, .12), 0, 1)
        if name == 'evening': base = like(round_(lambda x: blur(rank(x, 30, size=(9, 41)), (4, 14)), small(lum), 40), r); c = np.maximum(c, np.clip((base - lum) / base * 2.2 - .25, 0, 1))
        c = c * c * (3 - 2 * c)
    w = c + 1e-3; mean = round_(lambda x: blur(x, (8, 26)), small(np.minimum(lum, np.percentile(lum, 99.3)) * w), 100) / round_(lambda x: blur(x, (8, 26)), small(w), 100); L = np.clip(.5 + (lum / np.maximum(like(mean, r), 1e-4) - 1) * (1.5 if name == 'heavy' else .75), 0, 1)
    if name == 'fair': # the photo's own sun burnt a hole here; ours is elsewhere
        y, x = np.mgrid[:L.shape[0], :L.shape[1]]; hole = np.clip(1.6 - np.hypot((x - .594 * L.shape[1]) / 330, (y - 136) / 190), 0, 1); L = L * (1 - hole) + hole * (.62 + .3 * (blur(np.random.default_rng(3).normal(size=L.shape), 9) * 9))
    L = L * np.minimum(1, c * 6) + .5 * (1 - np.minimum(1, c * 6)); im = Image.fromarray((np.clip(np.dstack([c, L, np.zeros_like(c)]), 0, 1) * 255).astype(np.uint8)); im = im.resize((3072, 512), Image.LANCZOS); f = f'{ART}/sky-{name}.jpg'; im.save(f, quality=78, subsampling=0, optimize=True, progressive=True); print(name, os.path.getsize(f) // 1024, 'KB')
