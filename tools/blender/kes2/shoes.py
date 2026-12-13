"""Kes v2.2's shoes (the owner's notes, 2026-12-12: small black shoes with his black socks going into them; no gap
and no peg at the ankle): shells made from MakeHuman's own feet.

Each shoe is the foot's surface grown by the upper's thickness, softened (a blur of its distance field closes the
gaps between the toes into one rounded toe box), cut by a low opening (higher at the heel than at the sides) and
flat underneath, where its sole is. The foot stays as it is inside; the sock (the body's skin below the trousers)
runs from the turn-up down into the shoe, which hugs it at the opening.
"""

import numpy as np

from . import geom
from .boots import smax, smin
from .looks import pick

# the opening's height at the heel and along the sides (the slim look's soles are 8 mm thinner)
COLLAR_BACK, COLLAR_SIDE = pick(soft=(0.058, 0.044), slim=(0.050, 0.036))
THROAT = 0.040  # the opening ends this far in front of the ankle joint: the forefoot is covered
UPPER = pick(soft=0.0030, slim=0.0020)  # the upper over the sock
SOFT = pick(soft=2, slim=1)  # box-blur passes over the distance field (radius 2 cells each): the toe box and the soft edges
STEP = 0.0015  # the shell's grid
SOLE_OUT = pick(soft=0.0010, slim=0.0006)  # the sole's edge beyond the upper
EDGE = 0.0016  # the rounding of the opening's edge
TOE_N = pick(soft=2.4, slim=2.1)  # the toe box: a rounded box (half a superellipsoid) over the toes, this square
TOE_ROOM = pick(soft=0.002, slim=0.0012)  # ...this much larger than the toes


def mask(V, J):
    """Per vertex, 0..1: inside a shoe (the body's hidden foot)."""
    out = np.zeros(len(V))
    for s in 'LR':
        A = J[f'ankle_{s}']
        side = (V[:, 0] > 0) if s == 'L' else (V[:, 0] < 0)
        out = np.maximum(out, side * geom.smoothstep(0.0015, -0.0015, collar_z(V, A)))
    return out


def collar_z(p, ankle):
    """How far above the shoe's opening each point is (negative: below it, inside the shoe)."""
    dy = p[:, 1] - ankle[1]  # -y is forward
    t = geom.smoothstep(0.015, -0.025, dy)  # 0 behind the ankle, 1 in front of it
    zc = COLLAR_BACK + (COLLAR_SIDE - COLLAR_BACK) * t
    # the forefoot is covered: in front of the throat the opening rises out of the way
    zc = zc + 0.2 * geom.smoothstep(-THROAT + 0.006, -THROAT - 0.006, dy)
    return p[:, 2] - zc


def _blur(f, passes, r):
    """A separable box blur of a 3D grid, edges held."""
    for _ in range(passes):
        for axis in range(3):
            pad = [(0, 0)] * 3
            pad[axis] = (r + 1, r)
            c = np.cumsum(np.pad(f, pad, mode='edge'), axis=axis)
            hi = [slice(None)] * 3
            lo = [slice(None)] * 3
            hi[axis] = slice(2 * r + 1, None)
            lo[axis] = slice(0, -(2 * r + 1))
            f = (c[tuple(hi)] - c[tuple(lo)]) / (2 * r + 1)
    return f


