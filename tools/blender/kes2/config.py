"""Kes v2's design numbers (docs/RENDER_3D_PLAN.md §4) and where his source data lives."""

import os

from .looks import pick

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
THIRD = os.path.join(ROOT, 'assets_src', 'third_party')

# Pinned downloads (DECISIONS 2026-12-12): MPFB's package for the CC0 base mesh, targets and rig weights, and
# MakeHuman's CC0 system assets for the low-poly topology. Neither is committed; `fetch` gets and checks them.
MPFB = {
    'url': 'https://extensions.blender.org/download/sha256:c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad/add-on-mpfb-v2.0.18.zip',
    'sha256': 'c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad',
    'zip': os.path.join(THIRD, 'mpfb', 'mpfb-2.0.18.zip'),
    'dir': os.path.join(THIRD, 'mpfb', '2.0.18'),
    'keep': ('data/3dobjs/', 'data/targets/', 'data/rigs/standard/', 'data/mesh_metadata/'),
}
MH_SYSTEM = {
    'url': 'https://files2.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip',
    'sha256': 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107',
    'zip': os.path.join(THIRD, 'mh_system', 'makehuman_system_assets_cc0.zip'),
    'dir': os.path.join(THIRD, 'mh_system', 'cc0'),
    'keep': ('proxymeshes/male1591/',),
}

DATA = os.path.join(MPFB['dir'], 'data')
TOPOLOGY = os.path.join(MH_SYSTEM['dir'], 'proxymeshes', 'male1591', 'male1591')

# MakeHuman's macro sliders: a boy of ten (age 0.1875 is 11 years, 0 is 1 year), slim, of no one people.
MACRO = {
    'gender': 1.0,
    'age': (10 - 1) / (11 - 1) * 0.1875,
    'muscle': pick(soft=0.12, slim=0.06),  # soft, no definition (the owner, 2026-12-12: "not toned")
    'weight': pick(soft=0.34, slim=0.26),  # slim: a slight child, a little soft (the owner's reference, 2026-12-14)
    'proportions': 0.8,
    'height': 0.5,
    'race': {'caucasian': 0.5, 'asian': 0.35, 'african': 0.15},
}

