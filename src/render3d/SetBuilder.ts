import { GameConfig } from '../core/GameConfig';
import { Fnv1a32 } from '../core/Hash';
import { TileFlag, type Level, type SlopeShape } from '../core/level/LevelTypes';
import { slopeAt, tileFlags } from '../core/level/TileShapes';
import { M_PER_U, U_PER_M, type Track, type Vec3Out } from './Track';

/**
 * The 5R1 spike's set (docs/RENDER_3D_PLAN.md §7): the level's tiles as simple 3D blocks along its track,
 * built from the level data alone, so any level shows in 3D. Pure data out (typed arrays per material), so the
 * lightmap bake (tools/set3d) builds exactly what the game draws, and tests run it in Node.
 *
 * - **Depth:** the level's base mass (the main floor's row and below) reaches far toward the camera and
 *   behind the play line, so the ground recedes like a real floor; everything above it (blocks, walls,
 *   ledges, slopes) is a shallower block around the play line. The top row is the level's bound: not drawn.
 * - **Faces:** only faces that can be seen: fronts toward the camera, tops, ends where a neighbour is open,
 *   bottoms over open cells. Nothing behind the blocks (the camera is always on the near side).
 * - **Bends:** faces along the line are cut every few degrees of turn, so blocks wrap around a bend.
 * - **Lightmap:** rock and ice faces get a second UV set packed into one atlas (shelf packing, a fixed density);
 *   `hash` covers that geometry and those UVs, so a bake made for other geometry is never used.
 * - **Props:** planks for one-way floors, ladders, roots, spikes, lava and the wade zones' water, plus a far
 *   wall and pillars behind the set for depth and fog.
 */

const T = GameConfig.world.tileSizeU;

export const SET_MATERIALS = [
  'rock',
  'ice',
  'plank',
  'ladder',
  'roots',
  'spikes',
  'lava',
  'water',
  'backdrop',
] as const;
export type SetMaterial = (typeof SET_MATERIALS)[number];

/** The static surfaces the bake lights: they carry lightmap UVs. */
export const LIGHTMAPPED: ReadonlySet<SetMaterial> = new Set<SetMaterial>(['rock', 'ice']);

/** Depth (m) behind (negative) and toward the camera (positive) from the play line. */
export interface DepthRange {
  readonly back: number;
  readonly front: number;
}

export interface SetOptions {
  /** The base mass: the main floor's row and everything below it. */
  readonly deep: DepthRange;
  /** Blocks, walls, ledges and slopes above the base. */
  readonly shallow: DepthRange;
  readonly plank: DepthRange;
  /** A cut every this many degrees of turn. */
  readonly bendStepDeg: number;
  /** Lightmap texels per metre, atlas width (texels), the tallest atlas allowed, and padding per island. */
  readonly texelsPerM: number;
  readonly atlasWidth: number;
  readonly maxAtlasHeight: number;
  readonly padTexels: number;
  /** The far wall's depth and the pillars' depth (m), and the pillars' spacing (u). */
  readonly wallDepth: number;
  readonly pillarDepth: number;
  readonly pillarEveryU: number;
}

export const SET_DEFAULTS: SetOptions = {
  deep: { back: -4.5, front: 8 },
  shallow: { back: -2.2, front: 1.6 },
  plank: { back: -0.8, front: 0.8 },
  bendStepDeg: 3,
  texelsPerM: 12,
  atlasWidth: 1024,
  maxAtlasHeight: 2048,
  padTexels: 3,
  wallDepth: -13,
  pillarDepth: -8.5,
  pillarEveryU: 1280,
};

export interface SetMesh {
  readonly material: SetMaterial;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** Lightmap UVs (lightmapped materials only). */
  readonly uv1: Float32Array | null;
  readonly indices: Uint32Array;
}

/**
 * Bump when the builder's output changes for the same inputs: `key` covers the inputs, so a bake made before
 * the change would otherwise still be taken for this set. (The unit test's geometry check catches a missed bump.)
 */
export const SET_VERSION = 1;

