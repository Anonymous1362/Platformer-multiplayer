"""Kes as a skinned glTF for the real-time 3D renderer (RENDER_3D_PLAN.md, Step 5R1 spike).

The Step 5a rig is a control rig: IK legs and arms, a look target, a centre of gravity, and clips written as pose
functions. The game needs a plain skeleton and plain keys, so this module:

1. builds Kes with the sprite-only tricks turned off (no camera-facing yaw, no darker far side);
2. bakes the body meshes at rest into one mesh (base level, decimated to a game budget) with one UV map;
3. bakes the procedural materials into one albedo texture, darkened a little by ambient occlusion;
4. copies the deform bones into a clean armature (`kes`, bone names with `_` for `.`);
5. keys each clip on it from the evaluated control rig, one action per clip;
6. writes a binary glTF and a small JSON of the numbers the game needs (clips, foot sizes).

Kes faces +X with his left at +Y in Blender; the exporter turns that into glTF's +Y up, so in the game he faces +X
with his left at -Z. Units stay metres at the Step 5a scale (74 u per metre); the game scales him to its world.
"""

import math
import os

import bpy
from . import clips, model, rig, scene

FPS = 24
TEXTURE = 1024
# Collapse ratios per part (base-level meshes): about 10k triangles in all, the Kes v2 budget's top end.
DECIMATE = {'liner': 0.8, 'head': 0.25, 'hair': 0.2, 'neck': 1.0, 'hands': 0.5, 'boots': 0.3, 'gear': 0.25}
CLIMB_SAMPLES = 33  # the simulation's climb takes 33 ticks: one key per tick, progress 0..1 inclusive
AO_STRENGTH = 0.45


def bone_name(name):
    return name.replace('.', '_')


def _no_cheats():
    """The sprite camera's tricks: Kes turned 12 degrees toward it, and his far side painted darker."""
    clips.CHEAT_YAW = 0.0
    clips.SCREEN = 1.0
    clips.RUN_TRAVEL = clips.RUN_SPEED
    clips.LEDGE_FACE = 20 * clips.U
    clips.CLIMB_END = 44 * clips.U
    clips.CLIMB_KEYS = None
    model._far = lambda g, col, amount=0.0: col  # noqa: ARG005 -- same signature as the original


def _ctx(obj, selected=None):
    sel = selected if selected is not None else [obj]
    return bpy.context.temp_override(active_object=obj, object=obj, selected_objects=sel,
                                     selected_editable_objects=sel)


def _rest_mesh(obj, ratio):
    """A new object with `obj`'s mesh at rest: no armature, no subdivision, decimated by `ratio`."""
    for md in obj.modifiers:
        md.show_viewport = md.type not in ('ARMATURE', 'SUBSURF')
        md.show_render = md.show_viewport
    if ratio < 1.0:
        dec = obj.modifiers.new('budget', 'DECIMATE')
        dec.decimate_type = 'COLLAPSE'
        dec.ratio = ratio
        dec.use_symmetry = True
        dec.symmetry_axis = 'Y'
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    out = bpy.data.objects.new(f'{obj.name}_game', mesh)
    for vg in obj.vertex_groups:
        if vg.name not in out.vertex_groups:
            out.vertex_groups.new(name=vg.name)
    bpy.context.scene.collection.objects.link(out)
    return out


def _join(objs):
    target = objs[0]
    with _ctx(target, objs):
        bpy.ops.object.join()
    target.name = 'kes_body'
    target.data.name = 'kes_body'
    for p in target.data.polygons:
        p.use_smooth = True
    return target


def _unwrap(obj):
    with _ctx(obj):
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.0,
                                 correct_aspect=True, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')


def _bake_target(obj, image):
    """Adds an image node, made active, to every material of `obj`: Cycles bakes into the active node."""
    nodes = []
    for slot in obj.material_slots:
        mat = slot.material
        tree = mat.node_tree
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        tree.nodes.active = node
        nodes.append((tree, node))
    return nodes


def _bake(obj, kind, image, samples, **kw):
    nodes = _bake_target(obj, image)
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.render.bake.margin = 8
    sc.render.bake.use_clear = True
    with _ctx(obj):
        bpy.ops.object.bake(type=kind, **kw)
    for tree, node in nodes:
        tree.nodes.remove(node)


