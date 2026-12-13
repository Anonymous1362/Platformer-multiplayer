"""Kes v2's small parts (docs/RENDER_3D_PLAN.md §4): the top's high collar, cuffs and hem as crisp swept bands,
the boots and their rims, the steel neck ring the collar holds, the receiver clipped at his chest, ORRIN's thin
teal line on the right cuff.

Each part is a `Part`: low verts and faces for the game, an optional denser twin for the bakes, UVs in metres where
the shape has a natural layout (bands), a texture region, and how it is skinned (carried from the body or rigid).
"""

import math

import numpy as np

from . import body as B, config as C, figure as F, geom
from .looks import pick


class Part:
    def __init__(self, name, verts, faces, region, uv=None, hi=None, rigid=None, material='kes', smooth=True):
        self.name = name
        self.verts = np.asarray(verts, dtype=np.float64)
        self.faces = [tuple(f) for f in faces]
        self.region = region
        self.uv = uv  # per-face corner UVs in metres, or None (unwrapped in Blender)
        self.hi = hi  # (verts, faces) for the bakes, or None (the low mesh, subdivided)
        self.rigid = rigid  # a bone name, or None (weights carried from the nearest body surface)
        self.material = material
        self.smooth = smooth


def _arc_strip(sec, a0, a1, profile, steps):
    """A short band over angles a0..a1 (radians, as in the section), closed with flat end caps."""
    m = len(profile)
    verts, faces = [], []
    for i in range(steps + 1):
        a = a0 + (a1 - a0) * i / steps
        r = np.interp(a, sec.angles, sec.radii, period=2 * math.pi)
        for dr, dn in profile:
            verts.append(sec.centre + (r + dr) * (math.cos(a) * sec.u + math.sin(a) * sec.v) + dn * sec.axis)
    for i in range(steps):
        for j in range(m):
            j2 = (j + 1) % m
            faces.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j2, i * m + j2))
    faces.append(tuple(range(m - 1, -1, -1)))
    faces.append(tuple(steps * m + j for j in range(m)))
    return np.array(verts), faces


def _sphere(centre, radius, seg=10, rings=7):
    verts = [centre + np.array([0.0, 0.0, -radius])]
    for i in range(1, rings):
        lat = -math.pi / 2 + math.pi * i / rings
        for j in range(seg):
            lon = 2 * math.pi * j / seg
            verts.append(centre + radius * np.array([math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon),
                                                     math.sin(lat)]))
    verts.append(centre + np.array([0.0, 0.0, radius]))
    top = len(verts) - 1
    faces = [(0, 1 + (j + 1) % seg, 1 + j) for j in range(seg)]
    for i in range(rings - 2):
        a, b = 1 + i * seg, 1 + (i + 1) * seg
        for j in range(seg):
            j2 = (j + 1) % seg
            faces.append((a + j, a + j2, b + j2, b + j))
    last = 1 + (rings - 2) * seg
    faces += [(last + j, last + (j + 1) % seg, top) for j in range(seg)]
    return np.array(verts), faces


def _box(centre, axes, half, seg=8, rings=6, e=0.25):
    """A rounded box (superquadric) placed by `axes` (3 unit vectors, local x y z) at `centre`."""
    a, b, c = half

    def sp(x, p):
        return math.copysign(abs(x) ** p, x)

    verts = [np.array([0.0, 0.0, -c])]
    for i in range(1, rings):
        lat = -math.pi / 2 + math.pi * i / rings
        for j in range(seg):
            lon = -math.pi + 2 * math.pi * (j + 0.5) / seg
            verts.append(np.array([a * sp(math.cos(lat), e) * sp(math.cos(lon), e),
                                   b * sp(math.cos(lat), e) * sp(math.sin(lon), e), c * sp(math.sin(lat), e)]))
    verts.append(np.array([0.0, 0.0, c]))
    top = len(verts) - 1
    faces = [(0, 1 + (j + 1) % seg, 1 + j) for j in range(seg)]
    for i in range(rings - 2):
        p, q = 1 + i * seg, 1 + (i + 1) * seg
        for j in range(seg):
            j2 = (j + 1) % seg
            faces.append((p + j, p + j2, q + j2, q + j))
    last = 1 + (rings - 2) * seg
    faces += [(last + j, last + (j + 1) % seg, top) for j in range(seg)]
    m = np.stack(axes, axis=1)
    return np.array([centre + m @ v for v in verts]), faces


