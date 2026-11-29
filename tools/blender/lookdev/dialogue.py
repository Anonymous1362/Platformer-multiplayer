"""Dialogue box designs (owner, 2026-11-29): three flat 2D boxes and three 2.5D boxes rendered in Blender,
each with the line from the world moment, set in the owner-approved custom fonts (public/fonts: Lineal
for text and names, Ouroboros for titles). The owner picks one; B2d builds it as a 9-slice texture with
the text drawn by the engine.

    python3 -I tools/blender/lookdev/dialogue.py           # -> docs/art/dialogue/board.jpg
    python3 -I tools/blender/lookdev/dialogue.py --quick   # few samples

2D: A "fog band" (no box: a soft dark band, Inside-style subtitles), B "cracked stone" (a chipped,
cracked tablet with a brown worn rim), C "ember frame" (a thin frame with notched corners and warm
accents). 2.5D: D "carved rock slab", E "obsidian shard" (dark crystal with faint veins inside), F
"torn hull plate" (a bent, riveted plate from the Lantern), each lit by the same star key as the world.
"""

import math
import os
import random
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import bpy  # noqa: E402  (bpy 5.3: bmesh and mathutils import only after bpy)
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter, ImageFont  # noqa: E402

from studio import comp as K, mats, shapes as S, stage  # noqa: E402
from studio.looks import LOOKS  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
OUT = os.path.join(ROOT, 'docs', 'art', 'dialogue')
FONTS = os.path.join(ROOT, 'public', 'fonts')
SAY, WHO = '...What was that?', 'KES'
BOX_W, BOX_H = 1300, 300  # px at 2x (the box is about 34% of a 1920 frame wide)


def font(name, size):
    path = {'thin': 'lineal/Lineal-Thin.ttf', 'light': 'lineal/Lineal-Light.ttf',
            'regular': 'lineal/Lineal-Regular.ttf', 'title': 'ouroboros/Ouroboros-Regular.otf',
            'say': 'compagnon/Compagnon-Light.otf'}[name]
    return ImageFont.truetype(os.path.join(FONTS, path), size)


# 2.5D boxes (Blender) -------------------------------------------------------------------------------

def slab(name, w, h, d, chip, relief, seed, layer, mat, bend=0.0, cut_corner=False):
    """A thick plate facing the camera (-y): a dense grid front and back, its outline chipped inward by
    ridged noise (a broken edge, not a clean rectangle), the front given relief; optional bend and a
    corner torn away."""
    nx, nz = 120, 28
    bm = bmesh.new()
    grid = {}
    for side, yy in (('f', -d / 2), ('b', d / 2)):
        for i in range(nx + 1):
            for j in range(nz + 1):
                u, v = i / nx - 0.5, j / nz - 0.5
                x, z = u * w, v * h
                edge = max(abs(u) * 2, abs(v) * 2) ** 8  # 1 at the rim
                n = S.fbm((x * 1.3, z * 1.3, seed), seed, 4, 1.0)
                pull = chip * edge * (0.5 + 0.5 * abs(n)) * (1.0 + 0.8 * (1 - abs(S.fbm((x * 3, z * 3, 0), seed + 2, 2,
                                                                                         1.0))))
                x -= math.copysign(pull, u) * (abs(u) * 2) ** 6
                z -= math.copysign(pull, v) * (abs(v) * 2) ** 6
                y = yy
                if side == 'f':
                    y -= relief * (S.fbm((x * 0.9, z * 0.9, 0), seed + 4, 4, 1.0) + 0.6 * (1 - abs(
                        S.fbm((x * 2.2, z * 2.2, 0), seed + 6, 3, 1.0))) ** 3)
                if bend:
                    y += bend * (u * 2) ** 2
                if cut_corner and u + v > 0.62:
                    z -= (u + v - 0.62) * h * 0.9
                grid[side, i, j] = bm.verts.new((x, y, z))
    for side in ('f', 'b'):
        for i in range(nx):
            for j in range(nz):
                q = [grid[side, i, j], grid[side, i + 1, j], grid[side, i + 1, j + 1], grid[side, i, j + 1]]
                bm.faces.new(q if side == 'b' else list(reversed(q)))
    ring = ([(i, 0) for i in range(nx)] + [(nx, j) for j in range(nz)] + [(i, nz) for i in range(nx, 0, -1)]
            + [(0, j) for j in range(nz, 0, -1)])
    for k in range(len(ring)):
        a, b = ring[k], ring[(k + 1) % len(ring)]
        bm.faces.new((grid['f', a[0], a[1]], grid['f', b[0], b[1]], grid['b', b[0], b[1]], grid['b', a[0], a[1]]))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return S.obj_from_bmesh(name, bm, mat, layer)