export interface SetData {
  readonly meshes: readonly SetMesh[];
  readonly lightmap: { readonly width: number; readonly height: number; readonly texelsPerM: number };
  /**
   * The bake's key, from what the set is built from: the level's hash, the track, the options and
   * `SET_VERSION`. Exact on every browser (geometry made with `Math.sin` may differ in its last bit between
   * engines).
   */
  readonly key: string;
  /** FNV-1a over the lightmapped geometry rounded to 0.1 mm and its UVs: the unit test's stale-bake check. */
  readonly hash: string;
  readonly triangles: number;
  /** The row where the base mass starts. */
  readonly baseRow: number;
}

/** One quad's island in the lightmap: its size in metres and where its vertices sit in it (metres). */
interface Island {
  readonly mesh: MeshBuilder;
  readonly first: number;
  readonly count: number;
  readonly a: number[];
  readonly b: number[];
  readonly widthM: number;
  readonly heightM: number;
}

/** Twice a triangle's area (m²) below which it is left out: a collapsed corner, not a face. */
const MIN_AREA2 = 1e-8;

function at3(p: readonly number[], i: number): [number, number, number] {
  return [p[i * 3] ?? 0, p[i * 3 + 1] ?? 0, p[i * 3 + 2] ?? 0];
}

function cross(a: readonly number[], b: readonly number[]): Vec3Out {
  const [ax = 0, ay = 0, az = 0] = a;
  const [bx = 0, by = 0, bz = 0] = b;
  return { x: ay * bz - az * by, y: az * bx - ax * bz, z: ax * by - ay * bx };
}

/** (v2 - v0) × (v3 - v1): a quad's area vector (twice its area, along its facing). */
function diagonalsCross(p: readonly number[], v0: number, v1: number, v2: number, v3: number): Vec3Out {
  const [a0, a1, a2] = at3(p, v0);
  const [b0, b1, b2] = at3(p, v1);
  const [c0, c1, c2] = at3(p, v2);
  const [e0, e1, e2] = at3(p, v3);
  return cross([c0 - a0, c1 - a1, c2 - a2], [e0 - b0, e1 - b1, e2 - b2]);
}

function triangleArea2(p: readonly number[], a: number, b: number, c: number): number {
  const [a0, a1, a2] = at3(p, a);
  const [b0, b1, b2] = at3(p, b);
  const [c0, c1, c2] = at3(p, c);
  const n = cross([b0 - a0, b1 - a1, b2 - a2], [c0 - a0, c1 - a1, c2 - a2]);
  return Math.hypot(n.x, n.y, n.z);
}

class MeshBuilder {
  readonly material: SetMaterial;
  readonly pos: number[] = [];
  readonly nrm: number[] = [];
  readonly uv1: number[] = [];
  readonly idx: number[] = [];

  constructor(material: SetMaterial) {
    this.material = material;
  }

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  vertex(p: Vec3Out, n: Vec3Out): number {
    this.pos.push(p.x, p.y, p.z);
    this.nrm.push(n.x, n.y, n.z);
    this.uv1.push(0, 0);
    return this.vertexCount - 1;
  }

  /**
   * Two triangles over v0 v1 v2 v3 (a quad in order), wound so they face `want`. The quad's facing comes from
   * its diagonals, which stay sound when one side has shrunk to a point (a slope cell's corner); a triangle with
   * no area is left out.
   */
  quad(v0: number, v1: number, v2: number, v3: number, want: Vec3Out): void {
    const d = diagonalsCross(this.pos, v0, v1, v2, v3);
    const flip = d.x * want.x + d.y * want.y + d.z * want.z < 0;
    for (const [a, b, c] of [
      [v0, v1, v2],
      [v0, v2, v3],
    ] as const) {
      if (triangleArea2(this.pos, a, b, c) < MIN_AREA2) continue;
      if (flip) this.idx.push(a, c, b);
      else this.idx.push(a, b, c);
    }
  }

  build(withUv: boolean): SetMesh {
    return {
      material: this.material,
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      uv1: withUv ? new Float32Array(this.uv1) : null,
      indices: new Uint32Array(this.idx),
    };
  }
}

/** A straight edge in track space between x0 and x1: its height (u, +y down) at each end and its depth (m). */
interface Edge {
  readonly y0: number;
  readonly y1: number;
  readonly d: number;
}

