---
name: cosmic-drift-art
description: Use before making, importing, recoloring, or reviewing any Cosmic Drift art, VFX texture, or sound (Blender bakes, procedural painters, CC0 packs). Holds the look B v2 (grounded) rules, palette, readability rules, ambient-life rules, and the asset pipeline for this repo.
---

# Cosmic Drift art and asset pipeline

The authority is **docs/ART_BIBLE.md** (v2, the grounded look B, 2026-12-05; look B locked 2026-11-28; it replaces spec §9.1–§9.2). The game design is docs/GAME_DESIGN.md v3. Also read spec §9.3–§9.9, §10.5 and §13.7–13.8. Production steps are in docs/ART_UI_B_PLAN.md. This file is the working summary.

## Look (Art Bible §1–§4)
- **Overall (v2):** cold, grounded, industrial: rusted steel, poured concrete, wet rock, crystal, in the dark. Sci-fi stays, but never a space opera: no neon, no lasers, no sleek glowing ships, no arcade effects.
- **Light (v2):** a dim, pale Heartstar from the upper left; pale, dim crystal light; flickering cold floodlights; rusted amber emergency beacons. Motes only inside shafts.
- **Surfaces (v2):** wet (roughness 0.15–0.25) beside dry (about 0.85); normal maps; grime decals; worn light-catching edges on grabbable ledges; contact dirt and drag marks. `mats.rock_fractured(wet=, grime=, puddles=)`: puddles broad and flat, seeps on steep faces only, no puddles on repeating tiles (gloss on bumpy, sloped or crumbling rock reads as glitter from the 10° camera).
- **Atmosphere:** aerial perspective (far layers fade toward the sky), ground fog, soft light shafts, sparse warm motes, bloom on emitters only, grain very fine or off.
- **Target frame:** `docs/art/craft-pass/craft.jpg` (Step 2 v2); B1a's `docs/art/look-lock/look-B-v2.png` for everything the craft pass did not change. Check every asset against it.
- **Rock is real and broken, never chiselled or flat-shaded** (the owner rejected that as "an animated film"): the B1a ledge (`tools/blender/lookdev/craft.py` `ledge`) in cold charcoal with `mats.rock_fractured`: a few deep fractures carved into the geometry (`FRACTURES`), with branches, running over the lip down the face; a crumbling lip with chunks missing, stains, moss; no gravel on walk tops, never a crack web.
- **Never smooth clay:** rock is crisp strata, blocks, fracture creases and grit, flat shaded (`craft.ledge`, `craft.crag`); no smooth shading or soft noise blobs.
- **Nine depth layers** (spec 9.3 asks 5+), each in its own fog and parallax speed (`craft_pass.DEPTH`).
- **Sets are grounded** (owner, 2026-12-04): cliffs, rock spurs, far structures and fog; never floating islands in the sky (Art Bible §6).
- **One key light per room** (Art Bible v2.2 §3): mostly cold, dim neutral frames; one main light that shows the way, the threat or the puzzle's key part; colour only in small accents. In a greyscale copy, the brightest area is where the player should look.
- **Darkness comes from fog between layers**, not a black vignette: far layers sink into cold slate haze (`craft_pass.DEPTH`), mist sheets between layers, a dim Heartstar glowing through.

## Palette (Art Bible §2)
- Sky `#04070B`→`#13303A`; fog `#0F2229`; rock `#14181B`/`#21272B`, lit tops `#4D5653`.
- Crystal glow `#5CCDBE`; human lamps `#FF9E3D`; rusted beacons `#F08A32`; cold floodlights `#D6E2E6`; star key `#EBDCC0` (v2.3, Step 4d).
- Friendly tech and ORRIN `#4FF0D8` (dim); hidden shards `#FFC24A` (dim). Nebula Cores are gone.
- **Danger `#FF3B2E` is for small hazard warnings only** (v2): creatures never glow red; the Threat highlight setting adds a red rim.
- Kes is a boy of about eleven (owner, 2026-12-05); sets are at a child's scale (1 m = 74 u). In the pod only (the first two minutes) he wears a too-big child's pressure suit with a rounded helmet and a dim teal visor line; then he sheds the helmet and shell (v2.1, Art Bible §6). For the rest of the game: bare-headed, dark untidy hair, the suit's quilted liner a size too big (sleeves rolled and strapped), heavy boots, the steel neck ring the helmet locked onto, the pod's receiver clipped to his chest, and ORRIN's thin teal line on the wrist cuff (it flickers at story moments). Colours: the approved dusk key (`kes.py` `SCHEMES['dusk']`: graphite, warm grey, a rust accent), matte, nothing white or gold (owner, 2026-12-04). No red shirt, yellow raincoat, hood, glowing eyes or blank mask face.
- Every colour is in `src/theme/style-tokens.json` (the one style file; Blender's `looks.py` and the game's `ThemePalette.ts`/`tokens.css` read it). Never hard-code colours in game code: use the theme modules.

