import { Ticks } from '../core/GameConfig';
import type { PlayerState } from '../core/SimulationTypes';
import kes3d from './kes3d.json';

/**
 * How Kes moves in 3D (docs/RENDER_3D_PLAN.md §7, step 5R1): which of the Step 5a clips play and how much,
 * where his model stands during a climb, which way it turns, and the two-bone solve for his legs on uneven
 * ground. Pure arithmetic with no Three.js, so it is tested in Node; `KesModel` applies it to the skeleton.
 * Render-only: it reads the simulation's state and never writes it.
 */

export const KES3D = kes3d;
export type KesClipName = keyof typeof kes3d.clips;

/** Below this ground speed (u/s) Kes idles (the 2D game's threshold). */
export const RUN_MIN_SPEED = 20;
/** The run clip's speed, and the most it may speed up. */
const RUN_SPEED = kes3d.run.groundSpeedU;
const RUN_RATE_MAX = 1.6;
/**
 * The least weight the run takes while moving. Slower than this share of the run speed, the cycle keeps this
 * weight against the idle and slows down instead, so a walk is a short, slower stride rather than a shuffle.
 */
const RUN_WEIGHT_MIN = 0.35;
/** Mid-stride, both feet off the ground: held in the air, slides and vaults (the 2D game's flight frame). */
export const FLIGHT_TIME_S = 5 / kes3d.run.fps;

/** What the clips should do this frame: weights that sum to 1, and each clip's time or playback rate. */
export interface ClipTargets {
  readonly idle: number;
  readonly run: number;
  readonly climb: number;
  /** The run's playback rate (1 plays it as authored); 0 holds it at `runHoldS`. */
  readonly runRate: number;
  readonly runHoldS: number | null;
  /** The climb's time (s), scrubbed by the simulation's climb timer. */
  readonly climbS: number;
}

const climbDuration = kes3d.clips.climb.durationS;

/**
 * The clip mix for a player state: the 2D game's choices (`kesFrame`), as blends. `alpha` is how far the
 * render is between the last two ticks, so the climb scrubs smoothly at any frame rate.
 */
export function clipTargets(p: PlayerState, alpha = 1): ClipTargets {
  const still = { idle: 1, run: 0, climb: 0, runRate: 0, runHoldS: null, climbS: 0 } as const;
  const held = (climbS: number): ClipTargets => ({ ...still, idle: 0, climb: 1, climbS });
  const flight: ClipTargets = { ...still, idle: 0, run: 1, runHoldS: FLIGHT_TIME_S };
  switch (p.mode) {
    case 'climbUp':
    case 'lowerHang':
      return held(climbProgress(p, alpha) * climbDuration);
    case 'hang':
    case 'hangBar':
    case 'ladder':
      return held(0);
    case 'slide':
    case 'vault':
      return flight;
    case 'dead':
    case 'hazardRespawn':
    case 'hardLanding':
      return still;
    case 'ground':
    case 'air':
      break;
  }
  if (!p.grounded) return flight;
  const speed = Math.abs(p.vx);
  if (p.skidTicks > 0 || speed <= RUN_MIN_SPEED) return still;
  const run = Math.min(1, Math.max(RUN_WEIGHT_MIN, speed / RUN_SPEED));
  // The feet travel at the run's speed times its weight times its rate: match the ground speed.
  const runRate = Math.min(RUN_RATE_MAX, speed / (RUN_SPEED * run));
  return { idle: 1 - run, run, climb: 0, runRate, runHoldS: null, climbS: 0 };
}

/**
 * How far through the climb clip he is (0 hanging, 1 standing): forwards up a ledge, backwards lowering into a
 * hang. Between ticks it moves on by `alpha` of a tick, as positions do.
 */
export function climbProgress(p: PlayerState, alpha = 1): number {
  const ticks = p.modeTicks - 1 + alpha;
  if (p.mode === 'climbUp') return clamp01(ticks / Ticks.climbUp);
  if (p.mode === 'lowerHang') return clamp01(1 - ticks / Ticks.lowerHang);
  return 0;
}

/**
 * Where the model's root stands during a climb (simulation units). The clip carries his body by its own
 * travel, so the root starts at the hang and drifts by whatever the simulation's path moves beyond that, and he
 * ends where the simulation puts him (the 2D game's `climbAt`). Lowering into a hang runs the same path back.
 */