def _tube(points, radii, sides=5):
    points = [np.asarray(p, dtype=np.float64) for p in points]
    verts, faces = [], []
    n = len(points)
    prev = None
    for i, p in enumerate(points):
        t = geom.unit((points[min(i + 1, n - 1)] - points[max(i - 1, 0)]))
        ref = prev if prev is not None else np.array([0.0, 0.0, 1.0]) if abs(t[2]) < 0.9 else np.array([1.0, 0, 0])
        u, v = geom.frame(t, ref)
        prev = u
        for s in range(sides):
            a = 2 * math.pi * s / sides
            verts.append(p + radii[i] * (math.cos(a) * u + math.sin(a) * v))
    for i in range(n - 1):
        for s in range(sides):
            s2 = (s + 1) % sides
            faces.append((i * sides + s, i * sides + s2, (i + 1) * sides + s2, (i + 1) * sides + s))
    faces.append(tuple(range(sides - 1, -1, -1)))
    faces.append(tuple((n - 1) * sides + s for s in range(sides)))
    return np.array(verts), faces


CUFF_R = 0.0286  # the sleeve's radius where the cuff band sits
TURNUP_W, TURNUP_T, TURNUP_GAP, TURNUP_IN = 0.024, 0.0035, 0.001, 0.004  # turn-ups: width, thickness, gap, inset


def _sock(secs, n):
    """A sock: a closed tube through the ankle's sections (resampled to n around), capped at both ends."""
    angles = -math.pi + 2 * math.pi * np.arange(n) / n
    rings = []
    for sec in secs:
        r = np.interp(angles, sec.angles, sec.radii, period=2 * math.pi)
        rings.append([sec.centre + r[i] * (math.cos(a) * sec.u + math.sin(a) * sec.v) for i, a in enumerate(angles)])
    verts = [p for ring in rings for p in ring] + [secs[0].centre, secs[-1].centre]
    m = len(rings)
    faces = []
    for i in range(m - 1):
        for j in range(n):
            j2 = (j + 1) % n
            faces.append((i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j))
    bottom, top = m * n, m * n + 1
    faces += [(bottom, (j + 1) % n, j) for j in range(n)]
    faces += [((m - 1) * n + j, (m - 1) * n + (j + 1) % n, top) for j in range(n)]
    verts = np.array(verts)
    f0 = faces[0]
    nrm = np.cross(verts[f0[1]] - verts[f0[0]], verts[f0[2]] - verts[f0[0]])
    if np.dot(nrm, verts[f0[0]] - secs[0].centre) < 0:
        faces = [tuple(reversed(f)) for f in faces]
    return verts, faces
CUFF_OPEN = 0.0215  # the cuff's opening, the hand comes out of


def _sweep(centre, axis, u, v, n, profile_at):
    """A closed tube: at each of `n` angles around `axis`, a closed profile of (radial, axial) points (the same
    count at every angle, ordered like geom.rounded_profile). Returns verts, quads and metric UVs."""
    angles = -math.pi + 2 * math.pi * np.arange(n) / n
    profiles = [np.asarray(profile_at(a), dtype=np.float64) for a in angles]
    m = len(profiles[0])
    verts = np.array([centre + r * (math.cos(a) * u + math.sin(a) * v) + t * axis
                      for a, prof in zip(angles, profiles) for r, t in prof])
    mid = float(np.mean([p[:, 0].mean() for p in profiles]))
    around = 2 * math.pi * mid
    faces, uvs = [], []
    for k in range(n):
        k2 = (k + 1) % n
        u0, u1 = around * k / n, around * (k + 1) / n
        for j in range(m):
            j2 = (j + 1) % m
            seg = np.linalg.norm(np.diff(np.vstack([profiles[k], profiles[k][:1]]), axis=0), axis=1)
            vc = np.concatenate([[0.0], np.cumsum(seg)])
            faces.append((k * m + j, k2 * m + j, k2 * m + j2, k * m + j2))
            uvs.append(((u0, vc[j]), (u1, vc[j]), (u1, vc[j + 1]), (u0, vc[j + 1])))
    return verts, faces, uvs


def _collar(fig, n, arc):
    """The high soft collar the steel ring sits on: a thick-walled tube rising from inside the top, its rim rolled,
    lower at the front (under his chin) than behind."""
    c0, axis, u, v = F.collar_frame()
    r_mid, hw = F.COLLAR['r_mid'], F.COLLAR['half_wall']

    def profile(ang):
        top = float(F.collar_height(ang))
        pts = [(r_mid + hw, -0.025), (r_mid + hw, top - hw)]
        pts += [(r_mid + hw * math.cos(math.pi * i / arc), top - hw + hw * math.sin(math.pi * i / arc))
                for i in range(1, arc)]
        pts += [(r_mid - hw, top - hw), (r_mid - hw, -0.025)]
        return pts

    return _sweep(c0, axis, u, v, n, profile)


