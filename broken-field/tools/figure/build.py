"""Turns the fine sculpts into what the game loads: a light mesh near and far, and one picture
of the fine detail. python build.py DATA WORK SUIT OUT [picture size]"""
import sys, time, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy, numpy as np
from scipy.spatial import cKDTree
import scene as S, forms as K, man, parts as Q
from man import HP, SH, aD, lD

HEAD, CHEST, HIPS, UAL, UAR, FAL, FAR, THL, THR, SHL, SHR, FTL, FTR = range(13)
PART = dict(BODY=0, GLOVE=1, SHOE=2, FACE=3, HELMET=4, MASK=5, EYE=6, IRIS=7, CROSS=8, STRAP=9, BROW=10, CLIP=11, HAIR=12, NECK=13, SHORTS=14, ARM=15, SOCK=16, BELT=17, LEG=18, PANTS=19)
# piece: what it is, triangles near and far, how much of the picture it earns, how it is cut open for the picture
P = lambda part, near, far, size=1, cut='z', bone=None, lip=0, sub=0, style=0: dict(style=style, part=part, near=near, far=far, size=size, cut=cut, bone=bone, lip=lip, sub=sub)
HANDS = ('easy', 'grip', 'open')
FOOTBALL = {'jersey': P('BODY', 3000, 620, 1, 'z', lip=1, sub=2), 'trousers': P('PANTS', 2300, 520, 1, 'z', lip=1, sub=2), 'belt': P('BELT', 460, 90, .9, 'z'), 'arms': P('ARM', 1500, 330, 1.1, 'arm'), 'socks': P('SOCK', 900, 260, 1, 'arm'),
  'boots': P('SHOE', 2000, 340, 1.25, 'side', 'foot'), 'helmet': P('HELMET', 2700, 620, 1.25, 'x', 'head'), 'cage': P('MASK', 0, 0, .7, None, 'head'), 'strap': P('STRAP', 280, 0, .9, None, 'head'), 'clips': P('CLIP', 170, 0, .8, None, 'head'), 'head': P('FACE', 1700, 150, 1.9, 'face'), 'eyes': P('EYE', 0, 0, .3, None, 'head'), 'hair': P('HAIR', 0, 0, .55, None, 'hair', style=5), 'fringe-long-f': P('HAIR', 1000, 170, .7, None, 'hair', style=6), 'fringe-tail-f': P('HAIR', 700, 130, .6, None, 'hair', style=7)}
RUGBY = {'shirt-r': P('BODY', 3000, 640, 1, 'z', lip=1, sub=2), 'shorts-r': P('PANTS', 1500, 360, .9, 'z', lip=1, sub=2), 'bare-r': P('ARM', 1500, 300, 1.1, 'arm'), 'knees-r': P('LEG', 1300, 260, .9, 'arm'), 'longsock-r': P('SOCK', 1100, 260, 1, 'arm'), 'boots': FOOTBALL['boots'], 'cap': P('HELMET', 2300, 420, 1.2, 'x', 'head'), 'head': P('FACE', 1900, 170, 1.9, 'face'), 'eyes': FOOTBALL['eyes'],
  'fringe-long-r': P('HAIR', 1000, 170, .7, None, 'hair', style=6), 'fringe-tail-r': P('HAIR', 700, 130, .6, None, 'hair', style=7)}
SOCCER = {'shirt-s': P('BODY', 3000, 640, 1, 'z', lip=1, sub=2), 'shorts-s': P('PANTS', 1700, 380, .9, 'z', lip=1, sub=2), 'bare-s': P('ARM', 1500, 300, 1.1, 'arm'), 'knees-r': P('LEG', 1100, 220, .8, 'arm'), 'longsock-s': P('SOCK', 1100, 260, 1, 'arm'), 'boots': FOOTBALL['boots'], 'headband': P('STRAP', 420, 90, .7, None, 'head', style=5), 'head': P('FACE', 2100, 200, 1.9, 'face'), 'eyes': FOOTBALL['eyes'],
  **{f'crown-{k}': P('HAIR', n, 170, .62, 'crown', 'head', style=i) for k, n, i in (('crop', 900, 1), ('afro', 1100, 2), ('knot', 1000, 3), ('crest', 900, 4), ('long', 1300, 6), ('back', 800, 7))}, 'under': P('HAIR', 700, 120, .5, 'crown', 'head', style=5), 'ropes': P('HAIR', 1500, 230, .6, None, 'hair', style=5), 'fringe-tail-b': P('HAIR', 700, 130, .6, None, 'hair', style=7)}
for h, a, b in (('easy',) * 3, ('grip', 'gripr', 'grips'), ('open',) * 3):
    for s in 'lr': FOOTBALL[f'glove-{s}-{h}'] = P('GLOVE', 1500, 190, 1.3, 'hand', 'fore'); RUGBY[f'hand-{s}-{a}'] = P('GLOVE', 1500, 190, 1.2, 'hand', 'fore'); SOCCER[f'hand-{s}-{b}'] = RUGBY[f'hand-{s}-{a}']
