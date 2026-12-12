// The 3D set's lightmap input (step 5R1, docs/RENDER_3D_PLAN.md §3 "Light and look"): builds a level's set
// exactly as the game does (src/render3d/SetBuilder.ts on its track) and writes it, with the light
// (src/render3d/light3d.json) and the keys the game checks, for tools/blender/set3d_bake.py to bake in Cycles.
// Usage: tsx tools/set3d/main.ts [level-id] [out.json]   (defaults: test_arena, a temp file; prints its path)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLevel } from '../../src/core/level/AsciiParser';
import { LIGHTMAPPED, buildSet } from '../../src/render3d/SetBuilder';
import { Track, trackOfDressing } from '../../src/render3d/Track';
import { LIGHT3D, LIGHT_HASH } from '../../src/render3d/World3D';

/** The levels the game ships (src/scenes/Levels.ts), by file. */
const LEVEL_FILES: Readonly<Record<string, { readonly level: string; readonly dressing: string }>> = {
  test_arena: { level: 'content/levels/dev/test_arena.json', dressing: 'content/dressing/test_arena.json' },
  kepler_slice: {
    level: 'content/levels/kepler/kepler_slice.json',
    dressing: 'content/dressing/kepler_slice.json',
  },
};

function main(): void {
  const id = process.argv[2] ?? 'test_arena';
  const out = process.argv[3] ?? join(tmpdir(), 'cosmic-drift-set3d', `${id}.json`);
  const files = LEVEL_FILES[id];
  if (!files) throw new Error(`no level ${id}; known: ${Object.keys(LEVEL_FILES).join(', ')}`);
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const parsed = parseLevel(JSON.parse(readFileSync(join(root, files.level), 'utf8')) as unknown);
  if (!parsed.ok) throw new Error(`${id}: ${parsed.errors.join('; ')}`);
  const level = parsed.level;
  const { track, error } = trackOfDressing(
    JSON.parse(readFileSync(join(root, files.dressing), 'utf8')) as unknown,
  );
  if (error) throw new Error(`${id} track: ${error}`);
  const set = buildSet(level, new Track(track, level.heightTiles * 64));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(
    out,
    JSON.stringify({
      level: id,
      setKey: set.key,
      setHash: set.hash,
      lightHash: LIGHT_HASH,
      lightmap: set.lightmap,
      light: LIGHT3D,
      meshes: set.meshes.map((m) => ({
        material: m.material,
        lightmapped: LIGHTMAPPED.has(m.material),
        positions: Array.from(m.positions),
        normals: Array.from(m.normals),
        uv1: m.uv1 ? Array.from(m.uv1) : null,
        indices: Array.from(m.indices),
      })),
    }),
  );
  console.log(out);
}

main();
