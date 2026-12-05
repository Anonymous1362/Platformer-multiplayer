import { freeEntity } from '../EntityIds';
import { DT, GameConfig } from '../GameConfig';
import { insertById, newEntityId, type SimContext } from '../SimContext';
import { ShardStatus, type PickupState, type PlayerState, type WorldState } from '../SimulationTypes';
import type { Level } from '../level/LevelTypes';

/**
 * Star Shards (GAME_DESIGN §7, §9.3): silent secrets, hidden in place. Within reach a shard comes to the
 * nearest player's hand; within the pickup radius (M5, enlarged) it is collected. Collected shards are
 * carried until a checkpoint banks them. Nothing drops them any more (no fighting, Step 4c).
 */

const PK = GameConfig.pickups;
const PLAYER_CENTER_U = GameConfig.player.colliderU.height / 2;

function addPickup(state: WorldState, init: Omit<PickupState, 'id'>): void {
  const id = newEntityId(state);
  if (id === null) return;
  insertById(state.pickups, { id, ...init });
}

/** Creates a pickup for every level shard that is still present. */
export function spawnLevelShards(state: WorldState, level: Level): void {
  level.shards.forEach((shard, i) => {
    if (state.run.shardStatus[i] !== ShardStatus.Present) return;
    addPickup(state, { source: i, x: shard.x, y: shard.y });
  });
}

export function removeAllPickups(state: WorldState): void {
  for (const pickup of state.pickups) freeEntity(state.entities, pickup.id);
  state.pickups.length = 0;
}

function collector(ctx: SimContext, pickup: PickupState, radius: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bestDist = radius;
  for (const p of ctx.state.players) {
    if (p.mode === 'dead' || p.mode === 'hazardRespawn') continue;
    const dx = p.x - pickup.x;
    const dy = p.y - PLAYER_CENTER_U - pickup.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist <= bestDist) {
      best = p;
      bestDist = dist;
    }
  }
  return best;
}

/** Part of step 6: the pull to Kes's hand, and collection. */
export function stepPickups(ctx: SimContext): void {
  for (const pickup of [...ctx.state.pickups]) {
    const magnet = collector(ctx, pickup, PK.magnetRadiusU);
    if (magnet) {
      const tx = magnet.x;
      const ty = magnet.y - PLAYER_CENTER_U;
      const dx = tx - pickup.x;
      const dy = ty - pickup.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const step = Math.min(dist, PK.magnetUps * DT);
      if (dist > 0) {
        pickup.x += (dx / dist) * step;
        pickup.y += (dy / dist) * step;
      }
    }
    const taker = collector(ctx, pickup, PK.shardRadiusU);
    if (!taker) continue;
    const run = ctx.state.run;
    run.shardsCarried += 1;
    if (pickup.source >= 0) run.shardStatus[pickup.source] = ShardStatus.Carried;
    ctx.events.push({ type: 'shardCollected', playerId: taker.id, tick: ctx.tick, x: pickup.x, y: pickup.y });
    const i = ctx.state.pickups.indexOf(pickup);
    if (i >= 0) ctx.state.pickups.splice(i, 1);
    freeEntity(ctx.state.entities, pickup.id);
  }
}
