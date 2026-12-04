"""Bakes Blender art into public/assets/global/. Usage: python3 -I tools/blender/bake.py [hero crawler shard kepler_b ...]

Needs the `bpy` wheel (pip install bpy). Prints a JSON summary with each sheet's pixel size. `kepler_b` is the look B
engine kit (Art & UI B step B1b; see tools/blender/kepler_b.py for its own flags).
"""

import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'public', 'assets', 'global')


def main(argv):
    import importlib
    import bpy  # noqa: F401 -- since bpy 5.3, `bmesh` and `mathutils` only import after bpy
    names = argv or ['hero', 'crawler', 'shard', 'kepler_b']
    summary = {}
    for name in names:
        module = importlib.import_module(name)
        with tempfile.TemporaryDirectory() as tmp:
            summary[name] = module.bake(OUT, tmp)
    refresh_manifest()
    print(json.dumps(summary, default=str))


# Baked keys (file in global/ as .png or .webp). Sheets also declare their frames.
BAKED = ['char_hero', 'char_hero_accent', 'enemy_crawler', 'pickup_shard']
KEPLER_B = ['terrain_front', 'terrain_top', 'terrain_under', 'terrain_side', 'bg_kepler_horizon', 'bg_kepler_far',
            'bg_kepler_mid_0', 'bg_kepler_mid_1', 'bg_kepler_near_0', 'bg_kepler_near_1', 'bg_kepler_wreck',
            'dec_crystal', 'dec_crystal_glow', 'fg_kepler', 'play_kepler_slice_0', 'play_kepler_slice_1',
            'play_kepler_slice_2']  # the slice's play plane: tools/blender/kepler_slice.py
FRAMES = {'dec_crystal': 4, 'dec_crystal_glow': 4, 'fg_kepler': 4}


def refresh_manifest():
    """Updates (or adds) the sha256 and pixel size of every baked file in the asset manifest."""
    import hashlib
    from PIL import Image
    path = os.path.join(ROOT, 'public', 'assets', 'ASSET_MANIFEST.json')
    with open(path) as f:
        manifest = json.load(f)
    entries = {e['key']: e for e in manifest['entries']}
    for key in BAKED + KEPLER_B:
        file = next((os.path.join(OUT, key + ext) for ext in ('.webp', '.png')
                     if os.path.exists(os.path.join(OUT, key + ext))), None)
        if file is None:
            continue
        with Image.open(file) as im:
            w, h = im.size
        with open(file, 'rb') as f:
            digest = hashlib.sha256(f.read()).hexdigest()
        entry = entries.get(key)
        if entry is None:
            entry = {'key': key, 'scope': 'global', 'kind': 'image', 'source': 'custom', 'required': True, 'files': []}
            manifest['entries'].append(entry)
            entries[key] = entry
        entry['source'] = 'custom'
        entry['files'] = [{'path': f'global/{os.path.basename(file)}', 'sha256': digest, 'width': w, 'height': h}]
        if key in FRAMES:
            entry['frames'] = {'count': FRAMES[key], 'fps': 1, 'loop': False}
    with open(path, 'w') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')


if __name__ == '__main__':
    main(sys.argv[1:])
