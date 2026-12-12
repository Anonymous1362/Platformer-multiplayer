"""Kes v2's parts gathered in Blender: the figure's pieces (head, top, trousers, hands), boots, gear and hair as low
(game) objects and their high (bake) twins, from the numpy builders in this package.
"""

import bpy  # noqa: F401 -- bmesh and mathutils import only after bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import body as B, boots, cloth, figure as F, gear, geom, hair as H

PIECE_COLOURS = {'head': (0.80, 0.62, 0.52), 'hand_L': (0.80, 0.62, 0.52), 'hand_R': (0.80, 0.62, 0.52),
                 'top': (0.22, 0.30, 0.29), 'trousers': (0.07, 0.075, 0.08)}
REGION_COLOURS = {  # flat preview colours (sRGB-ish linear), not the game's: those are composed after the bakes
    'body': (0.5, 0.5, 0.5), 'collar': (0.20, 0.28, 0.27), 'boot': (0.10, 0.085, 0.075), 'sole': (0.04, 0.04, 0.04), 'cuff': (0.22, 0.30, 0.29),
    'ankle_cuff': (0.07, 0.075, 0.08), 'hem': (0.22, 0.30, 0.29),
    'metal': (0.45, 0.46, 0.47), 'receiver': (0.06, 0.065, 0.07), 'antenna': (0.02, 0.02, 0.02),
    'hair': (0.012, 0.010, 0.009), 'orrin': (0.2, 1.0, 0.85),
}


HAIR_FACES = 620  # QuadriFlow's target for the game hair (quads)
HAND_RATIO = 0.75  # MakeHuman's proxy hands, decimated to fit the budget
QF_SCALE = 100.0


class Kes2:
    """Everything built: `k` (MakeHuman's body: joints, weights), `fig` (the stylised pieces), `parts` (gear.Part
    list, the figure's pieces first), `hair` (the builder)."""

    def __init__(self, k, fig, parts, hair, hair_dense, boots_by_side):
        self.k = k
        self.fig = fig
        self.parts = parts
        self.hair = hair
        self.hair_dense = hair_dense
        self.boots = boots_by_side


def raycaster(mesh):
    """Distance from a point to the surface of `mesh` (verts, faces) along a direction, for the hair."""
    verts, faces = mesh
    bvh = BVHTree.FromPolygons([tuple(v) for v in verts], [tuple(f) for f in faces])

    def cast(o, d):
        loc, _n, _i, dist = bvh.ray_cast(Vector(o), Vector(d), 1.0)
        if loc is None:
            raise RuntimeError(f'hair ray missed the head from {np.round(o, 3)} toward {np.round(d, 3)}')
        return dist

    return cast


def build(seed=7):
    k = B.Body()
    fig = F.Figure(k)
    for kind in ('top', 'trousers'):  # soft clothes: draped by the cloth simulation (cloth.py)
        fig.dense[kind] = cloth.drape(kind, fig, quadriflow)
    parts = []
    for name in ('head', 'top', 'trousers'):
        dv, df = fig.dense[name]
        v, f = quadriflow(name, dv, df, F.LO_FACES[name], F.VOXEL[name])
        part = gear.Part(name, v, f, 'body')
        part.piece = name
        parts.append(part)
    for s in 'LR':
        lv, lf, _hv, _hf = fig.hands[s]
        lv, lf = decimate(f'hand_{s}', lv, lf, HAND_RATIO)
        part = gear.Part(f'hand_{s}', lv, lf, 'body')
        part.piece = f'hand_{s}'
        parts.append(part)
    boots_by_side, boot_parts = gear.boot_parts(k, boots.Boot, (k.hi.verts, k.hi.faces))
    for part in boot_parts:
        if getattr(part, 'remesh', 0):
            part.verts, part.faces = quadriflow(part.name, part.verts, part.faces, part.remesh)
    parts += boot_parts + gear.build(fig, boots_by_side, parts[1])
    hair = H.Hair(k, raycaster(fig.dense['head']), seed)
    dv, df = hair.dense()
    hv, hf = quadriflow('hair', dv, df, HAIR_FACES, 0.0012)
    parts.append(gear.Part('hair', hv, hf, 'hair', rigid='head'))
    return Kes2(k, fig, parts, hair, (dv, df), boots_by_side)


