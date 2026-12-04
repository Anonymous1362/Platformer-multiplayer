import { GameConfig } from './GameConfig';
import { TileFlag, type Level } from './level/LevelTypes';
import { isOneWayTop, slopeAt, surfaceAt, tileFlags } from './level/TileShapes';
import type { PlatformState } from './SimulationTypes';

const TILE = GameConfig.world.tileSizeU;

/**
 * Distance from a point (usually a body's feet) straight down to the first standable surface: solid ground
 * (a ramp's surface at that x), a one-way or ladder top, or a platform top. Reads only; never changes state.
 * The renderer uses it for contact shadows (spec 9.3) and to set sprites on ramps, so it is part of the
 * simulation's read API rather than a render guess. Samples the center and both edges of `halfWidth`.
 * Returns null when nothing is within `maxU`.
 */
export function groundDistance(
  level: Level,
  platforms: readonly PlatformState[],
  x: number,
  y: number,
  halfWidth: number,
  maxU: number,
): number | null {
  let best: number | null = null;
  const firstRow = Math.max(0, Math.floor(y / TILE) - 1);
  const lastRow = Math.min(level.heightTiles - 1, Math.floor((y + maxU) / TILE));
  for (const sx of halfWidth > 0 ? [x - halfWidth, x, x + halfWidth] : [x]) {
    const col = Math.floor(sx / TILE);
    if (col < 0 || col >= level.widthTiles) continue;
    for (let row = firstRow; row <= lastRow; row += 1) {
      const solid = ((level.tiles[row * level.widthTiles + col] ?? 0) & TileFlag.Solid) !== 0;
      if (!solid && !isOneWayTop(level, col, row)) continue;
      const top = solid ? surfaceAt(level, col, row, sx) : row * TILE;
      if (top < y - 0.5) continue; // a surface the point is inside or above is not "below" it
      const d = top - y;
      if (d > maxU) break;
      if (best === null || d < best) best = d;
      break;
    }
  }
  for (let i = 0; i < platforms.length; i += 1) {
    const p = platforms[i];
    const def = level.platforms[i];
    if (!p || !def || x + halfWidth <= p.x || x - halfWidth >= p.x + def.w) continue;
    const d = p.y - y;
    if (d < -0.5 || d > maxU) continue;
    if (best === null || d < best) best = d;
  }
  return best === null ? null : Math.max(0, best);
}

/**
 * How far a ramp's surface under x lies below feet at `feetY`, when the first standable cell under x is a
 * ramp no more than `maxU` below; otherwise 0. A body's box rests on a ramp by its uphill corner
 * (GAME_DESIGN §3.1), so its centre is above the ramp: renderers lower the sprite by this much so the feet
 * touch the ground. Reads only.
 */
export function slopeSink(level: Level, x: number, feetY: number, maxU: number): number {
  const col = Math.floor(x / TILE);
  for (let row = Math.max(0, Math.floor(feetY / TILE)); row * TILE <= feetY + maxU; row += 1) {
    const solid = (tileFlags(level, col, row) & TileFlag.Solid) !== 0;
    if (!solid) {
      if (isOneWayTop(level, col, row) && row * TILE >= feetY) return 0;
      continue;
    }
    if (!slopeAt(level, col, row)) return 0;
    const d = surfaceAt(level, col, row, x) - feetY;
    return d > 0 && d <= maxU ? d : 0;
  }
  return 0;
}
