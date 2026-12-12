"""Kes v2's stylised figure (the owner's notes, 2026-12-12: no detail on the face, a build that shows no muscle,
a boy's face that is not round).

The body he shows is four soft shapes, built as signed distance fields around the CC0 skeleton (body.Body's
joints), so nothing of MakeHuman's anatomy shows through:

- `head`: an egg, taller than wide and tipped back, its narrow end a small chin; no eyes, nose, mouth or ears; on a
  slim neck that drops into the collar;
- `top`: the liner top: a soft, slightly boxy torso, rounded shoulders, sleeves with room in them (its collar,
  cuffs and hem are crisp swept bands: gear.build);
- `trousers`: straight slim legs with room in them, blousing a little over the boot tops;
- `hand_L`, `hand_R`: simple mitten hands (a palm, the four fingers as one soft block outlined on its back, a
  thumb), on MakeHuman's hand joints, the forearms first eased straight from its A-pose.

Each shape becomes a dense closed mesh (surface nets, then Taubin smoothing): the bakes' high mesh, before
`high()` adds the cloth's folds and seams, and QuadriFlow's input for the game mesh (assemble). Where two shapes
meet, one tucks into the other: the neck into the collar, the hands into the cuffs, the trousers under the hem
and into the boots.
"""

import math

import numpy as np

from . import body as B, config as C, geom
from .boots import smax, smin

BEND_DEG = 12.0  # the elbows' rest bend once the forearms are straightened (forward)
SOCK_Z = (0.048, 0.066, 0.084, 0.102, 0.118, 0.132)  # the socks' sections, from inside the shoe to inside the turn-up
SOCK_OUT = 0.0012  # the socks over the skin
STEP = {'head': 0.002, 'top': 0.003, 'trousers': 0.003, 'hand': 0.0012}
LO_FACES = {'head': 260, 'top': 480, 'trousers': 380, 'hand_L': 170, 'hand_R': 170}  # QuadriFlow's targets (quads)
VOXEL = {'head': 0.0015, 'top': 0.0025, 'trousers': 0.0025, 'hand_L': 0.001, 'hand_R': 0.001}  # the manifold clean-up's grid before QuadriFlow

# the top's torso: (z, centre y, half width, half depth), a superellipse at each height
TOP_KEYS = [(0.660, -0.008, 0.108, 0.084), (0.700, -0.012, 0.104, 0.080), (0.790, -0.020, 0.100, 0.074),
            (0.880, -0.024, 0.106, 0.077), (0.950, -0.022, 0.110, 0.076), (1.000, -0.016, 0.100, 0.067),
            (1.040, -0.012, 0.062, 0.052)]
TURN_Z = 0.110  # the middle of the trousers' turn-ups (gear.build); his socks show below them, into small shoes
ANKLE_CUT = TURN_Z - 0.004  # the trousers end here, inside the turn-ups
SHOE_TOP = 0.062  # the shoes' collar
LEG_R = (0.050, 0.040, 0.0355)  # the trouser legs' radii at the thigh's top, the knee and the turn-up
HEM_Z = 0.665  # the hem band's middle (gear.build): the top's own edge ends inside it
HIP_KEYS = [(0.595, 0.004, 0.084, 0.064), (0.630, 0.003, 0.092, 0.069), (0.670, -0.004, 0.090, 0.066),
            (0.712, -0.008, 0.086, 0.062)]
COLLAR = {'base': np.array([0.0, -0.012, 1.000]), 'axis': np.array([0.0, -0.30, 1.0]), 'r_mid': 0.0375,
          'half_wall': 0.0045, 'front': 0.062, 'back': 0.070}
HEAD = {'cranium': np.array([0.0, -0.020, 1.198]), 'cranium_r': (0.072, 0.086, 0.100),
        'face': np.array([0.0, -0.050, 1.128]), 'face_r': (0.058, 0.050, 0.066)}
NECK = (np.array([0.0, -0.010, 1.005]), np.array([0.0, -0.030, 1.115]), 0.0255)


# -- fields ---------------------------------------------------------------------------------------------------------

def capsule(p, a, b, ra, rb):
    """Distance to a capsule whose radius runs from ra at a to rb at b (close enough for gentle tapers)."""
    ba = b - a
    h = np.clip(((p - a) @ ba) / np.dot(ba, ba), 0.0, 1.0)
    return np.linalg.norm(p - (a + h[:, None] * ba), axis=1) - (ra + (rb - ra) * h)