# Shaping on top (§4): the head about 1/5.6 of his height, narrow shoulders, slim limbs that taper, small hands and
# feet, a slender neck.
SHAPE = {
    'head/head-scale-vert-incr': 1.0,
    'head/head-scale-horiz-incr': 1.0,
    'head/head-scale-depth-incr': 1.0,
    'torso/measure-shoulder-dist-decr': pick(soft=0.7, slim=0.5),  # narrow, sloped child's shoulders
    'neck/neck-scale-horiz-decr': 0.15,
    'neck/neck-scale-depth-decr': 0.1,
}
# the slim look (the owner, 2026-12-13): ribcage, waist, hips and thighs narrower and shallower, no belly or seat,
# slender upper arms with no shoulder muscle, a flatter back of the neck (the collar sits flush), thinner wrists
SHAPE.update(pick(soft={}, slim={
    # a child's rounder, deeper chest and belly (the owner's reference, 2026-12-14), not a flat board
    'torso/torso-scale-horiz-decr': 0.25,
    'torso/torso-scale-depth-decr': 0.35,
    # a child's torso, not a man's (the owner, 2026-12-13: "why body torso masculine"): no V from the shoulders to
    # the waist, no chest or back muscle, no waist pinch, a little soft belly
    'torso/torso-vshape-decr': 0.9,
    'torso/torso-muscle-pectoral-decr': 1.0,
    'torso/torso-muscle-dorsi-decr': 0.7,
    'stomach/stomach-pregnant-incr': 0.2,
    'hip/hip-scale-horiz-decr': 1.2,  # a boy's narrow hips, under his shoulders' width
    'hip/hip-scale-depth-decr': 0.5,
    'buttocks/buttocks-volume-decr': 0.5,
    'neck/neck-back-scale-depth-decr': 0.6,
    # a child's: the torso a little shorter than MakeHuman's (take 4 had it 13% shorter, which left the arms long
    # for it, the owner 2026-12-13)
    'torso/torso-scale-vert-decr': 1.2,
    # ...and the legs shorter, so his hips sit at half his height, the shin no longer than the thigh (the knee at a
    # child's height, about 0.27 of his height) and the upper arm longer than the forearm, as a real child's
    'legs/upperlegs-height-decr': 0.9,  # a child's short thighs (about 0.2 of his height)
    'legs/lowerlegs-height-decr': 1.25,
    'arms/measure-upperarm-length-incr': 0.3,
    'arms/measure-lowerarm-length-decr': 0.8,
}))
for _s in 'lr':
    SHAPE.update({
        f'legs/{_s}-upperleg-scale-horiz-decr': 0.35,
        f'legs/{_s}-upperleg-scale-depth-decr': 0.25,
        f'legs/{_s}-lowerleg-scale-horiz-decr': 0.2,
        f'legs/{_s}-lowerleg-scale-depth-decr': 0.15,
        f'arms/{_s}-lowerarm-scale-horiz-decr': 0.15,
        f'arms/{_s}-lowerarm-scale-depth-decr': 0.1,
        f'hands/{_s}-hand-scale-decr': 0.35,
        f'feet/{_s}-foot-scale-decr': 0.3,
    })
    SHAPE.update(pick(soft={}, slim={
        f'legs/{_s}-upperleg-scale-horiz-decr': 0.6,
        f'legs/{_s}-upperleg-scale-depth-decr': 0.45,
        f'legs/{_s}-upperleg-fat-decr': 0.5,
        # slim calves: a boy's lower legs, not an athlete's (the owner, 2026-12-13: no "toned bumps")
        f'legs/{_s}-lowerleg-scale-depth-decr': 0.55,
        f'legs/{_s}-lowerleg-fat-decr': 0.4,
        f'legs/{_s}-lowerleg-muscle-decr': 0.5,
        f'arms/{_s}-upperarm-scale-horiz-decr': 0.35,
        f'arms/{_s}-upperarm-scale-depth-decr': 0.35,
        f'arms/{_s}-upperarm-fat-decr': 0.5,
        f'arms/{_s}-upperarm-shoulder-muscle-decr': 0.7,
        # a boy's forearms and wrists with some flesh on them (the owner, 2026-12-13), not sticks: a real ten-year-old's
        # wrist is about 14 cm round, his forearm about 17 cm
        f'arms/{_s}-lowerarm-scale-horiz-decr': 0.0,
        f'arms/{_s}-lowerarm-scale-depth-decr': 0.0,
        f'arms/{_s}-lowerarm-fat-incr': 0.45,  # girth only: the scale targets would stretch the forearm too
        f'hands/{_s}-hand-scale-decr': 0.5,
        f'hands/{_s}-hand-fingers-diameter-decr': 0.35,
    }))
SHAPE.update(pick(soft={}, slim={'hands/measure-wrist-circ-incr': 0.35, 'legs/measure-thigh-circ-decr': 0.3,
                              'legs/measure-calf-circ-decr': 0.4,
                              'feet/l-foot-scale-decr': 0.55, 'feet/r-foot-scale-decr': 0.55}))  # slim: smaller feet

CROWN_M = 1.300  # the top of his skull; the hair takes him to 1.32 m (the 104 u collider at 79 u a metre)
HEIGHT_M = 1.32

# The outfit (§4): the suit's thin liner (a long-sleeved top with a soft high collar, slim trousers with worn knee
# patches), low soft pod boots (their shapes: figure.py, gear.py, boots.py).
BOOT_TOP_M = 0.105  # above the ground (Kes v2's pod boots; v2.2 wears slip-ons)
TROUSER_HEM_Z = pick(soft=0.100, slim=0.108)  # slim: cropped above the ankle, socks showing  # the trousers end here; dark socks below, into the shoes
WAIST_UP = pick(soft=0.25, slim=-0.35)  # the top's hem: from the pelvis joint up to spine-3 (slim: over the hips)

