import {
  boxFree,
  CROUCH_SIZE,
  findSupport,
  moveX,
  moveY,
  PLAYER_SIZE,
  snapDown,
  type CollisionWorld,
} from '../Collision';
import type { EntityId } from '../EntityIds';
import { DT, GameConfig, jumpVelocity, LandingSpeeds, Ticks } from '../GameConfig';
import { Button, type InputFrame } from '../InputTypes';
import { platformVelocity } from '../MovingPlatforms';
import type { PlayerState } from '../SimulationTypes';
import { killPlayer, stepTimedRespawn } from './Hazards';
import { enterLadderFromGround, grabLadderInAir, stepLadder } from './Ladders';
import {
  dropRegrabTicks,
  stepHang,
  stepLowerHang,
  stepPath,
  tryGrab,
  tryLowerHang,
  tryVault,
} from './Ledges';
import {
  bodySize,
  fits,
  isPressed,
  leaveGround,
  paceCap,
  readIntent,
  roomFor,
  setMode,
  type Intent,
  type PlayerContext,
} from './PlayerBody';
import { coverAhead, movementZonesAt } from './Zones';

export type { PlayerContext } from './PlayerBody';

/**
 * Kes's state machine and movement (GAME_DESIGN §3.1, replacing spec section 4.1). Per tick:
 * `applyIntents` (edges, timers, buffers) runs before kinematics; `movePlayer` runs after them and
 * integrates X, then Y (N1). Velocity is integrated before position (semi-implicit Euler). Grounded
 * movement tiptoes, walks or runs by the stick's distance, skids and follows slopes; the jump is a fixed
 * arc with a little air steering and an air brake; landings are clean, hard, or deadly by impact speed.
 *
 * Like Inside (Step 4e part 2), Kes crouches, crawls, slides, sneaks, wades, slips and ducks behind cover
 * by himself: low gaps, level zones and cover decide, never an input. Down drops through a thin floor,
 * lowers him over an edge into a hang, climbs down and lets go. Ledges, vaults and ladders live in their
 * own modules; zones and cover in `Zones`.
 */

const P = GameConfig.player;
const S = P.slide;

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
    sneaking: false,
    wading: false,
    slipping: false,
    ducking: false,
    tucked: false,
    releaseDownFirst: false,
    skidTicks: 0,
    slideDir: 1,
    grabLockTicks: 0,
    dropGraceTicks: 0,
    edgeX: 0,
    edgeY: 0,
    pathX0: 0,
    pathY0: 0,
    pathX1: 0,
    pathY1: 0,
    safeX: x,
    safeY: y,
    pendingSafeX: x,
    pendingSafeY: y,
    pendingSafeTick: -1,
  };
}

