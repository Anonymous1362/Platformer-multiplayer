# Huskfall: Game Design v3.5 (Step 4b, approved 2026-12-05; follow-ups that night; Inside's controls and camera, Step 4e part 2; secrets, 2026-12-11)

*Huskfall is the working title (§14.5); the repository and code keep the name Cosmic Drift.*

**Status:** v3.1 answered the owner's review of v3 (the evening of 2026-12-05: the owner's notes and 20 screenshots of a Gemini review; §14.4). **v3.2 writes in the owner's picks** (late evening, through Gemini's prompt, 5 more screenshots): the five creatures (§5.1), the Lure with Kes's pod tag (§14.3) and the title Huskfall (§14.5). Step 4b is approved. **v3.3** (that night, the owner's follow-ups): checkpoints like Inside (§2), fair timing windows (§4.6), the camera's feel (§3.3), and left and right only (§0). **v3.4** (Step 4e part 2, 2026-12-10): Inside's controls and automatic moves (§3.1, §3.2, from the approved `docs/CONTROLS_PLAN.md`) and Inside's camera movement (§3.3, from the owner's 5 screenshots of a Gemini answer); the Extended style and the Buttons mode are gone. **v3.5** (2026-12-11, the owner after the 3D spike): Star Shards never come in rows or along the main path and are never pulled in by a magnet; each sits in the world where it was hidden, like INSIDE's hidden orbs and Limbo's eggs (§7, §9.3). This is the game design: it overrides `docs/MASTER_SPEC.md` Parts I–III wherever they disagree (spec §0.9). Part IV (engine, saves, input, release) stays unless a section here names a change. Numbers are baselines; each build step tunes them by playtest and pins them in tests.

**Where it comes from:**

