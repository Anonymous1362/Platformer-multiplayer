import { describe, expect, it } from 'vitest';
import { Button } from '../../src/core/InputTypes';
import { standingHints } from '../../src/core/player/Standing';
import { InputRouter } from '../../src/input/InputRouter';
import { TouchControls } from '../../src/input/TouchControls';
import {
  classifyGesture,
  GESTURE,
  NO_GESTURE_CONTEXT,
  swipePressesJump,
  type GestureContext,
} from '../../src/input/TouchGestures';
import { buildLayout, hitTest, presetButtons, type TouchLayout } from '../../src/input/TouchLayout';
import { WALK_DEFLECTION } from '../../src/input/ControlStyle';
import { Harness, makeLevel } from '../fixtures/levels';

/** GAME_DESIGN §3.2 (Step 4e): touch Gestures (the default) and Buttons. A landscape phone: 844 × 390. */
const W = 844;
const H = 390;
const LEFT = { x: 200, y: 250 };
const RIGHT = { x: 620, y: 250 };

function gestures(options: { preset?: 'classic' | 'leftHanded' } = {}): {
  touch: TouchControls;
  router: InputRouter;
  layout: TouchLayout;
} {
  const layout = buildLayout(W, H, { mode: 'gestures', ...options });
  const touch = new TouchControls(layout);
  return { touch, router: new InputRouter([touch]), layout };
}

function swipe(touch: TouchControls, id: number, dy: number, t0 = 0): void {
  touch.begin(id, RIGHT.x, RIGHT.y, t0);
  touch.move(id, RIGHT.x + 2, RIGHT.y + dy / 2, t0 + 16);
  touch.move(id, RIGHT.x + 3, RIGHT.y + dy, t0 + 32);
}

describe('gesture recognition', () => {
  it('classifies swipes, holds, sideways slides and the undecided', () => {
    expect(classifyGesture(0, -GESTURE.swipePx, 40)).toBe('swipeUp');
    expect(classifyGesture(10, GESTURE.swipePx + 4, 40)).toBe('swipeDown');
    expect(classifyGesture(GESTURE.swipePx, 6, 40)).toBe('none');
    expect(classifyGesture(4, -6, GESTURE.holdMs)).toBe('hold');
    expect(classifyGesture(4, -6, GESTURE.holdMs - 1)).toBeNull();
    expect(classifyGesture(18, 0, GESTURE.holdMs)).toBeNull(); // moved too far for a hold, not yet a swipe
    expect(classifyGesture(18, 0, GESTURE.decideWithinMs)).toBe('none');
  });

  it('a swipe up jumps, except at a ladder (it climbs) unless the move thumb points sideways', () => {
    expect(swipePressesJump('swipeUp', NO_GESTURE_CONTEXT, false)).toBe(true);
    const atLadder: GestureContext = { ...NO_GESTURE_CONTEXT, climbUp: true };
    expect(swipePressesJump('swipeUp', atLadder, false)).toBe(false);
    expect(swipePressesJump('swipeUp', atLadder, true)).toBe(true);
    const onLadder: GestureContext = { ...NO_GESTURE_CONTEXT, onLadder: true };
    expect(swipePressesJump('swipeUp', onLadder, false)).toBe(false);
    expect(swipePressesJump('swipeUp', onLadder, true)).toBe(true);
  });

  it('a swipe down presses Jump only on a one-way floor (drop through), not above a ladder', () => {
    expect(swipePressesJump('swipeDown', NO_GESTURE_CONTEXT, false)).toBe(false);
    const thin: GestureContext = { ...NO_GESTURE_CONTEXT, dropThrough: true };
    expect(swipePressesJump('swipeDown', thin, false)).toBe(true);
    expect(swipePressesJump('swipeDown', { ...thin, climbDown: true }, false)).toBe(false);
  });
});

