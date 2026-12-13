"""Kes v2.2 checkpoint A (take 3): the review renders, in the game's teal colourway (flat colours, no textures).

    python3 -I tools/blender/kes2_review.py <work dir> [<dir for the three JPEGs, e.g. dist-plan>]

Builds Kes (kes2.assemble.build_v3) in the look KES_LOOK picks (kes2/looks.py), prints the game mesh's estimated
triangles, renders the turnaround, the head and three details with Cycles in matte studio light, and writes
kes-v22-{turn,head,detail}.jpg for the slim look, kes-v22-soft-{turn,head,detail}.jpg for the soft one.
"""
import sys, math, time, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from PIL import Image
out = sys.argv[1]
dist = sys.argv[2] if len(sys.argv) > 2 else None
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
from kes2 import assemble as A, body as B, config as C, gear, geom, head as HD, looks
t0 = time.time()
kes = A.build_v3()
k = kes.k
print('build', round(time.time() - t0, 1), flush=True)

def lin(hexs, scale=1.0):
    h = hexs.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(scale * (x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)

tw = C.COLOURWAYS['teal']
S = C.SHARED
COL = {'skin': lin(S['skin']), 'top': lin(tw['top']), 'trousers': lin(tw['trousers']), 'sock': lin(S['sock']),
       'shoe': lin(S['boot']), 'sole': lin(S['sole']), 'hair': lin(S['hair']), 'collar': lin(tw['top'], 0.86),
       'cuff': lin(tw['top'], 0.86), 'hem': lin(tw['top'], 0.86), 'turnup': lin(tw['trousers']),
       'metal': lin(S['metal']), 'receiver': lin(S['receiver']), 'antenna': lin(S['antenna']), 'orrin': lin(S['orrin'])}
# matte studio values (the owner, 2026-12-13): 0.80-0.90 on hair, skin and cloth, 0.35 on the steel
ROUGH = {'skin': 0.82, 'top': 0.88, 'trousers': 0.88, 'sock': 0.90, 'shoe': 0.75, 'sole': 0.88, 'hair': 0.88,
         'collar': 0.88, 'cuff': 0.88, 'hem': 0.88, 'turnup': 0.88, 'metal': 0.35, 'receiver': 0.6, 'antenna': 0.6,
         'orrin': 0.5}
mats = {}
def mat(name):
    if name not in mats:
        m = bpy.data.materials.new('rv_' + name); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*COL[name], 1)
        b.inputs['Roughness'].default_value = ROUGH[name]
        if name == 'metal':
            b.inputs['Metallic'].default_value = 1.0
        if name == 'orrin':
            b.inputs['Emission Color'].default_value = (*COL[name], 1)
            b.inputs['Emission Strength'].default_value = 4.0
        mats[name] = m
    return mats[name]

coll = A.collection('review')
def add(name, v, f, regions):
    ob = A.mesh_object(name, v, f, coll)
    names = sorted(set(regions))
    for r in names:
        ob.data.materials.append(mat(r))
    idx = np.array([names.index(r) for r in regions], dtype=np.int32)
    ob.data.polygons.foreach_set('material_index', idx)
    return ob

bv, bf, bm = kes.body
# the body: its regions' colours blended per vertex (as the painted texture will be), not per face
keys = ['skin', 'top', 'trousers', 'sock']
wts = np.stack([np.clip(bm[r], 0.0, 1.0) for r in keys], axis=1)
wts /= np.maximum(wts.sum(axis=1, keepdims=True), 1e-6)
cols = wts @ np.array([COL[r] for r in keys])
rough = wts @ np.array([ROUGH[r] for r in keys])
ob = A.mesh_object('body', bv, bf, coll)
attr = ob.data.color_attributes.new('reg', 'FLOAT_COLOR', 'POINT')
attr.data.foreach_set('color', np.hstack([cols, np.ones((len(cols), 1))]).ravel())
ra = ob.data.attributes.new('rough', 'FLOAT', 'POINT')
ra.data.foreach_set('value', rough)
m = bpy.data.materials.new('rv_body'); m.use_nodes = True
nt = m.node_tree
b = nt.nodes['Principled BSDF']
ca = nt.nodes.new('ShaderNodeAttribute'); ca.attribute_name = 'reg'
rr = nt.nodes.new('ShaderNodeAttribute'); rr.attribute_name = 'rough'
nt.links.new(ca.outputs['Color'], b.inputs['Base Color'])
nt.links.new(rr.outputs['Fac'], b.inputs['Roughness'])
ob.data.materials.append(m)
add('head', kes.head[0], kes.head[1], ['skin'] * len(kes.head[1]))
for s_, (sv, sf) in kes.shoes.items():
    add(f'shoe_{s_}', sv, sf, ['shoe'] * len(sf))
