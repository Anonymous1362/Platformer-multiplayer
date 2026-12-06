"""Step 3 (B1b) engine proof, after the owner's direction of 2026-12-04 (spec §0.9): a short Kepler slice built
as a real 2.5D set, in the spirit of Inside and Limbo, instead of the tile test map.

    python3 -I tools/blender/kepler_slice.py            # full quality (about 20 min on 4 cores)
    python3 -I tools/blender/kepler_slice.py --quick    # 1x, few samples (iteration)
    python3 -I tools/blender/kepler_slice.py --layout   # only rewrite the level and dressing files

One layout drives everything, so art and collision cannot drift apart:
- content/levels/kepler/kepler_slice.json: the invisible collision (64 u tiles) and the objects;
- content/dressing/kepler_slice.json: the play-plane art chunks, crystals, foreground occluders, the wreck, and
  where the backdrop sits as framed in the lookdev;
- public/assets/global/play_kepler_slice_<n>.webp: the play plane, rendered in Blender with the gameplay camera
  (orthographic, 10-degree tilt, 1 u = 1 px, supersampled x2) and the craft frame's cold haze.

The first screen is the approved craft scene (tools/blender/lookdev/craft.py play_layer: the broken ledge, the
pylon, the truss catwalk over the chasm, the floating island), its island, catwalk and shard nudged onto the
collision grid. Step 4d (Art Bible v2, the grounded look) changes it: the floating island is a rock spur rising
out of the chasm fog, the catwalk stands on a rusted steel trestle instead of an anti-gravity crystal, the
adult-made things (the pylons, the catwalk's rail) are drawn at a child's scale (1 m = 74 u, so about 1.28x the
v1 size), the rock has wet seeps and puddles beside dry stone and darker grime, the pylons carry rusted amber
beacons (the engine blinks them), and the chunks are baked at the picked camera distance (1.3 px per u), so the
set stays sharp at 1.3x. Then the set goes on: a second long ledge with its own fractures, wreckage driven into the face,
boulders behind, a fallen hull plate and a second pylon, ending at a crumbling cliff over the fog. Its crystals are
drawn by the engine (they flicker and flare), so the baked ones on the walk line are left out.
"""

import json
import math
import os
import random
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, 'lookdev'))

ROOT = os.path.dirname(os.path.dirname(HERE))
LEVEL_PATH = os.path.join(ROOT, 'content', 'levels', 'kepler', 'kepler_slice.json')
DRESSING_PATH = os.path.join(ROOT, 'content', 'dressing', 'kepler_slice.json')
OUT = os.path.join(ROOT, 'public', 'assets', 'global')

U_PER_M = 104 / 1.8  # stage.U_PER_M (kept here so --layout runs without Blender)
TILE_U = 64
TILE_M = TILE_U / U_PER_M
TILT = 10.0
COLS, ROWS = 72, 22
OX = 16        # tile column of Blender x = 0 (the craft frame's centre)
TOP_ROW = 17   # the ledge top, Blender z = 0
ART_TOP_U = 560
CHUNK_U = 1536
CHUNKS = COLS * TILE_U // CHUNK_U
PX_PER_U = 1.3     # the camera's picked distance (Step 4d): baked at the pixels it is shown at
CHUNK_PX = round(CHUNK_U * PX_PER_U)  # 1997 px, within the 2048 px texture limit
CHILD_SCALE = 74 / U_PER_M  # adult-made things at a child's scale (Art Bible v2 §6: 1 m = 74 u)


def mx(col):
    """Tile column -> Blender x (m)."""
    return (col - OX) * TILE_M


def ux(x_m):
    """Blender x (m) -> level x (u)."""
    return OX * TILE_U + x_m * U_PER_M


def uy(z_m, y_m=0.0):
    """Blender (z, depth y) -> level y (u) of where the point shows on screen (the 10-degree camera lifts points
    that stand further back)."""
    return TOP_ROW * TILE_U - (z_m + y_m * math.tan(math.radians(TILT))) * U_PER_M


S2_DX = mx(36) + 17.5     # the second ledge is craft.ledge (local x from -17.5) moved here
S2_END = mx(69) + 0.4     # its crumbling end, over the fog
ISLAND_TOP = -TILE_M      # one row below the ledge
CATWALK = {'x': (mx(19), mx(23)), 'z': 2 * TILE_M}
SHARD_AT = (21, 13)

