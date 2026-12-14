# Huskfall: the switch to real-time 3D (plan, 2026-12-11)

**Status:** the owner decided the switch on 2026-12-11 ("switch to three.js"). This plan says how; the owner
approved it on 2026-12-11 ("go 5R1"). **5R1 is done** (2026-12-11, report in `docs/HANDOFF.md`) and **passed the
owner's phone test** (2026-12-12, a Redmi 9 with a Mali-G52 GPU: `docs/DEVICES.md`); the owner said to go on with
5R2. It replaces Step 5b (the ~820-frame sprite set) and changes GAME_DESIGN §10.1 from option A (baked sprites) to
option B (real-time 3D). Sources are listed at the end.

## 1. What we take from INSIDE, and what we never take

The rule stays (GAME_DESIGN §0, Art Bible): **the feel of INSIDE, never its content.**

**Never:**

- The boy's design: his outfit (red long-sleeved shirt with one sleeve pushed up, black trousers, white socks, black
  shoes), his blank face, his haircut, his exact animations.
- Models of him from Sketchfab, DeviantArt or game rips, even when the upload says CC0 or CC-BY. An uploader can only
  license what they own, and the character belongs to Playdead. A fan "CC0" label gives us no rights to it.
- Their levels, creatures, story beats or shots.

A lookalike would also hurt us where it counts: store review, press and award juries read it as a knock-off, which is
the "slop" we want to avoid.

**We take the craft, which is public and general:**

- A real 3D world drawn live, played side-on along one line, seen by a perspective camera that moves and turns.
- A small, slim child with real proportions, a quiet face and muted clothes, whose body tells the story.
- Movement as a continuum of speeds with smooth blends. Playdead's audio talk lists the boy's footstep keys by speed:
  idle, sneak, walk, jog, run, sprint.
- Breathing driven by effort: an intensity that rises with exertion and falls at rest, one breath per two steps when
  running, the breath held on a jump and released with an exhale on landing, each breath driving an additive chest
  animation. Cloth rustle generated from the body's motion (elbow speed).
- Rendering craft from Playdead's GDC 2016 talk: separately authored diffuse, specular and bounce light, analytic
  ambient occlusion, local shadowed volumetric fog, dithering against banding, temporal anti-aliasing; and their Unite
  2016 talk on stutter-free 60 fps (loading assets during play without hitches).
