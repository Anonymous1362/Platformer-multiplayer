"""Kes's clips as poses per frame (GAME_DESIGN §10). A pose is a flat dict of named numbers (see `apply`), so
clips can be procedural (idle, run) or keyed and interpolated (the climb), and any pose can be blended.

Authoring space is the root's: x forward, y his left, z up, metres; the root carries the camera-facing yaw.
Each clip says where the simulation's feet point is in its frames (`anchor`, root space): the engine draws a
frame so that point lands on the player's position (or, for the climb, on the path start).

Timing follows the simulation, never the other way round:
- idle: 48 frames at 24 fps, one breath, loops;
- run: 16 frames at 24 fps (two steps, 3 steps a second). On the ground the planted foot travels back at the
  run speed (330 u/s, 4.46 m/s), so it stays put on screen; the engine scales playback with the speed;
- climb (scramble up): 16 frames spread over the sim's 0.55 s climb (frame = floor(16 * modeTicks / 33)),
  authored on a ledge whose face is 20 u ahead of the hang point and whose top is 128 u above it, with the
  root motion inside the frames; it ends standing 44 u further on, on the path's end, as the idle starts.
"""

import math

from mathutils import Vector

from . import proportions as P, rig
from .poses import CHEAT_YAW

U = 1.0 / P.U_PER_M
# Screen x is root x times cos(yaw) (the camera looks along +y and Kes is turned toward it), so distances along
# the screen are divided by it to author them in root space.
SCREEN = math.cos(math.radians(CHEAT_YAW))
RUN_SPEED = 330 * U  # m/s on screen
LEDGE_FACE = 20 * U / SCREEN  # the wall face, ahead of the hang point
LEDGE_TOP = 128 * U  # the ledge top, above the hang point's feet
CLIMB_END = 44 * U / SCREEN  # path end, ahead of the hang point
ANKLE_Z = P.ANKLE[2]

# Sole points relative to the ankle at rest (x, z): heel and ball, for keeping a planted foot on the ground.
HEEL = (P.HEEL_X - P.ANKLE[0], -ANKLE_Z)
BALL = (P.BALL[0] - P.ANKLE[0], P.BALL[2] - P.SOLE - ANKLE_Z)


def base_pose():
    """Kes standing at rest (arms hanging), as pose parameters."""
    p = {'rx': 0.0, 'rz': 0.0, 'cx': 0.0, 'cz': 0.0, 'lean': 0.0, 'roll': 0.0, 'turn': 0.0,
         'hipx': 0.0, 'hipy': 0.0, 'hipz': 0.0, 'spx': 0.0, 'spy': 0.0, 'spz': 0.0,
         'nx': 0.0, 'ny': 0.0, 'ex': 0.0, 'ey': 0.0, 'ez': 0.0,
         'lx': 1.5, 'ly': 0.0, 'lz': 1.25, 'lw': 1.0}
    for s in rig.SIDES:
        a = Vector(P.side(P.ANKLE, s))
        p.update({f'f{s}x': a.x, f'f{s}y': a.y, f'f{s}z': a.z, f'f{s}p': 0.0, f'f{s}w': 0.0, f'f{s}t': 0.0,
                  f'a{s}sw': 4.0, f'a{s}ab': 11.0, f'a{s}el': 18.0, f'a{s}wr': 5.0, f'a{s}tw': 0.0, f'c{s}': 0.0,
                  f'k{s}': 0.0, f'h{s}x': 0.3, f'h{s}y': 0.12 * (1 if s == 'L' else -1), f'h{s}z': 1.0,
                  f'h{s}p': 0.0, f'g{s}': 0.3, f'gt{s}': 0.2})
    return p


