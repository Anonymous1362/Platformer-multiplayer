"""Kes v2.2's looks (the owner, 2026-12-13: "keep this look saved ... then try this as a new look. if I don't like
it switch back"): the build's settings that differ between them, side by side, so either can be rebuilt.

- 'soft': take 3 (commit e1a2799), the first one on MakeHuman's body: a soft build, clothes with room, turned-up
  trousers, a deep-grooved fringe of soft locks, a collar that follows the top's own neck.
- 'slim': take 4, the owner's seven notes on take 3: a slimmer, lankier build, clothes that hug lightly, a clean hem
  above the ankle, thin-soled slip-ons, a slimmer collar with a level ring at its base, matte hair in broad planes
  with angled tufts, a few broad creases only.

The active look is KES_LOOK from the environment, else DEFAULT. Modules read their look-dependent settings at import
through `pick`, so one build is one look.
"""

import os

LOOKS = ('soft', 'slim')
DEFAULT = 'slim'
ACTIVE = os.environ.get('KES_LOOK', DEFAULT)
if ACTIVE not in LOOKS:
    raise ValueError(f'KES_LOOK must be one of {LOOKS}, not {ACTIVE!r}')


def pick(**values):
    """The value for the active look: pick(soft=..., slim=...)."""
    missing = [name for name in LOOKS if name not in values]
    if missing:
        raise KeyError(f'no value for the look(s) {missing}')
    return values[ACTIVE]