- Art direction from Playdead's blog (Marek Bogdan, 2016): sketch environments by subtracting "until only the essence
  remained"; later detail is "subtle texture, not high contrast clutter"; modelling and lighting detail set by the
  distance from the camera and the gameplay or story focus; simple rooms that "owe everything to detailed lighting";
  cheap tricks where they work (moving-light shadows at the boy's feet were decals).

## 2. The claims from the Gemini screenshots, checked

| Claim | Verdict |
| --- | --- |
| The boy is about 2,300 triangles | **Not established.** The number matches a fan recreation on Sketchfab (2.3k triangles, 1.3k vertices), not Playdead's model. No official count was found. |
| Mitten hands, no separate fingers | **Unverified.** No source found. |
| Animation team led by Andreas Normand Grøntved | **Roughly right.** He is Playdead's lead animator on INSIDE and co-presented the GDC 2017 talk on the game's ending. "Led the team" is not confirmed in those words. |
| He has walk and run only | **False.** The audio talk keys six bands from speed: idle (< 0.07), sneak (< 0.37), walk (< 0.70), jog (< 0.92), run (< 1.30), sprint (≥ 1.30), in the game's own speed units. |
| Capsule collider, ragdoll deaths, foot and hand IK | **Plausible, not confirmed** by a primary source. They are standard techniques; we use them on our own terms (§5). |
| The world is rendered live in 3D | **True** (a heavily modified Unity, per Playdead's own blog). |
| A GDC talk "Animating INSIDE" | **False.** It is not in Playdead's list of their INSIDE talks; the animation-related one is "Huddle up!" (GDC 2017, the ending). |
| "Subtract until only the essence remains" (Marek Bogdan) | **True, but about environments**, not the characters ("The Bits and Pieces", 2016). |
| No normal maps, flat colours, almost no texture | **Overstated.** Bogdan writes that later detail was "subtle texture, not high contrast clutter"; nothing about normal maps. |
| Bones named Spine1, Spine2, Chest; one palm bone; 35–45 bones | **Unverified guesses** that match a standard game rig. No source. |
| Phaser 4 already uses KTX2/Basis sprite atlases | **False** for Phaser 4.2.1 (checked in Step 5a: no Basis transcoder). |

What the numbers mean: **triangles** are the small flat pieces a 3D model is made of. A 2,300-triangle body is very
light; a phone draws hundreds of thousands a frame. **Frames** in a real-time 3D game are not a fixed count: the
animation is evaluated every screen refresh (60–120 times a second), blending clips as he moves.

## 3. The engine: Three.js for the world, the same simulation

**Stays:** the simulation (`src/core`: rules, collisions, determinism, replays), input, audio, the Preact UI, settings,
saves, levels' collision, tests, Capacitor and the APK.

**New, `src/render3d/` (Three.js):** scene, camera rig, lights, fog, post-processing, Kes, creatures, effects, and the
asset loader (glTF models, KTX2 textures). Three.js ships the KTX2/Basis transcoder, so compressed textures (ASTC or
ETC2 on phones) come with it: the question left open in Step 5a closes.

**Removed at the end of the port:** Phaser, sprite sheets, the painted parallax layers and the 2D rim filter.

**The play line on a track:** each level gains a `track`, a 3D curve per section. The simulation keeps its 2D map:
its x is the distance along the track, its y the height. At a bend the sets wrap around it and the camera turns with
it, so the world reads as one deep space. Stepping into depth (doors, lockers, vents, GAME_DESIGN §4.4) stays a
scripted short path between parallel lanes.

**Camera:** a perspective lens (about 35–40° field of view) set back to give the approved 1.3× framing, side-on to the
track, 60% ahead. The feel built in Step 4e carries over in track space: handheld drift, the elastic follow, the drop
look, the threat midpoint, room pulls.

**Light and look:**

- Static sets lit in Blender (Cycles) and baked to lightmaps.
- One real-time key light per room with soft shadows on Kes, creatures and moving props.
- Light probes for bounce light on moving things.
- Height fog and local volumetric light shafts (low-resolution ray marching on High only).
- Soft contact shadow and ambient occlusion under Kes from capsules.
- Film grain and dithering against banding.
- Temporal anti-aliasing on High, FXAA below.

**Phone budget per frame:** about 100 draw calls, at most about 250k triangles in view, textures within spec §18.4
(Low 160 MB), shaders compiled during loading, rooms streamed in without hitches.

**Measured on the owner's phone (5R1, 2026-12-12; `docs/DEVICES.md`):** a Redmi 9 (Mali-G52 MC2, 2020) draws
42–45 million pixels a second at the spike's look on every tier: 55 fps at 0.77 MP (Battery), 33 fps at 1.37 MP
(Balanced), about 20 fps at 2.14 MP (High). Draw calls (7) and triangles (21k) are far from mattering; 4× MSAA and
the shadow map's size cost almost nothing (a tile-based GPU). **Pixels are the budget.** So, for 5R4:

- **This phone is the Low reference device.** Every perf gate runs on it (or on a measured equivalent).
- **A frame-time governor sets the render scale** (dynamic resolution) to hold 60 fps, starting low and stepping up
  while frames have room, with a floor near the CSS size (pixel ratio about 0.9); below the floor it caps at a steady
  30 fps instead. The fixed default tier goes (it opened this phone at 30 fps). The tiers keep their features
  (shadow size, MSAA, effects); the governor owns the pixels.
- **Every effect of the real look gets a cost per pixel**, measured on this phone before it ships: post in one pass
  (grain, dither, vignette, FXAA), shafts and local fog at quarter resolution, foreground and fog-card overdraw kept
  low. The spike's look costs about 23 ns a pixel there; the budget for the full look is about 35–45 ns, which holds
  60 fps at about 0.4 MP (about the stage's CSS size) and 30 fps at about 0.8 MP.
- MSAA stays where it is cheap (tile-based GPUs); it is not where the time goes.

The renderer only reads the simulation, as now: determinism, replays and every simulation test are unaffected.

## 4. Kes v2: original, slim, fair-skinned

INSIDE's official height for the boy isn't published, so we set our own.

- **Height:** 1.32 m, a boy of about 9 or 10. The collider stays 40 × 88 u, so every tuned jump is unchanged; the
  world scale becomes 79 u per metre (the 3D sets are rebuilt anyway).
- **Body:**
  - The head about 1/5.6 of his height.
  - Narrow shoulders, about 0.27 m.
  - Slim limbs that taper (thigh to knee to ankle, upper arm to forearm to wrist).
  - Small hands: four fingers moving together, a separate thumb, a curl for grips.
  - Small feet.
- **Face (the owner, 2026-12-12, replacing pick a):** a smooth, pale face with no features (no eyes, nose, mouth or
  ears): an oval fitted to MakeHuman's child skull, a soft jaw and a small chin on a slim neck. The first Kes v2 had
  MakeHuman's real face and anatomy; the owner found the face uncanny and the build "toned".
- **Build (the owner, 2026-12-12):** MakeHuman's child body with soft settings, so no muscle shows; narrow, sloped
  shoulders; a relaxed A-pose, arms about 40 degrees down, legs together; his clothes have room in them.
- **Hair (v2.2):** black, a short boy's cut, not swept to one side, sculpted and smooth-shaded: a fringe of separate
  soft locks of different lengths over the forehead, sideburns, grooves flowing from a whorl at the crown, and a nape
  that thins into the neck.
- **Outfit (keeps the story, GAME_DESIGN §3.0):**
  - The suit's thin base liner: a long-sleeved top with a soft high collar (the soft look's holds the neck ring; the
    slim look has no ring, the owner 2026-12-13), the receiver clipped at the chest, ORRIN's thin teal line on the
    right cuff.
  - Slim, straight liner trousers with turned-up cuffs over black socks, into small black shoes (v2.2; the knee
    patches stay in the texture).
  - No single pushed-up sleeve and no red: those are the INSIDE boy's. (The slim look rolls both sleeves back once
    above the wrist, the owner 2026-12-13.)
  - Folds sculpted at the elbows, the backs of the knees, the waist and the shoulders, baked into normal maps; the real
    light makes their shadows.
- **Colours:** three muted options for the owner to pick at step 5R2 (washed teal-grey and charcoal, faded olive and
  slate, dusty blue and brown-black).
- **Mesh:** 4–8k triangles of clean topology with loops at the joints, one 1024² texture set (colour, roughness and
  occlusion, and a normal map for the folds, seams and hair), KTX2 from Step 5R4 (WebP until its encoder comes). The
  silhouette and clean bends matter more than the count.
- **Looks (the owner, 2026-12-13):** two looks are kept side by side in `tools/blender/kes2/looks.py`, picked by
  KES_LOOK. 'slim' (the default) is a slender boy with a child's proportions and torso (thigh and shin about equal,
  knees at 0.27 of his height, a child's rounder torso with no V-shape or chest, a large head on a short neck, a
  child's arms and wrists), standing relaxed with his arms down and his upper back rounded, head up (dressed in an
  A-pose, then lowered and bent, so no join tears): a pullover that hangs straight from the chest and back, slim at the sides, a fine-ribbed mock collar with a rolled top and no ring, both sleeves rolled back once
  above the wrist (ORRIN's line on the right roll), open hems with the cloth's thickness, black cargo trousers that
  hang straight from the seat with a gap between the legs and taper to a hem above the ankle (a flapped pocket on
  each thigh), grey socks, charcoal sneakers on a warm grey cupsole (laces, a tongue, a padded collar, a heel tab),
  and a kid's haircut. 'soft' is take 3, with a softer build, roomier clothes, turn-ups, a high collar holding the ring and
  a fringe of soft locks. The owner picks one before checkpoint B.
- **How (as built, `tools/blender/kes2/`; v2.2, takes 3 and 4):**
  - His body is MakeHuman's child base (MPFB2's data, CC0): reshaped by its targets, posed (forearms eased straight,
    legs brought in, hands relaxed), and dressed by moving its own surface. The clothes are smoothed and stand off the
    skin, get room (`tailor`), and get soft folds where clothes bunch. Its real hands and feet are kept; its low
    topology (`male1591`) is the game body.
  - The slim look's clothes hang as cloth does (`tailor.hang`, `tailor.torso_hull`): each trouser leg is the leg's
    profile pulled taut (straight over the calf, the knee and the back of the thigh), the pullover is stretched round
    each slice's convex hull (across the chest, never into a hollow). Hems, cuffs and the pullover's edge are open
    lips (`gear.lip_profile`): a clean edge with the cloth's thickness and a shadow under it.
  - The shoes are shells grown from his feet (`shoes`; the slim look's are sneakers: a cupsole, seams pressed into
    the upper, a padded collar, bar laces, a tongue and a heel tab); the head is a smooth shape fitted to the MakeHuman skull
    (`head`); the hair is one sculpted shape with its own fringe locks (`hair2`). The collar, ring, cuffs, hem,
    turn-ups and receiver are modelled by script (`gear`). The head, hair and shoes are retopologised by script
    (QuadriFlow).
  - Folds, seams, knee patches, ribbing and hair strands sculpted on dense twins and baked (Cycles) into the normal
    and occlusion maps; the colourways painted from the bakes.
  - The credit goes in `docs/CREDITS.md`.