def apply(arm, p):
    """Poses the rig from pose parameters (order matters: root, body, legs, then arms on the posed chest)."""
    rig.reset_pose(arm)
    root = arm.pose.bones['root']
    root.location = (p['rx'], 0.0, p['rz'])
    root.rotation_euler = (0.0, 0.0, math.radians(CHEAT_YAW))
    rig.update()
    cog = arm.pose.bones['cog']
    cog.location = (p['cx'], 0.0, p['cz'])
    cog.rotation_euler = (math.radians(p['roll']), math.radians(p['lean']), math.radians(p['turn']))
    rig.local_rot(arm, 'pelvis', p['hipx'], p['hipy'], p['hipz'])
    for name, share in (('spine_01', 0.3), ('spine_02', 0.35), ('spine_03', 0.35)):
        rig.local_rot(arm, name, p['spx'] * share, p['spy'] * share, p['spz'] * share)
    rig.local_rot(arm, 'neck', p['nx'], p['ny'], 0.0)
    rig.local_rot(arm, 'head', p['ex'], p['ey'], p['ez'])
    for s in rig.SIDES:
        rig.local_rot(arm, f'shoulder.{s}', x=p[f'c{s}'])
    rig.update()
    for s in rig.SIDES:
        rig.place(arm, f'foot_ik.{s}', (p[f'f{s}x'], p[f'f{s}y'], p[f'f{s}z']),
                  rig.euler(0.0, p[f'f{s}p'], p[f'f{s}w']))
        rig.local_rot(arm, f'toe.{s}', x=p[f'f{s}t'])
    rig.place(arm, 'look', (p['lx'], p['ly'], p['lz']))
    rig.set_look(arm, p['lw'])
    rig.update()
    for s in rig.SIDES:
        rig.arm_fk(arm, s, p[f'a{s}sw'], p[f'a{s}ab'], p[f'a{s}el'], p[f'a{s}wr'], p[f'a{s}tw'])
        rig.update()
        k = p[f'k{s}']
        rig.set_arm_ik(arm, s, k)
        if k > 0:
            pitch = math.radians(p[f'h{s}p'])
            d = (math.cos(pitch), 0.0, -math.sin(pitch))
            rig.place_aim(arm, f'hand_ik.{s}', (p[f'h{s}x'], p[f'h{s}y'], p[f'h{s}z']), d,
                          (math.sin(pitch), 0.0, math.cos(pitch)))
        rig.grip(arm, s, p[f'g{s}'], p[f'gt{s}'])
    rig.update()


def blend(a, b, t):
    return {k: a[k] + (b[k] - a[k]) * t for k in a}


def _catmull(p0, p1, p2, p3, u):
    return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u
                  + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)


def keyed(keys, t):
    """Catmull-Rom through keyed poses [(t, pose)] (clamped at the ends)."""
    ts = [k[0] for k in keys]
    if t <= ts[0]:
        return dict(keys[0][1])
    if t >= ts[-1]:
        return dict(keys[-1][1])
    i = max(j for j in range(len(ts) - 1) if ts[j] <= t)
    u = (t - ts[i]) / (ts[i + 1] - ts[i])
    k0, k1, k2, k3 = (keys[max(0, i - 1)][1], keys[i][1], keys[i + 1][1], keys[min(len(keys) - 1, i + 2)][1])
    return {name: _catmull(k0[name], k1[name], k2[name], k3[name], u) for name in k1}


def planted_z(pitch_deg):
    """Ankle height that keeps the lowest of heel and ball on the ground for a foot pitched by `pitch_deg`."""
    th = math.radians(pitch_deg)
    c, s = math.cos(th), math.sin(th)
    lows = []
    for x, z in (HEEL, BALL):
        lows.append(-x * s + z * c)  # rotation about y: z' = -x sin + z cos (toe down for positive pitch)
    return -min(lows)


# Idle -----------------------------------------------------------------------------------------------------------

IDLE_FRAMES = 48


def idle(i):
    """One breath (2 s). Weight a little on the near foot, knees soft, hands loose, eyes ahead; the breath
    lifts the chest and shoulders, the arms follow a beat later."""
    t = i / IDLE_FRAMES
    b = math.sin(2 * math.pi * t)
    lag = math.sin(2 * math.pi * (t - 0.08))
    sway = math.sin(2 * math.pi * t + 0.9)
    p = base_pose()
    p.update({'cz': -0.014 + 0.003 * b, 'cx': 0.004, 'lean': 2.0, 'roll': 0.8 + 0.4 * sway,
              'spx': 6.0 - 1.4 * b, 'nx': 3.0, 'ex': -1.5 * b, 'ey': -9.0, 'hipz': -2.0, 'lw': 0.85,
              'lz': 1.20 + 0.01 * b})
    p.update({'fLx': 0.045, 'fLy': 0.090, 'fLw': 6.0, 'fRx': -0.025, 'fRy': -0.088, 'fRw': -8.0})
    for s, k in (('L', 1), ('R', -1)):
        p.update({f'a{s}sw': 3.0 + 1.0 * lag, f'a{s}ab': 10.0 + 1.2 * lag, f'a{s}el': 20.0 + 2.5 * lag,
                  f'a{s}wr': 6.0, f'a{s}tw': 8.0, f'c{s}': 1.5 * b, f'g{s}': 0.38, f'gt{s}': 0.25})
    return p


# Run ------------------------------------------------------------------------------------------------------------

RUN_FRAMES = 16
RUN_CYCLE = RUN_FRAMES / 24.0  # seconds for two steps
STANCE = 3 / 16  # share of the cycle each foot is on the ground
RUN_CONTACT_X = 0.24  # ankle x at touch-down
RUN_TRAVEL = RUN_SPEED / SCREEN  # root-space speed whose screen speed is RUN_SPEED

