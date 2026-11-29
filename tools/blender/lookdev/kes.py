"""Kes Arden, lookdev model v3: realistic proportions (1.80 m, about 7 heads), a courier's armoured
flight suit, a narrow wrap-around visor with ORRIN's glow line, a compact twin-pod jetpack, hand blaster.

Built with studio.figure: one continuous skin body (no gaps at joints) driven by FK joints, with fitted
armour plates shrink-wrapped onto it. Poses only rotate joints, so every frame stays on-model.

Design sheet (fixed across looks; only light and grade change per look):
- under-suit: graphite fabric; plates: weathered bone ceramic; boots, gloves, belt, pack: dark composite;
- one accent (shoulder stripes, chest stripe, helmet flash) is the player slot colour (masked in B2);
- silhouette: rounded helmet with jaw guard and short antenna, pack pods behind the shoulders, blaster.

Facing +X, feet at z = 0.
"""

import math

import bpy

from studio import figure as F, mats, shapes as S

# Colour schemes (B1a colour keys). Kes is human and a stranger on this planet, so his suit is a warm,
# natural colour that stands apart from the cool teal world without glowing or outlining him. The danger
# colour stays reserved for threats: suits are matte, desaturated and never emissive red.
SCHEMES = {
    'rust': {  # recommended: burnt-orange flight suit, graphite armour (complements the teal world)
        'suit': '#9A5430', 'plate': '#454A50', 'wear': '#7C838B', 'dark': '#23262A', 'accent': '#D9D2C3',
    },
    'mustard': {  # mustard-ochre suit, graphite armour (the brightest key; strongest contrast with teal)
        'suit': '#A2842F', 'plate': '#3E4146', 'wear': '#7A7F86', 'dark': '#24262A', 'accent': '#D9D2C3',
    },
    'bone': {  # the B0 lookdev colours (graphite suit, bone plates)
        'suit': '#2A2E33', 'plate': '#B7B2A6', 'wear': '#D9D4C7', 'dark': '#2C3035', 'accent': '#B8612E',
    },
    # Craft pass (owner, 2026-11-28): the B0 colours were right, a bit darker to sit in the night world,
    # with no glow or outline. Two steps darker than B0; the owner picks.
    'dusk': {  # recommended: about 18% darker than B0
        'suit': '#22262A', 'plate': '#958F84', 'wear': '#B2AB9D', 'dark': '#24282C', 'accent': '#9A5329',
    },
    'night': {  # about 32% darker than B0
        'suit': '#1C1F22', 'plate': '#79746B', 'wear': '#948E82', 'dark': '#1F2225', 'accent': '#83461F',
    },
}
METAL = '#6B7078'
GLASS = '#0A0E10'


def far_side(mat, amount=0.32):
    """Darkens the side of Kes away from the camera (world +y; the sprite camera looks along +y), so the far
    arm and leg read behind the near ones and his silhouette never collapses into one leg. Flip-safe: a
    mirrored sprite keeps the darker limb behind, where the render drew it."""
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    sock = bsdf.inputs['Base Color']
    if not sock.links:
        return mat
    src = sock.links[0].from_socket
    pos = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(nt.nodes.new('ShaderNodeNewGeometry').outputs['Position'], pos.inputs[0])
    ramp = nt.nodes.new('ShaderNodeMapRange')
    ramp.clamp = True
    ramp.inputs['From Min'].default_value = 0.0
    ramp.inputs['From Max'].default_value = 0.14
    ramp.inputs['To Min'].default_value = 1.0
    ramp.inputs['To Max'].default_value = 1.0 - amount
    nt.links.new(pos.outputs['Y'], ramp.inputs['Value'])
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    ins = [x for x in mix.inputs if x.type == 'RGBA']
    nt.links.new(src, ins[0])
    shade = nt.nodes.new('ShaderNodeCombineColor')
    for ch in ('Red', 'Green', 'Blue'):
        nt.links.new(ramp.outputs['Result'], shade.inputs[ch])
    nt.links.new(shade.outputs[0], ins[1])
    nt.links.new([x for x in mix.outputs if x.type == 'RGBA'][0], sock)
    return mat


