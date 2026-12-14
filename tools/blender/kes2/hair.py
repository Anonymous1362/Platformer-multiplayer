"""Kes v2's hair (docs/RENDER_3D_PLAN.md §4; the owner, 2026-12-12): black, a short boy's crop, its own shape.

Solid hair, as a phone wants (no alpha cards): about fifty broad, flat locks over a thin cap, overlapping like
shingles and tapering to points, as one signed distance field,
meshed like the body (surface nets; QuadriFlow for the game mesh). Each lock starts at a root on the scalp and
follows a flow field: out from a whorl at the crown, a short fringe falling onto the forehead, the sides and nape
lying down. The locks' ends break the hairline into tufts. For the bakes,
the dense mesh gets fine strand grooves along each lock, and each vertex a tone (roots darker, locks varying).

Directions are spherical about a point inside the head: theta from straight up, phi around from his front
(phi > 0 toward his left).
"""

import math

import numpy as np

from . import geom, head as HD
from .boots import smax, smin

FRONT_SAMPLES = (
    # phi (deg), the hairline's height above the eyes' level (m): a short boy's cut (the owner, 2026-12-12: not
    # swept to one side), the forehead under a soft fringe, sideburns in front of where the ears would be, the
    # hair over that place, a short nape.
    (-180, -0.061), (-160, -0.059), (-140, -0.052), (-120, -0.045), (-105, -0.043), (-95, -0.044),
    (-86, -0.040), (-78, -0.026), (-70, -0.004), (-60, 0.016), (-45, 0.029), (-30, 0.035), (-15, 0.038),
    (0, 0.039), (15, 0.038), (30, 0.035), (45, 0.029), (60, 0.016), (70, -0.004), (78, -0.026), (86, -0.040),
    (95, -0.044), (105, -0.043), (120, -0.045), (140, -0.052), (160, -0.059),
)
# (polar fraction, locks, from phi, to phi in degrees): rings of locks round the head, and the fringe across the
# front
RINGS = ((0.12, 5, -180, 180), (0.32, 9, -180, 180), (0.52, 12, -180, 180), (0.72, 15, -180, 180),
         (0.88, 17, -180, 180), (0.80, 11, -66, 66))
STEP = 0.0015  # the dense mesh's grid
CAP = 0.0060  # the cap's thickness under the locks
TAPER = 0.018  # ...thinning to nothing over this height above the hairline (no hard edge at the sides and nape)
BLEND = 0.0042  # how softly locks merge into each other and the cap (soft grooves between them)
CHUNK = 400_000


