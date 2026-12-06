// Step 4d, the camera test's evidence (GAME_DESIGN §3.3): the Kepler slice at a phone's landscape size for each
// camera distance (1.3×, 1.6×, 2.0×) and framing (60% or 55% of the view ahead of Kes), a board of them, and a
// video of the autopilot's run at each distance in turn, with the handheld feel (drift, soft follow, jolts).
//
//   npm run build && npx vite preview --port 4173 &     (the game must be served)
//   node tools/camera-test/capture.mjs [--video path.mp4] [--seconds N] [--stills-only]
//
// Outputs: docs/art/camera-test/ (the stills and board.jpg); the MP4 goes where --video says (it is sent to the
// owner, not committed: `*.mp4` is Git LFS). Same harness as the engine proof (tools/look-proof/harness.mjs).

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  advance,
  encodeMp4,
  FPS,
  holdKeys,
  label,
  launchBrowser,
  openGame,
  pilot,
  sim,
  stepTicks,
} from '../look-proof/harness.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'docs', 'art', 'camera-test');
const URL = process.env.CD_URL ?? 'http://localhost:4173/?test=1&level=kepler_slice';
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const VIDEO = arg('--video', join(tmpdir(), 'camera-test.mp4'));
const SECONDS = Number(arg('--seconds', '10'));
const STILLS_ONLY = args.includes('--stills-only');
/** A phone in landscape (CSS px; the game draws in CSS px). */
const PHONE = { width: 844, height: 390 };
const DISTANCES = ['1.3', '1.6', '2.0'];
const AHEAD = ['60', '55'];
/** Kes is 104 u tall with the helmet; the base zoom shows 1080 u (12.5%, 15.4% and 19.3%). */
const kesShare = (distance) => ((104 * Number(distance) * 100) / 1080).toFixed(1);
const ASSISTS = { invulnerable: true, hazardNoDamage: true };

function open(browser, distance, ahead, assists = false) {
  const gameplay = { cameraDistance: distance, cameraAhead: ahead, ...(assists ? ASSISTS : {}) };
  return openGame(browser, { url: URL, ...PHONE, settings: { graphics: { preset: 'high' }, gameplay } });
}

async function stills(browser) {
  const shots = [];
  for (const distance of DISTANCES) {
    for (const ahead of AHEAD) {
      const { page, errors } = await open(browser, distance, ahead);
      // At the spawn on the first ledge, after the start's breath (the view starts settled).
      await advance(page, 1500);
      const rest = join(OUT, `rest-${distance}x-${ahead}.jpg`);
      writeFileSync(rest, await page.screenshot({ type: 'jpeg', quality: 92 }));
      shots.push({ path: rest, text: `${distance}× · ${ahead}% ahead · standing`, distance, ahead, errors });
      if (ahead === '60') {
        // Running toward the ledge's broken end: the soft follow trails him a little.
        await page.keyboard.down('KeyD');
        await stepTicks(page, 50);
        const run = join(OUT, `run-${distance}x-${ahead}.jpg`);
        writeFileSync(run, await page.screenshot({ type: 'jpeg', quality: 92 }));
        await page.keyboard.up('KeyD');
        shots.push({ path: run, text: `${distance}× · ${ahead}% ahead · running`, distance, ahead, errors });
      }
      const s = await sim(page);
      for (const shot of shots)
        if (shot.distance === distance && shot.ahead === ahead) shot.zoom = s?.camera?.zoom;
      await page.close();
    }
  }
  return shots;
}

/** Rows: the three distances. Columns: standing at 60%, standing at 55%, running at 60%. */
async function board(shots) {
  const W = PHONE.width;
  const H = PHONE.height;
  const L = 40;
  const order = (s) => (s.text.includes('running') ? 2 : s.ahead === '60' ? 0 : 1);
  const composite = [];
  for (const [row, distance] of DISTANCES.entries()) {
    for (const s of shots.filter((x) => x.distance === distance)) {
      const col = order(s);
      const x = col * W;
      const y = row * (H + L);
      const text = `${s.text} · Kes ≈ ${kesShare(distance)}% of the height`;
      composite.push({ input: label(text, W, L, 19), left: x, top: y });
      composite.push({ input: await sharp(s.path).resize(W, H).toBuffer(), left: x, top: y + L });
    }
  }
  const file = join(OUT, 'board.jpg');
  await sharp({ create: { width: 3 * W, height: 3 * (H + L), channels: 3, background: '#05080C' } })
    .composite(composite)
    .jpeg({ quality: 86 })
    .toFile(file);
  return file;
}

/** A title card before each distance's run. */
async function card(distance) {
  const { width, height } = PHONE;
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#05080C"/>
    <text x="50%" y="46%" text-anchor="middle" font-family="Inter, DejaVu Sans, sans-serif" font-size="44" fill="#EAF2F2">${distance}×</text>
    <text x="50%" y="62%" text-anchor="middle" font-family="Inter, DejaVu Sans, sans-serif" font-size="20" fill="#9FB3B8">Kes ≈ ${kesShare(distance)}% of the screen height · 60% ahead</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

/** The autopilot's run at each distance in turn, `SECONDS` each, with a title card before each. */
async function video(browser, file) {
  const dir = mkdtempSync(join(tmpdir(), 'cd-camera-'));
  let n = 0;
  const write = (buf) => writeFileSync(join(dir, `${String(n++).padStart(5, '0')}.jpg`), buf);
  const runs = {};
  for (const distance of DISTANCES) {
    const title = await card(distance);
    for (let i = 0; i < FPS; i += 1) write(title);
    const { page, errors } = await open(browser, distance, '60', true);
    await advance(page, 600);
    const held = new Set();
    let frame = 0;
    for (; frame < SECONDS * FPS; frame += 1) {
      const s = await sim(page);
      const p = s?.players?.[0];
      if (!p) break;
      const ahead = s.enemies.filter((e) => e.x > p.x).map((e) => e.x);
      await holdKeys(page, held, pilot(p, ahead.length > 0 ? Math.min(...ahead) : null, frame, held));
      await stepTicks(page, 60 / FPS);
      const shot = await page.screenshot({ type: 'jpeg', quality: 88 });
      const tag = await sharp(label(`${distance}×`, 96, 34, 20))
        .png()
        .toBuffer();
      write(
        await sharp(shot)
          .composite([{ input: tag, left: 12, top: 12 }])
          .jpeg({ quality: 88 })
          .toBuffer(),
      );
    }
    runs[distance] = { frames: frame, x: Math.round((await sim(page))?.players?.[0]?.x ?? 0), errors };
    await page.close();
  }
  mkdirSync(dirname(file), { recursive: true });
  encodeMp4(dir, file, FPS);
  rmSync(dir, { recursive: true, force: true });
  return { file, seconds: n / FPS, runs };
}

const browser = await launchBrowser();
mkdirSync(OUT, { recursive: true });
const shots = await stills(browser);
const result = {
  board: await board(shots),
  stills: shots.map((s) => ({ file: s.path, zoom: s.zoom, errors: s.errors })),
};
if (!STILLS_ONLY) result.video = await video(browser, VIDEO);
await browser.close();
console.log(JSON.stringify(result, null, 2));