describe('gestures layout', () => {
  it('has no buttons but pause; the left half moves, the right half acts; left-handed mirrors', () => {
    const { layout } = gestures();
    expect(layout.buttons.map((b) => b.role)).toEqual(['pause']);
    expect(hitTest(layout, 10, 10)).toBe('move');
    expect(hitTest(layout, LEFT.x, LEFT.y)).toBe('move');
    expect(hitTest(layout, RIGHT.x, RIGHT.y)).toBe('action');
    const pause = layout.buttons[0];
    expect(pause && hitTest(layout, pause.cx, pause.cy)).toBe('pause');
    const mirrored = gestures({ preset: 'leftHanded' }).layout;
    expect(hitTest(mirrored, LEFT.x, LEFT.y)).toBe('action');
    expect(hitTest(mirrored, RIGHT.x, RIGHT.y)).toBe('move');
  });
});

describe('gestures: the move thumb', () => {
  it('drags anywhere on its half; a short drag walks, a long one runs', () => {
    const { touch, router } = gestures();
    touch.begin(1, 40, 60, 0);
    touch.move(1, 70, 60, 10);
    const walk = router.nextFrame().moveX;
    expect(walk).toBeGreaterThan(0.2);
    expect(walk).toBeLessThan(0.65);
    touch.move(1, 140, 60, 20);
    expect(router.nextFrame().moveX).toBe(1);
  });

  it('the stick’s centre trails the thumb, so turning around takes one radius', () => {
    const { touch, router } = gestures();
    touch.begin(1, LEFT.x - 150, LEFT.y, 0);
    touch.move(1, LEFT.x + 150, LEFT.y, 10);
    expect(router.nextFrame().moveX).toBe(1);
    touch.move(1, LEFT.x + 150 - 128, LEFT.y, 20);
    expect(router.nextFrame().moveX).toBe(-1);
  });

  it('sends Up or Down only when dragged more up or down than sideways', () => {
    const { touch, router } = gestures();
    touch.begin(1, LEFT.x, LEFT.y, 0);
    touch.move(1, LEFT.x + 60, LEFT.y + 40, 10);
    const running = router.nextFrame();
    expect(running.moveX).toBeGreaterThan(0.65);
    expect(running.moveY).toBe(0);
    touch.move(1, LEFT.x + 10, LEFT.y - 64, 20);
    expect(router.nextFrame().moveY).toBeLessThan(-0.6);
  });

  it('runs whatever the control style (no Run button in Gestures)', () => {
    const { touch, router } = gestures();
    touch.setStyle('extended');
    touch.begin(1, LEFT.x, LEFT.y, 0);
    touch.move(1, LEFT.x + 90, LEFT.y, 10);
    expect(router.nextFrame().moveX).toBe(1);
  });
});

