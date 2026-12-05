# Cosmic Drift: Game Design v3 (Step 4b, 2026-12-05)

**Status:** v3 writes in the owner's decisions of 2026-12-05 (§14.2). Two parts wait for the owner: the creatures (§5.1, a proposal, because the owner turned down the earlier names and behaviours) and the story twist (§14.3, three options to pick from before Step 12). It is the game design: it overrides `docs/MASTER_SPEC.md` Parts I–III wherever they disagree (spec §0.9). Part IV (engine, saves, input, release) stays unless a section here names a change. Numbers are baselines; each build step tunes them by playtest and pins them in tests.

**Where it comes from:**

- **2026-12-04:** the owner's direction: real 2.5D assets, like Inside, Limbo and Little Nightmares; traps; carrying things; a custom animation rig; real levels (v2).
- **2026-12-05:** two rounds of research screenshots (68 from the owner's design chats, then 21 from a review of the plan). From them the owner chose:
  - no fighting, and one-hit deaths;
  - no pre-rendered movies;
  - a boy as the hero;
  - silent secrets instead of a shop;
  - Inside-like controls with an Extended option;
  - a colder, grounded look.

**The rule for every idea:** the feel of those games (mood, weight, restraint, fairness), never their content. No character, creature, level, story beat or picture of theirs, and no creature that does the signature thing of one of theirs (a spider that cocoons, a parasite that walks you, a figure that moves only when unlit, a pale girl in water).

---

## 0. The game on one page

**Cosmic Drift is a cinematic 2.5D survival adventure.** Kes, a boy of about eleven, wakes alone in a crashed escape pod on a cold crystal world. He has no weapon. Every scene is a real, hand-built 2.5D set. He walks, runs, climbs and hides, pushes a crate, drags a power cell to a dead door, and holds still while something passes. Things live here that want him:

- a pale animal that walks exactly where he walked;
- long arms under the floor grates that snatch at shadows;
- the old colony's caretaker machines, still putting children to bed;
- a man in a salvage suit who keeps calling a child's name.

Kes survives by reading the world and turning it on them. Then it goes quiet, and something huge walks through the fog.

**Minute to minute:** read the scene (a threat, a trap, a puzzle) → act (move, carry, push, hide, lure) → survive → see something new → a silent checkpoint saves you. Every few minutes there's a set piece: a chase, a collapse, a world moment.

**What changes from v2:**

- **Gone:**
  - the blaster, heat and the charge shot;
  - strike, kick, counter and takedown;
  - vitals and suit-shield bars; healing;
  - Bram's workbench, upgrades and suit colours;
  - pre-rendered Blender movies; "…What was that?" and other world-moment lines;
  - the Crawler, Seeker, Mite swarm, Lurker and Stalker as designed;
  - the roll (it becomes the slide).
- **Added:**
  - Kes is a boy;
  - one-hit deaths with a restart in under 1.5 s;
  - creatures beaten only by the world;
  - hiding spots that only a child fits;
  - the slide;
  - Standard and Extended controls, and gesture touch controls;
  - the colder Art Bible v2.

**Plain answers to the owner's questions (2026-12-05):**

- *Pre-rendered movies?* Short films rendered in Blender ahead of time and played like videos between levels (v2 planned some, such as the crash). We make none: every story moment happens in the game itself.
- *"Level 1 opens in the pod"?* The game starts with Kes waking in his smoking escape pod and you have control at once, with no intro film. Level 1 (Step 12) replaces the test map as the start of the game; until then, Step 4d re-grades the test map so it already looks like this.
- *"Chapter 1 ends in play"?* The chapter ends while you still control Kes (he walks on into the dark, the picture fades), with no film and no "Level complete" screen.
- *Health: 1.5 s or 5–10 s?* Both. Death to control again takes under 1.5 s. You land back at a checkpoint about 5–10 s of play before the spot where you died.

---

## 1. Genre, references, pillars

**Genre:** cinematic 2.5D survival adventure (the "cinematic platformer" family: weighty, animated movement, deadly traps, physical puzzles, being hunted, no combat). **Feel references, nothing copied:**

- Inside (weight, camera, cold light, strain, chases);
- Limbo (silhouette foregrounds, wordless trial-and-error traps);
- Little Nightmares (oversized rooms, being small and hunted, the Extended controls).

What is ours: the crash on Kepler, the creatures, the story and its twist, every asset and sound.

**Pillars** (replace spec §1.2 P1–P6; each has a test):

| # | Pillar | Means | Test |
| --- | --- | --- | --- |
| P1 | **Weight and intent** | Kes moves like a real child: committed jumps, scrambles up ledges, strains at heavy things, stumbles. Every action is animated. Inputs still answer on the next frame. | Blind playtest: "Kes feels real and responsive" ≥ 4/5. Input-to-photon check (spec §20.5). |
| P2 | **The world kills** | One hit kills. Every threat telegraphs by sight and sound; deaths are fair; back in under 1.5 s, about 5–10 s back. A hard room costs 2–4 deaths. | Every death type has a telegraph ≥ 0.5 s (traps) or ≥ 0.3 s (creatures); median time lost per death ≤ 15 s. |
| P3 | **Hands on the world** | Progress by changing the world: carry, push, pull, throw, power, light, lure. Heavy things and the world's machines are the only weapons. | Every level has ≥ 4 puzzle beats; the skip-bot proves none can be bypassed. |
| P4 | **Outwit, don't fight** | Each creature tests one thing (your path, your shadow, your noise, your size); you learn it, then use it against them. | Every creature has a way past it and a way to end it that a tester finds without text. |
| P5 | **Told without words** | World moments and the environment carry the story. No dialogue boxes; ORRIN gives only the stuck hint (a setting); radio voices are rare and subtitled. | No text on screen in play except subtitles and the stuck hint. |
| P6 | **Premium look and sound** | Art Bible v2 (cold, grounded, real 2.5D sets), 90% silence, heavy foley, read at a glance on a phone. | Grayscale and phone-size reviews per level (Art Bible §7). |

Respect the player (fair checkpoints, autosave, accessibility, no dark patterns) stays as a rule for every pillar.

**Story changes** (override spec §2 where they disagree):

- **Kes Arden is a boy of about eleven**, the only child aboard the *Lantern*. Who he is to the crew is set by the twist the owner picks (§14.3).
- He doesn't speak in play.
- The tone is dark, quiet and sad, not witty. The rest of the cast and the five worlds stay; each later chapter's story is re-told for a boy and a wordless game when that chapter is designed.
- **Rating:** a child who can die on screen moves the target from E10+ / PEGI 7 to about Teen / PEGI 12–16. Deaths cut to black at the moment of capture, with no blood or gore. The owner decides at release (Pass 7).

---

## 2. Structure and length

- **Chapters:** five planets, as in spec §2 (Kepler, Vulcanis, Cryos-9, Aether-V, Obsidian Core). Chapter 1 (Kepler) is the free demo.
- **Levels:** 4 per chapter, the last ending in a set piece (no boss fight). **15–25 minutes** on a first play, Normal. Chapter ≈ 75–100 min; the game ≈ 7–8 h, ≈ 10 h with secrets.
- **One continuous journey:** Kes walks out of one set into the next, with no menus or loading screens between levels. No two rooms look alike: about 15–20 modular kits are remixed per room, each room with its own light, fog and one hero prop (Art Bible v2).
- **Sections:** a level is 6–10 sections. Each section is one set (one to four screens wide) with one idea: a traversal beat, a puzzle, a creature, a trap run, or a set piece.
- **Pacing per level:** quiet arrival → learn the new thing safely → use it under pressure → a set piece → a breath (vista, world moment) → the next idea. At least one world moment per level; never two chases back to back without a breath.
- **Checkpoints** (invisible, spec §0.8): at every section start and before every danger, so a death costs about 5–10 s of play, never more than 30 s. Each one autosaves and shows the small save icon.

---

## 3. Kes: who he is, moves, controls, camera

### 3.0 Kes

- **A boy of about eleven**, male, about 5.5–6 heads tall, in a child's pressure suit a little too big for him: sleeves cinched with straps, a rounded helmet slightly large for his body, a narrow dim teal visor slit (ORRIN's line), a small back pack. Matte dusk colours, worn and dirty (Art Bible v2 §6).
- His size is a mechanic: he fits crawlspaces, vents, lockers and the gaps under beds and machines that adults and big creatures can't; heavy things are heavy for him (strain).
- **In the simulation nothing changes:** Kes keeps his 104 u collider and every Step 4 number. The world is drawn at a child's scale instead: 1 m = 74 u (Kes ≈ 1.4 m), so adult-made things (doors, railings, crates, machines) are drawn about 1.3× bigger than before and the world feels big around him.

