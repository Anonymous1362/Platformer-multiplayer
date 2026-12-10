/**
 * Touch gestures (GAME_DESIGN §3.2, Step 4e part 2: Inside's controls). One zone, the whole screen; each
 * finger takes a role by what it does. Pure and clock-free (callers pass times in ms), so tests drive it.
 *
 * - **The moving finger** drags: the stick starts where it lands and trails the thumb. A drag more up or
 *   down than sideways sends Up or Down (climb, lower off an edge, drop through a thin floor). A quick
 *   flick up mid-drag jumps (`FlickUpDetector`), except at a ladder, where it climbs.
 * - **The other finger** is any finger that lands while the moving finger is down, or a finger that rests
 *   still first. A tap or a flick up jumps, a hold grabs until it lifts, and a flick down lets go of a ladder
 *   or a ledge, or lowers Kes off an edge. It never drops through a thin floor.
 * - **A tap with one finger alone** does nothing.
 */

import type { StickState } from '../core/InputTypes';
import { MOVE_DEADZONE, RUN_STICK, WALK_STICK, WALK_STICK_TOP } from './MoveConstants';

/** Baseline values in CSS px and ms; tune on the owner's phone (DECISIONS). */
export const GESTURE = {
  /** Vertical travel that makes a flick (about 7% of a 390 px phone height). */
  flickPx: 28,
  /** The moving finger's flick up: `flickPx` of rise within this window. */
  flickWindowMs: 120,
  /** After a flick, the moving finger must slow below this (px/ms) before another flick counts. */
  rearmSpeedPxPerMs: 0.15,
  /** A finger held this long within `holdSlopPx` of where it landed is a hold (grab). */
  holdMs: 220,
  holdSlopPx: 16,
  /** A first finger that travels this far before `holdMs` becomes the moving finger (past `DRAG.deadPx`). */
  moveStartPx: 10,
  /** An other finger still undecided after this long is ignored until it lifts. */
  decideWithinMs: 600,
} as const;

export type OtherGesture = 'flickUp' | 'flickDown' | 'hold' | 'none';

/**
 * The gesture the other finger has made so far: a kind once decided, or null while undecided. `dx`, `dy`
 * are the travel from where it landed (+y down), `elapsedMs` the time since then.
 */
export function classifyOther(dx: number, dy: number, elapsedMs: number): OtherGesture | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ay >= GESTURE.flickPx && ay >= ax) return dy < 0 ? 'flickUp' : 'flickDown';
  if (ax >= GESTURE.flickPx) return 'none';
  if (elapsedMs >= GESTURE.holdMs && Math.hypot(dx, dy) < GESTURE.holdSlopPx) return 'hold';
  if (elapsedMs >= GESTURE.decideWithinMs) return 'none';
  return null;
}

/** An other finger that lifts undecided, quickly and nearly where it landed, tapped (a jump). */
export function isTap(dx: number, dy: number, elapsedMs: number): boolean {
  return elapsedMs < GESTURE.holdMs && Math.hypot(dx, dy) < GESTURE.holdSlopPx;
}

/**
 * The moving finger's distance from the stick's centre, in CSS px, at each pace (owner's phone test,
 * 2026-12-10: running took too long a drag). Short on purpose: a thumb runs after a 5 mm drag.
 */
export const DRAG = {
  /** Closer than this is no movement (a resting thumb wobbles a little). Tiptoe starts here. */
  deadPx: 8,
  /** Tiptoe has risen to a walk. */
  walkPx: 16,
  /** The walk band ends; the pace rises toward a run. */
  walkTopPx: 26,
  /** A run, and the most the stick sends. */
  runPx: 36,
  /** The stick's centre trails the thumb by at most this much, so turning around stays quick. */
  trailPx: 40,
} as const;

/** Each knot: a drag distance and the deflection it sends; straight lines between knots. */
const DRAG_KNOTS = [
  [DRAG.deadPx, MOVE_DEADZONE],
  [DRAG.walkPx, WALK_STICK],
  [DRAG.walkTopPx, WALK_STICK_TOP],
  [DRAG.runPx, RUN_STICK],
] as const;

/**
 * The deflection a drag of `distPx` sends: 0 inside `deadPx`, then straight lines through the
 * simulation's own thresholds (tiptoe, walk, run), and 1 from `runPx` on. The simulation's pace curve
 * is the only response curve; the settings' deadzone and curve are for the controller's stick.
 */
