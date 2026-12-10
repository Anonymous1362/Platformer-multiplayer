import {
  boxFree,
  CROUCH_SIZE,
  findSupport,
  PLAYER_SIZE,
  SLIDE_SIZE,
  type BodySize,
  type CollisionWorld,
} from '../Collision';
import { GameConfig } from '../GameConfig';
import { Button, type InputFrame } from '../InputTypes';
import type { SimContext } from '../SimContext';
import type { PlayerMode, PlayerState } from '../SimulationTypes';

/**
 * Helpers shared by the player's move modules (controller, ledges, ladders): the body's current
 * collider, intents read from an input frame, mode changes, and leaving or reaching the ground.
 */

const P = GameConfig.player;

/** Players only need part of the tick context. */
export type PlayerContext = Pick<SimContext, 'world' | 'planet' | 'events' | 'tick' | 'state'>;

/** What the stick and buttons ask for this tick (GAME_DESIGN §3.2). */
export interface Intent {
  /** Horizontal intent: -1, 0 or 1 (a small deadzone ignores a stick pushed mostly up or down). */
  readonly dir: -1 | 0 | 1;
  /** The pace the stick's distance asks for (u/s): tiptoe, walk, run or a blend (`paceFor`). */
  readonly pace: number;
  /** Up: climb up, pull up from a hang. */
  readonly up: boolean;
  /** Down: climb down, let go of a hang, drop through a thin floor, lower over an edge to hang. */
  readonly down: boolean;
  /** Grab is held: catches ladders in the air, tucks in behind cover (Step 6: holds things). */
  readonly grab: boolean;
}

/**
 * The ground speed (u/s) for a stick distance (Step 4e part 2, like Inside): nothing inside the deadzone,
 * a tiptoe at its edge, a walk across `walkStick`..`walkStickTop`, a run from `runStick`, blended linearly
 * in between.
 */
export function paceFor(stick: number): number {
  const a = Math.abs(stick);
  if (!(a >= P.stickDeadzone)) return 0;
  if (a <= P.walkStick) {
    const t = (a - P.stickDeadzone) / (P.walkStick - P.stickDeadzone);
    return P.tiptoeSpeedUps + (P.walkSpeedUps - P.tiptoeSpeedUps) * t;
  }
  if (a <= P.walkStickTop) return P.walkSpeedUps;
  if (a >= P.runStick) return P.runSpeedUps;
  const t = (a - P.walkStickTop) / (P.runStick - P.walkStickTop);
  return P.walkSpeedUps + (P.runSpeedUps - P.walkSpeedUps) * t;
}

/** The pace after Kes's stance and zone: crawling, sneaking and wading slow him. */
export function paceCap(
  player: Pick<PlayerState, 'crouching' | 'sneaking' | 'wading'>,
  pace: number,
): number {
  let max = pace;
  if (player.crouching) max = Math.min(max, P.crouchSpeedUps);
  if (player.sneaking) max = Math.min(max, P.sneak.speedUps);
  if (player.wading) max *= P.wade.speedFactor;
  return max;
}

export function readIntent(frame: InputFrame): Intent {
  const ax = Math.abs(frame.moveX);
  const dir: -1 | 0 | 1 = ax < P.stickDeadzone ? 0 : frame.moveX > 0 ? 1 : -1;
  return {
    dir,
    pace: dir === 0 ? 0 : paceFor(ax),
    up: frame.moveY <= -GameConfig.input.downThreshold,
    down: frame.moveY >= GameConfig.input.downThreshold,
    grab: (frame.held & Button.Gadget) !== 0,
  };
}

export function isPressed(player: PlayerState, button: number): boolean {
  return (player.held & button) !== 0 && (player.prevHeld & button) === 0;
}

/** The collider in use: sliding, crouching, or standing. */
export function bodySize(player: Pick<PlayerState, 'mode' | 'crouching'>): BodySize {
  if (player.mode === 'slide') return SLIDE_SIZE;
  return player.crouching ? CROUCH_SIZE : PLAYER_SIZE;
}

/** True when a body of `size` standing at (x, feetY) overlaps nothing solid. */
export function fits(world: CollisionWorld, x: number, feetY: number, size: BodySize): boolean {
  return boxFree(world, x - size.halfW, feetY - size.height, x + size.halfW, feetY);
}

/** The roomiest collider that fits here: standing, else crouching (crouching = true), else null. */
export function roomFor(world: CollisionWorld, x: number, feetY: number): boolean | null {
  if (fits(world, x, feetY, PLAYER_SIZE)) return false;
  if (fits(world, x, feetY, CROUCH_SIZE)) return true;
  return null;
}

export function setMode(player: PlayerState, mode: PlayerMode): void {
  player.mode = mode;
  player.modeTicks = 0;
}

/** Off the ground (walked off an edge, jumped, let go): air steering works around the current speed. */
export function leaveGround(player: PlayerState, coyote: boolean): void {
  player.grounded = false;
  player.groundPlatform = -1;
  player.groundGradient = 0;
  player.airTicks = 0;
  player.coyoteAvailable = coyote;
  player.airBaseVx = player.vx;
  player.skidTicks = 0;
}

/** Into the air from a hang, a ladder or a timed move (no coyote time). */
export function letGo(player: PlayerState, vx: number, vy: number): void {
  player.vx = vx;
  player.vy = vy;
  leaveGround(player, false);
  setMode(player, 'air');
}

/** Standing at (x, feetY) after a climb, a vault or a ladder top: grounded with no landing. */
export function standAt(player: PlayerState, world: CollisionWorld, x: number, feetY: number): void {
  player.x = x;
  player.y = feetY;
  player.vy = 0;
  player.grounded = true;
  player.airTicks = 0;
  player.coyoteAvailable = true;
  const support = findSupport(world, x, feetY, false, bodySize(player));
  player.groundPlatform = support.platform;
  player.groundGradient = support.gradient;
  setMode(player, 'ground');
}

/** Smoothstep easing for timed paths (pure arithmetic, deterministic). */
export function ease(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}
