"""Kes's meshes and materials (GAME_DESIGN §3.0; the approved dusk colours, §14.1 item 4).

- liner: one continuous quilted coverall a size too big (Skin modifier cage, applied), weighted to the spine,
  arms and legs by `skin_weights`; mud to the knees, a belt band, quilting stripes;
- head (eyes, brows, ears), hair, neck, hands (palm, four fingers in two segments, thumb), boots (shaft, foot,
  sole; the toe bends at the ball);
- gear: the steel neck ring, the receiver on his chest with its bent antenna, rolled sleeve cuffs with rust
  straps, ORRIN's dim teal line on the right cuff (the one the sprite camera sees);
- pod (collection `kes_pod`, hidden unless asked for): the helmet with its cracked visor and teal visor line, the
  outer shell (chest and back plates, shoulder caps) and the small back pack.

Every mesh stores its rest position in the `rest` attribute: materials read it instead of Object coordinates,
so patterns stay on the cloth while the armature moves it. The far side of the body (world +y) is darkened a
little (flip-safe: a mirrored sprite keeps the darker limb behind).
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

from studio import mats
from . import geo, proportions as P, rig

PAL = {
    'liner': '#22262A', 'dark': '#24282C', 'accent': '#9A5329', 'plate': '#958F84', 'wear': '#B2AB9D',
    'metal': '#6B7078', 'metal_wear': '#A4A9AE', 'glass': '#0A0E10', 'skin': '#A87A66', 'hair': '#16110E',
    'eye': '#0F0B0A', 'mud': '#45392E', 'mud_dry': '#6B5C4C', 'orrin': '#4FF0D8', 'sole': '#17191B',
    'grille': '#1B1E21', 'antenna': '#2A2E32',
}
FAR_SIDE = 0.3
QUILT = 0.062  # quilting channel width (m)

# Liner cage: (position, (rx, ry), role). Vertical chains: rx front-back, ry side-side; limbs are round.
TORSO = [
    ((0.000, 0.0, 0.700), (0.104, 0.124)),
    ((0.006, 0.0, 0.795), (0.104, 0.126)),
    ((0.012, 0.0, 0.890), (0.112, 0.134)),
    ((0.012, 0.0, 0.975), (0.112, 0.136)),
    ((0.004, 0.0, 1.038), (0.094, 0.112)),
    ((-0.002, 0.0, 1.096), (0.058, 0.060)),
    ((-0.004, 0.0, 1.124), (0.050, 0.052)),
]


def _leg_nodes(s):
    k = 1 if s == 'L' else -1
    return [((0.000, 0.074 * k, 0.640), 0.090), ((0.006, 0.072 * k, 0.515), 0.080),
            ((0.012, 0.070 * k, 0.380), 0.068), ((0.007, 0.069 * k, 0.265), 0.061),
            ((0.003, 0.068 * k, 0.160), 0.056)]


def _arm_nodes(s):
    a = P.arm_points(s)
    sh, el, wr = Vector(a['shoulder']), Vector(a['elbow']), Vector(a['wrist'])
    start = sh - Vector(a['dir_upper']) * 0.012 + Vector((0, 0, -0.012))
    return [(tuple(start), 0.064), (tuple(sh.lerp(el, 0.5)), 0.061), (tuple(el), 0.056),
            (tuple(el.lerp(wr, 0.5)), 0.052), (tuple(wr - Vector(a['dir_fore']) * 0.012), 0.049)]


def _cage():
    """The liner's skin graph: nodes [(pos, (rx, ry))] and edges."""
    nodes = list(TORSO)
    edges = [(i, i + 1) for i in range(len(TORSO) - 1)]
    for s in rig.SIDES:
        prev = 0
        for pos, r in _leg_nodes(s):
            nodes.append((pos, (r, r * 0.97)))
            edges.append((prev, len(nodes) - 1))
            prev = len(nodes) - 1
        prev = 4
        for pos, r in _arm_nodes(s):
            nodes.append((pos, (r, r)))
            edges.append((prev, len(nodes) - 1))
            prev = len(nodes) - 1
    return nodes, edges


def _evaluated_mesh(obj, name):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    return bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)


def liner_cage(coll):
    nodes, edges = _cage()
    mesh = bpy.data.meshes.new('kes_liner_skin')
    mesh.from_pydata([n[0] for n in nodes], edges, [])
    obj = bpy.data.objects.new('kes_liner_skin', mesh)
    coll.objects.link(obj)
    skin = obj.modifiers.new('skin', 'SKIN')
    skin.branch_smoothing = 0.6
    data = mesh.skin_vertices[0].data
    for i, (_, r) in enumerate(nodes):
        data[i].radius = r
    data[0].use_root = True
    sub = obj.modifiers.new('sub', 'SUBSURF')
    sub.levels = 2
    sm = obj.modifiers.new('smooth', 'SMOOTH')
    sm.factor, sm.iterations = 0.5, 2
    bpy.context.view_layer.update()
    cage = _evaluated_mesh(obj, 'kes_liner')
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(mesh)
    return cage


# Skin weights ---------------------------------------------------------------------------------------------------

