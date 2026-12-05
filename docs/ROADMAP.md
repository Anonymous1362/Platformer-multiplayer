# Cosmic Drift: Roadmap (v5, 2026-12-04)

The owner's order of work after Pass 2B. The spec's owner amendments are in `docs/MASTER_SPEC.md` §0.8; status lives in `docs/PROGRESS.md`.

**Model:** Opus 5.5 all the way. Only the effort level changes per step.
**Rhythm (manual mode):** each step ends green in CI and pushed. Then I stop, report, and tell you which effort to set for the next step.

## Owner direction (2026-12-04, spec §0.9)
**The game is a cinematic 2.5D action-adventure** in the spirit of Inside, Limbo and Little Nightmares, with real 2.5D sets, traps that kill, things to carry and move, and tense fights with a blaster. The design is **`docs/GAME_DESIGN.md`** (Step 3b). The steps below are re-planned from it: core systems first, then the level pipeline and Chapter 1's four levels.

**Follow-ups approved 2026-12-04 (evening):** ten decisions in `docs/GAME_DESIGN.md` §14.1: the engine stays; a camera-distance test before the Step 5 bakes; grounded sets; Kes's matte dusk suit; music mostly ambience and drones; a quieter ORRIN; a story twist of our own; depth moves only at scripted spots; ropes; CC0 props later. The feel of Inside, Limbo and Little Nightmares, never their content.

## Earlier owner decisions (spec §0.8, Step 1; updated by Step 3b)
- **v1.0 is single-player.** The **Friends Edition** (co-op, same code, free) comes right after Chapter 1, as 2-player story co-op (approved 2026-12-04).
- **Money:** a free Chapter 1 demo plus a one-time unlock for chapters 2–5. Same app and same save, so nobody restarts.
- **Kes is a man:** a properly built male body. A female character may come later.
- **Visor:** a teal line that flickers at story moments; red only in scripted story scenes.
- **Puzzles** are a core pillar, equal to fighting. An automatic test bot checks that no puzzle can be skipped.
- **Checkpoints** are invisible, with a small save icon.
- **Touch buttons:** 4 on the right: Jump, Fire, Roll, Action (Step 3b: the jetpack and dash became the roll).
- **World moments, thoughts and hints:** the giant's shadow, "…What was that?", ORRIN hints when you're stuck.
- **Look:** look B, reworked in the craft pass. Skills installed (`.claude/skills/README.md`).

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
| 1 | ✅ Write all the decisions into the spec (single-player v1.0, Friends Edition lite after Ch1, money, Kes male, puzzles, checkpoints, buttons, world moments, hints) and install the vetted skills | Extra | No |

### Phase B: the look and the design
| # | Step | Effort | Ultracode? |
| --- | --- | --- | --- |
| 2 | ✅ **Craft pass**: real rock, nine foggy depth layers, the dim star, Kes in dusk colours, the thing in the fog and its world moment (approved 2026-11-29) | Max | No |
| 3 | ✅ **B1b engine proof**: look B in the real game on the Kepler slice, a hand-built 2.5D set; video and board (approved 2026-12-04) | Extra | No |
| 3b | ✅ **Gameplay redesign** (`docs/GAME_DESIGN.md`): moves, fighting, traps, hands-on puzzles, progress, UI/UX, VFX, the animation rig, Chapter 1's levels; all seven decisions approved (2026-12-04) | **Max** | No |

