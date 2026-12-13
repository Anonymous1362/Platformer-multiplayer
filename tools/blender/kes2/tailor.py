"""Kes v2.2's clothes cut over MakeHuman's body (the owner's notes, 2026-12-12: soft clothes with room, not tight;
slim straight trousers with no flare at the hips; a pullover that hangs, not hugs).

body.Body dresses the body first: the anatomy smoothed away under the cloth and the cloth stood off the skin. Here
the cloth gets room: each garment vertex is pushed out (never in) to a simple cut, its "room":

- the trousers: a straight, slightly tapered tube down each leg from the seat to the hem, and the seat itself;
- the top: a torso that falls straight from the chest to the hem, and sleeves that are tubes from the armpit to
  the cuff.

The push runs along the surface's normals in small steps with smoothing between, so the cloth slides onto the
cut without folding over itself. `folds` then sculpts soft folds where clothes bunch (on the bake's finer mesh).
"""

import numpy as np

from . import geom
from .looks import pick
from .boots import smin

# the trouser legs: radius by height (z, m) around each leg's line, hip to ankle
LEG_ROOM = pick(soft=[(0.62, 0.070), (0.52, 0.061), (0.42, 0.053), (0.34, 0.050), (0.22, 0.046), (0.10, 0.043)],
                # slim: roomy and relaxed through the thighs, tapering evenly to a slim ankle
                slim=[(0.68, 0.064), (0.56, 0.058), (0.44, 0.052), (0.34, 0.047), (0.22, 0.041), (0.10, 0.034)])
# the seat and hips: half width, front y, back y by height, a rounded box (superellipse, SEAT_N)
SEAT_ROOM = pick(soft=[(0.56, 0.110, -0.078, 0.058), (0.62, 0.115, -0.090, 0.068), (0.68, 0.112, -0.096, 0.064),
                      (0.74, 0.104, -0.100, 0.056)],
                 slim=[(0.60, 0.086, -0.070, 0.046), (0.66, 0.088, -0.078, 0.048), (0.72, 0.086, -0.082, 0.044),
                       (0.78, 0.080, -0.084, 0.040)])
SEAT_BLEND = pick(soft=0.02, slim=0.035)  # how softly the seat runs into the legs (slim: no bulge at the hips)
SEAT_N = 2.5
# the top's torso: half width, front y, back y by height; it hangs straight below the chest
TORSO_ROOM = pick(soft=[(0.66, 0.122, -0.124, 0.074), (0.74, 0.122, -0.124, 0.072), (0.84, 0.122, -0.127, 0.070),
                       (0.92, 0.122, -0.128, 0.072), (0.99, 0.104, -0.112, 0.070)],
                  # slim: looser and a little boxy, hanging straight from the chest over the trousers' top
                  slim=[(0.66, 0.106, -0.110, 0.047), (0.72, 0.105, -0.111, 0.048), (0.80, 0.104, -0.113, 0.051),
                        (0.88, 0.102, -0.117, 0.051), (0.93, 0.088, -0.106, 0.048)])
TORSO_N = pick(soft=2.8, slim=3.0)
# the sleeves: radius at the armpit, the elbow and the cuff
SLEEVE_ROOM = pick(soft=(0.042, 0.037, 0.033), slim=(0.033, 0.029, 0.025))
STEPS = 8


def _interp_keys(keys, z):
    k = np.asarray(keys, dtype=np.float64)
    return [np.interp(z, k[:, 0], k[:, i]) for i in range(1, k.shape[1])]


def _box(p, keys, n, fade=(0.015, 0.06)):
    """A rounded box section per height (half width, front y, back y), as a distance-like field. Toward its
    lowest and highest keys it fades out (over `fade` metres at each end), so it never ends in a step."""
    w, fy, by = _interp_keys(keys, p[:, 2])
    cy = 0.5 * (fy + by)
    d = 0.5 * (by - fy)
    r = (np.abs(p[:, 0]) / w) ** n + (np.abs(p[:, 1] - cy) / d) ** n
    k = np.asarray(keys)
    lo, hi = k[:, 0].min(), k[:, 0].max()
    on = geom.smoothstep(lo - fade[0], lo, p[:, 2]) * geom.smoothstep(hi, hi - fade[1], p[:, 2])
    return (r ** (1.0 / n) - 1.0) * np.minimum(w, d) + 0.05 * (1.0 - on)