# Collision (c0, c1, r0, r1), end-exclusive tile ranges.
SOLID = ((0, 1, 0, ROWS), (0, 17, TOP_ROW, ROWS), (26, 35, TOP_ROW + 1, ROWS), (36, 69, TOP_ROW, ROWS))  # the spur
ONE_WAY = ((19, 23, TOP_ROW - 2),)
OBJECTS = [
    {'id': 'spawn', 'type': 'player_spawn', 'x': 12, 'y': TOP_ROW - 1},
    {'id': 'catwalk_shard', 'type': 'shard', 'x': SHARD_AT[0], 'y': SHARD_AT[1]},
    {'id': 'island_crawler', 'type': 'enemy', 'archetype': 'crawler', 'x': 31, 'y': TOP_ROW, 'patrol': [27, 33],
     'facing': -1},
    {'id': 'exit', 'type': 'exit', 'x': 66, 'y': TOP_ROW - 1},
]

# Crystals drawn by the engine: (x m, depth y m, z m, cluster height m, frame, glow). The first four replace the
# craft frame's ledge clusters (left out of the render) at the same places.
CRYSTALS = [(-14.6, 1.15, 0.0, 2.4, 0, 0.8), (-9.2, 1.35, 0.0, 1.4, 1, 0.5), (0.6, 1.3, 0.0, 2.2, 2, 1.15),
            (17.6, 0.9, ISLAND_TOP, 2.0, 0, 0.65), (24.6, 1.2, 0.0, 1.8, 2, 0.9), (30.4, 1.0, 0.0, 1.2, 3, 1.3),
            (39.8, 1.3, 0.0, 2.3, 0, 0.42), (46.6, 1.1, 0.0, 1.4, 1, 1.05), (55.2, 1.2, 0.0, 2.0, 2, 0.72)]
CLUSTER_M = (2.5, 1.5, 1.9, 1.1)  # tools/blender/kepler_b.py CRYSTALS heights per frame
# Foreground occluders (x m, top of the rock on screen in metres above the walk line, frame, scale, flip): the craft
# frame's front layer, then more along the slice.
FRONT = [(-15.9, 0.65, 0, 1.1, False), (-9.0, -3.9, 2, 1.0, False), (-5.0, -4.5, 1, 1.15, True),
         (-1.4, -4.2, 0, 0.9, True), (6.6, -4.4, 1, 1.0, False), (9.8, -1.6, 3, 0.9, False),
         (27.5, -4.0, 2, 1.0, True), (37.0, -1.9, 3, 0.85, True), (44.0, -4.3, 1, 1.1, False),
         (52.5, -3.8, 0, 1.05, False)]
FRONT_TOPS_U = (217, 137, 256, 392)  # content height of each fg_kepler cell above its base (u), from the bake
PYLONS = ((-11.6, 0.95), (44.6, 0.95))  # craft.PYLON for the first screen, then the second ledge's
TRESTLE_TOP = 2 * TILE_M - 0.58          # the catwalk's bottom chord (craft.catwalk: z - 0.58)
# Beacons (x m, depth y m, z m, glow): each pylon's lamp (craft.pylon's py_lamp, scaled to a child's scale about
# the pylon's foot) and one on the trestle's head over the chasm.
BEACONS = [(x + 0.12 * CHILD_SCALE, y - 0.26 * CHILD_SCALE, 2.86 * CHILD_SCALE, g)
           for (x, y), g in zip(PYLONS, (1.0, 0.8))] + [(mx(23) - 0.35, -0.9, TRESTLE_TOP - 0.25, 0.7)]


def level():
    grid = [['.'] * COLS for _ in range(ROWS)]
    for c0, c1, r0, r1 in SOLID:
        for r in range(r0, r1):
            for c in range(c0, c1):
                grid[r][c] = '#'
    for c0, c1, r in ONE_WAY:
        for c in range(c0, c1):
            grid[r][c] = '='
    return {'schemaVersion': 1, 'id': 'kepler_slice', 'planet': 'kepler', 'nameKey': 'level.kepler_slice.name',
            'size': {'w': COLS, 'h': ROWS}, 'musicId': 'mus_kepler_explore', 'rows': [''.join(r) for r in grid],
            'objects': OBJECTS, 'zones': [], 'decor': [], 'triggers': []}


