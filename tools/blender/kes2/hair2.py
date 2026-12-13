"""Kes v2.2's hair (the owner's notes, 2026-12-12: black, a short boy's cut, a fringe with some style, not swept to
one side; smooth, no flat facets, no uniform sawtooth): one sculpted volume, as a signed distance field.

- The volume: the scalp grown outward, fuller on top, thinner over the sides, tapering to almost nothing at the
  sideburns and the nape, so the hair ends softly (no step) there.
- The fringe: locks of their own, varied in width and length, falling from the mass onto the forehead and
  tapering to soft brush tips, a little apart and a little over each other (no cut edge, no sawtooth).
- The locks: grooves carved along lines that fan out from a whorl at the crown, forward to the notches between
  the fringe's points, down the sides and the back. Between two grooves the hair bulges like a lock.

Meshed like the head (surface nets, smoothed; QuadriFlow for the game mesh). Directions are about a point inside
the head: phi around from his front (phi > 0 toward his left).
"""

import math

import numpy as np

from . import geom, head as HD
from .boots import smax, smin
from .hair import _periodic
from .looks import pick

# phi (deg), the hairline's height above the eyes' level (m): the forehead (under the fringe), the temples' corners a
# little higher, sideburns in front of where the ears would be, the hair over that place (no ears), a short nape.
# The slim look's sideburns come to a sharper point.
# Two hair styles: 'locks' (take 3: a fringe of soft locks, grooves from the crown) and 'planes' (take 4: matte
# broad planes, angled triangular tufts). The owner preferred the locks (2026-12-13), so both looks wear them.
# Three hair styles. 'locks' (take 3): a fringe of soft locks, grooves from the crown. 'planes' (take 4): matte broad
# planes, angled triangular tufts. 'kid' (the owner, 2026-12-13: "kids hair type", not a formal short cut): fuller
# and rounder, a longer fringe of soft locks, the back of the head covered down to the nape, the hair cut in an arch
# over where the ear would be (skin there, no ear), no sideburns.
HAIR_STYLE = pick(soft='locks', slim='kid')


def style(**values):
    return values[HAIR_STYLE]


# phi (deg), the hairline's height above the eyes' level (m, before the head's scale)
HAIRLINE = style(locks=(
    (-180, -0.060), (-160, -0.058), (-140, -0.051), (-120, -0.044), (-105, -0.042), (-95, -0.043),
    (-86, -0.039), (-79, -0.024), (-72, 0.004), (-62, 0.034), (-50, 0.046), (-38, 0.043), (-22, 0.040),
    (0, 0.039), (22, 0.040), (38, 0.043), (50, 0.046), (62, 0.034), (72, 0.004), (79, -0.024), (86, -0.039),
    (95, -0.043), (105, -0.042), (120, -0.044), (140, -0.051), (160, -0.058),
), planes=(
    (-180, -0.068), (-160, -0.066), (-140, -0.058), (-120, -0.048), (-105, -0.042), (-95, -0.038),
    (-88, -0.036), (-84, -0.050), (-80, -0.030), (-75, -0.004), (-64, 0.032), (-50, 0.046), (-38, 0.043),
    (-22, 0.040), (0, 0.039), (22, 0.040), (38, 0.043), (50, 0.046), (64, 0.032), (75, -0.004), (80, -0.030),
    (84, -0.050), (88, -0.036), (95, -0.038), (105, -0.042), (120, -0.048), (140, -0.058), (160, -0.066),
), kid=(
    # the forehead under the fringe, the temples, then an arch over the ear's place (no sideburn in front of it),
    # down behind it and low over the back of the head to the nape
    (-180, -0.082), (-162, -0.080), (-145, -0.072), (-128, -0.052), (-116, -0.026), (-108, -0.004),
    (-100, 0.012), (-90, 0.018), (-80, 0.014), (-72, 0.010), (-62, 0.026), (-50, 0.040), (-36, 0.040),
    (-18, 0.038), (0, 0.037), (18, 0.038), (36, 0.040), (50, 0.040), (62, 0.026), (72, 0.010), (80, 0.014),
    (90, 0.018), (100, 0.012), (108, -0.004), (116, -0.026), (128, -0.052), (145, -0.072), (162, -0.080),
))
STEP = 0.0014  # the dense mesh's grid
TOP, SIDE = style(locks=(0.0102, 0.0036), planes=(0.0092, 0.0028), kid=(0.0135, 0.0075))  # thickness: top, sides
EDGE_THICK = style(locks={'fringe': 0.0026, 'side': 0.0008}, planes={'fringe': 0.0024, 'side': 0.0011},
                   kid={'fringe': 0.0030, 'side': 0.0022})  # ...and at its edge (kid: a soft cut, not clipped)
