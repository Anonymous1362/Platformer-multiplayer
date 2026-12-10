import { describe, expect, it } from 'vitest';
import { GameConfig } from '../../src/core/GameConfig';
import { quantizeAxis } from '../../src/core/InputSanitize';
import { Button } from '../../src/core/InputTypes';
import { paceFor } from '../../src/core/player/PlayerBody';
import { standingHints } from '../../src/core/player/Standing';
import { InputRouter } from '../../src/input/InputRouter';
import { TouchControls } from '../../src/input/TouchControls';
import {
  classifyOther,
  DRAG,
  dragDeflection,
  dragStick,
  flickDownSends,
  flickUpJumps,
  FlickUpDetector,
  GESTURE,
  isTap,
  NO_GESTURE_CONTEXT,
  startsMoving,
  type GestureContext,
} from '../../src/input/TouchGestures';
import { buildLayout } from '../../src/input/TouchLayout';
import { Harness, makeLevel } from '../fixtures/levels';

/** GAME_DESIGN §3.2 (Step 4e part 2): Inside's touch gestures. A landscape phone: 844 × 390. */
const W = 844;
const H = 390;
const A = { x: 200, y: 250 };
const B = { x: 620, y: 250 };

function rig(): { touch: TouchControls; router: InputRouter } {
  const touch = new TouchControls(buildLayout(W, H));
  return { touch, router: new InputRouter([touch]) };
}

/** Finger `id` lands at A and drags right by `dx` (the moving finger). */
function move(touch: TouchControls, id: number, dx: number, t0 = 0): void {
  touch.begin(id, A.x, A.y, t0);
  touch.move(id, A.x + dx / 2, A.y, t0 + 16);
  touch.move(id, A.x + dx, A.y, t0 + 32);
}

/** The other finger `id` flicks by `dy` at B. */
function flick(touch: TouchControls, id: number, dy: number, t0: number): void {
  touch.begin(id, B.x, B.y, t0);
  touch.move(id, B.x + 2, B.y + dy / 2, t0 + 16);
  touch.move(id, B.x + 3, B.y + dy, t0 + 32);
  touch.end(id, t0 + 48);
}

const LADDER: GestureContext = { ...NO_GESTURE_CONTEXT, onLadder: true };
const AT_LADDER: GestureContext = { ...NO_GESTURE_CONTEXT, climbUp: true };
const THIN: GestureContext = { ...NO_GESTURE_CONTEXT, dropThrough: true };

describe('gesture rules', () => {
  it('the other finger: flicks, holds, sideways slides and the undecided', () => {
    expect(classifyOther(0, -GESTURE.flickPx, 50)).toBe('flickUp');
    expect(classifyOther(5, GESTURE.flickPx, 50)).toBe('flickDown');
    expect(classifyOther(GESTURE.flickPx, 5, 50)).toBe('none');
    expect(classifyOther(3, 3, GESTURE.holdMs)).toBe('hold');
    expect(classifyOther(3, 3, GESTURE.holdMs - 1)).toBeNull();
    expect(classifyOther(20, 0, GESTURE.decideWithinMs)).toBe('none');
    expect(isTap(3, 3, 100)).toBe(true);
    expect(isTap(3, 3, GESTURE.holdMs)).toBe(false);
    expect(isTap(20, 0, 100)).toBe(false);
    expect(startsMoving(GESTURE.moveStartPx, 0)).toBe(true);
    expect(startsMoving(6, 6)).toBe(false);
    expect(GESTURE.moveStartPx).toBeGreaterThan(DRAG.deadPx); // a first drag tiptoes at once
  });

  it('the moving finger’s flick up jumps, except at a ladder unless the thumb points sideways', () => {
    expect(flickUpJumps(NO_GESTURE_CONTEXT, false)).toBe(true);
    expect(flickUpJumps(LADDER, false)).toBe(false);
    expect(flickUpJumps(AT_LADDER, false)).toBe(false);
    expect(flickUpJumps(LADDER, true)).toBe(true);
  });

  it('the other finger’s flick down: Down (lets go, lowers off an edge); on a ladder with Jump; never through a thin floor', () => {
    expect(flickDownSends(NO_GESTURE_CONTEXT)).toEqual({ down: true, jump: false });
    expect(flickDownSends(LADDER)).toEqual({ down: true, jump: true });
    expect(flickDownSends(THIN)).toEqual({ down: false, jump: false });
    // On a thin floor above a ladder, Down climbs down the ladder instead.
    expect(flickDownSends({ ...THIN, climbDown: true })).toEqual({ down: true, jump: false });
  });

  it('a flick up fires once per flick: a long rise never jumps twice', () => {
    const d = new FlickUpDetector();
    d.reset(0, 300, 0);
    expect(d.push(0, 290, 16)).toBe(false);
    expect(d.push(0, 270, 32)).toBe(true);
    expect(d.push(0, 240, 48)).toBe(false);
    expect(d.push(0, 200, 64)).toBe(false);
    // It slows down, then flicks again.
    expect(d.push(1, 199, 100)).toBe(false);
    expect(d.push(1, 185, 116)).toBe(false);
    expect(d.push(1, 165, 132)).toBe(true);
  });

  it('a slow rise is a climb, not a flick; a rest re-arms it', () => {
    const d = new FlickUpDetector();
    d.reset(0, 300, 0);
    for (let i = 1; i <= 10; i += 1) expect(d.push(0, 300 - i * 5, i * 50)).toBe(false);
    d.reset(0, 300, 1000);
    expect(d.push(0, 260, 1030)).toBe(true);
    d.idle(1030 + GESTURE.flickWindowMs);
    // A steady rise at 0.15 px/ms, one event a frame: about 20 px in any window, never a flick.
    for (let i = 1; i <= 12; i += 1) expect(d.push(0, 260 - i * 2.5, 1150 + i * 16)).toBe(false);
    expect(d.push(0, 200, 1150 + 13 * 16)).toBe(true); // then a quick 30 px
  });

  it('a flick after a rest counts from where the finger rested, however late its events arrive', () => {
    // No events while the finger rests: the last one before a gap is where the flick starts.
    const d = new FlickUpDetector();
    d.reset(0, 300, 0);
    expect(d.push(0, 270, 1000)).toBe(true);
    // A slow runner delivers a flick's two events a few frames apart (CI renders a few frames a second).
    const e = new FlickUpDetector();
    e.reset(0, 300, 0);
    expect(e.push(0, 290, 1000)).toBe(false);
    expect(e.push(0, 260, 1300)).toBe(true);
  });
});

