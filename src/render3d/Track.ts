import * as z from 'zod/mini';

/**
 * The play line on a track (docs/RENDER_3D_PLAN.md §3): the simulation keeps its 2D map, its x the distance
 * along the track and its y the height; the renderer bends that line through 3D space. Pure arithmetic with no
 * Three.js, so tools (the lightmap bake) and tests share it.
 *
 * World axes are Three.js's: +y up, metres. The track starts at the origin heading +x; the camera's side is
 * +z there. A bend turns the heading by `turnDeg` over `lengthU` of the play line, as a circular arc: positive
 * turns away from the camera (into the depth), so the camera swings around its outside. Depth is measured
 * along the track's normal, positive toward the camera.
 */

/** World units per metre (RENDER_3D_PLAN.md §4: Kes v2 is 1.32 m and 104 u tall). */
export const U_PER_M = 79;
export const M_PER_U = 1 / U_PER_M;

export interface TrackBend {
  /** Where the bend starts on the play line (simulation x, u). */
  readonly fromU: number;
  /** The bend's length along the play line (u). */
  readonly lengthU: number;
  /** How far it turns (degrees); positive turns away from the camera. */
  readonly turnDeg: number;
}

export interface TrackDef {
  readonly bends: readonly TrackBend[];
}

export const TrackSchema = z.object({
  bends: z.array(z.object({ fromU: z.number(), lengthU: z.number(), turnDeg: z.number() })),
});

/** A straight track: the default for a level whose dressing names none. */
export const STRAIGHT: TrackDef = { bends: [] };

const DressingTrackSchema = z.object({ track: z.optional(TrackSchema) });

/**
 * The track a level's dressing file names (content/dressing/<id>.json, `track`), render-only like the rest of
 * the dressing: straight when it names none; straight, with the reason, when it is invalid.
 */
export function trackOfDressing(raw: unknown): { readonly track: TrackDef; readonly error: string | null } {
  const parsed = DressingTrackSchema.safeParse(raw);
  if (!parsed.success) return { track: STRAIGHT, error: z.prettifyError(parsed.error) };
  const track = parsed.data.track ?? STRAIGHT;
  const issues = trackIssues(track);
  return issues.length > 0 ? { track: STRAIGHT, error: issues.join('; ') } : { track, error: null };
}

/** Problems with a track definition (empty when it is usable). */
export function trackIssues(def: TrackDef): string[] {
  const issues: string[] = [];
  let end = Number.NEGATIVE_INFINITY;
  def.bends.forEach((b, i) => {
    if (!(b.lengthU > 0)) issues.push(`bend ${String(i)}: lengthU must be positive`);
    if (!(Math.abs(b.turnDeg) > 0 && Math.abs(b.turnDeg) < 180))
      issues.push(`bend ${String(i)}: turnDeg must be between 0 and 180 degrees either way`);
    if (b.fromU < end) issues.push(`bend ${String(i)}: starts before the previous bend ends`);
    end = b.fromU + b.lengthU;
  });
  return issues;
}

/** A point on the play line in the ground plane and the heading there (radians; 0 is +x). */
export interface TrackFrame {
  x: number;
  z: number;
  heading: number;
}

/** A mutable 3-vector (Three.js's `Vector3` fits). */
export interface Vec3Out {
  x: number;
  y: number;
  z: number;
}

interface Segment {
  readonly fromU: number;
  readonly toU: number;
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Curvature in radians per metre (0 on straights). */
  readonly k: number;
}

/** Below this curvature a segment is treated as straight (the arc formula divides by it). */
const STRAIGHT_K = 1e-9;

export class Track {
  readonly def: TrackDef;
  /** Height of the level's top edge (u): world height is measured up from the level's bottom. */
  readonly levelHeightU: number;
  private readonly segments: readonly Segment[];

  constructor(def: TrackDef, levelHeightU: number) {
    const issues = trackIssues(def);
    if (issues.length > 0) throw new Error(`bad track: ${issues.join('; ')}`);
    this.def = def;
    this.levelHeightU = levelHeightU;
    const segments: Segment[] = [];
    let x = 0;
    let zz = 0;
    let heading = 0;
    let at = 0;
    const push = (fromU: number, toU: number, k: number): void => {
      segments.push({ fromU, toU, x, z: zz, heading, k });
      const end = arcPoint(x, zz, heading, k, (toU - fromU) * M_PER_U);
      x = end.x;
      zz = end.z;
      heading = end.heading;
    };
    for (const b of def.bends) {
      if (b.fromU > at) push(at, b.fromU, 0);
      const turn = (b.turnDeg * Math.PI) / 180;
      push(b.fromU, b.fromU + b.lengthU, turn / (b.lengthU * M_PER_U));
      at = b.fromU + b.lengthU;
    }
    segments.push({ fromU: at, toU: Number.POSITIVE_INFINITY, x, z: zz, heading, k: 0 });
    this.segments = segments;
  }

