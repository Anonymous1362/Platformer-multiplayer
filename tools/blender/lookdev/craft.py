"""Craft pass (Step 2 in docs/ROADMAP.md): designed, chiselled geometry for Kepler-186f.

The owner's second round of feedback (2026-11-28): the B1a ground looked "AI generated and smoothed",
had too many cracks on the cliff face and gravel on the walk top. So nothing here is grown from noise
displacement. A block is a box (or a prism from a hand-placed outline) trimmed by a few cutting planes:
every face is flat and every edge is a crisp chamfer that catches the light, like rock carved by an
artist. Rules built in:
- walkable tops are flat slabs (z exactly 0 for gameplay) with a worn lip that overhangs a recessed
  cliff face (a shadow line under the lip); detail on top is sparse hairline cracks in the material,
  never gravel or loose stones;
- the cliff face is rows of stacked rock blocks (strata) with no crack texture, stepping in toward the
  broken end;
- big rocks and crystal shards stand in front of the walk line (`front` layer: dark, sparse, below the
  walk line except at the frame edge) and behind it;
- crystals are dim, each at its own level; one of them bursts (`burst_crystal`, the event strip).

Everything is seeded and deterministic (random.Random, no Python hash).
"""

import math
import random

import bmesh
import bpy
from mathutils import Vector

from studio import mats, shapes as S, stage

ISLAND_TOP = -0.9
CATWALK = {'x': (3.4, 7.6), 'z': 2.3}
SHARD = (5.5, 0.0, 3.4)
PYLON = (-11.6, 0.95)
LIP_Y = -1.76     # front edge of the walkable slabs (camera side)
FACE_Y = -1.55    # cliff face under the lip: recessed, so the lip casts a shadow line
BACK_Y = 1.72
TILT = 10.0       # gameplay camera pitch (style_test.TILT)


def screen_z(z_screen, y):
    """World z that puts a point at depth `y` at screen height `z_screen` (metres above the ledge top,
    as the tilted orthographic gameplay camera sees it)."""
    t = math.radians(TILT)
    return (z_screen - y * math.sin(t)) / math.cos(t)


# Chiselled blocks --------------------------------------------------------------------------------

def _unique(points, eps=1e-5):
    seen, out = set(), []
    for p in points:
        key = (round(p[0] / eps), round(p[1] / eps), round(p[2] / eps))
        if key not in seen:
            seen.add(key)
            out.append(Vector(p))
    return out


def hull(points):
    """Convex hull of `points` as a bmesh, with coplanar triangles merged into flat n-gons."""
    bm = bmesh.new()
    verts = [bm.verts.new(p) for p in _unique(points)]
    res = bmesh.ops.convex_hull(bm, input=verts)
    junk = [g for g in res['geom_interior'] + res['geom_unused'] if isinstance(g, bmesh.types.BMVert)]
    if junk:
        bmesh.ops.delete(bm, geom=junk, context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.5), verts=list(bm.verts), edges=list(bm.edges))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return bm


def cut(points, normal, depth):
    """One chisel blow: trims the convex shape spanned by `points` with a plane facing `normal`, `depth`
    metres in from the shape's furthest point along it. Returns the new corner points."""
    bm = hull(points)
    n = Vector(normal).normalized()
    pts = [v.co.copy() for v in bm.verts]
    edges = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in bm.edges]
    bm.free()
    ds = [n.dot(p) for p in pts]
    d = max(ds) - depth
    if d <= min(ds) + 0.05:
        return pts  # the blow would take the whole block: skip it
    out = [p for p, dd in zip(pts, ds) if dd <= d]
    for a, b in edges:
        da, db = n.dot(a) - d, n.dot(b) - d
        if (da > 0) != (db > 0):
            out.append(a.lerp(b, da / (da - db)))
    return out


