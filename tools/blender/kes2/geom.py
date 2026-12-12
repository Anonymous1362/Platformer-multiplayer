"""Mesh helpers in numpy for Kes v2: normals, smoothing, plane sections and bands built around them.

A mesh here is (verts (n, 3) float array, faces: list of vertex-index tuples, triangles or quads). Blender axes:
x is Kes's left, -y his front, z up, metres.
"""

import math

import numpy as np


def smoothstep(e0, e1, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def unit(v):
    v = np.asarray(v, dtype=np.float64)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)


def triangles(faces):
    """Fan triangles of every face, as an (m, 3) array."""
    out = []
    for f in faces:
        for k in range(1, len(f) - 1):
            out.append((f[0], f[k], f[k + 1]))
    return np.array(out, dtype=np.int64)


def vertex_normals(verts, faces):
    tri = triangles(faces)
    a, b, c = verts[tri[:, 0]], verts[tri[:, 1]], verts[tri[:, 2]]
    fn = np.cross(b - a, c - a)  # area weighted
    n = np.zeros_like(verts)
    for k in range(3):
        np.add.at(n, tri[:, k], fn)
    return unit(n)


def edges(faces):
    """Unique undirected edges, (e, 2)."""
    out = set()
    for f in faces:
        for k in range(len(f)):
            a, b = f[k], f[(k + 1) % len(f)]
            out.add((min(a, b), max(a, b)))
    return np.array(sorted(out), dtype=np.int64)


class Smoother:
    """Taubin smoothing (shrink-free Laplacian) over a mesh, scaled per vertex by a mask."""

    def __init__(self, n, faces):
        e = edges(faces)
        self.i = np.concatenate([e[:, 0], e[:, 1]])
        self.j = np.concatenate([e[:, 1], e[:, 0]])
        self.deg = np.bincount(self.i, minlength=n).astype(np.float64)

    def step(self, v, k):
        avg = np.zeros_like(v)
        np.add.at(avg, self.i, v[self.j])
        lone = self.deg == 0  # vertices outside the faces (helpers) stay put
        avg = np.where(lone[:, None], v, avg / np.maximum(self.deg, 1.0)[:, None])
        return v + k * (avg - v)

    def run(self, v, mask, iterations, lam=0.5, mu=-0.53):
        m = np.asarray(mask, dtype=np.float64)[:, None]
        for _ in range(iterations):
            v = self.step(v, lam * m)
            v = self.step(v, mu * m)
        return v

    def blur(self, values, iterations):
        """Plain neighbour averaging of per-vertex values (masks), any shape (n, ...)."""
        x = np.asarray(values, dtype=np.float64)
        flat = x.reshape(len(x), -1)
        for _ in range(iterations):
            avg = np.zeros_like(flat)
            np.add.at(avg, self.i, flat[self.j])
            flat = 0.5 * flat + 0.5 * avg / np.maximum(self.deg, 1.0)[:, None]
        return flat.reshape(x.shape)


def frame(axis, ref):
    """Two unit vectors (u, v) across `axis`, u as close to `ref` as possible."""
    n = unit(axis)
    u = unit(np.asarray(ref, dtype=np.float64) - n * np.dot(ref, n))
    return u, np.cross(n, u)


