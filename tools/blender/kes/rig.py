"""Kes's armature: deform bones, controls, constraints, and the posing helpers the clips use.

Deform bones: pelvis, spine_01..03, neck, head; per side shoulder, upper_arm, forearm, hand, fingers_01/02,
thumb_01/02, thigh, shin, foot, toe. Controls (not deforming): root, cog, foot_ik / knee_pole and hand_ik /
elbow_pole per side, look.

- Legs: IK on the shin (chain 2) to foot_ik with knee_pole; the foot copies foot_ik's rotation. Always on.
- Arms: FK by default; IK on the forearm (chain 2) to hand_ik with elbow_pole, and the hand copying hand_ik's
  rotation, both with the influence the clip keys (`arm_ik`), so hands can hold a ledge in world space.
- Head-look: the head (fully) and the neck (partly) aim their face axis at `look` (Damped Track); a clip keys
  the influence (`look`) and moves the target. A look back over the shoulder turns the spine, neck and head
  (FK) with the look influence at 0.
- Fingers: fingers_01/02 (the four fingers bend together) and thumb_01/02 for grips.

Local axes: every bone's z axis is its "front" (forward for the spine, legs and head; the bend direction for
the arms; the back of the hand for hands and fingers), so x rotations bend joints the natural way: positive x
flexes the spine, neck and head forward, swings a thigh or an upper arm forward and bends an elbow; negative x
curls fingers. Yaw of the spine is rotation about y; positive turns Kes to his left (away from the camera).
The pole angles are solved, not guessed: the rest pose with IK on must equal the rest pose without it.
"""

import math

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from . import proportions as P

SIDES = ('L', 'R')


def _k(s):
    return 1 if s == 'L' else -1


def _ortho(v, d):
    v, d = Vector(v), Vector(d).normalized()
    return (v - d * v.dot(d)).normalized()


def _pole(root, joint, end, dist):
    """A pole target in the plane of a bent chain, `dist` beyond its middle joint."""
    root, joint, end = Vector(root), Vector(joint), Vector(end)
    axis = (end - root).normalized()
    foot = root + axis * (joint - root).dot(axis)
    return joint + (joint - foot).normalized() * dist


def hand_frame(s):
    """(along, thumb side, back of hand) unit vectors of side `s`'s hand at rest."""
    a = P.arm_points(s)
    along = Vector(a['dir_fore']).normalized()
    back = _ortho((0, 0, 1), along)  # the relaxed A-pose palm faces down and in, its back up and out
    thumb = _ortho((1, 0, 0), along)
    thumb = (thumb - back * thumb.dot(back)).normalized()
    return along, thumb, back


def thumb_points(s):
    a = P.arm_points(s)
    along, thumb, back = hand_frame(s)
    base = Vector(a['wrist']) + along * 0.016 + thumb * 0.022 - back * 0.006
    d = (along * 0.62 + thumb * 0.52 - back * 0.58).normalized()
    mid = base + d * 0.032
    d2 = (d + along * 0.35).normalized()
    tip = mid + d2 * 0.028
    return base, mid, tip


