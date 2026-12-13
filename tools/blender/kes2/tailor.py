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
                # slim: roomy through the thighs, tapering evenly through the knee to a narrow, fitted hem
                # slim: slim legs, straight past the knee and calf (no shapes show), tapering to a fitted hem
                slim=[(0.68, 0.060), (0.56, 0.055), (0.44, 0.048), (0.36, 0.046), (0.26, 0.045), (0.18, 0.040),
                      (0.10, 0.028)])
# the seat and hips: half width, front y, back y by height, a rounded box (superellipse, SEAT_N)
SEAT_ROOM = pick(soft=[(0.56, 0.110, -0.078, 0.058), (0.62, 0.115, -0.090, 0.068), (0.68, 0.112, -0.096, 0.064),
                      (0.74, 0.104, -0.100, 0.056)],
                 slim=[(0.60, 0.089, -0.076, 0.048), (0.66, 0.092, -0.083, 0.050), (0.72, 0.090, -0.086, 0.046),
                       (0.78, 0.084, -0.087, 0.041)])
SEAT_BLEND = pick(soft=0.02, slim=0.035)  # how softly the seat runs into the legs (slim: no bulge at the hips)
SEAT_N = 2.5
# the top's torso: half width, front y, back y by height; it hangs straight below the chest
TORSO_ROOM = pick(soft=[(0.66, 0.122, -0.124, 0.074), (0.74, 0.122, -0.124, 0.072), (0.84, 0.122, -0.127, 0.070),
                       (0.92, 0.122, -0.128, 0.072), (0.99, 0.104, -0.112, 0.070)],
                  # slim: loose and boxy, hanging straight from under the arms to the hem over the hips; in front
                  # of the chest, so no anatomy shows
                  slim=[(0.60, 0.112, -0.128, 0.055), (0.70, 0.110, -0.129, 0.054), (0.80, 0.108, -0.130, 0.054),
                        (0.88, 0.106, -0.132, 0.053), (0.93, 0.098, -0.128, 0.051), (0.98, 0.080, -0.104, 0.044)])
# the slim look's heights above were set on its body at take 4 (these joints' heights); they follow his joints, so
# they stay right when his proportions change (the soft look's are where they were)
ROOM_ANCHORS = pick(soft=None, slim={'ankle': 0.050, 'knee': 0.392, 'upper-leg': 0.693, 'shoulder': 0.949,
                                     'neck': 1.048})
TORSO_N = pick(soft=2.8, slim=3.0)
# the sleeves: radius at the armpit, the elbow and the cuff
SLEEVE_ROOM = pick(soft=(0.042, 0.037, 0.033), slim=(0.038, 0.030, 0.022))  # slim: fuller upper sleeves, slim wrists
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


def remap(keys, J):
    """Room keys with their heights moved from the anchor joints' heights they were set on to his."""
    if ROOM_ANCHORS is None:
        return keys
    names = sorted(ROOM_ANCHORS, key=ROOM_ANCHORS.get)
    ref = np.array([ROOM_ANCHORS[n] for n in names])
    now = np.array([J[n if n in ('neck',) else f'{n}_L'][2] for n in names])
    out = []
    for key in keys:
        z = key[0]
        i = int(np.clip(np.searchsorted(ref, z) - 1, 0, len(ref) - 2))  # the segment (extended at both ends)
        t = (z - ref[i]) / (ref[i + 1] - ref[i])
        out.append((float(now[i] + t * (now[i + 1] - now[i])),) + tuple(key[1:]))
    return out


def room_keys(J):
    """(torso, seat, legs) room keys for body joints J."""
    return remap(TORSO_ROOM, J), remap(SEAT_ROOM, J), remap(LEG_ROOM, J)


def trouser_room(p, J):
    _torso, seat, legs = room_keys(J)
    out = _box(p, seat, SEAT_N)
    k = np.asarray(legs)
    for s in 'LR':
        hip, ankle = J[f'upper-leg_{s}'], J[f'ankle_{s}']
        d, _t = _line(p, hip + np.array([0.0, 0.0, 0.05]), ankle)
        r = np.interp(p[:, 2], k[::-1, 0], k[::-1, 1])
        leg = np.where(p[:, 2] < k[0, 0], d - r, 1.0)
        out = smin(out, leg, SEAT_BLEND)
    return out


def top_room(p, J):
    out = _box(p, room_keys(J)[0], TORSO_N)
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


# -- the slim look's wrinkles: sculpted fold strokes where cloth bunches and drags --------------------------------

FOLD_STYLE = pick(soft='waves', slim='none')  # slim: smooth clothes (the owner, 2026-12-13: "not wrinkled")
FOLD_SEED = 11
FOLD_GAIN = 1.8  # the strokes' heights below, scaled: folds that read at game distance


def _stroke(t, th, t0, th0, r_ref, alpha, length, width, height):
    """One fold: a ridge along a direction (alpha, in the plane of length along the axis and arc around it) through
    (t0, th0), tapered at both ends, with a soft valley beside it."""
    du = t - t0
    dv = ((th - th0 + np.pi) % (2 * np.pi) - np.pi) * r_ref
    along = du * np.cos(alpha) + dv * np.sin(alpha)
    across = -du * np.sin(alpha) + dv * np.cos(alpha)
    taper = np.clip(1.0 - (2.0 * along / length) ** 2, 0.0, 1.0) ** 1.5
    ridge = np.exp(-(across / width) ** 2) - 0.35 * np.exp(-((across - 1.8 * width) / width) ** 2)
    return height * taper * ridge