def materials(look, scheme='rust'):
    visor, visor_k = look['visor']
    c = SCHEMES[scheme]
    tag = f'kes_{scheme}'
    return {
        'suit': far_side(mats.surface(f'{tag}_suit', c['suit'], rough=0.78, variation=0.08, ao=0.4, sheen=0.3,
                                      scale=16)),
        'plate': far_side(mats.surface(f'{tag}_plate', c['plate'], rough=0.4, coat=0.25, metal=0.15, variation=0.07,
                                       wear=c['wear'], ao=0.5, scale=9)),
        'dark': far_side(mats.surface(f'{tag}_dark', c['dark'], rough=0.5, metal=0.25, variation=0.08, wear='#4A5058',
                                      ao=0.45, scale=10)),
        'metal': mats.surface(f'{tag}_metal', METAL, rough=0.3, metal=0.85, variation=0.06, scale=12),
        'accent': far_side(mats.surface(f'{tag}_accent', c['accent'], rough=0.42, coat=0.25, variation=0.05,
                                        ao=0.3, scale=9)),
        'glass': mats.glass(f'{tag}_visor', GLASS),
        'glow': mats.emissive(f'{tag}_glow', visor, visor_k * 0.5),  # the visor line only: thin, dim
        'port': mats.emissive(f'{tag}_port', visor, visor_k * 0.45),
    }


SUFFIXES = ('suit', 'plate', 'dark', 'metal', 'accent', 'visor', 'glow', 'port')


def recolor(look, scheme):
    """Swaps every Kes material for the scheme's, matched by role (the name after the scheme tag). A
    scheme's materials are made once and reused, so switching back and forth never piles up copies
    (Blender would rename a second 'kes_rust_suit' to 'kes_rust_suit.001')."""
    names = {suffix: f'kes_{scheme}_{suffix}' for suffix in SUFFIXES}
    if not all(n in bpy.data.materials for n in names.values()):
        materials(look, scheme)
    new = {suffix: bpy.data.materials[n] for suffix, n in names.items()}
    for obj in bpy.data.objects:
        if obj.type != 'MESH':
            continue
        for slot in obj.material_slots:
            mat = slot.material
            if mat is None or not mat.name.startswith('kes_'):
                continue
            role = mat.name.split('_')[-1].split('.')[0]
            if role in new:
                slot.material = new[role]


def skeleton():
    """Skin nodes (position, (front-back, side) radii, joint) and edges, at rest. A man's build (owner,
    Step 1): broad shoulders and upper chest, a straight waist, narrow hips (shoulders about 1.6 times
    the hips), a thick neck, heavier arms, forearms and thighs."""
    n = [
        ((0, 0, 0.97), (0.105, 0.145), 'root'),        # 0 pelvis (root): narrow
        ((0, 0, 1.08), (0.1, 0.14), 'spine'),          # 1 waist: straight, not pinched
        ((0.01, 0, 1.22), (0.125, 0.178), 'spine'),    # 2 lower chest
        ((0.018, 0, 1.34), (0.142, 0.205), 'chest'),   # 3 chest (pectorals, lats)
        ((0.0, 0, 1.44), (0.122, 0.19), 'chest'),      # 4 upper chest (trapezius)
        ((0.005, 0, 1.51), (0.072, 0.082), 'chest'),   # 5 neck base: thick neck
        ((0.012, 0, 1.578), (0.062, 0.062), 'neck'),   # 6 neck top
    ]
    e = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6)]
    for side, s in (('r', -1), ('l', 1)):
        y = s * ARM_Y
        base = len(n)
        n += [
            ((0, s * 0.2, 1.445), (0.078, 0.08), 'sh_' + side),   # deltoid
            ((0, y, 1.3), (0.064, 0.066), 'sh_' + side),
            ((0, y, 1.16), (0.052, 0.054), 'el_' + side),
            ((0.004, y, 1.05), (0.055, 0.057), 'el_' + side),     # forearm
            ((0, y, 0.92), (0.038, 0.041), 'wr_' + side),
            ((0.01, y, 0.85), (0.034, 0.039), 'wr_' + side),
        ]
        e += [(4, base), (base, base + 1), (base + 1, base + 2), (base + 2, base + 3), (base + 3, base + 4),
              (base + 4, base + 5)]
    for side, s in (('r', -1), ('l', 1)):
        y = s * HIP_Y
        base = len(n)
        n += [
            ((0, y, 0.93), (0.09, 0.086), 'hip_' + side),
            ((0.008, y, 0.75), (0.088, 0.083), 'hip_' + side),
            ((0.012, y, 0.52), (0.06, 0.06), 'kn_' + side),
            ((0.004, y, 0.33), (0.066, 0.057), 'kn_' + side),
            ((0, y, 0.1), (0.042, 0.042), 'an_' + side),
            ((0.15, y, 0.045), (0.036, 0.046), 'an_' + side),
        ]
        e += [(0, base), (base, base + 1), (base + 1, base + 2), (base + 2, base + 3), (base + 3, base + 4),
              (base + 4, base + 5)]
    return n, e


