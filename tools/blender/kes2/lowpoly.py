"""Kes v2.2's clean low-poly model (the owner, 2026-12-12: "clean, studio-grade stylized low-poly character art",
built by "direct polygonal modeling", no voxel remeshing). Every part is edge loops placed by hand-set numbers on
his own skeleton, so the topology is clean quads, the limbs round, the shading smooth:

- `body`: one closed mesh: the pullover's torso (16-sided rings), the sleeves extruded from 8-edge shoulder sockets,
  the trousers' hips splitting at the crotch into two 10-sided legs that taper to the ankle, a clean hem lip, the
  dark socks below it running into the shoes;
- `head`: the head and neck as one loft (16-sided rings): a smooth oval, a gentle curve at the back of the skull, a
  soft chin and jaw, a slender neck; no face, no ears;
- `hair`: a single faceted cap over the scalp: triangular bangs across the forehead, sideburns at the temples, a
  neat taper at the nape;
- `mitten`: a palm and one finger block (8-sided rings, a slight curl, squared knuckles) and an angled thumb;
- `shoe`: a slim slip-on loft that hugs the heel and tapers to a rounded toe, its sole a darker band.

Proportions: a slim boy of about ten, 1.32 m with his hair; sloped shoulders a little narrower than his hips; arms
hanging about 40 degrees below level, the fingertips at mid-thigh when lowered; straight legs under the hips.
Coordinates: metres, x his left, y his back, z up (Blender's; the exporter turns them y-up).
"""

import math

import numpy as np

from . import geom

TAU = 2.0 * math.pi


def unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / max(float(np.linalg.norm(v)), 1e-12)


# -- the skeleton ---------------------------------------------------------------------------------------------------

def skeleton():
    """Joint positions (both sides)."""
    J = {
        'root': np.zeros(3), 'pelvis': np.array([0.0, 0.0, 0.700]), 'spine1': np.array([0.0, 0.004, 0.780]),
        'spine2': np.array([0.0, 0.006, 0.870]), 'spine3': np.array([0.0, 0.004, 0.960]),
        'neck': np.array([0.0, -0.004, 1.042]), 'head': np.array([0.0, -0.012, 1.112]),
        'crown': np.array([0.0, -0.010, 1.300]),
    }
    for s, sx in (('L', 1.0), ('R', -1.0)):
        sh = np.array([sx * 0.080, -0.003, 0.996])
        ua = unit([sx * 0.766, -0.05, -0.643])  # the upper arm: 40 degrees below level, a little forward
        el = sh + 0.205 * ua
        uf = unit([sx * 0.740, -0.17, -0.650])  # the forearm, a soft bend forward at the elbow
        wr = el + 0.180 * uf
        uh = unit([sx * 0.700, -0.17, -0.690])
        back = unit(np.array([0.0, 1.0, 0.0]) - uh * uh[1])  # across the hand, toward the little finger
        inward = unit(np.cross(uh, back)) * (1.0 if np.cross(uh, back)[0] * sx < 0 else -1.0)  # the palm's side
        J.update({
            f'clavicle_{s}': np.array([sx * 0.016, -0.004, 1.030]), f'shoulder_{s}': sh, f'elbow_{s}': el,
            f'wrist_{s}': wr, f'knuckles_{s}': wr + 0.058 * uh, f'tip_{s}': wr + 0.110 * uh,
            f'hip_{s}': np.array([sx * 0.066, 0.0, 0.665]), f'knee_{s}': np.array([sx * 0.070, -0.006, 0.385]),
            f'ankle_{s}': np.array([sx * 0.074, 0.004, 0.068]), f'ball_{s}': np.array([sx * 0.076, -0.080, 0.022]),
            f'toe_{s}': np.array([sx * 0.076, -0.118, 0.022]),
        })
        t1 = wr + 0.020 * uh - 0.016 * back + 0.008 * inward
        t2 = t1 + 0.020 * unit(0.70 * uh - 0.35 * back + 0.35 * inward)
        t3 = t2 + 0.017 * unit(0.85 * uh - 0.10 * back + 0.45 * inward)
        J.update({f'thumb1_{s}': t1, f'thumb2_{s}': t2, f'thumb3_{s}': t3, f'hand_up_{s}': uh,
                  f'hand_back_{s}': back, f'hand_in_{s}': inward})
    return J


