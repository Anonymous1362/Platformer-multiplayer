import { GameConfig, Ticks } from '../GameConfig';
import { HAZARD_FLAGS, TileFlag, type Level } from '../level/LevelTypes';
import { overlapsSolid, PLAYER_SIZE, tileFlags, type CollisionWorld, type Support } from '../Collision';
import type { Assists, DeathCause, HazardCause, PlayerState, SimulationEvent } from '../SimulationTypes';
import { bodySize } from './PlayerBody';

/** The rules a lethal touch needs: the run's assists (spec 3.4). */
export interface DeathRules {
  readonly assists: Assists;
}

/**
 * One-hit deaths (GAME_DESIGN §4.5): anything that harms Kes kills him, and he is back at the checkpoint
 * in under 1.5 s. No HP, shield or healing. Safe ground is kept for the assists: with invulnerability or
 * "hazards don't kill", a hazard sends Kes back to safe ground instead.
 */

const TILE = GameConfig.world.tileSizeU;
const HURT = GameConfig.player.hurtboxU;
const CLEARANCE_U = GameConfig.hazard.safeGroundClearanceTiles * TILE;

interface HurtBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Hurtbox: smaller than the collider and the sprite (M5), bottom-center anchored like the collider. Crouching
 * and sliding lower it with the collider, so low cover shields a crouching Kes (GAME_DESIGN §3.1).
 */
export function hurtBox(player: Pick<PlayerState, 'x' | 'y' | 'mode' | 'crouching'>): HurtBox {
  const height = HURT.height - (PLAYER_SIZE.height - bodySize(player).height);
  return {
    left: player.x - HURT.width / 2,
    top: player.y - height,
    right: player.x + HURT.width / 2,
    bottom: player.y,
  };
}

function tileHazard(level: Level, box: HurtBox): HazardCause | null {
  const c0 = Math.floor(box.left / TILE);
  const c1 = Math.ceil(box.right / TILE) - 1;
  const r0 = Math.max(0, Math.floor(box.top / TILE));
  const r1 = Math.min(level.heightTiles - 1, Math.ceil(box.bottom / TILE) - 1);
  for (let row = r0; row <= r1; row += 1) {
    for (let col = c0; col <= c1; col += 1) {
      const flags = tileFlags(level, col, row);
      if ((flags & TileFlag.Lava) !== 0) return 'lava';
      if ((flags & TileFlag.Spikes) !== 0) return 'spikes';
    }
  }
  return null;
}

function boxInZone(box: HurtBox, zone: { x: number; y: number; w: number; h: number }): boolean {
  return box.left < zone.x + zone.w && box.right > zone.x && box.top < zone.y + zone.h && box.bottom > zone.y;
}

/** What hurts the player right now, if anything: hazard tiles, kill planes, or falling out of the level. */
export function hazardAt(level: Level, player: PlayerState): HazardCause | null {
  const box = hurtBox(player);
  const tile = tileHazard(level, box);
  if (tile) return tile;
  if (box.top >= level.heightTiles * TILE) return 'pit';
  for (const zone of level.zones) if (zone.type === 'kill_plane' && boxInZone(box, zone)) return 'pit';
  return null;
}

/** Safe ground: static solid ground, no hazard within two tiles, outside `no_safe_ground` zones. */
export function isSafeGround(level: Level, player: PlayerState, support: Support): boolean {
  if (!support.solid || support.platform !== -1) return false;
  const box = hurtBox(player);
  const wide: HurtBox = {
    left: box.left - CLEARANCE_U,
    top: box.top - CLEARANCE_U,
    right: box.right + CLEARANCE_U,
    bottom: box.bottom + CLEARANCE_U,
  };
  const c0 = Math.floor(wide.left / TILE);
  const c1 = Math.ceil(wide.right / TILE) - 1;
  const r0 = Math.max(0, Math.floor(wide.top / TILE));
  const r1 = Math.min(level.heightTiles - 1, Math.ceil(wide.bottom / TILE) - 1);
  for (let row = r0; row <= r1; row += 1) {
    for (let col = c0; col <= c1; col += 1)
      if ((tileFlags(level, col, row) & HAZARD_FLAGS) !== 0) return false;
  }
  for (const zone of level.zones) if (zone.type === 'no_safe_ground' && boxInZone(box, zone)) return false;
  return true;
}

/**
 * Samples safe ground. The respawn point is always a sample at least `safeGroundMinAge` old, so a
 * player who stepped onto ground right before a hazard is not dropped back into the same trap.
 */