LINER_BONES = {  # bone: body radius around it (normalises the distance) and side
    'pelvis': (0.115, None), 'spine_01': (0.118, None), 'spine_02': (0.124, None), 'spine_03': (0.124, None),
    'shoulder.L': (0.080, 'L'), 'upper_arm.L': (0.062, 'L'), 'forearm.L': (0.052, 'L'),
    'shoulder.R': (0.080, 'R'), 'upper_arm.R': (0.062, 'R'), 'forearm.R': (0.052, 'R'),
    'thigh.L': (0.080, 'L'), 'shin.L': (0.058, 'L'), 'thigh.R': (0.080, 'R'), 'shin.R': (0.058, 'R'),
}


def _seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length, t


def skin_weights(mesh, arm, bones=LINER_BONES, tau=0.14, smooth=10, keep=3, pin=None):
    """Per-vertex weights: a soft minimum over the distance to each bone's segment (scaled by the body's
    radius there), a vertex only seeing its own side's limbs, then smoothed along the mesh and limited to
    `keep` bones. `pin(v)` may return fixed weights for a vertex (the collar under the neck ring)."""
    segs = {n: (arm.data.bones[n].head_local.copy(), arm.data.bones[n].tail_local.copy(), r, side)
            for n, (r, side) in bones.items()}
    verts = [v.co.copy() for v in mesh.vertices]
    weights = []
    for v in verts:
        scores = []
        for n, (a, b, r, side) in segs.items():
            if side == 'L' and v.y < -0.012 or side == 'R' and v.y > 0.012:
                continue
            d, _ = _seg_dist(v, a, b)
            scores.append((d / r, n))
        best = min(s for s, _ in scores)
        w = {n: math.exp(-(s - best) / tau) for s, n in scores if s - best < 5 * tau}
        weights.append(w)
    nbrs = [[] for _ in verts]
    for e in mesh.edges:
        a, b = e.vertices
        nbrs[a].append(b)
        nbrs[b].append(a)
    for _ in range(smooth):
        nxt = []
        for i, w in enumerate(weights):
            acc = {n: 0.5 * x for n, x in w.items()}
            share = 0.5 / max(1, len(nbrs[i]))
            for j in nbrs[i]:
                for n, x in weights[j].items():
                    side = segs[n][3]
                    if side == 'L' and verts[i].y < -0.012 or side == 'R' and verts[i].y > 0.012:
                        continue
                    acc[n] = acc.get(n, 0.0) + share * x
            nxt.append(acc)
        weights = nxt
    out = []
    for i, w in enumerate(weights):
        if pin is not None:
            fixed = pin(verts[i])
            if fixed is not None:
                out.append(fixed)
                continue
        top = sorted(w.items(), key=lambda kv: -kv[1])[:keep]
        total = sum(x for _, x in top)
        out.append({n: x / total for n, x in top if x / total > 0.01})
    return out


def _apply_weights(obj, weights):
    groups = {}
    for i, w in enumerate(weights):
        for n, x in w.items():
            if n not in groups:
                groups[n] = obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n)
            groups[n].add([i], x, 'REPLACE')


def _quilt_coord(v, w):
    """The coordinate the quilting stripes follow: height on the torso and legs, distance along the arm."""
    top = max(w.items(), key=lambda kv: kv[1])[0]
    for s in rig.SIDES:
        if top in (f'upper_arm.{s}', f'forearm.{s}'):
            a = P.arm_points(s)
            d = Vector(a['dir_upper'])
            return 2.0 + (v - Vector(a['shoulder'])).dot(d)
    return v.z


def _store_rest(mesh, extra=None):
    flat = [c for v in mesh.vertices for c in v.co]
    attr = mesh.attributes.new('rest', 'FLOAT_VECTOR', 'POINT')
    attr.data.foreach_set('vector', flat)
    for name, values in (extra or {}).items():
        a = mesh.attributes.new(name, 'FLOAT', 'POINT')
        a.data.foreach_set('value', values)


# Parts ------------------------------------------------------------------------------------------------------------

HEAD_C = Vector((0.012, 0.0, 1.250))  # inside both head volumes; every head direction is measured from here
CRANIUM = (Vector((0.004, 0.0, 1.270)), (0.100, 0.084, 0.100))
FACE = (Vector((0.026, 0.0, 1.208)), (0.072, 0.067, 0.080))
EYE_DIR = (0.920, 0.390, 0.030)
BROW_DIR = (0.870, 0.410, 0.250)


def _dir(lat, lon):
    return Vector((math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)))


def _gauss(u, axis, width):
    c = max(-1.0, min(1.0, u.dot(Vector(axis).normalized())))
    return math.exp(-(math.acos(c) / width) ** 2)


def _ray_ellipsoid(u, shape):
    """Distance from HEAD_C along `u` to the surface of an ellipsoid that contains HEAD_C."""
    center, half = shape
    o = Vector(((HEAD_C - center)[i] / half[i] for i in range(3)))
    d = Vector((u[i] / half[i] for i in range(3)))
    a, b, c = d.dot(d), 2 * o.dot(d), o.dot(o) - 1
    return (-b + math.sqrt(b * b - 4 * a * c)) / (2 * a)


def _smax(a, b, k):
    h = max(k - abs(a - b), 0.0) / k
    return max(a, b) + h * h * k * 0.25


