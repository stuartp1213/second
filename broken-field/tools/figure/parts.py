"""Everything on him that does not hang: helmet, cage, boots, gloves, socks, belt, bare arms,
head and hair, each as a finely detailed mesh. python parts.py DATA OUT part..."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy, numpy as np
import scene as S, forms as K, man
from forms import smin, smax, cone, egg, brick, smooth, rbox, hyp, fold, arm, leg, armT, legT, limb
from man import HP, SH, aD, lD

UNDER, WRIST, SOCK = .262, .552, .715
FOOT = HP + lD * .86; SOLE = FOOT[1] - .09

# How the hands are held: thumb to little finger, three bends and a spread, in degrees.
HANDS = {'easy': [(12, 10, 14, 0), (24, 34, 22, 3), (28, 38, 24, 1), (32, 40, 26, -2), (36, 42, 28, -6)],
         'grip': [(10, 14, 16, -14), (20, 26, 20, 9), (22, 28, 22, 3), (24, 28, 22, -4), (24, 28, 22, -12)],
         'open': [(-14, -6, 0, -10), (-8, 4, 4, 9), (-8, 4, 4, 2), (-8, 5, 5, -5), (-6, 6, 6, -13)]}

def crisp(V, F, k=.5, n=20):
    """Deepens the forms that are there: what stands out stands out more."""
    return V + k * (V - K.relax(V, F, .5, n, K.rim(F)))

def flesh(m, keep, sub=2, P=None):
    """Part of the man as a fine triangle mesh, and the same points before the fingers were bent."""
    S.clear(); F = [f for f in m.groups['body'] if keep(m.P[f].mean(0))]; o = S.put('b', m.P, F); S.do(o, 'SUBSURF', levels=sub); S.do(o, 'TRIANGULATE'); V, F_ = S.verts(o), np.array(S.faces(o)); U, T = K.tidy(V, F_)
    if P is None: return U, T, U
    S.clear(); o = S.put('b', P, F); S.do(o, 'SUBSURF', levels=sub); S.do(o, 'TRIANGULATE'); W, T2 = K.tidy(S.verts(o), np.array(S.faces(o))); assert len(W) == len(U); return W, T, U

def onarm(c): q = fold(c[None])[0]; return abs((q - SH) @ np.array([-aD[1], aD[0], 0])) < .17  # not the outside of a leg
def arms(m):
    V, F, _ = flesh(m, lambda c: abs(c[0]) > .2 and onarm(c) and .03 < armT(fold(c[None]))[0] < .63, 3); V = crisp(V, F, .9, 60); t = armT(fold(V)); x = V[:, 0]; n = K.normals(V, F)
    lift = .0032 * smooth(UNDER + .003, UNDER - .003, t) + .0012 * smooth(UNDER + .001, UNDER - .002, t) * smooth(UNDER - .02, UNDER - .016, t)
    turn = (t + V[:, 2] * .3 + .1 * x) * 58; ln = np.abs(turn % 1 - .5); band = lambda a, b, e=.002: smooth(a - e, a + e, t) * smooth(b + e, b - e, t)
    lift += np.where(x < 0, band(.44, .522) * (.0016 + .0014 * smooth(0, .12, ln)), band(.462, .514, .004) * (.0046 + .0006 * np.sin(t * 1100))); return clip(V + n * lift[:, None], F, t - .6)
def clip(V, F, s): return K.clip(V, F, s)

BALLS = {'grip': ('ball', .56, .121, 13), 'gripr': ('egg', .575, .121, 6), 'grips': ('sphere', .64, .132, 0)}
def ball(p, kind, c, ax):
    u = (p - c) @ ax; r = np.linalg.norm(p - c - u[:, None] * ax, axis=1)
    if kind == 'sphere': return np.linalg.norm(p - c, axis=1) - .104
    h, R, a, b = (.15, .086, 2.1, .72) if kind == 'ball' else (.148, .098, 2.2, .5); k = np.clip(np.abs(u) / h, 0, 1); w = R * (1 - k ** a) ** b; return np.where(np.abs(u) < h, (r - w) * np.where(k > .85, .6, .9), np.maximum(np.abs(u) - h, 0) + r * .5)
def tucked(how, side):
    """Where the ball sits against the forearm, in the rest pose: its middle and its long axis."""
    kind, t, o, tilt = BALLS[how]; a = np.radians(tilt); f = np.array([1 if side == 'r' else -1, 1, 1]); out = np.array([-aD[1], aD[0], 0]); return kind, (arm(t, -.004) - out * o) * f, (aD * np.cos(a) + out * np.sin(a)) * f
def glove(m, side, how):
    s = 1 if side == 'r' else -1; P = m.grasp(side, lambda p: ball(p, *tucked(how, side))) if how in BALLS else m.fingers(m.P, side, HANDS[how]); V, F, U = flesh(m, lambda c: c[0] * s > .2 and onarm(c) and armT(fold(c[None]))[0] > .5, 3, P); q = fold(U); t = armT(q); o = (q - SH) @ np.array([-aD[1], aD[0], 0]); n = K.normals(V, F)
    lift = np.full(len(V), .0016) + .0016 * smooth(.612, .604, t) + .0026 * smooth(.586, .583, t) * smooth(.558, .561, t) + .0022 * smooth(.553, .5505, t)  # cuff, strap and a rolled edge
    for i in range(2, 6): k = np.array(m.F[side][i - 1][0]) * [s, 1, 1]; lift += .0016 * smooth(.0125, .006, np.linalg.norm((q - k) * [1, 1, 1], axis=1)) * (o > 0)  # knuckle pads
    V = V + n * lift[:, None]; s_ = np.maximum(WRIST - .006 - t, -1); keep = s_ < 0; V2 = np.c_[V, U]; A, T = clip6(V2, F, s_); return A[:, :3], T, A[:, 3:]
def clip6(V, F, s): return K.clip(V, F, s)

def socks(m):
    V, F, _ = flesh(m, lambda c: c[1] < -.3 and .4 < legT(fold(c[None]))[0] < .93, 3); V = crisp(V, F, .5, 40); t, o, z = limb(V); n = K.normals(V, F); a = np.arctan2(z, o)
    slouch = np.sin(t * 190 + 1.6 * np.sin(a * 2 + 1) + .8 * np.sin(a * 5)) * smooth(.755, .775, t) * smooth(.86, .82, t)
    lift = .002 + .003 * smooth(SOCK - .0015, SOCK + .0015, t) + .0022 * smooth(SOCK + .046, SOCK + .042, t) * smooth(SOCK, SOCK + .004, t) + .0014 * slouch + .0006 * np.sin(a * 46) * smooth(SOCK, SOCK + .01, t); V = V + n * lift[:, None]; c = HP + lD * t[:, None]; c[:, 0] *= np.sign(V[:, 0]); g = 1 - .5 * smooth(.815, .85, t)[:, None]; g = np.where(np.arange(3) == 1, 1, g); V = c + (V - c) * g; return clip(V, F, np.maximum(.485 - t, t - .875))

def belt(m):
    d = np.load(Path(sys.argv[2]) / 'trousers.npz'); V = d['V']; ring = V[(V[:, 1] > .04) & (V[:, 1] < .085)]; n, k = 260, 18; A = np.linspace(-np.pi, np.pi, n, endpoint=False); a = np.arctan2(ring[:, 0], -ring[:, 2]); r = hyp(ring[:, 0], ring[:, 2])
    R = np.array([r[np.abs((a - q + np.pi) % (2 * np.pi) - np.pi) < .12].max() for q in A]); R = np.convolve(np.r_[R[-6:], R, R[:6]], np.ones(13) / 13, 'valid'); P, F = [], []
    for j in range(k):
        u = j / (k - 1); y = .049 + .05 * u; prof = .0055 * (1 - abs(2 * u - 1) ** 6) - .002
        for i in range(n):
            x, z = R[i] * np.sin(A[i]), -R[i] * np.cos(A[i]); ax = abs(x); lift = prof + .0028 * (smooth(.0355, .037, ax) * smooth(.0505, .049, ax) + smooth(.111, .1125, ax) * smooth(.1275, .126, ax))
            if z < 0: s = rbox(np.array([x + .078]), np.array([y - .0745]), .02, .0195, .006)[0]; lift += .0034 * smooth(.0005, -.001, s) * (1 - smooth(-.0062, -.0072, s)) + .0012 * smooth(.001, -.001, s)
            e = (R[i] + lift) / R[i]; P.append((x * e, y, z * e))
    for j in range(k - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; F += [(a, a + n, b + n), (a, b + n, b)]
    F = np.array(F); P = np.array(P); return P, F if (K.normals(P, F)[0] @ P[0]) > 0 else F[:, ::-1]

def shell(p):
    """The helmet: a deep shell with a raised spine and side channels, jaw guards, vents, a rolled rim, hollow inside."""
    q = fold(p); x, y, z = q.T; d = egg(q, [0, .752, .02], [.134, .139, .163]); d = smin(d, egg(q, [.088, .668, .006], [.04, .07, .085]), .045); d = smin(d, egg(q, [.098, .652, -.035], [.026, .044, .062]), .03)
    over = y - .752; spine = smooth(.0355, .031, x) * smooth(.01, .05, over + .4 * np.maximum(0, z)); d -= .0032 * spine
    d += .0035 * smooth(.006, .002, np.abs(x - .062 - .06 * np.maximum(0, over - .04))) * smooth(.045, .06, over) * smooth(-.13, -.1, z)                              # a channel each side
    wing = rbox(z - .055 - .35 * (y - .77), y - .775, .055, .02, .018); d -= .0026 * smooth(.003, -.002, wing) * (x > .06)                                                # a raised flash behind the ear
    d = smin(d, brick(q, [0, .799, -.131], [.047, .017, .021], .011), .006)
    rim_ = -brick(q, [0, .688, -.15], [.081, .09, .122], .035); lip = smooth(-.012, -.004, rim_) * smooth(.004, .0, rim_ - .0); d -= .0024 * lip
    d = smax(d, -egg(q, [0, .738, .016], [.1135, .1225, .1385]), .003); d = smax(d, rim_, .006); d = smax(d, .625 + .25 * np.maximum(0, z) - y, .008)
    for c, s in (((.139, .708, .012), .0165),): d = smax(d, -egg(q, c, [.016, s, s]), .003)                                                                              # ear hole
    e = np.where(x > .045, np.minimum(rbox(z + .035 + .4 * (y - .84), y - .842, .021, .0052, .005), rbox(z - .075 - .4 * (y - .835), y - .838, .021, .0052, .005)), 9); d += .0045 * smooth(.0022, -.0022, e)  # vents
    f = np.where(x > .09, np.minimum(rbox(z - .062, y - .672 - .25 * (z - .06), .017, .004, .004), rbox(z - .066, y - .656 - .25 * (z - .06), .013, .004, .004)), 9); d += .0036 * smooth(.002, -.002, f)
    return d
def helmet(m): V, F = K.sample(shell, (-.17, .59, -.185), (.17, .92, .21), .0034); return snap(shell, V, F)
def snap(f, V, F, e=.0009):
    for _ in range(2): g = np.stack([f(V + d) - f(V - d) for d in np.eye(3) * e], 1); g /= np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]; V = V - g * np.clip(f(V), -.003, .003)[:, None] * .9
    return V, F

def boot(p):
    q = fold(p); x, y, z = q.T; at = lambda *d: FOOT + np.array(d); dx = x - FOOT[0]
    d = egg(q, at(-.001, -.04, .036), [.0385, .064, .049]); d = smin(d, cone(q, at(0, -.014, -.002), at(.003, -.05, -.112), .041, .033), .03); d = smin(d, egg(q, at(.004, -.06, -.13), [.0475, .032, .078]), .028)
    d = smax(d, y - FOOT[1] - .02 - .4 * np.maximum(0, z - .02) + .25 * np.maximum(0, -z - .02), .005)
    d = smin(d, egg(q, at(0, .016, -.036), [.023, .042, .0095]), .006); d = np.minimum(d, brick(q, at(0, .034, .055), [.011, .022, .0045], .004))
    top = y - SOLE; k = (z + .128) / .104; run_ = np.clip(k, 0, 1); lace = np.abs((k * 5) % 1 - .5)                                                                      # laces over the tongue
    panel = smooth(.026, .0225, np.abs(dx - .002)) * smooth(-.14, -.125, z) * smooth(.01, -.02, z) * (top > .045); d += .0022 * panel; d -= .0052 * panel * smooth(.31, .2, lace) * smooth(.0235, .018, np.abs(dx - .002))
    d -= .0016 * smooth(.004, .0, np.abs(np.abs(dx - .002) - .0265)) * smooth(-.145, -.125, z) * smooth(.02, -.01, z) * (top > .045)
    d -= .0022 * smooth(.003, -.001, rbox(z - .03, top - .045 - .15 * (z - .03), .032, .024, .02)) * (np.abs(dx) > .015)                                                  # heel counter
    d += .0011 * np.sin((z + .4 * top) * 520) * smooth(-.09, -.12, z) * smooth(.085, .07, top) * smooth(.028, .036, top)                                                  # ribs over the toes
    w = .042 + .013 * smooth(-.02, -.1, z) - .02 * smooth(-.155, -.22, z); s = hyp(np.maximum(np.abs(dx - .002) - w + .012, 0), np.maximum(np.maximum(-z - .194, z - .072), 0)) - .012; h = np.abs(y - SOLE - .012 - .006 * smooth(-.13, -.19, z)) - .0085; d = np.minimum(smax(d, SOLE + .012 - y, .003), smax(s, h, .004))
    for sx, sz in ((.03, -.15), (-.026, -.145), (.034, -.095), (-.029, -.09), (.024, .045), (-.022, .045)): d = np.minimum(d, cone(q, at(sx, -.086, sz), at(sx, -.1, sz), .0105, .0065))
    return d
def boots(m):
    V, F = K.sample(boot, (.09, -1.01, -.235), (.27, -.82, .1), .0034); V, F = snap(boot, V, F); return np.vstack([V, V * [-1, 1, 1]]), np.vstack([F, F[:, ::-1] + len(V)])

def head(m):
    V, F, _ = flesh(m, lambda c: c[1] > .43 and abs(c[0]) < .16, 2); y = V[:, 1]; k = smooth(.6, .64, y)[:, None]; W = crisp(V, F, .45, 14); V = V * (1 - k) + W * k; return clip(V, F, np.maximum(.44 - V[:, 1], np.abs(V[:, 0]) - .135))
def eyes(m):
    out = [m.P[sorted({i for f in m.groups[g] for i in f})] for g in ('helper-l-eye', 'helper-r-eye')]; P, F = [], []
    for v in out:
        c = (v.min(0) + v.max(0)) / 2; r = (v.max(0) - v.min(0)).max() / 2; a, b = 20, 14; n = len(P)
        for i in range(b + 1):
            for j in range(a): t, u = np.pi * i / b, 2 * np.pi * j / a; P.append(c + r * np.array([np.sin(t) * np.cos(u), np.sin(t) * np.sin(u), -np.cos(t)]))
        for i in range(b):
            for j in range(a): p, q = n + i * a + j, n + i * a + (j + 1) % a; F += [(p, q + a, p + a), (p, q, q + a)]
        print('eye', c.round(4), 'r', round(r, 4))
    P, F = np.array(P), np.array(F); return P, F
def bar(pts, r, n=20, sides=10):
    from scipy.interpolate import CubicSpline
    pts = np.array(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; f = CubicSpline(s, pts); u = np.linspace(0, s[-1], n); P, T = f(u), f(u, 1); T /= np.linalg.norm(T, axis=1)[:, None]; V, F = [], []; X = np.cross(T[0], [0, 1, 0] if abs(T[0][1]) < .9 else [1, 0, 0]); r = np.broadcast_to(r, n)
    for i in range(n):
        X = X - T[i] * (X @ T[i]); X /= np.linalg.norm(X); Y = np.cross(T[i], X)
        for j in range(sides): a = 2 * np.pi * j / sides; V.append(P[i] + r[i] * (np.cos(a) * X + np.sin(a) * Y))
    for i in range(n - 1):
        for j in range(sides): a, b = i * sides + j, i * sides + (j + 1) % sides; F += [(a, b, b + sides), (a, b + sides, a + sides)]
    for e, base in ((0, 0), ((n - 1), (n - 1) * sides)):
        V.append(P[e]); c = len(V) - 1
        for j in range(sides): a, b = base + j, base + (j + 1) % sides; F.append((c, b, a) if e == 0 else (c, a, b))
    return np.array(V), np.array(F)
def join(L): V, F, n = [], [], 0; [(V.append(v), F.append(np.asarray(f) + k)) for (v, f), k in zip(L, np.cumsum([0] + [len(v) for v, _ in L[:-1]]))]; return np.vstack(V), np.vstack(F)
def cage(m, n=22, sides=10):
    hoop = lambda y, w, d, z0, r=.0066, lift=.012: bar([[-w, y + lift, z0], [-w * .87, y + lift * .2, z0 - d * .62], [-w * .46, y - .002, z0 - d * .97], [0, y - .003, z0 - d * 1.03], [w * .46, y - .002, z0 - d * .97], [w * .87, y + lift * .2, z0 - d * .62], [w, y + lift, z0]], r, n, sides); L = [hoop(.7785, .1235, .122, -.052, .0066, -.012), hoop(.689, .122, .131, -.056), hoop(.6465, .119, .137, -.05), hoop(.608, .092, .115, -.056)]
    for k in (-1, 1): L += [bar([[k * .035, .6885, -.187], [k * .036, .6465, -.189], [k * .03, .6055, -.171]], .006, max(5, n // 3), sides), bar([[k * .109, .776, -.1], [k * .1145, .735, -.113], [k * .108, .689, -.132]], .006, max(5, n // 3), sides)]
    return join(L)
def strap(m): f = lambda p: smin(smax(egg(p, [0, .6275, -.0905], [.039, .0275, .0245]), -egg(p, [0, .637, -.1165], [.026, .012, .012]), .004), np.minimum(cone(fold(p), [.028, .632, -.09], [.088, .662, -.062], .0068, .0064), cone(fold(p), [.088, .662, -.062], [.112, .69, -.045], .0064, .006)), .01); V, F = K.sample(f, (-.13, .59, -.13), (.13, .71, -.02), .003); return snap(f, V, F)
def clips(m):
    f = lambda p: np.minimum(brick(fold(p), [.028, .7885, -.166], [.0095, .0145, .0075], .003), brick(fold(p), [.1275, .6935, -.052], [.0065, .0125, .0165], .003)); V, F = K.sample(f, (-.15, .67, -.185), (.15, .82, -.02), .0024); return snap(f, V, F)
def hair(m, n=9, sides=6, high=False):
    """Heavy locks from under the back of the helmet, each its own rope."""
    L, uv = [], []; r = np.random.default_rng(4)
    for row, (count, out, drop) in enumerate(((17, 0, 0), (16, .012, .012), (13, .023, .026))):
        for i in range(count):
            a = ((i + .5 * (row % 2)) / (count - 1) * 2 - 1); a = np.clip(a, -1.06, 1.06); j = r.random(4); s = a * 1.25; R = .101 + out * .55; low = .515 - .055 * j[0] + drop * .4 + .035 * abs(a)
            p = [[np.sin(s) * (R - .01), .705, .02 + np.cos(s) * (R - .012)], [np.sin(s) * (R + .006), .645, .024 + np.cos(s) * (R + .012)], [np.sin(s * .97 + .06 * (j[1] - .5)) * (R + .022), .575, .03 + np.cos(s) * (R + .03)], [np.sin(s * .95 + .16 * (j[2] - .5)) * (R + .03), low, .034 + np.cos(s) * (R + .04) + .008 * (j[3] - .5)]]
            g = np.linspace(0, 1, n); L.append(bar(p, .0085 * (1 - .15 * g) * np.where(g > .93, .5, 1), n, sides))
    return join(L)

# ---- rugby (r) and soccer (s): bare arms, hands and knees, long socks, a padded cap or a headband
def bare(m, k):
    V, F, _ = flesh(m, lambda c: abs(c[0]) > .2 and onarm(c) and .1 < armT(fold(c[None]))[0] < .63, 3); V = crisp(V, F, .9, 60); t = armT(fold(V)); x = V[:, 0]; n = K.normals(V, F); turn = (t + V[:, 2] * .3 + .1 * x) * 58; ln = np.abs(turn % 1 - .5); band = lambda a, b, e=.002: smooth(a - e, a + e, t) * smooth(b + e, b - e, t)
    lift = band(.455, .53) * (.0016 + .0014 * smooth(0, .12, ln)) if k == 'r' else np.where(x < 0, 0, band(.47, .515, .004) * (.0046 + .0006 * np.sin(t * 1100))); return clip(V + n * lift[:, None], F, np.maximum(t - .6, .13 - t))
def hand(m, side, how):
    s = 1 if side == 'r' else -1; P = m.grasp(side, lambda p: ball(p, *tucked(how, side))) if how in BALLS else m.fingers(m.P, side, HANDS[how]); V, F, U = flesh(m, lambda c: c[0] * s > .2 and onarm(c) and armT(fold(c[None]))[0] > .54, 3, P); V = crisp(V, F, .5, 12); A, T = clip6(np.c_[V, U], F, .598 - armT(fold(U))); return A[:, :3], T, A[:, 3:]
def knees(m, k):
    V, F, _ = flesh(m, lambda c: c[1] < -.12 and abs(c[0]) < .42 and .08 < legT(fold(c[None]))[0] < .66, 3); V = crisp(V, F, .9, 60); return clip(V, F, legT(fold(V)) - .56)
def longsock(m, k):
    top = .53 if k == 'r' else .52; V, F, _ = flesh(m, lambda c: c[1] < -.3 and .45 < legT(fold(c[None]))[0] < .93, 3); V = crisp(V, F, .5, 40); t, o, z = limb(V); n = K.normals(V, F); a = np.arctan2(z, o); soft = np.sin(t * 150 + 1.4 * np.sin(a * 2 + 1) + .7 * np.sin(a * 5)) * smooth(.72, .76, t) * smooth(.86, .82, t)
    lift = .0036 + (.0034 * smooth(top + .052, top + .047, t) if k == 's' else .0018 * smooth(top + .04, top + .036, t)) + .0018 * soft + .0006 * np.sin(a * 60)
    if k == 's': lift += .008 * smooth(.004, -.02, rbox(np.arctan2(o, -z) * .05, t - .685, .042, .085, .03))  # a guard under the front
    V = V + n * lift[:, None]; c = HP + lD * t[:, None]; c[:, 0] *= np.sign(V[:, 0]); g = 1 - .5 * smooth(.815, .85, t)[:, None]; g = np.where(np.arange(3) == 1, 1, g); V = c + (V - c) * g; return clip(V, F, np.maximum(top - t, t - .875))
def cap(m):
    def f(p):
        q = fold(p); x, y, z = q.T; d = egg(q, [0, .748, .012], [.0985, .121, .124]); d = smin(d, egg(q, [.075, .69, .004], [.028, .05, .05]), .03); over = y - .75; lon = np.arctan2(x, over + .05); lat = np.arctan2(z - .01, np.maximum(.02, over + .06)); g = np.minimum(np.abs(lon - .33), np.abs(lon - .98)); h = np.minimum(np.abs(lat), np.abs(np.abs(lat) - .72)); d += .0052 * (1 - smooth(0, .09, g)) + .0052 * (1 - smooth(0, .09, h)) * smooth(0, .06, over)
        d = smax(d, -egg(q, [0, .738, .008], [.087, .11, .111]), .004); d = smax(d, -brick(q, [0, .7, -.14], [.066, .082, .1], .035), .01); d = smax(d, .652 + .1 * np.maximum(0, z) - y, .01); return smin(d, cone(q, [.0, .612, -.052], [.068, .665, -.012], .0055, .0055), .006)
    V, F = K.sample(f, (-.13, .59, -.14), (.13, .89, .15), .0032); return snap(f, V, F)
def skull(m): V, F, _ = flesh(m, lambda c: c[1] > .6 and abs(c[0]) < .16, 1); return V, F
def headband(m):
    from wear import near
    d = near(*skull(m)); yy = lambda p: p[:, 1] - .786 + .13 * p[:, 2]; f = lambda p: smax(np.abs(d(p) - .001) - .0038, np.abs(yy(p)) - .0125, .003); V, F = K.sample(f, (-.12, .73, -.14), (.12, .84, .14), .0032); return snap(f, V, F)

# ---- hair. Under a helmet or cap only what hangs out at the back; bare heads get the whole of it.
def fringe(m, style, fit='f'):
    """Hair from under the back of a helmet (f) or a cap (r): long, or gathered in a tail."""
    r = np.random.default_rng(7); L = []; R0, top, back = {'f': (.101, .705, .02), 'r': (.074, .69, .012), 'b': (.092, .8, .012)}[fit]
    if style == 'long':
        for row, (count, out) in enumerate(((15, 0), (15, .008), (12, .016))):
            for i in range(count):
                s = ((i + .5 * (row % 2)) / (count - 1) * 2 - 1) * 1.45; j = r.random(4) - .5; R = R0 + out; low = .43 + .03 * j[0] + .03 * abs(s)
                L.append(ribbon([[np.sin(s) * (R - .012), top, back + np.cos(s) * (R - .014)], [np.sin(s) * (R + .004), top - .07, back + .004 + np.cos(s) * (R + .012)], [np.sin(s) * (R + .02), top - .15, back + .012 + np.cos(s) * (R + .034)], [np.sin(s * .92) * (R + .022) + .01 * j[1], low, back + .02 + np.cos(s) * (R + .044)]], .0135, .0055))
    else:
        for i in range(16):
            a = i / 16 * 2 * np.pi; q = .55 + .45 * (i % 2); c, s = np.cos(a) * q, np.sin(a) * q; j = r.random(3) - .5
            L.append(ribbon([[c * .016, top - .03 + s * .014, back + R0 - .004], [c * .021, top - .055 + s * .019, back + R0 + .045], [c * .027 + .006 * j[0], top - .15 + s * .012, back + R0 + .07 + s * .012], [c * .018 + .012 * j[1], top - .27 - .02 * abs(j[2]), back + R0 + .056 + s * .012]], .0105, .007))
        L.append(bar([[-.017, top - .036, back + R0 + .012], [0, top - .022, back + R0 + .014], [.017, top - .036, back + R0 + .012], [0, top - .052, back + R0 + .012], [-.017, top - .036, back + R0 + .012]], .006, 9, 5))
    return join(L)
def ribbon(pts, w, h, n=7, sides=6):
    V, F = bar(pts, 1, n, sides); C = V[-2:]; body_ = V[:n * sides].reshape(n, sides, 3); c = body_.mean(1); g = np.linspace(0, 1, n); taper = np.interp(g, [0, .2, .75, 1], [.8, 1, .9, .25]); out = []
    for i in range(n): T = c[min(i + 1, n - 1)] - c[max(i - 1, 0)]; T = T / np.linalg.norm(T); N = c[i] * [1, 0, 1]; N = N - T * (N @ T); N /= max(np.linalg.norm(N), 1e-6); B = np.cross(T, N); d = body_[i] - c[i]; out.append(c[i] + np.outer(d @ B, B) * w * taper[i] + np.outer(d @ N, N) * h * taper[i])
    return np.vstack([np.vstack(out), C]), F
def line(p):
    """How far a point is outside the hairline: up over the brow, round the temples, down behind the ears."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; front = .792 - .02 * smooth(.02, .06, x) - .0 * z; edge = np.where(z < -.03, front - .5 * np.maximum(0, x - .055), np.interp(z, [-.03, -.005, .012, .03, .1], [.772, .728, .715, .672, .652])); return edge - y