def shell(k, s, sole_top):
    """Side `s`'s shoe: a dense closed mesh (verts, faces) around body `k`'s foot."""
    import bpy  # noqa: F401 -- mathutils imports only after bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    V = k.hi.verts
    body = np.zeros(len(V), bool)
    body[k.body_idx] = True
    A = k.J[f'ankle_{s}']
    side = (V[:, 0] > 0) if s == 'L' else (V[:, 0] < 0)
    foot = body & side & (V[:, 2] < A[2] + 0.06)
    lo = V[foot].min(axis=0) - 0.012
    hi = V[foot].max(axis=0) + 0.012
    lo[2] = sole_top - 0.004
    hi[2] = min(hi[2], COLLAR_BACK + 0.012)
    faces = [f for f in k.hi.faces if all(foot[i] for i in f)]
    bvh = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(f) for f in faces])
    zb = sole_top + 0.0006
    toe_box = _toe_box_field(V[foot & (k.hi.masks['shoe'] > 0.5)], k.J[f'foot-1_{s}'], A, zb)

    def field(p):
        n = np.maximum(np.ceil((hi - lo) / STEP).astype(int) + 1, 2)
        d = np.empty(len(p))
        for i, q in enumerate(p):
            loc, nrm, _idx, dist = bvh.find_nearest(Vector(q))
            if loc is None:
                d[i] = 0.05
                continue
            sign = 1.0 if (q[0] - loc[0]) * nrm[0] + (q[1] - loc[1]) * nrm[1] + (q[2] - loc[2]) * nrm[2] >= 0 \
                else -1.0
            d[i] = sign * dist
        g = _blur(d.reshape(n), SOFT, 2).reshape(-1)
        g = smin(g, toe_box(p), 0.010) - UPPER
        g = smax(g, collar_z(p, A), EDGE)
        return smax(g, zb - p[:, 2], 0.0008)

    v, f = geom.surface_nets(field, lo, hi, STEP)
    return geom.Smoother(len(v), f).run(v, np.ones(len(v)), 4), f


def _toe_box_field(pts, ball, ankle, zb):
    """A rounded toe box over the toes (half a superellipsoid forward of the ball, sitting on the sole), as a
    distance-like field: the shoe takes it in, so no toe shows through."""
    fwd = geom.unit(np.array([ball[0] - ankle[0], ball[1] - ankle[1], 0.0]))
    lat = np.cross(np.array([0.0, 0.0, 1.0]), fwd)
    base = np.array([ball[0], ball[1], zb])
    rel = pts - base
    s, l, h = rel @ fwd, rel @ lat, rel[:, 2]
    fore = s > 0.0
    L = s[fore].max() + TOE_ROOM
    toes = s > 0.35 * L  # the toes themselves set the box's width and height, not the ball of the foot
    lc = 0.5 * (l[toes].max() + l[toes].min())
    Wd = 0.5 * (l[toes].max() - l[toes].min()) + TOE_ROOM
    H = h[toes].max() + TOE_ROOM
    scale = min(L, Wd, H)

    def field(p):
        q = p - base
        qs, ql, qh = q @ fwd, q @ lat - lc, q[:, 2]
        r = (np.abs(qs / L) ** TOE_N + np.abs(ql / Wd) ** TOE_N + np.abs(qh / H) ** TOE_N) ** (1.0 / TOE_N)
        return smax((r - 1.0) * scale, -qs, 0.004)

    return field


class Footprint:
    """One shoe's footprint at the sole: what boots.sole needs (an outline ring, its centre, the sole's top)."""

    def __init__(self, verts, sole_top):
        self.sole_top = sole_top
        self.pts = verts[:, :2]

    def sole_outline(self, n):
        hull = _hull(self.pts)
        # resample the hull evenly by length, push it out, round it a little
        closed = np.vstack([hull, hull[:1]])
        seg = np.linalg.norm(np.diff(closed, axis=0), axis=1)
        s = np.concatenate([[0.0], np.cumsum(seg)])
        t = np.linspace(0.0, s[-1], n, endpoint=False)
        ring = np.stack([np.interp(t, s, closed[:, 0]), np.interp(t, s, closed[:, 1])], axis=1)
        for _ in range(3):
            ring = 0.5 * ring + 0.25 * (np.roll(ring, 1, axis=0) + np.roll(ring, -1, axis=0))
        centre = ring.mean(axis=0)
        d = geom.unit(ring - centre)
        ring = ring + d * SOLE_OUT
        return centre, ring


def footprint(verts, sole_top):
    """A shoe shell's vertices near its flat bottom."""
    return verts[verts[:, 2] < sole_top + 0.004]


def _hull(p):
    """The 2D convex hull, counter-clockwise (monotone chain)."""
    pts = sorted(map(tuple, p))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for q in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], q) <= 0:
            lower.pop()
        lower.append(q)
    for q in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], q) <= 0:
            upper.pop()
        upper.append(q)
    return np.array(lower[:-1] + upper[:-1])


__all__ = ['mask', 'shell', 'collar_z', 'Footprint', 'footprint']
