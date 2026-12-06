# Device record (Pass 1F, O5/O6)

Measured on 2026-11-27 with build 0.0.3 + Pass 1F. Frame times come from the performance overlay
(pause menu → Performance overlay) or the `?debug=1` badge: FPS, average (EMA) frame time, and p95.

| Device / browser | How | Result | Notes |
| --- | --- | --- | --- |
| Linux cloud VM, Chrome 153, software WebGL (SwiftShader, 2 cores) | Local runs, `?test=1` | 1280 × 720: 17 sim ticks/s (Battery look). 844 × 390: 55 ticks/s. Heap 40 MB after 50 restarts; 27 textures, 11.6 MB | No GPU, so far below real phones; the game picks the Battery tier here automatically |
| GitHub Actions, Chromium 159 headless shell + WebKit (Playwright) | CI on every push to main | All browser tests pass | Functional only, no frame-time targets (software WebGL) |
| Owner's Android phone (APK 0.0.3) | **Pending** | — | Steps below |
| Owner's phone browser (web build) | **Pending** | — | Steps below |

Owner steps: install the latest APK, open the pause menu, turn **Performance overlay: On**, play the arena for two
minutes (run, jump, shoot, jetpack), then send a screenshot of the overlay (FPS · ms · p95 · heap) and the phone model.
Also check: two and three fingers at once (move + jump + shoot), lifting one finger keeps the others' actions, and a
Bluetooth controller if you have one.

## Step 4e phone test: controls (owner; waits for part 2, `docs/CONTROLS_PLAN.md`, which changes the gestures)

Install the debug APK from the Step 4e pull request's CI run (or open the web build on the phone), hold the phone in
landscape, and play the gym. Gestures are the default: nothing on screen but the pause icon.

1. **Move**: put the left thumb down anywhere on the left half and drag a little (Kes walks), then further (he runs).
   Drag back the other way: he should turn around quickly, without dragging all the way back.
2. **Jump**: swipe up on the right half while running. Try a running jump over the spike gap and onto the 2-tile wall
   (he catches the edge; keeping the thumb up after the swipe pulls him up).
3. **Ladder** (x 61, the 4-tile wall): stand in front of it and swipe up and hold: he climbs and steps off at the top.
   On the ladder, drag left or right with the left thumb and swipe up: he leaps off.
4. **Thin floor**: on the catwalk over the pit (x 72–77), swipe down: he drops through. The pit is a deadly fall in
   the gym, so he dies and comes back at the checkpoint: that is expected. On solid ground, swipe down and hold: he
   crouches; drag with the left thumb to sneak; lift to stand.
5. **Slide**: run at the crouch tunnel (x 110) and swipe down: he slides in.
6. **Grab**: press and hold on the right half for a moment (nothing to grab yet until Step 6; check that a tap does
   nothing and that swipes never feel late).
7. **Settings → Controls**: Touch controls → Buttons shows the stick, Jump and Grab; Control style → Extended adds Run
   and Crouch (tap Run, then the same thumb can jump while he keeps running; Crouch stays on until tapped again).
   Back to Gestures for the rest of play.
8. **A Bluetooth controller or a keyboard**, if you have one: Standard runs with a full push; Extended walks, RT or
   Shift runs, B or C toggles crouch.

Tell me what felt wrong: swipes too short or too long (28 px), the hold too slow (0.22 s), turning around, accidental
crouches or jumps, and the phone model.

## Memory observations

- 50 level restarts return every counter to its baseline: 57 listeners, 1 timer (the overlay), 14 DOM nodes under the
  game root, 27 textures (11.6 MB), 165 display objects, 0 tweens, 0 audio voices (browser test).
- JS heap after the restart run: 40 MB (Chrome).

## Known limitations

- No real-device numbers yet (above). Software WebGL runs the game slower than real time; tests poll instead of timing.
- The render-scale part of quality tiers (internal height 1080/900/720) and the Battery 30 fps cap wait for 6D.
- Audio was checked offline (peak 0.61 under a worst-case burst), not yet on phone speakers.