def _near_line(V, a, b, r):
    ab = b - a
    h = np.clip(((V - a) @ ab) / np.dot(ab, ab), 0.0, 1.0)
    return np.linalg.norm(V - (a + h[:, None] * ab), axis=1) < r


def wrinkles(V, faces, masks, J, waist_z, hem_z, seed=FOLD_SEED):
    """V with sculpted folds: radiating inside the elbows, bunching above the cuffs and the trouser hems, dragging
    from the armpits and the crotch, a few above the pullover's hem and behind the knees. Out along the normals,
    only on the clothes; each fold a little different."""
    rng = np.random.default_rng(seed)
    n = geom.vertex_normals(V, faces)
    top, trousers = masks['top'], masks['trousers']
    disp = np.zeros(len(V))
    fwd = np.array([0.0, -1.0, 0.0])
    arms = np.zeros(len(V), bool)
    for s, sx in (('L', 1.0), ('R', -1.0)):
        S, E, H = J[f'shoulder_{s}'], J[f'elbow_{s}'], J[f'hand_{s}']
        arm = (_near_line(V, S, E, 0.06) | _near_line(V, E, H, 0.06)) & ((V[:, 0] * sx) > 0.06)
        arms |= arm
        on = top * arm
        Lf = float(np.linalg.norm(H - E))
        t, th, _r = _around(V, E, geom.unit(H - E), fwd)
        for i in range(3):  # inside the elbow, radiating
            disp += on * _stroke(t, th, (i - 1) * 0.011, -sx * 0.35 + rng.uniform(-0.15, 0.15), 0.03,
                                 (0.65 + rng.uniform(-0.15, 0.2)) * (1 if i % 2 else -1), rng.uniform(0.045, 0.06),
                                 0.0035, 0.0020)
        for f in (0.70, 0.80, 0.89):  # bunching above the cuff
            disp += on * _stroke(t, th, f * Lf, rng.uniform(-np.pi, np.pi), 0.03, rng.uniform(1.15, 1.45),
                                 rng.uniform(0.05, 0.07), 0.004, 0.0021)
        Lu = float(np.linalg.norm(E - S))
        t, th, _r = _around(V, S, geom.unit(E - S), fwd)
        disp += on * _stroke(t, th, 0.45 * Lu, -sx * 1.4, 0.035, 0.3, 0.07, 0.004, 0.0015)  # under the arm
    body_top = top * (~arms)
    t, th, _r = _around(V, np.array([0.0, -0.03, 0.0]), np.array([0.0, 0.0, 1.0]), fwd)
    zs = J['shoulder_L'][2]
    for sx in (1.0, -1.0):
        for k_ in range(2):  # dragging from the armpit, in front
            disp += body_top * _stroke(t, th, zs - 0.10 - 0.025 * k_, sx * (0.85 - 0.12 * k_), 0.10,
                                       np.arctan2(-sx * 0.6, -0.8), rng.uniform(0.08, 0.10), 0.005, 0.0018)
        disp += body_top * _stroke(t, th, zs - 0.10, sx * (np.pi - 0.85), 0.10, np.arctan2(sx * 0.6, -0.8),
                                   0.09, 0.005, 0.0016)  # ...and behind
    for th0 in (1.25, -1.35, 2.35, -2.4):  # above the pullover's hem
        disp += body_top * _stroke(t, th, waist_z + rng.uniform(0.02, 0.05), th0 + rng.uniform(-0.2, 0.2), 0.10,
                                   np.pi / 2 + rng.uniform(-0.2, 0.2), rng.uniform(0.07, 0.09), 0.005, 0.0016)
    for s, sx in (('L', 1.0), ('R', -1.0)):
        side = trousers * ((V[:, 0] * sx) > 0.0)
        Hp, K, Aj = J[f'upper-leg_{s}'], J[f'knee_{s}'], J[f'ankle_{s}']
        t, th, _r = _around(V, Aj, geom.unit(Hp - Aj), fwd)
        tk = float((K - Aj) @ geom.unit(Hp - Aj))
        th_ = float((Hp - Aj) @ geom.unit(Hp - Aj))
        th_hem = hem_z - Aj[2]
        for i in range(3):  # behind the knee
            disp += side * _stroke(t, th, tk - 0.004 + 0.012 * i, np.pi + rng.uniform(-0.3, 0.3), 0.045,
                                   np.pi / 2 + rng.uniform(-0.15, 0.15), 0.05, 0.004, 0.0018)
        for dt in (0.016, 0.032, 0.050):  # bunching above the hem
            disp += side * _stroke(t, th, th_hem + dt, rng.uniform(-np.pi, np.pi), 0.035,
                                   np.pi / 2 + rng.uniform(-0.3, 0.3), rng.uniform(0.055, 0.07), 0.0045, 0.0021)
        for k_ in range(2):  # dragging from the crotch down the inner thigh
            disp += side * _stroke(t, th, th_ - 0.07 - 0.03 * k_, -sx * (np.pi / 2 - 0.6 - 0.2 * k_), 0.05,
                                   np.arctan2(sx * 0.5, -0.85), rng.uniform(0.07, 0.09), 0.005, 0.0017)
    return V + n * (FOLD_GAIN * disp)[:, None]
