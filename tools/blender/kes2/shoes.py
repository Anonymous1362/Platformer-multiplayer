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

# the opening's height at the heel and along the sides (slim: a low-top sneaker's, under the ankle bone)
COLLAR_BACK, COLLAR_SIDE = pick(soft=(0.058, 0.044), slim=(0.066, 0.051))
THROAT = pick(soft=0.040, slim=0.034)  # the opening ends this far in front of the ankle joint: the forefoot is covered
# slim: a sneaker (the owner, 2026-12-13: "proper premium design"): the opening's front edge rises to the tongue's
# top over the instep; a cupsole, a padded collar, a tongue, bar laces, a toe cap, eyestays and a heel counter
SNEAKER = pick(soft=False, slim=True)
TONGUE_Z = 0.074
UPPER = pick(soft=0.0030, slim=0.0024)  # the upper over the sock
SOFT = pick(soft=2, slim=2)  # box-blur passes over the distance field (radius 2 cells each): the toe box and the soft edges
STEP = 0.0015  # the shell's grid
SOLE_OUT = pick(soft=0.0010, slim=0.0003)  # the sole's edge beyond the upper
EDGE = 0.0016  # the rounding of the opening's edge
TOE_N = pick(soft=2.4, slim=2.6)  # the toe box: a rounded box (half a superellipsoid) over the toes, this square
TOE_ROOM = pick(soft=0.002, slim=0.0055)  # ...this much larger than the toes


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
    if SNEAKER:  # in front of the ankle the edge climbs to the tongue's top
        zc = zc + (TONGUE_Z - COLLAR_SIDE) * geom.smoothstep(-0.010, -0.030, dy)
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
    hi[2] = min(hi[2], max(COLLAR_BACK, TONGUE_Z if SNEAKER else 0.0) + 0.012)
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





# -- the slim look's sneaker: sole, collar, tongue, laces and seams -----------------------------------------------

SOLE = {'heel': 0.019, 'toe': 0.021, 'out': 0.0011, 'outsole': 0.0040, 'spring': 0.0035, 'bevel': 0.0022}
RIM_R = 0.0024  # the padded collar round the opening
EYESTAY = (0.0125, 0.0205, 0.074)  # the tongue's half width, the eyestays' outer edge, how far forward they reach
LACES = 4
SEAM_DEPTH, SEAM_W = 0.00045, 0.00075


def foot_frame(k, s):
    """Side `s`'s foot: the ankle joint, forward and across (horizontal), and the side away from his middle."""
    A = k.J[f'ankle_{s}']
    ball = k.J[f'foot-1_{s}']
    fwd = geom.unit(np.array([ball[0] - A[0], ball[1] - A[1], 0.0]))
    lat = np.cross(np.array([0.0, 0.0, 1.0]), fwd)
    out = lat if s == 'L' else -lat
    return A, fwd, lat, out


def _resample_ring(pts, n):
    closed = np.vstack([pts, pts[:1]])
    seg = np.linalg.norm(np.diff(closed, axis=0), axis=1)
    acc = np.concatenate([[0.0], np.cumsum(seg)])
    t = np.linspace(0.0, acc[-1], n, endpoint=False)
    return np.stack([np.interp(t, acc, closed[:, i]) for i in range(pts.shape[1])], axis=1)


def cupsole(k, s, shell_v, n=96, lo=False):
    """The sneaker's cupsole round the upper's foot: a warm grey midsole wall standing over the upper's lowest
    centimetre, a darker outsole under it (a fine groove between), its toe sprung a little off the ground. Returns
    (verts, midsole faces, outsole faces)."""
    A, fwd, _lat, _out = foot_frame(k, s)
    band = (shell_v[:, 2] > 0.006) & (shell_v[:, 2] < SOLE['heel'] + 0.002)
    ring = _resample_ring(_hull(shell_v[band][:, :2]), n)
    for _ in range(4):
        ring = 0.5 * ring + 0.25 * (np.roll(ring, 1, axis=0) + np.roll(ring, -1, axis=0))
    tang = np.roll(ring, -1, axis=0) - np.roll(ring, 1, axis=0)
    nrm = geom.unit(np.stack([tang[:, 1], -tang[:, 0], np.zeros(n)], axis=1))[:, :2]
    centre = ring.mean(axis=0)
    if np.mean(np.sum((ring - centre) * nrm, axis=1)) < 0:
        nrm = -nrm
    ring = ring + nrm * SOLE['out']
    sc = (ring - A[:2]) @ fwd[:2]
    s0, s1 = sc.min(), sc.max()
    f = (sc - s0) / (s1 - s0)
    wall = SOLE['heel'] + (SOLE['toe'] - SOLE['heel']) * geom.smoothstep(0.35, 0.95, f)
    spring = SOLE['spring'] * geom.smoothstep(0.72, 1.0, f) ** 2
    o, b = SOLE['outsole'], SOLE['bevel']
    rows = [(wall - 0.0035, 0.0045), (wall - 0.0004, 0.0016), (wall, 0.0006), (wall - 0.0008, -0.0001),
            (0.5 * (wall + o), 0.0), (o + 0.0007, 0.0), (o + 0.0002, 0.0005), (o - 0.0002, 0.0005),
            (o - 0.0007, 0.0), (b + spring, 0.0), (0.35 * b + spring, 0.0007), (spring, b)]
    split = 6  # rows from here down are the outsole
    if lo:  # the game's: the same sole in five rows
        rows = [(wall - 0.0035, 0.0045), (wall, 0.0008), (o, 0.0), (b + spring, 0.0), (spring, b)]
        split = 2
    verts = []
    for z, inset in rows:
        zz = np.broadcast_to(z, (n,))
        verts += [np.array([p[0] - nn[0] * inset, p[1] - nn[1] * inset, h]) for p, nn, h in zip(ring, nrm, zz)]
    m = len(rows)
    bottom = len(verts)
    verts.append(np.array([centre[0], centre[1], 0.0]))
    top = len(verts)
    verts.append(np.array([centre[0], centre[1], float(np.mean(wall)) - 0.004]))
    verts = np.array(verts)
    mid, outs = [], []
    for j in range(m - 1):
        for i in range(n):
            i2 = (i + 1) % n
            q = (j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i)
            (outs if j >= split else mid).append(q)
    for i in range(n):
        outs.append(((m - 1) * n + i, (m - 1) * n + (i + 1) % n, bottom))
        mid.append((top, (i + 1) % n, i))
    # wind outward: the wall's normal away from the middle
    q = mid[n * 1]
    nr = np.cross(verts[q[1]] - verts[q[0]], verts[q[2]] - verts[q[0]])
    if np.dot(nr[:2], verts[q[0]][:2] - centre) < 0:
        mid = [tuple(reversed(x)) for x in mid]
        outs = [tuple(reversed(x)) for x in outs]
    return verts, mid, outs


