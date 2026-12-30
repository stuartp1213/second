"""The man himself: MakeHuman's CC0 base mesh, made athletic, a little larger than life,
and stood in the rest pose the game's skeleton expects (hips at the origin, y up, facing -z,
his right along +x, arms held out 35 degrees, legs 6)."""
import gzip, json
from pathlib import Path
import numpy as np

ARM, LEG = np.radians(35), np.radians(6)
aD, lD = np.array([np.sin(ARM), -np.cos(ARM), 0]), np.array([np.sin(LEG), -np.cos(LEG), 0])
SH, HP = np.array([0.215, 0.48, 0]), np.array([0.1, -0.04, 0])
UARM, FARM, THIGH, SHIN, ANKLE, WRIST = 0.32, 0.285, 0.44, 0.42, 0.09, 0.578

FACE = {  # shares of MakeHuman's sculpting targets: a strong, slightly drawn face
    'chin/chin-width-incr': .55, 'chin/chin-prominent-incr': .35, 'chin/chin-bones-incr': .5, 'head/head-square': .4, 'chin/chin-height-incr': .15,
    'cheek/{}-cheek-bones-incr': .55, 'cheek/{}-cheek-inner-decr': .35, 'cheek/{}-cheek-volume-decr': .3, 'eyebrows/eyebrows-trans-forward': .5, 'eyebrows/eyebrows-angle-down': .35, 'eyebrows/eyebrows-trans-down': .3,
    'eyes/{}-eye-scale-incr': .3, 'eyes/{}-eye-height2-decr': .15, 'nose/nose-scale-horiz-decr': .1, 'neck/neck-scale-horiz-incr': .5, 'neck/neck-scale-depth-incr': .35,
}
BODY = {'arms/{}-lowerarm-muscle-incr': .5, 'arms/{}-upperarm-muscle-incr': .25, 'arms/{}-upperarm-shoulder-muscle-incr': .3, 'hands/{}-hand-fingers-diameter-incr': .45, 'hands/{}-hand-scale-incr': .2, 'legs/{}-lowerleg-muscle-incr': .5, 'legs/{}-upperleg-muscle-incr': .35, 'torso/torso-vshape-incr': .5, 'torso/torso-muscle-pectoral-incr': .5, 'torso/torso-muscle-dorsi-incr': .5}


def unit(v): return v / np.linalg.norm(v)
def turn(a, b):
    """The smallest rotation that takes direction a to direction b."""
    a, b = unit(a), unit(b); v, c = np.cross(a, b), a @ b; k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + k + k @ k / (1 + c)
def spin(axis, t):
    x, y, z = unit(axis); k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + np.sin(t) * k + (1 - np.cos(t)) * k @ k