def bones(J):
    """The 35 game bones: head, tail, and a direction their local z should face (their roll)."""
    fwd = np.array([0.0, -1.0, 0.0])
    out = {
        'root': (J['root'], J['root'] + np.array([0.0, 0.0, 0.12]), fwd),
        'pelvis': (J['pelvis'], J['spine1'], fwd), 'spine_01': (J['spine1'], J['spine2'], fwd),
        'spine_02': (J['spine2'], J['spine3'], fwd), 'spine_03': (J['spine3'], J['neck'], fwd),
        'neck': (J['neck'], J['head'], fwd), 'head': (J['head'], J['crown'], fwd),
    }
    for s in 'LR':
        mid_f = 0.5 * (J[f'elbow_{s}'] + J[f'wrist_{s}'])
        mid_t = 0.5 * (J[f'hip_{s}'] + J[f'knee_{s}'])
        mid_h = 0.5 * (J[f'knuckles_{s}'] + J[f'tip_{s}'])
        back = J[f'hand_back_{s}']
        out.update({
            f'shoulder_{s}': (J[f'clavicle_{s}'], J[f'shoulder_{s}'], fwd),
            f'upper_arm_{s}': (J[f'shoulder_{s}'], J[f'elbow_{s}'], fwd),
            f'forearm_{s}': (J[f'elbow_{s}'], J[f'wrist_{s}'], fwd),
            f'forearm_twist_{s}': (mid_f, J[f'wrist_{s}'], fwd),
            f'hand_{s}': (J[f'wrist_{s}'], J[f'knuckles_{s}'], -back),
            f'thumb_01_{s}': (J[f'thumb1_{s}'], J[f'thumb2_{s}'], -back),
            f'thumb_02_{s}': (J[f'thumb2_{s}'], J[f'thumb3_{s}'], -back),
            f'fingers_01_{s}': (J[f'knuckles_{s}'], mid_h, -back),
            f'fingers_02_{s}': (mid_h, J[f'tip_{s}'], -back),
            f'thigh_{s}': (J[f'hip_{s}'], J[f'knee_{s}'], fwd),
            f'thigh_twist_{s}': (mid_t, J[f'knee_{s}'], fwd),
            f'shin_{s}': (J[f'knee_{s}'], J[f'ankle_{s}'], fwd),
            f'foot_{s}': (J[f'ankle_{s}'], J[f'ball_{s}'], np.array([0.0, 0.0, 1.0])),
            f'toe_{s}': (J[f'ball_{s}'], J[f'toe_{s}'], np.array([0.0, 0.0, 1.0])),
        })
    return out


# -- helpers ----------------------------------------------------------------------------------------------------------

class Mesh:
    def __init__(self):
        self.v = []
        self.f = []

    def add(self, p):
        self.v.append(np.asarray(p, dtype=np.float64))
        return len(self.v) - 1

    def ring(self, pts):
        return [self.add(p) for p in pts]

    def bridge(self, a, b):
        """Quads between two loops of the same length (closed)."""
        n = len(a)
        for i in range(n):
            j = (i + 1) % n
            self.f.append((a[i], a[j], b[j], b[i]))

    def fan(self, loop, centre, flip=False):
        c = self.add(centre)
        n = len(loop)
        for i in range(n):
            j = (i + 1) % n
            self.f.append((loop[j], loop[i], c) if not flip else (loop[i], loop[j], c))

    def arrays(self):
        return np.array(self.v), [tuple(f) for f in self.f]


def outward(verts, faces, centre=None):
    """Winds every face outward (normal away from the part's centre), face by face; fine for convex-ish parts."""
    c = verts.mean(axis=0) if centre is None else centre
    out = []
    for f in faces:
        p = verts[list(f)]
        n = np.cross(p[1] - p[0], p[2] - p[0])
        out.append(tuple(reversed(f)) if np.dot(n, p.mean(axis=0) - c) < 0 else tuple(f))
    return out


