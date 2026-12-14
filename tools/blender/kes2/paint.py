"""Kes v2's textures, composed from the bakes (docs/RENDER_3D_PLAN.md §4; Art Bible §10b).

One material, one 1024 px set: an albedo per colourway (sRGB), the tangent-space normal map, and an ORM map
(glTF's packing: R occlusion, G roughness, B metal). Each texel knows its part (the owner map), its body region
(the m1 mask bake: top, trousers, skin), its details (m2: knee patch, wear, hair tone), its occlusion and its
position on the game mesh. From those, in numpy:

- the colourway's cloth, the shared skin, hair, boots and gear colours;
- cloth that varies a little (3D noise: dye, pilling), lighter where it rubs (elbows, seat) and on fold crests,
  darker in fold valleys, muddy toward the boots; boots muddy at the welt, scuffed at the toe;
- skin warmer in its shadows (under the jaw, at the collar), the scalp dark well under the hair;
- steel and gear with bright worn edges and dark grime in their cuts;
- occlusion in its own channel, and lightly in the albedo (contact shadows read on a phone).

All arrays here are rows bottom-up, like Blender's images; `save` flips them for the files.
"""

import os

import numpy as np

from . import config as C

AO_IN_ALBEDO = 0.32  # how much of the occlusion the albedo keeps (the ORM map carries all of it)
FACE_AO = 0.06  # on his head and neck


# -- colour --------------------------------------------------------------------------------------------------------

def to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(np.asarray(c, dtype=np.float64), 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hex_lin(h):
    h = h.lstrip('#')
    return to_linear(np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]))


