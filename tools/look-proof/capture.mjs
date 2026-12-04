// Art & UI B step B1b, the engine proof: screenshots of the real game in look B per quality tier, a board next
// to the approved lookdev frame, and a video of a scripted run.
//
//   npm run build && npx vite preview --port 4173 &     (the game must be served)
//   node tools/look-proof/capture.mjs [--video path.mp4] [--frames N] [--stills-only]
//
// Headless Chrome renders with SwiftShader at a few frames per second, so the video is not recorded in real
// time: Playwright's fake clock advances the game exactly 1/30 s per captured frame (the simulation is
// deterministic), and ffmpeg encodes the frames. An autopilot reads the game's test probe each frame and runs
// the arena: jump the spikes, shoot the Crawler, jetpack up the shaft, along the ledge, over the lava.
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
const URL = process.env.CD_URL ?? 'http://localhost:4173/?test=1';
const FPS = 30;
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const VIDEO = arg('--video', null);
const MAX_FRAMES = Number(arg('--frames', '780'));
const STILLS_ONLY = args.includes('--stills-only');
const ASSISTS = { invulnerable: true, infiniteFuel: true, hazardNoDamage: true };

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
  return { page, errors };
}

const sim = (page) => page.evaluate(() => window.__CD_TEST__?.sim() ?? null);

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

/** The autopilot: which keys to hold this frame, from the player's state. */
function pilot(p, enemies, frame) {
  const keys = new Set();
  const { x, y, grounded } = p;
  if (frame < 25) return keys; // a breath at the start: crystals, motes, the star
  if (x < 1500) {
    keys.add('KeyD');
    if (grounded && x > 690 && x < 800) keys.add('Space'); // over the spike pit
    if (enemies > 0 && x > 700 && frame % 10 < 3) keys.add('KeyX');
  } else if (y > 360 && x < 1700) {
    // The shaft between the pillar and the wall: hold jump to climb on the jetpack, keep near its middle.
    keys.add('Space');
    if (x < 1540) keys.add('KeyD');
    if (x > 1600 && y > 420) keys.add('KeyA');
    if (y < 380) keys.add('KeyD');
  } else if (y < 700) {
    keys.add('KeyD'); // along the ledge, then off its end
  } else if (x < 3600) {
    keys.add('KeyD');
    const overGap = (x > 2230 && x < 3110) || (x > 3150 && x < 3500);
    if (overGap && (grounded || y > 1120)) keys.add('Space');
    if (enemies > 0 && frame % 12 < 3) keys.add('KeyX');
  }
  return keys;
}

async function video(browser, file) {
  const dir = mkdtempSync(join(tmpdir(), 'cd-proof-'));
  const { page, errors } = await open(browser, { width: 1280, height: 720, preset: 'high', assists: true });
  await advance(page, 600);
  const held = new Set();
  let frame = 0;
  for (; frame < MAX_FRAMES; frame += 1) {
    const s = await sim(page);
    const p = s?.players?.[0];
    if (!p) break;
    const want = pilot(p, s.counts.enemies, frame);
    for (const k of held) if (!want.has(k)) await page.keyboard.up(k);
    for (const k of want) if (!held.has(k)) await page.keyboard.down(k);
    held.clear();
    for (const k of want) held.add(k);
    await page.clock.runFor(1000 / FPS);
    writeFileSync(
      join(dir, `${String(frame).padStart(5, '0')}.jpg`),
      await page.screenshot({ type: 'jpeg', quality: 90 }),
    );
    if (frame % 60 === 0) console.log(`frame ${frame}: x ${Math.round(p.x)} y ${Math.round(p.y)} ${p.mode}`);
    if (p.x > 3560 && p.grounded) break;
  }
  await page.close();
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
    'fps=12,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=3',
    gif,
  ]);
  rmSync(dir, { recursive: true, force: true });
  return { frames: frame, seconds: frame / FPS, errors };
}

const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
mkdirSync(OUT, { recursive: true });
const shots = await stills(browser);
await board(shots);
const result = {
  stills: Object.fromEntries(
    Object.entries(shots).map(([k, v]) => [k, { quality: v.quality, errors: v.errors }]),
  ),
};
if (!STILLS_ONLY) {
  const file = VIDEO ?? join(tmpdir(), 'engine-proof.mp4');
  mkdirSync(dirname(file), { recursive: true });
  result.video = { file, ...(await video(browser, file)) };
}
await browser.close();
console.log(JSON.stringify(result, null, 2));