def _spline(keys, samples=160):
    """Keys resampled densely along a Catmull-Rom curve (smooth heights: no creases where keys meet)."""
    k = np.asarray(keys, dtype=np.float64)
    if len(k) < 3:
        return k
    ext = np.vstack([2 * k[0] - k[1], k, 2 * k[-1] - k[-2]])
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for t in np.linspace(0.0, 1.0, max(2, samples // (len(k) - 1)), endpoint=False):
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
                              (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(k[-1])
    out = np.array(out)
    return out[np.argsort(out[:, 0])]


def loft(p, keys, n=2.5, k_bottom=0.008, k_top=0.03):
    """A stack of superellipses (keys: z, centre y, half width, half depth), capped and rounded at both ends."""
    keys = _spline(keys)
    z = p[:, 2]
    cy = np.interp(z, keys[:, 0], keys[:, 1])
    w = np.interp(z, keys[:, 0], keys[:, 2])
    d = np.interp(z, keys[:, 0], keys[:, 3])
    x = np.abs(p[:, 0]) / w
    y = np.abs(p[:, 1] - cy) / d
    r = (x ** n + y ** n) ** (1.0 / n)
    side = (r - 1.0) * np.minimum(w, d)
    out = smax(side, keys[0, 0] - z, k_bottom)
    return smax(out, z - keys[-1, 0], k_top)


def _ellipsoid(q, half):
    h = np.asarray(half)
    return (np.linalg.norm(q / h, axis=1) - 1.0) * h.min()


def _superellipsoid(q, half, n):
    h = np.asarray(half)
    r = np.sum(np.abs(q / h) ** n, axis=1) ** (1.0 / n)
    return (r - 1.0) * h.min()


def head_field(p):
    """A boy's head, simple and smooth: a rounded cranium over a flatter face that narrows to a small chin (a soft
    jawline), on a plain neck. No ears, no brow or cheeks (the owner, 2026-12-12)."""
    h = HEAD
    cranium = _ellipsoid(p - h['cranium'], h['cranium_r'])
    q = p - h['face']
    s = np.clip(-q[:, 2] / h['face_r'][2], 0.0, 1.0)  # 0 at the face's middle, 1 at the chin
    q = q / np.stack([1.0 - 0.40 * s ** 2, 1.0 - 0.15 * s ** 2, np.ones(len(q))], axis=1)
    face = _superellipsoid(q, h['face_r'], 2.4)
    a, b, r = NECK
    return smin(smin(cranium, face, 0.022), capsule(p, a, b, r, r), 0.010)


def _collar_axis():
    return COLLAR['base'], geom.unit(COLLAR['axis'])


def collar_frame():
    """The collar's base, axis, and the frame across it (u toward his back)."""
    c0, a = _collar_axis()
    u, v = geom.frame(a, np.array([0.0, 1.0, 0.0]))
    return c0, a, u, v


def collar_height(ang):
    """The rolled rim's height along the collar's axis at angle `ang` from his back: lower at the front (under
    the chin), higher behind."""
    back = 0.5 + 0.5 * np.cos(ang)
    return COLLAR['front'] + (COLLAR['back'] - COLLAR['front']) * back


def sleeve_field(p, f, s):
    """One sleeve, shoulder to elbow to wrist; it ends closed inside the cuff band (gear.build)."""
    S, E, Hh = f.J[f'shoulder_{s}'], f.J[f'elbow_{s}'], f.J[f'hand_{s}']
    d = geom.unit(Hh - E)
    arm = smin(capsule(p, S, E, 0.039, 0.0335), capsule(p, E, Hh + 0.02 * d, 0.0335, 0.0283), 0.01)
    return smax(arm, (p - (Hh - 0.002 * d)) @ d, 0.002)  # cut flat at the cuff band's middle


def top_field(p, f):
    torso = loft(p, TOP_KEYS, 2.5, 0.006, 0.03)
    yoke = capsule(p, np.array([-0.100, -0.016, 0.996]), np.array([0.100, -0.016, 0.996]), 0.040, 0.040)
    out = smin(torso, yoke, 0.035)
    for s in 'LR':
        out = smin(out, sleeve_field(p, f, s), 0.028)
    return out


def trousers_field(p, f):
    """Slim trousers: soft hips, legs that taper from the thigh to the ankle, ending inside the turn-ups."""
    out = loft(p, HIP_KEYS, 2.5, 0.02, 0.005)
    legs = None
    for s, sx in (('L', 1.0), ('R', -1.0)):
        K, A_ = f.J[f'knee_{s}'], f.J[f'ankle_{s}']
        top = np.array([sx * 0.075, 0.002, 0.640])
        bottom = A_ + (ANKLE_CUT - 0.012 - A_[2]) / (K[2] - A_[2]) * (K - A_)
        leg = smin(capsule(p, top, K, LEG_R[0], LEG_R[1]), capsule(p, K, bottom, LEG_R[1], LEG_R[2]), 0.010)
        legs = leg if legs is None else np.minimum(legs, leg)
    return smax(smin(out, legs, 0.020), ANKLE_CUT - p[:, 2], 0.003)


def leg_axis(f, s):
    """A point on the shin's axis at the turn-up's height, and the axis (downward)."""
    K, A_ = f.J[f'knee_{s}'], f.J[f'ankle_{s}']
    d = geom.unit(A_ - K)
    return K + (TURN_Z - K[2]) / d[2] * d, d


def hand_frame(f, s):
    """The hand's wrist, knuckle line, fingertips, and its axes: along the hand, across it (index to little finger),
    and out of its back."""
    J = f.J
    wrist = J[f'hand_{s}']
    k1 = np.mean([J[f'finger-{i}-1_{s}'] for i in (2, 3, 4, 5)], axis=0)
    tips = np.mean([J[f'finger-{i}-4_{s}'] for i in (2, 3, 4, 5)], axis=0)
    a = geom.unit(k1 - wrist)
    w = J[f'finger-2-1_{s}'] - J[f'finger-5-1_{s}']
    w = geom.unit(w - a * np.dot(w, a))
    n = np.cross(a, w)
    if np.dot(J[f'finger-1-1_{s}'] - wrist, n) > 0:  # the thumb's base is on the palm's side
        n = -n
    half_w = 0.5 * float(np.linalg.norm(J[f'finger-2-1_{s}'] - J[f'finger-5-1_{s}'])) + 0.0085
    return wrist, k1, tips, a, w, n, half_w


def hand_field(p, f, s):
    """A simple mitten hand: a palm, the four fingers as one soft block (outlined on its back in the bakes), a
    thumb, and the wrist reaching up into the cuff."""
    J = f.J
    wrist, k1, tips, a, w, n, half_w = hand_frame(f, s)
    pc = wrist + 0.55 * (k1 - wrist)
    q = p - pc
    palm = _superellipsoid(np.stack([q @ a, q @ w, q @ n], axis=1),
                           (0.5 * float(np.linalg.norm(k1 - wrist)) + 0.006, half_w, 0.0095), 2.8)
    a2 = geom.unit(tips - k1)
    length = float(np.linalg.norm(tips - k1)) + 0.008
    q = p - (k1 + a2 * (0.5 * length - 0.002))
    along, across, up = q @ a2, q @ w, q @ n
    t = np.clip((along + 0.5 * length) / length, 0.0, 1.0)
    fingers = _superellipsoid(np.stack([along, across / (1.0 - 0.14 * t), up / (1.0 - 0.25 * t)], axis=1),
                              (0.5 * length, half_w - 0.001, 0.0082), 2.4)
    t1, t2, t4 = J[f'finger-1-1_{s}'], J[f'finger-1-2_{s}'], J[f'finger-1-4_{s}']
    tdir = geom.unit(t4 - t2)
    thumb = smin(capsule(p, t1, t2, 0.0085, 0.0076), capsule(p, t2, t4 + 0.006 * tdir, 0.0076, 0.0066), 0.004)
    d = geom.unit(J[f'hand_{s}'] - J[f'elbow_{s}'])
    arm = capsule(p, wrist - 0.026 * d, pc, 0.0165, 0.017)
    return smin(smin(smin(palm, fingers, 0.006), thumb, 0.006), arm, 0.008)


# -- the figure -----------------------------------------------------------------------------------------------------

def _rotation(axis, ang):
    x, y, z = geom.unit(axis)
    K = np.array([[0.0, -z, y], [z, 0.0, -x], [-y, x, 0.0]])
    return np.eye(3) + math.sin(ang) * K + (1.0 - math.cos(ang)) * (K @ K)


DISTAL = ('forearm', 'forearm_twist', 'hand', 'thumb_01', 'thumb_02', 'fingers_01', 'fingers_02')


def straighten_forearms(k, bend_deg=BEND_DEG):
    """Turns each forearm (and hand) about its elbow until it nearly continues the upper arm (MakeHuman's A-pose
    bends them sharply forward): the body's meshes by their weights, the joints rigidly."""
    names = B.bone_names()
    for s in 'LR':
        S, E, Hh = k.J[f'shoulder_{s}'], k.J[f'elbow_{s}'], k.J[f'hand_{s}']
        up = geom.unit(E - S)
        ahead = np.array([0.0, -1.0, 0.0])
        fwd = geom.unit(ahead - up * np.dot(ahead, up))
        b = math.radians(bend_deg)
        target = geom.unit(math.cos(b) * up + math.sin(b) * fwd)
        old = geom.unit(Hh - E)
        axis = np.cross(old, target)
        if np.linalg.norm(axis) < 1e-9:
            continue
        R = _rotation(axis, math.acos(float(np.clip(np.dot(old, target), -1.0, 1.0))))
        idx = [names.index(f'{n}_{s}') for n in DISTAL]
        for mesh in (k.hi, k.lo):
            w = mesh.weights[:, idx].sum(axis=1)
            turned = (mesh.verts - E) @ R.T + E
            mesh.verts = mesh.verts + w[:, None] * (turned - mesh.verts)
        for key in list(k.J):
            if key.endswith(f'_{s}') and (key.startswith('hand') or key.startswith('finger')):
                k.J[key] = R @ (k.J[key] - E) + E


LEG_DISTAL = ('thigh', 'thigh_twist', 'shin', 'foot', 'toe')
STANCE_X = 0.098  # the ankles' distance from the middle once the legs are brought in


def straighten_legs(k):
    """Turns each leg about its hip joint until the ankle is STANCE_X from the middle (MakeHuman's stance is
    wide): the body's meshes by their weights, the joints rigidly."""
    names = B.bone_names()
    for s, sx in (('L', 1.0), ('R', -1.0)):
        H, A_ = k.J[f'upper-leg_{s}'], k.J[f'ankle_{s}']
        old = geom.unit(A_ - H)
        new = geom.unit(np.array([sx * STANCE_X, A_[1], A_[2]]) - H)
        axis = np.cross(old, new)
        if np.linalg.norm(axis) < 1e-9:
            continue
        R = _rotation(axis, math.acos(float(np.clip(np.dot(old, new), -1.0, 1.0))))
        w = k.hi.weights[:, [names.index(f'{n}_{s}') for n in LEG_DISTAL]].sum(axis=1)
        for mesh, weights in ((k.hi, w), (k.lo, k.lo.weights[:, [names.index(f'{n}_{s}') for n in LEG_DISTAL]].sum(axis=1))):
            turned = (mesh.verts - H) @ R.T + H
            mesh.verts = mesh.verts + weights[:, None] * (turned - mesh.verts)
        turned = (k.raw - H) @ R.T + H
        k.raw = k.raw + w[:, None] * (turned - k.raw)
        for key in (f'knee_{s}', f'ankle_{s}', f'foot-1_{s}', f'toe-2-4_{s}'):
            k.J[key] = R @ (k.J[key] - H) + H


def _dense(field, lo, hi, step, smooth=6):
    verts, faces = geom.surface_nets(field, lo, hi, step)
    sm = geom.Smoother(len(verts), faces)
    return sm.run(verts, np.ones(len(verts)), smooth), faces


class Figure:
    """The stylised pieces over body `k` (MakeHuman's, used for joints, weights and hands)."""

    def __init__(self, k):
        self.k = k
        straighten_forearms(k)
        straighten_legs(k)
        self.J = k.J
        # the socks: the ankle's outline (MakeHuman's skin) a little further out, from inside the shoe to inside
        # the turn-up
        self.sock = {}
        for s in 'LR':
            ankle, knee = self.J[f'ankle_{s}'], self.J[f'knee_{s}']
            axis = geom.unit(knee - ankle)
            keep = (k.hi.verts[:, 0] > 0) if s == 'L' else (k.hi.verts[:, 0] < 0)
            secs = []
            for z in SOCK_Z:
                pt = ankle + (z - ankle[2]) / axis[2] * axis
                sec = geom.section(k.hi.verts, k.hi.faces, pt, axis, np.array([0.0, -1.0, 0.0]), n=24, reach=0.07,
                                   keep=keep).smoothed(2)
                secs.append(geom.Section(sec.centre, sec.axis, sec.u, sec.v, sec.angles, sec.radii + SOCK_OUT))
            self.sock[s] = secs
        self.dense = {}
        self.dense['head'] = _dense(head_field, (-0.09, -0.14, 0.97), (0.09, 0.09, 1.32), STEP['head'])
        reach = max(abs(self.J['hand_L'][0]), abs(self.J['hand_R'][0])) + 0.06
        self.dense['top'] = _dense(lambda p: top_field(p, self), (-reach, -0.16, 0.62), (reach, 0.11, 1.11),
                                   STEP['top'])
        self.dense['trousers'] = _dense(lambda p: trousers_field(p, self), (-0.20, -0.12, 0.08), (0.20, 0.11, 0.73),
                                        STEP['trousers'])
        for s in 'LR':
            c = 0.5 * (self.J[f'hand_{s}'] + self.J[f'finger-3-4_{s}'])
            self.dense[f'hand_{s}'] = _dense(lambda p, s=s: hand_field(p, self, s), c - 0.085, c + 0.085,
                                             STEP['hand'], smooth=3)

    def collar_weights(self, verts, w):
        """The collar holds the steel ring: above the shoulders the top follows the upper spine, not the neck."""
        c0, a = _collar_axis()
        rel = verts - c0
        t = rel @ a
        r = np.linalg.norm(rel - np.outer(t, a), axis=1)
        m = geom.smoothstep(-0.012, 0.012, t) * (r < 0.055) * 0.9
        rigid = np.zeros_like(w)
        rigid[:, B.bone_names().index('spine_03')] = 1.0
        return w * (1.0 - m[:, None]) + rigid * m[:, None]

    def collar(self):
        """The collar's axis base, axis and outer radius (for the neck ring)."""
        c0, a = _collar_axis()
        return c0, a, COLLAR['r_mid'] + COLLAR['half_wall']

    def cuff(self, s):
        """The cuff band's centre and axis (toward the hand): it covers the sleeve's end and the wrist."""
        E, Hh = self.J[f'elbow_{s}'], self.J[f'hand_{s}']
        d = geom.unit(Hh - E)
        return Hh - 0.002 * d, d


# -- high detail (the bakes) ------------------------------------------------------------------------------------------

def ridge(x, width):
    return np.exp(-(x / width) ** 2)


def _around(p, centre, axis, ref):
    u, v = geom.frame(axis, ref)
    rel = p - centre
    along = rel @ axis
    flat = rel - np.outer(along, axis)
    return np.arctan2(flat @ v, flat @ u), np.linalg.norm(flat, axis=1), along


def _segment_distance(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / np.dot(ab, ab), 0.0, 1.0)
    return np.linalg.norm(p - (a + np.outer(t, ab)), axis=1)


def high(fig, name, subdivide):
    """A piece's bake source: its dense mesh, subdivided where cloth needs it, with folds, seams, ribbing and the
    knee patches. Returns verts, faces, m1 (top, trousers, skin) and m2 (knee patch, wear, 0) per vertex."""
    if name.startswith('hand'):
        V, F = fig.dense[name]
        V = np.asarray(V, dtype=np.float64)
        # the four fingers outlined on the back of the mitten: three soft grooves running to the tips
        wrist, k1, tips, a, w, n, half_w = hand_frame(fig, name[-1])
        a2 = geom.unit(tips - k1)
        length = float(np.linalg.norm(tips - k1)) + 0.008
        rel = V - k1
        along, across, up = rel @ a2, rel @ w, rel @ n
        back = geom.smoothstep(0.0, 0.004, up)
        run = geom.smoothstep(0.12 * length, 0.3 * length, along) * geom.smoothstep(length + 0.004, length - 0.006, along)
        scale = 1.0 - 0.14 * np.clip(along / length, 0.0, 1.0)
        g = sum(ridge(across - c * half_w * scale, 0.0011) for c in (-0.5, 0.0, 0.5))
        V = V - geom.vertex_normals(V, F) * (0.0007 * g * back * run)[:, None]
        return V, F, np.tile([0.0, 0.0, 1.0], (len(V), 1)), np.zeros((len(V), 3))
    V, F = fig.dense[name]
    if name == 'head':
        return V, F, np.tile([0.0, 0.0, 1.0], (len(V), 1)), np.zeros((len(V), 3))
    V, F = subdivide(V, F)
    N = geom.vertex_normals(V, F)
    J = fig.J
    h = np.zeros(len(V))
    knee_patch = np.zeros(len(V))
    wear = np.zeros(len(V))
    if name == 'top':
        for s in 'LR':
            side = (V[:, 0] > 0) if s == 'L' else (V[:, 0] < 0)
            S, E = J[f'shoulder_{s}'], J[f'elbow_{s}']
            # the shoulder seam: from the collar's side over the shoulder's top
            a0 = np.array([0.036 if s == 'L' else -0.036, -0.012, 1.035])
            a1 = S + np.array([0.012 if s == 'L' else -0.012, -0.004, 0.038])
            h -= side * ridge(_segment_distance(V, a0, a1), 0.0011) * 0.00045 * (N[:, 2] > 0.2)
            # the side seam, armpit to hem
            ang6, rad6, _t6 = _around(V, np.array([0.0, -0.02, 0.0]), np.array([0.0, 0.0, 1.0]),
                                      np.array([1.0 if s == 'L' else -1.0, 0.0, 0.0]))
            torso = side & (V[:, 2] < 0.93) & (V[:, 2] > 0.65) & (np.abs(V[:, 0]) < 0.125)
            h -= torso * ridge(np.abs(ang6) * rad6, 0.001) * 0.0004
            wear = np.maximum(wear, side * np.exp(-np.sum((V - (E + np.array([0, 0.025, 0.0]))) ** 2, 1) / 0.03 ** 2))
        m1 = np.tile([1.0, 0.0, 0.0], (len(V), 1))
    else:
        for s in 'LR':
            side = (V[:, 0] > 0) if s == 'L' else (V[:, 0] < 0)
            K, A_ = J[f'knee_{s}'], J[f'ankle_{s}']
            sh = geom.unit(A_ - K)
            # the worn knee patch: a raised panel with a stitched edge
            front = geom.unit(np.array([0.0, -1.0, 0.0]) - sh * np.dot(np.array([0.0, -1.0, 0.0]), sh))
            across = np.cross(sh, front)
            rel = V - (K + sh * 0.010)
            pu, pv = rel @ across, rel @ sh
            facing = (rel @ front) > 0
            e = (np.abs(pu) / 0.041) ** 4 + (np.abs(pv) / 0.054) ** 4
            patch = (side & facing) * 1.0
            inside = geom.smoothstep(1.08, 0.92, e) * patch
            stitch = np.exp(-((e - 0.80) / 0.05) ** 2) * patch
            h += 0.0005 * inside - 0.00035 * stitch
            knee_patch = np.maximum(knee_patch, inside)
            # seams down the outside and inside of each leg
            hip = np.array([0.071 if s == 'L' else -0.071, 0.002, 0.650])
            for p0, p1 in ((hip, K), (K, A_)):
                ax = geom.unit(p1 - p0)
                ang5, rad5, t5 = _around(V, p0, ax, np.array([1.0 if s == 'L' else -1.0, 0.0, 0.0]))
                seg = side & (t5 > -0.01) & (t5 < np.linalg.norm(p1 - p0) + 0.01) & (rad5 < 0.08)
                for target in (0.0, math.pi):
                    dist = np.abs((ang5 - target + math.pi) % (2 * math.pi) - math.pi) * rad5
                    h -= seg * ridge(dist, 0.0009) * 0.00045
            seat = np.array([0.045 if s == 'L' else -0.045, 0.07, 0.60])
            wear = np.maximum(wear, side * np.exp(-np.sum((V - seat) ** 2, 1) / 0.05 ** 2) * 0.7)
        m1 = np.tile([0.0, 1.0, 0.0], (len(V), 1))
    V = V + N * h[:, None]
    m2 = np.stack([knee_patch, np.clip(wear, 0, 1), np.zeros(len(V))], axis=1)
    return V, F, m1, m2


__all__ = ['Figure', 'high', 'STEP', 'LO_FACES', 'straighten_forearms']
