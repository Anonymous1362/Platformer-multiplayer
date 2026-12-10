# Step 4e part 2: Inside's controls and Inside's automatic moves (the plan, approved)

**Owner's decision (2026-12-06):** "Just use exact controls as Inside's gestures, and the same crouch mechanic: it's
auto stealth by game mechanic, not me toggling." The source is the owner's 14 screenshots of a Gemini answer about
the touch controls of Inside and Limbo. Where the two games differ, we follow Inside. There are no options to pick:
one control scheme, Inside's.

**Gemini's review of this plan (the owner, later that evening):** it confirmed the plan and made two
corrections, now applied. In Inside, a jump into a ladder or rope catches it only while you hold Grab (or push up
or down); otherwise Kes falls past. And Inside has no thin floors to drop through: a flick down only lets go of a
ladder or rope, or lowers Kes off a ledge to hang. We keep dropping through thin floors as our own addition,
because our levels use them.

Gemini's answer can be wrong in places, and we can't check it here. Where it is unsure, we follow it anyway and tune
the numbers on the owner's phone. We copy how the controls work, never Inside's content (its creatures, places or
set pieces).

## The controls

Nothing on screen but the pause icon. Each thumb does one job:

| What you do | Touch | Controller | Keyboard |
| --- | --- | --- | --- |
| Move | Drag anywhere. A tiny drag tiptoes, a short one walks, a little further runs (tuned 2026-12-10) | Left stick (how far: tiptoe, walk, run) | A/D run, hold Q to walk |
| Jump | Flick up with the moving thumb, or tap or flick up with the other thumb | A | Space |
| Grab, push, pull, use | Touch and hold with the other thumb; lift it to let go | Hold X | Hold E |
| Climb a ladder | Drag up or down | Up/Down | W/S |
| Catch a ladder or rope in the air | Hold with the other thumb (Grab), or drag up or down, as you jump into it | Hold X, or Up/Down | Hold E, or W/S |
| Let go of a ladder or rope | Flick down with the other thumb, or drag down | Down | S |
| Lower yourself off a ledge to hang | Flick down, or drag down, at the edge | Down at the edge | S at the edge |
| Drop through a thin floor (our addition, not Inside's) | Drag down with the moving thumb | Down | S |
| Crouch, crawl, hide, sneak | **Nothing: Kes does it by himself** (next section) | Nothing | Nothing |
| Pause | The pause icon | Start | Esc |

**How the thumbs work:**

- **The moving thumb** is the finger that drags. The stick starts where it lands and follows it, so turning around is
  quick.
- **The other thumb** is any finger that lands while the moving thumb is down, or a finger that rests still first.
  Use it to tap, flick or hold.
- **A tap with one finger alone** does nothing.

## What Kes does by himself (no button, no gesture)

These come from the screenshots, Inside's way:

- **Crawl:** walk into a low gap (a tunnel, under a pipe or wire) and he crouches and crawls through, then stands up
  when there is room.
- **Slide:** run into a low gap and he slides in.
- **Sneak zones:** near danger (a sleeping creature, a guard's light), however far you drag, he slows to a quiet,
  hunched sneak. The level marks these zones.
- **Duck behind cover:** in a sneak zone, he ducks behind a low wall, log or crate when he stops behind it. Holding
  Grab against the cover tucks him in lower.
- **Tiptoe:** a tiny drag is a slow, quiet tiptoe anywhere.
- **Ledges:** a jump near a ledge catches it. Keep dragging toward the wall and he climbs up, with no second jump or
  grab.
- **Ladders and roots:** jump into one while holding Grab (or pushing up or down) and he catches it. Otherwise
  he falls past, as in Inside.
- **Water and mud:** shallow water and mud slow him to high steps, with no extra input.
- **Mid-air:** pushing the other way during a jump slows him a little, so he lands on narrow ledges.
- **Steep slopes:** he slides down by himself. Drag back to dig his heels in and slow down, or forward to speed up.
- **Late jumps count:** a flick up just before landing still jumps when his feet touch the ground.
- **Head turns** toward a threat as he passes (Step 5's rig, with the creatures in Step 7).

## Later steps (they need the objects or creatures first)

- **Step 6 (hands on the world):**
  - grabbing is deliberate, as in Inside: hold to latch onto crates, levers, plugs and cranks, and drag the moving
    thumb to push, pull or turn; his hands line up with the handle by themselves;
  - ropes and chains catch on a jump while Grab is held (or up or down is pushed); a sideways drag swings, and up
    or down climbs;
  - deep water, if a level has it: drag in any direction to swim, and he takes a breath at the surface.
- **Step 7 (creatures):** the sneak zones and cover are placed around the creatures, and his head turns toward them.
- **Step 11 (levels):** water, mud and sneak zones are laid out in each level.

## What goes away

- Crouching by hand: Down, the C key, B on the controller, and swipe down no longer crouch.
- The Extended style (walk by default, hold Run, toggle Crouch) and its Run and Crouch buttons.
- The Buttons mode, its layout editor, and the left-handed, stick type, button size and opacity settings. Inside has
  no on-screen buttons. Keyboard and controller rebinding stays.
- The screen halves: either thumb works anywhere.

**Not taken:**
- Limbo's automatic grab, and Limbo's automatic catch of ladders and ropes on a jump;
- Inside's own set pieces from the screenshots: mind control, the submarine, the rolling cage, the shockwaves.

## Build plan (for the new session)

1. **Simulation** (`src/core/player`, GameConfig numbers, each with a DECISIONS line):
   - **Speed:** analog ground speed (tiptoe about 60 u/s, walk 140, run 330, blended by stick distance).
   - **Crouch, crawl and slide:**
     - no crouch from Down;
     - auto crouch and crawl into a crouch-high gap ahead;
     - auto slide into one at run speed.
   - **Ledges:**
     - a hang climbs up while pushing toward the wall;
     - Down at a ledge edge lowers Kes to hang from it.
   - **Thin floors and ladders:**
     - Down alone drops through a one-way floor (our addition; the other thumb's flick down never drops through:
       it only lets go of a ladder or lowers Kes off a ledge to hang);
     - ladders and roots catch in the air only while Grab, Up or Down is held (today: Up only).
   - **Air and slopes:**
     - air brake;
     - steep-slope slide with dig-in and speed-up;
     - jump buffer about 150 ms.
   - **Zones:**
     - level zones `sneak` (speed cap and the hunched flag; duck behind low cover when stopped; Grab against cover
       tucks lower) and `wade` (slower, high-step flag);
     - the level schema and LevelLint learn them;
     - the gym gets one of each so they can be felt.
   - **Replays:** the gym's autopilot runs into the tunnel instead of pressing Down, and the golden replays are
     re-recorded.
2. **Touch input** (`TouchControls`, `TouchGestures`):
   - one zone, the whole screen;
   - the moving finger: the drag, a flick up mid-drag that jumps, vertical drags that send Up and Down;
   - the other finger: a tap or flick up jumps, a hold grabs until the lift, a flick down lets go;
   - a finger that rests still first becomes the other finger;
   - keep the scene's hints (ladder, thin floor, ledge edge).
3. **Remove** the Extended style (`ControlStyle` Extended path, `CrouchToggle`, the `run` and `crouch` actions) and
   the Buttons mode (`TouchLayout` buttons, the layout editor, `TouchLayoutStore`, its settings rows). Old saved
   settings fall back cleanly.
4. **Settings and strings:** the Controls tab explains the gestures in one line; keyboard and controller rebinding
   stays.
5. **Tests:**
   - unit: each gesture and finger role, two thumbs, and a still finger first;
   - simulation: each automatic move above, in small test levels;
   - e2e: real touch through CDP, with each gesture's events sent together, and one run under CPU throttling.
6. **Docs:**
   - GAME_DESIGN §3.2 (v3.4) and §13;
   - the DEVICES phone checklist, rewritten;
   - HANDOFF, PROGRESS, ROADMAP and the plan page.
7. **Same PR (#17); Max effort.** It is a feel step, like Step 4.