def crown(m, style):
    """Hair on a bare head, as one solid shape."""
    from wear import near
    d = near(*skull(m)); wob = lambda p, k, a: a * (np.sin(p[:, 0] * k) * np.sin(p[:, 1] * k + 1) * np.sin(p[:, 2] * k + 2))
    cut = lambda p, t, soft=.003: (lambda l: smax(d(p) - (.0012 + (t - .0012) * smooth(.001, -.03, l)), l * .8, soft))(line(p))  # thin at the hairline, full behind it
    full = lambda p: smooth(0, -.025, line(p))  # no grooves where there is nothing to groove
    if style == 'under': f = lambda p: cut(p, .0045)
    if style == 'crop': f = lambda p: cut(p, .0075) + wob(p, 330, .0012) * full(p)
    if style == 'afro': f = lambda p: smin(cut(p, .012), smax(egg(p, [0, .79, .022], [.142, .13, .142]) + wob(p, 150, .006) + wob(p, 290, .003), smax(line(p) * .8 - .012, .02 - d(p) - .03, .01), .02), .02)
    if style == 'knot': f = lambda p: np.minimum(smin(cut(p, .009) + .0015 * np.sin(np.arctan2(p[:, 0], p[:, 1] - .7) * 44) * (p[:, 1] > .7) * full(p), egg(p, [0, .868, .062], [.034, .028, .032]) + wob(p, 210, .003), .012), np.abs(egg(p, [0, .851, .052], [.024, .012, .024])) - .004)
    if style == 'crest': f = lambda p: smin(cut(p, .0035), smax(smax(np.abs(p[:, 0]) - .017 + .1 * np.maximum(0, d(p) - .01), d(p) - .052 - .01 * np.sin(p[:, 2] * 160), .012), line(p), .01), .008)
    if style == 'back': f = lambda p: cut(p, .008) + .0013 * np.sin(np.arctan2(p[:, 0], p[:, 1] - .72) * 48) * full(p)
    if style == 'long':
        def f(p):
            x, y, z = p.T; a = np.arctan2(x, z - .008); grain = .0022 * np.sin(a * 34 + 2.2 * np.sin(y * 24)) + .0011 * np.sin(a * 71 + 1); curtain = np.abs(K.hyp(x / 1.0, (z - .008) / 1.12) - .083 - .02 * smooth(.72, .58, y) - .012 * smooth(.6, .47, y)) - .0135 * smooth(.45, .54, y) - .002; back = .018 - z - .35 * np.maximum(0, .7 - y); curtain = smax(smax(curtain, back, .012), smax(.455 + .02 * np.sin(a * 5) - y, y - .8, .02), .01); return smin(cut(p, .0135) + grain * full(p), curtain + grain, .02)
    V, F = K.sample(f, (-.17, .43 if style == 'long' else .63, -.16), (.17, .97, .19), .0042); return K.relax(*snap(f, V, F), .4, 2), F
