"""Craft pass (Step 2 in docs/ROADMAP.md): the gameplay plane of Kepler-186f, real, broken and dark.

The owner's notes, in order:
- v2: the chiselled, designed platform looked like an animated film; the previous (B0/B1a) platform was
  better. The ledge is the B1a swept profile again (relief, strata, a crumbling lip with bites out of it,
  rubble below), with no gravel on the walk top and no crack network on the face; mites crawl on the
  face, roots hang under the lip, huge rocks stand behind; rocks and shards stand in front, a few
  overlapping the edge (comp fades them over characters, Art Bible rule 5).
- v3: a crack web over the whole top reads as a pattern. Instead, three deep fractures carved into the
  geometry, each with a few branches, opening toward the lip and running on down the face
  (`FRACTURES`; the mesh carries a `fracture` attribute that `mats.rock_fractured` darkens). The stone
  is cold charcoal (Inside, Little Nightmares, Limbo, Dread), not warm brown.
Kept: the truss catwalk, the chunky pylon, the Lantern hull plates, dim crystals with depth, the burst.
The background is B1a's (kepler.scenery); the fog between layers is in comp (craft_pass.py).

Everything is seeded and deterministic (random.Random, no Python hash).
"""

import math
import random

import bmesh
import bpy
from mathutils import Vector

from studio import mats, shapes as S, stage

import kepler

ISLAND_TOP = -0.9
CATWALK = {'x': (3.4, 7.6), 'z': 2.3}
SHARD = (5.5, 0.0, 3.4)
PYLON = (-11.6, 0.95)
LIP_Y = -1.76     # front edge of the ledge (camera side)
TILT = 10.0       # gameplay camera pitch (style_test.TILT)
ROCK = ('#0C1116', '#131A21', '#222B34')  # cold charcoal faces and a darker cool top (owner, v3)

# Three deep fractures, hand-placed away from Kes's spot (x = -4). 'top': a polyline (x, y) from the back
# of the walk top to the lip, opening as it goes; 'face': its continuation (x, z) down the cliff face;
# 'branches': short side cracks on the top. The second one runs under a buried hull plate (the crash).
FRACTURES = [
    {'top': [(-13.6, 1.55), (-13.35, 0.9), (-13.05, 0.25), (-13.2, -0.55), (-12.85, -1.2), (-12.95, -1.7)],
     'face': [(-12.95, 0.05), (-12.75, -0.6), (-13.1, -1.3), (-12.9, -2.1), (-13.25, -2.8)],
     'branches': [[(-13.1, 0.3), (-12.5, -0.05), (-11.95, -0.2)], [(-13.2, -0.5), (-13.8, -0.95), (-14.2, -1.05)]]},
    {'top': [(-7.7, 1.6), (-7.35, 0.85), (-7.5, 0.15), (-7.05, -0.6), (-6.85, -1.15), (-6.95, -1.7)],
     'face': [(-6.95, 0.05), (-7.15, -0.7), (-6.8, -1.5), (-7.0, -2.4)],
     'branches': [[(-7.45, 0.2), (-8.2, -0.25), (-8.6, -0.3)], [(-7.0, -0.65), (-6.3, -0.95)],
                  [(-7.4, 1.0), (-6.9, 1.35)]]},
    {'top': [(-1.9, 1.5), (-1.55, 0.7), (-1.7, -0.1), (-1.3, -0.85), (-1.4, -1.7)],
     'face': [(-1.4, 0.05), (-1.2, -0.8), (-1.5, -1.6), (-1.3, -2.2)],
     'branches': [[(-1.65, 0.0), (-0.9, 0.35), (-0.4, 0.4)]]},
]


def screen_z(z_screen, y):
    """World z that puts a point at depth `y` at screen height `z_screen` (metres above the ledge top,
    as the tilted orthographic gameplay camera sees it)."""
    t = math.radians(TILT)
    return (z_screen - y * math.sin(t)) / math.cos(t)


# Materials ---------------------------------------------------------------------------------------