def box_points(lo, hi):
    return [Vector((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]


def prism_points(outline, z0, z1):
    return [Vector((x, y, z)) for x, y in outline for z in (z0, z1)]


def chips(rng, pts, count, depth, up=(-1.0, 1.0)):
    """`count` chisel blows on the camera-facing (-y) corners and edges: corner, vertical-edge and
    horizontal-edge cuts, so no two blocks share a silhouette."""
    for _ in range(count):
        kind = rng.random()
        sx = rng.choice((-1.0, 1.0)) * rng.uniform(0.3, 1.0)
        sz = rng.uniform(*up)
        fy = -rng.uniform(0.5, 1.2)
        if kind < 0.4:
            n = (sx, fy, sz)
        elif kind < 0.7:
            n = (sx * 1.3, fy, sz * 0.15)
        else:
            n = (sx * 0.25, fy, sz)
        pts = cut(pts, n, rng.uniform(*depth))
    return pts


class Blocks:
    """Many convex blocks in one mesh (one object, one material). Each block keeps its own `tone`
    (a face attribute the carved materials read), so neighbouring blocks never share a shade."""

    def __init__(self):
        self.bm = bmesh.new()
        self.tone = self.bm.faces.layers.float.new('tone')

    def add(self, points, tone):
        hb = hull(points)
        vmap = {v: self.bm.verts.new(v.co) for v in hb.verts}
        for f in hb.faces:
            nf = self.bm.faces.new([vmap[v] for v in f.verts])
            nf[self.tone] = max(0.0, min(1.0, tone))
        hb.free()

    def build(self, name, mat, layer, bevel=0.03):
        obj = S.obj_from_bmesh(name, self.bm, mat, layer, smooth=False)
        if bevel:
            mod = obj.modifiers.new('chamfer', 'BEVEL')
            mod.width = bevel
            mod.segments = 1
            mod.limit_method = 'ANGLE'
            mod.angle_limit = math.radians(30)
            mod.use_clamp_overlap = True
        return obj


def chisel_rock(name, rng, loc, size, mat, layer, cuts=9, parts=2, flat_top=False, taper=0.0, bevel=0.0):
    """A faceted boulder, spire or mesa: a main block plus smaller satellites, each trimmed by planes.
    `flat_top` keeps the top level; `taper` > 0 narrows the top (spires), < 0 the bottom (islands)."""
    b = Blocks()
    c = Vector(loc)
    for k in range(parts):
        s = Vector(size) * (1.0 if k == 0 else rng.uniform(0.45, 0.7))
        off = Vector((0, 0, 0)) if k == 0 else Vector((rng.uniform(-0.7, 0.7) * size[0],
                                                         rng.uniform(-0.4, 0.4) * size[1],
                                                         -rng.uniform(0.0, 0.4) * size[2]))
        pts = box_points(c + off - s, c + off + s)
        if taper:
            zs = 1.0 if taper > 0 else -1.0
            for sx in (-1, 1):
                pts = cut(pts, (sx, 0, zs * 0.55), abs(taper) * s.x * rng.uniform(0.7, 1.3))
            for sy in (-1, 1):
                pts = cut(pts, (0, sy, zs * 0.55), abs(taper) * s.y * rng.uniform(0.7, 1.3))
        for _ in range(cuts):
            n = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.8, 0.15 if flat_top else 0.8)))
            if n.length > 0.3:
                pts = cut(pts, n, rng.uniform(0.1, 0.32) * min(s) * 2)
        b.add(pts, rng.random())
    return b.build(name, mat, layer, bevel=bevel)


# Materials ---------------------------------------------------------------------------------------

FACE = ('#262C31', '#363D42')  # carved faces: lifted from the look's rock (#14181B, #21272B), which is so dark
                               # in linear light (under 1%) that the facets of a shadowed face all go black


def rock_material(look, finish):
    top = look['rock'][2]
    if finish == 'inked':
        return mats.inked('rock_ink', FACE[0], FACE[1], top)
    return mats.carved('rock_carved', FACE[0], FACE[1], top, lichen=look.get('lichen'))


def materials(look, finish='textured'):
    """`finish`: 'textured' (sculpted and textured) or 'inked' (hand-inked; lines from Freestyle)."""
    a, b, top = look['rock']
    c = look['crystal']
    hull_light, hk = look['hull_light']
    emit = c['emit'] * 0.42  # owner: crystals dim; each one flickers at its own level (glow 0.35..1.45)
    rock = rock_material(look, finish)
    return {
        'rock': rock,
        'rock_far': mats.rock('rock_far', a, b, top, top_amount=0.5, scale=0.06, bump=0.2),
        'crystal': mats.crystal_deep('crystal_d', c['base'], c['glow'], emit, c['edge']),
        'crystal_hang': mats.crystal_deep('crystal_hang_d', c['base'], c['glow'], emit, c['edge'], invert=True),
        'crystal_big': mats.crystal('crystal_big', c['base'], c['glow'], emit * 0.5, c['edge'], per_object=True),
        'crystal_dark': mats.crystal_deep('crystal_dark', '#061719', c['glow'], emit * 0.35, '#163F3C'),
        'hull': mats.hull('hull', look['hull'], scorch='#0E0D0C'),
        'hull_plate': mats.hull('hull_plate', '#5E6468', rough=0.55, metal=0.2, scorch='#151311'),
        'hull_dark': mats.hull('hull_dark', look['metal'], rough=0.6, metal=0.3, plate_var=0.15),
        'canopy': mats.glass('canopy', '#0B0F12', glow=hull_light, glow_strength=0.25),
        'giant': mats.surface('giant', '#1B1F22', rough=0.7, variation=0.12, scale=0.05),
        'mite': mats.surface('mite', '#17191B', rough=0.25, coat=0.8, variation=0.1, scale=40),
        'mite_glow': mats.emissive('mite_glow', c['glow'], 2.0),
        'root': mats.surface('root', '#211E1A', rough=0.8, variation=0.15, scale=20),
        'lamp': mats.emissive('lamp', hull_light, hk),
        'grate': mats.surface('grate', look['grate'], rough=0.4, metal=0.75, variation=0.1, wear='#8A8F92', scale=8),
        'metal': mats.surface('metal', look['metal'], rough=0.45, metal=0.7, variation=0.1, scale=8),
        'metal_dark': mats.surface('metal_dark', '#1C2024', rough=0.55, metal=0.6, variation=0.1, scale=8),
        'beacon': mats.emissive('beacon', hull_light, hk * 0.35),
    }


# Gameplay plane ----------------------------------------------------------------------------------

