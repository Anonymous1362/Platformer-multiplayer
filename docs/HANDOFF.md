# Handoff

State: Pass 2A, Pass 2B and Art & UI B Steps 1–3b are merged (#4–#12). **Step 4, moves and camera, is merged** (#13), and so is the CI fix (#14). `main` is green again after #16 (run 47642238371; run #114's `audio.spec.ts` now waits on game time). Issue #1 is closed. **Step 4b, the grounded turn (docs only), with its patch v3.1 and the owner's picks (v3.2), is approved** (2026-12-05 late evening) (4b is commit 140c0a4 on `ccr-f2221422-h9aasd`, not merged; the patch is on `ccr-383a9378-fga4ab`, which was fast-forwarded onto 140c0a4, so a PR from it carries both). **Step 4c, strip fighting, is approved and merged** (#15). **Step 4d part 1, the camera test and the handheld feel, is done** (2026-12-06, PR #16 from `claude/step-4d-camera-look-qluxx8`; CI runs on pull requests and `main` only, and the PR's run builds the phone's debug APK). **The camera is picked: 1.3×** (the owner asked Claude to choose for the Inside look; 55% ahead then, 60% since Step 4e part 2). **Step 4d part 2, the v2 look at the picked camera, is done; Step 4d is approved and merged** (#16, 2026-12-06). **Step 4e part 1, controls, is done and merged** (#17). **Step 4e part 2, Inside's controls, automatic moves and Inside's camera movement, is done and merged** (2026-12-10, #18; `docs/CONTROLS_PLAN.md` plus the owner's 5 screenshots about Inside's camera). **Step 5a, Kes's rig and the 3-clip spike, is done** (2026-12-10, PR #19 from `ccr-be91244d-s8ambl`, CI green, run 48728668081; report below): it waits for the owner's OK before 5b. **The owner approved the 3D plan (2026-12-11, "go 5R1"), and Step 5R1, the 3D spike, is done and merged** (2026-12-11, PR #20 from `claude/vibrant-wozniak-wejg70`, CI green, run 48847501348; merged 2026-12-12; report below). **The owner's phone test passed** (2026-12-12, Redmi 9; `docs/DEVICES.md`) and the owner said go on with **Step 5R2, Kes v2: done** (2026-12-12, PR #21 from `claude/magical-gates-xk0esw`, CI green, run 48946165198; remade after the owner's notes; report below): it waits for the owner's colourway pick and OK before 5R3. **GAME_DESIGN v4, the 4-hour cut, is approved** (2026-12-12, all ten decisions as recommended, with ROADMAP v7 and Art Bible v2.4; DECISIONS). **Kes v2.2, takes 3 and 4** (after the owner's notes on v2.1 and v2.2 and their "it looks worse" on the low-poly take): back on MakeHuman's child body (DECISIONS 2026-12-13). Two looks, `tools/blender/kes2/looks.py` (KES_LOOK): 'slim' (take 4, the default, the owner's seven notes, reworked 2026-12-13 after the "last chance" notes: hung clothes with open hems, slim cargo trousers, grey socks, charcoal sneakers on a warm grey cupsole, no neck ring; then a child's torso, a relaxed arms-down pose, a pullover hanging straight from the chest, a gap between the trouser legs, rolled sleeves with ORRIN on the right roll, a ribbed collar; then fuller wrists, a slimmer top and `kes-v22-mood.jpg` (him in the game's kind of light); then a child's arm lengths and the upper back rounded by bending the dressed figure (`assemble.bend_upper`; `KES_HIDE=collar` and the `collar_*`/`armpit*` preview shots check the joins); then, compared side by side with the owner's reference (a fan model, measured only, not copied or committed; DECISIONS 2026-12-14), a rounder child's torso, shorter thighs, a larger head on a shorter neck, fuller limbs, dressed in an A-pose (`KES_POSE=apose`) and then stood (`assemble.lower_arms`, `bend_upper`); `KES_FAST=1 KES_SHOTS=legs,feet,...` renders quick previews) and 'soft' (take 3, saved). Checkpoint A, flat-colour renders of both (`kes-v22-*.jpg` and `kes-v22-soft-*.jpg` on the plan page, from `tools/blender/kes2_review.py`): the owner picks a look and OKs checkpoint B (bakes, textures, rig, the game file, the viewer and tests). The GLB in PR #21 is still the first Kes v2 until then. `docs/GAME_DESIGN.md` is the design (working title **Huskfall**; the repo, package, code names and save keys stay `cosmic-drift`/`cd`): it overrides spec Parts I–III where they disagree (spec §0.9). Read it before any gameplay or art work. The plan page in the artifacts tab (https://claude.ai/artifact/KmDR7xJBhWM81gpNZVcYsb, private to the owner) mirrors GAME_DESIGN, ROADMAP and this file; republish it after each step. It is built from the docs: `python3 -I tools/plan_page/build.py` writes `dist-plan/index.html` (`tools/plan_page/page.json` holds the header, the route of steps, the tabs and the owner's open decisions); publish that file as the artifact's `index.html` with publish_files, which keeps its pictures. Manual mode. The owner lets the agent open pull requests and pull on its own (2026-12-06); the owner merges. Ask the owner before using any outside site. Owner phone checks still open: docs/DEVICES.md and the 2A "no long tasks on a Mid device" check.

**Owner review of v3 (2026-12-05 evening; GAME_DESIGN §14.4, v3.1):** the owner's notes plus 20 screenshots of a Gemini review.

1. checkpoints (v3.3, the owner: "like Inside") right before each danger and at the start of each puzzle room; a death resets the challenge; most deaths cost 5–15 s, a puzzle room up to about 45 s; back in under 1.5 s (replaces "about 5–10 s back");
2. difficulty like those games: timing and thinking, deaths expected, always a way through (§4.6); the owner's chain example is a trap, the chain run (§5.2);
3. the Follower, the Hands, the Nannies and the Father are cut (they read as a family);
4. **picked: the Stilt, Glassbloom, the Sampler, the Moored, the Winch** (§5.1; Gemini's five, the Stilt changed to feel floor tremors, because a blind sound-hunter is Little Nightmares' Janitor); the Clutch and the Moth go to the bank;
5. naming: "the" plus a plain word, no jobs or family, never shown in the game (§5.0);
6. **picked: the Lure with Kes's own pod tag** (§14.3): the empty spire, the looped voice, the rack of tags, the empty pod with his hatch number, the board of his rooms, his own "Hello?"; clues from minute one; Kes was never aboard the *Lantern*;
7. Kes sheds the helmet and shell in the first two minutes: the liner, the neck ring, the receiver, ORRIN on the wrist cuff; cold beats replace suit failures (confirmed by the owner);
8. **picked: Huskfall** (§14.5), the working title in the docs; a web search found no game by that name; the direct store check and the lock come at Step 15; the title screen changes at Step 9;
9. the look: the same family of games, never a copy (§0); v3.3 adds the owner's follow-ups that night: fair timing windows (§4.6: a gap you must use is ≥ 1 s on Normal; the 0.3 s Stilt-and-Glassbloom room fixed), the camera's handheld feel for Step 4d (§3.3), and left and right only, as already decided (§4.4); v3.2 adds Art Bible v2.2's one key light per room (mostly cold neutral frames, small colour accents, no single bright garment on Kes).

The picks came late in the evening through Gemini's prompt (5 more screenshots, with Gemini's 8.5/10 scores, taken as opinion: nothing is built yet).