def materials(look):
    a, b, top = look['rock']
    c = look['crystal']
    hull_light, hk = look['hull_light']
    emit = c['emit'] * 0.42  # owner: crystals dim; each one flickers at its own level (glow 0.35..1.45)
    rock = mats.rock_fractured('rock_fractured', *ROCK, lichen='#16262A')
    return {
        'rock': rock,
        'rock_plain': mats.rock('rock_plain', *ROCK),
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
        'titan': mats.surface('titan', '#0B0D10', rough=0.9, variation=0.15, scale=0.2),
        'rust': mats.surface('rust', '#3B2A22', rough=0.85, metal=0.35, variation=0.2, scale=30),
        'metal_dark': mats.surface('metal_dark', '#1C2024', rough=0.55, metal=0.6, variation=0.1, scale=8),
        'beacon': mats.emissive('beacon', hull_light, hk * 0.35),
    }


# Gameplay plane ----------------------------------------------------------------------------------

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


def _polyline(p, pts):
    """(distance from p to the polyline, position along it 0..1) in 2D."""
    total = sum(math.dist(pts[k], pts[k + 1]) for k in range(len(pts) - 1))
    best, at, run = 1e9, 0.0, 0.0
    for k in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[k], pts[k + 1]
        dx, dy = bx - ax, by - ay
        seg = math.hypot(dx, dy)
        t = max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (seg * seg)))
        d = math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy)
        if d < best:
            best, at = d, (run + t * seg) / total
        run += seg
    return best, at


def fracture(p, on_face):
    """(mask 0..1, depth in metres) of the deep fractures at 2D point p: (x, y) on the top, (x, z) on the
    face. Main cracks open toward the lip (wider and deeper), branches taper to nothing."""
    mask, depth = 0.0, 0.0
    for f in FRACTURES:
        lines = [(f['face'], 0.15, 0.05, 0.26, 0.08)] if on_face else (
            [(f['top'], 0.05, 0.16, 0.06, 0.22)] + [(b, 0.07, 0.0, 0.09, 0.0) for b in f['branches']])
        for pts, w0, w1, d0, d1 in lines:
            if abs(p[0] - pts[0][0]) > 3.0:
                continue
            d, t = _polyline(p, pts)
            w = w0 + (w1 - w0) * t
            if w <= 0.004 or d >= w:
                continue
            k = (1.0 - d / w) ** 0.6
            if k > mask:
                mask, depth = k, (d0 + (d1 - d0) * t) * k
    return mask, depth


def _bands(rng, z0, z1, lo, hi):
    """Random strata: [(z_top, z_bottom, protrusion, lean)] from z0 down to z1."""
    out, z = [], z0
    while z > z1:
        t = rng.uniform(lo, hi)
        out.append((z, z - t, rng.uniform(-0.2, 0.1), rng.uniform(0.0, 0.12)))
        z -= t
    return out


def _segments(rng, x0, x1, lo, hi):
    out, x = [], x0
    while x < x1:
        w = rng.uniform(lo, hi)
        out.append((x, x + w, rng.uniform(-0.07, 0.07), rng.uniform(-0.05, 0.05)))
        x += w
    return out


def ridged(p, seed, scale):
    """Ridged noise in 0..1: sharp creases, not round lumps (rock fractures instead of clay)."""
    return (1.0 - abs(S.fbm(p, seed, 3, scale))) ** 3


