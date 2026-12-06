# Step 4e part 2: Inside-style controls (plan, waiting for the owner's OK)

On 2026-12-06 the owner sent 14 screenshots of a Google AI answer about the touch controls of Inside and Limbo and
asked for Inside's actions and gestures: "Limbo auto-grabs the crates when you're close, but in Inside you have to
hold to grab, so it's better to do Inside." The last two screenshots show Inside's automatic crouch during stealth.

This plan replaces GAME_DESIGN §3.2 once the owner approves it (it then becomes v3.4). Part 1 (PR #17) stays the
base: the floating stick, the gesture recognizer, the scene's hints and the settings carry over.

## What we take, and what we don't

The screenshots are an AI answer, not a manual: the control model is right, but some details can't be checked here
without an outside site, and its numbers (such as "10–25% of the stick radius") are its own guesses. We take the
model and tune our own numbers on the owner's phone.

- **Taken (control conventions, not content):** three inputs (move, jump, grab); touch anywhere; hold to grab;
  ledges and ladders catch on their own; no crouch input (crouch, crawl and sneak happen by themselves); swipe down
  lets go; a generous jump buffer.
- **Not taken (Inside's own content):** mind control, the submarine, the rolling cage, the shockwaves. Our own
  set pieces come from GAME_DESIGN (§4, §5).

## The controls after part 2

Three inputs on every device. Everything else comes from where Kes is.

| Action | Touch | Controller | Keyboard |
| --- | --- | --- | --- |
| Move | Drag anywhere: a small drag sneaks, further walks, far runs | Left stick (distance sets sneak, walk or run) | A/D run, hold Q to walk |
| Jump | Flick up, with either thumb | A | Space |
| Grab, push, pull, use | Touch and hold (either thumb); lift to let go | Hold X | Hold E |
| Climb | Drag up or down at a ladder | Up/Down | W/S |
| Let go, drop | Flick down: off a ledge, down a ladder, through a thin floor | Down | S |
| Crouch, crawl, slide, sneak | Nothing: automatic (below) | Automatic | Automatic |
| Pause | The pause icon | Start | Esc |

### Touch: one model, both thumbs

Each finger decides what it is by what it does first, anywhere on the screen:

- **It drags** (16 px or more before 0.22 s): it moves Kes, like a floating stick from where it landed, and the
  stick's centre follows the thumb so turning around is quick (as in part 1). Only one finger moves at a time.
- **It stays still for 0.22 s**: Grab, held until it lifts. If it then drags, it moves Kes and keeps hold, so one
  thumb can push or pull a crate (Step 6).
- **It flicks** (28 px within 0.15 s, more up or down than sideways): up jumps, or climbs at a ladder; down lets go
  or drops. The moving thumb can flick too, mid-drag ("flick up while running" jumps), without losing the run.
- A tap does nothing. The screen halves go: any finger can do anything, and left-handed players need no setting.

### What happens by itself

- **Crawl:** walk into a gap only crouch-high and Kes crouches and crawls through, then stands up when there is
  room.
- **Slide:** run into that gap and he slides in (the part-1 slide, now automatic).
- **Ledges:** a jump near a ledge catches it (as now). Keep pushing toward the wall, or flick up, to climb up.
- **Ladders, roots (and later ropes and chains):** jumping into one catches it, with no need to hold Up.
- **Thin floors:** Down alone drops through (Down + Jump still works).
- **Sneak:** a small drag or a small stick push is a slow, quiet sneak.
- **Later steps (on the roadmap):**
  - Step 6: Grab held pushes, pulls and carries (no auto-grab, as in Inside). Releasing Grab lets go. On a rope or
    chain, sideways swings and up or down climbs.
  - Step 7: danger zones (level markers near a creature) slow Kes to a hunched sneak however far you drag. Next to
    low cover in a danger zone, he ducks behind it. His head turns toward a threat (the rig's head-look from Step 5).
  - Step 11: zones where water and mud slow him to high steps.

### What goes away

- **Down no longer crouches** on open ground, and swipe down no longer crouches (Inside has no crouch input).
- **The Extended style:** walk by default, hold Run, toggle Crouch, and its Run and Crouch buttons (recommended,
  decision 1).
- **The screen halves** of Gestures (any finger now).

## Decisions for the owner

1. **Extended style:** drop it (recommended: without a crouch to toggle it only swaps walk and run, and one scheme is
   easier to learn, test and design levels for), or keep it for controller and keyboard.
2. **Sneak on a small drag:** yes (recommended: Inside's analog speed; the rig then needs a sneak clip in Step 5),
   or keep two speeds (walk and run).
3. **Buttons mode:** keep it as the option for players who can't swipe, with the stick, Jump and Grab (recommended),
   or drop it.

## Build plan (Extra effort, a fresh session)

1. **Simulation** (`src/core/player`):
   - no crouch from Down on open ground;
   - auto-crouch into a crouch-high gap ahead;
   - auto-slide into it at run speed;
   - Down alone drops through a one-way floor;
   - ladders catch in the air without Up;
   - a hang climbs up when pushing toward the wall;
   - sneak pace for a small push (`sneakSpeedUps` about 70, below `walkDeflection`).

   GameConfig numbers, a DECISIONS line each. The gym's autopilot runs into the tunnel instead of pressing Down.
   Golden replays are re-recorded (moves changed, as in Step 4c).
2. **Input:**
   - finger roles in `TouchControls` and `TouchGestures` (drag, hold, flick; hold then drag keeps Grab; flicks from
     the moving finger);
   - no halves (`TouchLayout` gestures mode is one zone);
   - the scene's hints stay for ladders.

   If decision 1 is "drop":
   - remove `ControlStyle`'s Extended path, the `run` and `crouch` actions and buttons, and `CrouchToggle`;
   - remove the Control style setting (old saves fall back cleanly);
   - DECISIONS records it.
3. **Settings and strings:** the Touch controls hint describes the new gestures; Buttons keeps the stick, Jump and
   Grab.
4. **Tests:**
   - unit: the finger roles (drag, hold, flick, hold then drag, a flick mid-drag, two thumbs);
   - simulation: auto-crawl and stand, auto-slide, Down drop-through, the air ladder catch, the push-to-climb hang,
     the sneak speed, and Down not crouching;
   - e2e: real touch through CDP, with each gesture's events sent together (the part-1 CI lesson), and one run under
     CPU throttling.
5. **Docs:**
   - GAME_DESIGN §3.2 v3.4, plus §13 input;
   - the DEVICES phone checklist, rewritten for the new gestures;
   - HANDOFF, PROGRESS, ROADMAP and the plan page.
6. **Same PR:** part 2 goes on PR #17 (like Step 4d's two parts). The phone test waits for part 2, since the gestures
   change.
