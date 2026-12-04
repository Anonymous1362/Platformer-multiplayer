import arenaJson from '../../content/levels/dev/test_arena.json?raw';
import sliceJson from '../../content/levels/kepler/kepler_slice.json?raw';
import arenaDressing from '../../content/dressing/test_arena.json';
import sliceDressing from '../../content/dressing/kepler_slice.json';

/**
 * The levels the build ships, until the level pipeline (Step 11) loads them by scope. The test arena is the
 * gym (Step 4): a station for every move, the level the game opens on so the moves can be played on any
 * device, and the map the mechanics e2e tests use. The Kepler slice (the engine proof, spec §0.9) is reached
 * with `?level=kepler_slice`.
 */
export const LEVELS = {
  kepler_slice: { raw: sliceJson, dressing: sliceDressing as unknown },
  test_arena: { raw: arenaJson, dressing: arenaDressing as unknown },
} as const;

export type LevelId = keyof typeof LEVELS;
export const DEFAULT_LEVEL: LevelId = 'test_arena';

function isLevelId(id: string | null): id is LevelId {
  return id !== null && Object.hasOwn(LEVELS, id);
}

/** The level a URL asks for (`?level=<id>`), or the default. */
export function levelFromSearch(search: string): LevelId {
  const id = new URLSearchParams(search).get('level');
  return isLevelId(id) ? id : DEFAULT_LEVEL;
}