def platform(m, layer, seed=3):
    """The cliff ledge, designed. Four walkable top slabs (flat at z = 0, a worn and undercut lip, thin
    skewed joints) over five rows of stacked rock blocks that step back under the lip and step in
    toward the broken end on the right (an overhang above the chasm). Returns the object."""
    rng = random.Random(seed)
    b = Blocks()
    joints = [(-17.6, -17.6), (-13.12, -12.98), (-8.28, -8.44), (-3.56, -3.7)]
    ends = joints[1:] + [(0.98, 1.42)]
    g = 0.022
    for k, ((a0, a1), (b0, b1)) in enumerate(zip(joints, ends)):
        last = k == len(joints) - 1
        outline = [(a0 + g, LIP_Y + rng.uniform(-0.03, 0.03)), (b0 - g, LIP_Y + rng.uniform(-0.03, 0.03))]
        if last:
            outline.append((1.74, -0.55))  # the broken end: an angled fracture
        outline += [(b1 - g, BACK_Y), (a1 + g, BACK_Y)]
        pts = prism_points(outline, -0.46 + rng.uniform(-0.04, 0.04), 0.0)
        pts = cut(pts, (0, -1, 1), rng.uniform(0.04, 0.06))       # worn lip
        pts = cut(pts, (0, -1, -1.1), rng.uniform(0.1, 0.16))     # undercut: the lip overhangs
        for _ in range(2):                                         # tapered chips along the lip
            sx = rng.choice((-1, 1))
            pts = cut(pts, (sx * rng.uniform(0.5, 1.0), -1, rng.uniform(0.5, 1.0)), rng.uniform(0.06, 0.1))
        for sx in (-1, 1):                                         # broken front corners at the joints
            pts = cut(pts, (sx, -1, -0.2), rng.uniform(0.05, 0.12))
        if last:
            pts = cut(pts, (1, -0.3, 0.6), 0.16)
            pts = cut(pts, (1, -0.2, -0.8), 0.22)
        b.add(pts, 0.45 + rng.uniform(-0.12, 0.12))
    rows = [  # strata: (z top, z bottom, front y, right end x, tone band)
        (-0.46, -1.75, FACE_Y, 1.3, 0.3),
        (-1.75, -3.25, FACE_Y - 0.16, 0.55, 0.58),
        (-3.25, -5.05, FACE_Y - 0.06, -0.55, 0.22),
        (-5.05, -7.6, FACE_Y - 0.26, -1.6, 0.45),
    ]
    for zt, zb, fy, xe, band in rows:
        x = -17.6 - rng.uniform(0, 2.0)
        while x < xe - 0.6:
            x1 = min(x + rng.uniform(2.6, 5.0), xe)
            if xe - x1 < 1.4:
                x1 = xe
            end = x1 >= xe
            jut = rng.choice((0.0, 0.0, -0.18, 0.14))  # some masses stand forward, some sit back
            lo = (x - 0.3, fy + jut + rng.uniform(-0.1, 0.1), zb - rng.uniform(0.0, 0.12))
            hi = (x1 + (0.0 if end else 0.3), 1.4, zt - 0.02 - rng.uniform(0.0, 0.08))
            pts = box_points(lo, hi)
            pts = cut(pts, (0, -1, rng.uniform(-0.4, 0.4)), rng.uniform(0.05, 0.16))  # slanted face
            for sx in (-1, 1):                                                   # angled ends: masses
                if sx < 0 or not end:                                            # interlock, no gaps
                    pts = cut(pts, (sx, -rng.uniform(0.5, 1.0), rng.uniform(-0.5, 0.5)), rng.uniform(0.3, 0.6))
            for _ in range(rng.randint(1, 2)):  # planes that face the star (upper left) catch the key light
                pts = cut(pts, (-rng.uniform(0.4, 0.9), -rng.uniform(0.5, 0.9), rng.uniform(0.3, 0.7)),
                          rng.uniform(0.2, 0.45))
            pts = chips(rng, pts, rng.randint(3, 5), (0.12, 0.42))
            if end:
                pts = cut(pts, (1, -0.5, rng.uniform(-0.6, 0.6)), rng.uniform(0.3, 0.55))  # broken end
            b.add(pts, band + rng.uniform(-0.12, 0.12))
            x = x1
    return b.build('ledge', m['rock'], layer, bevel=0.03)


def island(m, layer, seed=5):
    """The floating island on the right (solid, walkable top at ISLAND_TOP): a top slab over rows of
    blocks that narrow downward to a hanging point, crystal roots below."""
    rng = random.Random(seed)
    b = Blocks()
    t = ISLAND_TOP
    pts = prism_points([(9.55, -1.62), (22.2, -1.66), (22.4, 1.5), (9.8, 1.5)], t - 0.5, t)
    pts = cut(pts, (0, -1, 1), 0.05)
    pts = cut(pts, (0, -1, -1.1), 0.14)
    pts = cut(pts, (-1, -0.4, 0.45), 0.22)
    pts = cut(pts, (-1, -0.3, -0.7), 0.3)
    b.add(pts, 0.45)
    rows = [(t - 0.5, t - 1.4, 9.9, 21.8), (t - 1.4, t - 2.35, 10.8, 20.6), (t - 2.35, t - 3.35, 12.0, 19.2),
            (t - 3.35, t - 4.45, 13.2, 17.9), (t - 4.45, t - 5.7, 14.4, 16.7)]
    for r, (zt, zb, x0, x1) in enumerate(rows):
        n = 3 if r < 2 else (2 if r < 4 else 1)
        xs = [x0 + (x1 - x0) * i / n for i in range(n + 1)]
        for i in range(n):
            lo = (xs[i] + 0.03, -1.42 + 0.16 * r + rng.uniform(-0.08, 0.08), zb)
            hi = (xs[i + 1] - 0.03, 1.3 - 0.15 * r, zt - 0.03)
            pts = box_points(lo, hi)
            for sx in (-1, 1):
                pts = cut(pts, (sx, rng.uniform(-0.4, 0.4), -0.8), rng.uniform(0.25, 0.55))  # narrowing
            pts = chips(rng, pts, 4, (0.1, 0.32))
            b.add(pts, 0.25 + 0.3 * rng.random())
    obj = b.build('island', m['rock'], layer, bevel=0.03)
    for k, (x, h) in enumerate(((12.6, 1.4), (14.6, 2.4), (16.0, 1.9), (17.8, 1.2))):
        S.crystal_cluster(f'island_hang{k}', rng, (x, 0.1, t - 3.6 - 0.35 * h + (0.9 if x > 17 else 0)), 4, h,
                          0.17 * h, 0.4, 0.35, m['crystal_hang'], layer, down=True)
    return obj