def _seam_lines(k, s):
    """The upper's seams as polylines: the toe cap's edge, the two eyestays round the laces, the heel counter."""
    A, fwd, lat, _out = foot_frame(k, s)
    lines = []
    cap = [A + fwd * (0.095 - 0.020 * (l / 0.040) ** 2) + lat * l for l in np.linspace(-0.044, 0.044, 25)]
    lines.append(('cap', cap))
    for sign in (-1.0, 1.0):  # the eyestays' outer edges
        lines.append(('eye', [A + fwd * d + lat * sign * (EYESTAY[1] + 0.002 * (d - 0.02) / 0.05)
                              for d in np.linspace(0.012, EYESTAY[2], 16)]))
    lines.append(('eye', [A + fwd * (EYESTAY[2] + 0.007 * (1 - (l / EYESTAY[1]) ** 2)) + lat * l
                          for l in np.linspace(-EYESTAY[1], EYESTAY[1], 11)]))
    return lines


def seams(v, f, k, s):
    """The upper with its seams pressed in (grooves along the normals): the toe cap, the eyestays, the heel
    counter's edge. Vertical lines (in plan) are matched in plan; the heel counter is a height above the sole."""
    A, fwd, lat, _out = foot_frame(k, s)
    nrm = geom.vertex_normals(v, f)
    disp = np.zeros(len(v))
    up = v[:, 2] > SOLE['heel'] - 0.001
    for _name, line in _seam_lines(k, s):
        P = np.array(line)[:, :2]
        d = np.full(len(v), np.inf)
        for a_, b_ in zip(P[:-1], P[1:]):
            ab = b_ - a_
            t = np.clip(((v[:, :2] - a_) @ ab) / np.dot(ab, ab), 0.0, 1.0)
            d = np.minimum(d, np.linalg.norm(v[:, :2] - (a_ + t[:, None] * ab), axis=1))
        top = nrm[:, 2] > 0.25  # only where the upper faces up (the lines are drawn from above)
        disp -= SEAM_DEPTH * np.exp(-(d / SEAM_W) ** 2) * up * top
    # the tongue a little below the eyestays either side of it (the laces bridge them)
    rel = v - A
    d_, l_ = rel @ fwd, np.abs(rel @ lat)
    along = geom.smoothstep(0.010, 0.016, d_) * geom.smoothstep(EYESTAY[2] + 0.002, EYESTAY[2] - 0.004, d_)
    tongue = geom.smoothstep(EYESTAY[0] + 0.0012, EYESTAY[0] - 0.0004, l_) * along
    stay = geom.smoothstep(EYESTAY[0] - 0.0004, EYESTAY[0] + 0.0010, l_) * \
        geom.smoothstep(EYESTAY[1] + 0.0010, EYESTAY[1] - 0.0010, l_) * along
    face_up = np.clip((nrm[:, 2] - 0.2) / 0.3, 0.0, 1.0)
    disp += (-0.0010 * tongue + 0.0005 * stay) * face_up * up
    # the heel counter: a line round the back, rising toward the heel
    sc = (v - A) @ fwd
    zc = SOLE['heel'] + 0.020 + 0.012 * geom.smoothstep(-0.005, -0.040, sc)
    back = sc < -0.002
    disp -= SEAM_DEPTH * np.exp(-((v[:, 2] - zc) / SEAM_W) ** 2) * back * (np.abs(nrm[:, 2]) < 0.8)
    return v + nrm * disp[:, None]