class Builder {
  readonly meshes = new Map<SetMaterial, MeshBuilder>();
  readonly islands: Island[] = [];
  private readonly track: Track;
  private readonly opt: SetOptions;
  private readonly p: Vec3Out = { x: 0, y: 0, z: 0 };
  private readonly n: Vec3Out = { x: 0, y: 0, z: 0 };
  /** Lightmapped faces longer than this along the line (u) become several islands, about a quarter of the
   * atlas wide each, so long floors pack four to a shelf at full density. */
  private readonly maxIslandU: number;

  constructor(track: Track, opt: SetOptions) {
    this.track = track;
    this.opt = opt;
    this.maxIslandU = ((opt.atlasWidth / 4 - opt.padTexels * 2) / opt.texelsPerM) * U_PER_M;
  }

  mesh(material: SetMaterial): MeshBuilder {
    let m = this.meshes.get(material);
    if (!m) {
      m = new MeshBuilder(material);
      this.meshes.set(material, m);
    }
    return m;
  }

  private at(x: number, y: number, d: number): Vec3Out {
    return this.track.toWorld(x, y, d, this.p);
  }

  /** The track's normal (toward the camera) or tangent at x, scaled. */
  private dir(x: number, normal: number, tangent: number, up: number): Vec3Out {
    const h = this.track.frameAt(x).heading;
    const nx = Math.sin(h) * normal + Math.cos(h) * tangent;
    const nz = Math.cos(h) * normal - Math.sin(h) * tangent;
    const len = Math.hypot(nx, up, nz) || 1;
    this.n.x = nx / len;
    this.n.y = up / len;
    this.n.z = nz / len;
    return this.n;
  }