def beam(name, a, b, w, mat, layer, parent=None, h=None):
    """A square-section beam from `a` to `b`."""
    a, b = Vector(a), Vector(b)
    d = b - a
    rot = d.to_track_quat('Z', 'Y').to_euler()
    return S.box(name, (w, h or w, d.length), (a + b) / 2, mat, layer, parent, rot=tuple(rot), smooth=False)


def catwalk(m, layer, rng):
    """One-way platform: a Meridian survey catwalk on two Warren trusses, floating on an anti-gravity
    crystal. A teal light under the deck shows the crystal lighting the truss; the gold shard above
    throws a small warm pool on the deck (Gemini's notes)."""
    x0, x1 = CATWALK['x']
    z = CATWALK['z']
    xc, w = (x0 + x1) / 2, x1 - x0
    n = 24
    for i in range(n):
        x = x0 + 0.1 + (w - 0.2) * i / (n - 1)
        S.box('cw_slat', (0.05, 2.4, 0.04), (x, 0, z - 0.025), m['grate'], layer)
    for y in (-1.22, 1.22):
        S.box('cw_edge', (w, 0.08, 0.12), (xc, y, z - 0.06), m['metal'], layer, bevel=0.01)
    zb = z - 0.58
    panels = 6
    top = [x0 + 0.05 + (w - 0.1) * i / panels for i in range(panels + 1)]
    bottom = [(top[i] + top[i + 1]) / 2 for i in range(panels)]
    for y in (-1.22, 1.22):
        beam('cw_chord', (bottom[0], y, zb), (bottom[-1], y, zb), 0.07, m['metal'], layer)
        for i in range(panels):
            beam('cw_diag', (top[i], y, z - 0.1), (bottom[i], y, zb), 0.05, m['metal'], layer)
            beam('cw_diag', (bottom[i], y, zb), (top[i + 1], y, z - 0.1), 0.05, m['metal'], layer)
    for xb in bottom:
        beam('cw_cross', (xb, -1.22, zb), (xb, 1.22, zb), 0.045, m['metal_dark'], layer)
    for i in range(panels + 1):
        S.box('cw_post', (0.05, 0.05, 0.55), (top[i], 1.22, z + 0.27), m['metal'], layer)
    S.box('cw_toprail', (w - 0.1, 0.05, 0.05), (xc, 1.22, z + 0.55), m['metal'], layer)
    S.torus('cw_clamp', 0.36, 0.06, (xc, 0, zb - 0.2), m['metal'], layer)
    for xb in (bottom[2], bottom[3]):
        for y in (-1.22, 1.22):
            beam('cw_strut', (xb, y, zb), (xc + (xb - xc) * 0.2, y * 0.25, zb - 0.2), 0.04, m['metal_dark'], layer)
    S.crystal_cluster('cw_crystal', rng, (xc, 0, zb - 0.3), 3, 1.5, 0.32, 0.15, 0.2, m['crystal_hang'], layer,
                      down=True, glow=1.0)
    for name, at, color, energy, size in (('cw_glow', (xc, -0.3, zb - 0.9), '#3FE0C8', 55.0, 0.4),
                                          ('shard_glow', (SHARD[0], -0.4, SHARD[2] - 0.1), '#FFC24A', 22.0, 0.15)):
        light = bpy.data.lights.new(name, 'POINT')
        light.energy = energy
        light.color = stage.lin(color)
        light.shadow_soft_size = size
        obj = bpy.data.objects.new(name, light)
        stage.collection(layer).objects.link(obj)
        obj.location = at


def pylon(m, layer):
    """A chunky Meridian survey pylon (Gemini's note): a heavy footing and housing, a banded square mast
    with braces, a hooded head with one dim amber lamp, a cable to the ground. Behind the walk line."""
    x, y = PYLON
    S.box('py_foot', (1.15, 0.85, 0.2), (x, y, 0.09), m['metal_dark'], layer, bevel=0.02, smooth=False)
    S.box('py_base', (0.86, 0.64, 0.74), (x, y, 0.55), m['grate'], layer, bevel=0.03, smooth=False)
    S.box('py_panel', (0.56, 0.02, 0.4), (x, y - 0.325, 0.58), m['metal'], layer, bevel=0.006, smooth=False)
    S.box('py_mast', (0.27, 0.27, 1.7), (x, y, 1.75), m['metal'], layer, bevel=0.015, smooth=False)
    for k in range(3):
        S.box(f'py_band{k}', (0.34, 0.34, 0.07), (x, y, 1.25 + 0.45 * k), m['metal_dark'], layer, bevel=0.008,
              smooth=False)
    for sx in (-1, 1):
        beam('py_brace', (x + sx * 0.38, y - 0.24, 0.9), (x + sx * 0.12, y - 0.1, 1.6), 0.08, m['metal'], layer)
    S.box('py_head', (0.66, 0.48, 0.48), (x, y, 2.82), m['grate'], layer, bevel=0.03, smooth=False)
    S.box('py_hood', (0.78, 0.6, 0.08), (x, y, 3.1), m['metal_dark'], layer, bevel=0.012, smooth=False)
    S.box('py_lamp', (0.2, 0.03, 0.1), (x + 0.12, y - 0.25, 2.86), m['beacon'], layer)
    S.limb('py_antenna', (x - 0.22, y, 3.14), (x - 0.26, y, 3.75), 0.018, 0.01, m['metal'], layer, verts=8, subdiv=0)
    p = Vector((x + 0.43, y - 0.12, 0.36))
    for k, q in enumerate(((x + 0.55, y - 0.2, 0.12), (x + 0.85, y - 0.1, 0.02), (x + 1.3, y + 0.05, 0.02))):
        S.limb(f'py_cable{k}', p, q, 0.022, 0.022, m['metal_dark'], layer, verts=8, subdiv=0)
        p = Vector(q)


