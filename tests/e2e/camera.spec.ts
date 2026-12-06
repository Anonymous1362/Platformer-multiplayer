import { expect, test, type Page } from '@playwright/test';

/**
 * Step 4d: the camera test (Settings → Gameplay → Camera test: distance 1.3×, 1.6× or 2.0×, and 60% or 55%
 * of the view ahead of Kes) and the handheld feel (GAME_DESIGN §3.3, v3.3). The framing and the springs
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

test('the camera test starts at 1.3× with 60% ahead, feet 70% down the screen', async ({ page }) => {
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

test('picking 2.0× and 55% in Settings applies at once, easing in', async ({ page }) => {
  test.setTimeout(120_000); // the zoom eases on game time, and CI renders a few frames a second
  const errors = await boot(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-role="pause-overlay"]')).toBeVisible();
  await page.locator('[data-role="pause-overlay"] [data-action="settings"]').click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.getByRole('tab', { name: 'Gameplay' }).click();
  await expect(page.getByRole('heading', { name: 'Camera test' })).toBeVisible();
  await page
    .getByRole('radiogroup', { name: 'Camera distance' })
    .getByRole('radio', { name: '2.0×' })
    .click();
  await page.getByRole('radiogroup', { name: 'Room ahead' }).getByRole('radio', { name: '55%' }).click();
  const stored = await page.evaluate(
    () =>
      JSON.parse(JSON.stringify(window.__CD_TEST__?.settings() ?? {})) as Record<
        string,
        Record<string, unknown>
      >,
  );
  expect(stored['gameplay']?.['cameraDistance']).toBe('2.0');
  expect(stored['gameplay']?.['cameraAhead']).toBe('55');
  const paused = await probe(page);
  expect(paused.camera.distance).toBe(2);
  expect(paused.camera.ahead).toBe(0.55);
  expect(paused.camera.zoom).toBeCloseTo(1.3, 2); // paused: nothing moves yet
  await page.locator('[data-action="close-settings"]').click();
  await page.locator('[data-role="pause-overlay"] [data-action="resume"]').click();
  await expect
    .poll(async () => (await probe(page)).camera.zoom, { timeout: 90_000, intervals: [250] })
    .toBeGreaterThan(1.98);
  await expect
    .poll(async () => feetOnScreen(await probe(page)).y, { timeout: 30_000, intervals: [250] })
    .toBeCloseTo(0.7, 1);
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
