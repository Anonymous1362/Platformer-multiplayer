# Progress

| Pass | Status |
| --- | --- |
| 0 | DONE, approved. |
| APK pipeline test (slice of 7B, approved early) | Debug APK builds in CI on every push. Signing secrets added by the owner. Releases start from Actions → Release → Run workflow (the agent cannot push tags). `0.0.1` published 2026-11-25 (release run 45609929624, signed APK 3.66 MB). |
| 1A | DONE, approved. |
| 1B | DONE, approved (CI run 45607110857). |
| 1C | DONE and green in CI (run 45620958633: verify, perf:bench, Chromium and WebKit browser tests, Android debug build). |
| 1D | DONE and green in CI (run 45951307716). Released as `0.0.2` (release run 2, signed APK 3.68 MB). Device checks (2–3 fingers on a real phone, controller in the Android app) pending with the owner. |
| 1E | DONE and green in CI (1E-1 run 45953613318, 1E-2 run 45958847738, 1E-3 run 45961388044 after a fix: CI's Chromium 159 needs `startRendering` to tell offline audio contexts apart). Parry and slam are deferred to 3A, where the spec schedules them in full. Release notes for `0.0.3` are ready; the owner can run the Release workflow. |
| 1F | DONE (CI green, run 45994813905). Every automated Pass 1 checklist item passes; three items need the owner's phone (marked below). |
| Art & sound A (owner-requested, between 1F and 2A) | DONE (CI green, run 46025975171). Blender-baked animated hero, Crawler walk cycle, shard spinner, slab panels, skyline; 18 recorded CC0 sounds plus footsteps. Version 0.0.4 with release notes. |
| 2A | DONE (CI green, run 46045057262; merged as #4). Awaiting the owner's OK for 2B. Preact UI layer, tokens, components, motion, Title, Pause, photosensitivity notice, fade and iris transitions, dev gallery. |
| 2B-1 | DONE (CI green, run 46056876731; merged as #5). Settings model (Zod, per-field fallback, per device), Settings screen with every §8.6 tab, live apply, simulation assists. |
| Release 0.0.5 | Version bumped with release notes (Pass 2A and 2B-1). The owner runs Actions → Release after the bump is on `main`. |
| 2B-2 | DONE (CI green, run 46118310127; merged as #7). Locale files and translator (plurals, numbers), every player-facing string on a key, Language setting live, `en-XA` pseudo-locale overflow screenshots. |
| 2B-3 | DONE (CI green, run 46126279023; merged as #8). Colorblind palettes with the CVD test, sound captions, high-contrast HUD. |
| 2B-4 | DONE (CI green, run 46126279023; merged as #8). Touch presets (Classic, Simple, Left-handed) and the layout editor; edits saved per device and orientation profile. |
| 2B-5 | DONE (CI green, run 46126279023; merged as #8). Keyboard and controller rebinding with conflict flags and reset; full controller menu navigation. **Pass 2B complete.** |
| Art & UI B | IN PROGRESS (owner-requested, out of order; plan in docs/ART_UI_B_PLAN.md). **B0 done** (CI green, run 46137320914; PR #9): the owner picked look B "Ember Dark". **B1a done (CI green, run 46150229638), waiting for the owner:** look B v2 with the owner's feedback (docs/art/look-lock/), Art Bible v1 (docs/ART_BIBLE.md), ADR, art skill rewritten. Owner: approve, pick Kes's colour key, say "go B1b" (engine proof). Then B2a–e (ultracode), B3 (polish, 0.0.6). **Step 1 (owner decisions + skills) done** (CI green, run 46166627809; PR #10), see docs/ROADMAP.md. **Step 2 (craft pass) v5 done: v4 approved, the world moment added; waiting for the owner's OK**, docs/art/craft-pass/ (PR #11). Kes: dusk colours. **Step 2 approved** (owner, 2026-11-29). **Step 3 (B1b engine proof) done, waiting for the owner's OK** (CI green, run 47291922897; PR #12). The owner changed the game's direction during it (spec §0.9: a cinematic 2.5D puzzle-adventure like Inside and Limbo); the proof is the Kepler slice, a real 2.5D set. **Step 3 approved** (owner, 2026-12-04). **Step 3b (gameplay redesign) done** (CI green, run 47329680122): `docs/GAME_DESIGN.md`, HUD mockups in docs/art/hud/, roadmap v5. **Step 3b approved** with all seven §14 decisions (owner, 2026-12-04). **Step 4 (moves and camera) done** (CI green, run 47397505699; PR #13); the game opens on the gym. **Step 4 approved** (owner, 2026-12-04 evening) with ten design follow-ups (`docs/GAME_DESIGN.md` §14.1). **Step 4b (the grounded turn, docs) approved** with the owner's picks (2026-12-05 late evening; GAME_DESIGN v3.2, working title Huskfall). **Step 4c (strip fighting) approved and merged** (#15; the owner's "go step 4d", 2026-12-06). **Step 4d part 1 (the camera test and the handheld feel) done** (2026-12-06; PR #16). **Camera picked: 1.3× with 55% ahead** (the owner asked Claude to choose for the Inside look). **Step 4d part 2 (the v2 look at the picked camera) done** (PR #16): Art Bible v2 in the style tokens, the slice re-baked at 1.3×, the gym re-tinted, stills and a video. **Step 4d approved and merged** (#16, 2026-12-06; `main` green, run 47642238371). **Step 4e part 1 (controls) done and merged** (PR #17). **Step 4e part 2 (Inside's controls, automatic moves and Inside's camera movement) done and merged** (2026-12-10; #18; `docs/CONTROLS_PLAN.md`, GAME_DESIGN v3.4): one control scheme, touch gestures only; the phone checklist is in `docs/DEVICES.md`. **Step 5a (Kes's rig and the 3-clip spike) done, waiting for the owner's OK** (2026-12-10; PR #19 from `ccr-be91244d-s8ambl`, CI green, run 48728668081; report in `docs/HANDOFF.md`, pictures in `docs/art/kes-rig/`). **2026-12-11: the owner switched the world to real-time 3D (Three.js); plan `docs/RENDER_3D_PLAN.md` (steps 5R1–5R5 replace 5b), approved ("go 5R1").** **Step 5R1 (the 3D spike) done and merged** (#20) **and phone-tested** (2026-12-12, the owner's Redmi 9; `docs/DEVICES.md`). **Step 5R2 (Kes v2) done** (2026-12-12; remade after the owner's notes: a smooth face, an untoned build, cloth with room in it); **the owner picked teal and asked for fixes first: Kes v2.1 in progress** (cloth-simulated soft clothes, soft face shapes, ears, shorter hair, trousers over the boots). **GAME_DESIGN v4 (the 4-hour cut), ROADMAP v7 and Art Bible v2.4 approved** (2026-12-12). |

## Step 5R2 · Kes v2 (2026-12-12; PR #21, CI green, run 48946165198)

- **Remade after the owner's notes** (no face details, no toned build, the face "not look like actual face boy and round"): smooth sculpted shapes around MakeHuman's CC0 skeleton; the uploaded INSIDE-boy model is not used (DECISIONS).
- **The file**: `public/assets3d/char_kes_v2.glb`, 7,290 triangles, one 1024 px texture set (albedo, normal, occlusion-roughness-metal), 35 bones, 1.32 m; three colourways; `?view=kes` turns him in the game's light. Built by `npm run art:kes2`.

## Step 5R1 phone test and Game Design v4 (2026-12-12)

- **Phone test** (the owner's Redmi 9, Mali-G52 MC2; `docs/DEVICES.md`): Battery 55 fps (5-minute soak 54.7, cool), Balanced 33, High about 20; first frame 0.9 s; heap flat. Fill rate 42–45 million pixels a second on every tier, so 5R4 gets a frame-time governor (dynamic resolution) and a cost per pixel for each effect; the Redmi 9 is the Low reference device. The owner: go on with 5R2.
- **GAME_DESIGN v4, proposed:** one world in five acts, about 3.5–4 hours; shelters and a second ending replace the Star Shards and the Echoes; Act 1 is the free part; the quality bar (§15) and the owner's ten decisions (§14.6), with the Gemini screenshots' claims checked. Art Bible v2.4 (the detail standard) and ROADMAP v7 (acts instead of levels and chapters; a vertical slice; alpha, beta, v1.0; a production pipeline per act) go with it. Docs only.

## Step 5R1 · the 3D spike (2026-12-11; PR #20, CI green, run 48847501348; merged 2026-12-12)

- **The route** (`docs/RENDER_3D_PLAN.md` §7, approved by the owner 2026-12-11): `?render=3d` boots the gym in Three.js. The 2D game is unchanged behind a 3 KB router (`src/main.ts` → `src/app/Main2D.ts`), and Phaser never loads on the 3D route (a dependency rule). The debug APK opens 3D during 5R1, with a button back to 2D.
- **The world**: the gym's tiles become 3D blocks along a track with one 45° bend (`content/dressing/test_arena.json`), lit by one sun with a following shadow, the sky, fog and a lightmap baked in Cycles (`npm run art:set3d`); the Step 4e camera feel drives a perspective lens that turns with the track.
- **Kes**: the Step 5a Kes as a skinned glTF; idle, run and climb blended from the simulation's state, turning through facing the camera, feet set by two-bone IK on slopes and steps.
- **Measuring**: an in-game panel with a 60 s benchmark, a 5 min soak and a report to copy; the owner's steps in `docs/DEVICES.md`. Software-rendered floor here: first frame 1.4 s, 13 draw calls, 21.4k triangles, 58.9 fps (Battery) and 35.8 fps (Balanced) on the benchmark. Phone numbers pending with the owner.
- **Owner feedback**: the gym's seven shard rows looked like coins, so they are removed (GAME_DESIGN v3.5: secrets stay hidden in the world, like INSIDE's orbs); golden replays re-recorded for the new level hash, inputs unchanged.
- Checks: `npm ci` and `npm run verify` green before any change (555 unit and sim tests, 7 golden) and after (54 files, 584 unit and sim tests, 7 golden, both levels lint, build); `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; `npx playwright test --trace off` on Chromium 105 passed (WebKit runs in CI).

## Step 5a · Kes's rig and the 3-clip spike (2026-12-10)

- **Kes, the boy** (GAME_DESIGN §3.0, §10.1), built from code in Blender (`tools/blender/kes/`, `npm run art:kes`): the liner with the neck ring, the receiver and ORRIN's cuff; one armature with IK legs and arms (pole targets), a 3-bone spine, neck, head-look and look-back, fingers for grips; the helmet and shell as pod-only meshes on the same armature. Pictures: `docs/art/kes-rig/` (turnaround and head, pod, stress poses, the clips, the climb in the game).
- **The spike**: idle (48 frames), run (16), scramble up (16, on the climb timer), rendered at 2x and reduced to 1x, trimmed and packed into one lossless WebP page per density with a frame table (anchors, clip travel, footstep and effort events). The game loads the 1x page, or the 2x page on the High tier with a screen at least 1440 px tall, and draws Kes from it; the old hero sheet stays the fallback.
- **Measured** (numbers in `docs/HANDOFF.md`): +2.0 MB texture memory at 1x, +8.0 MB at 2x; no boot or main-thread difference beyond run-to-run noise, also at 4× CPU throttling; the frame choice costs about 75 ns a call; 1.07 s a frame to bake. The first set (about 820 frames) projects to 16–22 MB at 1x and 64–88 MB at 2x, inside spec §18.4's budgets without compressed textures.
- **For the owner**: GAME_DESIGN §10.1 named KTX2/Basis compressed textures; Phaser 4.2.1 has no Basis transcoder. Recommended: lossless WebP pages for 5b, KTX1 (ASTC with an ETC2 fallback) only if a device runs short of memory.
- Checks: `npm ci` and `npm run verify` green before any change (50 files, 545 unit and sim tests, 7 golden) and after (format, lint, typecheck, deps, stub scan, 51 files and 555 unit and sim tests, 7 golden, both levels lint, build); `npx playwright test --project=chromium --trace off` 103 passed in 5.2 min (WebKit runs in CI). The gym's autopilot replay, stepped one tick at a time in Chromium, shows the hang and the climb on the ledge (`docs/art/kes-rig/game-climb.jpg`). CI green (run 48728668081: verify with Chromium and WebKit e2e, and the Android build).

## Step 4e part 2 · Inside's controls, automatic moves and camera (2026-12-10)

- **The owner's second phone video** (2026-12-10, 2 min 9 s; the owner: make it Inside's feel so it can merge,
  no more test rounds). Short drags ran, jumps, the wall climb, the stairs and the ladder worked, and the camera
  followed. Fixed: sound captions now off by default (settings version 2 resets the old default), the Crawler's
  "!" replaced by rearing up, the "Level complete" toast removed (GAME_DESIGN §9.3, P5), and the catwalk over the
  pit drawn thicker and lit (Kes seemed to float). Checks: `npm run verify` green (50 files, 545 unit and sim
  tests, 7 golden, both levels lint, build); `npx playwright test --project=chromium --trace off` 103 passed in
  5.8 min; the autopilot replay at phone size (780 × 360) shows the catwalk, the rearing Crawler and no text. Commit 870605f, CI green (run 48603884192).
- **The owner's first phone video** (2026-12-10, 2 min 39 s): "I had to drag a lot to run". Cause: the touch stick ran
  the settings' deadzone and curve on a 64 px radius on top of the simulation's 0.2 deadzone (moving from about
  26 px, running past about 52 px). Fix: the drag's length maps straight to the pace (8 px tiptoe, 16–26 px walk,
  36 px run), the moving finger starts at 10 px and the stick trails by at most 40 px; a drifting thumb still runs.
  The stick sliders in Settings are now the controller's. The gym's wade zone (x 9–13), which halved Kes's speed
  with nothing to see, is drawn as a shallow pool. Seen and not bugs: Crawler captions (Captions are On by default,
  spec §7.5), the "Level complete" toast, deaths to the placeholder Crawlers (Step 7 replaces them), the camera
  stopping at the level's edge. Checks: `npm run verify` green (50 files, 544 unit and sim tests, 7 golden, both
  levels lint, build); `npx playwright test --project=chromium --trace off` 102 passed and 1 boot timeout in the
  keyboard blur test under full-suite load, which passed 3 of 3 alone (`play.spec.ts --repeat-each 3`: 21 passed). CI green (run 48592124184).

- **One control scheme, Inside's** (GAME_DESIGN §3.2 v3.4; `docs/CONTROLS_PLAN.md`, approved with Gemini's two corrections). The Extended style, the Run and Crouch actions, the Buttons mode, the layout editor and the touch layout settings are gone (old saved values are dropped when read).
- **Moves** (§3.1): analog pace (tiptoe 60, walk 140, run 330 u/s by the stick's distance, with a walk band); automatic crouch and crawl into low gaps and a slide into them at a run (Down no longer crouches); Down at a solid edge lowers Kes to hang (0.4 s), and pushing toward the wall climbs from a hang; ladders caught in the air only while Grab, Up or Down is held, Down + Jump lets go; Down alone drops through thin floors; air brake 50%; jump buffer 150 ms; level zones `sneak` (80 u/s, ducking behind low cover, Grab tucks lower), `wade` (half speed) and `slip` (sliding down steep slopes, dig in or push), checked by LevelLint; the gym has one of each.
- **Touch**: the whole screen is one zone with only the pause icon. A finger that drags is the moving thumb (a floating stick trailing it; a flick up jumps); a finger that rests or lands second is the other thumb (tap or flick up jumps, hold grabs, flick down lets go of a ladder). A one-finger tap does nothing.
- **Camera** (§3.3 v3.4, from the owner's 5 screenshots about Inside's camera): 60% ahead (was 55%) at 1.3×; a 0.8 s eased turn; a deadzone for tiny steps; an elastic follow (a 0.25 s hesitation as he starts to run, about 20 u of drift past his stop); the frame looks down over deep drops so the floor shows before he lands; creatures pull the frame toward the midpoint, a chase pulls back ×0.84; a `camera_room` zone; zoom zones ease over about 2 s; shake only on physical impacts (a hard landing, a deadly fall).
- **Golden replays re-recorded** (the autopilot now runs into the tunnel): `arena_autopilot`, `arena_two_players`, `arena_four_players_hard`.
- Checks: `npm ci` and `npm run verify` green before any change (530 unit and sim tests, 7 golden) and after (format, lint, typecheck, deps, 50 files and 540 unit and sim tests, 7 golden, both levels lint, build); `npx playwright test` 103 of 103 Chromium tests passed in 5.7 min (WebKit isn't installed in this container; CI runs it). PR #18's first CI run failed the two flick e2e tests: on the slow runner the flick's events arrived frames apart and the detector dropped the point the flick started from (also a real bug for a quick flick after a rest); fixed in the detector, with a unit test that fails on the old code. CI green on the fix (run 48543916274: verify with Chromium and WebKit e2e, and the Android build). Phone test pending with the owner (`docs/DEVICES.md`).

## Step 4e · controls (2026-12-06)

- **Part 2 approved** (the owner, after part 1): Inside's controls exactly, no options: drag anywhere moves (tiptoe, walk, run), a flick up or the other thumb's tap jumps, the other thumb's hold grabs, a flick down lets go; crouch, crawl, sneak and ducking behind cover are automatic (low gaps and level zones). The Extended style and the Buttons mode go. Plan: `docs/CONTROLS_PLAN.md`.

- **Control style** (Settings → Controls → Control style; GAME_DESIGN §3.2): **Standard** (the default): the stick's distance walks or runs, the keyboard runs unless Q is held, Down crouches while held. **Extended**: walk by default; hold Run (Shift, RT) to run; Crouch (C, B) toggles, and the toggle ends on Up, on a Run press or after a jump (a crouched jump on a thin floor drops through). Ctrl stays with the browser, so the keyboard's Crouch is C alone. The pad's Grab moved to X (was Y). Run and Crouch are rebindable for the keyboard and every controller family.
- **Touch controls** (Settings → Controls → Touch controls): **Gestures** (the default): nothing on screen but the pause icon; drag anywhere on the left half to move (further runs; the stick's centre follows the thumb, so turning around is quick; it only crouches or climbs when dragged more up or down than sideways); on the right half, swipe up to jump or climb (Up held while the thumb stays down), swipe down to crouch, drop or slide (Down held), press and hold to grab. A tap or a sideways slide does nothing. The game reads where Kes stands: a swipe up at a ladder climbs it (with the move thumb sideways it jumps or leaps off), a swipe down on a thin floor drops through. Left-handed mirrors the halves. **Buttons**: the stick, Jump and Grab; in Extended also Run (a lock until the stick thumb lifts, so the same thumb can jump) and Crouch (glows while on). Simple hides Grab. The layout editor, stick type, size and opacity rows show only in Buttons.
- The simulation never sees the style or the touch mode: they shape the input frame, which replays record as before (golden replays unchanged).
- Phone test: `docs/DEVICES.md` (Step 4e checklist), pending with the owner; gesture numbers to tune from it (swipe 28 px, hold 0.22 s).
- Checks: `npm run verify` green (50 files, 530 unit and sim tests, 7 golden, both levels lint, build); `npx playwright test --project=chromium` 109 passed in 6.4 min (WebKit is not installed in this container; CI runs both). CI's first run failed the new Gestures e2e test: on the slow runner the swipe's events, sent one by one, read as a hold. They now go out together; the test passes 3 of 3 under 25× CPU throttling, where the old version failed.

## Step 4d part 2 · the grounded look at the picked camera (2026-12-06)

- **Art Bible v2 in the style tokens** (v2.3): a paler, dimmer Heartstar; paler crystals; a colder grade (saturation 0.74, cool lift and gain) and a cold cast on the play plane; darker front, fore haze and foreground; rusted amber beacons and cold floodlights as new lights.
- **The Kepler slice re-baked at 1.3×** (1.3 px per u, so it stays sharp at the picked camera): the floating island is now a rock spur out of the chasm fog; the catwalk stands on a rusted steel trestle; the pylons and the catwalk's rails are at a child's scale; wet seeps and a few broad, flat puddles beside dry stone; darker grime; the fallen hull plates are rusted, dark steel; three rusted amber beacons (the two pylons and the trestle) blink out of step on lamps of dim amber glass (Reduce motion: a steady glow).
- **The gym re-tinted**: its tile kit, backdrop layers, crystals and foreground re-baked with the v2 tokens; the tiles have wet seeps and grime but no puddles (they repeat every 512 u). The backdrop's five floating islands are gone (grounded sets), in the slice and the gym alike.
- Rejected on the way: many small glossy puddles and wet seeps on the lip read as blue glitter or frost from the 10° camera (fixed: broad flat puddles, seeps on steep faces only, none on the repeating tiles); the pale bare-metal hull plates were the brightest thing on the walk line; the pylon's lamp burnt out to white.
- `public/assets/LICENSES.csv`: the slice's three chunks get their provenance rows (missing since Step 3); the re-baked kit rows are dated 2026-12-06.
- Evidence: `docs/art/look-v2/` (the High, Balanced and Battery stills and a before-and-after board against the Step 3 engine proof); a 14 s video of the autopilot's run through the slice, no errors (sent to the owner; the MP4 and the 8 MB GIF are not committed).
- Checks: `npm run verify` green (48 files, 497 unit and sim tests, 7 golden, both levels lint, build); `npx playwright test --project=chromium` 107 passed in 5.3 min (WebKit is not installed in this container; CI runs both); `node tools/look-proof/capture.mjs` ran the slice on all three tiers with no page errors.

## Step 4d · the camera pick (2026-12-06)

- The owner asked Claude to choose for the Inside look: **1.3× with 55% of the view ahead of Kes** (GAME_DESIGN §3.3, DECISIONS). `DEFAULT_CAMERA_STYLE` holds it; the camera test settings, their rows and strings and `tools/camera-test` are gone (the board in docs/art/camera-test/ stays as the record).

## Step 4d part 1 · the camera test and the handheld feel (2026-12-06)

- **The camera test** (GAME_DESIGN §3.3): Settings → Gameplay → Camera test has Camera distance 1.3×, 1.6× or 2.0× (Kes about 12%, 15% or 19% of the screen's height) and Room ahead 60% or 55%; a change applies at once and eases in. It starts at 1.3× and 60%. The distance zooms in on the 1080 u view; the backdrop and the foreground take it as a dolly (the sky keeps its size on screen, far layers hardly grow, the foreground grows most), so the depth reads like a camera moved closer, not a lens zoom.
- **The handheld feel** (GAME_DESIGN §3.3, v3.3): a slow drift of a few pixels over 4–8 s even when Kes stands; a soft follow (springs) that starts a moment late, trails him a little at a run and glides to a stop without overshooting; falls stiffen the vertical follow so the landing stays in sight; heavy landings dip the frame a few pixels and settle in about a quarter of a second; Kes stays inside a safe box of the view; a respawn cuts to him. Camera shake scales the drift, the jolts and the shakes; Reduce motion turns them off (the shake was capped at 25%).
- **CI on main** (run #114, after #15 merged): one browser test (`audio.spec.ts`) waited 10 s of real time for three sounds and a slow runner managed one; it now waits on game time. Not a game bug.
- Evidence: `npm run art:camera`: stills of each distance and framing on the Kepler slice at a phone's landscape size (844 × 390) and `docs/art/camera-test/board.jpg` (rows: 1.3×, 1.6×, 2.0×; columns: standing at 60%, standing at 55%, running at 60%), and a video of the autopilot's run at each distance (sent to the owner, not committed). Standing, Kes is 40% across at 60% and about 45% at 55%, his feet about 69% down; the star keeps its size at every distance.
- Checks: `npm run verify` green (48 files, 492 unit and sim tests, 7 golden, both levels lint, build); `npx playwright test --project=chromium` 108 passed in 6.3 min (WebKit is not installed in this container; CI runs both).

## Step 4c · strip fighting (2026-12-05 night)

- Kes has no weapon. Gone: the blaster, aim, heat, projectiles and `src/core/combat/`; HP, shield, healing, invulnerability frames and knockback; Crawler HP, damage, drops and defeat; the Fire, Roll and Parry inputs and their keys, pad buttons and touch buttons; mouse play; the HP, shield, heat and shard HUD (the HUD layer now holds only the captions); the settings Aim mode, Shoot, Auto-fire and Damage numbers; the heat ring, the roll ring, the low-HP heartbeat and vignette, hit flashes and damage numbers.
- **One-hit deaths**: a hazard, a deadly fall or a Crawler's charge kills; the death takes 1.2 s, then Kes is back at the latest checkpoint in control (the room reset is Step 8). The assists keep their meaning: Invulnerability and "Hazards don't kill" (the old "Hazard respawn without damage") fade Kes back to safe ground instead.
- **The slide replaces the roll**: Down while running (260 u/s or more) slides about 200 u in 0.45 s (520 → 370 u/s) under 48 u gaps and ends crouched; no cooldown, no invulnerability. The touch layouts show Jump and Gear (Simple: Jump alone).
- **Shards are silent**: a soft pickup sound at one pitch (no rising chain), a faint glow, no counter; they turn slowly where they hide (no bob).
- **The gym**: every corner Kes can hang from has a worn, lighter edge that catches the key light (`ledgeCorners` in `Ledges.ts`, drawn by `TerrainView.drawLedgeWear`). The autopilot lets each Crawler start its charge, runs at it and jumps over it, and slides into the crouch tunnel; it finishes at tick 2,611 with no deaths on every difficulty. Golden replays re-recorded.
- Checks: `npm run verify` green (466 unit and sim tests, 7 golden); `npx playwright test --project=chromium` 105 passed (WebKit is not installed in this container; CI runs it).

## Step 4b follow-ups · Game Design v3.3 (2026-12-05 night)

- Docs only. The owner's notes with the "go 4c" message: checkpoints like Inside; a 0.3 s window (the Stilt with Glassbloom) is unfair; the camera should feel like Inside's; is movement only left and right?
- `docs/GAME_DESIGN.md` v3.3: checkpoints right before each danger, most deaths cost 5–15 s (§2); fair-window minimums and the creature timings raised to meet them (§4.6, §5.1, §5.2); the camera's handheld feel for Step 4d (§3.3); the left-and-right answer (§0, already decided in §4.4).
- ROADMAP (Steps 4d and 8), HANDOFF, DECISIONS.

## Step 4b · the owner's picks, Game Design v3.2 (2026-12-05 late evening)

- Docs only, no game code. The owner sent the end of a Gemini prompt with five points and Gemini's scores (5 screenshots) and said to apply them.
- `docs/GAME_DESIGN.md` v3.2:
  - the five creatures picked: the Stilt (with its floor sense), Glassbloom, the Sampler, the Moored, the Winch; the Clutch and the Moth to the bank (§5.1);
  - the twist picked: the Lure with Kes's own pod tag, written as a wordless scene with clues from minute one; Kes was never aboard the *Lantern* (§14.3, §1, §11);
  - the title picked: Huskfall, the working title in the docs; the repo and code keep `cosmic-drift`/`cd`; locked at Step 15 (§14.5);
  - checkpoints usually 20–45 s apart (§2); the suit shed in minute two, confirmed (§3.0);
  - the camera note: in the Inside store shots the owner sent, the boy is about a tenth of the screen height, nearest the 1.3× option (§3.3; the pick stays in Step 4d).
- `docs/ART_BIBLE.md` v2.2: one key light per room, mostly cold neutral frames with small colour accents (§3); the picked five.
- `docs/ROADMAP.md` v6.2 (4b approved, 4c next), the art skill, HANDOFF, DECISIONS.
- **Step 4b approved** (the owner: "proceed straight into Step 4c now").

## Step 4b patch · Game Design v3.1 (2026-12-05 evening)

- Docs only, no game code. The owner reviewed v3 and sent 20 screenshots of a Gemini review (creatures, checkpoints, the twist, the suit, the look, a title).
- `docs/GAME_DESIGN.md` v3.1:
  - room checkpoints (the room resets; usually 15–45 s, never over about 60 s);
  - difficulty rules (§4.6) and the chain run;
  - the Follower, the Hands, the Nannies and the Father cut;
  - a menu of seven creatures with group sizes and one-sentence rules (§5.1), naming rules (§5.0);
  - three new twist options (§14.3), a title shortlist (§14.5);
  - Kes sheds the suit in the first two minutes (§3.0), cold beats;
  - answers to the owner's questions (§0), Chapter 1 re-planned with the recommended picks (§11).
- `docs/ROADMAP.md` v6.1, `docs/ART_BIBLE.md` v2.1, the art skill, HANDOFF, DECISIONS.
- Name search (approved 2026-12-05): web searches for Huskfall, Small Voice, Glassbloom, the Moored, the Stilt, the Winch and the Sampler; none is a known game or game creature (Mario's "Stilt Guy" aside).
- Baseline before the change, after `npm ci`: `npm run verify` passed (484 unit tests, 7 golden replays, both levels lint, build).
- Waiting for the owner: the OK, five creatures, the twist, the title.

## Step 4b · the grounded turn, docs (2026-12-05)

- Docs only, no game code. The owner sent two rounds of research screenshots (68 from design chats about Inside, Limbo and Little Nightmares, then 21 from a review of the plan) and answered 12 decisions ("go 4b"), plus a 13th: Kes is a boy.
- `docs/GAME_DESIGN.md` v3 (the grounded turn):
  - no fighting, one-hit deaths, no pre-rendered movies;
  - Kes a boy of about eleven;
  - creatures beaten only by the world (§5.1, a proposal of four, waiting for the owner);
  - the story twist as three options (§14.3);
  - silent shards; Standard/Extended and gesture controls; a near-empty HUD; wordless world moments;
  - Chapter 1 rewritten without fights.
- `docs/ROADMAP.md` v6: three short steps before the rig: 4c strip fighting (Extra), 4d camera and look (Max), 4e controls (Extra); Step 5 opens on the boy's rig; Steps 6–15 re-aimed; no pre-rendered cutscenes.
- `docs/ART_BIBLE.md` v2 and the art skill: cold, rusted, brutalist, no neon or lasers, wet vs dry, grime, creatures without red glows, hidden shards, a child's scale.
- HANDOFF, DECISIONS (one line each).
- The plan page in the artifacts tab now holds the docs.
- Baseline before the change, after `npm ci`: `npm run verify` passed (484 unit tests, 7 golden replays, both levels lint, build). After the edits: `npm run verify` passed again (484 unit tests, 7 golden replays, both levels lint, build).

## CI on main after the merges (2026-12-05, between Step 4 and Step 5)

- CI runs twice per step: on the PR (green before each merge) and again on `main` after the merge. Both runs on `main` failed, only in browser tests and only from runner speed: run 47341983806 (#12 merged; the live keyboard run and the keyboard jump, fixed by #13) and run 47481444580 (#13 merged; look High's screenshot and the pause-menu walk failed twice, three canvas screenshots passed on retry). Verify, the benchmark and the Android build were green in both; the merges themselves are fine.
- Cause: Chromium renders WebGL in software on hosted runners at a few frames a second, and runner speed varies about 2× (the e2e suite took 15 to 29 min). Since Step 3, about a dozen Chromium tests took 20 to 30 s on slow runners against Playwright's default 30 s limit.
- Fix (tests and config only, no game code): on CI each e2e test gets 90 s (`playwright.config.ts`; locally the default 30 s stays); the canvas and look High checks take a page screenshot clipped to `#game-root` instead of an element screenshot, which skips the wait for a stable box (locally 4.0 → 2.7 s at 3440×1080 and 5.4 → 3.4 s on High); the pause-menu test waits up to 30 s for Kes to run 60 u (on the slow runner he had run 55 u in 5 s) and for the restart.
- `npm run verify` passes locally (484 unit tests, 7 golden replays, both levels lint, build). `npm run test:e2e` on Chromium with `CI=1`: 106 of 106 in 6.1 min.

## Step 4 · moves and camera (2026-12-04)

- Kes's moves from `docs/GAME_DESIGN.md` §3.1 in the simulation (`src/core/player/`): walk (hold Q, or the stick part-way), run, skid, crouch, the fixed jump (72 u apex on every planet) with coyote time and a buffer, air steering, ledge grab and climb (2- and 3-tile edges), bars under one-way catwalks with shimmy, vault onto 1-tile blocks, roll (ground only, dodges attacks), ladders and roots, drop-through, slopes (45° and 26.6°), and landings by impact speed (clean, a 0.5 s hard landing, deadly). The jetpack, dash, wall slide and jump, slam, variable jump height and the Infinite-fuel assist are gone (GAME_DESIGN §14).
- Camera (GAME_DESIGN §3.3): framing with 60% of the view ahead of Kes and his feet 70% down, the height held through ordinary jumps, a downward look-ahead in falls, a small pull toward engaged enemies, and camera zones in level data (lock, rail, zoom).
- Input: the Roll on every device (Shift or C, gamepad B, the touch Roll button with its cooldown ring), Up (W or ↑) for ladders and pulling up.
- The test arena rebuilt as the **gym**, a station for every move, and made the level the game opens on (the Kepler slice is at `?level=kepler_slice`). An autopilot plays it start to finish with the move set; the golden replays are re-recorded on it.
- Found and fixed on the way: after a drop-through, Kes caught the same catwalk again as a bar (the regrab lock now lasts until his hands are past it on every planet); the vault's search for a wall top never ended on a full-height wall.
- `npm run verify` passes locally in 33 s: 484 unit, input, property, net and simulation tests in 49 files (438 before; new: `tests/sim/traversal.test.ts` for the moves, `tests/unit/camera-framing.test.ts`, the gym run), 7 golden replays, both levels lint (gym hash 88b9b6d2), build. Bundle 493 KB gzipped (budget 900 KB). `npm run perf:bench` (4 players on the gym): mean 0.011 ms per tick, p95 0.021 ms (budget 2 ms).
- Golden replays re-recorded on the gym, because the moves and the map changed: `arena_two_players` (900 ticks, final hash b7758c06), `arena_four_players_hard` (1200, 3ffbb5ad), `arena_autopilot` (2700, e1727203). The autopilot reaches the exit at tick 2611 (43.5 s) with no deaths or hazard hits, using every move the gym is for; it also finishes on Hard, and the run repeats exactly.
- The Kepler slice still plays through with the new moves (a scripted run reached its exit at tick 772 with no deaths). The video autopilot (`tools/look-proof/capture.mjs`) now hangs from the catwalk, shimmies, pulls up and jumps the Crawler; dry run in Chromium: 421 frames, 14.0 s, no errors.
- `npm run test:e2e` on Chromium locally: 106 of 106 in 5.4 min, after updating five specs to the new controls and default level (the layout editor's "Roll size" and the rebinding conflict note say Roll; the Assists tab has 4 switches without Infinite fuel; the HUD test's title no longer names fuel; the look check boots the Kepler slice by name).
- CI run 47386920785 on PR #13 failed in e2e (Android build green): the two caption tests, on Chromium and WebKit, held D for 20 s of real time waiting for the first Crawler's alert. In the gym that Crawler is twice as far from the start as in the old arena, so the alert comes after about 3.6 s of game time (215 ticks), and CI's software renderer runs the game far below real time (at most 4 ticks a frame at a few frames a second). The tests now wait on game time (up to 600 ticks) under a 90 s cap. Locally the caption shows after about 230 ticks, at 20 ticks a second unthrottled and 12 with the CPU throttled 8×; the two spec files pass (10 of 10), and `npm run verify` passes again.
- CI run 47391588590 (that fix): the caption tests passed on both browsers, but the runner was slow throughout (27.1 min against 17.6; boot 9.3 s against 5.0; the browser replay of the autopilot 29.1 s against 17.1), and two tests that wait in real time failed on both attempts: the keyboard jump (the fixed jump is in the air 27 ticks; the test gave it 10 s) and the live keyboard run (60 ticks in 15 s). Both now get long caps (30 s and 45 s a wait); they pass locally. Four more tests were flaky there and passed on retry (two canvas screenshots, look High, controller menus).
- CI run 47397505699 green on PR #13: verify (484 unit tests, 7 golden replays, perf bench mean 0.010 ms and p95 0.027 ms per tick), e2e on Chromium and WebKit 206 passed, 4 flaky (passed on retry: three canvas screenshots and look High, at the 30 s test limit on a slow runner), 2 platform skips, 26.9 min; shipped-dependency audit clean; Android debug build. The job took 28.5 of its 30 minutes, so its limit is now 40 (the Android job already had 40).
- Correction to the run 47391588590 note: CI run 47341983806 on main (#12 merged, before any Step 4 code) failed the same two tests, the live keyboard run and the keyboard jump, on a slow runner. The cause was runner speed, not the fixed jump; #13's game-time caps fix both.
- Approved by the owner on 2026-12-04 (evening) as built; the framing (60% of the view ahead of Kes) is approved if it feels like Inside and Limbo on the phone (Step 5's camera test). Approved with it: ten design follow-ups, recorded in GAME_DESIGN §14.1, Art Bible v1.4, the art skill and DECISIONS (docs only).

## Step 3b · gameplay redesign (2026-12-04)

- `docs/GAME_DESIGN.md`: the game as a cinematic 2.5D action-adventure, from the owner's notes on Step 3: moves (ledge grab and climb, vault, crouch, roll, ladders, carry, push, pull, throw; no wall jumps or jetpack), fighting (blaster stance, aim, heat, charge shot; strike, kick, counter, takedown; cover and stealth), the Chapter 1 enemies and trap kit, the puzzle kit, progress (invisible checkpoints, Star Shards as secrets, Bram's upgrades), UI/UX (vitals plate top left, prompts, title and end cards, touch layout), the VFX language and the new shard pickup, the animation rig (Blender armature, baked clips), Chapter 1 as four levels of 15–25 min, and seven decisions for the owner (§14).
- Mockups in docs/art/hud/ (`hud.jpg`, `touch.jpg`, `card.jpg`) rendered over a real game frame by `tools/look-proof/hud-mock.mjs`.
- Spec §0.9 points to the design; ROADMAP v5 re-plans the steps (4 moves and camera, 5 the rig, 6 hands, 7 fighting, 8 traps and saves, 9 UI/UX, 10 VFX and sound, 11 level pipeline, 12–15 Chapter 1).
- No game code changed.
- `npm run verify` passes locally (438 unit tests, 7 golden replays, both levels lint, build). CI run 47329680122 green on PR #12: verify, e2e on Chromium and WebKit (210 passed, 2 platform skips, 15.3 min), shipped-dependency audit clean; Android debug build.

## Step 3 · B1b engine proof (2026-11-29 to 12-04)

- Look B in the engine: one style file (`src/theme/style-tokens.json`) for the game and Blender; palette, `tokens.css`, slot colours and colour-blind alternates (default fails deuteranopia; alternates hold ΔE2000 ≥ 31); the broken Heartstar, four wrapped depth layers baked from the craft scene, the wreck set piece, mist sheets, shafts, motes, crystal flicker and flares, foreground occluders, per-foot shadows, the screen-space rim filter, and the post chain per tier (Battery: three layers, no mist, shafts, rim or filters).
- Owner direction (2026-12-04, spec §0.9): not a jump-and-wall-climb platformer; real 2.5D sets like Inside and Limbo. The proof moved from the test map to the **Kepler slice** (`content/levels/kepler/kepler_slice.json`): the approved craft scene extended into three screens and rendered in Blender as the play plane over invisible collision; its first screen is the craft frame. It is the default level; the test arena stays as the mechanics map (`?level=test_arena`).
- Bakes: `npm run art:kit` 6 min 18 s on 4 cores (exit 0); `npm run art:slice` 33 min CPU (exit 0). Art under 0.8 MB of WebP (776 KB).
- Evidence in docs/art/engine-proof/ (`npm run art:proof`): stills per tier, `board.jpg` (the craft frame next to the game), `engine-proof.gif`; the MP4 went to the owner.
- No simulation change: golden replays unchanged.
- `npm run verify` passes locally (438 unit tests, 7 golden replays, both levels lint, build). `npm run test:e2e` on Chromium locally: 106 of 106 after updating two expectations to look B (the protanopia alternates; the broken-manifest check now looks at `terrain_front`, which the level draws).
- CI run 47291922897 green on PR #12: verify (438 unit tests, 7 golden replays, perf bench) and e2e on Chromium and WebKit, 210 passed in 18.3 min (job limit raised to 30), shipped-dependency audit clean; Android debug build. Fixed on the way: the restart leak check now pins the High tier (the governor changed WebKit's tier mid-test); crystal sparks have their own pool.
- Video: 9.4 s at 30 fps, every frame two simulation ticks (283 frames, 271 of them exactly 2 ticks), the autopilot walking the slice without shooting.

## Step 2 · craft pass (2026-11-28/29)

- v1 (PR #11, first commits): a designed, chiselled platform in two finishes. Rejected by the owner ("like an animated film; the previous platform and background were better").
- v2: the B1a ledge and background back, with a road-crack web, a broken lip, weathering, mites, rocks in front, darker. Owner: the crack web reads as a pattern; the platform is too warm; the darkness crushed the layers; Kes looked one-legged.
- v3: darkness from cold fog between the depth layers, a dim Heartstar, three deep fractures carved into the ledge, cold charcoal stone, Kes with one foot forward and his far side darker, `parallax.gif`. Owner: the ledge looks like smooth clay; there should be 5+ clearly separate parallax layers; the background should all sit in fog.
- v4 (`npm run art:craft`, `tools/blender/lookdev/craft_pass.py`): the cliff face is crisp strata (sharp horizontal ledges, block joints, fracture creases, grit, flat shading), a chipped top edge, every rock with flat fracture faces (`craft.crag`), wreckage plates and rusted rods in the cliff; nine depth layers (horizon and wreck split out, a faint nebula), each with its own fog and parallax speed; Kes in an athletic stance. Render of the changed layers 21.5 min on 4 cores (exit 0), reusing the cached giant, framing, crawler, shard and burst layers; the gameplay plane re-rendered once more after roughening the rocks' fracture faces.
- v5: v4 approved by the owner, except the far giant (it read as a crab). It is replaced by the thing in the fog (`craft.titan`, a new Blender model) and its world moment, built as an animated preview from the same layers: `world-moment.gif` in the repo and `world-moment.mp4` (1280×720, 12.5 s; sent to the owner, not committed: Git LFS is unreachable from the agent). Render of the titan's stride poses and Kes's look poses, then everything re-composed: 40.9 min on 4 cores (exit 0). Found and fixed on the way: with no render between creating the cameras and computing the anchors, every anchor fell to the frame centre (Kes floated mid-air); `stage.to_px` now refreshes the scene first.
- Outputs in docs/art/craft-pass/: `board.jpg` (with a before/after crop of the ledge and a world-moment strip), `craft.jpg`, `craft-gray.jpg`, `parallax.gif`, `world-moment.gif`, `kes-idle.gif`, `crystal-burst.gif`, `metrics.json`.
- Readability (brightness of the sprite vs its surroundings, v4): Kes 0.16 vs 0.13 (dusk; he also separates by warm hue), Crawler 0.09 vs 0.08 (and its red eye).
- No shipped art or game code changed.
- `npm run verify` passes locally; CI run 46229656639 green on PR #11 for v5, and run 46241766530 green after the dialogue style and fonts (verify and android jobs).

## Step 1 · owner decisions and skills (2026-11-28)

- Spec §0.8 owner amendments plus in-place edits (pillars P4–P6, platforms, monetization, players, multiplayer manifest, unlock flow, checkpoints, §5.5, new §5.8 puzzles, §6 note, new §7.7 world moments, Contracts, achievements, pass order, Pass 4 header, Kes's pronouns).
- docs/ROADMAP.md (step order and effort per step); Art Bible v1.1; ART_UI_B_PLAN (craft pass); `cosmic-drift-art` skill; workflow job specs.
- 12 third-party skills installed after review (`.claude/skills/README.md`).
- No game code changed.
- `npm run verify`: passes locally (418 unit tests, 7 golden replays, levels lint, build). CI run 46166627809 green on PR #10: verify and android jobs.

## Art & UI B · B1a evidence (2026-11-28)

- `npm run verify`: passes locally (418 unit tests, 7 golden replays, levels lint, build). CI run 46150229638 green: verify, browser tests, dependency audit, Android build.
- `npm run art:lookdev` (look lock): the full render takes about 12 min on 4 cores (exit 0). After the last fixes, the play, mid and wreck layers were re-rendered with `--cache DIR --only play,mid,wreck_big` (exit 0). Outputs are in docs/art/look-lock/.
- Readability (brightness of the sprite vs its surroundings, rust key): hero 0.14 vs 0.12 (it also separates by hue, warm on cool); Crawler 0.10 vs 0.07.
- No shipped art or game code changed in B1a.

## Art & UI B · B0 evidence (2026-11-28)

- `npm run verify`: passes locally (418 unit tests, 7 golden replays, levels lint, build). CI run 46137320914 green: verify, browser tests, dependency audit, Android build.
- `npm run art:lookdev`: all three looks render at full quality in about 14 minutes on 4 CPU cores (exit 0). Outputs are in docs/art/style-test/: one frame per look, grayscale copies, `metrics.json`, `board.jpg`.
- Readability (mean brightness of the sprite vs its surroundings, from `metrics.json`):

  | Look | Hero | Crawler |
  | --- | --- | --- |
  | A Hush | 0.48 vs 0.41 | 0.31 vs 0.28 |
  | B Ember Dark | 0.17 vs 0.12 | 0.11 vs 0.07 |
  | C Verdigris Dusk | 0.29 vs 0.24 | 0.14 vs 0.12 |

- `tools/blender/studio/qa.py` on today's shipped sheets:
  - `enemy_crawler.png` passes.
  - `char_hero.png` passes size, frames, feet line (grounded frames) and fringe, but fails clipping: dash frames 20–22 touch the cell border. B2a replaces this sheet.
- No shipped art or game code changed in B0.

## Pass 2B-5 evidence (2026-11-28)

- `npm run verify`: passes (418 tests, incl. 14 binding tests: defaults, conflict flags, duplicate clearing, reserved keys, family detection, keyboard and pad rebinding effects, Right Shift, capture takes only a new press and blocks game and menus, cancel, D-pad/stick left/right and bumper intents, store per device with per-action fallback).
- `npm run test:e2e` (Chrome, local): 101 of 101 (the pseudo-locale audit now runs one test per screen and tab), incl. tests/e2e/rebinding.spec.ts: rebind Jump to J in the UI (J jumps, Space no longer does, survives a reload); a conflict is flagged on both actions, Esc cancels a capture, Backspace clears, Reset to defaults restores, axe passes; with a mocked Xbox pad, rebind Jump to Y by pressing Y and Y then jumps; menus by pad: Start, D-pad, A, RB/LB switch tabs, D-pad right moves the volume slider, B closes Settings. The pseudo-locale audit now covers the rebinding screen and the layout editor.

### 2B acceptance

| Done when (spec 23) | Status | Evidence |
| --- | --- | --- |
| Every setting persists and applies | Pass for every system that exists; rows for later systems store the choice and say when it applies | settings.spec, accessibility.spec, layout-editor.spec, rebinding.spec |
| Pseudo-locale screenshots show no overflow | Pass | pseudo-locale.spec (every screen, phone and desktop; CI artifact) |
| Edited layouts survive restarts | Pass | layout-editor.spec (drag, save, reload) |

## Pass 2B-4 evidence (2026-11-28)

- `npm run verify`: passes (404 tests, incl. 9 layout tests: Classic equals the 1D layout, Simple hides Fire and auto-fires, Left-handed mirrors buttons and stick with Pause staying top-right, edits land where dropped and keep their corner distance on other sizes, clamping, profiles, saved layouts survive a new store and reset per preset, bad entries dropped).
- `npm run test:e2e` (Chrome, local): 75 of 75, incl. tests/e2e/layout-editor.spec.ts at 844 × 390 with touch: "edited layouts survive restarts" (drag Jump, Save, reload, still moved; Reset to preset restores it); resize to 150% and arrow-key nudges are saved; Esc cancels without saving and the game stays paused; axe passes on the editor; Left-handed and Simple apply at once.
- Found from screenshots and fixed: the toolbar hid the top controls, and the pause menu showed through.

## Pass 2B-3 evidence (2026-11-28)

- `npm run verify`: passes (395 unit, input, property, and simulation tests, incl. 12 CVD tests: CIEDE2000 against 7 published reference pairs, Machado simulation sanity, every palette pair ≥ 30 under its deficiency, contrast ≥ 4.5:1, the default palette failing protanopia; 3 caption tests).
- `npm run test:e2e` (Chrome, local): 72 of 72, incl. tests/e2e/accessibility.spec.ts: Protanopia swaps the UI tokens and the HUD shield color live and Off restores them; High-contrast HUD outlines the HUD, makes menus opaque, and axe still passes; walking right with the volume at 0 shows "[Crawler alerted]" in an `aria-live` region; turning captions off hides a caption that is showing.
- Hardened along the way: the replay-export test now waits on simulation ticks instead of wall time (under heavy parallel load the loop runs fewer ticks per second).

## Pass 2B-2 evidence (2026-11-28)

- `npm run verify`: passes (380 unit, input, property, and simulation tests incl. 9 i18n tests: every used key exists, no unused keys, plural and placeholder rules, pseudo-locale, locale resolution; goldens unchanged; build). Bundle 461 KB gzipped.
- `npm run test:e2e` (Chrome, local): 68 of 68, including 8 pseudo-locale tests (tests/e2e/pseudo-locale.spec.ts).
- "Pseudo-locale screenshots show no overflow": in `en-XA` at 844 × 390 and 1280 × 720, the photosensitivity notice, Title, Pause, quit confirmation, all 8 Settings tabs (scrolled through every row), the error panel, and the no-graphics screen show no hard-coded text and no clipped, off-screen, or out-of-panel text; touch button labels are translated. A self-test proves the audit catches English text and clipped text. Screenshots are in the CI `reports` artifact under `test-results/`.
- Found by looking at the screenshots: Settings on a phone held sideways showed one row (fixed: one-line scrolling tabs, footer scrolls with rows, tighter chrome on short screens); touch buttons drew over the pause menu (fixed: hidden while a menu is open).

## Pass 2B-1 evidence (2026-11-27)

- `npm run verify`: passes (371 unit, input, property, and simulation tests incl. settings schema/store/derived and assists; 7 golden replays unchanged; `levels:lint`; build). Bundle 458 KB gzipped (budget 900 KB); Vite warns that the main chunk is over its 1500 kB minified warning size (Zod).
- `npm run test:e2e` (Chrome, local): 60 of 60, including 12 settings tests (tests/e2e/settings.spec.ts). WebKit runs in CI.
- Persists and applies: master volume change reaches the mixer at once and survives a reload; mono and night reach the mixer; frame-rate cap applies at once; text size scales the UI; shoot toggle keeps firing until the next tap; difficulty (Easy) and infinite fuel apply at the restart; one invalid stored value falls back alone and is logged; Restore defaults resets only its tab; Esc closes only the pop-up (Title and Pause), focus returns to the opener.
- axe (WCAG 2.1 A/AA, `meta-viewport` excluded by owner decision) passes on all 8 Settings tabs, from the Title, and at 844 × 390, where the dialog fits the screen and scrolls inside.
- Simulation assists (tests/sim/assists.test.ts): hazard respawn without damage and invulnerability spare HP and shield; infinite fuel never drains; no assists hash exactly as before; replays carry assists and re-simulate to the same hash; malformed assists are refused. `perf:bench` 0.011 ms mean per tick.

## Pass 2A evidence (2026-11-27)

- `npm run verify`: passes (347 unit, input, property, and simulation tests incl. new UI tests; 7 golden replays unchanged; `levels:lint`; build). Bundle 436 KB gzipped (budget 900 KB).
- `npm run test:e2e` (Chrome, local): 48 of 48, including 12 new UI tests (tests/e2e/ui.spec.ts). WebKit runs in CI.
- "axe passes on every screen": WCAG 2.1 A/AA on the photosensitivity notice, Title, Pause, the quit confirmation, the gallery (every component and screen preview), the gallery modal, and the side sheet. No violations except the owner-approved `meta-viewport` exclusion (spec N14 keeps zoom off; DECISIONS 2026-11-27).
- "Every animation has a reduced-motion variant": unit test over every motion (reduced variants are opacity-only; full variants touch only transform and opacity); browser test: under `prefers-reduced-motion` the pause screen runs opacity-only animations and the iris falls back to a fade.
- "Transitions show no long tasks": the fade and iris run in the gallery with no long task over 100 ms (Chrome, software WebGL). **Mid-device check pending the owner's phone.**
- Flow: first launch shows the notice (focused Continue), then Title (focused Start, version string), Start fades into the level; the notice is remembered (`cd.photoNotice`). Pause → Quit asks first (Cancel focused), Escape closes only the dialog, Quit fades back to Title. Fonts load from this origin only. Touch targets ≥ 48 px at 844 × 390.

## Pass 1F evidence and the Pass 1 checklist (2026-11-27)

- `npm run verify`: passes (317 unit, input, property, and simulation tests; 7 golden replays incl. `arena_autopilot`; `levels:lint`; build).
- `npm run test:e2e` (Chrome, local): 36 of 36, including the acceptance run, replay export → headless re-simulation, 50 restarts, Safe Mode, error recovery, background/resume, and the overlay toggle.
- Replays v3 store a hash every 60 ticks; a changed input at ticks 130–159 is reported as first diverging at tick 180 (unit test).
- Device record: docs/DEVICES.md.

| Pass 1 checklist item | Status | Evidence |
| --- | --- | --- |
| `npm ci`, `npm run verify` pass | Pass | Above; CI on every push |
| Tests cover loop, collision, input, determinism | Pass | tests/sim, tests/input, property tests, goldens |
| Responsive canvas on desktop and mobile browser | Desktop pass; **mobile browser pending owner** | boot.spec (phone and desktop sizes in Chrome and WebKit) |
| No required-asset 404s; logged fallbacks | Pass | boot.spec (zero failed requests; broken manifest boots with fallbacks) |
| 60 fixed ticks/s; interpolation never changes outcomes | Pass | FixedLoop tests; acceptance replay renders and matches the headless hash |
| Background/resume pauses safely | Pass | hardening.spec (no tick burst, no teleport), blur test |
| Multi-touch combos | Automated pass; **real-device pending owner** | touch tests, CDP multi-finger tests |
| One finger never releases another; no ownership stealing | Automated pass; **real-device pending owner** | per-finger ownership tests, single-finger lift test |
| Deadzone, saturation, diagonals, no drift | Automated pass; **real-device pending owner** | input tests |
| Keyboard gives the same gameplay through `InputFrame` | Pass | devices tests, keyboard e2e, exported replay re-simulates |
| Full verb set, finish or restart the arena | Pass | arena autopilot (Normal and Hard), restart tests |
| Same seed + inputs ⇒ same hash; rendering/audio don't change it | Pass | goldens; in-browser playback of `arena_autopilot` matches |
| No uncaught errors, rejections, or unexplained requests | Pass | acceptance run: no page errors, no error log lines, no foreign requests |
| Handoff records devices, frame times, memory, limitations | Pass for what can be measured here; **owner phone numbers pending** | docs/DEVICES.md |

## Pass 1E-3 evidence and 1E acceptance (2026-11-27)

- `npm run verify`: passes (307 unit, input, property, and simulation tests; 5 golden replays unchanged; `levels:lint`; build).
- "The arena plays start to finish" (tests/sim/arena-run.test.ts): a closed-loop autopilot using only normal inputs finishes `test_arena` on Normal in 1691 ticks (28.2 s) with both checkpoints, all 3 Crawlers defeated, 13 shards banked, and no deaths; it also finishes on Hard; repeated runs are identical.
- "Restarts cleanly": ten restarts from the pause menu leave one HUD, no menus, and the same sprite count (browser test).
- "Audio never clips" (tests/e2e/audio.spec.ts): an offline render through the real engine graph of 198 sound starts in 0.5 s (every SFX at once, eleven times) peaks at 0.61 of full scale (−4.3 dBFS); the 24-voice SFX cap held and 174 voices were stolen. The limiter is built with threshold −3 dB, ratio 20, attack 3 ms, release 250 ms. The engine stays "locked" until the first key press, then runs; game events play sounds.
- "Reduced motion is respected": camera shake never above 25% (browser test); steady outlines instead of blinks and pulses; opacity-only pause menu; no floating damage numbers.
- Unit tests: voice pool (40 ms repeat guard, quietest-then-oldest stealing, pruning), stereo space (±0.6 pan, −6 dB per screen width off screen), shard pitch chain (semitone steps up to an octave, reset after 1.2 s), synth recipes (layer gains ≤ 0.35, ≤ 2 s, voice-limited buses, variation ≤ 5%), event → sound mapping (keys, positions, ducking on alerts, quiet small landings, jetpack loop start/stop, heartbeat every 900 ms at low HP, pause stops loops).
- `npm run test:e2e` (Chrome, local): 29 of 29.

## Pass 1E-2 evidence (2026-11-27)

- `npm run verify`: passes (294 unit, input, property, and simulation tests; golden replays unchanged, since nothing in the simulation changed; `levels:lint`; build). Layer rules: no violations, no cycles.
- New unit tests: menu intents from keys and pads (repeat rules, one step per press, stick hysteresis, held buttons ignored after a menu opens), menu selection, HUD model (percentages, low HP below 25%, heat, vent, dash cooldown, shards = banked + carried), FX math (trauma decay 1.6/s, shake = trauma², 25% cap under reduced motion, frame-rate independent follow, particle caps 300/600/1200), `groundDistance` (floor, pit, one-way, edge samples, moving platforms), procedural art vs. manifest (every painter and every drawn texture has a manifest key; 24-frame shard strip), software-renderer detection.
- `npm run test:e2e` (Chrome, local, software WebGL): 27 of 27, including: HUD at 280 × 18 with full bars and 0 shards; pause menu with arrows + Enter restarting the arena (player back at spawn, one HUD); mouse Resume; ten restarts in a row with no leftover HUD, menu, touch layer, or sprites; `WEBGL_lose_context` lose → paused with a notice → restore → resumes with no page errors; reduced motion detected with camera shake never above 0.25.
- Screenshots reviewed at 1280 × 720 and 844 × 390 (start, combat, pause menu, Battery look): slabs with rims and side faces, parallax, spinning shards, Crawler alert, HUD, pause panel.
- Software WebGL (SwiftShader, 2 cores): 17 ticks/s at 1280 × 720 and 55 at 844 × 390 after merging terrain rectangles and replacing the full-screen mote layer with 10 sprites (was 10 and 33). GPUs are not limited this way; real-device numbers come with the owner's checks.
- Bundle: 409 KB gzipped (budget 900 KB).

## Pass 1E-1 evidence (2026-11-27)

- `npm run verify`: passes (269 unit, input, property, and simulation tests; 5 golden replays re-recorded for the new arena and config; `levels:lint`; build). Layer rules: no violations, no cycles.
- Combat (tests/sim/combat.test.ts): 5 shots per second while held; 750 u/s bolts; heat +4 per shot, -12/s firing, -40/s idle; vent at 100 for exactly 72 ticks, then firing resumes; continuous fire overheats after about 12.5 s; bolts stop at walls and vanish after 1200 u; manual aim; auto aim picks the nearest enemy in the 30° cone with line of sight and fires straight otherwise (outside the cone, beyond 900 u, behind a wall); property test: no bolt ever crosses a wall at any angle.
- Crawler (tests/sim/enemies.test.ts): patrols at 120 u/s inside its bounds; turns at ledges and walls; sleeps beyond 1400 u, wakes inside it, sleeps again beyond 2200 u; 0.4 s alert, then the 21-tick telegraph, then a 260 u/s charge; the charge deals 15 damage shield-first with knockback, once per invulnerability window; jumping over the charge avoids it; three blaster hits defeat it and its 3 drops land and can be collected; difficulty scales HP (Easy 24, Hard 35), damage (Easy 8), and telegraphs (Hard 19 ticks, never under 18).
- Progress (tests/sim/progress.test.ts): magnet and pickup radii; shard lines; checkpoint banks shards, restores health, moves the respawn; death loses carried shards, returns them to the level, removes drops, resets enemies (fresh IDs), respawns at the checkpoint; with sections only the respawn section resets; the exit completes once and banks shards; parser rejects elites and `requires` until they exist.
- `npm run test:e2e` (Chrome, local): play tests 6 of 6, including X firing the blaster in the arena.
- `perf:bench` (4 players, 3 Crawlers, shards, moving platform, bolts): 0.009 ms mean per tick (budget 2 ms).

## Pass 1D evidence (2026-11-26)

- `npm run verify`: passes (244 unit, input, property, and simulation tests; 5 golden replay tests; `levels:lint`; build).
- `npm run test:e2e` (Chrome, local): 20 of 20 pass, including the new play tests: keyboard run/jump/pause/resume; blur releases a held key and pauses, nothing moves until the key is pressed again; a mocked standard gamepad moves with the stick and jumps with A; real CDP touches hold the stick and Jump together and release-all clears both; lifting only the Jump finger keeps the stick moving, and touchcancel stops it.
- Spec 14.5 unit tests (tests/input): two and three fingers; releasing Jump while moving; touch cancel per finger; a finger sliding across another control keeps its own; resize mid-touch keeps ownership; orientation change releases everything and old fingers stay released; two fingers on one button (first owner wins); no-drift deadzone; diagonal normalization; sub-tick tap latching; blur, page hide, orientation change, pointer cancel, and hidden visibility each release everything; a panel-open release; keyboard and touch together. Plus keyboard columns, key repeat, mouse aim, Esc/P/Start pause, gamepad standard mapping, D-pad, right-stick aim, refocus suppression, and hot-unplug.
- Not yet verified (needs the owner's devices): 2–3 simultaneous touches on a real phone; a controller inside the Android app; the iPhone PWA (spec 8.13 records).

## Pass 1C evidence (2026-11-25)

- `npm run verify`: passes (206 unit, property, and simulation tests; 5 golden replay tests; `levels:lint` 1 level, 0 failed; build).
- `npm run test:e2e` (Chrome, local): 15 of 15 pass (no app-side changes in 1C).
- Derived reach (spec 4.1) reproduced on all five planets, every column: full-jump apex within 0.7 u, flat distance exact, base jetpack apex within 0.2 u, jetpack distance exact (Kepler 201.5 / 392 / 343.0 / 910 u). Tap jump 77 u at 1.0x gravity and above 64 u on every planet. Dash 183.3 u.
- Every 4.1 rule has a scripted headless test: coyote (7 ticks yes, 8 no, no double jump), jump buffer (7 ticks before landing yes, 8 no, no auto-repeat), jump cut (0.45, once, after 3 ticks), wall slide (260 u/s, refreshes air dash, recharges fuel), wall jump (520 / -980 x sqrt(g), 7-tick stick lock, same height on Kepler and Vulcanis within 4 u), jetpack (engages at the apex, exactly 60 ticks of thrust, approaches -140 u/s, 0.55/s ground recharge), dash (10 ticks, no gravity, one air dash, 57-tick cooldown, 8 i-frames, walls end it), corner correction (8 u slips, 12 u bonks, never into a wall), ledge forgiveness (10 u pops, 15 u blocks, also while dashing), one-way (jump through, catch at terminal speed, drop-through with grace, then the lower platform catches), ice (0.25x deceleration).
- Moving platforms: ping-pong with end waits, riders carried, jump inherits velocity capped at 300 u/s, elevators lift, crushing against the floor or a wall gives a hazard respawn and never leaves the player inside geometry.
- Hazards (spec 4.3): spikes, lava, pits, kill planes; 25 damage shield-first; 0.5 s fade with the move at the midpoint; respawn on safe ground at least 1 s old, 2 tiles from hazards, never inside `no_safe_ground`; invulnerability blocks damage but not the respawn; death at 0 HP restores at the spawn after 1.2 s; shield recharges 20/s after 3 s; dash i-frames block hazard damage.
- No tunneling (property tests, fixed seeds): 400 random maps x moves of up to 400 u per axis never cross a solid tile or a one-way top; 100 random maps with random inputs and injected velocities up to 3000 u/s, plus 15 random four-player runs of the test arena, never end a tick with a player inside solid geometry.
- Robustness: NaN, Infinity, and 1e300 velocities neither hang a tick nor slip past the N11 assertion; the level parser never throws on 500 random JSON values and rejects 19 classes of bad level files with readable errors.
- `perf:bench` (4 players, test arena, moving platform): 0.005 ms mean per tick (budget 2 ms).

## Pass 1B evidence (2026-11-25)

- `npm run verify`: passes (117 unit, property, and simulation tests; 5 golden replay tests; layer rules 0 errors).
- Same seed and inputs give identical state hashes every 60 ticks in two scripted scenarios (2 players on Kepler, 4 players on Vulcanis Hard); a different seed changes the hash; a mid-run snapshot resumes to the identical final hash.
- dt spike: a 5 s frame runs exactly 4 ticks (no teleport) and the dropped backlog never returns; pause and resume never simulate paused time; 60 Hz, 144 Hz, 30 Hz, and uneven frame timing all reach the identical hash at tick 600.
- Spec 4.1 derived reach reproduced on all five planets (full-jump apex within ±2 u, flat jump distance within ±2 u).
- Golden replays reproduce their hashes through `npm run test:golden` and the CLI (`npm run replay:run -- tests/golden/replays/basic_movement_kepler.json`).
- `perf:bench`: 0.001 ms mean per tick with 4 players (budget 2 ms; players only so far).
- Negative checks: a Phaser import planted in `src/core` fails `deps:check` (now a permanent canary test); `Math.random`, `Math.sin`, `Math.pow`, `**`, `window`, `Date.now`, and `performance.now` in `src/core` all fail ESLint.

## Pass 1A evidence (2026-11-25)

- `npm run verify`: passes (format, lint, typecheck, layer rules, stub scan, 74 unit and property tests, golden placeholder, levels guard, build).
- Browser tests in Chrome (sandbox): 15 of 15 pass.
  - Boots cleanly at 844x390 (phone 19.5:9) and 1280x720 with zero failed requests, zero page errors, zero asset warnings.
  - A stalled star-field file falls back after the 1500 ms per-file timer (whole boot under 5 s), with exactly one warning, in Chromium and WebKit.
  - A 404, a corrupt PNG, and a malformed manifest all fall back with no errors.
  - With WebGL blocked, the "Graphics are not available" screen shows, its button is focused, and no canvas is created.
  - `?debug=1` shows the rounded FPS badge (FPS, EMA frame time, p95).
  - Ctrl+wheel, Ctrl+plus, and double-click zoom are blocked; plain wheel is not.
  - Earlier canvas checks (5 aspect ratios and live resize) still pass.
- Bundle: about 374 KB gzipped (budget 900 KB).

## Not verified yet

- Real phones (Android app, iPhone Safari). Owner to install the APK once the release is published.
- WebKit (Safari engine) runs in CI only (passing).

Distribution plan: Android sideload APK (built in GitHub Actions) plus an installable PWA for iPhone/iPad. Native iOS is optional and paid.