def hull_plate(name, rng, at, size, yaw, tilt, mat, layer, curve=0.35):
    """A torn panel of the Lantern's hull half buried in the ground (Gemini's note): a curved plate
    with a ragged top edge, thickness and chamfered rims."""
    nx, nz = 12, 8
    bm = bmesh.new()
    vs = {}
    tops = [1.0 - 0.55 * i / nx + (rng.uniform(-0.05, 0.05) if 0 < i < nx else 0.0) for i in range(nx + 1)]
    for i in range(nx + 1):  # torn diagonally: one corner ripped away along a slightly uneven line
        for j in range(nz + 1):
            u = i / nx - 0.5
            vs[i, j] = bm.verts.new((u * size[0], -curve * (u * 2) ** 2 * 0.25, j / nz * size[1] * tops[i]))
    for i in range(nx):
        for j in range(nz):
            bm.faces.new((vs[i, j], vs[i + 1, j], vs[i + 1, j + 1], vs[i, j + 1]))
    obj = S.obj_from_bmesh(name, bm, mat, layer, smooth=True)
    so = obj.modifiers.new('thick', 'SOLIDIFY')
    so.thickness = 0.05
    bev = obj.modifiers.new('rim', 'BEVEL')
    bev.width = 0.012
    bev.limit_method = 'ANGLE'
    obj.rotation_euler = (math.radians(tilt), 0.0, math.radians(yaw))
    obj.location = at
    rib = S.box(name + '_rib', (size[0] * 0.96, 0.07, 0.09), (0, -0.04, size[1] * 0.12), mat, layer, None,
                bevel=0.012, smooth=False)
    rib.parent = obj
    rib.matrix_parent_inverse.identity()
    return obj


def roots(m, layer, rng, count=7):
    """Thin dark roots hanging from under the lip (life at the edges, never on the walk line)."""
    for k in range(count):
        p = Vector((rng.uniform(-16.0, 0.4), LIP_Y + 0.14, -0.4))
        r = 0.022
        length = rng.uniform(0.5, 1.3)
        curl = rng.uniform(-0.25, 0.25)
        for seg in range(5):
            q = p + Vector((curl * 0.2 * (seg + 1) * rng.uniform(0.6, 1.2), -0.02, -length / 5))
            S.limb(f'root{k}_{seg}', p, q, r, r * 0.75, m['root'], layer, verts=6, subdiv=0)
            p, r = q, r * 0.75


def behind_rocks(m, layer, seed=43):
    """Big chiselled rocks behind the walk line: they rise from below behind the ledge and frame it."""
    rng = random.Random(seed)
    b = Blocks()
    for x0, x1, y0, y1, ztop in ((-16.4, -13.7, 2.5, 4.2, 2.4), (-13.5, -12.3, 2.9, 4.4, 1.25),
                                 (-1.2, 0.5, 2.4, 3.7, 1.8), (0.6, 1.7, 2.7, 3.9, 0.95), (19.2, 21.4, 2.3, 3.7, 0.9)):
        pts = box_points((x0, y0, -7.0), (x1, y1, ztop))
        for sx in (-1, 1):  # a peaked, broken top (never a flat 'tombstone')
            pts = cut(pts, (sx * rng.uniform(0.6, 1.0), rng.uniform(-0.4, 0.2), 0.8), rng.uniform(0.35, 0.75))
        pts = chips(rng, pts, 6, (0.15, 0.5))
        b.add(pts, rng.uniform(0.15, 0.45))
    return b.build('behind_rocks', m['rock'], layer, bevel=0.03)


def sky_fill(layer, energy=1.4):
    """A weak cool fill from the open sky in front and to the left, for the gameplay plane only: the
    cliff face sits in the star's shadow, and without it every facet goes the same black (B0 read
    better because its noise caught the ambient light). A sun lamp in the layer's own collection lights
    only that layer's render."""
    sun = bpy.data.lights.new(layer + '_sky_fill', 'SUN')
    sun.energy = energy
    sun.color = stage.lin('#4F7F90')
    sun.angle = math.radians(40)
    obj = bpy.data.objects.new(layer + '_sky_fill', sun)
    stage.collection(layer).objects.link(obj)
    obj.rotation_euler = Vector((0.45, 0.8, -0.4)).normalized().to_track_quat('-Z', 'Y').to_euler()


