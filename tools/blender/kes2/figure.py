"""Kes v2's stylised figure (the owner's notes, 2026-12-12: no detail on the face, a build that shows no muscle,
a boy's face that is not round).

The body he shows is four soft shapes, built as signed distance fields around the CC0 skeleton (body.Body's
joints), so nothing of MakeHuman's anatomy shows through:

- `head`: an egg, taller than wide and tipped back, its narrow end a small chin; no eyes, nose, mouth or ears; on a
  slim neck that drops into the collar;
- `top`: the liner top: a soft, slightly boxy torso, rounded shoulders, sleeves with room in them (its collar,
  cuffs and hem are crisp swept bands: gear.build);
- `trousers`: straight slim legs with room in them, blousing a little over the boot tops;
- `hand_L`, `hand_R`: MakeHuman's CC0 hands, the forearms first eased straight from its A-pose.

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
CUT_BACK = 0.022  # the hands' meshes reach this far up the forearm, under the cuffs
HAND_PUFF = 0.0008  # the softened hands stand this far out (fuller, simpler fingers)
STEP = {'head': 0.002, 'top': 0.003, 'trousers': 0.003}
LO_FACES = {'head': 420, 'top': 640, 'trousers': 540}  # QuadriFlow's targets (quads)
VOXEL = {'head': 0.0015, 'top': 0.0025, 'trousers': 0.0025}  # the manifold clean-up's grid before QuadriFlow

# the top's torso: (z, centre y, half width, half depth), a superellipse at each height
TOP_KEYS = [(0.660, -0.008, 0.108, 0.084), (0.700, -0.012, 0.104, 0.080), (0.790, -0.020, 0.100, 0.074),
            (0.880, -0.024, 0.106, 0.077), (0.950, -0.022, 0.110, 0.076), (1.000, -0.016, 0.100, 0.067),
            (1.040, -0.012, 0.062, 0.052)]
ANKLE_CUT = C.BOOT_TOP_M - 0.004  # the trousers end here, inside their gathered ankle cuffs (over the boots)
HEM_Z = 0.665  # the hem band's middle (gear.build): the top's own edge ends inside it
HIP_KEYS = [(0.585, 0.004, 0.090, 0.068), (0.625, 0.003, 0.098, 0.072), (0.670, -0.004, 0.095, 0.068),
            (0.712, -0.008, 0.090, 0.064)]
COLLAR = {'base': np.array([0.0, -0.012, 1.000]), 'axis': np.array([0.0, -0.30, 1.0]), 'r_mid': 0.0375,
          'half_wall': 0.0045, 'front': 0.062, 'back': 0.070}
HEAD = {'centre': np.array([0.0, -0.030, 1.186]), 'tilt_deg': 10.0, 'rx': 0.0770, 'ry_front': 0.084,
        'ry_back': 0.088, 'rz': 0.117}
NECK = (np.array([0.0, -0.010, 1.005]), np.array([0.0, -0.036, 1.125]), 0.0265)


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


def _tilt(deg):
    """Rotation about x taking local +z to the egg's long axis (crown tipped back, chin forward)."""
    t = math.radians(deg)
    return np.array([[1.0, 0.0, 0.0], [0.0, math.cos(t), math.sin(t)], [0.0, -math.sin(t), math.cos(t)]])


def egg(p):
    h = HEAD
    R = _tilt(h['tilt_deg'])
    q = (p - h['centre']) @ R  # local coordinates (R's columns are the local axes)
    rz = h['rz']
    s = np.clip(-q[:, 2] / rz, 0.0, 1.0)  # 0 at the middle, 1 at the chin
    u = np.clip(q[:, 2] / rz, 0.0, 1.0)  # 0 at the middle, 1 at the crown
    sx = h['rx'] * (1.0 - 0.27 * s ** 2.2) * (1.0 - 0.06 * u ** 2)
    front = q[:, 1] < 0
    sy = np.where(front, h['ry_front'] * (1.0 - 0.16 * s ** 2), h['ry_back'] * (1.0 - 0.32 * s ** 1.5))
    y = q[:, 1] + 0.010 * s ** 2  # the lower face sits a little forward
    e = np.sqrt((q[:, 0] / sx) ** 2 + (y / sy) ** 2 + (q[:, 2] / rz) ** 2)
    return (e - 1.0) * np.minimum(np.minimum(sx, sy), rz)


# Soft shapes on the face (the owner, 2026-12-12: "add soft shapes", still no eyes or mouth): world centres, sizes
# (x, y, z spreads) and heights (+ out, - in), in metres.
FACE = [
    ((0.0, -0.112, 1.201), (0.034, 0.012, 0.008), 0.0026),  # the brow
    ((0.030, -0.110, 1.183), (0.014, 0.012, 0.010), -0.0030),  # the eyes' soft hollows
    ((-0.030, -0.110, 1.183), (0.014, 0.012, 0.010), -0.0030),
    ((0.036, -0.098, 1.150), (0.018, 0.015, 0.016), 0.0024),  # the cheeks
    ((-0.036, -0.098, 1.150), (0.018, 0.015, 0.016), 0.0024),
]
EAR = {'centre': (0.0815, -0.020, 1.176), 'half': (0.0062, 0.016, 0.026), 'tilt_deg': 15.0, 'splay_deg': 18.0}


def _ellipsoid(q, half):
    h = np.asarray(half)
    return (np.linalg.norm(q / h, axis=1) - 1.0) * h.min()