def ledge(m, layer, seed=1):
    """The cliff ledge (owner: real and broken, like Inside, Little Nightmares, Limbo, Dread; never smooth
    clay). A flat walk top ending in a crisp, chipped corner (bites broken out of it), over a face of
    stacked strata: each band juts out or sits back with a sharp horizontal ledge, is split into blocks by
    vertical joints, and carries ridged fracture detail and fine grit. Flat shading on a dense mesh, so
    every crease stays crisp. Three deep fractures are carved in (FRACTURES)."""
    rng = random.Random(seed + 40)
    bites = [(rng.uniform(-16.5, 0.8), rng.uniform(0.25, 0.75), rng.uniform(0.12, 0.34)) for _ in range(10)]
    bands = _bands(random.Random(seed + 41), -0.05, -10.0, 0.22, 0.75)
    blocks = [_segments(random.Random(seed + 50 + k), kepler.LEDGE_X[0] - 1, kepler.LEDGE_X[1] + 1, 0.8, 3.0)
              for k in range(len(bands))]

    def bite(x):
        jag = 0.55 + 0.45 * abs(S.fbm((x * 2.6, 0, 0), seed + 9, 3, 1.0))
        return jag * sum(d * math.exp(-((x - c) / w) ** 2) for c, w, d in bites)

    profile = [(1.7 - k * 0.05, 0.0) for k in range(67)]          # the walk top, to y = -1.6
    profile += [(-1.66, -0.03)]                                    # a crisp corner, barely chamfered
    profile += [(-1.68 - 0.005 * k, -0.06 - 0.05 * k) for k in range(199)]  # the face, a row every 5 cm
    masks = []

    def displace(x, y, z, j):
        out = _displace(x, y, z)
        k, dd = fracture((x, y) if z >= -0.001 else (x, z), z < -0.001)
        masks.append(k)
        return out + (Vector((0, 0, -dd)) if z >= -0.001 else Vector((0, dd, 0)))

    def _displace(x, y, z):
        if z >= -0.001:
            edge = max(0.0, (-1.05 - y) / 0.55)
            relief = 0.012 * S.fbm((x * 0.7, y * 0.7, 0), seed, 3, 1.0) - 0.012 * ridged((x * 3, y * 3, 0), seed + 7, 1.0)
            crumble = edge * (0.1 * ridged((x * 2.2, y, 0), seed + 5, 1.0) + 0.8 * bite(x) * edge)
            return Vector((0, 0, relief - crumble - 0.004 * S.fbm((x * 25, y * 25, 0), seed + 8, 2, 1.0)))
        for k, (zt, zb, jut, lean) in enumerate(bands):
            if zb <= z <= zt + 1e-6:
                break
        f = (zt - z) / max(1e-6, zt - zb)  # 0 at the band's top, 1 at its bottom
        seg = next((s_ for s_ in blocks[k] if s_[0] <= x < s_[1]), (0, 1, 0.0, 0.0))
        u = (x - seg[0]) / max(1e-6, seg[1] - seg[0])
        y_off = jut + lean * f + seg[2] + seg[3] * u                  # band and block: sharp ledges and joints
        y_off -= 0.07 * ridged((x * 1.1, z * 1.6, 0), seed + 3, 1.0)  # fracture creases
        y_off += 0.05 * S.fbm((x * 0.25, z * 0.3, 0), seed + 1, 3, 1.0)
        y_off += 0.008 * S.fbm((x * 20, z * 20, 0), seed + 6, 2, 1.0)  # grit
        out = Vector((0, -y_off, 0.0))
        if z > -0.8:  # the bites: the lip recedes and drops where a chunk broke away
            k2 = bite(x) * (1.0 + z / 0.8)
            out += Vector((0, 0.9 * k2, -0.3 * k2))
        return out

    def end(z):
        return (-0.22 * max(0.0, -z) ** 0.8 + 0.5 * S.fbm((0, 0, z * 1.3), seed + 4, 4, 1.0)
                + 0.25 * ridged((0, 0, z * 3.0), seed + 6, 1.0))

    obj = S.sweep('ledge', profile, kepler.LEDGE_X[0], kepler.LEDGE_X[1], 760, m['rock'], layer, displace, end,
                  smooth=False)
    attr = obj.data.attributes.new('fracture', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', masks)
    return obj, bites


def crag(name, rng, loc, size, mat, layer, cuts=4, subdiv=5, seed=0.0, top=None, bottom_stretch=1.0):
    """A real rock, not clay: a displaced icosphere with ridged creases, trimmed by a few flat fracture
    planes (points beyond a plane are pressed onto it, so broken faces are flat with crisp edges), flat
    shaded. `top` flattens a walkable top; `bottom_stretch` pulls the underside into a hanging point."""
    planes = []
    for _ in range(cuts):
        d = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.7, 0.7)))
        if d.length > 0.2:
            planes.append((d.normalized(), rng.uniform(0.74, 0.92)))
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        p = v.co.copy()
        p *= 1.0 + 0.22 * S.fbm(p, seed, 4, 0.9) + 0.1 * ridged(p * 2.0, seed + 3, 1.0) + 0.012 * S.fbm(p * 18, seed + 5,
                                                                                                         2, 1.0)
        for d, off in planes:
            dist = p.dot(d) - off
            if dist > 0:  # onto the fracture plane, with a little roughness left (a break, not a cut)
                p -= d * (dist - 0.025 * abs(S.fbm(p * 6.0, seed + 7, 3, 1.0)))
        if top is not None and p.z > top:
            p.z = top + (p.z - top) * 0.04
        if p.z < 0:
            p.z *= bottom_stretch
        v.co = Vector((p.x * size[0], p.y * size[1], p.z * size[2])) + Vector(loc)
    return S.obj_from_bmesh(name, bm, mat, layer)


