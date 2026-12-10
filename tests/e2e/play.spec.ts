import { expect, test, type Page } from '@playwright/test';

/**
 * Pass 1D: the test arena is playable with keyboard, a standard gamepad, and multi-touch, and input
 * never sticks after a blur. Uses the read-only `?test=1` probe (`window.__CD_TEST__.sim()`).
 */

interface Probe {
  tick: number;
  paused: boolean;
  counts: { enemies: number; pickups: number };
  lastFrame: { moveX: number; moveY: number; held: number; aimMrad: number };
  players: { x: number; y: number; vx: number; vy: number; mode: string; grounded: boolean }[];
}

async function probe(page: Page): Promise<Probe> {
  return page.evaluate(() => {
    const sim = window.__CD_TEST__?.sim();
    if (!sim) throw new Error('no running level');
    return JSON.parse(JSON.stringify(sim)) as Probe;
  });
}

async function boot(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?test=1&level=test_arena');
  await page.waitForSelector('#game-root[data-ready="true"]');
  await expect.poll(async () => (await probe(page)).tick, { timeout: 10_000 }).toBeGreaterThan(5);
  return errors;
}

const JUMP_BIT = 1;

test('keyboard: run, jump, pause and resume', async ({ page }) => {
  // The fixed jump (Step 4) stays in the air 27 ticks at 1.0 g, and under software WebGL a slow CI runner
  // manages only a few ticks a second: the waits are long.
  test.setTimeout(120_000);
  const errors = await boot(page);
  const start = await probe(page);
  const x0 = start.players[0]?.x ?? 0;
  await page.keyboard.down('KeyD');
  await expect
    .poll(async () => (await probe(page)).players[0]?.x ?? 0, { timeout: 30_000 })
    .toBeGreaterThan(x0 + 40);
  await page.keyboard.up('KeyD');

  await page.keyboard.down('Space');
  await expect.poll(async () => (await probe(page)).players[0]?.grounded, { timeout: 30_000 }).toBe(false);
  await page.keyboard.up('Space');
  await expect.poll(async () => (await probe(page)).players[0]?.grounded, { timeout: 30_000 }).toBe(true);

  await page.keyboard.press('Escape');
  await expect.poll(async () => (await probe(page)).paused).toBe(true);
  const pausedTick = (await probe(page)).tick;
  await page.waitForTimeout(300);
  expect((await probe(page)).tick).toBe(pausedTick);
  await expect(page.locator('[data-role="pause-overlay"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await probe(page)).tick, { timeout: 10_000 }).toBeGreaterThan(pausedTick);
  expect(errors).toEqual([]);
});

test('the arena has enemies and shards; X and Shift (the old fire and roll) do nothing', async ({ page }) => {
  const errors = await boot(page);
  const start = await probe(page);
  expect(start.counts.enemies).toBe(3);
  expect(start.counts.pickups).toBeGreaterThan(10);
  await page.keyboard.down('KeyX');
  await page.keyboard.down('ShiftLeft');
  const tick = (await probe(page)).tick;
  await expect.poll(async () => (await probe(page)).tick, { timeout: 10_000 }).toBeGreaterThan(tick + 2);
  expect((await probe(page)).lastFrame.held).toBe(0);
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyX');
  expect(errors).toEqual([]);
});

test('blur releases a held key and pauses; nothing moves until the key is pressed again', async ({
  page,
}) => {
  const errors = await boot(page);
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await probe(page)).lastFrame.moveX).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(async () => (await probe(page)).paused).toBe(true);
  await page.keyboard.press('KeyP'); // resume; D is still physically down but was released by the blur
  await expect.poll(async () => (await probe(page)).paused).toBe(false);
  await page.waitForTimeout(300);
  const after = await probe(page);
  expect(after.lastFrame.moveX).toBe(0);
  await page.keyboard.up('KeyD');
  expect(errors).toEqual([]);
});

test('a standard gamepad plays: stick moves, A jumps', async ({ page }) => {
  await page.addInitScript(() => {
    const state = { buttons: new Array<number>(17).fill(0), axes: [0, 0, 0, 0] };
    (window as unknown as { __pad: typeof state }).__pad = state;
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [
        {
          index: 0,
          id: 'Test Pad (STANDARD GAMEPAD)',
          connected: true,
          mapping: 'standard',
          buttons: state.buttons.map((v) => ({ pressed: v > 0.5, value: v })),
          axes: [...state.axes],
        },
      ],
    });
  });
  const errors = await boot(page);
  expect(await page.evaluate(() => window.__CD_TEST__?.gamepads())).toEqual(['Test Pad (STANDARD GAMEPAD)']);
  const x0 = (await probe(page)).players[0]?.x ?? 0;
  await page.evaluate(() => {
    (window as unknown as { __pad: { axes: number[] } }).__pad.axes[0] = 1;
  });
  await expect
    .poll(async () => (await probe(page)).players[0]?.x ?? 0, { timeout: 10_000 })
    .toBeGreaterThan(x0 + 40);
  await page.evaluate(() => {
    const pad = (window as unknown as { __pad: { axes: number[]; buttons: number[] } }).__pad;
    pad.axes[0] = 0;
    pad.buttons[0] = 1;
  });
  await expect.poll(async () => (await probe(page)).lastFrame.held & JUMP_BIT).toBe(JUMP_BIT);
  await expect.poll(async () => (await probe(page)).players[0]?.grounded, { timeout: 10_000 }).toBe(false);
  expect(errors).toEqual([]);
});

