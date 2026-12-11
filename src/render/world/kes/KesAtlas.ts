import * as z from 'zod/mini';
import { GameConfig, Ticks } from '../../../core/GameConfig';
import type { PlayerState } from '../../../core/SimulationTypes';
import raw from './kesAtlas.json';

/**
 * Kes's sprite atlas (ROADMAP Step 5a): the frame table tools/blender/kes_bake.py writes next to the pages,
 * and which frame shows a player state. Frames are trimmed to their visible pixels; each keeps its anchor
 * (the feet, or the hang point in the climb clip), which the game places on the player's position.
 * Phaser-free, so tests read it; KesFrames.ts adds the frames to the texture.
 */

const n = z.number();
/** One frame: see FRAME_FIELDS for the order. */
const FrameRow = z.tuple([n, n, n, n, n, n, n, n, n, n, n]);
export const FRAME_FIELDS = [
  'page',
  'x',
  'y',
  'w',
  'h',
  'trimX',
  'trimY',
  'srcW',
  'srcH',
  'anchorX',
  'anchorY',
] as const;

function clipSchema<T extends z.ZodMiniType>(fps: T) {
  return z.object({
    frames: n,
    fps,
    loop: z.boolean(),
    // How far the body moves from the first frame to the last, in world units (+x ahead, -y up).
    travel: z.tuple([n, n]),
    // Events by frame index: footsteps on contacts, and the effort sounds of the climb.
    events: z.record(z.string(), z.array(z.string())),
  });
}

const DensitySchema = z.object({
  pxPerUnit: n,
  pages: z.array(z.object({ file: z.string(), width: n, height: n })),
  frames: z.record(z.string(), FrameRow),
});

const AtlasSchema = z.object({
  schemaVersion: z.literal(1),
  key: z.string(),
  unitsPerMetre: n,
  frameFields: z.array(z.string()),
  // The climb has no rate of its own: it follows the simulation's climb timer.
  clips: z.object({ idle: clipSchema(n), run: clipSchema(n), climb: clipSchema(z.null()) }),
  densities: z.record(z.string(), DensitySchema),
});

export type KesDensity = z.infer<typeof DensitySchema>;
export type KesClip = 'idle' | 'run' | 'climb';
export const KES_ATLAS = AtlasSchema.parse(raw);

export interface KesFrameRect {
  readonly page: number;
  /** Where the trimmed frame sits on its page. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Where the trimmed frame sits in the full frame. */
  readonly trimX: number;
  readonly trimY: number;
  readonly srcW: number;
  readonly srcH: number;
  /** The anchor in the full frame. */
  readonly anchorX: number;
  readonly anchorY: number;
}

export function frameRect(row: z.infer<typeof FrameRow>): KesFrameRect {
  const [page, x, y, w, h, trimX, trimY, srcW, srcH, anchorX, anchorY] = row;
  return { page, x, y, w, h, trimX, trimY, srcW, srcH, anchorX, anchorY };
}

/** The density whose (single) page has this size: how the game knows which file the loader picked. */
export function kesDensityFor(width: number, height: number): KesDensity | null {
  for (const density of Object.values(KES_ATLAS.densities)) {
    const page = density.pages[0];
    if (page?.width === width && page.height === height) return density;
  }
  return null;
}

export function kesFrameName(clip: KesClip, index: number): string {
  return `${clip}/${String(index)}`;
}

/** Below this ground speed (u/s) Kes idles, as the old hero did. */
export const KES_RUN_MIN_SPEED = 20;
/** The run cycle is animated for the run speed; it plays faster or slower with the speed so feet do not slide. */
const RUN_CLIP_SPEED = GameConfig.player.runSpeedUps;
const RUN_RATE_MAX = 1.6;
/**
 * The run frame shown in the air and in the moves the spike has no clip for (slide, vault): mid-stride with
 * both feet off the ground.
 */
export const KES_FLIGHT_FRAME = 5;

/** Advances the run cycle's phase (in frames) by `dtMs` at ground speed `vx`. */
export function advanceRunPhase(phase: number, dtMs: number, vx: number): number {
  const run = KES_ATLAS.clips.run;
  const rate = run.fps * Math.min(RUN_RATE_MAX, Math.abs(vx) / RUN_CLIP_SPEED);
  return (phase + (dtMs / 1000) * rate) % run.frames;
}

export interface KesFrame {
  readonly clip: KesClip;
  readonly index: number;
  /** World point the frame's anchor is drawn at. */
  readonly x: number;
  readonly y: number;
}

/** Frame of a clip at progress `t` (0..1) through it. */
function frameAt(t: number, frames: number): number {
  return Math.min(frames - 1, Math.max(0, Math.floor(t * frames)));
}

/**
 * The climb clip from the hang (`x0`, `y0`) to the stand (`x1`, `y1`) at progress `t`. The frames carry the
 * body by the clip's travel, so the anchor starts at the hang and drifts by whatever the path moves beyond
 * that: nothing on a ledge climb; back across on a climb straight up through a catwalk, so he ends where the
 * simulation puts him.
 */
function climbAt(t: number, facing: 1 | -1, x0: number, y0: number, x1: number, y1: number): KesFrame {
  const { frames, travel } = KES_ATLAS.clips.climb;
  const u = Math.min(1, Math.max(0, t));
  return {
    clip: 'climb',
    index: frameAt(u, frames),
    x: x0 + (x1 - x0 - facing * travel[0]) * u,
    y: y0 + (y1 - y0 - travel[1]) * u,
  };
}

/**
 * Which frame shows a player state (render-only; reads the state, never writes it). (`x`, `y`) is the
 * drawn position of the feet. The spike has three clips, so other moves borrow the nearest frame: hangs and
 * ladders the hang, slides and vaults the run's flight, timed recoveries the idle. Climbs follow the
 * climb timer, and lowering into a hang plays the climb backwards.
 */
export function kesFrame(p: PlayerState, x: number, y: number, timeMs: number, runPhase: number): KesFrame {
  const { idle, run } = KES_ATLAS.clips;
  switch (p.mode) {
    case 'climbUp':
      return climbAt(p.modeTicks / Ticks.climbUp, p.facing, p.pathX0, p.pathY0, p.pathX1, p.pathY1);
    case 'lowerHang':
      return climbAt(1 - p.modeTicks / Ticks.lowerHang, p.facing, p.pathX1, p.pathY1, p.pathX0, p.pathY0);
    case 'hang':
    case 'hangBar':
    case 'ladder':
      return { clip: 'climb', index: 0, x, y };
    case 'slide':
    case 'vault':
      return { clip: 'run', index: KES_FLIGHT_FRAME, x, y };
    case 'dead':
    case 'hazardRespawn':
    case 'hardLanding':
      return { clip: 'idle', index: 0, x, y };
    case 'ground':
    case 'air':
      break;
  }
  if (!p.grounded) return { clip: 'run', index: KES_FLIGHT_FRAME, x, y };
  if (p.skidTicks === 0 && Math.abs(p.vx) > KES_RUN_MIN_SPEED) {
    return { clip: 'run', index: Math.floor(runPhase) % run.frames, x, y };
  }
  return { clip: 'idle', index: Math.floor((timeMs / 1000) * idle.fps) % idle.frames, x, y };
}
