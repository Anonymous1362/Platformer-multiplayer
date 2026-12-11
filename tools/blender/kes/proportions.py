"""Kes's rest skeleton in metres: a boy of about eleven, about 6 heads tall (GAME_DESIGN §3.0).

Pure Python (no Blender), so tools and tests can read the numbers. Kes faces +X, his left is +Y, soles on z = 0.
The rest pose is a relaxed A pose (arms 35 degrees below the horizontal, a little forward; knees and elbows with a
slight pre-bend, which sets the plane the IK bends them in).

The game draws 74 u per metre and Kes is 104 u tall, so 1.405 m. The ledge reach (`ledge.reachU` 128 u, 1.73 m)
is his grip above his lowest point when he hangs with his toes pointing down: shoulder 1.085 + 0.04 of shrug,
arm 0.445, grip 0.09, pointed toes 0.07.
"""

import math

U_PER_M = 74.0
HEIGHT = 104 / U_PER_M  # 1.405 m
HEAD_HEIGHT = 0.235  # chin to crown: about 6 heads with the hair

# Spine and head (x forward, z up).
HIPS = (0.0, 0.0, 0.715)
SPINE_01 = (0.0, 0.0, 0.805)
SPINE_02 = (0.006, 0.0, 0.900)
SPINE_03 = (0.010, 0.0, 0.990)
NECK = (-0.004, 0.0, 1.085)
HEAD = (0.004, 0.0, 1.165)
CROWN = (0.004, 0.0, 1.380)
HEAD_CENTER = (0.010, 0.0, 1.262)  # cranium centre
COG = (0.0, 0.0, 0.775)

# Arms: lengths and the rest direction (35 degrees below the horizontal, 8 forward), elbows pre-bent 10 degrees.
CLAVICLE_IN = (0.018, 0.026, 1.066)
SHOULDER = (0.0, 0.124, 1.070)
UPPER_ARM = 0.245
FOREARM = 0.200
PALM = 0.072
FINGER_1 = 0.034
FINGER_2 = 0.030
ARM_DOWN_DEG = 35.0
ARM_FORWARD_DEG = 8.0
ELBOW_PREBEND_DEG = 10.0

# Legs: hip joint, knee (pre-bent 12 mm forward), ankle inside the boot, ball and toe tip of the boot.
HIP = (0.0, 0.072, 0.690)
KNEE = (0.012, 0.069, 0.385)
ANKLE = (0.0, 0.068, 0.082)
BALL = (0.108, 0.070, 0.025)
TOE = (0.180, 0.070, 0.022)
HEEL_X = -0.062
SOLE = 0.025  # boot sole thickness


def side(p, s):
    """Mirrors a left-side point (+Y) to side `s` ('L' = +1, 'R' = -1)."""
    k = 1 if s == 'L' else -1
    return (p[0], p[1] * k, p[2])


def _add(a, b, k=1.0):
    return tuple(x + y * k for x, y in zip(a, b))


def _unit(v):
    n = math.sqrt(sum(c * c for c in v))
    return tuple(c / n for c in v)


def arm_points(s):
    """Shoulder, elbow, wrist, knuckles and fingertip of side `s` at rest."""
    k = 1 if s == 'L' else -1
    down, fwd = math.radians(ARM_DOWN_DEG), math.radians(ARM_FORWARD_DEG)
    d1 = (math.sin(fwd) * math.cos(down), k * math.cos(fwd) * math.cos(down), -math.sin(down))
    bend = math.radians(ELBOW_PREBEND_DEG)
    # The forearm turns forward (+x) in the plane of the upper arm and the world x axis.
    d2 = _unit(_add(tuple(c * math.cos(bend) for c in d1), (math.sin(bend), 0.0, 0.0)))
    sh = side(SHOULDER, s)
    el = _add(sh, d1, UPPER_ARM)
    wr = _add(el, d2, FOREARM)
    kn = _add(wr, d2, PALM)
    f1 = _add(kn, d2, FINGER_1)
    tip = _add(f1, d2, FINGER_2)
    return {'shoulder': sh, 'elbow': el, 'wrist': wr, 'knuckles': kn, 'finger_mid': f1, 'fingertip': tip,
            'dir_upper': d1, 'dir_fore': d2}


def leg_points(s):
    return {'hip': side(HIP, s), 'knee': side(KNEE, s), 'ankle': side(ANKLE, s), 'ball': side(BALL, s),
            'toe': side(TOE, s)}