describe('gestures: the action thumb', () => {
  it('swipe up: one Jump press, Up held until the finger lifts', () => {
    const { touch, router } = gestures();
    swipe(touch, 2, -40);
    const first = router.nextFrame();
    expect(first.held & Button.Jump).toBe(Button.Jump);
    expect(first.moveY).toBe(-1);
    const second = router.nextFrame();
    expect(second.held).toBe(0);
    expect(second.moveY).toBe(-1);
    touch.end(2);
    expect(router.nextFrame().moveY).toBe(-1); // one more tick after the lift
    expect(router.nextFrame().moveY).toBe(0);
  });

  it('swipe down: Down held (crouch, slide when running) until the finger lifts; no Jump', () => {
    const { touch, router } = gestures();
    touch.begin(1, LEFT.x, LEFT.y, 0);
    touch.move(1, LEFT.x + 80, LEFT.y, 5);
    swipe(touch, 2, 40, 10);
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(1);
    expect(frame.moveY).toBe(1);
    expect(frame.held).toBe(0);
    touch.end(2);
    router.nextFrame();
    expect(router.nextFrame().moveY).toBe(0);
  });

  it('press and hold grabs after the hold time; lifting lets go', () => {
    const { touch, router } = gestures();
    touch.begin(2, RIGHT.x, RIGHT.y, 1000);
    touch.update(1000 + GESTURE.holdMs - 10);
    expect(router.nextFrame().held).toBe(0);
    touch.move(2, RIGHT.x + 4, RIGHT.y - 3, 1000 + GESTURE.holdMs - 5);
    touch.update(1000 + GESTURE.holdMs);
    expect(touch.currentGesture).toBe('hold');
    expect(router.nextFrame().held).toBe(Button.Gadget);
    expect(router.nextFrame().held).toBe(Button.Gadget);
    touch.end(2);
    expect(router.nextFrame().held).toBe(0);
  });

  it('a tap and a sideways slide do nothing', () => {
    const { touch, router } = gestures();
    touch.begin(2, RIGHT.x, RIGHT.y, 0);
    touch.move(2, RIGHT.x + 5, RIGHT.y - 5, 60);
    touch.end(2);
    expect(router.nextFrame()).toEqual({ moveX: 0, moveY: 0, held: 0, aimMrad: 0 });
    touch.begin(3, RIGHT.x, RIGHT.y, 100);
    touch.move(3, RIGHT.x + 60, RIGHT.y + 10, 120);
    touch.update(100 + GESTURE.holdMs + 50);
    expect(touch.currentGesture).toBe('none');
    expect(router.nextFrame()).toEqual({ moveX: 0, moveY: 0, held: 0, aimMrad: 0 });
  });

  it('the first gesture wins: a swipe never becomes a hold, a hold never becomes a swipe', () => {
    const { touch, router } = gestures();
    swipe(touch, 2, -40);
    touch.move(2, RIGHT.x, RIGHT.y, 400);
    touch.update(800);
    expect(touch.currentGesture).toBe('swipeUp');
    touch.end(2);
    router.nextFrame();
    touch.begin(3, RIGHT.x, RIGHT.y, 1000);
    touch.update(1000 + GESTURE.holdMs);
    touch.move(3, RIGHT.x, RIGHT.y + 80, 1300);
    expect(touch.currentGesture).toBe('hold');
    const frame = router.nextFrame();
    expect(frame.moveY).toBe(0);
    expect(frame.held).toBe(Button.Gadget);
  });

  it('a flick too fast for a move event still counts as it lifts', () => {
    const { touch, router } = gestures();
    touch.begin(2, RIGHT.x, RIGHT.y, 0);
    touch.move(2, RIGHT.x, RIGHT.y - 50); // the lift position, no time: only swipes are recognized
    touch.end(2);
    const frame = router.nextFrame();
    expect(frame.held & Button.Jump).toBe(Button.Jump);
    expect(frame.moveY).toBe(-1);
    expect(router.nextFrame().moveY).toBe(0);
  });

  it('two thumbs: moving and swiping at once; a second finger on the action half is ignored', () => {
    const { touch, router } = gestures();
    touch.begin(1, LEFT.x, LEFT.y, 0);
    touch.move(1, LEFT.x + 70, LEFT.y, 5);
    swipe(touch, 2, -40, 10);
    touch.begin(3, RIGHT.x + 100, RIGHT.y, 20);
    touch.move(3, RIGHT.x + 100, RIGHT.y + 60, 30);
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(1);
    expect(frame.moveY).toBe(-1);
    expect(frame.held).toBe(Button.Jump);
    touch.end(2);
    router.nextFrame();
    expect(router.nextFrame().moveX).toBe(1); // lifting the action thumb keeps the move thumb
  });

  it('a new touch mode or releaseAll lets go of everything', () => {
    const { touch, router } = gestures();
    touch.begin(1, LEFT.x, LEFT.y, 0);
    touch.move(1, LEFT.x + 70, LEFT.y, 5);
    touch.begin(2, RIGHT.x, RIGHT.y, 0);
    touch.update(GESTURE.holdMs);
    touch.setLayout(buildLayout(W, H, { mode: 'buttons' }));
    expect(router.nextFrame()).toEqual({ moveX: 0, moveY: 0, held: 0, aimMrad: 0 });
    expect(touch.currentGesture).toBeNull();
  });
});

