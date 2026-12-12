"""Kes v2.1's soft clothes (the owner, 2026-12-12: "soft, wrinkles"): his top and trousers draped by Blender's cloth
simulation, so their folds are real cloth, not painted.

Each garment starts from its smooth shape (figure.py) but longer where real clothes bunch: the lower sleeves, the
waist above the hem, the lower legs above the ankle cuffs. Its edges are pinned where they belong (the collar's
base, the cuffs, the hem, the waistband, the ankle cuffs) and pulled back to their places over the first frames,
so the extra length buckles into folds against a smooth body a centimetre inside the garment, under a little
gravity. The draped mesh is the bakes' high mesh and QuadriFlow's input for the game mesh (assemble).
"""


import bpy
import numpy as np

from . import figure as F, geom

SIM_FACES = {'top': 9000, 'trousers': 7000}  # the cloth's own resolution (QuadriFlow quads): about 6 mm
INSET = {'top': 0.011, 'trousers': 0.012}  # the body inside: this far in from the garment's smooth shape
EXTRA = {'upper_arm': 0.06, 'forearm': 0.26, 'waist': 0.06, 'thigh': 0.07, 'shin': 0.26}  # extra length, a fraction
CHEST_Z = 0.86  # the top lengthens below this
FIT_FRAMES, SIM_FRAMES = 20, 60
SETTINGS = {'top': {'bending': 2.5}, 'trousers': {'bending': 2.5}}


def _segment(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / np.dot(ab, ab), 0.0, 1.0)
    return np.linalg.norm(p - (a + np.outer(t, ab)), axis=1)


def _sleeves(fig, T):
    """Per vertex: how much it belongs to a sleeve (0 torso, 1 arm), and its displacement for the extra length."""
    disp = np.zeros_like(T)
    arm = np.zeros(len(T))
    pins = np.zeros(len(T))
    for s in 'LR':
        S, E, H = fig.J[f'shoulder_{s}'], fig.J[f'elbow_{s}'], fig.J[f'hand_{s}']
        au, af = geom.unit(E - S), geom.unit(H - E)
        lu, lf = float(np.linalg.norm(E - S)), float(np.linalg.norm(H - E))
        tu, tf = (T - S) @ au, (T - E) @ af
        near = np.minimum(_segment(T, S, E), _segment(T, E, H + 0.02 * af)) < 0.07
        side = (T[:, 0] > 0.06) if s == 'L' else (T[:, 0] < -0.06)
        w = geom.smoothstep(0.0, 0.035, tu) * (near & side)
        ext = au * (EXTRA['upper_arm'] * np.clip(tu - 0.02, 0.0, lu - 0.02))[:, None] + \
            af * (EXTRA['forearm'] * np.clip(tf, 0.0, lf + 0.01))[:, None]
        disp += w[:, None] * ext
        arm = np.maximum(arm, w)
        end = lf - 0.002  # the sleeve's cut, at the cuff band's middle
        pins = np.maximum(pins, (near & side) * geom.smoothstep(end - 0.022, end - 0.010, tf))
    return arm, disp, pins


def stretch_and_pins(kind, fig, T):
    """The garment's rest shape (longer than T where it should bunch) and its pin weights (0..1)."""
    z = T[:, 2]
    if kind == 'top':
        arm, disp, pins = _sleeves(fig, T)
        torso = 1.0 - arm
        disp[:, 2] -= torso * EXTRA['waist'] * np.clip(CHEST_Z - z, 0.0, CHEST_Z - F.TOP_KEYS[0][0])
        c0, axis, _r = fig.collar()
        rel = T - c0
        t = rel @ axis
        r = np.linalg.norm(rel - np.outer(t, axis), axis=1)
        collar = geom.smoothstep(-0.045, -0.025, t) * (r < 0.085)
        hem = torso * geom.smoothstep(F.TOP_KEYS[0][0] + 0.035, F.TOP_KEYS[0][0] + 0.018, z)
        pins = np.maximum(pins, np.maximum(collar, hem))
        return T + disp, pins
    disp = np.zeros_like(T)
    for s, sx in (('L', 1.0), ('R', -1.0)):
        K = fig.J[f'knee_{s}']
        hip = np.array([sx * 0.071, 0.002, 0.650])
        bottom = np.array([sx * 0.142, -0.013, F.ANKLE_CUT])
        at, ash = geom.unit(K - hip), geom.unit(bottom - K)
        lt, lsh = float(np.linalg.norm(K - hip)), float(np.linalg.norm(bottom - K))
        side = (T[:, 0] > 0.0) if s == 'L' else (T[:, 0] < 0.0)
        leg = geom.smoothstep(0.60, 0.55, z) * side
        tt, tsh = (T - hip) @ at, (T - K) @ ash
        ext = at * (EXTRA['thigh'] * np.clip(tt, 0.0, lt))[:, None] + \
            ash * (EXTRA['shin'] * np.clip(tsh, 0.0, lsh))[:, None]
        disp += leg[:, None] * ext
    pins = np.maximum(geom.smoothstep(0.680, 0.695, z), geom.smoothstep(F.ANKLE_CUT + 0.016, F.ANKLE_CUT + 0.006, z))
    return T + disp, pins


