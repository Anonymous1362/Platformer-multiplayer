# Huskfall: Roadmap (v6.4, 2026-12-11)

*Huskfall is the working title (GAME_DESIGN §14.5); the repository and code keep the name Cosmic Drift.*

The owner's order of work after Pass 2B. The spec's owner amendments are in `docs/MASTER_SPEC.md` §0.8–§0.9; status lives in `docs/PROGRESS.md`.

**Model:** Opus 5.5 all the way. Only the effort level changes per step.
**Rhythm (manual mode):** each step ends green in CI and pushed. Then I stop, report, and tell you which effort to set for the next step.

## Owner direction (2026-12-05: the grounded turn)
**The game is a cinematic 2.5D survival adventure** in the spirit of Inside, Limbo and Little Nightmares: a boy alone on a cold world, no weapon, one-hit deaths, creatures beaten only by the world, real 2.5D sets, silence. The design is **`docs/GAME_DESIGN.md` v3.3**; its §14.2 lists the 13 decisions of 2026-12-05 (no fighting, one-hit deaths, no pre-rendered movies, silent shards, Standard/Extended and gesture controls, Art Bible v2, Kes is a boy, and the rest), and §14.4 the v3.1 changes from the owner's review (room checkpoints, real difficulty, the family-like creatures cut, Kes sheds the suit in the first two minutes). The owner's picks (late evening, v3.2): the Stilt, Glassbloom, the Sampler, the Moored and the Winch (§5.1); the Lure with Kes's own pod tag (§14.3); the title Huskfall (§14.5); checkpoints about 20–45 s apart. The feel of those games, never their content.

**Earlier direction (2026-12-04, spec §0.9):** real 2.5D sets, traps that kill, things to carry and move (GAME_DESIGN v2, Step 3b), and ten follow-ups (GAME_DESIGN §14.1).

## Earlier owner decisions (spec §0.8, Step 1; updated 2026-12-05)
- **v1.0 is single-player.** The **Friends Edition** (co-op, same code, free) comes right after Chapter 1, as 2-player story co-op (approved 2026-12-04).
- **Money:** a free Chapter 1 demo plus a one-time unlock for chapters 2–5. Same app and same save, so nobody restarts.
- **Kes is a boy** of about eleven (2026-12-05; was "a man", Step 1).
- **ORRIN's line:** a dim teal line that flickers at story moments: on the visor in the pod, then on Kes's wrist cuff once he sheds the suit (v3.1).
- **Puzzles and stealth** are the core. An automatic test bot checks that no puzzle can be skipped.
- **Checkpoints** are invisible, with a small save icon, hand-placed right before each danger and at the start of each puzzle room, like Inside: most deaths cost 5–15 s (v3.3).
- **Touch:** gestures by default (no buttons on screen), buttons as an option (2026-12-05).
- **World moments are wordless;** ORRIN gives only the stuck hint (a setting).
- **Look:** Art Bible v2, the grounded look B (2026-12-05). Skills installed (`.claude/skills/README.md`).

## Effort levels: when to use which

| Setting | Use it for |
| --- | --- |
| **Max** | Taste and design decisions, level and puzzle design, bosses, the hard netcode, security review, final reviews, a bug that has already failed twice |
| **Extra** | Most building steps (code, Blender scripts, systems, docs) |
| **High** | Small fixes and docs only |
| **Ultracode** (switched on per step) | Many separate, similar jobs at once (asset batches, UI screens, content systems), plus big adversarial audits (bugs, security, performance). Its agents use the session's effort, so **ultracode plus Extra** is the normal pairing. Size: medium. This machine runs 2 agents at a time. |

## The steps

### Phase A: decisions and tools
| # | Step | Effort | Ultracode? |
| --- | --- | --- | --- |
| 1 | ✅ Write all the decisions into the spec (single-player v1.0, Friends Edition lite after Ch1, money, Kes male (a boy since 2026-12-05), puzzles, checkpoints, buttons, world moments, hints) and install the vetted skills | Extra | No |

