# Huskfall Art Bible (v2.4 · look B, grounded)

**Status: v2.1** (owner, 2026-12-05; GAME_DESIGN v3.1 §14.4): v2's grounded turn (look B made colder, rustier and more industrial, with no neon or lasers, and Kes as a boy), plus v2.1: Kes sheds the suit in the first two minutes, and the creatures follow the v3.1 menu; plus v2.2 (GAME_DESIGN v3.2): the five picked creatures and one key light per room (§3). Look B was locked by the owner on 2026-11-28 (style test). It replaces spec §9.1 (art bible) and §9.2 (palette tokens) by an ADR in docs/DECISIONS.md. Spec §9.3–§9.9 still apply, with the changes in §10 below. v2.3 put v2 into the style tokens (Step 4d); **v2.4** (2026-12-12, proposed with GAME_DESIGN v4) adds the detail standard (§10b).

**Target frame:** `docs/art/look-lock/look-B-v2.png`. Every asset is checked against it. The board next to it shows the colour keys and models.

**References, for feel only:** Inside (cold light, fog, silhouettes, restraint, real materials), Limbo (dark foreground silhouettes), Little Nightmares 2 (dusk, depth, a small child in an oversized world). No shapes, characters, designs, palettes or compositions are taken from them.

## 1. Pillars

