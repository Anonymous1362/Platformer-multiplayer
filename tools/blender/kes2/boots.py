"""Kes v2's low soft pod boots (docs/RENDER_3D_PLAN.md §4), built around his feet rather than from them.

The shape is a smooth field: a shaft around the shin joined to a rounded, flattened pod over the foot, cut flat at
the sole. The mesh is a tube that runs down the shaft, turns forward at the ankle and ends in a cap at the toe;
each ring's points are found on the field's surface, so the low (game) and high (bake) versions are the same
shape at two densities. The rings turn about a line in front of the ankle, so they never cross.
"""

import math

import numpy as np

from . import geom

TOP_CLEAR = 0.0045  # the shaft stands this far off the trouser leg at the boot's top


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


class Boot:
    """One boot: its frame (ankle, forward, lateral), its field, and its lofted rings."""

    def __init__(self, side, foot_pts, ankle, knee, top_z, sole_top, leg_radius):
        self.side = side
        f = foot_pts[:, :2].mean(axis=0) - ankle[:2]
        tip = foot_pts[np.argmax((foot_pts[:, :2] - ankle[:2]) @ f)]
        fwd = np.array([tip[0] - ankle[0], tip[1] - ankle[1], 0.0])
        self.f = geom.unit(fwd)
        self.l = np.cross(np.array([0.0, 0.0, 1.0]), self.f)  # +x side for both feet (his left)
        self.z = np.array([0.0, 0.0, 1.0])
        self.a0 = np.array([ankle[0], ankle[1], 0.0])
        s = (foot_pts - self.a0) @ self.f
        lat = (foot_pts - self.a0) @ self.l
        self.heel_s = float(s.min()) - 0.006
        self.toe_s = float(s.max()) + 0.010
        self.half_w = 0.5 * float(lat.max() - lat.min()) + 0.0075
        self.mid_l = 0.5 * float(lat.max() + lat.min())
        self.sole_top = sole_top
        self.bottom = sole_top - 0.0015
        self.top_z = top_z
        self.ankle = ankle
        shin = geom.unit(knee - ankle)
        self.shin = shin
        self.shaft_r = leg_radius + TOP_CLEAR
        self.instep = float(ankle[2]) + 0.012

    # -- the field (negative inside) ---------------------------------------------------------------------------

    def field(self, p):
        p = np.atleast_2d(p)
        rel = p - self.a0
        s = rel @ self.f
        lat = rel @ self.l - self.mid_l
        z = rel @ self.z
        # The pod: a tapered, flattened capsule from heel to toe.
        h0, h1 = self.heel_s + 0.036, self.toe_s - 0.034
        t = np.clip((s - h0) / (h1 - h0), 0.0, 1.0)
        r = 0.036 + (0.040 - 0.036) * geom.smoothstep(0.0, 0.7, t)
        cs = h0 + t * (h1 - h0)
        cz = self.bottom + 0.030 - 0.004 * t
        width = self.half_w / 0.040
        d_pod = np.sqrt((s - cs) ** 2 + (lat / width) ** 2 + ((z - cz) / 0.82) ** 2) - r
        # The instep rises toward the ankle: a second, taller lobe over the back half of the foot.
        u = np.clip((s - self.heel_s - 0.03) / 0.09, 0.0, 1.0)
        cs2 = self.heel_s + 0.03 + u * 0.09
        d_inst = np.sqrt((s - cs2) ** 2 + (lat / (width * 0.95)) ** 2 + ((z - (self.bottom + 0.042)) / 1.15) ** 2) - \
            (0.036 - 0.008 * u)
        d_foot = smin(d_pod, d_inst, 0.012)
        # The shaft around the shin, up to the top (and a little past, cut off by the mesh's open end).
        q = p - self.ankle
        along = q @ self.shin
        radial = np.linalg.norm(q - np.outer(along, self.shin), axis=1)
        d_shaft = np.maximum(radial - self.shaft_r * (1.0 + 0.12 * np.clip(-along / 0.05, 0, 1)), along - 0.2)
        d = smin(d_foot, d_shaft, 0.022)
        d = smax(d, p[:, 2] - self.top_z, 0.002)  # closed at the top: the rim covers the edge, the leg goes in
        return smax(d, self.bottom - p[:, 2], 0.004)

    def box(self, pad=0.012):
        """A box around the whole boot, for meshing the field."""
        c = [self.a0 + self.heel_s * self.f, self.a0 + self.toe_s * self.f]
        pts = np.array([q + w * self.l for q in c for w in (self.mid_l - self.half_w, self.mid_l + self.half_w)])
        top = self.ankle + (self.top_z - self.ankle[2]) / self.shin[2] * self.shin
        pts = np.vstack([pts, top + self.shaft_r * self.f, top - self.shaft_r * self.f, top + self.shaft_r * self.l,
                         top - self.shaft_r * self.l])
        lo = pts.min(axis=0) - pad
        hi = pts.max(axis=0) + pad
        lo[2], hi[2] = self.bottom - 0.004, self.top_z + 0.004
        return lo, hi

    def dense(self, step=0.0015, smooth=4):
        """The boot's surface as a dense closed quad mesh (the bake's shape, and QuadriFlow's input)."""
        lo, hi = self.box()
        verts, faces = geom.surface_nets(self.field, lo, hi, step)
        sm = geom.Smoother(len(verts), faces)
        verts = sm.run(verts, np.ones(len(verts)), smooth)
        return verts, faces

    def top_section(self, n):
        """The boot's outline just under its top, around the shin's axis, as a section (for the rim)."""
        centre = self.ankle + (self.top_z - 0.004 - self.ankle[2]) / self.shin[2] * self.shin
        u, v = geom.frame(self.shin, -self.f)
        angles = -math.pi + 2 * math.pi * np.arange(n) / n
        radii = []
        for a in angles:
            d = geom.unit(math.cos(a) * u + math.sin(a) * v)
            radii.append(float(np.linalg.norm(self.surface(centre, d, reach=0.08) - centre)))
        return geom.Section(centre, self.shin, u, v, angles, np.array(radii))

    def surface(self, origin, direction, reach=0.14):
        """Where the ray from inside `origin` along `direction` leaves the boot."""
        ts = np.linspace(0.0, reach, 141)
        pts = origin[None, :] + ts[:, None] * direction[None, :]
        d = self.field(pts)
        out = np.nonzero(d > 0)[0]
        if len(out) == 0:
            raise RuntimeError(f'boot ray never left the field at {np.round(origin, 3)}')
        i = out[0]
        lo, hi = ts[max(i - 1, 0)], ts[i]
        for _ in range(30):
            mid = 0.5 * (lo + hi)
            if self.field(origin + mid * direction)[0] > 0:
                hi = mid
            else:
                lo = mid
        return origin + hi * direction

    # -- the loft ----------------------------------------------------------------------------------------------

    def rings(self, n_around, n_shaft, n_turn, n_foot):
        """Ring centres and their two in-plane axes (e0: the ray at angle 0, e1 = lateral)."""
        out = []
        az = self.ankle[2]
        zc = az + 0.020  # the turn's centre line, in front of the ankle
        sc = 0.050
        Rs = sc
        foot_z = self.bottom + 0.026
        Rz = zc - foot_z
        top = self.top_z + 0.004
        for i in range(n_shaft):
            z = top + (zc - top) * i / n_shaft
            along = (z - az) / self.shin[2]
            centre = self.ankle + along * self.shin
            out.append((centre, -self.f, self.l))
        cb = self.a0 + sc * self.f + zc * self.z
        for i in range(n_turn + 1):
            a = 0.5 * math.pi * i / n_turn
            d = geom.unit(-math.cos(a) * Rs * self.f - math.sin(a) * Rz * self.z)
            centre = cb + (-math.cos(a) * Rs) * self.f + (-math.sin(a) * Rz) * self.z + \
                (self.mid_l * i / n_turn) * self.l
            out.append((centre, d, self.l))
        s0, s1 = sc, self.toe_s - 0.03
        for i in range(1, n_foot + 1):
            s = s0 + (s1 - s0) * i / n_foot
            centre = self.a0 + s * self.f + (foot_z - 0.004 * i / n_foot) * self.z + self.mid_l * self.l
            out.append((centre, -self.z, self.l))
        return out

    def mesh(self, n_around=16, n_shaft=3, n_turn=4, n_foot=5):
        """Verts, quads and triangles (the toe cap), and UVs in metres (around, along). Open at the top."""
        seam = -0.5 * math.pi if self.side == 'L' else 0.5 * math.pi  # the inner side
        rings = self.rings(n_around, n_shaft, n_turn, n_foot)
        verts = []
        for centre, e0, e1 in rings:
            for k in range(n_around):
                b = seam + 2.0 * math.pi * k / n_around
                verts.append(self.surface(centre, geom.unit(math.cos(b) * e0 + math.sin(b) * e1)))
        last = rings[-1][0]
        tip = self.surface(last, self.f)
        verts.append(tip)
        verts = np.array(verts)
        nr = len(rings)
        faces = []
        for i in range(nr - 1):
            for k in range(n_around):
                k2 = (k + 1) % n_around
                faces.append((i * n_around + k, i * n_around + k2, (i + 1) * n_around + k2, (i + 1) * n_around + k))
        pole = len(verts) - 1
        for k in range(n_around):
            faces.append(((nr - 1) * n_around + k, (nr - 1) * n_around + (k + 1) % n_around, pole))
        # Outward faces: each quad's normal should point away from its ring's centre.
        f0 = faces[n_around]
        nrm = np.cross(verts[f0[1]] - verts[f0[0]], verts[f0[2]] - verts[f0[0]])
        if np.dot(nrm, verts[f0[0]] - rings[1][0]) < 0:
            faces = [tuple(reversed(f)) for f in faces]
        uvs = self._uvs(verts, faces, nr, n_around)
        return verts, faces, uvs

    def _uvs(self, verts, faces, nr, n_around):
        """Around: arc length on the widest ring; along: distance down the tube's middle (metres)."""
        ring_pts = verts[:nr * n_around].reshape(nr, n_around, 3)
        centres = ring_pts.mean(axis=1)
        along = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(centres, axis=0), axis=1))])
        circ = max(float(np.linalg.norm(r - np.roll(r, 1, axis=0), axis=1).sum()) for r in ring_pts)
        tip_v = along[-1] + float(np.linalg.norm(verts[-1] - centres[-1]))
        uv_faces = []
        for f in faces:
            uv = []
            for corner, v in enumerate(f):
                if v == len(verts) - 1:
                    others = [x for x in f if x != v]
                    ks = [x % n_around for x in others]
                    if abs(ks[0] - ks[1]) > 1:
                        ks = [k if k > 0 else n_around for k in ks]
                    uv.append((circ * (sum(ks) / 2.0) / n_around, tip_v))
                    continue
                i, k = divmod(v, n_around)
                uv.append([circ * k / n_around, along[i]])
            # the seam: a face wrapping from the last column to the first gets u = circ for its first column
            us = [p[0] for p in uv]
            if max(us) - min(us) > circ * 0.5:
                uv = [(p[0] + circ if p[0] < circ * 0.25 else p[0], p[1]) for p in uv]
            uv_faces.append([tuple(p) for p in uv])
        return uv_faces

    def sole_outline(self, n=32, grow=0.0035):
        """The boot's footprint at its flat bottom, grown a little: n points around (x, y)."""
        centre = self.a0 + (0.5 * (self.heel_s + self.toe_s)) * self.f + self.mid_l * self.l
        centre = np.array([centre[0], centre[1], self.bottom + 0.004])
        pts = []
        for k in range(n):
            a = 2.0 * math.pi * k / n
            d = math.cos(a) * self.f + math.sin(a) * self.l
            pts.append(self.surface(centre, d, reach=0.2) + grow * d)
        pts = np.array(pts)
        # soften: average radii with neighbours
        rel = pts - centre
        r = np.linalg.norm(rel[:, :2], axis=1)
        r = 0.25 * np.roll(r, 1) + 0.5 * r + 0.25 * np.roll(r, -1)
        dirs = geom.unit(rel * np.array([1.0, 1.0, 0.0]))
        return centre, centre + dirs * r[:, None]