def bone_table():
    """[(name, head, tail, z_axis, parent, deform)] for the rest skeleton."""
    t = [
        ('root', (0, 0, 0), (0, 0.3, 0), None, None, False),
        ('cog', P.COG, (P.COG[0], 0.25, P.COG[2]), None, 'root', False),
        ('pelvis', P.HIPS, P.SPINE_01, (1, 0, 0), 'cog', True),
        ('spine_01', P.SPINE_01, P.SPINE_02, (1, 0, 0), 'pelvis', True),
        ('spine_02', P.SPINE_02, P.SPINE_03, (1, 0, 0), 'spine_01', True),
        ('spine_03', P.SPINE_03, P.NECK, (1, 0, 0), 'spine_02', True),
        ('neck', P.NECK, P.HEAD, (1, 0, 0), 'spine_03', True),
        ('head', P.HEAD, P.CROWN, (1, 0, 0), 'neck', True),
        ('look', (0.9, 0, P.HEAD_CENTER[2]), (0.9, 0.12, P.HEAD_CENTER[2]), None, 'root', False),
    ]
    for s in SIDES:
        k = _k(s)
        a = P.arm_points(s)
        leg = P.leg_points(s)
        bend_upper = _ortho((1, 0, 0), a['dir_upper'])
        bend_fore = _ortho((1, 0, 0), a['dir_fore'])
        along, thumb, back = hand_frame(s)
        tb, tm, tt = thumb_points(s)
        clav_in = P.side(P.CLAVICLE_IN, s)
        elbow_pole = _pole(a['shoulder'], a['elbow'], a['wrist'], 0.4)
        knee_pole = _pole(leg['hip'], leg['knee'], leg['ankle'], 0.5)
        t += [
            (f'shoulder.{s}', clav_in, a['shoulder'], (0, 0, 1), 'spine_03', True),
            (f'upper_arm.{s}', a['shoulder'], a['elbow'], bend_upper, f'shoulder.{s}', True),
            (f'forearm.{s}', a['elbow'], a['wrist'], bend_fore, f'upper_arm.{s}', True),
            (f'hand.{s}', a['wrist'], a['knuckles'], back, f'forearm.{s}', True),
            (f'fingers_01.{s}', a['knuckles'], a['finger_mid'], back, f'hand.{s}', True),
            (f'fingers_02.{s}', a['finger_mid'], a['fingertip'], back, f'fingers_01.{s}', True),
            (f'thumb_01.{s}', tuple(tb), tuple(tm), back, f'hand.{s}', True),
            (f'thumb_02.{s}', tuple(tm), tuple(tt), back, f'thumb_01.{s}', True),
            (f'thigh.{s}', leg['hip'], leg['knee'], (1, 0, 0), 'pelvis', True),
            (f'shin.{s}', leg['knee'], leg['ankle'], (1, 0, 0), f'thigh.{s}', True),
            (f'foot.{s}', leg['ankle'], leg['ball'], (0, 0, 1), f'shin.{s}', True),
            (f'toe.{s}', leg['ball'], leg['toe'], (0, 0, 1), f'foot.{s}', True),
            (f'foot_ik.{s}', leg['ankle'], leg['ball'], (0, 0, 1), 'root', False),
            (f'knee_pole.{s}', tuple(knee_pole), tuple(knee_pole + Vector((0, 0.08 * k, 0))), None, 'cog', False),
            (f'hand_ik.{s}', a['wrist'], a['knuckles'], back, 'root', False),
            (f'elbow_pole.{s}', tuple(elbow_pole), tuple(elbow_pole + Vector((0, 0.08 * k, 0))), None,
             'spine_03', False),
        ]
    return t


def build_armature(coll):
    """Creates the armature object `kes_rig` (identity transform) with bones, collections and constraints."""
    data = bpy.data.armatures.new('kes_rig')
    arm = bpy.data.objects.new('kes_rig', data)
    coll.objects.link(arm)
    data.display_type = 'STICK'
    deform_c = data.collections.new('deform')
    ctrl_c = data.collections.new('controls')
    with bpy.context.temp_override(active_object=arm, object=arm, selected_objects=[arm],
                                   selected_editable_objects=[arm]):
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='EDIT')
        ebs = data.edit_bones
        for name, head, tail, z, parent, deform in bone_table():
            eb = ebs.new(name)
            eb.head, eb.tail = Vector(head), Vector(tail)
            if z is not None:
                eb.align_roll(Vector(z))
            else:
                eb.roll = 0.0
            eb.use_deform = deform
            if parent:
                eb.parent = ebs[parent]
                eb.use_connect = deform and (Vector(head) - ebs[parent].tail).length < 1e-6
            (deform_c if deform else ctrl_c).assign(eb)
        bpy.ops.object.mode_set(mode='OBJECT')
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    for name in ('root', 'cog', 'look'):
        arm.pose.bones[name].rotation_mode = 'XYZ'
    _constraints(arm)
    return arm


def _constraints(arm):
    pbs = arm.pose.bones
    for s in SIDES:
        ik = pbs[f'shin.{s}'].constraints.new('IK')
        ik.name = 'IK'
        ik.target, ik.subtarget = arm, f'foot_ik.{s}'
        ik.pole_target, ik.pole_subtarget = arm, f'knee_pole.{s}'
        ik.chain_count = 2
        ik.use_stretch = False
        cr = pbs[f'foot.{s}'].constraints.new('COPY_ROTATION')
        cr.name = 'foot_rot'
        cr.target, cr.subtarget = arm, f'foot_ik.{s}'
        ik = pbs[f'forearm.{s}'].constraints.new('IK')
        ik.name = 'IK'
        ik.target, ik.subtarget = arm, f'hand_ik.{s}'
        ik.pole_target, ik.pole_subtarget = arm, f'elbow_pole.{s}'
        ik.chain_count = 2
        ik.use_stretch = False
        ik.influence = 0.0
        cr = pbs[f'hand.{s}'].constraints.new('COPY_ROTATION')
        cr.name = 'hand_rot'
        cr.target, cr.subtarget = arm, f'hand_ik.{s}'
        cr.influence = 0.0
    for name, amount in (('neck', 0.35), ('head', 1.0)):
        dt = pbs[name].constraints.new('DAMPED_TRACK')
        dt.name = 'look'
        dt.target, dt.subtarget = arm, 'look'
        dt.track_axis = 'TRACK_Z'
        dt.influence = amount
    for s in SIDES:
        _solve_pole(arm, f'shin.{s}', (f'thigh.{s}', f'shin.{s}'))
        con = pbs[f'forearm.{s}'].constraints['IK']
        con.influence = 1.0
        _solve_pole(arm, f'forearm.{s}', (f'upper_arm.{s}', f'forearm.{s}'))
        con.influence = 0.0