### 3.1 Moves (replaces spec §4.1; tile = 64 u, Kes is 104 u tall, 1 m = 74 u)

| Move | How | Numbers (baseline) | Notes |
| --- | --- | --- | --- |
| Walk | Stick part-way (touch and pad); hold Walk on keyboard; the default in Extended | 140 u/s | Quiet. |
| Run | Stick fully, keyboard default; hold Run in Extended | 330 u/s; 0 → run 0.15 s; stop 0.13 s; reversing at speed plays a 0.12 s skid | Noise radius 300 u. |
| Jump | Jump | Fixed arc, apex 72 u at every planet; running jump clears 2 tiles at 1.0 g, 3 on Kepler | No variable height, no double jump. Air steering ±35%. Coyote 90 ms, buffer 120 ms. |
| Vault | Run into an obstacle up to 1 tile tall | 0.35 s | Below 0.75 tile Kes steps up. |
| Ledge grab and climb | Automatic when the hands pass an edge Kes faces; Up or Jump climbs, Down drops | Edges up to 3 tiles above the ground; climb 0.55 s (a scramble with a knee brace); shimmy 70 u/s | Walls of 4 tiles or more need a crate, ladder, roots, rope or lift. |
| Hard landing / fall death | Falling | Up to 4 tiles: clean. 4–7: hard landing (0.5 s down, knees buckle, a hand braces). Over 7 at 1.0 g (12 on Kepler): death | By impact speed. Loud: 500 u. |
| Crouch and sneak | Hold Down (Standard), the Crouch button (Extended) | 100 u/s; height 56 u (fits 1-tile gaps) | Silent. |
| **Slide** (was the roll) | Down while running | 0.45 s, about 200 u, ends crouched; under 48 u gaps | No cooldown, no invulnerability. Loud on metal. |
| Hide | Step into a hiding spot (a locker, under a bed, a vent mouth) at a scripted spot | 0.4 s in or out | One of the depth moves (§4.4). Inside, Kes holds still and breathes quietly. |
| Climb | Up/Down on ladders, roots, chains, ropes | Up 120 u/s, down 180 u/s; Jump leaps off sideways | |
| Push and pull | Walk into a crate to push; hold Grab to pull | Light 90 u/s, heavy 55 u/s; heavy ones take a 1.2–1.8 s strain first (Kes trembles and digs in) | No jumping while gripping. Dragging is loud (400 u). |
| Carry and throw | Grab at a small object (power cell, glow crystal, canister, scrap) | Pick up 0.35 s; carry-run 230 u/s; jump height 60% | Grab again puts it down; letting go while moving throws it (about 420 u arc). The slide drops it. |
| Use | Grab at a lever, valve, door, bell, terminal | Lever 0.6 s; ORRIN terminal: hold 2 s | The thing glints faintly when Kes can use it (§8.3). |