def _cuff(fig, s, n, steps):
    c, d = fig.cuff(s)
    u, v = geom.frame(d, np.array([0.0, 0.0, 1.0]))
    sec = geom.Section(c, d, u, v, -math.pi + 2 * math.pi * np.arange(n) / n, np.full(n, CUFF_R))
    return sec, geom.band(sec, geom.rounded_profile(0.015, 0.0026, steps, inset=CUFF_R - CUFF_OPEN))


def build(fig, boot_parts, top):
    """The small parts over figure `fig`: the top's collar, cuffs and hem (crisp swept bands), ORRIN's line on the
    right cuff, the trousers' turn-ups and the socks, the steel ring on the collar, the receiver. `top` is the top's game part (the
    receiver sits on it)."""
    parts = []
    v, f, uv = _collar(fig, 24, 3)
    hv, hf, _ = _collar(fig, 96, 10)
    collar = Part('collar', v, f, 'collar', uv=uv, hi=(hv, hf))
    collar.band = (F.collar_frame()[0], F.collar_frame()[1])
    collar.weight_fix = fig.collar_weights
    parts.append(collar)
    for s in 'LR':
        sec, (v, f, uv) = _cuff(fig, s, 16, 0)
        _hsec, (hv, hf, _) = _cuff(fig, s, 72, 4)
        cuff = Part(f'cuff_{s}', v, f, 'cuff', uv=uv, hi=(hv, hf))
        cuff.band = (sec.centre, sec.axis)
        parts.append(cuff)
        if s == 'R':
            # ORRIN's line: on the back of the right cuff, a 2.6 mm strip just proud of the band.
            look = np.array([-1.0, -0.35, 0.25])
            want = geom.unit(look - sec.axis * np.dot(look, sec.axis))
            centre_ang = math.atan2(want @ sec.v, want @ sec.u)
            ring = geom.Section(sec.centre, sec.axis, sec.u, sec.v, sec.angles, sec.radii + 0.0026 + 0.0004)
            sv, sf = _arc_strip(ring, centre_ang - 0.62, centre_ang + 0.62, geom.rounded_profile(0.0026, 0.0009, 0), 6)
            parts.append(Part('orrin_line', sv, sf, 'orrin', material='orrin', hi=None))
    # The hem: a firm band around the top's lower edge (the trousers go up inside it), on the top's own outline.
    keys = F._spline(F.TOP_KEYS)
    z = F.HEM_Z
    cy, w, d = (float(np.interp(z, keys[:, 0], keys[:, i])) for i in (1, 2, 3))
    hem_c = np.array([0.0, cy, z])
    axis = np.array([0.0, 0.0, 1.0])
    u, v = geom.frame(axis, np.array([0.0, -1.0, 0.0]))
    for n, steps, key in ((24, 0, 'lo'), (96, 4, 'hi')):
        ang = -math.pi + 2 * math.pi * np.arange(n) / n
        r = (np.abs(np.sin(ang) / w) ** 2.5 + np.abs(np.cos(ang) / d) ** 2.5) ** (-1.0 / 2.5)
        out = geom.band(geom.Section(hem_c, axis, u, v, ang, r), geom.rounded_profile(0.016, 0.0028, steps, inset=0.006))
        if key == 'lo':
            hv_lo = out
        else:
            hv, hf, _ = out
    v, f, uv = hv_lo
    hem = Part('hem', v, f, 'hem', uv=uv, hi=(hv, hf))
    hem.band = (hem_c, axis)
    parts.append(hem)
    # The trousers' turn-ups, and the socks between them and the shoes.
    for s in 'LR':
        centre, axis = F.leg_axis(fig, s)
        u, v = geom.frame(axis, np.array([0.0, -1.0, 0.0]))
        for n_around, steps, key in ((16, 0, 'lo'), (64, 4, 'hi')):
            ang = -math.pi + 2 * math.pi * np.arange(n_around) / n_around
            sec = geom.Section(centre, axis, u, v, ang, np.full(n_around, F.LEG_R[2] + TURNUP_GAP))
            out = geom.band(sec, geom.rounded_profile(TURNUP_W, TURNUP_T, steps, inset=TURNUP_IN))
            if key == 'lo':
                tv, tf, tuv = out
            else:
                thv, thf, _ = out
        turnup = Part(f'turnup_{s}', tv, tf, 'turnup', uv=tuv, hi=(thv, thf))
        turnup.band = (centre, axis)
        parts.append(turnup)
        lv, lf = _sock(fig.sock[s], 10)
        hv, hf = _sock(fig.sock[s], 48)
        sock = Part(f'sock_{s}', lv, lf, 'sock', hi=(hv, hf))
        sock.band = (fig.sock[s][0].centre, fig.sock[s][0].axis)
        parts.append(sock)
    # The steel ring the collar holds: rigid, round, gripping the collar a third of the way up.
    c0, axis, r_out = fig.collar()
    centre = c0 + 0.030 * axis
    u, v = geom.frame(axis, np.array([0.0, 1.0, 0.0]))
    for n_around, steps, key in ((24, 0, 'lo'), (96, 5, 'hi')):
        ang = -math.pi + 2 * math.pi * np.arange(n_around) / n_around
        rsec = geom.Section(centre, axis, u, v, ang, np.full(n_around, r_out + 0.0012))
        out = geom.band(rsec, geom.rounded_profile(0.0155, 0.0062, steps, inset=0.0015))
        if key == 'lo':
            v_lo, f_lo, uv_lo = out
        else:
            hv, hf, _ = out
    ring = Part('neck_ring', v_lo, f_lo, 'metal', uv=uv_lo, hi=(hv, hf), rigid='spine_03')
    ring.ring = (centre, axis)
    parts.append(ring)
    parts += receiver(fig, top)
    return parts


