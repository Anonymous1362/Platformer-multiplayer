"""Kes v2's body (docs/RENDER_3D_PLAN.md §4): MakeHuman's CC0 base morphed to the design, dressed by moving its
surface, and the CC0 low topology fitted over the result.

Two meshes come out, in Blender axes (x his left, -y his front, z up, metres):

- `hi`: the base mesh's body (13k quads), dressed: the clothes smoothed (no anatomy shows through) and standing
  off the skin, the lips closed (no mouth line). Subdivided and sculpted later, it is the bake source.
- `lo`: the 1591-vertex topology fitted to `hi`, its mouth closed: the game mesh's body.

Both carry soft region masks (skin, top, trousers, boots, collar) and the 35 game bones' weights.
"""

import json
import math
import os

import numpy as np

from . import config as C, geom, head as HD, mh, shoes
from . import looks
from .looks import pick

ARM = ('shoulder', 'upper_arm', 'forearm', 'forearm_twist', 'hand', 'thumb_01', 'thumb_02', 'fingers_01', 'fingers_02')
HAND = ('hand', 'thumb_01', 'thumb_02', 'fingers_01', 'fingers_02')
LEG = ('thigh', 'thigh_twist', 'shin', 'foot', 'toe')

SOLE_TOP = pick(soft=0.016, slim=0.006)  # the sole's height; the shoe's flat bottom sits on it
CUFF_PAST_WRIST = pick(soft=0.006, slim=-0.046)  # the sleeve ends past the wrist (slim: rolled up above it)
COLLAR_BACK = pick(soft=0.62, slim=0.22)  # the collar's top at the back, from the neck joint toward the head
COLLAR_UNDER_CHIN = pick(soft=0.016, slim=0.024)  # ...and at the front, this far below the chin
BEND_DEG = pick(soft=12.0, slim=18.0)  # the elbows' rest bend once the forearms are straightened (forward)
# the slim look's posture (the owner, 2026-12-13): a slight, relaxed forward slouch of the upper body (degrees, about
# the middle of the back), shoulders sloping softly down (about the collarbones' inner ends) and the arms lowered
# into a softer A-pose, about 34 degrees from the body
SLOUCH_DEG = pick(soft=0.0, slim=0.0)  # (slim: all of his slouch is DRESSED_SLOUCH's, bent once he is dressed)
# slim: the top of the spine rounded over the upper back once he is dressed (the owner, 2026-12-13: a slouch in the
# spine, not a stiff spine with only the head bent): everything above the shoulder blades turns forward together
# (body, collar, head, hair, arms and what is on them), so no seam can open; then the head lifts a little back up, so
# he looks ahead, not at the floor. (degrees forward, degrees the head lifts back)
DRESSED_SLOUCH = pick(soft=None, slim=(14.0, 8.0))
SHOULDER_DROP_DEG = pick(soft=0.0, slim=7.0)
SHOULDER_ROUND_DEG = pick(soft=0.0, slim=7.0)  # slim: the shoulders rounded a little forward, relaxed
ARM_DROP_DEG = pick(soft=0.0, slim=-19.4)  # slim: dressed with his arms up, 56 degrees out (an A-pose)...
DRESSED_ARMS_DOWN = pick(soft=None, slim=34.0)  # ...then lowered once dressed, to about 22 degrees off his sides
# KES_POSE=apose: the slim look in a modeller's A-pose instead (arms 56 degrees out from his sides, no slouch), to
# compare him with references side by side, and the pose checkpoint B can bind him in
POSE = os.environ.get('KES_POSE', 'stand')
if POSE == 'apose' and looks.ACTIVE == 'slim':
    SLOUCH_DEG, DRESSED_SLOUCH, DRESSED_ARMS_DOWN = 0.0, None, None