def render_boxes(tmp, samples):
    look = LOOKS['B']
    stage.new_scene(look, samples)
    rock = mats.rock('box_rock', '#221A15', '#33271F', '#4A3A2D', top_amount=0.0, crack=True, lichen=None)
    glass = mats.crystal_deep('box_obsidian', '#070D10', look['crystal']['glow'], 0.55, '#1C3A3A')
    hull = mats.hull('box_hull', '#3E4246', rough=0.5, metal=0.5, scorch='#120F0D')
    rivet = mats.surface('box_rivet', '#5A5F63', rough=0.35, metal=0.9, scale=40)
    slab('box_rock', 6.4, 1.5, 0.45, 0.22, 0.05, 3.0, 'box_d', rock)
    slab('box_obsidian', 6.4, 1.5, 0.3, 0.16, 0.0, 7.0, 'box_e', glass)
    plate = slab('box_hull', 6.4, 1.5, 0.08, 0.06, 0.0, 11.0, 'box_f', hull, bend=0.18, cut_corner=True)
    for k in range(12):  # rivets along the top and bottom rims
        x = -2.9 + 5.8 * (k % 6) / 5
        z = 0.6 if k < 6 else -0.6
        if x + z * 3.0 > 2.4 and z > 0:
            continue  # the torn corner
        S.ellipsoid(f'rivet{k}', (0.05, 0.03, 0.05), (x, -0.06 + 0.18 * (x / 3.2) ** 2, z), rivet, 'box_f', segments=10)
    plate['glow'] = 0.0
    obs = bpy.data.objects['box_obsidian']
    obs['glow'] = 0.28
    for layer in ('box_d', 'box_e', 'box_f'):  # a soft light from the viewer's side, so the faces read
        sun = bpy.data.lights.new(layer + '_front', 'SUN')
        sun.energy, sun.angle = 1.6, math.radians(35)
        sun.color = stage.lin('#D9D2C6')
        lamp = bpy.data.objects.new(layer + '_front', sun)
        stage.collection(layer).objects.link(lamp)
        lamp.rotation_euler = Vector((0.25, 0.85, -0.45)).normalized().to_track_quat('-Z', 'Y').to_euler()
    paths = {}
    for key, layer, obj in (('D', 'box_d', 'box_rock'), ('E', 'box_e', 'box_obsidian'), ('F', 'box_f', 'box_hull')):
        bpy.data.objects[obj].rotation_euler = (math.radians(14), 0, 0)  # tipped back: its thickness shows (2.5D)
        cam = stage.ortho_camera('cam_' + key, (0, 0, 0), 1.95, (BOX_W, BOX_H), 0.0)
        paths[key] = stage.render_layer(layer, cam, os.path.join(tmp, f'box_{key}.png'), 'rig_world')
    return paths


# 2D boxes (drawn) -----------------------------------------------------------------------------------

def rgba(img):
    return np.asarray(img, np.float32) / 255.0


def premul(a):
    a = a.copy()
    a[..., :3] *= a[..., 3:4]
    return a


