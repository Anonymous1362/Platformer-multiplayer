import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Pass 2B-4 (spec 8.8): touch presets and the layout editor. "Edited layouts survive restarts":
 * drag a control, save, reload the page, and it is still there; Reset to preset brings it back.
 * Step 4e (GAME_DESIGN §3.2): Gestures are the default touch mode; the editor belongs to Buttons, so the
 * editor tests start in Buttons.
 */

test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

interface Button {
  role: string;
  cx: number;
  cy: number;
  radius: number;
}

async function buttons(page: Page): Promise<Button[]> {
  return page.evaluate(
    () => JSON.parse(JSON.stringify(window.__CD_TEST__?.touchLayout().buttons ?? [])) as Button[],
  );
}

const find = async (page: Page, role: string): Promise<Button | undefined> =>
  (await buttons(page)).find((b) => b.role === role);

async function boot(page: Page, touchMode: 'gestures' | 'buttons' = 'buttons'): Promise<void> {
  if (touchMode === 'buttons') {
    await page.addInitScript(() => {
      if (localStorage.getItem('cd.settings') === null) {
        localStorage.setItem(
          'cd.settings',
          JSON.stringify({ version: 1, controls: { touchMode: 'buttons' } }),
        );
      }
    });
  }
  await page.goto('/?test=1&level=test_arena');
  await page.waitForSelector('#game-root[data-ready="true"]');
  await expect
    .poll(() => page.evaluate(() => window.__CD_TEST__?.sim()?.tick ?? 0), { timeout: 10_000 })
    .toBeGreaterThan(5);
}

async function openControls(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.locator('[data-role="pause-overlay"] [data-action="settings"]').click();
  await page.getByRole('tab', { name: 'Controls' }).click();
}

async function openEditor(page: Page): Promise<void> {
  await openControls(page);
  await page.locator('[data-action="edit-layout"]').click();
  await expect(page.locator('[data-screen="layout-editor"]')).toBeVisible();
}

test('a dragged control is saved, survives a reload, and Reset to preset restores it', async ({ page }) => {
  await boot(page);
  const before = await find(page, 'jump');
  expect(before).toBeDefined();
  await openEditor(page);
  const control = page.locator('[data-screen="layout-editor"] [data-control="jump"]');
  const box = await control.boundingBox();
  if (!box) throw new Error('no jump control');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 2 - 60, { steps: 8 });
  await page.mouse.up();
  await page.locator('[data-action="save-layout"]').click();
  await expect(page.locator('[data-screen="layout-editor"]')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible(); // back on Controls
  await expect(page.getByRole('tab', { name: 'Controls' })).toHaveAttribute('aria-selected', 'true');
  const moved = await find(page, 'jump');
  expect(Math.round(moved?.cx ?? 0)).toBe(Math.round((before?.cx ?? 0) - 150));
  expect(Math.round(moved?.cy ?? 0)).toBe(Math.round((before?.cy ?? 0) - 60));

  await page.reload();
  await page.waitForSelector('#game-root[data-ready="true"]');
  const afterReload = await find(page, 'jump');
  expect(Math.round(afterReload?.cx ?? 0)).toBe(Math.round(moved?.cx ?? 0));
  expect(Math.round(afterReload?.cy ?? 0)).toBe(Math.round(moved?.cy ?? 0));

  await expect
    .poll(() => page.evaluate(() => window.__CD_TEST__?.sim()?.tick ?? 0), { timeout: 10_000 })
    .toBeGreaterThan(5);
  await openEditor(page);
  await page.locator('[data-action="reset-layout"]').click();
  await page.locator('[data-action="save-layout"]').click();
  const reset = await find(page, 'jump');
  expect(Math.round(reset?.cx ?? 0)).toBe(Math.round(before?.cx ?? 0));
});

test('resize a control; arrow keys nudge it; Esc cancels without saving; axe passes', async ({ page }) => {
  await boot(page);
  const before = await find(page, 'gadget');
  await openEditor(page);
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
  );
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // Owner decision 2026-11-27 (docs/DECISIONS.md): spec N14 keeps browser zoom off.
    .disableRules(['meta-viewport'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual(
    [],
  );

  const gear = page.locator('[data-screen="layout-editor"] [data-control="gadget"]');
  await gear.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  const size = page.getByRole('slider', { name: 'Grab size' });
  await size.focus();
  await page.keyboard.press('End');
  await expect(size).toHaveValue('150');
  await page.locator('[data-action="save-layout"]').click();
  const edited = await find(page, 'gadget');
  expect(Math.round(edited?.cx ?? 0)).toBe(Math.round((before?.cx ?? 0) - 16));
  expect(edited?.radius).toBeCloseTo((before?.radius ?? 0) * 1.5);

  // Esc closes the editor without saving, and the game stays paused.
  await page.locator('[data-action="edit-layout"]').click();
  await gear.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-screen="layout-editor"]')).toHaveCount(0);
  expect(Math.round((await find(page, 'gadget'))?.cy ?? 0)).toBe(Math.round(edited?.cy ?? 0));
  expect(await page.evaluate(() => window.__CD_TEST__?.sim()?.paused)).toBe(true);
});

test('presets: Left-handed mirrors the controls; Simple hides Grab', async ({ page }) => {
  await boot(page);
  await openControls(page);
  await page.getByRole('radio', { name: 'Left-handed' }).click();
  expect((await find(page, 'jump'))?.cx).toBe(88);
  await page.getByRole('radio', { name: 'Simple' }).click();
  expect(await find(page, 'jump')).toBeDefined();
  expect(await find(page, 'gadget')).toBeUndefined();
});

test('Gestures by default (only pause on screen); Buttons shows Jump and Grab; Extended adds Run and Crouch', async ({
  page,
}) => {
  await boot(page, 'gestures');
  const roles = async (): Promise<string[]> => (await buttons(page)).map((b) => b.role).sort();
  expect(await roles()).toEqual(['pause']);
  await expect(page.locator('[data-role="touch-controls"] [data-control="jump"]')).toHaveCount(0);
  await openControls(page);
  // The editor and the button rows only show with buttons on screen.
  await expect(page.locator('[data-action="edit-layout"]')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Buttons' }).click();
  await expect(page.locator('[data-action="edit-layout"]')).toBeVisible();
  expect(await roles()).toEqual(['gadget', 'jump', 'pause']);
  await page.getByRole('radio', { name: 'Extended' }).click();
  expect(await roles()).toEqual(['crouch', 'gadget', 'jump', 'pause', 'run']);
  await page.locator('[data-action="edit-layout"]').click();
  await expect(page.locator('[data-screen="layout-editor"] [data-control="run"]')).toBeVisible();
  await expect(page.locator('[data-screen="layout-editor"] [data-control="crouch"]')).toBeVisible();
});