  /** Where the play line is at simulation x (u), and its heading. Writes into `out` when given. */
  frameAt(xU: number, out: TrackFrame = { x: 0, z: 0, heading: 0 }): TrackFrame {
    const seg = this.segmentAt(xU);
    // Before the start the first segment (a straight from the origin, or a bend at 0) extends backwards.
    const u = (xU - seg.fromU) * M_PER_U;
    const k = xU < seg.fromU ? 0 : seg.k;
    const p = arcPoint(seg.x, seg.z, seg.heading, k, u);
    out.x = p.x;
    out.z = p.z;
    out.heading = p.heading;
    return out;
  }

  /** World height (m) of simulation y (u, +y down): 0 at the level's bottom edge. */
  heightM(yU: number): number {
    return (this.levelHeightU - yU) * M_PER_U;
  }

  /** Simulation y (u) of a world height (m). */
  yU(heightM: number): number {
    return this.levelHeightU - heightM * U_PER_M;
  }

  /** World position of simulation (x, y) at `depthM` toward the camera from the play line. */
  toWorld(xU: number, yU: number, depthM: number, out: Vec3Out): Vec3Out {
    const f = this.frameAt(xU, scratch);
    out.x = f.x + Math.sin(f.heading) * depthM;
    out.y = this.heightM(yU);
    out.z = f.z + Math.cos(f.heading) * depthM;
    return out;
  }

  /**
   * Simulation x values strictly between `x0` and `x1` where a strip of geometry must be cut so that it follows
   * the bends: every `stepDeg` of turn inside each bend, plus each bend's ends.
   */
  cutsBetween(x0: number, x1: number, stepDeg: number): number[] {
    const cuts: number[] = [];
    for (const seg of this.segments) {
      if (Math.abs(seg.k) < STRAIGHT_K || !Number.isFinite(seg.toU)) continue;
      const turnDeg = Math.abs((seg.k * (seg.toU - seg.fromU) * M_PER_U * 180) / Math.PI);
      const n = Math.max(1, Math.ceil(turnDeg / stepDeg));
      for (let i = 0; i <= n; i += 1) {
        const x = seg.fromU + ((seg.toU - seg.fromU) * i) / n;
        if (x > x0 + 1e-6 && x < x1 - 1e-6) cuts.push(x);
      }
    }
    return [...new Set(cuts)].sort((a, b) => a - b);
  }

  /**
   * The smallest bend radius (m) each way: geometry deeper behind the play line than `away` (in a bend that
   * turns away from the camera), or nearer the camera than `toward` (in a bend that turns toward it), would
   * fold over itself.
   */
  get minRadius(): { readonly away: number; readonly toward: number } {
    let away = Number.POSITIVE_INFINITY;
    let toward = Number.POSITIVE_INFINITY;
    for (const seg of this.segments) {
      if (Math.abs(seg.k) < STRAIGHT_K) continue;
      if (seg.k > 0) away = Math.min(away, 1 / seg.k);
      else toward = Math.min(toward, -1 / seg.k);
    }
    return { away, toward };
  }

  private segmentAt(xU: number): Segment {
    const segs = this.segments;
    for (let i = segs.length - 1; i > 0; i -= 1) {
      const s = segs[i];
      if (s && xU >= s.fromU) return s;
    }
    const first = segs[0];
    if (!first) throw new Error('track has no segments');
    return first;
  }
}

const scratch: TrackFrame = { x: 0, z: 0, heading: 0 };

/** The point `u` metres along a segment that starts at (x, z) heading `heading` with curvature `k`. */
function arcPoint(x: number, zz: number, heading: number, k: number, u: number): TrackFrame {
  if (Math.abs(k) < STRAIGHT_K) {
    return { x: x + Math.cos(heading) * u, z: zz - Math.sin(heading) * u, heading };
  }
  const h = heading + k * u;
  return {
    x: x + (Math.sin(h) - Math.sin(heading)) / k,
    z: zz + (Math.cos(h) - Math.cos(heading)) / k,
    heading: h,
  };
}