def receiver(fig, top):
    """The receiver clipped on the right of his chest (his right is -x), its short bent antenna, and the clip."""
    x, z = -0.050, fig.J['spine-1'][2] - 0.010
    hits = [v for v in top.verts if abs(v[0] - x) < 0.02 and abs(v[2] - z) < 0.02 and v[1] < 0]
    front = min(hits, key=lambda v: v[1])
    # the chest's normal there, from nearby vertices of the top
    n = geom.vertex_normals(top.verts, top.faces)
    near = np.linalg.norm(top.verts - front, axis=1) < 0.025
    normal = geom.unit(n[near].mean(axis=0))
    up = geom.unit(np.array([0.0, 0.0, 1.0]) - normal * normal[2])
    side = np.cross(up, normal)
    half = (0.0185, 0.0125, 0.0058)  # local x (across), y (up), z (out)
    centre = front + normal * (half[2] + 0.0004)
    axes = (side, up, normal)
    v, f = _box(centre, axes, half, 8, 6, 0.3)
    hv, hf = _box(centre, axes, half, 48, 32, 0.22)
    parts = [Part('receiver', v, f, 'receiver', hi=(hv, hf), rigid='spine_03')]
    parts[0].frame = (centre, axes, half)
    # the clip: a flat strap from the box's top over the collar of his top (it hooks into the fabric)
    clip_c = centre + up * (half[1] + 0.0012) - normal * 0.002
    cv, cf = _box(clip_c, axes, (0.008, 0.0035, 0.0016), 6, 4, 0.35)
    parts.append(Part('receiver_clip', cv, cf, 'metal', hi=None, rigid='spine_03'))
    # the antenna: from the box's top outer corner, up 26 mm and bending back
    base = centre + side * (half[0] * 0.65) + up * half[1] * 0.85
    pts = [base, base + up * 0.010 + normal * 0.0008, base + up * 0.019 + normal * 0.0002 + side * 0.0018,
           base + up * 0.026 - normal * 0.0012 + side * 0.0042]
    av, af = _tube(pts, [0.0019, 0.0014, 0.0012, 0.0011], 5)
    hav, haf = _tube(pts, [0.0019, 0.0014, 0.0012, 0.0011], 16)
    tip_v, tip_f = _sphere(pts[-1], 0.0021, 6, 4)
    parts.append(Part('antenna', av, af, 'antenna', hi=(hav, haf), rigid='spine_03'))
    parts.append(Part('antenna_tip', tip_v, tip_f, 'antenna', rigid='spine_03'))
    return parts


def boot_parts(k, Shoe, fig):
    """Both shoes and their soles around the (lifted) bare feet, their collars around the socks (figure `fig`);
    returns {side: shoe}, and the parts."""
    from . import boots
    out, parts = {}, []
    V = k.raw
    body = np.zeros(len(V), bool)
    body[k.body_idx] = True
    for s in 'LR':
        side = V[:, 0] > 0 if s == 'L' else V[:, 0] < 0
        foot = body & side & (V[:, 2] < k.J[f'ankle_{s}'][2] + 0.01)
        ankle, knee = k.J[f'ankle_{s}'], k.J[f'knee_{s}']
        zs = [sec.centre[2] for sec in fig.sock[s]]
        rs = [float(np.max(sec.radii)) for sec in fig.sock[s]]
        shoe = Shoe(s, V[foot], ankle, knee, F.SHOE_TOP, B.SOLE_TOP, float(np.interp(F.SHOE_TOP, zs, rs)))
        hv, hf = shoe.dense(0.0012)
        part = Part(f'shoe_{s}', hv, hf, 'boot', hi=(hv, hf))
        part.boot = shoe
        part.remesh = 150  # QuadriFlow's target for the game mesh (in Blender, `assemble`)
        parts.append(part)
        sv, sf = boots.sole(shoe, 24)
        hsv, hsf = boots.sole(shoe, 96)
        parts.append(Part(f'sole_{s}', sv, sf, 'sole', hi=(hsv, hsf)))
        out[s] = shoe
    return out, parts