# Three muted colourways for the owner to pick (§4), in sRGB. Skin, hair, boots and gear are shared.
COLOURWAYS = {
    'teal': {'name': 'Washed teal-grey and black', 'top': '#5d6d6a', 'trousers': '#1f2022', 'patch': '#2a2c2e'},
    'olive': {'name': 'Faded olive and slate', 'top': '#68684f', 'trousers': '#3b434a', 'patch': '#465058'},
    'blue': {'name': 'Dusty blue and brown-black', 'top': '#56667a', 'trousers': '#2e2925', 'patch': '#3a332e'},
}
SHARED = {
    'skin': '#e6d4c6', 'skin_shadow': '#cfb2a2', 'hair': '#141312',
    # slim: grey socks, so the ankle reads between the black trousers and shoes; a grey rubber sole
    'sock': pick(soft='#1a1a1b', slim='#55585b'),
    # slim: a charcoal sneaker on a warm grey cupsole (his plates' grey, never white), a dark outsole, grey laces
    'boot': pick(soft='#19191a', slim='#26292c'), 'sole': pick(soft='#2e2e2f', slim='#6a6c6e'),
    'midsole': '#8f8a80', 'outsole': '#2b2c2e', 'lace': '#5b5e61', 'metal': '#8d9194', 'receiver': '#34383b', 'antenna': '#202224',
    'orrin': '#4ff0d8', 'mud': '#4a3d31',
}
ROUGH = {'top': 0.86, 'trousers': 0.88, 'patch': 0.92, 'boot': 0.6, 'sole': 0.9, 'sock': 0.95, 'skin': 0.55, 'hair': 0.62,
         'metal': 0.42, 'receiver': 0.6, 'antenna': 0.5}

TEXTURE = 1024

# The skeleton (§4, 35 bones): Step 5a's names (KesModel reads thigh/shin/foot), plus a root and twist bones. Each
# maps to the CC0 game-engine rig's bones whose weights it takes.
BONES = [
    ('root', None, ['Root']),
    ('pelvis', 'root', ['pelvis']),
    ('spine_01', 'pelvis', ['spine_01']),
    ('spine_02', 'spine_01', ['spine_02']),
    ('spine_03', 'spine_02', ['spine_03']),
    ('neck', 'spine_03', ['neck_01']),
    ('head', 'neck', ['head']),
]
for _s, _m in (('L', 'l'), ('R', 'r')):
    BONES += [
        (f'shoulder_{_s}', 'spine_03', [f'clavicle_{_m}']),
        (f'upper_arm_{_s}', f'shoulder_{_s}', [f'upperarm_{_m}']),
        (f'forearm_{_s}', f'upper_arm_{_s}', [f'lowerarm_{_m}']),
        (f'forearm_twist_{_s}', f'forearm_{_s}', []),
        (f'hand_{_s}', f'forearm_{_s}', [f'hand_{_m}']),
        (f'thumb_01_{_s}', f'hand_{_s}', [f'thumb_01_{_m}']),
        (f'thumb_02_{_s}', f'thumb_01_{_s}', [f'thumb_02_{_m}', f'thumb_03_{_m}']),
        (f'fingers_01_{_s}', f'hand_{_s}', [f'{f}_01_{_m}' for f in ('index', 'middle', 'ring', 'pinky')]),
        (f'fingers_02_{_s}', f'fingers_01_{_s}',
         [f'{f}_0{k}_{_m}' for f in ('index', 'middle', 'ring', 'pinky') for k in (2, 3)]),
        (f'thigh_{_s}', 'pelvis', [f'thigh_{_m}']),
        (f'thigh_twist_{_s}', f'thigh_{_s}', []),
        (f'shin_{_s}', f'thigh_{_s}', [f'calf_{_m}']),
        (f'foot_{_s}', f'shin_{_s}', [f'foot_{_m}']),
        (f'toe_{_s}', f'foot_{_s}', [f'ball_{_m}']),
    ]