def _albedo(obj, out_dir):
    """Base colour (no lighting) times a soft ambient occlusion, as one texture."""
    col = bpy.data.images.new('kes_albedo', TEXTURE, TEXTURE, alpha=False)
    ao = bpy.data.images.new('kes_ao', TEXTURE, TEXTURE, alpha=False, float_buffer=True)
    ao.colorspace_settings.name = 'Non-Color'
    _bake(obj, 'DIFFUSE', col, 4, pass_filter={'COLOR'})
    _bake(obj, 'AO', ao, 48)
    c = list(col.pixels)
    a = list(ao.pixels)
    for i in range(0, len(c), 4):
        k = 1.0 - AO_STRENGTH * (1.0 - a[i])
        c[i] *= k
        c[i + 1] *= k
        c[i + 2] *= k
    col.pixels = c
    path = os.path.join(out_dir, 'kes_albedo.png')
    col.filepath_raw = path
    col.file_format = 'PNG'
    col.save()
    return col


def _game_material(image):
    mat = bpy.data.materials.new('kes')
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes['Principled BSDF']
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.78
    bsdf.inputs['Metallic'].default_value = 0.0
    # The body is closed: one-sided (glTF doubleSided false), so the GPU culls its back faces.
    mat.use_backface_culling = True
    return mat


def _deform_bones(arm):
    return [b for b in arm.data.bones if b.use_deform]


def _deform_parent(bone):
    p = bone.parent
    while p is not None and not p.use_deform:
        p = p.parent
    return p


def _export_armature(arm):
    """A clean armature with only the deform bones (same rest), named for glTF."""
    data = bpy.data.armatures.new('kes')
    out = bpy.data.objects.new('kes', data)
    bpy.context.scene.collection.objects.link(out)
    # Plain names only: a mode switch rebuilds the bones, and older Python references to them dangle.
    table = []
    for b in _deform_bones(arm):
        parent = _deform_parent(b)
        direct = parent is not None and b.parent is not None and parent.name == b.parent.name
        table.append((b.name, parent.name if parent is not None else None, direct))
    rolls = {}
    with _ctx(arm):
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='EDIT')
        for eb in arm.data.edit_bones:
            rolls[eb.name] = (eb.head.copy(), eb.tail.copy(), eb.roll, eb.use_connect)
        bpy.ops.object.mode_set(mode='OBJECT')
    with _ctx(out):
        bpy.context.view_layer.objects.active = out
        bpy.ops.object.mode_set(mode='EDIT')
        ebs = data.edit_bones
        for name, _parent, _direct in table:
            head, tail, roll, _ = rolls[name]
            eb = ebs.new(bone_name(name))
            eb.head, eb.tail, eb.roll = head, tail, roll
        for name, parent, direct in table:
            if parent is not None:
                eb = ebs[bone_name(name)]
                eb.parent = ebs[bone_name(parent)]
                eb.use_connect = rolls[name][3] and direct
        bpy.ops.object.mode_set(mode='OBJECT')
    for pb in out.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return out


def _local_matrices(arm, names):
    """Each deform bone's pose relative to its deform parent, in its rest space (what the glTF channels hold)."""
    out = {}
    for name in names:
        b = arm.data.bones[name]
        pose = arm.pose.bones[name].matrix
        parent = _deform_parent(b)
        if parent is None:
            rest = b.matrix_local
            local = rest.inverted() @ pose
        else:
            rest_rel = parent.matrix_local.inverted() @ b.matrix_local
            pose_rel = arm.pose.bones[parent.name].matrix.inverted() @ pose
            local = rest_rel.inverted() @ pose_rel
        out[name] = local
    return out


def _key_action(out, name, poses_list, loop):
    """One action on the export armature: a key per pose; looping clips repeat the first pose at the end."""
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    out.animation_data_create()
    out.animation_data.action = action
    prev = {}
    frames = list(poses_list)
    if loop:
        frames.append(frames[0])
    for f, locals_ in enumerate(frames):
        for src_name, m in locals_.items():
            pb = out.pose.bones[bone_name(src_name)]
            loc, rot, _scale = m.decompose()
            q = rot.normalized()
            last = prev.get(src_name)
            if last is not None and last.dot(q) < 0.0:
                q.negate()  # keep the shortest path between keys
            prev[src_name] = q.copy()
            pb.location = loc
            pb.rotation_quaternion = q
            pb.scale = (1.0, 1.0, 1.0)
            pb.keyframe_insert('location', frame=f, group=pb.name)
            pb.keyframe_insert('rotation_quaternion', frame=f, group=pb.name)
    for fc in _fcurves(action):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
    out.animation_data.action = None
    return action, len(frames) - 1