def _line(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / np.dot(ab, ab), 0.0, 1.0)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1), t


def trouser_room(p, J):
    out = _box(p, SEAT_ROOM, SEAT_N)
    k = np.asarray(LEG_ROOM)
    for s in 'LR':
        hip, ankle = J[f'upper-leg_{s}'], J[f'ankle_{s}']
        d, _t = _line(p, hip + np.array([0.0, 0.0, 0.05]), ankle)
        r = np.interp(p[:, 2], k[::-1, 0], k[::-1, 1])
        leg = np.where(p[:, 2] < k[0, 0], d - r, 1.0)
        out = smin(out, leg, SEAT_BLEND)
    return out


def top_room(p, J):
    out = _box(p, TORSO_ROOM, TORSO_N)
    ra, re, rc = SLEEVE_ROOM
    for s in 'LR':
        S, E, H = J[f'shoulder_{s}'], J[f'elbow_{s}'], J[f'hand_{s}']
        d1, t1 = _line(p, S, E)
        d2, t2 = _line(p, E, H)
        arm = np.minimum(d1 - (ra + (re - ra) * t1), d2 - (re + (rc - re) * t2))
        out = smin(out, arm, 0.015)
    return out


def give_room(k):
    """Pushes `k.hi`'s garment vertices out onto their garments' room (body.Body `k`, dressed)."""
    V, m = k.hi.verts.copy(), k.hi.masks
    body = np.zeros(len(V))
    body[k.body_idx] = 1.0
    top = m['top'] * body
    trousers = m['trousers'] * body
    sm = geom.Smoother(len(V), k.hi.faces)
    for _ in range(STEPS):
        n = geom.vertex_normals(V, k.hi.faces)
        need = np.zeros(len(V))
        need += top * np.clip(-top_room(V, k.J), 0.0, None)
        need += trousers * np.clip(-trouser_room(V, k.J), 0.0, None)
        V = V + n * (need / STEPS * 1.6)[:, None]
        V = sm.run(V, 0.5 * np.clip(top + trousers, 0.0, 1.0), 1)
    if TROUSER_SMOOTH:
        V = sm.run(V, 0.7 * trousers, TROUSER_SMOOTH)
        # where the top hangs over the trousers: one clean step under the hem, no folded faces
        edge = sm.blur(np.clip(4.0 * top * trousers, 0.0, 1.0), 3)
        V = sm.run(V, 0.8 * np.clip(edge * 2.0, 0.0, 1.0), 15)
    k.hi.verts = V
    return V


__all__ = ['give_room', 'trouser_room', 'top_room', 'folds']


# -- soft folds: where clothes bunch, sculpted as gentle waves on a finer mesh (the bake's high mesh) -------------

FOLDS = pick(  # (amplitude, wavelength) in metres; the slim look keeps a few broad, subtle creases only
    soft={'wrist': (0.0022, 0.017), 'elbow': (0.0017, 0.016), 'waist': (0.0016, 0.020), 'knee': (0.0016, 0.018),
          'ankle': (0.0024, 0.019)},
    slim={'elbow': (0.0010, 0.030), 'waist': (0.0009, 0.034)})  # no creases at the knees (clean, unbroken legs)
TROUSER_SMOOTH = pick(soft=0, slim=12)  # extra smoothing of the trousers once they have room (slim: clean legs)


def _wave(u, wavelength):
    return 0.5 - 0.5 * np.cos(2.0 * np.pi * u / wavelength)


def _around(V, centre, axis, ref):
    """Each point's position along `axis` from `centre`, its angle around it and its distance from it."""
    u, v = geom.frame(axis, ref)
    rel = V - centre
    t = rel @ axis
    across = rel - np.outer(t, axis)
    return t, np.arctan2(across @ v, across @ u), np.linalg.norm(across, axis=1)