def dressing():
    crystals = []
    for x, y, z, h, kind, glow in CRYSTALS:
        crystals.append({'x': round(ux(x)), 'y': round(uy(z, y)), 'kind': kind,
                         'scale': round(h / CLUSTER_M[kind], 2), 'flip': kind % 2 == 1, 'glow': glow})
    front = []
    mid_y = ROWS * TILE_U - 540  # the camera rests on the level's bottom edge
    for x, top_m, kind, scale, flip in FRONT:
        top = TOP_ROW * TILE_U - top_m * U_PER_M
        content = FRONT_TOPS_U[kind] * scale
        base = (top + content + 0.15 * mid_y) / 1.15  # undo ForegroundView's projection at rest
        front.append({'x': round(ux(x)), 'y': round(base), 'kind': kind, 'scale': scale, 'flip': flip})
    play = [{'key': f'play_kepler_slice_{i}', 'x': i * CHUNK_U, 'y': ART_TOP_U, 'pxPerU': PX_PER_U}
            for i in range(CHUNKS)]
    beacons = [{'x': round(ux(x)), 'y': round(uy(z, y)), 'glow': g} for x, y, z, g in BEACONS]
    return {'schemaVersion': 1, 'level': 'kepler_slice', 'terrain': 'art', 'play': play,
            'backdropAt': OX * TILE_U, 'crystals': crystals, 'front': front, 'beacons': beacons,
            'wreck': {'x': OX * TILE_U}}


def write_layout():
    os.makedirs(os.path.dirname(LEVEL_PATH), exist_ok=True)
    for path, data in ((LEVEL_PATH, level()), (DRESSING_PATH, dressing())):
        with open(path, 'w') as f:
            json.dump(data, f, indent=2)
            f.write('\n')


# The set ------------------------------------------------------------------------------------------------------

def spur(m, layer, rng):
    """Art Bible v2 §6 (grounded sets): the craft frame's floating island, rebuilt as a rock spur rising out of
    the chasm fog. The same walkable top (craft.island's cap), then broader broken masses below it, down past
    the bottom of the frame; its face carries a few dim crystals instead of the island's hanging roots."""
    import craft
    from studio import shapes as S
    top = craft.ISLAND_TOP
    craft.crag('spur_cap', rng, (15.6, 0.0, top - 1.15), (6.4, 1.9, 1.45), m['rock'], layer, cuts=5, subdiv=6,
               seed=5.0, top=0.79)
    for k, (x, y, dz, sx, sy, sz) in enumerate(((15.3, 0.35, 3.0, 6.9, 2.2, 2.2), (16.0, 0.7, 5.6, 7.8, 2.6, 2.4),
                                                (15.2, 1.0, 8.4, 8.8, 3.0, 2.6))):
        craft.crag(f'spur_mass{k}', rng, (x, y, top - dz), (sx, sy, sz), m['rock'], layer, cuts=6, subdiv=6,
                   seed=170.0 + k)
    for k, (x, dz, h) in enumerate(((12.6, 2.1, 0.8), (17.9, 3.4, 1.0), (14.4, 4.8, 0.7))):
        S.crystal_cluster(f'spur_cr{k}', rng, (x, -1.6, top - dz), 3, h, 0.2 * h, 0.2, 0.3, m['crystal'], layer,
                          outward=1.0)


def ground_catwalk(m, layer):
    """The catwalk stands on a rusted steel trestle out of the chasm fog (no anti-gravity crystal: nothing
    floats, Art Bible v2 §6), and its back rail is at a child's scale: an adult's waist-high rail."""
    import bpy
    import craft
    from studio import shapes as S
    for o in list(bpy.data.objects):
        if o.name.startswith(('cw_crystal', 'cw_clamp', 'cw_strut', 'cw_glow', 'cw_post', 'cw_toprail')):
            bpy.data.objects.remove(o, do_unlink=True)
    x0, x1 = CATWALK['x']
    z = CATWALK['z']
    rail = 1.1 * CHILD_SCALE  # an adult's 1.1 m rail
    xc, w, panels = (x0 + x1) / 2, x1 - x0, 6
    for i in range(panels + 1):  # craft.catwalk's posts and top rail, rebuilt at an adult's height
        S.box('cw_post', (0.05, 0.05, rail), (x0 + 0.05 + (w - 0.1) * i / panels, 1.22, z + rail / 2), m['metal'],
              layer)
    S.box('cw_toprail', (w - 0.1, 0.05, 0.05), (xc, 1.22, z + rail), m['metal'], layer)
    craft.beam('cw_midrail', (x0 + 0.05, 1.22, z + rail * 0.5), (x1 - 0.05, 1.22, z + rail * 0.5), 0.04, m['metal'],
               layer)
    bottom = TRESTLE_TOP
    foot = bottom - 14.0
    for x in (x0 + 0.45, x1 - 0.45):
        for y in (-0.95, 0.95):
            craft.beam('tr_leg', (x, y, bottom), (x + (0.5 if x > xc else -0.5), y * 1.3, foot), 0.12, m['rust'],
                       layer)
    zz = bottom
    k = 0
    while zz > foot + 1.0:
        zn = zz - 1.6
        t0, t1 = (bottom - zz) / (bottom - foot), (bottom - zn) / (bottom - foot)
        for y in (-0.95, 0.95):
            xa0, xb0 = x0 + 0.45 - 0.5 * t0, x1 - 0.45 + 0.5 * t0
            xa1, xb1 = x0 + 0.45 - 0.5 * t1, x1 - 0.45 + 0.5 * t1
            yy0, yy1 = y * (1 + 0.3 * t0), y * (1 + 0.3 * t1)
            craft.beam('tr_tie', (xa0, yy0, zz), (xb0, yy0, zz), 0.07, m['metal_dark'], layer)
            if k % 2 == 0:
                craft.beam('tr_brace', (xa0, yy0, zz), (xb1, yy1, zn), 0.06, m['metal_dark'], layer)
            else:
                craft.beam('tr_brace', (xb0, yy0, zz), (xa1, yy1, zn), 0.06, m['metal_dark'], layer)
        zz = zn
        k += 1
    bx, by, bz, _ = BEACONS[-1]
    S.box('tr_beacon_box', (0.22, 0.2, 0.26), (bx, by + 0.12, bz), m['metal_dark'], layer, bevel=0.02, smooth=False)
    S.box('tr_beacon', (0.12, 0.03, 0.1), (bx, by, bz), m['beacon'], layer)


