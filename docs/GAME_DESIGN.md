# Cosmic Drift: Game Design v2 (Step 3b, 2026-12-04)

**Status:** approved by the owner on 2026-12-04, with all seven decisions in §14 as recommended; ten follow-up decisions from the same evening are in §14.1. It is the game design: it overrides `docs/MASTER_SPEC.md` Parts I–III wherever they disagree (spec §0.9). The story, world and cast (spec §2) stay. Part IV (engine, saves, input, release) stays unless a section here names a change. Numbers are baselines; each build step tunes them by playtest and pins them in tests.

**Where it comes from:** the owner's direction of 2026-12-04: "not a jump and wall-climb platformer like everyone makes; real 2.5D assets; like Inside, Limbo and Little Nightmares, but not always avoiding threats: fighting, or with weapon shots; traps and things trying to kill me; moving and carrying things to progress; a custom animation rig; proper UI and UX with bars top left; proper VFX; real levels that take many minutes."

Mockups: `docs/art/hud/hud.jpg` (bars, prompt, secret toast, save icon), `touch.jpg` (phone controls), `card.jpg` (a level's title card).

---

## 0. The game on one page

**Cosmic Drift is a cinematic 2.5D action-adventure.** Kes, a stranded courier pilot, crosses five broken worlds on foot. Every scene is a real, hand-built 2.5D set. You move like a person, not an acrobat: run, jump a gap, grab a ledge and pull yourself up, crouch behind a rock, push a crate, carry a power cell to a dead door. The world tries to kill you: crystals burst, ledges crumble, machines crush, things hunt you in the dark. Sometimes you hide and wait. Sometimes you fight: a blaster that overheats, a charged shot that breaks armour, a strike, and a counter when an attack glints. Then the world goes quiet again, and something huge walks through the fog.

**Minute to minute:** read the scene (a threat, a trap, a puzzle) → act (move, carry, push, hide, fight) → survive → see something new → a silent checkpoint saves you. Every few minutes there's a set piece: a chase, a collapse, a world moment, a boss.

**What changes from the old plan:**

- **Gone:** wall slide and wall jump, the free-flying jetpack, air dash, slam; shard trails to collect, timed power-ups, the weapon shop, Contracts, Crew Requests; the "Level complete" banner and the sparkly shard pickup; short 6–10 minute levels built from tiles.
- **Added:** ledge grab and climb, vault, crouch and sneak, roll, ladders and roots, hard landings and deadly falls; carry, push, pull, throw, levers, power cells, lifts, light, enemies used as tools; traps that kill, with quick restarts a few seconds back; fights with stance, cover, a counter and takedowns, and stealth; long levels (15–25 min) built as real sets, with world moments and chases; vitals bars top left, in-world prompts, title cards and a quiet end card; a custom-rigged, fully animated Kes (Blender); a real VFX language.

**Your questions:**

- *"That's a test, right?"* Yes. The Kepler slice in Step 3 is a 30-second engine test. A real level is 15–25 minutes, 6–10 sections with silent checkpoints, puzzles, fights, traps and a set piece. Chapter 1 is four levels, the last ending in a boss fight, about 75–90 minutes.
- *"Level 1 completed"* and the shard effect were placeholders from the first engine milestones. Both go (§8.6, §9.3).
- *"No VFX at all, why?"* The test run had no fight, so the effects that exist (muzzle flash, sparks, dust) never fired, and they are still the early placeholder set. §9 is the full VFX language; Step 10 builds it.

**The decisions in §14 are approved** (owner, 2026-12-04).

---

## 1. Genre, references, pillars

**Genre:** cinematic 2.5D action-adventure (the "cinematic platformer" family: weighty, animated movement, deadly traps, physical puzzles, short tense fights). **Feel references, nothing copied:** Inside and Limbo (traps, silence, set pieces), Little Nightmares (scale, being hunted), Another World and Flashback (a blaster in a hostile sci-fi world, cinematic deaths), Metroid Dread (readable armour, hard light).

**Pillars** (replace spec §1.2 P1–P6; each has a test):

| # | Pillar | Means | Test |
| --- | --- | --- | --- |
| P1 | **Weight and intent** | Kes moves like a real person: committed jumps, ledge grabs, hard landings. Every action is animated. Inputs still answer on the next frame. | Blind playtest: "Kes feels real and responsive" ≥ 4/5. Input-to-photon check (spec §20.5). |
| P2 | **The world fights back** | Traps, hazards, predators and collapses. Every trap telegraphs by sight and sound; deaths are fair and restart in under 2 s, a few seconds back. | Every death type has a telegraph ≥ 0.5 s (traps) or ≥ 0.3 s (attacks); median time lost per death ≤ 20 s. |
| P3 | **Hands on the world** | Progress by changing the world: carry, push, pull, throw, power, light, lure. | Every level has ≥ 4 puzzle beats; the skip-bot proves none can be bypassed. |
| P4 | **Fight with purpose** | Fights are short and tense: stance, cover, flanking, a counter, takedowns. Some threats can't be fought, only outwitted. | Fights last 10–60 s; testers rate "fights felt fair and tense" ≥ 4/5. |
| P5 | **Told without words** | World moments and the environment. ORRIN speaks rarely: no exposition, about one line per section, hints only when stuck (§14.1). Cinematics in-engine, short. | No text box longer than two lines; ORRIN about one line per section, hints aside; no cutscene over 90 s (bosses 25 s). |
| P6 | **Premium look and sound** | Look B, real 2.5D sets, rich VFX, layered sound, read at a glance on a phone. | Grayscale and phone-size reviews per level (Art Bible §7). |

Respect the player (fair checkpoints, autosave, accessibility, no dark patterns) stays as a rule for every pillar.

---

## 2. Structure and length

- **Chapters:** five planets, as in spec §2 (Kepler, Vulcanis, Cryos-9, Aether-V, Obsidian Core). Chapter 1 (Kepler) is the free demo.
- **Levels:** 4 per chapter, the last ending in a boss. **15–25 minutes** on a first play, Normal. Chapter ≈ 75–100 min; the game ≈ 7–8 h, ≈ 12 h with secrets.
- **Sections:** a level is 6–10 sections. Each section is one set (one to four screens wide) with one idea: a traversal beat, a puzzle, a fight, a trap run, or a set piece.
- **Pacing per level:** quiet arrival → learn the new thing safely → use it under pressure → a set piece → a breath (vista, world moment) → the next idea. At least one world moment per level; no two fights back to back without a breath.
- **Checkpoints** (invisible, spec §0.8): at every section start and before every danger, so a death costs 5–30 s, never more than 60 s. Each one autosaves and shows the small save icon.
- **Flow between levels:** no menus in between. Kes walks out of one set into the next; a short end card (§8.6) then the next level's title card. Levels replay from Chapter Select.

---

## 3. Kes: moves, controls, camera

### 3.1 Moves (replaces spec §4.1; tile = 64 u, Kes is 104 u tall, 1 m = 57.8 u)

| Move | How | Numbers (baseline) | Notes |
| --- | --- | --- | --- |
| Walk | Stick part-way (touch and pad); hold Walk on keyboard | 140 u/s | Quiet: no noise. |
| Run | Stick fully, keyboard default | 330 u/s (5.7 m/s); 0 → run 0.15 s; stop 0.13 s; reversing at speed plays a 0.12 s skid | Noise radius 300 u. |
| Jump | Jump | Fixed arc, apex 72 u at every planet (jump speed scales with √gravity); running jump clears 2 tiles at 1.0 g, 3 tiles on Kepler | No variable height, no double jump. Small air steering (±35% of run speed). Coyote 90 ms, buffer 120 ms (forgiveness stays). |
| Vault | Run into an obstacle up to 1 tile tall | 0.35 s | Below 0.75 tile Kes just steps up. |
| Ledge grab and climb | Automatic when the hands pass an edge Kes faces; Up or Jump climbs, Down drops | Reach: edges up to 3 tiles above the ground (jump + arms); climb 0.55 s; shimmy 70 u/s | Walls of 4 tiles or more need a tool: a crate, a ladder, roots, a lift. |
| Hard landing / fall death | Falling | Up to 4 tiles: clean. 4–7 tiles: hard landing (0.5 s down, no damage). Over 7 tiles at 1.0 g (12 on Kepler): death | Measured by impact speed, so low gravity forgives more. |
| Crouch and sneak | Hold Down | 100 u/s; height 56 u (fits 1-tile gaps) | Silent. Behind low cover it blocks bolts and hides Kes in shadow. |
| Roll | Roll | 0.40 s, 190 u, ground only; dodges attacks and bolts from 0.06 to 0.30 s; 0.35 s cooldown | Rolls under 48 u gaps. Never protects from crushers, falls or kill volumes. |
| Climb | Up/Down on ladders, roots, chains | Up 120 u/s, down 180 u/s; Jump leaps off sideways | |
| Push and pull | Hold Action at a crate or cart, then move | Light 90 u/s, heavy 55 u/s | No jumping while gripping; release Action to let go. |
| Carry | Action at a small object (power cell, glow crystal, canister, scrap) | Pick up 0.35 s; carry-run 230 u/s; jump height 60%; no ledge climbs over 1 tile | Action puts it down; Fire throws it (~420 u arc; aim up or down); a roll drops it. No shooting while carrying. |
| Interact | Action at a lever, valve, door, terminal | Lever 0.6 s; ORRIN hack: hold 2 s | One verb, shown in the prompt (§8.3). |

### 3.2 Controls

| Action | Touch (owner: 4 buttons right) | Gamepad | Keyboard and mouse |
| --- | --- | --- | --- |
| Move, walk/run | Floating stick (part-way walks) | Left stick | A/D (Alt walks) |
| Crouch, climb down | Stick down | Down | S |
| Jump, climb up | **Jump** (largest button) | A | Space |
| Action (grab, carry, use, strike, counter) | **Action** (its icon shows the verb) | X | E |
| Fire (hold for stance, aim, charge; throw while carrying) | **Fire** (drag on it to aim) | Right trigger, aim with right stick | Left mouse, aim with the mouse |
| Roll | **Roll** | B | Shift |
| Pause | Top-right icon | Start | Esc |

Rebinding, layouts and the layout editor (Pass 2B) stay; the four right-side buttons are already the owner's layout.

### 3.3 Camera

- Kes sits about 40% across the view from the side behind him, so about 60% of the view lies ahead of him (built this way in Step 4; the owner approves it if it feels like Inside and Limbo on the phone, so Step 5's camera test compares it with 55% ahead and centred); the walk line sits low (about 70% down the screen) so sets and skies have room.
- **Camera distance** (§14.1 item 2): Kes is about 10% of the screen height (104 u in a 1080 u view). Step 5 starts with gym options that compare 1.0×, 1.3× and 1.6×, and the framing above (60% ahead, 55%, centred), on the owner's phone; the pick becomes the base zoom, and the clips are baked at that size. 2× would need the sets baked at twice the resolution (phone memory).
- **Camera zones** per section (level data): follow, locked framing, a slow rail along a vista, zoom-out for scale, chase framing that keeps the pursuer in shot, and takeovers for world moments.
- Threat framing: a revealed enemy or trap pulls the frame a little toward it. Falls look ahead downward.
- Shake is rare and earned (landings from height, explosions, the titan), capped by the Shake setting.

---

## 4. Fighting (replaces spec §4.2, §4.3, §4.7)

### 4.1 The Pulse Blaster

| Rule | Value |
| --- | --- |
| Tap Fire | One bolt: 10 damage, 950 u/s, range 1,100 u, at most 3 per second. Tapped while running, Kes fires forward without stopping. |
| Hold Fire (stance) | Kes plants and aims: walk speed 120 u/s, he keeps facing the target (can back away). Five aim angles: forward, up-forward, up, down-forward, down (the animation poses, §10). |
| Aim help | Touch: aims at the nearest threat ahead (35° cone); drag on Fire to aim by hand. Pad: right stick with light magnetism. Mouse: free aim, snapped to the five angles. |
| Heat (top-left HEAT bar) | +18 per shot, cools 30/s after 0.4 s without firing. At 100 the blaster vents for 1.4 s: no shots, steam from the vents, a hiss. |
| Charge shot | From Level 2 (ORRIN overclocks the blaster): hold Fire in stance for 0.7 s, release. 35 damage, pierces one enemy, breaks cracked rock, crystal locks and Custodian armour plates. +45 heat; not above 55 heat. |

One weapon in Chapter 1. Each later chapter adds one story weapon or gadget (no shop): see §12.

### 4.2 Close combat

| Move | How | Effect |
| --- | --- | --- |
| Strike | Action next to an enemy (within 70 u) | 0.35 s; 8 damage, staggers 0.6 s, knocks back 160 u: push enemies off ledges or into traps. |
| Kick | Action again within 0.4 s | 12 damage, knockdown 1.2 s; flips a Crawler onto its back (soft belly up). |
| Counter | Action in the last 0.2 s before an attack lands; every attack **glints** first (a crystal-white flash on the attacker, 0.3–0.5 s before impact, with a sound) | Melee attackers stagger 1.2 s and take double damage; bolts reflect back. Too early is just a strike. |
| Takedown | Action behind an unaware enemy (within 60 u) | Silent, 1.1 s animation. Not on large enemies. |

### 4.3 Cover and stealth

- **Cover:** crouched behind low cover (crates, rocks, hull plates up to 1 tile) Kes is safe from bolts from the far side; holding Fire pops him up to shoot.
- **Being seen:** enemies have sight (Crawler eye cone 600 u, 40°; Seeker searchlights are literal). Light, closeness and speed fill a hidden detection meter; shadow, crouching and foreground cover drain it.
- **Being heard:** run 300 u, hard landing 500 u, shot 900 u, crouch and walk 0.
- **Enemy awareness:** unaware → suspicious (the eye flickers, 1 s; Kes can still slip away) → alert (the danger light flares, a sound, a caption) → searching (6 s) → back to patrol.
- Most fights in Chapter 1 can be avoided, set up (lure into a trap, drop a crate) or fought straight. Some threats can only be avoided (§5.1 Stalker).
- **Depth moves** (§14.1 item 8): Kes steps into the depth only at scripted spots, such as a doorway or a hiding spot, shown by a prompt. There is no free movement in depth. Built in Step 7.

### 4.4 Health, damage, death (replaces spec §4.3)

| Rule | Value |
| --- | --- |
| Vitals (top-left bar) | 5 segments. Most hits take 1, heavy hits 2. Bram's upgrades add up to 2 more. |
| Suit shield (top-left SUIT bar) | Takes hits first, worth 1 segment; recharges 3 s after the last hit, full in 2 s. |
| Traps and falls | **Kill**: crushers, crystal bursts, laser grids, arcs, deadly falls, rising tides. Some only hurt (steam vents: 1 segment and a shove). Rule of thumb: traps kill, creatures hurt; large creatures that grab you kill. |
| Healing | Full at every checkpoint; rare med-gel tubes in Meridian supply boxes restore 2 segments. |
| Death | A death animation for the cause (fall, crush, burst, shot, grab, electric), 0.6–1.2 s; a 0.4 s fade; back at the checkpoint with full vitals. Enemies of the section reset, carried objects return to where they were. No "Game Over". |
| Difficulty | Story: enemies deal half, counter window 0.35 s, more checkpoints. Normal. Hard: shield recharges only out of combat (6 s), counter window 0.15 s. The Assist options (spec §3.4) stay. |

---

## 5. Things that try to kill you

### 5.1 Chapter 1 enemies (Kepler)

| Enemy | What it is | How it hunts | How you beat or avoid it |
| --- | --- | --- | --- |
| **Crawler** | Low Custodian (30 HP), armoured front plate, one red eye slit | Patrols, sees with an eye cone, lunges (glint 0.45 s, 1 segment) | Bolts from the front ricochet (×0.25); from the side or back ×1.5 (2 shots). Kick flips it. Counter the lunge. Takedown from behind. Lure it onto a plate or into a crusher. |
| **Seeker** | Flying Custodian drone (20 HP) with a searchlight | Sweeps the light; if it finds you it calls Crawlers and fires a 3-bolt burst (its light turns danger red for 0.6 s first) | Stay in shadow or behind cover; 2 shots bring it down; reflect its bolts with a counter. |
| **Mite swarm** | The tiny crystal mites of the cliffs, thousands in the dark | Pour out of cracks when Kes stays in darkness over 1.5 s; drain 1 segment every 2 s while on him | Carry a glow crystal (light 220 u keeps them off); a shot scatters them for 2 s. |
| **Lurker** | A Custodian hidden inside a crystal cluster | Waits; when Kes passes, the crystals shiver and click (0.5 s), then it strikes once (2 segments) and pulls back | Watch the shiver; roll; shoot it while exposed (2 shots); throw scrap to make it strike early. |
| **Stalker** | A Custodian hunter three times Kes's size | Appears in chase set pieces; fast; a grab kills | Can't be killed by the blaster (a bolt staggers it 0.3 s). Run, slam doors, drop crates, cut cables, lead it into the machinery that finally stops it. |
| **Hive Warden** (boss) | The Custodian queen nesting in the *Lantern*'s drive bay | Three phases (§11) | Uses the arena: power arcs, falling hull, crates; counters and charge shots. |
| The thing in the fog | The titan of the world moment (Art Bible §8) | Never attacks, never fought | It is the mystery. |

Later chapters keep the spec's enemies, reworked to these rules: Armored Trooper (human Meridian soldiers: shields, cover fights), wall Turrets (laser sights, break line of sight), Cryo Bomber, Phase Blinker (watch the shimmer, counter).

### 5.2 Traps and hazards (Chapter 1 kit)

Every trap telegraphs by sight and sound (≥ 0.5 s), and the first time you meet one it shows itself on something else first (a mite, a rock, a Crawler), Limbo-style, with a checkpoint just before.

| Trap | Telegraph | Result |
| --- | --- | --- |
| Crystal burst | Cracks glow, crackle, 0.6 s | Spikes erupt: death |
| Crumbling ledge | Dust and cracking when stepped on, 0.5 s | Falls away |
| Falling stalactites | Dust trickle and a shadow, 0.7 s | Death (big) or 1 segment (small) |
| Arc emitters (Meridian pylons) | A hum rises and blue sparks, 0.5 s | Arc between pylons: death. Cut the power to stop them. |
| Laser grid | Visible beams on a cycle | Death. Block with a crate, cut power, or time it. |
| Crusher (mining press) | Hydraulic hiss and a clank, 0.6 s | Death. Can crush enemies. |
| Rolling debris | Rumble and dust, then it comes | Death: run, roll into a gap |
| Steam vent | Hiss and a white puff | 1 segment and a shove |
| Old Meridian mines | A blink before arming | Death; shoot them from a distance |
| Live water | Sparks on the surface | Death; cut the power to cross |
| Rising crystal tide (chase) | Grinding and a glow below | Death: keep climbing |

### 5.3 Set pieces

- **Chases:** the Stalker, a collapsing cliff, a rising tide. A chase camera keeps the danger in shot; the route reads at speed; a checkpoint every 10–15 s inside.
- **Collapses:** the set changes under you (a bridge falls, a hull section tilts).
- **World moments** (spec §7.7): the thing in the fog, the Heartstar flickering, a dead city on the horizon. Controls fade, the camera takes a slow look, Kes reacts, a checkpoint follows.
- **Boss fights** (§11).

---

## 6. Hands on the world (puzzles; replaces spec §5.8 details)

### 6.1 The Chapter 1 kit

| Element | Use |
| --- | --- |
| Power cell (carry) | Plug into sockets: doors, lifts, bridges, turning arcs and lasers off (or on, against enemies) |
| Crates, light and heavy (push, pull) | Climb to high ledges, block lasers and searchlights, weigh down plates, drop on enemies |
| Levers and valves | Doors, lifts, water levels, trap timing |
| Cable lifts and counterweights | A crate as a counterweight lifts Kes |
| Glow crystal (carry) | Light that keeps mites away; fits crystal locks that open crystal gates |
| Cables (shoot) | Drop bridges, crates, hanging hull |
| Explosive canisters and crystals (shoot or throw) | Clear blockages; take out groups |
| Scrap (throw) | A noise lure: pull Crawlers away, or onto a plate, or into a trap |
| Pressure plates | Held by a crate, a cell, or an enemy |
| ORRIN terminals (hold Action 2 s) | Open doors, blind a Seeker, turn a turret around |
| Ropes (§14.1) | Hang from a rope, swing and let go across a gap, climb up or down |

### 6.2 Rules

- At most three elements in a Chapter 1 puzzle; every element visible on the screen where it is needed (no pixel hunting).
- A puzzle is never solved by movement tricks: the skip-bot in LevelLint tries every route (now easier: no jetpack or wall jumps to break puzzles).
- ORRIN offers a hint after 90 s stuck (the "Hints" setting, spec §0.8), never the answer at once. Otherwise ORRIN stays quiet: no exposition, about one line per section (§14.1).
- Physical objects behave the same every time (deterministic simulation): crates slide, fall and stack the same way, so replays and co-op stay in sync.

---

## 7. Progress and rewards (replaces spec §3.5, §4.6, §4.8–§4.10 where they disagree)

1. **Checkpoints and saves:** §2. Progress saves at every checkpoint; Continue resumes mid-level.
2. **Star Shards are secrets now:** 4 per level, hidden off the main path (a breakable wall, a side cave, a risky detour, a puzzle within a puzzle). No shard trails.
3. **Echoes:** three per chapter, 15 in all, each an Aurai memory (story, spec §2); all 15 unlock the true ending (unchanged). Chapter 1's are in Levels 2, 3 and 4 (Level 1 is the crash: no Aurai yet).
4. **Upgrades at Bram's workbench** (from Level 3): shards buy suit upgrades: +1 vitals segment (twice), faster suit recharge, heat sink, quicker charge shot, longer counter window, quieter steps. The game is completable without any.
5. **Story weapons and gadgets**, one per chapter, never bought (§12).
6. **Achievements** stay (store platforms). A few suit colours come from secrets.
7. **Dropped** (owner, 2026-12-04, §14): timed power-ups, Nebula Cores, the weapon shop and tiers, Contracts, Crew Requests, par times, the jetpack as a core move.

---

## 8. UI and UX (replaces spec §8.7; screens and settings in spec §8 stay)

### 8.1 HUD (mockup `docs/art/hud/hud.jpg`)

- **Top left, the vitals plate** (owner): an obsidian shard plate (the dialogue box's material) with a thin teal visor line, and three bars:
  - **VITALS:** 5 slanted segments, bone white. A hit flashes the segment amber, then it empties. Low vitals pulse the plate's edge in the danger colour, with a heartbeat.
  - **SUIT:** a thin teal bar (the shield) that refills with a soft shimmer.
  - **HEAT:** a thin amber bar with ticks, shown when the blaster is out or hot; at 100 it flickers and reads VENT.
- **Top right:** a toast only when a Star Shard is found ("STAR SHARD 2 / 4"), gone after 3 s.
- **Bottom right:** the save icon (a small shard outline, "SAVED") for 1.5 s at a checkpoint.
- **Bottom centre:** a boss's name and thin health bar with phase notches, only in boss fights.
- **When calm**, after 4 s at full vitals with no threat, the HUD fades out (Inside-like); any damage, threat, aiming or carrying brings it back. Setting: Auto (default), Always.
- No "!" icons over enemies: alerts are the enemy's own light, a sound and a caption.

### 8.2 Aiming and feedback

- Holding Fire shows a faint aim line (a laser sight, 300 u) from the blaster; the charge shot fills a ring around the muzzle.
- Damage: the screen edge darkens toward the hit (exists), the segment flashes; at low vitals the colour drains a little and the heartbeat rises.

### 8.3 Prompts

- An in-world chip above the object when Kes can use it: the key or button glyph and one verb (Push, Lift, Pull, Climb, Use, Hack). On touch, the Action button's icon becomes the verb (hand, grab, lever, fist).
- Prompts appear the first few times; afterwards only the button icon changes (setting: Always show prompts).

### 8.4 Menus

Title (a Blender backdrop of the Kepler cliffs), Continue, Chapters, Settings, Credits. Pause: Resume, Restart from checkpoint, Settings, Chapters, Quit. Settings: the essentials first, everything else under "More options" (spec §0.8 #10).

### 8.5 Touch controls (mockup `docs/art/hud/touch.jpg`)

A floating stick on the left; on the right, Jump (largest), Action (its icon is the verb; teal when something can be used), Fire, Roll. Size, opacity, left-handed and Simple presets stay (Pass 2B).

### 8.6 Level flow

- **Title card** at a level's start (mockup `card.jpg`): letterbox bars, the planet in Ouroboros, the level name in spaced Lineal Thin, 3 s over the first shot.
- **No "Level complete" banner.** The level ends on a story beat; Kes walks into the next area; a fade; a quiet **end card**: time, Star Shards found (x / 4), the Echo if the level holds one, and Continue. The next level's title card follows.
- **Death:** §4.4. No "Game Over", no lives.

---

## 9. Feedback: VFX and sound

### 9.1 VFX language (Step 10 builds it; quality tiers and reduced motion as Art Bible §10)

| Event | VFX |
| --- | --- |
| Blaster shot | Teal-white muzzle flash, a short bolt trail with heat shimmer, a tiny recoil of the arm |
| Bolt impact | Per surface: rock dust and chips, metal sparks, crystal shards and a chime, a scorch decal that fades |
| Charge shot | Light gathers at the muzzle; heavy bolt with a wake; impact shockwave ring and debris |
| Overheat | Steam jets from the blaster vents, an amber glow cooling |
| Enemy hit | A white flash on the shell, chips off the armour; front-plate ricochets throw sparks |
| Enemy death | The danger seams flicker out, the shell cracks, plates fall and the core spills a little shard light |
| Kes hit | Suit sparks; the shield bar's hex ripple on the body; the visor line flickers |
| Counter | A glint before; on success a ring of light, a 45 ms hit-stop, a camera kick |
| Takedown | A short close framing, no flash |
| Footsteps and landings | Dust puffs per surface; a hard landing throws a dust ring and pebbles |
| Roll | A dust trail |
| Ledge grab | Pebbles crumble from under the hands |
| Push and pull | Scrape dust under the crate |
| Power | Cables carry a travelling glow from the socket to the machine; doors and lifts vent steam |
| Traps | Crystal cracks glow before a burst; arc emitters spark; crushers dust the floor; mines blink |
| Explosions | Crystal shatter with sparks, smoke, light flash (respects the Flashes setting) |
| World | Crystal flicker and flares (built), motes, drips, fog wisps around Kes's feet, the wreck's smoke |

### 9.2 Sound

Every VFX event has a sound; ambience beds with echo; tension (helmet breathing, heartbeat, music dropping out near danger, spec §0.8 #11). Music is mostly ambience and drones; a distant, original melody plays only at world moments and on the end card (§14.1). Built in the sound step.

### 9.3 Star Shard pickup (the owner didn't like the old one)

No burst, no coin chime. The shard floats in its hiding place, turning slowly, humming faintly (you can hear it nearby). Kes reaches for it (0.6 s); the shard dissolves into light that runs up his arm into the suit; one low, resonant chord; his visor line flickers gold once; the top-right toast fades in and out.

---

## 10. Animation: the custom rig

### 10.1 Options

| | A. Blender rig, baked clips (recommended) | B. Real-time 3D (glTF + three.js) | C. 2D cutout rig (spec §9.4 PartRig) |
| --- | --- | --- | --- |
| Look | Exactly the lookdev Kes (Cycles light, rim, materials) | Real-time light, harder to match look B | Flat, paper-doll; not Inside-like |
| Smoothness | 24 fps clips, blended | Any frame rate, perfect blends, free aim | Smooth, but 2D |
| Memory and speed | Large sheets; needs atlas trimming and compressed textures | Small; a second renderer in the game, more phone GPU work | Small |
| Risk | Low: same path as the current sprites | High: two renderers, depth sorting with Phaser layers | Low, but the wrong look |

**Recommendation: A.** Kes gets a real armature in Blender (spine, IK legs and arms, fingers for grips) driving the existing model; every clip is keyframed in Blender, rendered from the side with the flip-safe sprite rig (Art Bible §3) at 24 fps and 2× density, packed into trimmed atlases with compressed textures (KTX2/Basis) to fit phones. The first animation step starts with a spike: 3 clips through the whole pipeline, with measured memory and frame time, before the full set; if memory fails, B is the fallback.

### 10.2 Kes's clip list (first set, about 700 frames)

| Group | Clips (frames at 24 fps) |
| --- | --- |
| Idle | idle (48, breathing), idle look-around (72), idle at an edge (48), crouch idle (24) |
| Locomotion | walk (24), run (18), run start (6), stop (10), skid turn (8), crouch walk (20), sneak (24) |
| Air | jump take-off (4), rise (6), apex (6), fall loop (8), land soft (6), land hard (14) |
| Ledges | grab (4), hang (24), shimmy (16), climb up (14), vault (8), drop (4) |
| Climb | ladder or root up and down (16), jump off (6) |
| Hands | push (24), pull (24), pick up (8), carry idle (24), carry walk (24), carry run (18), throw (10), put down (8), lever (14), hack (48) |
| Blaster | draw (4), stance in 5 aim angles (each a 2-frame hold + 6-frame shot), run-and-shoot (18), charge (12 + loop 8), vent (16), holster (4) |
| Close combat | strike (8), kick (10), counter (10), takedown (26) |
| Hurt and death | hit light (8), hit heavy (14), knockdown and get up (30), deaths: fall (20), crush (12), burst (16), shot (24), grab (by the enemy's clip), electric (24) |
| Story | reach for a shard (14), look back (world moment, 48), radio (ORRIN/Tavi, 36) |

### 10.3 In the engine

- An animation controller per character: a state machine over clips, short crossfades (2–3 frames), playback speed matched to movement (no foot sliding: stride length matches run speed), and **events** baked in the clips (footstep, muzzle, grab, impact) that drive sounds and VFX.
- The simulation stays the truth: clips never move Kes; their timing is matched to the simulation's moves (a climb lasts 0.55 s in both).
- Enemies the same way: Crawler (walk, alert, lunge, ricochet, flip, death), Seeker, Lurker, Stalker (run, grab), Hive Warden.

---

## 11. Chapter 1: Kepler-186f (replaces spec §3.1–§3.2 for Kepler)

| Level | Name | Length | What happens |
| --- | --- | --- | --- |
| 1 | **First Light** | 18–22 min | The crash and the cliffs (detail below). |
| 2 | **Glasswood** | 20–24 min | The dark crystal forest: mites and glow crystals, Lurkers, Seeker searchlights, the charge shot (ORRIN overclocks the blaster), the first Echo, a rising-tide escape. Ends at the edge of the *Lantern*'s debris field. |
| 3 | **Wreckfall** | 22–25 min | The *Lantern* torn open across a valley: power routing, cable lifts, carts, crushers in the cargo hold; the Stalker hunts you through the hull; free Bram from the Custodian cocoon (three nodes: a fight, a puzzle, a chase); Bram's workbench opens. |
| 4 | **Drive Bay** | 10 min + boss | Into the drive bay where the hive grows; the **Hive Warden**: P1 she flies and drops Crawlers (use the bay's arc emitters on them); P2 she pins Kes with a ground pound (glint, roll) and exposes her core after landing (charge shot); P3 the bay floor collapses into the drive core: survive on falling hull, counter her stinger, finish her with the drive's own discharge. |

**Level 1, First Light, in sections** (the approved craft scene is section 3):

| # | Section (time) | Beat |
| --- | --- | --- |
| 1 | The pod (0–2 min) | Kes wakes in his crashed escape pod; ORRIN boots (the visor line flickers); walk, look, climb out of the crater (ledge grab taught by the set, not text). |
| 2 | Crystal shelves (2–4) | Jumps and ledges; a mite is killed by a crystal burst (the first trap shows itself); a crumbling ledge. |
| 3 | The cliff (4–6) | The approved frame: the broken ledge, the pylon, the truss catwalk over the chasm. A Crawler patrols the far ledge (a rock spur standing in the chasm, §14.1): crouch behind rocks and wait; no weapon yet. |
| 4 | The cargo pod (6–9) | Kes finds his blaster in a smashed cargo crate; shoots a crystal lock open; the noise brings a Crawler: the first fight (flank it, ORRIN teaches the counter glint). |
| 5 | Dead gate (9–12) | The Meridian survey station's gate has no power: carry a power cell from the wreck to the socket while a Seeker's light sweeps the path; push a crate to climb to the cell. |
| 6 | The fog (12–14) | World moment: two yellow lights drift together far out in the fog; the titan crosses; Kes: "…What was that?" A long descent by roots. |
| 7 | The cracks (14–17) | Darkness and mites; carry a glow crystal; a Lurker ambush; a laser grid of an abandoned survey camp (cut its power). |
| 8 | The fall (17–20) | The cliff path collapses: a short chase by falling rock; a leap to the station door; Tavi's voice crackles on the radio. Fade; end card. |

**Grounded sets** (§14.1 item 3): the slice's floating island becomes a rock spur standing in the chasm when Level 1 is built. **The story twist** (§14.1 item 7): the owner picks one of three options before Level 1 is built.

Secrets in Level 1: four Star Shards (behind an explosive crystal, in a side cave under the catwalk, at the end of a risky ledge, inside the survey camp) and Echo 1 is in Level 2.

---

## 12. Later chapters (how the old plan maps in)

| Chapter | New gadget (story) | New dangers | Set pieces |
| --- | --- | --- | --- |
| Vulcanis | **Grapple** from Pike (zip to anchors; swings later) | Armored Troopers with shields, turrets, geysers, collapsing magma bridges | Work-camp stealth, the rising-lava chase, Solar Leviathan |
| Cryos-9 | **Thermal cutter** (melt ice walls, heat doors) | Ice floors, freezing water, Cryo Bombers, fog | Station Halcyon infiltration, Rusk's Cryos Overlord |
| Aether-V | **Lattice boots** (short magnetic steps in wind and light) | Wind, light beams, Phase Blinkers | The Choir Stairs climb, the Aether Archon |
| Obsidian Core | **ORRIN's light** (powers Aurai machines) | Polarity zones, zero-G chambers, elite Custodians | The prison spire, the Hollow Crown |

The free jetpack is gone; each chapter's gadget is a tool with a clear use, never free flight.

---

## 13. What it means for the code (Part IV)

- **Simulation (src/core):** a new player state machine (the moves of §3.1), ledges, ladder and root zones, crouch and roll colliders, **slopes** (45° and 26.6°, so real sets don't sit on stair-steps; §14), pushable and carryable bodies (deterministic, no rotation), throwing, interactables, triggers and scripted sequences, traps as timed or sensor machines, enemy perception (sight, sound), the segment damage model, checkpoints and respawn. Still deterministic at 60 Hz; replays and golden replays are re-recorded with the new moves.
- **The test arena** becomes a "gym" level for the new moves and the kit (tests and the skip-bot run there).
- **Levels:** each section is a Blender set with a collision collection and markers (entities, triggers, camera zones); an exporter writes the level JSON and the art chunks (the Kepler slice's one-layout approach, grown up). LevelLint adds reachability with the new moves and the skip-bot.
- **Rendering:** the animation controller and atlases (§10), the VFX library (§9), HUD v2 (§8), camera zones (§3.3).
- **Friends Edition:** the simulation stays multi-player capable; co-op is redesigned for 2 players with co-op puzzles after Chapter 1 (§14).

The new step order is in `docs/ROADMAP.md` (v5).

---

## 14. Decisions for the owner

The owner approved all seven as recommended on 2026-12-04 ("approve").

| # | Decision | Recommendation | Owner |
| --- | --- | --- | --- |
| 1 | Animation approach (§10.1) | **A: a Blender rig with baked clips**, starting with a 3-clip spike; B (real-time 3D) only if memory fails | Approved |
| 2 | Jetpack and wall jumps | **Gone from the core moves**; each chapter adds one story gadget instead (§12) | Approved |
| 3 | Star Shards | **Hidden secrets (4 per level) that buy suit upgrades at Bram's workbench** | Approved |
| 4 | Drop timed power-ups, Nebula Cores, the weapon shop, Contracts, Crew Requests, par times | **Drop them**: they belong to an arcade platformer, not this game | Approved |
| 5 | Friends Edition | **2-player story co-op after Chapter 1** (co-op puzzles, shared checkpoints); party modes later or never | Approved |
| 6 | Slopes in the ground collision | **Yes** (45° and 26.6°): real sets need natural ground | Approved |
| 7 | HUD when calm | **Fades out after 4 s of calm**, back on any threat (setting: Always) | Approved |

### 14.1 Follow-up decisions (2026-12-04 evening)

The owner sent screenshots of a design chat about the feel of Limbo, Inside and Little Nightmares. Ten recommendations went back, and the owner approved all ten ("approve"). We take the feel of those games (genre, mood, mechanics), never their content: no characters, levels, art or story beats.

| # | Decision | Where it lands |
| --- | --- | --- |
| 1 | **The engine stays** (Phaser 4 and the deterministic simulation, on the web and Android). No UPBGE: it builds desktop games only. Blender stays the art tool. | Part IV unchanged |
| 2 | **Camera distance is tried, then locked.** Kes is about 10% of the screen height today. A gym option compares 1.0×, 1.3× and 1.6× on the owner's phone, with the framing (60% of the view ahead of Kes, 55% or centred; the owner wants the feel of Inside and Limbo); the picks become the base zoom and framing. 2× would need the sets baked at twice the resolution (phone memory). | §3.3; the start of Step 5, before any clip is baked |
| 3 | **Grounded sets:** no floating sky islands in any level or chapter; depth comes from cliffs, rock spurs, far structures and fog. The Kepler slice's floating island is replaced when Level 1 is built; Aether-V's floating stones and distant islands (spec §5.4) get grounded equivalents when Chapter 4 is designed. | §11; Art Bible §6, §11 |
| 4 | **Kes's suit:** the approved dusk colours, matte, nothing white or gold. | Art Bible §6; Step 5 |
| 5 | **Music:** mostly ambience and drones; a melody only at world moments and on the end card. | §9.2; Step 10 |
| 6 | **ORRIN talks less:** no exposition, about one line per section, hints only when stuck. | P5, §6.2 |
| 7 | **A story twist of our own:** three options that fit the lore (the Aurai, the Echoes, the titan, ORRIN) for the owner to pick before the Chapter 1 levels are built. | §11; before Step 12 |
| 8 | **Depth moves only at scripted spots** (stepping into a doorway or a hiding spot). Free movement in depth would need a different engine. | §4.3; Step 7 |
| 9 | **Ropes to swing on** join the Chapter 1 kit. | §6.1; Step 6 |
| 10 | **CC0 props and textures** (Poly Haven, ambientCG, Kenney) later, a batch at a time with the owner's OK. | Art Bible §10; ROADMAP "Outside sites" |