/** Kes's pace (u/s) for a stick x after the replay's quantization. */
const pace = (x: number): number => paceFor(quantizeAxis(x) / GameConfig.input.axisSteps);

describe('the drag’s length sets the pace (owner’s phone test, 2026-12-10)', () => {
  const P = GameConfig.player;

  it('a short drag runs: tiptoe from 8 px, walk at 16–26 px, run from 36 px', () => {
    expect(dragDeflection(0)).toBe(0);
    expect(dragDeflection(DRAG.deadPx)).toBe(0);
    expect(pace(dragDeflection(DRAG.deadPx + 1))).toBeGreaterThanOrEqual(P.tiptoeSpeedUps);
    expect(pace(dragDeflection(DRAG.deadPx + 1))).toBeLessThan(P.walkSpeedUps);
    for (const d of [DRAG.walkPx + 1, 20, DRAG.walkTopPx])
      expect(pace(dragDeflection(d))).toBe(P.walkSpeedUps);
    expect(pace(dragDeflection(31))).toBeGreaterThan(P.walkSpeedUps);
    expect(pace(dragDeflection(31))).toBeLessThan(P.runSpeedUps);
    for (const d of [DRAG.runPx, DRAG.runPx + 4, 200]) expect(pace(dragDeflection(d))).toBe(P.runSpeedUps);
    expect(dragDeflection(DRAG.runPx)).toBe(1);
  });

  it('the pace never drops as the drag gets longer', () => {
    let last = 0;
    for (let d = 0; d <= 60; d += 0.25) {
      const m = dragDeflection(d);
      expect(m).toBeGreaterThanOrEqual(last);
      last = m;
    }
  });

  it('a thumb drifting up or down while running still runs, and never climbs', () => {
    const drift = dragStick(DRAG.runPx, -DRAG.runPx * 0.9);
    expect(drift.x).toBe(1);
    expect(drift.y).toBe(0);
    expect(dragStick(-20, 12).x).toBe(-dragDeflection(Math.hypot(20, 12)));
    // More up than sideways: Up, at the drag's full length.
    const up = dragStick(5, -DRAG.walkTopPx);
    expect(up.y).toBeLessThanOrEqual(-GameConfig.input.downThreshold);
    expect(Math.hypot(up.x, up.y)).toBeCloseTo(up.magnitude, 9);
  });

  it('turning around from a run takes one trail and one run distance', () => {
    const { touch, router } = rig();
    touch.begin(1, 400, 200, 0);
    touch.move(1, 400 + 120, 200, 16);
    expect(router.nextFrame().moveX).toBe(1);
    touch.move(1, 400 + 120 - DRAG.trailPx - DRAG.runPx, 200, 300);
    expect(router.nextFrame().moveX).toBe(-1);
  });
});