def quadriflow(name, verts, faces, target, voxel=0.0015):
    """Blender's QuadriFlow on a dense closed mesh: clean quads near `target` faces. It runs a hundred times larger
    (it refuses edges under 0.1 mm, which a millimetre grid in metres is full of). If it still refuses the mesh
    (surface nets can leave a non-manifold spot), the mesh is voxel remeshed first (OpenVDB: always manifold),
    at slightly different sizes until it takes."""
    coll = collection('kes2_work')
    for attempt in range(4):
        ob = mesh_object(f'{name}_qf', np.asarray(verts) * QF_SCALE, faces, coll)
        if attempt:
            md = ob.modifiers.new('vox', 'REMESH')
            md.mode = 'VOXEL'
            md.voxel_size = voxel * QF_SCALE * (1.0 + 0.11 * (attempt - 1))
            md.adaptivity = 0.0
            dg = bpy.context.evaluated_depsgraph_get()
            clean = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
            bm = bmesh.new()
            bm.from_mesh(clean)
            bmesh.ops.dissolve_degenerate(bm, dist=0.002, edges=bm.edges)  # OpenVDB leaves a few near-zero edges
            bm.to_mesh(clean)
            bm.free()
            old = ob.data
            ob.modifiers.remove(md)
            ob.data = clean
            bpy.data.meshes.remove(old)
        before = len(ob.data.polygons)
        bpy.context.view_layer.objects.active = ob
        with bpy.context.temp_override(active_object=ob, object=ob, selected_objects=[ob],
                                       selected_editable_objects=[ob]):
            bpy.ops.object.quadriflow_remesh(target_faces=target, use_mesh_symmetry=False, use_preserve_sharp=False,
                                             use_preserve_boundary=False, preserve_attributes=False,
                                             smooth_normals=False, mode='FACES', seed=0)
        me = ob.data
        done = len(me.polygons) != before and len(me.polygons) < 4 * target
        v = np.array([x.co[:] for x in me.vertices]) / QF_SCALE
        f = [tuple(p.vertices) for p in me.polygons]
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
        if done:
            return v, f
    raise RuntimeError(f'QuadriFlow refused {name} after {attempt + 1} attempts')


def decimate(name, verts, faces, ratio):
    """Blender's collapse decimation (keeps the shape, fewer faces)."""
    coll = collection('kes2_work')
    ob = mesh_object(f'{name}_dec', verts, faces, coll)
    md = ob.modifiers.new('dec', 'DECIMATE')
    md.decimate_type = 'COLLAPSE'
    md.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    v = np.array([x.co[:] for x in me.vertices])
    f = [tuple(p.vertices) for p in me.polygons]
    old = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(old)
    bpy.data.meshes.remove(me)
    return v, f


def triangles(parts):
    return sum(len(geom.triangles(p.faces)) for p in parts)


# -- Blender objects --------------------------------------------------------------------------------------------

def collection(name):
    coll = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if coll.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(coll)
    return coll


def mesh_object(name, verts, faces, coll, uvs=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    me.validate(clean_customdata=False)
    me.update()
    if uvs is not None:
        layer = me.uv_layers.new(name='UVMap')
        flat = [c for poly in uvs for c in poly]
        if len(flat) != len(me.loops):
            raise RuntimeError(f'{name}: {len(flat)} UV corners for {len(me.loops)} loops')
        layer.data.foreach_set('uv', [x for uv in flat for x in uv])
    for p in me.polygons:
        p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def flat_material(name, rgb, rough=0.6, emit=0.0):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*rgb, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    if emit:
        bsdf.inputs['Emission Color'].default_value = (*rgb, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emit
    return mat


def preview_objects(kes, coll_name='kes2_preview'):
    """Low parts as separate objects with flat colours, for checking shapes."""
    coll = collection(coll_name)
    out = []
    for p in kes.parts:
        ob = mesh_object(p.name, p.verts, p.faces, coll, uvs=None)
        if p.region == 'body':
            ob.data.materials.append(flat_material(f'pv_{p.name}', PIECE_COLOURS[p.name], 0.8))
        else:
            ob.data.materials.append(flat_material(f'pv_{p.region}', REGION_COLOURS[p.region],
                                                   0.4 if p.region == 'metal' else 0.7,
                                                   4.0 if p.region == 'orrin' else 0.0))
        out.append(ob)
    return out
