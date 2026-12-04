import arenaJson from '../../content/levels/dev/test_arena.json?raw';
import sliceJson from '../../content/levels/kepler/kepler_slice.json?raw';
import arenaDressing from '../../content/dressing/test_arena.json';
import sliceDressing from '../../content/dressing/kepler_slice.json';

/**
 * The levels the build ships, until the level pipeline and Star Map (Pass 2D/2F) load them by scope. The Kepler
 * slice is the game (the engine proof, spec §0.9); the test arena is the mechanics test map, reached with
 * `?level=test_arena` (the e2e tests use it).
 */
export const LEVELS = {
  kepler_slice: { raw: sliceJson, dressing: sliceDressing as unknown },
  test_arena: { raw: arenaJson, dressing: arenaDressing as unknown },
} as const;

export type LevelId = keyof typeof LEVELS;
export const DEFAULT_LEVEL: LevelId = 'kepler_slice';

function isLevelId(id: string | null): id is LevelId {
  return id !== null && Object.hasOwn(LEVELS, id);
}

/** The level a URL asks for (`?level=<id>`), or the default. */
export function levelFromSearch(search: string): LevelId {
  const id = new URLSearchParams(search).get('level');
  return isLevelId(id) ? id : DEFAULT_LEVEL;
}
