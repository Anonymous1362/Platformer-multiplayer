import { expect, test, type Page } from '@playwright/test';

/**
 * Step 5R1, the 3D spike (docs/RENDER_3D_PLAN.md §7): `?render=3d` boots the gym in Three.js. A browser without
 * WebGL2 gets a notice instead; Chromium here renders WebGL2 in software, so it must boot.
 */

function watch(page: Page): { failures: string[]; errors: string[] } {
  const seen = { failures: [] as string[], errors: [] as string[] };
  page.on('response', (r) => {
    if (r.status() >= 400) seen.failures.push(`${String(r.status())} ${r.url()}`);
  });
  page.on('requestfailed', (r) => seen.failures.push(`failed ${r.url()}`));
  page.on('pageerror', (e) => seen.errors.push(e.message));
  return seen;
}

/** Waits for the 3D view to start; false if this browser has no WebGL2 (it shows a notice instead). */
async function booted(page: Page, browserName: string): Promise<boolean> {
  await page.waitForFunction(
    () =>
      document.body.dataset['render3d'] === 'ready' || document.body.dataset['render3d'] === 'unsupported',
    null,
    { timeout: 60_000 },
  );
  if ((await page.evaluate(() => document.body.dataset['render3d'])) === 'ready') return true;
  expect(browserName, 'Chromium renders WebGL2 in software here, so it must boot').not.toBe('chromium');
  await expect(page.locator('[data-role="webgl2-required"]')).toBeVisible();
  return false;
}

const frames = (page: Page): Promise<number> => page.evaluate(() => window.__CD_3D__?.frames() ?? 0);
const playerX = (page: Page): Promise<number> =>
  page.evaluate(() => window.__CD_3D__?.sim().players[0]?.x ?? Number.NaN);

test('the 3D view boots the gym, draws frames and moves Kes under input', async ({ page, browserName }) => {
  const seen = watch(page);
  await page.setViewportSize({ width: 844, height: 390 });
  // Battery: this checks behaviour, and software WebGL at full tilt slows the test running beside it.
  await page.goto('/?render=3d&test=1&q=battery');
  if (!(await booted(page, browserName))) return;

  await expect(page.locator('canvas[data-role="canvas3d"]')).toBeVisible();
  expect(await page.evaluate(() => window.__CD_3D__?.lightmap())).toContain('test_arena_lightmap.png');
  const scene = await page.evaluate(() => window.__CD_3D__?.scene());
  expect(scene?.calls).toBeGreaterThan(0);
  expect(scene?.calls).toBeLessThan(100);
  const first = await frames(page);
  await expect.poll(() => frames(page), { timeout: 20_000 }).toBeGreaterThan(first + 5);

  const x0 = await playerX(page);
  await page.keyboard.down('KeyD');
  await expect.poll(() => playerX(page), { timeout: 30_000 }).toBeGreaterThan(x0 + 40);
  await expect.poll(() => page.evaluate(() => window.__CD_3D__?.kes().run ?? 0)).toBeGreaterThan(0.3);
  await page.keyboard.up('KeyD');

  expect(seen.failures).toEqual([]);
  expect(seen.errors).toEqual([]);
});

test('the benchmark runs the gym replay, writes a report, then hands the gym back', async ({
  page,
  browserName,
}) => {
  const seen = watch(page);
  await page.goto('/?render=3d&test=1&bench=6&q=battery');
  if (!(await booted(page, browserName))) return;

  // The replay plays the gym: Kes runs on from the spawn while the benchmark lasts.
  await expect.poll(() => playerX(page), { timeout: 30_000 }).toBeGreaterThan(300);
  await expect
    .poll(() => page.evaluate(() => window.__CD_3D__?.benchResult() ?? null), { timeout: 60_000 })
    .not.toBeNull();
  const result = await page.evaluate(() => window.__CD_3D__?.benchResult());
  // The measured length: it ends on the first frame at or past 6 s, and a frame counts at most 100 ms.
  expect(result?.seconds).toBeGreaterThanOrEqual(6);
  expect(result?.seconds).toBeLessThanOrEqual(6.1);
  expect(result?.frames).toBeGreaterThan(0);
  expect(result?.avgFps).toBeGreaterThan(0);
  const report = JSON.parse(await page.evaluate(() => window.__CD_3D__?.report() ?? '{}')) as {
    benchmark?: unknown;
    level?: unknown;
  };
  expect(report.benchmark).toEqual(result);
  expect(report.level).toBe('test_arena');
  // Then the player has the gym back, from the spawn.
  expect(await playerX(page)).toBeLessThan(300);
  expect(seen.errors).toEqual([]);
});
