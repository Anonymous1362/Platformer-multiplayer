# Device record (Pass 1F, O5/O6)

Measured on 2026-11-27 with build 0.0.3 + Pass 1F. Frame times come from the performance overlay
(pause menu → Performance overlay) or the `?debug=1` badge: FPS, average (EMA) frame time, and p95.

| Device / browser | How | Result | Notes |
| --- | --- | --- | --- |
| Linux cloud VM, Chrome 153, software WebGL (SwiftShader, 2 cores) | Local runs, `?test=1` | 1280 × 720: 17 sim ticks/s (Battery look). 844 × 390: 55 ticks/s. Heap 40 MB after 50 restarts; 27 textures, 11.6 MB | No GPU, so far below real phones; the game picks the Battery tier here automatically |
| GitHub Actions, Chromium 159 headless shell + WebKit (Playwright) | CI on every push to main | All browser tests pass | Functional only, no frame-time targets (software WebGL) |
| Owner's Android phone (APK 0.0.3) | **Pending** | — | Steps below |
| Owner's Redmi 9, Mali-G52 MC2 (debug APK, 3D spike, 2026-12-12) | Panel benchmark and soak | Battery 55 fps, Balanced 33, High about 20; cool after 5 min; heap flat at 11 MB; first frame 0.9 s | Limited by pixels (about 43 MP/s); the Low reference device from 5R4 on (Step 5R1 results below) |
| Owner's phone browser (web build) | **Pending** | — | Steps below |

Owner steps: install the latest APK, open the pause menu, turn **Performance overlay: On**, play the arena for two
minutes (run, jump, shoot, jetpack), then send a screenshot of the overlay (FPS · ms · p95 · heap) and the phone model.
Also check: two and three fingers at once (move + jump + shoot), lifting one finger keeps the others' actions, and a
Bluetooth controller if you have one.

## Step 4e phone test: Inside's controls and camera (owner; Step 4e part 2, `docs/CONTROLS_PLAN.md`)

Install the debug APK from the Step 4e part 2 pull request's CI run (or open the web build on the phone), hold the
phone in landscape, and play the gym. Nothing is on screen but the pause icon, and either thumb works anywhere.

1. **Move**: put a thumb down anywhere and drag a tiny bit (Kes tiptoes), a little more (he walks), about a
   thumb's width (36 px, he runs; it was 52 px before the first video). Drag back the
   other way: he turns around quickly, without dragging all the way back. Watch the camera: it hesitates a moment as
   he starts to run, lets him pull ahead, then keeps pace; when he stops it drifts on a little and settles. Tiny drags
   leave the camera still; turning glides the view across in under a second.
2. **Jump**: flick up with the moving thumb while running, or tap (or flick up) with the other thumb. A one-finger tap
   alone does nothing. Try a running jump over the spike gap (x 45) and onto the 2-tile wall: he catches the edge;
   keep dragging toward the wall and he climbs up.
3. **Crawl and slide** (no button): walk into the crouch tunnel (x 110): he crouches and crawls through, and stands
   up after it. Run into it: he slides in. The camera pushes in a little in the tunnel.
4. **Ladder** (x 61, the 4-tile wall): stand in front of it and drag up: he climbs and steps off at the top. Jump at
   it with nothing held: he falls past. Jump at it while holding with the other thumb (or dragging up): he catches
   it. On the ladder, flick down with the other thumb: he lets go.
5. **Lower to hang**: on the block past the second ladder (x 77–84, reached by that ladder at x 76), walk to its
   right edge and drag down: he turns and lowers himself to hang. Keep holding down: he stays. Drag up or toward the
   wall: he climbs back up. Drag down again: he lets go (a 6-tile drop, a hard landing).
6. **Thin floor**: on the catwalk over the pit (x 72–77), drag down: he drops through. The pit is a deadly fall in the
   gym, so he dies and comes back at the checkpoint (expected). A flick down with the other thumb on the catwalk does
   nothing.
7. **Zones**: the water at x 9–13 (now drawn as a teal pool) slows him to half speed; the slope at x 23–27 slides him down by himself (drag back
   to dig in, forward to speed up); on the high plateau (x 62–69) he sneaks slowly however far you drag, and stopping
   behind the low block (x 64) ducks him (hold with the other thumb to tuck in lower). The room at x 96–106 pulls the
   camera toward its centre.
8. **Grab**: rest a thumb still for a moment (nothing to grab until Step 6; check that it never jumps).
9. **Falls**: walk off that same edge (x 84): as he falls the camera looks down ahead of him, so the floor shows
   before he lands. The hard landing shakes a little; nothing else does.
10. **A Bluetooth controller or a keyboard**, if you have one: the stick's distance sets tiptoe, walk and run; on a
   keyboard A/D run and Q walks. Down at an edge lowers him; Down on the catwalk drops through.

Tell me what felt wrong: flicks too short or too long (28 px in 0.12 s), the hold too slow (0.22 s), the stick's
drag lengths (8 px tiptoe, 16–26 px walk, 36 px run), accidental jumps or climbs, the camera's hesitation and drift, and the phone model.

## Step 5R1 phone test: the 3D spike (owner; `docs/RENDER_3D_PLAN.md` §7)

The debug APK from PR #20's CI run (artifact `debug-apk`) opens the gym in **3D**. On the web build, add
`?render=3d` to the address. The chip at the top left ("3D 58 fps") opens a panel; its **2D game** button goes back
to the 2D game (the next launch opens 3D again).