ARM_Y = 0.215
HIP_Y = 0.092


def build(look, layer, scheme='rust'):
    """Builds Kes at rest; returns the joint dict."""
    m = materials(look, scheme)
    J = {}

    def joint(name, loc, parent):
        J[name] = S.empty(name, loc, parent, layer)
        return J[name]

    root = joint('root', (0, 0, 0.98), None)
    spine = joint('spine', (0, 0, 1.06), root)
    chest = joint('chest', (0, 0, 1.24), spine)
    neck = joint('neck', (0.005, 0, 1.5), chest)
    for side, s in (('r', -1), ('l', 1)):
        y = s * ARM_Y
        sh = joint('sh_' + side, (0, s * 0.19, 1.43), chest)
        el = joint('el_' + side, (0, y, 1.16), sh)
        joint('wr_' + side, (0, y, 0.9), el)
        hy = s * HIP_Y
        hip = joint('hip_' + side, (0, hy, 0.94), root)
        kn = joint('kn_' + side, (0.012, hy, 0.52), hip)
        joint('an_' + side, (0, hy, 0.095), kn)
    bpy.context.view_layer.update()

    nodes, edges = skeleton()
    body = F.skin_body('kes_body', nodes, edges, J, m['suit'], layer)
    P = m['plate']

    # Torso armour
    F.plate('chest_plate', body, (0.15, 0, 1.36), (1, 0, 0.18), (0.45, 0.29), P, layer, chest, roundness=2.4,
            thickness=0.028, offset=0.008, crisp=True)
    F.plate('chest_stripe', body, (0.15, 0, 1.43), (1, 0, 0.3), (0.28, 0.03), m['accent'], layer, chest,
            roundness=6, thickness=0.005, offset=0.035, res=14)
    for k, (z, w) in enumerate(((1.175, 0.25), (1.095, 0.22))):
        F.plate(f'abs{k}', body, (0.11, 0, z), (1, 0, 0), (w + 0.06, 0.07), P, layer, J['spine'], roundness=4,
                thickness=0.02, crisp=True)
    F.plate('back_plate', body, (-0.13, 0, 1.33), (-1, 0, 0.1), (0.34, 0.28), m['dark'], layer, chest, roundness=3,
            crisp=True)
    F.ring('belt', body, (0, 0, 1.025), (0, 0, 1), 0.2, 0.06, m['dark'], layer, root, thickness=0.024)
    F.ring('collar', body, (0.005, 0, 1.51), (0, 0, 1), 0.11, 0.06, P, layer, chest, thickness=0.032, offset=0.01)
    S.box('belt_pouch', (0.075, 0.05, 0.08), (0.02, -0.19, 0.985), m['dark'], layer, root, bevel=0.015, subdiv=1)
    S.box('buckle', (0.025, 0.07, 0.045), (0.12, 0, 1.025), m['metal'], layer, root, bevel=0.008, subdiv=1)

    # Helmet
    shell = S.ellipsoid('helmet', (0.126, 0.112, 0.13), (0.0, 0, 1.665), P, layer, neck)
    S.ellipsoid('helmet_lower', (0.104, 0.118, 0.07), (-0.01, 0, 1.6), m['dark'], layer, neck)
    F.plate('visor', shell, (0.118, 0, 1.648), (1, 0, -0.05), (0.21, 0.092), m['glass'], layer, neck, roundness=3.4,
            thickness=0.01, offset=0.002, res=16)
    F.plate('visor_line', shell, (0.122, 0, 1.655), (1, 0, -0.05), (0.15, 0.008), m['glow'], layer, neck,
            roundness=8, thickness=0.002, offset=0.0125, res=16)
    F.plate('helmet_crest', shell, (0.0, 0, 1.79), (0, 0, 1), (0.05, 0.2), m['dark'], layer, neck, roundness=4,
            thickness=0.012, offset=0.002, tangent=(0, 1, 0))
    S.cone('ear_module', 0.044, 0.038, 0.032, (-0.01, -0.118, 1.655), m['dark'], layer, neck,
           rot=(math.radians(90), 0, 0), bevel=0.008)
    S.ellipsoid('ear_lamp', (0.011, 0.011, 0.011), (0.02, -0.134, 1.685), m['metal'], layer, neck, segments=12)
    S.ellipsoid('neck_guard', (0.08, 0.11, 0.06), (-0.085, 0, 1.575), m['dark'], layer, neck)
    S.limb('antenna', (-0.08, 0.07, 1.74), (-0.14, 0.078, 1.86), 0.007, 0.004, m['metal'], layer, neck, verts=8,
           subdiv=0)

    # Arms
    for side, s in (('r', -1), ('l', 1)):
        sh, el, wr = J['sh_' + side], J['el_' + side], J['wr_' + side]
        F.plate('pauldron_' + side, body, (0, s * 0.245, 1.5), (0, s * 0.6, 1), (0.25, 0.23), P, layer, sh,
                roundness=2.2, thickness=0.03, offset=0.008, crisp=True)
        F.plate('pauldron_band_' + side, body, (0, s * 0.3, 1.46), (0, s * 1, 0.35), (0.15, 0.032), m['accent'],
                layer, sh, roundness=6, thickness=0.006, offset=0.04, res=14)
        F.plate('upper_arm_' + side, body, (0.01, s * 0.28, 1.29), (0.2, s * 1, 0), (0.12, 0.16), P, layer, sh,
                thickness=0.022, crisp=True)
        F.plate('bracer_' + side, body, (0.01, s * 0.27, 1.04), (0.35, s * 1, 0), (0.14, 0.2), P, layer, el,
                roundness=2.8, thickness=0.024, crisp=True)
        S.ellipsoid('glove_' + side, (0.054, 0.046, 0.072), (0.01, s * ARM_Y, 0.855), m['dark'], layer, wr)
        F.ring('cuff_' + side, body, (0, s * ARM_Y, 0.93), (0, 0, 1), 0.05, 0.03, m['dark'], layer, wr,
               thickness=0.01)

    # Blaster in the near hand, along the forearm (down at rest, forward when raised)
    wr, yb = J['wr_r'], -ARM_Y
    S.box('blaster', (0.052, 0.044, 0.21), (0.024, yb, 0.785), m['dark'], layer, wr, bevel=0.012, subdiv=1)
    S.box('blaster_top', (0.032, 0.046, 0.13), (0.052, yb, 0.805), m['metal'], layer, wr, bevel=0.008, subdiv=1)
    S.cone('muzzle', 0.016, 0.014, 0.06, (0.024, yb, 0.655), m['metal'], layer, wr, verts=12)
    S.box('blaster_cell', (0.012, 0.048, 0.05), (0.0, yb, 0.82), m['metal'], layer, wr)

    # Legs
    for side, s in (('r', -1), ('l', 1)):
        hip, kn, an = J['hip_' + side], J['kn_' + side], J['an_' + side]
        y = s * HIP_Y
        F.plate('thigh_' + side, body, (0.075, s * 0.15, 0.77), (0.75, s * 0.65, 0), (0.19, 0.27), P, layer, hip,
                roundness=2.6, thickness=0.024, crisp=True)
        F.plate('knee_' + side, body, (0.088, y, 0.53), (1, 0, 0.1), (0.13, 0.13), P, layer, kn, roundness=2.0,
                thickness=0.028, crisp=True)
        F.plate('shin_' + side, body, (0.075, y, 0.31), (1, 0, 0), (0.14, 0.32), P, layer, kn, roundness=3.2,
                thickness=0.024, crisp=True)
        S.box('boot_' + side, (0.27, 0.118, 0.13), (0.05, y, 0.068), m['dark'], layer, an, bevel=0.035, subdiv=2)
        S.box('toe_' + side, (0.09, 0.112, 0.07), (0.15, y, 0.074), P, layer, an, bevel=0.025, subdiv=2)
        S.box('sole_' + side, (0.29, 0.122, 0.028), (0.05, y, 0.014), m['dark'], layer, an, bevel=0.008)

    # Jetpack
    S.box('pack', (0.12, 0.27, 0.34), (-0.2, 0, 1.3), m['dark'], layer, chest, bevel=0.035, subdiv=2)
    S.box('pack_cover', (0.03, 0.22, 0.25), (-0.265, 0, 1.33), P, layer, chest, bevel=0.012, subdiv=2)
    for k, yy in enumerate((-0.14, 0.14)):
        S.cone(f'pod{k}', 0.054, 0.05, 0.24, (-0.22, yy, 1.17), m['metal'], layer, chest, bevel=0.01,
               rot=(math.radians(-8 if yy < 0 else 8), 0, 0))
        S.cone(f'nozzle{k}', 0.046, 0.034, 0.06, (-0.22, yy * 1.08, 1.03), m['dark'], layer, chest, verts=16)
        S.box(f'port{k}', (0.008, 0.04, 0.05), (-0.283, yy * 0.6, 1.43), m['metal'], layer, chest)
    return J