def child_scale_pylons():
    """The pylons are adult-made: scaled to a child's scale about each one's foot (Art Bible v2 §6)."""
    import bpy
    for o in bpy.data.objects:
        if not o.name.startswith('py_'):
            continue
        cx = o.matrix_world.translation.x if o.type != 'MESH' or not o.data.vertices else \
            sum((o.matrix_world @ v.co).x for v in o.data.vertices) / len(o.data.vertices)
        px, py = min(PYLONS, key=lambda p: abs(p[0] - cx))
        pivot = (px, py, 0.0)
        o.location = tuple(pivot[i] + (o.location[i] - pivot[i]) * CHILD_SCALE for i in range(3))
        o.scale = tuple(v * CHILD_SCALE for v in o.scale)


def build(m):
    import bpy
    import craft
    import kepler
    from studio import shapes as S

    craft.ISLAND_TOP = ISLAND_TOP
    craft.CATWALK['x'], craft.CATWALK['z'] = CATWALK['x'], CATWALK['z']
    craft.island = spur  # Art Bible v2: grounded, no floating island
    craft.PYLON = PYLONS[0]
    craft.SHARD = (mx(SHARD_AT[0] + 0.5), 0.0, (TOP_ROW * TILE_U - (SHARD_AT[1] + 0.5) * TILE_U) / U_PER_M)
    craft.play_layer(m, 'play')
    hidden = stage_collection('hidden')
    for o in list(bpy.data.objects):  # the walk-line crystals: the engine draws them (flicker, flares)
        if o.name.startswith('ledge_cr'):
            for c in list(o.users_collection):
                c.objects.unlink(o)
            hidden.objects.link(o)

    before = set(bpy.data.objects.keys())
    kepler.LEDGE_X = (-17.5, S2_END - S2_DX)
    ledge, _ = craft.ledge(m, 'play', seed=5)
    craft.roots(m, 'play', random.Random(31))
    kepler.mites_on(m, 'play', random.Random(32), ledge, craft.MITE_SPOTS)
    craft.embedded(m, 'play', random.Random(33))
    kepler.LEDGE_X = (-17.5, 1.6)
    for o in bpy.data.objects:
        if o.name not in before and o.parent is None:
            o.location.x += S2_DX
    rng = random.Random(51)
    end = S2_END
    # Broken end over the fog, the cut where the second ledge begins, boulders behind, wreckage, a pylon.
    for k, (dx, y, z, r) in enumerate(((-0.35, -1.2, -0.12, 0.4), (-0.1, -0.3, -0.25, 0.32), (0.25, -1.5, -0.6, 0.26),
                                       (0.5, -0.8, -1.4, 0.35), (0.2, -1.6, -2.6, 0.3))):
        craft.crag(f's3_rubble{k}', rng, (end + dx, y, z), (r * 1.3, r, r * 0.8), m['rock_plain'], 'play', subdiv=4,
                   seed=140.0 + k)
    craft.crag('s2_cap', rng, (mx(36) + 0.15, -0.7, -1.7), (0.9, 1.4, 1.6), m['rock'], 'play', cuts=5, seed=150.0)
    for k, (x, y, z, sx, sy, sz) in enumerate(((26.0, 3.0, 0.0, 2.0, 1.4, 2.0), (36.6, 3.3, -0.3, 1.4, 1.1, 1.6),
                                               (43.0, 2.9, 0.1, 1.2, 1.0, 1.3), (52.2, 2.8, 0.2, 2.6, 1.6, 2.4),
                                               (57.4, 3.4, -0.4, 1.5, 1.2, 1.7))):
        craft.crag(f's2_boulder{k}', rng, (x, y, z), (sx, sy, sz), m['rock_plain'], 'play', cuts=5, seed=160.0 + k)
    craft.hull_plate('s2_hull0', random.Random(61), (33.6, 1.9, -0.3), (3.3, 2.2), 12, -20, m['hull_plate'], 'play')
    craft.hull_plate('s2_hull1', random.Random(62), (48.4, 1.5, -0.2), (1.5, 0.9), -16, -28, m['hull_plate'], 'play')
    craft.PYLON = PYLONS[1]
    craft.pylon(m, 'play')
    child_scale_pylons()
    ground_catwalk(m, 'play')
    for k, (x, z, h) in enumerate(((28.6, -2.6, 0.8), (41.5, -1.5, 0.7), (50.8, -3.1, 1.0))):
        S.crystal_cluster(f's2_face_cr{k}', rng, (x, -1.7, z), 3, h, 0.2 * h, 0.2, 0.3, m['crystal'], 'play',
                          outward=1.0)