1. **Phone and feel**: note the phone model. Play the gym for a minute (run, jump, climb, the bend at x 28–48):
   is it smooth, and does the camera turn with the track?
2. **Benchmark** (1 min): leave the phone at room temperature, not charging. Open the panel, tap **Benchmark 60 s**
   and don't touch the screen: Kes plays the gym's recorded run. At the end the panel shows the average frame rate
   and its p95/p99; tap **Copy report** and paste the text into the chat.
3. **Heat** (5 min): tap **Soak 5 min**, again hands off. At the end, copy the report again and say how the phone
   feels: cool, warm or hot. The report's frame rate for each 10 s shows whether it slowed as it warmed.
4. **Quality** (optional): the panel's **battery**, **balanced** and **high** buttons reload at that tier (the dot
   marks the current one); a benchmark on each tells which one the phone holds at 60 fps. The default is balanced.
5. **Load time**: close the app fully, open it again, and copy the report: `bootMs` is the time to the first frame.

The report holds the phone's GPU name, the render size, draw calls and triangles, an estimate of GPU memory, the
JavaScript heap, the battery level, the benchmark, the last log lines and the browser's user-agent string (the phone
model and Android version); nothing else about you.

### Step 5R1 results (the owner, 2026-12-12)

**Phone:** Xiaomi Redmi 9 (M2004J19G; the WebView reports M2004J19C, the same hardware), Android 12, WebView
Chrome 160, GPU **Mali-G52 MC2** (ANGLE over OpenGL ES 3.2), a 2020 budget phone. Device pixel ratio 2.51; the game's
stage is 851 × 400 CSS px (2133 × 1002 real pixels). Build 0.0.5 (production), the debug APK from PR #20.

**The owner's feel:** Battery smooth; Balanced smooth with a rare flicker or stutter; High visibly choppy. The panel
opened on Balanced at 30 fps (the default tier). The phone stayed **cool** after the 5 min soak.

| Run (gym replay) | Pixels drawn | Frames | Average | p50 / p95 / p99 | Worst | Over 33.4 ms | Pixels a second |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Battery, 60 s | 1279 × 601 = 0.77 MP | 3302 | 55.0 fps | 16.7 / 33.3 / 33.5 ms | 95.5 ms | 82 (2.5%) | 42 MP/s |
| Battery, 5 min soak | 0.77 MP | 16422 | 54.7 fps | 16.7 / 33.3 / 33.6 ms | 100 ms | 465 (2.8%) | 42 MP/s |
| Balanced, 60 s (4× MSAA) | 1706 × 802 = 1.37 MP | 1980 | 33.0 fps | 33.3 / 33.5 / 33.8 ms | 66.7 ms | 575 | 45 MP/s |
| High (the chip; no report) | 2133 × 1002 ≈ 2.14 MP | — | about 20 fps | — | — | — | about 43 MP/s |

Every run: 7 draw calls, 21.3k triangles, 12 geometries, 7 textures, 7 shader programs; first frame 0.87–0.91 s
after the app opened (boot 0.61–0.65 s); JavaScript heap 11–14 MB and flat (the soak started and ended at 11 MB);
GPU memory estimate 19 MB (Battery) and 63 MB (Balanced, the MSAA buffers). Battery charge 94% → 92% over the
5 min soak (the level reads in 1% steps: about 2% per 5 min at the owner's brightness).

**What the numbers say:**

- **The phone is limited by pixels, nothing else.** Every tier draws 42–45 million pixels a second: a frame costs
  about 23 ns per pixel drawn, so the frame time follows the render size. Draw calls and triangles are far below any
  limit, and 4× MSAA and the bigger shadow map cost almost nothing here (Balanced drew as many pixels a second as
  Battery without them). At the spike's look, 60 fps holds up to about 0.65 MP on this phone (render scale about
  0.55 of the screen); Battery's 0.77 MP sits on that edge, so 1 frame in 10 waits for the next refresh.
- **No heat and no slowdown:** the 10 s windows of the soak (52.5–58.4 fps) repeat with the course, not with time
  (the first minute averaged 54.5 fps, the last 54.8).
- **Memory and loading are small:** under 1 s to the first frame, a flat 11 MB heap.

**Verdict:** the numbers hold for real-time 3D on a 2020 budget phone; step 5R2 goes ahead (the owner's message).
What changes for 5R4: quality is set by pixels, measured on this phone (it becomes the **Low reference device**);
a frame-time governor picks the render scale (dynamic resolution) instead of a fixed default tier, so this phone
never opens at 30 fps again; every effect of the real look (post, fog, shafts, detail materials) gets a cost per
pixel measured here (`docs/RENDER_3D_PLAN.md` §3).

## Memory observations

- 50 level restarts return every counter to its baseline: 57 listeners, 1 timer (the overlay), 14 DOM nodes under the
  game root, 27 textures (11.6 MB), 165 display objects, 0 tweens, 0 audio voices (browser test).
- JS heap after the restart run: 40 MB (Chrome).

## Known limitations

- No real-device numbers yet (above). Software WebGL runs the game slower than real time; tests poll instead of timing.
- The render-scale part of quality tiers (internal height 1080/900/720) and the Battery 30 fps cap wait for 6D.
- Audio was checked offline (peak 0.61 under a worst-case burst), not yet on phone speakers.
