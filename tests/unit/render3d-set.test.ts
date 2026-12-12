import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import arenaDressing from '../../content/dressing/test_arena.json';
import { parseLevel } from '../../src/core/level/AsciiParser';
import type { Level } from '../../src/core/level/LevelTypes';
import { baseRowOf, buildSet, LIGHTMAPPED, SET_DEFAULTS, type SetMesh } from '../../src/render3d/SetBuilder';
import { STRAIGHT, Track, trackOfDressing } from '../../src/render3d/Track';
import { LIGHT_HASH, LIGHTMAPS } from '../../src/render3d/World3D';

/** Step 5R1 (docs/RENDER_3D_PLAN.md §7): the gym's tiles as simple 3D blocks along its track. */

function gym(): Level {
  const raw = JSON.parse(
    readFileSync(new URL('../../content/levels/dev/test_arena.json', import.meta.url), 'utf8'),
  ) as unknown;
  const parsed = parseLevel(raw);
  if (!parsed.ok) throw new Error('the gym does not parse');
  return parsed.level;
}

const level = gym();
const heightU = level.heightTiles * 64;
const bent = buildSet(level, new Track(trackOfDressing(arenaDressing).track, heightU));
const straight = buildSet(level, new Track(STRAIGHT, heightU));

function vec(a: Float32Array, i: number): [number, number, number] {
  return [a[i * 3] ?? Number.NaN, a[i * 3 + 1] ?? Number.NaN, a[i * 3 + 2] ?? Number.NaN];
}

/** Each triangle's geometric normal (unnormalized) and its first vertex's normal. */
function* triangles(
  m: SetMesh,
): Generator<{ face: [number, number, number]; normal: [number, number, number] }> {
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [m.indices[t] ?? 0, m.indices[t + 1] ?? 0, m.indices[t + 2] ?? 0];
    const [p, q, r] = [vec(m.positions, a), vec(m.positions, b), vec(m.positions, c)];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const face: [number, number, number] = [
      (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
      (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
      (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
    ];
    yield { face, normal: vec(m.normals, a) };
  }
}

/** Islands: groups of triangles that share vertices (each face gets vertices of its own). */
function islands(m: SetMesh): number[][] {
  const n = m.positions.length / 3;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] ?? r;
    parent[i] = r;
    return r;
  };
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = find(m.indices[t] ?? 0);
    parent[find(m.indices[t + 1] ?? 0)] = a;
    parent[find(m.indices[t + 2] ?? 0)] = a;
  }
  const groups = new Map<number, number[]>();
  for (let t = 0; t < m.indices.length; t += 3) {
    const root = find(m.indices[t] ?? 0);
    const g = groups.get(root) ?? [];
    g.push(t);
    groups.set(root, g);
  }
  return [...groups.values()];
}

