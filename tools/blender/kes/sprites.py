"""Renders Kes's clips to sprite frames: side-on orthographic camera (it looks along +y), the flip-safe sprite light
rig, transparent background, one PNG per frame at 2x density (2 px per game unit, 148 px per metre).

Each clip has a fixed camera for all its frames, placed so the clip's anchor (the simulation's feet point; for
the climb, the start of its path) falls on an even pixel of an even-sized canvas: the 1x frames are then an
exact 2:1 reduction with the anchor on a whole pixel.
"""

import os

import bpy

from studio import stage

from . import clips, scene

PX_PER_U = 2  # 2x density
PX_PER_M = PX_PER_U * clips.P.U_PER_M  # 148


def _even(v):
    return int(round(v / 2.0)) * 2


def clip_camera(name, clip):
    """An orthographic camera for the clip's window, with the anchor on an even pixel."""
    x0, x1, z0, z1 = clip['window']
    ax_m, az_m = clip['anchor']
    w, h = _even((x1 - x0) * PX_PER_M), _even((z1 - z0) * PX_PER_M)
    ax, ay = _even((ax_m - x0) * PX_PER_M), _even((z1 - az_m) * PX_PER_M)
    cx = ax_m + (w / 2 - ax) / PX_PER_M
    cz = az_m + (ay - h / 2) / PX_PER_M
    cam = stage.ortho_camera(f'cam_{name}', (cx, 0.0, cz), h / PX_PER_M, (w, h))
    return cam, (ax, ay)


def render_clip(kes, name, out_dir, samples):
    """Renders every frame of clip `name`; returns [(path, (ax, ay))]."""
    clip = clips.CLIPS[name]
    cam, anchor = clip_camera(name, clip)
    got = stage.to_px(cam, (clip['anchor'][0], 0.0, clip['anchor'][1]))
    if abs(got[0] - anchor[0]) > 0.01 or abs(got[1] - anchor[1]) > 0.01:
        raise RuntimeError(f'{name}: anchor lands on {got}, expected {anchor}')
    frames = []
    for i in range(clip['frames']):
        clips.apply(kes.arm, clip['pose'](i))
        path = scene.render(cam, os.path.join(out_dir, name, f'{i:03d}.png'), samples=samples)
        frames.append((path, anchor))
    bpy.data.objects.remove(cam)
    return frames