describe('buttons mode', () => {
  it('Standard shows Jump and Grab; Extended adds Run and Crouch; Simple hides Grab', () => {
    const roles = (layout: TouchLayout): string[] => layout.buttons.map((b) => b.role).sort();
    expect(roles(buildLayout(W, H, { mode: 'buttons' }))).toEqual(['gadget', 'jump', 'pause']);
    expect(roles(buildLayout(W, H, { mode: 'buttons', style: 'extended' }))).toEqual([
      'crouch',
      'gadget',
      'jump',
      'pause',
      'run',
    ]);
    expect(presetButtons('simple', 'extended').map((b) => b.role)).toEqual(['jump', 'run', 'crouch']);
    // Every Extended button sits inside a phone screen without covering another.
    const layout = buildLayout(W, H, { mode: 'buttons', style: 'extended' });
    for (const a of layout.buttons) {
      for (const b of layout.buttons) {
        if (a === b) continue;
        expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThan(a.radius + b.radius);
      }
    }
  });

  it('Extended: the stick walks; a Run tap runs until the stick thumb lifts, so the thumb can jump', () => {
    const layout = buildLayout(W, H, { mode: 'buttons', style: 'extended' });
    const touch = new TouchControls(layout);
    touch.setStyle('extended');
    const router = new InputRouter([touch]);
    const at = (role: string): { x: number; y: number } => {
      const b = layout.buttons.find((button) => button.role === role);
      if (!b) throw new Error(role);
      return { x: b.cx, y: b.cy };
    };
    touch.begin(1, 150, 300, 0);
    touch.move(1, 214, 300, 1);
    expect(router.nextFrame().moveX).toBe(WALK_DEFLECTION);
    const run = at('run');
    touch.begin(2, run.x, run.y, 2);
    touch.end(2);
    expect(router.nextFrame().moveX).toBe(1);
    expect(touch.view().held.has('run')).toBe(true);
    const jump = at('jump');
    touch.begin(3, jump.x, jump.y, 3);
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(1);
    expect(frame.held).toBe(Button.Jump);
    touch.end(3);
    touch.end(1);
    touch.begin(4, 150, 300, 4);
    touch.move(4, 214, 300, 5);
    expect(router.nextFrame().moveX).toBe(WALK_DEFLECTION);
    const crouch = at('crouch');
    touch.begin(5, crouch.x, crouch.y, 6);
    touch.end(5);
    expect(router.nextFrame().moveY).toBe(1);
    expect(router.crouchToggled).toBe(true);
  });
});

/**
 * Floor top y = 640. A ladder at col 9 (centre 608) rows 6–9 beside a block whose top is y = 384; a
 * one-way catwalk at row 7 (top 448) over cols 16–21.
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

  it('a swipe up at a ladder climbs it (it would let go if it also jumped)', () => {
    const h = new Harness(SET);
    h.standAt(600, 640);
    const { touch, router } = gestures();
    play(h, touch, router, 1);
    swipe(touch, 2, -40);
    play(h, touch, router, 60);
    expect(h.player.mode).toBe('ladder');
    expect(h.player.y).toBeLessThan(640 - 100);
    expect(h.eventsOf('jumped')).toHaveLength(0);
    touch.end(2);
  });

  it('a swipe up on open ground jumps', () => {
    const h = new Harness(SET);
    h.standAt(200, 640);
    const { touch, router } = gestures();
    play(h, touch, router, 1);
    swipe(touch, 2, -40);
    play(h, touch, router, 2);
    expect(h.eventsOf('jumped')).toHaveLength(1);
  });

  it('a swipe down on a one-way catwalk drops through; on solid ground it crouches', () => {
    const h = new Harness(SET);
    h.standAt(18 * 64, 448);
    const { touch, router } = gestures();
    play(h, touch, router, 1);
    swipe(touch, 2, 40);
    play(h, touch, router, 2);
    expect(h.eventsOf('droppedThrough')).toHaveLength(1);
    touch.end(2);
    play(h, touch, router, 90);
    expect(h.player.y).toBe(640);
    swipe(touch, 3, 40, 2000);
    play(h, touch, router, 5);
    expect(h.player.crouching).toBe(true);
    expect(h.eventsOf('jumped')).toHaveLength(0);
  });
});
