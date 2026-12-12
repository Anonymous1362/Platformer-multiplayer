"""The 3D set's lightmap (step 5R1, docs/RENDER_3D_PLAN.md §3 "Light and look"): Cycles bakes the light the
real-time renderer does not draw into the atlas the game's set builder packed.

    npm run art:set3d                                   # exports the gym's set, then bakes it
    python3 -I tools/blender/set3d_bake.py LEVEL_ID|SET_JSON [--samples N]

SET_JSON comes from tools/set3d/main.ts (a level id reads its default output, the temp folder's
cosmic-drift-set3d/<id>.json): the set exactly as the game builds it (src/render3d/SetBuilder.ts on the
level's track), its keys, and the light (src/render3d/light3d.json). The game draws the sun (the key light) and its
shadows in real time, so the lightmap holds only what it cannot: the sky's light with its bounce and occlusion, and
the sun's bounce. Two diffuse light bakes (no surface colour, so the game multiplies its own):

1. the sky alone, direct and indirect;
2. the sun alone, indirect only (its direct part is the real-time light).

Their sum, divided by `scale`, is stored sRGB-encoded in public/assets3d/<level>_lightmap.png, and the entry in
src/render3d/lightmaps.json records the keys and `scale`. The game multiplies by π·scale: Cycles' light pass is
irradiance over π, Three.js's lightmaps are irradiance.
"""

import argparse
import json
import os
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.dirname(os.path.dirname(HERE))
ASSETS3D = os.path.join(ROOT, 'public', 'assets3d')
INDEX = os.path.join(ROOT, 'src', 'render3d', 'lightmaps.json')


def lin(hex_color):
    """sRGB hex to linear RGB."""
    h = hex_color.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


def to_blender(x, y, z):
    """Three.js axes (+y up) to Blender's (+z up)."""
    return (x, -z, y)


def world_sky(bpy, light):
    """The game's sky (World3D `skyAt`): ground below the horizon, horizon to zenith above it."""
    sky = light['sky']
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    nt = world.node_tree
    nodes, links = nt.nodes, nt.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputWorld')
    bg = nodes.new('ShaderNodeBackground')
    coord = nodes.new('ShaderNodeTexCoord')
    sep = nodes.new('ShaderNodeSeparateXYZ')
    links.new(coord.outputs['Generated'], sep.inputs['Vector'])
    up = nodes.new('ShaderNodeMath')
    up.operation = 'MAXIMUM'
    up.inputs[1].default_value = 0.0
    links.new(sep.outputs['Z'], up.inputs[0])
    curve = nodes.new('ShaderNodeMath')
    curve.operation = 'POWER'
    curve.inputs[1].default_value = sky['exponent']
    links.new(up.outputs[0], curve.inputs[0])
    above = nodes.new('ShaderNodeMix')
    above.data_type = 'RGBA'
    above.inputs['A'].default_value = (*lin(sky['horizon']), 1.0)
    above.inputs['B'].default_value = (*lin(sky['zenith']), 1.0)
    links.new(curve.outputs[0], above.inputs['Factor'])
    is_up = nodes.new('ShaderNodeMath')
    is_up.operation = 'GREATER_THAN'
    is_up.inputs[1].default_value = 0.0
    links.new(sep.outputs['Z'], is_up.inputs[0])
    final = nodes.new('ShaderNodeMix')
    final.data_type = 'RGBA'
    final.inputs['A'].default_value = (*lin(sky['ground']), 1.0)
    links.new(above.outputs['Result'], final.inputs['B'])
    links.new(is_up.outputs[0], final.inputs['Factor'])
    links.new(final.outputs['Result'], bg.inputs['Color'])
    links.new(bg.outputs['Background'], out.inputs['Surface'])
    return world, bg


