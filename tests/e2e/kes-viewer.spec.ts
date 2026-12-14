import { expect, test, type Page } from '@playwright/test';

/**
 * Step 5R2 (docs/RENDER_3D_PLAN.md §4): `?view=kes` shows Kes v2's turnaround: it loads the game file, draws
 * frames, and its buttons change his colourway and pose. Chromium renders WebGL2 in software here.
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

const frames = (page: Page): Promise<number> => page.evaluate(() => window.__CD_KES__?.frames() ?? 0);
const colourway = (page: Page): Promise<string> => page.evaluate(() => window.__CD_KES__?.colourway() ?? '');

test('the turnaround loads Kes v2 and its buttons change his colourway and pose', async ({
  page,
  browserName,
}) => {
  const seen = watch(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?view=kes&test=1&q=battery');
  await page.waitForFunction(
    () => ['ready', 'unsupported', 'failed'].includes(document.body.dataset['kesview'] ?? ''),
    null,
    { timeout: 60_000 },
  );
  const state = await page.evaluate(() => document.body.dataset['kesview']);
  if (state === 'unsupported') {
    expect(browserName, 'Chromium renders WebGL2 in software here, so it must boot').not.toBe('chromium');
    return;
  }
  expect(state).toBe('ready');
  await expect(page.locator('canvas[data-role="canvas3d"]')).toBeVisible();
  expect(await page.evaluate(() => window.__CD_KES__?.bones() ?? 0)).toBe(35);
  const height = await page.evaluate(() => window.__CD_KES__?.heightM() ?? 0);
  expect(height).toBeGreaterThan(1.2);
  expect(height).toBeLessThan(1.45);
  const first = await frames(page);
  await expect.poll(() => frames(page), { timeout: 20_000 }).toBeGreaterThan(first + 3);
  expect(await page.evaluate(() => window.__CD_KES__?.triangles() ?? 0)).toBeGreaterThan(4000);

  await page.locator('[data-kes-option="olive"]').click();
  await expect.poll(() => colourway(page), { timeout: 20_000 }).toBe('olive');
  await page.locator('[data-kes-option="stride"]').click();
  expect(await page.evaluate(() => window.__CD_KES__?.pose() ?? '')).toBe('stride');

  expect(seen.failures).toEqual([]);
  expect(seen.errors).toEqual([]);
});