### 3.2 Controls

**Control style** (Settings → Controls): **Standard** (the default; like Inside and Limbo: few buttons, the stick does the rest) or **Extended** (an option, like Little Nightmares: walk by default, separate Run and Crouch).

| Action | Standard: gamepad · keyboard | Extended: gamepad · keyboard |
| --- | --- | --- |
| Move | Left stick (distance sets walk or run) · A/D (hold Q to walk) | Left stick (walks) · A/D (walks) |
| Run | Stick fully | Hold RT · hold Shift |
| Crouch, climb down, slide when running | Down · S | B (toggle) · C or Ctrl (toggle); Down still climbs down |
| Climb up | Up · W | Up · W |
| Jump | A · Space | A · Space |
| Grab, carry, use (hold to keep hold) | X · E | X · E |
| Pause | Start · Esc | Start · Esc |

**Touch mode** (Settings → Controls):

- **Gestures** (the default): no buttons on screen, only the pause icon. Two thumbs, multi-touch; the first gesture wins.
  - Left half: drag anywhere to move (how far sets walk or run).
  - Right half: swipe up to jump or climb; swipe down to crouch, drop or slide; press and hold to grab or use (lift the finger to let go).
- **Buttons:** a floating stick on the left; Jump (largest) and Grab on the right, plus Crouch and Run in Extended. Size, opacity, left-handed and the layout editor stay (Pass 2B).

Rebinding stays. The Fire, Roll and aim inputs go (Step 4c); the Extended inputs and gestures arrive in Step 4e.

### 3.3 Camera