  /**
   * A face along the line from x0 to x1 between two straight edges (`e0` first, `e1` second), cut at the bends.
   * `facing` is the outward direction in track terms: normal (toward the camera), tangent (ahead) and up.
   */
  span(
    material: SetMaterial,
    x0: number,
    x1: number,
    e0: Edge,
    e1: Edge,
    facing: { readonly normal: number; readonly tangent: number; readonly up: number },
  ): void {
    if (x1 - x0 < 1e-6) return;
    if (LIGHTMAPPED.has(material) && x1 - x0 > this.maxIslandU) {
      const n = Math.ceil((x1 - x0) / this.maxIslandU);
      const lerp = (e: Edge, t: number): number => e.y0 + (e.y1 - e.y0) * t;
      for (let i = 0; i < n; i += 1) {
        const ta = i / n;
        const tb = (i + 1) / n;
        this.span(
          material,
          x0 + (x1 - x0) * ta,
          x0 + (x1 - x0) * tb,
          { y0: lerp(e0, ta), y1: lerp(e0, tb), d: e0.d },
          { y0: lerp(e1, ta), y1: lerp(e1, tb), d: e1.d },
          facing,
        );
      }
      return;
    }
    const m = this.mesh(material);
    const xs = [x0, ...this.track.cutsBetween(x0, x1, this.opt.bendStepDeg), x1];
    const first = m.vertexCount;
    const a: number[] = [];
    const b: number[] = [];
    let along = 0;
    let prevMid: Vec3Out | null = null;
    let lastAcross: Vec3Out = { x: 0, y: 1, z: 0 };
    let heightM = 0;
    for (const x of xs) {
      const t = (x - x0) / (x1 - x0);
      const yA = e0.y0 + (e0.y1 - e0.y0) * t;
      const yB = e1.y0 + (e1.y1 - e1.y0) * t;
      const pa = { ...this.at(x, yA, e0.d) };
      const pb = { ...this.at(x, yB, e1.d) };
      const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, z: (pa.z + pb.z) / 2 };
      const span = Math.hypot(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z);
      const across =
        span > 1e-9 ? { x: (pb.x - pa.x) / span, y: (pb.y - pa.y) / span, z: (pb.z - pa.z) / span } : null;
      if (across) lastAcross = across;
      if (prevMid) {
        // The texels run along the face, square to its width: the step between the middles, less any part of it
        // across the face (a slope cell's front rises, but its texels run level).
        const dir = lastAcross;
        const sx = mid.x - prevMid.x;
        const sy = mid.y - prevMid.y;
        const sz = mid.z - prevMid.z;
        const k = sx * dir.x + sy * dir.y + sz * dir.z;
        along += Math.hypot(sx - k * dir.x, sy - k * dir.y, sz - k * dir.z);
      }
      prevMid = mid;
      heightM = Math.max(heightM, span);
      const nrm = this.dir(x, facing.normal, facing.tangent, facing.up);
      m.vertex(pa, nrm);
      m.vertex(pb, nrm);
      a.push(along, along);
      b.push(0, span);
    }
    for (let i = 0; i + 1 < xs.length; i += 1) {
      const v = first + i * 2;
      const want = this.dir(((xs[i] ?? 0) + (xs[i + 1] ?? 0)) / 2, facing.normal, facing.tangent, facing.up);
      m.quad(v, v + 2, v + 3, v + 1, { ...want });
    }
    if (LIGHTMAPPED.has(material)) {
      this.islands.push({ mesh: m, first, count: xs.length * 2, a, b, widthM: along, heightM });
    }
  }

  /** A face across the line at x: from height y0 to y1 (u) and depth d0 to d1 (m); `side` +1 faces ahead. */
  end(material: SetMaterial, x: number, y0: number, y1: number, d0: number, d1: number, side: 1 | -1): void {
    if (Math.abs(y1 - y0) < 1e-6 || Math.abs(d1 - d0) < 1e-6) return;
    const m = this.mesh(material);
    const nrm = { ...this.dir(x, 0, side, 0) };
    const first = m.vertexCount;
    m.vertex(this.at(x, y0, d0), nrm);
    m.vertex(this.at(x, y0, d1), nrm);
    m.vertex(this.at(x, y1, d1), nrm);
    m.vertex(this.at(x, y1, d0), nrm);
    m.quad(first, first + 1, first + 2, first + 3, nrm);
    if (LIGHTMAPPED.has(material)) {
      const w = Math.abs(d1 - d0);
      const h = Math.abs(y1 - y0) * M_PER_U;
      this.islands.push({
        mesh: m,
        first,
        count: 4,
        a: [0, w, w, 0],
        b: [0, 0, h, h],
        widthM: w,
        heightM: h,
      });
    }
  }

  /** A box in track space (x0..x1 along the line, y0 above y1 in u, d0..d1 in depth): every side but its back. */
  box(material: SetMaterial, x0: number, x1: number, y0: number, y1: number, d0: number, d1: number): void {
    this.span(material, x0, x1, { y0: y1, y1: y1, d: d1 }, { y0, y1: y0, d: d1 }, FRONT);
    this.span(material, x0, x1, { y0, y1: y0, d: d1 }, { y0, y1: y0, d: d0 }, TOP);
    this.span(material, x0, x1, { y0: y1, y1: y1, d: d0 }, { y0: y1, y1: y1, d: d1 }, BOTTOM);
    this.end(material, x0, y0, y1, d0, d1, -1);
    this.end(material, x1, y0, y1, d0, d1, 1);
  }

  /** Small upright pyramids on a cell's floor, spread across the depth (spikes). */
  spikes(x0: number, x1: number, yBottom: number, heightU: number, d0: number, d1: number): void {
    const m = this.mesh('spikes');
    const across = Math.max(2, Math.round((d1 - d0) / 0.45));
    const along = 3;
    for (let i = 0; i < along; i += 1) {
      for (let j = 0; j < across; j += 1) {
        const cx = x0 + ((x1 - x0) * (i + 0.5)) / along;
        const cd = d0 + ((d1 - d0) * (j + 0.5)) / across;
        const hx = (x1 - x0) / along / 2;
        const hd = (d1 - d0) / across / 2;
        const tip = { ...this.at(cx, yBottom - heightU, cd) };
        const corners = [
          { ...this.at(cx - hx, yBottom, cd - hd) },
          { ...this.at(cx + hx, yBottom, cd - hd) },
          { ...this.at(cx + hx, yBottom, cd + hd) },
          { ...this.at(cx - hx, yBottom, cd + hd) },
        ];
        for (let k = 0; k < 4; k += 1) {
          const c0 = corners[k];
          const c1 = corners[(k + 1) % 4];
          if (!c0 || !c1) continue;
          const ex = c1.x - c0.x;
          const ey = c1.y - c0.y;
          const ez = c1.z - c0.z;
          const fx = tip.x - c0.x;
          const fy = tip.y - c0.y;
          const fz = tip.z - c0.z;
          const nx = ey * fz - ez * fy;
          const ny = ez * fx - ex * fz;
          const nz = ex * fy - ey * fx;
          const len = Math.hypot(nx, ny, nz) || 1;
          // Outward: away from the pyramid's axis.
          const ox = (c0.x + c1.x) / 2 - tip.x;
          const oz = (c0.z + c1.z) / 2 - tip.z;
          const s = nx * ox + nz * oz >= 0 ? 1 : -1;
          const nrm = { x: (s * nx) / len, y: (s * ny) / len, z: (s * nz) / len };
          const v = m.vertexCount;
          m.vertex(c0, nrm);
          m.vertex(c1, nrm);
          m.vertex(tip, nrm);
          m.idx.push(...(s > 0 ? [v, v + 1, v + 2] : [v, v + 2, v + 1]));
        }
      }
    }
  }
}

