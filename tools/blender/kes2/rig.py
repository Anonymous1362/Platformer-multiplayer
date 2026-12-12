"""Kes v2's skeleton and skin weights (docs/RENDER_3D_PLAN.md §4).

35 bones (config.BONES): their heads and tails come from the CC0 game-engine rig's joints on his reshaped body,
their rolls from that rig's JSON. Weights, four a vertex:

- rigid gear (hair, neck ring, receiver): one bone each;
- everything else (head, top, trousers, hands, boots, soles, ORRIN's line, boot rims): the weights of the nearest
  point of MakeHuman's body under it (its CC0 weights, twist bones split off), so cloth and boots bend with the
  limbs they cover; the collar follows the upper spine, as the ring it holds does.
"""

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import body as B, config as C

INFLUENCES = 4


def _ctx(ob):
    bpy.context.view_layer.objects.active = ob
    return bpy.context.temp_override(active_object=ob, object=ob, selected_objects=[ob],
                                     selected_editable_objects=[ob])


def armature(kes, name='kes'):
    """The rest skeleton as a Blender armature object."""
    bones = kes.k.bones()
    data = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    with _ctx(ob):
        bpy.ops.object.mode_set(mode='EDIT')
        ebs = data.edit_bones
        for bname, _parent, _src in C.BONES:
            head, tail, roll = bones[bname]
            eb = ebs.new(bname)
            eb.head, eb.tail, eb.roll = Vector(head), Vector(tail), float(roll)
        for bname, parent, _src in C.BONES:
            if parent is not None:
                ebs[bname].parent = ebs[parent]
                ebs[bname].use_connect = False
        bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return ob


def limit(w, n=INFLUENCES):
    """Keeps each row's `n` largest weights, renormalised."""
    w = np.asarray(w, dtype=np.float64).copy()
    if w.shape[1] > n:
        cut = np.argsort(w, axis=1)[:, :-n]
        np.put_along_axis(w, cut, 0.0, axis=1)
    w[w < 1e-4] = 0.0
    s = w.sum(axis=1, keepdims=True)
    if (s <= 0).any():
        raise RuntimeError('a vertex lost all its weights')
    return w / s


class Carrier:
    """Weights of the nearest point on the dressed (high) body."""

    def __init__(self, k):
        self.V = np.asarray(k.hi.verts)
        self.faces = [tuple(f) for f in k.hi.faces]
        self.W = np.asarray(k.hi.weights)
        self.bvh = BVHTree.FromPolygons([tuple(v) for v in self.V], self.faces)

    def __call__(self, pts):
        out = np.zeros((len(pts), self.W.shape[1]))
        for i, p in enumerate(pts):
            loc, _n, fi, _d = self.bvh.find_nearest(Vector(p))
            if loc is None:
                raise RuntimeError(f'no body surface near {np.round(p, 3)}')
            f = self.faces[fi]
            d = np.linalg.norm(self.V[list(f)] - np.array(loc), axis=1)
            iw = 1.0 / np.maximum(d, 1e-5) ** 2
            out[i] = (iw[:, None] * self.W[list(f)]).sum(axis=0) / iw.sum()
        return out


def part_weights(kes):
    """Per part, an (n_verts, 35) weight array, four influences a vertex."""
    names = B.bone_names()
    carry = Carrier(kes.k)
    out = []
    for p in kes.parts:
        if p.rigid is not None:
            w = np.zeros((len(p.verts), len(names)))
            w[:, names.index(p.rigid)] = 1.0
        else:
            w = carry(p.verts)
        if hasattr(p, 'weight_fix'):
            w = p.weight_fix(p.verts, w)
        out.append(limit(w))
    return out


def assign(ob, weights):
    """Vertex groups on `ob` (one per bone, all 35, so joined parts agree) from an (n_verts, 35) array."""
    names = B.bone_names()
    for j, name in enumerate(names):
        vg = ob.vertex_groups.get(name) or ob.vertex_groups.new(name=name)
        col = weights[:, j]
        for v in np.nonzero(col > 0)[0]:
            vg.add([int(v)], float(col[v]), 'REPLACE')


__all__ = ['armature', 'part_weights', 'assign', 'limit', 'INFLUENCES']