- **Distance** (Step 4d test on the owner's phone): 1.3×, 1.6× and 2.0×, so Kes is about 12%, 15% or 19% of the screen height (he is about 10% at 1.0×). The pick becomes the base zoom, and the sets and clips are baked at that size (2.0× needs the sets baked at twice the size).
- **Framing:** 60% of the view ahead of Kes (built) or 55%, picked in the same test; the walk line sits low (about 70% down the screen).
- **Depth:** paths look as if they curve into the depth (set art, rails), but play stays on one plane; scripted spots step in and out (§4.4).
- **Camera zones** per section (level data): follow, locked, a slow rail along a vista, zoom-out for scale, chase framing that keeps the pursuer in shot, takeovers for world moments.
- **Threat framing:** a revealed creature or trap pulls the frame a little toward it. Within 2–3 m of a creature the camera tightens a little. Falls look ahead downward.
- **Shake** is rare and earned (big landings, collapses, the titan), capped by the Shake setting.

---

## 4. Predators and stealth (replaces spec §4.2, §4.3, §4.7)

### 4.1 How creatures notice Kes

Each creature uses **one** sense, and the level teaches it before it matters:

| Sense | Who | What feeds it | What hides you |
| --- | --- | --- | --- |
| Trail | The Follower | Every step Kes takes leaves a trail in time | Water, ropes, cable lifts: anything that breaks the trail |
| Shadow | The Hands | Kes's shadow moving on a lit grate | Light that throws the shadow elsewhere; darkness |
| Sound and routine | The Nannies | Running 300 u, landing 500 u, dragging 400 u, a slide on metal 300 u; crouching, walking and hiding make none | Silence, hiding spots, their own bells |
| Sight (a helmet lamp) and sound | The Father | Being in his lamp's light, or noise | Darkness, spaces too small for him |

### 4.2 States

- **Patrol:** the routine.
- **Suspicious:** the creature freezes, its head snaps toward the cue, 1.0–1.5 s. Kes can still slip away.
- **Alert:** its own tell flares (a lamp swings round, a speaker crackles, a snarl), with a sound sting. No "!" icons.
- **Pursuit:** frantic; it skids on turns.
- **Searching** (6 s), then back to patrol.

### 4.3 Chases and near misses

- Pursuers run at 95–100% of Kes's run, with a lunge at the end. Kes stays ahead only with clean play; a stumble costs him.
- Doors, hatches and barriers close 0.2–0.3 s ahead of the pursuer.
- A near miss (escaping within 0.3 s) plays a close-call animation and a breath. Being 0.1 s late is a catch at the ankle: still a death, but the animation shows how close it was.
- Within 2–3 m the ambience mutes and Kes's breathing rises; a heartbeat plays only in chases.
- A checkpoint every 10–15 s inside a chase.

### 4.4 Depth moves and hiding (§14.1 item 8)

- Kes steps into the depth only at scripted spots: a doorway, a locker, under a bed, a vent mouth, behind a machine. A faint glint marks them the first time.
- Hiding works against sight and sound, not against the Follower's trail (it walks to where you went in).
- No free movement in depth. Built in Step 7.

### 4.5 Death and restart (replaces spec §4.3)

| Rule | Value |
| --- | --- |
| Damage | None: anything that touches Kes with harm kills him. No bars, no healing. |
| Death | About 0.8 s for the cause (fall, crush, burst, burn, electric, drown, caught), cut to black at the moment of capture; a 45 ms hit-stop and edge darkening on the lethal impact. |
| Restart | Back in control in under 1.5 s, at a checkpoint about 5–10 s of play earlier. Creatures and carried objects reset. No "Game Over". |
| Difficulty | Story: creature windows +25%, checkpoints closer. Normal. Hard: windows −20%. The Assist options (spec §3.4) stay, including invulnerability. |

---

## 5. Things that try to kill you

### 5.1 Chapter 1 creatures (a proposal: the owner approves or changes these at the Step 4b stop)

The owner turned down the earlier sets: the cocoon and the walking parasite were Limbo's ideas, and the made-up names sounded generic. This set follows four rules:

- each creature tests one different thing;
- each uses the fact that Kes is a child;
- each can be ended or escaped only by the world;
- names are plain working words for our docs and code, like a studio's (the game never shows a name).

| Creature | Look | How it hunts (its tell) | The window | How it ends |
| --- | --- | --- | --- | --- |
| **The Follower** (Levels 1–2; code `crawler` until Step 7) | A low, long, pale animal the size of a big dog, too many shoulder joints, no eyes; its head is mostly a wide flat nose pressed to the ground | It never sees or hears Kes. It walks **his exact trail**, step for step, about 6 s behind (3 s once it is excited): it climbs where he climbed and jumps where he jumped. Its snuffling comes along his path; his prints show in the ash. | Stand still and it arrives. Break the trail (water, a rope swing, a cable lift) and it stops at the end and casts about in circles for 3–4 s. | It is four times his weight: lead it over a plank, crust or lift that holds a child and breaks under it. Or start a trap on a timer and walk through just in time: it follows your exact timing a few seconds later, into the trap. |
| **The Hands** (Levels 1 and 3) | Something lives in the dark under the walkway grates; you only ever see long grey arms | They grab at **moving shadows** on the lit grate, then pull down whatever casts them. A lamp behind Kes throws his shadow ahead of him: the shadow is what they reach for (a twitch, 0.5 s, then the snatch). | Walk when a swinging lamp throws your shadow onto solid floor; kill or turn lamps; cross in darkness (but darkness has its own dangers). | Never killed. Throw a hanging crate's shadow over them and they drag the crate down, jamming the grate; a heavy one tears a hole that becomes a way on. |
| **The Nannies** (Level 2, the survey colony) | The colony's caretaker machines: tall and thin on a single wheel, long padded arms, a cracked speaker for a face | They still run the evening routine room by room: lights down, a lullaby crackling from the speaker, doors closing. A child out of bed is picked up gently and carried to the crèche, where every bed is already full (small crystal-covered shapes under blankets; nothing more is shown). They don't chase: they cut you off, closing the door ahead and waiting at the end of the corridor. | The lullaby grows as one comes; the speaker crackles before it turns a corner. They hear running and dragging, never walking. They check under beds last. | Never killed: you use their routine. The colony's bells drive them: the bedtime bell sends every Nanny to the crèche for 20 s; the wake bell sends them to the kitchens. A room with its lights off counts as done, and they pass it by. |
| **The Father** (Level 3, the chase through the wreck) | A man in a heavy Meridian salvage suit, huge next to Kes, a helmet lamp, the faceplate cracked and packed with crystal | He walks the hull calling a child's name through his suit speaker, gently, over and over. He seems to think Kes is that child. Fast in a straight line, slow to turn, and he smashes through crate barricades. His lamp is his sight. | When he loses Kes he stops, calls, and sweeps the lamp (3 s). **He can't follow where a child fits:** vents, crawlspaces, under machines. | Never fought. Being caught means being held and not let go (cut to black as the crystal spreads from his gloves). The chase ends in the set piece the twist sets (§14.3). |
| The thing in the fog | The titan of the world moment (Art Bible §8) | Never attacks, never fought | — | It is the mystery. |

Small dim moths and beetles scatter toward safe paths and hidden things (signposts). The cliff mites stay as ambient life only. **Level 4's finale** is a set piece built around the chosen twist (§11), not a boss fight.

### 5.2 Traps and hazards (Chapter 1 kit)

Every trap telegraphs by sight and sound (≥ 0.5 s), and the first time you meet one it shows itself on something else first (an animal, a rock, a crate), with a checkpoint just before.

| Trap | Telegraph | Result |
| --- | --- | --- |
| Crystal burst | Cracks glow, crackle, 0.6 s | Spikes erupt: death |
| Crumbling ledge | Dust and cracking when stepped on, 0.5 s | Falls away |
| Weak plank or crust | Creaks under Kes; holds a child, breaks under anything heavier | The Follower's trap |
| Falling stalactites | Dust trickle and a shadow, 0.7 s | Death |
| Arc emitters (Meridian pylons) | A hum rising, white-blue sparks, 0.5 s | An arc between pylons: death. Cut the power. |
| Steam valves (scalding, on a cycle) | A hiss rising, the pipe shudders, 0.5 s | Death. Time it, block it with a crate, or close the valve. (Replaces v2's laser grid.) |
| Crusher (mining press) | Hydraulic hiss and a clank, 0.6 s | Death. Crushes creatures too. |
| Rolling debris | Rumble and dust, then it comes | Death: run, slide into a gap |
| Steam vent (open) | Hiss and a white puff | A shove only; clears crystal frost |
| Old Meridian tripwire charges | A wire glints in light | Death; set them off from afar with thrown scrap |
| Live water | Sparks on the surface | Death; cut the power to cross |
| Rising crystal tide (chase) | Grinding and a glow below | Death: keep climbing |

### 5.3 Set pieces

- **Chases:** the Father, a collapsing cliff, a rising tide. A chase camera keeps the danger in shot; the route reads at speed.
- **Collapses:** the set changes under you (a bridge falls, a hull section tilts).
- **World moments** (spec §7.7), wordless:
  - the controls ease and Kes slows;
  - the camera pulls wide;
  - Kes turns his head;
  - the camera eases back and a checkpoint follows.
  
  Examples: the thing in the fog, the Heartstar flickering, a dead city on the horizon.
- **Suit failures** (2–3 in Chapter 1):
  - the camera goes tight;
  - the lights flicker;
  - Kes limps, breathing hard, with a heartbeat;
  - he must reach a power node or a glow crystal.

---

## 6. Hands on the world (puzzles; replaces spec §5.8 details)

### 6.1 The Chapter 1 kit

| Element | Use |
| --- | --- |
| Power cell (carry) | Plug into sockets: doors, lifts, lamps, bridges, arcs and valves |
| Crates, light and heavy (push, pull) | Climb to high ledges, block steam, weigh down plates, drop on a path, throw a shadow |
| Levers and valves | Doors, lifts, water levels, steam, trap timing |
| Cable lifts and counterweights | A crate as a counterweight lifts Kes; a lift breaks the Follower's trail |
| Planks and crust | Hold a child, break under heavier things |
| Lamps (swing, turn, cut) | Throw shadows away from the Hands, or onto them; light a room for the Nannies' routine |
| Bells (colony) | Drive the Nannies' routine |
| Glow crystal (carry) | Light in the dark; its light throws Kes's shadow wherever he carries it |
| Cables and hanging loads | Pull a release pin to drop a bridge or a load |
| Explosive canisters (throw or drop) | Clear blockages |
| Scrap (throw) | Noise somewhere else; sets off tripwires |
| Pressure plates | Held by a crate, a cell, or a creature |
| ORRIN terminals (hold 2 s) | Wake a dormant machine for a moment: ring a bell, swing a lamp, open a hatch |
| Ropes | Hang, swing and let go across a gap, climb up or down; break the Follower's trail |
| Crawlspaces and vents | Only Kes fits |

### 6.2 Rules

- At most three elements in a Chapter 1 puzzle; every element visible on the screen where it is needed (no pixel hunting).
- A puzzle is never solved by movement tricks: the skip-bot in LevelLint tries every route.
- ORRIN offers a hint after 90 s stuck (the "Hints" setting, spec §0.8), never the answer at once. Otherwise there are no words.
- Heavy things are the only weapons: a dropped load, a broken plank, a crusher, a jammed grate.
- Physical objects behave the same every time (deterministic simulation), so replays and co-op stay in sync.

---

## 7. Progress and rewards (replaces spec §3.5, §4.6, §4.8–§4.10 where they disagree)

1. **Checkpoints and saves:** §2. Progress saves at every checkpoint; Continue resumes mid-level.
2. **Star Shards are silent secrets:** 4 per level, hidden off the main path (a side cave, a risky detour, a puzzle within a puzzle). No number on screen and no toast (§9.3). Finding all of a chapter's shards opens that chapter's hidden room, a short wordless scene. Chapter Select shows found/total per level.
3. **Echoes:** three per chapter, 15 in all, each an Aurai memory; all 15 unlock the true ending (spec §2, unchanged). Chapter 1's are in Levels 2, 3 and 4.
4. **No shop, no upgrades, no suit colours:** nothing is bought. The game is the same for everyone.
5. **Story gadgets,** one per later chapter, never bought (§12). They are tools, not weapons.
6. **Achievements** stay (store platforms).
7. **Dropped:**
   - Bram's workbench and every upgrade (2026-12-05);
   - timed power-ups, Nebula Cores, the weapon shop and tiers, Contracts, Crew Requests, par times, the jetpack as a core move (2026-12-04).

---

## 8. UI and UX (replaces spec §8.7; screens and settings in spec §8 stay)

### 8.1 HUD

- **Nothing on screen in play** except the pause icon (top right, faint) and the save icon (bottom right, a small shard outline for 1.5 s at a checkpoint).
- No bars, no counters, no toasts, no "!" icons. Alerts are the creature's own tell and a sound.
- The v2 mockups (`docs/art/hud/hud.jpg`, `touch.jpg`) are retired; `card.jpg` stays for the chapter card.

### 8.2 Feedback

A lethal impact gives a 45 ms hit-stop and edge darkening (§4.5). Close calls get a breath and a near-miss animation. Nothing else flashes.

### 8.3 Prompts

- Things Kes can use catch the light: a worn, lighter edge or a faint glint (Art Bible v2), never an icon in the world.
- The first time each verb appears, a small glyph of the button or gesture fades in beside it, then never again (setting: Always show prompts).

### 8.4 Menus

- **Title:** a Blender backdrop of the Kepler cliffs. Continue, Chapters, Settings, Credits.
- **Pause:** Resume, Restart from checkpoint, Settings, Chapters, Quit.
- **Chapter Select:** levels with their shard counts (found/total) and Echoes.
- **Settings:** the essentials first, everything else under "More options" (spec §0.8 #10). New: Control style (Standard, Extended), Touch mode (Gestures, Buttons), Threat highlight (off by default: a thin red rim on creatures, Art Bible v2). Gone: aim mode, shoot mode, auto-fire, damage numbers.

### 8.5 Touch controls

§3.2: Gestures by default, Buttons as the option. Step 4e builds both and tests them on the owner's phone.

### 8.6 Level flow

- **One continuous journey:** no title cards over play and no end cards between levels. Kes walks on into the next level.
- At the start of a chapter, a quiet chapter card (mockup `card.jpg`: letterbox bars, the planet's name, 3 s over the first shot). At the end of a chapter, Kes walks on, the picture fades, and the chapter's card shows its name only.
- **Death:** §4.5. No "Game Over", no lives.

---

## 9. Feedback: VFX and sound

### 9.1 VFX language (Step 10 builds it; quality tiers and reduced motion as Art Bible §10)

| Event | VFX |
| --- | --- |
| Footsteps and landings | Dust puffs per surface; prints in ash and silt (the Follower's trail); a hard landing throws a dust ring and kicked pebbles |
| Slide | A dust or spark trail per surface |
| Ledge grab | Pebbles crumble from under the hands |
| Push, pull and strain | Scrape dust and drag marks under the crate; Kes's boots slip a little |
| Breath | Faint vapour from the helmet's vent in the cold; faster in chases |
| Power | Cables carry a travelling glow from the socket to the machine; doors and lifts vent steam |
| Traps | Crystal cracks glow before a burst; arcs spark; crushers dust the floor; valves hiss |
| Explosions | Crystal shatter, sparks, smoke and a light flash (respects the Flashes setting) |
| Water | Ripples around feet and anything that falls in |
| Lethal impact | 45 ms hit-stop, edge darkening, cut to black |
| World | Crystal flicker and flares (built); motes only inside light shafts; drips; fog wisps around Kes's feet; the wreck's smoke; turbines and beacons far off |

No muzzle flashes, bolts, hit flashes, damage numbers or shield effects.

### 9.2 Sound

- **About 90% silence:** wind, a sub-bass drone, room tone, drips.
- **Music** only at world moments, at vistas, and after a chase you survived (a distant, original melody); never during play otherwise (spec §0.8 #11; §14.1 item 5).
- **Heavy foley:** boot scuffs per surface, the helmet's breathing, cloth and strap creaks, Kes's small effort sounds when he strains or climbs, a hum rising before a discharge, and silence just before a trap snaps.
- **Tension:** ambience mutes near a creature, breathing rises, a heartbeat only in chases.
- Every VFX event has a sound. Built in Step 10.

### 9.3 Star Shard pickup

No burst, no chime, no toast. The shard rests in its hiding place, turning slowly, humming faintly (you can hear it nearby). Kes reaches for it (0.6 s); it dissolves into light that runs up his arm into the suit; one low, soft chord; his visor line flickers once. That's all.

---

## 10. Animation: the custom rig

### 10.1 Options

| | A. Blender rig, baked clips (chosen) | B. Real-time 3D (glTF + three.js) | C. 2D cutout rig (spec §9.4 PartRig) |
| --- | --- | --- | --- |
| Look | Exactly the lookdev Kes (Cycles light, rim, materials) | Real-time light, harder to match | Flat, paper-doll; not Inside-like |
| Smoothness | 24 fps clips, blended | Any frame rate, perfect blends | Smooth, but 2D |
| Memory and speed | Large sheets; needs atlas trimming and compressed textures | Small; a second renderer, more phone GPU work | Small |
| Risk | Low: same path as the current sprites | High: two renderers, depth sorting | Low, but the wrong look |

**A** (approved 2026-12-04). Kes is a new child model (§3.0) with a real armature in Blender:

- IK legs and arms with planted feet and hands (knees and elbows by pole targets);
- a 3-bone spine and a neck;
- head-look toward threats and things to use;
- a look-back in chases;
- fingers for grips.

Every clip is keyframed in Blender and rendered from the side with the flip-safe sprite rig (Art Bible §3) at 24 fps and 2× density, at the size picked in Step 4d. The clips are packed into trimmed atlases with compressed textures (KTX2/Basis). Step 5 starts with a 3-clip spike through the whole pipeline, with measured memory and frame time, before the full set.

**Motion rules:**

- **Weight:**
  - the centre of gravity leans into speed;
  - a skid plants the lead boot;
  - climbs are an asymmetric scramble with a knee brace;
  - a hard landing buckles the knees with a hand on the ground;
  - stumbles recover.
- **Idles:** idles breathe and glance around warily.
- **No sliding feet:** stride length matches speed.

### 10.2 Kes's clip list (first set, about 650 frames)

| Group | Clips (frames at 24 fps) |
| --- | --- |
| Idle | idle (48, breathing), idle look-around (72, wary), idle at an edge (48), crouch idle (24), hold breath (24) |
| Locomotion | walk (24), run (18), run start (6), stop (10), skid turn (8), crouch walk (20), sneak (24), look-back run (18), stumble and recover (16), limp (24) |
| Air | jump take-off (4), rise (6), apex (6), fall loop (8), land soft (6), land hard (14) |
| Ledges | grab (4), hang (24), shimmy (16), scramble up (16), vault (8), drop (4) |
| Climb | ladder, root or rope up and down (16), rope swing (16), jump off (6) |
| Hands | push (24), pull (24), strain (30), pick up (8), carry idle (24), carry walk (24), carry run (18), throw (10), put down (8), lever (14), terminal (48), bell (16) |
| Slide and hide | slide (10), hide in (10), hidden idle (24), hide out (10), crawl (20) |
| Close calls and deaths | near miss (12); deaths: fall (20), crush (12), burst (16), burn (16), electric (24), drown (24), caught (by the creature's clip, ends in a cut to black) |
| Story | reach for a shard (14), look up at the titan (48), radio (36) |

**Events** baked in the atlas metadata: `footstep_L`, `footstep_R`, `hand_grab`, `scuff`, `land_impact`, `strain_peak`. They drive sounds, prints and VFX.

### 10.3 In the engine

- An animation controller per character: a state machine over clips, short crossfades (2–3 frames), playback speed matched to movement.
- The simulation stays the truth: clips never move Kes; their timing matches the simulation's moves (a climb lasts 0.55 s in both).
- Creatures the same way: the Follower, the Hands, the Nannies, the Father (each built in the step that brings it).

---

## 11. Chapter 1: Kepler-186f (replaces spec §3.1–§3.2 for Kepler)

| Level | Name | Length | What happens |
| --- | --- | --- | --- |
| 1 | **First Light** | 18–22 min | The crash and the cliffs; the Follower; the Hands under the survey gate (detail below). |
| 2 | **Glasswood** | 20–24 min | The Meridian survey colony the crystal forest has grown through. Inside: the Nannies and their bells, dark rooms lit only by glow crystals, the first Echo, a rising-tide escape. Outside: the Follower again, now in the dark. Ends at the edge of the *Lantern*'s debris field. |
| 3 | **Wreckfall** | 22–25 min | The *Lantern* torn open across a valley: power routing, cable lifts, carts, crushers in the cargo hold; the Hands under the cargo grates; **the Father** hunts Kes through the hull. Bram's part depends on the twist (§14.3). |
| 4 | **Drive Bay** | 10 min + finale | Into the drive bay; the twist's reveal; a three-part escape set piece (no fight); Chapter 1 ends in play, in silence. |

**Level 1, First Light, in sections** (the approved craft scene is section 3):

| # | Section (time) | Beat |
| --- | --- | --- |
| 1 | The pod (0–2 min) | Kes wakes in his smoking escape pod, with no film before it. The visor line flickers on. He climbs out of the crater (a ledge scramble taught by the set). |
| 2 | Crystal shelves (2–4) | Jumps and ledges; a crystal burst kills a small animal first (the trap shows itself); a crumbling ledge. |
| 3 | The cliff (4–6) | The approved frame on a rock spur (no floating island). Far behind, something pale sniffs at the crater, at his prints. |
| 4 | The cargo pod (6–9) | The Follower arrives on his trail. Kes learns it by running: it comes exactly the way he came. A plank bridge holds him and breaks under it. |
| 5 | Dead gate (9–12) | The survey gate has no power: carry a power cell from the wreck to the socket across a walkway of grates, with a lamp swinging on a chain behind; the Hands reach for his shadow. |
| 6 | The fog (12–14) | Wordless world moment: Kes slows, the camera pulls wide, the titan crosses the fog. A long descent by roots. |
| 7 | The cracks (14–17) | Darkness; a glow crystal to carry (and the shadow it throws); a suit-failure beat; the Follower again, broken off with a rope swing. |
| 8 | The fall (17–20) | The cliff path collapses: a chase by falling rock; a leap to the colony door. The radio crackles: a voice says his name. Fade. |

**Grounded sets:** the slice's floating island becomes a rock spur (Step 4d). **Secrets in Level 1:** four Star Shards (a side cave under the catwalk, the end of a risky ledge, inside the survey gate's hut, behind the crashed pod). Echo 1 is in Level 2.

---

## 12. Later chapters (how the old plan maps in)

| Chapter | Story gadget (a tool, never a weapon) | Dangers | Set pieces |
| --- | --- | --- | --- |
| Vulcanis | **Grapple** (zip to anchors; swings later) | Meridian work camps (human patrols to avoid), geysers, collapsing magma bridges | Work-camp stealth, the rising-lava chase, the Solar Leviathan as a set piece |
| Cryos-9 | **Thermal cutter** (melt ice walls, heat doors) | Ice floors, freezing water, fog | Station Halcyon infiltration, Rusk's machine as a chase |
| Aether-V | **Lattice boots** (short magnetic steps in wind and light) | Wind, light beams | The Choir Stairs climb, the Aether Archon (grounded equivalents of floating stones, §14.1 item 3) |
| Obsidian Core | **ORRIN's light** (powers Aurai machines) | Polarity zones, zero-G chambers | The prison spire, the Hollow Crown |

Each chapter's creatures are designed with that chapter, by the §5.1 rules, with no fights. The story is re-told for a boy and a wordless game, around the twist the owner picks.

---

## 13. What it means for the code (Part IV)

- **Simulation (src/core):**
  - **goes:** the fighting code (projectiles, raycast shots, weapons and heat), HP, shield and healing (Step 4c);
  - **arrives:**
    - one-hit deaths with the quick restart (Step 4c);
    - the slide (Step 4c);
    - pushable and carryable bodies (Step 6);
    - creature senses (trail, shadow, sound, lamp sight) and the AI states (Step 7);
    - hiding spots (Step 7);
    - traps as timed or sensor machines (Step 8);
    - checkpoints and respawn (Step 8).
  
  Still deterministic at 60 Hz; golden replays re-recorded when moves change.
- **Input:** the Shoot bit (`1 << 2`) and AimManual stay unused so the replay layout keeps its meaning; Control style and Touch mode settings (Step 4e).
- **The test arena** stays the "gym" for the moves and the kit (tests and the skip-bot run there).
- **Levels:** each section is a Blender set with a collision collection and markers; an exporter writes the level JSON and the art chunks. LevelLint adds reachability and the skip-bot (Step 11).
- **Rendering:** the animation controller and atlases (§10), the VFX library (§9), the near-empty HUD (§8), camera zones (§3.3).
- **Friends Edition:** the simulation stays multi-player capable; co-op is redesigned for 2 players after Chapter 1.

The step order is in `docs/ROADMAP.md` (v6).

---

## 14. Decisions for the owner

### 14.0 First decisions (2026-12-04, approved)

| # | Decision | Owner | Now |
| --- | --- | --- | --- |
| 1 | Animation: a Blender rig with baked clips (A), starting with a 3-clip spike | Approved | Stands (§10) |
| 2 | Jetpack and wall jumps gone; one story gadget per chapter | Approved | Stands |
| 3 | Star Shards buy upgrades at Bram's workbench | Approved | **Replaced** 2026-12-05: silent secrets, no shop (§7) |
| 4 | Drop timed power-ups, Nebula Cores, the weapon shop, Contracts, Crew Requests, par times | Approved | Stands |
| 5 | Friends Edition: 2-player story co-op after Chapter 1 | Approved | Stands |
| 6 | Slopes in the ground collision | Approved | Stands (built in Step 4) |
| 7 | The HUD fades when calm | Approved | **Replaced** 2026-12-05: no HUD in play (§8.1) |

### 14.1 Follow-up decisions (2026-12-04 evening, approved)

| # | Decision | Now |
| --- | --- | --- |
| 1 | The engine stays (Phaser 4, the deterministic simulation, web and Android); Blender stays the art tool | Stands |
| 2 | Camera distance tried, then locked | Stands; the test moves to Step 4d (1.3×, 1.6×, 2.0×) |
| 3 | Grounded sets, no floating sky islands | Stands; the slice's island goes in Step 4d |
| 4 | Kes's suit: the dusk colours, matte, nothing white or gold | Stands, on the boy's suit |
| 5 | Music mostly ambience and drones | Stands, stricter (§9.2) |
| 6 | ORRIN talks less | Stronger: only the stuck hint (P5) |
| 7 | A story twist of our own, three options | Stands: §14.3, picked before Step 12 |
| 8 | Depth moves only at scripted spots | Stands (§4.4) |
| 9 | Ropes in the Chapter 1 kit | Stands |
| 10 | CC0 props and textures later, a batch at a time with the owner's OK | Stands |

### 14.2 Decisions of 2026-12-05 (approved, "go 4b")

| # | Decision | Where it lands |
| --- | --- | --- |
| 1 | **No fighting:** the blaster, heat, charge shot and close combat go; traps and heavy objects are the only weapons | §4, §6; Step 4c removes the code |
| 2 | **One-hit deaths, no bars:** back in under 1.5 s, at a checkpoint about 5–10 s back | §4.5; Step 4c |
| 3 | **No pre-rendered movies:** Level 1 opens in the pod; Chapter 1 ends in play | §0, §11; ROADMAP Cutscenes |
| 4 | **Story twist:** three options, picked before Step 12 | §14.3 |
| 5 | **Creatures:** the owner turned down the earlier names and behaviours; a new proposal | §5.1 (waiting for the owner) |
| 6 | **Star Shards:** silent secrets, 4 per level, no shop; a chapter's full set opens its hidden room | §7, §9.3 |
| 7 | **Controls:** Standard by default, Extended as an option; touch Gestures by default, Buttons as an option | §3.2; Step 4e |
| 8 | **Look:** Art Bible v2 now; the Kepler slice re-graded in Step 4d | Art Bible v2; Step 4d |
| 9 | **Camera:** compare 1.3×, 1.6× and 2.0× on the owner's phone at the start of Step 4d | §3.3 |
| 10 | **Name:** Cosmic Drift stays the working title; the name is locked before the store page (Step 15) | ROADMAP |
| 11 | **Name search:** approved (Steam, Google Play, itch.io) once there are candidates | ROADMAP "Outside sites" |
| 12 | **Effort:** 4b Extra, 4c Extra, 4d Max, 4e Extra; ultracode off | ROADMAP |
| 13 | **Kes is a boy** of about eleven, male, in the spirit of those games' child heroes, with an Inside-like look; replaces "Kes is a man" (Step 1) | §1, §3.0; Art Bible v2 §6; Step 5 |

### 14.3 The story twist: three options (the owner picks one before Step 12)

None of these touch the Aurai core idea, which the owner found predictable. Each one changes how earlier scenes read, and each is planted with fair clues in Chapter 1 and revealed at its end.

| | A. The voice on the radio | B. Two of him | C. Thirty years |
| --- | --- | --- | --- |
| **The twist** | Tavi died in the crash. The voice on Kes's radio, the only friendly words in the chapter, is something in the wreck that learned her voice from the ship's recorder. | Kes is the *Lantern*'s cargo. The courier's secret delivery was a child grown by Meridian, and Kes is one of two. | The crash was thirty years ago. Kes slept all that time in the pod's cold sleep. The Father is Bram, who survived alone, built himself a salvage suit and has been searching for the boy ever since. |
| **Clues in Chapter 1** | Her lines repeat with the exact same crackle. She never reacts to what just happened. Something finds Kes soon after each message. The Father goes quiet whenever the radio speaks. | The colony's Nannies scan him once and let him go. His suit's back plate carries a cargo code, not a name. Old Custodian doors open for him alone. In Level 1 he finds a crate lined with child-shaped foam, empty. | Rust and crystal have grown through a "fresh" wreck. The pod's display shows a number nobody explains (10,957). The dead crew wear the *Lantern*'s patches. The Father's suit is home-made from *Lantern* parts. |
| **The reveal** | Kes reaches the bridge. Tavi is in her seat under a skin of crystal dust, long dead. The radio on her chest is still talking, and then her voice speaks from the dark behind him. Kes switches his radio off. | In the drive bay's cradle a second boy sleeps in a tank, identical to Kes, and the cradle is labelled for one. As the lights come on, the other boy opens his eyes. | Kes is caught at last. The Father lets go, opens his faceplate: an old man, Bram. He turns the pod's display toward Kes: 10,957 days. Then the crystal finishes taking him. |
| **What it is** | Horror. Trust nothing that speaks. | Identity and dread. Which one was ordered? | Tragedy with horror. Every chase scene changes in memory. |
| **What it changes** | Tavi's role in later chapters; a mimic becomes a recurring threat; the radio becomes a danger. | Meridian comes for "its delivery"; the second boy becomes a thread through every chapter. | The whole later story starts thirty years on: the Drift is old, the colonies changed, the crew mostly gone. |

**Recommendation: C**, because it turns the chapter's scariest creature into its saddest person and makes the player replay every chase in their head. **A** is the purest horror. **B** gives the longest thread for later chapters.

---

*v2 (2026-12-04, Step 3b) and v3 (2026-12-05, Step 4b). History in git.*