**Owner decisions (2026-12-05, "go 4b"; GAME_DESIGN §14.2):** after two rounds of research screenshots (68 from the owner's design chats, 21 from a review of the plan):

1. no fighting (traps and heavy objects are the only weapons);
2. one-hit deaths, no bars (back in under 1.5 s; checkpoints changed to room starts in v3.1);
3. no pre-rendered movies (Level 1 opens in the pod, Chapter 1 ends in play);
4. the story twist: three options (GAME_DESIGN §14.3; new options in v3.1);
5. creatures: the owner turned down the earlier names and behaviours; v3's four were cut in v3.1 (a menu now);
6. Star Shards are silent secrets (no shop, no upgrades);
7. Standard controls by default, Extended as an option; touch Gestures by default, Buttons as an option;
8. Art Bible v2 now, and the Kepler slice re-graded in Step 4d;
9. the camera test (1.3×, 1.6×, 2.0×) at the start of Step 4d;
10. Cosmic Drift stays the working title until the store page;
11. a store search for name clashes is approved once there are candidates;
12. effort: 4b Extra, 4c Extra, 4d Max, 4e Extra, ultracode off;
13. **Kes is a boy of about eleven** (replaces "a man"): same 104 u collider and Step 4 numbers, the world drawn at a child's scale (1 m = 74 u).

The feel of Inside, Limbo and Little Nightmares, never their content: no creature that does one of their signature things.

**Owner's phone test, round 1** (2026-12-10, a screen recording): running took too long a drag (fixed: 36 px runs; DECISIONS), and the gym's wade zone slowed Kes invisibly (fixed: a pool); commit a429567, CI green (run 48592124184). The owner asked to analyse each next video the same way: extract frames (`ffmpeg -vf fps=0.5,scale=...,tile=...`), look for bugs and errors, fix, and report.

**Owner's phone test, round 2** (2026-12-10, a second recording; the owner: "make it perfect Inside feel so I can merge and move to the next session", no more test rounds): the controls and camera worked; fixed the on-screen text and icons that break §9.3 (captions off by default with settings version 2, no Crawler "!", no level-complete toast) and the near-invisible catwalk (DECISIONS); commit 870605f, CI green (run 48603884192).

**The owner switched to real-time 3D** (2026-12-11, after seeing Step 5a): Three.js for the world, Kes redesigned (Kes v2) and animated live. `docs/RENDER_3D_PLAN.md` holds the plan, the checked research on INSIDE and the new steps 5R1–5R5, which replace 5b. The owner approved it with the "go 5R1" message (2026-12-11). The phone test passed on 2026-12-12; **next: 5R2 (Kes v2), Max, ultracode off.** The network now allows the research and CC0 asset hosts in the plan's §9. Each step stops for the owner's OK.

**Step 5R2 report** (2026-12-12; PR #21, CI green, run 48946165198; decisions in DECISIONS, the plan in `docs/RENDER_3D_PLAN.md` §4):

- **The owner's notes changed the design mid-step** (2026-12-12): the first Kes v2 (MakeHuman's real face and anatomy) "looks bad", "has details on face", "his build is toned", the face "not look like actual face boy and round". The owner also sent a GLB named for Playdead's INSIDE boy ("use this model and edit"): not used, opened or committed (the rule of 2026-12-11: no fan model of him). Kes v2 was rebuilt in the direction asked: a smooth egg-shaped head with no features, a slim soft build that shows no muscle, clothes with room in them; his own collar and ring, receiver, ORRIN line, knee patches, pod boots, side-parted hair, no red.
- **Opening it**: `?view=kes` on the web build (or the APK's web view): the game file turning under the game's light (`light3d.json`'s sun and sky), buttons for the three colourways, three poses (relaxed, stride, rest) and three distances (game, close, head); a drag turns him; `?q=` as in the spike; `?test=1` adds `window.__CD_KES__`.
- **The file**: `public/assets3d/char_kes_v2.glb` (716 KB): 7,290 triangles (3,512 for head, top, trousers and hands; the rest boots, bands, ring, receiver, ORRIN's line and hair 1,064), 3,681 vertices, one material with a 1024 px albedo, normal map and occlusion-roughness-metal map (WebP in the GLB; KTX2 in 5R4), a second for ORRIN's emissive line; skinned to 35 bones, four weights a vertex; no clips (5R3). The other two albedos: 100 KB (olive), 106 KB (blue). Its numbers: `src/render3d/kes2.json`; types and poses: `src/render3d/KesV2.ts`; the viewer: `src/render3d/KesViewer.ts` (routed in `src/main.ts`).
- **How it is built** (`npm run art:kes2`, about 9 minutes on 4 cores; `tools/blender/kes2_bake.py`, package `tools/blender/kes2/`): `fetch.py` (MakeHuman's CC0 data, checksummed, into the ignored `assets_src/third_party/`), `mh.py` and `body.py` (the base, its macros and targets, joints, weights to 35 bones), `figure.py` (the forearms straightened from MakeHuman's A-pose; head, top and trousers as signed distance fields, meshed by surface nets and retopologised by QuadriFlow; the cloth's folds, seams, knee patches and wear for the bakes), `gear.py` (collar, cuffs and hem as swept bands, ORRIN's line, boot rims, the ring, the receiver), `boots.py`, `hair.py` (about fifty flat locks along a flow field, meshed the same way, strand grooves and tones for the bakes), `detail.py`, `bake.py` (UVs, Cycles bakes with the parts pulled apart so none picks up another, occlusion with them together), `paint.py` (three colourways from the bakes in numpy), `rig.py` (skeleton, nearest-surface weights; the collar follows the upper spine), `export.py` (scale to 1.32 m, materials, GLB, manifest). `--reuse --work DIR` keeps the bakes when only the painting changes.
- **Gotchas**: QuadriFlow refuses edges under 0.1 mm in any unit, so it runs a hundred times larger, after an OpenVDB voxel remesh and a degenerate-edge clean-up when surface nets leave a non-manifold spot; `bpy` must import before `bmesh` and `mathutils`; edit-mode operators need the view layer's active object set; pinned UV packing ignores `average_islands_scale`.

**Step 5R1 phone test and Game Design v4** (2026-12-12; DECISIONS):

- **The phone test** (the owner's Redmi 9, Mali-G52 MC2, Android 12; full numbers in `docs/DEVICES.md`): Battery 55 fps (the 5-minute soak 54.7, cool, battery 94 to 92%), Balanced 33, High about 20; first frame 0.9 s; heap flat at 11–14 MB. Every tier draws 42–45 million pixels a second: pixels are the budget. For 5R4 (`docs/RENDER_3D_PLAN.md` §3): this phone is the Low reference device, a frame-time governor owns the render scale, and every effect gets a measured cost per pixel. The spike opened at 30 fps because Balanced is the default; the governor replaces the default tier.
- **The owner's questions** (14 screenshots of a Gemini answer: a 4-hour game like INSIDE, Limbo and Little Nightmares; are the shards and secret rooms "AI slop"; demo length; chapter select; a new story; better creatures and details; a studio-level production good enough for awards). Checked by web search: GAME_DESIGN §14.6 has the table, DECISIONS the sources.
- **GAME_DESIGN v4 (proposed):** one world in five acts, about 3.5–4 hours (§2, §11); the approved story core told whole, with two endings (§14.3); twelve shelters instead of the Star Shards and the Echoes (§7, §9.3); Act 1 (30–35 min) is the free part (§2); the five creatures each with an arc and an end, no new ones (§5.1); the quality bar (§15); the ten decisions for the owner (§14.6). Art Bible v2.4 adds the detail standard (§10b). ROADMAP v7: Phase D is Act 1 (Step 12, a vertical slice of its first ten minutes; Step 13, the whole act and the free part's build), Phase E is Acts 2–5 (Step 14 alpha in greybox, Steps 15–18 an act each, Step 19 beta to v1.0), Phase F the Friends Edition (proposed after v1.0), and a production pipeline every act goes through (paper, greybox, playtest, art, audio, polish).
- **Why the cut:** the genre's best-loved games take about 3.5–4 hours; four of the five planets had no story and would have been filler. If the owner turns a part down, that part goes back to v3.5 and v6.4 (git).

**Step 5R1 report** (2026-12-11; decisions in DECISIONS, the owner's phone steps in `docs/DEVICES.md`):

- **Opening it**: `?render=3d` on the web build. The debug APK from PR #20's CI run opens 3D by default (CI builds it with `VITE_RENDER=3d`); `?render=2d` or the panel's **2D game** button goes back. `?q=battery|balanced|high` picks the tier (balanced by default), `?bench=60` starts the benchmark, `?test=1` adds the `window.__CD_3D__` hooks, `?level=` works as in 2D.
- **The route**: `src/main.ts` is a 3 KB router that imports `src/app/Main2D.ts` (the old `main.ts`, moved) or `src/render3d/Spike3D.ts`; `ViewportGuards.applyStageSize` is shared; `CameraRig` takes a `RigCamera` interface (Phaser's camera still fits). Phaser never loads on the 3D route (rule `render3d-never-reaches-phaser`, proven by a canary in `layer-rules.test.ts`).
- **`src/render3d/`**: `Track.ts` (the track's arcs, `toWorld`, frames), `SetBuilder.ts` (tiles to blocks per material, lightmap UVs, the bake key and hash), `World3D.ts` (renderer, sun and shadow, sky environment, fog, materials, moving platforms, crawler and shard stand-ins, `light3d.json`, the lightmap index), `KesMotion.ts` (pure: clip blend, climb anchor, turn, two-bone IK), `KesModel.ts` (the GLB, its mixer, foot IK), `CameraRig3D.ts` (stand-in camera and lens), `PerfPanel.ts` (chip, panel, benchmark), `Spike3D.ts` (the runner: input, simulation, audio, the Step 4e camera feel, pause, context loss, the report). Data: `light3d.json`, `lightmaps.json`, `kes3d.json`; `content/dressing/test_arena.json` gains `track`.
- **Tools**: `tools/set3d/main.ts` writes a level's set and light for the bake; `tools/blender/set3d_bake.py` bakes it in Cycles (`npm run art:set3d`: 33 s at 256 samples on 4 cores, byte-identical on a re-run); `tools/blender/kes/gltf.py` exports Kes (`npm run art:kes -- gltf`, 21 s). Files: `public/assets3d/char_kes.glb` (728 KB), `public/assets3d/test_arena_lightmap.png` (640 KB).
- **Measured here** (headless Chromium with SwiftShader, which runs the GPU's work on the CPU: a floor, not phone numbers; 844×390): the first 3D frame 1.41 s after navigation (median of 1.76, 1.41, 1.41 s; the 2D game reached ready in 1.31 s on the same runs); 13 draw calls and 21.4k triangles a frame, the shadow pass included; JS heap 11–14 MB; GPU memory estimate 14 MB (Battery) and 23 MB (Balanced). The 60 s benchmark on the gym's recorded run: Battery 58.9 fps (p95 16.8 ms, 14 frames over 33 ms), Balanced 35.8 fps (p95 33.4 ms). JavaScript gzipped: 252 kB on the 3D route (three.js and the spike 176 kB), 491.6 kB on the 2D route (489.3 kB before the split). The Kepler slice also loads in 3D (straight, unbaked, 10 draw calls).
- **Checks**: before any change `npm ci` and `npm run verify` green (555 unit and sim tests, 7 golden). After: `npm run verify` green (54 files, 584 unit and sim tests, 7 golden, both levels lint, build); `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; `PW_CHROMIUM_ONLY=1 npx playwright test --trace off` 105 passed in 4.9 min (WebKit runs in CI). New tests: `render3d-track`, `render3d-set` (with the stale-bake check), `render3d-kes` (blend, climb, turn, IK, lens, the GLB against `kes3d.json`), `layer-rules` (the Phaser rule), `e2e/render3d.spec.ts` (boot, frames, input, benchmark; a browser without WebGL2 must show the notice instead).
- **Gotchas**:
  - Three.js r187: a material without its own `envMap` takes `scene.environment` at `scene.environmentIntensity`, ignoring its own `envMapIntensity`; the spike sets `envMap` on moving things and unbaked props only and never sets `scene.environment`, so baked sets don't get the sky twice. `PCFSoftShadowMap` is gone (it falls back with a warning): `PCFShadowMap` plus `shadow.radius`. `texture.channel = 1` reads the `uv1` attribute. Lightmaps are irradiance: Cycles' light pass × π.
  - Changing `SetBuilder`, a track, `light3d.json` or the gym's tiles makes the bake stale: `render3d-set.test.ts` fails until `npm run art:set3d` runs again. The game skips a bake whose key differs and draws the set lit by the sky alone.
  - The benchmark swaps the run for the gym's autopilot replay and hands back a fresh run when it ends.
  - The Kes GLB is one-sided; its only open edge is the hair cap's rim, over the scalp.
  - CI run 48850752147 (a docs-only commit, code identical to green run 48847501348) failed the 2D controller-menu test in Chromium twice: once the Start press found the game already paused, once the page reported no focus. Both fit the page losing focus or its WebGL context while the 3D tests ran beside it in software; it never reproduced here (59 runs, some with the CPU saturated). Now the level logs why it paused itself (`interrupted (blur)`, `WebGL context lost`), the test starts from a focused, running page and prints focus, pause and that log if it fails again, and the 3D e2e test runs at Battery.
- **Not in the spike** (5R3–5R5): light probes (moving things take the sky environment), post-processing (grain, FXAA or TAA), volumetric light, contact shadows under Kes, KTX2 textures, ragdolls, effects (dust, sparks), the HUD and menus in 3D (pause is a tap notice), set dressing beyond blocks, bakes for other levels. Crawlers and shards are stand-ins (a dome, a crystal).
- **For 5R2 and 5R3** (the owner's "go 5R1" message): Rigify, the CMU motion-capture database (its host `mocap.cs.cmu.edu` must be allowed when 5R3 starts), keyframing by script and a render-only physics library for ragdolls are approved (DECISIONS). The target is the weight and quality of INSIDE's motion, never its boy's own animations or look.
- **Ledger**: `public/assets/LICENSES.csv` gains rows for both 3D files and for `char_kes` (the Step 5a atlas had none).
- **Owner feedback on the spike** (2026-12-11): the gym is a test of the moves (yes, plain blocks until 5R5). Its seven shard rows looked like coins in an endless runner, so they are gone (GAME_DESIGN v3.5: secrets hide in the world like INSIDE's orbs and Limbo's eggs; DECISIONS). The golden replays were re-recorded for the new level hash (inputs unchanged) and the lightmap re-baked (the same image under the new key). Still to change: the simulation's magnet pickup and the floating, spinning shard (the Kepler slice's one hidden shard) give way to Kes reaching for it in its hiding place when Step 10 builds the pickup. Tools found earlier and needed later (a hand lamp, a power cell) are in Step 6. The roadmap (v6.4) lists 5a and 5R1–5R5 with their effort.

**Step 5a report** (2026-12-10; decisions in DECISIONS, pictures in `docs/art/kes-rig/`):

- **The rig** (`tools/blender/kes/`, `npm run art:kes -- preview|poses|clips|spike`): Kes as a boy of about eleven, 1.405 m (104 u), in the quilted dusk liner with the neck ring, the receiver on his chest, rust straps and ORRIN's teal arc on the right cuff; untidy dark hair, worn boots, mud to the knees. One armature: root, centre of gravity, pelvis, a 3-bone spine, neck, head and a `look` target (head-look and look-back), clavicles, IK legs and arms with pole targets, feet that follow their IK targets, two-bone fingers and thumbs. The helmet (with a cracked visor) and the shell are meshes on the same armature in the `kes_pod` collection, shown only for the pod. Skin weights are computed (segment distance with soft-min, smoothed), not painted. Known weak spot: the shoulders fold when the arms go high (a clavicle lift fixes the hang; 5b's reach clips need care).
- **The spike's clips**: idle (48 frames, breathing, a slight turn toward the camera), run (16 frames, 330 u/s), scramble up (16 frames, timed by the climb's 33 ticks, a knee brace on the lip). Rendered at 2x (148 px per metre) with the Step 4d sprite camera, 1x by an exact 2:1 reduction.
- **The pipeline**: frames trimmed and packed into one page per density (1024×512 at 1x, 2048×1024 at 2x, lossless WebP), the frame table in `src/render/world/kes/kesAtlas.json` (clips, travel, events, frame rows), the manifest entry `char_kes` with both files and `density`. In the game: the registry loads the 1x or the 2x page (`fileForDensity`, `textureDensity`), `addKesFrames` adds the trimmed frames with their anchors as pivots, and `PlayerSprite` draws Kes (one image, the rim as before) with `kesFrame` choosing the frame; the old hero sheet stays the fallback. Checked frame by frame in Chromium: the hang has his hands on the ledge corner, the climb ends on the idle exactly where the simulation stands him.
- **Memory**: Kes's page is +2.0 MB of texture memory at 1x and +8.0 MB at 2x (the game's own counter in the gym: 85.4 → 87.4 and 93.4 MB; RGBA8, no mipmaps). Files: 292 KB (1x) and 830 KB (2x) as lossless WebP (PNG 391 KB and 1.29 MB; lossy WebP q90 133 KB and 271 KB). The memory and speed runs used PNG pages of the same sizes, which decode to the same textures. JS heap unchanged within noise (29–36 MB). The frame table is 12 KB for 80 frames.
- **Speed**: boot to the first playable frame, median of 3, local server: no difference beyond noise (Battery 1486 → 1526 ms; High 2875 → 2713 ms at 1x, 2869 ms at 2x; at 4× CPU throttling 4790 → 4363 ms and 5829 → 5388/5733 ms). Main-thread script per simulation tick while the gym replay plays: 0.81 → 0.85 ms (Battery), 3.52 → 2.97/3.05 ms (High), 4.10 → 4.63 ms and 13.53 → 13.78/13.56 ms at 4× throttling: the run-to-run noise is larger than any difference. The frame choice itself costs about 75 ns a call (the old hero's 25 ns), and Kes is one quad where the hero was two. Frame intervals here are the software renderer's (SwiftShader: about 67 ms on Battery, 300 ms on High) and the same for both; a real-GPU check comes with the next phone test.
- **Bake speed**: about 1.07 s a frame (48 samples, 4 cores): the spike's 80 frames in 86 s; the first set's 820 frames about 15 min.
- **Projection for 5b**: the spike's mean trimmed frame is 14.6k px at 2x (idle 11.8k, run 23.3k, climb 14.6k). About 820 frames make about 13 MP at 2x (16–22 MP of pages, 64–88 MB RGBA8, High tier only) and a quarter of that at 1x (16–22 MB). With the gym's 85 MB and the old hero's two sheets (6.5 MB) dropped, that is about 100 MB at 1x and 145–165 MB at 2x, inside spec §18.4's budgets (Low 160, Mid 256, High 384 MB).
- **Compressed textures** (GAME_DESIGN §10.1 named KTX2/Basis): Phaser 4.2.1 has no Basis transcoder (KTX2/Basis would need a new runtime dependency); it loads KTX v1 and PVR with ASTC, ETC2 and S3TC. ASTC 4×4 or ETC2 would cut Kes's texture memory to a quarter, but an encoder is a new build dependency, and the budget above holds without it. Recommendation for the owner: keep lossless WebP pages for 5b and add KTX1 (ASTC with an ETC2 fallback) only if a device check runs short of memory.
- **For 5b**: more than one page per density (the registry loads one file per key: give each page its own key, or teach it multi-page atlases); load the frame table with the pages rather than bundling it once it grows past about 100 KB; the controller's 2–3 frame crossfades need a second image per player; feed the clip events to the sounds (footsteps now come from a stride timer in `GameAudio`); new clips for the moves that borrow frames now (hangs, bars, ladders, air, slide, vault, recoveries, deaths).

What Step 5a added (2026-12-10; numbers in DECISIONS):

- **Blender** (`tools/blender/kes/`): `proportions.py` (landmarks, bpy-free), `geo.py` (parametric shapes, tubes, the `Parts` mesh builder with vertex groups), `rig.py` (armature, constraints, pole solving, posing helpers in root space), `model.py` (liner from a skin-modifier cage, head and hair from signed fields, hands, boots, gear, pod meshes, materials on a rest-position attribute), `poses.py` (stress poses), `clips.py` (the three clips as parameter keys; `CLIPS` with frames, fps, loop, travel, events), `sprites.py` (clip camera and anchors), `scene.py`; `tools/blender/studio/atlas.py` (trim, MaxRects, 2:1 reduction, frame rows, JSON through Prettier); `tools/blender/kes_bake.py` (`npm run art:kes`).
- **Game**: `src/render/world/kes/` (`kesAtlas.json`, `KesAtlas.ts` with the schema, `kesFrame`, `advanceRunPhase`; `KesFrames.ts` with `addKesFrames`, `kesDensity`); `AssetRegistry` `density` option and `fileForDensity`; `textureDensity` in `QualityGovernor.ts`, chosen in `createGame.ts`; `PlayerSprite` draws Kes when his frames exist; `char_kes` in `LEVEL_TEXTURES` with a 2×2 procedural stand-in.
- **Tests**: `tests/unit/kes-atlas.test.ts` (frame table against the manifest, both densities in step, events, run rate, frame choice, climb anchors); `asset-registry.test.ts` (density pick and size check, `textureDensity`). The boot e2e already requires every manifest image, `char_kes` included, to load with no warnings.

Gotchas learned in Step 5a:

- `bpy` 5.3 must be imported before `bmesh` and `mathutils`. A Blender IK target is the target bone's head; pole angles are solved numerically so the rest pose stays exact. `pb.matrix` writes need the parents updated first (`view_layer.update()`).
- Materials on deforming meshes read a stored rest-position attribute (`rest`): object coordinates swim as the body moves.
- Derive a mesh from another with `mesh.copy()` (then edit it through bmesh) to keep its vertex group names; a new mesh written from bmesh has none.
- The manifest's safe-path rule refuses `@` in file names (`char_kes_2x.webp`, not `@2x`). Generated JSON goes through Prettier (`atlas.write_json`), or `format:check` fails.
- Phaser 4 frames with `customPivot` keep the pivot on the game position under `flipX` (`TransformerImage`), and `setFrame` copies the pivot into the origin; trimmed frames keep their full (untrimmed) size as the image's width and height, so origins come out right.
- Phaser does not scale the canvas by `devicePixelRatio`: sizes in CSS px are canvas pixels.
- Frame-exact browser checks: `page.clock.install()` before `goto`, then `pauseAt` and `runFor(17)` steps one tick (used for the climb sheet).

What Step 4e part 2 added (2026-12-10; numbers in DECISIONS):

- **Simulation** (`src/core/player`): `paceFor` (analog pace with a walk band; `GameConfig.player.walkStick`, `walkStickTop`, `runStick`, `tiptoeSpeedUps`), `readIntent` returns `{dir, pace, up, down, grab}`; `lowGapAhead`/`enterLowGap` (auto crouch, crawl and slide; `updateStance` stands when there is room); `Ledges.edgeToLower`, `tryLowerHang`, `stepLowerHang` (mode `lowerHang`, 24 ticks; `releaseDownFirst`), and `stepHang` climbs when pushing toward the wall; `Ladders`: the air catch needs Grab, Up or Down, Down + Jump lets go; `slipControl`, the air brake; `src/core/level/Zones.ts` (`movementZonesAt`, `coverAhead`) and `ZoneChecks.ts` (`movementZoneIssues`, used by LevelLint). New player flags `sneaking`, `wading`, `slipping`, `ducking`, `tucked`, `releaseDownFirst` are hashed and reset by `Hazards`. Down never crouches.
- **Input**: `src/input/TouchControls.ts`, `TouchGestures.ts` and `TouchLayout.ts` rewritten (one zone; finger roles `pending` → `move` after 10 px or `other` after resting 220 ms or landing second; `FlickUpDetector`; `flickUpJumps`, `flickDownSends`; `dragDeflection`/`dragStick` map the drag's length straight to the pace with `DRAG` (8, 16, 26, 36 px; trail 40 px), and the settings' stick tuning reaches only the controller; `update(now)` each frame times the holds). `ControlStyle.ts` is gone; `MoveConstants.ts` keeps the shared numbers. Bindings: no `run` or `crouch`. `TouchControlView` draws only the pause icon. Settings: `controls` is deadzone, saturation, curve and haptics.
- **Camera** (`src/render/fx/CameraFraming.ts`, `CameraFeel.ts`): 60% ahead; `turnMs` 800 smoothstep turn; a deadzone (`restX`); the velocity lead across is the whole lag (`velocityLeadX` 1), eased in, gated at 100 u/s; no `catchUp` across (the stop drifts about 20 u past); `levelFloorProbe(level)` feeds the drop look; `ThreatPoint.chasing` (LevelScene: every creature not asleep; chasing in alert, engage, windup, attack) for the midpoint pull and the ×0.84 chase zoom; `camera_room` zones (`roomPull` 0.5); zoom eases at 2.5% a frame. `Effects`: shake only for a hard landing and a deadly fall.
- **Tests**: `tests/sim/inside-moves.test.ts` (new), `tests/input/controls.test.ts` (new), `gestures` and `touch` rewritten, `camera-framing` and `camera-feel` extended; `layout-editor.spec.ts`, `layout-presets.test.ts` and `control-style.test.ts` deleted with their code; e2e `play.spec.ts` drives real touches (CDP, one test under 4× CPU throttling) and DOM TouchEvents for two thumbs.

Gotchas learned in Step 4e part 2:

- The input axis is quantized to 1/127: 0.5 arrives as 0.504. Tests that need an exact pace use the quantized `stick()` helper; the pace curve has a flat walk band so keyboard Walk still walks at 140.
- `placePlayer` starts Kes standing in the air: to put him inside a low tunnel, set `crouching` and step once (`crouchAt`).
- `edgeToLower` takes a `CollisionWorld` (`{ level, platforms }`), not the `WorldState`.
- `CameraFraming` needs `reset()` before `update()`: its deadzone rest starts at 0 and would clamp to a body width from Kes.
- The camera's deadzone means a teleport without `reset()` frames Kes at the deadzone's edge; respawns call `reset()`.
- `FlickUpDetector` keeps the last sample from before its window (a gap in touch events means the finger rested): CI's slow runner delivers each CDP touch event a frame apart, so a flick's events can arrive hundreds of ms apart.

What Step 4e part 1 added (2026-12-06; the Control style, Touch mode, Buttons and `ControlStyle.ts` were removed in part 2):

- **Control style** (`controls.style`: `standard` default, `extended`; GAME_DESIGN §3.2): `src/input/ControlStyle.ts` (pure): `styledMoveX` (Extended caps |x| at `WALK_DEFLECTION` 0.5 unless Run is held, then any push past `MOVE_DEADZONE` 0.2 runs), `CrouchToggle`, and `LocalButton` (Run bit 8, Crouch bit 9, above the sim's held mask). The keyboard and gamepad adapters shape their own output (`setStyle`); the router keeps the crouch toggle (a held Down; off on Up, a Run press, a second Crouch, and after a Jump tick) and strips the local bits (`crouchToggled`, `clearCrouch`). The simulation, the frame and replays are unchanged.
- **Bindings**: `KEY_ACTIONS` gain `run` (Shift) and `crouch` (C), `PAD_ACTIONS` gain `run` (RT) and `crouch` (B); the pad's Grab (`gadget`) is X (was Y). Labels say Grab; old saves fill the new actions with defaults.
- **Touch mode** (`controls.touchMode`: `gestures` default, `buttons`): `TouchLayout` has `mode` and `actionZone`; Gestures has only the pause button, the move half (a floating stick anywhere in it) and the action half; `hitTest` returns `move` or `action` there. Buttons add `run` and `crouch` (Extended only; the old Dash and Parry spots); Simple hides Grab. `src/input/TouchGestures.ts` (pure): `GESTURE` (swipe 28 px, hold 220 ms within 16 px, undecided after 600 ms is ignored), `classifyGesture`, `GestureContext`, `swipePressesJump`.
- **`TouchControls`**: both modes; the Gestures stick's centre trails the thumb by one radius and sends Up or Down only when dragged more vertically than sideways; the action finger: a swipe up holds Up (plus one Jump press unless at a ladder without a sideways thumb), a swipe down holds Down (plus Jump on a one-way floor), a hold holds Grab, a flick seen only at the lift counts for one tick; `update(nowMs)` each frame times the holds; a new touch mode releases every finger; the Buttons Run is a lock until the stick finger lifts.
- **The scene's hints**: `src/core/player/Standing.ts` `standingHints(player, world)` (read-only: on a ladder, a ladder up, a ladder down, a one-way floor) and `Ladders.ladderReach`; `LevelScene.frame` passes them to `GameInput.setGestureContext` before `input.frame()`.
- **View and settings**: `TouchControlView` hides the idle stick in Gestures, labels RUN and CROUCH, glows Run while locked and Crouch while toggled (`update(crouchToggled)`), and rebuilds when a button's role or position changes (it compared radii only). Settings → Controls: Control style and Touch controls rows (the hint explains the gestures); the editor, stick type, size and opacity rows show only in Buttons. The layout editor and `TouchLayoutStore` know Run and Crouch.
- **Tests**: `tests/input/control-style.test.ts` and `tests/input/gestures.test.ts` (new: the rules, the adapters, and both styles and the gestures driven through the real simulation: walk and run speeds, slide, crouch-jump drop-through, ladder climb, catwalk drop); `bindings`, `devices`, `settings` updated; e2e: `play.spec.ts` (the button tests seed Buttons; a new real-touch Gestures test), `layout-editor.spec.ts` (Buttons seeded; Gestures default, Buttons and Extended rows), `pseudo-locale.spec.ts` (Buttons + Extended for the editor and labels).

Gotchas learned in Step 4e:

- `src/input` may import only `core/InputTypes.ts`: thresholds it shares with the simulation are copied (`WALK_DEFLECTION`, `MOVE_DEADZONE`, `VERTICAL_THRESHOLD`) and a unit test ties them to `GameConfig`.
- Jump + Up at a ladder grabs it and then lets go (`grab` keeps the jump buffer, `stepLadder` jumps off); Down + Jump on a ladder top climbs down and then lets go. That is why the gestures read the scene's hints instead of always pressing Jump.
- The router sees a Run press only as a change between two ticks: a test that releases and presses Run again must run a tick in between.
- The crouch toggle flips inside `nextFrame()`; check `crouchToggled` after it.
- The gym's catwalk (x 72–77) drops into a deadly 9-tile pit: dropping through it kills Kes (expected).
- Settings seeded in e2e tests go through `localStorage['cd.settings']` in an init script (per-field parsing fills the rest); Gestures are the default, so tests that drive on-screen buttons seed `touchMode: 'buttons'`.
- CDP touch moves wait for a frame: each `Input.dispatchTouchEvent` returns only after the next frame, so a test that awaits a swipe's events one by one stretches the swipe on a slow runner past the hold (0.22 s) or give-up (0.6 s) time. Send a swipe's events together (`Promise.all`). PR #17's first CI run failed this way; `Emulation.setCPUThrottlingRate` 25 reproduces it locally.

What Step 4d part 2 added (2026-12-06):

- **Style tokens v2** (`src/theme/style-tokens.json`, Art Bible v2.3): a paler, dimmer Heartstar (glow, key, rim, shafts and motes paler; `glowStrength` 0.9, `dark.starGlow` 0.45), paler crystals, a colder grade (saturation 0.74, cool lift and gain), `dark.cold` (the cold cast on the play plane in Blender's craft pass), darker front and fore haze and foreground, and two new lights: `light.flood` (cold floodlights, later rooms) and `light.beacon` (rusted amber, `Palette.beacon`).
- **The Kepler slice re-baked at the picked camera** (`tools/blender/kepler_slice.py`): `PX_PER_U` 1.3, so the chunks are 1997 × 1102 px for 1536 u (the engine scales each art piece by `1 / pxPerU`, a new optional field of the dressing's play pieces; `TerrainView`). The floating island is a rock spur out of the chasm fog (`spur`, solid to the bottom in the level JSON: columns 26–34); the catwalk stands on a rusted steel trestle with a beacon box; the pylons and the catwalk's rails are at a child's scale (`CHILD_SCALE` = 74 u per m over the adult 57.8); the rock is wet beside dry with darker grime; the hull plates are rusted, dark steel. `--layout` rewrote `content/levels/kepler/kepler_slice.json` and `content/dressing/kepler_slice.json` (which now lists `beacons`).
- **Wet and grime** (`tools/blender/studio/mats.py` `rock_fractured(wet=, grime=)`): seeps down the steep faces under the lip and a few broad, flat puddles on tops (roughness about 0.2, the bump fades inside them), stronger occlusion and sparse dark stains. The slice uses wet 1.0; the gym kit 0.5 with seeps only (`puddles=False`: it repeats every 512 u); grime 0.7 for both.
- **Beacons** (`src/render/world/BeaconField.ts`, `LookB.BEACON`, `beaconLevel`): each beacon is a small core and a soft halo (`fx_glow`, additive, `Palette.beacon`); a dim idle glow, a 0.2 s flash every 1.4–2.6 s and, every few periods, a double blink; each has its own period and phase (render-side `Random`), so none blink together. Reduce motion holds them at a steady glow. The probe's `look.beacons` counts them.
- **The gym re-tinted**: `tools/blender/kepler_b.py` re-baked the tile kit, the backdrop layers, the crystals and the foreground with the v2 tokens; `bake_background` removes the craft frame's floating islands (`mid_float*`, `far_float*`) after building the scenery, so the other objects keep their seeded shapes. The slice's lamps (`m['beacon']`) are dim amber glass.
- **Evidence**: `node tools/look-proof/capture.mjs --out docs/art/look-v2 --before docs/art/engine-proof` (new `--out` and `--before` options): stills per tier and a before-and-after board in `docs/art/look-v2/`; the MP4 is sent to the owner, and the GIF the tool also writes (8 MB) is deleted, not committed.

Gotchas learned in Step 4d part 2:

- `S.box` and `craft.beam` bake their position into the mesh: moving the object afterwards counts the offset twice. Delete and rebuild instead (`ground_catwalk`).
- Glossy wet rock reads as glitter or frost when it is bumpy, sloped or crumbling: the 10° camera sees the tops at a grazing angle, where they mirror the sky. Puddles must be broad and flat, seeps stay on steep faces, and the repeating kit has no puddles. Check wet masks at native size, not only brightened.
- A full slice bake takes about 16 min (three chunks at density 2), the quick one about 7 min; the kit takes longer. Bakes run `bpy` in-process: stopping the task stops Blender. The kit does not refresh `ASSET_MANIFEST.json`; the slice bake does (`bake.refresh_manifest()`, every baked key), so bake the kit first, then the slice.
- The slice's art is now denser than 1 px per u: anything that places art from the dressing must go through `pxPerU`.
- `kepler_slice.py --layout` writes JSON that Prettier reformats: run `npx prettier --write content/levels/kepler content/dressing` after it, or `format:check` fails.

What Step 4d part 1 added (2026-12-06):

- **`src/render/fx/CameraFeel.ts`** (new, pure, tested): the `FEEL` table; exact spring steps (`criticalStep`, `dampedStep`), `joltVelocity`, `driftWave`, `landingJolt`, `followLeadS`; `CameraFollow`, the soft follow: a critically damped spring per axis (x 6, y 10 rad/s; the target's `omegaY` stiffens y to 16 in fast falls), `catchUp` so a target that stops dead is never passed, then a hold that keeps Kes's body 20–80% across and 10–90% down, then the level's bounds.
- **`CameraFraming.ts`**: `CameraStyle` (`distance`, `ahead`) and `DEFAULT_CAMERA_STYLE` (1.3, 0.6 then; the pick, 1.3 and 0.55); `reset` and `update` take the style (required). The target leads with Kes's velocity by half the springs' lag (x always; y where the height follows him, eased in, dropped at once); falls stiffen y and let go slowly (`fallStiff*`); the look-down lets go at 0.2 per frame.
- **`CameraRig.ts`**: rewritten around `CameraFollow`: `setBounds`, `snap`, `jolt(share)`, `update(target, subject, dtMs)`; the handheld drift, the jolt spring, the trauma shake and the kick are an offset on the follow's centre; `motionScale` (Camera shake, 0 under Reduce motion) scales drift, jolt and kick; `state` for the probe.
- **The dolly** (`LookB.dollyScale`, `dollyOf`, `FRAMED_VIEW_H_U`): `BackdropView` frames each layer for the 1080 u view, then scales it about the view's centre (motes, mist sheets and the wreck too; the stars' tile scale follows the sky); `ForegroundView` scales the occluders and their parallax.
- **Settings**: `gameplay.cameraDistance` ('1.3' | '1.6' | '2.0') and `gameplay.cameraAhead` ('60' | '55'); `Derived.cameraStyle`; the Camera test rows sat under Difficulty in the Gameplay tab. After the pick the settings, `Derived.cameraStyle`, the rows and the strings are gone; `LevelScene` uses `DEFAULT_CAMERA_STYLE` (1.3, 0.55).
- **`LevelScene`**: `framingSubject` has `vx`; `followSubject`; `rig.setBounds` at the start; a `respawned` event for Kes sets `snapCamera`, and the next frame cuts to him; the probe's `camera` (zoom, distance, ahead, the follow's centre, the handheld offset).
- **`Effects`**: a big or hard landing calls `camera.jolt(landingJolt(fall, hard))`; a hard landing keeps its 0.25 trauma. **`FxMath`**: `SHAKE.reducedMotionCap` is 0.
- **Tests**: `tests/unit/camera-feel.test.ts` (new), `camera-framing` (the style; pre-4d expectations pass `{ distance: 1, ahead: 0.6 }`), `look-b` (dolly), `fx-math`, `settings`; `tests/e2e/camera.spec.ts` (new: the defaults, a pick in Settings easing in, the drift), `presentation` (Reduce motion: no shake, no drift), `audio` (game-time wait).
- **Tools**: `tools/look-proof/harness.mjs` (shared by the captures); `tools/camera-test/capture.mjs` made the stills of each distance and framing at 844 × 390, docs/art/camera-test/board.jpg, and the video (removed after the pick; the board stays as the record).

Gotchas learned in Step 4d part 1:

- A follow spring led by more than half its running lag overshoots when Kes stops; `FEEL.velocityLead` stays at 0.5 or less.
- The landing catch must run before the spring step: after it, the exact step has already carried the view past a target that stopped.
- At the gym's spawn the level's left bound holds the view, so Kes stands about 15% across, not 40%.
- The probe's camera x and y are the follow's centre before the handheld offset; Phaser's own bounds clamp the scroll after that.
- The game draws in CSS px (no devicePixelRatio): phone captures use deviceScaleFactor 1 at 844 × 390.
- Phaser caps a frame's delta at 16.7 ms for its first 120 frames (and replaces any delta over 200 ms), and the camera runs on that delta: on a slow runner a few seconds of real time can be a tenth of a second of drift. Browser tests of camera motion wait on ticks (`camera.spec.ts`).

What Step 4c added (2026-12-05 night):

- **No fighting.** `src/core/combat/` and `src/core/DMath.ts` are gone; `LineOfSight.ts` keeps the tile raycast for Crawler sight. `PlayerState` has no HP, shield, heat, invulnerability or knockback; enemies have no HP and drop nothing; `WorldState` has no projectiles. Events gone: shots, hits, hurts, defeats, vents. `hazardHit` carries `lethal`.
- **Death** (`player/Hazards.ts`): `hitHazard` kills unless an assist spares Kes (then the 0.5 s fade to safe ground); `catchPlayer` (a Crawler's charge) kills unless invulnerable. `death.sequenceMs` 1200, then back at the latest checkpoint (`Progress.ts`); the respawn section's creatures reset.
- **The slide** (`PlayerController.ts`: `canSlide`, `startSlide`, `stepSlide`, `slideSpeed`; `Collision.SLIDE_SIZE`; mode `slide`): Down while running. The touch button, the key (Shift) and the pad button (B) for the roll are gone.
- **Input**: `Button` is Jump, Gadget, Interact; the other bits are reserved. No mouse play, no aim (`InputOptions.ts` deleted). Touch roles are `move`, `jump`, `gadget`; Simple shows Jump alone (`presetAutoFire` gone).
- **Presentation**: `HudView` is an empty layer (captions live in it; `setHighContrast`); `HudModel.ts` is gone. `ScreenFx` keeps only the death's dark edges. `Effects` lost hit flashes, recoil and damage numbers; a death gives hit-stop, dark edges and a small shake. Shards: one soft pitch, a faint glow, a slow turn. `GameAudio.frame(world, listenerX, viewWidthU, dtMs)` (no low-HP heartbeat; the captions key stays for later).
- **Settings**: aimMode, shoot, autoFire and damageNumbers removed; their rows and strings too ("Hazards don't kill" is the new label of `hazardNoDamage`).
- **The gym**: `ledgeCorners(level)` (`player/Ledges.ts`) lists the corners Kes can hang from; `TerrainView.drawLedgeWear` gives each a worn, lighter edge. `tests/fixtures/autopilot.ts` jumps each Crawler's charge (`dodgeCharge`: run at it, jump at a 96–170 u gap), slides into the tunnel and holds Down through it, and stops before the roots so Down climbs instead of sliding. Exit at tick 2,611, no deaths, on every difficulty.

Gotchas learned in Step 4c:

- `Harness.until` checks its condition before the first step: step the first slide (or any new input) once before waiting for it to end, or the wait returns at once.
- The slide only starts at 260 u/s: tests need a run-up (`runUp` in `traversal.test.ts`), and Down from a standstill or a walk crouches.
- A slide covers about 200 u, then Kes is crouched and stands up as soon as Down is released, if there is room. A pilot that releases Down short of a tunnel stands up against its wall.
- `Palette.rockEdge` is darker than the walk top (`rockTop`): a highlight drawn in it disappears. Lighter-than-top marks use `rockTop` with a warm `starKey` polish.
- WebKit is not installed in this container: run `npx playwright test --project=chromium` here; CI runs both.

- **4d starting points:**
  - Install Blender as `bpy` (allowed per session; DECISIONS 2026-11-27/28).
  - `npm run art:kit` (about 6 min) and `npm run art:slice` (about 15 min wall on 4 cores).
  - Style values live in `src/theme/style-tokens.json`; evidence comes from `npm run art:proof`.
  - The camera is picked (1.3×, 55% ahead); the slice is baked at 1.3×.

**Superseded (2026-12-05):** the earlier open question about gesture controls (now Step 4e); "Step 5 opens with the camera test" (now Step 4d); the Stalker, Crawler, Seeker, Lurker and Mite designs; Kes as a man. In the evening (v3.1): the Follower, the Hands, the Nannies and the Father; checkpoints 5–10 s back; Kes in the helmet all game; suit failures; v3's three twists; Level 4 "Drive Bay" (now "The Spire"). Late evening (v3.2): Cosmic Drift as the game's name (now Huskfall), the Rescue twist, Small Voice, the Clutch and the Moth for Chapter 1 (banked).

What Step 4 added:

- **Moves** (`src/core/player/`, GAME_DESIGN §3.1, tuning in `GameConfig.player`, every number in DECISIONS): `PlayerController.ts` is the new state machine (modes `ground`, `air`, `hang`, `hangBar`, `climbUp`, `vault`, `ladder`, `roll`, `hardLanding`, `hazardRespawn`, `dead`; crouching and skids are flags on `ground`): walk, run, skid, crouch, the fixed jump (same 72 u apex on every planet) with coyote time and a buffer, air steering, drop-through, the roll, and landings judged by impact speed (`LandingSpeeds`: clean, hard, deadly). `Ledges.ts`: ledge and bar grabs, shimmy, climb-up, vault, and the drop-through regrab lock (`dropRegrabTicks`). `Ladders.ts`: ladders and roots. `PlayerBody.ts`: intent, the collider for each mode, shared helpers. The jetpack, dash, wall slide and jump, slam and variable jump height are gone.
- **Level format**: ramp cells `/ \ a A D d` (`LevelTypes.SLOPES`, exact surfaces in `level/TileShapes.ts`), climb cells `H` (ladder) and `R` (roots), camera zones `camera_lock`, `camera_rail`, `camera_zoom` with an optional `zoom`. `Collision.ts` resolves the box against ramps (it rests on its uphill corner), steps up 48 u on the ground and 14 u in the air, snaps down 16 u, and takes the crouch and roll sizes; `Ground.slopeSink` lowers the sprite onto a ramp (render only). Crawlers walk ramps; shots hit ramp surfaces (`combat/Raycast.ts`); the hurtbox shrinks when Kes crouches or rolls.
- **Camera**: `src/render/fx/CameraFraming.ts` (pure, unit-tested) computes the GAME_DESIGN §3.3 framing, the jump band, the fall look-ahead, the threat pull and the camera zones; `CameraRig` follows it (since Step 4d through `CameraFeel`'s springs, with the handheld feel) and applies its zoom over the base zoom. `LevelScene` feeds it the drawn player and the engaged Crawlers.
- **Input and presentation**: the Roll replaces the dash on every device (input id `dash` kept, labels say Roll); keyboard Up (W, ↑) and Walk (hold Q); the fuel gauge and the Infinite-fuel assist are gone; the touch Roll button shows the roll cooldown ring. Placeholder sounds and dust for rolls, skids, grabs, climbs and hard landings (which also shake a little); footsteps on ladders. Ramps, ladders and roots are drawn with Graphics on tile maps (`TerrainView`); the hero borrows baked clips for the new modes until Step 5 (`SpriteSheets.heroAnimFor`, `heroSquash`).
- **The gym** (`content/levels/dev/test_arena.json`, 150 × 28 at 1.0 g; dressing in `content/dressing/test_arena.json`), left to right: start lane (spawn x 3), ramps (`aA`, `/`, `\`, `Dd`), Crawler 1, a vault block (x 41), a 2-tile spike gap (x 45–46), 2- and 3-tile walls (x 51, 56), a ladder (x 61) up a 4-tile wall to the high shelf (row 13, checkpoint x 66), the catwalk (row 10, x 72–77) over a 4-wide, 9-tile-deep pit (escape ladder x 76), the far shelf, a 6-tile drop to the mid shelf (row 19), roots down (x 93) to the lower floor (row 23, checkpoint x 97), Crawler 2, the crouch tunnel (x 110–115), the lava lift (x 119–128), ice with Crawler 3, the exit (x 146). Zones: a zoom of 0.8 over the climb and drops, a lock on the tunnel, a rail over the lava. It is `DEFAULT_LEVEL`; the slice is `?level=kepler_slice`. `tests/fixtures/autopilot.ts` plays it start to finish with the move set (`tests/sim/arena-run.test.ts`); the `arena_autopilot` golden runs 2,700 ticks and finishes at tick 2,611.
- **Tests**: `tests/sim/traversal.test.ts` (ledges, bars, vault, crouch, roll, landings, ladders, ramps), `movement.test.ts` and `reach.test.ts` rewritten (the derived jump reach per planet), `tests/unit/camera-framing.test.ts`; the tunneling property tests cover ramps and ladders; the golden replays are re-recorded.

Gotchas learned in Step 4:

- (2026-12-05) CI runs again on `main` after every merge, and that run can fail where the PR run passed: the runner is a different, sometimes slower machine. Read its log before calling a merge broken. On CI each e2e test has 90 s (`playwright.config.ts`); waits for Kes to travel still go on game time with their own long caps, and `expect.poll`'s default 5 s is real time, so give any wait for game progress an explicit timeout.
- Rows above the level and columns outside it count as solid. Any upward scan must be bounded: the vault's search for the top of a full-height wall never ended and hung a whole test run.
- Phaser 4's Graphics `fillPoints` and `strokePoints` want `Vector2` instances (type and lint errors otherwise); ramps are drawn as triangle pairs (`TerrainView.quad`) and lines.
- A drop-through is decided in the middle of a tick: work out "ignore one-way" where it is used, not at the top of the tick, or Kes lands back on the catwalk he left. After the drop, grabs wait until the hands are past it (`dropRegrabTicks`), or he hangs from it again.
- Bars are caught only while falling. A catwalk 3 tiles above the floor is caught at the jump's apex with 8 u to spare; one only 2 tiles up would hang Kes with his feet on the floor.
- The jump buffer counts the press tick: a press up to 6 ticks before the first grounded tick jumps on it.
- Vitest hides `console.log` from passing tests here. To watch a pilot tick by tick, run a scratch script with `npx tsx` against `tests/fixtures/levels.ts` (that is how the drop-through regrab showed up).
- After changing the gym: `tests/sim/arena-run.test.ts`, then `npm run golden:record`; the hardening e2e replays `arena_autopilot` in the browser and checks its hash. The level's hash ignores formatting (canonical JSON), so Prettier on the level file changes nothing.
- In the browser the game runs far below real time under software rendering: about 20 ticks a second here and less in CI (at most 4 ticks a frame at a few frames a second). An e2e test that has Kes travel must wait on game time (`sim().tick`), not seconds: running to the gym's first Crawler takes about 215 ticks, which took CI more than 20 s (`tests/e2e/accessibility.spec.ts`, `walkUntilCaption`). CI runners vary: one ran the suite in 17.6 min, the next in 27.1 min (under 3 ticks a second), so walking and jumping tests get long caps (`test.setTimeout`); the job limit is 40 min (a slow runner took 28.5). CI run 47341983806 on main, before any Step 4 code, failed the live keyboard run and the keyboard jump the same way: runner speed, not the fixed jump.

What Step 3 added:

- **One style file** `src/theme/style-tokens.json` (look B palette, sky, star, depth table, mist, ground fog, shafts, motes, rim, grade, rock, crystal, metal, lights, semantic and slot colours, CVD alternates, UI tokens). `ThemePalette.ts` (new names: `night`, `rockDark`, `rockTop`, `tech`, `danger`, `shard`, `lamp`…; `PlanetRim` is gone) and `tokens.css` read it; Blender's `looks.py` fills look B from it and `craft_pass.py` takes `DEPTH`, `SKY`, `DARK`, `EYE` and the mist sheets from it (values unchanged). `tools/palette/cvd-search.ts` re-derives the colour-blind alternates.
- **Engine pieces** (`src/render/`): `world/LookB.ts` (Phaser-free: layer table, tier gating `lookFor`, `gradeMatrix`, flicker and flare curves, wrap maths), `world/BackdropView.ts` (painted sky with the broken Heartstar, stars, four wrapped depth layers plus the wreck set piece, a mist sheet in front of each, shafts, far and near motes; `backdropAt` aligns it with the lookdev framing), `world/TerrainView.ts` (look B tile rock for test maps; `art` mode draws a rendered set instead), `world/CrystalField.ts`, `world/ForegroundView.ts`, `world/Dressing.ts` (render-only dressing in `content/dressing/<level>.json`, a stopgap until 2F's `decor`), `fx/RimLight.ts` (custom Phaser 4 filter, two alpha taps toward the star), `fx/PostChain.ts` (grade matrix on Balanced/High, bloom on High, vignette sprite everywhere). Per-foot contact shadows and danger-red telegraphs in `LevelView`. `src/scenes/Levels.ts`: the Kepler slice is the default level; `?level=test_arena` is the mechanics map (all mechanics e2e specs use it).
- **Blender** (`npm run art:kit`, `npm run art:slice`): `tools/blender/kepler_b.py` bakes the periodic rock tiles, the craft scene's depth layers two screens wide and wrapped, the crystals (body + glow sheets) and the foreground occluders (6 min on 4 cores); `tools/blender/kepler_slice.py` writes the slice's collision (`content/levels/kepler/kepler_slice.json`), dressing (`content/dressing/kepler_slice.json`) and play-plane chunks from one layout (33 min CPU, about 15 min wall on 4 cores). `terrain.py` and `backdrop.py` are retired. Art is WebP, under 0.8 MB in all.
- **Evidence** (`npm run art:proof`, needs `npm run build` and `vite preview` on 4173; `CHROME_PATH=/opt/pw-browsers/chromium` here): `tools/look-proof/capture.mjs` takes stills per tier, the board against the craft frame, and a video stepped exactly two simulation ticks per frame under Playwright's paused fake clock (headless SwiftShader renders 2–6 fps), with an autopilot that walks the slice. Outputs in docs/art/engine-proof/; the MP4 is sent to the owner (not committed: `*.mp4` is Git LFS).
- Tests: `tests/unit/style-tokens.test.ts`, `look-b.test.ts`, `kepler-slice.test.ts`; `tests/e2e/look.spec.ts` (tier gating, set terrain, assets loaded, reduced motion).

Gotchas learned in Step 3:

- A power-of-two sprite sheet may be sampled with REPEAT: an opaque bottom row bleeds into the top edge as a thin line. Keep the last rows of such cells empty (`kepler_b.bake_front`).
- The tilted ortho camera's `ortho_scale` (vertical fit, multiplied by cos 10°) also shrinks the width by 1.5%; set chunks fit the width exactly (`sensor_fit = 'HORIZONTAL'`), or neighbouring chunks miss by about 23 u.
- Playwright's installed fake clock still flows with real time; `pauseAt` after boot, or slow screenshots add game time. Until Step 4, a released jump was cut short (variable jump height) and a held one became the jetpack; since Step 4 the jump is fixed, so holding it changes nothing.
- Headless Chrome here picks the Battery tier; force `graphics.preset` in `cd.settings` for High screenshots.
- The restart leak check compares `scene.children.length` within ±4. Look B's tiers differ by about 50 objects, so the check pins the High preset (the governor stepped WebKit down mid-test in CI); anything that spawns a varying number of objects on a timing-dependent event (a landing flare's sparks) needs its own pre-made pool. CI's e2e suite now takes about 19 minutes (job limit raised to 30). GPU texture memory in a level is about 80 MB (B3 checks it on the Mid device).
- Re-baking `kepler_b.py` (crystals checked) matches visually but not byte for byte: at most 2/255 in under 1% of pixels, from Cycles' threaded denoiser. `qa.py`'s hash check therefore proves an unchanged file, not a reproducible bake.

What Step 2 added (no shipped art or game code changed):

- `tools/blender/lookdev/craft.py`: the B1a ledge made broken (`ledge`: relief, bites out of the lip, three carved `FRACTURES`), rubble and chunks, huge boulders behind, mites on the face, the truss catwalk, the chunky pylon, hull plates, rocks and shards in front (`front_layer`), the burst crystal and its fragments.
- `tools/blender/lookdev/craft_pass.py` (`npm run art:craft`, `--quick`, `--cache`, `--compose`, `--only`): renders the frame, Kes's colour keys and close-ups, the idle loop and the burst frames; B1a's background layers sunk into cold fog by depth (`DEPTH`, `SKY`, `DARK`, comp only), a little chasm mist; writes the board (with a before/after crop of the ledge), the parallax pan and the two other GIFs.
- Kit: `mats.rock_fractured` (cold rock, carved fractures, weathering), `mats.crystal_deep`; `figure.plate(crisp=True)`.
- `kes.py`: a man's build, schemes `dusk` and `night`, crisp plates, no glow except the visor line, `far_side` shading, pose `stand` (one foot forward), `idle(J, t)`.
- Art Bible v1.2 (rock and crystal rules), the art skill, DECISIONS, ROADMAP, the plan.

What Step 1 added: spec §0.8, §5.8, §7.7 and in-place edits; docs/ROADMAP.md; Art Bible v1.1; skills `scenario-blender-*` (11) and `blender-image-to-3d` (third-party, reviewed; see `.claude/skills/README.md`). No game code changed.

What B1a added (no shipped art or game code changed):

- docs/ART_BIBLE.md (look B locked; replaces spec §9.1–§9.2 by ADR). `.claude/skills/cosmic-drift-art/SKILL.md` rewritten for look B.
- Kit:
  - `shapes.crystal_cluster` sets a per-object `glow` (crc32 of the name).
  - `mats.crystal(per_object=True)` reads it.
  - `mats.rock(crack=True, lichen=hex)` (large crack cells on walkable tops, 20% of that on faces, where strata and fine cracks carry the detail); `mats.hull` (Voronoi plate tones, scorch).
  - `comp.rim_light_dir` (rim only on the edge facing the light; replaces the all-round `rim_light`).
  - `comp.smoke_plume`, `comp.shift`.
  - `looks.py`: B locked (`LOOKS['B']`), flip-safe sprite rig, `rim_engine`, finer grain, `lichen`.
- `kes.py`: `SCHEMES` (rust, mustard, bone), `recolor(look, scheme)` (reuses materials per scheme), `plant` (both soles flat; bisection on the higher leg's knee), pose `ready`, `sole_centres`.
- `kepler.py`:
  - ground: `gravel`, `rubble`, `roots`;
  - `mite`/`mites_on` (ray-cast onto the cliff face);
  - a new `lantern_wreck` (cockpit canopy, dorsal spine with the lantern beacon, wing, engine pods, fin, torn plates, ribs, cables, debris, fire light);
  - `watcher` (the giant, its own `giant` layer).
  - `WRECK`, `WRECK_BREAK`, `WATCHER` and `FLARE` constants.
- `tools/blender/lookdev/look_lock.py`:
  - renders look B v2 (play plane supersampled ×2, giant layer, three hero colour keys, close-ups incl. the wreck);
  - composes like the engine: per-foot contact shadows, sprites fogged like the play plane, rim toward the star, crystal flare with sparks, wreck smoke;
  - writes `look-B-v2.png`/`.jpg`, grayscale, `board.jpg`, `metrics.json`;
  - `--quick` for half size (about 1.5 min); a full render takes about 12 min on 4 cores.
  - `--cache DIR` keeps the rendered layers; `--compose DIR` re-composes from them in seconds (fog, grade, placement tweaks); `--cache DIR --only play,mid` re-renders just those layers (the scene is deterministic, so the cached ones still line up).
- The workflow `.claude/workflows/art-ui-b-production.js`: look B by default; new jobs ambient, crystals, shardflight; a B2e sound batch (ambience, sfx).

What B0 added (no shipped art or game code changed):

- `tools/blender/studio/`: `stage.py` (Cycles/AgX scene, scale rules: 1.8 m hero = 104 u, 1 u = 1 px at 1080p, sprites at 2x; `rig_world` and flip-safe `rig_sprite`; ortho/perspective cameras; `render_layer`; `to_px`), `figure.py` (`skin_body` with Hook-driven FK joints; `plate`/`ring` fitted at rest then frozen rigid), `shapes.py` (crystals, clusters, displaced rocks, `sweep` profiles, `loft`, rounded primitives; seeded), `mats.py` (rock, crystal, surface, glass, emissive), `comp.py` (premultiplied sRGB compositing: `over`, `add`, `fog` with sky colour maps for aerial perspective, `blur`, `resize`, `rim_light`, `bloom`, `grade`, `vignette`, `grain`, `gray`, text and boards), `looks.py` (three looks: palette, rigs, fog, grade, HUD).
- `tools/blender/lookdev/`: `kes.py` (Kes v3: skin body, fitted plates, two-tone helmet with wrap visor and ORRIN line, twin-pod jetpack, blaster; poses `aim`, `idle`), `custodian.py` (Crawler v3: dark carapace, danger seams and eye, bladed legs; pose `alert`), `kepler.py` (cliff ledge sweep, one-way survey catwalk on an anti-gravity crystal, floating island, beacon, crystal forest, rock spires, mesas, Lantern wreck, foreground), `style_test.py` (renders each look's layers and composes the frame like the engine; writes frame, grayscale, value-contrast metrics, board), `char_sheet.py` (fast character close-ups).
- `npm run art:lookdev` (full quality, about 14 min on 4 cores), `python3 -I tools/blender/lookdev/style_test.py --quick B` (half size, about 40 s per look; also copies each layer for inspection), or `--board` (rebuilds `board.jpg` from the saved frames, about 1 min).
- Outputs: `docs/art/style-test/` (`look-A-hush.jpg`, `look-B-ember-dark.jpg`, `look-C-verdigris-dusk.jpg`, grayscale copies, `board.jpg`, `metrics.json`).
- `.claude/workflows/art-ui-b-production.js`: saved ultracode workflow (draft until B1).
- `tools/blender/studio/qa.py`: sheet checks (size and budget, frame count, feet line in grounded frames, clipping, alpha fringe, sha256). On the shipped `char_hero.png` it finds dash frames 20–22 clipped at the cell border (replaced by the B2a sheet).

Gotchas learned in B1a:

- `kes.recolor` must reuse a scheme's materials: Blender renames a second `kes_rust_suit` to `kes_rust_suit.001`, and the role lookup then silently misses (the close-ups came out in the last scheme).
- Colour keys that only swap the suit barely differ at gameplay scale, because the armour plates dominate the silhouette; keys must differ in the dominant hue.
- A far silhouette in front of an equally dark mesa vanishes; against the star's halo it pops, so its fog sets how secret it is (0.66 was a focal point, 0.88 is a ghost).

Gotchas learned (Blender 5.3 `bpy` here):

- `bmesh` and `mathutils` import only after `bpy`.
- Bind Hook modifiers only after `view_layer.update()`, or the joints' world matrices are still identity.
- A live shrink-wrap re-fits every pose and grabs whatever passes in front (an aimed arm over the chest stretched a plate 4.5 m); plates are fitted once at rest, then frozen.
- Skin radii: vertical chains take (front-back, side), chains along x take (side, up-down).
- Real 3D volumetric fog costs about 60 s per 1080p frame here and stays noisy; fog is composited per layer instead (also what the engine does).

Next steps (B1, on the owner's pick): write docs/ART_BIBLE.md and the ADR replacing spec 9.1/9.2; move the picked look into shared style tokens (one JSON for Blender and `ThemePalette.ts`) and re-derive the CVD palettes with the test; asset spec sheet and QA script; build the engine-side pieces (rim-light filter, fog sheets, light shafts, post chain) and screenshot the test arena next to the lookdev frame; update the `cosmic-drift-art` skill to the new look; finalize the workflow's job specs.


What 2B-5 added:

- `input/Bindings.ts` (actions, defaults, `padFamily`, `conflicts`, `bind`, `normalizeCode`, `isBindableCode`); `KeyboardMouseControls.setBindings` (one code may drive several actions while flagged); `GamepadControls.setBindings` (per family), `captureNext`, `connectedFamilies`, and new menu intents `left`, `right`, `prevTab`, `nextTab` (`MenuNav`), handled by `NavStack` (slider steps, radio and tab moves, bumper tab switching).
- `settings/BindingsStore.ts` (`cd.bindings`); `main.ts` applies bindings live; the UI context's `bindings` host gives the screen the store, connected families, and pad capture.
- `ui/screens/BindingsScreen.tsx` and `bindingLabels.ts` (key and button names, all through translation keys).

What 2B-4 added:

- `input/TouchLayout.ts`: `buildLayout(width, height, { preset, floatingStick, buttonScale, custom })`, `presetButtons`, `presetAutoFire`, `overrideFromPoint`, `layoutProfile`; `classicLayout` is now a wrapper.
- `settings/TouchLayoutStore.ts` (`cd.touchLayouts`); `GameInput.setTouchPrefs({ preset, ..., custom(profile) })`, `layoutProfile`, `canvasSize`; `SettingsApply` re-lays out on settings or saved-layout changes and forces auto-fire for Simple.
- `ui/screens/LayoutEditor.tsx`, opened through `useSettingsPopup` (Settings ⇄ editor); the UI context's `touch` host gives it the layout store, canvas size, and profile.
- Test hook `__CD_TEST__.touchLayout()`.

What 2B-3 added:

- `src/theme/Cvd.ts`: Machado 2009 matrices, sRGB ↔ linear ↔ Lab, CIEDE2000, `perceivedDelta`, `contrastRatio`. `ThemePalette.ts`: `SemanticColors`, `CVD_PALETTES`, `semanticColors(mode)`, `WorldColors`/`worldColors()`.
- Apply: `UiService.setSemantic` (CSS variables on `.cd-ui`), `HudView.setStyle(colors, highContrast)`, `TouchControlView.setColors`, and `colors` passed to `LevelView`, `TerrainView` (spikes), `Effects`, `ScreenFx` at level start.
- `src/audio/Captions.ts` (`CAPTION_KEYS`, `captionDirection`, `CaptionQueue`) and `src/hud/CaptionView.ts`; `LevelScene` wraps the engine given to `GameAudio` so captioned sounds post captions.

What 2B-2 added:

- `content/locale/en.json` (all player-facing strings), `src/i18n/I18n.ts` (`I18n.t(key, params)`, plurals, numbers, English fallback, `pseudoLocalize`, `PSEUDO_LOCALE = 'en-XA'`), `src/i18n/Locales.ts` (`resolveLocale`, `createTranslator`, `SUPPORTED_LANGUAGES = ['en']`).
- `main.ts` `createLanguage(settings)`: a `Store<Translator>` that follows Settings → Language live; `?lang=en-XA` in test/debug builds. It goes into `services.i18n` and the UI context; Preact components call `useT()` (and `useTranslator()` for numbers); non-Preact code calls `services.i18n.get().t(...)` (level notices, error panel, Safe Mode, no-graphics screen, checkpoint label) or receives a translate function (touch labels via `GameInput.setTranslate`).
- Adding a language later: add `content/locale/<lang>.json`, add the code to `SUPPORTED_LANGUAGES` and the Language options, and load it in `createTranslator`. Keys missing in a language fall back to English and are logged once.
- Tests: `tests/unit/i18n.test.ts`; `tests/e2e/pseudo-locale.spec.ts` (`audit()` collects untranslated and overflowing text per screen and saves screenshots).

Gotchas learned:

- New player-facing text must go through a key, or the pseudo-locale test fails; the unit test also fails on keys nobody uses.
- Touch button labels live in their own `[data-label]` span, so re-labelling never removes the cooldown rings.

What 2B-1 added:

- `src/settings/`: `SettingsSchema.ts` (one Zod schema per §8.6 row, `DEFAULT_SETTINGS`, `parseSettings` never throws and falls back per field, `serializeSettings`), `SettingsStore.ts` (`cd.settings`, writes on every change, survives blocked storage, migrates `cd.perf`), `Derived.ts` (pure mappings: bus gains, stick tuning, `FxPrefs`, manual tier, fps limit, level difficulty, reduced motion).
- `src/ui/screens/SettingsScreen.tsx`: tabs Audio, Graphics, Controls, Gameplay, Accessibility, Language, Data, About; rows say when a setting takes effect; Restore defaults per tab; pop-up rises from its opener (gear on the Title, "Settings" on Pause). Settings and About info travel in the UI context (`useUi().settings`).
- `src/app/SettingsApply.ts`: on every change → `SoundEngine.setMix` (volumes, mono, night), stick tuning (touch and pads), touch stick type, button size and opacity, `InputRouter.setOptions` (shoot toggle, auto-fire, aim mode via `input/InputOptions.ts`), quality preset (`QualityGovernor.setManual`), `game.loop.setFPSLimit`, the FPS badge, UI reduced motion and `--text-scale`. `installAudioLifecycle` honours "Mute when in background".
- Read at each level start (`LevelScene.create`): difficulty, assists, particles and parallax overrides, background intensity, the level's reduced motion. Read live: camera shake, hit-stop, screen flashes, damage numbers (`FxPrefs` getter into `Effects`, `CameraRig`, `ScreenFx`), game speed. TitleScene: menu background (static/animated) and intensity.
- Core: `WorldSetup.assists?` (`Assists`, `NO_ASSISTS`, `assistBits`), `DamageRules` for `hitHazard`/`hurtPlayer`, infinite fuel in the jetpack, assists in the state hash only when on, optional `setup.assists` in replays.
- Test hooks: `__CD_TEST__.settings()`, `.audio.mix()`, `.fpsLimit()`; the probe has `difficulty` and `assists`.

Gotchas learned:

- The game keyboard handler used to `preventDefault` Arrow keys everywhere; form controls now keep their own keys (`isFormControl`).
- `choice()` option lists need a `const` type parameter, or the literals widen to `string`.
- Hover-to-focus follows only real mouse movement (`pointermove` with movement) and never takes focus from a slider or text field: content opening under a still mouse used to steal focus from a slider mid-adjustment (CI caught it).
- Navigation scopes register and autofocus in a layout effect, and autofocus never takes focus from something already focused inside the scope (a passive effect ran after paint and could steal focus on slow CI).
- Controller browser tests press a mocked button until the game has polled it twice (`__CD_TEST__.gamepadPolls()`): the game reads pads once per rendered frame, and on CI's software renderer a 120 ms tap could fall between two frames.
- Screenshot-heavy browser tests: CI's software renderer needs seconds per full-page screenshot, so the pseudo-locale audit runs one test per Settings tab (and per rebinding tab) rather than one long sweep that ran past its time limit in CI.
- Eight axe scans on software WebGL take about 30 s; that test has its own 120 s timeout.

What 2A added (`src/ui`, Preact, DOM over the canvas inside `#game-root`):

- `tokens.css` (spec 8.2 tokens as CSS variables under `.cd-ui`; glass via `data-glass`, opaque in high contrast or Battery/Safe Mode), `fonts.ts` (Exo 2 700, Inter 500/600 from @fontsource, bundled).
- `motion.ts`: durations, easings, springs (analytic step response → CSS `linear()`), one `MOTIONS[kind](reduced, params)` per §8.4 row, `play()`, counter roll, logo shard offsets. `Transitions.ts`: fade through `bg.deep` (150 + 150 ms) and iris (disc scaled up, then fade; 450 ms), fade under reduced motion; `midpoint` switches scenes.
- `components/`: Button (variants, pressed/selected/disabled, UI sound), Panel, Toggle, Segmented, Stepper, Badge, ItemCard, NumberCounter, ProgressRing (Basics); Slider, Tabs, CodeInput, ScrollList (Inputs); Modal, ConfirmDialog (Cancel focused), SideSheet, ToastQueue/ToastHost (Overlays).
- `nav.ts` + `hooks.ts`: `NavStack` of scopes; menu intents move DOM focus over `[data-nav]` items, confirm clicks, back calls `onBack`; hover/focus set `data-selected`; modals trap Tab and restore focus.
- `UiService.tsx`: owns the screen store (`none` | `photosensitivity` | `title` | `pause`), toasts, transitions, prefs (`prefs.ts`: reduced motion system/on/off, glass, contrast). `services.ui` in every scene. `closeTopModal()` lets the pause key close a dialog instead of the menu.
- `screens/Screens.tsx`: PhotosensitivityNotice, TitleScreen (logo assembles, "Tap to start", version), PauseScreen (Resume, Restart level, performance overlay, Quit to title with confirm).
- `gallery/Gallery.tsx`: `?debug=1&gallery=1`, a standalone page (no game).
- `scenes/TitleScene.ts`: drifting nebula/star tile sprites, notice then Title, pumps intents, emits BOOT_READY. Boot → Title (or straight to Level with `?test=1`; add `&flow=1` for the real flow). Level Quit → fade → Title.
- `TouchControlView.setSuppressed` hides touch controls on the Title. New synth keys `sfx_ui_toggle`, `sfx_ui_error`. `touch-action: none` now only on the canvas; the page uses `manipulation`.
- Removed: `hud/PauseMenu.ts`, `hud/MenuModel.ts` (and its test).

Gotchas learned:

- Inside the game, keyboard menu input arrives twice (window key → intent, and the browser's native button activation). `UiService` (driven mode) prevents the native default for Enter, Space, and Up/Down; Left/Right, Tab, and text fields stay native.
- preact typings reject `role="dialog"` on `<aside>`; use a `div`.
- `@playwright/test` uses Chromium build 1243 here; a bare `playwright` script needs `executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'`.
- Transitions queue (never overlap). Only the covering half blocks input (`ui.covered`); during the reveal the new screen already takes taps and keys, so an early Enter is never lost.
- Measure element sizes only after `document.getAnimations()` settle: WebKit reports mid-scale boxes (47.8 px for a 48 px button).
- `?test=1` boots straight into the level; browser tests that need the Title must add `&flow=1`.

Deferred on purpose: Title Settings/Credits (2B and later), attract loop (2D), "Skip tutorial" (2C); Pause Settings, Controls, Difficulty, "Restart from checkpoint" with those features; haptics (7B); UI navigation for left/right intents (gamepad sliders/tabs) with the 2B rebinding work.

Art & sound A: `npm run art:bake` (Blender `bpy` + Pillow, dev machine only) renders tools/blender/{hero,crawler,shard,terrain,backdrop}.py into public/assets/global/ and refreshes the manifest hashes. Frame sheets are described in `src/render/world/SpriteSheets.ts` (`SHEETS`, `HERO_ANIMS`, `heroFrame`, `sheetScale`); frames are added when a baked file is swapped in (`createGame` texture store) and by the painters' grid fallbacks. `PlayerSprite` draws rim + body + slot-tinted accent. `TerrainView` front faces are tileSprites of `terrain_front`. `npm run audio:build` (ffmpeg) turns pinned Kenney CC0 packs (`npm run assets:fetch` first) into public/assets/audio/*.webm|*.m4a and the manifest's `audio` entries; `SoundEngine.setSamples` decodes them (Opus first where supported, then AAC) and falls back to synth recipes per key.

What 1C added (all in `src/core`, Node-only):

- `level/LevelTypes.ts`, `level/AsciiParser.ts`: `parseLevel(raw)` validates level JSON (spec 5.2) into an immutable `Level` (tile flags, spawn, platforms, zones, content hash). It never throws and rejects anything whose behavior is not built yet (crumble/cracked tiles, enemies, decor, triggers).
- `Collision.ts`: axis-separated `moveX`/`moveY` with sub-steps above 32 u, one-way crossing test with 6 u snap, corner correction (10 u, both heights checked), ledge forgiveness (14 u), `findSupport`, `wallContact`, `overlapsSolid`. Out-of-bounds columns and rows above the level are solid; rows below are a pit.
- `player/PlayerController.ts`: the state machine (`ground`, `air`, `wallSlide`, `dash`, `hazardRespawn`, `dead`); `applyIntents` (edges, timers, buffer) runs before kinematics, `movePlayer` after.
- `player/Hazards.ts`: hazard tiles, pits, kill planes, damage (shield first), safe-ground sampling, respawn and death sequences, shield recharge.
- `MovingPlatforms.ts`: ping-pong paths, rider carry, pushes, crush → hazard respawn.
- `WorldSimulation(level)`: tick order 1 (intents) → 2 (platforms) → 3 (players) → 6 (hazards, safe ground). `createWorld(setup, level)`, `setupFor(level, …)`.
- Replays are format v2 (`levelId` + `levelHash` in the setup); `runReplay(replay, level)`.
- Content: `content/levels/dev/test_arena.json` (one-way stack, spike pit, wall-jump shaft, ceiling notch, lava lake with a one-way moving platform, bottomless gap with a kill plane, ice strip, end ledge).
- Tools: `tools/shared/levels.ts` (Node loader), `levels:lint` now parses every level (stage 1 of LevelLint).
- Tests: `tests/sim/{reach,movement,platforms,hazards,tunneling}.test.ts`, `tests/unit/level-parser.test.ts`; fixtures `tests/fixtures/levels.ts` (`makeLevel`, `flatLevel`, `Harness`).

Decisions this pass (details in `docs/DECISIONS.md`, spec updated): gravity is rising/falling only (the jump cut handles early release); the jetpack engages at the apex while Jump is held; wall-jump vy scales with sqrt(gravity); dash = 183 u; platform `w`/`h`; object anchoring; respawn fallbacks.

Gotchas learned:

- Test fixtures that place a player inside a wall get "landed" on that wall's top; always place bodies in free space (the Harness `placePlayer` does not check).
- `scriptedInput` now presses Dash at tick 0, so tests that need a specific velocity should use explicit frames.
- The N11 assertion used to build a path string per element and dominated test time; it now builds the path only on a hit.
- Changing `GameConfig`, the simulation, or `test_arena.json` changes golden hashes on purpose: `npm run golden:record`, review, commit.

What 1E-1 added (src/core, Node-only):

- `combat/Raycast.ts` (tile grid walk, segment vs box, line of sight), `combat/Weapons.ts` (Pulse Blaster, heat and vent, auto and manual aim), `combat/Projectiles.ts` (swept bolts).
- `enemies/Enemies.ts` (spawn with difficulty HP, sleep and wake, damage, defeat with drops, section resets; behavior table per archetype), `enemies/EnemyCommon.ts` (helpers kept apart to avoid an import cycle), `enemies/Crawler.ts`.
- `pickups/Pickups.ts` (level shards, drops, magnet, collection), `Progress.ts` (run state, checkpoints, exit, death reset), `SimContext.ts` (per-tick context, ID allocation, sorted insert).
- `player/Hazards.ts` gained `hurtPlayer` (knockback, control lock), difficulty-scaled damage, and checkpoint respawns; `PlayerState.wallJumpLockTicks` became `controlLockTicks`.
- Tick order now runs phases 1–7 (players fire after moving; enemies; projectiles; hazards, pickups, triggers; death reset).
- The arena has 3 Crawlers, 15 level shards, 2 checkpoints, and an exit. `LevelView` draws them with plain shapes; `LevelScene` shows a level-complete banner.
- `InputFrame.held` bit 6 is `AimManual`; the router sets it when the mouse or right stick aims.

What 1D added:

- `src/input/`: `TouchLayout` (Classic preset, 12 px hit slop, nearest-center split, floating or fixed stick), `TouchControls` (finger ownership; pure logic + `attachTouchListeners`), `KeyboardMouseControls` (both 8.9 columns, repeat ignored, modified keys ignored, mouse aim through a scene resolver), `GamepadControls` (standard mapping, D-pad, right-stick aim, refocus suppression, hot-plug), `InputRouter` (latching merge, `releaseAll`, `installInputCleanup`).
- `src/hud/TouchControlView.ts`: DOM controls over the canvas with `pointer-events: none`; shown on touch devices or after the first touch.
- `src/app/GameInput.ts`: builds the adapters, attaches them to the canvas on Phaser READY, polls gamepads each frame, forwards interruptions to scenes.
- `src/render/world/LevelView.ts`: plain-shape renderer (stand-in until the 1E art pass).
- `src/scenes/LevelScene.ts`: plays the test arena: FixedLoop → one router frame per tick → `WorldSimulation`; render interpolation with teleport snapping; camera follow and zoom; minimal pause; releases input on shutdown; publishes the `?test=1` probe.
- Phaser input plugins are off. Boot goes straight to `LevelScene`.

Gotchas learned:

- CDP `Input.dispatchTouchEvent` releases fingers by list position, not by id, and `touchEnd` must carry no points; use synthetic `TouchEvent`s to lift a specific finger.
- `touch-action: none` is still on `body` (from 1A); when DOM menus arrive in 2A, scope it to the canvas and HUD so menus scroll.

Owner device checks still open (spec 8.13 records): 2–3 fingers on a real phone, a controller inside the Android app, the iPhone PWA.

What 1F added: replays v3 (hash every 60 ticks, first-divergence report), the `arena_autopilot` golden, in-level replay record/playback and a `?debug=1` panel (Export/Import replay), a 200-entry log ring buffer with global error handlers, a recovery panel for scene errors, the boot guard and Safe Mode screen, `QualityGovernor` (first tier from capabilities, p95-driven drops and raises at scene boundaries), leak and memory counters (`?test=1`), the performance overlay toggle in the pause menu, and docs/DEVICES.md. Pass 1 is done except the owner's phone checks.

What 1E-2 added (render, HUD, input; the simulation is unchanged):

- Art (`src/assets/painters/NeoCelestial.ts`): procedural textures registered under manifest keys, so real art can replace any of them: nebula, dust, megastructure silhouettes, player suit and details, Crawler, a 24-frame shard spinner strip (frames named "0"–"23"), bolt, glow, shadow, ring, beam, vignette, slab side and top. `makeProceduralTexture` adds strip frames.
- `src/render/world/`: `TerrainView` (slabs: merged front-face rectangles, lit lip and planet rim, 14 u recessed back faces, camera-driven side faces), `ParallaxView` (layers 0.05/0.12/0.25/0.45 as tile sprites; 1.15 motes as 10 sprites; the Battery tier keeps 1, 4, 5), `LevelView` (pooled sprites keyed by entity ID, contact shadows from `core/Ground.groundDistance`, Crawler wind-up glow), `PlayerSprite` (rim light tinted by the planet, slot-tinted suit, jetpack flame, blink or steady outline), `SpritePool`, `Poses`, `Depth`, `TextureKeys`.
- `src/render/fx/`: `Effects` (consumes each tick's events once; hit flash 60 ms, hit-stop 45 ms on player hurt and enemy defeat, landing squash over 2 tiles, three dash afterimages, muzzle flash and recoil, sparks, shard sparkle, dissolve, checkpoint beam and "Saved", vent steam, damage numbers), `Particles` (pool with a hard cap; oldest slots reused), `CameraRig` (spring follow, handheld drift, landing jolt, trauma shake and kick; all off under reduced motion since Step 4d), `ScreenFx` (damage vignette, low-HP pulse or steady outline), `FxMath` (pure, tested).
- `src/hud/`: `HudView` (DOM: HP pill 280 × 18 with shield strip, fuel gauge, shard counter with bump), `HudModel` (pure), `PauseMenu` + `MenuModel` (Resume, Restart level; touch, mouse, keyboard, gamepad), rings on the touch Shoot (heat) and Dash (cooldown) buttons.
- `src/input/MenuNav.ts`: menu intents from keyboard (arrows/W/S, Enter/Space, Backspace) and pads (D-pad/stick, A, B); `GameInput.takeMenuIntents()`.
- `LevelScene`: restart via `scene.restart()` (per-run fields reset in `create`), context loss pauses with a notice and resumes after `RESTORE_WEBGL`, shutdown removes every listener and DOM node it added, quality tier (software WebGL → Battery, else Balanced; adaptive quality is 1F). Probe gained `menuOpen`, `contextLost`, `fx`.
- `Capabilities.softwareRenderer` (unmasked renderer name matches SwiftShader, llvmpipe, and similar).

Gotchas learned:

- Full-screen layers are the main cost on software WebGL; prefer sprites for sparse layers. Phaser `Graphics` redraws every command each frame, so merge static rectangles.
- Scene objects survive `scene.restart()`: reset per-run fields in `create`, and remove DOM nodes and renderer listeners on shutdown (delayed calls die with the scene clock, so a banner must be removed there too).
- Phaser 4 tint: `setTint(c).setTintMode(Phaser.TintModes.FILL)` (no `setTintFill`).
- Importing anything that imports Phaser breaks Vitest (no `window`): keep lists and math in Phaser-free modules (`TextureKeys`, `FxMath`, `HudModel`, `MenuModel`).

Deferred on purpose: "Restart from checkpoint" and the rest of the Pause screen (Settings, Controls, Quit) come with the UI layer in 2A; light shafts and filters (bloom, haze) wait for quality tiers; a mouse-clickable pause button waits for 2A.

What 1E-3 added:

- `src/audio/`: `SoundEngine` (one context created on the first gesture; buses master → {music, sfx, ui, voice, ambience}; master limiter −3 dB / 20:1 / 3 ms / 250 ms; voice caps sfx 24, ui 6, ambience 4, voice 2 through `VoicePool`; 40 ms repeat guard; quietest-then-oldest stealing; ±3–5% pitch variation from a render-side generator; pan and off-screen attenuation from `Spatial`; music ducking; `stopLoops`), `SynthRecipes` (every SFX key as data: tone and filtered-noise layers), `GameAudio` (events → sounds once per tick, jetpack loop, low-HP heartbeat, shard pitch chain), `AudioTypes`, `StressTest` (test-only offline render, loaded on demand).
- `src/app/AudioUnlock.ts`: unlock on the first pointer, touch, or key gesture; suspend when hidden, resume on return (every gesture also resumes, for iOS). Phaser audio stays disabled.
- `src/render/fx/FallTracker.ts`: fall heights per landing, shared by effects and audio (the simulation has no fall field).
- Test hooks: `__CD_TEST__.audio.{stats, limiter, stress}`.
- `tests/sim/arena-run.test.ts`: the arena autopilot (acceptance for "plays start to finish").

Deferred on purpose: haptics come with Capacitor Haptics in 7B (a new dependency then); music tracks and ambience loops arrive with content (the music bus and ducking exist); real recorded SFX replace synth recipes through the asset pipeline (`audio:build`, spec 10.5) when they exist.

Previous next-step note (kept for reference): Pass 1E-3 (audio): `SoundEngine` with buses master → {music, sfx, ui, voice, ambience}, limiter (−3 dB, ratio 20, 3 ms attack, 250 ms release), polyphony caps (sfx 24, ui 6, ambience 4, voice 2), 40 ms minimum repeat, oldest/quietest stealing, synthesized SFX for every event above, unlock on the first gesture, suspend on interruption. Then 1F.

Next: Pass 1F (hardening and acceptance): replay export/import (dev), the 50-restart leak test with pool/listener/timer/texture/audio-node counters (M8, O5), error handlers and Safe Mode (§19), memory counters, basic adaptive quality (O6; replaces the software-renderer rule), state-hash tooling, the device record, and the Pass 1 checklist.
