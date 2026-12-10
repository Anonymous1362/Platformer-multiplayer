import { findSupport, type CollisionWorld } from '../Collision';
import type { PlayerState } from '../SimulationTypes';
import { ladderReach } from './Ladders';
import { bodySize } from './PlayerBody';

/**
 * Where Kes stands, for input hints (the touch gestures, GAME_DESIGN §3.2: the other finger's flick down lets
 * go of a ladder but never drops through a thin floor). Reads only; the simulation never uses it, so replays
 * and the state hash are untouched.
 */
export interface StandingHints {
  /** On a ladder or roots. */
  readonly onLadder: boolean;
  /** On the ground in front of a ladder that Up would grab. */
  readonly climbUp: boolean;
  /** On the ground on top of a ladder that Down would climb down. */
  readonly climbDown: boolean;
  /** On the ground on a one-way floor only (Down drops through it). */
  readonly dropThrough: boolean;
}

export const NO_STANDING_HINTS: StandingHints = {
  onLadder: false,
  climbUp: false,
  climbDown: false,
  dropThrough: false,
};

export function standingHints(player: PlayerState, world: CollisionWorld): StandingHints {
  if (player.mode === 'ladder') return { ...NO_STANDING_HINTS, onLadder: true };
  if (!player.grounded || player.mode !== 'ground') return NO_STANDING_HINTS;
  const reach = ladderReach(player, world.level);
  const support = findSupport(world, player.x, player.y, false, bodySize(player));
  return {
    onLadder: false,
    climbUp: reach.up,
    climbDown: reach.down,
    dropThrough: support.any && !support.solid,
  };
}