# Swing keys (phase in the foot's cycle, ankle x, ankle z, pitch): toe-off, heel kick, knee drive, reach, contact.
SWING = [(0.28, -0.32, 0.30, 85.0), (0.40, -0.18, 0.50, 100.0), (0.56, 0.04, 0.50, 60.0), (0.74, 0.27, 0.36, 12.0),
         (0.88, 0.32, 0.20, -8.0)]


def _stance(q):
    """Ankle (x, z, pitch) while planted, q in [0, STANCE]: rolls from heel to toe as it travels back."""
    x = RUN_CONTACT_X - RUN_TRAVEL * q * RUN_CYCLE
    u = q / STANCE
    pitch = -10.0 + 18.0 * u if u < 0.5 else -1.0 + 102.0 * (u - 0.5) ** 1.6
    return x, planted_z(pitch), pitch


def _foot_track(q):
    """Ankle (x, z, pitch, toe bend) of a foot at phase q of its own cycle (0 = touch-down)."""
    q %= 1.0
    if q < STANCE:
        x, z, pitch = _stance(q)
        toe = 28.0 * max(0.0, (q / STANCE - 0.55) / 0.45)
        return x, z, pitch, toe
    dq = 1.0 / 16
    pts = [(STANCE - 2 * dq, *_stance(STANCE - 2 * dq)), (STANCE - dq, *_stance(STANCE - dq))]
    pts.append((STANCE, *_stance(STANCE)))
    pts += SWING
    x1, z1, p1 = _stance(0.0)
    x2, z2, p2 = _stance(dq)
    pts += [(1.0, x1, z1, p1), (1.0 + dq, x2, z2, p2)]
    i = max(j for j in range(2, len(pts) - 2) if pts[j][0] <= q)
    u = (q - pts[i][0]) / (pts[i + 1][0] - pts[i][0])
    vals = [_catmull(pts[i - 1][c], pts[i][c], pts[i + 1][c], pts[i + 2][c], u) for c in (1, 2, 3)]
    toe = 28.0 * max(0.0, 1.0 - (q - STANCE) / 0.12)
    return vals[0], vals[1], vals[2], toe


def run(i):
    """Two steps: right foot down at frame 0, left at frame 8. The arms swing against the legs."""
    ph = i / RUN_FRAMES
    p = base_pose()
    low = math.cos(4 * math.pi * (ph - STANCE / 2))
    p.update({'cz': -0.040 - 0.022 * low, 'cx': 0.02, 'lean': 11.0, 'spx': 5.0, 'nx': -2.0,
              'hipy': 7.0 * math.cos(2 * math.pi * ph), 'spy': -12.0 * math.cos(2 * math.pi * ph),
              'roll': 2.0 * math.cos(2 * math.pi * ph), 'lx': 2.0, 'lz': 1.18, 'lw': 1.0})
    for s, off in (('R', 0.0), ('L', 0.5)):
        x, z, pitch, toe = _foot_track(ph - off)
        p.update({f'f{s}x': x, f'f{s}z': z, f'f{s}p': pitch, f'f{s}t': toe})
    p['fLy'], p['fRy'] = 0.07, -0.07
    for s, sign in (('R', -1.0), ('L', 1.0)):
        sw = 12.0 + sign * 48.0 * math.cos(2 * math.pi * ph)
        fwd = max(0.0, sw / 60.0)
        p.update({f'a{s}sw': sw, f'a{s}ab': 9.0, f'a{s}el': 62.0 + 34.0 * fwd, f'a{s}wr': 0.0,
                  f'a{s}tw': 10.0, f'g{s}': 0.72, f'gt{s}': 0.6, f'c{s}': 2.0 * fwd})
    return p


# Climb ----------------------------------------------------------------------------------------------------------

CLIMB_FRAMES = 16


def hang_pose():
    """Hanging from the ledge (also frame 0 of the climb): arms long, hands over the edge, toes down."""
    p = base_pose()
    hx, hz = LEDGE_FACE + 0.035, LEDGE_TOP + 0.012
    p.update({'cx': 0.04, 'cz': 0.205, 'lean': 5.0, 'spx': -2.0, 'nx': -6.0, 'ex': -10.0, 'lw': 0.6,
              'lx': 1.0, 'lz': LEDGE_TOP + 0.3})
    for s, k in (('L', 1), ('R', -1)):
        p.update({f'k{s}': 1.0, f'h{s}x': hx, f'h{s}y': 0.112 * k, f'h{s}z': hz, f'h{s}p': 20.0,
                  f'g{s}': 0.85, f'gt{s}': 0.5, f'c{s}': 26.0, f'a{s}sw': 150.0, f'a{s}ab': 12.0, f'a{s}el': 10.0})
    p.update({'fLx': 0.035, 'fLz': 0.285, 'fLp': 62.0, 'fLt': -8.0, 'fRx': 0.005, 'fRz': 0.265, 'fRp': 56.0,
              'fRt': -8.0, 'fLy': 0.075, 'fRy': -0.075})
    return p