UPPER = ('spine_03', 'neck', 'head')
FEET_FLAT = pick(soft=False, slim=True)  # slim: the feet kept flat when the legs are brought in
# the slim look's legs: MakeHuman stands with its knees bent about 14 degrees (the trousers dented there); the thigh
# is brought to LEAN degrees forward and the shin to SHIN_LEAN back, the foot kept flat (None: as MakeHuman has them)
LEG_STRAIGHT = pick(soft=None, slim=(1.0, 0.0))  # slim: straight legs, the shins upright (no bent ankles)
STANCE_X = pick(soft=0.098, slim=0.072)  # the ankles' distance from the middle once the legs are brought in
FEET_ON_GROUND = pick(soft=False, slim=True)  # slim: the whole body lifted so his soles rest on the shoes'
FOREARM = ('forearm', 'forearm_twist', 'hand', 'thumb_01', 'thumb_02', 'fingers_01', 'fingers_02')
# A relaxed hand: each finger's three joints curl a little (degrees, index to little finger, more toward the little
# finger) and the fingers close most of their spread toward the middle one; the thumb rests against the index.
CURL = {'index': (9, 13, 9), 'middle': (12, 16, 10), 'ring': (15, 19, 12), 'pinky': (18, 22, 14)}
CLOSE = 0.65
THUMB_IN, THUMB_CURL = 10.0, (4, 8, 8)
CHEST_SMOOTH = pick(soft=0, slim=60)  # plain smoothing passes round each nipple
SKIN_NECK_ONLY = pick(soft=False, slim=True)
ARMPIT_RELAX = pick(soft=0, slim=40)  # Taubin passes round each armpit (slim: arms down)
CROTCH = pick(soft=(0.06, 80), slim=(0.035, 30))  # the crotch's smoothing: radius, passes (slim: no web between thighs)
DRESS_SMOOTH = pick(soft=30, slim=80)  # Taubin passes under the cloth (slim: thin cloth, so more: no anatomy)
CLOTH = pick(soft={'top': 0.009, 'trousers': 0.008, 'collar': 0.0, 'sock': 0.0012},  # cloth off the skin
             slim={'top': 0.0045, 'trousers': 0.004, 'collar': 0.0, 'sock': 0.0010})


def bone_names():
    return [b[0] for b in C.BONES]


def side_bones(prefixes, side):
    names = bone_names()
    return [names.index(f'{p}_{side}') for p in prefixes]


def _bone_map(src_names):
    names = bone_names()
    m = np.zeros((len(src_names), len(names)))
    for j, (_name, _parent, sources) in enumerate(C.BONES):
        for s in sources:
            m[src_names.index(s), j] = 1.0
    if not np.allclose(m.sum(axis=1), 1.0):
        missing = [s for s, row in zip(src_names, m) if row.sum() != 1.0]
        raise RuntimeError(f'source bones not mapped exactly once: {missing}')
    return m


def _rotation(axis, ang):
    """The rotation matrix by `ang` radians about unit `axis`."""
    x, y, z = axis
    c, s = math.cos(ang), math.sin(ang)
    C1 = 1 - c
    return np.array([[c + x * x * C1, x * y * C1 - z * s, x * z * C1 + y * s],
                     [y * x * C1 + z * s, c + y * y * C1, y * z * C1 - x * s],
                     [z * x * C1 - y * s, z * y * C1 + x * s, c + z * z * C1]])


def _rotation_between(a, b):
    """The rotation turning unit vector a onto unit vector b."""
    axis = np.cross(a, b)
    if np.linalg.norm(axis) < 1e-9:
        return np.eye(3)
    return _rotation(geom.unit(axis), math.acos(float(np.clip(np.dot(a, b), -1.0, 1.0))))


def compact(verts, faces, *per_vertex):
    """Drops vertices no face uses; returns the verts, the renumbered faces and the per-vertex arrays."""
    used = sorted({v for f in faces for v in f})
    new = {old: i for i, old in enumerate(used)}
    return verts[used], [tuple(new[v] for v in f) for f in faces], tuple(a[used] for a in per_vertex)


class Mesh:
    def __init__(self, verts, faces, weights):
        self.verts = verts
        self.faces = faces
        self.weights = weights
        self.masks = {}


