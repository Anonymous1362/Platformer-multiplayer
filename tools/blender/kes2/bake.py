"""Kes v2's game mesh and its texture bakes (docs/RENDER_3D_PLAN.md §4; Art Bible §10b).

1. `game_mesh`: every low part unwrapped, scaled to one texel density (one UV unit a metre), joined into one mesh
   and packed into one 0..1 square.
2. `bake_set`: Cycles bakes from the high parts onto it: tangent-space normals, ambient occlusion, the figure's
   region masks and details (knee patches, wear), the hair's strand tones; and the game mesh's own surface
   position per texel.

The textures themselves (three colourways, roughness, metal) are composed from these in `paint`.
"""

import math

import bmesh
import bpy
import numpy as np

from . import assemble as A, detail, figure, geom, rig

TEX = 1024
OVERSAMPLE = 2  # normals and masks bake at twice the size, then average down (anti-aliased edges)


def _ctx(ob, sel=None):
    sel = sel if sel is not None else [ob]
    bpy.context.view_layer.objects.active = ob
    return bpy.context.temp_override(active_object=ob, object=ob, selected_objects=sel,
                                     selected_editable_objects=sel)


def _uv_array(me):
    uv = np.zeros(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get('uv', uv)
    return uv.reshape(-1, 2)


def _metric_uvs(ob):
    """Scales an object's UVs so one UV unit is one metre (the same texel density for every part)."""
    me = ob.data
    uv = _uv_array(me)
    co = np.array([v.co[:] for v in me.vertices])
    a3 = auv = 0.0
    for poly in me.polygons:
        li, vi = list(poly.loop_indices), list(poly.vertices)
        for k in range(1, len(li) - 1):
            a3 += 0.5 * np.linalg.norm(np.cross(co[vi[k]] - co[vi[0]], co[vi[k + 1]] - co[vi[0]]))
            e1, e2 = uv[li[k]] - uv[li[0]], uv[li[k + 1]] - uv[li[0]]
            auv += 0.5 * abs(e1[0] * e2[1] - e1[1] * e2[0])
    me.uv_layers.active.data.foreach_set('uv', (uv * math.sqrt(a3 / max(auv, 1e-12))).ravel())


def _unwrap(ob, part):
    me = ob.data
    if part.uv is None:
        me.uv_layers.new(name='UVMap')
        seam = set(getattr(part, 'seam', []))
        if seam:
            bm = bmesh.new()
            bm.from_mesh(me)
            for e in bm.edges:
                e.seam = e.verts[0].index in seam and e.verts[1].index in seam
            bm.to_mesh(me)
            bm.free()
        with _ctx(ob):
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            if seam:
                bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.0)
            else:
                bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.0,
                                         correct_aspect=True, scale_to_bounds=False)
            bpy.ops.object.mode_set(mode='OBJECT')
    if not getattr(part, 'uv_unit', False):
        _metric_uvs(ob)


def game_mesh(kes, name='kes', weights=None):
    """One mesh of every low part: material 0 the textured body of everything, 1 ORRIN's emissive line.
    `weights`, per part an (n_verts, 35) array, become vertex groups. Returns the object and, per polygon,
    its part index."""
    coll = A.collection('kes2_game')
    obs, owner = [], []
    for i, p in enumerate(kes.parts):
        ob = A.mesh_object(f'lo_{p.name}', p.verts, p.faces, coll, uvs=p.uv if p.uv is not None else None,
                           smooth=p.smooth)
        _unwrap(ob, p)
        if weights is not None:
            rig.assign(ob, weights[i])
        ob['part'] = i
        obs.append(ob)
        owner += [i] * len(p.faces)
    body = obs[0]
    with _ctx(body, obs):
        bpy.ops.object.join()
    body.name = name
    body.data.name = name
    me = body.data
    with _ctx(body):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method='ANY', scale=True,
                                merge_overlap=False, margin_method='FRACTION', margin=0.007, pin=True,
                                pin_method='LOCKED', shape_method='CONCAVE')
        bpy.ops.object.mode_set(mode='OBJECT')
    uv = _uv_array(me)
    if uv.min() < -1e-4 or uv.max() > 1 + 1e-4:
        raise RuntimeError(f'packed UVs leave the square: {uv.min(axis=0)} .. {uv.max(axis=0)}')
    me.materials.clear()
    me.materials.append(A.flat_material('kes', (0.5, 0.5, 0.5), 0.8))
    me.materials.append(A.flat_material('kes_orrin', (0.05, 0.55, 0.45), 0.4, 3.0))
    for poly in me.polygons:
        poly.material_index = 1 if kes.parts[owner[poly.index]].material == 'orrin' else 0
    return body, np.array(owner)


