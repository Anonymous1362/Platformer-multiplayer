"""Sculpted detail on Kes v2's small parts for the bakes (Art Bible §10b's detail layer): the knit bands' ribs (the
collar also bunches), the boots' quilting and seams, the steel ring's machined grooves and the receiver's grille,
fractions of a millimetre along the normals.
The cloth's folds and seams are the figure's (figure.high). The game mesh never carries them; the normal and
occlusion maps do.
"""

import math

import bpy
import numpy as np

from . import assemble as A, geom


def ridge(x, width):
    return np.exp(-(x / width) ** 2)


def subdivide(verts, faces, levels, attrs):
    """Catmull-Clark in Blender; `attrs` maps names to (n, 3) per-vertex values, interpolated through."""
    coll = A.collection('kes2_work')
    ob = A.mesh_object('subdiv_tmp', verts, faces, coll)
    for name, val in attrs.items():
        a = ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
        rgba = np.ones((len(verts), 4))
        rgba[:, :3] = val
        a.data.foreach_set('color', rgba.ravel())
    md = ob.modifiers.new('sub', 'SUBSURF')
    md.levels = md.render_levels = levels
    md.uv_smooth = 'NONE'
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', v)
    f = [tuple(p.vertices) for p in me.polygons]
    out = {}
    for name in attrs:
        a = np.empty(len(me.vertices) * 4)
        me.color_attributes[name].data.foreach_get('color', a)
        out[name] = a.reshape(-1, 4)[:, :3]
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return v.reshape(-1, 3), f, out


def part_high(part, verts, faces):
    """Detail on a part's dense twin, by its region."""
    v = np.asarray(verts, dtype=np.float64)
    if part.region == 'boot' and hasattr(part, 'boot'):
        return _boot_detail(part.boot, v, faces)
    if part.region == 'metal' and hasattr(part, 'ring'):
        centre, axis = part.ring
        n = geom.vertex_normals(v, faces)
        t = (v - centre) @ axis
        groove = ridge(np.abs(t) - 0.0045, 0.0006)
        return v - n * (groove * 0.00045)[:, None]
    if part.region in ('collar', 'cuff', 'hem', 'ankle_cuff') and hasattr(part, 'band'):
        centre, axis = part.band
        n = geom.vertex_normals(v, faces)
        ref = np.array([0.0, 1.0, 0.0]) if abs(float(np.dot(geom.unit(axis), [0.0, 1.0, 0.0]))) < 0.9 else np.array([1.0, 0.0, 0.0])
        u, w = geom.frame(axis, ref)  # any frame across the band's axis (its ribs run all round)
        rel = v - centre
        ang = np.arctan2(rel @ w, rel @ u)
        ribs = {'collar': 56, 'cuff': 40, 'hem': 110, 'ankle_cuff': 48}[part.region]
        g = (0.5 + 0.5 * np.cos(ribs * ang)) * 0.00028
        if part.region == 'collar':  # it bunches softly as it rises
            g -= (0.5 + 0.5 * np.sin(7 * ang + 0.8 * np.sin(3 * ang))) ** 2 * 0.0009 * geom.smoothstep(0.0, 0.05, rel @ axis)
        return v - n * g[:, None]
    if part.region == 'receiver' and hasattr(part, 'frame'):
        centre, axes, half = part.frame
        n = geom.vertex_normals(v, faces)
        rel = v - centre
        lx, ly, lz = rel @ axes[0], rel @ axes[1], rel @ axes[2]
        face = geom.smoothstep(half[2] * 0.7, half[2] * 0.9, lz)
        slots = (np.abs(lx) < half[0] * 0.62) & (ly > -half[1] * 0.1) & (ly < half[1] * 0.72)
        grille = slots * ridge(((ly / 0.0022) % 1.0) - 0.5, 0.14) * face
        seam = ridge(lz, 0.0005)
        led = ridge(np.hypot(lx + half[0] * 0.62, ly + half[1] * 0.5), 0.0012) * face
        return v - n * (grille * 0.0005 + seam * 0.0004 - led * 0.0004)[:, None]
    return v


def _boot_detail(boot, v, faces):
    n = geom.vertex_normals(v, faces)
    rel = v - boot.a0
    s = rel @ boot.f
    lat = rel @ boot.l - boot.mid_l
    z = v[:, 2]
    g = np.zeros(len(v))
    # quilting channels around the shaft
    for zc in (boot.top_z - 0.013, boot.top_z - 0.028):
        g += ridge(z - zc, 0.0016) * 0.0007 * (z > boot.ankle[2] - 0.005)
    # the welt above the sole
    g += ridge(z - (boot.sole_top + 0.0065), 0.0009) * 0.0006
    # the toe cap's stitched seam, a U over the front of the foot
    cap = boot.toe_s - 0.052 - 0.22 * (lat / boot.half_w) ** 2 * 0.05
    g += ridge(s - cap, 0.0011) * 0.0005 * (z > boot.bottom + 0.012) * (s > boot.heel_s + 0.08)
    # the back seam up the heel and shaft
    g += ridge(lat, 0.0012) * 0.0005 * (s < (boot.heel_s + boot.toe_s) * 0.5 - 0.02) * (z > boot.bottom + 0.012) * \
        (rel @ boot.f < 0)
    # soft creases at the front of the ankle, where it flexes
    crease = ridge(z - (boot.ankle[2] + 0.004) - 0.25 * (s - 0.03), 0.0025) * geom.smoothstep(0.0, 0.03, s) * \
        geom.smoothstep(0.09, 0.05, s)
    g -= crease * 0.0007 * (np.abs(lat) < boot.half_w * 0.8)
    return v - n * g[:, None]