## Rules that are easy to break
- **No all-round outlines or glows on characters.**
  - The sprite rig is flip-safe (no left/right light).
  - Side light is a screen-space rim on the edge facing the star, applied by the engine (or `comp.rim_light_dir` in lookdev).
- **Feet are planted:**
  - Both soles flat (`kes.plant`).
  - A soft contact pool plus a dark core under each foot.
  - Feet sink 1 px into the grit.
- **Nothing in sync:** flicker, blinking and idles get per-instance random timing. The kit gives each crystal cluster its own `glow`.
- **Foreground occluders are allowed:** big rocks and crystal shards in front of the walk line, dark and sparse, fading to about 50% when they overlap Kes or an enemy, never hiding a threat, pickup, landing spot or telegraph.
- **No visible repetition:** at least four variants per tile type, hand-placed decor clusters, one unique set piece or world moment per level section.
- **Ambient life stays off walkable tops and away from the player's path:** mites, roots, smoke, the far giant. It never uses the danger red and never collides. Under reduced motion it holds still or is absent.
- **Readability:**
  - Kes reads by silhouette (small bare head, oversized liner, neck ring) and value.
  - Creatures read by shape, motion and sound, never a red glow.
  - Hidden shards are dim gold and turn slowly; things to use have a worn, light-catching edge.
  - Walkable tops are lit; one-way platforms look thin (grates and rails).
  - Telegraphs last at least 300 ms and change shape and value.
  - Every frame reads in grayscale.

## Scenes are real 2.5D sets (owner, 2026-12-04, spec §0.9)
- The game is a cinematic 2.5D puzzle-adventure (Inside, Limbo, Little Nightmares), not a tile platformer.
- Each level's play plane is a Blender set rendered with the gameplay camera (orthographic, 10° tilt, 1 u = 1 px,
  supersampled ×2), over invisible collision: one layout writes the level JSON, the dressing and the art
  (`tools/blender/kepler_slice.py`). Walkable surfaces sit on the 64 u grid.
- The engine draws what moves or flickers: crystals (`dec_crystal` + glow), foreground occluders (`fg_kepler`),
  the depth layers (`bg_kepler_*`), mist, shafts, motes. Leave those out of the set render.

## Where art comes from (best first)
1. **Blender with the studio kit** (craft guidance in the `scenario-blender-*` skills; model from an owner reference with `blender-image-to-3d`) (`tools/blender/studio/`: stage, figure, shapes, mats, comp, looks, qa). It is deterministic (seeded; `zlib.crc32`, never Python's `hash`).
   - Characters: `figure.skin_body` plus plates fitted at rest.
   - Lookdev: `npm run art:lookdev`.
   - Bakes: `npm run art:bake`.
   - `bpy` 5.3: import `bpy` before `bmesh` or `mathutils`.
2. **CC0 packs** from `tools/assets-fetch/packs.json` (`npm run assets:fetch`): particles, smoke, UI sounds, impacts.
   - Recolour to the palette (greyscale source × tint, additive for glows).
   - Add a `LICENSES.csv` row.
   - New CC0 props or textures (Poly Haven, ambientCG, Kenney) come a batch at a time, each with the owner's OK.
3. **Procedural painters** (`src/assets/painters/NeoCelestial.ts`): the built-in fallback for every key. Keep them deterministic.
4. **No AI-generated images** (Art Bible §11).

## Shipping rules
- Every drawn texture key is in the manifest (`tests/unit/procedural-art.test.ts` checks this).
- Replacing art needs no code: same key, same frame names (strips name frames "0".."N").
- Run `python3 -I tools/blender/studio/qa.py SHEET --cell WxH --frames N --feet 3 --grounded RANGES` on every sheet. It checks size and budget, frames, feet line, clipping, fringe and hash.
- Textures ≤ 2048 px a side. Characters render at 2× density.
- Effects:
  - Per-effect particle budgets.
  - Global caps 300/600/1200 (Battery/Balanced/High).
  - Render-side RNG only (never the simulation's).
- Sound:
  - Synth recipes in `src/audio/SynthRecipes.ts` are the fallback per key.
  - A recorded file replaces a key, normalized to −16 LUFS.
  - Ambience uses a reverb send for echo.
- Provenance for every shipped file goes in `assets_src/LICENSES.csv` (`key, source, author_or_tool, license, date, prompt_or_seed, notes`).