SUITS = {'football': FOOTBALL, 'rugby': RUGBY, 'soccer': SOCCER}
WORN = {'football': 'hair', 'rugby': None, 'soccer': None}  # the hair that throws a shadow in the picture
fam = lambda g: g.split('-')[0]
THUMB, PAD = (np.array([.5559, -.0641, -.0519]), np.array([.0052, -.9282, -.3721])), np.array([.26, -.358, .8968])  # his thumb: where it starts, which way it runs, which way its pad faces
HOLD = {'easy': 1, 'grip': 2, 'gripr': 2, 'grips': 2, 'open': 3}  # 0 is always worn

class Weights:
    """Which bones move a point: MakeHuman's own weights, read off the nearest skin and gathered onto the game's thirteen."""
    def __init__(self, m):
        i = sorted({i for f in m.groups['body'] for i in f}); W = m.Wn[i]; B = {b: k for k, b in enumerate(m.bones)}; G = np.zeros((len(i), 13)); add = lambda g, b, k=1: G.__setitem__((slice(None), g), G[:, g] + k * W[:, B[b]])
        add(HIPS, 'pelvis'); add(HIPS, 'spine_01', .6); add(CHEST, 'spine_01', .4); add(HIPS, 'spine_02', .15); add(CHEST, 'spine_02', .85); add(CHEST, 'spine_03'); add(HEAD, 'head'); add(HEAD, 'neck_01', .45); add(CHEST, 'neck_01', .55)
        for s, (cl, ua, fa, th, sh, ft) in (('l', (CHEST, UAL, FAL, THL, SHL, FTL)), ('r', (CHEST, UAR, FAR, THR, SHR, FTR))):
            add(cl, 'clavicle_' + s); add(ua, 'upperarm_' + s); add(fa, 'lowerarm_' + s); add(fa, 'hand_' + s); add(th, 'thigh_' + s); add(sh, 'calf_' + s); add(ft, 'foot_' + s); add(ft, 'ball_' + s)
            for b in m.bones:
                if b.endswith('_' + s) and b.split('_')[0] in ('thumb', 'index', 'middle', 'ring', 'pinky'): add(fa, b)
        self.G = G; self.tree = cKDTree(m.P[i])
    def at(self, V, piece, bone):
        n = len(V); G = np.zeros((n, 13)); r = V[:, 0] > 0; side = lambda l, w=1.: G.__setitem__((np.arange(n), np.where(r, l + 1, l)), w)
        if bone == 'head': G[:, HEAD] = 1; return G
        if bone == 'fore': side(FAL); return G
        if bone == 'foot': s = K.smooth(Q.FOOT[1] - .005, Q.FOOT[1] + .04, V[:, 1]); side(FTL, 1 - s); side(SHL, s); return G
        if bone == 'hair': s = .96 * K.smooth(.69, .53, V[:, 1]); G[:, HEAD] = 1 - s; G[:, CHEST] = s; return G
        d, j = self.tree.query(V, k=24); w = 1 / (d + .012) ** 2; G = (self.G[j] * w[..., None]).sum(1) / w.sum(1)[:, None]
        if piece == 'jersey':  # the cup of the pad rides with the chest, the sleeve with the arm
            t = K.armT(K.fold(V)); k = K.smooth(-.03, .145, t); a = G[:, [UAL, UAR]].sum(1); cap = np.minimum(a, .12 + .88 * k); G[:, CHEST] += a - cap; G[:, [UAL, UAR]] *= (cap / np.maximum(a, 1e-9))[:, None]
        if piece == 'head': s = K.smooth(.585, .625, V[:, 1] - .25 * np.maximum(0, V[:, 2])); G *= (1 - s)[:, None]; G[:, HEAD] += s
        if fam(piece) == 'shorts':  # cloth between the legs follows both, and the seat stays with the hips
            k = K.smooth(-.02, -.2, V[:, 1]); a = G[:, [THL, THR]].sum(1) + G[:, HIPS] + G[:, CHEST]; q = K.smooth(-.045, .045, V[:, 0]); hold = np.clip(G[:, [THL, THR]].sum(1), 0, .25 + .75 * k); G[:] = 0; G[:, HIPS] = 1 - hold; G[:, THR] = hold * q; G[:, THL] = hold * (1 - q)
        if piece == 'belt': G[:] = 0; G[:, HIPS] = .75; G[:, CHEST] = .25
        return G

