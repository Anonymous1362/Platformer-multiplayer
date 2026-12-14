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
    'body': (0.5, 0.5, 0.5), 'collar': (0.20, 0.28, 0.27), 'boot': (0.018, 0.018, 0.02), 'sole': (0.05, 0.05, 0.052), 'cuff': (0.22, 0.30, 0.29),
    'turnup': (0.03, 0.03, 0.032), 'sock': (0.02, 0.02, 0.022), 'hem': (0.22, 0.30, 0.29),
    'metal': (0.45, 0.46, 0.47), 'receiver': (0.06, 0.065, 0.07), 'antenna': (0.02, 0.02, 0.02),
    'hair': (0.012, 0.010, 0.009), 'orrin': (0.2, 1.0, 0.85),
}


HAIR_FACES = 340  # QuadriFlow's target for the game hair (quads)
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
    for name in ('head', 'top', 'trousers', 'hand_L', 'hand_R'):
        dv, df = fig.dense[name]
        if name == 'hand_R':  # the skeleton is symmetric: the right hand is the left one mirrored
            left = parts[-1]
            v = left.verts * np.array([-1.0, 1.0, 1.0])
            f = [tuple(reversed(face)) for face in left.faces]
        else:
            v, f = quadriflow(name, dv, df, F.LO_FACES[name], F.VOXEL[name])
        part = gear.Part(name, v, f, 'body')
        part.piece = name
        parts.append(part)
    boots_by_side, boot_parts = gear.boot_parts(k, boots.Shoe, fig)
    for part in boot_parts:
        if getattr(part, 'remesh', 0):
            part.verts, part.faces = quadriflow(part.name, part.verts, part.faces, part.remesh)
    parts += boot_parts + gear.build(fig, boots_by_side, parts[1])
    hair = H.Hair(k, raycaster(fig.dense['head']), seed)
    dv, df = hair.dense()
    hv, hf = quadriflow('hair', dv, df, HAIR_FACES, 0.0012)
    parts.append(gear.Part('hair', hv, hf, 'hair', rigid='head'))
    return Kes2(k, fig, parts, hair, (dv, df), boots_by_side)


class Kes3:
    """Kes v2.2 (take 3) built: `k` (MakeHuman's dressed body), `body` (its high mesh, the head cut away inside
    the collar: verts, faces, masks), `head` (the plain head's dense mesh), `shoes` ({side: dense shell}),
    `parts` (gear.Part list: soles, collar, ring, cuffs, ORRIN, hem, turn-ups, receiver, hair) and `hair`."""

    def __init__(self, **kw):
        self.__dict__.update(kw)


def cut_head(k, verts, faces, masks, neck, below_rim=0.006):
    """The body without its own head and neck: everything inside the collar above its rim (less `below_rim`),
    and the whole head, goes; the cut's edge stays hidden inside the collar and the plain head's neck rises
    from inside it."""
    spec = gear.collar_spec(k, neck, 96)
    base, axis, u, v = spec['frame']
    rel = verts - base
    t = rel @ axis
    across = rel - np.outer(t, axis)
    r = np.linalg.norm(across, axis=1)
    ang = np.arctan2(across @ v, across @ u)
    top = gear.collar_at(spec, ang, 't_top') - below_rim
    inside = r < gear.collar_at(spec, ang, 'r')
    if gear.COLLAR_FIT == 'neck':
        # the top's neck drawn in under the slim collar: above the neckline it lies just inside the collar's wall,
        # below it the top runs smoothly out to the shoulders
        inner = gear.collar_at(spec, ang, 'r') - gear.COLLAR_WALL - 0.0010
        tb = gear.collar_at(spec, ang, 'tb')
        w = geom.smoothstep(tb - 0.014, tb + 0.002, t) * (r > inner) * (r < inner + 0.045) * (t < top + 0.03)
        new_r = r + w * (inner - r)
        # ...and where the chest is inside the collar's wall (in front, under the chin), the top rises to meet the
        # collar's lower edge: no slot under it
        outer = gear.collar_at(spec, ang, 'r') + gear.COLLAR_WALL + 0.0006
        t0 = tb - gear.COLLAR_BELOW
        ramp = geom.smoothstep(t0 - 0.014, t0, t) * (t < t0 + 0.0015) * (new_r < outer) * (new_r > inner - 0.03)
        new_r = new_r + ramp * (outer - new_r)
        verts = base + np.outer(t, axis) + across / np.maximum(r, 1e-9)[:, None] * new_r[:, None]
        rel = verts - base
        t = rel @ axis
        across = rel - np.outer(t, axis)
        r = np.linalg.norm(across, axis=1)
        inside = r < gear.collar_at(spec, ang, 'r')
    head_w = k.hi.weights[:, k.names.index('head')]
    neck_w = k.hi.weights[:, k.names.index('neck')]
    neckish = (head_w + neck_w) > 0.25  # the body's own neck and head, wherever they are above the rim
    if gear.COLLAR_FIT == 'neck':
        # ...but beside the collar only what is really his neck: the shoulders' cloth there (a little neck weight,
        # raised by the slouch) stays, so nothing tears open beside the collar
        outside = r > gear.collar_at(spec, ang, 'r') + gear.COLLAR_WALL + 0.002
        neckish = neckish & (~outside | ((head_w + neck_w) > 0.6))
    drop = ((t > top) & (inside | neckish)) | (head_w > 0.5)
    kept = [f for f in faces if not any(drop[i] for i in f)]
    used = sorted({i for f in kept for i in f})
    new = -np.ones(len(verts), dtype=np.int64)
    new[used] = np.arange(len(used))
    return verts[used], [tuple(int(new[i]) for i in f) for f in kept], {r_: m[used] for r_, m in masks.items()}