export function dragDeflection(distPx: number): number {
  if (!(distPx > DRAG.deadPx)) return 0;
  let [d0, v0]: readonly [number, number] = DRAG_KNOTS[0];
  for (const [d1, v1] of DRAG_KNOTS.slice(1)) {
    if (distPx < d1) return v0 + ((v1 - v0) * (distPx - d0)) / (d1 - d0);
    [d0, v0] = [d1, v1];
  }
  return 1;
}

/**
 * The moving finger's stick from its offset to the stick's centre (+y down). A drag more sideways than
 * up or down sends only sideways, at the drag's full length, so a thumb drifting up or down still runs
 * and never climbs by accident. Otherwise the drag's direction is kept (Up or Down, with some sideways).
 */
export function dragStick(dx: number, dy: number): StickState {
  const dist = Math.hypot(dx, dy);
  const m = dragDeflection(dist);
  if (m === 0) return { x: 0, y: 0, magnitude: 0, active: false };
  if (Math.abs(dy) <= Math.abs(dx)) return { x: Math.sign(dx) * m, y: 0, magnitude: m, active: true };
  return { x: (dx / dist) * m, y: (dy / dist) * m, magnitude: m, active: true };
}

/** A first finger becomes the moving finger once it travels `moveStartPx` (before it could be a hold). */
export function startsMoving(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= GESTURE.moveStartPx;
}

/**
 * What the game knows about where Kes stands, so a gesture can mean jump or climb, let go or nothing (from
 * the last drawn frame; the scene sets it, the simulation never sees it).
 */
export interface GestureContext {
  /** On a ladder or roots. */
  readonly onLadder: boolean;
  /** On the ground in front of a ladder that Up would grab. */
  readonly climbUp: boolean;
  /** On the ground on top of a ladder that Down would climb down. */
  readonly climbDown: boolean;
  /** On the ground on a thin (one-way) floor only: Down drops through it. */
  readonly dropThrough: boolean;
}

export const NO_GESTURE_CONTEXT: GestureContext = {
  onLadder: false,
  climbUp: false,
  climbDown: false,
  dropThrough: false,
};

/**
 * Whether the moving finger's flick up jumps: everywhere, except at a ladder, where the drag up climbs
 * instead (a jump would let go of it or leap off), unless the thumb also points sideways (a leap off).
 */
export function flickUpJumps(context: GestureContext, sideways: boolean): boolean {
  return context.onLadder || context.climbUp ? sideways : true;
}

/**
 * What the other finger's flick down sends, for one tick. Down lets go of a ledge or lowers Kes off an
 * edge; on a ladder, Down + Jump lets go with no leap. On a thin floor it sends nothing, so it never drops
 * through (only the moving finger's drag down does).
 */
export function flickDownSends(context: GestureContext): { readonly down: boolean; readonly jump: boolean } {
  if (context.onLadder) return { down: true, jump: true };
  if (context.dropThrough && !context.climbDown) return { down: false, jump: false };
  return { down: true, jump: false };
}

/**
 * The moving finger's flick up: a rise of `flickPx` within `flickWindowMs`, more vertical than sideways.
 * After one fires, the finger must slow down (or rest) before the next one counts, so one long flick never
 * jumps twice.
 */
export class FlickUpDetector {
  private samples: { x: number; y: number; t: number }[] = [];
  private armed = true;

  reset(x: number, y: number, t: number): void {
    this.samples = [{ x, y, t }];
    this.armed = true;
  }

  /** A new finger position; true when it completes a flick up. */
  push(x: number, y: number, t: number): boolean {
    const last = this.samples[this.samples.length - 1];
    if (!this.armed) {
      const dt = last ? t - last.t : 0;
      const rise = last ? last.y - y : 0;
      this.samples = [{ x, y, t }];
      if (dt > 0 && rise / dt < GESTURE.rearmSpeedPxPerMs) this.armed = true;
      return false;
    }
    this.samples.push({ x, y, t });
    // Keep the last sample from before the window: touch events arrive only while the finger moves, so a gap
    // means it rested there, and a flick that starts from a rest counts from where it rested (a slow device
    // or runner that delivers a flick's events far apart still reads it).
    while (this.samples.length > 2 && (this.samples[1]?.t ?? t) < t - GESTURE.flickWindowMs)
      this.samples.shift();
    for (const s of this.samples) {
      const rise = s.y - y;
      if (rise >= GESTURE.flickPx && rise >= Math.abs(x - s.x)) {
        this.armed = false;
        this.samples = [{ x, y, t }];
        return true;
      }
    }
    return false;
  }

  /** Once per frame: a finger that has not moved for a while has slowed down, so it re-arms. */
  idle(t: number): void {
    const last = this.samples[this.samples.length - 1];
    if (!this.armed && last && t - last.t >= GESTURE.flickWindowMs) this.armed = true;
  }
}
