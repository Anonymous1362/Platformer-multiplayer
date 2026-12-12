"""Kes v2 as a skinned binary glTF (docs/RENDER_3D_PLAN.md §4), its other colourways and its manifest.

The game mesh (bake.game_mesh, with its vertex groups) is scaled so the top of his hair is exactly HEIGHT_M, parented
to the rest skeleton (rig.armature), given its two materials and written with Blender's glTF exporter:

- `kes2`: albedo (the default colourway), tangent-space normal map, occlusion-roughness-metal map;
- `kes2_orrin`: ORRIN's thin line on his right cuff, plain teal and emissive (the game can pulse it).

Textures are WebP inside the GLB (KTX2 waits for Step 5R4's encoder); the other colourways' albedos sit beside it
as WebP files the game swaps in. No tangents: Three.js derives the normal map's frame in the shader. No animations:
Step 5R3 brings them.
"""

import os

import bpy
import numpy as np

from . import body as B, config as C, paint, rig

GLB = 'char_kes_v2.glb'


def _ctx(ob, sel=None):
    sel = sel if sel is not None else [ob]
    bpy.context.view_layer.objects.active = ob
    return bpy.context.temp_override(active_object=ob, object=ob, selected_objects=sel,
                                     selected_editable_objects=sel)


def _apply_scale(ob, s):
    ob.scale = (s, s, s)
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        o.select_set(o == ob)
    with _ctx(ob):
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def _image(path, colour):
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    return img


def _gltf_output_group():
    """The node group Blender's glTF exporter reads ambient occlusion from."""
    ng = bpy.data.node_groups.get('glTF Material Output')
    if ng is None:
        ng = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        ng.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return ng


def body_material(paths, colourway):
    mat = bpy.data.materials.new('kes2')
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    albedo = nt.nodes.new('ShaderNodeTexImage')
    albedo.image = _image(paths[f'albedo_{colourway}'], True)
    nt.links.new(albedo.outputs['Color'], bsdf.inputs['Base Color'])
    orm = nt.nodes.new('ShaderNodeTexImage')
    orm.image = _image(paths['orm'], False)
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    out = nt.nodes.new('ShaderNodeGroup')
    out.node_tree = _gltf_output_group()
    nt.links.new(sep.outputs['Red'], out.inputs['Occlusion'])
    normal = nt.nodes.new('ShaderNodeTexImage')
    normal.image = _image(paths['normal'], False)
    nmap = nt.nodes.new('ShaderNodeNormalMap')
    nmap.space = 'TANGENT'
    nt.links.new(normal.outputs['Color'], nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


def orrin_material():
    mat = bpy.data.materials.new('kes2_orrin')
    mat.use_nodes = True
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    rgb = tuple(paint.hex_lin(C.SHARED['orrin']))
    bsdf.inputs['Base Color'].default_value = (*rgb, 1.0)
    bsdf.inputs['Emission Color'].default_value = (*rgb, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 1.0
    bsdf.inputs['Roughness'].default_value = 0.4
    return mat


def prepare(kes, lo, paths, colourway):
    """Scales the game mesh to his height, skins it to the skeleton, gives it its materials. Returns the armature."""
    arm = rig.armature(kes)
    co = np.empty(len(lo.data.vertices) * 3)
    lo.data.vertices.foreach_get('co', co)
    top = co.reshape(-1, 3)[:, 2].max()
    s = C.HEIGHT_M / top
    _apply_scale(lo, s)
    _apply_scale(arm, s)
    me = lo.data
    orrin = [i for i, m in enumerate(me.materials) if m.name.startswith('kes_orrin')]
    which = np.zeros(len(me.polygons), dtype=np.int64)
    me.polygons.foreach_get('material_index', which)
    me.materials.clear()
    me.materials.append(body_material(paths, colourway))
    me.materials.append(orrin_material())
    me.polygons.foreach_set('material_index', np.isin(which, orrin).astype(np.int64))
    lo.parent = arm
    md = lo.modifiers.new('rig', 'ARMATURE')
    md.object = arm
    return arm, s


def write_glb(arm, lo, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for o in bpy.context.scene.objects:
        o.select_set(o in (arm, lo))
    with _ctx(arm, [arm, lo]):
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
            export_skins=True, export_influence_nb=rig.INFLUENCES, export_def_bones=False,
            export_animations=False, export_rest_position_armature=True,
            export_materials='EXPORT', export_image_format='WEBP', export_image_quality=90,
            export_texcoords=True, export_normals=True, export_vertex_color='NONE',
            export_morph=False, export_cameras=False, export_lights=False, export_extras=False,
            export_leaf_bone=False)
    return path


def write_albedos(images, out_dir, skip):
    """The other colourways' albedos as WebP files beside the GLB (rows top-down, like the GLB's own)."""
    from PIL import Image
    files = {}
    for cw in C.COLOURWAYS:
        if cw == skip:
            continue
        a = np.clip(np.flipud(images[f'albedo_{cw}'][..., :3]) * 255.0 + 0.5, 0, 255).astype(np.uint8)
        name = f'char_kes_v2_{cw}.webp'
        Image.fromarray(a, 'RGB').save(os.path.join(out_dir, name), 'WEBP', quality=90, method=6)
        files[cw] = name
    return files


def manifest(kes, lo, scale, glb_bytes, albedo_files, default):
    me = lo.data
    me.calc_loop_triangles()
    parts = {}
    for p in kes.parts:
        parts[p.name] = int(sum(len(f) - 2 for f in p.faces))
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    return {
        'schemaVersion': 1,
        'file': GLB,
        'heightM': round(float(co[:, 2].max()), 4),
        'unitsPerMetre': 79,
        'triangles': len(me.loop_triangles),
        'vertices': len(me.vertices),
        'texture': C.TEXTURE,
        'influences': rig.INFLUENCES,
        'bones': B.bone_names(),
        'materials': ['kes2', 'kes2_orrin'],
        'colourways': [{'id': cw, 'name': spec['name'], 'top': spec['top'], 'trousers': spec['trousers'],
                        'albedo': None if cw == default else albedo_files[cw]}
                       for cw, spec in C.COLOURWAYS.items()],
        'defaultColourway': default,
        'partsTriangles': parts,
        'scaleApplied': round(float(scale), 6),
        'glbBytes': glb_bytes,
    }


__all__ = ['prepare', 'write_glb', 'write_albedos', 'manifest', 'GLB']