export function climbAnchor(p: PlayerState, alpha = 1): { readonly x: number; readonly y: number } {
  const [tx, ty] = kes3d.climb.travelU;
  const u = climbProgress(p, alpha);
  const up = p.mode === 'climbUp';
  // Hang and stand ends of the path: climbing goes 0 → 1, lowering goes from the stand back to the hang.
  const hx = up ? p.pathX0 : p.pathX1;
  const hy = up ? p.pathY0 : p.pathY1;
  const sx = up ? p.pathX1 : p.pathX0;
  const sy = up ? p.pathY1 : p.pathY0;
  return {
    x: hx + (sx - hx - p.facing * (tx ?? 0)) * u,
    y: hy + (sy - hy - (ty ?? 0)) * u,
  };
}

/** Modes in which his model shows the climb clip, anchored by `climbAnchor`. */
export function isClimbing(p: PlayerState): boolean {
  return p.mode === 'climbUp' || p.mode === 'lowerHang';
}

/**
 * His yaw offset from the track's heading: 0 facing ahead (right on screen), -π facing back. A turn swings
 * through -π/2, so he always turns through facing the camera, never away from it, at half a turn in `TURN_S`.
 */
export const TURN_S = 0.18;
export function turnYaw(current: number, facing: 1 | -1, dtS: number): number {
  const goal = facing === 1 ? 0 : -Math.PI;
  const step = (Math.PI / TURN_S) * dtS;
  if (Math.abs(goal - current) <= step) return goal;
  return current + Math.sign(goal - current) * step;
}

export interface V3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface AxisAngle {
  readonly axis: V3;
  readonly angle: number;
}

/**
 * Analytic two-bone IK (hip, knee, ankle; world positions): the rotations that put the ankle on `target`
 * while the bones keep their lengths. First the knee bends about the leg's own bend axis until the hip-ankle
 * distance is right (clamped to what the leg can reach); then the hip swings the whole leg so the ankle lands
 * on the target. Both rotations are in world space, about the knee and the hip. `bendAxis` is used when the
 * leg is too straight to have a bend plane of its own (the knee's hinge, pointing to his left).
 */
export function solveTwoBone(
  hip: V3,
  knee: V3,
  ankle: V3,
  target: V3,
  bendAxis: V3,
): { readonly knee: AxisAngle; readonly hip: AxisAngle } {
  const thigh = len(sub(knee, hip));
  const shin = len(sub(ankle, knee));
  const eps = 1e-4;
  const reach = Math.min(Math.max(len(sub(target, hip)), Math.abs(thigh - shin) + eps), thigh + shin - eps);
  // Interior angle at the knee now and the one that gives the reach (law of cosines).
  const toHip = sub(hip, knee);
  const toAnkle = sub(ankle, knee);
  const now = angleBetween(toHip, toAnkle);
  const want = Math.acos(clamp((thigh * thigh + shin * shin - reach * reach) / (2 * thigh * shin), -1, 1));
  let axis = cross(toAnkle, toHip);
  if (len(axis) < 1e-9) axis = bendAxis;
  axis = norm(axis);
  // Rotating the shin about (ankle - knee) × (hip - knee) closes the knee: the angle shrinks by the turn.
  const kneeTurn = { axis, angle: now - want };
  const ankle2 = add(knee, rotate(toAnkle, axis, kneeTurn.angle));
  // Then swing the leg at the hip from where the ankle is to the target.
  const from = norm(sub(ankle2, hip));
  const to = norm(sub(target, hip));
  let swingAxis = cross(from, to);
  const swing = angleBetween(from, to);
  if (len(swingAxis) < 1e-9) swingAxis = bendAxis;
  return { knee: kneeTurn, hip: { axis: norm(swingAxis), angle: swing } };
}

/** `v` rotated about unit `axis` by `angle` (Rodrigues). */
export function rotate(v: V3, axis: V3, angle: number): V3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = cross(axis, v);
  const d = dot(axis, v) * (1 - c);
  return {
    x: v.x * c + k.x * s + axis.x * d,
    y: v.y * c + k.y * s + axis.y * d,
    z: v.z * c + k.z * s + axis.z * d,
  };
}

function add(a: V3, b: V3): V3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
function sub(a: V3, b: V3): V3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function dot(a: V3, b: V3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
function cross(a: V3, b: V3): V3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function len(a: V3): number {
  return Math.hypot(a.x, a.y, a.z);
}
function norm(a: V3): V3 {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}
function angleBetween(a: V3, b: V3): number {
  return Math.acos(clamp(dot(a, b) / ((len(a) || 1) * (len(b) || 1)), -1, 1));
}
function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
function clamp01(v: number): number {
  return clamp(v, 0, 1);
}