def _chain_error(arm, bones):
    bpy.context.view_layer.update()
    err = 0.0
    for b in bones:
        pm = arm.pose.bones[b].matrix
        rm = arm.data.bones[b].matrix_local
        err += (pm.col[0].to_3d() - rm.col[0].to_3d()).length + (pm.col[2].to_3d() - rm.col[2].to_3d()).length
    return err


def _solve_pole(arm, bone, chain):
    """Finds the pole angle that keeps the rest pose (coarse scan, then refine)."""
    con = arm.pose.bones[bone].constraints['IK']
    best = min(range(-180, 180, 5), key=lambda d: (_set(con, d), _chain_error(arm, chain))[1])
    lo, step = best - 5.0, 0.5
    cands = [lo + i * step for i in range(int(10 / step) + 1)]
    best = min(cands, key=lambda d: (_set(con, d), _chain_error(arm, chain))[1])
    cands = [best - 0.5 + i * 0.05 for i in range(21)]
    best = min(cands, key=lambda d: (_set(con, d), _chain_error(arm, chain))[1])
    _set(con, best)
    err = _chain_error(arm, chain)
    if err > 2e-3:
        raise RuntimeError(f'pole angle for {bone}: rest pose error {err:.4f} at {best:.2f} degrees')
    return best


def _set(con, deg):
    con.pole_angle = math.radians(deg)


# Posing --------------------------------------------------------------------------------------------------------

def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.rotation_euler = (0, 0, 0)
        pb.scale = (1, 1, 1)


def rest_matrix(arm, name):
    return arm.data.bones[name].matrix_local.copy()


def place(arm, name, location=None, rotation=None):
    """Puts control `name` at a location and rotation given in the root's space (the clip's authoring space:
    the root carries Kes's position and the camera-facing yaw). `rotation` (Matrix, Quaternion or Euler) turns
    the control from its rest orientation; `location` defaults to its rest position. Call after the root is set
    and the view layer updated."""
    pb = arm.pose.bones[name]
    rest = rest_matrix(arm, name)
    rot = rest.to_3x3()
    if rotation is not None:
        r = rotation if isinstance(rotation, Matrix) else rotation.to_matrix()
        rot = r.to_3x3() @ rot
    m = rot.to_4x4()
    m.translation = Vector(location) if location is not None else rest.translation
    root = arm.pose.bones['root'].matrix @ arm.data.bones['root'].matrix_local.inverted()
    pb.matrix = root @ m


def local_rot(arm, name, x=0.0, y=0.0, z=0.0):
    """Sets a bone's rotation from Euler angles in degrees, in its own local axes (XYZ order)."""
    pb = arm.pose.bones[name]
    e = Euler((math.radians(x), math.radians(y), math.radians(z)), 'XYZ')
    if pb.rotation_mode == 'QUATERNION':
        pb.rotation_quaternion = e.to_quaternion()
    else:
        pb.rotation_euler = e


def key_frame(arm, frame):
    """Keys every pose channel and every keyed constraint influence of the rig at `frame`."""
    for pb in arm.pose.bones:
        pb.keyframe_insert('location', frame=frame)
        if pb.rotation_mode == 'QUATERNION':
            pb.keyframe_insert('rotation_quaternion', frame=frame)
        else:
            pb.keyframe_insert('rotation_euler', frame=frame)
        for con in pb.constraints:
            if con.name in ('IK', 'hand_rot', 'look') and not pb.name.startswith('shin'):
                con.keyframe_insert('influence', frame=frame)


def set_arm_ik(arm, s, amount):
    pbs = arm.pose.bones
    pbs[f'forearm.{s}'].constraints['IK'].influence = amount
    pbs[f'hand.{s}'].constraints['hand_rot'].influence = amount