export function recordSafeGround(player: PlayerState, tick: number): void {
  if (player.pendingSafeTick < 0) {
    player.pendingSafeX = player.x;
    player.pendingSafeY = player.y;
    player.pendingSafeTick = tick;
  } else if (tick - player.pendingSafeTick >= Ticks.safeGroundMinAge) {
    player.safeX = player.pendingSafeX;
    player.safeY = player.pendingSafeY;
    player.pendingSafeX = player.x;
    player.pendingSafeY = player.y;
    player.pendingSafeTick = tick;
  }
}

/**
 * The newest safe-ground sample that is old enough and free right now (a moving platform may be in
 * the way), falling back to the older sample and finally the level spawn.
 */
function respawnPoint(player: PlayerState, world: CollisionWorld, tick: number): { x: number; y: number } {
  const candidates: { x: number; y: number }[] = [];
  if (player.pendingSafeTick >= 0 && tick - player.pendingSafeTick >= Ticks.safeGroundMinAge)
    candidates.push({ x: player.pendingSafeX, y: player.pendingSafeY });
  candidates.push({ x: player.safeX, y: player.safeY });
  for (const c of candidates) if (!overlapsSolid(world, c.x, c.y)) return c;
  return world.level.spawn;
}

function freeze(player: PlayerState): void {
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;
  player.groundPlatform = -1;
  player.groundGradient = 0;
  player.jumpBufferTicks = 0;
  player.skidTicks = 0;
  player.modeTicks = 0;
}

/** Death (GAME_DESIGN §4.4): the death sequence, then back at the checkpoint. */
export function killPlayer(
  player: PlayerState,
  cause: DeathCause,
  events: SimulationEvent[],
  tick: number,
): void {
  freeze(player);
  player.mode = 'dead';
  events.push({ type: 'died', playerId: player.id, tick, cause });
}

/**
 * Hazard contact or a crush kills Kes. The invulnerability and "hazards don't kill" assists spare him:
 * he fades back to safe ground instead.
 */
export function hitHazard(
  player: PlayerState,
  cause: HazardCause,
  rules: DeathRules,
  events: SimulationEvent[],
  tick: number,
): void {
  const spared = rules.assists.invulnerable || rules.assists.hazardNoDamage;
  events.push({ type: 'hazardHit', playerId: player.id, tick, cause, lethal: !spared });
  if (!spared) {
    killPlayer(player, 'hazard', events, tick);
    return;
  }
  freeze(player);
  player.mode = 'hazardRespawn';
}

/** A creature catches Kes: death, unless the invulnerability assist is on. Returns whether he died. */
export function catchPlayer(
  player: PlayerState,
  rules: DeathRules,
  events: SimulationEvent[],
  tick: number,
): boolean {
  if (rules.assists.invulnerable) return false;
  killPlayer(player, 'enemy', events, tick);
  return true;
}

function placeOnGround(player: PlayerState, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
  player.grounded = true;
  player.groundPlatform = -1;
  player.airTicks = 0;
  player.coyoteAvailable = true;
  player.airBaseVx = 0;
  player.crouching = false;
  player.sneaking = false;
  player.wading = false;
  player.slipping = false;
  player.ducking = false;
  player.tucked = false;
  player.releaseDownFirst = false;
  player.dropGraceTicks = 0;
  player.grabLockTicks = 0;
}

/**
 * Advances `hazardRespawn` and `dead`. Hazard respawn: fade out, move to safe ground at the midpoint,
 * fade in, control returns at the end. Death: the sequence, then a full restore at `checkpoint` (the
 * active checkpoint, or the level spawn); the world-level reset follows the `respawned` event.
 */
export function stepTimedRespawn(
  player: PlayerState,
  world: CollisionWorld,
  checkpoint: { readonly x: number; readonly y: number },
  events: SimulationEvent[],
  tick: number,
): void {
  player.modeTicks += 1;
  if (player.mode === 'hazardRespawn') {
    if (player.modeTicks === Math.ceil(Ticks.hazardRespawn / 2)) {
      const point = respawnPoint(player, world, tick);
      placeOnGround(player, point.x, point.y);
    }
    if (player.modeTicks >= Ticks.hazardRespawn) {
      player.mode = 'ground';
      player.modeTicks = 0;
      events.push({ type: 'respawned', playerId: player.id, tick, fromDeath: false });
    }
  } else if (player.mode === 'dead' && player.modeTicks >= Ticks.deathSequence) {
    placeOnGround(player, checkpoint.x, checkpoint.y);
    player.safeX = checkpoint.x;
    player.safeY = checkpoint.y;
    player.pendingSafeTick = -1;
    player.mode = 'ground';
    player.modeTicks = 0;
    events.push({ type: 'respawned', playerId: player.id, tick, fromDeath: true });
  }
}
