"""Pictures of scanned trees, for the trees behind the small-town ground. Run it with a Python that has Blender (bpy):
  python -I tools/trees.py MODEL.gltf OUT 0,120 512 [part of the model]     two PNGs of one tree, the colour and which way each leaf faces
  python -I tools/trees.py pack A B C D                                      puts four of those in art/trees.jpg and art/trees-n.jpg
Models: Poly Haven (CC0, polyhaven.com) island_tree_01 at 0,120 and at 200,80; tree_small_02 at 0,130,250; fir_sapling_medium at 0,95."""
import sys, math, os
if sys.argv[1] == 'pack':
    import numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as G
    C, X = [], []
    for f in sys.argv[2:]:
        c = np.asarray(Image.open(f + '-col.png').convert('RGBA'), float) / 255; n = np.asarray(Image.open(f + '-nrm.png').convert('RGBA'), float) / 255; a = c[..., 3:]
        def spread(v): # carry the colour out past the edge, so that it does not fade to black there
            o, w = v * a, a.copy()
            for r in (1, 2, 5, 14): b, q = G(v * a, (r, r, 0)), G(a, (r, r, 0)); k = np.clip(1 - w, 0, 1); o += k * b / np.maximum(q, 1e-4) * (q > 1e-3); w = np.clip(w + k * (q > 1e-3), 0, 1)
            return o
        C.append(spread(c[..., :3])); m = spread(n[..., :3]); X.append(np.dstack([m[..., 0], m[..., 1], a[..., 0]]))
    for k, l in (('trees', C), ('trees-n', X)): f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art', k + '.jpg'); Image.fromarray((np.clip(np.hstack(l), 0, 1) * 255).astype('uint8')).save(f, quality=80, subsampling=0, optimize=True); print(k, os.path.getsize(f) >> 10, 'KB')
    sys.exit()
import bpy
src, out, turn, size, pick = sys.argv[1], sys.argv[2], [float(x) for x in sys.argv[3].split(',')], int(sys.argv[4]), sys.argv[5] if len(sys.argv)>5 else ''
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); sc=bpy.context.scene
obs=[o for o in sc.objects if o.type=='MESH']; print([ (o.name,len(o.data.polygons)) for o in obs])
if pick: 
    for o in obs:
        if pick not in o.name: bpy.data.objects.remove(o)
    obs=[o for o in sc.objects if o.type=='MESH']
from mathutils import Vector, Matrix
def bounds():
    bpy.context.view_layer.update(); P=[o.matrix_world@Vector(c) for o in obs for c in o.bound_box]; return [min(p[i] for p in P) for i in range(3)],[max(p[i] for p in P) for i in range(3)]
lo,hi=bounds()
F=[o.matrix_world@v.co for o in obs for v in list(o.data.vertices)[::7]]; F=[v for v in F if lo[2]+(hi[2]-lo[2])*.06<v.z<lo[2]+(hi[2]-lo[2])*.1]; cx,cy=(sorted(v.x for v in F)[len(F)//2],sorted(v.y for v in F)[len(F)//2]) if F else (0,0) # turn it round its own trunk
 
root=[o for o in obs if o.parent is None or o.parent not in obs]
H=hi[2]-lo[2]; print('height',H,'width',hi[0]-lo[0],hi[1]-lo[1])
for o in root: o.matrix_world=Matrix.Translation((-cx,-cy,-lo[2]))@o.matrix_world
base=[o.copy() for o in obs]; first=list(obs)
for k,t in enumerate(turn): # one or two copies turned round the trunk make a fuller crown
    if k==0:
        for o in first: o.matrix_world=Matrix.Rotation(math.radians(t),4,'Z')@o.matrix_world
    else:
        for o in base:
            c=o.copy(); sc.collection.objects.link(c); c.matrix_world=Matrix.Rotation(math.radians(t),4,'Z')@o.matrix_world
span=max(H,2*max(hi[0]-cx,cx-lo[0],hi[1]-cy,cy-lo[1])*.86)*1.02
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=span; cam.location=(0,-60,span/2-span*.005); cam.rotation_euler=(math.pi/2,0,0); cam.data.clip_end=200

sc.world=bpy.data.worlds.new('w')
sc.render.engine='CYCLES'; sc.cycles.samples=32; sc.cycles.use_denoising=False; sc.cycles.max_bounces=0; sc.cycles.transparent_max_bounces=24; sc.render.resolution_x=sc.render.resolution_y=size; sc.render.film_transparent=True
sc.cycles.device='CPU'; sc.render.threads_mode='FIXED'; sc.render.threads=2; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
mats={s.material for o in obs for s in o.material_slots if s.material}
for step in ('col','nrm'):
    for m in mats:
        nt=m.node_tree; N=nt.nodes; P=next(n for n in N if n.type=='BSDF_PRINCIPLED'); out_=next(n for n in N if n.type=='OUTPUT_MATERIAL')
        E=N.get('E_') or N.new('ShaderNodeEmission'); E.name='E_'; MX=N.get('MX_') or N.new('ShaderNodeMixShader'); MX.name='MX_'; TR=N.get('TR_') or N.new('ShaderNodeBsdfTransparent'); TR.name='TR_'
        al=P.inputs['Alpha']
        if al.links: nt.links.new(al.links[0].from_socket,MX.inputs[0])
        else: MX.inputs[0].default_value=1
        nt.links.new(TR.outputs[0],MX.inputs[1]); nt.links.new(E.outputs[0],MX.inputs[2]); nt.links.new(MX.outputs[0],out_.inputs['Surface'])
        if step=='col':
            bc=P.inputs['Base Color']; ao=N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value=span*.12; ao.samples=8
            if bc.links: nt.links.new(bc.links[0].from_socket,ao.inputs['Color'])
            else: ao.inputs['Color'].default_value=bc.default_value
            nt.links.new(ao.outputs['Color'],E.inputs['Color'])
        else:
            g=N.new('ShaderNodeNewGeometry'); vt=N.new('ShaderNodeVectorTransform'); vt.vector_type='NORMAL'; vt.convert_from='WORLD'; vt.convert_to='CAMERA'; ma=N.new('ShaderNodeVectorMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=(.5,.5,-.5); ma.inputs[2].default_value=(.5,.5,.5)
            nt.links.new(g.outputs['Normal'],vt.inputs[0]); nt.links.new(vt.outputs[0],ma.inputs[0]); nt.links.new(ma.outputs[0],E.inputs['Color'])
    sc.view_settings.view_transform='Standard' if step=='col' else 'Raw'; sc.render.filepath=f'{out}-{step}.png'; bpy.ops.render.render(write_still=True)
print('span',span)
