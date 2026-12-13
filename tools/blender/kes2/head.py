"""Kes v2.2's head (the owner's notes, 2026-12-12): a smooth, featureless pale oval with a soft jaw, on MakeHuman's
neck. No eyes, nose, mouth, brows or ears: the hair covers where the ears would be.

The shape is a signed distance field fitted to MakeHuman's child skull (body.Body): a cranium that is one smooth
curve from the brow over the crown to the nape (no bump at the back), a face that is a gently rounded plane
narrowing to a small chin, and a slim neck that runs down inside the collar, blended under the jaw and at the nape
so there is no crease. The body's own head is cut away inside the collar (`cut`), where the seam never shows.
"""

import numpy as np

from . import geom
from .boots import smax, smin
from .looks import pick

# The head, measured off MakeHuman's child skull and face with the features left out: sections from the chin to the
# crown (z, centre y, half width, depth in front of the centre, depth behind it, the front's roundness: above 2
# flatter, a face), joined by a smooth spline, so the face, the skull and the back of the head are one surface.
HEAD = [(1.068, -0.088, 0.033, 0.030, 0.030, 2.2),
        (1.077, -0.084, 0.045, 0.040, 0.034, 2.2),
        (1.090, -0.080, 0.057, 0.050, 0.040, 2.25),
        (1.106, -0.074, 0.065, 0.060, 0.048, 2.3),
        (1.126, -0.064, 0.071, 0.074, 0.066, 2.3),
        (1.150, -0.052, 0.075, 0.089, 0.084, 2.3),
        (1.175, -0.047, 0.077, 0.096, 0.094, 2.25),
        (1.200, -0.046, 0.078, 0.096, 0.097, 2.15),
        (1.225, -0.046, 0.0755, 0.092, 0.094, 2.05),
        (1.250, -0.046, 0.0667, 0.083, 0.084, 2.0),
        (1.270, -0.046, 0.0550, 0.069, 0.069, 2.0),
        (1.285, -0.046, 0.0406, 0.051, 0.051, 2.0),
        (1.295, -0.046, 0.0240, 0.030, 0.030, 2.0),
        (1.2995, -0.046, 0.0080, 0.010, 0.010, 2.0)]
TOP = 1.300
# above the brow the skull is this ellipsoid (the sections there follow it): a true distance near the crown
CRANIUM = (np.array([0.0, -0.046, 1.200]), np.array([0.078, 0.097, 0.100]))
CRANIUM_FROM = (1.19, 1.24)  # the sections hand over to it between these heights
JAW_SLOPE = 0.40  # the line under the jaw rises this much per metre back from the chin
BLEND = {'neck': 0.030, 'chin': 0.026}
# the neck: a slightly flattened column (deeper than wide), leaning forward like MakeHuman's
NECK = pick(soft=(np.array([0.0, -0.022, 0.985]), np.array([0.0, -0.036, 1.140]), 0.0375, 0.0400),
            # slim: a little further back, over the top's own neck, so the collar sits flush behind (no hump)
            slim=(np.array([0.0, -0.015, 0.985]), np.array([0.0, -0.033, 1.140]), 0.0370, 0.0390))
NECK_SQUASH = 0.92  # its width over its depth
# Where the head goes: it was fitted to MakeHuman's head joint at ANCHOR (take 3); `place` moves it with the body's
# posture (the slim look's slouch and shorter torso). The slim look's skull is SCALE larger (a child's larger head,
# the owner, 2026-12-13), about PIVOT under the jaw, so the neck and the jaw line stay where they meet.
ANCHOR = np.array([0.0, -0.032, 1.134])
SCALE = pick(soft=1.0, slim=1.09)  # slim: 9% larger (the owner, 2026-12-13: 3%, then 6% more)
NECK_DROP = pick(soft=0.0, slim=0.016)  # slim: the head this much lower on his neck (a shorter neck)
PIVOT = np.array([0.0, -0.060, 1.090])
CHIN_Z = 1.063  # the fitted head's chin
_shift = np.zeros(3)
_cut = None  # set_cut's plane (slim), or None: the neck runs on down inside the top
NECK_CUT = pick(soft=False, slim=True)
# slim: the head bowed a little forward (a child standing at ease, not at attention; the owner, 2026-12-13), the head
# and hair turned together about the collar's top, so the neck inside the collar hardly moves
PITCH_DEG = pick(soft=0.0, slim=6.0)


def bow(verts, pivot):
    """Points of the head or hair turned forward by PITCH_DEG about a line across him through `pivot`."""
    a = np.radians(PITCH_DEG)
    c, s_ = np.cos(a), np.sin(a)
    rel = np.asarray(verts, dtype=np.float64) - pivot
    y = rel[:, 1] * c - rel[:, 2] * s_
    z = rel[:, 1] * s_ + rel[:, 2] * c
    return np.stack([rel[:, 0], y, z], axis=1) + pivot


