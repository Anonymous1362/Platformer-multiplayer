"""Kes v2 (ROADMAP Step 5R2; docs/RENDER_3D_PLAN.md §4): builds him from MakeHuman's CC0 data and writes the game
files.

    python3 -I tools/blender/kes2_bake.py build [--work DIR] [--size 1024] [--reuse] [--previews DIR]  # game files
    python3 -I tools/blender/kes2_bake.py preview OUT_DIR [--work DIR] [--reuse]   # turnaround stills only

`build` fetches MakeHuman's CC0 data once (tools/blender/kes2/fetch.py; checksummed, into the ignored
assets_src/third_party/), builds his body, outfit, gear and hair (tools/blender/kes2/), bakes the high detail onto
the game mesh, paints three colourways, skins him to 35 bones and writes:

- public/assets3d/char_kes_v2.glb (mesh, skin, the default colourway's textures; no clips: Step 5R3);
- public/assets3d/char_kes_v2_<colourway>.webp (the other albedos);
- src/render3d/kes2.json (the numbers the game reads).

`--reuse` keeps the work folder's bakes (minutes of Cycles) when only the painting changed. Needs the `bpy` wheel,
numpy and Pillow; nothing else.
"""

import argparse
import json
import math
import os
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

ROOT = os.path.dirname(os.path.dirname(HERE))
ASSETS = os.path.join(ROOT, 'public', 'assets3d')
MANIFEST = os.path.join(ROOT, 'src', 'render3d', 'kes2.json')
DEFAULT = 'teal'


def _log(t0, msg):
    print(f'[{time.time() - t0:6.1f}s] {msg}', flush=True)


def make(work, size, reuse, t0):
    """Everything up to the painted textures; returns (kes, game mesh, images, texture paths)."""
    import bpy  # noqa: F401 -- since bpy 5.3, `bmesh` and `mathutils` only import after bpy
    import numpy as np
    from kes2 import assemble as A, bake as K, fetch, paint, rig

    fetch.all_packs()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kes = A.build()
    _log(t0, f'built {len(kes.parts)} parts, {A.triangles(kes.parts)} triangles')
    weights = rig.part_weights(kes)
    lo, owner = K.game_mesh(kes, weights=weights)
    _log(t0, 'game mesh unwrapped, packed and skinned')
    cache = os.path.join(work, f'bakes_{size}.npz')
    if reuse and os.path.exists(cache):
        data = np.load(cache)
        bakes = {k: data[k] for k in data.files}
        _log(t0, f'bakes reused from {cache}')
    else:
        his = K.high_objects(kes)
        _log(t0, f'high parts ready ({len(his)})')
        bakes = K.bake_set(lo, owner, his, size)
        np.savez_compressed(cache, **bakes)
        for ob, _i in his:
            bpy.data.objects.remove(ob)
        _log(t0, 'baked')
    owner_map = K.part_map(lo, owner, size)
    images = paint.textures(bakes, owner_map, kes)
    paths = paint.save(images, work)
    _log(t0, 'painted')
    return kes, lo, images, paths


def build(work, size, reuse, previews=None, samples=48):
    from kes2 import export as E
    from studio import atlas

    t0 = time.time()
    kes, lo, images, paths = make(work, size, reuse, t0)
    arm, scale = E.prepare(kes, lo, paths, DEFAULT)
    glb = E.write_glb(arm, lo, os.path.join(ASSETS, E.GLB))
    albedos = E.write_albedos(images, ASSETS, DEFAULT)
    meta = E.manifest(kes, lo, scale, os.path.getsize(glb), albedos, DEFAULT)
    atlas.write_json(MANIFEST, meta)
    _log(t0, f'wrote {glb} ({meta["glbBytes"]} bytes), {MANIFEST}')
    if previews:
        render_previews(previews, kes, lo, arm, paths, samples, t0)
    return meta


# -- previews -----------------------------------------------------------------------------------------------------

def _light(name, kind, energy, colour, rot, size=1.0):
    import bpy
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = colour
    if kind == 'SUN':
        data.angle = math.radians(size)
    else:
        data.shadow_soft_size = size
    ob = bpy.data.objects.new(name, data)
    ob.rotation_euler = [math.radians(a) for a in rot]
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _stage(samples):
    import bpy
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    world = bpy.data.worlds.new('preview')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.055, 0.066, 0.075, 1.0)
    bg.inputs['Strength'].default_value = 1.0
    sc.world = world
    _light('key', 'SUN', 3.2, (1.0, 0.93, 0.84), (52, 0, -38), 6)
    _light('fill', 'SUN', 0.7, (0.72, 0.82, 1.0), (70, 0, 60), 20)
    _light('rim', 'SUN', 2.6, (0.80, 0.92, 1.0), (62, 0, 160), 4)
    import bmesh  # noqa: F401
    me = bpy.data.meshes.new('floor')
    r = 3.0
    me.from_pydata([(-r, -r, 0), (r, -r, 0), (r, r, 0), (-r, r, 0)], [], [(0, 1, 2, 3)])
    floor = bpy.data.objects.new('floor', me)
    mat = bpy.data.materials.new('floor')
    mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.09, 0.10, 0.105, 1.0)
    mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    me.materials.append(mat)
    sc.collection.objects.link(floor)