BAND = style(locks=0.028, planes=0.030, kid=0.016)  # the thickness grows from the edge's to the full over this height
FRINGE = style(locks=(9, 54.0), planes=(7, 52.0), kid=(8, 46.0))  # the fringe's locks: how many, across +-degrees
FRINGE_LEN = style(locks=(0.0185, 0.0065), planes=(0.0170, 0.0050), kid=(0.0240, 0.0050))  # below the hairline
FRINGE_W = style(locks=(0.0150, 0.0020), planes=(0.0150, 0.0015), kid=(0.0185, 0.0025))  # half width (they overlap)
FRINGE_T = style(locks=0.0032, planes=0.0026, kid=0.0038)  # their half thickness
FRINGE_ROOT = 0.034  # they start this far above the hairline, inside the mass
FRINGE_SOFT = style(locks=0.0022, planes=0.0010, kid=0.0026)  # how softly they join the mass and each other
# brush-shaped locks, gently bent, or clean triangular tufts angled a little, alternately
FRINGE_TIP = style(locks='brush', planes='tuft', kid='round')  # kid: soft rounded ends, no points
# the fringe's end locks thinner, as the hair over the temples is (kid: no knot where the fringe meets the sides)
FRINGE_SIDE_THIN = style(locks=0.0, planes=0.0, kid=0.45)
ROOT_SINK = style(locks=1.15, planes=1.5, kid=1.2)  # how far (in half thicknesses) a lock's root lies under the mass
GROOVE = style(locks=(0.0029, 0.0012), planes=(0.0080, 0.0045), kid=(0.0045, 0.0020))  # radius: middle, ends
GROOVE_SOFT = style(locks=0.0019, planes=0.0030, kid=0.0028)  # how softly a groove's edges round over
# grooves cut to their full radius (None), or broad and shallow, this deep at most
GROOVE_DEPTH = style(locks=None, planes=0.0007, kid=0.0014)
SIDE_GROOVES = style(locks=5, planes=3, kid=4)  # per side, between the fringe and the back
BACK_GROOVES = style(locks=3, planes=2, kid=3)
SHORT_GROOVES = style(locks=7, planes=0, kid=4)  # shorter grooves between the long ones, starting partway down
CROWN = np.array([0.006, 0.030, 0.090])  # the whorl, from the hair's centre
CHUNK = 300_000