def place(head_joint):
    """Moves the head onto MakeHuman's (posed) head joint."""
    global _shift
    _shift = np.asarray(head_joint, dtype=np.float64) - ANCHOR - np.array([0.0, 0.0, NECK_DROP])


def to_head(p):
    """A point of the fitted head's frame (take 3's) where the placed, scaled head has it."""
    return (np.asarray(p, dtype=np.float64) - PIVOT) * SCALE + PIVOT + _shift


def neck():
    """The neck column as placed (NECK moved with the head; not scaled)."""
    a, b, ra, rb = NECK
    return a + _shift, b + _shift, ra, rb


def chin_z():
    return float(to_head(np.array([0.0, 0.0, CHIN_Z]))[2])
STEP = 0.0018  # the dense mesh's grid


def _spline(keys, samples=240):
    """Keys resampled along a Catmull-Rom curve, so heights between them blend without creases."""
    k = np.asarray(keys, dtype=np.float64)
    ext = np.vstack([2 * k[0] - k[1], k, 2 * k[-1] - k[-2]])
    out = []
    per = max(2, samples // (len(k) - 1))
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for t in np.linspace(0.0, 1.0, per, endpoint=False):
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
                              (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(k[-1])
    out = np.array(out)
    return out[np.argsort(out[:, 0])]


_HEAD = _spline(HEAD)


def _capsule(p, a, b, ra, rb):
    ba = b - a
    h = np.clip(((p - a) @ ba) / np.dot(ba, ba), 0.0, 1.0)
    return np.linalg.norm(p - (a + h[:, None] * ba), axis=1) - (ra + (rb - ra) * h)


def _skull(p):
    k = _HEAD
    z = p[:, 2]
    cy, w, df, db, nf = (np.interp(z, k[:, 0], k[:, i]) for i in (1, 2, 3, 4, 5))
    y = p[:, 1] - cy
    front = y < 0
    d = np.where(front, df, db)
    n = np.where(front, nf, 2.0)
    r = ((np.abs(p[:, 0]) / w) ** n + (np.abs(y) / d) ** n) ** (1.0 / n)
    # along the ray from the section's centre: how far past its edge (a near-true distance, even in x and y)
    side = np.hypot(p[:, 0], y) * (1.0 - 1.0 / np.maximum(r, 1e-6))
    chin_z, chin_y = k[0, 0], k[0, 1] - k[0, 3]
    under = chin_z + JAW_SLOPE * np.clip(p[:, 1] - chin_y, 0.0, None) - z  # the jaw's underside, rising back
    out = smax(side, under, BLEND['chin'])
    return smax(out, z - TOP, 0.004)


def _cranium(p):
    c, half = CRANIUM
    q = p - c
    r = np.linalg.norm(q / half, axis=1)
    return np.linalg.norm(q, axis=1) * (1.0 - 1.0 / np.maximum(r, 1e-6))


def set_cut(point, normal, drop=0.004):
    """The neck ends at this plane (lowered by `drop` along its normal), inside the collar: below it nothing of the
    neck can show through the top's front (the slim look's flatter chest)."""
    global _cut
    n = geom.unit(np.asarray(normal, dtype=np.float64))
    _cut = (np.asarray(point, dtype=np.float64) - drop * n, n)


def field(p):
    """Signed distance (close to it) from points p (n, 3) to the head as placed: negative inside."""
    a, b, ra, rb = NECK
    world = p
    p = p - _shift
    s = (p - PIVOT) / SCALE + PIVOT  # the skull's own (fitted) frame
    w = geom.smoothstep(CRANIUM_FROM[0], CRANIUM_FROM[1], s[:, 2])
    skull = (_skull(s) * (1.0 - w) + _cranium(s) * w) * SCALE
    q = p * np.array([1.0 / NECK_SQUASH, 1.0, 1.0])
    out = smin(skull, _capsule(q, a, b, ra, rb), BLEND['neck'])
    if _cut is not None:
        out = smax(out, (_cut[0] - world) @ _cut[1], 0.002)
    return out


def dense():
    """The head as a dense closed mesh (surface nets, smoothed): the bakes' high mesh and the hair's surface."""
    lo = np.array([-0.11, -0.18, 0.975]) + _shift
    hi = np.array([0.11, 0.09, 1.34]) + _shift
    verts, faces = geom.surface_nets(field, lo, hi, STEP)
    return geom.Smoother(len(verts), faces).run(verts, np.ones(len(verts)), 4), faces


def cut(verts, faces, keep_mask):
    """The faces of a body mesh with every vertex kept (keep_mask), renumbered, and the kept vertex indices."""
    kept = [f for f in faces if all(keep_mask[i] for i in f)]
    used = sorted({i for f in kept for i in f})
    new = {old: i for i, old in enumerate(used)}
    return np.array(used), [tuple(new[i] for i in f) for f in kept]