def fwd(deg):
    return -math.radians(deg)


POSES = {
    # Ready stance, blaster raised: the style-test pose.
    'aim': {
        'yaw': -26, 'spine': (0, 6), 'chest': (0, 4), 'neck': (0, -8),
        'sh_r': (0, 84), 'el_r': (0, 6), 'wr_r': (0, -4),
        'sh_l': (-26, 64), 'el_l': (0, 50), 'wr_l': (0, 0),
        'hip_r': (0, 18), 'kn_r': (0, -26), 'an_r': (0, 8),
        'hip_l': (0, -12), 'kn_l': (0, -18), 'an_l': (0, -6),
    },
    'idle': {
        'yaw': -26, 'spine': (0, 3), 'chest': (0, 1), 'neck': (0, -2),
        'sh_r': (4, 8), 'el_r': (0, 18), 'sh_l': (-4, -6), 'el_l': (0, 14),
        'hip_r': (0, 6), 'kn_r': (0, -8), 'an_r': (0, 2), 'hip_l': (0, -6), 'kn_l': (0, -6), 'an_l': (0, 0),
    },
}

# A planted stance: front foot forward, back leg nearly straight, both soles flat (see `plant`).
POSES['ready'] = {
    'yaw': -26, 'spine': (0, 7), 'chest': (0, 3), 'neck': (0, -8),
    'sh_r': (0, 84), 'el_r': (0, 6), 'wr_r': (0, -4),
    'sh_l': (-26, 62), 'el_l': (0, 52), 'wr_l': (0, 0),
    'hip_r': (0, 22), 'kn_r': (0, -34),
    'hip_l': (0, -16), 'kn_l': (0, -10),
    'plant': True,
}