def box_2d(kind, rng):
    W, H = BOX_W, BOX_H
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if kind == 'A':  # fog band: no box, a soft dark band and one fine warm line
        band = Image.new('L', (W, H), 0)
        ImageDraw.Draw(band).rectangle((80, 60, W - 80, H - 60), fill=210)
        band = band.filter(ImageFilter.GaussianBlur(46))
        img = Image.merge('RGBA', (Image.new('L', (W, H), 6), Image.new('L', (W, H), 9), Image.new('L', (W, H), 12),
                                   band))
        ImageDraw.Draw(img).line((W * 0.32, 88, W * 0.68, 88), fill=(255, 196, 120, 150), width=2)
        return premul(rgba(img))
    if kind == 'B':  # cracked stone tablet: chipped outline, rock grain, brown worn rim, cracks
        pts = []
        for k in range(140):
            t = k / 140
            if t < 0.25:
                x, y = 40 + (W - 80) * t / 0.25, 40
            elif t < 0.5:
                x, y = W - 40, 40 + (H - 80) * (t - 0.25) / 0.25
            elif t < 0.75:
                x, y = W - 40 - (W - 80) * (t - 0.5) / 0.25, H - 40
            else:
                x, y = 40, H - 40 - (H - 80) * (t - 0.75) / 0.25
            j = rng.uniform(0, 9) + (rng.uniform(8, 22) if rng.random() < 0.08 else 0)
            cx, cy = W / 2, H / 2
            vx, vy = cx - x, cy - y
            n = math.hypot(vx, vy)
            pts.append((x + vx / n * j, y + vy / n * j))
        d.polygon(pts, fill=(30, 24, 20, 240))
        grain = np.random.default_rng(5).normal(0, 1, (H // 3, W // 3)).astype(np.float32)
        g = Image.fromarray(np.uint8(np.clip(128 + grain * 26, 0, 255))).resize((W, H)).filter(ImageFilter.GaussianBlur(1))
        a = rgba(img)
        a[..., :3] *= (0.75 + 0.5 * rgba(g.convert('RGBA'))[..., :1])
        img = Image.fromarray(np.uint8(np.clip(a * 255, 0, 255)), 'RGBA')
        d = ImageDraw.Draw(img)
        d.line(pts + [pts[0]], fill=(112, 78, 52, 230), width=4)    # brown worn rim
        d.line([(x + 3, y + 3) for x, y in pts], fill=(8, 6, 5, 200), width=2)
        for _ in range(5):  # cracks running in from the rim
            k = rng.randrange(len(pts))
            x, y = pts[k]
            ang = math.atan2(H / 2 - y, W / 2 - x) + rng.uniform(-0.6, 0.6)
            seg = [(x, y)]
            for _ in range(rng.randint(3, 6)):
                ang += rng.uniform(-0.5, 0.5)
                x, y = x + math.cos(ang) * rng.uniform(14, 34), y + math.sin(ang) * rng.uniform(8, 20)
                seg.append((x, y))
            d.line(seg, fill=(8, 6, 5, 230), width=3)
            d.line([(px + 1, py + 2) for px, py in seg], fill=(120, 88, 60, 120), width=1)
        return premul(rgba(img))
    # C: ember frame: translucent dark fill, a thin double frame with notched corners, warm corner accents
    m, c = 46, 26
    poly = [(m + c, m), (W - m - c, m), (W - m, m + c), (W - m, H - m - c), (W - m - c, H - m), (m + c, H - m),
            (m, H - m - c), (m, m + c)]
    d.polygon(poly, fill=(8, 11, 14, 215))
    d.line(poly + [poly[0]], fill=(170, 150, 120, 200), width=2)
    inner = [(x + (12 if x < W / 2 else -12), y + (12 if y < H / 2 else -12)) for x, y in poly]
    d.line(inner + [inner[0]], fill=(90, 80, 66, 150), width=1)
    for (x, y), (sx, sy) in zip(((m + c, m), (W - m - c, m), (W - m - c, H - m), (m + c, H - m)),
                                ((1, 1), (-1, 1), (-1, -1), (1, -1))):
        d.line((x, y, x + sx * 70, y), fill=(255, 170, 90, 230), width=3)
    return premul(rgba(img))


# Composition ----------------------------------------------------------------------------------------

def place_text(img, kind, scale):
    """Name and line on the box (what the engine will draw with the bundled fonts)."""
    d = ImageDraw.Draw(img)
    W, H = img.size
    colours = {'A': ((214, 200, 178), (236, 232, 224)), 'B': ((190, 150, 112), (236, 228, 214)),
               'C': ((214, 168, 112), (232, 230, 224)), 'D': ((198, 160, 120), (240, 232, 218)),
               'E': ((132, 222, 208), (226, 240, 238)), 'F': ((210, 176, 130), (236, 232, 222))}
    who, say = colours[kind]
    f_who = font('thin' if kind in 'AE' else 'light', int(30 * scale))
    f_say = font('say', int(44 * scale))  # owner's pick: Compagnon Light, smaller than the first proposal
    spaced = '  '.join(WHO) if kind in 'ACE' else WHO
    if kind == 'A':
        d.text((W / 2, H * 0.31), spaced, font=f_who, fill=who, anchor='mm')
        d.text((W / 2, H * 0.6), SAY, font=f_say, fill=say, anchor='mm')
    else:
        x = W * (0.17 if kind in 'DEF' else 0.1)
        d.text((x, H * 0.33), spaced, font=f_who, fill=who, anchor='lm')
        d.text((x, H * 0.62), SAY, font=f_say, fill=say, anchor='lm')
    return img


def to_image(a):
    rgb = np.clip(a[..., :3] / np.maximum(a[..., 3:4], 1e-4), 0, 1)
    return Image.fromarray(np.uint8(np.concatenate([rgb, a[..., 3:4]], -1) * 255), 'RGBA')


def scene_cell(base, box, kind, w):
    """The box in context: a crop of the world-moment frame (letterbox on), the box low in the frame."""
    cell = base.copy()
    bw = int(w * 0.62)
    b = to_image(box).resize((bw, int(bw * BOX_H / BOX_W)), Image.LANCZOS)
    b = place_text(b, kind, bw / BOX_W)
    cell.alpha_composite(b, ((w - bw) // 2, cell.height - b.height - int(cell.height * 0.14)))
    return cell


def main(argv):
    quick = '--quick' in argv
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        paths = render_boxes(tmp, 16 if quick else 64)
        rng = random.Random(9)
        boxes = {k: box_2d(k, rng) for k in 'ABC'}
        for k in 'DEF':
            boxes[k] = K.load(paths[k])
        to_image(boxes['E']).save(os.path.join(OUT, 'box-E.png'))  # the chosen box, bare (B2d makes it a 9-slice)
        frame = Image.open(os.path.join(ROOT, 'docs', 'art', 'craft-pass', 'craft.jpg')).convert('RGBA')
        cw, ch = 900, 506
        base = frame.resize((cw, ch), Image.LANCZOS)
        bar = int(ch * 0.12)
        ImageDraw.Draw(base).rectangle((0, 0, cw, bar), fill=(0, 0, 0, 255))
        ImageDraw.Draw(base).rectangle((0, ch - bar, cw, ch), fill=(0, 0, 0, 255))
        labels = {'A': '2D · A  Fog band (no box, Inside-style)', 'B': '2D · B  Cracked stone, brown rim',
                  'C': '2D · C  Ember frame, notched corners', 'D': '2.5D · D  Carved rock slab (Blender)',
                  'E': '2.5D · E  Obsidian shard, faint veins (Blender)', 'F': '2.5D · F  Torn hull plate (Blender)'}
        W, row = 1920, 360
        board = Image.new('RGB', (W, 240 + 6 * row + 330), (11, 13, 15))
        d = ImageDraw.Draw(board)
        d.text((56, 50), 'COSMIC DRIFT  ·  DIALOGUE BOX DESIGNS  (chosen: E, obsidian shard; Compagnon Light)',
               font=font('regular', 40), fill=(242, 242, 238))
        d.text((56, 112), 'Fonts (custom, free for commercial use, OFL; Velvetyne): Compagnon Light for Kes\'s lines, Lineal for '
                          'names and ORRIN, Ouroboros for titles.', font=font('light', 24), fill=(185, 189, 186))
        d.text((56, 160), 'Left: the box up close. Right: in the scene. In the game the box is a texture and the engine '
                          'types the text in, letter by letter.', font=font('light', 24), fill=(185, 189, 186))
        for n, k in enumerate('ABCDEF'):
            y = 230 + n * row
            close = Image.new('RGBA', (BOX_W, BOX_H), (24, 30, 36, 255))
            close.alpha_composite(place_text(to_image(boxes[k]), k, 1.0))
            close = close.resize((1150, int(1150 * BOX_H / BOX_W)), Image.LANCZOS)
            board.paste(close.convert('RGB'), (40, y + 20))
            cell = scene_cell(base, boxes[k], k, cw).resize((620, int(620 * ch / cw)), Image.LANCZOS)
            board.paste(cell.convert('RGB'), (1240, y))
            d.text((40, y + 20 + close.height + 8), labels[k], font=font('light', 24), fill=(214, 217, 213))
        ty = 240 + 6 * row
        d.text((56, ty + 10), 'Title card font (Ouroboros):', font=font('light', 24), fill=(185, 189, 186))
        d.text((56, ty + 60), 'Chapter I  ·  The Garden', font=font('title', 72), fill=(236, 226, 206))
        d.text((1000, ty + 10), 'Text font (Lineal Thin, Light, Regular):', font=font('light', 24), fill=(185, 189, 186))
        for i, (wgt, line) in enumerate((('thin', 'ORRIN  ·  Signal found. Follow the light.'),
                                         ('light', '...What was that?'), ('regular', 'Hold to use the jetpack'))):
            d.text((1000, ty + 60 + i * 56), line, font=font(wgt, 40), fill=(232, 232, 226))
        board.save(os.path.join(OUT, 'board.jpg'), quality=88)
        for k in 'ABCDEF':
            scene_cell(base, boxes[k], k, cw).convert('RGB').save(os.path.join(OUT, f'box-{k}.jpg'), quality=90)
    print('ok', OUT)


if __name__ == '__main__':
    main(sys.argv[1:])