def stage_collection(name):
    from studio import stage
    return stage.collection(name)


def render(tmp, quick):
    import bpy  # noqa: F401
    import craft
    import craft_pass as CP
    import numpy as np
    from studio import comp as K, stage
    from studio.looks import LOOKS
    import kepler_b as KB

    look = LOOKS['B']
    stage.new_scene(look, 12 if quick else 32)
    m = craft.materials(look)
    # Art Bible v2: wet seeps and puddles beside dry rock, darker grime (Step 4d).
    from studio import mats
    m['rock'] = mats.rock_fractured('rock_fractured_v2', *craft.ROCK, lichen='#16262A', wet=1.0, grime=0.7)
    # Rusted steel, not pale bare metal: the fallen hull plates were the brightest thing on the walk line.
    m['hull_plate'] = mats.hull('hull_plate_v2', '#3A3835', rough=0.72, metal=0.25, scorch='#3B2218')
    # The lamps are dim amber glass (the engine's beacons blink on them), not a lamp burnt out to white.
    m['beacon'] = mats.emissive('beacon_v2', CP.TOKENS['light']['beacon'], 0.9)
    build(m)
    density = 1 if quick else 2
    height_u = ROWS * TILE_U - ART_TOP_U
    cos_t = math.cos(math.radians(TILT))
    files = {}
    for i in range(CHUNKS):
        x0 = i * CHUNK_U
        cx = (x0 + CHUNK_U / 2 - OX * TILE_U) / U_PER_M
        cz = (TOP_ROW * TILE_U - (ART_TOP_U + height_u / 2)) / U_PER_M
        height_px = round(height_u * PX_PER_U)
        res = (CHUNK_PX * density, height_px * density)
        cam = stage.ortho_camera(f'chunk{i}', (cx, 0.0, cz), height_u / U_PER_M * cos_t, res, TILT)
        # Fit the width exactly (1.3 px per u across), so neighbouring chunks meet without a seam; the height is
        # then foreshortened by cos(10 degrees), about 1.5%, as the tilted camera sees it.
        cam.data.sensor_fit = 'HORIZONTAL'
        cam.data.ortho_scale = CHUNK_U / U_PER_M
        img = K.load(stage.render_layer('play', cam, os.path.join(tmp, f'chunk{i}.png')))
        if density != 1:
            img = K.resize(img, 1 / density)[:height_px, :CHUNK_PX]
        img[..., :3] *= np.array(CP.COLD, np.float32)
        haze, amount, _ = CP.DEPTH['play']
        K.fog(img, haze, amount)
        key = f'play_kepler_slice_{i}'
        files[key] = KB.save_webp(img, os.path.join(OUT, f'{key}.webp'))
    return files


def main(argv):
    write_layout()
    if '--layout' in argv:
        print(json.dumps({'level': LEVEL_PATH, 'dressing': DRESSING_PATH}))
        return
    import bpy  # noqa: F401  (bpy 5.3: bmesh and mathutils import only after bpy)
    import bake
    with tempfile.TemporaryDirectory() as tmp:
        files = render(tmp, '--quick' in argv)
    bake.refresh_manifest()
    print(json.dumps({k: [v['width'], v['height']] for k, v in files.items()}))


if __name__ == '__main__':
    main(sys.argv[1:])