def place_aim(arm, name, location, direction, z_hint):
    """Puts control `name` at `location` pointing along `direction` with its z toward `z_hint` (root space)."""
    y = Vector(direction).normalized()
    z = Vector(z_hint)
    z = (z - y * z.dot(y)).normalized()
    m = Matrix((y.cross(z), y, z)).transposed().to_4x4()
    m.translation = Vector(location)
    root = arm.pose.bones['root'].matrix @ arm.data.bones['root'].matrix_local.inverted()
    arm.pose.bones[name].matrix = root @ m


def look_at(arm, point):
    """Moves the look target to `point` (root space)."""
    place(arm, 'look', point)


def euler(x=0.0, y=0.0, z=0.0):
    """An Euler rotation from degrees (root-space axes: x forward, y left, z up)."""
    return Euler((math.radians(x), math.radians(y), math.radians(z)), 'XYZ')


def set_look(arm, amount):
    pbs = arm.pose.bones
    pbs['head'].constraints['look'].influence = amount
    pbs['neck'].constraints['look'].influence = amount * 0.35


def update():
    bpy.context.view_layer.update()


def frame_rotation(arm, bone):
    """How far `bone` is turned from its rest orientation (armature space), as a 3x3 matrix."""
    pb = arm.pose.bones[bone]
    return pb.matrix.to_3x3() @ arm.data.bones[bone].matrix_local.to_3x3().inverted()


def aim(arm, bone, direction, z_hint, frame='root'):
    """Points `bone` along `direction`, its z axis toward `z_hint` (both in `frame`'s rest-aligned axes: x
    forward, y his left, z up, turned with that bone's pose). Parents must already be posed and updated."""
    r = frame_rotation(arm, frame)
    y = (r @ Vector(direction)).normalized()
    z = r @ Vector(z_hint)
    z = (z - y * z.dot(y)).normalized()
    x = y.cross(z)
    pb = arm.pose.bones[bone]
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = pb.matrix.translation
    pb.matrix = m


def arm_fk(arm, s, swing=0.0, abduct=12.0, elbow=15.0, wrist=0.0, twist=0.0, frame='spine_03'):
    """Poses side `s`'s arm by angles (degrees): `swing` forward (+) or back (-) from hanging, `abduct` out
    from the body, `elbow` bend, `wrist` bend (+ back of the hand), `twist` of the forearm (+ thumb out)."""
    k = 1 if s == 'L' else -1
    ph, al, be = math.radians(swing), math.radians(abduct), math.radians(elbow)
    d = Vector((math.sin(ph) * math.cos(al), k * math.sin(al), -math.cos(ph) * math.cos(al))).normalized()
    fwd = Vector((math.cos(ph), 0.0, math.sin(ph)))
    f = (fwd - d * fwd.dot(d)).normalized()
    aim(arm, f'upper_arm.{s}', d, f, frame)
    update()
    df = (d * math.cos(be) + f * math.sin(be)).normalized()
    ff = (f * math.cos(be) - d * math.sin(be)).normalized()
    aim(arm, f'forearm.{s}', df, ff, frame)
    update()
    tw = math.radians(twist)
    out = Vector((0.0, k, 0.0))
    back = (out - df * out.dot(df)).normalized()
    back = (back * math.cos(tw) + df.cross(back) * math.sin(tw) * -k).normalized()
    wr = math.radians(wrist)
    dh = (df * math.cos(wr) + back * math.sin(wr)).normalized()
    bh = (back * math.cos(wr) - df * math.sin(wr)).normalized()
    aim(arm, f'hand.{s}', dh, bh, frame)


def grip(arm, s, amount=1.0, thumb=None):
    """Curls side `s`'s fingers (0 open, 1 a closed grip) and thumb."""
    thumb = amount if thumb is None else thumb
    local_rot(arm, f'fingers_01.{s}', x=-75 * amount)
    local_rot(arm, f'fingers_02.{s}', x=-85 * amount)
    local_rot(arm, f'thumb_01.{s}', x=-25 * thumb, z=10 * thumb * (1 if s == 'L' else -1))
    local_rot(arm, f'thumb_02.{s}', x=-45 * thumb)


def world_point(arm, bone, local=(0, 0, 0), use_tail=False):
    """A point in a posed bone's space (evaluated), in world space."""
    pb = arm.pose.bones[bone]
    base = pb.tail if use_tail else pb.head
    m = pb.matrix.to_3x3()
    return arm.matrix_world @ (Vector(base) + m @ Vector(local))


def quat_between(a, b):
    return Vector(a).normalized().rotation_difference(Vector(b).normalized())


__all__ = ['build_armature', 'reset_pose', 'place', 'local_rot', 'key_frame', 'set_arm_ik', 'set_look',
           'world_point', 'hand_frame', 'thumb_points', 'quat_between', 'Quaternion']
