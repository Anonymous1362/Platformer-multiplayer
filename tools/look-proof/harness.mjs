// Shared pieces of the engine captures (tools/look-proof, tools/camera-test): a headless Chrome on SwiftShader,
// the game opened under Playwright's paused fake clock, exact tick stepping, the Kepler slice autopilot, board
// labels and the ffmpeg encodes.
//
// Headless Chrome renders with SwiftShader at a few frames per second, so videos are not recorded in real time:
// the fake clock advances the game exactly 1/30 s per captured frame (the simulation is deterministic).

import { execFileSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';
import { chromium } from 'playwright';

export const FPS = 30;

// Like playwright.config.ts: CHROME_PATH points at an installed Chrome when Playwright's own is not installed.
export function launchBrowser() {
  return chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });
}

/** Opens the game with these stored settings, waits until it is ready and pauses the fake clock. */
export async function openGame(browser, { url, width, height, settings }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => localStorage.setItem('cd.settings', s), JSON.stringify(settings));
  await page.clock.install();
  await page.goto(url);

  for (let i = 0; i < 600; i += 1) {
    const ready = await page.evaluate(() => document.querySelector('#game-root')?.getAttribute('data-ready'));
    if (ready === 'true') break;
    await page.clock.runFor(50);
  }
  // An installed fake clock still flows with real time; pause it, so only runFor moves the game (slow
  // screenshots would otherwise add game time).
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 3000);
  return { page, errors };
}

export const sim = (page) => page.evaluate(() => window.__CD_TEST__?.sim() ?? null);

/**
 * Advances exactly `ticks` simulation ticks (60 per second), one animation frame at a time, so each captured
 * frame is 1/30 s of game time whatever the browser's frame pacing does with the fake clock.
 */
export async function stepTicks(page, ticks) {
  const start = (await sim(page))?.tick ?? 0;
  for (let i = 0; i < ticks * 4; i += 1) {
    await page.clock.runFor(1000 / 60);
    const now = (await sim(page))?.tick ?? 0;
    if (now >= start + ticks) return now - start;
  }
  return ((await sim(page))?.tick ?? 0) - start;
}

/** Advances the game `ms` of game time in display frames (each fires one animation frame). */
export async function advance(page, ms) {
  for (let t = 0; t < ms; t += 1000 / FPS) await page.clock.runFor(1000 / FPS);
}

/** A dark caption strip for boards. */
export function label(text, width, height = 44, size = 22) {
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#0C1319"/>
    <text x="16" y="${Math.round(height / 2 + size * 0.35)}" font-family="Inter, DejaVu Sans, sans-serif" font-size="${size}" fill="#EAF2F2">${text}</text></svg>`;
  return Buffer.from(svg);
}

/**
 * The autopilot on the Kepler slice (content/levels/kepler/kepler_slice.json) with the Step 4 moves: which keys to
 * hold this frame. No shooting (spec §0.9: threats are avoided): walk, jump off the ledge's broken end and catch
 * the catwalk, shimmy along it and pull up, jump down to the island, hop the Crawler, jump to the second ledge,
 * walk to the cliff.
 */
export function pilot(p, crawlerX, frame, held) {
  const keys = new Set();
  const { x, y, grounded, mode } = p;
  if (frame < 36) return keys; // a breath at the start: the crystals, the motes, the star
  if (x > 4280) return keys;
  if (mode === 'hangBar' || mode === 'hang') {
    // Shimmy to the catwalk's far end (x 1472), then pull up.
    keys.add(mode === 'hangBar' && x < 1424 ? 'KeyD' : 'KeyW');
    return keys;
  }
  keys.add('KeyD');
  // The jump is a fixed arc: one press, then let go before the next.
  if (!grounded || held.has('Space')) return keys;
  const on = (top) => Math.abs(y - top) < 2;
  if (on(1088) && x >= 1075 && x < 1108) keys.add('Space'); // off the ledge's end, under the catwalk
  if (on(960) && x >= 1442) keys.add('Space'); // off the catwalk's end, down to the island
  if (on(1152) && x >= 2200) keys.add('Space'); // the island's edge, up to the second ledge
  if (on(1152) && crawlerX !== null && crawlerX - x > 60 && crawlerX - x < 170) keys.add('Space'); // over the Crawler
  return keys;
}

/** Presses and releases keys so exactly `want` are held. */
export async function holdKeys(page, held, want) {
  for (const k of held) if (!want.has(k)) await page.keyboard.up(k);
  for (const k of want) if (!held.has(k)) await page.keyboard.down(k);
  held.clear();
  for (const k of want) held.add(k);
}

/** Encodes numbered JPEG frames (`%05d.jpg` in `dir`) to an H.264 MP4. */
export function encodeMp4(dir, file, fps = FPS) {
  execFileSync(ffmpeg, [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(fps),
    '-i',
    `${dir}/%05d.jpg`,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '20',
    '-movflags',
    '+faststart',
    file,
  ]);
}

/** Encodes numbered JPEG frames to a small looping GIF, `width` px wide at 10 fps. */
export function encodeGif(dir, file, width, fps = FPS) {
  execFileSync(ffmpeg, [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(fps),
    '-i',
    `${dir}/%05d.jpg`,
    '-vf',
    `fps=10,scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=3`,
    file,
  ]);
}
