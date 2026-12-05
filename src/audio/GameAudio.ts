import type { Level } from '../core/level/LevelTypes';
import type { SimulationEvent, WorldState } from '../core/SimulationTypes';
import type { PlayOptions } from './SoundEngine';
import type { SfxKey } from './SynthRecipes';

/** The part of `SoundEngine` the game uses (lets tests record calls). */
export interface SfxPlayer {
  play(key: SfxKey, options?: PlayOptions): number | null;
  stop(id: number): void;
  duck(db: number, holdMs?: number): void;
  setListener(x: number, viewWidthU: number): void;
}

/** Footsteps: one per stride at nominal run speed, faster when running faster (render-side only). */
const STEP_MS = 290;
const STEP_SPEED_U = 420;
const STEP_MIN_SPEED_U = 60;
/** Landings quieter than this fall height (u) make no sound. */
const MIN_LANDING_U = 40;
const BIG_LANDING_U = 128;

/**
 * Turns each tick's simulation events into sounds (spec 10.3, 13.8), exactly once per tick, and keeps
 * the footsteps in step with the state. No fighting sounds since Step 4c; shards are a soft low note. Positions pan and
 * attenuate relative to the camera. Render-side only: nothing here reaches the simulation.
 */
export class GameAudio {
  private readonly engine: SfxPlayer;
  private readonly level: Level;
  private readonly stepMs = new Map<number, number>();

  constructor(engine: SfxPlayer, level: Level) {
    this.engine = engine;
    this.level = level;
  }

  onTick(events: readonly SimulationEvent[], world: WorldState, landings: ReadonlyMap<number, number>): void {
    const playerX = (id: number): number | undefined => world.players.find((p) => p.id === id)?.x;
    const e = this.engine;
    for (const ev of events) {
      switch (ev.type) {
        case 'jumped':
          e.play('sfx_jump', { x: playerX(ev.playerId) });
          break;
        case 'landed': {
          const fall = landings.get(ev.playerId) ?? 0;
          if (ev.hard) {
            e.play('sfx_land', { x: playerX(ev.playerId), gain: 1, pitch: 0.8 });
          } else if (fall >= MIN_LANDING_U) {
            e.play('sfx_land', {
              x: playerX(ev.playerId),
              gain: Math.min(1, 0.35 + (0.65 * fall) / BIG_LANDING_U),
            });
          }
          break;
        }
        // Placeholders from the existing set until the Step 10 sound pass (GAME_DESIGN §9.2).
        case 'slid':
          e.play('sfx_dash', { x: playerX(ev.playerId), pitch: 0.6, gain: 0.6 });
          break;
        case 'skidded':
          e.play('sfx_footstep', { x: playerX(ev.playerId), pitch: 0.7, gain: 0.9 });
          break;
        case 'grabbed':
          e.play('sfx_footstep', {
            x: playerX(ev.playerId),
            pitch: ev.kind === 'ladder' ? 1.4 : 1.15,
            gain: ev.kind === 'ladder' ? 0.5 : 0.85,
          });
          break;
        case 'climbed':
          e.play('sfx_jump', { x: playerX(ev.playerId), pitch: 0.8, gain: 0.55 });
          break;
        case 'enemyAlert': {
          const enemy = world.enemies.find((n) => n.id === ev.enemyId);
          e.play('sfx_crawler_alert', { x: enemy?.x });
          e.duck(-6);
          break;
        }
        case 'enemyWindup': {
          const enemy = world.enemies.find((n) => n.id === ev.enemyId);
          e.play('sfx_crawler_windup', { x: enemy?.x });
          break;
        }
        case 'hazardHit':
          // A lethal hit is the death's sound; an assist's fade back to safe ground gets the hurt sound.
          if (!ev.lethal) e.play('sfx_hurt', { x: playerX(ev.playerId) });
          break;
        case 'died':
          e.play('sfx_death', { x: playerX(ev.playerId) });
          break;
        case 'respawned':
          e.play('sfx_revive', { x: playerX(ev.playerId) });
          break;
        case 'shardCollected':
          // Silent secrets (GAME_DESIGN §9.3): one low, soft note, the same every time.
          e.play('sfx_shard_pickup', { x: ev.x, pitch: 0.6, gain: 0.45 });
          break;
        case 'checkpointReached':
          e.play('sfx_checkpoint', { x: this.level.checkpoints[ev.index]?.x });
          break;
        case 'levelComplete':
          e.play('sfx_level_complete');
          break;
        case 'droppedThrough':
          break;
      }
    }
  }

  /** Per rendered frame: listener position and footsteps (also on ladders). `dtMs` is 0 while paused. */
  frame(world: WorldState, listenerX: number, viewWidthU: number, dtMs: number): void {
    this.engine.setListener(listenerX, viewWidthU);
    if (dtMs <= 0) return;
    for (const p of world.players) {
      const climbing = p.mode === 'ladder';
      const speed = Math.abs(climbing ? p.vy : p.vx);
      if (((p.mode === 'ground' && p.grounded) || climbing) && speed > STEP_MIN_SPEED_U) {
        const left = (this.stepMs.get(p.id) ?? 0) - dtMs;
        if (left <= 0) {
          this.engine.play('sfx_footstep', { x: p.x, gain: 0.7 });
          const interval = STEP_MS * Math.min(1.5, Math.max(0.7, STEP_SPEED_U / speed));
          this.stepMs.set(p.id, interval);
        } else {
          this.stepMs.set(p.id, left);
        }
      } else {
        this.stepMs.set(p.id, 0);
      }
    }
  }

  /** Pause and scene changes: footsteps start fresh on resume. */
  pause(): void {
    this.stepMs.clear();
  }
}