def sole(boot, n=32, bevel=0.003):
    """The sole: a closed slab under the boot's footprint with a rounded lower edge; its top is hidden inside the
    boot. Returns verts and faces (wound outward)."""
    centre, ring = boot.sole_outline(n)
    top = boot.sole_top + 0.002
    inset = centre + (ring - centre) * (1.0 - bevel / 0.05)
    verts = [[p[0], p[1], top] for p in ring] + [[p[0], p[1], bevel * 1.2] for p in ring] + \
        [[p[0], p[1], 0.0] for p in inset] + [[centre[0], centre[1], 0.0], [centre[0], centre[1], top]]
    verts = np.array(verts)
    faces = []
    for j in range(2):
        for k in range(n):
            k2 = (k + 1) % n
            faces.append((j * n + k, (j + 1) * n + k, (j + 1) * n + k2, j * n + k2))
    bottom_c, top_c = 3 * n, 3 * n + 1
    for k in range(n):
        faces.append((2 * n + k, bottom_c, 2 * n + (k + 1) % n))
        faces.append(((k + 1) % n, top_c, k))
    # wind outward: the first side quad's normal must point away from the centre
    f0 = faces[0]
    nrm = np.cross(verts[f0[1]] - verts[f0[0]], verts[f0[2]] - verts[f0[0]])
    if np.dot(nrm, verts[f0[0]] - verts[top_c]) < 0:
        faces = [tuple(reversed(f)) for f in faces]
    return verts, faces


