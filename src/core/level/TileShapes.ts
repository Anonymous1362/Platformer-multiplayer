import { GameConfig } from '../GameConfig';
import { SLOPES, TileFlag, type Level, type SlopeShape } from './LevelTypes';

/**
 * Cell queries shared by collision, ground probes, rays and renderers. Columns outside the level and rows
 * above it are solid; rows below it are empty (a pit). Slope cells are solid below a straight surface
 * (`SlopeShape`); every computation here scales by powers of two, so slope heights are exact.
 */

const TILE = GameConfig.world.tileSizeU;

export function tileFlags(level: Level, col: number, row: number): number {
  if (col < 0 || col >= level.widthTiles || row < 0) return TileFlag.Solid;
  if (row >= level.heightTiles) return 0;
  return level.tiles[row * level.widthTiles + col] ?? 0;
}

/** The cell's slope, or null for a full, empty or outside cell. */
export function slopeAt(level: Level, col: number, row: number): SlopeShape | null {
  if (col < 0 || col >= level.widthTiles || row < 0 || row >= level.heightTiles) return null;
  return SLOPES[level.slopes[row * level.widthTiles + col] ?? 0] ?? null;
}

/** Local surface height (0 = the cell's top) of a slope at local x in [0, TILE]. */
function localHeight(shape: SlopeShape, localX: number): number {
  return shape.left + ((shape.right - shape.left) * localX) / TILE;
}

/**
 * World y of the highest solid point of a solid cell over the world span [xa, xb] (clamped to the cell):
 * the cell's top for a full cell, the slope's surface at the span's higher end otherwise.
 */
export function solidTopOver(level: Level, col: number, row: number, xa: number, xb: number): number {
  const top = row * TILE;
  const shape = slopeAt(level, col, row);
  if (!shape) return top;
  const x0 = col * TILE;
  const a = Math.min(TILE, Math.max(0, xa - x0));
  const b = Math.min(TILE, Math.max(0, xb - x0));
  return top + Math.min(localHeight(shape, a), localHeight(shape, b));
}

/** World y of a solid cell's surface at world x (clamped to the cell). */
export function surfaceAt(level: Level, col: number, row: number, x: number): number {
  return solidTopOver(level, col, row, x, x);
}

/** Surface gradient dy/dx with +y down: -1 rises to the right at 45°, 0.5 falls to the right at 26.6°. */
export function slopeGradient(shape: SlopeShape | null): number {
  return shape ? (shape.right - shape.left) / TILE : 0;
}

export function isClimb(level: Level, col: number, row: number): boolean {
  return (tileFlags(level, col, row) & TileFlag.Climb) !== 0;
}

/**
 * A surface that holds from above only: one-way tiles, and the top cell of a ladder or root column (so
 * Kes can stand at the top of a ladder and climb down from there).
 */
export function isOneWayTop(level: Level, col: number, row: number): boolean {
  const flags = tileFlags(level, col, row);
  if ((flags & TileFlag.OneWay) !== 0) return true;
  return (flags & TileFlag.Climb) !== 0 && !isClimb(level, col, row - 1);
}