1. **Cold, grounded, real.** An abandoned industrial world in the cold: rusted steel, poured concrete, wet rock, crystal. Sci-fi stays (the wreck, the colony, the Custodians' machines), but nothing looks like a space opera: no neon, no lasers, no sleek glowing ships, no arcade effects.
2. **Light tells the story.** Dim, utilitarian light: a pale, dim Heartstar, cold crystal light, flickering floodlights and rusted amber emergency beacons. Darkness has shape.
3. **Readable first.** On a 6-inch phone the player sees Kes, threats, things to use and walkable tops at a glance, by shape and value first.
4. **Alive at the edges.** Small, irregular, never-synchronized life (flicker, mites, drips, smoke, turbines, a distant giant), always off the walk line.
5. **Small in a big world.** Kes is a child; doors, machines and rooms are built for adults, sometimes far bigger (1.8–2.5× in chosen rooms).

## 2. Palette

| Role | Colours | Use |
| --- | --- | --- |
| Sky | `#04070B` zenith · `#0A131A` · `#13303A` horizon band · `#1C4048` glow band · `#091317` low | Painted sky behind everything |
| Fog | `#0F2229` fog · `#18363F` ground fog | Aerial perspective, low fog |
| Rock | `#14181B` dark · `#21272B` mid · `#4D5653` lit top · `#1E3330` lichen | Ground, cliffs, islands |
| Crystal | `#0C2B2D` body · `#5CCDBE` glow · `#2A6E68` edge (v2.3; v1: `#0C2F31`, `#3FE0C8`, `#2A7A73`) | Kepler's crystals: pale, dim, cool light |
| Metal | `#383D42` hull · `#2F3439` dark metal · `#3C4248` grate | Ships, Meridian structures, catwalks |
| Human light | `#FF9E3D` lamps · `#F08A32` beacons · `#FF9A4A` fire · `#D6E2E6` floodlights | Rusted emergency beacons (each blinking on its own clock), old lamps, the wreck's fire: sparse, dim, often flickering. Floodlights are a pale cold white. |
| Star | `#FFF7E4` core · `#E6CB9C` glow · `#EBDCC0` key light (v2.3: paler and dimmer; v1 `#FFC877`, `#FFD9A0`) | The Heartstar and its light; the rim and the shafts follow it |
| Friendly tech | `#4FF0D8` | ORRIN's line (dim): on Kes's visor in the pod, then on his wrist cuff (v2.1); the few UI accents |
| **Danger** | `#FF3B2E` | **Hazards only, and sparingly:** hot metal, a live-wire spark, a trap's warning lamp. Creatures have no glowing red eyes or seams (v2): they read by shape, motion and sound. The Threat highlight setting (off by default) adds a thin red rim to creatures. Nothing else may be red. |
| Star Shards | `#FFC24A` | Hidden secrets (v2): a dim warm glow in a hiding place, turning slowly. No currency. |
| HUD | `#EAF2F2` text · `#4FF0D8` accent | Menus only; in play only the pause and save icons (v2) |

**One style file:** every colour, the sky, the depth table, fog, mist, shafts, motes, rim and grade live in `src/theme/style-tokens.json`, read by the game and by Blender (B1b).

**Colour-blind modes** (B1b): alternates for accent, danger, shard and core re-derived by `tools/palette/cvd-search.ts` (Machado 2009, ΔE2000 ≥ 31 under each mode, ≥ 4.5:1 on the UI background). The default palette fails deuteranopia (danger vs shard). Shape cues stay primary.

**Slot colours** (B1b): copper `#C08A62`, blue `#62A8FF`, bone `#ECE3D0`, green `#93D36A`.

**Kes's suit:** the owner picked the dusk key (2026-12-04; §6). The v2 albedo is colder and more worn (§5). The early keys, kept as history:

| Key | Suit | Armour | Note |
| --- | --- | --- | --- |
| **Rust** (recommended) | `#9A5430` | `#454A50` graphite, scuffed `#7C838B` | Warm on cool: reads instantly against teal, matches the star's light. |
| Mustard | `#A2842F` | `#3E4146` | Brightest; strongest contrast. |
| B0 colours | `#2A2E33` | `#B7B2A6` bone | The style-test colours, kept for comparison. |

In every key, the dark parts (boots, gloves, belt, pack) are about `#23262A`. The shoulder and chest stripes are the **player slot colour**. Slot colours move to look B in B1b: four colours, all different from the danger red and from each other.

## 3. Light

- **World rig (environments):** the Heartstar is a dim, pale key from the upper left, cooler than in v1 (v2), seen through fog. A cool teal rim comes from behind, plus a dim fill and a faint bounce. Environments are never mirrored, so their light can be directional.
- **Sprite rig (characters, pickups):** flip-safe, with no left or right component. A warm key comes from above and in front, a soft neutral rim from behind, and a teal bounce from below. Side light comes from the engine instead: a screen-space rim on the edge that faces the star (`rim_engine`), so a sprite mirrored with `flipX` is still lit correctly.
- **One key light per room (v2.2):** most of every frame is cold, dim neutral (slate, rust-grey, wet black, fog). Each room has one main light (a shaft, a floodlight, a lamp, the Heartstar through a gap) and it lights what matters: the way on, the threat or the puzzle's key part. Colour comes only in small accents: crystal and ORRIN teal, lamp amber, small red hazard warnings, a dim gold shard. Check: in a greyscale copy of the frame, the brightest area is where the player should look. Kes stays in his dim dusk colours, never one bright garment (§6).
- **No all-round outlines or glows on characters, ever.** (This was the white/blue outline in the style test.)
- **Contact:** everything grounded has a contact shadow. Characters get a soft pool plus a tight dark core under each foot, and their feet sink 1 px into the grit.
- **Emitters (v2):** crystals (pale teal, dimmer and less saturated than v1), human lamps and beacons (amber, dim, flickering), floodlights (pale cold white), ORRIN's visor slit (dim teal), hidden shards (dim gold), and hazard warnings (red, small). Bloom is subtle.

## 4. Atmosphere

- **Layer order, back to front, with fog amounts:**
  - sky and star;
  - far (0.72, plus ground fog);
  - the titan (a dark silhouette, fogged, only in its world moment) and its eyes (glowing through the fog);
  - mid (0.50);
  - near (0.27);
  - play plane (0.03);
  - sprites (play + 0.04);
  - foreground (darkened, blurred).
- **Aerial perspective:** distant layers fade toward the sky colour behind them, not toward a flat grey.
- **Ground fog** rises from the bottom 40% of the screen. **Light shafts:** up to 6, additive and soft, from the star. **Motes:** only inside light shafts (v2), pale, sparse.
- **Post:**
  - Bloom on emitters only.
  - Vignette 0.5.
  - Grain very fine (0.012) or off. Dithering inside fog gradients prevents banding.
  - The game draws sharp: the grain in the style test was a film effect plus phone zoom and JPEG compression.
- **Level moods** are variants under the same rules: rain and a low warm dusk (from look C), and heavy fog (from look A) for chosen levels and moments.

## 5. Materials (one roughness language)

| Material | Rules |
| --- | --- |
| Rock | Real, broken and cold (`craft.ledge`, `craft.crag`, `mats.rock_fractured`), never smooth clay: faces are stacked strata with sharp horizontal ledges, broken into blocks, with fracture creases, fine grit and pitting, flat shaded; rocks have flat fracture faces. Cold charcoal; walkable tops a little lighter, with a crisp, chipped edge. A few deep fractures per section (about three per screen), carved into the geometry, with a few branches, opening toward the lip and running down the face: never a crack web or pattern. The lip crumbles, with chunks broken out and rubble below. Weathering: faint stains under the lip, moss in the face's hollows, darker crevices. No gravel or loose stones on walk tops. Never chiselled or flat-shaded (it reads as an animated film). Roughness 0.9. |
| Crystal | Dark glassy body, fresnel edge, depth inside (veins seen through the surface), a dim glow toward the tips. Each cluster has its own glow level and flicker timer; no two neighbours match. A rare burst event: cracks glow, the tip blows off, and the crystal stays broken and open. |
| Hull, metal | Heavy, rusted and industrial (v2): patchy panel tones (plates about 2 m), oxidised steel, streaks under bolts, dirt, scorch near damage. Roughness 0.4–0.8 dry. |
| Concrete (v2) | Poured, brutalist, stained by water, chipped corners, rebar where broken. Roughness about 0.85. |
| Wet and dry (v2) | Wet surfaces (puddles, mud, dripping metal, wet rock under a leak) at roughness 0.15–0.25 beside dry ones at about 0.85: the main contrast that makes surfaces read as real. |
| Grime and wear (v2) | Normal maps on every surface; grime decals in corners and under drips; ledges Kes can grab have worn, lighter edges that catch the light; contact dirt and drag marks where things were pushed. |
| Suit | Matte fabric (roughness about 0.78) and worn plates (about 0.5) with lighter scuffed edges, darker crevices, dirt on the knees and boots (v2). |
| Glass | Visors and canopies: dark, glossy (roughness 0.05), and a faint inner light at most. |

## 6. Shapes and silhouettes

- **Kes** (owner, 2026-12-05; v2.1 the same evening, GAME_DESIGN §3.0): **a boy of about eleven**, about 5.5–6 heads tall, a child's build; no weapon.
  - **In the pod only (the first two minutes):** a child's pressure suit a little too big for him, a rounded helmet with a cracked visor and a dim teal visor line, a heavy outer shell, a small back pack. He pulls the helmet off and climbs out of the shell, and both stay in the pod.
  - **The rest of the game:** bare-headed, dark untidy hair; the suit's quilted inner liner a size too big, sleeves rolled and cinched with straps; the suit's heavy boots; mud to the knees. **His silhouette:** a small bare head over an oversized liner, the steel **neck ring** the helmet locked onto (thin, worn, catching the light) and the pod's **receiver** clipped to his chest, its short antenna bent. ORRIN's dim teal line sits on the liner's wrist cuff and flickers at story moments.
  - His face is simple but present, never a blank mask. His pose is always planted or in motion; never floating.
  - Not a copy of any game's child: no single bright garment (a red shirt, a yellow raincoat), no hood, no glowing eyes. **His colours** (owner, 2026-12-04): the approved dusk key (`kes.py` `SCHEMES['dusk']`: graphite suit `#22262A`, warm grey plates `#958F84` worn to `#B2AB9D`, dark parts `#24282C`, a rust accent `#9A5329`), matte everywhere but the visor glass, and nothing white or gold (gold is for pickups, §7). Since v2.1 the liner is the graphite with rust-accent straps, the boots and cuff the dark parts, the neck ring worn grey steel; the plates belong to the shell in the pod.
- **Creatures (v2.2, GAME_DESIGN §5.1, the owner's five):** grounded animals, growths and machines, never glowing slime or laser eyes: pale hide and fused bone plates (the Stilt), translucent rib-like growths and pale spores (Glassbloom), oily rusted machines with a warm halogen lamp (the Sampler, the Winch), slack waterlogged pressure suits on thick hoses (the Moored). The Clutch (crusted rock-like shells) and the Moth (wet-paper wings) wait in the bank for later chapters. Each reads by its silhouette in one glance and has one physical tell. No danger light on them.
- **Custodians** (the Aurai's old machines): huge rusted concrete-and-steel masses, brutalist, half buried; their doors and mechanisms move slowly and heavily.
- **Meridian tech:** hard and angular and old: grates, struts, rusted floodlights, amber emergency beacons, stencilled signs worn away.
- **Aurai and crystal:** faceted clusters and hanging crystal roots.
- **The Lantern (Kes's ship):** a boxy courier hull with a cockpit canopy, a dorsal spine with the amber "lantern" beacon it is named for, a swept wing, twin engine pods and a tail fin. In v2 it reads as heavy, rusted industrial steel, not a sleek ship.
- **Scale (v2):** the world is drawn for a child: 1 m = 74 u. Adult-made things (doors, railings, crates, machines) are drawn about 1.3× bigger than at v1's adult scale; chosen rooms go to 1.8–2.5× to make Kes small.
- **Platforms:** solid rock reads heavy (thick, lit top, dark face). One-way platforms read thin: grates and catwalks with rails that light passes through.
- **Sets are grounded** (owner, 2026-12-04): depth comes from cliffs, rock spurs, far structures and fog; nothing floats in the sky. The Kepler slice's floating island (from the craft frame) is replaced when Level 1 is built (ROADMAP Step 12).

## 7. Readability rules (checked by the readability review)

1. Kes reads by silhouette (a small bare head, the oversized liner, the high collar; the neck ring is removed, the owner 2026-12-13) and by value at 1× on a phone; his dusk colours stay a little warmer than the cold world.
2. Creatures read by silhouette, motion and sound, never by a red glow (v2). Red is for small hazard warnings only; the Threat highlight setting adds a red rim for players who want it.
3. Hidden Star Shards are dim gold and turn slowly in their hiding place (no bobbing, no sparkle). Nothing else is gold. Things Kes can use have a worn, light-catching edge or a faint glint.
4. Walkable tops are lighter than faces. One-way platforms look different from solid ground.
5. **Foreground occluders are allowed** (owner, 2026-11-28): big rocks and crystal shards may stand in front of the walk line so Kes passes behind them. They stay dark and sparse, fade to about 50% when they overlap Kes or an enemy, and never hide a threat, a pickup, a landing spot, or a telegraph. Ambient life never goes on walkable tops or near the player's path.
6. Telegraphs change shape and value, not just colour, and last at least 300 ms.
7. Every frame still reads in grayscale (the board has the grayscale copy).
8. **No visible repetition:** at least four variants per tile type, decor placed by hand in clusters, one unique set piece or world moment per level section.

## 8. Ambient life ("alive at the edges")

| Detail | Behaviour | Reduced motion |
| --- | --- | --- |
| Crystal flicker | Each crystal follows its own slow brightness noise: 3–9 s, random phase, ±25% around its base level. Neighbours are never in step. | Steady |
| Crystal flare | Rare: each crystal flares at random every 40–120 s, and may also flare when Kes lands on a nearby platform (ambient, never a reward). Brightness ×2.4 over 0.25 s, then a 1.5 s decay, 6–12 sparks drifting up and a faint glassy chime. At most one flare on screen. | Glow only, no sparks |
| Crystal mites | 15–25 cm dark beetles with two dim teal spots, on cliff faces and undersides only. They crawl in short irregular bursts, freeze, turn, and scatter when Kes comes close. Faint clicks with a cave echo; no collision. | Still |
| Roots | Hang under lips and sway slightly in the wind. | Still |
| Reactive cables, grass and chains (v2) | Sway when Kes passes or something heavy lands; chains clink | Still |
| Living background (v2) | Far turbines turning, beacons blinking out of step, water dripping and running down walls, steam from far vents | Still |
| Signpost critters (v2) | Small dim moths and beetles that scatter toward safe paths and hidden things when Kes comes near | Still, no scatter |
| Lantern wreck | Slow smoke stream, an irregular fire glow, emergency lamps that sometimes stutter. | Smoke still |
| The thing in the fog | A hunched titan about 60 m tall (`craft.titan`), only ever a dark silhouette deep in the fog, with two dim yellow eyes (#FFD45A, never the danger red). Ambient: at most two faint yellow lights drifting far off, like insects. World moment (spec §7.7): the lights glide together and lock as its eyes, it strides fast through the fog with a light screen shake and is gone; then Kes reacts (`world-moment.mp4`). Never an entity, never lit, never fought here. | Absent; the world moment keeps the camera still and drops the shake |
| Ambience | A sparse bed (wind, a distant low hum, cave room tone), echoing details (mite clicks, drips) and crisp foreground sound effects. | n/a |

## 9. Animation targets (B2a; superseded by GAME_DESIGN v3 §10 for Kes and the creatures)

- **Kes:**
  - Frame counts: idle 16, run 16, jump rise 4, apex 4, fall 4, land 6, wall slide 4, wall jump 6, jetpack 6, dash 6, hurt 4, death 12, revive 12.
  - Cycles play at 24–30 fps. The game moves sprites between simulation ticks at the display rate (60/90/120 Hz), so motion stays smooth.
  - Procedural layers on top: squash and stretch, lean, recoil, visor aim. PartRig (spec §9.4) comes later.
- **Crawler:** walk 12, alert 6, telegraph 6 (at least 300 ms), charge 8, hurt 4, death 12.
- **Star Shard** (cut in GAME_DESIGN v4: the shelters replace it, §9.3 there):
  - A 24-frame 3D spin at 12 fps (one turn every 2 s), bobbing ±3 u, with a soft glow pulse.
  - On pickup: a small burst, then a light streak flies to the HUD counter (0.45 s ease-in) and the counter pops.
  - The pickup sound rises in pitch through a chain.

## 10. Technical rules (engine-faithful)

These are the 2D renderer's rules until Step 5R4 removes it; the 3D rules are `docs/RENDER_3D_PLAN.md` §3 and §6 and §10b below.

- **Scale:** Kes is 104 u tall; since v2 he is a boy of about 1.4 m, so sets are built at 1 m = 74 u (v1 was 1.8 m = 104 u). 1080p shows 1080 u. Sprites render at 2× density, and the play plane is supersampled ×2.
- **Engine-faithful lookdev:** a lookdev frame may only use what the game draws:
  - a painted sky;
  - fogged parallax layers;
  - the play plane;
  - `flipX` sprites;
  - contact shadows;
  - additive shafts, motes and flares;
  - smoke particles;
  - the blurred foreground;
  - the post chain;
  - the HUD.
- **Engine pieces (built in B1b):**
  - the screen-space rim toward the light;
  - fog sheets between layers;
  - shafts, motes, per-foot contact shadows;
  - the post chain per quality tier (bloom, grade, vignette, fine grain or dither);
  - the crystal flicker and flare system, ambient mites, smoke, the giant.
  - Each piece is off or simplified on the Battery tier, and safe under reduced motion.
- **Budgets:** spec §9.5 still applies (atlases ≤ 2048 px a side, effect caps 300/600/1200).
- **Tools:** the studio kit `tools/blender/studio/` and `qa.py` for checks. Lookdev is `npm run art:lookdev`.
- **Scenes are real 2.5D sets** (owner, 2026-12-04, spec §0.9): each level's play plane is modelled, lit and rendered in Blender as set art (`tools/blender/kepler_slice.py`: one layout writes the collision, the dressing and the art), with crystals, occluders and the depth layers drawn by the engine. Tile rock (`kepler_b.py`) stays for test maps and as the fallback when a set chunk fails to load.
- **CC0 props and textures** (Poly Haven, ambientCG, Kenney) may come later, a batch at a time with the owner's OK (owner, 2026-12-04; ROADMAP "Outside sites"). They are restyled to look B and logged in `LICENSES.csv` like any pack.

## 10b. The detail standard (v2.4, proposed with GAME_DESIGN v4; every 3D set from Step 5R5 on)

What "premium" means up close. GAME_DESIGN §15 is the room-by-room bar; this is how the art meets it.

**Three layers, in this order** (Playdead: "subtract until only the essence remains"):

1. **Shape**, read at phone size in grayscale: the walk line, the threat and the way on. Big forms only: the floor's
   line, the wall, the one hero prop, the key light (§3).
2. **Material**, seen 1–2 m away: one material from §5 on every surface, worn where hands and feet go and where
   water runs.
3. **Detail**, where the camera passes close: bolts, cracks, cables, drips, worn-off labels, handholds at a child's
   scale. It goes where Kes's hands and feet are and where the story points; the rest stays quiet ("subtle texture,
   not high contrast clutter").

**Floors** (where the eye spends most of the game):

- Each walkable surface is a material with its own footsteps, prints and wetness: rock, wet rock, mud, grate,
  concrete, crystal, ice, shallow water, rubble.
- No visible tiling: a large break-up mask (2–4 m), a fine detail normal, and decals (cracks, drains, oil, frost,
  drag marks).
- Edges tell the story: worn, chipped and lighter where people walked; broad, flat puddles in the low spots (§4); grit
  gathered in corners.
- Nothing floats and nothing gaps: props sit in the floor with a contact shadow and a little dirt banked at their feet.

**Backgrounds:**

- Real 3D depth in 3–5 fog bands; painted cards only past the last band and for the sky.
- One far landmark per act, seen from most rooms (the spire's light, the *Lantern*'s torn hull, the titan's ridge),
  so the player always knows where the journey goes.
- One slow thing moving far off in every room (drifting fog, a turbine, a beacon, rain sheets, steam).
- The background is lighter and lower in contrast than the play plane; the foreground darker (§6).

**Small details:**

- Every prop has a reason: what it was for, who left it, why it is here. One story prop per room (GAME_DESIGN §14.3).
- Adult-made things at a child's scale: a door handle at Kes's head, steps knee-high to him. The world says he is
  small.
- Life at the edges (§8), never on walkable tops.
- No kitbash soup: a room uses its kit, its hero prop and a few signature props; nothing repeats within a screen.

**Kes and the creatures up close:**

- Hands and feet meet what they touch (IK); folds live in the normal maps; hair and clothes darken when wet; frost on
  the cuff in the cold; mud on the boots after mud.
- Creatures carry their history: metal worn where it rubs, stains where they feed, old repairs.

**Texel density and budgets (3D):**

- About 256 px a metre on the play plane, 512 on hero props the camera comes close to (the hatch plate, the shelters'
  drawings), 128 in the mid ground, less beyond. Kes: one 1024² set (RENDER_3D_PLAN §4).
- Big surfaces use tiling materials and trim sheets with masks; unique bakes only for hero props. KTX2 with mipmaps,
  within spec §18.4's memory budget (Low 160 MB).
- Light baked per set, one key light per room (§3); every effect within the cost per pixel of RENDER_3D_PLAN §3,
  measured on the Low reference phone (`docs/DEVICES.md`).

**The check, every room, before it is called done:** a grayscale thumbnail; a still at phone size; a close still at
Kes's height; a walk with the camera at its closest; the frame time on the Low reference phone; GAME_DESIGN §15's
twelve points.

## 11. Never

- Neon magenta or cyan palettes, or flat neon anywhere.
- All-round outlines or glows on characters.
- Blinking or flicker in sync.
- Pure-black crush on gameplay surfaces.
- Red on anything that isn't a threat.
- Life on walkable tops.
- AI-generated images.
- Lasers, neon signage, sleek glowing spaceship surfaces, arcade effects (v2).
- Glowing eyes or seams on creatures; glowing slime (v2).
- Currency, counters or toasts in play (v2).
- A child hero that borrows another game's signature look (a hood, one bright garment such as a red shirt or a yellow raincoat, glowing eyes, a blank mask-like face) (v2, v2.1).
- Floating islands or rocks hanging in the sky (§6).
- White or gold on Kes's clothes, or gloss anywhere on them but the visor glass (§6).
- Detail that fights the silhouette.

## 12. Change log

- **v2.4 (2026-12-12, proposed with GAME_DESIGN v4):** the detail standard (§10b): three layers (shape, material, detail), floors, backgrounds, small details, Kes and the creatures up close, texel density and budgets for 3D, and the check for every room. The Star Shard's look is cut with the shards (§9).
- **v2.3 (2026-12-06, Step 4d part 2):** v2 in the style tokens: a paler, dimmer Heartstar (glow, key light, rim, shafts and motes paler; glow strength 0.9), crystals paler and less saturated, a colder grade (saturation 0.74, cooler gain and lift), a colder cast on the play plane (`dark.cold`), a darker foreground; new tokens for beacons and floodlights. The Kepler slice is re-baked at the picked camera (1.3×, at 1.3 px per u): the floating island is a rock spur out of the chasm fog, the catwalk stands on a rusted steel trestle, the pylons and the catwalk's rail are at a child's scale, the rock has wet seeps and a few broad, flat puddles beside dry stone and darker grime (`mats.rock_fractured` `wet`, `grime`), and rusted amber beacons blink out of step (`BeaconField`) on lamps of dim amber glass. The backdrop's five floating islands are gone (grounded sets, §6). The gym's tile kit and the backdrop are re-baked with the same tokens.
- **v2.2 (2026-12-05 late evening, Step 4b, owner's picks):** the working title is Huskfall; the five creatures are picked (the Stilt, Glassbloom, the Sampler, the Moored, the Winch); one key light per room, mostly cold neutral frames with small colour accents (§3).
- **v2.1 (2026-12-05 evening, Step 4b patch, owner):** Kes sheds the helmet and outer shell in the first two minutes; for the rest of the game he is bare-headed in the suit's liner, with the neck ring, the receiver and ORRIN's line on the wrist cuff; the silhouette rule follows. Creatures follow the GAME_DESIGN v3.1 menu (the Follower, the Hands, the Nannies and the Father are cut).
- **v2 (2026-12-05, Step 4b, owner):** the grounded turn: colder, dimmer light (a pale Heartstar, flickering floodlights, rusted beacons), wet vs dry roughness, normal maps, grime decals, worn ledge edges, drag marks; rusted brutalist concrete and steel for the *Lantern*, Meridian and the Custodians; no neon or lasers; motes only in shafts; creatures without red glows (a Threat highlight setting instead); shards are dim hidden secrets, Nebula Cores gone; Kes is a boy of about eleven in a too-big child's suit, sets at a child's scale (1 m = 74 u), oversized rooms. The style tokens, the slice and the gym change in Step 4d.

- **v1.4 (2026-12-04 evening, owner):** grounded sets, no floating sky islands (§6, §11); Kes's suit is the dusk key, matte, nothing white or gold (§6, §11); CC0 props and textures later, a batch at a time with the owner's OK (§10).
- **v1.3 (2026-11-29 to 12-04, Step 3 B1b):** the engine draws look B: shared style tokens, slot colours and colour-blind alternates; the screen-space rim, wrapped depth layers with mist, shafts, motes, crystal flicker and flares, foreground occluders, per-foot shadows and the post chain per tier, all built. After the owner's direction (spec §0.9), scenes are real 2.5D sets rendered in Blender; the Kepler slice's first screen is the approved craft frame.

- **v1.2 (2026-11-28/29, Step 2 craft pass v2–v3):** rock is the B1a ledge in cold charcoal with three deep fractures per screen (no crack web), cracks down the face, a broken lip and weathering, and no gravel (the designed, chiselled version was rejected); darkness from cold fog between depth layers, with a dim Heartstar; dim crystals with depth and the burst event; rocks and shards in front of and behind the walk line; mites on the face. Kes's colours (dusk recommended, night, B0) wait for the owner's pick (docs/art/craft-pass/).
- **v1.1 (2026-11-28, Step 1):** Kes is a man; visor rule; foreground occluders allowed; no visible repetition. Kes's suit colours and the platform's finish are set by the craft pass (Step 2), replacing the B1a colour keys.
- **v1 (2026-11-28, B1a):** locked from the style test (look B), with the owner's feedback:
  - warm suit and no outline;
  - planted feet;
  - cracked ground and a crumbling edge;
  - a recognisable Lantern wreck;
  - crystal flicker and flares, mites, the giant;
  - finer grain.
