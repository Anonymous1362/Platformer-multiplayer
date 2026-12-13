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

from . import config as C, geom
from .looks import pick
from .boots import smin

# the trouser legs: radius by height (z, m) around each leg's line, hip to ankle
LEG_ROOM = pick(soft=[(0.62, 0.070), (0.52, 0.061), (0.42, 0.053), (0.34, 0.050), (0.22, 0.046), (0.10, 0.043)],
                # slim: cargo trousers, easy through the thigh, straight past the knee and calf (no shapes show),
                # slimming to a hem above the ankle
                slim=[(0.62, 0.046), (0.54, 0.048), (0.46, 0.048), (0.40, 0.047), (0.34, 0.047), (0.28, 0.046),
                      (0.22, 0.043), (0.16, 0.038), (0.10, 0.032)])
# the seat and hips: half width, front y, back y by height, a rounded box (superellipse, SEAT_N); the slim
# look's trousers follow his hips (the pullover covers them), so its box is too small to push anything
SEAT_ROOM = pick(soft=[(0.56, 0.110, -0.078, 0.058), (0.62, 0.115, -0.090, 0.068), (0.68, 0.112, -0.096, 0.064),
                      (0.74, 0.104, -0.100, 0.056)],
                 slim=[(0.58, 0.040, -0.020, 0.000), (0.70, 0.040, -0.020, 0.000)])
SEAT_BLEND = pick(soft=0.02, slim=0.008)  # how softly the seat runs into the legs (slim: no bulge at the hips)
SEAT_N = 2.5
# the top's torso: half width, front y, back y by height; it hangs straight below the chest
TORSO_ROOM = pick(soft=[(0.66, 0.122, -0.124, 0.074), (0.74, 0.122, -0.124, 0.072), (0.84, 0.122, -0.127, 0.070),
                       (0.92, 0.122, -0.128, 0.072), (0.99, 0.104, -0.112, 0.070)],
                  # slim: loose and boxy, hanging straight from under the arms to the hem over the hips; in front
                  # of the chest, so no anatomy shows
                  slim=[(0.58, 0.092, -0.095, 0.052), (0.66, 0.093, -0.097, 0.052), (0.74, 0.094, -0.103, 0.050),
                        (0.80, 0.096, -0.114, 0.049), (0.86, 0.099, -0.127, 0.050), (0.90, 0.099, -0.128, 0.052),
                        (0.95, 0.094, -0.114, 0.046)])
# the slim look's heights above were set on its body at take 4 (these joints' heights); they follow his joints, so
# they stay right when his proportions change (the soft look's are where they were)
ROOM_ANCHORS = pick(soft=None, slim={'ankle': 0.042, 'knee': 0.341, 'upper-leg': 0.649, 'shoulder': 0.920,
                                     'neck': 1.027})
TORSO_N = pick(soft=2.8, slim=3.0)
# the sleeves: radius at the armpit, the elbow and the cuff
SLEEVE_ROOM = pick(soft=(0.042, 0.037, 0.033), slim=(0.043, 0.035, 0.0255))  # slim: easy sleeves, not stockings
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
    if TORSO_HULL:
        V = torso_hull(V, top, k, sm)
    if HANG:
        V = hang(V, trousers, k.J, sm)
    if ARMPIT_RELAX:  # the arms hang close: the cloth where sleeve meets side relaxed once it has its room
        for s_, sx in (('L', 1.0), ('R', -1.0)):
            c = k.J[f'shoulder_{s_}'] + np.array([-sx * 0.020, 0.0, -0.065])
            w = np.exp(-np.sum((V - c) ** 2, axis=1) / 0.055 ** 2) * np.clip(top, 0.0, 1.0)
            V = sm.run(V, 0.9 * w, ARMPIT_RELAX)
    k.hi.verts = V
    return V


ARMPIT_RELAX = pick(soft=0, slim=60)


# -- the slim look's pullover: cloth spans the chest, never dips between its points ------------------------------

TORSO_HULL = pick(soft=False, slim=True)
TORSO_BIN = 0.006
CHEST_PASSES = 110  # smoothing round each slice's hull (about 40 degrees either way: one calm front, no lobes)
TORSO_EASE = (0.0010, 0.0035)  # the pullover off its hung outline under the arms and at the hem (a little easy)


