import { expect, test, type Page } from '@playwright/test';

/**
 * Step 4d: the picked camera (1.3×; since Step 4e part 2, Inside's 60% of the view ahead of Kes) and the handheld
 * feel (GAME_DESIGN §3.3, v3.3). The framing and the springs
 * are unit-tested (camera-framing, camera-feel); this checks the running game wires them up. Uses the
 * read-only `?test=1` probe.
 */

interface Probe {
  tick: number;
  paused: boolean;
  camera: { zoom: number; distance: number; ahead: number; x: number; y: number; handheld: number };
  players: { x: number; y: number }[];
}

async function probe(page: Page): Promise<Probe> {
  return page.evaluate(() => {
    const sim = window.__CD_TEST__?.sim();
    if (!sim) throw new Error('no running level');
    return JSON.parse(JSON.stringify(sim)) as Probe;
  });
}

const VIEWPORT = { width: 1280, height: 720 };

async function boot(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(VIEWPORT);
  await page.goto('/?test=1&level=test_arena');
  await page.waitForSelector('#game-root[data-ready="true"]');
  await expect.poll(async () => (await probe(page)).tick, { timeout: 10_000 }).toBeGreaterThan(5);
  return errors;
}

/** Where Kes's feet are on screen, as shares of the view (from the follow's centre, before the drift). */
function feetOnScreen(p: Probe): { x: number; y: number } {
  // The base zoom shows 1080 u; the camera test's distance zooms in on that.
  const viewH = 1080 / p.camera.zoom;
  const viewW = (viewH * VIEWPORT.width) / VIEWPORT.height;
  const kes = p.players[0] ?? { x: 0, y: 0 };
  return {
    x: (kes.x - (p.camera.x - viewW / 2)) / viewW,
    y: (kes.y - (p.camera.y - viewH / 2)) / viewH,
  };
}

test('the camera is at 1.3× with 60% ahead, feet 70% down the screen', async ({ page }) => {
  const errors = await boot(page);
  const p = await probe(page);
  expect(p.camera.distance).toBe(1.3);
  expect(p.camera.ahead).toBe(0.6);
  await expect.poll(async () => (await probe(page)).camera.zoom, { timeout: 30_000 }).toBeCloseTo(1.3, 2);
  // Kes stands at the gym's left edge, so the level's bound holds the view's left side there.
  await expect
    .poll(async () => feetOnScreen(await probe(page)).y, { timeout: 30_000, intervals: [250] })
    .toBeCloseTo(0.7, 1);
  const settled = await probe(page);
  const viewW = ((1080 / settled.camera.zoom) * VIEWPORT.width) / VIEWPORT.height;
  expect(settled.camera.x).toBeCloseTo(viewW / 2, 0);
  expect(errors).toEqual([]);
});

test('the camera is never quite still: a handheld drift of a few pixels while Kes stands', async ({
  page,
}) => {
  test.setTimeout(120_000); // waits on game time, and CI renders a few frames a second
  const errors = await boot(page);
  const seen: number[] = [];
  const start = await probe(page);
  // 1.5 s of game time (90 ticks), however long the runner takes: Phaser caps the first 120 frames at
  // 16.7 ms each, so a few seconds of real time can be a tenth of a second of drift.
  let end = start;
  while (end.tick < start.tick + 90) {
    await page.waitForTimeout(100);
    end = await probe(page);
    seen.push(end.camera.handheld);
  }
  // Kes did not move, yet the view wandered: a few pixels (under 1% of the view's height) and not still.
  expect(end.players[0]?.x).toBeCloseTo(start.players[0]?.x ?? 0, 3);
  expect(Math.max(...seen)).toBeGreaterThan(0.5);
  expect(Math.max(...seen)).toBeLessThan(0.01 * (1080 / end.camera.zoom));
  expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.05);
  expect(errors).toEqual([]);
});
