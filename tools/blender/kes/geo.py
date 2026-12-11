"""Small mesh builders for Kes: parametric surfaces (superquadrics, shaped spheres, tori, tubes), parts tagged
with the bone that carries them, and objects built from those parts. Pure geometry: colours live in `model`.

A part is (verts, faces, weights): `weights` is one {bone: weight} dict per vertex, so rigid parts and blended
parts (a boot bending at the ankle) are built the same way. Everything is deterministic (no random state).
"""

import math

import bpy
from mathutils import Matrix, Vector


def _spow(x, e):
    return math.copysign(abs(x) ** e, x)


def param_sphere(fn, seg=24, rings=16):
    """A closed surface from fn(lat, lon) with lat in [-pi/2, pi/2] and lon in [-pi, pi): two poles, quads
    between, triangle fans at the poles."""
    verts = [Vector(fn(-math.pi / 2, 0.0))]
    for i in range(1, rings):
        lat = -math.pi / 2 + math.pi * i / rings
        for j in range(seg):
            verts.append(Vector(fn(lat, -math.pi + 2 * math.pi * j / seg)))
    verts.append(Vector(fn(math.pi / 2, 0.0)))
    top = len(verts) - 1
    faces = []
    for j in range(seg):
        faces.append((0, 1 + (j + 1) % seg, 1 + j))
    for i in range(rings - 2):
        a, b = 1 + i * seg, 1 + (i + 1) * seg
        for j in range(seg):
            j2 = (j + 1) % seg
            faces.append((a + j, a + j2, b + j2, b + j))
    last = 1 + (rings - 2) * seg
    for j in range(seg):
        faces.append((last + j, last + (j + 1) % seg, top))
    return verts, faces


def superquadric(half, e_lat=1.0, e_lon=1.0, seg=24, rings=16, matrix=None):
    """A rounded box / ellipsoid with half sizes `half` (x, y, z): exponents 1 give an ellipsoid, small ones a
    box with rounded edges. `matrix` places it (local x, y, z to world)."""
    a, b, c = half

    def fn(lat, lon):
        cl, sl = math.cos(lat), math.sin(lat)
        return (a * _spow(cl, e_lat) * _spow(math.cos(lon), e_lon),
                b * _spow(cl, e_lat) * _spow(math.sin(lon), e_lon),
                c * _spow(sl, e_lat))

    verts, faces = param_sphere(fn, seg, rings)
    if matrix is not None:
        verts = [matrix @ v for v in verts]
    return verts, faces


def torus(center, axis, major, minor, seg=32, sides=10, squash=1.0, ref=None):
    """A ring around `axis` through `center`; `squash` scales the tube along the axis (a flat band < 1)."""
    n = Vector(axis).normalized()
    ref = Vector(ref) if ref is not None else (Vector((1, 0, 0)) if abs(n.x) < 0.9 else Vector((0, 1, 0)))
    e1 = (ref - n * ref.dot(n)).normalized()
    e2 = n.cross(e1)
    c = Vector(center)
    verts, faces = [], []
    for i in range(seg):
        u = 2 * math.pi * i / seg
        radial = e1 * math.cos(u) + e2 * math.sin(u)
        for k in range(sides):
            v = 2 * math.pi * k / sides
            verts.append(c + radial * (major + minor * math.cos(v)) + n * (minor * squash * math.sin(v)))
    for i in range(seg):
        for k in range(sides):
            a = i * sides + k
            b = ((i + 1) % seg) * sides + k
            faces.append((a, b, ((i + 1) % seg) * sides + (k + 1) % sides, i * sides + (k + 1) % sides))
    return verts, faces


def tube(points, radii, sides=10, cap=True):
    """A tube along a polyline with a radius per point; the ends are closed with a fan."""
    pts = [Vector(p) for p in points]
    verts, faces = [], []
    prev = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if prev is None:
            ref = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
            e1 = (ref - d * ref.dot(d)).normalized()
        else:
            e1 = (prev - d * prev.dot(d)).normalized()
        prev = e1
        e2 = d.cross(e1)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            verts.append(p + (e1 * math.cos(a) + e2 * math.sin(a)) * radii[i])
    for i in range(len(pts) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    if cap:
        first, last = len(verts), len(verts) + 1
        verts.append(pts[0] - (pts[1] - pts[0]).normalized() * radii[0] * 0.6)
        verts.append(pts[-1] + (pts[-1] - pts[-2]).normalized() * radii[-1] * 0.6)
        n = len(pts) - 1
        for k in range(sides):
            faces.append((first, (k + 1) % sides, k))
            faces.append((last, n * sides + k, n * sides + (k + 1) % sides))
    return verts, faces


def frame_matrix(origin, x_axis, z_hint):
    """A matrix whose local x is `x_axis` and local z is as close to `z_hint` as possible."""
    x = Vector(x_axis).normalized()
    z = Vector(z_hint)
    z = (z - x * z.dot(x)).normalized()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = Vector(origin)
    return m


class Parts:
    """Collects parts into one object: verts, faces, per-vertex weights and per-face material slots."""

    def __init__(self):
        self.verts, self.faces, self.weights, self.mats = [], [], [], []

    def add(self, geom, weights, mat=0):
        verts, faces = geom
        base = len(self.verts)
        self.verts.extend(verts)
        if callable(weights):
            self.weights.extend(weights(v) for v in verts)
        else:
            self.weights.extend(dict(weights) for _ in verts)
        self.faces.extend(tuple(base + i for i in f) for f in faces)
        self.mats.extend(mat for _ in faces)
        return range(base, len(self.verts))

    def build(self, name, materials, coll):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        mesh.validate()
        for m in materials:
            mesh.materials.append(m)
        for poly, slot in zip(mesh.polygons, self.mats):
            poly.material_index = slot
            poly.use_smooth = True
        obj = bpy.data.objects.new(name, mesh)
        coll.objects.link(obj)
        groups = {}
        for i, w in enumerate(self.weights):
            for bone, value in w.items():
                if value <= 0:
                    continue
                if bone not in groups:
                    groups[bone] = obj.vertex_groups.new(name=bone)
                groups[bone].add([i], value, 'REPLACE')
        return obj


def smoothstep(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def blend(a, b, t):
    """Weights {a: 1 - t, b: t}."""
    if t <= 0:
        return {a: 1.0}
    if t >= 1:
        return {b: 1.0}
    return {a: 1.0 - t, b: t}
