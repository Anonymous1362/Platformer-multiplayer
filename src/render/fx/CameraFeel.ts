/**
 * The camera's handheld feel (GAME_DESIGN §3.3, v3.4; built in Step 4d, made elastic in Step 4e part 2): like
 * Inside, the camera is never quite still, as if someone were holding it, and it moves like a heavy lens.
 *
 * - **Elastic follow:** a critically damped spring per axis. Across, the framing leads with Kes's whole
 *   velocity (eased in, so the view hesitates a moment as he starts to run and lets him pull ahead, then
 *   glides to match his pace); when he stops, the lens's momentum carries it a little past (about 20 u from
 *   a run) before it settles back. The height leads by half its lag, so it never overshoots a landing.
 * - **Keep in frame:** whatever the springs do, Kes's body stays inside a safe box of the view (fast falls, a
 *   zone laid out for another camera distance), and the view stays inside the level.
 * - **Handheld drift:** a slow wander of a few pixels over 4–8 s from two sines per axis, even when Kes is idle.
 * - **Jolt:** a heavy landing dips the frame a few pixels and lets it settle (an underdamped spring).
 *
 * The Shake setting scales the drift and the jolt along with the shake; Reduce motion turns all three off (the
 * follow stays). Pure arithmetic with exact spring steps (stable at any frame time, even CI's few frames a
 * second), no Phaser, so it is unit-tested in Node. Render-only: nothing here reaches the simulation.
 */

import { GameConfig } from '../../core/GameConfig';
import { BIG_LANDING_U } from './FxMath';

export const FEEL = {
  /** Soft follow: spring stiffness per axis (rad/s). Lower is softer and lags more. */
  followOmegaX: 6,
  followOmegaY: 10,
  /** The height's spring in a fast fall (rad/s): stiffer, so the view keeps the landing in sight. */
  fallOmegaY: 16,
  /**
   * Share of each spring's running lag that the framing wins back by leading with Kes's velocity. Across, all
   * of it (the framing holds exactly at a run, and the stop carries the view a little past, a heavy lens);
   * the height, half (at most 0.5 never overshoots, so a landing is never run past).
   */
  velocityLeadX: 1,
  velocityLeadY: 0.5,
  /** Kes's body stays inside this box of the view (shares of the width and height from its top left). */
  keepLeft: 0.2,
  keepRight: 0.8,
  keepTop: 0.1,
  keepBottom: 0.9,
  /** Handheld drift: amplitude per axis as a share of the view height (0.45% is about 5 px at 1080 px). */
  driftX: 0.0045,
  driftY: 0.003,
  /** Drift periods (s): two per axis between 4 and 8 s, so the wander never visibly repeats. */
  driftPeriodsX: [6.3, 4.4],
  driftPeriodsY: [7.6, 5.3],
  /** Landing jolts: the dip's depth as a share of the view height, from a big landing (2 tiles) up to a hard one. */
  joltBigLanding: 0.003,
  joltHardLanding: 0.011,
  /** The jolt's spring: quick (rad/s) and a little bouncy, settled in about a quarter of a second. */
  joltOmega: 17,
  joltDamping: 0.5,
} as const;

/** The fall (u) that makes a hard landing in the simulation (GameConfig: 4.5 tiles). */
const HARD_FALL_U = GameConfig.player.hardLanding.fromTiles * GameConfig.world.tileSizeU;

/**
 * The jolt for a landing, as a share of the view height: none for a hop, from `joltBigLanding` at a big
 * landing (2 tiles) up to `joltHardLanding` at a hard one (shake is rare and earned, GAME_DESIGN §3.3).
 */
export function landingJolt(fallU: number, hard: boolean): number {
  if (hard) return FEEL.joltHardLanding;
  if (fallU <= BIG_LANDING_U) return 0;
  const k = Math.min(1, (fallU - BIG_LANDING_U) / (HARD_FALL_U - BIG_LANDING_U));
  return FEEL.joltBigLanding + (FEEL.joltHardLanding - FEEL.joltBigLanding) * k;
}

/**
 * Seconds of velocity to lead by for a follow spring of stiffness `omega`: `share` of its running lag (2/ω).
 * The height's share by default.
 */
export function followLeadS(omega: number, share: number = FEEL.velocityLeadY): number {
  return (share * 2) / omega;
}

/** The lead (s) on each axis at the springs' resting stiffness. */
export const FOLLOW_LEAD_S = {
  x: followLeadS(FEEL.followOmegaX, FEEL.velocityLeadX),
  y: followLeadS(FEEL.followOmegaY, FEEL.velocityLeadY),
} as const;

/** One axis of a spring: position and velocity (u and u/s). */
export interface SpringAxis {
  x: number;
  v: number;
}

/**
 * Advances a critically damped spring toward `target` (held still over the step) by `dtS`, exactly, so it is
 * stable for any step. x(t) = target + (e + (v + ωe)·t)·e^(−ωt), with e the starting offset.
 */
export function criticalStep(a: SpringAxis, target: number, omega: number, dtS: number): void {
  if (dtS <= 0) return;
  const e = a.x - target;
  const decay = Math.exp(-omega * dtS);
  const t = (a.v + omega * e) * dtS;
  a.x = target + (e + t) * decay;
  a.v = (a.v - omega * t) * decay;
}

