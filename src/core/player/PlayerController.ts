import { findSupport, moveX, moveY, snapDown, type CollisionWorld } from '../Collision';
import type { EntityId } from '../EntityIds';
import { DT, GameConfig, jumpVelocity, LandingSpeeds, Ticks } from '../GameConfig';
import { Button, type InputFrame } from '../InputTypes';
import { platformVelocity } from '../MovingPlatforms';
import type { PlayerState } from '../SimulationTypes';
import { killPlayer, stepTimedRespawn } from './Hazards';
import { enterLadderFromGround, grabLadderInAir, stepLadder } from './Ladders';
import { dropRegrabTicks, stepHang, stepPath, tryGrab, tryVault } from './Ledges';
import {
  bodySize,
  isPressed,
  leaveGround,
  readIntent,
  roomFor,
  setMode,
  type Intent,
  type PlayerContext,
} from './PlayerBody';

export type { PlayerContext } from './PlayerBody';

/**
 * Kes's state machine and movement (GAME_DESIGN §3.1, replacing spec section 4.1). Per tick:
 * `applyIntents` (edges, timers, buffers) runs before kinematics; `movePlayer` runs after them and
 * integrates X, then Y (N1). Velocity is integrated before position (semi-implicit Euler). Grounded
 * movement walks, runs, skids, crouches, rolls and follows slopes; the jump is a fixed arc with a little
 * air steering; landings are clean, hard, or deadly by impact speed. Ledges, vaults and ladders live in
 * their own modules.
 */

const P = GameConfig.player;
const ROLL_SPEED_UPS = P.roll.distanceU / (P.roll.ms / 1000);

export function createPlayer(id: EntityId, slot: number, world: CollisionWorld): PlayerState {
  const { x, y } = world.level.spawn;
  const support = findSupport(world, x, y, false);
  return {
    id,
    slot,
    x,
    y: support.any ? support.y : y,
    vx: 0,
    vy: 0,
    facing: 1,
    mode: support.any ? 'ground' : 'air',
    modeTicks: 0,
    grounded: support.any,
    groundPlatform: support.platform,
    groundGradient: support.gradient,
    held: 0,
    prevHeld: 0,
    airTicks: 0,
    coyoteAvailable: support.any,
    jumpBufferTicks: 0,
    airBaseVx: 0,
    crouching: false,
    skidTicks: 0,
    controlLockTicks: 0,
    rollBufferTicks: 0,
    rollDir: 1,
    rollCooldownTicks: 0,
    grabLockTicks: 0,
    dropGraceTicks: 0,
    edgeX: 0,
    edgeY: 0,
    pathX0: 0,
    pathY0: 0,
    pathX1: 0,
    pathY1: 0,
    hp: GameConfig.health.baseHp,
    shield: GameConfig.health.baseShield,
    invulnTicks: 0,
    ticksSinceHit: Ticks.shieldDelay,
    fireCooldownTicks: 0,
    heat: 0,
    ventTicks: 0,
    safeX: x,
    safeY: y,
    pendingSafeX: x,
    pendingSafeY: y,
    pendingSafeTick: -1,
  };
}

/** Step 1 of the tick order: input edges, timers, and the jump and roll buffers. */
export function applyIntents(player: PlayerState, frame: InputFrame): void {
  player.prevHeld = player.held;
  player.held = frame.held;
  if (player.rollCooldownTicks > 0) player.rollCooldownTicks -= 1;
  if (player.invulnTicks > 0) player.invulnTicks -= 1;
  if (player.controlLockTicks > 0) player.controlLockTicks -= 1;
  if (player.dropGraceTicks > 0) player.dropGraceTicks -= 1;
  if (player.grabLockTicks > 0) player.grabLockTicks -= 1;
  if (isPressed(player, Button.Jump)) player.jumpBufferTicks = Ticks.jumpBuffer;
  else if (player.jumpBufferTicks > 0) player.jumpBufferTicks -= 1;
  if (isPressed(player, Button.Roll)) player.rollBufferTicks = Ticks.jumpBuffer;
  else if (player.rollBufferTicks > 0) player.rollBufferTicks -= 1;
}

/** Moves `value` toward `target` by at most `maxDelta`. NaN passes through so the N11 assertion sees it. */
export function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  if (value > target) return Math.max(value - maxDelta, target);
  return value;
}