- **Rig (35 bones; the list below counts 35, not "about 45"):**
  - root, pelvis, 3 spine bones, neck, head;
  - per side: clavicle, upper arm, forearm with a twist bone, hand, a 2-bone thumb, a 2-bone finger group; thigh with
    a twist bone, shin, foot, toe.
  - The skeleton goes to the game as a glTF skin. IK and head-look run live in the game (two-bone IK), not baked into
    clips.

## 5. How he moves: original clips, studio method

- **Method:**
  - Clips keyframed in Blender by script for stylised moves.
  - Motion-capture references for natural weight, retargeted to his proportions and cleaned by hand. The CMU motion
    database is free to use inside products; its host needs the owner's OK when that step starts.
- **Speeds:**
  - The simulation's pace already runs tiptoe 60, walk 140 and run 330 u/s; a blend space covers everything between,
    with a jog in the middle.
  - Strides match speed and foot plants stay in phase, so feet never slide.
  - Clips are authored at 30 fps and played at the screen's rate with interpolation.
- **Posture:**
  - The lean grows with speed: hips forward, the chest slightly forward and rounded at a full run, the head level and
    looking ahead.
  - Arms pump with the stride; a low hunch when sneaking.
- **Transitions:**
  - Starts lean into the first step; stops take two or three braking steps and stumble out of a full run.
  - Turns plant and pivot.
  - Landings compress with the height of the fall; skids plant the lead foot.
