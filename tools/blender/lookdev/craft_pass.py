"""Art & UI B, Step 2 craft pass: the owner's second round of feedback on look B "Ember Dark".

    npm run art:craft                                            # full quality -> docs/art/craft-pass/
    python3 -I tools/blender/lookdev/craft_pass.py --quick       # half size, few samples (iteration)
    python3 -I tools/blender/lookdev/craft_pass.py --cache DIR   # also keep the rendered layers in DIR
    python3 -I tools/blender/lookdev/craft_pass.py --compose DIR # re-compose from DIR (no Blender render)
    python3 -I tools/blender/lookdev/craft_pass.py --cache DIR --only play,play_ink
                                                                 # re-render only those layers into DIR

What changed from B1a (owner, 2026-11-28; Gemini's notes in the same message):
- The platform is designed, not grown from noise: chiselled slabs and stacked rock blocks with flat
  facets and crisp chamfers, an overhanging lip, hairline cracks on the walk top only, no gravel, no
  crack texture on the cliff face. Two finishes to pick from: sculpted and textured, or hand-inked
  (Freestyle outlines).
- Rocks and crystal shards stand in front of the walk line (dark, sparse, fading over characters) and
  behind it.
- Kes is a man (broad shoulders, straight waist, narrow hips, thick neck, heavier arms) in the B0
  colours made darker, with crisp chamfered armour, no glow and no outline; only the thin teal visor
  line stays. An idle loop (breathing, a glance toward the camera) as a GIF.
- Crystals are dim and each at its own level, with depth inside; a burst event (cracks glow, the tip
  blows off, the crystal stays broken and open) as a strip and a GIF.
- Gemini's fixes: mist in the chasm (about 18% of look A's mist), a truss catwalk lit by its crystal
  and by the shard above, a chunky survey pylon, the Heartstar with a corona and angled rays, crystal
  depth, misty background cliffs, Lantern hull plates in the ground.

Engine-faithful as before: only layer types the game draws (docs/ART_UI_B_PLAN.md).
"""

import json
import math
import os
import random
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import bpy  # noqa: E402  (bpy 5.3: bmesh and mathutils import only after bpy)
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

from studio import comp as K, stage  # noqa: E402
from studio.looks import LOOKS  # noqa: E402

import craft  # noqa: E402
import custodian  # noqa: E402
import kes  # noqa: E402
import look_lock as LL  # noqa: E402
import style_test as ST  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
OUT = os.path.join(ROOT, 'docs', 'art', 'craft-pass')
LOOK = 'B'
SCHEMES = ('dusk', 'night', 'bone')
FINISHES = ('textured', 'inked')
IDLE_FRAMES = 32
BURST_AT = (200.0, 0.0, 0.0)  # the burst stage sits far from the level (its own collection and lights)
MIST_A = '#A3B0AC'           # look A's fog colour (Gemini: blend 15-20% of look A's mist into the chasm)
MIST = 0.16

# The burst event, frame by frame: (crystal stage, glow, crack, fragment time s or None, flash W).
BURST = [('whole', 0.55, 0.0, None, 0), ('whole', 0.95, 0.0, None, 0), ('whole', 0.4, 0.0, None, 0),
         ('whole', 0.85, 0.3, None, 0), ('whole', 1.4, 1.0, None, 40), ('broken', 1.6, 0.8, 0.05, 500),
         ('broken', 0.9, 0.45, 0.15, 140), ('broken', 0.5, 0.2, 0.3, 25), ('broken', 0.32, 0.12, None, 0)]
BURST_LABELS = ['dim', 'flicker', 'flicker', 'cracks glow', 'about to go', 'burst', '', 'shards fall',
                'stays broken']


def ink_pass(on, carved, inked):
    """Swaps the rock material between the two finishes and turns the Freestyle ink lines on or off."""
    src, dst = (carved, inked) if on else (inked, carved)
    for obj in bpy.data.objects:
        if obj.type == 'MESH':
            for slot in obj.material_slots:
                if slot.material == src:
                    slot.material = dst
    craft.set_ink(on)