/** Feet reached the ground from the air: a clean landing, a hard one (0.5 s down), or a deadly fall. */
function landFromAir(player: PlayerState, feetY: number, platform: number, ctx: PlayerContext): void {
  const impact = player.vy;
  player.y = feetY;
  player.vy = 0;
  player.grounded = true;
  player.groundPlatform = platform;
  player.airTicks = 0;
  player.coyoteAvailable = true;
  player.groundGradient = findSupport(ctx.world, player.x, feetY, false, bodySize(player)).gradient;
  const hard = impact >= LandingSpeeds.hard;
  ctx.events.push({ type: 'landed', playerId: player.id, tick: ctx.tick, hard });
  const invulnerable = ctx.state.setup.assists?.invulnerable === true;
  if (impact >= LandingSpeeds.death && !invulnerable) {
    killPlayer(player, 'fall', ctx.events, ctx.tick);
    return;
  }
  if (hard) {
    setMode(player, 'hardLanding');
  } else {
    setMode(player, 'ground');
  }
}

/** The fixed jump (same apex on every planet); jumping off a moving platform inherits its velocity. */
function takeOff(player: PlayerState, ctx: PlayerContext): void {
  if (player.crouching) {
    if (roomFor(ctx.world, player.x, player.y) !== false) return; // no room to stand up and jump
    player.crouching = false;
  }
  let inheritX = 0;
  let inheritY = 0;
  const platform = player.grounded ? ctx.world.platforms[player.groundPlatform] : undefined;
  if (platform) {
    // Capped at 300 u/s (spec 4.1).
    const v = platformVelocity(platform);
    const speed = Math.sqrt(v.vx * v.vx + v.vy * v.vy);
    const scale = speed > P.platformInheritCapUps ? P.platformInheritCapUps / speed : 1;
    inheritX = v.vx * scale;
    inheritY = v.vy * scale;
  }
  const fromGround = player.grounded;
  const airTicks = player.airTicks;
  player.vx += inheritX;
  leaveGround(player, false);
  if (!fromGround) player.airTicks = airTicks; // a coyote jump keeps counting air time
  player.vy = -jumpVelocity(ctx.planet.gravity) + inheritY;
  player.jumpBufferTicks = 0;
  setMode(player, 'air');
  ctx.events.push({ type: 'jumped', playerId: player.id, tick: ctx.tick });
}

function uphill(gradient: number, dir: number): boolean {
  return gradient * dir < 0;
}

/** Walk, run, crouch-walk and skid on the ground; slopes slow the climb. */
function groundControl(player: PlayerState, intent: Intent, ice: boolean, ctx: PlayerContext): void {
  if (player.controlLockTicks > 0) return;
  const iceFx = ice ? GameConfig.environment.ice : null;
  const dir = intent.dir;
  if (
    player.skidTicks === 0 &&
    dir !== 0 &&
    !player.crouching &&
    player.vx * dir < 0 &&
    Math.abs(player.vx) >= P.skid.minSpeedUps
  ) {
    player.skidTicks = Ticks.skid;
    ctx.events.push({ type: 'skidded', playerId: player.id, tick: ctx.tick });
  }
  if (player.skidTicks > 0) {
    // Reversing at speed: brake hard, still facing the old way, then turn.
    player.skidTicks -= 1;
    player.vx = approach(player.vx, 0, P.skid.decelUps2 * (iceFx?.decelFactor ?? 1) * DT);
    if (player.vx === 0) player.skidTicks = 0;
    return;
  }
  let max = player.crouching ? P.crouchSpeedUps : intent.run ? P.runSpeedUps : P.walkSpeedUps;
  if (dir !== 0 && uphill(player.groundGradient, dir)) {
    max *= Math.abs(player.groundGradient) >= 1 ? P.uphillFactor.steep : P.uphillFactor.gentle;
  }
  const target = dir * max;
  const speedingUp =
    dir !== 0 && (target > 0 ? player.vx >= 0 && target > player.vx : player.vx <= 0 && target < player.vx);
  const rate = speedingUp
    ? P.groundAccelUps2 * (iceFx?.accelFactor ?? 1)
    : P.groundDecelUps2 * (iceFx?.decelFactor ?? 1);
  player.vx = approach(player.vx, target, rate * DT);
  if (dir !== 0) player.facing = dir;
}

