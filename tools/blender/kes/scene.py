"""One scene with Kes in it: the look B sprite light rig, the armature, the boy and (hidden) his pod gear."""

import bpy

from studio import looks, stage

from . import model, rig


class Kes:
    def __init__(self, arm, objs):
        self.arm = arm
        self.objs = objs

    def show_pod(self, on):
        coll = bpy.data.collections['kes_pod']
        coll.hide_render = not on
        coll.hide_viewport = not on


def build(samples=48, look='B'):
    stage.new_scene(looks.LOOKS[look], samples)
    coll = stage.collection('kes')
    pod = stage.collection('kes_pod')
    arm = rig.build_armature(coll)
    objs = model.build(arm, coll, pod)
    kes = Kes(arm, objs)
    kes.show_pod(False)
    bpy.context.view_layer.update()
    return kes


def render(cam, path, layers=('kes',), rig_name='rig_sprite', samples=None):
    """Renders the given collections (plus the light rig) with `cam` to a transparent PNG."""
    scene = bpy.context.scene
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = cam['res']
    keep = set(layers) | {rig_name}
    for coll in scene.collection.children:
        if coll.name == 'kes_pod':
            continue
        coll.hide_render = coll.name not in keep
    if samples:
        scene.cycles.samples = samples
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path
