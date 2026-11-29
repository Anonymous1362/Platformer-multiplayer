"""Art & UI B, Step 2 craft pass: the owner's second round of feedback on look B "Ember Dark".

    npm run art:craft                                            # full quality -> docs/art/craft-pass/
    python3 -I tools/blender/lookdev/craft_pass.py --quick       # half size, few samples (iteration)
    python3 -I tools/blender/lookdev/craft_pass.py --cache DIR   # also keep the rendered layers in DIR
    python3 -I tools/blender/lookdev/craft_pass.py --compose DIR # re-compose from DIR (no Blender render)
    python3 -I tools/blender/lookdev/craft_pass.py --cache DIR --only play,front
                                                                 # re-render only those layers into DIR

What changed from B1a (owner, 2026-11-28, second round, then a v2 on the first craft pass):
- The platform is B1a's again (the owner preferred it to a designed, chiselled one), made real and
  broken: road cracks on the walk top, a few cracks running down the face from the lip, bites broken
  out of the lip, stains, moss, dust and darker crevices; no gravel on the walk top and no crack network
  on the face. Mites crawl on the face again; huge rocks stand behind the ledge.
- Rocks and crystal shards in front of the walk line, a few overlapping the edge (they fade over
  characters).
- Kes is a man (broad shoulders, straight waist, narrow hips, thick neck, heavier arms) in the B0
  colours made darker, with crisp chamfered armour, no glow and no outline; only the thin teal visor
  line stays. An idle loop (breathing, a glance toward the camera) as a GIF.
- Crystals are dim and each at its own level, with depth inside; a burst event (cracks glow, the tip
  blows off, the crystal stays broken and open) as a strip and a GIF.
- Gemini's notes: a little of look A's mist in the chasm, a truss catwalk lit by its crystal and by the
  shard above, a chunky survey pylon, a soft corona around the Heartstar, crystal depth, Lantern hull
  plates in the ground. The background layers and fog are B1a's (the owner preferred them).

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

from studio import comp as K, shapes as S, stage  # noqa: E402
from studio.looks import LOOKS  # noqa: E402

import craft  # noqa: E402
import custodian  # noqa: E402
import kepler  # noqa: E402
import kes  # noqa: E402
import look_lock as LL  # noqa: E402
import style_test as ST  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
OUT = os.path.join(ROOT, 'docs', 'art', 'craft-pass')
LOOK = 'B'
SCHEMES = ('dusk', 'night', 'bone')
IDLE_FRAMES = 32
PAN_FRAMES = 48
BURST_AT = (200.0, 0.0, 0.0)  # the burst stage sits far from the level (its own collection and lights)
MIST_A = '#A3B0AC'           # look A's fog colour (Gemini: blend 15-20% of look A's mist into the chasm)
MIST = 0.1
# Owner (v3): dark like Inside, Limbo, Little Nightmares and Dread, but the darkness comes from cold fog
# between the depth layers (as in the pale look A test), not a black vignette over everything. Each layer
# sinks deeper into a cool slate haze the further away it is; the dim Heartstar glows through the fog.
# Comp only: look B itself (and the engine palette) is unchanged until the owner OKs it.
DEPTH = {  # layer: (haze colour, amount, parallax speed relative to the gameplay plane); back to front
    'horizon': ('#3A4858', 0.9, 0.06), 'far': ('#354353', 0.84, 0.12), 'giant': ('#334155', 0.9, 0.1),
    'mid': ('#2C394A', 0.72, 0.22), 'wreck': ('#283546', 0.64, 0.28), 'near': ('#1E293B', 0.52, 0.45),
    'play': ('#10161D', 0.08, 1.0), 'front': ('#06080B', 0.62, 1.15), 'fore': ('#06080B', 0.93, 1.5),
}
BACKGROUND = ('horizon', 'far', 'mid', 'wreck', 'near')  # with the sky and the three front layers: nine depth
                                                         # layers in all (spec 9.3 asks 5+); the old walking giant
                                                         # is replaced by the world moment's titan (owner)
TITAN_POSES = 8
LOOKS_AT = (('look_l1', -30, -8), ('look_l2', -62, -14), ('look_r1', 18, 5), ('look_r2', 34, 9))
EYE = '#FFD45A'  # the eyes: a dim warm yellow (never the danger red; far, small and fogged, never a pickup)
COLD = (0.84, 0.93, 1.06)
SKY = [(0.0, '#05080C'), (0.2, '#0B121A'), (0.3, '#1E2A36'), (0.38, '#33414F'), (0.6, '#36444F'), (0.76, '#2A3644'),
       (1.0, '#141C24')]
DARK = {'exposure': -0.12, 'vignette': 0.45, 'shafts': 0.45, 'star_glow': 0.55, 'star_haze': 0.4, 'rays': 0.03,
        'kes_rim': 0.72}
B1A = os.path.join(ROOT, 'docs', 'art', 'look-lock', 'look-B-v2.png')

# The burst event, frame by frame: (crystal stage, glow, crack, fragment time s or None, flash W).
BURST = [('whole', 0.55, 0.0, None, 0), ('whole', 0.95, 0.0, None, 0), ('whole', 0.4, 0.0, None, 0),
         ('whole', 0.85, 0.3, None, 0), ('whole', 1.4, 1.0, None, 40), ('broken', 1.6, 0.8, 0.05, 500),
         ('broken', 0.9, 0.45, 0.15, 140), ('broken', 0.5, 0.2, 0.3, 25), ('broken', 0.32, 0.12, None, 0)]
BURST_LABELS = ['dim', 'flicker', 'flicker', 'cracks glow', 'about to go', 'burst', '', 'shards fall',
                'stays broken']


def burst_stage(look, m):
    """Builds the burst stage's static parts: a rock to stand on and a flash light."""
    x, y, z = BURST_AT
    S.rock('burst_rock', random.Random(4), (x, y, z - 0.9), (1.3, 0.9, 0.8), m['rock'], 'burst', roughness=0.3,
           subdiv=5, top=0.9, seed=7.0, scale=0.6)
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
    m = craft.materials(look)
    craft.play_layer(m, 'play')
    craft.front_layer(m, 'front')
    kepler.scenery(m)
    craft.split_scenery()
    kepler.foreground(m)
    J = kes.build(look, 'hero', 'dusk')
    kes.idle(J, 0.0)
    crawler = custodian.build(look, 'crawler')
    custodian.pose(crawler, 'alert')
    ST.build_shard(look, 'shard')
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

    for layer, cam, rig in tuple((name, bg_cam, 'rig_world') for name in BACKGROUND) + (
                            ('play', play_cam2, 'rig_world'),
                            ('front', play_cam2, 'rig_world'), ('fore', bg_cam, 'rig_world'),
                            ('crawler', crawler_cam, 'rig_sprite'), ('shard', shard_cam, 'rig_sprite')):
        if wanted(layer):
            paths[layer] = stage.render_layer(layer, cam, os.path.join(tmp, f'{layer}.png'), rig)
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
    for name, neck, chest in LOOKS_AT:  # the world moment: Kes looks back over his shoulder, then ahead
        if wanted(name):
            kes.idle(J, 0.0)
            J['neck'].rotation_euler.z = math.radians(neck)
            J['chest'].rotation_euler.z = math.radians(chest)
            bpy.context.view_layer.update()
            paths[name] = stage.render_layer('hero', hero_cam, os.path.join(tmp, f'{name}.png'), 'rig_sprite')
    T = craft.titan(m, 'titan')  # the world moment's monster: stride poses, rendered far out in the fog
    anchors['titan_eyes'] = []
    for i in range(TITAN_POSES):
        craft.titan_pose(T, i / TITAN_POSES)
        anchors['titan_eyes'].append([list(stage.to_px(bg_cam, e)) for e in craft.titan_eyes(T)])
        if wanted(f'titan_{i}'):
            paths[f'titan_{i}'] = stage.render_layer('titan', bg_cam, os.path.join(tmp, f'titan_{i}.png'))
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
    """A cold, misty sky (a pale haze band at the horizon, so far layers dissolve into it) with a dim, hazy
    Heartstar and a soft corona ring (Gemini's note)."""
    lk = dict(look, sky=SKY)
    lk['star'] = dict(look['star'], glow_strength=look['star']['glow_strength'] * DARK['star_glow'],
                      haze=DARK['star_haze'], rays=DARK['rays'])
    img = ST.sky(lk, H, W, np.random.default_rng(5))
    rng = np.random.default_rng(21)  # a faint, cold nebula in the upper sky (the deepest layer, spec 9.3)
    neb = K.resize(K.blur(rng.random((H // 24 + 2, W // 24 + 2)).astype(np.float32), 1.6)[..., None], 24.0)
    neb = np.pad(neb[:H, :W, 0], ((0, max(0, H - neb.shape[0])), (0, max(0, W - neb.shape[1]))), mode='edge')
    neb = np.clip((neb - 0.5) * 3.0, 0.0, 1.0) * (1.0 - K.smoothstep(0.15, 0.55, K.vmap(H, W)[0]))
    img[..., :3] += (neb * 0.05)[..., None] * K.hexrgb('#5A7088')
    s_ = lk['star']
    sx, sy = s_['pos'][0] * W, s_['pos'][1] * H
    core = s_['radius'] * W / 1920.0
    r = K.radial(H, W, sx, sy, 1.0)
    ring = np.exp(-((r - core * 1.9) / (core * 0.4)) ** 2) * 0.1
    img[..., :3] += (ring * K.smoothstep(core * 0.8, core * 1.3, r))[..., None] * K.hexrgb(s_['glow'])
    return img


def mist(H, W, x0, x1, top, amount, seed=7, color=MIST_A):
    """Soft mist: feathered at the sides and top, densest low, broken into wisps."""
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
    layer = K.solid(H, W, K.hexrgb(color))
    layer *= a[..., None]
    return layer


def background(paths, anchors, scale, shift=0.0, insert=None):
    """Sky, then each scenery layer sunk into its own depth of cold haze, with a mist sheet lying between
    the layers, the wreck's smoke, shafts and motes, a little of look A's mist in the chasm, then the
    supersampled gameplay plane. `shift` pans the camera (pixels at the gameplay plane; each layer moves
    by its parallax speed)."""
    look = LOOKS[LOOK]
    sc = scale
    H, W = int(stage.FRAME_H * sc), int(stage.FRAME_W * sc)
    frame = np.roll(heartstar(look, H, W), int(round(-shift * 0.03)), axis=1)  # the sky barely moves
    gf = ST.ground_fog(H, W, 0.55, 0.7)
    air = K.blur(frame[..., :3], 40 * sc)
    sheets = {'horizon': ('#42515F', 0.45, 0.3, 2), 'far': ('#3A4859', 0.5, 0.3, 3), 'mid': ('#2E3B4B', 0.56, 0.32, 5),
              'wreck': ('#2A3747', 0.62, 0.3, 7), 'near': ('#1C2733', 0.72, 0.3, 9)}
    for name in BACKGROUND:
        color, amount, speed = DEPTH[name]
        dx = -shift * speed
        layer = K.load(paths[name])
        fog = np.clip(amount + (1 - amount) * gf * 0.6, 0, 1)
        mix = {'giant': 0.75, 'horizon': 0.6}.get(name, 0.3)  # the giant stays a dark ghost; the horizon
                                                              # dissolves into the sky's haze band
        K.fog(layer, air * mix + K.hexrgb(color) * (1 - mix), fog)
        K.over(frame, layer, dx, 0)
        if insert:
            insert(frame, name)
        if name == 'wreck':
            sx, sy = anchors['smoke']
            plume = K.smoke_plume(H, W, sx + dx, sy, 260 * sc, 30 * sc, '#7D8A90', alpha=0.36)
            K.fog(plume, air, 0.3)
            K.over(frame, plume)
        if name in sheets:  # a sheet of mist lying in front of this layer, before the next one
            c, top, amt, seed = sheets[name]
            K.over(frame, mist(H, W, -0.2, 1.2, top, amt, seed=seed, color=c), dx, 0)
    K.add(frame, ST.shafts(look, H, W, random.Random(9)) * DARK['shafts'])
    K.add(frame, ST.motes(look, H, W, np.random.default_rng(3), look['motes']['count'], 1, 0.8 * sc))
    x0, x1 = anchors['chasm']
    K.over(frame, mist(H, W, x0, x1, 0.5, MIST), -shift * 0.6, 0)
    play = K.resize(K.load(paths['play']), 0.5)[:H, :W]
    color, amount, _ = DEPTH['play']
    play[..., :3] *= np.array(COLD, np.float32)  # cold stone under the warm star (owner: no warm brown)
    K.fog(play, color, amount)
    K.over(frame, play, -shift, 0)
    return frame


def char_mask(H, W, boxes, sc):
    mask = np.zeros((H, W), np.float32)
    for x, y, w, h in boxes:
        mask[max(0, int(y)):max(0, int(y + h)), max(0, int(x)):max(0, int(x + w))] = 1.0
    return K.blur(mask, 6 * sc)


def finish(base, paths, anchors, scale, scheme, hero=None, shift=0.0, grain=True):
    """Shadows, sprites, the front rocks, framing and the post chain over a copy of the background."""
    look = LOOKS[LOOK]
    sc = scale
    frame = base.copy()
    H, W = frame.shape[:2]
    star = (look['star']['pos'][0] * W, look['star']['pos'][1] * H)
    hx, hy = anchors['hero']
    hx -= shift
    hy += 1.0 * sc
    hfx, hfy = anchors['hero_feet']
    ST.contact_shadow(frame, hx, hy + 1 * sc, 34 * sc, 6 * sc, 0.5)
    for (sx, sy) in anchors['hero_soles']:
        ST.contact_shadow(frame, hx + (sx - hfx) * 0.5, hy + 0.5 * sc, 9 * sc, 2.4 * sc, 0.75)
    cx, cy = anchors['crawler']
    cx -= shift
    ST.contact_shadow(frame, cx, cy + 2 * sc, 50 * sc, 6 * sc, 0.6)
    shard = K.blank(H, W)
    ST.place(shard, K.load(paths['shard']), (anchors['shard'][0] - shift, anchors['shard'][1]),
             anchors['shard_center'], 0.5)
    K.add(frame, K.blur(shard[..., :3], 9 * sc) * 1.6)
    K.over(frame, shard)
    crawler_box = LL.sprite(frame, K.load(paths['crawler']), (cx, cy), anchors['crawler_feet'], look,
                            (star[0] - cx, star[1] - (cy - 25 * sc)), flip=True)
    img = hero if hero is not None else K.load(paths['hero_' + scheme])
    lit = dict(look, rim_engine=dict(look['rim_engine'], amount=DARK['kes_rim']))  # a touch more starlight
    hero_box = LL.sprite(frame, img, (hx, hy), (hfx, hfy), lit, (star[0] - hx, star[1] - (hy - 52 * sc)))
    front = K.resize(K.load(paths['front']), 0.5)[:H, :W]
    K.fog(front, DEPTH['front'][0], DEPTH['front'][1])
    front = K.blur(front, 0.8 * sc)
    fx = -shift * DEPTH['front'][2]
    mask = char_mask(H, W, ((hero_box[0] - fx,) + tuple(hero_box[1:]), (crawler_box[0] - fx,) + tuple(crawler_box[1:])),
                     sc)
    front *= (1.0 - 0.5 * mask)[..., None]
    K.over(frame, front, fx, 0)
    fore = K.load(paths['fore'])
    K.fog(fore, DEPTH['fore'][0], DEPTH['fore'][1])
    K.over(frame, K.blur(fore, look['foreground']['blur'] * sc), -shift * DEPTH['fore'][2], 0)
    near_motes = ST.motes(look, H, W, np.random.default_rng(4), 14, 3 * sc, 4 * sc) * 1.6
    near_motes *= (1.0 - char_mask(H, W, (hero_box, crawler_box), sc))[..., None]  # no halo on a character
    K.add(frame, near_motes)
    frame = post(frame, look, sc, grain)
    metrics = {'hero': ST.value_contrast(frame, hero_box), 'crawler': ST.value_contrast(frame, crawler_box)}
    return frame, metrics, hero_box


def post(frame, look, sc, grain=True):
    g = look['grade']
    frame[..., 3] = 1.0
    frame = K.bloom(frame, g['bloom_at'], 14 * sc, g['bloom'])
    frame = K.grade(frame, g['exposure'] + DARK['exposure'], g['contrast'], 0.42, g['saturation'], g['lift'],
                    g['gain'])
    frame = K.vignette(frame, DARK['vignette'])
    if grain:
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


# The world moment ---------------------------------------------------------------------------------

FPS = 12
MOMENT_FRAMES = 150
SAY = '...What was that?'


def ease(a, b, t):
    x = min(1.0, max(0.0, (t - a) / (b - a)))
    return x * x * (3 - 2 * x)


def glow_dot(frame, x, y, r, strength, color=EYE):
    """A small light seen through fog: a tight core and a wide soft halo (additive)."""
    H, W = frame.shape[:2]
    d = K.radial(H, W, x, y, 1.0)
    g = np.exp(-(d / r) ** 2) * strength + np.exp(-(d / (r * 6)) ** 2) * strength * 0.22
    K.add(frame, g[..., None] * K.hexrgb(color))


def firefly(t, k, base, sc):
    """Where light k drifts at time t (s): slow wandering loops with a quick buzz on top, like insects."""
    rng = np.random.default_rng(40 + k)
    ph, fr = rng.uniform(0, math.tau, 7), rng.uniform(0.35, 1.0, 5)
    x = base[0] + sc * (70 * math.sin(fr[0] * t + ph[0]) + 26 * math.sin(fr[1] * 2.4 * t + ph[1])
                        + 5 * math.sin(8.0 * t + ph[2]))
    y = base[1] + sc * (28 * math.sin(fr[2] * t + ph[3]) + 12 * math.sin(fr[3] * 2.2 * t + ph[4])
                        + 4 * math.sin(9.5 * t + ph[5]))
    return x, y, 0.55 + 0.45 * abs(math.sin(2.6 * t + ph[6]))


def lights_insert(anchors, sc, i=None, titan_img=None, dx=0.0, alpha=0.0, pose=0, shift=0.0):
    """Draws, right after the 'mid' layer (so the crash site and the near cliffs stay in front, and the
    mist sheets fog it): the titan's silhouette (heavily fogged, `alpha` of it) and the two lights.
    Without `i` (the still frame and the pan) only the two lights, faint, drifting far away."""
    eyes = anchors['titan_eyes'][pose]
    rest = anchors['titan_eyes'][0]
    centre = ((rest[0][0] + rest[1][0]) / 2, (rest[0][1] + rest[1][1]) / 2)

    def draw(frame, name):
        if name != 'mid':
            return
        ox = -shift * DEPTH['mid'][2]
        if titan_img is not None and alpha > 0:
            t_img = titan_img.copy()
            K.fog(t_img, DEPTH['mid'][0], 0.28)  # a dark shape against the pale haze, nothing more
            K.over(frame, t_img * alpha, dx + ox, 0)
        if i is None:  # the still: two faint lights, far off (players who look may wonder)
            for k in range(2):
                x, y, b = firefly(3.0 + 1.7 * k, k, centre, sc)
                glow_dot(frame, x + ox, y, 1.6 * sc, 0.55 * b)
            return
        t = i / FPS
        lock = ease(34, 46, i)
        for k in range(2):
            fx, fy, b = firefly(t, k, centre, sc)
            ex, ey = eyes[k][0] + dx, eyes[k][1]
            x, y = fx + (ex - fx) * lock, fy + (ey - fy) * lock
            strength = (0.7 * b) * (1 - lock) + lock * (1.0 + 0.6 * math.exp(-((i - 47) / 3.0) ** 2))
            strength *= 1.0 - ease(72, 80, i)  # gone with it into the fog
            glow_dot(frame, x + ox, y, 2.2 * sc, strength)
    return draw


def letterbox(frame, amount):
    H = frame.shape[0]
    h = int(round(0.12 * H * amount))
    if h > 0:
        frame[:h, :, :3] = 0.0
        frame[H - h:, :, :3] = 0.0
    return h


def zoom(frame, z, cx, cy):
    if z <= 1.0001:
        return frame
    H, W = frame.shape[:2]
    w, h = W / z, H / z
    x0 = min(max(0.0, cx - w / 2), W - w)
    y0 = min(max(0.0, cy - h / 2), H - h)
    crop = frame[int(y0):int(y0 + h), int(x0):int(x0 + w)]
    img = Image.fromarray((np.clip(crop[..., :3], 0, 1) * 255 + 0.5).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    out = frame.copy()
    out[..., :3] = np.asarray(img, np.float32) / 255.0
    return out


DIALOGUE_BOX = os.path.join(ROOT, 'docs', 'art', 'dialogue', 'box-E.png')  # the owner's pick (dialogue.py)
_BOX_CACHE = {}


def _box(w):
    if w not in _BOX_CACHE:
        img = Image.open(DIALOGUE_BOX).convert('RGBA')
        _BOX_CACHE[w] = img.resize((w, int(w * img.height / img.width)), Image.LANCZOS)
    return _BOX_CACHE[w]


def dialogue(frame, text, alpha, sc, bottom):
    """Kes's thought box, the owner's pick: the obsidian shard (2.5D, design E) low in the frame, his name in
    spaced Lineal Thin, the line typed in Compagnon Light (public/fonts)."""
    if alpha <= 0:
        return
    from PIL import ImageDraw, ImageFont
    H, W = frame.shape[:2]
    w = int(0.4 * W)
    box = _box(w).copy()
    bw, bh = box.size
    d = ImageDraw.Draw(box)
    fonts = os.path.join(ROOT, 'public', 'fonts')
    d.text((bw * 0.17, bh * 0.34), 'K  E  S', font=ImageFont.truetype(os.path.join(fonts, 'lineal', 'Lineal-Thin.ttf'),
                                                                       max(8, int(bh * 0.093))),
           fill=(132, 222, 208, 255), anchor='lm')
    if text:
        d.text((bw * 0.17, bh * 0.6), text, font=ImageFont.truetype(
            os.path.join(fonts, 'compagnon', 'Compagnon-Light.otf'), max(10, int(bh * 0.147))),
            fill=(226, 240, 238, 255), anchor='lm')
    a = np.asarray(box, np.float32) / 255.0
    a[..., :3] *= a[..., 3:4]
    K.over(frame, a * alpha, (W - bw) // 2, H - bottom - bh - int(0.02 * H))


def kes_frame(paths, i):
    """Which Kes sprite plays at frame i: idle breathing, then the look back and ahead, then idle."""
    looks = ((86, 89, 'look_l1'), (89, 99, 'look_l2'), (99, 102, 'look_l1'), (104, 107, 'look_r1'),
             (107, 115, 'look_r2'), (115, 118, 'look_r1'))
    for a, b, name in looks:
        if a <= i < b:
            return K.load(paths[name])
    return K.load(paths[f'idle_{i % IDLE_FRAMES:02d}'])


def world_moment(paths, anchors, scale):
    """The world moment, frame by frame: two lights drift in the distant fog; they glide together and lock
    as eyes; letterbox in, HUD out; a dark silhouette shows faintly around them, then strides fast through
    the fog while the world shakes, and is gone; the camera eases in on Kes, he looks back over his
    shoulder and then ahead; '...What was that?' types in; the camera eases back, the bars and the HUD
    return, play resumes. Same layers as the still, so it is what the engine will show (Step 12 wires it)."""
    look = LOOKS[LOOK]
    sc = scale
    W, H = int(stage.FRAME_W * sc), int(stage.FRAME_H * sc)
    titans = [K.load(paths[f'titan_{k}']) for k in range(TITAN_POSES)]
    rng = np.random.default_rng(77)
    hx, hy = anchors['hero']
    frames = []
    for i in range(MOMENT_FRAMES):
        move = ease(54, 80, i)
        dx = (move ** 2) * 0.55 * W
        alpha = 0.88 * ease(46, 56, i) * (1.0 - ease(72, 80, i))
        pose = (i // 2) % TITAN_POSES if i >= 54 else 0
        timg = titans[pose]
        if 54 <= i < 80:  # motion blur: the thing moves fast
            timg = (titans[pose] + titans[(pose + 1) % TITAN_POSES]) * 0.5
        base = background(paths, anchors, sc, insert=lights_insert(anchors, sc, i, timg, dx, alpha, pose))
        f, _, _ = finish(base, paths, anchors, sc, 'dusk', hero=kes_frame(paths, i), grain=False)
        quake = 7.0 * sc * ease(54, 60, i) * (1.0 - ease(70, 84, i))
        if quake > 0.2:
            f = np.roll(f, (int(rng.normal(0, quake)), int(rng.normal(0, quake))), axis=(0, 1))
        z = 1.0 + 0.14 * ease(82, 94, i) * (1.0 - ease(128, 140, i))
        f = zoom(f, z, hx, hy - 60 * sc)
        hud = 1.0 - ease(34, 40, i) + ease(132, 140, i)
        if hud > 0:
            g = f.copy()
            ST.hud(g, look, sc)
            f = f * (1 - hud) + g * hud
        bottom = letterbox(f, ease(34, 44, i) * (1.0 - ease(128, 138, i)))
        typed = SAY[:int(len(SAY) * ease(103, 117, i) + 0.5)] if i >= 103 else ''
        dialogue(f, typed, ease(100, 103, i) * (1.0 - ease(126, 130, i)), sc, bottom)
        frames.append(np.clip(f, 0, 1))
    return frames


def save_video(frames, path, size):
    """An MP4 preview (smaller and smoother than a GIF), if ffmpeg is installed; returns the path or None."""
    import shutil
    import subprocess
    if not shutil.which('ffmpeg'):
        return None
    with tempfile.TemporaryDirectory() as d:
        for k, f in enumerate(frames):
            Image.fromarray((np.clip(f[..., :3], 0, 1) * 255 + 0.5).astype(np.uint8)).resize(size, Image.LANCZOS).save(
                os.path.join(d, f'{k:04d}.png'))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', os.path.join(d, '%04d.png'),
                        '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-movflags',
                        '+faststart', path], check=True)
    return path


MOMENT_KEYS = ((20, 'two lights drift in the fog'), (44, 'they lock: eyes'), (62, 'it moves; the world shakes'),
               (76, 'gone into the fog'), (110, '"...What was that?"'), (146, 'control returns'))


def moment_strip(frames, W=1920):
    n = len(MOMENT_KEYS)
    cell = (W - 20) // n
    ch = int(cell * 9 / 16)
    row = K.solid(ch + 64, W, K.hexrgb('#0B0D0F'))
    for k, (i, label) in enumerate(MOMENT_KEYS):
        im = K.resize(frames[i], cell / frames[i].shape[1])
        K.over(row, im, 10 + k * cell, 10)
        K.text(row, (14 + k * cell, ch + 46), label, size=18, color='#C9CDC9', weight=400)
    return row


# Board and outputs --------------------------------------------------------------------------------

CHANGES = [
    'The walking giant is gone. Two faint yellow lights drift far off in the fog (the still shows only those).',
    'World moment: the lights lock together as eyes; a dark shape strides fast through the fog, the world shakes;',
    'it is gone. The camera eases in, Kes looks back, then ahead: "...What was that?" Then play resumes.',
    'The monster is a new Blender model: a hunched titan about 60 m tall, only ever a silhouette in the fog.',
    'Kept from v4: real rock, nine foggy depth layers, the athletic dusk Kes, the crystal burst, the parallax pan.',
    'In the game (Step 12): letterbox in, HUD out, controls off, then everything comes back as it was.',
]


def title_bar(W, text, size=26):
    return K.text(K.solid(60, W, K.hexrgb('#0B0D0F')), (56, 16), text, size=size, color='#F2F2EE', weight=600,
                  tracking=1.5)


def board(frame, crops, keys, closeups, strip, mstrip, gray, metrics, path):
    W = 1920
    head = K.solid(150 + 34 * len(CHANGES), W, K.hexrgb('#0B0D0F'))
    K.text(head, (56, 64), 'COSMIC DRIFT  ·  ART & UI B  ·  STEP 2 CRAFT PASS v5  ·  LOOK B "EMBER DARK"', size=40,
           color='#F2F2EE', weight=600, tracking=2)
    K.text(head, (56, 112), 'v4 approved; the giant replaced by the world moment (eyes in the fog, then "...What was that?").',
           size=24,
           color='#B9BDBA', weight=400)
    for i, line in enumerate(CHANGES):
        K.text(head, (76, 158 + 34 * i), '·  ' + line, size=22, color='#D6D9D5', weight=400)
    blocks = [head, frame]
    row = K.solid(470, W, K.hexrgb('#0B0D0F'))
    for i, (img, label) in enumerate(crops):
        K.over(row, LL.panel(img, 940, 450, label, sub='the ledge, zoom ×2'), 20 + i * 950, 10)
    blocks += [title_bar(W, 'THE PLATFORM UP CLOSE'), row]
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
    blocks += [title_bar(W, 'WORLD MOMENT  (world-moment.mp4 / .gif: the thing in the fog, then "...What was that?")'),
               mstrip]
    blocks += [title_bar(W, 'CRYSTAL BURST  (dim flicker, cracks glow, the tip blows off, it stays broken)'), strip]
    row = K.solid(450, W, K.hexrgb('#0B0D0F'))
    K.over(row, K.resize(gray, 760 / gray.shape[1]), 20, 10)
    K.text(row, (32, 30), 'grayscale (readability)', size=18, color='#FFFFFF', alpha=0.85)
    hm, cm = metrics['hero'], metrics['crawler']
    note = [f'Readability (brightness): Kes {hm[0]:.2f} vs background {hm[1]:.2f}; Crawler {cm[0]:.2f} vs {cm[1]:.2f}.',
            'Kes reads warm on cool and by value, without any outline; the Crawler by its red eye.',
            'Front rocks fade to half where they cross a character; none hides a landing or a pickup.',
            'In the folder: parallax.gif, kes-idle.gif (idle at game size), crystal-burst.gif.',
            'In the game it is all live, never a loop: mites crawl in bursts, crystals flicker on their',
            'own timers, the giant drifts by rarely, smoke rises (engine proof, Step 3).']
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
        keys, report = {}, {}
        base = background(paths, anchors, scale, insert=lights_insert(anchors, scale))
        frame, metrics, box = finish(base, paths, anchors, scale, 'dusk')
        clean = frame.copy()
        ST.hud(frame, LOOKS[LOOK], scale)
        report['frame'] = {'hero_luma_vs_surround': metrics['hero'], 'crawler_luma_vs_surround': metrics['crawler']}
        for scheme in SCHEMES:
            f2, m2, b2 = finish(base, paths, anchors, scale, scheme)
            report['kes_' + scheme] = m2['hero']
            cx, cy = b2[0] + b2[2] / 2, b2[1] + b2[3] / 2
            keys[scheme] = K.resize(LL.crop(f2, cx + 24 * scale, cy - 4 * scale, int(196 * scale), int(124 * scale)),
                                    3.0 / scale)
        K.save(frame, os.path.join(out, 'craft.jpg'), quality=92)
        gray = K.gray(clean)
        K.save(gray, os.path.join(out, 'craft-gray.jpg'), quality=85)
        hx, hy = anchors['hero']
        box_ = (hx - 170 * scale, hy + 40 * scale, int(460 * scale), int(215 * scale))
        crops = [(K.resize(LL.crop(clean, *box_), 2.0 / scale), 'Now: crisp strata, fractures, chipped edge')]
        if os.path.exists(B1A):
            old = K.load(B1A)
            if abs(old.shape[1] - clean.shape[1]) > 1:
                old = K.resize(old, clean.shape[1] / old.shape[1])
            crops.append((K.resize(LL.crop(old, *box_), 2.0 / scale), 'Before: B1a (gravel, cracks on the face)'))
        main_base, main_metrics = base, metrics
        # The idle loop at game size, in the scene, zoomed x2 for viewing.
        idle = []
        hx, hy = anchors['hero']
        for i in range(IDLE_FRAMES):
            f, _, _ = finish(main_base, paths, anchors, scale, 'dusk', hero=K.load(paths[f'idle_{i:02d}']))
            idle.append(LL.crop(f, hx + 10 * scale, hy - 60 * scale, int(400 * scale), int(250 * scale)))
        save_gif(idle, os.path.join(out, 'kes-idle.gif'), [83] * IDLE_FRAMES, size=(720, 450), colors=128)
        # A slow camera pan, back and forth: every layer moves at its own parallax speed (the engine's layers).
        pan, amp = [], 90 * scale
        W_ = int(stage.FRAME_W * scale)
        cw = int(W_ - 2 * (amp * DEPTH['fore'][2] + 12 * scale))
        ch = int(cw * 9 / 16)
        for i in range(PAN_FRAMES):
            sh = amp * math.sin(math.tau * i / PAN_FRAMES)
            b = background(paths, anchors, scale, shift=sh, insert=lights_insert(anchors, scale, shift=sh))
            f, _, _ = finish(b, paths, anchors, scale, 'dusk', shift=sh, grain=False)  # grain defeats GIF compression
            H_ = f.shape[0]
            pan.append(f[(H_ - ch) // 2:(H_ - ch) // 2 + ch, (W_ - cw) // 2:(W_ - cw) // 2 + cw])
        save_gif(pan, os.path.join(out, 'parallax.gif'), [66] * PAN_FRAMES, size=(720, 405), colors=128)
        bursts = burst_frames(paths, anchors, scale)
        durations = [400, 120, 160, 200, 120, 70, 70, 90, 1400]
        save_gif(bursts, os.path.join(out, 'crystal-burst.gif'), durations, size=(420, 420))
        strip = burst_strip(bursts)
        moment = world_moment(paths, anchors, scale)
        save_gif(moment, os.path.join(out, 'world-moment.gif'), [1000 // FPS] * len(moment), size=(480, 270),
                 colors=128)
        save_video(moment, os.path.join(out, 'world-moment.mp4'), (1280, 720))
        mstrip = moment_strip(moment)
        closeups = [(K.load(paths['kes_front']), 'Kes · front ¾ (shoulders)'),
                    (K.load(paths['kes_side']), 'Kes · game angle'), (K.load(paths['kes_back']), 'Kes · back ¾')]
        board(frame if not quick else K.resize(frame, 2.0), crops, keys, closeups, strip, mstrip, gray, main_metrics,
              os.path.join(out, 'board.jpg'))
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
