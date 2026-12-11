"""Kes, a boy of about eleven (GAME_DESIGN §3.0, Art Bible §6), and his clips (GAME_DESIGN §10, ROADMAP Step 5).

- `proportions`: the rest skeleton in metres (no Blender needed);
- `model`: the boy (liner, head, hair, hands, boots, neck ring, receiver, ORRIN's cuff line) and the pod's
  helmet and shell, hidden unless asked for;
- `rig`: the armature (IK legs and arms with pole targets, a 3-bone spine, neck, head-look, fingers), the skin
  weights and the posing helpers the clips use;
- `clips`: the clips as key poses on the rig's controls;
- `sprites`: side-on renders with the flip-safe sprite light rig, one PNG per frame, anchored on the simulation's
  feet point.

Units: 1 Blender unit = 1 m. The game draws 74 u per metre (GAME_DESIGN §3.0), so Kes, 1.405 m, is 104 u tall.
Kes faces +X, his left is +Y, his soles rest on z = 0. The sprite camera looks along +Y, so it sees his right side.
"""