def play_layer(m, layer, seed=11):
    rng = random.Random(seed)
    sky_fill(layer)
    ledge = platform(m, layer)
    island(m, layer)
    behind_rocks(m, layer)
    roots(m, layer, random.Random(seed + 3))
    catwalk(m, layer, rng)
    pylon(m, layer)
    hull_plate('hull_plate0', random.Random(seed + 5), (-6.9, 1.25, -0.3), (2.2, 1.3), 14, -24, m['hull_plate'], layer)
    hull_plate('hull_plate1', random.Random(seed + 6), (-14.3, 1.35, -0.1), (1.0, 0.7), -22, -18, m['hull_plate'], layer)
    hull_plate('hull_plate2', random.Random(seed + 7), (19.6, 1.2, ISLAND_TOP - 0.1), (0.9, 0.6), 8, -34, m['hull_plate'],
               layer)
    for k, (x, y, h) in enumerate(((-14.9, 1.15, 2.2), (-9.4, 1.35, 1.3), (0.2, 1.25, 2.0), (17.6, 0.9, 1.8))):
        z = 0.0 if x < 5 else ISLAND_TOP
        S.crystal_cluster(f'ledge_cr{k}', rng, (x, y, z), 7, h, 0.12 * h, 0.5, 0.42, m['crystal'], layer, tip=0.22)
    for k, (x, z, h) in enumerate(((-6.3, -2.42, 0.8), (-12.6, -3.55, 1.0))):
        S.crystal_cluster(f'face_cr{k}', rng, (x, FACE_Y - 0.25, z), 3, h, 0.2 * h, 0.2, 0.3, m['crystal'], layer)
    return ledge


def front_layer(m, layer, seed=41):
    """Rocks and crystal shards in front of the walk line (owner: "big rocks and shards in front of
    Kes too"). Dark and sparse; below the walk line except the monolith at the left frame edge, so they
    never hide Kes's path, a landing, a pickup or an enemy. Comp darkens them and fades them to about
    50% where they overlap a character (Art Bible rule 5)."""
    rng = random.Random(seed)
    b = Blocks()
    pts = box_points((-17.3, -6.4, -9.0), (-14.6, -4.6, screen_z(0.65, -5.5)))
    pts = cut(pts, (1, -0.25, 0.85), 0.95)
    pts = cut(pts, (-0.6, -0.3, 1), 0.35)
    pts = chips(rng, pts, 6, (0.15, 0.5))
    b.add(pts, 0.3)
    for x, w, top in ((-12.2, 2.4, -4.35), (-6.0, 3.0, -4.7), (1.6, 2.2, -4.45), (6.4, 3.2, -4.8), (12.6, 2.8, -4.3)):
        pts = box_points((x - w / 2, -5.8, -10.0), (x + w / 2, -4.2, screen_z(top, -5.0)))
        for sx in (-1, 1):
            pts = cut(pts, (sx * rng.uniform(0.5, 1.0), -0.3, 0.9), rng.uniform(0.4, 0.9))
        pts = chips(rng, pts, 6, (0.15, 0.5))
        b.add(pts, rng.uniform(0.2, 0.5))
    pts = box_points((2.4, -5.6, -9.0), (3.8, -4.4, screen_z(-2.5, -5.0)))
    pts = cut(pts, (0.8, -0.3, 1), 0.75)
    pts = cut(pts, (-1, -0.2, 0.55), 0.5)
    b.add(chips(rng, pts, 5, (0.12, 0.35)), 0.35)
    b.build('front_rocks', m['rock'], layer, bevel=0.035)
    for name, x, top, h in (('front_cr0', -9.5, -1.9, 7.2), ('front_cr1', 9.8, -1.6, 8.0)):
        base_z = screen_z(top, -5.2) - h
        S.crystal_cluster(name, rng, (x, -5.2, base_z), 4, h, 0.09 * h, 0.5, 0.3, m['crystal_dark'], layer, tip=0.18)


# Scenery (faceted, so the far world matches the designed foreground) -----------------------------

def crystal_tree(name, rng, base, height, m, layer):
    S.crystal_cluster(name, rng, base, rng.randint(6, 11), height, height * 0.05, height * 0.12, 0.42,
                      m['crystal_big'], layer, tip=0.2)
    chisel_rock(name + '_root', rng, (base[0], base[1], base[2] - height * 0.04),
                (height * 0.16, height * 0.12, height * 0.08), m['rock_far'], layer, cuts=7, parts=1)


def floating_island(name, rng, loc, size, m, layer):
    chisel_rock(name, rng, loc, size, m['rock_far'], layer, cuts=8, parts=2, flat_top=True, taper=-0.6)
    top_z = loc[2] + size[2]
    for k in range(3):
        x = loc[0] + rng.uniform(-0.6, 0.6) * size[0]
        S.crystal_cluster(f'{name}_cr{k}', rng, (x, loc[1], top_z), 4, size[2] * rng.uniform(1.2, 2.2),
                          size[2] * 0.18, size[0] * 0.2, 0.4, m['crystal_big'], layer)
    S.crystal_cluster(f'{name}_hang', rng, (loc[0], loc[1], loc[2] - size[2] * 1.2), 4, size[2] * 1.4,
                      size[2] * 0.2, size[0] * 0.25, 0.3, m['crystal_hang'], layer, down=True)