const FRONT = { normal: 1, tangent: 0, up: 0 } as const;
const TOP = { normal: 0, tangent: 0, up: 1 } as const;
const BOTTOM = { normal: 0, tangent: 0, up: -1 } as const;

/**
 * The level's main floor row: the median top of the solid run that rises from each column's bottom. Half the
 * columns reach at least this high from below (a structure standing on the floor counts as reaching it), so
 * floors one row lower elsewhere (the gym's room) join the base mass while pits and lava do not move it.
 */
export function baseRowOf(level: Level): number {
  const tops: number[] = [];
  for (let c = 1; c < level.widthTiles - 1; c += 1) {
    let r = level.heightTiles - 1;
    if (!solidCell(level, c, r)) continue;
    while (r > 0 && solidCell(level, c, r - 1)) r -= 1;
    tops.push(r);
  }
  if (tops.length === 0) return level.heightTiles - 1;
  tops.sort((a, b) => a - b);
  return tops[Math.floor(tops.length / 2)] ?? level.heightTiles - 1;
}

function solidCell(level: Level, c: number, r: number): boolean {
  if (r >= level.heightTiles) return true; // below the level: the ground goes on
  return (tileFlags(level, c, r) & TileFlag.Solid) !== 0;
}

/** Builds the set for `level` along `track`. */
export function buildSet(level: Level, track: Track, options: SetOptions = SET_DEFAULTS): SetData {
  const b = new Builder(track, options);
  const baseRow = baseRowOf(level);
  const W = level.widthTiles;
  const H = level.heightTiles;
  const range = (r: number): DepthRange => (r >= baseRow ? options.deep : options.shallow);
  const solid = (c: number, r: number): boolean => r >= 1 && solidCell(level, c, r);
  const shape = (c: number, r: number): SlopeShape | null => slopeAt(level, c, r);
  const full = (c: number, r: number): boolean => solid(c, r) && shape(c, r) === null;
  const material = (c: number, r: number): SetMaterial =>
    (tileFlags(level, c, r) & TileFlag.Ice) !== 0 ? 'ice' : 'rock';

  // Fronts of full cells: greedy rectangles per row band (rows of one depth range) and material.
  const open = new Map<string, { c0: number; c1: number; r0: number; mat: SetMaterial }>();
  const closeFront = (key: string, rEnd: number): void => {
    const rect = open.get(key);
    if (!rect) return;
    open.delete(key);
    const d = range(rect.r0).front;
    b.span(
      rect.mat,
      rect.c0 * T,
      (rect.c1 + 1) * T,
      { y0: rEnd * T, y1: rEnd * T, d },
      { y0: rect.r0 * T, y1: rect.r0 * T, d },
      FRONT,
    );
  };
  for (let r = 1; r <= H; r += 1) {
    const runs = new Set<string>();
    if (r < H) {
      let c = 0;
      while (c < W) {
        if (!full(c, r)) {
          c += 1;
          continue;
        }
        const mat = material(c, r);
        let c1 = c;
        while (c1 + 1 < W && full(c1 + 1, r) && material(c1 + 1, r) === mat) c1 += 1;
        const key = `${String(c)}:${String(c1)}:${mat}:${r >= baseRow ? 'd' : 's'}`;
        runs.add(key);
        if (!open.has(key)) open.set(key, { c0: c, c1, r0: r, mat });
        c = c1 + 1;
      }
    }
    for (const key of [...open.keys()]) if (!runs.has(key)) closeFront(key, r);
  }

  // Tops, bottoms and ends of full cells; slopes cell by cell.
  for (let r = 1; r < H; r += 1) {
    const dr = range(r);
    // Tops: runs of cells whose top is open over the same depth interval.
    let c = 0;
    while (c < W) {
      const pieces = full(c, r) ? openTop(c, r) : [];
      if (pieces.length === 0) {
        c += 1;
        continue;
      }
      const mat = material(c, r);
      const sig = pieces.map((p) => `${String(p.back)},${String(p.front)}`).join(';');
      let c1 = c;
      while (
        c1 + 1 < W &&
        full(c1 + 1, r) &&
        material(c1 + 1, r) === mat &&
        openTop(c1 + 1, r)
          .map((p) => `${String(p.back)},${String(p.front)}`)
          .join(';') === sig
      )
        c1 += 1;
      for (const piece of pieces) {
        b.span(
          mat,
          c * T,
          (c1 + 1) * T,
          { y0: r * T, y1: r * T, d: piece.front },
          { y0: r * T, y1: r * T, d: piece.back },
          TOP,
        );
      }
      c = c1 + 1;
    }
    // Bottoms over open cells.
    c = 0;
    while (c < W) {
      if (!(full(c, r) && !solid(c, r + 1))) {
        c += 1;
        continue;
      }
      const mat = material(c, r);
      let c1 = c;
      while (c1 + 1 < W && full(c1 + 1, r) && !solid(c1 + 1, r + 1) && material(c1 + 1, r) === mat) c1 += 1;
      const y = (r + 1) * T;
      b.span(mat, c * T, (c1 + 1) * T, { y0: y, y1: y, d: dr.back }, { y0: y, y1: y, d: dr.front }, BOTTOM);
      c = c1 + 1;
    }
  }
  // Ends: vertical runs of full cells with an open (or partly open) side.
  for (let c = 0; c < W; c += 1) {
    for (const side of [-1, 1] as const) {
      let r = 1;
      while (r < H) {
        const exposed = full(c, r) ? exposedSide(c, r, side) : null;
        if (!exposed) {
          r += 1;
          continue;
        }
        const mat = material(c, r);
        const deep = r >= baseRow;
        const top = exposed.top;
        let bottom = exposed.bottom;
        let r1 = r;
        // Merge full-height exposures below in the same depth range and material.
        while (r1 + 1 < H && full(c, r1 + 1) && material(c, r1 + 1) === mat && r1 + 1 >= baseRow === deep) {
          const next = exposedSide(c, r1 + 1, side);
          if (!next || next.top !== (r1 + 1) * T || bottom !== (r1 + 1) * T) break;
          bottom = next.bottom;
          r1 += 1;
        }
        const x = side < 0 ? c * T : (c + 1) * T;
        const dr = range(r);
        b.end(mat, x, top, bottom, dr.back, dr.front, side);
        r = r1 + 1;
      }
    }
  }
  // Slope cells.
  for (let r = 1; r < H; r += 1) {
    for (let c = 0; c < W; c += 1) {
      const s = solid(c, r) ? shape(c, r) : null;
      if (!s) continue;
      const mat = material(c, r);
      const dr = range(r);
      const x0 = c * T;
      const x1 = (c + 1) * T;
      const yl = r * T + s.left;
      const yr = r * T + s.right;
      const yb = (r + 1) * T;
      b.span(mat, x0, x1, { y0: yb, y1: yb, d: dr.front }, { y0: yl, y1: yr, d: dr.front }, FRONT);
      const rise = (s.left - s.right) / T; // world height gained per unit along the line
      b.span(
        mat,
        x0,
        x1,
        { y0: yl, y1: yr, d: dr.front },
        { y0: yl, y1: yr, d: dr.back },
        { normal: 0, tangent: -rise, up: 1 },
      );
      if (!solid(c - 1, r) && yl < yb) b.end(mat, x0, yl, yb, dr.back, dr.front, -1);
      if (!solid(c + 1, r) && yr < yb) b.end(mat, x1, yr, yb, dr.back, dr.front, 1);
    }
  }

  props(level, b, options, baseRow);
  backdrop(level, track, b, options);

  const lightmap = packIslands(b.islands, options);
  const meshes: SetMesh[] = [];
  const hash = new Fnv1a32();
  let triangles = 0;
  for (const mat of SET_MATERIALS) {
    const m = b.meshes.get(mat);
    if (!m || m.idx.length === 0) continue;
    const mesh = m.build(LIGHTMAPPED.has(mat));
    meshes.push(mesh);
    triangles += mesh.indices.length / 3;
    if (mesh.uv1) {
      hash.string(mat);
      for (const v of mesh.positions) hash.u32(Math.round(v * 1e4) >>> 0);
      for (const v of mesh.uv1) hash.u32(Math.round(v * 65536) >>> 0);
      for (const i of mesh.indices) hash.u32(i);
    }
  }
  const key = new Fnv1a32()
    .string(level.hash)
    .string(JSON.stringify(track.def))
    .string(JSON.stringify(options))
    .u32(SET_VERSION)
    .hex();
  return { meshes, lightmap, key, hash: hash.hex(), triangles, baseRow };

  /** Depth intervals where cell (c, r)'s top is open to the sky. */
  function openTop(c: number, r: number): DepthRange[] {
    const own = range(r);
    if (!solid(c, r - 1)) return [own];
    const above = range(r - 1);
    const out: DepthRange[] = [];
    if (above.back > own.back) out.push({ back: own.back, front: above.back });
    if (above.front < own.front) out.push({ back: above.front, front: own.front });
    return out;
  }

  /** How much of a full cell's side (`side` -1 left, +1 right) is open: its top and bottom (u), or null. */
  function exposedSide(c: number, r: number, side: -1 | 1): { top: number; bottom: number } | null {
    const nc = c + side;
    if (!solid(nc, r)) return { top: r * T, bottom: (r + 1) * T };
    const s = shape(nc, r);
    if (!s) return null;
    // The slope covers its edge from its surface down; the part above is open.
    const edge = side < 0 ? s.right : s.left;
    return edge > 0 ? { top: r * T, bottom: r * T + edge } : null;
  }
}

