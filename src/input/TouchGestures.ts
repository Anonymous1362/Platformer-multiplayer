/**
 * Touch Gestures (GAME_DESIGN §3.2, Step 4e): the action thumb's gestures and what they send. Pure and
 * clock-free (callers pass times in ms), so tests drive it directly.
 *
 * - **Swipe up**: jump or climb. Up is held while the finger stays down (climb a ladder or roots, pull up
 *   from a hang, catch a ladder in the air).
 * - **Swipe down**: crouch, drop or slide. Down is held while the finger stays down (crouch, sneak, slide
 *   when running, let go of a hang, climb down).
 * - **Press and hold**: grab or use; lifting the finger lets go.
 * - The first gesture wins: once a finger is a swipe or a hold, it stays that until it lifts. A tap does
 *   nothing (a short failed swipe never grabs or drops anything), and a sideways slide is ignored.
 */

/** Baseline values in CSS px and ms; tune on the owner's phone (DECISIONS). */
export const GESTURE = {
  /** Vertical travel that makes a swipe (about 7% of a 390 px phone height). */
  swipePx: 28,
  /** A finger held this long within `holdSlopPx` of where it landed is a hold (grab). */
  holdMs: 220,
  holdSlopPx: 16,
  /** A finger still undecided after this long is ignored until it lifts. */
  decideWithinMs: 600,
} as const;

export type GestureKind = 'swipeUp' | 'swipeDown' | 'hold' | 'none';

/**
 * The gesture a finger has made so far: a kind once decided, or null while undecided. `dx`, `dy` are the
 * travel from where it landed (+y down), `elapsedMs` the time since then.
 */
export function classifyGesture(dx: number, dy: number, elapsedMs: number): GestureKind | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ay >= GESTURE.swipePx && ay >= ax) return dy < 0 ? 'swipeUp' : 'swipeDown';
  if (ax >= GESTURE.swipePx) return 'none';
  if (elapsedMs >= GESTURE.holdMs && Math.hypot(dx, dy) < GESTURE.holdSlopPx) return 'hold';
  if (elapsedMs >= GESTURE.decideWithinMs) return 'none';
  return null;
}

/**
 * What the game knows about where Kes stands, so one swipe can mean jump or climb, crouch or drop
 * (from the last drawn frame; the scene sets it, the simulation never sees it).
 */
export interface GestureContext {
  /** On a ladder or roots. */
  readonly onLadder: boolean;
  /** On the ground in front of a ladder that Up would grab. */
  readonly climbUp: boolean;
  /** On the ground on top of a ladder that Down would climb down. */
  readonly climbDown: boolean;
  /** On the ground on a one-way floor (Down + Jump drops through it). */
  readonly dropThrough: boolean;
}

export const NO_GESTURE_CONTEXT: GestureContext = {
  onLadder: false,
  climbUp: false,
  climbDown: false,
  dropThrough: false,
};

/**
 * Whether a swipe also presses Jump. Up: a jump, except at a ladder, where it climbs (Jump would let go
 * of it or leap off), unless the move thumb points sideways (then it jumps, or leaps off sideways). Down:
 * on a one-way floor it drops through (Down + Jump), unless a ladder goes down from there.
 */
export function swipePressesJump(
  kind: 'swipeUp' | 'swipeDown',
  context: GestureContext,
  sideways: boolean,
): boolean {
  if (kind === 'swipeUp') return context.onLadder || context.climbUp ? sideways : true;
  return context.dropThrough && !context.climbDown && !context.onLadder;
}