def burst_stage(look, m):
    """Builds the burst stage's static parts: a chiselled rock to stand on and a flash light."""
    b = craft.Blocks()
    x, y, z = BURST_AT
    pts = craft.box_points((x - 1.3, y - 0.8, z - 1.6), (x + 1.3, y + 0.9, z - 0.12))
    pts = craft.cut(pts, (0, -1, 1), 0.05)
    pts = craft.chips(random.Random(4), pts, 4, (0.1, 0.3), up=(-1.0, 0.0))
    b.add(pts, 0.4)
    b.build('burst_rock', m['rock'], 'burst', bevel=0.03)
    light = bpy.data.lights.new('burst_flash', 'POINT')
    light.color = stage.lin(look['crystal']['glow'])
    light.shadow_soft_size = 0.3
    obj = bpy.data.objects.new('burst_flash', light)
    stage.collection('burst').objects.link(obj)
    obj.location = (x, y - 0.5, z + 1.2)
    return light


def clear_burst():
    for o in list(bpy.data.objects):
        if o.name.startswith(('burst_main', 'burst_side', 'frag')):
            bpy.data.objects.remove(o, do_unlink=True)


def render(tmp, scale, samples, only=None):
    look = LOOKS[LOOK]
    stage.new_scene(look, samples)
    m = craft.materials(look, 'textured')
    inked = craft.rock_material(look, 'inked')
    craft.play_layer(m, 'play')
    craft.front_layer(m, 'front')
    craft.scenery(m)
    craft.foreground(m)
    J = kes.build(look, 'hero', 'dusk')
    kes.idle(J, 0.0)
    crawler = custodian.build(look, 'crawler')
    custodian.pose(crawler, 'alert')
    ST.build_shard(look, 'shard')
    ink_objs = [o for o in bpy.data.objects if o.type == 'MESH' and (
        o.name in ('ledge', 'island', 'behind_rocks', 'front_rocks') or o.name.startswith(('py_', 'hull_plate')))]
    craft.setup_ink(craft.ink_collection(ink_objs), thickness=3.4 * scale * 2)
    craft.set_ink(False)

    W, H = int(stage.FRAME_W * scale), int(stage.FRAME_H * scale)
    view_h = stage.VIEW_H_U / stage.U_PER_M
    ortho_h = view_h * math.cos(math.radians(ST.TILT))
    play_cam = stage.ortho_camera('play_cam', (0, 0, ST.CAM_Z), ortho_h, (W, H), ST.TILT)
    play_cam2 = stage.ortho_camera('play_cam2', (0, 0, ST.CAM_Z), ortho_h, (2 * W, 2 * H), ST.TILT)
    fov = math.degrees(2 * math.atan(view_h / 2 / ST.BG_DIST))
    bg_cam = stage.perspective_camera('bg_cam', (0, -ST.BG_DIST, ST.CAM_Z), fov, (W, H), tilt_deg=2.0)
    d = 2 * scale
    hero_cam = ST.sprite_cam('hero_cam', (0, 0, 0.98), (int(240 * d / 2), int(300 * d / 2)), d)
    crawler_cam = ST.sprite_cam('crawler_cam', (0.05, 0, 0.5), (int(260 * d / 2), int(170 * d / 2)), d)
    shard_cam = ST.sprite_cam('shard_cam', (0, 0, 0.0), (int(96 * d / 2), int(96 * d / 2)), d)

    paths = {}

    def wanted(name):
        if only is None or name in only:
            return True
        paths[name] = os.path.join(tmp, f'{name}.png')
        return False

    for layer, cam, rig in (('far', bg_cam, 'rig_world'), ('giant', bg_cam, 'rig_world'), ('mid', bg_cam, 'rig_world'),
                            ('near', bg_cam, 'rig_world'), ('play', play_cam2, 'rig_world'),
                            ('front', play_cam2, 'rig_world'), ('fore', bg_cam, 'rig_world'),
                            ('crawler', crawler_cam, 'rig_sprite'), ('shard', shard_cam, 'rig_sprite')):
        if wanted(layer):
            paths[layer] = stage.render_layer(layer, cam, os.path.join(tmp, f'{layer}.png'), rig)
    for layer in ('play', 'front'):
        if wanted(layer + '_ink'):
            ink_pass(True, m['rock'], inked)
            paths[layer + '_ink'] = stage.render_layer(layer, play_cam2, os.path.join(tmp, f'{layer}_ink.png'))
            ink_pass(False, m['rock'], inked)
    for scheme in SCHEMES:
        if wanted('hero_' + scheme):
            kes.recolor(look, scheme)
            paths['hero_' + scheme] = stage.render_layer('hero', hero_cam, os.path.join(tmp, f'hero_{scheme}.png'),
                                                         'rig_sprite')
    kes.recolor(look, 'dusk')
    anchors = {
        'hero': stage.to_px(play_cam, (ST.HERO_X, 0, 0)),
        'crawler': stage.to_px(play_cam, (ST.CRAWLER_X, 0, craft.ISLAND_TOP)),
        'shard': stage.to_px(play_cam, ST.SHARD),
        'smoke': stage.to_px(bg_cam, (36.0, 127.0, -12.5)),
        'chasm': [stage.to_px(play_cam, (1.7, 0, 0))[0] / W, stage.to_px(play_cam, (9.6, 0, 0))[0] / W],
        'hero_feet': stage.to_px(hero_cam, (0, 0, 0)),
        'hero_soles': [stage.to_px(hero_cam, c) for c in kes.sole_centres(J)],
        'crawler_feet': stage.to_px(crawler_cam, (0, 0, 0)),
        'shard_center': stage.to_px(shard_cam, (0, 0, 0)),
    }
    # The idle loop (engine sprite size), then the close-ups (front three-quarter shows the shoulders).
    for i in range(IDLE_FRAMES):
        if wanted(f'idle_{i:02d}'):
            kes.idle(J, i / IDLE_FRAMES)
            paths[f'idle_{i:02d}'] = stage.render_layer('hero', hero_cam, os.path.join(tmp, f'idle_{i:02d}.png'),
                                                        'rig_sprite')
    k = 1.0 if scale >= 1 else 0.6
    big = ST.sprite_cam('hero_big', (0, 0, 0.95), (int(560 * k), int(720 * k)), 6 * k)
    for name, yaw in (('kes_front', -62), ('kes_side', -26), ('kes_back', 150)):
        if wanted(name):
            kes.pose(J, 'stand', yaw)
            paths[name] = stage.render_layer('hero', big, os.path.join(tmp, f'{name}.png'), 'rig_sprite')
    # The burst event, frame by frame.
    flash = burst_stage(look, m)
    bx, by, bz = BURST_AT
    burst_cam = stage.ortho_camera('burst_cam', (bx, by, bz + 0.85), 3.0, (int(520 * k), int(520 * k)), ST.TILT)
    flicker = random.Random(17)
    for i, (stage_name, glow, crack, t, watts) in enumerate(BURST):
        if not wanted(f'burst_{i}'):
            continue
        clear_burst()
        main, tips = craft.burst_crystal(m, 'burst', stage_name, at=BURST_AT)
        main['glow'], main['crack'] = glow, crack
        for o in bpy.data.objects:
            if o.name.startswith('burst_side'):
                o['glow'] = flicker.uniform(0.3, 1.1)
        if t is not None:
            craft.fragments(m, 'burst', random.Random(23), tips[1], t)
        flash.energy = watts
        paths[f'burst_{i}'] = stage.render_layer('burst', burst_cam, os.path.join(tmp, f'burst_{i}.png'))
    anchors['burst_tip'] = stage.to_px(burst_cam, (bx, by, bz + 1.0))
    return paths, anchors