def rubble(m, layer, rng, bites):
    """The crumbling corner where the ledge breaks off, and broken chunks on the face's ledges below the
    bites in the lip (never on the walk top)."""
    for k, (x, y, z, r) in enumerate(((1.25, -1.2, -0.12, 0.38), (1.55, -0.3, -0.2, 0.3), (0.85, -1.45, -0.05, 0.22),
                                      (1.4, 0.7, -0.1, 0.26))):
        crag(f'rubble{k}', rng, (x, y, z), (r * 1.3, r, r * 0.8), m['rock_plain'], layer, subdiv=4, seed=80.0 + k)
    for k, (c, w, d) in enumerate(bites):
        if d < 0.2:
            continue
        r = 0.12 + 0.35 * d
        crag(f'chunk{k}', rng, (c + rng.uniform(-0.3, 0.3), -1.95, -0.8 - rng.uniform(0.0, 1.4)),
             (r * 1.3, r, r * 0.8), m['rock_plain'], layer, subdiv=4, seed=90.0 + k)


def boulders(m, layer, rng):
    """Huge rocks behind the walk line: they rise from beyond the ledge's back edge and frame it."""
    for k, (x, y, z, sx, sy, sz) in enumerate(((-15.6, 2.9, 0.2, 2.3, 1.5, 2.2), (-12.9, 3.4, -0.4, 1.3, 1.1, 1.5),
                                               (-0.7, 2.8, -0.2, 1.6, 1.2, 1.9), (1.2, 3.3, -0.6, 1.1, 0.9, 1.2),
                                               (20.0, 2.6, -1.5, 1.8, 1.3, 1.6))):
        crag(f'boulder{k}', rng, (x, y, z), (sx, sy, sz), m['rock_plain'], layer, cuts=5, seed=110.0 + k)


def island(m, layer, rng):
    """The floating island on the right (solid, walkable top at ISLAND_TOP), hanging crystal roots."""
    crag('island', rng, (15.6, 0.0, ISLAND_TOP - 1.15), (6.4, 1.9, 1.45), m['rock'], layer, cuts=5, subdiv=6,
         seed=5.0, top=0.79, bottom_stretch=2.3)
    for k, (x, h) in enumerate(((11.2, 1.6), (13.6, 2.6), (16.4, 2.0), (19.0, 1.4))):
        S.crystal_cluster(f'island_hang{k}', rng, (x, 0.2, ISLAND_TOP - 1.6 - 0.25 * h), 4, h, 0.18 * h, 0.5,
                          0.35, m['crystal_hang'], layer, down=True)