def head_offset(u):
    """The head surface (relative to HEAD_C) in unit direction `u`: a round cranium blended with a round child's
    face and jaw, a small nose, soft cheeks and chin, shallow eye sockets."""
    t = _smax(_ray_ellipsoid(u, CRANIUM), _ray_ellipsoid(u, FACE), 0.03)
    r = 0.0
    r += 0.0085 * _gauss(u, (0.963, 0.0, -0.27), 0.13)  # nose
    r += 0.0030 * _gauss(u, (0.985, 0.0, -0.08), 0.10)  # bridge
    r += 0.0030 * _gauss(u, (0.930, 0.0, 0.30), 0.38)  # brow
    r += 0.0035 * _gauss(u, (0.800, 0.0, -0.60), 0.22)  # chin
    for k in (1, -1):
        r -= 0.0035 * _gauss(u, (EYE_DIR[0], EYE_DIR[1] * k, EYE_DIR[2]), 0.17)  # eye sockets
        r += 0.0050 * _gauss(u, (0.70, 0.58 * k, -0.40), 0.30)  # cheeks
    return u * (t + r)


def head_point(lat, lon):
    return HEAD_C + head_offset(_dir(lat, lon))


def hair_line(u):
    lon = math.atan2(u.y, u.x)
    c = math.cos(lon)
    jag = 0.06 * noise.noise(u * 9.0 + Vector((3.1, 0.7, 1.3)))
    return 0.10 + 0.32 * max(0.0, c) - 0.66 * max(0.0, -c) + jag


def _cap_thickness(u):
    edge = geo.smoothstep(hair_line(u) - 0.02, hair_line(u) + 0.20, u.z)
    clump = noise.noise(u * 6.0 + Vector((0.4, 2.2, 5.1)))
    return (0.010 + 0.010 * geo.smoothstep(-0.2, 0.9, u.z) + 0.006 * clump) * edge


def hair_mesh():
    """A cap over the skull, thick and lumpy on top, thinning out at a ragged hairline."""
    def fn(lat, lon):
        u = _dir(lat, lon)
        return HEAD_C + head_offset(u) + u * (_cap_thickness(u) + 0.0015)

    verts, faces = geo.param_sphere(fn, 56, 40)
    keep = []
    for f in faces:
        u = (sum((verts[i] for i in f), Vector()) / len(f) - HEAD_C).normalized()
        if u.z > hair_line(u) - 0.03:
            keep.append(f)
    return verts, keep


def locks():
    """Untidy locks lying along the cap, flowing away from a whorl at the back of the crown, their tips lifting;
    a few stick up at the crown, and a ragged fringe falls over the forehead (never over the eyes)."""
    whorl = Vector((-0.40, 0.08, 0.91)).normalized()
    out = []
    n = 44
    golden = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        zf = 1 - (i + 0.5) / n * 1.4
        rr = math.sqrt(max(0.0, 1 - zf * zf))
        u = Vector((math.cos(golden * i) * rr, math.sin(golden * i) * rr, zf))
        if u.z < hair_line(u) + 0.14:
            continue
        flow = u * u.dot(whorl) - whorl
        if flow.length < 1e-3:
            flow = Vector((-1, 0, 0))
        flow = (flow - u * flow.dot(u)).normalized()
        j = noise.noise_vector(u * 5.0 + Vector((1.7, 4.2, 0.3)))
        flow = (flow + (j - u * j.dot(u)) * 0.45).normalized()
        front = geo.smoothstep(0.45, 0.85, u.x) * geo.smoothstep(0.1, 0.4, u.z)
        if front > 0:
            flow = (flow + Vector((0.2, 0, -1.0)) * front * 1.5).normalized()
            flow = (flow - u * flow.dot(u)).normalized()
        crown = geo.smoothstep(0.80, 0.95, u.dot(whorl))
        pitch = math.radians(4 + 10 * (0.5 + 0.5 * noise.noise(u * 9.0)) + 22 * crown - 4 * front)
        length = 0.024 + 0.010 * (0.5 + 0.5 * noise.noise(u * 11.0 + Vector((5, 1, 2)))) - 0.006 * front
        width = 0.014 + 0.004 * (0.5 + 0.5 * noise.noise(u * 13.0 + Vector((9, 9, 9))))
        root = HEAD_C + head_offset(u) + u * (_cap_thickness(u) * 0.8)
        m = geo.frame_matrix(root, flow, u) @ Matrix.Rotation(-pitch, 4, 'Y') @ Matrix.Translation((length * 0.6, 0, 0))
        verts, faces = geo.superquadric((length, width, 0.0075), 0.9, 0.8, 14, 8)
        for v in verts:  # a lock tapers to a point and curls a little at its tip
            t = geo.smoothstep(-0.6, 1.0, v.x / length)
            v.y *= 1.0 - 0.85 * t
            v.z = v.z * (1.0 - 0.6 * t) + 0.004 * t * t
        out.append(([m @ v for v in verts], faces))
    return out