# Compositing --------------------------------------------------------------------------------------

def heartstar(look, H, W):
    """The sky, with the Heartstar given a corona (a soft ring and halo) and a few long rays at uneven
    angles instead of a symmetric star-burst (Gemini's note)."""
    lk = dict(look)
    lk['star'] = dict(look['star'], rays=0.0)
    img = ST.sky(lk, H, W, np.random.default_rng(5))
    s = look['star']
    sx, sy = s['pos'][0] * W, s['pos'][1] * H
    core = s['radius'] * W / 1920.0
    gy, gx = np.meshgrid(np.arange(H, dtype=np.float32) - sy, np.arange(W, dtype=np.float32) - sx, indexing='ij')
    r = np.hypot(gx, gy)
    ang = np.arctan2(gy, gx)
    ring = np.exp(-((r - core * 1.85) / (core * 0.38)) ** 2) * 0.3 + np.exp(-r / (core * 4.5)) * 0.2
    rays = np.zeros_like(r)
    for deg, length, width, k in ((28, 11.0, 0.011, 0.42), (206, 8.0, 0.011, 0.34), (121, 5.0, 0.016, 0.18),
                                  (301, 5.5, 0.016, 0.2), (64, 3.2, 0.028, 0.1), (246, 2.8, 0.028, 0.09)):
        diff = np.angle(np.exp(1j * (ang - math.radians(deg))))
        rays += np.exp(-(diff / width) ** 2) * np.exp(-r / (core * length)) * k
    glow = K.hexrgb(s['glow'])
    img[..., :3] += ((ring + rays) * K.smoothstep(core * 0.8, core * 1.3, r))[..., None] * glow
    return img


