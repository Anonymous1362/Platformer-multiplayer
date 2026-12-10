import { GameConfig } from '../GameConfig';
import { TileFlag, type Level, type LevelZone } from './LevelTypes';
import { slopeAt, tileFlags } from './TileShapes';

/**
 * LevelLint's checks for movement zones (Step 4e part 2): a zone only changes how Kes moves where he can
 * stand in it (the point just above his feet is inside, as `movementZonesAt` reads it), so a zone with no
 * floor inside does nothing, and a slip zone with no slope inside does nothing either. Both are level bugs.
 */

const TILE = GameConfig.world.tileSizeU;

function solid(level: Level, col: number, row: number): boolean {
  return (tileFlags(level, col, row) & TileFlag.Solid) !== 0;
}

/** Floor surfaces (a solid cell with open space above) whose standing point lies inside the zone. */
function floorsIn(level: Level, zone: LevelZone): { readonly slopes: number; readonly flats: number } {
  let slopes = 0;
  let flats = 0;
  const c0 = Math.floor(zone.x / TILE);
  const c1 = Math.ceil((zone.x + zone.w) / TILE) - 1;
  const r0 = Math.floor(zone.y / TILE);
  const r1 = Math.ceil((zone.y + zone.h) / TILE);
  for (let col = c0; col <= c1; col += 1) {
    for (let row = r0; row <= r1; row += 1) {
      if (!solid(level, col, row) || solid(level, col, row - 1)) continue;
      const shape = slopeAt(level, col, row);
      // The highest standing point on the cell's top (a slope's high side), just above the surface.
      const y = row * TILE + (shape ? Math.min(shape.left, shape.right) : 0) - 1;
      const lowY = row * TILE + (shape ? Math.max(shape.left, shape.right) : 0) - 1;
      if (lowY < zone.y || y >= zone.y + zone.h) continue;
      if (shape) slopes += 1;
      else flats += 1;
    }
  }
  return { slopes, flats };
}

/** One message per movement zone that cannot do anything. */
export function movementZoneIssues(level: Level): string[] {
  const issues: string[] = [];
  for (const zone of level.zones) {
    if (zone.type !== 'sneak' && zone.type !== 'wade' && zone.type !== 'slip') continue;
    const floors = floorsIn(level, zone);
    if (zone.type === 'slip' && floors.slopes === 0) {
      issues.push(`zone "${zone.id}": a slip zone needs a slope inside it`);
    } else if (floors.slopes + floors.flats === 0) {
      issues.push(`zone "${zone.id}": a ${zone.type} zone needs ground Kes can stand on inside it`);
    }
  }
  return issues;
}
