import { GameConfig } from '../GameConfig';
import { TileFlag, type Level } from '../level/LevelTypes';
import { slopeAt, tileFlags } from '../level/TileShapes';
import { PLAYER_SIZE } from '../Collision';
import type { PlayerState } from '../SimulationTypes';

/**
 * Movement zones (Step 4e part 2, like Inside: Kes changes how he moves by himself, never from an input).
 * The level marks them; the simulation reads them where Kes stands. Cover is read from the tiles.
 */

const TILE = GameConfig.world.tileSizeU;
const SNEAK = GameConfig.player.sneak;
const EPS = 1e-6;

export interface MovementZones {
  /** Near danger: a quiet, hunched sneak; he ducks behind low cover when he stops. */
  readonly sneak: boolean;
  /** Shallow water or mud: slower, high steps. */
  readonly wade: boolean;
  /** Loose, steep ground: he slides down its slopes. */
  readonly slip: boolean;
}

export const NO_MOVEMENT_ZONES: MovementZones = { sneak: false, wade: false, slip: false };

/** The movement zones holding the point just above Kes's feet (where he stands). */
export function movementZonesAt(level: Level, x: number, feetY: number): MovementZones {
  const y = feetY - 1;
  let sneak = false;
  let wade = false;
  let slip = false;
  for (const z of level.zones) {
    if (z.type !== 'sneak' && z.type !== 'wade' && z.type !== 'slip') continue;
    if (x < z.x || x >= z.x + z.w || y < z.y || y >= z.y + z.h) continue;
    if (z.type === 'sneak') sneak = true;
    else if (z.type === 'wade') wade = true;
    else slip = true;
  }
  return sneak || wade || slip ? { sneak, wade, slip } : NO_MOVEMENT_ZONES;
}

function solid(level: Level, col: number, row: number): boolean {
  return (tileFlags(level, col, row) & TileFlag.Solid) !== 0;
}

/**
 * Low cover right in front of Kes (the way he faces, within `coverReachU` of his body): a solid cell at his
 * feet with open space above it, taller than a step and at most `coverMaxU` (a low wall, a log, a crate).
 * Crates as bodies arrive in Step 6.
 */
export function coverAhead(level: Level, player: Pick<PlayerState, 'x' | 'y' | 'facing'>): boolean {
  const d = player.facing;
  const front = player.x + d * PLAYER_SIZE.halfW;
  const col =
    d > 0 ? Math.floor((front + SNEAK.coverReachU) / TILE) : Math.floor((front - SNEAK.coverReachU) / TILE);
  const faceX = d > 0 ? col * TILE : (col + 1) * TILE;
  const gap = d > 0 ? faceX - front : front - faceX;
  if (gap < -EPS || gap > SNEAK.coverReachU + EPS) return false;
  let row = Math.floor((player.y - EPS) / TILE);
  if (!solid(level, col, row)) return false;
  const lowest = Math.floor((player.y - SNEAK.coverMaxU - EPS) / TILE);
  while (row > lowest && solid(level, col, row - 1)) row -= 1;
  if (solid(level, col, row - 1)) return false;
  const shape = slopeAt(level, col, row);
  const top = row * TILE + (shape ? Math.min(shape.left, shape.right) : 0);
  const height = player.y - top;
  return height > GameConfig.player.stepUpGroundU && height <= SNEAK.coverMaxU + EPS;
}