def embedded(m, layer, rng):
    """Wreckage driven into the cliff by the crash: torn hull plates jutting from the face, and rusted
    rods (the Lantern's frame) poking out of the strata."""
    hull_plate('face_plate0', random.Random(71), (-9.9, -1.78, -1.95), (0.9, 0.6), 6, -78, m['hull'], layer)
    hull_plate('face_plate1', random.Random(72), (-3.3, -1.86, -3.3), (0.75, 0.5), -10, -96, m['hull'], layer)
    for k, (x, z, length, ang) in enumerate(((-10.6, -1.2, 0.7, 20), (-9.2, -2.6, 0.5, -15), (-5.4, -1.9, 0.6, 35),
                                             (-2.7, -2.7, 0.45, -25), (-14.6, -1.6, 0.55, 10))):
        a = math.radians(ang)
        p = Vector((x, -1.65, z))
        q = p + Vector((math.sin(a) * length * 0.4, -length, math.cos(a) * length * 0.25 - 0.1))
        S.limb(f'rod{k}', p, q, 0.02, 0.016, m['rust'], layer, verts=6, subdiv=0)


MITE_SPOTS = ((-6.6, -0.95), (-2.3, -1.7), (-10.1, -1.35), (-0.6, -2.4), (-13.2, -0.8), (-8.4, -2.9),
              (-4.9, -3.4), (-15.1, -2.2), (-11.7, -3.8))


def play_layer(m, layer, seed=11):
    rng = random.Random(seed)
    obj, bites = ledge(m, layer)
    rubble(m, layer, random.Random(seed + 2), bites)
    roots(m, layer, random.Random(seed + 3))
    kepler.mites_on(m, layer, random.Random(seed + 4), obj, MITE_SPOTS)
    island(m, layer, rng)
    boulders(m, layer, random.Random(seed + 8))
    embedded(m, layer, random.Random(seed + 9))
    catwalk(m, layer, rng)
    pylon(m, layer)
    hull_plate('hull_plate0', random.Random(seed + 5), (-6.9, 1.25, -0.3), (2.2, 1.3), 14, -24, m['hull_plate'], layer)
    hull_plate('hull_plate1', random.Random(seed + 6), (-14.3, 1.35, -0.1), (1.0, 0.7), -22, -18, m['hull_plate'], layer)
    hull_plate('hull_plate2', random.Random(seed + 7), (19.6, 1.2, ISLAND_TOP - 0.1), (0.9, 0.6), 8, -34,
               m['hull_plate'], layer)
    for k, (x, y, h) in enumerate(((-14.6, 1.15, 2.4), (-9.2, 1.35, 1.4), (0.6, 1.3, 2.2), (17.6, 0.9, 2.0))):
        z = 0.0 if x < 5 else ISLAND_TOP
        S.crystal_cluster(f'ledge_cr{k}', rng, (x, y, z), 7, h, 0.12 * h, 0.5, 0.42, m['crystal'], layer, tip=0.22)
    for k, (x, z, w, h) in enumerate(((-14.2, -2.9, 1.5, 2.2), (-7.6, -4.4, 1.9, 2.4), (-2.6, -2.4, 1.2, 1.6))):
        crag(f'buttress{k}', rng, (x, -2.05, z), (w, 0.9, h), m['rock'], layer, cuts=4, seed=60.0 + k)
    for k, (x, z, h) in enumerate(((-6.2, -2.7, 0.9), (0.4, -1.4, 0.7), (-12.8, -3.6, 1.1))):
        S.crystal_cluster(f'face_cr{k}', rng, (x, -1.7, z), 3, h, 0.2 * h, 0.2, 0.3, m['crystal'], layer,
                          outward=1.0)
    return obj


def split_scenery():
    """More, clearly separate depth layers (owner; spec 9.3): the far mountains get their own 'horizon'
    layer and the crash site its own 'wreck' layer, so each moves at its own parallax speed and sits in its
    own depth of fog."""
    for src, dst, prefixes in (('far', 'horizon', ('mesa',)), ('mid', 'wreck', ('wreck',))):
        target = stage.collection(dst)
        for o in list(stage.collection(src).objects):
            if o.name.startswith(prefixes):
                stage.collection(src).objects.unlink(o)
                target.objects.link(o)


