"""Kes v2.2's outfit details on the low-poly body (lowpoly.py): the pullover's high collar, the steel ring it holds,
the cuffs with ORRIN's thin teal line on the right one, the hem band, the receiver clipped at his chest. Each is a
crisp swept band or a small rounded box, placed from the body's own numbers."""

import math

import numpy as np

from . import geom, lowpoly as L
from .gear import Part, _arc_strip, _box, _sphere, _sweep, _tube

COLLAR = {'base': np.array([0.0, -0.004, 1.026]), 'axis': np.array([0.0, -0.15, 1.0]), 'r_mid': 0.0372,
          'half_wall': 0.0045, 'front': 0.040, 'back': 0.054}
CUFF_W, CUFF_T, CUFF_IN = 0.016, 0.0028, 0.006
HEM_W, HEM_T, HEM_IN = 0.016, 0.0028, 0.006


def collar_frame():
    a = L.unit(COLLAR['axis'])
    u, v = geom.frame(a, np.array([0.0, 1.0, 0.0]))  # u toward his back
    return COLLAR['base'], a, u, v


def _collar(n, arc):
    c0, axis, u, v = collar_frame()
    r_mid, hw = COLLAR['r_mid'], COLLAR['half_wall']

    def profile(ang):
        top = COLLAR['front'] + (COLLAR['back'] - COLLAR['front']) * (0.5 + 0.5 * math.cos(ang))
        pts = [(r_mid + hw, -0.022), (r_mid + hw, top - hw)]
        pts += [(r_mid + hw * math.cos(math.pi * i / arc), top - hw + hw * math.sin(math.pi * i / arc))
                for i in range(1, arc)]
        pts += [(r_mid - hw, top - hw), (r_mid - hw, -0.022)]
        return pts

    return _sweep(c0, axis, u, v, n, profile)


def cuff_frame(J, s):
    """The cuff band's centre and axis (toward the hand): over the sleeve's end."""
    sh, el, wr = J[f'shoulder_{s}'], J[f'elbow_{s}'], J[f'wrist_{s}']
    uf = L.unit(wr - el)
    lu = float(np.linalg.norm(el - sh))
    return el + uf * (L.SLEEVE_END - lu - 0.004), uf


def _band(centre, axis, ref, radii_at, n, profile):
    u, v = geom.frame(axis, ref)
    ang = -math.pi + 2 * math.pi * np.arange(n) / n
    return geom.band(geom.Section(centre, axis, u, v, ang, radii_at(ang)), profile)