def _kept_index(k, verts):
    """For each vertex of a cut copy of the body's high mesh, its index in the body (nearest vertex)."""
    from mathutils import kdtree
    kd = kdtree.KDTree(len(k.hi.verts))
    for i, p in enumerate(k.hi.verts):
        kd.insert(Vector(p), i)
    kd.balance()
    return np.array([kd.find(Vector(p))[1] for p in verts])


def subdivide(verts, faces, masks, weights=None):
    """One Catmull-Clark step (Blender's), the masks (and bone weights, if given) carried from the nearest original
    vertex."""
    from mathutils import kdtree
    coll = collection('kes2_work')
    ob = mesh_object('subd', verts, faces, coll)
    md = ob.modifiers.new('s', 'SUBSURF')
    md.levels = 1
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    v = np.array([x.co[:] for x in me.vertices])
    f = [tuple(p.vertices) for p in me.polygons]
    kd = kdtree.KDTree(len(verts))
    for i, p in enumerate(verts):
        kd.insert(Vector(p), i)
    kd.balance()
    near = np.array([kd.find(Vector(p))[1] for p in v])
    old = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(old)
    bpy.data.meshes.remove(me)
    if weights is not None:
        return v, f, {r: m[near] for r, m in masks.items()}, weights[near]
    return v, f, {r: m[near] for r, m in masks.items()}


def build_v3(seed=7):
    from . import boots as BT, hair2 as H2, head as HD, shoes as SH, tailor
    k = B.Body()
    if HD.NECK_CUT:  # the slim look's neck ends inside the collar, so it never shows through the top's front
        HD.set_cut(*gear.neckline_plane(k))
    hv, hf = HD.dense()
    bv, bf, bm = cut_head(k, k.hi.verts, k.hi.faces, k.hi.masks, HD.neck())
    bw = k.hi.weights[_kept_index(k, bv)]
    for _ in range(2 if tailor.FOLD_STYLE == 'strokes' or tailor.SEAMS else 1):  # folds and seams want it finer
        bv, bf, bm, bw = subdivide(bv, bf, bm, bw)
    if tailor.SEAMS:  # the regions again on the fine mesh: clean edges where cloth meets cloth or skin
        bm = k.regions(bv, bw)
    if tailor.SEAMS:
        bv = tailor.seams(bv, bf, bm, k.J, k.waist_z, B.C.TROUSER_HEM_Z)
    if tailor.FOLD_STYLE == 'strokes':
        bv = tailor.wrinkles(bv, bf, bm, k.J, k.waist_z, B.C.TROUSER_HEM_Z)
    elif tailor.FOLD_STYLE == 'waves':
        bv = tailor.folds(bv, bf, bm, k.J, k.waist_z, B.C.TROUSER_HEM_Z)
    shells, parts = {}, []
    for s in 'LR':
        sv, sf = SH.shell(k, s, B.SOLE_TOP)
        if SH.SNEAKER:  # the slim look's sneaker: seams on a finer upper, a cupsole, the collar, laces, tongue
            sv, sf, _m = subdivide(sv, sf, {})
            sv = SH.seams(sv, sf, k, s)
            shells[s] = (sv, sf)
            hcv, hmid, houts = SH.cupsole(k, s, sv)
            cv, mid, outs = SH.cupsole(k, s, sv, n=28, lo=True)
            parts.append(gear.Part(f'midsole_{s}', cv, mid, 'midsole', hi=(hcv, hmid)))
            parts.append(gear.Part(f'outsole_{s}', cv, outs, 'outsole', hi=(hcv, houts)))
            rv, rf = SH.collar_rim(k, s, sv, sf, n=20, sides=5)
            parts.append(gear.Part(f'shoe_collar_{s}', rv, rf, 'shoe', hi=SH.collar_rim(k, s, sv, sf)))
            his = {name: (lv, lf) for name, lv, lf in SH.laces_and_tongue(k, s, sv, sf)}
            for name, lv, lf in SH.laces_and_tongue(k, s, sv, sf, lo=True):
                region = 'lace' if name.startswith('lace') else 'midsole' if name == 'heeltab' else 'shoe'
                parts.append(gear.Part(f'{name}_{s}', lv, lf, region, hi=his[name]))
            continue
        shells[s] = (sv, sf)
        fp = SH.Footprint(SH.footprint(sv, B.SOLE_TOP), B.SOLE_TOP)
        lv, lf = BT.sole(fp, 24)
        hsv, hsf = BT.sole(fp, 96)
        parts.append(gear.Part(f'sole_{s}', lv, lf, 'sole', hi=(hsv, hsf)))
    parts += gear.build_on_body(k, HD.neck())
    hair = H2.Hair(k, raycaster((hv, hf)), seed)
    dv, df = hair.dense()
    if B.DRESSED_ARMS_DOWN:
        bv = lower_arms(k, bv, bw, bf, parts, B.DRESSED_ARMS_DOWN)
    if B.DRESSED_SLOUCH:
        bv, hv, dv = bend_upper(k, bv, bw, parts, hv, dv, *B.DRESSED_SLOUCH, bf=bf)
    parts.append(gear.Part('hair', dv, df, 'hair', rigid='head'))
    return Kes3(k=k, body=(bv, bf, bm), head=(hv, hf), shoes=shells, parts=parts, hair=hair)