/** Planks, ladders, roots, spikes, lava and water. */
function props(level: Level, b: Builder, opt: SetOptions, baseRow: number): void {
  const W = level.widthTiles;
  const H = level.heightTiles;
  const flags = (c: number, r: number): number => tileFlags(level, c, r);
  const plankU = 8;
  for (let r = 1; r < H; r += 1) {
    let c = 0;
    while (c < W) {
      if ((flags(c, r) & TileFlag.OneWay) === 0) {
        c += 1;
        continue;
      }
      let c1 = c;
      while (c1 + 1 < W && (flags(c1 + 1, r) & TileFlag.OneWay) !== 0) c1 += 1;
      b.box('plank', c * T, (c1 + 1) * T, r * T, r * T + plankU, opt.plank.back, opt.plank.front);
      c = c1 + 1;
    }
  }
  // Ladders and roots: vertical runs of climb cells.
  for (let c = 0; c < W; c += 1) {
    let r = 1;
    while (r < H) {
      const f = flags(c, r);
      if ((f & TileFlag.Climb) === 0) {
        r += 1;
        continue;
      }
      const roots = (f & TileFlag.Roots) !== 0;
      let r1 = r;
      while (r1 + 1 < H && (flags(c, r1 + 1) & TileFlag.Climb) !== 0) r1 += 1;
      const cx = (c + 0.5) * T;
      const top = r * T;
      const bottom = (r1 + 1) * T;
      if (roots) {
        for (const [dx, d] of [
          [-10, -0.18],
          [4, 0.05],
          [12, 0.22],
        ] as const) {
          b.box('roots', cx + dx - 4, cx + dx + 4, top - 6, bottom, d - 0.05, d + 0.05);
        }
      } else {
        const rail = 3;
        for (const d of [-0.26, 0.26])
          b.box('ladder', cx - rail, cx + rail, top - 10, bottom, d - 0.03, d + 0.03);
        for (let y = top + 14; y < bottom - 4; y += 22) {
          b.box('ladder', cx - 2, cx + 2, y, y + 3, -0.26, 0.26);
        }
      }
      r = r1 + 1;
    }
  }
  // Spikes and lava.
  for (let r = 1; r < H; r += 1) {
    let c = 0;
    while (c < W) {
      const f = flags(c, r);
      if ((f & TileFlag.Spikes) !== 0) {
        const d = r >= baseRow ? opt.deep : opt.shallow;
        b.spikes(c * T, (c + 1) * T, (r + 1) * T, T * 0.8, d.back, d.front);
        c += 1;
        continue;
      }
      if ((f & TileFlag.Lava) !== 0 && (flags(c, r - 1) & TileFlag.Lava) === 0) {
        let c1 = c;
        while (
          c1 + 1 < W &&
          (flags(c1 + 1, r) & TileFlag.Lava) !== 0 &&
          (flags(c1 + 1, r - 1) & TileFlag.Lava) === 0
        )
          c1 += 1;
        const y = r * T + 10;
        const d = r >= baseRow ? opt.deep : opt.shallow;
        b.span('lava', c * T, (c1 + 1) * T, { y0: y, y1: y, d: d.front }, { y0: y, y1: y, d: d.back }, TOP);
        c = c1 + 1;
        continue;
      }
      c += 1;
    }
  }
  // Water in the wade zones (the 2D graybox's numbers: 28 u deep).
  for (const z of level.zones) {
    if (z.type !== 'wade') continue;
    const floor = z.y + z.h;
    const row = Math.floor(floor / T);
    const d = row >= baseRow ? opt.deep : opt.shallow;
    b.box('water', z.x, z.x + z.w, floor - 28, floor, d.back, d.front);
  }
}