def material(bpy, name, color, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    if emit is not None:
        shader = nodes.new('ShaderNodeEmission')
        shader.inputs['Color'].default_value = (*lin(color), 1.0)
        shader.inputs['Strength'].default_value = emit
    else:
        shader = nodes.new('ShaderNodeBsdfDiffuse')
        shader.inputs['Color'].default_value = (*lin(color), 1.0)
    links.new(shader.outputs[0], out.inputs['Surface'])
    return m, shader


def mesh_object(bpy, name, data, mat):
    p, idx, uv = data['positions'], data['indices'], data['uv1']
    verts = [to_blender(p[i], p[i + 1], p[i + 2]) for i in range(0, len(p), 3)]
    faces = [(idx[i], idx[i + 1], idx[i + 2]) for i in range(0, len(idx), 3)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if uv is not None:
        layer = me.uv_layers.new(name='lightmap')
        for loop in me.loops:
            v = loop.vertex_index
            layer.data[loop.index].uv = (uv[v * 2], uv[v * 2 + 1])
    me.update()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def bake(bpy, objects, passes):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=4, margin_type='EXTEND', use_clear=True,
                        target='IMAGE_TEXTURES')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('set_json', help='a level id, or the JSON tools/set3d/main.ts wrote')
    ap.add_argument('--samples', type=int, default=256)
    args = ap.parse_args()
    import bpy
    import numpy as np
    from studio import atlas

    path = args.set_json
    if not path.endswith('.json'):
        path = os.path.join(tempfile.gettempdir(), 'cosmic-drift-set3d', f'{path}.json')
    with open(path) as f:
        data = json.load(f)
    light = data['light']
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3
    world, background = world_sky(bpy, light)
    scene.world = world

    sun_data = bpy.data.lights.new('sun', 'SUN')
    sun_data.energy = light['sun']['intensity']
    sun_data.color = lin(light['sun']['color'])
    sun_data.angle = 0.03
    sun = bpy.data.objects.new('sun', sun_data)
    scene.collection.objects.link(sun)
    from mathutils import Vector
    toward = Vector(to_blender(*light['sun']['towardSun'])).normalized()
    # A sun shines down its local -Z: point its +Z at the sun.
    sun.rotation_mode = 'QUATERNION'
    sun.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(toward)

    lm = data['lightmap']
    width, height = lm['width'], lm['height']
    target = bpy.data.images.new('lightmap', width, height, float_buffer=True, alpha=False)
    colors = light['materials']
    baked, lava = [], None
    for m in data['meshes']:
        name = m['material']
        if name == 'water':
            continue  # see-through: neither blocks nor bounces much
        if name == 'lava':
            mat, lava = material(bpy, name, colors[name], emit=1.0)
        else:
            mat, _ = material(bpy, name, colors[name])
        obj = mesh_object(bpy, name, m, mat)
        if m['lightmapped']:
            tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
            tex.image = target
            mat.node_tree.nodes.active = tex
            baked.append(obj)
    if not baked:
        raise SystemExit('nothing to bake: no lightmapped meshes')

    def pixels():
        buf = np.empty(width * height * 4, dtype=np.float32)
        target.pixels.foreach_get(buf)
        return buf.reshape(height, width, 4)[:, :, :3].copy()

    # 1. The sky alone: its direct light and its bounce.
    sun.hide_render = True
    bake(bpy, baked, {'DIRECT', 'INDIRECT'})
    sky_light = pixels()
    t_sky = time.time() - t0
    # 2. The sun alone, its bounce only; the lava's glow is already in the first bake.
    sun.hide_render = False
    background.inputs['Strength'].default_value = 0.0
    if lava is not None:
        lava.inputs['Strength'].default_value = 0.0
    bake(bpy, baked, {'INDIRECT'})
    bounce = pixels()
    total = sky_light + bounce

    covered = total.max(axis=2) > 0
    peak = float(np.percentile(total.max(axis=2)[covered], 99.8)) if covered.any() else 1.0
    scale = max(peak, 1e-4)
    stored = np.clip(total / scale, 0.0, 1.0)
    srgb = np.where(stored <= 0.0031308, stored * 12.92, 1.055 * np.power(stored, 1 / 2.4) - 0.055)

    out_img = bpy.data.images.new('lightmap_out', width, height, float_buffer=False, alpha=False)
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[:, :, :3] = srgb
    out_img.pixels.foreach_set(rgba.ravel())
    os.makedirs(ASSETS3D, exist_ok=True)
    file = f"{data['level']}_lightmap.png"
    out_img.filepath_raw = os.path.join(ASSETS3D, file)
    out_img.file_format = 'PNG'
    out_img.save()

    index = {'schemaVersion': 1, 'levels': {}}
    if os.path.exists(INDEX):
        with open(INDEX) as f:
            index = json.load(f)
    index['levels'][data['level']] = {
        'file': file,
        'setKey': data['setKey'],
        'setHash': data['setHash'],
        'lightHash': data['lightHash'],
        'scale': round(scale, 6),
        'width': width,
        'height': height,
        'samples': args.samples,
    }
    atlas.write_json(INDEX, index)
    seconds = time.time() - t0
    print(json.dumps({'file': file, 'bytes': os.path.getsize(os.path.join(ASSETS3D, file)), 'scale': scale,
                      'skySeconds': round(t_sky, 1), 'seconds': round(seconds, 1),
                      'covered': float(covered.mean())}))


if __name__ == '__main__':
    main()