def head_parts():
    """Head (skin), eyes, brows (hair colour), ears: rigid on the head bone. Material slots: skin, eye, hair."""
    parts = geo.Parts()
    parts.add(geo.param_sphere(head_point, 64, 48), {'head': 1.0}, 0)
    for k in (1, -1):
        u = Vector((EYE_DIR[0], EYE_DIR[1] * k, EYE_DIR[2])).normalized()
        depth = 0.0062
        c = HEAD_C + head_offset(u) - u * (depth - 0.0022)
        m = geo.frame_matrix(c, u, (0, 0, 1))
        parts.add(geo.superquadric((depth, 0.0105, 0.0115), 1.0, 1.0, 16, 10, m), {'head': 1.0}, 1)
        ub = Vector((BROW_DIR[0], BROW_DIR[1] * k, BROW_DIR[2])).normalized()
        cb = HEAD_C + head_offset(ub) + ub * 0.0008
        m = geo.frame_matrix(cb, ub, (0, 0, 1)) @ Matrix.Rotation(math.radians(10 * k), 4, 'X')
        parts.add(geo.superquadric((0.0035, 0.0150, 0.0032), 0.7, 0.6, 12, 8, m), {'head': 1.0}, 2)
        ear_c = Vector((-0.004, 0.081 * k, 1.244))
        parts.add(geo.superquadric((0.024, 0.016, 0.007), 0.8, 0.8, 14, 10,
                                   geo.frame_matrix(ear_c, (-0.22, 0, 0.97), (0, k, 0))), {'head': 1.0}, 0)
    return parts


def neck_part():
    pts = [(-0.008, 0, 1.050), (-0.006, 0, 1.100), (0.000, 0, 1.150), (0.006, 0, 1.200)]

    def w(v):
        t = geo.smoothstep(1.145, 1.190, v.z)
        return geo.blend('neck', 'head', t)

    return geo.tube(pts, [0.044, 0.042, 0.040, 0.038], sides=16), w


def hand_parts(parts, s, mat=0):
    along, thumb, back = rig.hand_frame(s)
    a = P.arm_points(s)
    wrist = Vector(a['wrist'])
    m = Matrix((along, thumb, back)).transposed().to_4x4()

    def place(center):
        mm = m.copy()
        mm.translation = center
        return mm

    parts.add(geo.superquadric((0.038, 0.034, 0.0145), 0.55, 0.55, 18, 12, place(wrist + along * 0.034 - back * 0.002)),
              {f'hand.{s}': 1.0}, mat)
    parts.add(geo.superquadric((0.016, 0.012, 0.011), 1.0, 1.0, 12, 8,
                               place(wrist + along * 0.030 + thumb * 0.026 - back * 0.008)), {f'hand.{s}': 1.0}, mat)
    knuckle = wrist + along * P.PALM
    for off, lp, ld, r in ((0.022, 0.032, 0.027, 0.0080), (0.0075, 0.035, 0.030, 0.0083),
                           (-0.0075, 0.033, 0.028, 0.0079), (-0.022, 0.027, 0.022, 0.0071)):
        base = knuckle + thumb * off - along * (0.034 - lp) * 0.5 - back * 0.002
        mid = base + along * lp
        tip = mid + along * ld
        parts.add(geo.tube([base - along * 0.006, mid], [r, r * 0.96], sides=8), {f'fingers_01.{s}': 1.0}, mat)
        parts.add(geo.tube([mid - along * 0.004, tip], [r * 0.95, r * 0.82], sides=8), {f'fingers_02.{s}': 1.0}, mat)
    tb, tm, tt = rig.thumb_points(s)
    parts.add(geo.tube([tb - (tm - tb).normalized() * 0.006, tm], [0.0098, 0.009], sides=8), {f'thumb_01.{s}': 1.0}, mat)
    parts.add(geo.tube([tm - (tt - tm).normalized() * 0.004, tt], [0.0088, 0.0078], sides=8), {f'thumb_02.{s}': 1.0}, mat)


def boot_parts(parts, s, mats_idx):
    """Shaft (shin), foot and sole (foot, the front bending with the toe). Slots: boot, sole, strap."""
    k = 1 if s == 'L' else -1
    y = 0.069 * k
    ball_x = P.BALL[0]

    def foot_w(v):
        return geo.blend(f'foot.{s}', f'toe.{s}', geo.smoothstep(ball_x - 0.025, ball_x + 0.02, v.x))

    shaft_v, shaft_f = geo.superquadric((0.058, 0.058, 0.096), 0.9, 1.0, 22, 14,
                                        Matrix.Translation((-0.004, y, 0.166)))
    for v in shaft_v:
        t = geo.smoothstep(0.19, 0.262, v.z)
        v.x = -0.004 + (v.x + 0.004) * (1 + 0.07 * t)
        v.y = y + (v.y - y) * (1 + 0.07 * t)
    parts.add((shaft_v, shaft_f), {f'shin.{s}': 1.0}, mats_idx[0])
    fv, ff = geo.superquadric((0.110, 0.047, 0.043), 0.55, 0.6, 26, 14, Matrix.Translation((0.056, y, 0.052)))
    for v in fv:
        lx = v.x - 0.056
        toe = geo.smoothstep(0.0, 0.11, lx)
        v.y = y + (v.y - y) * (1 - 0.16 * toe)
        if v.z > 0.052:
            v.z = 0.052 + (v.z - 0.052) * (1 - 0.42 * toe)
        heel = geo.smoothstep(0.0, -0.09, lx)
        if v.z > 0.052:
            v.z += 0.016 * (1 - toe) * (1 - heel * 0.5)
    parts.add((fv, ff), foot_w, mats_idx[0])
    sv, sf = geo.superquadric((0.121, 0.051, 0.0125), 0.3, 0.45, 26, 10, Matrix.Translation((0.059, y, 0.0125)))
    for v in sv:
        v.z += 0.007 * geo.smoothstep(0.09, 0.175, v.x)
    parts.add((sv, sf), foot_w, mats_idx[1])
    flare = 0.058 * (1 + 0.07 * geo.smoothstep(0.19, 0.262, 0.238))
    parts.add(geo.torus((-0.004, y, 0.238), (0, 0, 1), flare + 0.0022, 0.0042, 28, 8, squash=2.4),
              {f'shin.{s}': 1.0}, mats_idx[2])