def _camera(name, angle_deg, dist, height, target, lens=70.0, res=(640, 960)):
    import bpy
    from mathutils import Vector
    sc = bpy.context.scene
    cam = bpy.data.objects.get(name)
    if cam is None:
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        sc.collection.objects.link(cam)
    cam.data.lens = lens
    a = math.radians(angle_deg)
    pos = Vector((dist * math.sin(a), -dist * math.cos(a), height))
    cam.location = pos
    cam.rotation_euler = (Vector(target) - pos).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = res
    return cam


def _render(path):
    import bpy
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def _pose(arm, spec):
    """Rotates pose bones about their own axes (degrees, XYZ) for a skin check."""
    for name, rot in spec.items():
        pb = arm.pose.bones[name]
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = [math.radians(a) for a in rot]
    import bpy
    bpy.context.view_layer.update()


STRESS = {'thigh_L': (-38, 0, 0), 'shin_L': (55, 0, 0), 'thigh_R': (22, 0, 0), 'shin_R': (12, 0, 0),
          'upper_arm_L': (0, 0, 0), 'forearm_L': (0, 0, 0), 'head': (0, 0, 0), 'spine_02': (0, 0, 0)}


def render_previews(out, kes, lo, arm, paths, samples, t0):
    """Cycles stills of the game mesh as exported: a turnaround per colourway, the head, a stride."""
    import bpy
    from kes2 import config as C
    from PIL import Image

    os.makedirs(out, exist_ok=True)
    for coll in ('kes2_high', 'kes2_work', 'kes2_preview'):
        c = bpy.data.collections.get(coll)
        if c:
            for ob in list(c.objects):
                ob.hide_render = True
    _stage(samples)
    shots = []
    albedo_node = next(n for n in lo.data.materials[0].node_tree.nodes
                       if n.type == 'TEX_IMAGE' and n.image.colorspace_settings.name == 'sRGB')
    views = [('front', 0), ('q34', -38), ('side', -90), ('back', 180), ('q34b', 140)]
    for cw in C.COLOURWAYS:
        albedo_node.image = bpy.data.images.load(paths[f'albedo_{cw}'], check_existing=True)
        for name, ang in (views if cw == DEFAULT else views[:2]):
            _camera('cam', ang, 4.6, 0.78, (0, 0, 0.66))
            shots.append(_render(os.path.join(out, f'{cw}_{name}.png')))
        _log(t0, f'rendered {cw}')
    albedo_node.image = bpy.data.images.load(paths[f'albedo_{DEFAULT}'], check_existing=True)
    for name, ang in (('face', 0), ('face34', -35), ('faceside', -90), ('faceback', 160)):
        _camera('cam', ang, 1.25, 1.17, (0, -0.01, 1.15), lens=85, res=(640, 640))
        shots.append(_render(os.path.join(out, f'head_{name}.png')))
    _pose(arm, STRESS)
    _camera('cam', -60, 4.6, 0.78, (0, 0, 0.62))
    shots.append(_render(os.path.join(out, 'pose_stress.png')))
    _pose(arm, {name: (0, 0, 0) for name in STRESS})
    sheet = Image.new('RGB', (640 * 5, 960 * 2), (14, 17, 19))
    for i, name in enumerate(['front', 'q34', 'side', 'back', 'q34b']):
        sheet.paste(Image.open(os.path.join(out, f'{DEFAULT}_{name}.png')).convert('RGB'), (640 * i, 0))
    row2 = [f'{cw}_{v}' for cw in list(C.COLOURWAYS)[1:] for v in ('front', 'q34')] + ['pose_stress']
    for i, name in enumerate(row2):
        sheet.paste(Image.open(os.path.join(out, f'{name}.png')).convert('RGB'), (640 * i, 960))
    sheet.save(os.path.join(out, 'sheet.png'))
    _log(t0, 'previews done')
    return shots


def preview(out, work, reuse, samples=48):
    from kes2 import config as C, export as E

    t0 = time.time()
    kes, lo, _images, paths = make(work, C.TEXTURE, reuse, t0)
    arm, _scale = E.prepare(kes, lo, paths, DEFAULT)
    return render_previews(out, kes, lo, arm, paths, samples, t0)


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['build', 'preview'])
    ap.add_argument('out', nargs='?')
    ap.add_argument('--work', default=None, help='keeps the bakes and textures (default: a temporary folder)')
    ap.add_argument('--size', type=int, default=1024)
    ap.add_argument('--reuse', action='store_true', help="reuse the work folder's bakes")
    ap.add_argument('--samples', type=int, default=48)
    ap.add_argument('--previews', default=None, help='build: also render the turnaround stills here')
    args = ap.parse_args(argv)
    with tempfile.TemporaryDirectory() as tmp:
        work = args.work or tmp
        os.makedirs(work, exist_ok=True)
        if args.mode == 'build':
            print(json.dumps(build(work, args.size, args.reuse, args.previews, args.samples), indent=1))
        else:
            if not args.out:
                ap.error('preview needs OUT_DIR')
            print('\n'.join(preview(args.out, work, args.reuse, args.samples)))


if __name__ == '__main__':
    main(sys.argv[1:])