describe('finger roles', () => {
  it('a first finger that drags is the moving finger: a short drag walks, a little further runs', () => {
    const { touch, router } = rig();
    move(touch, 1, 20);
    expect(touch.roles().get(1)).toBe('move');
    expect(pace(router.nextFrame().moveX)).toBe(GameConfig.player.walkSpeedUps);
    touch.move(1, A.x + DRAG.runPx, A.y, 48);
    expect(router.nextFrame().moveX).toBe(1);
  });

  it('either side of the screen moves; the stick starts where the finger lands and trails it', () => {
    const { touch, router } = rig();
    touch.begin(1, 700, 100, 0);
    touch.move(1, 700 - 200, 100, 16);
    expect(router.nextFrame().moveX).toBe(-1);
    // Turning around is quick: the centre followed the thumb.
    touch.move(1, 700 - 200 + 100, 100, 400);
    expect(router.nextFrame().moveX).toBeGreaterThan(0.2);
  });

  it('sends Up or Down only when dragged more up or down than sideways', () => {
    const { touch, router } = rig();
    touch.begin(1, A.x, A.y, 0);
    touch.move(1, A.x + 60, A.y + 40, 400);
    expect(router.nextFrame().moveY).toBe(0);
    touch.move(1, A.x + 20, A.y + 64, 800);
    expect(router.nextFrame().moveY).toBeGreaterThan(0.6);
  });

  it('a first finger that rests still is the other finger, holding Grab until it lifts', () => {
    const { touch, router } = rig();
    touch.begin(1, B.x, B.y, 0);
    touch.update(GESTURE.holdMs - 1);
    expect(router.nextFrame().held).toBe(0);
    touch.update(GESTURE.holdMs);
    expect(touch.roles().get(1)).toBe('other');
    expect(router.nextFrame().held).toBe(Button.Gadget);
    // A second finger now moves, while the first keeps holding.
    move(touch, 2, 70, 300);
    expect(touch.roles().get(2)).toBe('move');
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(1);
    expect(frame.held).toBe(Button.Gadget);
    touch.end(1, 400);
    expect(router.nextFrame().held).toBe(0);
  });

  it('a tap with one finger alone does nothing', () => {
    const { touch, router } = rig();
    touch.begin(1, B.x, B.y, 0);
    touch.end(1, 60);
    expect(router.nextFrame()).toEqual({ moveX: 0, moveY: 0, held: 0, aimMrad: 0 });
  });

  it('two fingers landing together: the first is the moving finger, the second the other finger', () => {
    const { touch, router } = rig();
    touch.begin(1, A.x, A.y, 0);
    touch.begin(2, B.x, B.y, 5);
    expect(touch.roles().get(1)).toBe('move');
    expect(touch.roles().get(2)).toBe('other');
    touch.end(2, 60); // the other finger's tap
    expect(router.nextFrame().held & Button.Jump).toBe(Button.Jump);
  });
});

describe('the moving finger', () => {
  it('a flick up mid-drag jumps once, and Up is sent while the thumb stays up', () => {
    const { touch, router } = rig();
    move(touch, 1, 70);
    router.nextFrame();
    touch.move(1, A.x + 70, A.y - 15, 200);
    touch.move(1, A.x + 70, A.y - 45, 216);
    const frame = router.nextFrame();
    expect(frame.held & Button.Jump).toBe(Button.Jump);
    expect(router.nextFrame().held).toBe(0);
  });

  it('a slow drag up does not jump (it climbs)', () => {
    const { touch, router } = rig();
    touch.begin(1, A.x, A.y, 0);
    for (let i = 1; i <= 12; i += 1) touch.move(1, A.x, A.y - i * 6, i * 60);
    const frame = router.nextFrame();
    expect(frame.held).toBe(0);
    expect(frame.moveY).toBeLessThanOrEqual(-0.6);
  });

  it('at a ladder a flick up climbs instead of jumping', () => {
    const { touch, router } = rig();
    touch.setContext(AT_LADDER);
    touch.begin(1, A.x, A.y, 0);
    touch.move(1, A.x, A.y - 20, 16);
    touch.move(1, A.x, A.y - 50, 32);
    const frame = router.nextFrame();
    expect(frame.held).toBe(0);
    expect(frame.moveY).toBeLessThanOrEqual(-0.6);
  });
});