def section(cage, origin, axis, tol=0.008, reach=0.11):
    """Mean distance of the cage's vertices from an axis, near the plane through `origin` (only vertices within
    `reach` of the axis, so a plane through the wrist does not also measure the legs)."""
    origin, axis = Vector(origin), Vector(axis).normalized()
    ds = []
    for v in cage.vertices:
        rel = v.co - origin
        if abs(rel.dot(axis)) < tol:
            r = (rel - axis * rel.dot(axis)).length
            if r < reach:
                ds.append(r)
    return sum(ds) / len(ds) if ds else 0.05


def surface_point(obj, probe):
    ok, loc, nor, _ = obj.closest_point_on_mesh(Vector(probe))
    return loc, nor


def gear_parts(parts, cage, liner_obj, slots):
    """Neck ring, receiver and antenna (spine_03); sleeve rolls, straps, buckles and ORRIN's line (forearms)."""
    ring_c = Vector((-0.004, 0.0, 1.100))
    ring_axis = Vector((math.sin(math.radians(12)), 0, math.cos(math.radians(12))))
    collar = section(cage, ring_c, ring_axis, 0.01)
    parts.add(geo.torus(ring_c, ring_axis, collar + 0.007, 0.0105, 40, 10, squash=0.78),
              {'spine_03': 1.0}, slots['metal'])
    # The receiver: on the right of his chest (the side the camera sees), clipped on, tilted a little.
    loc, nor = surface_point(liner_obj, (0.20, -0.060, 0.975))
    nor = Vector((nor.x, nor.y, 0.0)).normalized()
    up = Vector((0, 0, 1))
    m = geo.frame_matrix(loc + nor * 0.015, nor, up) @ Matrix.Rotation(math.radians(-7), 4, 'X')
    parts.add(geo.superquadric((0.013, 0.026, 0.040), 0.35, 0.35, 16, 12, m), {'spine_03': 1.0}, slots['plate'])
    grille = m @ Matrix.Translation((0.0125, 0.0, 0.010))
    parts.add(geo.superquadric((0.002, 0.018, 0.016), 0.3, 0.3, 10, 6, grille), {'spine_03': 1.0}, slots['grille'])
    knob = m @ Matrix.Translation((0.008, 0.0, -0.026))
    parts.add(geo.superquadric((0.004, 0.006, 0.006), 0.8, 0.8, 10, 6, knob), {'spine_03': 1.0}, slots['grille'])
    outward = -(m.to_3x3() @ Vector((0, 1, 0))).normalized()
    base = m @ Vector((0.0, -0.018, 0.036))
    p1 = base + up * 0.030
    p2 = p1 + (up * 0.35 + outward * 0.55 - nor * 0.45).normalized() * 0.030
    parts.add(geo.tube([base - up * 0.006, p1, p2], [0.0034, 0.0032, 0.0030], sides=8), {'spine_03': 1.0},
              slots['antenna'])
    parts.add(geo.superquadric((0.0055, 0.0055, 0.0055), 1, 1, 10, 6, Matrix.Translation(p2)), {'spine_03': 1.0},
              slots['antenna'])
    for s in rig.SIDES:
        a = P.arm_points(s)
        d = Vector(a['dir_fore'])
        wr, el = Vector(a['wrist']), Vector(a['elbow'])
        roll_c = wr - d * 0.020
        r = section(cage, roll_c, d, 0.006)
        bone = {f'forearm.{s}': 1.0}
        parts.add(geo.torus(roll_c, d, r + 0.004, 0.0165, 32, 10, squash=1.05), bone, slots['cuff'])
        parts.add(geo.torus(roll_c - d * 0.012, d, r - 0.004, 0.012, 32, 8), bone, slots['cuff'])
        strap_c = el + d * 0.090
        rs = section(cage, strap_c, d, 0.006)
        parts.add(geo.torus(strap_c, d, rs + 0.0015, 0.0034, 32, 8, squash=2.4), bone, slots['strap'])
        top = _ortho_up(d)
        bm = geo.frame_matrix(strap_c + top * (rs + 0.005), top, d)
        parts.add(geo.superquadric((0.0035, 0.008, 0.0105), 0.4, 0.4, 10, 6, bm), bone, slots['metal'])
        if s == 'R':
            # ORRIN: a short dim line along the outside of the right cuff, facing the camera.
            out = _ortho_side(d, -1)
            across = d.cross(out).normalized()
            pts = []
            for i in range(9):
                ang = math.radians(-52 + 104 * i / 8)
                rad = (out * math.cos(ang) + across * math.sin(ang)).normalized()
                pts.append(roll_c + rad * (r + 0.004 + 0.0172))
            parts.add(geo.tube(pts, [0.0055] * len(pts), sides=8), bone, slots['orrin'])