# A man's relaxed stand (craft pass): chest up, arms hanging a little away from the body (lats),
# feet a little wider than the hips, both soles flat (see `plant`). Base of the idle loop.
POSES['stand'] = {
    'yaw': -26, 'spine': (0, 5), 'chest': (0, 0), 'neck': (0, -6),
    'sh_r': (-5, 10), 'el_r': (0, 18), 'wr_r': (0, -6),
    'sh_l': (5, -12), 'el_l': (0, 18),
    'hip_r': (-5, 22), 'kn_r': (0, -30),   # near leg forward, knee bent: an athletic, ready stance
    'hip_l': (5, -16), 'kn_l': (0, -14),   # far leg back: in profile the two legs never merge into one
    'plant': True,
}

UPRIGHT = ('spine', 'chest', 'neck')


def _set(J, jname, lat, swing):
    y_rot = math.radians(swing) if jname in UPRIGHT else fwd(swing)
    J[jname].rotation_euler = (math.radians(lat), y_rot, 0.0)


def _ankle_z(J, side):
    bpy.context.view_layer.update()
    return J['an_' + side].matrix_world.translation.z


def plant(J, p):
    """Puts both feet on the ground with flat soles: the leg whose ankle hangs higher is straightened
    (knee solved by bisection) until both ankles are level, then each ankle cancels its leg's swing so
    the sole is parallel to the ground. Without this a stride pose floats the back foot (about 4 cm in
    the B0 'aim' pose) and the sprite looks pasted on."""
    swing = {k: p.get(k, (0, 0))[1] for k in ('hip_r', 'kn_r', 'hip_l', 'kn_l')}
    for side in ('r', 'l'):
        _set(J, 'an_' + side, 0, 0)
    high = 'r' if _ankle_z(J, 'r') > _ankle_z(J, 'l') else 'l'
    low = 'l' if high == 'r' else 'r'
    target = _ankle_z(J, low)
    lo, hi = swing['kn_' + high], 0.0  # knee bend (negative) .. straight
    for _ in range(40):
        mid = (lo + hi) / 2
        _set(J, 'kn_' + high, 0, mid)
        if _ankle_z(J, high) > target:
            lo = mid  # still too high: straighten more
        else:
            hi = mid
    swing['kn_' + high] = (lo + hi) / 2
    _set(J, 'kn_' + high, 0, swing['kn_' + high])
    for side in ('r', 'l'):
        _set(J, 'an_' + side, 0, -(swing['hip_' + side] + swing['kn_' + side]))