def folds(V, faces, masks, J, waist_z, hem_z):
    """V with soft folds: rings bunching above the cuffs and the turn-ups and above the hem, diagonal folds inside
    the elbows, a few behind the knees. Out along the normals, only on the clothes."""
    n = geom.vertex_normals(V, faces)
    top, trousers = masks['top'], masks['trousers']
    disp = np.zeros(len(V))
    for s, sx in (('L', 1.0), ('R', -1.0)):
        E, H = J[f'elbow_{s}'], J[f'hand_{s}']
        a = geom.unit(H - E)
        L = float(np.linalg.norm(H - E))
        side = (V[:, 0] * sx) > 0.08
        t, th, _r = _around(V, E, a, np.array([0.0, 0.0, 1.0]))
        f = t / L
        env = geom.smoothstep(0.45, 0.68, f) * geom.smoothstep(1.03, 0.92, f) * side * top
        uu = t + 0.005 * np.sin(th + 1.3 * sx) + 0.003 * np.sin(2 * th + 0.4)
        if 'wrist' in FOLDS:
            A, lam = FOLDS['wrist']
            disp += A * env * _wave(uu, lam)
        # inside the elbow: the side the forearm bends toward (his front)
        t2, th2, _r2 = _around(V, E, a, np.array([0.0, -1.0, 0.0]))
        inner = np.clip(np.cos(th2), 0.0, 1.0) ** 1.5
        env = np.exp(-(t2 / 0.034) ** 2) * inner * side * top
        uu = t2 * np.cos(0.55) + 0.035 * th2 * np.sin(0.55) * sx
        A, lam = FOLDS['elbow']
        disp += A * env * _wave(uu, lam)
    # above the hem, round the torso
    arm = np.zeros(len(V))
    for s, sx in (('L', 1.0), ('R', -1.0)):
        arm = np.maximum(arm, (V[:, 0] * sx > 0.13).astype(float))
    t, th, _r = _around(V, np.array([0.0, -0.02, 0.0]), np.array([0.0, 0.0, 1.0]), np.array([0.0, -1.0, 0.0]))
    env = geom.smoothstep(waist_z + 0.010, waist_z + 0.018, V[:, 2]) * \
        geom.smoothstep(waist_z + 0.080, waist_z + 0.040, V[:, 2]) * top * (1.0 - arm)
    uu = V[:, 2] + 0.006 * np.sin(2 * th + 0.7) + 0.003 * np.sin(5 * th)
    A, lam = FOLDS['waist']
    disp += A * env * _wave(uu, lam)
    for s, sx in (('L', 1.0), ('R', -1.0)):
        side = (V[:, 0] * sx) > 0.0
        K, Aj = J[f'knee_{s}'], J[f'ankle_{s}']
        axis = geom.unit(K - Aj)
        t, th, _r = _around(V, Aj, axis, np.array([0.0, -1.0, 0.0]))
        if 'knee' in FOLDS:  # behind the knee
            back = np.clip(-np.cos(th), 0.0, 1.0) ** 1.5
            env = np.exp(-((V[:, 2] - K[2] + 0.01) / 0.03) ** 2) * back * side * trousers
            uu = V[:, 2] + 0.003 * np.sin(2 * th)
            A, lam = FOLDS['knee']
            disp += A * env * _wave(uu, lam)
        if 'ankle' in FOLDS:  # above the turn-up
            env = geom.smoothstep(hem_z + 0.012, hem_z + 0.020, V[:, 2]) * \
                geom.smoothstep(hem_z + 0.085, hem_z + 0.045, V[:, 2]) * side * trousers
            uu = V[:, 2] + 0.004 * np.sin(th + 0.9 * sx) + 0.002 * np.sin(3 * th)
            A, lam = FOLDS['ankle']
            disp += A * env * _wave(uu, lam)
    return V + n * disp[:, None]