# -- Kes v2.2: the same small parts on MakeHuman's dressed body ------------------------------------------------------

COLLAR_WALL = pick(soft=0.0045, slim=0.0032)  # the collar's half wall
COLLAR_CLEAR = pick(soft=0.0025, slim=0.0015)  # its inside clears the neck by this much
COLLAR_BELOW = 0.012  # it starts this far below the neckline, inside the top
# the top's neckline (where the collar rises from): its height at the front and the back, from MakeHuman's neck joint
# (slim: nearly level)
NECKLINE = pick(soft=(-0.057, -0.027), slim=(-0.048, -0.032))
# soft: the collar follows the top's own neck, the ring 13 mm under its rim; slim: a slim band round the neck (the
# top's neck tucked inside it, assemble.cut_head), the ring flush at its base
COLLAR_FIT = pick(soft='body', slim='neck')
COLLAR_BACK_ROOM = pick(soft=0.0, slim=0.005)  # the slim collar's back sits this much further out, on the top's neck
RING_AT = pick(soft=('rim', 0.013), slim=('rim', 0.0045))  # slim: a thin steel edge just under the collar's top
RING_PROFILE = pick(soft=(0.0090, 0.0042), slim=(0.0045, 0.0020))  # the steel ring: height, thickness (slim: thin)
CUFF_BAND = pick(soft=True, slim=True)  # a band at the sleeve's end (slim: a flush hem, just a clean edge)
COLLAR_RIM = pick(soft='rolled', slim='flat')  # slim: a plain fabric edge, not a rolled tube
TURNUPS = pick(soft=True, slim=False)  # slim: a clean, slim hem above the ankle instead of turned-up cuffs
TURNUP2 = (0.022, 0.0034)  # the turn-ups: width, thickness
LEG_HEM = None  # the slim look's trouser hem band (width, thickness), or None: the trousers just end
HEM_MEASURE_UP = pick(soft=0.0, slim=0.010)
HEM_FIT = pick(soft='section', slim='room')  # where the top's hem band takes its outline
HEM2 = pick(soft=(0.016, 0.0028), slim=(0.020, 0.0020))  # the top's hem band: width, thickness
HEM_UP = pick(soft=0.004, slim=0.0)  # its middle above the top's edge (slim: on it, covering where the top ends)
CUFF2 = pick(soft=(0.020, 0.0026), slim=(0.007, 0.0004))  # the cuff band: width, thickness (slim: a thin hem)


def collar_frame_on(neck):
    """The collar's frame from the head's neck column (head.NECK): its base on the column at z 1.0, its axis, and
    the frame across it (u toward his back)."""
    a, b = neck[0], neck[1]
    axis = geom.unit(b - a)
    base = a + axis * ((1.0 - a[2]) / axis[2])
    u, v = geom.frame(axis, np.array([0.0, 1.0, 0.0]))
    return base, axis, u, v


def neck_radius(neck, ang, u, v, t):
    """The head's neck column (head.NECK, its width squashed) at angle `ang` and height `t` along its axis."""
    from . import head as HD
    a, b, ra, rb = neck
    h = np.clip(t / np.linalg.norm(b - a), 0.0, 1.0)
    r = ra + (rb - ra) * h
    d = math.cos(ang) * u + math.sin(ang) * v
    return r / math.sqrt((d[0] / HD.NECK_SQUASH) ** 2 + d[1] ** 2 + d[2] ** 2)


def neckline_plane(k):
    """The top's neckline: a plane through the body's front at NECKLINE[0] and its back at NECKLINE[1]."""
    V = k.hi.verts
    body = np.zeros(len(V), bool)
    body[k.body_idx] = True
    mid = body & (np.abs(V[:, 0]) < 0.012) & (np.abs(V[:, 1] + 0.02) < 0.10)
    zf, zb = (k.J['neck'][2] + d for d in NECKLINE)
    front = mid & (np.abs(V[:, 2] - zf) < 0.004)
    back = mid & (np.abs(V[:, 2] - zb) < 0.004)
    pf = np.array([0.0, V[front, 1].min(), zf])
    pb = np.array([0.0, V[back, 1].max(), zb])
    n = geom.unit(np.cross(pb - pf, np.array([1.0, 0.0, 0.0])))
    if n[2] < 0:
        n = -n
    return 0.5 * (pf + pb), n