def lower_arms(k, bv, bw, bf, parts, deg):
    """The dressed figure's arms lowered by `deg` about his shoulders (the slim look is dressed in an A-pose, where
    his collar's join is clean, then stands with his arms down): the body by its arm weights, eased over the cloth,
    the parts on his arms (rolls, ORRIN's line) with them. Moves k.J to match; returns the body's vertices."""
    from mathutils import kdtree
    import math as _m
    J = k.J
    names = k.names
    kd = kdtree.KDTree(len(bv))
    for i, p_ in enumerate(bv):
        kd.insert(Vector(p_), i)
    kd.balance()
    sm = geom.Smoother(len(bv), bf)
    for s, sx in (('L', 1.0), ('R', -1.0)):
        S = J[f'shoulder_{s}'].copy()
        a = _m.radians(sx * deg)  # about the forward axis: down toward his side
        R = np.array([[_m.cos(a), 0.0, _m.sin(a)], [0.0, 1.0, 0.0], [-_m.sin(a), 0.0, _m.cos(a)]])
        w = bw[:, [names.index(f'{n}_{s}') for n in B.ARM[1:]]].sum(axis=1)
        # eased over the cloth, but kept off his chest (which the arm's weight reaches): no squeezed lobes there
        w = sm.blur(np.clip(w, 0.0, 1.0), 6) * geom.smoothstep(0.065, 0.105, bv[:, 0] * sx)

        def turn(P, wt, S=S, R=R):
            return P + np.reshape(wt, (-1, 1)) * ((P - S) @ R.T + S - P)

        def near(P, w=w):
            return np.array([w[kd.find(Vector(p_))[1]] for p_ in P])

        for part in parts:
            if (part.verts[:, 0].mean() * sx) <= 0.05:
                continue
            part.verts = turn(part.verts, near(part.verts))
            if part.hi is not None:
                hv_, hf_ = part.hi
                part.hi = (turn(np.asarray(hv_), near(hv_)), hf_)
        bv = turn(bv, w)
        for key in J:
            if key.endswith(f'_{s}') and key.startswith(('elbow', 'hand', 'finger')):
                J[key] = turn(J[key][None, :], np.array([1.0]))[0]
        c, ax = k.cuffs[s]
        k.cuffs[s] = (turn(c[None, :], np.array([1.0]))[0], ax @ R.T)
    return bv