class Shoe(Boot):
    """A small, low black shoe (the owner, 2026-12-12): slim and rounded, a low collar the sock goes into, a thin
    sole. The frame and the meshing are the boot's."""

    def __init__(self, side, foot_pts, ankle, knee, top_z, sole_top, leg_radius):
        super().__init__(side, foot_pts, ankle, knee, top_z, sole_top, leg_radius)
        self.toe_s -= 0.004  # the boot pads the toe by 10 mm: 6 here
        self.heel_s += 0.002
        self.half_w -= 0.0035  # and the width by 7.5 mm: 4 here
        self.shaft_r = leg_radius + 0.0022

    def field(self, p):
        p = np.atleast_2d(p)
        rel = p - self.a0
        s = rel @ self.f
        lat = rel @ self.l - self.mid_l
        z = rel @ self.z
        h0, h1 = self.heel_s + 0.026, self.toe_s - 0.024
        t = np.clip((s - h0) / (h1 - h0), 0.0, 1.0)
        r = 0.026 - 0.002 * geom.smoothstep(0.3, 1.0, t)
        cs = h0 + t * (h1 - h0)
        cz = self.bottom + 0.020 - 0.006 * t
        width = self.half_w / 0.026
        d_toe = np.sqrt((s - cs) ** 2 + (lat / width) ** 2 + ((z - cz) / (0.78 - 0.10 * t)) ** 2) - r
        u = np.clip((s - self.heel_s - 0.022) / 0.07, 0.0, 1.0)
        cs2 = self.heel_s + 0.022 + u * 0.07
        d_inst = np.sqrt((s - cs2) ** 2 + (lat / (width * 0.95)) ** 2 + ((z - (self.bottom + 0.030)) / 1.1) ** 2) - \
            (0.026 - 0.007 * u)
        d_foot = smin(d_toe, d_inst, 0.010)
        q = p - self.ankle
        along = q @ self.shin
        radial = np.linalg.norm(q - np.outer(along, self.shin), axis=1)
        d_collar = np.maximum(radial - self.shaft_r, along - 0.2)
        d = smin(d_foot, d_collar, 0.012)
        d = smax(d, p[:, 2] - self.top_z, 0.003)
        return smax(d, self.bottom - p[:, 2], 0.003)

