import { moveY, PLAYER_SIZE } from '../Collision';
import { DT, GameConfig, jumpVelocity, Ticks } from '../GameConfig';
import type { Level } from '../level/LevelTypes';
import { isClimb } from '../level/TileShapes';
import type { PlayerState } from '../SimulationTypes';
import { fits, letGo, setMode, standAt, type Intent, type PlayerContext } from './PlayerBody';

/**
 * Ladders and roots (GAME_DESIGN §3.1): Up at a ladder (or Down on its top) grabs it; in the air only Grab,
 * Up or Down held catches one, otherwise Kes falls past (Inside, Step 4e part 2). Up climbs at 120 u/s,
 * Down at 180 u/s; reaching the top steps onto it, reaching the ground stands, climbing off the bottom
 * lets go. Jump with a direction leaps off sideways (a full jump); Jump alone, or with Down, lets go. On a
 * ladder Kes is centred on its column and ignores gravity.
 */

const TILE = GameConfig.world.tileSizeU;
const CLIMB = GameConfig.player.climb;
const EPS = 1e-6;
/** Climbing down from a ladder's top starts this far below it (past the one-way snap). */
const TOP_ENTRY_U = 8;

/** The ladder column under the body's centre, if the centre is close enough to its middle. */
function ladderColumn(level: Level, x: number): number | null {
  const col = Math.floor(x / TILE);
  return Math.abs(x - (col + 0.5) * TILE) <= CLIMB.grabHalfWidthU ? col : null;
}

/** Any climbable cell of the column overlapping the body's height. */
function touchesLadder(level: Level, col: number, feetY: number): boolean {
  const r0 = Math.floor((feetY - PLAYER_SIZE.height) / TILE);
  const r1 = Math.ceil(feetY / TILE) - 1;
  for (let row = r0; row <= r1; row += 1) if (isClimb(level, col, row)) return true;
  return false;
}

function grab(player: PlayerState, col: number, ctx: PlayerContext): void {
  player.x = (col + 0.5) * TILE;
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;
  player.groundPlatform = -1;
  player.groundGradient = 0;
  player.coyoteAvailable = false;
  player.crouching = false;
  player.skidTicks = 0;
  setMode(player, 'ladder');
  ctx.events.push({ type: 'grabbed', playerId: player.id, tick: ctx.tick, kind: 'ladder' });
}

/**
 * Whether Up (a ladder in front) or Down (a ladder below the feet) would grab a ladder from where the body
 * stands, as `enterLadderFromGround` decides it (without the room check). Reads only: for input hints.
 */
export function ladderReach(
  player: Pick<PlayerState, 'x' | 'y'>,
  level: Level,
): { up: boolean; down: boolean } {
  const col = ladderColumn(level, player.x);
  if (col === null) return { up: false, down: false };
  return {
    up: isClimb(level, col, Math.floor((player.y - EPS) / TILE)),
    down: isClimb(level, col, Math.floor((player.y + EPS) / TILE)),
  };
}

/** On the ground: Up in front of a ladder, or Down on top of one. */
export function enterLadderFromGround(player: PlayerState, intent: Intent, ctx: PlayerContext): boolean {
  if (player.grabLockTicks > 0 || (!intent.up && !intent.down)) return false;
  const level = ctx.world.level;
  const col = ladderColumn(level, player.x);
  if (col === null) return false;
  const cx = (col + 0.5) * TILE;
  if (intent.up && isClimb(level, col, Math.floor((player.y - EPS) / TILE))) {
    if (!fits(ctx.world, cx, player.y, PLAYER_SIZE)) return false;
    grab(player, col, ctx);
    return true;
  }
  if (intent.down && isClimb(level, col, Math.floor((player.y + EPS) / TILE))) {
    const y = player.y + TOP_ENTRY_U;
    if (!fits(ctx.world, cx, y, PLAYER_SIZE)) return false;
    player.y = y;
    grab(player, col, ctx);
    return true;
  }
  return false;
}

/** In the air: holding Grab, Up or Down catches a ladder the upper body is in front of. */
export function grabLadderInAir(player: PlayerState, intent: Intent, ctx: PlayerContext): boolean {
  if (!(intent.grab || intent.up || intent.down) || player.grabLockTicks > 0 || player.crouching)
    return false;
  const level = ctx.world.level;
  const col = ladderColumn(level, player.x);
  if (col === null) return false;
  const chest = Math.floor((player.y - PLAYER_SIZE.height / 2) / TILE);
  const head = Math.floor((player.y - PLAYER_SIZE.height + EPS) / TILE);
  if (!isClimb(level, col, chest) && !isClimb(level, col, head)) return false;
  if (!fits(ctx.world, (col + 0.5) * TILE, player.y, PLAYER_SIZE)) return false;
  grab(player, col, ctx);
  return true;
}

/** One tick on a ladder. */
export function stepLadder(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  player.modeTicks += 1;
  const world = ctx.world;
  const level = world.level;
  const col = Math.floor(player.x / TILE);
  player.vx = 0;
  player.vy = 0;
  if (player.jumpBufferTicks > 0) {
    player.jumpBufferTicks = 0;
    player.grabLockTicks = Ticks.regrabLock;
    if (intent.dir === 0 || intent.down) {
      letGo(player, 0, 0);
      return;
    }
    player.facing = intent.dir;
    letGo(player, intent.dir * CLIMB.leapVxUps, -jumpVelocity(ctx.planet.gravity));
    ctx.events.push({ type: 'jumped', playerId: player.id, tick: ctx.tick });
    return;
  }
  if (intent.up) {
    let dy = -CLIMB.upUps * DT;
    const row = Math.floor((player.y - EPS) / TILE);
    if (isClimb(level, col, row) && !isClimb(level, col, row - 1) && player.y + dy <= row * TILE) {
      // The top of the column: step onto it, or wait below it if there is no room up there.
      if (fits(world, player.x, row * TILE, PLAYER_SIZE)) {
        standAt(player, world, player.x, row * TILE);
        return;
      }
      dy = 0;
    }
    const my = moveY(world, player.x, player.y, dy, {
      ignoreOneWay: true,
      cornerCorrection: false,
      preferDir: player.facing,
    });
    player.vy = (my.y - player.y) / DT;
    player.y = my.y;
    return;
  }
  if (!intent.down) return;
  const my = moveY(world, player.x, player.y, CLIMB.downUps * DT, {
    ignoreOneWay: false,
    cornerCorrection: false,
    preferDir: player.facing,
  });
  if (my.landed) {
    standAt(player, world, player.x, my.y);
    player.groundPlatform = my.platform;
    return;
  }
  player.vy = (my.y - player.y) / DT;
  player.y = my.y;
  if (!touchesLadder(level, col, player.y)) letGo(player, 0, 0);
}
