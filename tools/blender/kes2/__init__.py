"""Kes v2 (ROADMAP Step 5R2; docs/RENDER_3D_PLAN.md §4), built from code by `tools/blender/kes2_bake.py`.

- `config`: the design numbers, colourways and the pinned downloads; `fetch`: gets and checks MakeHuman's CC0 data;
- `mh`, `body`: MakeHuman's base, its macros and targets, joints and weights (the skeleton and the hands);
- `figure`: his body as smooth signed-distance shapes around that skeleton (head, top, trousers), and the cloth's
  sculpted detail for the bakes; `boots`, `gear`, `hair`: boots, bands, ring, receiver, ORRIN's line, hair;
- `geom`: mesh helpers (sections, bands, surface nets, smoothing); `detail`: the small parts' sculpted detail;
- `assemble`: everything in Blender, retopologised by QuadriFlow; `bake`: UVs and Cycles bakes; `paint`: the
  three colourways; `rig`: skeleton and weights; `export`: the GLB, the other albedos and the manifest.
"""