def pose(J, name, yaw=None):
    """Applies a pose and grounds the soles. Per joint: (lateral X degrees, forward degrees); limbs swing
    forward, upright joints (spine, chest, neck) lean forward, for positive values. Poses marked `plant`
    get both feet flat on the ground (see `plant`)."""
    p = POSES[name]
    for jname, obj in J.items():
        if jname == 'root':
            continue
        lat, swing = p.get(jname, (0, 0))
        _set(J, jname, lat, swing)
    J['root'].rotation_euler = (0.0, 0.0, math.radians(p['yaw'] if yaw is None else yaw))
    J['root'].location = (0, 0, 0.98)
    if p.get('plant'):
        plant(J, p)
    bpy.context.view_layer.update()
    low = min((o.matrix_world @ v.co).z for o in bpy.data.objects
              if o.name.startswith('sole_') for v in o.data.vertices)
    J['root'].location = (0, 0, 0.98 - low)
    bpy.context.view_layer.update()


def sole_centres(J):
    """World centres of both soles (for per-foot contact shadows in comp)."""
    bpy.context.view_layer.update()
    out = []
    for side in ('r', 'l'):
        obj = bpy.data.objects['sole_' + side]
        pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
        out.append(sum(pts, pts[0] * 0) / len(pts))
    return out


def _ease(a, b, t):
    x = min(1.0, max(0.0, (t - a) / (b - a)))
    return x * x * (3 - 2 * x)


def idle(J, t):
    """The idle loop at phase `t` (0..1): two breaths per loop (chest and shoulders rise, the arms follow
    a beat later) and one slow glance toward the camera and back (owner: Kes looks around). The feet
    stay planted: the stand is re-planted every frame."""
    p = dict(POSES['stand'])
    b = math.sin(math.tau * 2 * t)
    b2 = math.sin(math.tau * 2 * t - 0.6)

    def add(k, dl, ds):
        lat, swing = p.get(k, (0, 0))
        p[k] = (lat + dl, swing + ds)
    add('spine', 0, -0.6 * b)
    add('chest', 0, -1.5 * b)
    add('neck', 0, 0.9 * b)
    add('sh_r', -0.8 * b2, 1.3 * b2)
    add('sh_l', 0.8 * b2, 1.1 * b2)
    add('el_r', 0, 2.0 * b2)
    add('el_l', 0, 2.2 * b2)
    add('kn_r', 0, -0.8 * b)
    add('kn_l', 0, -0.8 * b)
    POSES['_idle'] = p
    pose(J, '_idle')
    g = _ease(0.34, 0.48, t) * (1.0 - _ease(0.72, 0.86, t))
    J['neck'].rotation_euler.z = math.radians(-26 * g)
    J['chest'].rotation_euler.z = math.radians(-5 * g)
    bpy.context.view_layer.update()