def _ray_to_hull(c, hull, ang):
    """Distance from c along each angle to a convex polygon around it (counter-clockwise)."""
    d = np.stack([np.cos(ang), np.sin(ang)], axis=1)
    a = hull - c
    b = np.roll(hull, -1, axis=0) - c
    best = np.full(len(ang), np.inf)
    for i in range(len(hull)):
        e = b[i] - a[i]
        den = d[:, 0] * e[1] - d[:, 1] * e[0]
        ok = np.abs(den) > 1e-12
        t = np.where(ok, (a[i][0] * e[1] - a[i][1] * e[0]) / np.where(ok, den, 1.0), np.inf)
        u = np.where(ok, (a[i][0] * d[:, 1] - a[i][1] * d[:, 0]) / np.where(ok, den, 1.0), -1.0)
        hit = ok & (t > 0) & (u >= -1e-9) & (u <= 1 + 1e-9)
        best = np.where(hit, np.minimum(best, t), best)
    return best


def torso_hull(V, top, k, sm):
    """The pullover's body as a loose knit hangs: each horizontal slice stretched round its convex hull (across the
    chest, never into the dip between its points), the outline smoothed round, and then let fall: below the widest
    point above it, every side hangs straight down (from the chest in front, the shoulder blades behind, under the
    arms at the sides), a little looser toward the hem. No chest stands out and no waist pinches in; arms left out."""
    from .shoes import _hull
    J = k.J
    names = k.names
    arm = np.zeros(len(V))
    for s_ in 'LR':
        arm += k.hi.weights[:, [names.index(f'{n}_{s_}') for n in ('upper_arm', 'forearm', 'hand')]].sum(axis=1)
    zlo, zhi = k.waist_z - 0.006, J['shoulder_L'][2] + 0.005
    on = (top > 0.5) & (arm < 0.15) & (V[:, 2] > zlo) & (V[:, 2] < zhi) & (np.abs(V[:, 0]) < 0.16)
    c = np.array([0.0, float(np.mean(V[on, 1]))])  # one upright axis through his middle
    zs = np.arange(zlo, zhi, TORSO_BIN)
    probe = np.linspace(-np.pi, np.pi, 180, endpoint=False)
    R = np.zeros((len(zs), len(probe)))
    lack = np.zeros(len(zs))
    front_p = np.clip((np.cos(probe + np.pi / 2) - 0.5) / 0.3, 0.0, 1.0)  # within about 45 degrees of ahead
    for i, z0 in enumerate(zs):
        sl = on & (V[:, 2] >= z0 - 0.5 * TORSO_BIN) & (V[:, 2] < z0 + 1.5 * TORSO_BIN)
        if sl.sum() < 12:
            R[i] = R[i - 1] if i else 0.0
            continue
        P = V[sl][:, :2]
        rp = _ray_to_hull(c, _hull(P), probe)
        rp = np.where(np.isfinite(rp), rp, np.nanmax(np.where(np.isfinite(rp), rp, np.nan)))
        for _ in range(CHEST_PASSES):
            rp = 0.25 * np.roll(rp, 1) + 0.5 * rp + 0.25 * np.roll(rp, -1)
        rel = P - c
        ang = np.arctan2(rel[:, 1], rel[:, 0])
        rs = np.interp(ang, probe, rp, period=2 * np.pi)
        fr = np.clip((np.cos(ang + np.pi / 2) - 0.5) / 0.3, 0.0, 1.0)
        lack[i] = max(float(np.max(np.where(fr > 0.5, np.linalg.norm(rel, axis=1) - rs, 0.0))), 0.0)
        R[i] = rp
    kern = np.bartlett(17)[1:-1]
    for _ in range(2):  # the lift over the chest's points eases in and out over about 10 cm
        lack = np.convolve(np.pad(lack, 7, mode='edge'), kern / kern.sum(), mode='valid')
    R = R + np.outer(lack, front_p)
    for _ in range(4):  # and smoothed up and down, so no slice's outline stands out from the next
        R[1:-1] = 0.25 * R[:-2] + 0.5 * R[1:-1] + 0.25 * R[2:]
    # let it fall in front and behind: each of those directions no narrower than anywhere above it; the sides keep
    # following him down (a slim boy's top, not a box: the owner, 2026-12-13, "too buff")
    fall = R.copy()
    for i in range(len(zs) - 2, -1, -1):
        fall[i] = np.maximum(fall[i], fall[i + 1])
    R = R + (np.sin(probe) ** 2)[None, :] * (fall - R)
    down = np.clip((zhi - zs) / max(zhi - zlo, 1e-6), 0.0, 1.0)
    R = R + (TORSO_EASE[0] + (TORSO_EASE[1] - TORSO_EASE[0]) * down)[:, None]
    rel = V[:, :2] - c
    r = np.linalg.norm(rel, axis=1)
    ang = np.arctan2(rel[:, 1], rel[:, 0])
    g = np.clip((V[:, 2] - zlo) / TORSO_BIN, 0, len(zs) - 1)
    i0 = np.floor(g).astype(int)
    i1 = np.minimum(i0 + 1, len(zs) - 1)
    wg = g - i0
    f = (ang + np.pi) / (2 * np.pi) * len(probe)
    j0 = np.floor(f).astype(int) % len(probe)
    j1 = (j0 + 1) % len(probe)
    wf = f - np.floor(f)
    want = ((R[i0, j0] * (1 - wf) + R[i0, j1] * wf) * (1 - wg) + (R[i1, j0] * (1 - wf) + R[i1, j1] * wf) * wg)
    fade = geom.smoothstep(zhi, zhi - 0.045, V[:, 2]) * on
    # never out into a sleeve: near each arm the drape lets go (his arms hang close to his sides)
    for s_ in 'LR':
        S, E, Hn = J[f'shoulder_{s_}'], J[f'elbow_{s_}'], J[f'hand_{s_}']
        d_arm = np.minimum(_line(V, S, E)[0], _line(V, E, Hn)[0])
        fade = fade * geom.smoothstep(SLEEVE_ROOM[0] + 0.004, SLEEVE_ROOM[0] + 0.030, d_arm)
    new_r = r + fade * np.clip(want - r, 0.0, None)
    out = V.copy()
    out[:, :2] = c + rel / np.maximum(r, 1e-9)[:, None] * new_r[:, None]
    return sm.run(out, 0.5 * on, 6)