class Hair:
    def __init__(self, k, raycast, seed=7):
        """`raycast(origin, direction)` returns the distance to the head's surface (from inside)."""
        J = k.J
        self.k = k
        # in the head's own (fitted) frame, then where the placed, scaled head has them
        eye = np.mean([c for c, _r in k.eyes.values()], axis=0) - HD._shift
        self.eye_z = float(HD.to_head(eye)[2])
        self.O = HD.to_head(np.array([0.0, HD.ANCHOR[1] + 0.004, eye[2] + 0.012]))
        self.scale = HD.SCALE
        self.cast = raycast
        rng = np.random.default_rng(seed)
        phi = np.radians(np.arange(-180.0, 181.0, 0.5))
        self._phi = phi
        self._line = self.eye_z + self.scale * _periodic(HAIRLINE, phi)
        n, span = FRINGE
        centres = np.linspace(-span, span, n) + rng.uniform(-3.5, 3.5, n)
        lengths = FRINGE_LEN[0] + FRINGE_LEN[1] * rng.uniform(-1.0, 1.0, n)
        lengths *= 1.0 - 0.40 * (np.abs(centres) / span) ** 2  # shorter toward the temples
        widths = FRINGE_W[0] + FRINGE_W[1] * rng.uniform(-1.0, 1.0, n)
        self.points = list(zip(np.radians(centres), lengths, widths))
        self._edge = self._line.copy()
        self.paths = self._grooves(rng)
        self.locks = self._fringe_locks(rng)

    # -- the outline ------------------------------------------------------------------------------------------------

    def phi_of(self, p):
        rel = p - self.O
        return np.arctan2(rel[:, 0], -rel[:, 1])

    def edge_z(self, phi):
        return np.interp(phi, self._phi, self._edge, period=2 * math.pi)

    def hairline_z(self, phi):
        return np.interp(phi, self._phi, self._line, period=2 * math.pi)

    def fringe_weight(self, phi):
        """1 across the fringe, 0 from the temples back."""
        deg = np.abs(np.degrees((phi + math.pi) % (2 * math.pi) - math.pi))
        return geom.smoothstep(FRINGE[1] + 16.0, FRINGE[1] + 4.0, deg)

    def thickness(self, p):
        phi = self.phi_of(p)
        f = self.fringe_weight(phi)
        edge = self.edge_z(phi)
        rel = p - self.O
        top = geom.smoothstep(0.012, 0.075, rel[:, 2])  # fuller on top, close over the sides
        full = SIDE + (TOP - SIDE) * top
        t0 = EDGE_THICK['side'] + (EDGE_THICK['fringe'] - EDGE_THICK['side']) * f
        return t0 + (full - t0) * geom.smoothstep(edge, edge + BAND, p[:, 2])

    def volume(self, p):
        phi = self.phi_of(p)
        out = HD.field(p) - self.thickness(p)
        below = self.edge_z(phi) - p[:, 2]
        return smax(out, below, 0.0012)

    # -- the grooves ------------------------------------------------------------------------------------------------

    def scalp(self, d):
        d = geom.unit(d)
        return self.O + d * self.cast(self.O, d)

    def _path(self, start_dir, end_dir, bend=0.0, m=28):
        """Points along the scalp from one direction to another: a great-circle sweep about the hair's centre,
        bowed sideways by `bend` (radians at its middle)."""
        a, b = geom.unit(start_dir), geom.unit(end_dir)
        om = math.acos(float(np.clip(np.dot(a, b), -1.0, 1.0)))
        pts = []
        for t in np.linspace(0.0, 1.0, m):
            if om < 1e-6:
                d = a
            else:
                d = (math.sin((1 - t) * om) * a + math.sin(t * om) * b) / math.sin(om)
            if bend:
                side = geom.unit(np.cross(d, b - a)) if np.linalg.norm(np.cross(d, b - a)) > 1e-9 else d
                d = geom.unit(d + side * bend * math.sin(math.pi * t))
            pts.append(self.scalp(d))
        return np.array(pts)

    def _end_dir(self, phi, below=0.0):
        """The direction from the hair's centre to the scalp at the hair's edge (minus `below`) at angle phi."""
        z = float(self.edge_z(np.array([phi]))[0]) + below
        lo, hi = 0.0, math.radians(160.0)
        for _ in range(30):
            mid = 0.5 * (lo + hi)
            d = np.array([math.sin(mid) * math.sin(phi), -math.sin(mid) * math.cos(phi), math.cos(mid)])
            r = self.cast(self.O, d)
            if self.O[2] + r * d[2] > z:
                lo = mid
            else:
                hi = mid
        mid = 0.5 * (lo + hi)
        return np.array([math.sin(mid) * math.sin(phi), -math.sin(mid) * math.cos(phi), math.cos(mid)])

    def _grooves(self, rng):
        crown = geom.unit(CROWN)
        ends = []
        c = [pt[0] for pt in self.points]
        for a, b in zip(c[:-1], c[1:]):  # between the fringe's locks
            ends.append((0.5 * (a + b), 0.008, True))
        first = math.radians(FRINGE[1] + 14.0)
        for side in (1.0, -1.0):
            for i in range(SIDE_GROOVES):
                phi = side * (first + (math.radians(150.0) - first) * i / (SIDE_GROOVES - 1))
                ends.append((phi + rng.uniform(-0.05, 0.05), 0.004, False))
        for i in range(BACK_GROOVES):
            ends.append((math.pi + math.radians(-32.0 + 16.0 * i) + rng.uniform(-0.05, 0.05), 0.004, False))
        long_phis = sorted(e[0] for e in ends)
        for i in range(SHORT_GROOVES):  # between two long ones, from partway down
            j = int(rng.integers(0, len(long_phis)))
            a, b = long_phis[j], long_phis[(j + 1) % len(long_phis)] + (2 * math.pi if j + 1 == len(long_phis) else 0)
            ends.append((0.5 * (a + b) + rng.uniform(-0.04, 0.04), 0.006, 'short'))
        paths = []
        for k_, (phi, below, fringe) in enumerate(ends):
            end = self._end_dir(phi, below)
            # start a little way out from the whorl, toward the end, turned a little (the whorl's spiral)
            toward = geom.unit(end - crown * np.dot(end, crown))
            spin = np.cross(crown, toward)
            out = rng.uniform(0.28, 0.45) if fringe != 'short' else rng.uniform(0.60, 0.85)
            start = geom.unit(crown + out * toward + 0.08 * spin * rng.uniform(0.3, 1.0))
            pts = self._path(start, end, bend=rng.uniform(0.03, 0.08) * (1 if rng.uniform() < 0.7 else -1))
            fringe = fringe is True
            n = geom.unit(pts - self.O)
            lift = self.thickness(pts)
            room = np.clip(lift - 0.0008, 0.0, None)  # a groove never cuts through to the scalp
            m = len(pts)
            t = np.linspace(0.0, 1.0, m)
            mid, ends_r = GROOVE
            r = ends_r + (mid - ends_r) * np.sin(math.pi * np.clip(t * 1.15, 0.0, 1.0)) ** 0.7

            if GROOVE_DEPTH is None:
                r = np.minimum(r * rng.uniform(0.75, 1.2), 0.75 * room + 0.0002)
                centres = pts + n * lift[:, None]
            else:  # a broad, shallow channel: a wide tube sunk only GROOVE_DEPTH into the surface
                r = r * rng.uniform(0.85, 1.15)
                depth = np.minimum(GROOVE_DEPTH, 0.5 * room + 0.0001)
                centres = pts + n * (lift + r - depth)[:, None]
            paths.append((centres, r))
        return paths

    def _fringe_locks(self, rng):
        """Each fringe lock: centre points, outward normals, half widths and half thicknesses along it."""
        locks = []
        for i, (phi, length, w) in enumerate(self.points):
            root = self._end_dir(phi, FRINGE_ROOT)
            if FRINGE_TIP == 'brush':
                tip = self._end_dir(phi + rng.uniform(-0.06, 0.06), -length)
                pts = self._path(root, tip, bend=rng.uniform(-0.05, 0.05), m=22)
            else:  # a tuft angled a little, the next the other way (one or two lean the same way)
                lean = (0.10 + 0.06 * rng.uniform()) * (1 if (i % 2 == 0) != (rng.uniform() < 0.25) else -1)
                tip = self._end_dir(phi + lean, -length)
                pts = self._path(root, tip, m=22)
            nrm = geom.unit(pts - self.O)
            t = np.linspace(0.0, 1.0, len(pts))
            if FRINGE_TIP == 'brush':  # full through the middle, then narrowing evenly to a soft point
                hw = w * np.clip((1.0 - t) / 0.55, 0.0, 1.0) ** 0.85 + 0.0005
            elif FRINGE_TIP == 'round':  # full nearly to the end, which is rounded off
                hw = w * np.clip((1.0 - t) / 0.45, 0.0, 1.0) ** 0.75 + 0.0006
            else:  # a clean triangle: narrowing straight to its point
                hw = w * np.clip((1.0 - t) / 0.62, 0.0, 1.0) + 0.0003
            side = (abs(math.degrees(phi)) / FRINGE[1]) ** 2  # 0 in the middle, 1 at the fringe's ends
            hw = hw * (1.0 - 0.2 * FRINGE_SIDE_THIN * side / 0.45)
            ht = FRINGE_T * (1.0 - FRINGE_SIDE_THIN * side) * (1.0 - t ** 1.8) ** 0.5 + 0.0005
            lift = self.thickness(pts)
            fall = geom.smoothstep(0.45, 0.92, t)  # out of the mass at the hairline, down onto the forehead
            height = (1.0 - fall) * np.maximum(lift - ht * ROOT_SINK, ht) + fall * (ht + 0.0008)
            height = height + 0.0016 * np.sin(math.pi * np.clip(t * 1.3, 0.0, 1.0))  # a little body over the brow
            locks.append((pts + nrm * height[:, None], nrm, hw, ht))
        return locks

    @staticmethod
    def _lock(p, lock):
        """Distance to one flat lock (an ellipse swept along its points, its plane across the normal)."""
        c, nrm, hw, ht = lock
        best = np.full(len(p), np.inf)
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
            best = np.minimum(best, (q - 1.0) * np.minimum(w, th))
        return best

    def field(self, p):
        out = np.empty(len(p))
        for a in range(0, len(p), CHUNK):
            q = p[a:a + CHUNK]
            d = self.volume(q)
            for centres, r in self.paths:
                lo = centres.min(axis=0) - 0.006
                hi = centres.max(axis=0) + 0.006
                sel = np.all((q >= lo) & (q <= hi), axis=1)
                if not sel.any():
                    continue
                qs = q[sel]
                best = np.full(len(qs), np.inf)
                for j in range(len(centres) - 1):
                    A, B = centres[j], centres[j + 1]
                    ab = B - A
                    h = np.clip(((qs - A) @ ab) / max(float(ab @ ab), 1e-12), 0.0, 1.0)
                    dist = np.linalg.norm(qs - (A + h[:, None] * ab), axis=1) - (r[j] + (r[j + 1] - r[j]) * h)
                    best = np.minimum(best, dist)
                d[sel] = smax(d[sel], -best, GROOVE_SOFT)
            for lock in self.locks:
                lo = lock[0].min(axis=0) - 0.016
                hi = lock[0].max(axis=0) + 0.016
                sel = np.all((q >= lo) & (q <= hi), axis=1)
                if sel.any():
                    d[sel] = smin(d[sel], self._lock(q[sel], lock), FRINGE_SOFT)
            out[a:a + CHUNK] = d
        return out

    def dense(self, step=STEP, smooth=3):
        """The hair's dense closed mesh: the field only near the head, outside elsewhere."""
        lo = np.array([-0.115, -0.18, 1.06]) + HD._shift
        hi = np.array([0.115, 0.12, 1.355]) + HD._shift

        def banded(p):
            out = np.ones(len(p))
            near = np.abs(HD.field(p)) < 0.02
            out[near] = self.field(p[near])
            return out

        verts, faces = geom.surface_nets(banded, lo, hi, step)
        sm = geom.Smoother(len(verts), faces)
        return sm.run(verts, np.ones(len(verts)), smooth), faces


__all__ = ['Hair', 'smin']