def _ortho_up(d):
    up = Vector((0, 0, 1))
    return (up - d * up.dot(d)).normalized()


def _ortho_side(d, k):
    side = Vector((0, k, 0))
    return (side - d * side.dot(d)).normalized()


# Pod -------------------------------------------------------------------------------------------------------------

def helmet_parts(parts, slots):
    c = Vector((0.012, 0, 1.262))
    half = (0.140, 0.126, 0.150)

    def visor(u):
        return u.x > 0.40 and -0.50 < u.z < 0.40 and abs(u.y) < 0.86

    def shell_fn(lat, lon):
        u = _dir(lat, lon)
        return c + Vector((half[0] * u.x, half[1] * u.y, half[2] * u.z))

    verts, faces = geo.param_sphere(shell_fn, 40, 28)
    keep = []
    for f in faces:
        u = (sum((verts[i] for i in f), Vector()) / len(f) - c).normalized()
        if not visor(u) and u.z > -0.80:
            keep.append(f)
    parts.add((verts, keep), {'head': 1.0}, slots['plate'])
    gv, gf = geo.param_sphere(lambda lat, lon: c + Vector((half[0] * 0.965 * _dir(lat, lon).x,
                                                           half[1] * 0.965 * _dir(lat, lon).y,
                                                           half[2] * 0.965 * _dir(lat, lon).z)), 40, 28)
    gkeep = []
    for f in gf:
        u = (sum((gv[i] for i in f), Vector()) / len(f) - c).normalized()
        if visor(u):
            gkeep.append(f)
    parts.add((gv, gkeep), {'head': 1.0}, slots['glass'])
    pts = []
    for i in range(15):
        lon = math.radians(-46 + 92 * i / 14)
        u = Vector((math.cos(lon) * math.cos(0.43), math.sin(lon) * math.cos(0.43), math.sin(0.43)))
        pts.append(c + Vector((half[0] * u.x, half[1] * u.y, half[2] * u.z)) * 1.0 + u * 0.004)
    parts.add(geo.tube(pts, [0.0045] * len(pts), sides=8), {'head': 1.0}, slots['orrin'])
    ring_c = c + Vector((-0.002, 0, -half[2] * 0.80))
    parts.add(geo.torus(ring_c, (0.12, 0, 1), 0.088, 0.013, 36, 10, squash=0.8), {'head': 1.0}, slots['metal'])


def shell_mesh(cage):
    """The outer shell: the liner's torso, pushed out and thickened (keeps the liner's weights)."""
    mesh = cage.copy()
    mesh.name = 'kes_shell'
    bm = bmesh.new()
    bm.from_mesh(mesh)
    torso = set()
    for f in bm.faces:
        c = f.calc_center_median()
        if 0.74 < c.z < 1.095 and abs(c.y) < 0.135:
            torso.add(f)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in torso], context='FACES')
    for v in bm.verts:
        v.co += v.normal * 0.026
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def pack_and_caps(parts, slots, liner_obj):
    loc, nor = surface_point(liner_obj, (-0.30, 0.0, 0.985))
    m = geo.frame_matrix(loc + Vector((-0.085, 0, 0)), (0, 1, 0), (0, 0, 1))
    parts.add(geo.superquadric((0.085, 0.052, 0.110), 0.4, 0.4, 20, 12, m), {'spine_03': 1.0}, slots['plate'])
    parts.add(geo.superquadric((0.07, 0.03, 0.03), 0.4, 0.4, 14, 8, m @ Matrix.Translation((0, -0.04, -0.075))),
              {'spine_03': 1.0}, slots['dark'])
    for s in rig.SIDES:
        a = P.arm_points(s)
        d = Vector(a['dir_upper'])
        c = Vector(a['shoulder']) + d * 0.03
        mm = geo.frame_matrix(c + _ortho_up(d) * 0.030, _ortho_up(d), d)
        parts.add(geo.superquadric((0.040, 0.075, 0.075), 0.6, 0.6, 18, 12, mm), {f'upper_arm.{s}': 1.0},
                  slots['plate'])


# Materials -------------------------------------------------------------------------------------------------------

def _rest(g):
    return g.node('ShaderNodeAttribute', attribute_type='GEOMETRY', attribute_name='rest').outputs['Vector']


def _attr(g, name):
    return g.node('ShaderNodeAttribute', attribute_type='GEOMETRY', attribute_name=name).outputs['Fac']


def _xyz(g, v):
    n = g.node('ShaderNodeSeparateXYZ')
    g.link(v, n.inputs[0])
    return n.outputs


def _range(g, value, lo, hi):
    m = g.node('ShaderNodeMapRange', clamp=True)
    m.inputs['From Min'].default_value = lo
    m.inputs['From Max'].default_value = hi
    g.link(value, m.inputs['Value'])
    return m.outputs['Result']


