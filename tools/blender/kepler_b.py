"""Look B engine kit (Art & UI B step B1b, the engine proof): the approved craft-pass world baked into the
pieces the game draws (docs/ART_BIBLE.md, docs/art/craft-pass/craft.jpg).

    python3 -I tools/blender/kepler_b.py                  # full quality -> public/assets/global/
    python3 -I tools/blender/kepler_b.py --quick          # few samples, for iteration
    python3 -I tools/blender/kepler_b.py --only rock,crystals --keep DIR   # some parts; keep the raw renders

Parts:
- rock: the craft ledge's rock (cold charcoal strata, block joints, creases, grit, `mats.rock_fractured`) on a
  model that repeats exactly every 512 u across and down, so the renders tile with no seam:
  `terrain_front` (the cliff face, 1024 x 1024 px), `terrain_top` (the walk top seen from the 10-degree camera,
  with the chipped lip), `terrain_under` (a ragged underside) and `terrain_side` (the dark end faces).
- background: the craft pass's horizon, far, mid and near layers rendered two screens wide from the same
  camera height and field of view, each sunk into its own haze exactly as the approved frame does (the shared
  `depth` tokens), then wrapped into seamless strips: `bg_kepler_<layer>`. The Lantern wreck is one set
  piece (`bg_kepler_wreck`), never repeated.
- crystals: four clusters with the craft crystal material; a body sheet (`dec_crystal`, dim) and a glow sheet
  (`dec_crystal_glow`, the emission alone) so the engine flickers and flares each one on its own.
- front: dark rocks and a crystal shard for the foreground occluders (`fg_kepler`), fogged like the craft
  frame's front layer.

Seeded (zlib.crc32 through the kit), so a re-bake matches visually; it is not byte-identical (Cycles' threaded denoiser
leaves differences of at most 2/255 in under 1% of pixels). Engine-faithful: only layers the game draws.
"""

import hashlib
import json
import math
import os
import random
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, 'lookdev'))

import bpy  # noqa: E402  (bpy 5.3: bmesh and mathutils import only after bpy)
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image  # noqa: E402

from studio import comp as K, shapes as S, stage  # noqa: E402
from studio.looks import LOOKS, TOKENS  # noqa: E402

import craft  # noqa: E402
import craft_pass as CP  # noqa: E402
import kepler  # noqa: E402
import style_test as ST  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'public', 'assets', 'global')
LOOK = LOOKS['B']
PX_PER_M = stage.U_PER_M * stage.SPRITE_DENSITY  # 2x texture density: 2 px per world unit
TILE_PX = 1024
P = TILE_PX / PX_PER_M  # the rock's period across and down, metres (512 u: no visible repeat)
SEAM = 48  # px blended across each wrap
TILT = craft.TILT
# The walk top as the 10-degree camera sees it: 14 u behind the feet line (the back edge) and the lip 10 u in
# front of it (Kes stands on the top, not on its edge), then the face.
TOP_BACK_U, LIP_U = 14.0, 10.0
STRIP_ABOVE_U, STRIP_BELOW_U = 20.0, 52.0  # terrain_top: rows above and below the feet line
FACE_TOP = -1.6  # the face texture starts this far below the lip (m), clear of the lip's bites

BG_LAYERS = ('horizon', 'far', 'mid', 'near')
BG_WIDE = 2.0  # screens per wrap period
BG_HALF = ('horizon', 'far')  # soft, far layers at half resolution (spec 9.5: far layers may be)
CRYSTALS = (  # (count, height m, radius, spread, lean): four clusters, never alike
    (5, 2.5, 0.2, 0.55, 0.42), (3, 1.5, 0.15, 0.32, 0.3), (6, 1.9, 0.16, 0.7, 0.5), (2, 1.1, 0.13, 0.2, 0.22))
CRYSTAL_CELL = (320, 384)  # px at 2x (160 x 192 u)
FRONT_CELL = 512           # px at 1x (the front layer is dark and soft: 512 u cells)


# Periodic noise -------------------------------------------------------------------------------------