class Shapes:
    """How every point moves when the man inside is a woman, heavy, lean, or has another face."""
    KINDS = ('woman', 'heavy', 'lean', 'faceP', 'faceQ')
    def __init__(self, m, data, work):
        f = Path(work) / 'shapes.npz'
        if f.exists(): self.D = np.load(f)['D']
        else:
            self.D = np.stack([man.Man(data, kind=k).P - m.P for k in self.KINDS], 1); up = K.smooth(.56, .63, m.P[:, 1]); self.D[:, 3:] *= up[:, None, None]; np.savez(f, D=self.D.astype(np.float32))
        i = np.array(sorted({i for f in m.groups['body'] for i in f})); hand = K.armT(K.fold(m.P[i])) * (np.abs(m.P[i][:, 0]) > .27) > .6; i = i[~hand]; self.tree = cKDTree(m.P[i]); self.d = self.D[i]; top = m.P[i][:, 1] > .69; self.scalp = cKDTree(m.P[i][top]); self.ds = self.d[top]; self.eye = {s: self.D[sorted({i for f in m.groups[f'helper-{s}-eye'] for i in f})].mean(0) for s in 'lr'}
    def at(self, V, g, p, pads=False):
        f = fam(g); out = np.zeros((len(V), 5, 3))
        if p['part'] in ('HELMET', 'MASK', 'CLIP') or g == 'strap': return out
        if f == 'eyes': return np.where((V[:, 0] > 0)[:, None, None], self.eye['r'], self.eye['l'])
        skin = f in ('head', 'bare', 'knees', 'arms'); hair = p['part'] in ('HAIR', 'STRAP')
        if hair and f in ('hair', 'fringe') and not g.endswith('-b'): return out  # it hangs from the helmet
        d, j = (self.scalp if hair else self.tree).query(V, k=12 if skin else 24); w = 1 / (d + (.004 if skin else .02)) ** 2; out = ((self.ds if hair else self.d)[j] * w[..., None, None]).sum(1) / w.sum(1)[:, None, None]; q = K.fold(V)
        if glove(g): out *= K.smooth(.625, .57, K.armT(q))[:, None, None]
        if f == 'boots': out *= K.smooth(Q.FOOT[1] - .01, Q.FOOT[1] + .05, V[:, 1])[:, None, None]
        if f == 'head':  # below the collar he goes where the cloth goes
            d, j = self.tree.query(V, k=24); w = 1 / (d + .02) ** 2; c = (self.d[j] * w[..., None, None]).sum(1) / w.sum(1)[:, None, None] * (.25 if pads else 1); t = K.smooth(.61, .565, V[:, 1])[:, None, None]; out = out * (1 - t) + c * t
        if f == 'jersey': out[:, :3] *= (1 - .75 * K.smooth(.26, .42, V[:, 1]) * (K.armT(q) < .16))[:, None, None]
        return out

def whole(V, F):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]]]); _, c = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(V),) * 2), directed=False); n = np.bincount(c[F[:, 0]]); return K.tidy(V, F[n[c[F[:, 0]]] > .05 * len(F)])

def lighten(V, F, n):
    S.clear(); o = S.put('l', V, F); S.do(o, 'DECIMATE', ratio=min(1, n / len(F)), use_collapse_triangulate=True); return K.tidy(S.verts(o), np.array(S.faces(o)))

def lips(V, F, C=None, deep=.016, thick=.0028):
    """Turns the open edges of a garment inwards, so that a sleeve or a collar has a thickness and an inside."""
    N = K.normals(V, F); e, c = K.edges(F); e = e[c == 1]; R = np.unique(e); inn = {i: np.zeros(3) for i in R}; cnt = dict.fromkeys(R, 0)
    a, _ = K.edges(F); on = set(R.tolist())
    for i, j in a:
        for p, q in ((i, j), (j, i)):
            if p in on and q not in on: inn[p] += V[q] - V[p]; cnt[p] += 1
    at = {}; A, src = [], []; half = {}
    for f in F:
        for i in range(3): half[(f[i], f[(i + 1) % 3])] = 1
    for k, i in enumerate(R): d = inn[i] / max(cnt[i], 1); d = d - N[i] * (d @ N[i]); d /= max(np.linalg.norm(d), 1e-6); at[i] = len(V) + 2 * k; A += [V[i] - N[i] * thick, V[i] - N[i] * thick * 1.6 + d * deep]; src += [i, i]
    T = []
    for i, j in e:
        if (i, j) not in half: i, j = j, i
        p, q = at[i], at[j]; T += [(j, i, p), (j, p, q), (q, p, p + 1), (q, p + 1, q + 1)]
    return np.vstack([V, A]), np.vstack([F, T]), np.array(src), len(F)

def sideof(kind, V, F):
    c = V[F].mean(1); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]; r = (c[:, 0] > 0).astype(int)
    if kind == 'z': return settle(F, r * 0 + (c[:, 2] > .008) if c[:, 1].min() > -.05 else r * 2 + (c[:, 2] > .0))
    if kind == 'arm': return settle(F, r * 2 + (c[:, 2] > .0))
    if kind == 'x': return settle(F, np.where(K.egg(c, [0, .738, .016], [.1165, .1255, .1415]) < 0, 2, r))
    if kind == 'face': return settle(F, np.where(c[:, 2] > .03, 1 + r, 0))
    if kind == 'crown': return settle(F, np.where((n * (c - [0, .75, .02])).sum(1) < 0, 2, (c[:, 2] > .02).astype(int)))
    if kind == 'side': return settle(F, r * 3 + np.where(n[:, 1] < -.7, 2, (np.abs(c[:, 0]) > Q.FOOT[0] + .001).astype(int)))
    if kind == 'hand': q = n * np.where(c[:, :1] < 0, [-1, 1, 1], 1); return settle(F, ((q @ np.array([-aD[1], aD[0], 0])) > 0).astype(int))
    return np.zeros(len(F), int)