def orient(verts, faces):
    """Makes the winding consistent across the mesh (edge by edge), then outward by signed volume."""
    import collections
    faces = [list(f) for f in faces]
    edge_faces = collections.defaultdict(list)
    for i, f in enumerate(faces):
        for k in range(len(f)):
            edge_faces[frozenset((f[k], f[(k + 1) % len(f)]))].append(i)
    seen = [False] * len(faces)
    for start in range(len(faces)):
        if seen[start]:
            continue
        seen[start] = True
        stack = [start]
        while stack:
            i = stack.pop()
            f = faces[i]
            for k in range(len(f)):
                a, b = f[k], f[(k + 1) % len(f)]
                for j in edge_faces[frozenset((a, b))]:
                    if seen[j]:
                        continue
                    g = faces[j]
                    # a consistent neighbour runs the shared edge the other way (b -> a)
                    same = any(g[m] == a and g[(m + 1) % len(g)] == b for m in range(len(g)))
                    if same:
                        g.reverse()
                    seen[j] = True
                    stack.append(j)
    vol = 0.0
    for f in faces:
        p0 = verts[f[0]]
        for k in range(1, len(f) - 1):
            vol += np.dot(p0, np.cross(verts[f[k]], verts[f[k + 1]]))
    if vol < 0:
        faces = [f[::-1] for f in faces]
    return [tuple(f) for f in faces]


def superellipse(a, w, d, n):
    c, s = np.cos(a), np.sin(a)
    return w * np.sign(c) * np.abs(c) ** (2.0 / n), d * np.sign(s) * np.abs(s) ** (2.0 / n)


def frame(axis, ref):
    a = unit(axis)
    u = unit(np.asarray(ref, dtype=np.float64) - a * np.dot(ref, a))
    return u, np.cross(a, u)


# -- the body: torso, sleeves, trousers, socks ---------------------------------------------------------------------

# the torso's rings: height, centre y, half width, half depth (a rounded rectangle, 16 around)
TORSO = [
    (0.612, 0.004, 0.092, 0.066),  # the crotch: the legs split off here
    (0.645, 0.003, 0.101, 0.070),  # hips and seat
    (0.690, 0.000, 0.102, 0.070),  # the pullover's hem over them
    (0.760, -0.002, 0.097, 0.067),  # waist (a boy's: hardly any)
    (0.840, -0.004, 0.098, 0.068),
    (0.910, -0.006, 0.099, 0.068),  # chest, soft and flat
    (0.958, -0.006, 0.094, 0.064),  # the shoulder sockets start
    (0.990, -0.004, 0.086, 0.058),  # the sockets' middle
    (1.016, -0.003, 0.072, 0.050),  # the sockets' top: the shoulders slope from here
    (1.036, -0.003, 0.052, 0.042),  # the yoke
    (1.050, -0.004, 0.035, 0.033),  # the neck's opening (the head's neck goes in; the collar covers it)
]
SOCKET_RINGS = (6, 7, 8)
TORSO_N = 16  # vertex k sits at angle k * 22.5 degrees, from his left (+x) toward his back (+y)
HEM_Z = 0.672
# the sleeves: distance along the arm from the shoulder joint, radius
SLEEVE = [(0.040, 0.033), (0.090, 0.0315), (0.150, 0.0305), (0.205, 0.0295), (0.260, 0.0285), (0.320, 0.0275),
          (0.372, 0.0265)]
SLEEVE_END = 0.372  # past the elbow: along the forearm (the cuff band covers the end, the hand goes in)
# the legs: height, radius (round, a little deeper than wide)
LEG = [(0.585, 0.057), (0.530, 0.054), (0.470, 0.050), (0.420, 0.046), (0.385, 0.043), (0.335, 0.0425),
       (0.275, 0.0415), (0.215, 0.0395), (0.160, 0.0375), (0.122, 0.0362), (0.106, 0.0358),  # the hem
       (0.1035, 0.0352), (0.0990, 0.0266),  # the hem's lip, the sock tucked under it
       (0.082, 0.0258), (0.060, 0.0252)]  # the sock, into the shoe
LEG_BOTTOM = 0.050
HEM_LIP_Z = 0.1035  # trousers above, socks below