def _fcurves(action):
    if hasattr(action, 'fcurves') and len(getattr(action, 'fcurves', [])) > 0:
        return list(action.fcurves)
    curves = []
    for layer in getattr(action, 'layers', []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                curves.extend(bag.fcurves)
    return curves


def _clip_poses(arm, names, clip):
    if clip == 'climb':
        keys = clips._climb_keys()
        frames = [clips.keyed(keys, j / (CLIMB_SAMPLES - 1)) for j in range(CLIMB_SAMPLES)]
    else:
        spec = clips.CLIPS[clip]
        frames = [spec['pose'](i) for i in range(spec['frames'])]
    result = []
    for p in frames:
        clips.apply(arm, p)
        result.append(_local_matrices(arm, names))
    return result


def _sole_numbers():
    P = clips.P
    return {
        'ankleHeightM': P.ANKLE[2],
        'heelM': -clips.HEEL[0],
        'ballM': P.BALL[0] - P.ANKLE[0],
        'toeM': P.TOE[0] - P.ANKLE[0],
        'hipHeightM': P.HIP[2],
        'heightM': P.HEIGHT,
    }


def export(glb_path, meta_path, work_dir, samples=16):
    """Builds Kes, bakes his texture and clips, writes the binary glTF and the metadata JSON."""
    _no_cheats()
    kes = scene.build(samples)
    arm = kes.arm
    rig.reset_pose(arm)
    rig.update()
    parts = [_rest_mesh(kes.objs[k], DECIMATE[k]) for k in DECIMATE]
    body = _join(parts)
    for k in DECIMATE:
        kes.objs[k].hide_render = True
        kes.objs[k].hide_viewport = True
    _unwrap(body)
    os.makedirs(work_dir, exist_ok=True)
    albedo = _albedo(body, work_dir)
    mesh = body.data
    mesh.materials.clear()
    mesh.materials.append(_game_material(albedo))
    for p in mesh.polygons:
        p.material_index = 0
    mesh.calc_loop_triangles()
    triangles = len(mesh.loop_triangles)

    out = _export_armature(arm)
    for vg in body.vertex_groups:
        vg.name = bone_name(vg.name)
    for md in list(body.modifiers):
        body.modifiers.remove(md)
    body.parent = out
    mod = body.modifiers.new('rig', 'ARMATURE')
    mod.object = out

    names = [b.name for b in _deform_bones(arm)]
    meta_clips = {}
    for clip in ('idle', 'run', 'climb'):
        spec = clips.CLIPS[clip]
        frames = _clip_poses(arm, names, clip)
        action, last = _key_action(out, clip, frames, spec['loop'])
        meta_clips[clip] = {'loop': spec['loop'], 'durationS': last / FPS, 'keys': len(frames)}
    rig.reset_pose(arm)
    rig.update()

    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start = 0
    for obj in list(sc.objects):
        obj.select_set(obj in (out, body))
    bpy.context.view_layer.objects.active = out
    with _ctx(out, [out, body]):
        bpy.ops.export_scene.gltf(
            filepath=glb_path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
            export_skins=True, export_influence_nb=4, export_def_bones=False, export_animations=True,
            export_animation_mode='ACTIONS', export_force_sampling=True, export_optimize_animation_size=True,
            export_anim_single_armature=True, export_reset_pose_bones=True, export_rest_position_armature=True,
            export_materials='EXPORT', export_image_format='WEBP', export_image_quality=88,
            export_texcoords=True, export_normals=True, export_vertex_color='NONE', export_morph=False,
            export_cameras=False, export_lights=False, export_extras=False, export_leaf_bone=False)
    run = clips.CLIPS['run']
    meta = {
        'schemaVersion': 1,
        'file': os.path.basename(glb_path),
        'unitsPerMetre': clips.P.U_PER_M,
        'triangles': triangles,
        'texture': TEXTURE,
        'bones': [bone_name(n) for n in names],
        'clips': meta_clips,
        'run': {'groundSpeedU': round(clips.RUN_SPEED * clips.P.U_PER_M, 3), 'frames': run['frames'], 'fps': run['fps']},
        'climb': {'travelU': list(clips.CLIPS['climb']['travel'])},
        'feet': _sole_numbers(),
    }
    from studio import atlas
    atlas.write_json(meta_path, meta)
    return meta


__all__ = ['export', 'bone_name']