def collar_rim(k, s, v, f, n=72, sides=10):
    """The padded collar: a soft roll round the opening's edge, a little fuller at the heel."""
    A, fwd, lat, _out = foot_frame(k, s)
    cz = collar_z(v, A)
    edge = (np.abs(cz) < 0.0012) & (v[:, 2] > SOLE['heel'] + 0.01)
    P = v[edge]
    c = P.mean(axis=0)
    ang = np.arctan2((P - c) @ lat, (P - c) @ fwd)
    order = np.argsort(ang)
    P = P[order]
    ang = ang[order]
    want = np.linspace(-np.pi, np.pi, n, endpoint=False)
    ring = np.stack([np.interp(want, ang, P[:, i], period=2 * np.pi) for i in range(3)], axis=1)
    for _ in range(3):
        ring = 0.5 * ring + 0.25 * (np.roll(ring, 1, axis=0) + np.roll(ring, -1, axis=0))
    # in toward the ankle a little, so the roll sits on the edge
    radial = ring - c
    radial[:, 2] = 0.0
    ring = ring - geom.unit(radial) * 0.0008
    back = np.clip(-((ring - A) @ fwd) / 0.03, 0.0, 1.0)
    radii = RIM_R * (0.85 + 0.3 * back)
    pts = list(ring) + [ring[0]]
    rr = list(radii) + [radii[0]]
    return _closed_tube(pts[:-1], rr[:-1], sides)


def _closed_tube(points, radii, sides):
    points = np.asarray(points)
    n = len(points)
    verts, faces = [], []
    prev = None
    for i in range(n):
        t = geom.unit(points[(i + 1) % n] - points[i - 1])
        ref = prev if prev is not None else np.array([0.0, 0.0, 1.0])
        u, w = geom.frame(t, ref)
        prev = u
        for j in range(sides):
            a = 2 * np.pi * j / sides
            verts.append(points[i] + radii[i] * (np.cos(a) * u + np.sin(a) * w))
    for i in range(n):
        i2 = (i + 1) % n
        for j in range(sides):
            j2 = (j + 1) % sides
            faces.append((i * sides + j, i2 * sides + j, i2 * sides + j2, i * sides + j2))
    return np.array(verts), faces


def laces_and_tongue(k, s, v, f, lo=False):
    """Bar laces across the instep on the upper's surface, and the tongue's top standing out of the opening."""
    import bpy  # noqa: F401 -- mathutils imports only after bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    A, fwd, lat, _out = foot_frame(k, s)
    bvh = BVHTree.FromPolygons([tuple(p) for p in v], [tuple(x) for x in f])

    def on_top(p):
        hit = bvh.ray_cast(Vector((p[0], p[1], 0.2)), Vector((0.0, 0.0, -1.0)), 0.3)
        if hit[0] is None:
            raise RuntimeError(f'lace ray missed the shoe at {np.round(p, 3)}')
        return np.array(hit[0]), np.array(hit[1])

    from . import gear
    out = []
    for i in range(LACES):
        d = 0.030 + 0.0125 * i
        pts, rad = [], []
        for l in np.linspace(-EYESTAY[0] - 0.002, EYESTAY[0] + 0.002, 4 if lo else 9):
            p, nn = on_top(A + fwd * d + lat * l)
            pts.append(p + nn * 0.0012)
            rad.append(0.0013)
        lv, lf = gear._tube(pts, rad, 4 if lo else 6)
        out.append((f'lace{i}', lv, lf))
    # the tongue's top: a soft tab leaning forward out of the opening's front
    p, nn = on_top(A + fwd * 0.016)
    centre = np.array([p[0], p[1], TONGUE_Z + 0.004]) + fwd * 0.004
    normal = geom.unit(fwd * 0.96 + np.array([0.0, 0.0, 0.28]))
    upv = geom.unit(np.cross(normal, lat))
    if upv[2] < 0:
        upv = -upv
    tv, tf = gear._box(centre, (lat, upv, normal), (0.0135, 0.0075, 0.0016), *((6, 4) if lo else (12, 8)), 0.3)
    out.append(('tongue', tv, tf))
    # a pull tab at the heel, in the sole's warm grey
    zt = COLLAR_BACK - 0.007
    o = A - fwd * 0.15
    o[2] = zt
    hit = bvh.ray_cast(Vector(o), Vector(fwd), 0.3)
    if hit[0] is not None:
        p, nn = np.array(hit[0]), np.array(hit[1])
        nn = geom.unit(nn - np.array([0.0, 0.0, nn[2]]))
        upv = np.array([0.0, 0.0, 1.0])
        hv, hf = gear._box(p + nn * 0.0012 + upv * 0.003, (np.cross(upv, nn), upv, nn), (0.0055, 0.0105, 0.0013),
                           *((4, 4) if lo else (8, 8)), 0.3)
        out.append(('heeltab', hv, hf))
    return out


__all__ = ['mask', 'shell', 'collar_z', 'Footprint', 'footprint', 'cupsole', 'seams', 'collar_rim',
           'laces_and_tongue', 'foot_frame', 'SNEAKER']