### Phase B: the look and the design
| # | Step | Effort | Ultracode? |
| --- | --- | --- | --- |
| 2 | ✅ **Craft pass**: real rock, nine foggy depth layers, the dim star, Kes in dusk colours, the thing in the fog and its world moment (approved 2026-11-29) | Max | No |
| 3 | ✅ **B1b engine proof**: look B in the real game on the Kepler slice, a hand-built 2.5D set; video and board (approved 2026-12-04) | Extra | No |
| 3b | ✅ **Gameplay redesign** (`docs/GAME_DESIGN.md`): moves, fighting, traps, hands-on puzzles, progress, UI/UX, VFX, the animation rig, Chapter 1's levels; all seven decisions approved (2026-12-04) | **Max** | No |

### Phase C: the game's core (each step ends with something you can play)
| # | Step | Effort | Ultracode? |
| --- | --- | --- | --- |
| 4 | ✅ **Moves and camera**: walk, run, fixed jump, ledge grab and climb, vault, crouch, roll, ladders and roots, slopes, hard landings and deadly falls; camera zones; the gym; new golden replays (approved 2026-12-04, PR #13; the CI fix PR #14) | **Max** (feel) | No |
| 4b | ✅ **The grounded turn, docs** (approved 2026-12-05 late evening): GAME_DESIGN v3, this roadmap v6, Art Bible v2, the art skill, Handoff, Decisions, Progress; the plan page in the artifacts tab holds the docs. **Patch v3.1** (2026-12-05 evening): room checkpoints, difficulty rules, Kes sheds the suit, a creature menu, naming rules, new twist options, a title shortlist. **v3.2** (late evening): your picks written in, one key light per room (Art Bible v2.2) | Extra | No |
| 4c | ✅ **Strip fighting** (approved and merged, PR #15): the blaster, aim, heat and projectiles, the Fire input, the HP, shield and heat HUD and the settings aimMode, shoot, autoFire and damageNumbers are gone; one-hit deaths with the quick restart to the latest checkpoint; the roll is now the slide; shards are silent; the gym's grabbable ledges have worn, light-catching edges and the autopilot jumps each Crawler's charge; replays re-recorded | Extra | No |
| 4d | ✅ **Camera and look** (approved and merged, PR #16, 2026-12-06; camera picked: 1.3× with 55% ahead; part 2: the v2 look, `docs/art/look-v2/`): first the camera test (1.3×, 1.6×, 2.0×; framing 55% or 60%) and your pick on the phone (in the Inside store shots you sent, the boy is about a tenth of the screen height, nearest 1.3×); the camera's handheld feel: idle drift, soft follow, small earned shakes (GAME_DESIGN §3.3); then Art Bible v2 in the style tokens and a re-bake of the Kepler slice at that size (a rock spur instead of the island, the cold grade, wet and dry, grime, darker foreground, beacons, adult-made props at a child's scale); the gym re-tinted; stills and a video | **Max** (taste) | No |
| 4e | ✅ **Controls** (part 1 done 2026-12-06, PR #17, merged; **part 2 done 2026-12-10, PR #18, merged after the owner's two phone videos**: Inside's controls, automatic moves and camera movement, `docs/CONTROLS_PLAN.md`, GAME_DESIGN v3.4). One scheme: drag anywhere to move (tiptoe, walk, run), flick up or the other thumb's tap jumps, the other thumb's hold grabs, a flick down lets go; crouch, crawl, slide, sneak and ducking are automatic; the Extended style and Buttons mode are gone. The camera: 60% ahead, an elastic follow, drop look, threat and chase framing, room zones, shake only on impacts. The phone test is in `docs/DEVICES.md` | Extra | No |
| 5 | ◐ **Kes and the move to real-time 3D** (2026-12-11: the owner switched the world to Three.js; `docs/RENDER_3D_PLAN.md`, approved 2026-12-11, replaces 5b, the ~820-frame sprite set; reports in `docs/HANDOFF.md`) | | |
| 5a | ✅ **Kes's rig and the 3-clip spike** (done 2026-12-10, PR #19, merged; pictures in `docs/art/kes-rig/`): Kes as a boy (GAME_DESIGN §3.0) in the suit's worn dusk liner, with the neck ring and the receiver; the helmet and shell as removable meshes for the pod; the Blender armature with IK, spine, neck and head-look; 3 clips through the sprite pipeline, memory and speed measured | **Max** | No |
| 5R1 | ◐ **3D spike** (**done 2026-12-11, PR #20, CI green: waiting for your phone test**, `docs/DEVICES.md`): Three.js behind `?render=3d`; the gym as simple 3D blocks on a track with one bend, the camera turning through it; the Step 5a Kes in glTF with idle, run and climb blending and foot IK; key light, shadow, fog and a baked lightmap; a debug APK; measured on your phone (frame rate, memory, load time, heat) | **Max** | No |
| 5R2 | **Kes v2**: a MakeHuman base reshaped to the original design (RENDER_3D_PLAN §4: 1.32 m, slim, fair skin, black hair, a quiet face, original clothes), three colour options, a turnaround lit in Three.js, the rig (Rigify) and skin; you pick | **Max** | No |
| 5R3 | **Movement**: the locomotion blend space, transitions, foot and hand IK, head-look, breathing, events to sound; clips keyframed by script and from CMU motion capture retargeted to Kes; a render-only ragdoll | Extra | **Yes** (clip batches) |
| 5R4 | **Renderer port**: the whole world, effects, quality tiers and post in Three.js; Phaser removed; tests and the APK updated | **Max** | No |
| 5R5 | **3D level pipeline**: the gym and the Kepler slice rebuilt as baked 3D sets | Extra | **Yes** (kit pieces) |
| 6 | **Hands on the world**: push, pull, carry, throw, strain; tools found in one room and needed in a later one (a hand lamp for a dark stretch, a power cell; the owner, 2026-12-11); levers, power cells and sockets, lifts, plates, planks and weak grates, lamps, valves, bollards, ropes and chains; crawlspaces and vents; ORRIN terminals wake machines; a puzzle gym | Extra | No |
| 7 | **Predators and stealth**: the senses (floor tremor, stillness, light beams, hose reach, sight), the AI states, chases and near misses, hiding spots (the scripted depth moves); Level 1's two picked creatures built, rigged and animated (recommended: the Stilt and Glassbloom) | **Max** (feel) | No |
| 8 | **Traps, death and saves**: the Chapter 1 trap kit (with the chain run), death animations, the quick-restart flow, checkpoints right before each danger that reset the challenge (GAME_DESIGN §2), every timing window checked against GAME_DESIGN §4.6, encrypted saves and autosave (was 2C) | Extra | No |
| 9 | **UI and UX**: the near-empty HUD, first-time glyphs, title, pause, settings essentials, Chapter Select with shard counts, the chapter card | Extra | **Yes** (screens) |
| 10 | **VFX and sound**: the VFX language (GAME_DESIGN §9), the new shard pickup (hidden, reached for by hand, GAME_DESIGN §9.3), silence and drones, heavy foley, tension audio, an original music bed (only at world moments, vistas and after chases) (was B2c and B2e) | Extra | **Yes** |

### Phase D: Chapter 1, the demo
| # | Step | Effort | Ultracode? |
| --- | --- | --- | --- |
| 11 | **Level pipeline**: sections built in Blender with collision and markers, exported to level files; 15–20 modular kits and a hero prop per room; triggers, scripted sequences and wordless world moments (was 2E); LevelLint reachability and the puzzle skip-bot (was 2F) | **Max** (design), then Extra | No |
| 12 | **Level 1, First Light** (18–22 min), complete and polished, on grounded sets; with the twist's clues from minute one (GAME_DESIGN §14.3) | **Max** | Optional (dressing) |
| 13 | **Level 2, Glasswood**: the survey colony, its new creature (recommended: the Sampler), glow crystals, the first Echo, a rising-tide escape | **Max** (design) | **Yes** (dressing, bot playtests) |
| 14 | **Level 3, Wreckfall**: the flooded hull and its creature (recommended: the Moored), the pursuer's first chase through the hull (recommended: the Winch) | **Max** (design) | **Yes** (dressing) |
| 15 | **Level 4, The Spire**: the twist's reveal and the finale set piece; Chapter 1 polish; demo build 0.1.0; the name Huskfall locked (with a store search) before the store page kit (trailer, screenshots, clips) | **Max** | **Yes** (large audit: bugs, performance, readability) |
| — | **Publish the demo:** itch.io (free); Google Play: developer account ($25 once), a closed test with 12 testers for 14 days, then public. | You | — |

### Phase E: Friends Edition (you and your friends)
2-player story co-op through Chapter 1 (co-op puzzles, shared checkpoints), re-planned after the demo from the old 4A–4F steps: connection and room codes, lobby, netcode, co-op, hardening and a security review (**Max** for netcode and security).

### Phase F onward: the full game
| Part | What | Effort / ultracode |
| --- | --- | --- |
| Chapters 2–5 | Vulcanis, Cryos-9, Aether-V, Obsidian Core: four levels each, one story gadget each (`GAME_DESIGN.md` §12) | Max for each chapter's design, ultracode plus Extra for content |
| Polish | Art and audio lock, feel tuning, accessibility, performance | Max reviews, ultracode audits |
| Release | Payments (the one-time unlock), stores, security, updates, v1.0 | Extra; Max for security |

## Cutscenes (Step 11 builds the tools; every level uses them)
1. **No pre-rendered movies** (owner, 2026-12-05). Everything happens in the engine, in the set, mostly with Kes still under your control. The game starts with Kes waking in his pod; Chapter 1 ends with Kes walking on into the dark.
2. **World moments (in-engine, 3–8 s, wordless):** the controls ease and Kes slows, the camera pulls wide as the giant's shadow crosses the fog, Kes turns his head, the camera eases back, control returns, and it saves silently. Only first-time moments are unskippable; never in danger; they always end with a checkpoint.
3. **Story beats (in-engine, short):** letterbox bars, a slow camera move, a radio voice with subtitles at most. No dialogue boxes, no portraits, no typing text.
4. **"Intense, not cringe" rules:**
   - Restraint: silence before impact, no words, and sound carries the fear.
   - No meme effects or slow-motion spam.
   - Story beats at most 25 s.
5. **TikTok-friendly moments built into the game:** the titan reveal, close-call escapes, crystal bursts, the chain run, the pursuer's hook biting the floor a step behind Kes. Later, the replay system could let players save their last 10 seconds as a clip.

## Music and copyright (I'm not a lawyer; this is the general rule)
- **Putting a song in the game** needs a licence from its owners. Crediting it is not permission.
- **Playing the same melody on other instruments** is still that song: an arrangement, which needs permission. Changing a few notes doesn't make it yours if people can recognize it.
- **A vibe is free.** "Backrooms"-style liminal hum, or a distant, muffled, lonely melody, is a style, not a song. We can make our own.
- **Safe paths:** an original soundtrack (I can write original dark melodies and treat them to sound far away: reverb, low-pass filter, tape wobble), CC0 music, CC-BY music with credits, or a hired composer.
- **TikTok:** keep the game's audio original, so your clips never get muted or claimed. Creators add trending sounds inside TikTok themselves; business accounts are limited to TikTok's Commercial Music Library, so check that for your official account.

## Outside sites
I'll ask before using any, with what and why, plus links. Approved (2026-12-05): a store search for name clashes (Steam, Google Play, itch.io) once there are name candidates. First run 2026-12-05 evening, a web search for the title shortlist and the creature names (GAME_DESIGN §5.0, §14.5); the direct store check comes at Step 15. Examples for later:
- Poly Haven CC0 textures and models: https://polyhaven.com (downloads via https://dl.polyhaven.org)
- ambientCG CC0 textures: https://ambientcg.com
- Freesound sounds (check each licence): https://freesound.org
- Kenney CC0 game assets: https://kenney.nl