def build(J, top_lo):
    """The outfit's parts; `top_lo` (verts, faces) is the body's game mesh (the receiver sits on it)."""
    parts = []
    v, f, uv = _collar(24, 3)
    hv, hf, _ = _collar(96, 10)
    collar = Part('collar', v, f, 'collar', uv=uv, hi=(hv, hf))
    collar.band = collar_frame()[:2]
    collar.carry_to = 'spine_03'
    parts.append(collar)
    # the steel ring the collar holds: a third of the way up, rigid on the upper spine
    c0, axis, u, _v = collar_frame()
    r_out = COLLAR['r_mid'] + COLLAR['half_wall']
    centre = c0 + 0.016 * axis
    lo = _band(centre, axis, u, lambda a: np.full(len(a), r_out + 0.0012), 24,
               geom.rounded_profile(0.0140, 0.0058, 0, inset=0.0015))
    hi = _band(centre, axis, u, lambda a: np.full(len(a), r_out + 0.0012), 96,
               geom.rounded_profile(0.0140, 0.0058, 5, inset=0.0015))
    ring = Part('neck_ring', lo[0], lo[1], 'metal', uv=lo[2], hi=hi[:2], rigid='spine_03')
    ring.ring = (centre, axis)
    parts.append(ring)
    # the cuffs, and ORRIN's line on the right one
    end_r = L.SLEEVE[-1][1]
    for s in 'LR':
        c, a = cuff_frame(J, s)
        prof = lambda steps: geom.rounded_profile(CUFF_W, CUFF_T, steps, inset=CUFF_IN)  # noqa: E731
        lo = _band(c, a, [0.0, 0.0, 1.0], lambda x: np.full(len(x), end_r + 0.0006), 16, prof(0))
        hi = _band(c, a, [0.0, 0.0, 1.0], lambda x: np.full(len(x), end_r + 0.0006), 72, prof(4))
        cuff = Part(f'cuff_{s}', lo[0], lo[1], 'cuff', uv=lo[2], hi=hi[:2])
        cuff.band = (c, a)
        parts.append(cuff)
        if s == 'R':
            u2, v2 = geom.frame(a, np.array([0.0, 0.0, 1.0]))
            n = 24
            ang = -math.pi + 2 * math.pi * np.arange(n) / n
            sec = geom.Section(c, a, u2, v2, ang, np.full(n, end_r + 0.0006 + CUFF_T + 0.0004))
            look = np.array([-1.0, -0.35, 0.25])
            want = L.unit(look - a * np.dot(look, a))
            mid = math.atan2(want @ v2, want @ u2)
            sv, sf = _arc_strip(sec, mid - 0.62, mid + 0.62, geom.rounded_profile(0.0026, 0.0009, 0), 6)
            parts.append(Part('orrin_line', sv, sf, 'orrin', material='orrin'))
    # the hem band over the trousers, on the torso's own outline
    cy, w, d = L.torso_section(L.HEM_Z)
    hem_c = np.array([0.0, cy, L.HEM_Z])
    zaxis = np.array([0.0, 0.0, 1.0])

    def hem_r(a):
        return (np.abs(np.sin(a) / w) ** 2.4 + np.abs(np.cos(a) / d) ** 2.4) ** (-1.0 / 2.4)
    lo = _band(hem_c, zaxis, [0.0, -1.0, 0.0], hem_r, 24, geom.rounded_profile(HEM_W, HEM_T, 0, inset=HEM_IN))
    hi = _band(hem_c, zaxis, [0.0, -1.0, 0.0], hem_r, 96, geom.rounded_profile(HEM_W, HEM_T, 4, inset=HEM_IN))
    hem = Part('hem', lo[0], lo[1], 'hem', uv=lo[2], hi=hi[:2])
    hem.band = (hem_c, zaxis)
    parts.append(hem)
    parts += receiver(top_lo)
    return parts


def receiver(top_lo):
    """The receiver clipped on the right of his chest (his right is -x), its short bent antenna, and the clip."""
    verts, faces = top_lo
    x, z = -0.046, 0.925
    hits = [p for p in verts if abs(p[0] - x) < 0.02 and abs(p[2] - z) < 0.025 and p[1] < 0]
    front = min(hits, key=lambda p: p[1])
    n = geom.vertex_normals(verts, faces)
    near = np.linalg.norm(verts - front, axis=1) < 0.03
    normal = L.unit(n[near].mean(axis=0))
    up = L.unit(np.array([0.0, 0.0, 1.0]) - normal * normal[2])
    side = np.cross(up, normal)
    half = (0.0175, 0.0120, 0.0056)
    centre = front + normal * (half[2] + 0.0012)
    axes = (side, up, normal)
    v, f = _box(centre, axes, half, 8, 6, 0.3)
    hv, hf = _box(centre, axes, half, 48, 32, 0.22)
    parts = [Part('receiver', v, f, 'receiver', hi=(hv, hf), rigid='spine_03')]
    parts[0].frame = (centre, axes, half)
    clip_c = centre + up * (half[1] + 0.0012) - normal * 0.002
    cv, cf = _box(clip_c, axes, (0.0075, 0.0034, 0.0016), 6, 4, 0.35)
    parts.append(Part('receiver_clip', cv, cf, 'metal', rigid='spine_03'))
    base = centre + side * (half[0] * 0.65) + up * half[1] * 0.85
    pts = [base, base + up * 0.010 + normal * 0.0008, base + up * 0.019 + normal * 0.0002 + side * 0.0018,
           base + up * 0.026 - normal * 0.0012 + side * 0.0042]
    av, af = _tube(pts, [0.0019, 0.0014, 0.0012, 0.0011], 5)
    hav, haf = _tube(pts, [0.0019, 0.0014, 0.0012, 0.0011], 16)
    tip_v, tip_f = _sphere(pts[-1], 0.0021, 6, 4)
    parts.append(Part('antenna', av, af, 'antenna', hi=(hav, haf), rigid='spine_03'))
    parts.append(Part('antenna_tip', tip_v, tip_f, 'antenna', rigid='spine_03'))
    return parts


__all__ = ['build', 'collar_frame', 'cuff_frame', 'COLLAR']