describe('the other finger', () => {
  it('a tap or a flick up presses Jump for one tick', () => {
    for (const gesture of ['tap', 'flick'] as const) {
      const { touch, router } = rig();
      move(touch, 1, 70);
      if (gesture === 'tap') {
        touch.begin(2, B.x, B.y, 100);
        touch.end(2, 150);
      } else {
        flick(touch, 2, -40, 100);
      }
      expect(router.nextFrame().held & Button.Jump).toBe(Button.Jump);
      expect(router.nextFrame().held).toBe(0);
    }
  });

  it('a flick down sends Down for one tick (lets go, lowers off an edge)', () => {
    const { touch, router } = rig();
    move(touch, 1, 70, 100);
    flick(touch, 2, 40, 200);
    const frame = router.nextFrame();
    expect(frame.moveY).toBe(1);
    expect(frame.held).toBe(0);
    expect(router.nextFrame().moveY).toBe(0);
  });

  it('a flick down on a ladder sends Down + Jump (let go, no leap); on a thin floor, nothing', () => {
    const ladder = rig();
    ladder.touch.setContext(LADDER);
    move(ladder.touch, 1, 0.1);
    flick(ladder.touch, 2, 40, 100);
    const f = ladder.router.nextFrame();
    expect(f.moveY).toBe(1);
    expect(f.held & Button.Jump).toBe(Button.Jump);
    const thin = rig();
    thin.touch.setContext(THIN);
    move(thin.touch, 1, 70);
    flick(thin.touch, 2, 40, 100);
    const g = thin.router.nextFrame();
    expect(g.moveY).toBe(0);
    expect(g.held).toBe(0);
  });

  it('a sideways slide or a slow wander does nothing; the first gesture wins', () => {
    const { touch, router } = rig();
    move(touch, 1, 70);
    touch.begin(2, B.x, B.y, 100);
    touch.move(2, B.x + 40, B.y, 120);
    touch.move(2, B.x + 40, B.y - 40, 140); // too late: it was already a slide
    touch.end(2, 160);
    expect(router.nextFrame().held).toBe(0);
    touch.begin(3, B.x, B.y, 200);
    touch.update(200 + GESTURE.holdMs); // a hold
    touch.move(3, B.x, B.y - 40, 500); // never becomes a flick
    expect(router.nextFrame().held).toBe(Button.Gadget);
  });

  it('a flick too fast for a move event still counts as it lifts', () => {
    const { touch, router } = rig();
    move(touch, 1, 70);
    touch.begin(2, B.x, B.y, 100);
    touch.move(2, B.x, B.y - 40); // the lift position, no time
    touch.end(2);
    expect(router.nextFrame().held & Button.Jump).toBe(Button.Jump);
  });
});

/**
 * Floor top y = 640. A ladder at col 9 (centre 608) rows 6–9 beside a block whose top is y = 384; a thin
 * floor at row 7 (top 448) over cols 16–21.
 */
const SET = makeLevel(
  [
    '##########################',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........H#####..........#',
    '#........H#####.======...#',
    '#........H#####..........#',
    '#........H#####..........#',
    '##########################',
    '##########################',
  ],
  { spawn: [2, 9] },
);

describe('gestures in the simulation (with the scene’s standing hints)', () => {
  function play(h: Harness, touch: TouchControls, router: InputRouter, ticks: number): void {
    for (let i = 0; i < ticks; i += 1) {
      touch.setContext(standingHints(h.player, { level: h.level, platforms: h.world.platforms }));
      h.step(router.nextFrame());
    }
  }

  it('a flick up with the moving finger at a ladder climbs it', () => {
    const h = new Harness(SET);
    h.standAt(600, 640);
    const { touch, router } = rig();
    play(h, touch, router, 1);
    touch.begin(1, A.x, A.y, 0);
    touch.move(1, A.x, A.y - 30, 16);
    touch.move(1, A.x, A.y - 70, 32);
    play(h, touch, router, 60);
    expect(h.player.mode).toBe('ladder');
    expect(h.player.y).toBeLessThan(640 - 100);
    expect(h.eventsOf('jumped')).toHaveLength(0);
  });

  it('the other finger’s tap on open ground jumps', () => {
    const h = new Harness(SET);
    h.standAt(200, 640);
    const { touch, router } = rig();
    move(touch, 1, 0.1);
    play(h, touch, router, 1);
    touch.begin(2, B.x, B.y, 100);
    touch.end(2, 140);
    play(h, touch, router, 2);
    expect(h.eventsOf('jumped')).toHaveLength(1);
  });

  it('on a thin floor the other finger’s flick down does nothing; the moving finger’s drag down drops through', () => {
    const h = new Harness(SET);
    h.standAt(18 * 64, 448);
    const { touch, router } = rig();
    move(touch, 1, 0.1);
    play(h, touch, router, 1);
    flick(touch, 2, 40, 100);
    play(h, touch, router, 5);
    expect(h.eventsOf('droppedThrough')).toHaveLength(0);
    expect(h.player.grounded).toBe(true);
    touch.move(1, A.x, A.y + 70, 400);
    play(h, touch, router, 2);
    expect(h.eventsOf('droppedThrough')).toHaveLength(1);
    play(h, touch, router, 90);
    expect(h.player.y).toBe(640);
    expect(h.player.crouching).toBe(false);
  });
});