def _leg_centre(J, s, z):
    hip, knee, ankle = J[f'hip_{s}'], J[f'knee_{s}'], J[f'ankle_{s}']
    if z >= knee[2]:
        t = (hip[2] - z) / (hip[2] - knee[2])
        return hip + t * (knee - hip)
    t = (knee[2] - z) / (knee[2] - ankle[2])
    return knee + t * (ankle - knee)


def body(J):
    """The pullover's torso and sleeves and the trousers and socks: one closed mesh. Also returns per face a region
    ('top', 'trousers', 'sock')."""
    m = Mesh()
    ang = np.arange(TORSO_N) * TAU / TORSO_N
    rings = []
    for z, cy, w, d in TORSO:
        x, y = superellipse(ang, w, d, 2.4)
        rings.append(m.ring([(x[k], cy + y[k], z) for k in range(TORSO_N)]))
    # the shoulder sockets: the 2x2 faces around vertex 0 (his left) and 8 (his right) of the middle socket ring
    holes = {}
    for s, k0 in (('L', 0), ('R', 8)):
        ka, kb = (k0 - 1) % TORSO_N, (k0 + 1) % TORSO_N
        r0, r1, r2 = (rings[i] for i in SOCKET_RINGS)
        holes[s] = [r0[ka], r0[k0], r0[kb], r1[kb], r2[kb], r2[k0], r2[ka], r1[ka]]
    skip = set()
    for s, k0 in (('L', 0), ('R', 8)):
        for i in SOCKET_RINGS[:2]:
            for kk in ((k0 - 1) % TORSO_N, k0):
                skip.add((i, kk))
    for i in range(len(rings) - 1):
        for k in range(TORSO_N):
            if (i, k) in skip:
                continue
            k2 = (k + 1) % TORSO_N
            m.f.append((rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]))
    # the sleeves
    for s in 'LR':
        sh, el, wr = J[f'shoulder_{s}'], J[f'elbow_{s}'], J[f'wrist_{s}']
        loop = holes[s]
        lp = np.array([m.v[i] for i in loop])
        prev = loop
        ua, uf = unit(el - sh), unit(wr - el)
        lu = float(np.linalg.norm(el - sh))
        u0, v0 = frame(ua, [0.0, 0.0, 1.0])
        rel = lp - sh
        angles = np.arctan2(rel @ v0, rel @ u0)
        for t, r in SLEEVE:
            if t <= lu:
                c, axis = sh + ua * t, ua
            else:
                c, axis = el + uf * (t - lu), uf
            u, v = frame(axis, u0)
            pts = [c + r * (math.cos(a) * u + math.sin(a) * v) for a in angles]
            cur = m.ring(pts)
            m.bridge(prev, cur)
            prev = cur
        m.fan(prev, el + uf * (SLEEVE_END - lu + 0.006))
    # the legs: the bottom ring splits at the crotch into two loops of ten
    bottom = rings[0]
    front, back = bottom[12], bottom[4]  # vertex 12 faces front (-y), 4 back (+y)
    crotch = m.add((0.0, 0.002, 0.592))
    sides = {'L': [13, 14, 15, 0, 1, 2, 3], 'R': [11, 10, 9, 8, 7, 6, 5]}
    for s in 'LR':
        loop = [front] + [bottom[k] for k in sides[s]] + [back, crotch]
        lp = np.array([m.v[i] for i in loop])
        c0 = _leg_centre(J, s, 0.60)
        angles = np.arctan2(lp[:, 1] - c0[1], lp[:, 0] - c0[0])
        prev = loop
        for z, r in LEG:
            c = _leg_centre(J, s, z)
            pts = [(c[0] + r * math.cos(a), c[1] + 1.04 * r * math.sin(a), z) for a in angles]
            cur = m.ring(pts)
            m.bridge(prev, cur)
            prev = cur
        m.fan(prev, _leg_centre(J, s, LEG_BOTTOM))
    verts, faces = m.arrays()
    faces = orient(verts, faces)
    region = []
    for f in faces:
        z = verts[list(f)][:, 2].mean()
        sleeve = np.abs(verts[list(f)][:, 0]).mean() > 0.115
        if z > HEM_Z or sleeve:
            region.append('top')
        elif z > HEM_LIP_Z - 0.001:
            region.append('trousers')
        else:
            region.append('sock')
    return verts, faces, region