def bend_upper(k, bv, bw, parts, hv, dv, deg, lift, bf=None):
    """The dressed figure's upper back rounded by `deg` (the slim look): a turn about a line across him at the
    shoulder blades, eased in from the middle of the back up to them, and the whole of whatever is above them, his
    arms, and what is worn on them, turned in full; then the head and hair lifted back by `lift` about the collar's
    top. Moves k.J to match. Returns the body's, the head's and the hair's vertices; parts are moved in place."""
    from mathutils import kdtree
    import math as _m
    J = k.J
    lo_z, hi_z = J['spine-3'][2], J['spine-1'][2] + 0.03  # over most of his back: a curve, not a kink
    # hinged in the middle of his body's depth: the back rounds, the front is not squeezed into a bulge, and his
    # head comes down a little (a hinge further forward would lift him)
    mid = 0.5 * (lo_z + hi_z)
    near_mid = (np.abs(bv[:, 2] - mid) < 0.02) & (np.abs(bv[:, 0]) < 0.03)
    pivot = np.array([0.0, 0.5 * float(bv[near_mid, 1].min() + bv[near_mid, 1].max()), mid])
    a = _m.radians(deg)
    R = np.array([[1.0, 0.0, 0.0], [0.0, _m.cos(a), -_m.sin(a)], [0.0, _m.sin(a), _m.cos(a)]])
    names = k.names
    arm_idx = [names.index(f'{n}_{s}') for s in 'LR' for n in B.ARM[1:]]

    def weight(P, W):
        ramp = geom.smoothstep(lo_z, hi_z, P[:, 2])
        arm = np.clip((W[:, arm_idx].sum(axis=1) - 0.2) / 0.5, 0.0, 1.0)
        return np.maximum(ramp, arm)

    def move(P, w):
        return P + np.reshape(w, (-1, 1)) * ((P - pivot) @ R.T + pivot - P)

    kd = kdtree.KDTree(len(bv))
    for i, p_ in enumerate(bv):
        kd.insert(Vector(p_), i)
    kd.balance()
    wb = weight(bv, bw)
    if bf is not None:  # eased over the cloth, so the turn never shears where an arm meets his side
        wb = geom.Smoother(len(bv), bf).blur(wb, 30)

    def near_w(P):
        return np.array([wb[kd.find(Vector(p_))[1]] for p_ in P])

    for part in parts:
        if part.rigid == 'head':
            continue
        if part.rigid:  # a hard part (the receiver): turned whole, by the weight where it sits
            wr = near_w(part.verts.mean(axis=0)[None, :])[0]
            part.verts = move(part.verts, np.full(len(part.verts), wr))
            if part.hi is not None:
                hv_, hf_ = part.hi
                part.hi = (move(np.asarray(hv_), np.full(len(hv_), wr)), hf_)
            continue
        part.verts = move(part.verts, near_w(part.verts))
        if part.hi is not None:
            hv_, hf_ = part.hi
            part.hi = (move(np.asarray(hv_), near_w(hv_)), hf_)
    bv = move(bv, wb)
    one = lambda P: np.ones(len(P))  # noqa: E731
    hv, dv = move(hv, one(hv)), move(dv, one(dv))
    for key in J:  # the joints with them: the upper body's in full, the rest by height
        w_ = 1.0 if key.startswith(('neck', 'head', 'clavicle', 'shoulder', 'elbow', 'hand', 'finger')) else \
            float(geom.smoothstep(lo_z, hi_z, J[key][2]))
        J[key] = move(J[key][None, :], np.array([w_]))[0]
    # the head lifted back a little about the collar's top, so he looks ahead
    collar = next(p_ for p_ in parts if p_.name == 'collar')
    top_c = collar.verts[collar.verts[:, 2] > np.percentile(collar.verts[:, 2], 80)].mean(axis=0)
    b_ = _m.radians(-lift)
    Rl = np.array([[1.0, 0.0, 0.0], [0.0, _m.cos(b_), -_m.sin(b_)], [0.0, _m.sin(b_), _m.cos(b_)]])
    hv = (hv - top_c) @ Rl.T + top_c
    dv = (dv - top_c) @ Rl.T + top_c
    return bv, hv, dv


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
        failed = False
        with bpy.context.temp_override(active_object=ob, object=ob, selected_objects=[ob],
                                       selected_editable_objects=[ob]):
            try:
                bpy.ops.object.quadriflow_remesh(target_faces=target, use_mesh_symmetry=False,
                                                 use_preserve_sharp=False, use_preserve_boundary=False,
                                                 preserve_attributes=False, smooth_normals=False, mode='FACES',
                                                 seed=attempt)
            except RuntimeError:  # "Remeshing failed": try again from a voxel remesh, or with another seed
                failed = True
        me = ob.data
        done = not failed and len(me.polygons) != before and len(me.polygons) < 4 * target
        v = np.array([x.co[:] for x in me.vertices]) / QF_SCALE
        f = [tuple(p.vertices) for p in me.polygons]
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
        if done:
            return v, f
    raise RuntimeError(f'QuadriFlow refused {name} after {attempt + 1} attempts')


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