def _far(g, col, amount=FAR_SIDE):
    pos = _xyz(g, g.node('ShaderNodeNewGeometry').outputs['Position'])
    shade = g.node('ShaderNodeMapRange', clamp=True)
    shade.inputs['From Min'].default_value = 0.0
    shade.inputs['From Max'].default_value = 0.14
    shade.inputs['To Min'].default_value = 1.0
    shade.inputs['To Max'].default_value = 1.0 - amount
    g.link(pos['Y'], shade.inputs['Value'])
    return g.mix(1.0, col, g.gray(shade.outputs['Result']), 'MULTIPLY')


def _mud(g, co, col, top, amount=0.9, rough=None):
    """Mud up from the ground to `top` (m, rest height), ragged at its edge; dry crust lighter than the wet."""
    z = _xyz(g, co)['Z']
    zn = g.mad(g.noise(9.0, 4.0, 0.6, co), 0.10, z)
    mask = g.math('MULTIPLY', _range(g, zn, top + 0.05, top - 0.10), amount)
    mud = g.mix(_range(g, g.noise(22.0, 3.0, 0.6, co), 0.45, 0.65), PAL['mud'], PAL['mud_dry'])
    return g.mix(mask, col, mud), mask


def _bump(g, bsdf, height, strength, distance):
    b = g.node('ShaderNodeBump')
    b.inputs['Strength'].default_value = strength
    b.inputs['Distance'].default_value = distance
    g.link(height, b.inputs['Height'])
    g.link(b.outputs['Normal'], bsdf.inputs['Normal'])


def liner_mat():
    mat, g, bsdf = mats.new('kes_liner')
    co = _rest(g)
    z = _xyz(g, co)['Z']
    col = g.mix(1.0, PAL['liner'], g.gray(g.mad(g.noise(7.0, 4.0, 0.5, co), 0.12, 0.94)), 'MULTIPLY')
    phase = g.math('FRACT', g.math('DIVIDE', _attr(g, 'quilt'), QUILT))
    pillow = g.math('POWER', g.math('SINE', g.math('MULTIPLY', phase, math.pi)), 0.45)
    col = g.mix(1.0, col, g.gray(g.mad(pillow, 0.16, 0.84)), 'MULTIPLY')
    belt = g.math('MULTIPLY', _range(g, z, 0.748, 0.756), _range(g, z, 0.794, 0.786))
    col = g.mix(belt, col, PAL['dark'])
    col, mud = _mud(g, co, col, 0.40)
    col = _far(g, col)
    g.link(col, bsdf.inputs['Base Color'])
    g.link(g.mad(mud, 0.15, 0.78), bsdf.inputs['Roughness'])
    bsdf.inputs['Sheen Weight'].default_value = 0.25
    bsdf.inputs['Sheen Roughness'].default_value = 0.6
    height = g.math('MULTIPLY', g.math('MULTIPLY', pillow, g.math('SUBTRACT', 1.0, belt)),
                    g.mad(mud, -0.6, 1.0))
    _bump(g, bsdf, height, 0.35, 0.010)
    return mat