- **Live layers:**
  - Foot IK on slopes and steps.
  - Hand IK on ledges, boxes, ladders and levers.
  - The head turns toward threats and things to use.
  - Breathing driven by effort, tied to the voice system (§1).
  - A flinch from bright flashes; a changed gait in water.
- **Events:** footsteps, grabs and scuffs from the clips drive sounds and dust. They replace today's stride timer.
- **Deaths:** a render-only ragdoll where the design calls for it. The simulation never sees it.
- **Clip list:** GAME_DESIGN §10.2, with frame counts becoming durations.

## 6. World art at studio level, not "AI slop"

- Each room is built as a 3D set in Blender from the level layout; the collision keeps coming from the same source.
  Sets use modular kits broken up by unique hero pieces.
- Materials start from CC0 scans (Poly Haven, ambientCG), graded to the Art Bible's palette and weathered by hand.
- One key light per room, fog to separate depth, dark foreground silhouettes. Nothing placed without a reason in play
  or story.
- **Gates for every level:**
  - a grayscale read;
  - a phone-size read;
  - a side-by-side check against the Art Bible boards;
  - no text on screen in play.

## 7. Steps (replace 5b; Step 6 follows on the new renderer)

| Step | What | Effort | Ultracode |
| --- | --- | --- | --- |
| 5R1 ✅ | **3D spike** (done; phone-tested 2026-12-12): Three.js in the app behind `?render=3d`: the gym from its level data as simple 3D blocks on a track with one bend; the camera rig turning through it; the Step 5a Kes exported to glTF with idle, run and climb blending, plus foot IK; key light, shadow, fog and one baked lightmap; a debug APK; measured on the owner's phone (frame rate, memory, load time, heat). Stop. | Max | Off |
| 5R2 | **Kes v2:** MakeHuman base to the original design in §4, three colour options, a turnaround lit in Three.js, rig and skin. The owner picks. Stop. | Max | Off |
| 5R3 | **Movement:** the locomotion blend space, transitions, IK, head-look, breathing, events to sound. | Extra | On (clip batches) |
| 5R4 | **Renderer port:** the whole world, effects, quality tiers and post in Three.js; Phaser removed; tests and the APK updated. | Max | Off |
| 5R5 | **3D level pipeline:** the gym and the Kepler slice rebuilt as baked 3D sets. | Extra | On (kit pieces) |