def scenery(m, seed=21):
    """The same composition as kepler.scenery, rebuilt with faceted rocks."""
    import kepler
    rng = random.Random(seed)
    crystal_tree('near_tree0', rng, (-33, 32, -16), 26, m, 'near')
    crystal_tree('near_tree1', rng, (-17, 40, -22), 22, m, 'near')
    chisel_rock('near_pillar', rng, (31, 36, -12), (4.6, 4.4, 17), m['rock_far'], 'near', cuts=12, parts=3,
                taper=0.25)
    S.crystal_cluster('near_pillar_cr', rng, (30.5, 35.5, 4.0), 7, 8, 0.45, 2.0, 0.45, m['crystal_big'], 'near',
                      tip=0.22)
    for k in range(60):
        x, y = rng.uniform(-150, 150), rng.uniform(70, 170)
        if 2 < x < 60 and y < 178:
            continue
        h = rng.uniform(7, 22) * (1.0 + y / 400)
        crystal_tree(f'mid_tree{k}', rng, (x, y, -30 + rng.uniform(-6, 6)), h, m, 'mid')
    for k in range(14):
        x, y = rng.uniform(-150, 150), rng.uniform(80, 180)
        if 2 < x < 60 and y < 178:
            continue
        h = rng.uniform(22, 48)
        r = h * rng.uniform(0.12, 0.2)
        chisel_rock(f'mid_spire{k}', rng, (x, y, -34 + h * 0.5), (r, r * 0.8, h * 0.55), m['rock_far'], 'mid',
                    cuts=8, parts=2, taper=0.5)
        S.crystal_cluster(f'mid_spire_cr{k}', rng, (x, y - r * 0.3, -34 + h * 1.0), 5, h * 0.3, h * 0.025,
                          r * 0.6, 0.45, m['crystal_big'], 'mid', tip=0.22)
    chisel_rock('wreck_mound', rng, (kepler.WRECK[0] - 2, kepler.WRECK[1] + 1, -22.0), (30, 20, 6), m['rock_far'],
                'mid', cuts=10, parts=3, flat_top=True)
    kepler.lantern_wreck(m, 'mid', kepler.WRECK)
    fire = bpy.data.lights.new('wreck_fire', 'POINT')
    fire.energy = 9000
    fire.color = stage.lin('#FF9A4A')
    fire.shadow_soft_size = 1.5
    fire_obj = bpy.data.objects.new('wreck_fire', fire)
    stage.collection('mid').objects.link(fire_obj)
    fire_obj.location = Vector(kepler.WRECK_BREAK) + Vector((0, -3.0, 1.5))
    floating_island('mid_float0', rng, (-50, 150, 21), (10, 7, 3.6), m, 'mid')
    floating_island('mid_float1', rng, (88, 170, 52), (8, 6, 3.2), m, 'mid')
    for k, (x, y, w, h) in enumerate(((-420, 760, 230, 160), (-170, 820, 160, 110), (260, 780, 260, 190),
                                      (520, 700, 160, 120), (40, 900, 200, 80))):
        chisel_rock(f'mesa{k}', rng, (x, y, -60 + h * 0.15), (w, 60, h * 0.6), m['rock_far'], 'far', cuts=12,
                    parts=3, flat_top=True)
    for k, (x, y, h) in enumerate(((-300, 560, 210), (-215, 600, 150), (175, 620, 190), (330, 520, 130))):
        S.crystal_cluster(f'spire{k}', rng, (x, y, -70), 6, h, h * 0.07, h * 0.12, 0.3, m['crystal_big'], 'far')
    for k, (x, y, z, s) in enumerate(((60, 520, 130, 18), (190, 470, 175, 14), (330, 640, 105, 22))):
        floating_island(f'far_float{k}', rng, (x, y, z), (s, s * 0.7, s * 0.4), m, 'far')
    kepler.watcher(m, 'giant', kepler.WATCHER, s=1.4)


def foreground(m, seed=31):
    """Dark framing shapes close to the camera (blurred and darkened in comp), now faceted."""
    rng = random.Random(seed)
    chisel_rock('fg_rock', rng, (-5.6, -22.5, 0.0), (2.4, 1.2, 1.8), m['rock'], 'fore', cuts=9, parts=2)
    S.crystal_cluster('fg_cr', rng, (-4.6, -22.2, 1.4), 4, 2.4, 0.3, 0.6, 0.5, m['crystal_dark'], 'fore')
    S.crystal_cluster('fg_hang', rng, (6.2, -21.5, 8.6), 4, 2.6, 0.32, 0.6, 0.35, m['crystal_dark'], 'fore',
                      down=True)
    chisel_rock('fg_hang_rock', rng, (6.6, -21.5, 9.3), (1.9, 1.1, 0.9), m['rock'], 'fore', cuts=8, parts=1)


# The burst event ---------------------------------------------------------------------------------