# -- the bake sources -------------------------------------------------------------------------------------------

def _emit_material():
    """One emission shader for every high part: it shows the colour attribute named in its node ('m1', 'm2')."""
    mat = bpy.data.materials.get('bake_emit')
    if mat:
        return mat
    mat = bpy.data.materials.new('bake_emit')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    attr = nt.nodes.new('ShaderNodeAttribute')
    attr.name = 'mask'
    attr.attribute_name = 'm1'
    nt.links.new(attr.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return mat


def _set_colours(me, name, rgb):
    attr = me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    rgba = np.ones((len(me.vertices), 4))
    rgba[:, :3] = rgb
    attr.data.foreach_set('color', rgba.ravel())


def high_objects(kes):
    """The bake sources, each with the index of the part it belongs to: the figure's pieces and the hair (dense,
    subdivided, sculpted), every other part's dense twin."""
    coll = A.collection('kes2_high')
    mat = _emit_material()
    out = []
    sub = lambda v, f: detail.subdivide(v, f, 1, {})[:2]  # noqa: E731
    for i, p in enumerate(kes.parts):
        if hasattr(p, 'piece'):
            hv, hf, m1, m2 = figure.high(kes.fig, p.piece, sub)
            ob = A.mesh_object(f'hi_{p.name}', hv, hf, coll)
            _set_colours(ob.data, 'm1', m1)
            _set_colours(ob.data, 'm2', m2)
            out.append((ob, i))
            continue
        if p.name == 'hair':
            hv, hf, tone = kes.hair.high(*sub(*kes.hair_dense))
            ob = A.mesh_object('hi_hair', hv, hf, coll)
            t = np.zeros((len(hv), 3))
            t[:, 2] = 0.25 + 0.75 * (0.55 * tone[:, 0] + 0.45 * tone[:, 1])  # roots darker, locks vary
            _set_colours(ob.data, 'm1', np.zeros((len(hv), 3)))
            _set_colours(ob.data, 'm2', t)
            out.append((ob, i))
            continue
        if p.hi is not None:
            hv, hf = p.hi
        else:
            hv, hf = p.verts, p.faces
        hv = detail.part_high(p, np.asarray(hv), hf)
        ob = A.mesh_object(f'hi_{p.name}', hv, hf, coll)
        if p.hi is None:
            md = ob.modifiers.new('sub', 'SUBSURF')
            md.levels = md.render_levels = 1
        _set_colours(ob.data, 'm1', np.zeros((len(hv), 3)))
        _set_colours(ob.data, 'm2', np.zeros((len(hv), 3)))
        out.append((ob, i))
    for ob, _i in out:
        ob.data.materials.clear()
        ob.data.materials.append(mat)
    return out


EXPLODE = 2.5  # metres between parts while baking normals and masks: each part sees only its own high twin


def _vertex_owner(lo, owner):
    vown = np.zeros(len(lo.data.vertices), dtype=np.int64)
    for poly in lo.data.polygons:
        vown[list(poly.vertices)] = owner[poly.index]
    return vown


class _Exploded:
    """Moves each part (game mesh vertices and high objects) along x by its index while inside the block."""

    def __init__(self, lo, owner, his):
        self.lo, self.his = lo, his
        self.vown = _vertex_owner(lo, owner)

    def __enter__(self):
        me = self.lo.data
        co = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('co', co)
        self.co = co.reshape(-1, 3)
        moved = self.co.copy()
        moved[:, 0] += self.vown * EXPLODE
        me.vertices.foreach_set('co', moved.ravel())
        me.update()
        for ob, i in self.his:
            ob.location.x = i * EXPLODE
        bpy.context.view_layer.update()
        return self

    def __exit__(self, *_exc):
        me = self.lo.data
        me.vertices.foreach_set('co', self.co.ravel())
        me.update()
        for ob, _i in self.his:
            ob.location.x = 0.0
        bpy.context.view_layer.update()
        return False


# -- bakes ------------------------------------------------------------------------------------------------------

def _image(name, size, float_buffer=True, colour=False):
    img = bpy.data.images.get(name)
    if img:
        bpy.data.images.remove(img)
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=float_buffer)
    img.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    return img


