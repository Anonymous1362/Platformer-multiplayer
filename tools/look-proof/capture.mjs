// Art & UI B step B1b, the engine proof: screenshots of the real game in look B per quality tier, a board next
// to the approved lookdev frame, and a video of a scripted run.
//
//   npm run build && npx vite preview --port 4173 &     (the game must be served)
//   node tools/look-proof/capture.mjs [--video path.mp4] [--frames N] [--stills-only | --video-only | --dry]
//
// Headless Chrome renders with SwiftShader at a few frames per second, so the video is not recorded in real
// time: Playwright's fake clock advances the game exactly 1/30 s per captured frame (the simulation is
// deterministic), and ffmpeg encodes the frames. An autopilot reads the game's test probe each frame and walks
// the Kepler slice (spec §0.9), Inside-style: no shooting, no wall jumps.
// Outputs: docs/art/engine-proof/ (stills, board.jpg, engine-proof.gif); the MP4 goes where --video says.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import { chromium } from 'playwright';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'docs', 'art', 'engine-proof');
const URL = process.env.CD_URL ?? 'http://localhost:4173/?test=1&level=kepler_slice';
const FPS = 30;
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const VIDEO = arg('--video', null);
const MAX_FRAMES = Number(arg('--frames', '600'));
const STILLS_ONLY = args.includes('--stills-only');
/** Run the autopilot only (no screenshots, no files), to check the route. */
const DRY = args.includes('--dry');
const VIDEO_ONLY = args.includes('--video-only');
const ASSISTS = { invulnerable: true, hazardNoDamage: true };