describe('the 3D set', () => {
  it("finds the gym's main floor (row 22): its room one row lower joins the base mass, pits and lava do not move it", () => {
    expect(baseRowOf(level)).toBe(22);
    expect(bent.baseRow).toBe(22);
  });

  it('is deterministic, and its key changes with the geometry', () => {
    const again = buildSet(level, new Track(trackOfDressing(arenaDressing).track, heightU));
    expect(again.hash).toBe(bent.hash);
    expect(bent.hash).toMatch(/^[0-9a-f]{8}$/);
    expect(straight.hash).not.toBe(bent.hash);
    expect(again.meshes.map((m) => m.indices.length)).toEqual(bent.meshes.map((m) => m.indices.length));
  });

  it('is well formed: finite positions, unit normals, indices in range, no slivers, and a small budget', () => {
    let total = 0;
    for (const m of bent.meshes) {
      const n = m.positions.length / 3;
      expect(m.normals.length).toBe(m.positions.length);
      expect(m.indices.length % 3).toBe(0);
      expect(m.positions.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < n; i += 1) expect(Math.hypot(...vec(m.normals, i))).toBeCloseTo(1, 5);
      expect(Math.max(...m.indices)).toBeLessThan(n);
      for (const { face } of triangles(m)) expect(Math.hypot(...face) / 2).toBeGreaterThan(1e-6);
      total += m.indices.length / 3;
    }
    expect(bent.triangles).toBe(total);
    expect(bent.triangles).toBeLessThan(5000);
    expect(new Set(bent.meshes.map((m) => m.material))).toEqual(
      new Set(['rock', 'ice', 'plank', 'ladder', 'roots', 'spikes', 'lava', 'water', 'backdrop']),
    );
  });

  it('winds every triangle to face the way its normals point', () => {
    for (const m of bent.meshes) {
      for (const { face, normal } of triangles(m)) {
        const cos = (face[0] * normal[0] + face[1] * normal[1] + face[2] * normal[2]) / Math.hypot(...face);
        expect(cos).toBeGreaterThan(0.95);
      }
    }
  });

  it('builds no faces that turn away from the camera (on a straight track the camera looks along -z)', () => {
    for (const m of straight.meshes) {
      if (m.material === 'spikes') continue; // little pyramids: all four sides
      for (const { face } of triangles(m)) expect(face[2] / Math.hypot(...face)).toBeGreaterThan(-1e-6);
    }
    const rock = straight.meshes.find((m) => m.material === 'rock');
    const zs = rock ? [...rock.positions].filter((_, i) => i % 3 === 2) : [];
    expect(Math.min(...zs)).toBeCloseTo(SET_DEFAULTS.deep.back, 4);
    expect(Math.max(...zs)).toBeCloseTo(SET_DEFAULTS.deep.front, 4);
  });

  it("follows the gym's bend: past it the set runs 45° into the depth", () => {
    const rock = bent.meshes.find((m) => m.material === 'rock');
    expect(rock).toBeDefined();
    if (!rock) return;
    let minZ = Number.POSITIVE_INFINITY;
    for (let i = 2; i < rock.positions.length; i += 3) minZ = Math.min(minZ, rock.positions[i] ?? 0);
    // The level's end is (9600 - 3072) u past the bend: about 82.6 m at 45°, 58 m into the depth.
    expect(minZ).toBeLessThan(-55);
  });

  it('packs the lightmap: one atlas, at least 10 texels a metre, every island apart, at its density', () => {
    const { width, height, texelsPerM } = bent.lightmap;
    expect(width).toBe(1024);
    expect(height).toBeLessThanOrEqual(1024);
    expect(texelsPerM).toBeGreaterThanOrEqual(10);
    const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
    for (const m of bent.meshes) {
      expect(m.uv1 !== null).toBe(LIGHTMAPPED.has(m.material));
      const uv = m.uv1;
      if (!uv) continue;
      expect(uv.every((v) => v >= 0 && v <= 1)).toBe(true);
      for (const tris of islands(m)) {
        const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        let worldArea = 0;
        let uvArea = 0;
        for (const t of tris) {
          const ids = [m.indices[t] ?? 0, m.indices[t + 1] ?? 0, m.indices[t + 2] ?? 0];
          const px = ids.map((i) => (uv[i * 2] ?? 0) * width);
          const py = ids.map((i) => (uv[i * 2 + 1] ?? 0) * height);
          box.x0 = Math.min(box.x0, ...px);
          box.x1 = Math.max(box.x1, ...px);
          box.y0 = Math.min(box.y0, ...py);
          box.y1 = Math.max(box.y1, ...py);
          const [ax, bx, cx] = [px[0] ?? 0, px[1] ?? 0, px[2] ?? 0];
          const [ay, by, cy] = [py[0] ?? 0, py[1] ?? 0, py[2] ?? 0];
          uvArea += Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
        }
        for (const { face } of triangles({
          ...m,
          indices: new Uint32Array(tris.flatMap((t) => [...m.indices.subarray(t, t + 3)])),
        }))
          worldArea += Math.hypot(...face) / 2;
        // Texels follow the middle of a face, so a bend changes their density by a hair; never more than 3%.
        expect(uvArea / (worldArea * texelsPerM * texelsPerM)).toBeGreaterThan(0.97);
        expect(uvArea / (worldArea * texelsPerM * texelsPerM)).toBeLessThan(1.03);
        boxes.push(box);
      }
    }
    expect(boxes.length).toBeGreaterThan(50);
    // Islands keep at least two texels between them, so the bake's bleed never reaches a neighbour.
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        if (!a || !b) continue;
        const apart = a.x1 + 2 <= b.x0 || b.x1 + 2 <= a.x0 || a.y1 + 2 <= b.y0 || b.y1 + 2 <= a.y0;
        expect(apart).toBe(true);
      }
    }
  });
});

describe('the baked lightmap (src/render3d/lightmaps.json)', () => {
  it('was baked for the gym set and the light as they are now (if not: npm run art:set3d)', () => {
    const entry = LIGHTMAPS.levels['test_arena'];
    expect(entry).toBeDefined();
    if (!entry) return;
    expect(entry.setKey).toBe(bent.key);
    expect(entry.setHash).toBe(bent.hash);
    expect(entry.lightHash).toBe(LIGHT_HASH);
    expect([entry.width, entry.height]).toEqual([bent.lightmap.width, bent.lightmap.height]);
    const png = readFileSync(new URL(`../../public/assets3d/${entry.file}`, import.meta.url));
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([entry.width, entry.height]);
  });
});