def _periodic(samples, phi):
    """Periodic Catmull-Rom through (deg, value) samples, at angles `phi` (radians)."""
    xs = np.array([s[0] for s in samples], dtype=np.float64)
    ys = np.array([s[1] for s in samples], dtype=np.float64)
    deg = (np.degrees(np.asarray(phi)) + 180.0) % 360.0 - 180.0
    n = len(xs)
    out = np.empty_like(deg)
    for i, d in np.ndenumerate(deg):
        j = np.searchsorted(xs, d, side='right') - 1
        x0 = xs[j % n] if j >= 0 else xs[-1] - 360.0
        x1 = xs[(j + 1) % n] + (360.0 if j + 1 >= n else 0.0)
        if j < 0:
            j = n - 1
        t = (d - x0) / (x1 - x0)
        p0, p1, p2, p3 = ys[(j - 1) % n], ys[j % n], ys[(j + 1) % n], ys[(j + 2) % n]
        out[i] = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
                        (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
    return out


class Hair:
    def __init__(self, k, raycast, seed=7):
        """`raycast(origin, direction)` returns the distance to the head's surface (from inside)."""
        self.k = k
        J = k.J
        self.eye_z = float(np.mean([c[2] for c, _r in k.eyes.values()]))
        self.O = np.array([0.0, J['head'][1] + 0.004, self.eye_z + 0.012])
        self.cast = raycast
        table_phi = np.radians(np.arange(-180.0, 181.0, 1.0))
        self._line = (table_phi, self.eye_z + _periodic(FRONT_SAMPLES, table_phi))
        self.locks = self._grow(np.random.default_rng(seed))

    def direction(self, theta, phi):
        st = np.sin(theta)
        return np.stack([st * np.sin(phi), -st * np.cos(phi), np.cos(theta)], axis=-1)

    def hairline_z(self, phi):
        return np.interp(phi, self._line[0], self._line[1], period=2 * math.pi)

    def hairline_theta(self, phi):
        """The polar angle where the hairline is, for each phi."""
        phi = np.atleast_1d(phi)
        out = np.empty_like(phi)
        for i, p in enumerate(phi):
            zz = float(self.hairline_z(p))
            lo, hi = 0.0, math.radians(150.0)
            for _ in range(28):
                mid = 0.5 * (lo + hi)
                d = self.direction(mid, p)
                r = self.cast(self.O, d)
                if self.O[2] + r * d[2] > zz:
                    lo = mid
                else:
                    hi = mid
            out[i] = 0.5 * (lo + hi)
        return out

    def scalp(self, p):
        """The head's surface point in the direction of p from the hair's centre."""
        d = geom.unit(p - self.O)
        return self.O + d * self.cast(self.O, d)

    def flow(self, p):
        """The hair's direction at surface point p (unit, tangent to the head): out from a whorl at the crown, the
        fringe falling onto the forehead, the sides and nape lying down."""
        rel = p - self.O
        n = geom.unit(rel)
        crown = self.O + np.array([0.004, 0.038, 0.088])
        d = geom.unit(p - crown)
        d = d + 0.25 * np.cross(n, d) * geom.smoothstep(0.05, 0.0, np.linalg.norm(p - crown))  # the whorl
        front = geom.smoothstep(-0.03, -0.07, rel[1])
        d = d + front * np.array([0.0, -0.15, -1.0])
        d = d + geom.smoothstep(0.04, 0.0, rel[2]) * np.array([0.0, 0.0, -0.6])  # the sides and nape lie down
        d = d - n * np.dot(d, n)
        return geom.unit(d)

    # -- the locks ------------------------------------------------------------------------------------------------

    def _grow(self, rng):
        """Each lock: centre points (m, 3), outward normals (m, 3), half widths and half thicknesses (m,), shade."""
        locks = []
        for tn, count, p0, p1 in RINGS:
            span = math.radians(p1 - p0)
            phis = math.radians(p0) + span * (np.arange(count) + rng.uniform(0.0, 1.0)) / count
            rims = self.hairline_theta(phis)
            for phi, rim in zip(phis, rims):
                phi = phi + rng.uniform(-0.18, 0.18) * span / count
                t_n = float(np.clip(tn + rng.uniform(-0.03, 0.03), 0.04, 0.95))
                root = self.scalp(self.O + self.direction(t_n * rim, phi))
                front = max(0.0, math.cos(phi))
                fringe = geom.smoothstep(0.3, 0.85, front) * geom.smoothstep(0.55, 0.75, t_n)
                length = (0.036 + 0.016 * geom.smoothstep(0.2, 0.9, front) * (1.0 - t_n) + 0.006 * (1.0 - t_n)) * \
                    (1.0 + 0.15 * fringe) * rng.uniform(0.8, 1.2 if fringe > 0.5 else 1.1)
                w0 = 0.0130 * rng.uniform(0.85, 1.15)
                th0 = 0.0027 * rng.uniform(0.9, 1.1)
                lift = 0.0004 * fringe
                steps = max(5, int(length / 0.004))
                pts, p = [root], root
                bend = rng.uniform(-0.25, 0.25) * fringe  # the fringe's locks fall a little this way or that
                for _ in range(steps):
                    d = self.flow(p)
                    if bend:
                        d = geom.unit(d + bend * np.cross(geom.unit(p - self.O), d))
                    p = self.scalp(p + d * 0.004)
                    pts.append(p)
                pts = np.array(pts)
                m = len(pts)
                t = np.linspace(0.0, 1.0, m)
                half_w = w0 * (1.0 - t ** 2.2) ** 0.8 + 0.0012
                half_t = th0 * (1.0 - t ** 1.6) ** 0.8 + 0.0006
                normals = np.array([geom.unit(q - self.O) for q in pts])
                local = CAP * self.taper(pts)  # the cap's own thickness where the lock lies
                height = local * 0.75 + half_t * 0.45 + lift * t ** 2
                centres = pts + normals * height[:, None]
                keep = np.unique(np.r_[np.arange(0, m, 2), m - 1])
                locks.append((centres[keep], normals[keep], half_w[keep], half_t[keep], float(rng.uniform(0, 1))))
        return locks

    def taper(self, p):
        """0 at the hairline, 1 from TAPER above it: how much of the cap's thickness there is."""
        rel = p - self.O
        phi = np.arctan2(rel[:, 0], -rel[:, 1])
        line = self.hairline_z(phi)
        return geom.smoothstep(line - 0.001, line + TAPER, p[:, 2])

    def cap(self, p):
        """A shell over the scalp above the hairline, thinning to nothing at it and diving under the skin just
        below (a soft edge, never a step)."""
        rel = p - self.O
        phi = np.arctan2(rel[:, 0], -rel[:, 1])
        line = self.hairline_z(phi)
        t = geom.smoothstep(line - 0.001, line + TAPER, p[:, 2])
        thick = CAP * t - 0.0010 * (1.0 - t)
        return smax(HD.field(p) - thick, (line - 0.006) - p[:, 2], 0.002)

    def _lock(self, p, lock):
        """Distance to one flat lock; the nearest segment's position along it (0 root, 1 tip) and the point's
        offset across it (for the strand grooves)."""
        c, nrm, hw, ht, _shade = lock
        best = np.full(len(p), np.inf)
        t = np.zeros(len(p))
        across = np.zeros(len(p))
        for j in range(len(c) - 1):
            a, b = c[j], c[j + 1]
            ba = b - a
            L2 = float(np.dot(ba, ba))
            h = np.clip(((p - a) @ ba) / L2, 0.0, 1.0)
            e = p - (a + h[:, None] * ba)
            tdir = ba / math.sqrt(L2)
            n = nrm[j] + (nrm[j + 1] - nrm[j]) * h[:, None]
            n = n - np.outer(n @ tdir, tdir)
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            side = np.cross(tdir, n)
            w = hw[j] + (hw[j + 1] - hw[j]) * h
            th = ht[j] + (ht[j + 1] - ht[j]) * h
            eb = np.einsum('ij,ij->i', e, side)
            en = np.einsum('ij,ij->i', e, n)
            et = e @ tdir
            q = np.sqrt((eb / w) ** 2 + (en / th) ** 2 + (et / w) ** 2)
            d = (q - 1.0) * np.minimum(w, th)
            closer = d < best
            best = np.where(closer, d, best)
            t = np.where(closer, (j + h) / (len(c) - 1), t)
            across = np.where(closer, eb, across)
        return best, t, across

    def field(self, p):
        out = np.empty(len(p))
        for a in range(0, len(p), CHUNK):
            q = p[a:a + CHUNK]
            d = self.cap(q)
            for lock in self.locks:
                d = smin(d, self._lock(q, lock)[0], BLEND)
            out[a:a + CHUNK] = d
        return out

    def dense(self, step=STEP, smooth=3):
        """The hair's dense closed mesh: the field only where hair can be (near the head), outside elsewhere."""
        lo = np.array([-0.105, -0.16, 1.06])
        hi = np.array([0.105, 0.115, 1.345])

        def banded(p):
            out = np.ones(len(p))
            near = np.abs(HD.field(p)) < 0.034
            out[near] = self.field(p[near])
            return out

        verts, faces = geom.surface_nets(banded, lo, hi, step)
        sm = geom.Smoother(len(verts), faces)
        return sm.run(verts, np.ones(len(verts)), smooth), faces

    def nearest(self, p):
        """For each point: the nearest lock's index, the position along it and the offset across it."""
        best = np.full(len(p), np.inf)
        idx = np.zeros(len(p), dtype=np.int64)
        t = np.zeros(len(p))
        across = np.zeros(len(p))
        for i, lock in enumerate(self.locks):
            d, tt, aa = self._lock(p, lock)
            closer = d < best
            best = np.where(closer, d, best)
            idx = np.where(closer, i, idx)
            t = np.where(closer, tt, t)
            across = np.where(closer, aa, across)
        return idx, t, across

    def high(self, verts, faces):
        """The bake's hair: fine strand grooves along each lock, and per-vertex tone (t along the lock, shade)."""
        V = np.asarray(verts, dtype=np.float64)
        N = geom.vertex_normals(V, faces)
        idx, t, across = self.nearest(V)
        shades = np.array([lk[4] for lk in self.locks])[idx]
        g = np.sin(2 * math.pi * across / 0.0024 + 9.0 * shades) * 0.0002 * (0.4 + 0.6 * t)
        V = V + N * g[:, None]
        return V, faces, np.stack([t, shades], axis=1)


__all__ = ['Hair', 'FRONT_SAMPLES', '_periodic']