def burst_crystal(m, layer, stage_name, seed=8, at=(0.0, 0.0, 0.0)):
    """One crystal cluster at a stage of the burst event (owner: dim, random flicker, then a blast that
    leaves the top open and cracked). Stages: 'whole' (intact), 'broken' (the tip gone: a jagged open
    rim with a dark hollow, cracks down the sides). Returns (main crystal object, tip points for the
    fragments). Glow and crack levels are set per frame by the caller (object properties)."""
    rng = random.Random(seed)
    base = Vector(at)
    h, r, sides = 1.9, 0.26, 6
    radii = [r * (1.0 + rng.uniform(-0.15, 0.15)) for _ in range(sides)]
    shoulder = h * 0.7
    break_z = h * 0.52
    n2 = sides * 2

    def rad(k):
        return radii[k // 2] if k % 2 == 0 else (radii[k // 2] + radii[(k // 2 + 1) % sides]) / 2

    def at_ring(k, scale, z):
        a = math.tau * k / n2
        return base + Vector((rad(k) * scale * math.cos(a), rad(k) * scale * math.sin(a), z))

    bm = bmesh.new()
    ring0 = [bm.verts.new(at_ring(k, 0.8, -0.15)) for k in range(n2)]
    if stage_name == 'whole':
        ring1 = [bm.verts.new(at_ring(k, 1.0, shoulder)) for k in range(n2)]
        apex = bm.verts.new(base + Vector((0.02, -0.01, h)))
        for k in range(n2):
            n = (k + 1) % n2
            bm.faces.new((ring0[k], ring0[n], ring1[n], ring1[k]))
            bm.faces.new((ring1[k], ring1[n], apex))
    else:
        # The open top: a jagged rim at irregular heights, an inner wall going down into a dark hollow.
        mid = [bm.verts.new(at_ring(k, 0.93, break_z * 0.45)) for k in range(n2)]
        zs = [break_z + rng.uniform(-0.2, 0.24) * (1.0 if k % 2 else 0.45) for k in range(n2)]
        rim = [bm.verts.new(at_ring(k, 0.97, zs[k])) for k in range(n2)]
        inner = [bm.verts.new(at_ring(k, 0.6, zs[k] - rng.uniform(0.05, 0.14))) for k in range(n2)]
        floor = bm.verts.new(base + Vector((0, 0, break_z - 0.4)))
        for k in range(n2):
            n = (k + 1) % n2
            bm.faces.new((ring0[k], ring0[n], mid[n], mid[k]))
            bm.faces.new((mid[k], mid[n], rim[n], rim[k]))
            bm.faces.new((rim[k], rim[n], inner[n], inner[k]))
            bm.faces.new((inner[k], inner[n], floor))
    bm.faces.new(list(reversed(ring0)))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    obj = S.obj_from_bmesh('burst_main', bm, m['crystal'], layer)
    obj['glow'] = 0.6
    obj['crack'] = 0.0
    # Two small neighbours that keep flickering on their own timers.
    for k, (dx, hh) in enumerate(((-0.42, 0.9), (0.38, 0.7))):
        S.crystal_cluster(f'burst_side{k}', rng, base + Vector((dx, 0.12, -0.05)), 2, hh, 0.12, 0.08, 0.35,
                          m['crystal'], layer, glow=0.6)
    tip_pts = [base + Vector((0, 0, break_z + (h - break_z) * f)) for f in (0.15, 0.45, 0.75)]
    return obj, tip_pts


def fragments(m, layer, rng, origin, t, count=11):
    """Shards of the crystal tip `t` seconds after the burst (ballistic, spinning; deterministic)."""
    out = []
    for k in range(count):
        a = rng.uniform(0, math.tau)
        up = rng.uniform(0.6, 1.4)
        v = Vector((math.cos(a) * rng.uniform(0.6, 1.6), math.sin(a) * rng.uniform(0.3, 0.9), up * 2.4))
        p = Vector(origin) + v * t + Vector((0, 0, -4.9 * t * t))
        size = rng.uniform(0.05, 0.13)
        bm = bmesh.new()
        S.add_crystal(bm, rng, (0, 0, 0), size * 2.2, size * 0.6, sides=4, tip=0.5, irregular=0.3)
        obj = S.obj_from_bmesh(f'frag{k}', bm, m['crystal'], layer)
        obj.location = p
        obj.rotation_euler = (rng.uniform(0, 6) + t * 9, rng.uniform(0, 6) + t * 7, rng.uniform(0, 6))
        obj['glow'] = 1.4
        out.append(obj)
    return out


def ink_collection(objects):
    """A collection (not in the scene) holding the objects that get Freestyle ink lines."""
    coll = bpy.data.collections.get('ink') or bpy.data.collections.new('ink')
    for o in objects:
        if o.name not in coll.objects:
            coll.objects.link(o)
    return coll


def setup_ink(coll, thickness=3.0, color='#06080A'):
    """Freestyle ink lines (hand-drawn finish): silhouettes, borders and corners sharper than 125
    degrees, on `coll` only; tapered at both ends, slightly uneven, with a small hand wobble. CPU-only,
    so it renders headless (Grease Pencil Line Art needs a GPU context this machine lacks)."""
    scene = bpy.context.scene
    scene.render.line_thickness_mode = 'ABSOLUTE'
    fs = bpy.context.view_layer.freestyle_settings
    fs.mode = 'EDITOR'
    fs.crease_angle = math.radians(125)
    ls = fs.linesets[0] if len(fs.linesets) else fs.linesets.new('ink')
    ls.select_by_visibility = True
    ls.select_by_edge_types = True
    ls.select_by_collection = True
    ls.collection = coll
    ls.select_silhouette = True
    ls.select_border = True
    ls.select_crease = True
    ls.select_external_contour = True
    style = ls.linestyle or bpy.data.linestyles.new('ink')
    ls.linestyle = style
    style.color = stage.lin(color)
    style.thickness = thickness
    style.chaining = 'PLAIN'
    taper = style.thickness_modifiers.new('taper', 'ALONG_STROKE')
    taper.mapping = 'CURVE'
    curve = taper.curve
    pts = curve.curves[0].points
    pts[0].location = (0.0, 0.35)
    pts[-1].location = (1.0, 0.35)
    pts.new(0.5, 1.0)
    curve.update()
    taper.blend = 'MULTIPLY'
    noise = style.thickness_modifiers.new('uneven', 'NOISE')
    noise.amplitude = thickness * 0.35
    noise.period = 30
    wobble = style.geometry_modifiers.new('hand', 'PERLIN_NOISE_1D')
    wobble.frequency = 8.0
    wobble.amplitude = 1.2
    return ls


def set_ink(on):
    bpy.context.scene.render.use_freestyle = on