# -- the slim look's trousers hang: cloth spans the hollows and never wraps a calf ------------------------------

HANG = pick(soft=False, slim=True)
HANG_EASE = (0.0030, 0.0045)  # the cloth's distance off the body's hull at the top of the leg and at the hem
HANG_TAPER = 0.005  # below the knee the cloth comes this much closer to the hull by the hem (never onto the body)
HANG_GAP = (0.003, 0.007)  # the least half gap between the trouser legs: at the crotch, and from mid-thigh down
HANG_SECTORS = 36
HANG_BIN = 0.008


def _upper_hull(t, r):
    """The upper convex hull of points (t, r), sorted by t: cloth pulled taut along the leg."""
    out = []
    for p in sorted(zip(t, r)):
        while len(out) >= 2 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - \
                (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) >= 0:
            out.pop()
        out.append(p)
    h = np.array(out)
    return h[:, 0], h[:, 1]


def hang(V, trousers, J, sm):
    """Each trouser leg hung as cloth does: around each leg's line, every direction's profile down the leg is
    the body's own profile pulled taut (its upper hull: straight over the calf, the knee and the back of the
    thigh, never into a hollow), plus a little ease; the seat and hips above stay as they were."""
    V = V.copy()
    for s, sx in (('L', 1.0), ('R', -1.0)):
        Hp, Aj = J[f'upper-leg_{s}'], J[f'ankle_{s}']
        top = Hp + np.array([0.0, 0.0, 0.05])
        ax = geom.unit(Aj - top)
        u, v = geom.frame(ax, np.array([0.0, -1.0, 0.0]))
        on = (trousers > 0.5) & (V[:, 0] * sx > 0.0) & (V[:, 2] < Hp[2] - 0.02)
        rel = V - top
        t = rel @ ax
        acr = rel - np.outer(t, ax)
        r = np.linalg.norm(acr, axis=1)
        th = np.arctan2(acr @ v, acr @ u)
        n = HANG_SECTORS
        sector = np.floor((th + np.pi) / (2 * np.pi) * n).astype(int) % n
        t_lo, t_hi = t[on].min(), t[on].max()
        grid = np.arange(t_lo, t_hi + HANG_BIN, HANG_BIN)
        hull = np.zeros((n, len(grid)))
        for i in range(n):
            # each sector's points with its neighbours' (the hull is a little wider than one sector)
            near = on & ((sector == i) | (sector == (i + 1) % n) | (sector == (i - 1) % n))
            b = np.floor((t[near] - t_lo) / HANG_BIN).astype(int)
            rmax = np.full(len(grid), -1.0)
            np.maximum.at(rmax, b, r[near])
            keep = rmax > 0
            ht, hr = _upper_hull(grid[keep] + 0.5 * HANG_BIN, rmax[keep])
            hull[i] = np.interp(grid, ht, hr)
        f = (th + np.pi) / (2 * np.pi) * n - 0.5
        i0 = np.floor(f).astype(int) % n
        i1 = (i0 + 1) % n
        w = f - np.floor(f)
        g = np.clip((t - t_lo) / HANG_BIN, 0, len(grid) - 1)
        j0 = np.floor(g).astype(int)
        j1 = np.minimum(j0 + 1, len(grid) - 1)
        wg = g - j0
        h0 = hull[i0, j0] * (1 - wg) + hull[i0, j1] * wg
        h1 = hull[i1, j0] * (1 - wg) + hull[i1, j1] * wg
        down = np.clip((t - t_lo) / max(t_hi - t_lo, 1e-6), 0.0, 1.0)
        want = (1 - w) * h0 + w * h1 + HANG_EASE[0] + (HANG_EASE[1] - HANG_EASE[0]) * down
        below_knee = np.clip((V[:, 2] - J[f'knee_{s}'][2]) / (C.TROUSER_HEM_Z - J[f'knee_{s}'][2]), 0.0, 1.0)
        want = np.maximum(want - HANG_TAPER * below_knee, r + 0.0015)
        # it takes over below the seat, and never pushes a leg past his middle
        blend = on * geom.smoothstep(Hp[2] - 0.02, Hp[2] - 0.09, V[:, 2])
        new_r = r + blend * np.clip(want - r, 0.0, None)
        P = top + np.outer(t, ax) + acr / np.maximum(r, 1e-9)[:, None] * new_r[:, None]
        # the legs never meet: between the thighs a small gap opens below the crotch (the owner, 2026-12-13)
        gap = HANG_GAP[0] + (HANG_GAP[1] - HANG_GAP[0]) * geom.smoothstep(Hp[2] - 0.06, Hp[2] - 0.17, V[:, 2])
        P[:, 0] = np.where(on, sx * np.maximum(P[:, 0] * sx, np.minimum(V[:, 0] * sx, gap)), P[:, 0])
        V = np.where(on[:, None], P, V)
    leg = (trousers > 0.5) & (V[:, 2] < max(J['upper-leg_L'][2], J['upper-leg_R'][2]) - 0.02)
    return sm.run(V, 0.6 * leg, 6)