def neckline(k, neck, n):
    """Where the collar meets the top: the body's section by the neckline plane, seen from the collar's axis: per
    angle, its radius and its height along the axis."""
    base, axis, u, v = collar_frame_on(neck)
    rp, rn = neckline_plane(k)
    hi = k.hi.verts
    body = np.zeros(len(hi), bool)
    body[k.body_idx] = True
    sec = geom.section(hi, k.hi.faces, rp, rn, np.array([0.0, 1.0, 0.0]), n=96, reach=0.11, keep=body).smoothed(3)
    pts = np.array([sec.point(i) for i in range(len(sec.angles))])
    rel = pts - base
    t = rel @ axis
    across = rel - np.outer(t, axis)
    ang = np.arctan2(across @ v, across @ u)
    rad = np.linalg.norm(across, axis=1)
    order = np.argsort(ang)
    ang, rad, t = ang[order], rad[order], t[order]
    want = -math.pi + 2 * math.pi * np.arange(n) / n
    rb = np.interp(want, ang, rad, period=2 * math.pi)
    tb = np.interp(want, ang, t, period=2 * math.pi)
    return np.minimum(rb, 0.075), tb


def collar_spec(k, neck, n):
    """The high collar by angle: a band round the top's own neck (MakeHuman's, dressed), from inside the neckline
    (tb) up to the collar line (t_top: low under the chin, high behind), its wall's middle at r (clear of the
    body's neck and of the plain head's), the steel ring at t_ring. Heights are along the collar's axis."""
    base, axis, u, v = collar_frame_on(neck)
    cp, cn = k.collar
    angles = -math.pi + 2 * math.pi * np.arange(n) / n
    rb, tb = neckline(k, neck, n)
    hw = COLLAR_WALL
    hi = k.hi.verts
    body = np.zeros(len(hi), bool)
    body[k.body_idx] = True
    W = k.hi.weights
    names = k.names
    neckish = W[:, names.index('neck')] + W[:, names.index('head')] > 0.35
    keep = body & neckish
    t_top = np.zeros(n)
    for i, ang in enumerate(angles):
        d = math.cos(ang) * u + math.sin(ang) * v
        t_top[i] = float(np.dot(cp - (base + 0.05 * d), cn) / np.dot(axis, cn))
    body_r = np.zeros(n)
    for t in np.linspace(float(tb.min()) + 0.004, float(t_top.max()) - 0.010, 9):
        try:
            sec = geom.section(hi, k.hi.faces, base + t * axis, axis, np.array([0.0, 1.0, 0.0]), n=n, reach=0.075,
                               keep=keep)
        except RuntimeError:
            continue
        rad = np.interp(angles, sec.angles, sec.radii, period=2 * math.pi)
        inside = (t >= tb + 0.004) & (t <= t_top - 0.010)
        body_r = np.where(inside, np.maximum(body_r, rad), body_r)
    if COLLAR_FIT == 'neck':
        body_r[:] = 0.0
    back = COLLAR_BACK_ROOM * np.clip(np.cos(angles), 0.0, 1.0) ** 2  # u points to his back
    r = np.array([max(neck_radius(neck, a, u, v, tt) + COLLAR_CLEAR, br + 0.0015) + hw + b
                  for a, tt, br, b in zip(angles, t_top, body_r, back)])
    r = np.convolve(np.concatenate([r[-3:], r, r[:3]]), np.ones(7) / 7, mode='valid')
    where, gap = RING_AT
    t_ring = {'rim': t_top - gap, 'base': tb + gap, 'mid': tb + gap * (t_top - tb)}[where]
    return {'angles': angles, 'r': r, 'tb': tb, 't_ring': t_ring, 't_top': t_top,
            'frame': (base, axis, u, v)}


def collar_at(spec, ang, key):
    return np.interp(ang, spec['angles'], spec[key], period=2 * math.pi)


def _collar_on(k, neck, n, arc):
    """The high soft collar: a thick-walled band round the neck from inside the top up to the collar line, its rim
    rolled."""
    spec = collar_spec(k, neck, n)
    base, axis, u, v = spec['frame']
    hw = COLLAR_WALL
    lookup = {}
    for i, ang in enumerate(spec['angles']):
        r, t0, top = spec['r'][i], spec['tb'][i] - COLLAR_BELOW, spec['t_top'][i]
        if COLLAR_RIM == 'rolled':
            pts = [(r + hw, t0), (r + hw, top - hw)]
            pts += [(r + hw * math.cos(math.pi * j / arc), top - hw + hw * math.sin(math.pi * j / arc))
                    for j in range(1, arc)]
            pts += [(r - hw, top - hw), (r - hw, t0)]
        else:  # a plain edge, just rounded at its corners
            e = 0.0012
            pts = [(r + hw, t0), (r + hw, top - e), (r + hw - e * 0.3, top - e * 0.3), (r + hw - e, top),
                   (r - hw + e, top), (r - hw + e * 0.3, top - e * 0.3), (r - hw, top - e), (r - hw, t0)]
        lookup[round(ang, 9)] = pts
    verts, faces, uvs = _sweep(base, axis, u, v, n, lambda ang: lookup[round(ang, 9)])
    return verts, faces, uvs, spec


