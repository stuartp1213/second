"""Solid shapes under and over the cloth, as signed distances (negative inside), and the
mesh surgery that turns them into garments. x is mirrored, so everything is described once."""
import numpy as np
from man import aD, lD, SH, HP

hyp = lambda *a: np.sqrt(sum(q * q for q in a))
def smooth(a, b, v): u = np.clip((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def cone(p, a, b, ra, rb): a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; h = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - h[:, None] * d, axis=1) - (ra + (rb - ra) * h)
def egg(p, c, r): q = p - np.asarray(c, float); r = np.asarray(r, float); k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / r ** 2, axis=1); return np.where(k1 < 1e-9, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))
def brick(p, c, h, r): q = np.abs(p - np.asarray(c, float)) - np.asarray(h, float) + r; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def fold(p): q = np.array(p, float); q[:, 0] = np.abs(q[:, 0]); return q
arm = lambda t, z=0, o=0: SH + aD * t + np.array([-aD[1] * o, aD[0] * o, z])
leg = lambda t, z=0, o=0: HP + lD * t + np.array([-lD[1] * o, lD[0] * o, z])
armT = lambda p: (p - SH) @ aD
legT = lambda p: (p - HP) @ lD

def tube(p, rows):
    """A trunk given as rows of height, half width, half depth, how far back its middle sits."""
    rows = np.asarray(rows, float); y = p[:, 1]
    from scipy.interpolate import PchipInterpolator as I
    f = I(rows[:, 0], rows[:, 1:]); w, q, c = f(np.clip(y, rows[0, 0], rows[-1, 0])).T; x, z = p[:, 0], p[:, 2] - c; k0, k1 = hyp(x / w, z / q), hyp(x / w ** 2, z / q ** 2); return np.where(k1 < 1e-6, -np.minimum(w, q), k0 * (k0 - 1) / np.maximum(k1, 1e-9))

def pads(p):
    """Shoulder pads on a big man: chest and shoulder-blade plates, arches over the shoulders with a cup at the end."""
    p = fold(p); x, y, z = p.T
    d = tube(p, [[.0, .15, .118, .002], [.1, .153, .12, .001], [.18, .157, .123, 0], [.3, .176, .133, 0], [.4, .19, .137, .002], [.48, .19, .124, .008], [.7, .18, .108, .01]])
    d = smax(d, y - .505, .03)
    d = smin(d, egg(p, [.118, .29, .052], [.062, .14, .07]), .05)
    d = smin(d, egg(p, [.083, .395, -.088], [.096, .1, .06]), .035); d = smin(d, egg(p, [.088, .415, .08], [.106, .118, .066]), .04)
    d = smin(d, cone(p, [.03, .533, .01], [.2, .506, .004], .072, .072), .035)          # the arch from the neck out
    cap = egg(p, [.213, .49, .002], [.088, .08, .106]); cap = smin(cap, cone(p, arm(0), arm(.15), .078, .067), .03); cap = smax(cap, armT(p) - .16, .01); d = smin(d, cap, .032)
    d = smax(d, .078 - hyp(x, z * .95 + .012) - np.maximum(0, .56 - y) * 2.2, .012)
    return d

def sample(f, lo, hi, h):
    """Marching cubes over a box, a slab at a time."""
    from skimage.measure import marching_cubes
    ax = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]; X, Y, Z = np.meshgrid(*ax, indexing='ij'); P = np.c_[X.ravel(), Y.ravel(), Z.ravel()]; v = np.concatenate([f(P[i:i + 400000]) for i in range(0, len(P), 400000)]).reshape(X.shape)
    V, F, _, _ = marching_cubes(v, 0, spacing=(h, h, h)); return V + np.asarray(lo), F.copy()