def _mix(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(t) else t
    return a + (b - a) * t


def _luma(c):
    return c @ np.array([0.2126, 0.7152, 0.0722])


def _desat(c, t):
    return _mix(c, _luma(c)[..., None] * np.ones(3), t)


def smoothstep(e0, e1, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


# -- noise ---------------------------------------------------------------------------------------------------------

def _hash(ix, iy, iz, seed):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
    h = (h ^ (h >> 13)) * 1274126177
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF).astype(np.float64) / float(0xFFFFFF) * 2.0 - 1.0


def noise3(p, freq, seed):
    """Smooth value noise in -1..1 at points p (N, 3) metres, `freq` cells per metre."""
    q = p * freq + 1000.0
    i = np.floor(q).astype(np.int64)
    f = q - i
    u = f * f * (3.0 - 2.0 * f)
    out = 0.0
    for dx in (0, 1):
        wx = u[:, 0] if dx else 1.0 - u[:, 0]
        for dy in (0, 1):
            wy = u[:, 1] if dy else 1.0 - u[:, 1]
            for dz in (0, 1):
                wz = u[:, 2] if dz else 1.0 - u[:, 2]
                out = out + wx * wy * wz * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(p, freq, octaves, seed, gain=0.5):
    total, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        total = total + amp * noise3(p, freq * (2.0 ** o), seed + 17 * o)
        norm += amp
        amp *= gain
    return total / norm


# -- maps from the bakes -------------------------------------------------------------------------------------------

def grow(a, valid, steps):
    """Spreads values of `a` (H, W, C) from valid texels into the rest, `steps` texels deep."""
    a = a.copy()
    valid = valid.copy()
    for _ in range(steps):
        if valid.all():
            break
        acc = np.zeros_like(a)
        cnt = np.zeros(valid.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src = np.roll(np.roll(valid, dy, axis=0), dx, axis=1)
            acc += np.roll(np.roll(a, dy, axis=0), dx, axis=1) * src[..., None]
            cnt += src
        new = (~valid) & (cnt > 0)
        a[new] = acc[new] / cnt[new][:, None]
        valid = valid | new
    return a


def unpack_normal(n):
    v = n[..., :3] * 2.0 - 1.0
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)


def curvature(normal, owner):
    """Convexity per texel from the normal map (+ crests, - valleys), about -1..1, zero across island edges."""
    v = unpack_normal(normal)
    nx, ny = v[..., 0], v[..., 1]
    same_x = (np.roll(owner, -1, axis=1) == owner) & (np.roll(owner, 1, axis=1) == owner)
    same_y = (np.roll(owner, -1, axis=0) == owner) & (np.roll(owner, 1, axis=0) == owner)
    dx = (np.roll(nx, -1, axis=1) - np.roll(nx, 1, axis=1)) * 0.5 * same_x
    dy = (np.roll(ny, -1, axis=0) - np.roll(ny, 1, axis=0)) * 0.5 * same_y
    c = dx + dy
    c = (c + np.roll(c, 1, 0) + np.roll(c, -1, 0) + np.roll(c, 1, 1) + np.roll(c, -1, 1)) / 5.0
    return np.clip(c * 9.0, -1.0, 1.0)


def hairline(kes, pos):
    """Height of each position above the hairline in its direction from the head (metres; >0 under hair)."""
    rel = pos - kes.hair.O
    return pos[:, 2] - kes.hair.hairline_z(np.arctan2(rel[:, 0], -rel[:, 1]))


# -- the composer --------------------------------------------------------------------------------------------------

class Texel:
    """The bakes flattened to the texels any part owns."""

    def __init__(self, bakes, owner, parts):
        self.shape = owner.shape
        self.owner = owner
        self.idx = np.nonzero(owner.ravel() >= 0)[0]
        flat = lambda a: a.reshape(-1, a.shape[-1])[self.idx]  # noqa: E731
        self.m1 = flat(bakes['m1'])[:, :3]
        self.m2 = flat(bakes['m2'])[:, :3]
        self.ao = np.clip(flat(bakes['ao'])[:, 0], 0.0, 1.0)
        self.pos = flat(bakes['position'])[:, :3].astype(np.float64)
        self.part = owner.ravel()[self.idx]
        regions = np.array([p.region for p in parts])
        names = np.array([p.name for p in parts])
        self.region = regions[self.part]
        self.name = names[self.part]
        self.curv = curvature(bakes['normal'], owner).ravel()[self.idx]

    def where(self, *regions):
        return np.isin(self.region, regions)

    def image(self, values, fill):
        out = np.empty((self.shape[0] * self.shape[1],) + values.shape[1:])
        out[...] = fill
        out[self.idx] = values
        return out.reshape(self.shape + values.shape[1:])


def compose(t, kes, colourway):
    """Albedo (linear RGB), roughness and metal per texel of `t` for one colourway."""
    cw = C.COLOURWAYS[colourway]
    S = {k: hex_lin(v) for k, v in C.SHARED.items()}
    top, trousers, patch = hex_lin(cw['top']), hex_lin(cw['trousers']), hex_lin(cw['patch'])
    n = len(t.idx)
    pos = t.pos
    albedo = np.zeros((n, 3))
    rough = np.zeros(n)
    metal = np.zeros(n)

    dye = fbm(pos, 7.0, 3, 1)  # broad dye and fading
    pill = fbm(pos, 160.0, 2, 2)  # fine pilling and grain
    grit = fbm(pos, 60.0, 3, 3)  # breakup for dirt
    curv = t.curv

    # body: top, trousers, skin from the region masks; the knee patches; the scalp
    body = t.where('body')
    w = t.m1[body]
    w_sum = w.sum(axis=1, keepdims=True)
    w = np.where(w_sum > 0.05, w / np.maximum(w_sum, 1e-6), np.array([0.0, 0.0, 1.0]))
    knee = np.clip(t.m2[body, 0], 0.0, 1.0)
    wear = np.clip(t.m2[body, 1], 0.0, 1.0)
    legs = _mix(trousers, patch, knee)
    cloth = w[:, :1] * top + w[:, 1:2] * legs
    cloth_w = w[:, 0] + w[:, 1]
    p = pos[body]
    z = p[:, 2]
    cloth = cloth * (1.0 + 0.05 * dye[body] + 0.025 * pill[body])[:, None]
    cloth = _mix(cloth, _desat(cloth * 1.16, 0.3), 0.85 * wear)
    cloth = cloth * (1.0 + 0.10 * np.clip(curv[body], 0, 1) - 0.16 * np.clip(-curv[body], 0, 1))[:, None]
    mud = (smoothstep(0.40, 0.11, z) * (0.30 + 0.25 * grit[body]) +
           knee * (0.12 + 0.10 * grit[body])) * w[:, 1]
    cloth = _mix(cloth, S['mud'] * (1.0 + 0.2 * grit[body])[:, None], np.clip(mud, 0.0, 0.6))
    dust = knee * smoothstep(-0.1, 0.6, grit[body]) * 0.18
    cloth = _mix(cloth, _desat(cloth * 1.35, 0.5), dust)

    skin = S['skin'] * (1.0 + 0.03 * dye[body])[:, None]
    under = hairline(kes, p)
    # the scalp: dark only well under the hair (the locks' tips leave the forehead and temples skin)
    scalp = smoothstep(0.003, 0.009, under + 0.0015 * pill[body]) * (z > kes.k.J['neck'][2])
    skin = _mix(skin, S['hair'] * 2.2, scalp)
    albedo[body] = cloth + w[:, 2:3] * skin
    rough[body] = (cloth_w * (C.ROUGH['top'] * w[:, 0] + (C.ROUGH['trousers'] * (1 - knee) + C.ROUGH['patch'] * knee)
                              * w[:, 1]) / np.maximum(cloth_w, 1e-6) - 0.08 * wear + 0.04 * mud
                   + w[:, 2] * (C.ROUGH['skin'] + 0.12 * scalp))
    rough[body] += 0.03 * pill[body]

    # knit bands of the top: a shade deeper than the cloth, with the same dye
    bands = t.where('cuff', 'collar', 'hem')
    b = top * 0.86 * (1.0 + 0.05 * dye[bands] + 0.03 * pill[bands])[:, None]
    b = b * (1.0 + 0.12 * np.clip(curv[bands], 0, 1) - 0.14 * np.clip(-curv[bands], 0, 1))[:, None]
    albedo[bands] = b
    rough[bands] = C.ROUGH['top'] + 0.04

    # the trousers' turn-ups (the trousers' colour, a little dusty) and the socks (black knit)
    tu = t.where('turnup')
    tc = trousers * (1.0 + 0.05 * dye[tu] + 0.03 * pill[tu])[:, None]
    tc = tc * (1.0 + 0.12 * np.clip(curv[tu], 0, 1) - 0.14 * np.clip(-curv[tu], 0, 1))[:, None]
    albedo[tu] = _mix(tc, _desat(tc * 1.4, 0.5), 0.12 * smoothstep(-0.2, 0.6, grit[tu]))
    rough[tu] = C.ROUGH['trousers']
    sk = t.where('sock')
    albedo[sk] = S['sock'] * (1.0 + 0.06 * pill[sk] + 0.04 * dye[sk])[:, None]
    rough[sk] = C.ROUGH['sock']

    # shoes and soles: small black shoes, a little dusty at the welt, scuffed toes
    boot = t.where('boot')
    bz = pos[boot, 2]
    bc = S['boot'] * (1.0 + 0.06 * dye[boot] + 0.04 * pill[boot])[:, None]
    bc = bc * (1.0 + 0.30 * np.clip(curv[boot], 0, 1) - 0.18 * np.clip(-curv[boot], 0, 1))[:, None]
    bmud = smoothstep(0.03, 0.008, bz) * (0.25 + 0.25 * grit[boot])
    bc = _mix(bc, S['mud'], np.clip(bmud, 0.0, 0.4))
    albedo[boot] = bc
    rough[boot] = C.ROUGH['boot'] + 0.12 * bmud - 0.05 * np.clip(curv[boot], 0, 1)
    sole = t.where('sole')
    albedo[sole] = _mix(S['sole'], S['mud'], np.clip(0.35 + 0.3 * grit[sole], 0, 1))
    rough[sole] = C.ROUGH['sole']

    # steel (neck ring, receiver clip): bright on worn edges, grime in the cuts, fine scratches
    steel = t.where('metal')
    scratch = fbm(pos[steel] * np.array([1.0, 1.0, 6.0]), 220.0, 2, 4)
    sc = S['metal'] * (1.0 + 0.06 * dye[steel] + 0.05 * scratch)[:, None]
    sc = sc * (1.0 + 0.30 * np.clip(curv[steel], 0, 1) - 0.45 * np.clip(-curv[steel], 0, 1))[:, None]
    albedo[steel] = sc
    rough[steel] = C.ROUGH['metal'] + 0.08 * scratch - 0.12 * np.clip(curv[steel], 0, 1)
    metal[steel] = 1.0

    # the receiver: dark grey plastic, lighter where its paint is worn; the antenna black rubber
    rec = t.where('receiver')
    rc = S['receiver'] * (1.0 + 0.04 * dye[rec] + 0.03 * pill[rec])[:, None]
    rc = _mix(rc, rc * 2.1, 0.55 * np.clip(curv[rec], 0, 1) * smoothstep(-0.2, 0.5, grit[rec]))
    rc = rc * (1.0 - 0.35 * np.clip(-curv[rec], 0, 1))[:, None]
    albedo[rec] = rc
    rough[rec] = C.ROUGH['receiver'] - 0.1 * np.clip(curv[rec], 0, 1)
    ant = t.where('antenna')
    albedo[ant] = S['antenna'] * (1.0 + 0.05 * pill[ant])[:, None]
    rough[ant] = C.ROUGH['antenna']

    # hair: black with soft brown lights on the locks
    hr = t.where('hair')
    tone = np.clip(t.m2[hr, 2], 0.0, 1.0)
    lights = smoothstep(0.35, 1.0, tone) * (0.75 + 0.25 * dye[hr])
    albedo[hr] = S['hair'] * (0.7 + 1.5 * lights)[:, None] * np.array([1.0, 0.97, 0.93])
    rough[hr] = C.ROUGH['hair'] - 0.12 * lights + 0.04 * pill[hr]
    orrin = t.where('orrin')
    albedo[orrin] = S['orrin']
    rough[orrin] = 0.4

    # occlusion, lightly, in the albedo: warm (red-shifted) on skin, neutral elsewhere. The face keeps almost none:
    # the fringe's occlusion would read as stains, and the game's own light shades it live.
    ao = t.ao
    face = t.name == 'head'
    k_ao = 1.0 - np.where(face, FACE_AO, AO_IN_ALBEDO) * (1.0 - ao)
    warm = S['skin_shadow'] / S['skin']
    skin_w = np.zeros(n)
    skin_w[body] = w[:, 2] * (1.0 - scalp)
    tint = _mix(np.ones(3), warm, (skin_w * (1.0 - ao) * np.where(face, 0.35, 1.6)).clip(0, 1))
    albedo = albedo * k_ao[:, None] * tint
    return np.clip(albedo, 0.0, 1.0), np.clip(rough, 0.05, 1.0), metal


def textures(bakes, owner, kes):
    """Every output image as float arrays (rows bottom-up): albedo per colourway (sRGB), normal, ORM."""
    t = Texel(bakes, owner, kes.parts)
    valid = owner >= 0
    out = {}
    for cw in C.COLOURWAYS:
        albedo, rough, metal = compose(t, kes, cw)
        img = t.image(to_srgb(albedo), 0.0)
        out[f'albedo_{cw}'] = grow(img, valid, 24)
        if cw == next(iter(C.COLOURWAYS)):
            orm = np.stack([t.ao, rough, metal], axis=1)
            out['orm'] = grow(t.image(orm, 0.0), valid, 24)
    v = unpack_normal(bakes['normal'])
    nimg = v * 0.5 + 0.5
    out['normal'] = grow(np.where(valid[..., None], nimg, 0.0), valid, 24)
    out['normal'][~valid & (out['normal'].sum(axis=-1) == 0)] = (0.5, 0.5, 1.0)
    return out


def save(images, out_dir, prefix='kes2'):
    """PNG files (8-bit, rows top-down); returns {key: path}."""
    from PIL import Image
    os.makedirs(out_dir, exist_ok=True)
    paths = {}
    for key, arr in images.items():
        a = np.clip(np.flipud(arr[..., :3]) * 255.0 + 0.5, 0, 255).astype(np.uint8)
        path = os.path.join(out_dir, f'{prefix}_{key}.png')
        Image.fromarray(a, 'RGB').save(path, optimize=True)
        paths[key] = path
    return paths


__all__ = ['textures', 'save', 'compose', 'Texel', 'hex_lin', 'to_srgb', 'to_linear']
