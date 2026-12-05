import { GameConfig } from './GameConfig';
import { TileFlag, type Level } from './level/LevelTypes';
import { slopeAt, surfaceAt, tileFlags } from './level/TileShapes';

/**
 * Segment queries against the level's tiles: line of sight for creatures (GAME_DESIGN §4.1). The blaster
 * and its projectiles are gone (Step 4c); creature senses build on this in Step 7.
 */

const TILE = GameConfig.world.tileSizeU;
/** A segment longer than this many tiles is a bug; stop walking rather than loop. */
const MAX_TILE_STEPS = 512;

/**
 * Fraction t in [0, 1] along (x0, y0) → (x1, y1) where the segment first enters solid ground, or null.
 * A start point inside solid ground returns 0. Grid walk (Amanatides–Woo), exact for straight lines; in a
 * slope cell the segment is tested against the ramp's surface, so sight passes over a ramp.
 */
export function raycastTiles(level: Level, x0: number, y0: number, x1: number, y1: number): number | null {
  let col = Math.floor(x0 / TILE);
  let row = Math.floor(y0 / TILE);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const stepC = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepR = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const tDeltaX = stepC === 0 ? Number.POSITIVE_INFINITY : TILE / Math.abs(dx);
  const tDeltaY = stepR === 0 ? Number.POSITIVE_INFINITY : TILE / Math.abs(dy);
  let tMaxX =
    stepC === 0 ? Number.POSITIVE_INFINITY : ((stepC > 0 ? (col + 1) * TILE : col * TILE) - x0) / dx;
  let tMaxY =
    stepR === 0 ? Number.POSITIVE_INFINITY : ((stepR > 0 ? (row + 1) * TILE : row * TILE) - y0) / dy;
  /** Where the segment enters the solid part of cell (c, r), which it crosses from `tIn` to the cell's exit. */
  const entry = (c: number, r: number, tIn: number): number | null => {
    if ((tileFlags(level, c, r) & TileFlag.Solid) === 0) return null;
    if (!slopeAt(level, c, r)) return tIn;
    const tOut = Math.min(tMaxX, tMaxY, 1);
    // Depth below the ramp's surface along the segment: linear in t, solid where positive.
    const depth = (t: number): number => y0 + dy * t - surfaceAt(level, c, r, x0 + dx * t);
    const a = depth(tIn);
    const b = depth(tOut);
    if (a > 0) return tIn;
    if (b > 0) return tIn + (-a / (b - a)) * (tOut - tIn);
    return null;
  };
  const start = entry(col, row, 0);
  if (start !== null) return start;
  for (let i = 0; i < MAX_TILE_STEPS; i += 1) {
    let t: number;
    if (tMaxX < tMaxY) {
      t = tMaxX;
      col += stepC;
      tMaxX += tDeltaX;
    } else {
      t = tMaxY;
      row += stepR;
      tMaxY += tDeltaY;
    }
    if (t > 1) return null;
    const hit = entry(col, row, t);
    if (hit !== null) return Math.max(0, hit);
  }
  return null;
}

/** Clear line between two points (tiles only; platforms and bodies never block sight). */
export function lineOfSight(level: Level, x0: number, y0: number, x1: number, y1: number): boolean {
  return raycastTiles(level, x0, y0, x1, y1) === null;
}