def front_layer(m, layer, seed=41):
    """Rocks and crystal shards in front of the walk line (owner: big rocks and shards in front of Kes,
    overlapping for detail). Dark; most stay below the walk line, a few rise over the lip away from the
    action, and comp fades all of them to about 50% where they cross a character (Art Bible rule 5), so
    they never hide Kes, a landing, a pickup or an enemy."""
    rng = random.Random(seed)
    rocks = ((-15.9, -5.5, 0.65, 1.5, 1.0, 'monolith'),   # (x, y, top on screen m, half-width, half-depth, tag)
             (-12.6, -5.0, 0.25, 1.1, 0.8, 'over'), (1.1, -5.0, -0.05, 0.9, 0.7, 'over'),
             (-9.0, -5.2, -3.9, 1.6, 1.0, ''), (-5.5, -5.0, -4.6, 1.8, 1.0, ''), (-1.6, -5.2, -4.2, 1.2, 0.9, ''),
             (3.2, -5.0, -2.6, 0.8, 0.7, ''), (6.6, -5.2, -4.7, 1.9, 1.0, ''), (12.6, -5.0, -4.2, 1.6, 1.0, ''))
    for k, (x, y, top, w, dpt, tag) in enumerate(rocks):
        zt = screen_z(top, y)
        h = (zt + 9.0) / 2
        crag(f'front_rock{k}', rng, (x, y, zt - h), (w, dpt, h), m['rock_plain'], layer, cuts=5, seed=130.0 + k)
    for name, x, top, h in (('front_cr0', -9.5, -1.9, 7.2), ('front_cr1', 9.8, -1.6, 8.0), ('front_cr2', -3.2, -2.9, 5.0)):
        base_z = screen_z(top, -5.2) - h
        S.crystal_cluster(name, rng, (x, -5.2, base_z), 4, h, 0.09 * h, 0.5, 0.3, m['crystal_dark'], layer, tip=0.18)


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



# The world moment's monster -----------------------------------------------------------------------

TITAN_AT = (0.0, 200.0, -32.0)  # rendered centred far out in the fog, head and shoulders above the haze band;
                                # comp moves it across the frame