/** Air steering: up to ±35% of run speed around the take-off speed; no input keeps the momentum. */
function airControl(player: PlayerState, intent: Intent): void {
  if (player.controlLockTicks > 0 || intent.dir === 0) return;
  const steer = P.airSteerFraction * P.runSpeedUps;
  const limit = Math.max(P.runSpeedUps, Math.abs(player.airBaseVx));
  const target = Math.max(-limit, Math.min(limit, player.airBaseVx + intent.dir * steer));
  player.vx = approach(player.vx, target, P.airAccelUps2 * DT);
  if (player.vx * intent.dir >= 0) player.facing = intent.dir;
}

/**
 * Keeps a grounded body on the ground after a horizontal move: the surface under it, a ramp or small
 * step below it (snap-down), or nothing (walked off an edge: coyote time starts). Returns whether it is
 * still grounded.
 */
function followGround(player: PlayerState, ctx: PlayerContext): boolean {
  const world = ctx.world;
  const ignoreOneWay = player.dropGraceTicks > 0;
  const size = bodySize(player);
  let support = findSupport(world, player.x, player.y, ignoreOneWay, size);
  if (!support.any) {
    const snap = snapDown(world, player.x, player.y, P.snapDownU, ignoreOneWay, size);
    if (!snap) return false;
    player.y = snap.y;
    support = findSupport(world, player.x, player.y, ignoreOneWay, size);
    if (!support.any) return false;
  }
  player.y = support.y;
  player.groundPlatform = support.platform;
  player.groundGradient = support.gradient;
  return true;
}

function startRoll(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  const dir = intent.dir !== 0 ? intent.dir : player.facing;
  player.rollDir = dir;
  player.facing = dir;
  player.rollBufferTicks = 0;
  player.skidTicks = 0;
  player.crouching = false;
  setMode(player, 'roll');
  ctx.events.push({ type: 'rolled', playerId: player.id, tick: ctx.tick });
}

/**
 * 0.40 s, 190 u along the ground at constant speed with the 48 u collider. Ends early against a wall,
 * becomes a fall off an edge, and stretches on while there is no room to crouch or stand up.
 */
function stepRoll(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  const world = ctx.world;
  player.modeTicks += 1;
  player.vx = player.rollDir * ROLL_SPEED_UPS;
  const size = bodySize(player);
  const mx = moveX(world, player.x, player.y, player.vx * DT, { stepUpU: P.stepUpGroundU, size });
  player.x = mx.x;
  player.y = mx.y;
  if (!followGround(player, ctx)) {
    // Rolled off an edge: up into the fall (crouched if there is only room for that).
    const crouch = roomFor(world, player.x, player.y);
    player.crouching = crouch !== false;
    player.vx = player.rollDir * Math.min(Math.abs(player.vx), P.runSpeedUps);
    leaveGround(player, true);
    player.rollCooldownTicks = Ticks.rollCooldown;
    setMode(player, 'air');
    return;
  }
  if (!mx.blocked && player.modeTicks < Ticks.roll) return;
  const crouch = roomFor(world, player.x, player.y);
  if (crouch === null) {
    // No room to get up (a gap under 56 u): keep rolling until there is.
    if (mx.blocked) player.vx = 0;
    player.modeTicks = Ticks.roll;
    return;
  }
  player.crouching = crouch;
  player.rollCooldownTicks = Ticks.rollCooldown;
  player.vx = mx.blocked ? 0 : player.rollDir * (intent.dir === player.rollDir ? P.walkSpeedUps : 0);
  setMode(player, 'ground');
}

/** 0.5 s down after a long fall: no control, the slide stops, the ground is still followed. */
function stepHardLanding(player: PlayerState, ctx: PlayerContext): void {
  player.modeTicks += 1;
  player.vx = approach(player.vx, 0, P.groundDecelUps2 * DT);
  const mx = moveX(ctx.world, player.x, player.y, player.vx * DT, {
    stepUpU: P.stepUpGroundU,
    size: bodySize(player),
  });
  player.x = mx.x;
  player.y = mx.y;
  if (mx.blocked) player.vx = 0;
  if (!followGround(player, ctx)) {
    leaveGround(player, true);
    setMode(player, 'air');
    return;
  }
  if (player.modeTicks >= Ticks.hardLanding) setMode(player, 'ground');
}

