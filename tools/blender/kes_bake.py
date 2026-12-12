"""Kes, the boy (ROADMAP Step 5): builds his rig in Blender and renders it.

    python3 -I tools/blender/kes_bake.py spike [REPORT_DIR] [--samples N]  # clips -> atlas -> game files
    python3 -I tools/blender/kes_bake.py preview OUT_DIR [--samples N]   # turnaround, head and pod stills
    python3 -I tools/blender/kes_bake.py poses OUT_DIR                   # stress poses for the skin and IK
    python3 -I tools/blender/kes_bake.py clips OUT_DIR [--clips a,b]     # contact sheets of the clips
    python3 -I tools/blender/kes_bake.py gltf [WORK_DIR]                 # the 3D renderer's Kes (Step 5R1)

`spike` writes public/assets/global/char_kes.webp (1x) and char_kes_2x.webp (2x), the frame table
src/render/world/kes/kesAtlas.json, and the manifest entry. Needs the `bpy` wheel and Pillow. Everything is
built from code (tools/blender/kes/), so nothing binary but the baked pages is committed.

`gltf` writes public/assets3d/char_kes.glb (mesh, skin, one albedo texture, the idle, run and climb clips) and
its numbers in src/render3d/kes3d.json, for the real-time 3D renderer (docs/RENDER_3D_PLAN.md).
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


def preview(out, samples):
    import bpy  # noqa: F401 -- since bpy 5.3, `bmesh` and `mathutils` only import after bpy
    from studio import stage
    from kes import rig, scene

    kes = scene.build(samples)
    arm = kes.arm
    cam = stage.ortho_camera('cam_preview', (0.0, 0.0, 0.74), 1.62, (420, 560))
    os.makedirs(out, exist_ok=True)
    paths = []
    for name, yaw in (('side', 0), ('cheat', -12), ('three_quarter', -45), ('front', -90), ('back', 90)):
        rig.reset_pose(arm)
        arm.pose.bones['root'].rotation_euler = (0, 0, math.radians(yaw))
        bpy.context.view_layer.update()
        paths.append(scene.render(cam, os.path.join(out, f'turn_{name}.png')))
    head_cam = stage.ortho_camera('cam_head', (0.02, 0.0, 1.24), 0.36, (360, 360))
    heads = []
    for name, yaw in (('side', 0), ('cheat', -12), ('three_quarter', -40), ('front', -90)):
        rig.reset_pose(arm)
        arm.pose.bones['root'].rotation_euler = (0, 0, math.radians(yaw))
        bpy.context.view_layer.update()
        heads.append(scene.render(head_cam, os.path.join(out, f'head_{name}.png')))
    sheet(heads, os.path.join(out, 'heads.png'))
    rig.reset_pose(arm)
    kes.show_pod(True)
    arm.pose.bones['root'].rotation_euler = (0, 0, math.radians(-30))
    bpy.context.view_layer.update()
    paths.append(scene.render(cam, os.path.join(out, 'pod.png'), layers=('kes', 'kes_pod')))
    kes.show_pod(False)
    rig.reset_pose(arm)
    sheet(paths, os.path.join(out, 'turnaround.png'))
    return paths


def pose_sheet(out, samples):
    import bpy  # noqa: F401
    from studio import stage
    from kes import poses, rig, scene

    kes = scene.build(samples)
    cam = stage.ortho_camera('cam_pose', (0.15, 0.0, 0.95), 2.1, (420, 630))
    os.makedirs(out, exist_ok=True)
    paths = []
    for name, fn in poses.POSES.items():
        fn(kes.arm)
        rig.update()
        paths.append(scene.render(cam, os.path.join(out, f'pose_{name}.png')))
    sheet(paths, os.path.join(out, 'poses.png'))
    return paths


GLOBAL = os.path.join(ROOT, 'public', 'assets', 'global')
TABLE = os.path.join(ROOT, 'src', 'render', 'world', 'kes', 'kesAtlas.json')
CLIP_ORDER = ('idle', 'run', 'climb')


def spike(samples, report_dir=None):
    """Renders the spike's clips at 2x, packs the 2x and 1x atlases, writes the game files and a report."""
    import bpy  # noqa: F401
    from PIL import Image
    from studio import atlas
    from kes import clips, scene, sprites

    t0 = time.time()
    kes = scene.build(samples)
    build_s = time.time() - t0
    frames2, frames1, render_s = [], [], {}
    with tempfile.TemporaryDirectory() as tmp:
        for name in CLIP_ORDER:
            t1 = time.time()
            for i, (path, (ax, ay)) in enumerate(sprites.render_clip(kes, name, tmp, samples)):
                with Image.open(path) as im:
                    im = im.convert('RGBA')
                frames2.append((f'{name}/{i}', im, (ax, ay)))
                frames1.append((f'{name}/{i}', atlas.half(im), (ax // 2, ay // 2)))
            render_s[name] = round(time.time() - t1, 1)
    pages2, table2 = atlas.build(frames2, pad=2, align=2)
    pages1, table1 = atlas.build(frames1, pad=2, align=1)
    if len(pages1) != 1 or len(pages2) != 1:
        raise RuntimeError(f'the spike expects one page per density, got {len(pages1)} and {len(pages2)}')
    # Lossless WebP, like the rest of the baked art: a quarter to a third smaller than PNG. Not `exact`: the
    # colour under fully transparent pixels may change, which Phaser's premultiplied upload discards anyway.
    files = {1: os.path.join(GLOBAL, 'char_kes.webp'), 2: os.path.join(GLOBAL, 'char_kes_2x.webp')}
    for page, path in ((pages1[0], files[1]), (pages2[0], files[2])):
        page.save(path, 'WEBP', lossless=True, method=6)
    clip_table = {}
    for name in CLIP_ORDER:
        c = clips.CLIPS[name]
        clip_table[name] = {'frames': c['frames'], 'fps': c['fps'], 'loop': c['loop'], 'travel': list(c['travel']),
                            'events': {str(k): v for k, v in sorted(c['events'].items())}}
    densities = {}
    for d, page, table in ((1, pages1[0], table1), (2, pages2[0], table2)):
        densities[str(d)] = {'pxPerUnit': d, 'frames': atlas.rows(table), 'pages': [
            {'file': f'global/{os.path.basename(files[d])}', 'width': page.width, 'height': page.height}]}
    data = {'schemaVersion': 1, 'key': 'char_kes', 'unitsPerMetre': clips.P.U_PER_M,
            'frameFields': list(atlas.FRAME_FIELDS), 'clips': clip_table, 'densities': densities}
    os.makedirs(os.path.dirname(TABLE), exist_ok=True)
    atlas.write_json(TABLE, data)
    manifest_entry(files)
    report = {'buildSeconds': round(build_s, 1), 'renderSeconds': render_s, 'samples': samples,
              'frames': len(frames2), 'atlas1x': atlas.stats(pages1, table1), 'atlas2x': atlas.stats(pages2, table2),
              'bytes': {d: os.path.getsize(f) for d, f in files.items()}}
    if report_dir:
        os.makedirs(report_dir, exist_ok=True)
        for d, page in ((1, pages1[0]), (2, pages2[0])):  # the other encodings, for the size comparison
            for q, ext, kw in (('png', 'png', {'optimize': True}), ('q90', 'webp', {'quality': 90, 'method': 6}),
                               ('q80', 'webp', {'quality': 80, 'method': 6})):
                path = os.path.join(report_dir, f'char_kes_{d}x_{q}.{ext}')
                page.save(path, **kw)
                report['bytes'][f'{d}x_{q}'] = os.path.getsize(path)
        with open(os.path.join(report_dir, 'spike_report.json'), 'w') as f:
            json.dump(report, f, indent=1)
    return report


def manifest_entry(files):
    """Adds or updates the `char_kes` entry: one image per density (1x first, the fallback)."""
    from PIL import Image
    from studio import atlas
    path = os.path.join(ROOT, 'public', 'assets', 'ASSET_MANIFEST.json')
    with open(path) as f:
        manifest = json.load(f)
    entry = next((e for e in manifest['entries'] if e['key'] == 'char_kes'), None)
    if entry is None:
        entry = {'key': 'char_kes', 'scope': 'global', 'kind': 'image', 'source': 'custom', 'required': True}
        manifest['entries'].append(entry)
    out = []
    for density in (1, 2):
        with Image.open(files[density]) as im:
            w, h = im.size
        out.append({'path': f'global/{os.path.basename(files[density])}', 'sha256': atlas.digest(files[density]),
                    'density': density, 'width': w, 'height': h})
    entry['files'] = out
    atlas.write_json(path, manifest)


def debug_ledge(face_x, top):
    """A plain block for the review sheets only: the wall face and the ledge top the climb is authored on."""
    import bpy
    from studio import mats
    mesh = bpy.data.meshes.new('debug_ledge')
    x0, x1, y0, y1, z0, z1 = face_x, face_x + 1.2, -0.6, 0.6, -0.2, top
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    mesh.from_pydata(v, [], f)
    obj = bpy.data.objects.new('debug_ledge', mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.materials.append(mats.surface('debug_rock', '#3A4146', rough=0.9))
    return obj


def clip_sheet(out, samples, names):
    """Contact sheets of the clips (every frame, side camera, a fixed window per clip) for checking motion."""
    import bpy  # noqa: F401
    from studio import stage
    from kes import clips, scene

    scene.build(samples)
    arm = bpy.data.objects['kes_rig']
    os.makedirs(out, exist_ok=True)
    result = {}
    for name in names:
        clip = clips.CLIPS[name]
        x0, x1, z0, z1 = clip['window']
        px_per_m = 100
        res = (int(round((x1 - x0) * px_per_m / 2)) * 2, int(round((z1 - z0) * px_per_m / 2)) * 2)
        cam = stage.ortho_camera(f'cam_{name}', ((x0 + x1) / 2, 0.0, (z0 + z1) / 2), z1 - z0, res)
        layers = ('kes',)
        if name == 'climb':
            layers = ('kes', 'kes_debug')
            ledge = debug_ledge(clips.LEDGE_FACE * clips.SCREEN, clips.LEDGE_TOP)
            stage.link(ledge, 'kes_debug')
        paths = []
        for i in range(clip['frames']):
            clips.apply(arm, clip['pose'](i))
            paths.append(scene.render(cam, os.path.join(out, name, f'{i:03d}.png'), layers=layers))
        result[name] = sheet(paths, os.path.join(out, f'{name}.png'), cols=8)
    return result


def sheet(paths, out, bg=(52, 60, 62), cols=None):
    from PIL import Image
    ims = [Image.open(p).convert('RGBA') for p in paths]
    w, h = ims[0].size
    cols = cols or len(ims)
    rows = (len(ims) + cols - 1) // cols
    board = Image.new('RGBA', (w * cols, h * rows), bg + (255,))
    for i, im in enumerate(ims):
        board.alpha_composite(im, ((i % cols) * w, (i // cols) * h))
    board.convert('RGB').save(out)
    return out


GLB = os.path.join(ROOT, 'public', 'assets3d', 'char_kes.glb')
KES3D = os.path.join(ROOT, 'src', 'render3d', 'kes3d.json')


def gltf(work_dir):
    import bpy  # noqa: F401
    from kes import gltf as kes_gltf

    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    t0 = time.time()
    with tempfile.TemporaryDirectory() as tmp:
        meta = kes_gltf.export(GLB, KES3D, work_dir or tmp)
    meta['seconds'] = round(time.time() - t0, 1)
    meta['bytes'] = os.path.getsize(GLB)
    return meta


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['spike', 'preview', 'poses', 'clips', 'gltf'])
    ap.add_argument('--clips', default='idle,run,climb')
    ap.add_argument('out', nargs='?')
    ap.add_argument('--samples', type=int, default=None, help='Cycles samples (48 for the game files, else 32)')
    args = ap.parse_args(argv)
    if args.samples is None:
        args.samples = 48 if args.mode == 'spike' else 32
    if args.mode == 'spike':
        print(json.dumps(spike(args.samples, args.out), indent=1))
    elif args.mode == 'preview':
        print(preview(args.out, args.samples))
    elif args.mode == 'poses':
        print(pose_sheet(args.out, args.samples))
    elif args.mode == 'clips':
        print(clip_sheet(args.out, args.samples, args.clips.split(',')))
    elif args.mode == 'gltf':
        print(json.dumps(gltf(args.out), indent=1))


if __name__ == '__main__':
    main(sys.argv[1:])