class Man:
    def __init__(self, data, races=(.62, .28, .1), kind=None):
        self.data = data = Path(data); V, F, cur, self.groups = [], [], None, {}
        for l in open(data / '3dobjs/base.obj'):
            if l.startswith('v '): V.append([float(q) for q in l.split()[1:4]])
            elif l.startswith('g '): cur = l.split()[1]
            elif l.startswith('f '): f = [int(q.split('/')[0]) - 1 for q in l.split()[1:]]; F.append((cur, f)); self.groups.setdefault(cur, []).append(f)
        self.V = np.array(V); m = 'macrodetails/'
        sex = 'female' if kind == 'woman' else 'male'; races = {'faceP': (0, 1, 0), 'faceQ': (0, 0, 1), 'woman': (.4, .4, .2)}.get(kind, races); face, frame = (.12, .35) if kind == 'woman' else (1, 1)
        for r, w in zip(('african', 'caucasian', 'asian'), races): self.add(m + f'{r}-{sex}-young', w)
        for t, w in {'heavy': {'maxmuscle-maxweight': .35, 'averagemuscle-maxweight': .75}, 'lean': {'averagemuscle-minweight': .6, 'averagemuscle-averageweight': .4}, 'woman': {'maxmuscle-averageweight': .6, 'averagemuscle-averageweight': .4}}.get(kind, {'maxmuscle-averageweight': 1}).items(): self.add(m + f'universal-{sex}-young-{t}', w)
        self.add(m + f'proportions/{sex}-young-maxmuscle-averageweight-idealproportions', .8)
        if kind == 'woman': self.add('breast/female-young-maxmuscle-averageweight-averagecup-maxfirmness', .7)
        if kind == 'heavy': [self.add(t, w) for t, w in {'stomach/stomach-tone-decr': .9, 'stomach/stomach-pregnant-incr': .45, 'torso/torso-scale-depth-incr': .4, 'hip/hip-scale-horiz-incr': .3, 'neck/neck-scale-horiz-incr': .4, 'head/head-fat-incr': .5}.items()]
        for t, w in FACE.items(): self.add(t, w * face)
        for t, w in BODY.items(): self.add(t, w * frame)
        W = json.load(open(data / 'rigs/standard/weights.game_engine.json'))['weights']; self.bones = [b for b in W if W[b]]; self.W = np.zeros((len(V), len(self.bones)))
        for k, b in enumerate(self.bones):
            for i, w in W[b]: self.W[i, k] = w
        self.V = self.V * .1 * [-1, 1, -1]  # metres, facing -z
        self.J = {g[6:]: self.V[sorted({i for f in fs for i in f})].mean(0) for g, fs in self.groups.items() if g.startswith('joint-')}
        self.stand()

    def add(self, name, w):
        for side in ('l', 'r') if '{}' in name else ('',):
            p = self.data / 'targets' / (name.format(side) + '.target.gz')
            if not p.exists(): print('no target', p.name); continue
            for l in gzip.open(p, 'rt'):
                q = l.split()
                if len(q) == 4 and q[0][0] != '#': self.V[int(q[0])] += w * np.array([float(v) for v in q[1:]])

    def stand(self):
        J = self.J; M = {}
        def seg(a, b, A, B, k):
            """Carries the segment a-b onto A-B, thickness scaled by k."""
            u, U = unit(b - a), unit(B - A); s = np.linalg.norm(B - A) / np.linalg.norm(b - a); R = turn(u, U); L = R @ (k * np.eye(3) + (s - k) * np.outer(u, u)); return L, A - L @ a
        hip = (J['l-upper-leg'] + J['r-upper-leg']) / 2; sho = (J['l-shoulder'] + J['r-shoulder']) / 2; legs = np.linalg.norm(J['r-upper-leg'] - J['r-knee']) + np.linalg.norm(J['r-knee'] - J['r-ankle']); k = (THIGH + SHIN) / legs; self.k = k
        ky = (SH[1] - HP[1]) / (sho[1] - hip[1]); kx = (SH[0] - .012) / abs(J['r-shoulder'][0]); T = np.diag([(k + kx) / 2, ky, k * 1.02]); trunk = (T, np.array([0, HP[1], 0]) - T @ [0, hip[1], (hip[2] + sho[2]) / 2]); print(f'k {k:.3f} ky {ky:.3f} kx {kx:.3f}')
        for b in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'): M[b] = trunk
        ey = (self.V[sorted({i for f in self.groups['helper-l-eye'] for i in f})].mean(0) + self.V[sorted({i for f in self.groups['helper-r-eye'] for i in f})].mean(0)) / 2; kh = k * 1.07; H = kh * np.eye(3); M['head'] = (H, np.array([0, .7275, -.0765]) - H @ ey); self.kh = kh
        n0, n1 = J['neck'], J['head']; A = trunk[0] @ n0 + trunk[1]; B = H @ n1 + M['head'][1]; M['neck_01'] = seg(n0, n1, A, B, k * 1.06)
        for s, m in (('l', -1), ('r', 1)):
            f = np.array([m, 1, 1]); at = lambda o, d, t: (o + d * t) * f
            M['upperarm_' + s] = seg(J[s + '-shoulder'], J[s + '-elbow'], at(SH, aD, .0), at(SH, aD, UARM), k * 1.06)
            M['lowerarm_' + s] = seg(J[s + '-elbow'], J[s + '-hand'], at(SH, aD, UARM), at(SH, aD, WRIST), k * 1.14)
            a, b = J[s + '-hand'], (J[s + '-finger-2-1'] + J[s + '-finger-3-1'] + J[s + '-finger-4-1']) / 3; R = turn(b - a, aD * f) * k * 1.1; M['hand_' + s] = (R, at(SH, aD, WRIST) - R @ a)
            for b in self.bones:
                if b[-2:] == '_' + s and b.split('_')[0] in ('thumb', 'index', 'middle', 'ring', 'pinky'): M[b] = M['hand_' + s]
            M['thigh_' + s] = seg(J[s + '-upper-leg'], J[s + '-knee'], HP * f, at(HP, lD, THIGH), k * 1.02); M['calf_' + s] = seg(J[s + '-knee'], J[s + '-ankle'], at(HP, lD, THIGH), at(HP, lD, THIGH + SHIN), k * 1.08)
            R = k * np.eye(3); M['foot_' + s] = M['ball_' + s] = (R, at(HP, lD, THIGH + SHIN) - R @ J[s + '-ankle'])
        W = self.W / np.maximum(self.W.sum(1, keepdims=True), 1e-9); out = np.zeros_like(self.V)
        for i, b in enumerate(self.bones):
            if b == 'Root': continue
            L, t = M[b]; out += W[:, i:i + 1] * (self.V @ L.T + t)
        lone = self.W.sum(1) == 0; L, t = M['head']; out[lone] = self.V[lone] @ L.T + t
        for g in self.groups:  # eyes, teeth and lashes go with the head
            if g.startswith('helper-') and any(q in g for q in ('eye', 'teeth', 'tongue')): i = sorted({i for f in self.groups[g] for i in f}); out[i] = self.V[i] @ L.T + t
        # Fitted to the outline of the reference players: fuller thighs that grow outwards and leave daylight between them, wide hips, strong knees, slim ankles.
        q = out.copy(); q[:, 0] = np.abs(q[:, 0]); t = (q - HP) @ lD; n = np.array([-lD[1], lD[0], 0]); o = (q - HP) @ n; z = q[:, 2]; part = lambda *b: W[:, [self.bones.index(x + s) for x in b for s in ('_l', '_r')]].sum(1); leg = part('thigh', 'calf'); m = np.where(out[:, :1] < 0, -1, 1)
        f = np.interp(t, [0, .06, .12, .2, .27, .34, .41, .49, .56, .63, .71, .8], [1.05, 1.15, 1.2, 1.17, 1.13, 1.27, 1.17, 1.27, 1.1, .88, .9, 1]); keep = np.interp(t, [.0, .1, .3, .44, .6], [.2, 1, 1, .3, 0]); do = (f - 1) * o + keep * np.minimum(.018, .11 * (f - 1)) + .16 * keep * np.maximum(-o, 0); dz = (f - 1) * (z - .01); out = out + leg[:, None] * (do[:, None] * n * np.c_[m, np.ones(len(m)), np.ones(len(m))] + dz[:, None] * [0, 0, 1])
        hip = part('thigh') + W[:, self.bones.index('pelvis')]; out[:, 0] *= 1 + .1 * np.exp(-((out[:, 1] + .05) / .075) ** 2) * hip
        waist = W[:, [self.bones.index(b) for b in ('pelvis', 'spine_01', 'spine_02', 'spine_03')]].sum(1) * np.exp(-((out[:, 1] - .15) / .105) ** 2); out[:, 0] *= 1 + .15 * waist; out[:, 2] *= 1 + .08 * waist  # a middle to match the rest of him
        self.P = out; self.M = M; self.Wn = W
        self.F = {}
        for s in 'lr':  # finger joints, where they ended up
            L, t = M['hand_' + s]; self.F[s] = [[L @ J[f'{s}-finger-{i}-{j}'] + t for j in (1, 2, 3, 4)] for i in range(1, 6)]

    def fingers(self, P, side, pose):
        """Bends the fingers: pose is, for thumb to little finger, three bends and a spread, in degrees."""
        P = P.copy(); names = ('thumb', 'index', 'middle', 'ring', 'pinky'); m = 1 if side == 'r' else -1; K = self.F[side]; row = np.array(K[4][0]) - np.array(K[1][0]); along = aD * [m, 1, 1]; palm = unit(np.cross(row, along)) * m; self.palm = palm
        if palm @ np.array([-m, 0, 0]) < 0: palm = -palm
        for n, (a, b, c, sp) in enumerate(pose):
            j = [np.array(q) for q in K[n]]; d = unit(j[3] - j[0]); ax = unit(np.cross(d, palm)); L = np.eye(3); t = np.zeros(3); idx = [self.bones.index(f'{names[n]}_0{q}_{side}') for q in (1, 2, 3)]
            if n == 0: ax = unit(np.cross(d, unit(palm + .9 * unit(row))))
            X = []
            for q, ang in enumerate((a, b, c)):
                o = L @ j[q] + t; R = spin(L @ ax, np.radians(ang))
                if q == 0: R = spin(palm, np.radians(sp) * m) @ R
                L = R @ L; t = o - L @ j[q]; X.append((L, t))
            src = P.copy(); w = self.Wn[:, idx]; sel = w.sum(1) > 0; D = np.zeros_like(P[sel])
            for q in range(3): L_, t_ = X[q]; D += w[sel][:, q:q + 1] * (src[sel] @ L_.T + t_ - src[sel])
            P[sel] += D
        return P


    def grasp(self, side, f, gap=.0022):
        """Lays the hand on a solid f and closes the fingers joint by joint until each one touches it."""
        m = 1 if side == 'r' else -1; names = ('thumb', 'index', 'middle', 'ring', 'pinky'); K = self.F[side]; row = np.array(K[4][0]) - np.array(K[1][0]); along = aD * [m, 1, 1]; palm = unit(np.cross(row, along)); palm = palm if palm[0] * m < 0 else -palm
        W = lambda b: self.Wn[:, self.bones.index(b)]; hand = W('hand_' + side) + sum(W(f'{n}_0{q}_{side}') for n in names for q in (1, 2, 3)); o = (SH + aD * WRIST) * [m, 1, 1]; ax = unit(np.cross(along, palm)); body = hand > .5
        def bend(P, w, o, ax, a): R = spin(ax, np.radians(a)); return P + w[:, None] * ((P - o) @ R.T + o - P)
        best = 0
        for a in np.arange(-10, 32, 1.5):  # the wrist, until the palm meets it
            if f(bend(self.P, hand, o, ax, a)[body & (self.Wn[:, self.bones.index('hand_' + side)] > .6)]).min() < gap: break
            best = a
        P = bend(self.P, hand, o, ax, best); R = spin(ax, np.radians(best)); J = [[R @ (np.array(q) - o) + o for q in k] for k in K]; palm = R @ palm; row = unit(R @ row); said = [round(float(best))]
        for n, name in enumerate(names):
            j = J[n]; spread = (0, 4, 1, -4, -9)[n] * m; w = [W(f'{name}_0{q}_{side}') for q in (1, 2, 3)]; tail = [sum(w[q:]) for q in range(3)]
            if n: P = bend(P, tail[0], j[0], palm, spread); S = spin(palm, np.radians(spread)); j = [j[0]] + [S @ (q - j[0]) + j[0] for q in j[1:]]
            sel = tail[0] > .5; Pf = P[sel]; T = [t[sel] for t in tail]; d = unit(j[1] - j[0]); a_ = unit(np.cross(d, unit(palm + (.35 * -row if n == 0 else 0)))); most = (48, 40, 40) if n == 0 else (74, 92, 58)
            def curl(ang):  # all three joints together, as a hand closes
                X, k = Pf, list(j)
                for q in range(3): X = bend(X, T[q], k[q], a_, ang[q]); R_ = spin(a_, np.radians(ang[q])); k = k[:q + 1] + [R_ @ (u - k[q]) + k[q] for u in k[q + 1:]]
                return X
            now = np.array([-14., 0, 0]) if n else np.array([-16., 0, 0]); going = np.array([1, 1, 1], bool); rate = np.array([.8, 1., .55]) if n else np.array([1, .8, .7])
            for _ in range(160):  # whichever part has touched stops, and the joints beyond it go on
                nxt = np.minimum(now + rate * going, most); X = curl(nxt); near = [(f(X[T[q] - (T[q + 1] if q < 2 else 0) > .5]).min() if (T[q] - (T[q + 1] if q < 2 else 0) > .5).any() else 1) for q in range(3)]; hit = next((q for q in (2, 1, 0) if near[q] < gap), None)
                if hit is not None: going[:hit + 1] = False
                else: now = nxt
                if not going.any() or (now >= most)[going].all() or (n and now.sum() > 118): break
            P = P.copy(); P[sel] = curl(now); said.append(np.round(now).astype(int).tolist())
        print('grasp', side, said, 'nearest', round(float(f(P[body]).min()) * 1000, 1), 'mm'); return P


if __name__ == '__main__':
    import sys
    m = Man(sys.argv[1]); P = m.P; b = sorted({i for f in m.groups['body'] for i in f}); print('low', P[b].min(0), 'high', P[b].max(0)); print({k: v.round(3).tolist() for k, v in m.J.items() if k in ('l-shoulder', 'r-shoulder', 'l-hand', 'pelvis', 'head', 'neck')})