class Body:
    def __init__(self):
        self.base = mh.Base(os.path.join(C.DATA, '3dobjs', 'base.obj'))
        with open(os.path.join(C.DATA, 'targets', 'macrodetails', 'macro.json')) as f:
            macro = json.load(f)
        stack = mh.macro_stack(macro, C.MACRO) + list(C.SHAPE.items())
        v = mh.morph(self.base, os.path.join(C.DATA, 'targets'), stack)
        self.body_idx = np.array(sorted(self.base.groups['body']))
        ground = v[self.body_idx, 1].min()
        self.H_mh = v[self.body_idx, 1].max() - ground
        # Metres per MakeHuman unit: his feet rest 4 mm above the boot soles' tops and the crown of his skull
        # lands on CROWN_M (the hair takes him to HEIGHT_M).
        self.lift = SOLE_TOP + 0.004
        self.scale = (C.CROWN_M - self.lift) / self.H_mh
        V = mh.to_blender(v - np.array([0.0, ground, 0.0]), self.scale) + np.array([0.0, 0.0, self.lift])

        src_names, w = mh.load_weights(os.path.join(C.DATA, 'rigs', 'standard', 'weights.game_engine.json'),
                                       len(V))
        W = w @ _bone_map(src_names)
        self.names = bone_names()
        self.J = self._joints(V)
        V = self._pose(V, W, w, src_names)
        if FEET_ON_GROUND:  # straight legs reach lower than MakeHuman's bent, splayed ones: his feet back on the soles
            drop = np.array([0.0, 0.0, self.lift - V[self.body_idx, 2].min()])
            V = V + drop
            self.J = {key: p + drop for key, p in self.J.items()}
            self.head_shift = self.head_shift + drop
            HD.place(self.J['head'])
        self.raw = V.copy()
        W = self._twist(V, W)
        W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-9)

        hi_faces = [vi for vi, _ti in self.base.group_faces('body')]
        P = os.path.join(C.TOPOLOGY)
        self.prox = mh.Proxy(P + '.proxy', P + '.obj')
        mouth = self._mouth_loops()
        self.hi = Mesh(V, hi_faces, W)
        self._landmarks(V, W, mouth)
        self.hi.masks = self.regions(V, W)
        self._dress(mouth)
        from . import tailor
        tailor.give_room(self)

        lo_v = mh.to_blender(self.prox.fit(mh.from_blender(self.hi.verts)), 1.0)
        lo_w = self.prox.carry(self.hi.weights)
        lo_w /= np.maximum(lo_w.sum(axis=1, keepdims=True), 1e-9)
        faces, uv_faces, centre = self._close_mouth(lo_v, mouth)
        lips = mouth['lips']
        lo_v = np.vstack([lo_v, centre])
        lo_w = np.vstack([lo_w, lo_w[lips].mean(axis=0, keepdims=True)])
        lo_v, faces, (lo_w,) = compact(lo_v, faces, lo_w)
        self.lo = Mesh(lo_v, faces, lo_w)
        self.lo.uv_faces = uv_faces
        self.lo.uvs = self.prox.uvs
        self.lo.masks = self.regions(self.lo.verts, self.lo.weights)
        self.eyes = self._eyes()

    # -- joints and bones --------------------------------------------------------------------------------------

    def joint(self, V, name):
        return self.base.joint(V, name)

    def _joints(self, V):
        j = lambda n: self.joint(V, n)  # noqa: E731
        J = {'ground': j('ground'), 'pelvis': j('pelvis'), 'neck': j('neck'), 'head': j('head'),
             'head-2': j('head-2')}
        for k in (1, 2, 3, 4):
            J[f'spine-{k}'] = j(f'spine-{k}')
        for s, m in (('L', 'l'), ('R', 'r')):
            for name in ('clavicle', 'shoulder', 'elbow', 'hand', 'hand-3', 'upper-leg', 'knee', 'ankle', 'foot-1',
                         'toe-2-4'):
                J[f'{name}_{s}'] = j(f'{m}-{name}')
            for f in range(1, 6):
                for k in range(1, 5):
                    J[f'finger-{f}-{k}_{s}'] = j(f'{m}-finger-{f}-{k}')
        return J

    def bones(self):
        """Every game bone's head, tail and roll (MakeHuman's rolls, from the CC0 rig) in final coordinates."""
        J = self.J
        with open(os.path.join(C.DATA, 'rigs', 'standard', 'rig.game_engine.json')) as f:
            rig = json.load(f)
        mean = lambda keys: np.mean([J[k] for k in keys], axis=0)  # noqa: E731
        out = {
            'root': (np.zeros(3), np.array([0.0, 0.0, 0.12]), 0.0),
            'pelvis': (J['pelvis'], J['spine-4'], rig['pelvis']['roll']),
            'spine_01': (J['spine-4'], J['spine-3'], rig['spine_01']['roll']),
            'spine_02': (J['spine-3'], J['spine-2'], rig['spine_02']['roll']),
            'spine_03': (J['spine-2'], J['spine-1'], rig['spine_03']['roll']),
            'neck': (J['neck'], J['head'], rig['neck_01']['roll']),
            'head': (J['head'], J['head-2'], rig['head']['roll']),
        }
        for s, m in (('L', 'l'), ('R', 'r')):
            fing = lambda k: mean([f'finger-{f}-{k}_{s}' for f in (2, 3, 4, 5)])  # noqa: E731
            mid_arm = 0.5 * (J[f'elbow_{s}'] + J[f'hand_{s}'])
            mid_leg = 0.5 * (J[f'upper-leg_{s}'] + J[f'knee_{s}'])
            out.update({
                f'shoulder_{s}': (J[f'clavicle_{s}'], J[f'shoulder_{s}'], rig[f'clavicle_{m}']['roll']),
                f'upper_arm_{s}': (J[f'shoulder_{s}'], J[f'elbow_{s}'], rig[f'upperarm_{m}']['roll']),
                f'forearm_{s}': (J[f'elbow_{s}'], J[f'hand_{s}'], rig[f'lowerarm_{m}']['roll']),
                f'forearm_twist_{s}': (mid_arm, J[f'hand_{s}'], rig[f'lowerarm_{m}']['roll']),
                f'hand_{s}': (J[f'hand_{s}'], J[f'hand-3_{s}'], rig[f'hand_{m}']['roll']),
                f'thumb_01_{s}': (J[f'finger-1-1_{s}'], J[f'finger-1-2_{s}'], rig[f'thumb_01_{m}']['roll']),
                f'thumb_02_{s}': (J[f'finger-1-2_{s}'], J[f'finger-1-4_{s}'], rig[f'thumb_02_{m}']['roll']),
                f'fingers_01_{s}': (fing(1), fing(2), rig[f'middle_01_{m}']['roll']),
                f'fingers_02_{s}': (fing(2), fing(4), rig[f'middle_02_{m}']['roll']),
                f'thigh_{s}': (J[f'upper-leg_{s}'], J[f'knee_{s}'], rig[f'thigh_{m}']['roll']),
                f'thigh_twist_{s}': (mid_leg, J[f'knee_{s}'], rig[f'thigh_{m}']['roll']),
                f'shin_{s}': (J[f'knee_{s}'], J[f'ankle_{s}'], rig[f'calf_{m}']['roll']),
                f'foot_{s}': (J[f'ankle_{s}'], J[f'foot-1_{s}'], rig[f'foot_{m}']['roll']),
                f'toe_{s}': (J[f'foot-1_{s}'], J[f'toe-2-4_{s}'], rig[f'ball_{m}']['roll']),
            })
        return out

    # -- the pose ----------------------------------------------------------------------------------------------

    def _turn(self, V, weight, pivot, R, joints):
        """Turns V about `pivot` by R as far as `weight` says, and the named joints rigidly."""
        turned = (V - pivot) @ R.T + pivot
        for key in joints:
            self.J[key] = R @ (self.J[key] - pivot) + pivot
        return V + weight[:, None] * (turned - V)

    def _pose(self, V, W, w_src, src_names):
        """MakeHuman's A-pose made his: the forearms eased nearly straight (it bends them sharply forward), the legs
        brought in (its stance is wide) and the hands relaxed (fingers together, a little curled)."""
        names = self.names
        for s in 'LR':
            S, E, Hh = self.J[f'shoulder_{s}'], self.J[f'elbow_{s}'], self.J[f'hand_{s}']
            up = geom.unit(E - S)
            ahead = np.array([0.0, -1.0, 0.0])
            fwd = geom.unit(ahead - up * np.dot(ahead, up))
            b = math.radians(BEND_DEG)
            target = geom.unit(math.cos(b) * up + math.sin(b) * fwd)
            R = _rotation_between(geom.unit(Hh - E), target)
            w = W[:, [names.index(f'{n}_{s}') for n in FOREARM]].sum(axis=1)
            moving = [key for key in self.J if key.endswith(f'_{s}') and key.startswith(('hand', 'finger'))]
            V = self._turn(V, w, E, R, moving)
        for s, sx in (('L', 1.0), ('R', -1.0)):
            Hp, A_ = self.J[f'upper-leg_{s}'], self.J[f'ankle_{s}']
            R = _rotation_between(geom.unit(A_ - Hp), geom.unit(np.array([sx * STANCE_X, A_[1], A_[2]]) - Hp))
            w = W[:, [names.index(f'{n}_{s}') for n in ('thigh', 'shin', 'foot', 'toe')]].sum(axis=1)
            V = self._turn(V, w, Hp, R, [f'{n}_{s}' for n in ('knee', 'ankle', 'foot-1', 'toe-2-4')])
            if FEET_FLAT:  # the turn tilted the foot with the leg: turn it back, its sole flat on the ground
                foot = W[:, [names.index(f'{n}_{s}') for n in ('foot', 'toe')]].sum(axis=1)
                V = self._turn(V, foot, self.J[f'ankle_{s}'], R.T, [f'{n}_{s}' for n in ('foot-1', 'toe-2-4')])
        if LEG_STRAIGHT:
            V = self._straighten_knees(V, W, *LEG_STRAIGHT)
        self._eye_src = V.copy()  # the head before the slouch: the plain head moves with it, without turning
        head0 = self.J['head'].copy()
        if SLOUCH_DEG:
            idx = [names.index(n) for n in UPPER]
            arms = [names.index(f'{n}_{s}') for s in 'LR' for n in ARM]
            w = W[:, idx + arms].sum(axis=1) + 0.5 * W[:, names.index('spine_02')]
            R = _rotation(np.array([1.0, 0.0, 0.0]), math.radians(SLOUCH_DEG))
            moving = ['spine-1', 'neck', 'head', 'head-2'] + [key for key in self.J if key.endswith(('_L', '_R')) and
                                                            key.startswith(('clavicle', 'shoulder', 'elbow', 'hand',
                                                                            'finger'))]
            V = self._turn(V, w, self.J['spine-2'], R, moving)
        for s, sx in (('L', 1.0), ('R', -1.0)):
            arm_keys = [key for key in self.J if key.endswith(f'_{s}') and
                        key.startswith(('shoulder', 'elbow', 'hand', 'finger'))]
            if SHOULDER_ROUND_DEG:
                w = W[:, side_bones(ARM, s)].sum(axis=1)
                R = _rotation(np.array([0.0, 0.0, 1.0]), -sx * math.radians(SHOULDER_ROUND_DEG))
                V = self._turn(V, w, self.J[f'clavicle_{s}'], R, arm_keys)
            if SHOULDER_DROP_DEG:
                w = W[:, side_bones(ARM, s)].sum(axis=1)
                R = _rotation(np.array([0.0, 1.0, 0.0]), sx * math.radians(SHOULDER_DROP_DEG))
                V = self._turn(V, w, self.J[f'clavicle_{s}'], R, arm_keys)
            if ARM_DROP_DEG:
                w = W[:, side_bones(ARM[1:], s)].sum(axis=1)
                R = _rotation(np.array([0.0, 1.0, 0.0]), sx * math.radians(ARM_DROP_DEG))
                V = self._turn(V, w, self.J[f'shoulder_{s}'], R, [key for key in arm_keys
                                                                   if not key.startswith('shoulder')])
        self.head_shift = self.J['head'] - head0
        HD.place(self.J['head'])  # the plain head goes where his head now is
        return self._relax_hands(V, w_src, src_names)

    def _straighten_knees(self, V, W, thigh_lean, shin_lean):
        """Each leg nearly straight in profile: the thigh, then the shin turned about the lateral axis, the foot
        turned back so its sole stays flat."""
        names = self.names
        x = np.array([1.0, 0.0, 0.0])

        def lean(d):  # degrees forward from straight down, in profile
            return math.degrees(math.atan2(-d[1], -d[2]))

        for s in 'LR':
            Hp, K = self.J[f'upper-leg_{s}'], self.J[f'knee_{s}']
            leg = W[:, [names.index(f'{n}_{s}') for n in LEG]].sum(axis=1)
            shin = W[:, [names.index(f'{n}_{s}') for n in ('shin', 'foot', 'toe')]].sum(axis=1)
            foot = W[:, [names.index(f'{n}_{s}') for n in ('foot', 'toe')]].sum(axis=1)
            a1 = math.radians(lean(K - Hp) - thigh_lean)
            V = self._turn(V, leg, Hp, _rotation(x, a1), [f'{n}_{s}' for n in ('knee', 'ankle', 'foot-1', 'toe-2-4')])
            K, A_ = self.J[f'knee_{s}'], self.J[f'ankle_{s}']
            a2 = math.radians(lean(A_ - K) - shin_lean)
            V = self._turn(V, shin, K, _rotation(x, a2), [f'{n}_{s}' for n in ('ankle', 'foot-1', 'toe-2-4')])
            V = self._turn(V, foot, self.J[f'ankle_{s}'], _rotation(x, -(a1 + a2)), [f'{n}_{s}' for n in ('foot-1',
                                                                                                         'toe-2-4')])
        return V

    def _relax_hands(self, V, w_src, src_names):
        """Each finger's bones turned down its chain (linear blend skinning with MakeHuman's own finger weights)."""
        J = self.J
        out = V.copy()
        fingers = {'thumb': 1, 'index': 2, 'middle': 3, 'ring': 4, 'pinky': 5}
        for s, m in (('L', 'l'), ('R', 'r')):
            hand = J[f'hand_{s}']
            a = J[f'finger-2-1_{s}'] - hand
            b = J[f'finger-5-1_{s}'] - hand
            palm = geom.unit(np.cross(a, b)) * (-1.0 if s == 'L' else 1.0)  # toward the palm
            mid = geom.unit(J[f'finger-3-2_{s}'] - J[f'finger-3-1_{s}'])
            for name, f in fingers.items():
                joints = [J[f'finger-{f}-{q}_{s}'].copy() for q in range(1, 5)]
                d0 = geom.unit(joints[1] - joints[0])
                n = geom.unit(palm - d0 * np.dot(palm, d0))
                if name == 'thumb':
                    first = _rotation(n, 0.0)
                    spread = _rotation(geom.unit(np.cross(d0, n)), math.radians(THUMB_IN))
                    curls = THUMB_CURL
                else:
                    ang = math.atan2(np.dot(np.cross(d0, mid), n), np.dot(d0, mid))
                    spread = _rotation(n, CLOSE * ang)
                    curls = CURL[name]
                    first = np.eye(3)
                A, t = np.eye(3), np.zeros(3)  # the chain's transform so far
                for q in range(3):
                    p = joints[q]
                    d = geom.unit(joints[q + 1] - joints[q])
                    R = _rotation(geom.unit(np.cross(d, n)), math.radians(curls[q]))
                    if q == 0:
                        R = R @ spread @ first
                    # compose: v -> A (R (v - p) + p) + t
                    A, t = A @ R, A @ (p - R @ p) + t
                    bone = f'{name}_0{q + 1}_{m}'
                    wb = w_src[:, src_names.index(bone)]
                    sel = wb > 0
                    out[sel] += wb[sel, None] * ((V[sel] @ A.T + t) - V[sel])
                    J[f'finger-{f}-{q + 2}_{s}'] = A @ joints[q + 1] + t
        return out

    def _twist(self, V, W):
        """The distal part of each forearm and thigh moves to its twist bone (driven live in the game)."""
        idx = {n: i for i, n in enumerate(self.names)}
        for s in 'LR':
            for limb, twist, a, b, lo, hi in (('forearm', 'forearm_twist', 'elbow', 'hand', 0.3, 0.85),
                                              ('thigh', 'thigh_twist', 'upper-leg', 'knee', 0.35, 0.9)):
                p0, p1 = self.J[f'{a}_{s}'], self.J[f'{b}_{s}']
                t = ((V - p0) @ (p1 - p0)) / np.dot(p1 - p0, p1 - p0)
                k = geom.smoothstep(lo, hi, t)
                src, dst = idx[f'{limb}_{s}'], idx[f'{twist}_{s}']
                moved = W[:, src] * k
                W[:, dst] += moved
                W[:, src] -= moved
        return W

    # -- landmarks and regions ---------------------------------------------------------------------------------

    def _mouth_loops(self):
        """The low topology's lip opening and the far end of its mouth cavity (two boundary loops)."""
        from collections import Counter
        count = Counter()
        for f, _ in self.prox.faces:
            for k in range(len(f)):
                a, b = f[k], f[(k + 1) % len(f)]
                count[(min(a, b), max(a, b))] += 1
        adj = {}
        for (a, b), c in count.items():
            if c == 1:
                adj.setdefault(a, []).append(b)
                adj.setdefault(b, []).append(a)
        loops, seen = [], set()
        for s in adj:
            if s in seen:
                continue
            loop, cur, prev = [s], s, None
            seen.add(s)
            while True:
                nxt = [n for n in adj[cur] if n != prev and n not in seen]
                if not nxt:
                    break
                prev, cur = cur, nxt[0]
                seen.add(cur)
                loop.append(cur)
            loops.append(loop)
        raw = mh.to_blender(self.prox.fit(mh.from_blender(self.raw)), 1.0)
        centred = sorted(loops, key=lambda lp: abs(raw[lp, 0].mean()))
        lips = max(centred[:2], key=lambda lp: -raw[lp, 1].mean())  # the more forward of the two central loops
        inner = [lp for lp in centred[:2] if lp is not lips][0]
        return {'lips': lips, 'inner': inner, 'centre': raw[lips].mean(axis=0),
                'width': float(raw[lips, 0].max() - raw[lips, 0].min())}

    def _landmarks(self, V, W, mouth):
        J = self.J
        idx = {n: i for i, n in enumerate(self.names)}
        head_w = W[:, idx['head']]
        body = np.zeros(len(V), bool)
        body[self.body_idx] = True
        front = body & (head_w > 0.5) & (np.abs(V[:, 0]) < 0.012) & (V[:, 1] < J['head'][1] - 0.02)
        self.chin_z = HD.chin_z()  # the plain head's chin (its own, placed): the collar sits under it
        assert front.any()
        neck_axis = geom.unit(J['head'] - J['neck'])

        def surface(z, toward_front):
            """The neck's surface in the middle plane at height z, front or back."""
            near = body & (np.abs(V[:, 0]) < 0.01) & (np.abs(V[:, 2] - z) < 0.006) & \
                (np.abs(V[:, 1] - J['neck'][1]) < 0.09)
            ys = V[near, 1]
            return np.array([0.0, ys.min() if toward_front else ys.max(), z])

        zb = J['neck'][2] + COLLAR_BACK * (J['head'][2] - J['neck'][2])
        back = surface(zb, False)
        frontp = surface(self.chin_z - COLLAR_UNDER_CHIN, True)
        n = geom.unit(np.cross(frontp - back, np.array([1.0, 0.0, 0.0])))
        if n[2] < 0:
            n = -n
        self.collar = (0.5 * (back + frontp), n)
        notch_z = 0.5 * (J['clavicle_L'][2] + J['clavicle_R'][2]) + 0.012
        rb = surface(J['neck'][2] + 0.012, False)
        rf = surface(notch_z, True)
        rn = geom.unit(np.cross(rf - rb, np.array([1.0, 0.0, 0.0])))
        if rn[2] < 0:
            rn = -rn
        self.ring = (0.5 * (rb + rf), rn)
        self.neck_axis = neck_axis
        self.waist_z = J['pelvis'][2] + C.WAIST_UP * (J['spine-3'][2] - J['pelvis'][2])
        self.cuffs = {}
        for s in 'LR':
            a = geom.unit(J[f'hand_{s}'] - J[f'elbow_{s}'])
            self.cuffs[s] = (J[f'hand_{s}'] + CUFF_PAST_WRIST * a, a)
        self.mouth = mouth

    def regions(self, V, W):
        """Soft masks per vertex: skin (head and hands), top, collar (the top's part up the neck), trousers, boot."""
        J = self.J
        idx = {n: i for i, n in enumerate(self.names)}
        arm = np.zeros(len(V))
        for s in 'LR':
            arm += W[:, side_bones(ARM, s)].sum(axis=1)
        hand = np.zeros(len(V))
        for s in 'LR':
            c, a = self.cuffs[s]
            side = (V[:, 0] > 0.02) if s == 'L' else (V[:, 0] < -0.02)
            d = (V - c) @ a
            # Only near the forearm's line (the cuff plane runs on forever).
            rel = V - c
            off_axis = np.linalg.norm(rel - np.outer(rel @ a, a), axis=1)
            hand = np.maximum(hand, geom.smoothstep(-0.003, 0.003, d) * side * (off_axis < 0.12) * (arm > 0.3))
        boot = geom.smoothstep(C.TROUSER_HEM_Z + 0.003, C.TROUSER_HEM_Z - 0.003, V[:, 2])  # the socks
        cp, cn = self.collar
        above_collar = geom.smoothstep(-0.0025, 0.0025, (V - cp) @ cn) * (V[:, 2] > J['neck'][2] - 0.06)
        head = above_collar * (arm < 0.5)
        if SKIN_NECK_ONLY:  # only the neck and head are skin above the collar's line, never a patch of chest
            head = head * np.clip((W[:, idx['neck']] + W[:, idx['head']] - 0.15) / 0.2, 0.0, 1.0)
        lower = geom.smoothstep(0.003, -0.003, V[:, 2] - self.waist_z) * (arm < 0.5)
        clothes = (1 - hand) * (1 - head)
        trousers = clothes * (1 - boot) * lower
        top = clothes * (1 - boot) * (1 - lower)
        neckish = np.clip((W[:, idx['neck']] + W[:, idx['head']]) / 0.45, 0, 1)
        collar = top * neckish * geom.smoothstep(J['neck'][2] - 0.03, J['neck'][2], V[:, 2])
        shoe = shoes.mask(V, J) * clothes
        return {'skin': hand + head - hand * head, 'hand': hand, 'head': head, 'top': top, 'collar': collar,
                'trousers': trousers, 'sock': boot * clothes, 'shoe': shoe}

    # -- dressing ----------------------------------------------------------------------------------------------

    def _dress(self, mouth):
        """Moves `hi` from skin to clothes: anatomy smoothed away under the cloth, the cloth off the skin, the
        lips closed. The feet stay bare: the boots are built around them (`boots`)."""
        V, m = self.hi.verts.copy(), self.hi.masks
        body = np.zeros(len(V))
        body[self.body_idx] = 1.0
        sm = geom.Smoother(len(V), self.hi.faces)
        J = self.J
        # The lips: a closed, quiet mouth (no line between the lips).
        rel = V - mouth['centre']
        e = (rel[:, 0] / (0.62 * mouth['width'])) ** 2 + (rel[:, 2] / 0.009) ** 2 + (rel[:, 1] / 0.014) ** 2
        V = sm.run(V, body * np.exp(-e) * 0.95, 60)
        # Soft cloth hides the anatomy: smoothed hard under the clothes (no muscle, no ribs, no shoulder blades),
        # harder still over the crotch (a natural drape, not a shape).
        crotch = 0.5 * (J['upper-leg_L'] + J['upper-leg_R']) + np.array([0.0, -0.02, -0.045])
        cr = np.exp(-np.sum((V - crotch) ** 2, axis=1) / CROTCH[0] ** 2)
        cloth = np.clip(m['top'] + m['trousers'], 0.0, 1.0)
        V = sm.run(V, body * 0.7 * cloth, DRESS_SMOOTH)
        V = sm.run(V, body * m['trousers'] * cr, CROTCH[1])
        if CHEST_SMOOTH:  # the slim look's thin top: the two small chest points (MakeHuman's nipples) smoothed away
            for sx in (1.0, -1.0):
                near = (body > 0) & (V[:, 0] * sx > 0.02) & (V[:, 0] * sx < 0.08) & \
                    (V[:, 2] > J['spine-2'][2]) & (V[:, 2] < J['shoulder_L'][2] - 0.03)
                c = V[np.argmin(np.where(near, V[:, 1], np.inf))]
                w = np.exp(-np.sum((V - c) ** 2, axis=1) / 0.026 ** 2) * body
                for _ in range(CHEST_SMOOTH):
                    V = sm.step(V, (0.5 * w)[:, None])
        V = sm.run(V, body * 0.5 * m['sock'], 4)
        if ARMPIT_RELAX:  # the arms brought down fold MakeHuman's armpits: relaxed smooth where arm meets side
            for s_ in 'LR':
                c = J[f'shoulder_{s_}'] + np.array([-0.022 if s_ == 'L' else 0.022, 0.0, -0.055])
                w = np.exp(-np.sum((V - c) ** 2, axis=1) / 0.045 ** 2) * body
                V = sm.run(V, 0.8 * w, ARMPIT_RELAX)
        n = geom.vertex_normals(V, self.hi.faces)
        off = CLOTH['top'] * m['top'] + CLOTH['trousers'] * m['trousers'] + CLOTH['collar'] * m['collar'] + \
            CLOTH['sock'] * m['sock']
        self.hi.verts = V + n * (off * body)[:, None]

    def _close_mouth(self, lo_v, mouth):
        """Drops the low topology's mouth cavity and closes the lips with a fan (no mouth line)."""
        lips = set(mouth['lips'])
        faces = [f for f, _ in self.prox.faces]
        uvf = [t for _, t in self.prox.faces]
        # Flood from the cavity's far loop, never crossing the lips' loop.
        by_vert = {}
        for i, f in enumerate(faces):
            for v in f:
                by_vert.setdefault(v, []).append(i)
        cavity, todo = set(), [i for v in mouth['inner'] for i in by_vert[v]]
        while todo:
            i = todo.pop()
            if i in cavity:
                continue
            cavity.add(i)
            for v in faces[i]:
                if v in lips:
                    continue
                todo.extend(k for k in by_vert[v] if k not in cavity)
        keep = [i for i in range(len(faces)) if i not in cavity]
        if len(cavity) > 120:
            raise RuntimeError(f'the mouth cavity flood took {len(cavity)} faces: the lips loop leaks')
        faces = [faces[i] for i in keep]
        uvf = [uvf[i] for i in keep]
        # A new centre vertex (index n) and a fan, each triangle wound against the lip edge's one face.
        loop = mouth['lips']
        centre = len(lo_v)
        uv_of = {}
        for f, t in zip(faces, uvf):
            for v, ti in zip(f, t):
                uv_of.setdefault(v, ti)
        directed = set()
        for f in faces:
            for k in range(len(f)):
                directed.add((f[k], f[(k + 1) % len(f)]))
        n = len(loop)
        uv_centre = len(self.prox.uvs)
        for k in range(n):
            a, b = loop[k], loop[(k + 1) % n]
            if (a, b) in directed:
                a, b = b, a
            faces.append((a, b, centre))
            uvf.append((uv_of[a], uv_of[b], uv_centre))
        mouth_uv = np.mean([self.prox.uvs[uv_of[v]] for v in loop], axis=0)
        self.prox.uvs = np.vstack([self.prox.uvs, mouth_uv])
        return faces, uvf, lo_v[loop].mean(axis=0, keepdims=True)

    def _eyes(self):
        out = {}
        for s, g in (('L', 'helper-l-eye'), ('R', 'helper-r-eye')):
            idx = sorted(self.base.groups[g])
            p = self._eye_src[idx] + self.head_shift
            c = p.mean(axis=0)
            r = float(np.linalg.norm(p - c, axis=1).mean())
            out[s] = (c, r)
        return out