/** Step 1 of the tick order: input edges, timers, and the jump buffer. */
export function applyIntents(player: PlayerState, frame: InputFrame): void {
  player.prevHeld = player.held;
  player.held = frame.held;
  if (player.dropGraceTicks > 0) player.dropGraceTicks -= 1;
  if (player.grabLockTicks > 0) player.grabLockTicks -= 1;
  if (isPressed(player, Button.Jump)) player.jumpBufferTicks = Ticks.jumpBuffer;
  else if (player.jumpBufferTicks > 0) player.jumpBufferTicks -= 1;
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

/**
 * Tiptoe, walk, run (the stick's pace), crawl, sneak, wade and skid on the ground; slopes slow the climb.
 */
function groundControl(player: PlayerState, intent: Intent, ice: boolean, ctx: PlayerContext): void {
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
  let max = paceCap(player, intent.pace);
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

/**
 * Slipping down a slope in a slip zone: Kes slides downhill by himself; pushing uphill digs his heels in,
 * pushing downhill speeds him up. He faces downhill.
 */
function slipControl(player: PlayerState, intent: Intent): void {
  const down: -1 | 1 = player.groundGradient > 0 ? 1 : -1;
  const L = P.slip;
  let speed = Math.abs(player.groundGradient) >= 1 ? L.steepUps : L.gentleUps;
  if (intent.dir === -down) speed *= L.digInFactor;
  else if (intent.dir === down) speed *= L.pushFactor;
  player.vx = approach(player.vx, down * speed, L.accelUps2 * DT);
  player.facing = down;
  player.skidTicks = 0;
}

/**
 * Air steering: up to ±35% of run speed around the take-off speed; pushing against the take-off direction
 * brakes by up to 50% (the air brake); no input keeps the momentum.
 */
function airControl(player: PlayerState, intent: Intent): void {
  if (intent.dir === 0) return;
  const braking = player.airBaseVx * intent.dir < 0;
  const steer = (braking ? P.airBrakeFraction : P.airSteerFraction) * P.runSpeedUps;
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

/**
 * A gap ahead that only a crouch fits (a tunnel, a pipe or wire at head height): standing `distanceU`
 * further on would hit something, crouching there would not, and the crouched way there is free.
 */
export function lowGapAhead(
  world: CollisionWorld,
  x: number,
  feetY: number,
  dir: -1 | 1,
  distanceU: number,
): boolean {
  const nx = x + dir * distanceU;
  if (fits(world, nx, feetY, PLAYER_SIZE) || !fits(world, nx, feetY, CROUCH_SIZE)) return false;
  const hw = CROUCH_SIZE.halfW;
  return boxFree(world, Math.min(x, nx) - hw, feetY - CROUCH_SIZE.height, Math.max(x, nx) + hw, feetY);
}

/** A run at a low gap starts the slide this far ahead of it (about four ticks at a run). */
const SLIDE_LOOK_U = 24;
/** A walk at a low gap crouches this far ahead of it, so he is crouched as he reaches it. */
const CROUCH_LOOK_U = 8;

/**
 * Inside's automatic crawl and slide (Step 4e part 2): moving toward a gap only a crouch fits, Kes slides
 * into it when he runs at it (returns true: the slide took the tick), otherwise crouches to crawl in.
 */
function enterLowGap(player: PlayerState, intent: Intent, ctx: PlayerContext): boolean {
  if (player.crouching || intent.dir === 0 || player.slipping) return false;
  const dir = intent.dir;
  const world = ctx.world;
  const fast = player.vx * dir >= S.minSpeedUps && player.skidTicks === 0;
  if (fast && lowGapAhead(world, player.x, player.y, dir, SLIDE_LOOK_U)) {
    startSlide(player, ctx);
    stepSlide(player, intent, ctx);
    return true;
  }
  const reach = Math.abs(player.vx) * DT + CROUCH_LOOK_U;
  if (lowGapAhead(world, player.x, player.y, dir, reach)) player.crouching = true;
  return false;
}

function startSlide(player: PlayerState, ctx: PlayerContext): void {
  const dir: 1 | -1 = player.vx > 0 ? 1 : -1;
  player.slideDir = dir;
  player.facing = dir;
  player.skidTicks = 0;
  player.crouching = false;
  setMode(player, 'slide');
  ctx.events.push({ type: 'slid', playerId: player.id, tick: ctx.tick });
}

/** Slide speed on tick `n` (1-based): eases linearly from `startUps` to `endUps`. */
export function slideSpeed(n: number): number {
  const t = Math.min(1, Math.max(0, (n - 1) / Math.max(1, Ticks.slide - 1)));
  return S.startUps + (S.endUps - S.startUps) * t;
}

/**
 * 0.45 s, about 200 u along the ground with the 48 u collider, then crouched. Ends early against a wall,
 * becomes a fall off an edge, and carries on while there is no room to crouch.
 */
function stepSlide(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  const world = ctx.world;
  player.modeTicks += 1;
  player.vx = player.slideDir * slideSpeed(player.modeTicks);
  const size = bodySize(player);
  const mx = moveX(world, player.x, player.y, player.vx * DT, { stepUpU: P.stepUpGroundU, size });
  player.x = mx.x;
  player.y = mx.y;
  if (!followGround(player, ctx)) {
    // Slid off an edge: into the fall (crouched if there is only room for that).
    const crouch = roomFor(world, player.x, player.y);
    player.crouching = crouch !== false;
    player.vx = player.slideDir * Math.min(Math.abs(player.vx), P.runSpeedUps);
    leaveGround(player, true);
    setMode(player, 'air');
    return;
  }
  if (!mx.blocked && player.modeTicks < Ticks.slide) return;
  if (roomFor(world, player.x, player.y) === null) {
    // No room to crouch (a gap under 56 u): keep sliding until there is.
    if (mx.blocked) player.vx = 0;
    player.modeTicks = Ticks.slide;
    return;
  }
  player.crouching = true;
  const crawl = intent.dir === player.slideDir ? Math.min(intent.pace, P.crouchSpeedUps) : 0;
  player.vx = mx.blocked ? 0 : player.slideDir * crawl;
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

/**
 * Where Kes stands decides his stance (no crouch input since Step 4e part 2): the zones' flags, ducking
 * behind low cover when stopped in a sneak zone (Grab tucks him in lower), and standing up again wherever
 * there is room after a crawl.
 */
function updateStance(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  const world = ctx.world;
  if (!player.grounded) {
    player.sneaking = false;
    player.wading = false;
    player.slipping = false;
    player.ducking = false;
    player.tucked = false;
    if (player.crouching && roomFor(world, player.x, player.y) === false) player.crouching = false;
    return;
  }
  const zones = movementZonesAt(world.level, player.x, player.y);
  player.sneaking = zones.sneak;
  player.wading = zones.wade;
  player.slipping = zones.slip && player.groundGradient !== 0 && player.groundPlatform === -1;
  const room = roomFor(world, player.x, player.y);
  const stopped = intent.dir === 0 && Math.abs(player.vx) < 1;
  const duck = zones.sneak && stopped && room !== null && coverAhead(world.level, player);
  player.ducking = duck;
  player.tucked = duck && intent.grab;
  // Ducking, or a spot only a crouch fits, crouches him; anywhere with room he stands up again.
  if (duck || room === true) player.crouching = true;
  else if (room === false) player.crouching = false;
}

/**
 * Ground and air: actions first (ladders, drop-through, a lower over an edge, jump), then the stance, then
 * X (a low gap ahead crouches or slides), then Y, then grabs.
 */
function stepFree(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  const world = ctx.world;
  let ice = false;

  if (player.grounded) {
    if (enterLadderFromGround(player, intent, ctx)) return;
    const support = findSupport(world, player.x, player.y, player.dropGraceTicks > 0, bodySize(player));
    ice = support.ice;
    if (intent.down && support.any && !support.solid) {
      // Down alone drops through a thin floor (our addition; Inside has none).
      leaveGround(player, false);
      player.dropGraceTicks = Ticks.dropThroughGrace;
      player.grabLockTicks = dropRegrabTicks(ctx.planet.gravity);
      player.jumpBufferTicks = 0;
      ctx.events.push({ type: 'droppedThrough', playerId: player.id, tick: ctx.tick });
    } else if (intent.down && !player.releaseDownFirst && tryLowerHang(player, ctx)) {
      return;
    } else if (player.jumpBufferTicks > 0) {
      takeOff(player, ctx);
    }
  } else if (player.jumpBufferTicks > 0 && player.coyoteAvailable && player.airTicks <= Ticks.coyote) {
    takeOff(player, ctx);
  }
  if (!intent.down) player.releaseDownFirst = false;

  updateStance(player, intent, ctx);

  // X: control, integrate, resolve (step-ups on the ground, small lips in the air); a low gap ahead crouches
  // or slides, a wall may vault.
  if (player.grounded) {
    if (enterLowGap(player, intent, ctx)) return;
    if (player.slipping) slipControl(player, intent);
    else groundControl(player, intent, ice, ctx);
  } else airControl(player, intent);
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
    case 'slide':
      stepSlide(player, intent, ctx);
      return;
    case 'lowerHang':
      stepLowerHang(player, ctx);
      return;
    case 'hardLanding':
      stepHardLanding(player, ctx);
      return;
    default:
      stepFree(player, intent, ctx);
  }
}