### Phase C: the game's core (each step ends with something you can play)
| # | Step | Effort | Ultracode? |
| --- | --- | --- | --- |
| 4 | ✅ **Moves and camera**: walk, run, fixed jump, ledge grab and climb, vault, crouch, roll, ladders and roots, slopes, hard landings and deadly falls; camera zones; the test arena rebuilt as a "gym" (the game opens on it); new golden replays (approved 2026-12-04, PR #13) | **Max** (feel) | No |
| 5 | ▶ **Kes's rig and animation**: first the camera test in the gym (distance 1.0×, 1.3× or 1.6×; framing 60% ahead of Kes, 55% or centred, for the feel of Inside and Limbo; you pick on your phone, and the distance sets the size the clips are baked at); Kes in the dusk suit, matte, nothing white or gold; Blender armature, a 3-clip spike through the whole pipeline (memory and speed measured), then the first clip set (about 700 frames); the engine's animation controller with events | Max for the rig, then Extra | **Yes** (clip batches) |
| 6 | **Hands on the world**: push, pull, carry, throw; levers, power cells and sockets, lifts, pressure plates, ropes to swing on, crates as physics bodies; a puzzle gym | Extra | No |
| 7 | **Fighting**: blaster stance, aim, heat and charge shot; strike, kick, counter, takedown; cover and stealth (sight, sound), with depth moves (a doorway, a hiding spot) only at scripted spots; the Crawler and the Seeker reworked, rigged and animated | **Max** (feel) | No |
| 8 | **Traps, death and saves**: the Chapter 1 trap kit, death animations, the quick-restart flow, invisible checkpoints, encrypted saves and autosave (was 2C) | Extra | No |
| 9 | **UI and UX**: the vitals plate top left, prompts, title, pause, settings essentials, chapter select, title and end cards, touch layout v2 | Extra | **Yes** (screens) |
| 10 | **VFX and sound**: the VFX language (`GAME_DESIGN.md` §9), the new Star Shard pickup, ambience, foley, tension audio, an original music bed: mostly ambience and drones, a melody only at world moments and the end card (was B2c and B2e) | Extra | **Yes** |

### Phase D: Chapter 1, the demo
| # | Step | Effort | Ultracode? |
| --- | --- | --- | --- |
| 11 | **Level pipeline**: sections built in Blender with collision and markers, exported to level files; triggers, scripted sequences and world moments (was 2E); LevelLint reachability and the puzzle skip-bot (was 2F) | **Max** (design), then Extra | No |
| 12 | **Level 1, First Light** (18–22 min), complete and polished, on grounded sets (no floating islands); before it, you pick one of three story-twist options | **Max** | Optional (dressing) |
| 13 | **Level 2, Glasswood**: mites and glow crystals, Lurkers, the charge shot, the first Echo, a rising-tide escape | **Max** (design) | **Yes** (dressing, bot playtests) |
| 14 | **Level 3, Wreckfall**: the Stalker chase, freeing Bram, Bram's workbench and upgrades | **Max** (design) | **Yes** (dressing) |
| 15 | **Level 4, Drive Bay, and the Hive Warden**; Chapter 1 polish; demo build 0.1.0; store page kit (trailer, screenshots, clips) | **Max** | **Yes** (large audit: bugs, performance, readability) |
| — | **Publish the demo:** itch.io (free); Google Play: developer account ($25 once), a closed test with 12 testers for 14 days, then public. | You | — |

### Phase E: Friends Edition (you and your friends)
2-player story co-op through Chapter 1 (co-op puzzles, shared checkpoints), re-planned after the demo from the old 4A–4F steps: connection and room codes, lobby, netcode, co-op, hardening and a security review (**Max** for netcode and security).

### Phase F onward: the full game
| Part | What | Effort / ultracode |
| --- | --- | --- |
| Chapters 2–5 | Vulcanis, Cryos-9, Aether-V, Obsidian Core: four levels each, one story gadget each (`GAME_DESIGN.md` §12) | Max for each chapter's design, ultracode plus Extra for content |
| Polish | Art and audio lock, feel tuning, accessibility, performance | Max reviews, ultracode audits |
| Release | Payments (the one-time unlock), stores, security, updates, v1.0 | Extra; Max for security |

## Cutscenes (Step 11 builds the tools; every level and boss uses them)
1. **World moments (in-engine, 3–8 s):** for example, the controls fade, the camera slowly pulls back as the giant's shadow crosses the fog, Kes turns his head, a typing box reads "…What was that?", the camera eases back, control returns, and it saves silently. Only first-time moments are unskippable, never in danger, and they always end with a checkpoint.
2. **Story scenes (in-engine):** letterbox bars, slow camera moves, character close-ups, typing dialogue.
3. **Big cinematics (pre-rendered in Blender):** the prologue crash, the *Lantern* breaking, chapter endings, boss reveals. Real camera language: slow push-ins, a feet-to-head tilt reveal, a low angle on the giant, focus pulls, a little handheld weight.
4. **"Intense, not cringe" rules:**
   - Restraint: silence before impact, few words, and sound carries the fear.
   - No meme effects or slow-motion spam.
   - Boss intros at most 25 s, story scenes at most 90 s (spec).
5. **TikTok-friendly moments built into the game:** the giant reveal, close-call escapes, crystal bursts, parry flashes, boss phase changes. Later, the replay system could let players save their last 10 seconds as a clip.

## Music and copyright (I'm not a lawyer; this is the general rule)
- **Putting a song in the game** needs a licence from its owners. Crediting it is not permission.
- **Playing the same melody on other instruments** is still that song: an arrangement, which needs permission. Changing a few notes doesn't make it yours if people can recognize it.
- **A vibe is free.** "Backrooms"-style liminal hum, or a distant, muffled, lonely melody, is a style, not a song. We can make our own.
- **Safe paths:** an original soundtrack (I can write original dark melodies and treat them to sound far away: reverb, low-pass filter, tape wobble), CC0 music, CC-BY music with credits, or a hired composer.
- **TikTok:** keep the game's audio original, so your clips never get muted or claimed. Creators add trending sounds inside TikTok themselves; business accounts are limited to TikTok's Commercial Music Library, so check that for your official account.

## Outside sites
I'll ask before using any, with what and why, plus links. Examples for later:
- Poly Haven CC0 textures and models: https://polyhaven.com (downloads via https://dl.polyhaven.org)
- ambientCG CC0 textures: https://ambientcg.com
- Freesound sounds (check each licence): https://freesound.org
- Kenney CC0 game assets: https://kenney.nl