def section(verts, faces, point, axis, ref, n=24, reach=0.12, keep=None, min_radius=0.0):
    """The mesh's cross-section by the plane through `point` across `axis`, as radii at `n` even angles around
    `point` (from `ref`'s direction, counter-clockwise about `axis`). Only triangles within `reach` of the point
    count, and only those whose vertices all pass `keep` (a boolean per vertex) when given; crossings nearer the
    point than `min_radius` (an inner wall) are ignored. The section must be star-shaped about the point (limbs,
    the neck, the waist)."""
    axis = unit(axis)
    u, v = frame(axis, ref)
    tri = triangles(faces)
    if keep is not None:
        tri = tri[keep[tri].all(axis=1)]
    p = verts[tri]
    d = (p - point) @ axis
    near = (np.linalg.norm(p - point, axis=2) < reach).all(axis=1)
    pts = []
    for (a, b) in ((0, 1), (1, 2), (2, 0)):
        da, db = d[:, a], d[:, b]
        hit = near & (da * db < 0)
        t = (da[hit] / (da[hit] - db[hit]))[:, None]
        pts.append(p[hit, a] + t * (p[hit, b] - p[hit, a]))
    pts = np.concatenate(pts)
    if len(pts) < 6:
        raise RuntimeError(f'section at {np.round(point, 3)} found {len(pts)} points')
    rel = pts - point
    ang = np.arctan2(rel @ v, rel @ u)
    rad = np.hypot(rel @ u, rel @ v)
    outer = rad >= min_radius
    ang, rad = ang[outer], rad[outer]
    order = np.argsort(ang)
    ang, rad = ang[order], rad[order]
    ang = np.concatenate([ang - 2 * math.pi, ang, ang + 2 * math.pi])
    rad = np.concatenate([rad, rad, rad])
    want = -math.pi + 2 * math.pi * np.arange(n) / n
    return Section(point, axis, u, v, want, np.interp(want, ang, rad))


class Section:
    def __init__(self, centre, axis, u, v, angles, radii):
        self.centre, self.axis, self.u, self.v = np.asarray(centre, dtype=np.float64), axis, u, v
        self.angles, self.radii = angles, radii

    def smoothed(self, passes=1):
        r = self.radii.copy()
        for _ in range(passes):
            r = 0.25 * np.roll(r, 1) + 0.5 * r + 0.25 * np.roll(r, -1)
        return Section(self.centre, self.axis, self.u, self.v, self.angles, r)

    def point(self, k, dr=0.0, dn=0.0):
        a = self.angles[k]
        return self.centre + (self.radii[k] + dr) * (math.cos(a) * self.u + math.sin(a) * self.v) + dn * self.axis

    def length(self):
        pts = np.array([self.point(k) for k in range(len(self.angles))])
        return float(np.linalg.norm(pts - np.roll(pts, 1, axis=0), axis=1).sum())


def band(sec, profile, closed_profile=True):
    """A ring around a section: `profile` is a list of (radial, axial) offsets, swept around every angle.
    Returns verts, quads and per-corner UVs in metres (u around, v along the profile), one island."""
    n, m = len(sec.angles), len(profile)
    verts = [sec.point(k, dr, dn) for k in range(n) for (dr, dn) in profile]
    verts = np.array(verts)
    around = sec.length()
    prof = np.array(profile, dtype=np.float64)
    seg = np.linalg.norm(np.diff(np.vstack([prof, prof[:1]]) if closed_profile else prof, axis=0), axis=1)
    vcoord = np.concatenate([[0.0], np.cumsum(seg)])
    faces, uvs = [], []
    rows = m if closed_profile else m - 1
    for k in range(n):
        k2 = (k + 1) % n
        u0, u1 = around * k / n, around * (k + 1) / n
        for j in range(rows):
            j2 = (j + 1) % m
            faces.append((k * m + j, k2 * m + j, k2 * m + j2, k * m + j2))
            uvs.append(((u0, vcoord[j]), (u1, vcoord[j]), (u1, vcoord[j + 1]), (u0, vcoord[j + 1])))
    return verts, faces, uvs


def rounded_profile(width, thick, corner_steps=2, inset=0.0):
    """A closed rounded-rectangle profile (radial, axial) for a band: `width` along the axis, `thick` outward,
    its inner face `inset` inside the surface. Counter-clockwise seen with the axis to the right."""
    r = min(width, thick + inset) * 0.45
    pts = []
    for (cr, ca, start) in ((thick - r, -width / 2 + r, 270), (thick - r, width / 2 - r, 0),
                            (-inset + r, width / 2 - r, 90), (-inset + r, -width / 2 + r, 180)):
        if corner_steps == 0:  # one point per corner, at its middle
            a = math.radians(start + 45)
            pts.append((cr + r * math.cos(a), ca + r * math.sin(a)))
            continue
        for s in range(corner_steps + 1):
            a = math.radians(start + 90 * s / corner_steps)
            pts.append((cr + r * math.cos(a), ca + r * math.sin(a)))
    return pts