async function open(browser, { width, height, preset, assists = false }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const settings = { graphics: { preset }, ...(assists ? { gameplay: ASSISTS } : {}) };
  await page.addInitScript((s) => localStorage.setItem('cd.settings', s), JSON.stringify(settings));
  await page.clock.install();
  await page.goto(URL);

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

const sim = (page) => page.evaluate(() => window.__CD_TEST__?.sim() ?? null);

/**
 * Advances exactly `ticks` simulation ticks (60 per second), one animation frame at a time, so each captured
 * frame is 1/30 s of game time whatever the browser's frame pacing does with the fake clock.
 */
async function stepTicks(page, ticks) {
  const start = (await sim(page))?.tick ?? 0;
  for (let i = 0; i < ticks * 4; i += 1) {
    await page.clock.runFor(1000 / 60);
    const now = (await sim(page))?.tick ?? 0;
    if (now >= start + ticks) return now - start;
  }
  return ((await sim(page))?.tick ?? 0) - start;
}

/** Advances the game `ms` of game time in display frames (each fires one animation frame). */
async function advance(page, ms) {
  for (let t = 0; t < ms; t += 1000 / FPS) await page.clock.runFor(1000 / FPS);
}

async function stills(browser) {
  const shots = {};
  for (const preset of ['high', 'balanced', 'battery']) {
    const { page, errors } = await open(browser, { width: 1920, height: 1080, preset });
    await advance(page, 2500);
    const path = join(OUT, `game-${preset}.jpg`);
    writeFileSync(path, await page.screenshot({ type: 'jpeg', quality: 92 }));
    const s = await sim(page);
    shots[preset] = { path, quality: s?.quality, errors };
    await page.close();
  }
  return shots;
}

function label(text, width, height = 44) {
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#0C1319"/>
    <text x="16" y="29" font-family="Inter, DejaVu Sans, sans-serif" font-size="22" fill="#EAF2F2">${text}</text></svg>`;
  return Buffer.from(svg);
}

async function board(shots) {
  const W = 960;
  const H = 540;
  const L = 44;
  const tiles = [
    [join(ROOT, 'docs', 'art', 'craft-pass', 'craft.jpg'), 'Lookdev (approved craft frame, Step 2)'],
    [shots.high.path, `Game, High tier (${shots.high.quality})`],
    [shots.balanced.path, `Game, Balanced tier (${shots.balanced.quality})`],
    [shots.battery.path, `Game, Battery tier (${shots.battery.quality})`],
  ];
  const composite = [];
  for (const [i, [file, text]] of tiles.entries()) {
    const x = (i % 2) * W;
    const y = Math.floor(i / 2) * (H + L);
    composite.push({ input: label(text, W, L), left: x, top: y });
    composite.push({ input: await sharp(file).resize(W, H).toBuffer(), left: x, top: y + L });
  }
  await sharp({ create: { width: 2 * W, height: 2 * (H + L), channels: 3, background: '#05080C' } })
    .composite(composite)
    .jpeg({ quality: 88 })
    .toFile(join(OUT, 'board.jpg'));
}

/**
 * The autopilot on the Kepler slice (content/levels/kepler/kepler_slice.json) with the Step 4 moves: which keys to
 * hold this frame. No shooting (spec §0.9: threats are avoided): walk, jump off the ledge's broken end and catch
 * the catwalk, shimmy along it and pull up, jump down to the island, hop the Crawler, jump to the second ledge,
 * walk to the cliff.
 */
function pilot(p, crawlerX, frame, held) {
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

async function video(browser, file) {
  const dir = mkdtempSync(join(tmpdir(), 'cd-proof-'));
  const { page, errors } = await open(browser, {
    width: DRY ? 640 : 1280,
    height: DRY ? 360 : 720,
    preset: DRY ? 'battery' : 'high',
    assists: true,
  });
  await advance(page, 600);
  const held = new Set();
  const tickLog = [];
  let frame = 0;
  for (; frame < MAX_FRAMES; frame += 1) {
    const s = await sim(page);
    const p = s?.players?.[0];
    if (!p) break;
    const ahead = s.enemies.filter((e) => e.x > p.x).map((e) => e.x);
    const want = pilot(p, ahead.length > 0 ? Math.min(...ahead) : null, frame, held);
    for (const k of held) if (!want.has(k)) await page.keyboard.up(k);
    for (const k of want) if (!held.has(k)) await page.keyboard.down(k);
    held.clear();
    for (const k of want) held.add(k);
    const stepped = await stepTicks(page, 60 / FPS);
    tickLog.push(stepped);
    if (!DRY) {
      writeFileSync(
        join(dir, `${String(frame).padStart(5, '0')}.jpg`),
        await page.screenshot({ type: 'jpeg', quality: 90 }),
      );
    }
    if (DRY && frame % 15 === 0)
      console.log(
        `  ${String(frame)} x ${String(Math.round(p.x))} y ${String(Math.round(p.y))} ${p.mode} ${[...want].join('+')}`,
      );
    if (frame % 60 === 0) console.log(`frame ${frame}: x ${Math.round(p.x)} y ${Math.round(p.y)} ${p.mode}`);
    if (p.x > 4280 && p.grounded && frame > 60) break;
  }
  await page.close();
  const histogram = {};
  for (const t of tickLog) histogram[t] = (histogram[t] ?? 0) + 1;
  if (DRY) return { frames: frame, seconds: frame / FPS, ticksPerFrame: histogram, errors };
  const input = join(dir, '%05d.jpg');
  execFileSync(ffmpeg, [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(FPS),
    '-i',
    input,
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
  const gif = join(OUT, 'engine-proof.gif');
  execFileSync(ffmpeg, [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(FPS),
    '-i',
    input,
    '-vf',
    'fps=10,scale=560:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=3',
    gif,
  ]);
  rmSync(dir, { recursive: true, force: true });
  return { frames: frame, seconds: frame / FPS, errors };
}

// Like playwright.config.ts: CHROME_PATH points at an installed Chrome when Playwright's own is not installed.
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
mkdirSync(OUT, { recursive: true });
const result = {};
if (!DRY && !VIDEO_ONLY) {
  const shots = await stills(browser);
  await board(shots);
  result.stills = Object.fromEntries(
    Object.entries(shots).map(([k, v]) => [k, { quality: v.quality, errors: v.errors }]),
  );
}
if (!STILLS_ONLY) {
  const file = VIDEO ?? join(tmpdir(), 'engine-proof.mp4');
  mkdirSync(dirname(file), { recursive: true });
  result.video = { file, ...(await video(browser, file)) };
}
await browser.close();
console.log(JSON.stringify(result, null, 2));
