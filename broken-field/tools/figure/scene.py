"""Small helpers round Blender: meshes in and out, and a quick look from a few sides."""
import bpy, math
import numpy as np
from mathutils import Vector, Matrix

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.gravity = (0, -9.81, 0); return s
def put(name, V, F, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [list(map(int, f)) for f in F]); me.validate(); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def do(o, kind, **k):
    m = o.modifiers.new(kind.lower(), kind)
    for a, v in k.items(): setattr(m, a, v)
    only(o); bpy.ops.object.modifier_apply(modifier=m.name); return o
def verts(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def setv(o, V): o.data.vertices.foreach_set('co', np.asarray(V, float).ravel()); o.data.update()
def faces(o): return [tuple(p.vertices) for p in o.data.polygons]
def ink(name, col, rough=.6, metal=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m
def sheet(o, m): o.data.materials.clear(); o.data.materials.append(m); return o

def look(path, cams, size=(520, 900), samples=24):
    """cams: (eye, aim, field of view in degrees). One picture each, side by side is up to the caller."""
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'AgX'
    if not s.world: s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .75, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = .5
    if 'key' not in bpy.data.objects:
        for n, d, e, a in (('key', (-.55, -.75, .6), 3.6, 3), ('rim', (.7, -.35, -.75), 2.2, 6)): l = bpy.data.lights.new(n, 'SUN'); l.energy = e; l.angle = math.radians(a); o = bpy.data.objects.new(n, l); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(d).to_track_quat('-Z', 'Y'); s.collection.objects.link(o)
    c = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if c.name not in s.collection.objects: s.collection.objects.link(c)
    s.camera = c; c.rotation_mode = 'QUATERNION'; c.data.clip_start = .01
    for i, (eye, aim, fov) in enumerate(cams):
        z = (Vector(eye) - Vector(aim)).normalized(); x = Vector((0, 1, 0)).cross(z).normalized(); y = z.cross(x); c.matrix_world = Matrix((x, y, z)).transposed().to_4x4(); c.location = eye; c.data.angle = math.radians(fov); s.render.filepath = f'{path}-{i}.png'; bpy.ops.render.render(write_still=True)