def round_profile(radius, steps=6, centre=(0.0, 0.0)):
    """A circle (radial, axial) for a rolled edge."""
    return [(centre[0] + radius * math.cos(2 * math.pi * s / steps), centre[1] + radius * math.sin(2 * math.pi * s / steps))
            for s in range(steps)]


def barycentric_weights(points, tri_verts):
    """Barycentric coordinates of points (m, 3) on triangles (m, 3, 3), clipped to the triangle."""
    a, b, c = tri_verts[:, 0], tri_verts[:, 1], tri_verts[:, 2]
    v0, v1, v2 = b - a, c - a, points - a
    d00 = (v0 * v0).sum(1)
    d01 = (v0 * v1).sum(1)
    d11 = (v1 * v1).sum(1)
    d20 = (v2 * v0).sum(1)
    d21 = (v2 * v1).sum(1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-18)
    v = (d11 * d20 - d01 * d21) / den
    w = (d00 * d21 - d01 * d20) / den
    out = np.stack([1.0 - v - w, v, w], axis=1)
    out = np.clip(out, 0.0, None)
    return out / np.maximum(out.sum(1, keepdims=True), 1e-12)


def surface_nets(field, lo, hi, step):
    """A closed quad mesh of the zero level of `field` (negative inside) over the box lo..hi, one vertex per
    grid cell the surface crosses (naive surface nets). Faces wind outward."""
    lo, hi = np.asarray(lo, dtype=np.float64), np.asarray(hi, dtype=np.float64)
    n = np.maximum(np.ceil((hi - lo) / step).astype(int) + 1, 2)
    xs, ys, zs = (lo[i] + step * np.arange(n[i]) for i in range(3))
    grid = np.stack(np.meshgrid(xs, ys, zs, indexing='ij'), axis=-1).reshape(-1, 3)
    f = field(grid).reshape(n)
    inside = f < 0
    cells = n - 1
    corner = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    edges = [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]
    vals = [f[a:a + cells[0], b:b + cells[1], c:c + cells[2]] for a, b, c in corner]
    total = np.zeros(tuple(cells) + (3,))
    count = np.zeros(tuple(cells))
    for e0, e1 in edges:
        va, vb = vals[e0], vals[e1]
        cross = (va < 0) != (vb < 0)
        t = np.where(cross, va / np.where(cross, va - vb, 1.0), 0.0)
        pa, pb = np.array(corner[e0], dtype=np.float64), np.array(corner[e1], dtype=np.float64)
        pos = pa + t[..., None] * (pb - pa)
        total += np.where(cross[..., None], pos, 0.0)
        count += cross
    active = count > 0
    index = -np.ones(tuple(cells), dtype=np.int64)
    index[active] = np.arange(active.sum())
    ii, jj, kk = np.nonzero(active)
    local = total[active] / count[active][:, None]
    verts = lo + step * (np.stack([ii, jj, kk], axis=1) + local)
    faces = []
    # a grid edge with a sign change gets the quad of the four cells around it
    for axis in range(3):
        a1, a2 = [x for x in range(3) if x != axis]
        sl0 = [slice(None)] * 3
        sl1 = [slice(None)] * 3
        sl0[axis] = slice(0, n[axis] - 1)
        sl1[axis] = slice(1, n[axis])
        change = inside[tuple(sl0)] != inside[tuple(sl1)]
        idx = np.argwhere(change)
        idx = idx[(idx[:, a1] >= 1) & (idx[:, a2] >= 1) & (idx[:, a1] < cells[a1]) & (idx[:, a2] < cells[a2])]
        for p in idx:
            c = []
            for d1, d2 in ((0, 0), (1, 0), (1, 1), (0, 1)):
                q = p.copy()
                q[a1] -= d1
                q[a2] -= d2
                c.append(index[tuple(q)])
            if min(c) < 0:
                continue
            if inside[tuple(p)] == (axis == 1):
                c = c[::-1]
            faces.append(tuple(c))
    return verts, faces
