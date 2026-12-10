import { describe, expect, it } from 'vitest';
import { Button } from '../../src/core/InputTypes';
import { InputRouter } from '../../src/input/InputRouter';
import { TouchControls } from '../../src/input/TouchControls';
import { buildLayout, hitTest, TOUCH_METRICS } from '../../src/input/TouchLayout';

/**
 * Finger ownership (spec section 14.5) under Inside's controls (Step 4e part 2): one zone, the whole
 * screen; a moving finger and an other finger. A landscape phone: 844 × 390 CSS px.
 */
const W = 844;
const H = 390;
const START = { x: 150, y: 300 };

function setup(): { touch: TouchControls; router: InputRouter } {
  const touch = new TouchControls(buildLayout(W, H));
  return { touch, router: new InputRouter([touch]) };
}

/** Finger 1 lands and drags right by `dx` (it becomes the moving finger). */
function drag(touch: TouchControls, dx: number, t = 0): void {
  touch.begin(1, START.x, START.y, t);
  touch.move(1, START.x + dx, START.y, t + 16);
}

describe('touch layout', () => {
  it('nothing on screen but the pause icon, top right; every other point is the play zone', () => {
    const layout = buildLayout(W, H);
    const m = TOUCH_METRICS;
    expect(layout.pause.cx).toBe(W - m.pauseMarginPx - m.pauseDiameterPx / 2);
    expect(layout.pause.cy).toBe(m.pauseMarginPx + m.pauseDiameterPx / 2);
    for (const [x, y] of [
      [10, 10],
      [10, H - 10],
      [W / 2, H / 2],
      [W - 10, H - 10],
    ] as const) {
      expect(hitTest(layout, x, y)).toBe('screen');
    }
    expect(hitTest(layout, layout.pause.cx, layout.pause.cy)).toBe('pause');
    expect(hitTest(layout, -1, 10)).toBeNull();
  });

  it('the pause icon’s hit area extends 12 px past its edge', () => {
    const layout = buildLayout(W, H);
    const p = layout.pause;
    expect(hitTest(layout, p.cx - p.radius - TOUCH_METRICS.hitSlopPx + 1, p.cy)).toBe('pause');
    expect(hitTest(layout, p.cx - p.radius - TOUCH_METRICS.hitSlopPx - 1, p.cy)).toBe('screen');
  });

  it('the pause icon is a tap, not a held control', () => {
    const { touch, router } = setup();
    const p = touch.currentLayout.pause;
    touch.begin(1, p.cx, p.cy, 0);
    expect(router.takePause()).toBe(true);
    expect(router.takePause()).toBe(false);
    expect(router.nextFrame().held).toBe(0);
  });
});

describe('finger ownership (spec 14.5)', () => {
  it('two fingers: moving + the other finger’s tap jumps', () => {
    const { touch, router } = setup();
    drag(touch, 60);
    touch.begin(2, 700, 200, 20);
    touch.end(2, 60);
    const frame = router.nextFrame();
    expect(frame.moveX).toBeGreaterThan(0.8);
    expect(frame.held & Button.Jump).toBe(Button.Jump);
  });

  it('a third finger is ignored', () => {
    const { touch, router } = setup();
    drag(touch, -64);
    touch.begin(2, 700, 200, 20);
    touch.begin(3, 600, 100, 21);
    touch.end(3, 40);
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(-1);
    expect(frame.held).toBe(0);
    expect([...touch.roles().values()]).toEqual(['move', 'other']);
  });

  it('lifting the other finger keeps moving; lifting the moving finger keeps a hold', () => {
    const { touch, router } = setup();
    drag(touch, 64);
    touch.begin(2, 700, 200, 20);
    touch.update(20 + 220); // the other finger rests: Grab
    expect(router.nextFrame().held).toBe(Button.Gadget);
    touch.end(1, 260);
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(0);
    expect(frame.held).toBe(Button.Gadget);
    touch.end(2, 280);
    expect(router.nextFrame().held).toBe(0);
  });

  it('touchcancel releases only the cancelled finger, with no gesture', () => {
    const { touch, router } = setup();
    drag(touch, 64);
    touch.begin(2, 700, 200, 20);
    touch.cancel(2); // a cancelled quick touch is not a tap
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(1);
    expect(frame.held).toBe(0);
    touch.cancel(1);
    expect(router.nextFrame().moveX).toBe(0);
  });

  it('a resize mid-touch keeps every finger’s role', () => {
    const { touch, router } = setup();
    drag(touch, 64);
    touch.begin(2, 700, 200, 20);
    touch.update(260);
    touch.setLayout(buildLayout(700, 400));
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(1);
    expect(frame.held).toBe(Button.Gadget);
    expect(touch.currentLayout.pause.cx).toBe(700 - 14 - 22);
  });

  it('orientation change (release-all) clears every role; fingers still down stay released', () => {
    const { touch, router } = setup();
    drag(touch, 64);
    touch.begin(2, 700, 200, 20);
    touch.update(260);
    router.releaseAll();
    touch.move(1, START.x - 64, START.y, 300); // the old finger keeps moving: ignored
    touch.update(400);
    expect(router.nextFrame()).toEqual({ moveX: 0, moveY: 0, held: 0, aimMrad: 0 });
    drag(touch, 64, 500); // a fresh touch works again (id 1 is free)
    expect(router.nextFrame().moveX).toBe(1);
  });

  it('no drift: a moving finger resting inside the deadzone outputs exactly zero', () => {
    const { touch, router } = setup();
    touch.begin(1, START.x, START.y, 0);
    touch.move(1, START.x + 14, START.y - 9, 16);
    touch.move(1, START.x + 6, START.y - 4, 32);
    const frame = router.nextFrame();
    expect(Object.is(frame.moveX, 0)).toBe(true);
    expect(Object.is(frame.moveY, 0)).toBe(true);
  });

  it('diagonals are never faster than straight lines', () => {
    const { touch, router } = setup();
    touch.begin(1, START.x, START.y, 0);
    touch.move(1, START.x + 200, START.y + 210, 16);
    const frame = router.nextFrame();
    expect(Math.hypot(frame.moveX, frame.moveY)).toBeCloseTo(1, 9);
    expect(frame.moveY).toBeGreaterThanOrEqual(0.6); // a drag more down than sideways is Down
  });

  it('a tap shorter than one tick is latched into the next tick, then released', () => {
    const { touch, router } = setup();
    drag(touch, 64);
    touch.begin(2, 700, 200, 20);
    touch.end(2, 30);
    expect(router.nextFrame().held).toBe(Button.Jump);
    expect(router.nextFrame().held).toBe(0);
  });
});