def _climb_keys():
    h = hang_pose()
    top = LEDGE_TOP
    on_top = top + ANKLE_Z
    keys = [(0.0, h)]

    def key(t, **kw):
        p = dict(keys[-1][1])
        p.update(kw)
        keys.append((t, p))

    key(0.12, cx=0.07, cz=0.42, lean=9.0, spx=6.0, nx=-4.0, ex=-8.0, cL=22.0, cR=22.0,
        fLx=0.11, fLz=0.58, fLp=42.0, fRx=0.07, fRz=0.48, fRp=48.0, lz=top + 0.25)
    key(0.25, cx=0.11, cz=0.80, lean=17.0, spx=14.0, nx=0.0, ex=-2.0, cL=10.0, cR=10.0,
        fLx=0.13, fLz=0.90, fLp=34.0, fRx=0.17, fRz=1.10, fRp=22.0, hLp=8.0, hRp=8.0, lx=1.1, lz=top + 0.2)
    key(0.38, cx=0.20, cz=1.10, lean=30.0, spx=20.0, ex=4.0, cL=2.0, cR=2.0,
        fRx=0.40, fRz=on_top, fRp=0.0, fRt=0.0, fLx=0.14, fLz=1.14, fLp=36.0, hLp=0.0, hRp=0.0,
        lx=1.2, lz=top + 0.15)
    key(0.50, cx=0.33, cz=1.34, lean=32.0, spx=20.0, ex=6.0,
        fRx=0.42, fRp=-6.0, fLx=0.30, fLz=top + 0.22, fLp=18.0, kL=0.75, kR=0.75, lx=1.4, lz=top + 0.5)
    key(0.62, cx=0.45, cz=1.50, lean=22.0, spx=12.0, ex=2.0,
        fRx=0.44, fRp=0.0, fLx=0.57, fLz=on_top, fLp=0.0, fLt=0.0, kL=0.25, kR=0.25,
        aLsw=20.0, aRsw=30.0, aLel=40.0, aRel=50.0, aLab=12.0, aRab=12.0, gL=0.5, gR=0.5, lx=1.6, lz=top + 1.0)
    end = idle(0)
    end['rx'], end['rz'] = h['rx'], h['rz']
    for name in ('cx', 'lx'):
        end[name] += CLIMB_END
    for name in ('cz', 'lz'):
        end[name] += top
    for s in rig.SIDES:
        end[f'f{s}x'] += CLIMB_END
        end[f'f{s}z'] += top
        end[f'k{s}'] = 0.0
        end[f'h{s}x'] = h[f'h{s}x']
        end[f'h{s}z'] = h[f'h{s}z']
        end[f'h{s}p'] = 0.0
    mid = blend(keys[-1][1], end, 0.6)
    mid.update({'fRx': CLIMB_END + 0.02, 'fRz': on_top + 0.05, 'fRp': 8.0, 'kL': 0.0, 'kR': 0.0})
    keys.append((0.80, mid))
    keys.append((1.0, end))
    return keys


CLIMB_KEYS = None


def climb(i):
    """Frame i shows the middle of its share of the climb."""
    global CLIMB_KEYS
    if CLIMB_KEYS is None:
        CLIMB_KEYS = _climb_keys()
    if i == 0:
        return hang_pose()
    return keyed(CLIMB_KEYS, (i + 0.5) / CLIMB_FRAMES)


# The clip table ---------------------------------------------------------------------------------------------------

# `travel`: how far the body moves from the first frame to the last, in world units on screen (+x ahead,
# -y up). The game drifts the anchor by whatever a path moves beyond it.
CLIPS = {
    'idle': {'frames': IDLE_FRAMES, 'fps': 24, 'loop': True, 'pose': idle, 'anchor': (0.0, 0.0),
             'travel': (0, 0), 'window': (-0.55, 0.55, -0.05, 1.55), 'events': {}},
    'run': {'frames': RUN_FRAMES, 'fps': 24, 'loop': True, 'pose': run, 'anchor': (0.0, 0.0),
            'travel': (0, 0), 'window': (-0.75, 0.80, -0.05, 1.55),
            'events': {0: ['footstep_R'], 8: ['footstep_L']}},
    'climb': {'frames': CLIMB_FRAMES, 'fps': None, 'loop': False, 'pose': climb, 'anchor': (0.0, 0.0),
              'travel': (round(CLIMB_END * SCREEN / U), -round(LEDGE_TOP / U)),
              'window': (-0.55, 1.10, -0.05, 3.35),
              'events': {2: ['scuff'], 4: ['strain_peak'], 6: ['footstep_R'], 10: ['footstep_L'],
                         13: ['footstep_R']}},
}