__all__ = ['give_room', 'trouser_room', 'top_room', 'folds', 'hang']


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


# -- the slim look's seams: what makes cloth read as a sewn garment ------------------------------------------------

SEAMS = pick(soft=False, slim=True)
SEAM = (0.0012, 0.00055)  # a seam's half width and depth
STITCH = (0.0008, 0.00030)  # a hem's stitch line


def _seam(dist, width, depth):
    """A sewn seam across distance `dist` from its line: a groove with the cloth puffed a little either side."""
    x = np.abs(dist)
    return -depth * np.exp(-(x / width) ** 2) + 0.35 * depth * np.exp(-((x - 2.2 * width) / width) ** 2)


def seams(V, faces, masks, J, waist_z, hem_z):
    """V with seams: the pullover's shoulder, side, armhole and underarm seams and its hem and cuff stitching; the
    trousers' outer and inner seams. Grooves along the normals, only on their garment."""
    n = geom.vertex_normals(V, faces)
    top, trousers = masks['top'], masks['trousers']
    disp = np.zeros(len(V))
    w, d = SEAM
    fwd = np.array([0.0, -1.0, 0.0])
    arms = np.zeros(len(V), bool)
    for s, sx in (('L', 1.0), ('R', -1.0)):
        S, E, H = J[f'shoulder_{s}'], J[f'elbow_{s}'], J[f'hand_{s}']
        arm = (_near_line(V, S, E, 0.06) | _near_line(V, E, H, 0.06)) & ((V[:, 0] * sx) > 0.05)
        arms |= arm
        # the armhole: round the arm where the sleeve meets the body
        au = geom.unit(E - S)
        t = (V - S) @ au
        disp += top * arm * _seam(t - 0.012, w, d) * ((V[:, 2] > S[2] - 0.08))
        # underarm: along the side of the sleeve that faces his body, armpit to cuff (toward his middle, not
        # "down": a hanging arm has no underside)
        for a_, b_ in ((S, E), (E, H)):
            ax = geom.unit(b_ - a_)
            inward = np.array([-sx, 0.0, -0.35])
            down = geom.unit(inward - ax * np.dot(inward, ax))
            tt, th, rr = _around(V, a_, ax, down)
            disp += top * arm * _seam(th * np.maximum(rr, 0.01), w, d) * (tt > 0.0) * \
                (tt < np.linalg.norm(b_ - a_))
        # the sleeve's hem stitching, a little above its end
        tf = (V - E) @ geom.unit(H - E)
        disp += top * arm * _seam(tf - (np.linalg.norm(H - E) - 0.008), STITCH[0], STITCH[1])
        # the shoulder seam: from the neck to the shoulder's point, along the top of the shoulder
        a_ = np.array([sx * 0.045, J['neck'][1] + 0.005, J['neck'][2] - 0.035])
        b_ = S + np.array([0.0, 0.0, 0.035])
        ab = b_ - a_
        h = np.clip(((V - a_) @ ab) / np.dot(ab, ab), 0.0, 1.0)
        off = V - (a_ + h[:, None] * ab)
        side_dist = off @ geom.unit(np.cross(ab, np.array([0.0, 0.0, 1.0])))
        near = (np.linalg.norm(off, axis=1) < 0.03) & (h > 0.0) & (h < 1.0)
        disp += top * near * _seam(side_dist, w, d)
    torso = top * (~arms)
    t, th, rr = _around(V, np.array([0.0, -0.035, 0.0]), np.array([0.0, 0.0, 1.0]), fwd)
    for side in (np.pi / 2, -np.pi / 2):  # the side seams, armpit to hem
        dth = (th - side + np.pi) % (2 * np.pi) - np.pi
        disp += torso * _seam(dth * rr, w, d) * (V[:, 2] < J['shoulder_L'][2] - 0.06)
    disp += torso * _seam(V[:, 2] - (waist_z + 0.014), STITCH[0], STITCH[1])  # the hem's stitching
    for s, sx in (('L', 1.0), ('R', -1.0)):
        side = trousers * ((V[:, 0] * sx) > 0.0)
        Hp, Aj = J[f'upper-leg_{s}'], J[f'ankle_{s}']
        ax = geom.unit(Hp - Aj)
        out = geom.unit(np.array([sx, 0.0, 0.0]) - ax * (sx * ax[0]))
        tt, th, rr = _around(V, Aj, ax, out)
        disp += side * _seam(th * rr, w, d)  # the outer seam
        dth = (th - np.pi + np.pi) % (2 * np.pi) - np.pi
        disp += side * _seam(dth * rr, w, d) * (V[:, 2] < Hp[2] - 0.06)  # the inner seam
        disp += side * _seam(V[:, 2] - (hem_z + 0.010), STITCH[0], STITCH[1])  # the hem's stitching
    return V + n * disp[:, None]