for p in kes.parts:
    v, f = (p.hi if p.hi is not None else (p.verts, p.faces))
    add(p.name, v, f, [p.region] * len(f))

# the game mesh, estimated: MakeHuman's low topology without its head; QuadriFlow for the head, hair and shoes
lo = k.lo
cp, cn = gear.neckline_plane(k)
hw = lo.weights[:, k.names.index('head')]
drop = ((((lo.verts - cp) @ cn) > 0.004) & (np.abs(lo.verts[:, 0]) < 0.07)) | (hw > 0.3)
lo_faces = [f for f in lo.faces if not all(drop[i] for i in f)]
counts = {'body': len(geom.triangles(lo_faces))}
for name, (v, f), target in (('head', kes.head, 300), ('hair', (kes.parts[-1].verts, kes.parts[-1].faces), 420),
                             ('shoe_L', kes.shoes['L'], 160), ('shoe_R', kes.shoes['R'], 160)):
    qv, qf = A.quadriflow(name, v, f, target, 0.0015)
    counts[name] = len(geom.triangles(qf))
for p in kes.parts:
    if p.name != 'hair':
        counts[p.name] = len(geom.triangles(p.faces))
print('game triangles', sum(counts.values()), counts, flush=True)
allv = np.vstack([bv, kes.parts[-1].verts])
print('height', round(float(allv[:, 2].max()), 4), flush=True)

sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('w'); sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.20, 0.21, 0.22, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
for name, rot, en in (('key', (50, 0, -35), 3.0), ('rim', (60, 0, 160), 1.8)):
    l = bpy.data.objects.new(name, bpy.data.lights.new(name, 'SUN')); l.data.energy = en
    l.rotation_euler = [math.radians(x) for x in rot]; sc.collection.objects.link(l)
for c in ('kes2_work', 'kes2_preview'):
    cc = bpy.data.collections.get(c)
    if cc:
        for o in cc.objects:
            o.hide_render = True
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam)
cam.data.type = 'ORTHO'; sc.camera = cam

def centred(yaw, p):
    a = math.radians(yaw)
    return float(p[0] * math.cos(a) + p[1] * math.sin(a))

hr = k.J['hand_R']
cuff_c = k.cuffs['R'][0]
shots = {
    'front': (0, 0.0, 0.67, 1.42, (380, 516)), 'q34': (-35, 0.0, 0.67, 1.42, (380, 516)),
    'side': (90, 0.0, 0.67, 1.42, (380, 516)), 'back': (180, 0.0, 0.67, 1.42, (380, 516)),
    'hfront': (0, 0.0, 1.165, 0.33, (420, 420)), 'hside': (90, 0.0, 1.165, 0.33, (420, 420)),
    'hback': (160, 0.0, 1.165, 0.33, (420, 420)),
    'chest': (-28, centred(-28, (-0.02, -0.05)), 0.975, 0.25, (400, 400)),
    'cuff': (-70, centred(-70, cuff_c), float(cuff_c[2]) - 0.01, 0.17, (400, 400)),
    'feet': (-30, 0.0, 0.085, 0.31, (400, 400)),
}
for name, (yaw, cx, cz, osz, res) in shots.items():
    a = math.radians(yaw)
    cam.data.ortho_scale = osz
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    cam.location = (cx * math.cos(a) + 6 * math.sin(a), cx * math.sin(a) - 6 * math.cos(a), cz)
    cam.rotation_euler = (math.radians(90), 0, a)
    sc.render.filepath = f'{out}/{name}.png'
    bpy.ops.render.render(write_still=True)

def sheet(names, path):
    ims = [Image.open(f'{out}/{n}.png').convert('RGB') for n in names]
    W = sum(i.width for i in ims); H = max(i.height for i in ims)
    s = Image.new('RGB', (W, H), (51, 53, 56))
    x = 0
    for i in ims:
        s.paste(i, (x, 0)); x += i.width
    s.save(path, quality=88)
    print('wrote', path, s.size, flush=True)

target = dist or out
stem = {'slim': 'kes-v22', 'soft': 'kes-v22-soft'}[looks.ACTIVE]
sheet(['front', 'q34', 'side', 'back'], f'{target}/{stem}-turn.jpg')
sheet(['hfront', 'hside', 'hback'], f'{target}/{stem}-head.jpg')
sheet(['chest', 'cuff', 'feet'], f'{target}/{stem}-detail.jpg')
print('done', round(time.time() - t0, 1), flush=True)