def _ring_section(verts, faces, keep, point, axis, ref, n, grow):
    sec = geom.section(verts, faces, point, axis, ref, n=n, reach=0.12, keep=keep).smoothed(2)
    return geom.Section(sec.centre, sec.axis, sec.u, sec.v, sec.angles, sec.radii + grow)


def build_on_body(k, neck):
    """Kes v2.2's small parts over body `k` (body.Body, dressed): the collar and its steel ring, the cuffs and
    ORRIN's line, the hem, the turn-ups and the receiver. `neck` is head.NECK."""
    parts = []
    hi, faces = k.hi.verts, k.hi.faces
    body = np.zeros(len(hi), bool)
    body[k.body_idx] = True
    v, f, uv, spec = _collar_on(k, neck, 24, 3)
    hv, hf, _uv, _ = _collar_on(k, neck, 96, 10)
    cbase, caxis, u, vv = spec['frame']
    collar = Part('collar', v, f, 'collar', uv=uv, hi=(hv, hf))
    collar.band = (cbase, caxis)
    parts.append(collar)
    # the steel ring the collar holds, just above where the collar leaves the top (tilted like the neckline)
    pts = np.array([cbase + (r + COLLAR_WALL) * (math.cos(a) * u + math.sin(a) * vv) + tr * caxis
                    for a, r, tr in zip(spec['angles'], spec['r'], spec['t_ring'])])
    rc = pts.mean(axis=0)
    _s, _w, vt = np.linalg.svd(pts - rc)
    rn = vt[2] if vt[2] @ caxis > 0 else -vt[2]
    ru, rv_ = geom.frame(rn, np.array([0.0, 1.0, 0.0]))
    rel = pts - rc
    pang = np.arctan2(rel @ rv_, rel @ ru)
    prad = np.linalg.norm(rel - np.outer(rel @ rn, rn), axis=1)
    order = np.argsort(pang)
    for n_around, steps, key in ((24, 0, 'lo'), (96, 5, 'hi')):
        ang = -math.pi + 2 * math.pi * np.arange(n_around) / n_around
        rad = np.interp(ang, pang[order], prad[order], period=2 * math.pi) + 0.0008
        rsec = geom.Section(rc, rn, ru, rv_, ang, rad)
        out = geom.band(rsec, geom.rounded_profile(RING_PROFILE[0], RING_PROFILE[1], steps, inset=0.0010))
        if key == 'lo':
            rv, rf, ruv = out
        else:
            rhv, rhf, _ = out
    ring = Part('neck_ring', rv, rf, 'metal', uv=ruv, hi=(rhv, rhf), rigid='spine_03')
    ring.ring = (rc, rn)
    parts.append(ring)
    # the cuffs, over the sleeves' ends at the wrists; ORRIN's line on the right one
    for s in 'LR':
        c, a = k.cuffs[s]
        side = body & ((hi[:, 0] > 0.05) if s == 'L' else (hi[:, 0] < -0.05))
        sleeve = side & (k.hi.masks['top'] > 0.5)
        out = {}
        for n_around, steps, key in ((16, 0, 'lo'), (72, 4, 'hi')):
            at = -0.006 if CUFF_BAND else -0.014
            sec = _ring_section(hi, faces, sleeve, c + at * a, a, np.array([0.0, 0.0, 1.0]), n_around, 0.0010)
            sec = geom.Section(c + (0.001 if CUFF_BAND else -0.010) * a, sec.axis, sec.u, sec.v, sec.angles,
                               sec.radii)
            r = float(sec.radii.max())
            sec = geom.Section(sec.centre, sec.axis, sec.u, sec.v, sec.angles, np.full(n_around, r))
            out[key] = (sec, geom.band(sec, geom.rounded_profile(CUFF2[0], CUFF2[1], steps, inset=0.004)))
        sec, (v, f, uv) = out['lo']
        _hs, (hv, hf, _) = out['hi']
        if CUFF_BAND:
            cuff = Part(f'cuff_{s}', v, f, 'cuff', uv=uv, hi=(hv, hf))
            cuff.band = (sec.centre, sec.axis)
            parts.append(cuff)
        if s == 'R':  # ORRIN's line: on the cuff band, or on the sleeve itself just above its end
            look = np.array([-1.0, -0.35, 0.25])
            want = geom.unit(look - sec.axis * np.dot(look, sec.axis))
            centre_ang = math.atan2(want @ sec.v, want @ sec.u)
            lift = CUFF2[1] + 0.0004 if CUFF_BAND else 0.0003
            band_r = geom.Section(sec.centre, sec.axis, sec.u, sec.v, sec.angles, sec.radii + lift)
            sv, sf = _arc_strip(band_r, centre_ang - 0.62, centre_ang + 0.62, geom.rounded_profile(0.0026, 0.0009, 0), 6)
            parts.append(Part('orrin_line', sv, sf, 'orrin', material='orrin', hi=None))
    # the hem: a firm band round the top's lower edge, over the trousers' waist
    top = body & (k.hi.masks['top'] > 0.5) & (np.abs(hi[:, 0]) < 0.16)
    zc = k.waist_z + HEM_UP
    for n_around, steps, key in ((24, 0, 'lo'), (96, 4, 'hi')):
        # measured a little above the edge, where the top is whole (the slim top's edge is its widest)
        sec = _ring_section(hi, faces, top, np.array([0.0, -0.02, zc + HEM_MEASURE_UP]), np.array([0.0, 0.0, 1.0]),
                            np.array([0.0, -1.0, 0.0]), n_around, 0.0006)
        sec = geom.Section(np.array([0.0, -0.02, zc]), sec.axis, sec.u, sec.v, sec.angles, sec.radii)
        if HEM_FIT == 'room':  # the slim top hangs on its cut (tailor's torso room): the hem follows that outline
            from . import tailor
            w, fy, by = (float(x[0]) for x in tailor._interp_keys(tailor.room_keys(k.J)[0], np.array([zc])))
            cy, d, n = 0.5 * (fy + by), 0.5 * (by - fy), tailor.TORSO_N
            a = sec.angles
            r = (np.abs(np.sin(a) / w) ** n + np.abs(np.cos(a) / d) ** n) ** (-1.0 / n) + 0.0015
            sec = geom.Section(np.array([0.0, cy, zc]), sec.axis, sec.u, sec.v, a, r)
        out = geom.band(sec, geom.rounded_profile(HEM2[0], HEM2[1], steps, inset=0.006))
        if key == 'lo':
            hem_sec, (v, f, uv) = sec, out
        else:
            hv, hf, _ = out
    hem = Part('hem', v, f, 'hem', uv=uv, hi=(hv, hf))
    hem.band = (hem_sec.centre, hem_sec.axis)
    parts.append(hem)
    # the trousers' turn-ups, round each leg's end above the socks (the slim look: none, the trousers just end)
    for s in ('LR' if TURNUPS or LEG_HEM else ''):
        side = body & ((hi[:, 0] > 0.0) if s == 'L' else (hi[:, 0] < 0.0))
        legs = side & (k.hi.masks['trousers'] > 0.5)
        A, K = k.J[f'ankle_{s}'], k.J[f'knee_{s}']
        axis = geom.unit(K - A)
        zt = C.TROUSER_HEM_Z + (0.006 if TURNUPS else 0.003)
        width, thick = TURNUP2 if TURNUPS else LEG_HEM
        pt = A + (zt - A[2]) / axis[2] * axis
        for n_around, steps, key in ((16, 0, 'lo'), (64, 4, 'hi')):
            sec = _ring_section(hi, faces, legs, pt + (0.0 if TURNUPS else 0.004) * axis, axis,
                                np.array([0.0, -1.0, 0.0]), n_around, 0.0010 if TURNUPS else 0.0006)
            r = float(np.percentile(sec.radii, 75))
            sec = geom.Section(pt, sec.axis, sec.u, sec.v, sec.angles, np.maximum(sec.radii, 0.92 * r))
            out = geom.band(sec, geom.rounded_profile(width, thick, steps, inset=0.004))
            if key == 'lo':
                tsec, (tv, tf, tuv) = sec, out
            else:
                thv, thf, _ = out
        turnup = Part(f'turnup_{s}' if TURNUPS else f'leg_hem_{s}', tv, tf, 'turnup', uv=tuv, hi=(thv, thf))
        turnup.band = (tsec.centre, tsec.axis)
        parts.append(turnup)

    class _Top:  # what receiver() reads: the top's surface and the chest's height
        verts = hi[top]
        faces = []

    sel = np.nonzero(top)[0]
    remap = -np.ones(len(hi), dtype=np.int64)
    remap[sel] = np.arange(len(sel))
    _Top.faces = [tuple(remap[i] for i in fc) for fc in faces if all(top[i] for i in fc)]

    class _Fig:
        J = k.J

    parts += receiver(_Fig, _Top)
    return parts