/** The far wall and pillars behind the set: depth for the fog and the camera's turn. */
function backdrop(level: Level, track: Track, b: Builder, opt: SetOptions): void {
  const widthU = level.widthTiles * T;
  const low = track.yU(-8);
  const high = track.yU(34);
  b.span(
    'backdrop',
    -3200,
    widthU + 3200,
    { y0: low, y1: low, d: opt.wallDepth },
    { y0: high, y1: high, d: opt.wallDepth },
    FRONT,
  );
  const half = 0.7 / M_PER_U;
  for (let x = opt.pillarEveryU / 2; x < widthU; x += opt.pillarEveryU) {
    b.box('backdrop', x - half, x + half, high, low, opt.pillarDepth - 0.7, opt.pillarDepth + 0.7);
  }
}

/** Shelf-packs the islands into the atlas (tallest first) and writes their lightmap UVs. */
function packIslands(
  islands: readonly Island[],
  opt: SetOptions,
): { width: number; height: number; texelsPerM: number } {
  let tpm = opt.texelsPerM;
  for (;;) {
    const placed = tryPack(islands, opt, tpm);
    if (placed) return placed;
    tpm *= 0.85;
  }
}

function tryPack(
  islands: readonly Island[],
  opt: SetOptions,
  tpm: number,
): { width: number; height: number; texelsPerM: number } | null {
  const W = opt.atlasWidth;
  const pad = opt.padTexels;
  const sized = islands.map((isl) => ({
    isl,
    w: Math.ceil(isl.widthM * tpm) + pad * 2,
    h: Math.ceil(isl.heightM * tpm) + pad * 2,
  }));
  if (sized.some((s) => s.w > W)) return null;
  const order = [...sized].sort((p, q) => q.h - p.h || q.w - p.w);
  let x = 0;
  let y = 0;
  let shelf = 0;
  const spots: { isl: Island; x: number; y: number }[] = [];
  for (const s of order) {
    if (x + s.w > W) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    spots.push({ isl: s.isl, x: x + pad, y: y + pad });
    x += s.w;
    shelf = Math.max(shelf, s.h);
  }
  const used = y + shelf;
  let H = 64;
  while (H < used) H *= 2;
  if (H > opt.maxAtlasHeight) return null;
  for (const spot of spots) {
    const { isl } = spot;
    for (let i = 0; i < isl.count; i += 1) {
      const v = isl.first + i;
      isl.mesh.uv1[v * 2] = (spot.x + (isl.a[i] ?? 0) * tpm) / W;
      isl.mesh.uv1[v * 2 + 1] = (spot.y + (isl.b[i] ?? 0) * tpm) / H;
    }
  }
  return { width: W, height: H, texelsPerM: tpm };
}