def touching(F):
    e = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); i = np.tile(np.arange(len(F)), 3); o = np.lexsort(e.T); e, i = e[o], i[o]; same = (e[1:] == e[:-1]).all(1); return i[:-1][same], i[1:][same]
def settle(F, lab, least=.12):
    """Gives stray specks to the piece around them, so that every cut is one clean line."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    a, b = touching(F); lab = lab.astype(int).copy()
    for _ in range(4):  # majority of the neighbours
        v = np.zeros((len(F), lab.max() + 1)); np.add.at(v, (np.arange(len(F)), lab), 1.1); np.add.at(v, (a, lab[b]), 1); np.add.at(v, (b, lab[a]), 1); lab = v.argmax(1)
    for _ in range(40):
        s = lab[a] == lab[b]; n, c = connected_components(coo_matrix((np.ones(s.sum()), (a[s], b[s])), (len(F),) * 2), directed=False); size = np.bincount(c); big = np.zeros(lab.max() + 1); np.maximum.at(big, lab, size[c]); small = size[c] < least * big[lab]
        if not small.any(): break
        x = np.r_[a, b]; y = np.r_[b, a]; k = small[x] & (c[x] != c[y])
        if not k.any(): break
        lab[x[k]] = lab[y[k]]
    return lab

def show(meshes, seen_by, L):
    """Drops what nobody can ever see: skin under cloth, scalp under a helmet. Whatever is near an edge that shows is kept, for when he moves."""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    def wall(names):
        V, F, n = [], [], 0
        for g in names: v, f = meshes[g]; V.append(v); F.append(f + n); n += len(v)
        return BVHTree.FromPolygons(np.vstack(V).tolist(), np.vstack(F).tolist())
    worn = wall(seen_by); k = np.arange(48) + .5; ph = np.arccos(1 - 2 * k / 48); th = np.pi * (1 + 5 ** .5) * k; D = [Vector(d) for d in np.c_[np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)]]; out = {}
    for g, (v, f) in meshes.items():
        crown = L[g]['cut'] == 'crown'; tree = wall(['head', g]) if crown else worn
        if not (crown or fam(g) in ('helmet', 'cap', 'hair', 'head', 'arms', 'bare', 'knees')): out[g] = v, f; continue
        c = v[f].mean(1); nn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-12)[:, None]; ok = np.zeros(len(f), bool)
        for i in range(len(f)):
            N = Vector(nn[i]); p = Vector(c[i]) + N * 5e-4
            for d in D:
                if d.dot(N) > .08 and tree.ray_cast(p, d)[0] is None: ok[i] = True; break
        near = {'arms': .034, 'bare': .07, 'knees': .06, 'head': .06, 'helmet': .045, 'cap': .03}.get(fam(g), .012)
        if ok.any(): dist, _ = cKDTree(c[ok]).query(c); ok |= dist < (np.where(c[:, 1] > .62, .03, near) if g == 'head' else near)
        if g == 'head': r = c * [1, 0, 1] - [0, 0, .02]; r /= np.maximum(np.linalg.norm(r, axis=1), 1e-6)[:, None]; ok &= ~((c[:, 1] > .61) & ((nn * r).sum(1) < -.35) & (c[:, 1] < .69))  # not the inside of his mouth
        out[g] = K.tidy(v, f[ok])
    return out

def unwrap(o, lab, kind=None):
    me = o.data; me.uv_layers.new(name='uv'); f = {}
    for p in me.polygons:
        for k in p.edge_keys: f.setdefault(k, []).append(lab[p.index])
    for e in me.edges: e.use_seam = len(set(f.get(e.key, []))) > 1
    S.only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.002); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    # average_islands_scale keeps the total; put it back to metres
    u = uvs(o); A = spread(u); V = S.verts(o); F = np.array(S.faces(o)); B = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1).sum() / 2; setuv(o, u * np.sqrt(B / max(A, 1e-9)))
def pressed(V, F):
    """A hand laid flat: its back and its palm, each seen from straight above, with the sides let out a little."""
    q = K.fold(V); n = K.normals(V, F) * np.where(V[:, :1] < 0, [-1, 1, 1], 1); up = np.array([-aD[1], aD[0], 0]); d = q - SH; t, z = d @ aD, q[:, 2]; nt, nz = n @ aD, n[:, 2]; t, z = t + .0042 * nt ** 3, z + .0042 * nz ** 3
    lab = sideof('hand', V, F); return np.stack([np.where(lab[:, None] == 1, z[F], .3 - z[F]), t[F]], -1).reshape(-1, 2)
def spread(u): T = u.reshape(-1, 3, 2); a, b = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; return np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2
def uvs(o): a = np.empty(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', a); return a.reshape(-1, 2)
def setuv(o, a): o.data.uv_layers[0].data.foreach_set('uv', a.ravel())

seen = lambda g: g in ('hair',) or not (g.startswith(('crown', 'fringe', 'under', 'ropes', 'headband')) or g.startswith(('glove', 'hand-')) and not g.endswith('easy'))
glove = lambda g: g.startswith(('glove', 'hand-'))
flat = lambda p: p['cut'] is None

def cut(data, work, suit):
    """The light meshes and where each piece lies in the picture."""
    t0 = time.time(); say = lambda *a: print(*a, f'({time.time() - t0:.0f} s)', flush=True); m = man.Man(data); L = SUITS[suit]; mid, low, far = {}, {}, {}
    for g, p in L.items():
        d = np.load(work / f'{g}.npz'); V, F = d['V'], d['F']
        if g == 'cage': mid[g] = Q.cage(m, 15, 6); far[g] = Q.cage(m, 7, 3)
        elif g == 'hair': mid[g] = Q.hair(m, 6, 5); far[g] = Q.hair(m, 4, 3)
        elif flat(p) and p['part'] == 'HAIR': mid[g] = lighten(V, F, p['near']); far[g] = lighten(V, F, p['far'])
        else: mid[g] = lighten(V, F, max(360, p['near'] * 3))
    say('lightened'); shown = show(mid, [g for g in L if seen(g)], L); say('hidden parts gone:', {g: f'{len(mid[g][1])}>{len(shown[g][1])}' for g in L if len(mid[g][1]) != len(shown[g][1])})
    s = S.clear(); objs = []; low = {g: shown[g] if flat(p) and p['part'] in ('HAIR', 'MASK') else lighten(*shown[g], max(360, p['near'])) for g, p in L.items()}
    for g, p in L.items():
        if p['part'] in ('BODY', 'PANTS'): low[g] = whole(*low[g])
    top = next(k for k in L if L[k]['part'] == 'BODY'); sh = next((k for k in L if k.startswith('shorts')), None)
    if sh:  # what the shirt covers is drawn in, and what it always covers is left out
        V, F = low[top]; e, c = K.edges(F); H = V[np.unique(e[c == 1])]; H = H[(H[:, 1] < .16) & (np.abs(H[:, 0]) < .25)]; H = H[np.argsort(np.arctan2(H[:, 0], H[:, 2]))]; V, F = low[sh]; h = V[:, 1] - np.interp(np.arctan2(V[:, 0], V[:, 2]), np.arctan2(H[:, 0], H[:, 2]), H[:, 1], period=2 * np.pi); V = V - K.normals(V, F) * (.013 * K.smooth(-.012, .008, h))[:, None]; low[sh] = K.tidy(V, F[h[F].mean(1) < .05])
    for g in low:
        V, F = low[g]; q = K.fold(V); f = fam(g); u = 0
        if f in ('bare', 'arms'): u = K.smooth(-.012, -.04, K.armT(q) - {'arms': .147, 'bare-r': .2, 'bare-s': .215}[g if g in ('bare-r', 'bare-s') else 'arms'])
        if f == 'knees': u = K.smooth(-.015, -.05, K.legT(q) - (.225 if 'shorts-r' in L else .32))
        if np.any(u): low[g] = V - K.normals(V, F) * (.012 * u)[:, None], F
    V, F = low['head']; Vt, Ft = K.clip(*(lambda d: (d['V'], d['F']))(np.load(work / f'{top}.npz')), -np.load(work / f'{top}.npz')['V'][:, 1] + .3); nt = K.normals(Vt, Ft); d, j = cKDTree(Vt).query(V); h = ((V - Vt[j]) * nt[j]).sum(1); low['head'] = V - nt[j] * (np.maximum(0, h + .011) * K.smooth(.03, .012, d) * (V[:, 1] < .62))[:, None], F  # his neck keeps clear of the collar
    for g, p in L.items():
        if g not in far: far[g] = lighten(*low[g], p['far']) if p['far'] else None
    S.clear()
    for g, p in L.items():
        if flat(p): continue
        V, F = low[g]; o = S.put(g, V, F); F = np.array(S.faces(o)); V = S.verts(o); low[g] = V, F
        if glove(g):  # laid open before it is flattened: a closed hand cannot be
            d = np.load(work / f'{g}.npz'); n = K.normals(V, F); m_ = K.normals(d['V'], d['F']); _, j = cKDTree(d['V']).query(V, k=12); W = d['U'][j[np.arange(len(V)), (m_[j] * n[:, None]).sum(-1).argmax(1)]]; o.data.uv_layers.new(name='uv'); setuv(o, pressed(W, F))
        else: unwrap(o, sideof(p['cut'], V, F), p['cut'])
        setuv(o, uvs(o) * p['size']); objs.append(o)
    S.only(objs[0]); [o.select_set(True) for o in objs]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0022, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); U = {o.name: uvs(o) for o in objs}
    used = spread(np.vstack(list(U.values()))); say('near', sum(len(f) for v, f in low.values()), 'far', sum(len(x[1]) for x in far.values() if x), f'picture {used:.0%} used'); out = {}
    for g in L:
        out[g + '|V'], out[g + '|F'] = low[g]
        if far.get(g): out[g + '|fV'], out[g + '|fF'] = far[g]
        if g in U: out[g + '|U'] = U[g]
    np.savez(work / f'{suit}-cut.npz', **out)

def bake(data, work, suit, size, part, of):
    """One share of the baking; shares run side by side."""
    t0 = time.time(); C = np.load(work / f'{suit}-cut.npz'); L = SUITS[suit]; s = S.clear(); s.render.threads_mode = 'FIXED'; s.render.threads = max(1, 4 // of + (1 if of > 2 else 0)); todo = [g for g in L if g + '|U' in C]; cost = sorted(todo, key=lambda g: -np.ptp(C[g + '|U'], 0).prod() * L[g]['near']); mine = cost[part::of]
    img = {k: bpy.data.images.new(k, size, size, alpha=True, float_buffer=k == 'pos') for k in ('n', 'ao', 'pos')}
    for i in img.values(): i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.zeros(size * size * 4, np.float32))
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.use_denoising = False; s.world = bpy.data.worlds.new('w'); s.world.light_settings.distance = .22
    b = s.render.bake; b.use_selected_to_active = True; b.normal_space = 'OBJECT'; b.use_clear = False; b.margin = max(3, size // 340); b.margin_type = 'EXTEND'; H = {}
    for g, p in L.items():
        if not seen(g) and g not in mine: continue
        d = np.load(work / f'{g}.npz'); V, F = d['V'], d['F']; o = S.put('high:' + g, V, F)
        if p['sub'] and g in mine: S.do(o, 'SUBSURF', levels=p['sub'])
        H[g] = o; mt = bpy.data.materials.new(g); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); e = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'flat'; nt.links.new(at.outputs['Vector'], e.inputs['Color']); q = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], q.inputs[0]); o.data.materials.append(mt)
        if g == 'head' or glove(g): a = o.data.attributes.new('flat', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', (d['U'] + 1).ravel())
    for g in mine:
        V, F = C[g + '|V'], C[g + '|F']; o = S.put(g, V, F); o.data.uv_layers.new(name='uv'); setuv(o, C[g + '|U']); mt = bpy.data.materials.new('b'); mt.use_nodes = True; node = mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active = node; o.data.materials.append(mt)
        vis = {k: k == g or (seen(k) and not (g == 'head' and k in ('helmet', 'cage', 'strap', 'clips', 'cap')) and not (glove(g) and glove(k))) for k in H}; S.only(o); H[g].select_set(True); b.cage_extrusion = .012; b.max_ray_distance = .026
        for kind, im, spp in [('NORMAL', 'n', 3), ('AO', 'ao', 36)] + ([('EMIT', 'pos', 2)] if g == 'head' or glove(g) else []):
            for k, h in H.items(): h.hide_render = not (vis[k] if kind == 'AO' else k == g)
            node.image = img[im]; s.cycles.samples = spp; bpy.ops.object.bake(type=kind)
        o.hide_render = True
    px = lambda i: np.array(i.pixels[:], np.float32).reshape(size, size, 4)[::-1]; n, a, q = (px(img[k]) for k in ('n', 'ao', 'pos')); np.savez(work / f'{suit}-bake{part}.npz', n=n[..., :3].astype(np.float16), a=a[..., 0].astype(np.float16), k=n[..., 3] > 0, q=q[..., :3], qk=q[..., 3] > 0); print('baked', mine, f'({time.time() - t0:.0f} s)', flush=True)

def pack(data, work, suit, of):
    C = np.load(work / f'{suit}-cut.npz'); L = SUITS[suit]; m = man.Man(data); wt = Weights(m); sh = Shapes(m, data, work); M = None
    for k in range(of):
        d = np.load(work / f'{suit}-bake{k}.npz')
        if M is None: M = {q: np.zeros(d[q].shape, np.float32) for q in ('n', 'a', 'q')}; M['k'] = np.zeros(d['k'].shape, bool); M['qk'] = np.zeros(d['k'].shape, bool); M['n'][:] = .5; M['a'][:] = 1
        M['n'][d['k']] = d['n'][d['k']]; M['a'][d['k']] = d['a'][d['k']]; M['q'][d['qk']] = d['q'][d['qk']] - 1; M['k'] |= d['k']; M['qk'] |= d['qk']
    np.savez(work / f'{suit}-maps.npz', **M); size = len(M['a']); at = lambda uv: M['a'][np.clip(((1 - uv[:, 1]) * size).astype(int), 0, size - 1), np.clip((uv[:, 0] * size).astype(int), 0, size - 1)]; res = {}; glow = {}
    for tag in ('near', 'far'):
        A = {k: [] for k in ('p', 'n', 'uv', 'info', 'bi', 'bw', 's')}; I = []; base = 0; x = '' if tag == 'near' else 'f'
        for g, p in L.items():
            if f'{g}|{x}V' not in C: continue
            V, F = C[f'{g}|{x}V'], C[f'{g}|{x}F']; N = K.normals(V, F); G = wt.at(V, g, p['bone']); D = sh.at(V, g, p, 'jersey' in L); drawn = tag == 'near' and g + '|U' in C
            if drawn:
                u = C[g + '|U']; key = np.c_[F.ravel(), np.round(u * 65535).astype(int)]; uq, inv = np.unique(key, axis=0, return_inverse=True); T = inv.reshape(-1, 3); vi = uq[:, 0]; UV = uq[:, 1:] / 65535; lit = np.ones(len(vi)); glow[g] = V[vi], at(UV)
            else:
                vi = np.arange(len(V)); UV = np.zeros((len(V), 2)); T = F; lit = np.ones(len(V))
                if g in glow: d, j = cKDTree(glow[g][0]).query(V, k=3); lit = glow[g][1][j].mean(1)
                elif p['part'] == 'HAIR': lit = .45 + .55 * K.smooth(.70, .60, V[:, 1])
            Vo, No, Go, Do = V[vi], N[vi], G[vi], D[vi]
            if p['lip'] and drawn:
                W, F2, src, nf = lips(V, F); first = {}; [first.setdefault(int(v), k) for k, v in enumerate(vi)]; to = {int(a): len(vi) + k for k, a in enumerate(range(len(V), len(W)))}; look = lambda i: to.get(int(i), first.get(int(i))); T = np.vstack([T, [[look(i) for i in f] for f in F2[nf:]]]); Vo = np.vstack([Vo, W[len(V):]]); No = np.vstack([No, -N[src]]); Go = np.vstack([Go, G[src]]); Do = np.concatenate([Do, D[src]]); UV = np.vstack([UV, np.zeros((len(src), 2))]); lit = np.r_[lit, np.where(np.arange(len(src)) % 2, .1, .45)]
            n = len(Vo); info = np.zeros((n, 4), np.uint8); info[:, 0] = PART[p['part']]; info[:, 3] = np.clip(lit * 255, 0, 255); info[:, 2] = (UV.sum(1) > 0) * 1
            if g == 'head': info[Vo[:, 1] < .617 + .32 * np.maximum(0, Vo[:, 2] + .06), 0] = PART['NECK']
            if glove(g): info[:, 1] = HOLD[g.split('-')[2]]
            if p['style']: info[:, 1] = p['style']
            order = np.argsort(-Go, 1)[:, :3]; w = np.take_along_axis(Go, order, 1); w[w < .012] = 0; w /= w.sum(1, keepdims=True); bw = np.round(w * 255).astype(int); bw[:, 0] += 255 - bw.sum(1)
            for k, v in (('p', Vo), ('n', No), ('uv', UV), ('info', info), ('bi', np.c_[order, np.zeros(n, int)]), ('bw', np.c_[bw, np.zeros(n, int)]), ('s', Do.reshape(n, 15))): A[k].append(v)
            I.append(T + base); base += n
        A = {k: np.vstack(v) for k, v in A.items()}; I = np.vstack(I); res[tag] = A, I; print(tag, len(A['p']), 'points', len(I), 'triangles')
    np.savez(work / f'{suit}-pack.npz', **{f'{t}_{k}': v for t, (A, I) in res.items() for k, v in (*A.items(), ('i', I))})

def masks(q, seen, ao):
    """The painted picture: red is how open a place is to the sky; green and blue mark brows and lips on a face, the coloured flash and the dark grip on a glove."""
    x, y, z = np.moveaxis(q, -1, 0); ax = np.abs(x); g, b = np.zeros(ax.shape), np.zeros(ax.shape); sm = K.smooth; face = seen & (y > .5) & (ax < .16)
    f = lambda e, v, w=.0012: sm(e - w, e + w, v); arc = .7452 + .0072 * np.sin(np.clip((ax - .012) / .042, 0, 1) * 2.3); thick = .0046 * (1 - .75 * np.clip((ax - .03) / .026, 0, 1)); hairs = .88 + .12 * np.sin((ax * 1.0 + (y - arc) * .9) * 1500)
    brow = (1 - f(thick, np.abs(y - arc), .0014)) * f(.0125, ax, .0025) * (1 - f(.054, ax, .003)) * hairs * (z < -.03); c = np.array([.0303, .7274, -.0765]); r = np.sqrt((ax - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2); lash = (1 - sm(.0170, .0186, r)) * sm(.7245, .7285, y) + .5 * (1 - sm(.0168, .0180, r)) * (y <= .7245); g = np.where(face, np.maximum(brow, .95 * lash), g)
    u = np.clip(ax / .0245, 0, 1); top = .652 + .0078 * (1 - u ** 2.2) - .0016 * np.exp(-(ax / .0045) ** 2); low = .652 - .0118 * (1 - u ** 2.4); lip = f(low, y, .001) * (1 - f(top, y, .001)) * (ax < .025) * (z < -.07); b = np.where(face, lip, b)
    hand = seen & (ax > .3); p = np.stack([ax, y], -1) - SH[:2]; t = p @ aD[:2]; o = p @ np.array([-aD[1], aD[0]]); slash = f(-.0125, z + .55 * (t - .625)) * (1 - f(.0115, z + .55 * (t - .625))) * f(.594, t) * f(-.004, o, .003); palm = (1 - f(-.007, o, .0016)) * f(.594, t); a, d1 = THUMB; w = np.stack([ax - a[0], y - a[1], z - a[2]], -1); r = w - (w @ d1)[..., None] * d1; near = (np.linalg.norm(r, axis=-1) < .0155) & ((w @ d1) > .012); palm = np.where(near, f(.0035, r @ PAD, .0012), palm); cuff = f(.558, t) * (1 - f(.586, t)); g = np.where(hand, np.maximum(slash, 0), g); b = np.where(hand, np.maximum(palm, cuff), b); return np.stack([ao, np.clip(g, 0, 1), np.clip(b, 0, 1)], -1)

def export(work, suit, out):
    """Two pictures and one module of numbers, small enough to carry in an app."""
    import base64
    from PIL import Image
    from scipy.ndimage import distance_transform_edt, median_filter
    out = Path(out); D = np.load(work / f'{suit}-pack.npz'); M = np.load(work / f'{suit}-maps.npz'); near = distance_transform_edt(~M['k'], return_distances=False, return_indices=True); spread = lambda a: a[near[0], near[1]]
    n = spread(M['n']) * 2 - 1; n /= np.maximum(np.linalg.norm(n, axis=-1), 1e-6)[..., None]; ao = median_filter(np.clip(M['a'], 0, 1), 3); far = distance_transform_edt(~M['qk'], return_distances=False, return_indices=True); q = M['q'][far[0], far[1]]; close = np.hypot(*(far - np.indices(M['qk'].shape))) < 12; p = masks(q, close, spread(ao)); (out / 'art').mkdir(parents=True, exist_ok=True); (out / 'src/figures').mkdir(parents=True, exist_ok=True)
    for k, a, s, qual in (('n', n * .5 + .5, 0, 90), ('p', p, 0, 84)): Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)).save(out / f'art/{suit}-{k}.jpg', quality=qual, subsampling=s, optimize=True)
    txt = '// Made by tools/figure; do not edit. Points: place, facing, picture, what it is, bones, weights, shapes; then triangles. Last: how far each shape reaches (woman, heavy, lean, two faces).\nexport default {\n'
    for t in ('near', 'far'):
        A = {k: D[f'{t}_{k}'] for k in ('p', 'n', 'uv', 'info', 'bi', 'bw', 's', 'i')}; c = len(A['p']); top = np.max([np.abs(D[f'{q}_s'].reshape(-1, 5, 3)).max((0, 2)) for q in ('near', 'far')], 0) + 1e-6; s = np.round(A['s'].reshape(-1, 5, 3) / top[:, None] * 127).astype(np.int8); s = np.concatenate([s[:, :4], np.zeros((c, 4, 1), np.int8)], 2); s[:, :3, 3] = np.round(A['s'].reshape(-1, 5, 3)[:, 4] / top[4] * 127); assert c < 65536 and np.abs(A['p']).max() < 1.1; w = lambda a, d: np.c_[a, np.zeros(c)].astype(d).tobytes()
        raw = w(np.round(A['p'] / 1.1 * 32767), np.int16) + w(np.round(A['n'] * 127), np.int8) + np.round(A['uv'] * 65535).astype(np.uint16).tobytes() + A['info'].astype(np.uint8).tobytes() + A['bi'].astype(np.uint8).tobytes() + A['bw'].astype(np.uint8).tobytes() + s.tobytes() + A['i'].astype(np.uint16).tobytes(); txt += f"  {t}: [{c}, {A['i'].size}, '{base64.b64encode(raw).decode()}', {np.round(top, 5).tolist()}],\n"
    (out / f'src/figures/{suit}.js').write_text(txt + '};\n'); print({str(f.relative_to(out)): f'{f.stat().st_size // 1024} KB' for f in (out / f'art/{suit}-n.jpg', out / f'art/{suit}-p.jpg', out / f'src/figures/{suit}.js')})

if __name__ == '__main__':
    job, data, work, suit, *a = sys.argv[1:]; work = Path(work)
    if job == 'cut': cut(data, work, suit)
    if job == 'bake': bake(data, work, suit, *map(int, a))
    if job == 'pack': pack(data, work, suit, int(a[0]))
    if job == 'export': export(work, suit, a[0])