def ears(p):
    """Small simple ears: a flattened oval on each side, tipped back, with a shallow bowl in its outer face."""
    out = np.full(len(p), np.inf)
    t = math.radians(EAR['tilt_deg'])
    tilt = np.array([[1.0, 0.0, 0.0], [0.0, math.cos(t), -math.sin(t)], [0.0, math.sin(t), math.cos(t)]])
    for sx in (1.0, -1.0):
        c = np.array(EAR['centre']) * np.array([sx, 1.0, 1.0])
        a = math.radians(EAR['splay_deg']) * sx  # the ear's front edge stands out from the head
        splay = np.array([[math.cos(a), -math.sin(a), 0.0], [math.sin(a), math.cos(a), 0.0], [0.0, 0.0, 1.0]])
        q = (p - c) @ splay @ tilt
        ear = _ellipsoid(q, EAR['half'])
        bowl = _ellipsoid(q - np.array([sx * 0.0042, 0.001, -0.002]), (0.0035, 0.009, 0.015))
        out = np.minimum(out, smax(ear, -bowl, 0.0015))
    return out


def head_field(p):
    a, b, r = NECK
    d = egg(p)
    for c, spread, height in FACE:
        g = np.exp(-np.sum(((p - np.array(c)) / np.array(spread)) ** 2, axis=1))
        d = d - height * g
    return smin(smin(d, capsule(p, a, b, r, r), 0.014), ears(p), 0.004)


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
    out = loft(p, HIP_KEYS, 2.5, 0.02, 0.005)
    legs = None
    for s, sx in (('L', 1.0), ('R', -1.0)):
        K = f.J[f'knee_{s}']
        top = np.array([sx * 0.071, 0.002, 0.650])
        bottom = np.array([sx * 0.142, -0.013, 0.060])
        leg = smin(capsule(p, top, K, 0.058, 0.047), capsule(p, K, bottom, 0.047, 0.044), 0.012)
        # gathered into the ankle cuff: the last few centimetres narrow to the cuff's middle
        z = p[:, 2]
        gather = (0.044 - f.cuff_r[s]) * geom.smoothstep(ANKLE_CUT + 0.035, ANKLE_CUT + 0.004, z)
        leg = leg + gather * (np.abs(p[:, 0] - sx * 0.14) < 0.09)
        legs = leg if legs is None else np.minimum(legs, leg)
    return smax(smin(out, legs, 0.035), ANKLE_CUT - p[:, 2], 0.003)  # ends inside the ankle cuffs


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


def _dense(field, lo, hi, step, smooth=6):
    verts, faces = geom.surface_nets(field, lo, hi, step)
    sm = geom.Smoother(len(verts), faces)
    return sm.run(verts, np.ones(len(verts)), smooth), faces


class Figure:
    """The stylised pieces over body `k` (MakeHuman's, used for joints, weights and hands)."""

    def __init__(self, k):
        self.k = k
        straighten_forearms(k)
        self.J = k.J
        # the boots' shafts fit the leg; the trousers' ankle cuffs (gear) sit on them, the legs gather into those
        self.leg_r, self.cuff_r = {}, {}
        for s in 'LR':
            ankle, knee = self.J[f'ankle_{s}'], self.J[f'knee_{s}']
            pt = ankle + (C.BOOT_TOP_M - ankle[2]) / (knee[2] - ankle[2]) * (knee - ankle)
            keep = (k.hi.verts[:, 0] > 0) if s == 'L' else (k.hi.verts[:, 0] < 0)
            sec = geom.section(k.hi.verts, k.hi.faces, pt, knee - ankle, np.array([0.0, -1.0, 0.0]), n=32, reach=0.08,
                               keep=keep)
            self.leg_r[s] = float(sec.radii.max())
            self.cuff_r[s] = self.leg_r[s] + 0.0045 + 0.0009 + 0.0017  # shaft, clearance, half the cuff
        self.dense = {}
        self.dense['head'] = _dense(head_field, (-0.09, -0.14, 0.97), (0.09, 0.09, 1.32), STEP['head'])
        reach = max(abs(self.J['hand_L'][0]), abs(self.J['hand_R'][0])) + 0.06
        self.dense['top'] = _dense(lambda p: top_field(p, self), (-reach, -0.16, 0.62), (reach, 0.11, 1.11),
                                   STEP['top'])
        self.dense['trousers'] = _dense(lambda p: trousers_field(p, self), (-0.23, -0.12, 0.085), (0.23, 0.11, 0.73),
                                        STEP['trousers'])
        self.hands = {s: self._hand(s) for s in 'LR'}

    def _hand(self, s):
        """(lo verts, lo faces, hi verts, hi faces): MakeHuman's hand from under the cuff to the fingertips."""
        E, Hh = self.J[f'elbow_{s}'], self.J[f'hand_{s}']
        d = geom.unit(Hh - E)
        p0 = Hh - CUT_BACK * d
        out = []
        for mesh in (self.k.lo, self.k.hi):
            V = mesh.verts
            side = V[:, 0] > 0 if s == 'L' else V[:, 0] < 0
            keep = side & (((V - p0) @ d) > 0) & (np.linalg.norm(V - Hh, axis=1) < 0.16)
            faces = [f for f in mesh.faces if all(keep[v] for v in f)]
            v, f, _ = B.compact(V, faces)
            sm = geom.Smoother(len(v), f)
            v = sm.run(v, np.ones(len(v)), 4 if mesh is self.k.lo else 12)
            v = v + geom.vertex_normals(v, f) * HAND_PUFF
            out += [v, f]
        return tuple(out)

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
        _lv, _lf, V, F = fig.hands[name[-1]]
        V = np.asarray(V, dtype=np.float64)
        m1 = np.tile([0.0, 0.0, 1.0], (len(V), 1))
        return V, F, m1, np.zeros((len(V), 3))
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
