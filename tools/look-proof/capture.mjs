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
// Outputs: docs/art/engine-proof/ (stills, board.jpg, engine-proof.gif), or the folder --out names; the MP4 goes
// where --video says. With --before DIR, the board's first tile is that folder's High still (a before-and-after)
// instead of the approved lookdev frame.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  advance,
  encodeGif,
  encodeMp4,
  holdKeys,
  label,
  launchBrowser,
  openGame,
  pilot,
  sim,
  stepTicks,
} from './harness.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const URL = process.env.CD_URL ?? 'http://localhost:4173/?test=1&level=kepler_slice';
const FPS = 30;
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const OUT = join(ROOT, arg('--out', join('docs', 'art', 'engine-proof')));
const BEFORE = arg('--before', null);
const VIDEO = arg('--video', null);
const MAX_FRAMES = Number(arg('--frames', '600'));
const STILLS_ONLY = args.includes('--stills-only');
/** Run the autopilot only (no screenshots, no files), to check the route. */
const DRY = args.includes('--dry');
const VIDEO_ONLY = args.includes('--video-only');
const ASSISTS = { invulnerable: true, hazardNoDamage: true };

function open(browser, { width, height, preset, assists = false }) {
  const settings = { graphics: { preset }, ...(assists ? { gameplay: ASSISTS } : {}) };
  return openGame(browser, { url: URL, width, height, settings });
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

async function board(shots) {
  const W = 960;
  const H = 540;
  const L = 44;
  const tiles = [
    BEFORE
      ? [join(ROOT, BEFORE, 'game-high.jpg'), `Before (${BEFORE}, High tier)`]
      : [join(ROOT, 'docs', 'art', 'craft-pass', 'craft.jpg'), 'Lookdev (approved craft frame, Step 2)'],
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
    await holdKeys(page, held, want);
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
  encodeMp4(dir, file, FPS);
  encodeGif(dir, join(OUT, 'engine-proof.gif'), 560, FPS);
  rmSync(dir, { recursive: true, force: true });
  return { frames: frame, seconds: frame / FPS, errors };
}

const browser = await launchBrowser();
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
