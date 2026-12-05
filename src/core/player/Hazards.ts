import { GameConfig, Ticks } from '../GameConfig';
import { HAZARD_FLAGS, TileFlag, type Level } from '../level/LevelTypes';
import { overlapsSolid, PLAYER_SIZE, tileFlags, type CollisionWorld, type Support } from '../Collision';
import type { DifficultyId } from '../Ids';
import type { Assists, DeathCause, HazardCause, PlayerState, SimulationEvent } from '../SimulationTypes';
import { bodySize } from './PlayerBody';

/** The rules a damage call needs: difficulty scaling and the run's assists (spec 3.4). */
export interface DamageRules {
  readonly difficulty: DifficultyId;
  readonly assists: Assists;
}

/**
 * Hazards, damage, safe ground, and respawn (spec section 4.3). Hazard contact always sends the player
 * back to safe ground; damage is skipped while invulnerable, so a respawn can never chain into a loop.
 */

const TILE = GameConfig.world.tileSizeU;
const H = GameConfig.health;
const HURT = GameConfig.player.hurtboxU;
const CLEARANCE_U = GameConfig.hazard.safeGroundClearanceTiles * TILE;
/** Keeps counters inside the u32 range the state hash writes. */
const COUNTER_CAP = 1_000_000;

interface HurtBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Hurtbox: smaller than the collider and the sprite (M5), bottom-center anchored like the collider. Crouching
 * and rolling lower it with the collider, so low cover shields a crouching Kes (GAME_DESIGN §3.1).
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

/** Damage taken, scaled by the difficulty's integer percentage (spec 3.4) and rounded. */
export function scaledDamage(amount: number, difficulty: DifficultyId): number {
  return Math.round((amount * GameConfig.difficulty[difficulty].damageTakenPct) / 100);
}

/**
 * A roll dodges attacks and bolts between 0.06 and 0.30 s (GAME_DESIGN §3.1); never traps, falls or kill
 * volumes, so hazards ignore it.
 */
export function isDodging(player: Pick<PlayerState, 'mode' | 'modeTicks'>): boolean {
  return (
    player.mode === 'roll' &&
    player.modeTicks >= Ticks.rollIframesFrom &&
    player.modeTicks <= Ticks.rollIframesTo
  );
}

/** Shield first, then HP (spec 4.3). Returns the damage actually dealt. */
export function applyDamage(player: PlayerState, amount: number): number {
  if (amount <= 0 || player.invulnTicks > 0) return 0;
  const toShield = Math.min(player.shield, amount);
  player.shield -= toShield;
  player.hp = Math.max(0, player.hp - (amount - toShield));
  player.invulnTicks = Ticks.hurtInvuln;
  player.ticksSinceHit = 0;
  return amount;
}

function freeze(player: PlayerState): void {
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;
  player.groundPlatform = -1;
  player.groundGradient = 0;
  player.jumpBufferTicks = 0;
  player.rollBufferTicks = 0;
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
 * Hazard contact or a crush: damage (unless invulnerable, or with the "hazard respawn without damage"
 * or invulnerability assist), then the fade-and-respawn sequence or death.
 */
export function hitHazard(
  player: PlayerState,
  cause: HazardCause,
  rules: DamageRules,
  events: SimulationEvent[],
  tick: number,
): void {
  const spared = rules.assists.invulnerable || rules.assists.hazardNoDamage;
  const damage = spared ? 0 : applyDamage(player, scaledDamage(GameConfig.hazard.damage, rules.difficulty));
  events.push({ type: 'hazardHit', playerId: player.id, tick, cause, damage });
  if (player.hp <= 0) {
    killPlayer(player, 'hazard', events, tick);
    return;
  }
  freeze(player);
  player.mode = 'hazardRespawn';
}

/**
 * An enemy hit (spec 4.3): difficulty-scaled damage, shield first, then knockback away from the
 * source (280 u/s, vy -320) with a short control lock; a hit knocks Kes off a ledge or ladder, while a
 * roll carries on. Ignored while invulnerable or dodging in a roll. Returns whether damage landed.
 */
export function hurtPlayer(
  player: PlayerState,
  amount: number,
  sourceX: number,
  rules: DamageRules,
  events: SimulationEvent[],
  tick: number,
): boolean {
  if (rules.assists.invulnerable || isDodging(player)) return false;
  const dealt = applyDamage(player, scaledDamage(amount, rules.difficulty));
  if (dealt === 0) return false;
  events.push({ type: 'playerHurt', playerId: player.id, tick, damage: dealt, sourceX });
  if (player.hp <= 0) {
    killPlayer(player, 'enemy', events, tick);
    return true;
  }
  if (player.mode === 'roll') return true;
  const away: 1 | -1 = player.x > sourceX ? 1 : player.x < sourceX ? -1 : player.facing === 1 ? -1 : 1;
  const k = GameConfig.combat.knockback;
  player.vx = away * k.vxUps;
  player.vy = k.vyUps;
  player.airBaseVx = player.vx;
  player.grounded = false;
  player.groundPlatform = -1;
  player.groundGradient = 0;
  player.coyoteAvailable = false;
  player.skidTicks = 0;
  player.controlLockTicks = Math.max(player.controlLockTicks, Ticks.knockbackLock);
  player.mode = 'air';
  player.modeTicks = 0;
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
    player.hp = H.baseHp;
    player.shield = H.baseShield;
    player.rollCooldownTicks = 0;
    player.heat = 0;
    player.ventTicks = 0;
    player.fireCooldownTicks = 0;
    player.invulnTicks = Ticks.hurtInvuln;
    player.safeX = checkpoint.x;
    player.safeY = checkpoint.y;
    player.pendingSafeTick = -1;
    player.mode = 'ground';
    player.modeTicks = 0;
    events.push({ type: 'respawned', playerId: player.id, tick, fromDeath: true });
  }
}

/** Shield recharge (spec 4.3): starts `shieldDelay` after the last hit, then `shieldRegenPerS`. */
export function tickHealth(player: PlayerState): void {
  if (player.mode === 'dead') return;
  player.ticksSinceHit = Math.min(COUNTER_CAP, player.ticksSinceHit + 1);
  if (player.ticksSinceHit >= Ticks.shieldDelay && player.shield < H.baseShield) {
    player.shield = Math.min(H.baseShield, player.shield + H.shieldRegenPerS / GameConfig.sim.tickRate);
  }
}
