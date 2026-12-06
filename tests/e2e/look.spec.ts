import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

/**
 * Art & UI B step B1b: the real game in look B (Art Bible §4, §8, §10), on the Kepler slice (a rendered 2.5D
 * set, spec §0.9). Each quality tier draws what it should, the settings that gate the look apply, the baked
 * Kepler art loads, and nothing errors.
 */

interface Look {
  layers: number;
  mist: number;
  shafts: number;
  crystals: number;
  beacons: number;
  flaring: number;
  occluders: number;
  postPasses: number;
  rim: boolean;
  set: boolean;
}

async function boot(page: Page, graphics: Record<string, unknown>): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => {
    localStorage.setItem('cd.settings', s);
  }, JSON.stringify({ graphics }));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?test=1&level=kepler_slice');
  await page.waitForSelector('#game-root[data-ready="true"]');
  await expect.poll(async () => (await probe(page)).tick, { timeout: 15_000 }).toBeGreaterThan(3);
  return errors;
}

async function probe(page: Page): Promise<{ tick: number; quality: string; look: Look }> {
  return page.evaluate(() => {
    const sim = window.__CD_TEST__?.sim();
    if (!sim) throw new Error('no running level');
    return JSON.parse(JSON.stringify(sim)) as { tick: number; quality: string; look: Look };
  });
}

test('High draws every depth layer, mist, shafts, crystals, occluders, the rim and the post chain', async ({
  page,
}) => {
  const errors = await boot(page, { preset: 'high' });
  const p = await probe(page);
  expect(p.quality).toBe('high');
  expect(p.look).toMatchObject({
    layers: 4,
    mist: 5,
    shafts: 6,
    crystals: 9,
    beacons: 3,
    occluders: 10,
    postPasses: 2,
  });
  expect(p.look.rim).toBe(true);
  // The Kepler slice is a rendered 2.5D set (spec §0.9), drawn over invisible collision.
  expect(p.look.set).toBe(true);
  // The baked Kepler kit loaded (not its procedural fallback).
  const assets = await page.evaluate(() => window.__CD_TEST__?.assets() ?? {});
  for (const key of [
    'play_kepler_slice_0',
    'play_kepler_slice_2',
    'bg_kepler_mid_0',
    'bg_kepler_near_1',
    'terrain_front',
    'terrain_top',
    'dec_crystal',
    'fg_kepler',
  ])
    expect(assets[key]?.status, key).toBe('loaded');
  // Not blank and not crushed: the frame has the sky's gradient and the layers' detail. A page screenshot
  // clipped to the root skips the element screenshot's wait for a stable box (extra frames, seconds each on
  // High in software WebGL).
  const root = await page.locator('#game-root').boundingBox();
  expect(root).not.toBeNull();
  const stats = await sharp(await page.screenshot(root ? { clip: root } : {})).stats();
  expect(stats.channels.reduce((sum, c) => sum + c.stdev, 0)).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('Battery keeps three depth layers and drops mist, shafts, the rim and the filters', async ({ page }) => {
  const errors = await boot(page, { preset: 'battery' });
  const p = await probe(page);
  expect(p.quality).toBe('battery');
  expect(p.look).toMatchObject({ layers: 2, mist: 0, shafts: 0, postPasses: 0, rim: false, crystals: 9 });
  expect(errors).toEqual([]);
});

test('Post effects Off removes every filter; Parallax layers 3 keeps the Battery set', async ({ page }) => {
  const errors = await boot(page, { preset: 'high', postEffects: false, parallaxLayers: 3 });
  const p = await probe(page);
  expect(p.look).toMatchObject({ layers: 2, postPasses: 0, rim: false });
  expect(errors).toEqual([]);
});

test('the test arena (mechanics map) still draws its rock from tiles', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?test=1&level=test_arena');
  await page.waitForSelector('#game-root[data-ready="true"]');
  await expect.poll(async () => (await probe(page)).tick, { timeout: 15_000 }).toBeGreaterThan(3);
  const p = await probe(page);
  expect(p.look.set).toBe(false);
  expect(p.look.crystals).toBe(10);
  expect(errors).toEqual([]);
});

test('reduced motion: crystals hold steady and never flare on their own', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await boot(page, { preset: 'balanced' });
  const before = await probe(page);
  await page.waitForTimeout(1500);
  const after = await probe(page);
  expect(after.tick).toBeGreaterThan(before.tick);
  expect(after.look.flaring).toBe(0);
  expect(errors).toEqual([]);
});