def periodic(f, x, z):
    """f(x, z) made to repeat every P across (x) and down (z) by blending four shifted samples (weights
    normalised so the noise keeps its contrast mid-tile)."""
    u = (x % P) / P
    v = ((-z) % P) / P
    x0, z0 = x % P, -((-z) % P)
    w = ((1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v)
    s = (f(x0, z0), f(x0 - P, z0), f(x0, z0 + P), f(x0 - P, z0 + P))
    return sum(a * b for a, b in zip(w, s)) / math.sqrt(sum(a * a for a in w))


def pfbm(x, z, seed, octaves, fx, fz):
    return periodic(lambda a, b: S.fbm((a * fx, b * fz, 0.0), seed, octaves, 1.0), x, z)


def pridged(x, z, seed, fx, fz):
    """Ridged noise in 0..1 (sharp creases, as craft.ridged), periodic."""
    return max(0.0, 1.0 - abs(pfbm(x, z, seed, 3, fx, fz))) ** 3


def fitted(rng, total, lo, hi):
    """Random lengths in [lo, hi] rescaled to add up to `total` exactly (so strata and joints repeat)."""
    out, acc = [], 0.0
    while acc < total:
        t = rng.uniform(lo, hi)
        out.append(t)
        acc += t
    k = total / acc
    return [t * k for t in out]


# Rock -----------------------------------------------------------------------------------------------

def rock_model(m, seed=1):
    """The craft ledge (craft.ledge), made periodic: a walk top ending in a crisp, chipped lip over a face of
    stacked strata, each band jutting out or sitting back with a sharp ledge and split into blocks by
    joints, with ridged fracture creases and grit. Everything repeats every P across and (on the face) down."""
    rng = random.Random(seed + 40)
    bites = [(rng.uniform(0, P), rng.uniform(0.25, 0.6), rng.uniform(0.1, 0.3)) for _ in range(3)]
    bands, z = [], 0.0
    for t in fitted(random.Random(seed + 41), P, 0.22, 0.75):
        r2 = random.Random(int(z * 1000) + seed)
        bands.append((z, z - t, r2.uniform(-0.2, 0.1), r2.uniform(0.0, 0.12)))
        z -= t
    blocks = []
    for k in range(len(bands)):
        segs, x = [], 0.0
        r3 = random.Random(seed + 50 + k)
        for w in fitted(r3, P, 0.8, 2.6):
            segs.append((x, x + w, r3.uniform(-0.07, 0.07), r3.uniform(-0.05, 0.05)))
            x += w
        blocks.append(segs)

    def bite(x):
        jag = 0.55 + 0.45 * abs(pfbm(x, 0.0, seed + 9, 3, 2.6, 1.0))
        total = 0.0
        for c, w, d in bites:
            dx = abs((x - c + P / 2) % P - P / 2)  # wrapped distance
            total += d * math.exp(-(dx / w) ** 2)
        return jag * total

    back = TOP_BACK_U / stage.U_PER_M / math.tan(math.radians(TILT))  # depth (m) that shows as TOP_BACK_U
    front = LIP_U / stage.U_PER_M / math.tan(math.radians(TILT))
    profile = [(back + 0.4 - k * 0.05, 0.0) for k in range(int((back + 0.4 + front) / 0.05) + 1)]
    lip = profile[-1][0]
    profile += [(lip - 0.06, -0.03)]
    profile += [(lip - 0.08 - 0.002 * k, -0.06 - 0.05 * k) for k in range(int((-FACE_TOP + 1.2 * P + 0.8) / 0.05))]

    def displace(x, y, z, j):
        if z >= -0.001:  # the walk top: faint relief, crumbling toward the lip and the bites
            edge = max(0.0, (lip + 0.55 - y) / 0.55)
            relief = 0.012 * pfbm(x, y, seed, 3, 0.7, 0.7) - 0.012 * pridged(x, y, seed + 7, 3.0, 3.0)
            crumble = edge * (0.1 * pridged(x, y, seed + 5, 2.2, 1.0) + 0.8 * bite(x) * edge)
            return Vector((0, 0, relief - crumble - 0.004 * pfbm(x, y, seed + 8, 2, 25.0, 25.0)))
        zz = -((-z) % P)
        for k, (zt, zb, jut, lean) in enumerate(bands):
            if zb <= zz <= zt + 1e-6:
                break
        f = (zt - zz) / max(1e-6, zt - zb)
        xm = x % P
        seg = next((s_ for s_ in blocks[k] if s_[0] <= xm < s_[1]), blocks[k][-1])
        u = (xm - seg[0]) / max(1e-6, seg[1] - seg[0])
        y_off = jut + lean * f + seg[2] + seg[3] * u
        y_off -= 0.07 * pridged(x, z, seed + 3, 1.1, 1.6)
        y_off += 0.05 * pfbm(x, z, seed + 1, 3, 0.25, 0.3)
        y_off += 0.008 * pfbm(x, z, seed + 6, 2, 20.0, 20.0)
        out = Vector((0, -y_off, 0.0))
        if z > -0.8:  # the bites: the lip recedes and drops where a chunk broke away
            k2 = bite(x) * (1.0 + z / 0.8)
            out += Vector((0, 0.9 * k2, -0.3 * k2))
        return out

    nx = int(1.3 * P / 0.025)
    obj = S.sweep('rock_wall', profile, -0.15 * P, 1.15 * P, nx, m['rock'], 'rock', displace, None, smooth=False)
    attr = obj.data.attributes.new('fracture', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', [0.0] * len(obj.data.vertices))
    return obj


def wrap_x(img, period, seam):
    """`img` covers [-seam, period + seam) px: returns `period` columns that tile (the left seam fades in
    from the copy one period on, which is the same geometry)."""
    out = img[:, seam:seam + period].copy()
    t = ((np.arange(seam, dtype=np.float32) + 0.5) / seam)[None, :, None]
    out[:, :seam] = img[:, seam + period:2 * seam + period] * (1 - t) + img[:, seam:2 * seam] * t
    return out


def wrap_y(img, period, seam):
    return np.transpose(wrap_x(np.transpose(img, (1, 0, 2)), period, seam), (1, 0, 2))


def cold(img):
    """The craft frame's play plane: cold stone under the warm star, then its thin haze."""
    img[..., :3] *= np.array(CP.COLD, np.float32)
    haze, amount, _ = CP.DEPTH['play']
    return K.fog(img, haze, amount)


def bake_rock(m, tmp, out):
    rock_model(m)
    span = (TILE_PX + 2 * SEAM) / PX_PER_M
    res = (TILE_PX + 2 * SEAM, TILE_PX + 2 * SEAM)
    cos_t = math.cos(math.radians(TILT))
    # The same 10-degree camera as the play plane, so ledge tops catch the light as in the craft frame (a
    # periodic face stays periodic: a step of P down moves exactly TILE_PX rows on screen).
    face_cam = stage.ortho_camera('face_cam', (P / 2, 0.0, FACE_TOP - P / 2), span * cos_t, res, TILT)
    face = K.load(stage.render_layer('rock', face_cam, os.path.join(tmp, 'rock_face.png')))
    face = cold(wrap_y(wrap_x(face, TILE_PX, SEAM), TILE_PX, SEAM))
    # The walk top: the tilted camera, framed so the feet line sits STRIP_ABOVE_U from the top.
    rows = int(round((STRIP_ABOVE_U + STRIP_BELOW_U) * stage.SPRITE_DENSITY))
    top_h = rows + 2 * SEAM
    top_cam = stage.ortho_camera('top_cam', (P / 2, 0.0, 0.0), top_h / PX_PER_M * cos_t,
                                 (TILE_PX + 2 * SEAM, top_h), TILT)
    raw = K.load(stage.render_layer('rock', top_cam, os.path.join(tmp, 'rock_top.png')))
    _, fy = stage.to_px(top_cam, (P / 2, 0.0, 0.0))
    y0 = int(round(fy - STRIP_ABOVE_U * stage.SPRITE_DENSITY))
    top = cold(wrap_x(raw[y0:y0 + rows], TILE_PX, SEAM))
    # The underside of an overhang: the face, darker, with a ragged hanging edge (periodic noise).
    under_h = 64
    under = face[:under_h].copy()
    xs = np.arange(TILE_PX, dtype=np.float32) / TILE_PX * math.tau
    rng = np.random.default_rng(12)
    edge = np.zeros(TILE_PX, np.float32)
    for k in (2, 3, 5, 7, 11, 13):
        edge += np.sin(xs * k + rng.uniform(0, math.tau)) / k
    edge = 30 + 14 * edge / np.abs(edge).max()
    ys = np.arange(under_h, dtype=np.float32)[:, None]
    alpha = np.clip(edge[None, :] - ys + 1.0, 0.0, 1.0)
    under *= alpha[..., None]
    under[..., :3] *= (0.75 - 0.35 * ys / under_h)[..., None]
    # Side faces (spec 9.3 extrusion): the face, darker toward the back.
    side = face[:, :64].copy()
    side[..., :3] *= np.linspace(0.62, 0.38, 64, dtype=np.float32)[None, :, None]
    files = {}
    for key, img in (('terrain_front', face), ('terrain_top', top), ('terrain_under', under), ('terrain_side', side)):
        files[key] = save_webp(img, os.path.join(out, f'{key}.webp'), lossless=key != 'terrain_front')
    return files


# Background -----------------------------------------------------------------------------------------

def sky_air(H, W):
    """The sky colour behind each row (aerial perspective target), with no star: the layers scroll."""
    sky = CP.heartstar(LOOK, H, W)
    rows = sky[..., :3].mean(axis=1, keepdims=True)
    return np.repeat(rows, W, axis=1)


def bake_background(m, tmp, out, keep):
    kepler.scenery(m)
    # Art Bible v2 (Step 4d): grounded sets, never floating islands in the sky (the craft frame's floaters go).
    for o in [o for o in bpy.data.objects if o.name.startswith(('mid_float', 'far_float'))]:
        bpy.data.objects.remove(o, do_unlink=True)
    craft.split_scenery()
    view_h = stage.VIEW_H_U / stage.U_PER_M
    fov = math.degrees(2 * math.atan(view_h / 2 / ST.BG_DIST))
    files = {}
    for name in BG_LAYERS + ('wreck',):
        sc = 0.5 if name in BG_HALF else 1.0
        H = int(stage.FRAME_H * sc)
        period = int(stage.FRAME_W * BG_WIDE * sc)
        seam = int(240 * sc)
        W = period + 2 * seam
        cam = stage.perspective_camera(f'bg_{name}', (0, -ST.BG_DIST, ST.CAM_Z), fov, (W, H), tilt_deg=2.0)
        layer = K.load(stage.render_layer(name, cam, os.path.join(tmp, f'bg_{name}.png')))
        if keep:
            shutil.copy(os.path.join(tmp, f'bg_{name}.png'), keep)
        haze, amount, _ = CP.DEPTH[name]
        gf = ST.ground_fog(H, W, TOKENS['groundFog']['top'], TOKENS['groundFog']['strength'])
        fog = np.clip(amount + (1 - amount) * gf * 0.6, 0, 1)
        mix = 0.6 if name == 'horizon' else 0.3  # as CP.background: the horizon dissolves into the haze band
        K.fog(layer, sky_air(H, W) * mix + K.hexrgb(haze) * (1 - mix), fog)
        if name == 'wreck':
            img = crop_alpha(layer[:, seam:seam + period], pad=8)
        else:
            img = wrap_x(layer, period, seam)
            rows = np.nonzero(img[..., 3].max(axis=1) > 0.004)[0]
            img = img[max(0, int(rows[0]) - 4):] if len(rows) else img  # bottom-anchored: drop empty sky rows
        key = f'bg_kepler_{name}'
        if img.shape[1] > 2048:  # textures stay <= 2048 px a side: wide layers ship as two halves
            half = img.shape[1] // 2
            files[key + '_0'] = save_webp(img[:, :half], os.path.join(out, f'{key}_0.webp'))
            files[key + '_1'] = save_webp(img[:, half:], os.path.join(out, f'{key}_1.webp'))
        else:
            files[key] = save_webp(img, os.path.join(out, f'{key}.webp'))
        if name == 'wreck':
            # Where the wreck sits on screen when the camera is centred (the engine places it from this).
            ys, xs = np.nonzero(layer[..., 3] > 0.004)
            files[key]['anchor'] = {'x': float(xs.min() - seam - period / 2) / sc,
                                    'bottom': float(ys.max()) / sc}
    return files


def crop_alpha(img, pad=0):
    ys, xs = np.nonzero(img[..., 3] > 0.004)
    y0, y1 = max(0, ys.min() - pad), min(img.shape[0], ys.max() + pad + 1)
    x0, x1 = max(0, xs.min() - pad), min(img.shape[1], xs.max() + pad + 1)
    return img[y0:y1, x0:x1]


# Crystals and the front layer -----------------------------------------------------------------------

def bake_crystals(m, tmp, out):
    cw, ch = CRYSTAL_CELL
    cam = ST.sprite_cam('crystal_cam', (0, 0, ch / 2 / PX_PER_M - 0.06), (cw, ch), stage.SPRITE_DENSITY)
    bodies, glows = [], []
    for i, (count, h, r, spread, lean) in enumerate(CRYSTALS):
        for o in list(bpy.data.objects):
            if o.name.startswith('dec_cr'):
                bpy.data.objects.remove(o, do_unlink=True)
        obj = S.crystal_cluster(f'dec_cr{i}', random.Random(70 + i), (0, 0, 0), count, h, r, spread, lean,
                                m['crystal'], 'crystals', tip=0.24)
        passes = []
        for level in (0.0, 1.0):
            obj['glow'] = level
            path = stage.render_layer('crystals', cam, os.path.join(tmp, f'cr{i}_{level:.0f}.png'), 'rig_world')
            passes.append(K.load(path))
        body, full = passes
        glow = np.clip(full[..., :3] - body[..., :3], 0.0, None)
        bodies.append(body)
        glows.append(np.concatenate([glow, np.ones_like(glow[..., :1])], axis=-1))
    sheet = np.concatenate(bodies, axis=1)
    glow = np.concatenate(glows, axis=1)
    glow[..., 3] = 1.0  # additive: black adds nothing
    return {'dec_crystal': save_webp(sheet, os.path.join(out, 'dec_crystal.webp'), lossless=True),
            'dec_crystal_glow': save_webp(glow, os.path.join(out, 'dec_crystal_glow.webp'), lossless=True)}


def bake_front(m, tmp, out):
    rng = random.Random(41)
    cells = []
    size_m = FRONT_CELL / stage.U_PER_M
    cam = stage.ortho_camera('front_cam', (0, 0, size_m / 2 - 0.1), size_m * math.cos(math.radians(TILT)),
                             (FRONT_CELL, FRONT_CELL), TILT)
    shapes = (('rock', (2.6, 1.0, 3.2), 5), ('rock', (3.4, 1.0, 2.2), 4), ('rock', (1.9, 0.9, 3.8), 5),
              ('crystal', 7.0, 0))
    for i, (kind, size, cuts) in enumerate(shapes):
        for o in list(bpy.data.objects):
            if o.name.startswith('fg_'):
                bpy.data.objects.remove(o, do_unlink=True)
        if kind == 'rock':
            w, d, h = size
            craft.crag(f'fg_rock{i}', rng, (0, 0, h * 0.5 - 0.3), (w, d, h * 0.62), m['rock_plain'], 'fg', cuts=cuts,
                       seed=130.0 + i)
        else:
            S.crystal_cluster(f'fg_cr{i}', rng, (0, 0, -0.2), 4, size, 0.09 * size, 0.5, 0.3, m['crystal_dark'],
                              'fg', tip=0.18)
        img = K.load(stage.render_layer('fg', cam, os.path.join(tmp, f'fg{i}.png')))
        haze, amount, _ = CP.DEPTH['front']
        K.fog(img, haze, amount)
        # The sheet is a power of two, so WebGL may wrap it: keep the last rows empty, or the filter would
        # pull the opaque base into the top edge as a thin dark line.
        img[-2:] = 0.0
        cells.append(img)
    sheet = np.concatenate(cells, axis=1)
    return {'fg_kepler': save_webp(sheet, os.path.join(out, 'fg_kepler.webp'))}


# Files ----------------------------------------------------------------------------------------------

def save_webp(img, path, lossless=False):
    """Saves a premultiplied float image as straight-alpha WebP; returns its manifest file record."""
    a = np.clip(img[..., 3:4], 0.0, 1.0)
    rgb = np.where(a > 1e-4, img[..., :3] / np.maximum(a, 1e-4), 0.0)
    data = (np.clip(np.concatenate([rgb, a], axis=-1), 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)
    im = Image.fromarray(data, 'RGBA')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if lossless:
        im.save(path, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    else:
        im.save(path, 'WEBP', quality=90, alpha_quality=95, method=6, exact=True)
    with open(path, 'rb') as f:
        digest = hashlib.sha256(f.read()).hexdigest()
    return {'path': 'global/' + os.path.basename(path), 'sha256': digest, 'width': im.width, 'height': im.height}


def bake(out_dir, tmp_dir, quick=False, only=None, keep=None):
    """Bakes the parts into `out_dir`; returns {key: file record}."""
    samples = 12 if quick else 48
    files = {}
    for part, fn in (('rock', bake_rock), ('background', None), ('crystals', bake_crystals), ('front', bake_front)):
        if only and part not in only:
            continue
        stage.new_scene(LOOK, samples)
        m = craft.materials(LOOK)
        if part == 'rock':  # Art Bible v2 (Step 4d): wet seeps beside dry rock (no puddles: the tile repeats), grime
            from studio import mats
            m['rock'] = mats.rock_fractured('rock_fractured_v2', *craft.ROCK, lichen='#16262A', wet=0.5, grime=0.7,
                                            puddles=False)
        if part == 'background':
            files.update(bake_background(m, tmp_dir, out_dir, keep))
        else:
            files.update(fn(m, tmp_dir, out_dir))
    return files


def main(argv):
    quick = '--quick' in argv
    only = argv[argv.index('--only') + 1].split(',') if '--only' in argv else None
    keep = argv[argv.index('--keep') + 1] if '--keep' in argv else None
    if keep:
        os.makedirs(keep, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        files = bake(OUT, tmp, quick, only, keep)
    if keep:
        with open(os.path.join(keep, 'kepler_b.json'), 'w') as f:
            json.dump({k: v for k, v in sorted(files.items())}, f, indent=2)
            f.write('\n')
    print(json.dumps({k: [v['width'], v['height'], v.get('anchor')] for k, v in files.items()}))


if __name__ == '__main__':
    main(sys.argv[1:])