def torso_section(z):
    """The torso's centre y, half width and half depth at height z (for the hem band and the receiver)."""
    k = np.array(TORSO)
    return tuple(float(np.interp(z, k[:, 0], k[:, i])) for i in (1, 2, 3))


# -- the head and neck ----------------------------------------------------------------------------------------------

# rings from the neck up: height, centre y, half width, front depth, back depth (16 around)
HEAD = [
    (1.028, -0.004, 0.0275, 0.0275, 0.0275),
    (1.060, -0.008, 0.0265, 0.0265, 0.0270),
    (1.082, -0.016, 0.0300, 0.0360, 0.0290),  # under the jaw: the chin comes forward
    (1.092, -0.026, 0.0420, 0.0560, 0.0330),
    (1.105, -0.022, 0.0540, 0.0720, 0.0430),  # the jaw
    (1.125, -0.018, 0.0625, 0.0820, 0.0600),
    (1.150, -0.015, 0.0680, 0.0880, 0.0740),  # cheeks
    (1.180, -0.012, 0.0705, 0.0905, 0.0835),  # eyes' height
    (1.212, -0.010, 0.0710, 0.0890, 0.0870),  # widest
    (1.245, -0.009, 0.0660, 0.0800, 0.0820),
    (1.272, -0.009, 0.0540, 0.0640, 0.0680),
    (1.291, -0.009, 0.0340, 0.0400, 0.0440),
]
HEAD_TOP = np.array([0.0, -0.009, 1.300])
HEAD_N = 16


def _head_ring(z, cy, w, df, db, a):
    """Points of one head ring at angles a (0 at his front, -y; increasing toward his left): front flatter."""
    c, s = np.cos(a), np.sin(a)
    front = 0.5 * (1.0 + c)
    depth = df * front + db * (1.0 - front)
    n = 2.0 + 0.5 * front  # the face is flatter than the back of the head
    x = w * np.sign(s) * np.abs(s) ** (2.0 / n)
    y = -depth * np.sign(c) * np.abs(c) ** (2.0 / n)
    return np.stack([x, cy + y, np.full_like(a, z)], axis=1)


def head():
    m = Mesh()
    a = np.arange(HEAD_N) * TAU / HEAD_N
    prev = None
    first = None
    for z, cy, w, df, db in HEAD:
        cur = m.ring(_head_ring(z, cy, w, df, db, a))
        if prev is None:
            first = cur
        else:
            m.bridge(prev, cur)
        prev = cur
    m.fan(prev, HEAD_TOP)
    m.fan(first, (0.0, HEAD[0][1], HEAD[0][0] - 0.004))
    verts, faces = m.arrays()
    return verts, orient(verts, faces)


def head_surface(a, z):
    """A point on the head at angle a and height z (interpolated between its rings)."""
    k = np.array(HEAD)
    cy, w, df, db = (float(np.interp(z, k[:, 0], k[:, i])) for i in (1, 2, 3, 4))
    return _head_ring(z, cy, w, df, db, np.array([a]))[0]


# -- the hair cap ---------------------------------------------------------------------------------------------------

HAIR_COLS = 24
# the hairline's height by angle (degrees from his front toward his left), symmetric: the forehead, the temples'
# sideburns, behind where the ears would be, the nape
HAIRLINE = [(0, 1.212), (30, 1.214), (55, 1.200), (75, 1.168), (90, 1.150), (105, 1.160), (125, 1.165),
            (150, 1.128), (180, 1.104)]
THICK_TOP, THICK_RIM = 0.013, 0.006
# bangs: triangular points across the forehead (angle in degrees, length below the hairline)
BANGS = [(-60, 0.009), (-45, 0.015), (-30, 0.020), (-15, 0.016), (0, 0.016), (15, 0.020), (30, 0.015), (45, 0.009)]


def _hairline(deg):
    xs = [d for d, _z in HAIRLINE]
    zs = [z for _d, z in HAIRLINE]
    return float(np.interp(abs(((deg + 180.0) % 360.0) - 180.0), xs, zs))