def _target(ob, img):
    nodes = []
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        node = nt.nodes.new('ShaderNodeTexImage')
        node.image = img
        nt.nodes.active = node
        nodes.append((nt, node))
    return nodes


def _pixels(img):
    w, h = img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    return arr.reshape(h, w, 4)


def _down(a, f):
    if f == 1:
        return a
    h, w = a.shape[:2]
    return a.reshape(h // f, f, w // f, f, -1).mean(axis=(1, 3))


def bake(lo, his, kind, size, samples=1, selected=True, margin=12, **kw):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.render.bake.margin = margin
    sc.render.bake.margin_type = 'EXTEND'
    sc.render.bake.use_clear = True
    sc.render.bake.use_selected_to_active = selected
    sc.render.bake.use_cage = False
    sc.render.bake.cage_extrusion = 0.0065
    sc.render.bake.max_ray_distance = 0.02
    img = _image(f'bake_{kind}_{size}', size)
    nodes = _target(lo, img)
    sel = (his + [lo]) if selected else [lo]
    for ob in bpy.context.scene.objects:
        ob.select_set(ob in sel)
    with _ctx(lo, sel):
        bpy.ops.object.bake(type=kind, **kw)
    for nt, node in nodes:
        nt.nodes.remove(node)
    return _pixels(img)


def bake_set(lo, owner, his, size=TEX):
    """All bakes, as float arrays (rows bottom-up, like Blender's images). Normals and masks bake with the parts
    apart (no part picks up another's surface); occlusion bakes with them together (contact shadows)."""
    mat = _emit_material()
    attr = mat.node_tree.nodes['mask']
    big = size * OVERSAMPLE
    objs = [ob for ob, _i in his]
    out = {}
    with _Exploded(lo, owner, his):
        out['normal'] = _down(bake(lo, objs, 'NORMAL', big, 1, normal_space='TANGENT'), OVERSAMPLE)
        for name in ('m1', 'm2'):
            attr.attribute_name = name
            out[name] = _down(bake(lo, objs, 'EMIT', big, 1), OVERSAMPLE)
    world = bpy.context.scene.world or bpy.data.worlds.new('bake_world')
    bpy.context.scene.world = world
    world.light_settings.distance = 0.06
    lo.visible_diffuse = lo.visible_glossy = lo.visible_shadow = lo.visible_transmission = False
    out['ao'] = bake(lo, objs, 'AO', size, 48)
    lo.visible_diffuse = lo.visible_glossy = lo.visible_shadow = lo.visible_transmission = True
    out['position'] = _position(lo, size)
    return out


def _position(lo, size):
    """The game mesh's own surface position per texel (metres), for 3D noise and height-based wear."""
    mats = [s.material for s in lo.material_slots]
    tmp = bpy.data.materials.new('bake_position')
    tmp.use_nodes = True
    nt = tmp.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    nt.links.new(geo.outputs['Position'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    for i in range(len(lo.material_slots)):
        lo.material_slots[i].material = tmp
    try:
        return bake(lo, [], 'EMIT', size, 1, selected=False)
    finally:
        for i, m in enumerate(mats):
            lo.material_slots[i].material = m


def part_map(lo, owner, size):
    """Which part owns each texel (-1 for none), rows bottom-up; grown a few texels past island edges."""
    from PIL import Image, ImageDraw
    me = lo.data
    uv = _uv_array(me)
    im = Image.new('I', (size, size), 0)
    d = ImageDraw.Draw(im)
    for poly in me.polygons:
        pts = [(uv[li][0] * size, (1.0 - uv[li][1]) * size) for li in poly.loop_indices]
        d.polygon(pts, fill=int(owner[poly.index]) + 1)
    a = np.array(im, dtype=np.int64)[::-1] - 1
    return geom_grow(a, 6)


def geom_grow(a, steps):
    """Fills empty (-1) texels from their neighbours, `steps` times (bake margins need owners too)."""
    a = a.copy()
    for _ in range(steps):
        empty = a < 0
        if not empty.any():
            break
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src = np.roll(np.roll(a, dy, axis=0), dx, axis=1)
            fill = empty & (src >= 0) & (a < 0)
            a[fill] = src[fill]
    return a


__all__ = ['game_mesh', 'high_objects', 'bake_set', 'part_map', 'TEX', 'geom']