interface Point {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

const GRAB_BIT = 16;

/** Exact per-finger events through the DOM (CDP releases fingers by list position, not by id). */
function fireTouch(page: Page) {
  return (type: string, changed: Point[], down: Point[]) =>
    page.evaluate(
      ({ type, changed, down }) => {
        const canvas = document.querySelector('#game-root canvas');
        if (!canvas) throw new Error('no canvas');
        const make = (p: { id: number; x: number; y: number }): Touch =>
          new Touch({ identifier: p.id, target: canvas, clientX: p.x, clientY: p.y });
        canvas.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            changedTouches: changed.map(make),
            touches: down.map(make),
            targetTouches: down.map(make),
          }),
        );
      },
      { type, changed: [...changed], down: [...down] },
    );
}

/**
 * Inside's touch controls (Step 4e part 2): one zone, the whole screen; the moving finger and the other
 * finger. Each gesture's events go out together (`Promise.all`): awaited one by one, each waits for a
 * frame, and on a slow CI runner a flick would read as a slow drag or a rest.
 */
test.describe('touch: Inside’s controls (Step 4e part 2)', () => {
  test.use({ hasTouch: true });

  async function spots(page: Page): Promise<{ a: { x: number; y: number }; b: { x: number; y: number } }> {
    const box = await page.locator('#game-root canvas').boundingBox();
    if (!box) throw new Error('no canvas');
    // Either thumb works anywhere: the moving finger starts on the right here, the other on the left.
    return {
      a: { x: box.x + box.width * 0.7, y: box.y + box.height * 0.6 },
      b: { x: box.x + box.width * 0.25, y: box.y + box.height * 0.6 },
    };
  }

  async function dragFlickHold(page: Page): Promise<void> {
    const { a, b } = await spots(page);
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Point[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts] });

    // A short drag to the right (45 px, past the 36 px run distance): the moving finger runs.
    const x0 = (await probe(page)).players[0]?.x ?? 0;
    const run: Point = { x: a.x + 45, y: a.y, id: 1 };
    await Promise.all([
      send('touchStart', [{ ...a, id: 1 }]),
      send('touchMove', [{ x: a.x + 20, y: a.y, id: 1 }]),
      send('touchMove', [run]),
    ]);
    await expect.poll(async () => (await probe(page)).lastFrame.moveX).toBe(1);
    await expect
      .poll(async () => (await probe(page)).players[0]?.x ?? 0, { timeout: 10_000 })
      .toBeGreaterThan(x0 + 40);

    // A flick up mid-drag jumps (on a slow runner its two events can arrive frames apart: the flick still
    // counts from where the finger rested).
    await Promise.all([
      send('touchMove', [{ x: run.x, y: run.y - 10, id: 1 }]),
      send('touchMove', [{ x: run.x, y: run.y - 50, id: 1 }]),
    ]);
    await expect.poll(async () => (await probe(page)).players[0]?.grounded, { timeout: 30_000 }).toBe(false);
    await send('touchEnd', []);
    await expect
      .poll(async () => (await probe(page)).lastFrame)
      .toEqual(expect.objectContaining({ moveX: 0, moveY: 0, held: 0 }));
    await expect.poll(async () => (await probe(page)).players[0]?.grounded, { timeout: 30_000 }).toBe(true);

    // A finger that rests still is the other finger: Grab while held, released with the finger.
    await send('touchStart', [{ ...b, id: 3 }]);
    await expect.poll(async () => (await probe(page)).lastFrame.held & GRAB_BIT).toBe(GRAB_BIT);
    await send('touchEnd', []);
    await expect.poll(async () => (await probe(page)).lastFrame.held).toBe(0);
  }

  test('only the pause icon on screen; a drag runs, a flick up jumps, a rest grabs', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'driven through the Chrome DevTools Protocol');
    test.setTimeout(120_000);
    const errors = await boot(page);
    await expect(page.locator('[data-role="touch-controls"] [data-control]')).toHaveCount(1);
    await expect(page.locator('[data-role="touch-controls"] [data-control="pause"]')).toHaveCount(1);
    await dragFlickHold(page);
    expect(errors).toEqual([]);
  });

  test('the same under 4× CPU throttling', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'driven through the Chrome DevTools Protocol');
    test.setTimeout(180_000);
    const errors = await boot(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    try {
      await dragFlickHold(page);
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
    expect(errors).toEqual([]);
  });

  test('two thumbs: the other finger’s tap jumps; lifting it keeps the drag; touchcancel lets go', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'WebKit desktop has no TouchEvent constructor');
    test.setTimeout(120_000);
    const errors = await boot(page);
    const { a, b } = await spots(page);
    const fire = fireTouch(page);
    const s0: Point = { ...a, id: 11 };
    const s1: Point = { x: a.x + 45, y: a.y, id: 11 };
    const o: Point = { ...b, id: 12 };
    await fire('touchstart', [s0], [s0]);
    await fire('touchmove', [s1], [s1]);
    await expect.poll(async () => (await probe(page)).lastFrame.moveX).toBe(1);
    await Promise.all([fire('touchstart', [o], [s1, o]), fire('touchend', [o], [s1])]);
    await expect.poll(async () => (await probe(page)).players[0]?.grounded, { timeout: 30_000 }).toBe(false);
    expect((await probe(page)).lastFrame.moveX).toBe(1);
    await fire('touchcancel', [s1], []);
    await expect.poll(async () => (await probe(page)).lastFrame.moveX).toBe(0);
    expect(errors).toEqual([]);
  });
});