- **2026-12-04:** the owner's direction: real 2.5D assets, like Inside, Limbo and Little Nightmares; traps; carrying things; a custom animation rig; real levels (v2).
- **2026-12-05:** two rounds of research screenshots (68 from the owner's design chats, then 21 from a review of the plan). From them the owner chose:
  - no fighting, and one-hit deaths;
  - no pre-rendered movies;
  - a boy as the hero;
  - silent secrets instead of a shop;
  - Inside-like controls with an Extended option (replaced on 2026-12-06 by Inside's controls alone, v3.4);
  - a colder, grounded look.
- **2026-12-05, evening (v3.1):** the owner's review of v3 and a Gemini review:
  - checkpoints at the start of each room, not a few seconds back;
  - real difficulty: timing and thinking, and you die;
  - creatures that are separate kinds of thing, not a family, each with a rule a YouTube guide could explain;
  - a twist that isn't a family drama;
  - Kes takes off the space suit early;
  - names that aren't AI-sounding.

**The rule for every idea:** the feel of those games (mood, weight, restraint, fairness), never their content. No character, creature, level, story beat or picture of theirs, and no creature that does the signature thing of one of theirs (a spider that cocoons, a parasite that walks you, a figure that moves only when unlit, a pale girl in water, a blind long-armed thing that hunts by sound).

---

## 0. The game on one page

**Huskfall is a cinematic 2.5D survival adventure.** Kes, a boy of about eleven, wakes alone in a crashed escape pod on a cold crystal world. In the first two minutes he pulls off his cracked helmet and leaves the heavy suit behind. He has no weapon. A faint child's voice on the pod's radio leads him toward a signal spire in the middle of the ruin. Every scene is a real, hand-built 2.5D set. He walks, runs, climbs and hides, pushes a crate, drags a power cell to a dead door, and holds still while something passes. Things live here that want him (§5.1):

- a tall, eyeless animal on stilt legs that feels every step through the floor;
- glassy spores that settle on anything that stands still;
- an old crane that takes samples of whatever its light finds;
- empty pressure suits, still worked by the air in their hoses;
- a huge salvage machine dragging a hook on a chain, too big to follow him into the vents.

Kes survives by reading the world and turning it on them. Then it goes quiet, and something huge walks through the fog.

**Minute to minute:** read the room (a threat, a trap, a puzzle) → work out the steps → act (move, carry, push, hide, lure) with good timing → survive, or die and redo the room → see something new. A silent checkpoint waits at the start of each room. Every few minutes there's a set piece: a chase, a collapse, a world moment.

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
  - Inside's controls, gestures on touch, with Kes crouching and sneaking by himself (v3.4);
  - the colder Art Bible v2.

**What changes from v3 (v3.1):**

- **Gone:** the Follower, the Hands, the Nannies and the Father (they read as a family, and as people-and-jobs names like Little Nightmares'); the Thirty Years twist; checkpoints 5–10 s back; the helmet all game; suit failures.
- **Added:** room checkpoints; the difficulty rules (§4.6); a creature menu (§5.1) and naming rules (§5.0); three new twist options (§14.3); the pod's receiver and the voice; Kes without the suit (§3.0); cold beats; the chain run; a title shortlist (§14.5).
- **v3.2:** the owner's picks are written in: the five creatures (§5.1), the Lure with Kes's pod tag (§14.3), the title Huskfall (§14.5), checkpoints about 20–45 s apart, the suit shed in minute two.
- **v3.3:** checkpoints right before each danger, like Inside (most deaths cost 5–15 s); no timing window shorter than the §4.6 minimums (v3.2's Stilt-and-Glassbloom room left 0.3 s); the camera's handheld feel (§3.3).

**Plain answers to the owner's questions (2026-12-05):**

- *Pre-rendered movies?* Short films rendered in Blender ahead of time and played like videos between levels (v2 planned some, such as the crash). We make none: every story moment happens in the game itself.
- *"Level 1 opens in the pod"?* The game starts with Kes waking in his smoking escape pod and you have control at once, with no intro film. Level 1 (Step 12) replaces the test map as the start of the game; until then, Step 4d re-grades the test map so it already looks like this.
- *"Chapter 1 ends in play"?* The chapter ends while you still control Kes (he walks on into the dark, the picture fades), with no film and no "Level complete" screen.
- *Checkpoints: a few seconds back, or real saves?* (v3.3, the owner: "5–10 s is fine, like Inside") Like Inside: a checkpoint right before each danger, so most deaths cost 5–15 s of play; a multi-step puzzle room restarts from its start, with the puzzle reset (up to about 45 s). The checkpoint is a hand-placed save at the start of each challenge, not a rewind of your last few seconds, so you redo the whole jump, trap run or chase stage, never just its last step. Getting back in takes under 1.5 s, and you never re-walk an empty stretch or re-watch a scene.
- *Only left and right, or also in and out like Little Nightmares?* Left and right, like Inside and Limbo, for the whole game (decided 2026-12-04, §14.1 item 8). Paths can look as if they curve into the distance, and at marked spots Kes steps into a doorway, a locker or a vent (§4.4), but you never walk freely in depth. Little Nightmares lets you, and its jumps are hard to judge because of it, worse on a phone.
- *Only a 0.2 s gap to get through?* No, and you were right to flag it: v3.2's room with both the Stilt and Glassbloom left 0.3 s by mistake. v3.3 sets minimum windows (§4.6): a gap you must use is at least 1 s on Normal, most are 1.5–3 s, and threats repeat on a steady rhythm so you can watch a cycle first. The 0.2–0.3 s in §4.3 is choreography, not a window: in a chase, a door is scripted to slam just behind Kes when you play it right, so it feels close.
- *Are checkpoints scripted?* Yes: a level designer places each one by hand at the start of a challenge. They are invisible and never on a timer.
- *Does he wear the space suit all game?* No (§3.0). He wakes in a damaged suit too big for him; within two minutes the cracked helmet loses its seal, the air outside turns out to be breathable, and he pulls the helmet off and climbs out of the heavy shell. For the rest of the game he is a bare-headed boy in the suit's padded inner layer.
- *Will it look exactly like Inside, as if I'm playing it?* It will feel like the same family of games: dark, cold and foggy, with real light and materials, a small figure in huge spaces, and almost nothing on screen. It won't be a copy, and it shouldn't be:
  - copying another game's look exactly is a legal risk and makes a game read as a knock-off; reviewers and awards reward a look of its own;
  - it is built differently. Inside is real-time 3D (Unity, a team of about 40, six years). We build every set in 3D in Blender and render it into layers that the phone draws with fog, light shafts and rim light (the approved Step 3 proof). Side-on, on a phone, that gets very close to the mood. The differences: lights in a set are baked (only the engine's lights, fog and shafts move), the camera can't swing around in 3D, and the characters are rendered clips. Gemini's "the exact same 3D look" overstates it;
  - our own look: Kepler's cold crystal light, rusted colony steel, wet rock and fog (Art Bible v2).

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
| P2 | **The world kills, fairly** | One hit kills. Every threat telegraphs by sight and sound; deaths are fair; back in under 1.5 s, just before the danger (§2). A hard room costs 2–4 deaths (§4.6). | Every death type has a telegraph ≥ 0.5 s (traps) or ≥ 0.6 s (creatures); every window meets §4.6; time lost per death usually 5–15 s, never over about 45 s. |
| P3 | **Hands on the world** | Progress by changing the world: carry, push, pull, throw, power, light, lure. Heavy things and the world's machines are the only weapons. | Every level has ≥ 4 puzzle beats; the skip-bot proves none can be bypassed. |
| P4 | **Outwit, don't fight** | Each creature has one rule you could explain in a sentence, like a YouTube guide ("it feels the floor: get off the floor"); you learn it, then use it against it. | After one encounter a tester states the rule in one sentence, and finds a way past it and a way to end it without text. |
| P5 | **Told without words** | World moments and the environment carry the story. No dialogue boxes; ORRIN gives only the stuck hint (a setting); radio voices are rare and subtitled. | No text on screen in play except subtitles and the stuck hint. |
| P6 | **Premium look and sound** | Art Bible v2 (cold, grounded, real 2.5D sets), 90% silence, heavy foley, read at a glance on a phone. | Grayscale and phone-size reviews per level (Art Bible §7). |

Respect the player (fair checkpoints, autosave, accessibility, no dark patterns) stays as a rule for every pillar.

**Story changes** (override spec §2 where they disagree):

- **Kes Arden is a boy of about eleven.** All game he seems to be the only survivor of the *Lantern*'s crash; the twist shows he never was aboard (§14.3). The crew's fate stays open in Chapter 1.
- He doesn't speak in play, except one word: the "Hello?" he says into the pod's radio in the first minute (§11), which the twist brings back (§14.3).
- The tone is dark, quiet and sad, not witty. The rest of the cast and the five worlds stay; each later chapter's story is re-told for a boy and a wordless game when that chapter is designed.
- **Rating:** a child who can die on screen moves the target from E10+ / PEGI 7 to about Teen / PEGI 12–16. Deaths cut to black at the moment of capture, with no blood or gore. The owner decides at release (Pass 7).

---

## 2. Structure and length

- **Chapters:** five planets, as in spec §2 (Kepler, Vulcanis, Cryos-9, Aether-V, Obsidian Core). Chapter 1 (Kepler) is the free demo.
- **Levels:** 4 per chapter, the last ending in a set piece (no boss fight). **15–25 minutes** on a first play, Normal. Chapter ≈ 75–100 min; the game ≈ 7–8 h, ≈ 10 h with secrets.
- **One continuous journey:** Kes walks out of one set into the next, with no menus or loading screens between levels. No two rooms look alike: about 15–20 modular kits are remixed per room, each room with its own light, fog and one hero prop (Art Bible v2).
- **Sections:** a level is 6–10 sections. Each section is one set (one to four screens wide) with one idea: a traversal beat, a puzzle, a creature, a trap run, or a set piece.
- **Pacing per level:** quiet arrival → learn the new thing safely → use it under pressure → a set piece → a breath (vista, world moment) → the next idea. At least one world moment per level; never two chases back to back without a breath.
- **Checkpoints** (hand-placed and invisible, spec §0.8; v3.3, like Inside): one right before each danger (a jump over a trap, a trap run, a creature encounter, each stage of a chase), one at the start of each puzzle room, and one after every world moment and story beat. A death sends Kes back to the start of that challenge with everything in it reset (creatures, objects, doors, timers). Most deaths cost 5–15 s of play; a multi-step puzzle room is redone from step one (up to about 45 s); you never re-walk an empty stretch or re-watch a scene. Back in control in under 1.5 s. Each checkpoint autosaves and shows the small save icon. Story difficulty adds one in the middle of long rooms.

---

## 3. Kes: who he is, moves, controls, camera

### 3.0 Kes

- **A boy of about eleven**, male, about 5.5–6 heads tall, a child's build.
- **The first two minutes (Level 1, the pod):** he wakes in a damaged child's pressure suit a little too big for him: a rounded helmet with a cracked visor, a heavy outer shell, a small back pack. The visor's seal fails with a hiss. The air outside is cold, damp and breathable. He pulls the helmet off and wriggles out of the shell, which is pinned in the crushed cradle, and leaves both in the pod.
- **The rest of the game (about 98%):** a bare-headed boy with dark, untidy hair, in the suit's padded inner layer: a quilted liner a size too big (the approved dusk colours, §14.1 item 4), sleeves rolled and cinched with straps, the suit's heavy boots, mud to the knees. Two things make him Kes at a glance:
  - **the neck ring:** the steel collar the helmet locked onto stays bolted to the liner around his neck, a thin, worn ring that catches the light;
  - **the receiver:** the pod's handheld radio, clipped to his chest, its short antenna bent. The voice comes through it (§11).
- **ORRIN** moves from the visor to the liner's wrist cuff: a dim teal line that flickers at story moments and gives the stuck hint (§6.2).
- **His face** is simple but present (eyes and brows read in close world-moment shots), never a blank mask.
- **Not borrowed:** no single bright garment (such as a red shirt or a yellow raincoat), no hood, no glowing eyes.
- His size is a mechanic: he fits crawlspaces, vents, lockers and the gaps under beds and machines that adults and big creatures can't; heavy things are heavy for him (strain).
- **In the simulation nothing changes:** Kes keeps his 104 u collider and every Step 4 number. The world is drawn at a child's scale instead: 1 m = 74 u (Kes ≈ 1.4 m), so adult-made things (doors, railings, crates, machines) are drawn about 1.3× bigger than before and the world feels big around him.
- **The rig (Step 5):** one boy rig. The helmet and the outer shell are separate meshes on the same armature, shown only in the pod, so the opening needs no second rig.

### 3.1 Moves (replaces spec §4.1; tile = 64 u, Kes is 104 u tall, 1 m = 74 u)

| Move | How | Numbers (baseline) | Notes |
| --- | --- | --- | --- |
| Tiptoe (v3.4) | A tiny drag or a little stick | 60 u/s at 20% of the stick, rising to walk at 45% | Quiet. The stick's distance sets the pace (analog). |
| Walk | Stick part-way (touch and pad); hold Walk (Q) on keyboard | 140 u/s, from 45% to 60% of the stick | Quiet. |
| Run | Stick fully (from 85%), keyboard default | 330 u/s; 0 → run 0.15 s; stop 0.13 s; reversing at speed plays a 0.12 s skid | Noise radius 300 u. |
| Jump | Jump | Fixed arc, apex 72 u at every planet; running jump clears 2 tiles at 1.0 g, 3 on Kepler | No variable height, no double jump. Air steering ±35%; pulling back brakes by 50% (v3.4). Coyote 90 ms, buffer 150 ms (v3.4). |
| Vault | Run into an obstacle up to 1 tile tall | 0.35 s | Below 0.75 tile Kes steps up. |
| Ledge grab and climb | Automatic when the hands pass an edge Kes faces; Up, Jump or pushing toward the wall climbs (v3.4), Down drops | Edges up to 3 tiles above the ground; climb 0.55 s (a scramble with a knee brace); shimmy 70 u/s | Walls of 4 tiles or more need a crate, ladder, roots, rope or lift. |
| Lower to hang (v3.4) | Down at the edge of solid ground | 0.4 s, he turns and lowers himself to hang | Held Down doesn't let go; press Down again to drop. |
| Hard landing / fall death | Falling | Up to 4 tiles: clean. 4–7: hard landing (0.5 s down, knees buckle, a hand braces). Over 7 at 1.0 g (12 on Kepler): death | By impact speed. Loud: 500 u. |
| Crouch and crawl (v3.4: automatic) | Walk into a low gap; he stands when there is room | 100 u/s; height 56 u (fits 1-tile gaps) | Silent. No button crouches. |
| **Slide** (was the roll) | Run into a low gap (v3.4) | 0.45 s, about 200 u, ends crouched; under 48 u gaps | No cooldown, no invulnerability. Loud on metal. |
| Sneak (v3.4, a level zone) | Automatic in a `sneak` zone near danger | Capped at 80 u/s, hunched; stopped behind low cover (12–64 u ahead) he ducks; Grab against it tucks him lower | Quiet. The zones go around the creatures (Step 7). |
| Wade (v3.4, a level zone) | Automatic in a `wade` zone (shallow water, mud) | Half speed, high steps | |
| Slip (v3.4, a level zone) | Automatic on a steep slope in a `slip` zone | Slides down at 300 u/s (220 on gentle slopes); dragging back digs in (×0.45), forward speeds up (×1.45) | |
| Hide | Step into a hiding spot (a locker, under a bed, a vent mouth) at a scripted spot | 0.4 s in or out | One of the depth moves (§4.4). Inside, Kes holds still and breathes quietly. |
| Climb | Up/Down on ladders, roots, chains, ropes | Up 120 u/s, down 180 u/s; Jump leaps off sideways | In the air he catches one only while Grab, Up or Down is held, else he falls past (v3.4). Down + Jump lets go with no leap. |
| Drop through (our addition, not Inside's) | Down alone on a thin floor | | |
| Push and pull | Walk into a crate to push; hold Grab to pull | Light 90 u/s, heavy 55 u/s; heavy ones take a 1.2–1.8 s strain first (Kes trembles and digs in) | No jumping while gripping. Dragging is loud (400 u). |
| Carry and throw | Grab at a small object (power cell, glow crystal, canister, scrap) | Pick up 0.35 s; carry-run 230 u/s; jump height 60% | Grab again puts it down; letting go while moving throws it (about 420 u arc). The slide drops it. |
| Use | Grab at a lever, valve, door, terminal | Lever 0.6 s; ORRIN terminal: hold 2 s | The thing glints faintly when Kes can use it (§8.3). |

### 3.2 Controls

**v3.4 (Step 4e part 2; the owner, 2026-12-06: "just use exact controls as Inside's gestures, and the same crouch
mechanic"):** one control scheme, Inside's. There are no options to pick. The plan, with Gemini's corrections, is
`docs/CONTROLS_PLAN.md`; Kes's automatic moves are in §3.1.

| Action | Touch | Controller | Keyboard |
| --- | --- | --- | --- |
| Move (how far: tiptoe, walk, run) | Drag anywhere | Left stick | A/D run; hold Q to walk |
| Jump | Flick up with the moving thumb; tap or flick up with the other thumb | A | Space |
| Grab, push, pull, use (hold) | Rest and hold with the other thumb; lift to let go | Hold X | Hold E |
| Climb up or down | Drag up or down | Up/Down | W/S |
| Catch a ladder in the air | Hold with the other thumb, or drag up or down | Hold X, or Up/Down | Hold E, or W/S |
| Let go of a ladder | Flick down with the other thumb (Down + Jump), or drag down | Down + A | S + Space |
| Lower off a ledge to hang | Drag down, or flick down with the other thumb, at the edge | Down | S |
| Drop through a thin floor | Drag down | Down | S |
| Crouch, crawl, sneak, duck | Nothing: Kes does it himself (§3.1) | Nothing | Nothing |
| Pause | The pause icon | Start | Esc |

Rebinding stays for keyboard and controller. The Fire, Roll and aim inputs went in Step 4c; the Extended style, the
Run and Crouch actions, the Buttons mode and its layout editor went in Step 4e part 2.

**Touch, as built (Step 4e part 2; numbers in DECISIONS, to tune on the owner's phone):**

- The whole screen is one zone, with only the pause icon on it. Either thumb works anywhere.
- **The moving thumb** is the finger that travels 10 px. Its stick starts where it lands and trails it (by at
  most 40 px), so turning around is quick. The drag's length sets the pace, with no curve of its own: 8 px
  tiptoes, 16–26 px walks, 36 px runs (the owner's first phone test, 2026-12-10: running took too long a drag).
  It sends Up or Down only when dragged more up or down than sideways, so running never crouches or climbs by
  accident; a running thumb that drifts up or down still runs at full speed. A flick up (28 px within 120 ms, more up than sideways) jumps,
  except at a ladder, where it climbs unless the thumb points sideways.
- **The other thumb** is a finger that lands while the moving thumb is down, or one that rests still for 220 ms
  first. A tap (lifted within 220 ms and 16 px) or a flick up jumps; a hold grabs until the lift; a flick down
  sends one Down (with Jump on a ladder, so Kes lets go; on a thin floor it does nothing, so the other thumb never
  drops him through).
- A tap with one finger alone does nothing; a third finger is ignored; a cancelled touch lets go with no gesture.

### 3.3 Camera

- **Distance** (Step 4d test on the owner's phone): 1.3×, 1.6× and 2.0×, so Kes is about 12%, 15% or 19% of the screen height (he is about 10% at 1.0×). The pick becomes the base zoom, and the sets and clips are baked at that size (2.0× needs the sets baked at twice the size). In the Inside store screenshots the owner sent, the boy is small, roughly a tenth of the picture's height, nearest the 1.3× option. **Picked (2026-12-06; the owner asked Claude to choose for the Inside look): 1.3×**, so he sits near the centre like the boy in Inside. 1.6× is the fallback if he reads too small on a phone.
- **Framing (v3.4):** 60% of the view ahead of Kes (he sits 40% across from the side behind him), Inside's window; the walk line sits low (about 70% down the screen). Turning around glides the frame across in 0.8 s, eased in and out.
- **Depth:** paths look as if they curve into the depth (set art, rails), but play stays on one plane; scripted spots step in and out (§4.4). Inside's 3D pivot around corners can't be done on one play plane; push-ins, pull-backs and set art stand in for it.
- **Camera zones** per section (level data): follow, locked, a slow rail along a vista, a room (pulls the frame halfway toward the room's centre, so Kes and the puzzle share the shot), and a zoom on any of them: push in for narrow rooms, pull back at cliff edges and for scale or a world moment (for example 0.8×). Zoom changes ease in and out over about 2 s. Takeovers for world moments come with the sets.
- **Threat framing (v3.4):** a creature near enough to be simulated pulls the frame toward the midpoint between it and Kes, so he is on one side and it on the other: a quarter of the way for one that hasn't noticed him, halfway for one chasing him, capped at 18% of the view. A chase also pulls the camera back (×0.84: 1.6× becomes about 1.35×), so the pursuer stays in view.
- **Falls (v3.4):** fast falls look ahead downward; over a drop deeper than 5 tiles the frame pans down faster than he falls until the floor shows above the bottom edge, so he sees where he lands. Jumping across a gap never dips the frame.
- **Shake (v3.4)** only on physical impacts (a hard landing, a deadly fall, and later a crate drop, the Winch's hook slam, collapses), small and short, capped by the Shake setting. No constant shake; a non-lethal hazard hit doesn't shake.
- **Feel** (v3.3, the owner's note; built in Step 4d; made elastic in v3.4 from the owner's screenshots of Inside): like Inside, the camera is never perfectly still, as if someone were holding it, and it moves like a heavy lens on a rubber band:
  - a slow handheld drift of a few pixels over 4–8 s, even when Kes stands idle;
  - a deadzone: tiny steps (lining up a jump) leave the frame still;
  - starting to run, the frame hesitates about a quarter of a second, lets him pull ahead, then glides to match his pace;
  - stopping, the frame drifts on a little (about 20 u from a run) and settles back, never snapping;
  - a landing is never run past;
  - slow push-ins and pull-backs at story moments.
  
  The Shake setting scales drift and shake, and Reduce motion turns both off.

---

## 4. Predators and stealth (replaces spec §4.2, §4.3, §4.7)

### 4.1 How creatures notice Kes

Each creature reacts to **one** thing, and the level teaches it safely before it matters. The picked set (§5.1):

| Threat | What it reacts to | What keeps you safe |
| --- | --- | --- |
| The Stilt | Tremors in the floor it stands on: running, landing, dragging, a dropped weight. Walking and crouching make small tremors it feels only within about 2 m; standing still makes none | Get off its floor (hang from a pipe or ledge, climb a chain, stand on a crate); freeze; crouch-walk at a distance |
| Glassbloom | Not a sense: anything that stands still in its spore cloud | Keep moving; stop only outside the clouds; steam clears a cloud for a few seconds |
| The Sampler | Its light: anything that moves in its beam | Stay out of the beam; once it locks on, get under cover within 1.0 s |
| The Moored | Sight, out to the length of its hose | Stay beyond the hose; pass while it is pulled back |
| The Winch | Sight and noise, across a whole set | Spaces it can't fit (vents, crawlspaces); its 2 s hook window |

### 4.2 States

- **Patrol:** the routine.
- **Suspicious:** the creature freezes, its head snaps toward the cue, 1.0–1.5 s. Kes can still slip away.
- **Alert:** its own tell flares (a lamp swings round, a jaw clicks, gears grind), with a sound sting. No "!" icons.
- **Pursuit:** frantic; it skids on turns.
- **Searching** (6 s), then back to patrol.

### 4.3 Chases and near misses

- Pursuers run at 95–100% of Kes's run, with a lunge at the end. Kes stays ahead only with clean play; a stumble costs him.
- Doors, hatches and barriers close 0.2–0.3 s ahead of the pursuer. This is choreography, not a window: the door is scripted to slam just behind Kes when he is on time, so a clean run feels close.
- A near miss (escaping within 0.3 s) plays a close-call animation and a breath. Being 0.1 s late is a catch at the ankle: still a death, but the animation shows how close it was.
- Within 2–3 m the ambience mutes and Kes's breathing rises; a heartbeat plays only in chases.
- A chase is 2–4 stages of 15–30 s, with one checkpoint at the start of each stage (§2).

### 4.4 Depth moves and hiding (§14.1 item 8)

- Kes steps into the depth only at scripted spots: a doorway, a locker, under a bed, a vent mouth, behind a machine. A faint glint marks them the first time.
- Hiding works against sight (the Sampler, the Winch). It doesn't work against the Stilt if the hiding spot stands on its floor (it feels him climb in), and Glassbloom's spores drift into hiding spots, so nobody hides long in a cloud.
- No free movement in depth. Built in Step 7.

### 4.5 Death and restart (replaces spec §4.3)

| Rule | Value |
| --- | --- |
| Damage | None: anything that touches Kes with harm kills him. No bars, no healing. |
| Death | About 0.8 s for the cause (fall, crush, burst, burn, electric, drown, encased, caught), cut to black at the moment of capture; a 45 ms hit-stop and edge darkening on the lethal impact. |
| Restart | Back in control in under 1.5 s, at the checkpoint just before the challenge he died in (§2), with everything in it reset: creatures, objects, doors, timers. No "Game Over". |
| Difficulty | Story: creature windows +25%, one extra checkpoint in the middle of long rooms. Normal: as designed. Hard: windows −20%. The Assist options (spec §3.4) stay, including invulnerability. |

### 4.6 Difficulty: hard but fair (v3.1)

Normal is as hard as those games: you will die, often, and every death teaches you something.

**Fair windows** (v3.3, the owner's note; Normal; Story adds 25%, Hard takes 20% off):

| Kind | Minimum | Usual |
| --- | --- | --- |
| A gap you must use (between swings, during a pull-back, while a light looks away) | 1.0 s | 1.5–3 s, on a steady rhythm you can watch first |
| Reacting once something notices Kes (from its tell to the kill) | 0.8 s, with cover within about 2 tiles | 1.0 s |
| A trap's warning (§5.2) | 0.5 s | 0.6–0.8 s |
| A creature's warning (a wind-up, a focus) | 0.6 s | 0.8–1.0 s |

Tight-feeling moments come from staging (a door that slams just behind Kes, §4.3), never from a window a player can't see. A tester who can't find a gap after three deaths is a design bug.

- **Timing:** threats and traps move in rhythms with gaps: hooks swinging on chains, a crane's sweep, a lunge and its pull-back, a hook stuck in the floor for 2 s. You read the rhythm, wait, then commit; near misses are common (§4.3).
- **Thinking:** a room takes 2–4 steps (lure the Stilt onto the grate → pull the lever → push the crate under the ledge), and it resets when you die, so you plan the whole sequence and then do it cleanly.
- **Always a way through:** every creature and trap leaves one (a gap, a vent, a timing window, a thing to drop), but you have to see it and time it. No room is luck.
- **Combinations:** a level first teaches one threat alone and safely, then mixes it with an earlier one. The Stilt makes you freeze; Glassbloom punishes freezing. In a room with both, you freeze while the Stilt pauses (1.5 s); the spores start to grey your boots, and you have 1.5 s more to reach the next safe pocket before the crust locks you at 3 s.
- **Budget:** a hard room costs 2–4 deaths; a level 10–25 on a first play, Normal. No death a tester calls unfair.
- **The owner's example, the chain run (§5.2):** heavy hooks swing on chains, each on its own delay, with gaps between them. Stop in a gap, crouch under a low swing, go when the next one passes, back off if you misjudge it.

---

## 5. Things that try to kill you

### 5.0 Names: how studios name creatures (v3.1)

- **Little Nightmares** names its creatures with plain words, mostly jobs: the Janitor, the Twin Chefs, the Lady, the Teacher, the Doctor, the Hunter, the Thin Man. v3's names (the Nannies, the Father) sat in that same lane of people and roles. That's why they read as a family, and as theirs.
- **Limbo and Inside** never name their creatures: there is no text in those games. "The spider", "the dogs" and "the Huddle" are what players and wikis call them.
- So "the" plus one plain word is normal. What sounds like AI is the opposite: invented fantasy words (a "Voidwraith", a "Gloomfang"). A creature becomes famous for what it does, not for its name.
- **Our rules:**
  - the working name is "the" plus one plain word for what it is or does;
  - no jobs or family roles;
  - never shown in the game (players give it their own name, as with "the Huddle");
  - not the name of a known game creature. A web search (2026-12-05) found no game creature called the Moored, the Winch, the Sampler or Glassbloom. Mario games have a "Stilt Guy", a cheerful enemy, which is no clash in this genre. Glassbloom is the one made-up word; "the Bloom" is the plain-word alternative.

### 5.1 The creatures (picked: Gemini's five)

Seven candidates: Gemini's five (the Stilt changed, see below) and two of mine. Each has one rule a YouTube guide could explain in a sentence, a way past it, and a way the world ends it.

**Groups:** the chapter's pursuer is always alone. The others come alone, in pairs or in small groups of 2–4, depending on the room. A growth like Glassbloom comes in clusters.

| # | Creature (from) | What it is | Alone or in groups | Its rule, as a guide would say it | How you get past it | How the world ends it | To build |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **The Stilt** (Gemini, changed) | A gaunt, pale animal on four long stilt legs, eyes covered by fused bone plates; its jointed spine lowers it close to the wet ground when it stalks | Alone or pairs; open ruins and caves | **"It feels the floor. When it's near, get off the floor or freeze."** It senses tremors through its legs. | Freeze: it stops for 1.5 s, clicks its jaw, sniffs inches from Kes and walks on. Or climb onto a crate, a pipe or a chain: off its floor, you don't exist. In a chase it skids on wet mud at sharp turns, about 1 s: time to slide under low debris. Throw scrap onto its floor to send it somewhere else. | Lure it onto a weak grate or plank (it holds a child, not the Stilt), or drop a hanging crate on it. | High: a four-legged rig and its AI |
| 2 | **Glassbloom** (Gemini) | Translucent, rib-like growths hanging from damp cave ceilings, pulsing softly, letting fall pale crystal spores that drift in visible clouds | Clusters of 3–8 on a ceiling; dark caves and cellars | **"Don't stand still under it."** Stand still in a spore cloud and after 1.5 s the spores grey his boots and crackle (the warning); at 3 s a crust locks him in place. | Keep moving; stop only in the safe pockets between clouds; open a steam valve to clear a cloud for a few seconds; a carried glow crystal shows where the clouds are. | Never killed; steam or heat clears it for a while. | Low: growths, particles and a crust effect, no rig |
| 3 | **The Sampler** (Gemini) | A heavy, oil-streaked crane arm on a ceiling rail, a warm halogen lamp for an eye, hydraulic pincers and a drill: the colony's old specimen machine, still taking samples | Alone, one per corridor (two on parallel rails later) | **"Stay out of its light. If it catches you, you have under a second to get under something."** | It sweeps a narrow beam along the corridor on a rhythm: move while it looks away. When the light touches Kes it whirs and focuses for 1.0 s, then slams down: slide under a steel table or into a gap, always within about 2 tiles. | Bait its pincers into exposed live cables to short it out, or cut the power to its rail. | Medium: a machine, no creature rig |
| 4 | **The Moored** (Gemini) | Old pressure suits, slack and waterlogged, the people long gone from inside (only crystal and dark behind the cracked faceplates). Each is tethered to a wall air valve by a thick hose, and the air in the hose works it. | Groups of 2–3; flooded hulls and pump rooms | **"They can only reach as far as their hose."** | Each lunge has a 0.8 s wind-up (the hose hisses and stiffens), snaps taut at the hose's length, then the air drags the suit back to its valve for 2 s: bait a lunge, then pass during the pull-back. In a row of three, time them like swinging hooks. | Shut its wall valve (the suit drops, empty), or make it lunge past a steel bollard so the hose catches and pins it short. | Medium: a simple rig; the hose bends around fixed posts, with no free rope physics |
| 5 | **The Winch** (Gemini) | A towering, hunched salvage machine of rusted steel, dragging a huge iron grappling hook on a chain that sparks across concrete | Alone: the chapter's pursuer | **"Run when the hook sticks."** It fires its hook at Kes; when it misses, the hook bites into the floor for 2 s while its gears grind. | Use the 2 s to reach a vent, a crawlspace or a lever. It smashes through wooden walls and barricades, never through steel and never into child-sized spaces. | Not in Chapter 1: you escape it. Its end belongs to the finale (§11, §14.3). | High: a big machine rig and the chase scripting |
| 6 | **The Clutch** (mine) | Crusted shells the size of a crouching child, lying in a line on cave floors and ledges; they look exactly like the rocks around them until one opens | Lines of 3–6 | **"They wake one after another. Send something through first, or outrun the wave."** When something passes, the nearest snaps after 0.8 s, then the next, like falling dominoes. | Sprint ahead of the wave; or roll or push something heavy through first: each shell snaps at it and stays shut for 5 s. | A crusher, or falling stalactites. | Low to medium: a shell with one snap clip |
| 7 | **The Moth** (mine) | A pale, heavy, moth-like thing as big as a man, wings like wet paper, living in the dark colony rooms | Alone or pairs; dark rooms | **"It goes for light. Throw your light away, and it follows the light, not you."** | Carrying a glow crystal shows the way but draws it; throw the crystal and it chases the light; cross dark rooms by memory. | Lure it into a lit trap (a crusher under a lamp, a live floor). | Medium: a wing rig and flight |

**Why the Stilt changed:** Gemini's Stilt was blind, hunted by sound and had long limbs. That is the signature of Little Nightmares' Janitor (a blind, long-armed hunter that tracks by sound). Feeling the floor makes its rule new, and it turns Kes's climbing into stealth.

**How many: five for Chapter 1.** Three creatures, one hazard that grows (Glassbloom or the Clutch) and the pursuer. About 90 minutes holds five if each level brings one new threat and then mixes it with the earlier ones. For scale: Inside uses about six or seven threats across its whole game, Limbo about four. The two left over go to the bank for later chapters (each chapter designs its own, §12).

**Picked by the owner** (2026-12-05, late evening): **the Stilt, Glassbloom, the Sampler, the Moored and the Winch.** Each tests something different: where you stand, moving versus keeping still, light and reaction time, distance and rhythm, the chase. The Stilt keeps its floor sense (above), so it is not the Janitor; its freeze, its 1.5 s pause and its skid are Gemini's. **The Clutch and the Moth go to the bank** for later chapters (§12).

**Where they appear:**

| Level | New | Mixed with |
| --- | --- | --- |
| 1 | the Stilt, Glassbloom | (the Winch is only heard: a chain dragging far off) |
| 2 | the Sampler | the Stilt in the dark, Glassbloom in the cellars |
| 3 | the Moored; the Winch's first chase | the Sampler |
| 4 | none | all of them; the Winch's last chase and the finale |

**The thing in the fog:** the titan of the world moment (Art Bible §8). It never attacks and is never fought; it is the mystery.

Small dim moths and beetles scatter toward safe paths and hidden things (signposts). The cliff mites stay as ambient life only. **Level 4's finale** is a set piece built around the chosen twist (§11), not a boss fight.

### 5.2 Traps and hazards (Chapter 1 kit)

Every trap telegraphs by sight and sound (≥ 0.5 s), and the first time you meet one it shows itself on something else first (an animal, a rock, a crate), with a checkpoint just before.

| Trap | Telegraph | Result |
| --- | --- | --- |
| Crystal burst | Cracks glow, crackle, 0.6 s | Spikes erupt: death |
| Crumbling ledge | Dust and cracking when stepped on, 0.5 s | Falls away |
| Weak plank, crust or grate | Creaks under Kes; holds a child, breaks under anything heavier | The Stilt's trap |
| **Chain run** (v3.1, the owner's example) | Heavy hooks swing on chains, each on its own delay; the chain creaks at the top of each swing | Death if a hook hits. Stop in the gaps, crouch under the low swings, go when the next one passes. Each gap is open 1.5–2.5 s; the first chain swings alone so you can watch it |
| Falling stalactites | Dust trickle and a shadow, 0.7 s | Death |
| Arc emitters (Meridian pylons) | A hum rising, white-blue sparks, 0.5 s | An arc between pylons: death. Cut the power. |
| Steam valves (scalding, on a cycle) | A hiss rising, the pipe shudders, 0.5 s | Death. Time it, block it with a crate, or close the valve. (Replaces v2's laser grid.) |
| Crusher (mining press) | Hydraulic hiss and a clank, 0.6 s | Death. Crushes creatures too. |
| Rolling debris | Rumble and dust, then it comes | Death: run, slide into a gap |
| Steam vent (open) | Hiss and a white puff | A shove only; clears Glassbloom's spores for a few seconds |
| Old Meridian tripwire charges | A wire glints in light | Death; set them off from afar with thrown scrap |
| Live water | Sparks on the surface | Death; cut the power to cross |
| Rising crystal tide (chase) | Grinding and a glow below | Death: keep climbing |

### 5.3 Set pieces

- **Chases:** the Winch, a collapsing cliff, a rising tide. A chase camera keeps the danger in shot; the route reads at speed.
- **Collapses:** the set changes under you (a bridge falls, a hull section tilts).
- **World moments** (spec §7.7), wordless:
  - the controls ease and Kes slows;
  - the camera pulls wide;
  - Kes turns his head;
  - the camera eases back and a checkpoint follows.
  
  Examples: the thing in the fog, the Heartstar flickering, a dead city on the horizon, the spire's light seen far above the trees.
- **Cold beats** (2–3 in Chapter 1; v3.1, they replace the suit failures, since he has no suit): in a long dark or wet stretch Kes gets cold:
  - his breath fogs heavily, and he slows and shivers;
  - the camera goes tight;
  - he must reach warmth: a steam vent, a lit heater, a power node's glow.

---

## 6. Hands on the world (puzzles; replaces spec §5.8 details)

### 6.1 The Chapter 1 kit

| Element | Use |
| --- | --- |
| Power cell (carry) | Plug into sockets: doors, lifts, lamps, bridges, arcs and valves |
| Crates, light and heavy (push, pull) | Climb to high ledges, block steam, weigh down plates, drop on a creature, stand on to get off the Stilt's floor |
| Levers and valves | Doors, lifts, water levels, steam, trap timing |
| Cable lifts and counterweights | A crate as a counterweight lifts Kes |
| Planks, crust and weak grates | Hold a child, break under heavier things (the Stilt's trap) |
| Lamps and power | Light a dark room; cut the power to the Sampler's rail |
| Steam valves (open) | Clear Glassbloom's spores for a few seconds; warm Kes in a cold beat |
| Live cables | Bait the Sampler's pincers into them to short it out |
| Air valves and bollards | Shut a Moored suit's air (it drops); pin its hose short around a bollard |
| Glow crystal (carry) | Light in the dark; shows where Glassbloom's clouds drift |
| Cables and hanging loads | Pull a release pin to drop a bridge or a load (onto the Stilt) |
| Explosive canisters (throw or drop) | Clear blockages |
| Scrap (throw) | A tremor somewhere else (the Stilt goes there); sets off tripwires |
| Pressure plates | Held by a crate, a cell, or a creature |
| ORRIN terminals (hold 2 s) | Wake a dormant machine for a moment: swing a crane, open a hatch, start a pump |
| Ropes and chains | Hang, swing and let go across a gap, climb up or down; get off the Stilt's floor |
| Crawlspaces and vents | Only Kes fits: the escape from the Winch |

### 6.2 Rules

- At most three elements in a Chapter 1 puzzle; every element visible on the screen where it is needed (no pixel hunting).
- A puzzle is never solved by movement tricks: the skip-bot in LevelLint tries every route.
- ORRIN offers a hint after 90 s stuck (the "Hints" setting, spec §0.8): the line on Kes's wrist pulses and the next useful thing glints; never the answer at once. Otherwise there are no words.
- Heavy things are the only weapons: a dropped load, a broken plank, a crusher, a jammed grate.
- Physical objects behave the same every time (deterministic simulation), so replays and co-op stay in sync.

---

## 7. Progress and rewards (replaces spec §3.5, §4.6, §4.8–§4.10 where they disagree)

1. **Checkpoints and saves:** §2. Progress saves at every checkpoint; Continue resumes mid-level.
2. **Star Shards are silent secrets:** 4 per level, hidden off the main path (a side cave, a risky detour, a puzzle within a puzzle). No number on screen and no toast (§9.3). **Never coins** (v3.5, the owner): never in rows, never along the main path, never drawn to Kes by a magnet. Each one is part of the place it hides in (wedged in a crack, grown into rock, caught in a machine), so finding one feels like INSIDE's hidden orbs or Limbo's eggs, not a pickup trail. Finding all of a chapter's shards opens that chapter's hidden room, a short wordless scene. Chapter Select shows found/total per level.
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
- Sound captions (spec §7.5) are an accessibility setting, **off by default** (2026-12-10; the spec had them on).
  Turned on, they caption creature sounds as before.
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
- **Settings:** the essentials first, everything else under "More options" (spec §0.8 #10). New: Threat highlight (off by default: a thin red rim on creatures, Art Bible v2). Gone: aim mode, shoot mode, auto-fire, damage numbers; in v3.4 also Control style, Touch mode and the touch layout settings (one scheme, §3.2).

### 8.5 Touch controls

§3.2 (v3.4): Inside's gestures only, with no buttons on screen but the pause icon. Step 4e built Gestures and Buttons; Step 4e part 2 replaced both with Inside's controls. The owner's phone test is in `docs/DEVICES.md`.

### 8.6 Level flow

- **One continuous journey:** no title cards over play and no end cards between levels. Kes walks on into the next level.
- At the start of a chapter, a quiet chapter card (mockup `card.jpg`: letterbox bars, the planet's name, 3 s over the first shot). At the end of a chapter, Kes walks on, the picture fades, and the chapter's card shows its name only.
- **Death:** §4.5. No "Game Over", no lives.

---

## 9. Feedback: VFX and sound

### 9.1 VFX language (Step 10 builds it; quality tiers and reduced motion as Art Bible §10)

| Event | VFX |
| --- | --- |
| Footsteps and landings | Dust puffs per surface; prints in ash and silt; a hard landing throws a dust ring and kicked pebbles |
| Slide | A dust or spark trail per surface |
| Ledge grab | Pebbles crumble from under the hands |
| Push, pull and strain | Scrape dust and drag marks under the crate; Kes's boots slip a little |
| Breath | Faint vapour from his mouth in the cold; heavy in cold beats; faster in chases |
| Power | Cables carry a travelling glow from the socket to the machine; doors and lifts vent steam |
| Traps | Crystal cracks glow before a burst; arcs spark; crushers dust the floor; valves hiss |
| Creatures | Glassbloom's drifting spore clouds and the crust creeping up from the boots; the Sampler's narrow warm beam with motes in it; the Moored's hoses hissing and stiffening; the Winch's chain sparking on concrete |
| Explosions | Crystal shatter, sparks, smoke and a light flash (respects the Flashes setting) |
| Water | Ripples around feet and anything that falls in |
| Lethal impact | 45 ms hit-stop, edge darkening, cut to black |
| World | Crystal flicker and flares (built); motes only inside light shafts; drips; fog wisps around Kes's feet; the wreck's smoke; turbines and beacons far off |

No muzzle flashes, bolts, hit flashes, damage numbers or shield effects.

### 9.2 Sound

- **About 90% silence:** wind, a sub-bass drone, room tone, drips.
- **Music** only at world moments, at vistas, and after a chase you survived (a distant, original melody); never during play otherwise (spec §0.8 #11; §14.1 item 5).
- **Heavy foley:** boot scuffs per surface, his breathing, cloth and strap creaks, Kes's small effort sounds when he strains or climbs, a hum rising before a discharge, and silence just before a trap snaps.
- **Tension:** ambience mutes near a creature, breathing rises, a heartbeat only in chases.
- **The voice:** the receiver's crackle and the child's voice, always the same words, faint and close.
- Every VFX event has a sound. Built in Step 10.

### 9.3 Star Shard pickup

No burst, no chime, no toast. The shard rests in its hiding place, half held by it (a crack, roots, a machine's housing), glinting and humming faintly (you can hear it nearby); it never floats in the open or spins (v3.5). Kes reaches for it (0.6 s); it dissolves into light that runs up his arm to the wrist cuff; one low, soft chord; ORRIN's line on the cuff flickers once. That's all.

---

## 10. Animation: the custom rig

### 10.1 Options

**2026-12-11: the owner switched to option B** (real-time 3D with Three.js, replacing Phaser for the world; the simulation stays). How, and the new steps 5R1–5R5: `docs/RENDER_3D_PLAN.md` (approved 2026-12-11; 5R1, the 3D spike, done). The table and text below are the original choice of option A.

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

### 10.2 Kes's clip list (first set, about 820 frames)

| Group | Clips (frames at 24 fps) |
| --- | --- |
| Idle | idle (48, breathing), idle look-around (72, wary), idle at an edge (48), crouch idle (24), hold breath (24) |
| Locomotion | walk (24), run (16; was 18, Step 5a), run start (6), stop (10), skid turn (8), crouch walk (20), sneak (24), look-back run (18), stumble and recover (16), limp (24) |
| Air | jump take-off (4), rise (6), apex (6), fall loop (8), land soft (6), land hard (14) |
| Ledges | grab (4), hang (24), shimmy (16), scramble up (16), vault (8), drop (4) |
| Climb | ladder, root or rope up and down (16), rope swing (16), jump off (6) |
| Hands | push (24), pull (24), strain (30), pick up (8), carry idle (24), carry walk (24), carry run (18), throw (10), put down (8), lever (14), terminal (48), valve wheel (16) |
| Slide and hide | slide (10), hide in (10), hidden idle (24), hide out (10), crawl (20) |
| Close calls and deaths | near miss (12); deaths: fall (20), crush (12), burst (16), burn (16), electric (24), drown (24), encased (30), caught (by the creature's clip, ends in a cut to black) |
| Story | reach for a shard (14), look up at the titan (48), listen to the receiver (36); in the pod only, with the suit meshes: wake (48), "Hello?" into the handset (24), pull off the helmet (30), climb out of the shell (40) |

**Events** baked in the atlas metadata: `footstep_L`, `footstep_R`, `hand_grab`, `scuff`, `land_impact`, `strain_peak`. They drive sounds, prints and VFX.

### 10.3 In the engine

- An animation controller per character: a state machine over clips, short crossfades (2–3 frames), playback speed matched to movement.
- The simulation stays the truth: clips never move Kes; their timing matches the simulation's moves (a climb lasts 0.55 s in both).
- Creatures the same way: the five picked in §5.1 (each built in the step that brings it).

---

## 11. Chapter 1: Kepler-186f (replaces spec §3.1–§3.2 for Kepler)

With the owner's picks: the §5.1 five and the Lure with Kes's pod tag (§14.3).

| Level | Name | Length | What happens |
| --- | --- | --- | --- |
| 1 | **First Light** | 18–22 min | The pod and the suit; the receiver and the voice; the cliffs; the Stilt; the chain run under the dead gate; the fog; Glassbloom in the cracks (detail below). |
| 2 | **Glasswood** | 20–24 min | The Meridian survey colony the crystal forest has grown through. Inside: the Sampler in the old labs, empty pods shaped like his with stamped tags, Glassbloom in the flooded cellars, the first Echo, a rising-tide escape. Outside: the Stilt again, now in the dark. The spire's light blinks above the trees. |
| 3 | **Wreckfall** | 22–25 min | The *Lantern* and older Meridian hulls torn open across a valley: power routing, cable lifts, carts, crushers in the cargo hold; the Moored in the flooded hull; the Sampler over the cargo rails; **the Winch** hunts Kes through the hull, and he escapes through the vents. |
| 4 | **The Spire** | 10 min + finale | Up the signal spire: every threat mixed; the Winch's last chase; the vents get smaller and all run one way; the reveal at the top: the voice's machine, the rack of tags, the empty pod with his number, the board, his own "Hello?" (§14.3). Chapter 1 ends in play, in silence. |

**Level 1, First Light, in sections** (the approved craft scene is section 3; each section starts at a checkpoint):

| # | Section (time) | Beat |
| --- | --- | --- |
| 1 | The pod (0–2 min) | Kes wakes in his smoking escape pod in a too-big pressure suit, with no film before it. The camera holds a moment on the hatch plate's stencilled number (a clue, §14.3). The pod's radio crackles: a faint child's voice, a few words through static. Kes presses the handset and says "Hello?", the only word he speaks in the game. No answer. The cracked helmet hisses; he pulls it off, breathes the cold air, wriggles out of the pinned shell, unclips the handset (the receiver) and climbs out of the crater (a ledge scramble taught by the set). |
| 2 | Crystal shelves (2–4) | Jumps and ledges; a crystal burst kills a small animal first (the trap shows itself); a crumbling ledge. |
| 3 | The cliff (4–6) | The approved frame on a rock spur (no floating island). Far off, under the wind, a heavy chain drags across stone (the Winch, never seen here). |
| 4 | The cargo pod (6–9) | The Stilt. Kes meets it safely first: it passes under a ledge he hangs from, feeling the floor. Then on the ground: freeze, or get off the floor onto crates and pipes; a weak grate holds him and breaks under it. |
| 5 | Dead gate (9–12) | The survey gate has no power: carry a power cell from the wreck to the socket across the Stilt's ground, crate to pipe to crate; under the gate, the chain run. The voice again, the same words, the same crackle. |
| 6 | The fog (12–14) | Wordless world moment: Kes slows, the camera pulls wide, the titan crosses the fog. A long descent by roots. |
| 7 | The cracks (14–17) | Darkness; a glow crystal shows Glassbloom's drifting clouds; keep moving; a steam valve clears a cloud; a cold beat; then one room with Glassbloom and the Stilt together. |
| 8 | The fall (17–20) | The cliff path collapses: a chase by falling rock; a leap to the colony fence. Far above the trees, a thin spire with a slow blinking light; the receiver crackles with the voice. Kes walks on toward it. |

**Grounded sets:** the slice's floating island becomes a rock spur (Step 4d). **Secrets in Level 1:** four Star Shards (a side cave under the catwalk, the end of a risky ledge, inside the survey gate's hut, behind the crashed pod). Echo 1 is in Level 2.

---

## 12. Later chapters (how the old plan maps in)

| Chapter | Story gadget (a tool, never a weapon) | Dangers | Set pieces |
| --- | --- | --- | --- |
| Vulcanis | **Grapple** (zip to anchors; swings later) | Meridian work camps (human patrols to avoid), geysers, collapsing magma bridges | Work-camp stealth, the rising-lava chase, the Solar Leviathan as a set piece |
| Cryos-9 | **Thermal cutter** (melt ice walls, heat doors) | Ice floors, freezing water, fog | Station Halcyon infiltration, Rusk's machine as a chase |
| Aether-V | **Lattice boots** (short magnetic steps in wind and light) | Wind, light beams | The Choir Stairs climb, the Aether Archon (grounded equivalents of floating stones, §14.1 item 3) |
| Obsidian Core | **ORRIN's light** (powers Aurai machines) | Polarity zones, zero-G chambers | The prison spire, the Hollow Crown |

Each chapter's creatures are designed with that chapter, by the §5.0 and §5.1 rules, with no fights; the two Chapter 1 candidates not picked go to that bank first. The story is re-told for a boy and a wordless game, around the twist the owner picks.

---

## 13. What it means for the code (Part IV)

- **Simulation (src/core):**
  - **goes:** the fighting code (projectiles, raycast shots, weapons and heat), HP, shield and healing (Step 4c);
  - **arrives:**
    - one-hit deaths with the quick restart (Step 4c);
    - the slide (Step 4c);
    - pushable and carryable bodies (Step 6);
    - creature senses (floor tremor, stillness, light beams, hose reach, sight) and the AI states (Step 7);
    - hiding spots (Step 7);
    - traps as timed or sensor machines (Step 8);
    - room checkpoints and the room reset (Step 8).
  
  Still deterministic at 60 Hz; golden replays re-recorded when moves change.
- **Input:** the Shoot bit (`1 << 2`) and AimManual stay unused so the replay layout keeps its meaning. One control scheme (v3.4): the Control style and Touch mode settings of Step 4e are gone. The analog stick's distance reaches the simulation as the move axis (tiptoe, walk, run).
- **Simulation (v3.4):** analog pace, automatic crouch, crawl and slide into low gaps, lowering to hang, the air catch of ladders only with Grab, Up or Down, the air brake, and the `sneak`, `wade` and `slip` zones (LevelLint checks them); a `camera_room` zone for the camera.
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
| 4 | Kes's suit: the dusk colours, matte, nothing white or gold | Stands, on the boy's liner (v3.1) |
| 5 | Music mostly ambience and drones | Stands, stricter (§9.2) |
| 6 | ORRIN talks less | Stronger: only the stuck hint (P5) |
| 7 | A story twist of our own, three options | Stands: §14.3 (new options in v3.1) |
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
| 7 | **Controls:** Standard by default, Extended as an option; touch Gestures by default, Buttons as an option. v3.4 (2026-12-06): Inside's controls alone | §3.2; Step 4e, Step 4e part 2 |
| 8 | **Look:** Art Bible v2 now; the Kepler slice re-graded in Step 4d | Art Bible v2; Step 4d |
| 9 | **Camera:** compare 1.3×, 1.6× and 2.0× on the owner's phone at the start of Step 4d | §3.3 |
| 10 | **Name:** Cosmic Drift stays the working title; the name is locked before the store page (Step 15) | ROADMAP; v3.2: the working title is now Huskfall (§14.5) |
| 11 | **Name search:** approved (Steam, Google Play, itch.io) once there are candidates | ROADMAP "Outside sites" |
| 12 | **Effort:** 4b Extra, 4c Extra, 4d Max, 4e Extra; ultracode off | ROADMAP |
| 13 | **Kes is a boy** of about eleven, male, in the spirit of those games' child heroes, with an Inside-like look; replaces "Kes is a man" (Step 1) | §1, §3.0; Art Bible v2 §6; Step 5 |

v3.1 changes #2 (room checkpoints), #4 (three new options), #5 (the menu) and the look in #13 (Kes sheds the suit): §14.4.

### 14.3 The story twist (picked: the Lure, with Kes's own pod tag)

**Picked by the owner** (2026-12-05, late evening, through Gemini's prompt): the Lure with Kes's pod tag. I had advised against the tag, because a tag can over-explain and needs fair clues; this is how it reads with no words and with clues from minute one. B (the Rescue) and v3's options are dropped.

**What makes a twist work in this genre** (the bar it has to meet):

1. It can be shown in one wordless scene.
2. It changes the meaning of something you did all game. Inside's ending works because it turns its own main mechanic around.
3. Its clues are there from the first minutes but only make sense on a replay.

**What you believe all game:** Kes survived a crash. He wakes in a smoking escape pod, and a faint child's voice on its radio leads him toward the spire, where someone must be alive.

**The reveal** (Level 4, in play, no words):

1. The top of the spire is empty. An old Custodian machine plays a 3-second recording of a child's voice on a loop, to draw survivors into the rows of cold pods around the room. Every vent Kes escaped through opens into this room.
2. Beside the machine hangs a rack of stamped metal tags, one per pod. One pod is empty and open, the same shape as Kes's escape pod. Its tag carries the number stencilled on his pod's hatch, which the game showed close up in minute one. Above it, a worn board has a strip for every room he crossed, each one marked.
3. The loop clicks off, then plays a new recording: Kes's own "Hello?" from the pod.
4. Kes lets the receiver fall and climbs out into the dark as the spire sends his voice into the night. Silence; the picture fades.

**What it means (never said):** there was no rescue, and maybe no crash. Kes came from this room. The facility sent him through its rooms to test its defences (the creatures and the traps), then drew him back with the voice. Players work it out from the tag, the empty pod and the board.

**Fair clues in Chapter 1:**

- **Minute one:** the camera holds on the pod's hatch plate (a stencilled number). The pod's inside is a padded cold cradle, not a seat with controls, and there is no ship debris near it: the *Lantern*'s wreck lies far across the valley (Level 3).
- **The voice:** the same words and crackle every time; it never reacts and never gets closer.
- **Pods like his:** empty pods of the same shape turn up along the way (the colony labs, the Sampler's chutes), each with a stamped tag; their numbers run close to Kes's.
- **The course:** each room's door frame carries a small stencilled mark, the same marks as on the board.
- **The pull:** small arrows at vent mouths all point the same way; the Moored wear receivers that crackle with the same voice; a child's shoe and a toy lie in the vents.

**What it changes later:** who built the facility, and why it tests children against its defences, becomes the main thread. Kes was never aboard the *Lantern*: the spire's signal brought that ship down too, a thread for later. The later chapters and the cast are re-planned around this as each chapter is designed (§12).

### 14.4 Decisions of 2026-12-05 evening (v3.1)

From the owner's review of v3 and a Gemini review (20 screenshots: the creatures, checkpoints, the twist, the suit, the look and a title).

| # | Decision | State | Where |
| --- | --- | --- | --- |
| 1 | **Room checkpoints:** at the start of each room, puzzle, trap run or chase stage; a death resets the room; usually 20–45 s of play (v3.2: Gemini's 20–45 s), never over about 60 s; back in under 1.5 s (replaces "5–10 s back"). **v3.3** (the owner, that night): like Inside, a checkpoint right before each danger; most deaths cost 5–15 s, a puzzle room restarts from its start | Applied (the owner's note) | §2, §4.5 |
| 2 | **Difficulty like those games:** timing and thinking, deaths expected, always a way through | Applied (the owner's note) | §4.6, the chain run in §5.2 |
| 3 | **The Follower, the Hands, the Nannies and the Father are cut** | Applied (the owner's note) | §5.1 |
| 4 | **The creature menu:** seven candidates, pick five | **Picked** (late evening): the Stilt, Glassbloom, the Sampler, the Moored, the Winch; the Clutch and the Moth to the bank | §5.1 |
| 5 | **Naming:** "the" plus a plain word; no jobs or family; never shown in the game | Applied | §5.0 |
| 6 | **Story twist:** Thirty Years and v3's other two dropped; three new options | **Picked** (late evening): the Lure with Kes's own pod tag | §14.3 |
| 7 | **Kes sheds the helmet and shell in the first two minutes;** the liner, the neck ring and the receiver; ORRIN on the wrist; cold beats replace suit failures | Applied; confirmed by the owner (late evening) | §3.0, §5.3, Art Bible v2.1 §6 |
| 8 | **The title:** a shortlist | **Picked** (late evening): Huskfall, the working title; locked at Step 15 | §14.5 |
| 9 | **The look:** the same family of games, never a copy | Answered; v3.2 adds the one-key-light rule | §0, Art Bible v2.2 §3 |
| 10 | **The owner's picks** (late evening, through Gemini's prompt and five more screenshots): rows 1, 4, 6, 7 and 8 | **Step 4b approved;** Step 4c next | ROADMAP |

### 14.5 The title (picked: Huskfall)

**Picked by the owner** (2026-12-05, late evening): **Huskfall** is the game's working title from now on. A husk is an empty shell: the suit Kes leaves behind, the empty Moored, the empty pod in the spire.

- A web search (2026-12-05) found no game by that name; a 2017 horror game on Steam is called *Husk*. The name is locked at Step 15 after a direct check of Steam, Google Play and itch.io.
- The docs say Huskfall. The repository, package name, code names, save keys and settings keys stay `cosmic-drift` and `cd`: renaming them would break saves and settings. The title screen changes with Step 9 (UI), the app's name with the store page (Step 15).
- Dropped: Small Voice, and Cosmic Drift as the game's name.

---

*v2 (2026-12-04, Step 3b), v3, v3.1 and v3.2 (2026-12-05, Step 4b, its patch and the owner's picks). History in git.*