def titan(m, layer):
    """The thing in the fog (owner: a dark silhouette, never clearly seen, two yellow eyes): a colossal
    hunched walker about 60 m tall, long arms almost dragging, a heavy humped back with spines, the head
    low and forward. One continuous skin body on FK joints (studio.figure), so each stride pose stays on
    model. The eyes are not modelled: comp draws them, so they can glow through the fog. Returns joints."""
    from studio import figure as F
    J = {}

    def joint(name, loc, parent):
        J[name] = S.empty(name, Vector(loc) + Vector(TITAN_AT), parent, layer)
        return J[name]
    root = joint('t_root', (0, 0, 30), None)
    spine = joint('t_spine', (1, 0, 36), root)
    chest = joint('t_chest', (3, 0, 44), spine)
    joint('t_neck', (8, 0, 51), chest)
    for side, s in (('r', -1), ('l', 1)):
        sh = joint('t_sh_' + side, (4, s * 8, 47), chest)
        el = joint('t_el_' + side, (8, s * 10, 33), sh)
        joint('t_wr_' + side, (13, s * 9.5, 12), el)
        hip = joint('t_hip_' + side, (0, s * 4.5, 29), root)
        kn = joint('t_kn_' + side, (3, s * 5, 15), hip)
        joint('t_an_' + side, (-1, s * 5, 2), kn)
    bpy.context.view_layer.update()
    nodes = [((0, 0, 30), (5, 6), 't_root'), ((1, 0, 36), (5.5, 6.5), 't_spine'), ((4, 0, 44), (7, 8.5), 't_chest'),
             ((2, 0, 50), (6.5, 8), 't_chest'), ((9, 0, 52), (3, 3), 't_neck'), ((14, 0, 50), (4, 3.6), 't_neck'),
             ((17, 0, 48.5), (2.5, 2.6), 't_neck')]
    edges = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6)]
    for side, s in (('r', -1), ('l', 1)):
        b = len(nodes)
        nodes += [((4, s * 8.5, 47), (3.4, 3.4), 't_sh_' + side), ((8, s * 10, 33), (2.4, 2.4), 't_el_' + side),
                  ((11, s * 10, 22), (2.2, 2.2), 't_el_' + side), ((13, s * 9.5, 12), (1.6, 1.8), 't_wr_' + side),
                  ((14, s * 9.5, 7), (2.2, 2.6), 't_wr_' + side)]
        edges += [(3, b), (b, b + 1), (b + 1, b + 2), (b + 2, b + 3), (b + 3, b + 4)]
        b = len(nodes)
        nodes += [((0, s * 4.5, 29), (4, 4), 't_hip_' + side), ((3, s * 5, 15), (2.8, 2.8), 't_kn_' + side),
                  ((1, s * 5, 8), (2, 2), 't_kn_' + side), ((-1, s * 5, 2), (1.6, 1.6), 't_an_' + side),
                  ((2.5, s * 5, 0.6), (1.2, 2.2), 't_an_' + side)]
        edges += [(0, b), (b, b + 1), (b + 1, b + 2), (b + 2, b + 3), (b + 3, b + 4)]
    nodes = [(tuple(Vector(p) + Vector(TITAN_AT)), r, j) for p, r, j in nodes]
    F.skin_body('titan_body', nodes, edges, J, m['titan'], layer)
    rng = random.Random(61)
    for k in range(7):  # spines along the hump break the silhouette (nothing human about it)
        a = Vector((rng.uniform(-3, 5), rng.uniform(-4, 4), 0)) + Vector((0, 0, 51 + rng.uniform(-2, 1)))
        tip = a + Vector((rng.uniform(-4, -1), rng.uniform(-1.5, 1.5), rng.uniform(5, 10)))
        spike = S.limb(f'titan_spine{k}', a + Vector(TITAN_AT), tip + Vector(TITAN_AT), 1.1, 0.1, m['titan'], layer,
                       verts=8, subdiv=0)
        S.set_parent(spike, J['t_chest'])
    return J


TITAN_EYES = ((16.6, -1.25, 50.6), (16.6, 1.25, 50.6))  # in the model's space, before TITAN_AT


def titan_pose(J, phase):
    """A long, fast stride at `phase` (0..1): legs swing, knees bend on the passing leg, arms swing
    opposite, the body bobs and pitches."""
    w = math.tau * phase
    for side, sgn in (('r', 1), ('l', -1)):
        sw = math.sin(w) * sgn
        J['t_hip_' + side].rotation_euler = (0.0, math.radians(-24 * sw), 0.0)
        J['t_kn_' + side].rotation_euler = (0.0, math.radians(18 + 22 * max(0.0, math.cos(w) * sgn)), 0.0)
        J['t_sh_' + side].rotation_euler = (0.0, math.radians(16 * sw), 0.0)
        J['t_el_' + side].rotation_euler = (0.0, math.radians(-12 - 8 * sw), 0.0)
    J['t_root'].location = Vector((0, 0, 30 + 1.2 * abs(math.cos(w)))) + Vector(TITAN_AT)
    J['t_root'].rotation_euler = (0.0, 0.0, math.radians(-50))  # striding across, turned toward us
    J['t_chest'].rotation_euler = (0.0, math.radians(4 * math.sin(2 * w)), 0.0)
    J['t_neck'].rotation_euler = (0.0, math.radians(-8), math.radians(-38))  # and looking straight at Kes
    bpy.context.view_layer.update()


def titan_eyes(J):
    """World positions of the two eyes in the current pose (they ride on the neck joint)."""
    bpy.context.view_layer.update()
    rest = Vector((8, 0, 51)) + Vector(TITAN_AT)
    return [J['t_neck'].matrix_world @ (Vector(e) + Vector(TITAN_AT) - rest) for e in TITAN_EYES]