/** Down held crouches; letting go stands up again where there is room. */
function updateCrouch(player: PlayerState, down: boolean, ctx: PlayerContext): void {
  if (down) {
    player.crouching = true;
    return;
  }
  if (player.crouching && roomFor(ctx.world, player.x, player.y) === false) player.crouching = false;
}

/** Ground and air: actions first (ladders, drop-through, roll, jump), then X, then Y, then grabs. */
function stepFree(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  const world = ctx.world;
  let ice = false;

  if (player.grounded) {
    if (enterLadderFromGround(player, intent, ctx)) return;
    const support = findSupport(world, player.x, player.y, player.dropGraceTicks > 0, bodySize(player));
    ice = support.ice;
    if (intent.down && isPressed(player, Button.Jump) && support.any && !support.solid) {
      leaveGround(player, false);
      player.dropGraceTicks = Ticks.dropThroughGrace;
      player.grabLockTicks = dropRegrabTicks(ctx.planet.gravity);
      player.jumpBufferTicks = 0;
      ctx.events.push({ type: 'droppedThrough', playerId: player.id, tick: ctx.tick });
    } else if (player.rollBufferTicks > 0 && player.rollCooldownTicks === 0) {
      startRoll(player, intent, ctx);
      stepRoll(player, intent, ctx);
      return;
    } else if (player.jumpBufferTicks > 0) {
      takeOff(player, ctx);
    }
  } else if (player.jumpBufferTicks > 0 && player.coyoteAvailable && player.airTicks <= Ticks.coyote) {
    takeOff(player, ctx);
  }

  if (player.grounded) updateCrouch(player, intent.down, ctx);
  else if (player.crouching && roomFor(world, player.x, player.y) === false) player.crouching = false;

  // X: control, integrate, resolve (step-ups on the ground, small lips in the air); a wall may vault.
  if (player.grounded) groundControl(player, intent, ice, ctx);
  else airControl(player, intent);
  const size = bodySize(player);
  const mx = moveX(world, player.x, player.y, player.vx * DT, {
    stepUpU: player.grounded ? P.stepUpGroundU : P.stepUpAirU,
    size,
  });
  player.x = mx.x;
  player.y = mx.y;
  if (mx.blocked) {
    if (player.grounded && tryVault(player, intent, ctx)) return;
    player.vx = 0;
    player.skidTicks = 0;
  }

  // Y: follow the ground (walking off an edge starts coyote time), or fall and land.
  if (player.grounded && !followGround(player, ctx)) leaveGround(player, true);
  if (!player.grounded) {
    const g = (player.vy < 0 ? P.gravityRiseUps2 : P.gravityFallUps2) * ctx.planet.gravity;
    player.vy = Math.min(player.vy + g * DT, P.terminalFallUps);
    const my = moveY(world, player.x, player.y, player.vy * DT, {
      ignoreOneWay: player.dropGraceTicks > 0, // set this tick by a drop-through
      cornerCorrection: player.vy < 0,
      preferDir: player.facing,
      size,
    });
    player.x = my.x;
    if (my.landed) {
      landFromAir(player, my.y, my.platform, ctx);
      return;
    }
    const prevY = player.y;
    player.y = my.y;
    if (my.bonked) player.vy = 0;
    player.airTicks += 1;
    if (tryGrab(player, prevY, intent, ctx)) return;
    if (grabLadderInAir(player, intent, ctx)) return;
  }
  player.mode = player.grounded ? 'ground' : 'air';
}

/** Step 3 of the tick order: the state machine, then X, then Y. */
export function movePlayer(player: PlayerState, frame: InputFrame, ctx: PlayerContext): void {
  if (player.mode === 'hazardRespawn' || player.mode === 'dead') {
    const run = ctx.state.run;
    stepTimedRespawn(player, ctx.world, { x: run.respawnX, y: run.respawnY }, ctx.events, ctx.tick);
    return;
  }
  const intent = readIntent(frame);
  switch (player.mode) {
    case 'climbUp':
    case 'vault':
      stepPath(player, intent, ctx);
      return;
    case 'hang':
    case 'hangBar':
      stepHang(player, intent, ctx);
      return;
    case 'ladder':
      stepLadder(player, intent, ctx);
      return;
    case 'roll':
      stepRoll(player, intent, ctx);
      return;
    case 'hardLanding':
      stepHardLanding(player, ctx);
      return;
    default:
      stepFree(player, intent, ctx);
  }
}