def hair():
    """The hair: a faceted cap (flat-shaded planes), rows from the crown to the hairline, its rim turned in."""
    m = Mesh()
    cols = np.arange(HAIR_COLS) * TAU / HAIR_COLS
    rows = 6
    grid = []
    for i in range(1, rows + 1):
        row = []
        for a in cols:
            zl = _hairline(math.degrees(a))
            z = HEAD_TOP[2] - 0.002 - (HEAD_TOP[2] - 0.002 - zl) * (i / rows) ** 1.35
            p = head_surface(a, z)
            c = np.array([0.0, p[1] * 0.3 - 0.006, min(z, 1.20)])
            nrm = unit(p - c)
            thick = THICK_TOP + (THICK_RIM - THICK_TOP) * (i / rows) ** 1.5
            row.append(m.add(p + nrm * thick))
        grid.append(row)
    first = np.array([m.v[i] for i in grid[0]])
    top = m.add(np.array([first[:, 0].mean(), first[:, 1].mean(), first[:, 2].max() + 0.0025]))  # a round crown
    for k in range(HAIR_COLS):
        m.f.append((top, grid[0][k], grid[0][(k + 1) % HAIR_COLS]))
    for i in range(rows - 1):
        m.bridge(grid[i], grid[i + 1])
    rim = grid[-1]
    # the underside: the rim turned in, just under the scalp
    under = []
    for k, a in enumerate(cols):
        zl = _hairline(math.degrees(a))
        p = head_surface(a, zl + 0.004)
        c = np.array([0.0, p[1] * 0.3 - 0.006, min(zl, 1.20)])
        under.append(m.add(p - unit(p - c) * 0.002))
    # bangs: a triangle between each pair of rim points over the forehead, pointing down
    bang_at = {}
    for deg, length in BANGS:
        k = int(round((deg % 360) / (360.0 / HAIR_COLS))) % HAIR_COLS
        bang_at[k] = length
    for k in range(HAIR_COLS):
        k2 = (k + 1) % HAIR_COLS
        if k in bang_at:
            a = cols[k] + 0.5 * TAU / HAIR_COLS
            zl = _hairline(math.degrees(a)) - bang_at[k]
            p = head_surface(a, zl)
            c = np.array([0.0, p[1] * 0.3 - 0.006, min(zl, 1.20)])
            tip = m.add(p + unit(p - c) * 0.004)
            m.f.append((rim[k], tip, rim[k2]))
            m.f.append((under[k2], tip, under[k]))
            m.f.append((rim[k], under[k], tip))
            m.f.append((rim[k2], tip, under[k2]))
        else:
            m.f.append((rim[k], under[k], under[k2], rim[k2]))
    verts, faces = m.arrays()
    return verts, outward(verts, faces, np.array([0.0, -0.01, 1.17]))


# -- the hands ------------------------------------------------------------------------------------------------------

# the mitten's rings along the hand: distance from the wrist, half width, half thickness, curl toward the palm
MITTEN = [(-0.022, 0.0170, 0.0150, 0.0), (0.000, 0.0205, 0.0150, 0.0), (0.028, 0.0262, 0.0140, 0.0),
          (0.056, 0.0270, 0.0130, 0.002), (0.078, 0.0254, 0.0116, 0.005), (0.096, 0.0228, 0.0102, 0.008),
          (0.107, 0.0182, 0.0088, 0.010)]
MITTEN_N = 8