Each step ends green locally and in CI, pushed, and stops for the owner's OK.

## 8. Costs and risks

- **Effort:** bigger than the sprite path now, cheaper later. There are no frame bakes, and Kes with every clip should
  fit in a few MB.
- **Phone GPU:** measured (5R1, §3): the owner's 2020 phone holds 55 fps at the spike's look at 0.77 MP and is
  limited only by pixels. Fallbacks, in order: the governor's lower render scale; a steady 30 fps; shadows on Kes
  only; no volumetrics on Low.
- **Shader hitches in the Android WebView:** shaders compile during loading.
- **Rules that change** (recorded as the owner's decision):
  - AGENTS.md's "Phaser 4 only";
  - the spec's Phaser mandate (Part IV).
- **New dependencies, each a DECISIONS line when added:**
  - `three` at runtime (5R1);
  - glTF and KTX2 build tools (`@gltf-transform/cli`, KTX-Software's `toktx`);
  - maybe a physics library for render-only ragdolls;
  - maybe `postprocessing` (pmndrs, MIT) for bloom and grading in 5R4.
- **Suggested elsewhere and not used:**
  - React Three Fiber: we draw with plain Three.js, and the UI is Preact.
  - A physics engine (Rapier) for gameplay: the simulation is our own and deterministic.
  - AI mesh generators (Meshy, Rodin) for Kes: messy topology, an inconsistent look and licence terms.
  - A Blender MCP bridge: our Blender runs headless by script and renders its own previews.
  - Mixamo: needs the owner's Adobe account; at most a motion reference, retargeted, never the shipped animation.

## 9. Sites

Allowed for this environment on 2026-12-11:

- research: `www.schmid.dk`, `www.gameanim.com`, `blog.playdead.com`, `gdcvault.com`;
- MakeHuman: `static.makehumancommunity.org`, `extensions.blender.org`;
- tools: `github.com`, `objects.githubusercontent.com`;
- textures: `polyhaven.com`, `api.polyhaven.com`, `dl.polyhaven.org`, `ambientcg.com`.

To ask for later, at the step that needs them:

- motion capture: `mocap.cs.cmu.edu`;
- sounds: `freesound.org` (CC0 only).

Mixamo needs an Adobe account, so the owner would download from it.

## Sources

- [Playdead: INSIDE presentations](https://blog.playdead.com/articles/inside_presentations/inside_publications.html) (the list of their talks and PDFs)
- [Jakob Schmid, "The Boy from INSIDE", AES 2016](https://www.schmid.dk/talks/2016-02-11-aes/schmid-AES_2016-The_Boy_from_INSIDE.pdf) (speed keys, breathing, cloth)
- [80.lv: The rendering of INSIDE](https://80.lv/articles/the-rendering-of-inside-low-complexity-high-fidelity) and [GDC Vault: Low Complexity, High Fidelity](https://gdcvault.com/play/1023002/contactUs)
- [GDC Vault: Huddle up! Making the [SPOILER] of INSIDE](https://www.gdcvault.com/play/1024472/Huddle-up-Making-the-SPOILER) and [Game Anim: interview with Andreas Normand Grøntved](https://www.gameanim.com/2018/03/02/interview-playdeads-andreas-normand-grontved/)
- [Sketchfab: fan model "INSIDE game protagonist"](https://sketchfab.com/3d-models/inside-game-protagonist-model-81cab2c8549c48c3b9fbf1419c82a7ef) (source of the 2.3k-triangle number) and [Sketchfab licenses](https://sketchfab.com/licenses)
- [MakeHuman licensing](https://static.makehumancommunity.org/about/license.html) and [MPFB on Blender Extensions](https://extensions.blender.org/add-ons/mpfb/)
- [Playdead blog: The Bits and Pieces](https://blog.playdead.com/articles/the_bits_and_pieces/bits_and_pieces.html) and [The Lighting of INSIDE](https://blog.playdead.com/articles/the_lighting_of_inside/lighting_of_inside.html) (Marek Bogdan, 2016)
- [Inside (video game), Wikipedia](https://en.wikipedia.org/wiki/Inside_(video_game))
