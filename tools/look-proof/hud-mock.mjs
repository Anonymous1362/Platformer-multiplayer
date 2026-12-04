// Step 3b UI/UX mockups: renders tools/look-proof/hud-mock.html over a clean game frame (no HUD) into
// docs/art/hud/: hud.jpg (bars top left, prompt, toast, save icon), touch.jpg (phone controls), card.jpg
// (a level's title card).
//
//   node tools/look-proof/hud-mock.mjs path/to/clean-frame.jpg
//
// CHROME_PATH points at an installed Chrome when Playwright's own is not installed (as playwright.config.ts).

import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'docs', 'art', 'hud');
const frame = process.argv[2];
if (!frame) throw new Error('usage: node tools/look-proof/hud-mock.mjs clean-frame.jpg');

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
mkdirSync(OUT, { recursive: true });
const html = pathToFileURL(join(ROOT, 'tools', 'look-proof', 'hud-mock.html')).href;
for (const view of ['hud', 'touch', 'card']) {
  await page.goto(`${html}?view=${view}&frame=${encodeURIComponent(pathToFileURL(resolve(frame)).href)}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(OUT, `${view}.jpg`), type: 'jpeg', quality: 90 });
}
await browser.close();
console.log(`wrote ${OUT}/hud.jpg, touch.jpg, card.jpg`);
