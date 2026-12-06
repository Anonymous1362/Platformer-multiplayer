import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sliceDressing from '../../content/dressing/kepler_slice.json';
import { parseLevel } from '../../src/core/level/AsciiParser';
import { TileFlag } from '../../src/core/level/LevelTypes';
import { DEFAULT_CAMERA_STYLE } from '../../src/render/fx/CameraFraming';
import { parseDressing } from '../../src/render/world/Dressing';
import { DEFAULT_LEVEL, LEVELS, levelFromSearch } from '../../src/scenes/Levels';

/** Step 3 (B1b) after the owner's direction (spec §0.9): the Kepler slice, a rendered 2.5D set. */

const raw = JSON.parse(
  readFileSync(new URL('../../content/levels/kepler/kepler_slice.json', import.meta.url), 'utf8'),
) as unknown;

describe('the Kepler slice', () => {
  it('ships beside the gym (the default level since Step 4); ?level= picks a shipped one and ignores anything else', () => {
    expect(DEFAULT_LEVEL).toBe('test_arena');
    expect(levelFromSearch('')).toBe('test_arena');
    expect(levelFromSearch('?test=1&level=kepler_slice')).toBe('kepler_slice');
    expect(levelFromSearch('?level=__proto__')).toBe('test_arena');
    expect(levelFromSearch('?level=nope')).toBe('test_arena');
    expect(Object.keys(LEVELS)).toEqual(['kepler_slice', 'test_arena']);
  });

  it('parses, on Kepler, with no wall-jump shafts: every solid column rises at most one row from its neighbour', () => {
    const parsed = parseLevel(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const level = parsed.level;
    expect(level.planet).toBe('kepler');
    // Grounded, Inside-style traversal: the walkable surface never steps up more than one tile at a time
    // (no shafts or tall walls to wall-jump), apart from the level's own left boundary.
    const topOf = (col: number): number => {
      for (let row = 0; row < level.heightTiles; row += 1) {
        const flags = level.tiles[row * level.widthTiles + col] ?? 0;
        if ((flags & (TileFlag.Solid | TileFlag.OneWay)) !== 0) return row;
      }
      return level.heightTiles;
    };
    for (let col = 2; col < level.widthTiles; col += 1) {
      const a = topOf(col - 1);
      const b = topOf(col);
      if (a < level.heightTiles && b < level.heightTiles)
        expect(a - b, `column ${String(col)}`).toBeLessThanOrEqual(1);
    }
  });

  it('its dressing is a rendered set whose chunks cover the whole level, side by side', () => {
    const { dressing, error } = parseDressing(sliceDressing);
    expect(error).toBeNull();
    expect(dressing.terrain).toBe('art');
    const parsed = parseLevel(raw);
    if (!parsed.ok) throw new Error('level');
    const play = dressing.play ?? [];
    expect(play.length).toBeGreaterThan(0);
    let x = 0;
    for (const p of play) {
      expect(p.x).toBe(x);
      x += (parsed.level.widthTiles * 64) / play.length;
    }
    expect(x).toBe(parsed.level.widthTiles * 64);
    // The backdrop and the wreck sit as in the approved craft frame at the slice's start.
    expect(dressing.backdropAt).toBe(dressing.wreck?.x);
  });

  it('is baked at the picked camera distance, so the set is shown at its own pixels (Step 4d)', () => {
    const { dressing } = parseDressing(sliceDressing);
    for (const p of dressing.play ?? []) expect(p.pxPerU).toBe(DEFAULT_CAMERA_STYLE.distance);
  });

  it('is grounded: the old floating island is a spur that reaches the bottom of the level (Art Bible v2 §6)', () => {
    const parsed = parseLevel(raw);
    if (!parsed.ok) throw new Error('level');
    const level = parsed.level;
    const bottom = level.heightTiles - 1;
    for (let col = 26; col < 35; col += 1)
      expect(
        (level.tiles[bottom * level.widthTiles + col] ?? 0) & TileFlag.Solid,
        `column ${String(col)}`,
      ).not.toBe(0);
  });

  it('every crystal, occluder and beacon stands within the level; the pylons and the trestle carry beacons', () => {
    const { dressing } = parseDressing(sliceDressing);
    expect(dressing.beacons?.length).toBe(3);
    for (const c of [...dressing.crystals, ...dressing.front, ...(dressing.beacons ?? [])]) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x).toBeLessThanOrEqual(72 * 64);
    }
  });
});
