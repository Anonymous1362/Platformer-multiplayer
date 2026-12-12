"""MakeHuman's CC0 data for Kes v2 (docs/RENDER_3D_PLAN.md §4), read with numpy alone.

The base mesh (hm08), its targets and the CC0 rig weights come from the MPFB 2.0.18 package; the low-poly
topology `male1591` comes from MakeHuman's CC0 system assets. The add-on's own code (GPL) is never imported: the
few rules it applies (the macro target stack, fitting a topology) are written again here from the data's format.

Coordinates stay in MakeHuman's space here (decimetres, y up, the body facing +z); `to_blender` converts.
"""

import gzip
import json
import os

import numpy as np


class Base:
    """The hm08 base mesh: every vertex (helpers and joint cubes included), its faces and groups."""

    def __init__(self, path):
        verts, uvs, faces = [], [], []
        group = None
        with open(path) as f:
            for line in f:
                if line.startswith('v '):
                    verts.append([float(x) for x in line.split()[1:4]])
                elif line.startswith('vt '):
                    uvs.append([float(x) for x in line.split()[1:3]])
                elif line.startswith('g '):
                    group = line.split(None, 1)[1].strip()
                elif line.startswith('f '):
                    vi, ti = [], []
                    for tok in line.split()[1:]:
                        parts = tok.split('/')
                        vi.append(int(parts[0]) - 1)
                        ti.append(int(parts[1]) - 1 if len(parts) > 1 and parts[1] else -1)
                    faces.append((tuple(vi), tuple(ti), group))
        self.verts = np.array(verts, dtype=np.float64)
        self.uvs = np.array(uvs, dtype=np.float64)
        self.faces = faces
        self.groups = {}
        for vi, _ti, g in faces:
            self.groups.setdefault(g, set()).update(vi)

    def group_faces(self, name):
        return [(vi, ti) for vi, ti, g in self.faces if g == name]

    def joint(self, verts, name):
        """A joint's position: the centre of its cube (how MakeHuman's rigs place bones)."""
        idx = sorted(self.groups['joint-' + name])
        return verts[idx].mean(axis=0)


def load_target(path):
    idx, delta = [], []
    with gzip.open(path, 'rt') if path.endswith('.gz') else open(path) as f:
        for line in f:
            w = line.split()
            if len(w) == 4 and not w[0].startswith('#'):
                idx.append(int(w[0]))
                delta.append([float(w[1]), float(w[2]), float(w[3])])
    return np.array(idx, dtype=np.int64), np.array(delta, dtype=np.float64).reshape(-1, 3)


def _components(parts, value):
    """MakeHuman's macro interpolation: which two named targets a slider value falls between, and their weights."""
    out = []
    for p in parts:
        if p['lowest'] < value < p['highest']:
            t = (value - p['lowest']) / (p['highest'] - p['lowest'])
            if p['low']:
                out.append((p['low'], round(1 - t, 4)))
            if p['high']:
                out.append((p['high'], round(t, 4)))
    return out


def macro_stack(macro_cfg, values, cutoff=0.01):
    """The weighted macro targets for slider values (gender, age, muscle, weight, proportions, height, race)."""
    c = {k: _components(macro_cfg['macrotargets'][k]['parts'], values[k])
         for k in ('gender', 'age', 'muscle', 'weight', 'proportions', 'height')}
    out = []
    for race, rw in values['race'].items():
        for a, aw in c['age']:
            for g, gw in c['gender']:
                if rw * gw * aw > cutoff:
                    out.append((f'macrodetails/{race}-{g}-{a}', rw * gw * aw))
    for g, gw in c['gender']:
        for a, aw in c['age']:
            for m, mw in c['muscle']:
                for wt, ww in c['weight']:
                    base = gw * aw * mw * ww
                    if base > cutoff:
                        out.append((f'macrodetails/universal-{g}-{a}-{m}-{wt}', base))
                    for h, hw in c['height']:
                        if base * hw > cutoff:
                            out.append((f'macrodetails/height/{g}-{a}-{m}-{wt}-{h}', base * hw))
                    for p, pw in c['proportions']:
                        if base * pw > cutoff and a != 'baby':
                            out.append((f'macrodetails/proportions/{g}-{a}-{m}-{wt}-{p}', base * pw))
    return out


