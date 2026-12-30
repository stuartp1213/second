"""Clothes: each garment is cut a little too big, gathered where it is held, and left to hang
on him in Blender's cloth simulation until it stops moving. python wear.py DATA OUT garment..."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy, numpy as np
import scene as S, forms as K, man
from man import HP, SH

HEM, SLEEVE, KNEE = .098, .148, .512

def drape(name, V, F, over, to, pin, grow, frames=26, bend=1.2, stiff=20, grav=.8, dist=.0025, quality=5, back=None):
    """Lets the cloth V, F settle over the solids in `over`. Points with pin=1 are carried to `to` in the first half; grow is how much longer than cut each part would like to be."""
    s = bpy.context.scene; o = S.put(name, V, F); o.shape_key_add(name='cut'); k = o.shape_key_add(name='held'); k.data.foreach_set('co', np.asarray(to, float).ravel())
    k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=max(2, frames // 2))
    for n, w in (('pin', pin), ('grow', np.clip(grow / max(grow.max(), 1e-6), 0, 1))):
        g = o.vertex_groups.new(name=n); [g.add([int(i)], float(w[i]), 'REPLACE') for i in np.nonzero(w > 1e-4)[0]]
    for v, f in over: b = S.put('solid', v, f); b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .0015; b.collision.cloth_friction = 6
    c = o.modifiers.new('cloth', 'CLOTH'); q = c.settings; q.quality = quality; q.mass = .2; q.tension_stiffness = q.compression_stiffness = stiff; q.shear_stiffness = 5; q.bending_stiffness = bend; q.bending_damping = .5; q.air_damping = 3
    q.vertex_group_mass = 'pin'; q.pin_stiffness = 1; q.vertex_group_shrink = 'grow'; q.shrink_min = 0; q.shrink_max = -float(grow.max()); q.effector_weights.gravity = grav; c.collision_settings.distance_min = dist; c.collision_settings.collision_quality = 2
    c.point_cache.frame_end = s.frame_end = frames
    for f in range(1, frames + 1): s.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); P = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', P); return P.reshape(-1, 3)

def body(m, keep, lift=0, sub=1):
    """Part of the man, finely divided, pushed out by lift(points)."""
    S.clear(); F = [f for f in m.groups['body'] if keep(m.P[f].mean(0))]; o = S.put('b', m.P, F); S.do(o, 'SUBSURF', levels=sub); S.do(o, 'TRIANGULATE'); V, F = K.tidy(S.verts(o), S.faces(o)); n = K.normals(V, F); return V + n * (lift(V) if callable(lift) else lift)[:, None] if callable(lift) else V + n * lift, F

def solid(V, F, h=.006, n=6):
    """One closed skin round everything in V, F."""
    S.clear(); o = S.put('s', V, F); S.do(o, 'REMESH', mode='VOXEL', voxel_size=h, adaptivity=0); S.do(o, 'SMOOTH', factor=.5, iterations=n); S.do(o, 'TRIANGULATE'); return S.verts(o), np.array(S.faces(o))

def calm(V, F, k, n=14):
    """Irons out the small crumples and keeps the big folds."""
    return V + k * (K.relax(V, F, .5, n, K.rim(F)) - V)
def jersey(m):
    top = lambda p: K.pads(p); Vp, Fp = K.sample(top, (-.42, -.02, -.24), (.42, .62, .24), .007)
    def cut(p):  # wide and straight from the chest down
        q = K.fold(p); t = K.armT(q); d = K.pads(p); w = K.tube(q, [[-.02, .163, .136, .002], [.12, .164, .133, .002], [.3, .18, .136, .0], [.42, .18, .128, 0]]); w = K.smax(w, p[:, 1] - .4, .04); s = K.cone(q, K.arm(.04), K.arm(.19), .082, .078); return K.smin(K.smin(d, w, .03), s, .025) - .005
    V, F = K.sample(cut, (-.45, .0, -.25), (.45, .64, .25), .0095); q = K.fold(V); t = K.armT(q); x, y, z = V.T
    vee = np.where(z < .02, (.475 + 1.12 * q[:, 0] - y) * .66, 9); ring = K.hyp(x, z * .95 + .012) - .09 + np.maximum(0, .55 - y) * 2.2
    V, F = K.clip(V, F, np.maximum.reduce([.045 - y, np.where((q[:, 0] > .2) & (t > .05), t - SLEEVE, -1), -vee, -ring])); V = K.hem(V, F); V = K.relax(V, F, .3, 3, K.rim(F)); R = K.rim(F); q = K.fold(V); t = K.armT(q); x, y, z = V.T; edge = np.zeros(len(V), bool); edge[R] = True
    to = V.copy(); low = y < .075; hem = edge & (y < .1); to[low] = V[low] * [.93, 1, .9] + [0, .034, 0]  # tucked in, with some to spare above the belt
    cuff = edge & (q[:, 0] > .2) & (t > .1); c = K.arm(SLEEVE) * np.c_[np.sign(x), np.ones(len(V)), np.ones(len(V))]; to[cuff] = c[cuff] + (V[cuff] - c[cuff]) * .93
    pin = np.zeros(len(V)); pin[low] = 1; pin[edge] = 1; grow = .012 + .022 * K.smooth(.34, .2, y) + .02 * (q[:, 0] > .2) * K.smooth(.06, .12, t); return calm(drape('jersey', V, F, [(Vp, Fp)], to, pin, grow, frames=30, bend=6, stiff=26), F, .6), F

def trousers(m):
    keep = lambda c: c[1] < .16 and K.legT(K.fold(c[None]))[0] < .6; Vb, Fb = body(m, keep, K.guards, 2); lift = lambda p: K.guards(p) + .0075
    V, F = body(m, lambda c: True, lift, 1); V, F = solid(V, F, .0075, 4); V, F = K.clip(V, F, V[:, 1] - .092); q = K.fold(V); t = K.legT(q); far = K.smooth(.3, .34, np.abs(V[:, 0])); V, F = K.clip(V, F, np.maximum(far - .5, np.where(V[:, 1] < -.1, t - KNEE, -1))); V = K.relax(V, F, .3, 2, K.rim(F)); q = K.fold(V); t, o, z = K.limb(V); y = V[:, 1]
    edge = np.zeros(len(V), bool); edge[K.rim(F)] = True; pin = np.zeros(len(V)); pin[edge | (y > .06)] = 1; to = V.copy()
    pad = np.maximum(K.smooth(.02, -.01, K.rbox(o - .006, t - .205, .052, .1, .04)), K.smooth(.02, -.01, K.rbox(o, t - .452, .044, .054, .034))) * (z < 0)
    grow = .008 + .035 * np.exp(-((t - .43) / .06) ** 2) * (z > -.02) + .025 * np.exp(-((y + .09) / .055) ** 2) * (q[:, 0] < .16) + .02 * K.smooth(.4, .5, t); grow *= 1 - pad
    return calm(drape('trousers', V, F, [(Vb, Fb)], to, pin, grow, frames=22, bend=2, stiff=25, grav=.25, dist=.002), F, .35, 6), F

# ---- the lighter games: a loose shirt outside a pair of shorts
CUTS = {'r': dict(hem=-.05, sleeve=.2, shorts=.225, slack=.006, cuff=(.064, .07), w=.172, neck=.074, dip=1.6), 's': dict(hem=-.085, sleeve=.215, shorts=.32, slack=.013, cuff=(.072, .086), w=.182, neck=.073, dip=1.9)}
def near(V, F):
    """Signed distance to a dense closed mesh, good enough a few centimetres out."""
    from scipy.spatial import cKDTree
    n = K.normals(V, F); t = cKDTree(V)
    def f(p): d, i = t.query(p, k=4); w = 1 / (d + 1e-5); w /= w.sum(1)[:, None]; return (((p[:, None] - V[i]) * n[i]).sum(2) * w).sum(1)
    return f
def torso(m, up=.62): return body(m, lambda c: c[1] < up and not (abs(c[0]) > .27 and K.armT(K.fold(c[None]))[0] > .45 and c[1] > -.3) and not (c[1] < -.5), 0, 2)
def shorts(m, k):
    c = CUTS[k]; Vb, Fb = torso(m); skin = near(Vb, Fb)
    def cut(p): q = K.fold(p); end = c['shorts'] + .04; L = K.cone(q, K.leg(.02, -.012, .004), K.leg(end, -.008, .012), .1 + c['slack'], .1 + 1.4 * c['slack']); L = np.where(p[:, 1] < -.115, np.maximum(L, .006 + .1 * (-.115 - p[:, 1]) - q[:, 0]), L); return K.smin(K.smin(skin(p) - .006, L, .03), K.tube(q, [[-.1, c['w'], .13, -.022], [.06, .156, .106, -.03], [.12, .154, .102, -.03]]), .02)
    V, F = K.sample(cut, (-.3, -.46, -.2), (.3, .12, .16), .0085); q = K.fold(V); t = K.legT(q); V, F = K.clip(V, F, np.maximum(V[:, 1] - .075, np.where(V[:, 1] < -.1, t - c['shorts'] - .12 * (q[:, 0] - .1), -1))); V = K.hem(V, F); V = K.relax(V, F, .3, 3, K.rim(F)); y = V[:, 1]; q = K.fold(V); t = K.legT(q)
    pin = K.smooth(.035, .05, y); grow = .008 + .03 * np.exp(-((y + .08) / .06) ** 2) + .03 * K.smooth(.1, c['shorts'], t); return drape('shorts', V, F, [(Vb, Fb)], V, pin, grow, frames=26, bend=1.6, stiff=22, grav=.9, dist=.002), F
def shirt(m, k):
    c = CUTS[k]; Vb, Fb = torso(m); skin = near(Vb, Fb); d = np.load(Path(sys.argv[2]) / f'shorts-{k}.npz'); Vs, Fs = d['V'], d['F']; under = near(Vs, Fs); w = c['w']
    def cut(p): q = K.fold(p); T = K.tube(q, [[-.13, w + .02, .157, -.022], [0, w + .012, .143, -.024], [.12, w + .006, .134, -.026], [.25, w + .006, .13, -.024], [.36, w + .004, .13, -.026], [.44, w, .11, -.02]]); T = K.smax(T, p[:, 1] - .42, .05); r0, r1 = c['cuff']; A = K.cone(q, K.arm(.02, -.004, -.006), K.arm(c['sleeve'] + .03, -.004, -.008), r0 + .006, r1); s = skin(p) - .007 - c['slack'] * .4; return K.smin(K.smin(np.where(p[:, 1] < .0, 9, s), T, .03), A, .04)
    V, F = K.sample(cut, (-.46, -.12, -.21), (.46, .64, .16), .0088); q = K.fold(V); t = K.armT(q); x, y, z = V.T; ring = K.hyp(x, (z + .022) * .95) - c['neck'] + np.maximum(0, .548 - y) * c['dip'] * np.where(z < -.02, 1, 1.9)
    V, F = K.clip(V, F, np.maximum.reduce([y - .6, c['hem'] + .35 * x * x - y, np.where((q[:, 0] > .2) & (t > .05), t - c['sleeve'], -1), -ring])); V = K.hem(V, F, 20); V = K.relax(V, F, .3, 3, K.rim(F)); y = V[:, 1]; edge = np.zeros(len(V), bool); edge[K.rim(F)] = True; q = K.fold(V); t = K.armT(q)
    pin = np.zeros(len(V)); pin[edge & (y > .4) & (q[:, 0] < .16)] = 1; pin = np.maximum(pin, .25 * K.smooth(.5, .54, y) * (q[:, 0] < .16)); grow = .008 + (.012 if k == 'r' else .024) * K.smooth(.3, .1, y) + .03 * (q[:, 0] > .2) * K.smooth(.05, .14, t)
    return calm(drape('shirt', V, F, [(Vb, Fb), (Vs, Fs)], V, pin, grow, frames=36, bend=5 if k == 'r' else 4, stiff=24, grav=1, dist=.0022), F, .6, 10), F

if __name__ == '__main__':
    m = man.Man(sys.argv[1]); out = Path(sys.argv[2])
    for g in sys.argv[3:]: t = time.time(); n, *a = g.split('-'); V, F = globals()[n](m, *a); np.savez(out / (g + '.npz'), V=V, F=F); print(g, len(V), len(F), round(time.time() - t, 1), 's')