def under(m): return crown(m, 'under')
def ropes(m):
    """Locks tied back over a headband."""
    r = np.random.default_rng(11); L = []
    for row, (count, lift, reach) in enumerate(((9, .848, 1.0), (11, .835, .9), (11, .81, .75), (12, .782, .5))):
        for i in range(count):
            s = ((i + .5 * (row % 2)) / (count - 1) * 2 - 1); j = r.random(4) - .5; x = np.sin(s * 1.35) * (.052 + .012 * row); z0 = -.05 + .035 * row + .02 * abs(s); low = .6 - .05 * abs(j[0]) + .05 * abs(s)
            L.append(bar([[x, lift - .022 * abs(s) - .004, z0], [x * 1.25, lift - .008 - .03 * abs(s) + .006, .05], [x * 1.2 + .008 * j[1], .74 - .02 * row, .128 - .02 * abs(s) + .008 * j[2]], [x * 1.1 + .02 * j[1], low, .122 + .02 * j[3]]], .0095 * np.interp(np.linspace(0, 1, 8), [0, .9, 1], [1, .85, .45]), 8, 6))
    return join(L)

if __name__ == '__main__':
    m = man.Man(sys.argv[1]); out = Path(sys.argv[2])
    for g in sys.argv[3:]:
        t = time.time(); n, *a = g.split('-'); r = globals()[n](m, *a); np.savez(out / (g + '.npz'), V=r[0], F=r[1], U=r[2] if len(r) > 2 else r[0]); print(g, len(r[0]), len(r[1]), round(time.time() - t, 1), 's')