def mitten(J, s):
    m = Mesh()
    wr, uh, back, inward = J[f'wrist_{s}'], J[f'hand_up_{s}'], J[f'hand_back_{s}'], J[f'hand_in_{s}']
    a = np.arange(MITTEN_N) * TAU / MITTEN_N + TAU / 16
    prev = first = None
    for t, w, th, curl in MITTEN:
        x, y = superellipse(a, w, th, 3.2 if t > 0.05 else 2.6)  # squarer at the knuckles: clean planes
        c = wr + uh * t + inward * curl
        cur = m.ring([c + x[k] * back + y[k] * inward for k in range(MITTEN_N)])
        if prev is None:
            first = cur
        else:
            m.bridge(prev, cur)
        prev = cur
    m.fan(prev, wr + uh * 0.1125 + inward * 0.0105)
    m.fan(first, wr - uh * 0.03)
    # the thumb: an angled tube from the palm's index side
    t1, t2, t3 = J[f'thumb1_{s}'], J[f'thumb2_{s}'], J[f'thumb3_{s}']
    ta = np.arange(6) * TAU / 6
    prev = None
    for p, q, r in ((t1 - 0.006 * unit(t2 - t1), t2, 0.0105), (t2, t3, 0.0095), (t3, t3 + (t3 - t2), 0.0084)):
        u, v = frame(q - p, inward)
        cur = m.ring([p + r * (math.cos(x) * u + math.sin(x) * v) for x in ta])
        if prev is not None:
            m.bridge(prev, cur)
        else:
            m.fan(cur, p - 0.004 * unit(t2 - t1))
        prev = cur
    m.fan(prev, t3 + 0.006 * unit(t3 - t2))
    verts, faces = m.arrays()
    return verts, orient_islands(verts, faces)


def orient_islands(verts, faces):
    """`orient` for a mesh of several closed islands (each made consistent, each outward)."""
    import collections
    parent = list(range(len(verts)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for f in faces:
        for x in f[1:]:
            parent[find(x)] = find(f[0])
    groups = collections.defaultdict(list)
    for i, f in enumerate(faces):
        groups[find(f[0])].append(i)
    out = list(faces)
    for idx in groups.values():
        sub = orient(verts, [faces[i] for i in idx])
        for i, f in zip(idx, sub):
            out[i] = f
    return out


# -- the shoes ------------------------------------------------------------------------------------------------------

# the slip-on's rings along the foot from the heel: distance from the ankle, half width, top height, toe drop
SHOE = [(-0.044, 0.010, 0.030), (-0.038, 0.020, 0.046), (-0.026, 0.026, 0.054), (-0.006, 0.029, 0.058),
        (0.020, 0.031, 0.052), (0.050, 0.033, 0.042), (0.078, 0.032, 0.035), (0.098, 0.028, 0.030),
        (0.112, 0.021, 0.026), (0.121, 0.011, 0.022)]
SHOE_N = 12
SOLE_Z = 0.006  # the sole: the shoe below this height (darker)


def shoe(J, s):
    """A slip-on: rings along the foot, flat underneath, hugging the heel, tapering to a rounded toe. Returns
    verts, faces, and per face 'boot' or 'sole'."""
    m = Mesh()
    ankle, toe = J[f'ankle_{s}'], J[f'toe_{s}']
    f = unit(np.array([toe[0] - ankle[0], toe[1] - ankle[1], 0.0]))
    lat = np.cross(np.array([0.0, 0.0, 1.0]), f)
    base = np.array([ankle[0], ankle[1], 0.0])
    a = np.arange(SHOE_N) * TAU / SHOE_N  # 0 at the top, round the side
    prev = first = None
    for t, w, h in SHOE:
        pts = []
        for x in a:
            c, sn = math.cos(x), math.sin(x)
            z = 0.5 * h * (1.0 + c)  # top to bottom
            z = max(z, 0.0) if c > -0.9 else 0.0
            side = w * math.copysign(abs(sn) ** 0.7, sn)
            if c < -0.5:  # flatten the bottom
                z = 0.0
            pts.append(base + f * t + lat * side + np.array([0.0, 0.0, z]))
        cur = m.ring(pts)
        if prev is None:
            first = cur
        else:
            m.bridge(prev, cur)
        prev = cur
    m.fan(prev, base + f * (SHOE[-1][0] + 0.004) + np.array([0.0, 0.0, 0.010]))
    m.fan(first, base + f * (SHOE[0][0] - 0.003) + np.array([0.0, 0.0, 0.016]))
    verts, faces = m.arrays()
    faces = orient(verts, faces)
    region = ['sole' if verts[list(fc)][:, 2].max() < SOLE_Z else 'boot' for fc in faces]
    return verts, faces, region


__all__ = ['skeleton', 'bones', 'body', 'head', 'hair', 'mitten', 'shoe', 'torso_section', 'head_surface']