def skin_mat():
    mat, g, bsdf = mats.new('kes_skin')
    co = _rest(g)
    col = g.mix(1.0, PAL['skin'], g.gray(g.mad(g.noise(30.0, 3.0, 0.5, co), 0.10, 0.95)), 'MULTIPLY')
    col = _far(g, col)
    g.link(col, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.55
    bsdf.inputs['Subsurface Weight'].default_value = 0.12
    bsdf.inputs['Subsurface Scale'].default_value = 0.006
    return mat


def flat_mat(name, color, rough, metal=0.0, wear=None, var=0.06, mud_top=None, far=True, coat=0.0):
    mat, g, bsdf = mats.new(name)
    co = _rest(g)
    col = g.mix(1.0, color, g.gray(g.mad(g.noise(18.0, 4.0, 0.5, co), var * 2, 1.0 - var)), 'MULTIPLY')
    if wear:
        edge = _range(g, g.node('ShaderNodeNewGeometry').outputs['Pointiness'], 0.52, 0.60)
        col = g.mix(g.math('MULTIPLY', edge, 0.85, clamp=True), col, wear)
    mud = None
    if mud_top is not None:
        col, mud = _mud(g, co, col, mud_top)
    if far:
        col = _far(g, col)
    g.link(col, bsdf.inputs['Base Color'])
    if mud is not None:
        g.link(g.mad(mud, 0.9 - rough, rough), bsdf.inputs['Roughness'])
    else:
        bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Coat Weight'].default_value = coat
    return mat


def visor_mat():
    mat, g, bsdf = mats.new('kes_visor')
    co = _rest(g)
    crack = mats.cracks(g, co, 9.0, 0.02, warp=0.5)
    g.link(g.mix(g.math('MULTIPLY', crack, 0.7), PAL['glass'], '#6E7A7C'), bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.06
    bsdf.inputs['Coat Weight'].default_value = 1.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.9
    return mat


def materials():
    return {
        'liner': liner_mat(),
        'skin': skin_mat(),
        'eye': flat_mat('kes_eye', PAL['eye'], 0.25, far=False),
        'hair': flat_mat('kes_hair', PAL['hair'], 0.5, var=0.12),
        'boot': flat_mat('kes_boot', PAL['dark'], 0.62, wear='#3C4146', mud_top=0.16),
        'sole': flat_mat('kes_sole', PAL['sole'], 0.9, mud_top=0.06),
        'cuff': flat_mat('kes_cuff', PAL['dark'], 0.8, var=0.1),
        'strap': flat_mat('kes_strap', PAL['accent'], 0.62, wear='#B46A3C', var=0.1),
        'boot_strap': flat_mat('kes_boot_strap', '#2F3337', 0.6, wear='#4A4F54', mud_top=0.10),
        'metal': flat_mat('kes_metal', PAL['metal'], 0.34, metal=0.9, wear=PAL['metal_wear']),
        'plate': flat_mat('kes_plate', PAL['plate'], 0.55, wear=PAL['wear'], var=0.08),
        'grille': flat_mat('kes_grille', PAL['grille'], 0.6),
        'antenna': flat_mat('kes_antenna', PAL['antenna'], 0.4, metal=0.5),
        'orrin': mats.emissive('kes_orrin', PAL['orrin'], 2.2),  # dim: ORRIN is mostly asleep
        'visor_line': mats.emissive('kes_visor_line', PAL['orrin'], 5.0),
        'glass': visor_mat(),
        'shell': flat_mat('kes_shell', PAL['plate'], 0.55, wear=PAL['wear'], var=0.08),
        'dark': flat_mat('kes_pack_dark', PAL['dark'], 0.7),
    }


# Assembly ----------------------------------------------------------------------------------------------------------

def _finish(obj, arm, subdiv=1, extra=None):
    _store_rest(obj.data, extra)
    obj.parent = arm
    mod = obj.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    if subdiv:
        sub = obj.modifiers.new('sub', 'SUBSURF')
        sub.levels = 1
        sub.render_levels = subdiv
    return obj


def build(arm, coll, pod_coll):
    """Builds every mesh on `arm`. Returns {name: object}."""
    M = materials()
    objs = {}
    cage = liner_cage(coll)
    liner = bpy.data.objects.new('kes_liner', cage)
    coll.objects.link(liner)
    cage.materials.append(M['liner'])
    for p in cage.polygons:
        p.use_smooth = True

    def pin(v):
        if v.z > 1.068 and abs(v.y) < 0.075:
            return {'spine_03': 1.0}
        return None

    weights = skin_weights(cage, arm, pin=pin)
    _apply_weights(liner, weights)
    quilt = [_quilt_coord(v.co, w) for v, w in zip(cage.vertices, weights)]
    bpy.context.view_layer.update()
    objs['liner'] = liner

    head = head_parts()
    objs['head'] = head.build('kes_head', [M['skin'], M['eye'], M['hair']], coll)
    hair = geo.Parts()
    hair.add(hair_mesh(), {'head': 1.0})
    for lock in locks():
        hair.add(lock, {'head': 1.0})
    objs['hair'] = hair.build('kes_hair', [M['hair']], coll)
    neck = geo.Parts()
    geom, w = neck_part()
    neck.add(geom, w)
    objs['neck'] = neck.build('kes_neck', [M['skin']], coll)
    hands = geo.Parts()
    for s in rig.SIDES:
        hand_parts(hands, s)
    objs['hands'] = hands.build('kes_hands', [M['skin']], coll)
    boots = geo.Parts()
    for s in rig.SIDES:
        boot_parts(boots, s, (0, 1, 2))
    objs['boots'] = boots.build('kes_boots', [M['boot'], M['sole'], M['boot_strap']], coll)
    gear = geo.Parts()
    names = ['metal', 'plate', 'grille', 'antenna', 'cuff', 'strap', 'orrin']
    gear_parts(gear, cage, liner, {n: i for i, n in enumerate(names)})
    objs['gear'] = gear.build('kes_gear', [M[n] for n in names], coll)

    pod = geo.Parts()
    pnames = ['plate', 'glass', 'orrin', 'metal', 'dark']
    pslots = {n: i for i, n in enumerate(pnames)}
    helmet_parts(pod, pslots)
    pack_and_caps(pod, pslots, liner)
    objs['pod'] = pod.build('kes_pod_gear', [M['shell'], M['glass'], M['visor_line'], M['metal'], M['dark']],
                            pod_coll)
    shell = bpy.data.objects.new('kes_shell', shell_mesh(cage))
    pod_coll.objects.link(shell)
    shell.data.materials.append(M['shell'])
    for p in shell.data.polygons:
        p.use_smooth = True
    sol = shell.modifiers.new('thick', 'SOLIDIFY')
    sol.thickness = 0.014
    sol.offset = 1.0
    objs['shell'] = shell

    _finish(liner, arm, 1, {'quilt': quilt})
    for key in ('head', 'hair', 'hands', 'boots', 'gear', 'pod'):
        _finish(objs[key], arm, 1)
    _finish(objs['neck'], arm, 1)
    _finish(shell, arm, 1)
    shell.modifiers.move(shell.modifiers.find('thick'), len(shell.modifiers) - 1)
    return objs