def _object(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def body_inside(kind, fig):
    """The smooth body the cloth lies on: the garment's shape, `INSET` further in."""
    if kind == 'top':
        reach = max(abs(fig.J['hand_L'][0]), abs(fig.J['hand_R'][0])) + 0.06
        field, lo, hi = (lambda p: F.top_field(p, fig) + INSET['top']), (-reach, -0.16, 0.62), (reach, 0.11, 1.11)
    else:
        field, lo, hi = (lambda p: F.trousers_field(p, fig) + INSET['trousers']), (-0.23, -0.12, 0.085), \
            (0.23, 0.11, 0.73)
    v, f = geom.surface_nets(field, lo, hi, 0.004)
    return geom.Smoother(len(v), f).run(v, np.ones(len(v)), 4), f


def drape(kind, fig, remesh):
    """The garment `kind` ('top' or 'trousers') of figure `fig`, draped: returns verts and faces. `remesh` is
    assemble.quadriflow (the cloth's even quads)."""
    dv, df = fig.dense[kind]
    T, faces = remesh(f'{kind}_cloth', dv, df, SIM_FACES[kind], F.VOXEL[kind])
    R, pins = stretch_and_pins(kind, fig, T)
    sc = bpy.context.scene
    bv, bf = body_inside(kind, fig)
    body = _object(f'{kind}_body', bv, bf)
    body.modifiers.new('col', 'COLLISION')
    body.collision.thickness_outer = 0.001
    ob = _object(f'{kind}_drape', R, faces)
    group = ob.vertex_groups.new(name='pin')
    for i in np.nonzero(pins > 0.01)[0]:
        group.add([int(i)], float(pins[i]), 'REPLACE')
    ob.shape_key_add(name='Basis')
    key = ob.shape_key_add(name='fit')
    key.data.foreach_set('co', T.ravel())
    key.value = 0.0
    key.keyframe_insert('value', frame=1)
    key.value = 1.0
    key.keyframe_insert('value', frame=FIT_FRAMES)
    md = ob.modifiers.new('cloth', 'CLOTH')
    st = md.settings
    st.quality = 8
    st.mass = 0.12
    st.tension_stiffness = st.compression_stiffness = 20.0
    st.shear_stiffness = 5.0
    st.bending_stiffness = SETTINGS[kind]['bending']
    st.air_damping = 2.0
    st.vertex_group_mass = 'pin'
    st.pin_stiffness = 10.0
    st.effector_weights.gravity = 0.4
    cs = md.collision_settings
    cs.distance_min = 0.0015
    cs.use_self_collision = False
    md.point_cache.frame_start = 1
    md.point_cache.frame_end = SIM_FRAMES
    sc.frame_start, sc.frame_end = 1, SIM_FRAMES
    for frame in range(1, SIM_FRAMES + 1):
        sc.frame_set(frame)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    out = np.empty(len(ev.data.vertices) * 3)
    ev.data.vertices.foreach_get('co', out)
    out = out.reshape(-1, 3)
    # A blown-up cloth leaves the body: check how far it ends from the garment's smooth surface (folds: a few mm)
    off = np.abs(F.top_field(out, fig) if kind == 'top' else F.trousers_field(out, fig)) if np.isfinite(out).all() \
        else np.array([np.inf])
    if np.percentile(off, 99.5) > 0.025:
        raise RuntimeError(f'the {kind} cloth left its shape (99.5% within {np.percentile(off, 99.5):.3f} m)')
    sc.frame_set(1)
    for o in (ob, body):
        me = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    out = geom.Smoother(len(out), faces).run(out, np.ones(len(out)), 1)
    return out, faces


__all__ = ['drape', 'stretch_and_pins', 'body_inside', 'EXTRA']