/** Advances an underdamped spring around 0 (damping ratio `zeta` below 1) by `dtS`, exactly. */
export function dampedStep(a: SpringAxis, omega: number, zeta: number, dtS: number): void {
  if (dtS <= 0) return;
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const decay = Math.exp(-zeta * omega * dtS);
  const c = Math.cos(wd * dtS);
  const s = Math.sin(wd * dtS);
  const b = (a.v + zeta * omega * a.x) / wd;
  const x = decay * (a.x * c + b * s);
  a.v = decay * (-zeta * omega * (a.x * c + b * s) + wd * (b * c - a.x * s));
  a.x = x;
}

/** The starting velocity that makes an underdamped spring at rest swing out to `peak` before it settles. */
export function joltVelocity(peak: number, omega: number, zeta: number): number {
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  // From rest at 0, x(t) = (v/wd)·e^(−ζωt)·sin(wd·t) peaks at tan(wd·t) = wd/(ζω), where x = (v/ω)·e^(−ζωt).
  const tPeak = Math.atan2(wd, zeta * omega) / wd;
  return (peak * omega) / Math.exp(-zeta * omega * tPeak);
}

/** The handheld wander on one axis at `timeS`, between −1 and 1 (scale by `FEEL.driftX`/`driftY` × view height). */
export function driftWave(axis: 'x' | 'y', timeS: number): number {
  const [a, b] = axis === 'x' ? FEEL.driftPeriodsX : FEEL.driftPeriodsY;
  const phaseA = axis === 'x' ? 0.9 : 4.1;
  const phaseB = axis === 'x' ? 2.3 : 0.4;
  const tau = Math.PI * 2;
  return 0.62 * Math.sin((tau * timeS) / a + phaseA) + 0.38 * Math.sin((tau * timeS) / b + phaseB);
}

/** What the follow keeps in frame: Kes's drawn feet, his height and his velocity. */
export interface FollowSubject {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly heightU: number;
}

/** A view or the level's bounds, in world units. */
export interface ViewSize {
  readonly w: number;
  readonly h: number;
}

export interface BoundsRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Never lets an axis run past its target: moving toward it faster than ω × the distance would carry a
 * critically damped spring past it, so the speed is cut to that before the step. Only the height uses it (a
 * target that stops dead: Kes landing from a fall); across, the lens keeps its momentum.
 */
function catchUp(a: SpringAxis, target: number, omega: number): void {
  const e = a.x - target;
  if (a.v * e < 0 && Math.abs(a.v) > omega * Math.abs(e)) a.v = -omega * e;
}

/** Holds one axis inside [lo, hi]; a held axis moves at least as fast as the push, so letting go never jerks. */
function hold(a: SpringAxis, lo: number, hi: number, push: number): void {
  if (lo > hi) {
    a.x = (lo + hi) / 2;
    a.v = 0;
    return;
  }
  if (a.x < lo) {
    a.x = lo;
    a.v = Math.max(a.v, push, 0);
  } else if (a.x > hi) {
    a.x = hi;
    a.v = Math.min(a.v, push, 0);
  }
}

/**
 * The elastic follow: where the camera's centre is (world units), easing toward the framing target with a
 * critically damped spring per axis, then kept so Kes stays in the safe box and the view stays in the level.
 */
export class CameraFollow {
  private readonly ax: SpringAxis = { x: 0, v: 0 };
  private readonly ay: SpringAxis = { x: 0, v: 0 };

  get x(): number {
    return this.ax.x;
  }

  get y(): number {
    return this.ay.x;
  }

  /** Jumps straight to a centre, at rest (level start, respawn). */
  snap(x: number, y: number): void {
    this.ax.x = x;
    this.ax.v = 0;
    this.ay.x = y;
    this.ay.v = 0;
  }

  /** Per rendered frame; `dtMs` of 0 (paused) holds everything. */
  update(
    target: { readonly x: number; readonly y: number; readonly omegaY?: number },
    subject: FollowSubject,
    view: ViewSize,
    bounds: BoundsRect | null,
    dtMs: number,
  ): void {
    if (dtMs <= 0) return;
    const dt = dtMs / 1000;
    const omegaY = target.omegaY ?? FEEL.followOmegaY;
    catchUp(this.ay, target.y, omegaY);
    criticalStep(this.ax, target.x, FEEL.followOmegaX, dt);
    criticalStep(this.ay, target.y, omegaY, dt);
    // Keep in frame: the centre range that puts Kes's body inside the safe box.
    hold(
      this.ax,
      subject.x - (FEEL.keepRight - 0.5) * view.w,
      subject.x + (0.5 - FEEL.keepLeft) * view.w,
      subject.vx,
    );
    const feetLow = subject.y - (FEEL.keepBottom - 0.5) * view.h;
    const headHigh = subject.y - subject.heightU + (0.5 - FEEL.keepTop) * view.h;
    // A view too short for the whole box keeps the feet (the ground matters more than the sky).
    hold(this.ay, feetLow, Math.max(feetLow, headHigh), subject.vy);
    if (bounds) {
      hold(this.ax, bounds.x + view.w / 2, bounds.x + bounds.w - view.w / 2, 0);
      hold(this.ay, bounds.y + view.h / 2, bounds.y + bounds.h - view.h / 2, 0);
    }
  }
}
