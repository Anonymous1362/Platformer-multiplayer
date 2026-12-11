"""Test poses for the rig (stress tests for the skin and the IK), also used as key poses by the clips."""

import math

from mathutils import Vector

from . import proportions as P, rig

CHEAT_YAW = -12.0  # Kes turns this much toward the sprite camera (it looks along +y), so his chest shows


def begin(arm, x=0.0, z=0.0, yaw=CHEAT_YAW):
    rig.reset_pose(arm)
    root = arm.pose.bones['root']
    root.location = (x, 0.0, z)
    root.rotation_euler = (0.0, 0.0, math.radians(yaw))
    for s in rig.SIDES:
        rig.set_arm_ik(arm, s, 0.0)
    rig.set_look(arm, 1.0)
    rig.update()


def body(arm, dz=0.0, dx=0.0, lean=0.0, roll=0.0, turn=0.0, spine=(0.0, 0.0, 0.0), neck=(0.0, 0.0, 0.0),
         head=(0.0, 0.0, 0.0), hips=(0.0, 0.0, 0.0)):
    """The cog's offset and lean, then local rotations (x bend forward, y turn left, z bend right) spread over
    the spine bones (`spine` is the total), the neck and head."""
    cog = arm.pose.bones['cog']
    cog.location = (dx, 0.0, dz)  # cog's axes are the root's: x forward, y left, z up
    cog.rotation_euler = (math.radians(roll), math.radians(lean), math.radians(turn))
    rig.local_rot(arm, 'pelvis', *hips)
    for name, share in (('spine_01', 0.3), ('spine_02', 0.35), ('spine_03', 0.35)):
        rig.local_rot(arm, name, *(a * share for a in spine))
    rig.local_rot(arm, 'neck', *neck)
    rig.local_rot(arm, 'head', *head)
    rig.update()


def foot(arm, s, x=None, z=0.0, y=None, pitch=0.0, yaw=0.0):
    """Puts side `s`'s ankle at (x, y, z) in root space; `pitch` turns the foot toe-down (+) or toe-up (-)."""
    rest = Vector(P.side(P.ANKLE, s))
    loc = Vector((rest.x if x is None else x, rest.y if y is None else y, rest.z + z))
    rig.place(arm, f'foot_ik.{s}', loc, rig.euler(0.0, pitch, yaw))


def toe(arm, s, bend):
    """Bends the toe up (+, as when pushing off) or down (-)."""
    rig.local_rot(arm, f'toe.{s}', x=bend)


def hand_ik(arm, s, location, direction, back=(0, 0, 1), amount=1.0):
    rig.set_arm_ik(arm, s, amount)
    rig.place_aim(arm, f'hand_ik.{s}', location, direction, back)


def look(arm, point, amount=1.0):
    rig.set_look(arm, amount)
    rig.look_at(arm, point)


def rest(arm):
    begin(arm, yaw=CHEAT_YAW)


def idle(arm):
    begin(arm)
    body(arm, dz=-0.012, lean=2, spine=(4, 0, 0), head=(0, 0, 0))
    for s in rig.SIDES:
        foot(arm, s)
    rig.update()
    for s in rig.SIDES:
        rig.arm_fk(arm, s, swing=4, abduct=11, elbow=20, wrist=6)
        rig.grip(arm, s, 0.35, 0.2)


def run_contact(arm):
    begin(arm)
    body(arm, dz=-0.045, lean=11, spine=(6, -6, 0), head=(0, 6, 0))
    foot(arm, 'L', x=0.36, z=0.0, pitch=-16)
    foot(arm, 'R', x=-0.34, z=0.14, pitch=48)
    rig.update()
    rig.arm_fk(arm, 'R', swing=48, abduct=10, elbow=85, wrist=0)
    rig.arm_fk(arm, 'L', swing=-42, abduct=12, elbow=40, wrist=0)
    for s in rig.SIDES:
        rig.grip(arm, s, 0.7)
    look(arm, (1.2, 0.0, 1.15))


def crouch(arm):
    begin(arm)
    body(arm, dz=-0.30, dx=-0.04, lean=24, spine=(12, 0, 0))
    for s in rig.SIDES:
        foot(arm, s)
    rig.update()
    for s in rig.SIDES:
        rig.arm_fk(arm, s, swing=35, abduct=14, elbow=65)
        rig.grip(arm, s, 0.6)
    look(arm, (1.0, 0.0, 0.9))


def hang(arm, ledge_x=0.27, ledge_z=128 / 74):
    """Hanging from a ledge whose face is at x = ledge_x and top at ledge_z, feet point at the origin."""
    begin(arm)
    body(arm, dz=0.20, dx=0.03, lean=4, spine=(0, 0, 0))
    for s in rig.SIDES:
        foot(arm, s, x=0.02, z=0.20, pitch=62)
        toe(arm, s, -10)
    rig.update()
    for s in rig.SIDES:
        k = 1 if s == 'L' else -1
        hand_ik(arm, s, (ledge_x + 0.035, 0.115 * k, ledge_z + 0.012), (1.0, 0.0, -0.25), (0.0, 0.0, 1.0))
        rig.grip(arm, s, 0.85, 0.5)
    look(arm, (ledge_x + 0.6, 0.0, ledge_z + 0.25))


def look_back(arm):
    begin(arm)
    body(arm, spine=(0, -38, 0), neck=(0, -25, 0), head=(-6, -35, 0))
    rig.set_look(arm, 0.0)
    for s in rig.SIDES:
        foot(arm, s)
    rig.update()
    for s in rig.SIDES:
        rig.arm_fk(arm, s, swing=10, abduct=12, elbow=25)


def reach_up(arm):
    begin(arm)
    body(arm, spine=(-6, 0, 0))
    for s in rig.SIDES:
        foot(arm, s)
    rig.update()
    rig.arm_fk(arm, 'R', swing=165, abduct=8, elbow=10)
    rig.arm_fk(arm, 'L', swing=-55, abduct=10, elbow=30)
    rig.grip(arm, 'R', 0.0)
    look(arm, (0.6, 0.0, 2.0))


POSES = {'rest': rest, 'idle': idle, 'run_contact': run_contact, 'crouch': crouch, 'hang': hang,
         'look_back': look_back, 'reach_up': reach_up}