def mist(H, W, x0, x1, top, amount, seed=7):
    """Soft mist in look A's colour: feathered at the sides and top, densest low, broken into wisps."""
    ys, xs = K.vmap(H, W)
    horiz = K.smoothstep(x0 - 0.07, x0 + 0.05, xs) * (1.0 - K.smoothstep(x1 - 0.05, x1 + 0.08, xs))
    vert = K.smoothstep(top, 1.0, ys)
    rng = np.random.default_rng(seed)
    n = K.resize(K.blur(rng.random((H // 16 + 2, W // 16 + 2)).astype(np.float32), 2.0)[..., None], 16.0)
    n = n[:H, :W, 0]
    if n.shape != (H, W):
        n = np.pad(n, ((0, H - n.shape[0]), (0, W - n.shape[1])), mode='edge')
    wisps = np.clip((n - 0.5) * 4.0 + 0.6, 0.0, 1.0)
    a = horiz * vert * (0.5 + 0.5 * wisps) * amount
    layer = K.solid(H, W, K.hexrgb(MIST_A))
    layer *= a[..., None]
    return layer


def background(paths, anchors, scale, finish):
    look = LOOKS[LOOK]
    sc = scale
    H, W = int(stage.FRAME_H * sc), int(stage.FRAME_W * sc)
    f = look['fog']
    frame = heartstar(look, H, W)
    gf = ST.ground_fog(H, W, f['ground_top'], f['ground'])
    air = K.blur(frame[..., :3], 40 * sc)
    for name, amount, ground, tint in (('far', f['far'], 1.0, 0.25), ('giant', LL.GIANT_FOG, 1.0, 0.2),
                                       ('mid', f['mid'], 1.0, 0.45), ('near', f['near'], 0.85, 0.6)):
        layer = K.load(paths[name])
        color = air * (1 - tint) + K.hexrgb(f['color']) * tint
        fog = np.clip(amount + (1 - amount) * gf * ground, 0, 1)
        K.fog(layer, color, fog)
        K.over(frame, layer)
        if name == 'mid':
            sx, sy = anchors['smoke']
            plume = K.smoke_plume(H, W, sx, sy, 260 * sc, 30 * sc, '#8A9895', alpha=0.42)
            K.fog(plume, air, 0.3)
            K.over(frame, plume)
            sheet = K.solid(H, W, K.hexrgb(f['ground_color']))
            sheet *= (gf * 0.55)[..., None]
            K.over(frame, sheet)
            K.over(frame, mist(H, W, -0.1, 1.1, 0.5, 0.07, seed=3))  # misty bases of the background cliffs
    K.add(frame, ST.shafts(look, H, W, random.Random(9)))
    K.add(frame, ST.motes(look, H, W, np.random.default_rng(3), look['motes']['count'], 1, 0.8 * sc))
    low = K.solid(H, W, K.hexrgb(f['ground_color']))
    low *= (K.smoothstep(0.78, 1.0, K.vmap(H, W)[0]) * f['ground'] * 0.6)[..., None]
    K.over(frame, low)
    x0, x1 = anchors['chasm']
    K.over(frame, mist(H, W, x0, x1, 0.45, MIST))  # Gemini: ~18% of look A's mist in the chasm
    play = K.resize(K.load(paths['play' if finish == 'textured' else 'play_ink']), 0.5)[:H, :W]
    K.fog(play, f['color'], f['play'])
    K.over(frame, play)
    return frame


def char_mask(H, W, boxes, sc):
    mask = np.zeros((H, W), np.float32)
    for x, y, w, h in boxes:
        mask[max(0, int(y)):max(0, int(y + h)), max(0, int(x)):max(0, int(x + w))] = 1.0
    return K.blur(mask, 6 * sc)


def finish(base, paths, anchors, scale, scheme, finish_name, hero=None):
    """Shadows, sprites, the front rocks, framing and the post chain over a copy of the background."""
    look = LOOKS[LOOK]
    sc = scale
    frame = base.copy()
    H, W = frame.shape[:2]
    star = (look['star']['pos'][0] * W, look['star']['pos'][1] * H)
    hx, hy = anchors['hero']
    hy += 1.0 * sc
    hfx, hfy = anchors['hero_feet']
    ST.contact_shadow(frame, hx, hy + 1 * sc, 34 * sc, 6 * sc, 0.5)
    for (sx, sy) in anchors['hero_soles']:
        ST.contact_shadow(frame, hx + (sx - hfx) * 0.5, hy + 0.5 * sc, 9 * sc, 2.4 * sc, 0.75)
    cx, cy = anchors['crawler']
    ST.contact_shadow(frame, cx, cy + 2 * sc, 50 * sc, 6 * sc, 0.6)
    shard = K.blank(H, W)
    ST.place(shard, K.load(paths['shard']), anchors['shard'], anchors['shard_center'], 0.5)
    K.add(frame, K.blur(shard[..., :3], 9 * sc) * 1.6)
    K.over(frame, shard)
    crawler_box = LL.sprite(frame, K.load(paths['crawler']), (cx, cy), anchors['crawler_feet'], look,
                            (star[0] - cx, star[1] - (cy - 25 * sc)), flip=True)
    img = hero if hero is not None else K.load(paths['hero_' + scheme])
    hero_box = LL.sprite(frame, img, (hx, hy), (hfx, hfy), look, (star[0] - hx, star[1] - (hy - 52 * sc)))
    front = K.resize(K.load(paths['front' if finish_name == 'textured' else 'front_ink']), 0.5)[:H, :W]
    K.fog(front, look['foreground']['color'], 0.55)
    front = K.blur(front, 0.8 * sc)
    front *= (1.0 - 0.5 * char_mask(H, W, (hero_box, crawler_box), sc))[..., None]
    K.over(frame, front)
    fore = K.load(paths['fore'])
    K.fog(fore, look['foreground']['color'], 0.93)
    K.over(frame, K.blur(fore, look['foreground']['blur'] * sc))
    near_motes = ST.motes(look, H, W, np.random.default_rng(4), 14, 3 * sc, 4 * sc) * 1.6
    near_motes *= (1.0 - char_mask(H, W, (hero_box, crawler_box), sc))[..., None]  # no halo on a character
    K.add(frame, near_motes)
    frame = post(frame, look, sc)
    metrics = {'hero': ST.value_contrast(frame, hero_box), 'crawler': ST.value_contrast(frame, crawler_box)}
    return frame, metrics, hero_box


def post(frame, look, sc):
    g = look['grade']
    frame[..., 3] = 1.0
    frame = K.bloom(frame, g['bloom_at'], 14 * sc, g['bloom'])
    frame = K.grade(frame, g['exposure'], g['contrast'], 0.42, g['saturation'], g['lift'], g['gain'])
    frame = K.vignette(frame, g['vignette'])
    frame = K.grain(frame, g['grain'], seed=11)
    return np.clip(frame, 0, 1)


def burst_frames(paths, anchors, scale):
    """Composes the burst frames on a dark, fogged backdrop with the flash and sparks in comp."""
    look = LOOKS[LOOK]
    glow = K.hexrgb(look['crystal']['glow'])
    out = []
    for i, (_, g, crack, t, watts) in enumerate(BURST):
        img = K.load(paths[f'burst_{i}'])
        H, W = img.shape[:2]
        bg = K.solid(H, W, (0, 0, 0))
        bg[..., :3] = K.vgrad(H, W, [(0.0, '#0B171C'), (0.6, '#10262D'), (1.0, '#0A1418')])
        K.fog(img, look['fog']['color'], 0.04)
        K.over(bg, img)
        tx, ty = anchors['burst_tip']
        if watts:
            r = K.radial(H, W, tx, ty, 120 * scale)
            K.add(bg, np.exp(-r * r * 1.5)[..., None] * glow * min(1.0, watts / 300.0) * 0.9)
        if t is not None:
            rng = np.random.default_rng(31)
            acc = np.zeros((H, W), np.float32)
            for _ in range(40):
                a = rng.uniform(-math.pi, 0.2)
                dist = (60 + 380 * t) * rng.uniform(0.3, 1.0) * scale
                px = int(tx + math.cos(a) * dist)
                py = int(ty + math.sin(a) * dist * 0.8 + 260 * t * t * scale)
                if 0 <= px < W and 0 <= py < H:
                    acc[py, px] += rng.uniform(0.5, 1.0)
            K.add(bg, (K.blur(acc, 1.0 * scale) * 7.0)[..., None] * glow * 0.8)
        bg = post(bg, look, scale)
        out.append(bg)
    return out


# Board and outputs --------------------------------------------------------------------------------

CHANGES = [
    'Platform: designed rock (flat slabs, crisp chamfers, an overhanging lip); hairline cracks on the top only.',
    'No gravel on the walk top, no crack texture on the cliff face. Two finishes: sculpted, or hand-inked.',
    'Big rocks and crystal shards in front of the walk line (dark, below the path) and behind it.',
    'Kes: a man (broad shoulders, narrow hips, thick neck), B0 colours made darker, no glow or outline.',
    'Crystals dim, each at its own level, with depth inside; one bursts (strip below, GIF in the folder).',
    'Mist in the chasm, truss catwalk lit by its crystal, chunky pylon, Heartstar corona, hull plates.',
]


def title_bar(W, text, size=26):
    return K.text(K.solid(60, W, K.hexrgb('#0B0D0F')), (56, 16), text, size=size, color='#F2F2EE', weight=600,
                  tracking=1.5)


def board(frames, crops, keys, closeups, strip, gray, metrics, path):
    W = 1920
    head = K.solid(150 + 34 * len(CHANGES), W, K.hexrgb('#0B0D0F'))
    K.text(head, (56, 64), 'COSMIC DRIFT  ·  ART & UI B  ·  STEP 2 CRAFT PASS  ·  LOOK B "EMBER DARK"', size=40,
           color='#F2F2EE', weight=600, tracking=2)
    K.text(head, (56, 112), 'Your second round of feedback, applied. Pick a finish and Kes\'s colours.', size=24,
           color='#B9BDBA', weight=400)
    for i, line in enumerate(CHANGES):
        K.text(head, (76, 158 + 34 * i), '·  ' + line, size=22, color='#D6D9D5', weight=400)
    blocks = [head, title_bar(W, 'FINISH A · SCULPTED AND TEXTURED'), frames['textured'],
              title_bar(W, 'FINISH B · HAND-INKED (outlines drawn at render time)'), frames['inked']]
    row = K.solid(470, W, K.hexrgb('#0B0D0F'))
    for i, name in enumerate(FINISHES):
        label = 'A · sculpted and textured' if name == 'textured' else 'B · hand-inked'
        K.over(row, LL.panel(crops[name], 940, 450, label, sub='the ledge, zoom ×2'), 20 + i * 950, 10)
    blocks += [title_bar(W, 'THE PLATFORM UP CLOSE  (pick a finish)'), row]
    row = K.solid(470, W, K.hexrgb('#0B0D0F'))
    labels = {'dusk': 'Dusk: B0 colours, 18% darker (recommended)', 'night': 'Night: 32% darker',
              'bone': 'B0 colours (for comparison)'}
    for i, scheme in enumerate(SCHEMES):
        K.over(row, LL.panel(keys[scheme], 620, 450, labels[scheme], sub='in the scene, zoom ×3'), 20 + i * 633, 10)
    blocks += [title_bar(W, 'KES COLOUR KEYS  (pick one)'), row]
    row = K.solid(470, W, K.hexrgb('#0B0D0F'))
    for i, (img, label) in enumerate(closeups):
        K.over(row, LL.panel(img, 620, 450, label, bg='#22262A'), 20 + i * 633, 10)
    blocks += [title_bar(W, 'KES · A MAN, CRISP ARMOUR, NO GLOW OR OUTLINE (only the visor line)'), row]
    blocks += [title_bar(W, 'CRYSTAL BURST  (dim flicker, cracks glow, the tip blows off, it stays broken)'), strip]
    row = K.solid(450, W, K.hexrgb('#0B0D0F'))
    K.over(row, K.resize(gray, 760 / gray.shape[1]), 20, 10)
    K.text(row, (32, 30), 'grayscale (readability)', size=18, color='#FFFFFF', alpha=0.85)
    hm, cm = metrics['hero'], metrics['crawler']
    note = [f'Readability (brightness): Kes {hm[0]:.2f} vs background {hm[1]:.2f}; Crawler {cm[0]:.2f} vs {cm[1]:.2f}.',
            'Kes reads warm on cool and by value, without any outline; the Crawler by its red eye.',
            'Front rocks stay below the walk line (the left frame edge excepted) and fade over characters.',
            'In the folder: kes-idle.gif (idle loop at game size) and crystal-burst.gif.',
            'In the game: each crystal flickers on its own random timer; a burst is a rare event.']
    for i, line in enumerate(note):
        K.text(row, (810, 44 + 34 * i), line, size=22, color='#D6D9D5', weight=400)
    blocks.append(row)
    K.save(K.stack_vertical(blocks, gap=0, background='#0B0D0F'), path, quality=86)


def save_gif(frames, path, durations, size=None, colors=160):
    ims = []
    for f in frames:
        rgb = (np.clip(f[..., :3], 0, 1) * 255 + 0.5).astype(np.uint8)
        im = Image.fromarray(rgb, 'RGB')
        if size:
            im = im.resize(size, Image.LANCZOS)
        ims.append(im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG))
    ims[0].save(path, save_all=True, append_images=ims[1:], duration=durations, loop=0, optimize=True, disposal=1)


def burst_strip(frames, W=1920):
    n = len(frames)
    cell = (W - 20) // n
    row = K.solid(cell + 70, W, K.hexrgb('#0B0D0F'))
    for i, f in enumerate(frames):
        im = K.resize(f, cell / f.shape[1])
        K.over(row, im, 10 + i * cell, 10)
        if BURST_LABELS[i]:
            K.text(row, (14 + i * cell, cell + 48), BURST_LABELS[i], size=18, color='#C9CDC9', weight=400)
    return row


def main(argv):
    quick = '--quick' in argv
    scale, samples = (0.5, 16) if quick else (1.0, 48)
    out = OUT if not quick else os.path.join(tempfile.gettempdir(), 'cd-craft-pass-quick')
    os.makedirs(out, exist_ok=True)
    cache, compose_from = LL.arg(argv, '--cache'), LL.arg(argv, '--compose')
    with tempfile.TemporaryDirectory() as tmp:
        if compose_from:
            with open(os.path.join(compose_from, 'anchors.json')) as fh:
                saved = json.load(fh)
            paths = {k: os.path.join(compose_from, v) for k, v in saved['paths'].items()}
            anchors, scale = saved['anchors'], saved['scale']
        else:
            work = cache or tmp
            os.makedirs(work, exist_ok=True)
            only = LL.arg(argv, '--only')
            if only and not cache:
                raise SystemExit('--only needs --cache DIR (the other layers come from it)')
            paths, anchors = render(work, scale, samples, set(only.split(',')) if only else None)
            if cache:
                with open(os.path.join(cache, 'anchors.json'), 'w') as fh:
                    json.dump({'paths': {k: os.path.basename(v) for k, v in paths.items()}, 'scale': scale,
                               'anchors': {k: ([list(p) for p in v] if k == 'hero_soles' else list(v))
                                           for k, v in anchors.items()}}, fh, indent=1)
        frames, crops, keys, report = {}, {}, {}, {}
        for fin in FINISHES:
            base = background(paths, anchors, scale, fin)
            frame, metrics, box = finish(base, paths, anchors, scale, 'dusk', fin)
            clean = frame.copy()
            ST.hud(frame, LOOKS[LOOK], scale)
            frames[fin] = frame if not quick else K.resize(frame, 2.0)
            hx, hy = anchors['hero']
            crops[fin] = K.resize(LL.crop(clean, hx - 170 * scale, hy + 40 * scale, int(460 * scale),
                                          int(215 * scale)), 2.0 / scale)
            report[fin] = {'hero_luma_vs_surround': metrics['hero'], 'crawler_luma_vs_surround': metrics['crawler']}
            if fin == 'textured':
                main_base, main_clean, main_metrics = base, clean, metrics
                for scheme in SCHEMES:
                    f2, m2, b2 = finish(base, paths, anchors, scale, scheme, fin)
                    report['kes_' + scheme] = m2['hero']
                    cx, cy = b2[0] + b2[2] / 2, b2[1] + b2[3] / 2
                    keys[scheme] = K.resize(LL.crop(f2, cx + 24 * scale, cy - 4 * scale, int(196 * scale),
                                                    int(124 * scale)), 3.0 / scale)
            K.save(frame, os.path.join(out, f'craft-{fin}.jpg'), quality=92)
        gray = K.gray(main_clean)
        K.save(gray, os.path.join(out, 'craft-textured-gray.jpg'), quality=85)
        # The idle loop at game size, in the scene, zoomed x2 for viewing.
        idle = []
        hx, hy = anchors['hero']
        for i in range(IDLE_FRAMES):
            f, _, _ = finish(main_base, paths, anchors, scale, 'dusk', 'textured', hero=K.load(paths[f'idle_{i:02d}']))
            idle.append(LL.crop(f, hx + 10 * scale, hy - 60 * scale, int(400 * scale), int(250 * scale)))
        save_gif(idle, os.path.join(out, 'kes-idle.gif'), [83] * IDLE_FRAMES, size=(720, 450), colors=128)
        bursts = burst_frames(paths, anchors, scale)
        durations = [400, 120, 160, 200, 120, 70, 70, 90, 1400]
        save_gif(bursts, os.path.join(out, 'crystal-burst.gif'), durations, size=(420, 420))
        strip = burst_strip(bursts)
        closeups = [(K.load(paths['kes_front']), 'Kes · front ¾ (shoulders)'),
                    (K.load(paths['kes_side']), 'Kes · game angle'), (K.load(paths['kes_back']), 'Kes · back ¾')]
        board(frames, crops, keys, closeups, strip, gray, main_metrics, os.path.join(out, 'board.jpg'))
        if quick:
            import shutil
            for name, p in paths.items():
                if not name.startswith(('idle_', 'burst_')):
                    shutil.copy(p, os.path.join(out, f'layer-{name}.png'))
    with open(os.path.join(out, 'metrics.json'), 'w') as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps({'out': out, 'metrics': report}))


if __name__ == '__main__':
    main(sys.argv[1:])