def clip(V, F, s):
    """Keeps the part of a triangle mesh where s < 0, with a clean edge where it crosses zero."""
    V, F, s = np.asarray(V, float), np.asarray(F, int), np.asarray(s, float); ins = s < 0; n = ins[F].sum(1); out = [F[n == 3]]; new, cut = [], {}
    def mid(a, b):
        k = (a, b) if a < b else (b, a)
        if k not in cut: t = s[a] / (s[a] - s[b]); cut[k] = len(V) + len(new); new.append(V[a] + (V[b] - V[a]) * t)
        return cut[k]
    more = []
    for f in F[(n == 1) | (n == 2)]:
        q = [int(i) for i in f]
        if ins[q].sum() == 1:
            while not ins[q[0]]: q = q[1:] + q[:1]
            more.append((q[0], mid(q[0], q[1]), mid(q[0], q[2])))
        else:
            while ins[q[0]]: q = q[1:] + q[:1]
            a, b = mid(q[0], q[1]), mid(q[0], q[2]); more += [(q[1], q[2], b), (q[1], b, a)]
    return tidy(np.vstack([V, new]) if new else V, np.vstack([out[0], more]) if more else out[0])

def tidy(V, F):
    F = np.asarray(F, int); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]; u, i = np.unique(F, return_inverse=True); return np.asarray(V)[u], i.reshape(F.shape)
def edges(F): e = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); return np.unique(e, axis=0, return_counts=True)
def rim(F): e, n = edges(F); return np.unique(e[n == 1])
def relax(V, F, k=.5, n=5, hold=None):
    e, _ = edges(F); m = np.ones(len(V)); V = V.copy()
    if hold is not None: m[hold] = 0
    for _ in range(n):
        a = np.zeros_like(V); c = np.zeros(len(V)); np.add.at(a, e[:, 0], V[e[:, 1]]); np.add.at(a, e[:, 1], V[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); V += (k * m)[:, None] * (a / np.maximum(c, 1)[:, None] - V)
    return V
def normals(V, F): n = np.zeros_like(V); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); [np.add.at(n, F[:, i], f) for i in range(3)]; l = np.linalg.norm(n, axis=1); n[l < 1e-12] = [0, 1, 0]; return n / np.where(l < 1e-12, 1, l)[:, None]

def rbox(u, v, a, b, r): x, y = np.abs(u) - a + r, np.abs(v) - b + r; return hyp(np.maximum(x, 0), np.maximum(y, 0)) + np.minimum(np.maximum(x, y), 0) - r
def limb(p):
    """Along the leg, outward across it, front to back."""
    q = fold(p); return legT(q), (q - HP) @ np.array([-lD[1], lD[0], 0]), q[:, 2]
def guards(p):
    """How far the thigh and knee pads push the trousers out, with ridges moulded into them."""
    t, o, z = limb(p); f = smooth(.0, -.02, z); a = rbox(o - .006, t - .205, .052, .1, .04); b = rbox(o, t - .452, .044, .054, .034); r = np.zeros(len(p))
    for i in range(3): r += .0035 * smooth(.004, -.003, rbox(o - .006, t - .16 - .045 * i + .12 * (o - .006), .031, .005, .005))
    r2 = .003 * smooth(.004, -.003, rbox(o, t - .435, .024, .004, .004)) + .003 * smooth(.004, -.003, rbox(o, t - .468, .02, .004, .004))
    return f * (.02 * smooth(.005, -.008, a) + 1.25 * r + .017 * smooth(.006, -.01, b) + 1.2 * r2)

def hem(V, F, n=12):
    """Runs a smooth line along every open edge, instead of the saw the cutting left."""
    e, c = edges(F); e = e[c == 1]; V = V.copy(); nb = {}; [(nb.setdefault(a, []).append(b), nb.setdefault(b, []).append(a)) for a, b in e]; i = np.array([k for k in nb if len(nb[k]) == 2]); a, b = np.array([nb[k] for k in i]).T
    for _ in range(n): V[i] += .5 * ((V[a] + V[b]) / 2 - V[i])
    return V