def morph(base, targets_dir, stack):
    """The base mesh with a stack of (target name, weight) applied."""
    v = base.verts.copy()
    for name, weight in stack:
        if abs(weight) < 1e-6:
            continue
        idx, delta = load_target(os.path.join(targets_dir, name + '.target.gz'))
        np.add.at(v, idx, delta * weight)
    return v


class Proxy:
    """A MakeHuman topology: each vertex rides three base vertices plus a scaled offset."""

    def __init__(self, proxy_path, obj_path):
        self.ref = []
        self.w = []
        self.off = []
        self.scale = {}
        in_verts = False
        with open(proxy_path) as f:
            for line in f:
                words = line.split()
                if not words or words[0].startswith('#'):
                    continue
                if words[0] in ('x_scale', 'y_scale', 'z_scale'):
                    self.scale[words[0][0]] = (int(words[1]), int(words[2]), float(words[3]))
                elif words[0] == 'verts':
                    in_verts = True
                elif in_verts and len(words) == 9:
                    self.ref.append([int(x) for x in words[:3]])
                    self.w.append([float(x) for x in words[3:6]])
                    self.off.append([float(x) for x in words[6:9]])
                elif in_verts and len(words) == 1 and words[0].isdigit():
                    self.ref.append([int(words[0])] * 3)
                    self.w.append([1.0, 0.0, 0.0])
                    self.off.append([0.0, 0.0, 0.0])
                elif in_verts:
                    in_verts = False
        self.ref = np.array(self.ref, dtype=np.int64)
        self.w = np.array(self.w, dtype=np.float64)
        self.off = np.array(self.off, dtype=np.float64)
        uvs, faces = [], []
        with open(obj_path) as f:
            for line in f:
                if line.startswith('vt '):
                    uvs.append([float(x) for x in line.split()[1:3]])
                elif line.startswith('f '):
                    vi, ti = [], []
                    for tok in line.split()[1:]:
                        parts = tok.split('/')
                        vi.append(int(parts[0]) - 1)
                        ti.append(int(parts[1]) - 1)
                    faces.append((tuple(vi), tuple(ti)))
        self.uvs = np.array(uvs, dtype=np.float64)
        self.faces = faces

    def fit(self, verts):
        """The topology's vertices on a (morphed) base mesh."""
        co = (verts[self.ref] * self.w[:, :, None]).sum(axis=1)
        m = np.ones(3)
        for n, axis in enumerate('xyz'):
            if axis in self.scale:
                a, b, den = self.scale[axis]
                m[n] = abs(verts[a][n] - verts[b][n]) / den
        return co + self.off * m

    def carry(self, values):
        """Per-base-vertex values (n_base, k) carried onto the topology's vertices, as MakeHuman does for weights."""
        w = np.clip(self.w, 0.0, None)
        w = w / np.maximum(w.sum(axis=1, keepdims=True), 1e-9)
        return (values[self.ref] * w[:, :, None]).sum(axis=1)


def load_weights(path, n_verts):
    """A CC0 MakeHuman rig's weights as a dense (n_verts, n_bones) array and the bone names."""
    with open(path) as f:
        data = json.load(f)['weights']
    names = sorted(data)
    out = np.zeros((n_verts, len(names)), dtype=np.float64)
    for j, name in enumerate(names):
        for vi, wt in data[name]:
            if vi < n_verts:
                out[vi, j] = wt
    return names, out


def to_blender(co, scale):
    """MakeHuman (x, y up, z front) to Blender (x, y back, z up), in metres times `scale`."""
    co = np.asarray(co, dtype=np.float64)
    out = np.empty_like(co)
    out[..., 0] = co[..., 0]
    out[..., 1] = -co[..., 2]
    out[..., 2] = co[..., 1]
    return out * scale


def from_blender(co):
    """The inverse axis swap (no scaling): Blender (x, y back, z up) to MakeHuman's (x, y up, z front)."""
    co = np.asarray(co, dtype=np.float64)
    out = np.empty_like(co)
    out[..., 0] = co[..., 0]
    out[..., 1] = co[..., 2]
    out[..., 2] = -co[..., 1]
    return out
