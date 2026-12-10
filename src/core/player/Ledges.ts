import { boxFree, CROUCH_SIZE, PLAYER_SIZE, type BodySize, type CollisionWorld } from '../Collision';
import { DT, GameConfig, Ticks } from '../GameConfig';
import { TileFlag, type Level } from '../level/LevelTypes';
import { isClimb, slopeAt, tileFlags } from '../level/TileShapes';
import type { GrabKind, PlayerState } from '../SimulationTypes';
import {
  ease,
  fits,
  letGo,
  paceCap,
  roomFor,
  setMode,
  standAt,
  type Intent,
  type PlayerContext,
} from './PlayerBody';

/**
 * Ledges and bars (GAME_DESIGN §3.1). Grabs are automatic: when Kes's hands (`reachU` above the feet)
 * pass an edge, or come within `catchU` of it, he hangs from it. A ledge is the top corner of a wall he
 * faces (within `sideReachU`), caught rising or falling, so a jump at a 2-tile wall catches its edge as
 * he leaves the ground and a 3-tile edge near the apex; a bar is the top of a one-way catwalk above him,
 * caught only while falling (jumping up through a catwalk still lands on it), along which he can shimmy.
 * Up, Jump, or pushing toward the wall pulls up from a ledge (0.55 s; Inside's way: keep dragging toward
 * the wall); Down lets go. Down at the edge of solid ground lowers him over it into a hang (0.4 s).
 * Running into an obstacle of 0.75–1 tile vaults onto it (0.35 s). Climbs, vaults and lowers are timed
 * paths; their whole sweep is checked free before they start, so they never pass through geometry.
 */

const TILE = GameConfig.world.tileSizeU;
const P = GameConfig.player;
const L = P.ledge;
const EPS = 1e-6;
/** A grab shows for this long before Up or Jump pulls Kes up. */
const HANG_MIN_TICKS = 6;
/** Share of a climb or vault spent rising before moving over the top. */
const RISE_SHARE = 0.6;
/** Share of a lower spent moving over the edge before going down into the hang. */
const ACROSS_SHARE = 0.4;
/** After a climb or vault Kes stands this far in from the edge. */
const EDGE_MARGIN_U = 4;

function solid(level: Level, col: number, row: number): boolean {
  return (tileFlags(level, col, row) & TileFlag.Solid) !== 0;
}

/** Edge heights the hands caught this tick: the span they swept, widened by `catchU` either way. */
function handWindow(player: PlayerState, prevFeetY: number): { readonly lo: number; readonly hi: number } {
  const hand = player.y - L.reachU;
  const prevHand = prevFeetY - L.reachU;
  return { lo: Math.min(prevHand, hand) - L.catchU, hi: Math.max(prevHand, hand) + L.catchU };
}

/**
 * A wall ledge Kes faces within reach: a solid cell with open space above it whose top is in the hand
 * window, its corner on Kes's side, with room to hang below it. The edge nearest the hands wins.
 */
function findLedge(
  world: CollisionWorld,
  player: PlayerState,
  prevFeetY: number,
): { readonly faceX: number; readonly top: number } | null {
  const level = world.level;
  const d = player.facing;
  const front = player.x + d * PLAYER_SIZE.halfW;
  const col = d > 0 ? Math.floor((front + L.sideReachU) / TILE) : Math.floor((front - L.sideReachU) / TILE);
  const faceX = d > 0 ? col * TILE : (col + 1) * TILE;
  const gap = d > 0 ? faceX - front : front - faceX;
  if (gap < -EPS || gap > L.sideReachU) return null;
  const { lo, hi } = handWindow(player, prevFeetY);
  for (let row = Math.floor((hi + EPS) / TILE); row * TILE >= lo - EPS; row -= 1) {
    if (!solid(level, col, row) || solid(level, col, row - 1)) continue;
    const shape = slopeAt(level, col, row);
    if (shape && (d > 0 ? shape.left : shape.right) !== 0) continue;
    const top = row * TILE;
    if (top > hi + EPS) continue;
    if (!fits(world, faceX - d * PLAYER_SIZE.halfW, top + L.reachU, PLAYER_SIZE)) continue;
    return { faceX, top };
  }
  return null;
}

/** A wall-ledge corner: `x` is the wall face, `y` the top; `side` is where Kes hangs (-1 left of the face). */
export interface LedgeCorner {
  readonly x: number;
  readonly y: number;
  readonly side: -1 | 1;
}

/**
 * Every wall-ledge corner of the static level that `findLedge` could catch: a solid cell with open space
 * above, a full-height corner, and room to hang beside and below it (moving platforms aside). The renderer
 * gives these corners a worn, light-catching edge (Art Bible v2: things Kes can use catch the light).
 */
export function ledgeCorners(level: Level): LedgeCorner[] {
  const world: CollisionWorld = { level, platforms: [] };
  const out: LedgeCorner[] = [];
  for (let row = 1; row < level.heightTiles; row += 1) {
    for (let col = 0; col < level.widthTiles; col += 1) {
      if (!solid(level, col, row) || solid(level, col, row - 1)) continue;
      const shape = slopeAt(level, col, row);
      for (const side of [-1, 1] as const) {
        if (solid(level, col + side, row)) continue;
        // Kes faces the wall from `side`: the corner nearest him must be at the cell's full top.
        if (shape && (side < 0 ? shape.left : shape.right) !== 0) continue;
        const x = side < 0 ? col * TILE : (col + 1) * TILE;
        const top = row * TILE;
        if (!fits(world, x + side * PLAYER_SIZE.halfW, top + L.reachU, PLAYER_SIZE)) continue;
        out.push({ x, y: top, side });
      }
    }
  }
  return out;
}

/** The top of a one-way catwalk above Kes's centre whose top is in the hand window, with room below. */
function findBar(world: CollisionWorld, player: PlayerState, prevFeetY: number): number | null {
  const col = Math.floor(player.x / TILE);
  const { lo, hi } = handWindow(player, prevFeetY);
  for (let row = Math.floor((hi + EPS) / TILE); row * TILE >= lo - EPS; row -= 1) {
    if ((tileFlags(world.level, col, row) & TileFlag.OneWay) === 0) continue;
    const top = row * TILE;
    if (top > hi + EPS) continue;
    if (!fits(world, player.x, top + L.reachU, PLAYER_SIZE)) continue;
    return top;
  }
  return null;
}

function hold(player: PlayerState, mode: 'hang' | 'hangBar', kind: GrabKind, ctx: PlayerContext): void {
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;
  player.groundPlatform = -1;
  player.groundGradient = 0;
  player.airBaseVx = 0;
  player.coyoteAvailable = false;
  player.jumpBufferTicks = 0;
  setMode(player, mode);
  ctx.events.push({ type: 'grabbed', playerId: player.id, tick: ctx.tick, kind });
}

/** In the air, after moving: catch a ledge Kes faces (rising or falling) or a bar above him (falling). */
export function tryGrab(player: PlayerState, prevFeetY: number, intent: Intent, ctx: PlayerContext): boolean {
  if (player.grabLockTicks > 0 || intent.down || player.crouching) return false;
  const ledge = findLedge(ctx.world, player, prevFeetY);
  if (ledge) {
    player.x = ledge.faceX - player.facing * PLAYER_SIZE.halfW;
    player.y = ledge.top + L.reachU;
    player.edgeX = ledge.faceX;
    player.edgeY = ledge.top;
    hold(player, 'hang', 'ledge', ctx);
    return true;
  }
  if (player.vy < 0) return false;
  const bar = findBar(ctx.world, player, prevFeetY);
  if (bar !== null) {
    player.y = bar + L.reachU;
    player.edgeX = player.x;
    player.edgeY = bar;
    hold(player, 'hangBar', 'bar', ctx);
    return true;
  }
  return false;
}

/**
 * Grab lock after a drop through a catwalk: the hands start `reachU` above it, so without a lock they
 * would catch the same catwalk as a bar on the way down. Grabs wait until the hands have fallen past it
 * and out of the catch window (`reachU + catchU`): sqrt(2d/g) from rest, which semi-implicit Euler only
 * shortens, so it holds on every planet.
 */
export function dropRegrabTicks(planetGravity: number): number {
  const d = L.reachU + L.catchU;
  const ticks = Math.ceil(Math.sqrt((2 * d) / (P.gravityFallUps2 * planetGravity)) / DT) + 1;
  return Math.max(Ticks.regrabLock, ticks);
}

/** A climb or vault sweeps up at the start x, then across at the end height: both must be free. */
function pathFree(
  world: CollisionWorld,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: BodySize,
): boolean {
  const hw = size.halfW;
  return (
    boxFree(world, x0 - hw, y1 - size.height, x0 + hw, Math.max(y0, y1)) &&
    boxFree(world, Math.min(x0, x1) - hw, y1 - size.height, Math.max(x0, x1) + hw, y1)
  );
}

function startPath(player: PlayerState, mode: 'climbUp' | 'vault', x1: number, y1: number): void {
  player.pathX0 = player.x;
  player.pathY0 = player.y;
  player.pathX1 = x1;
  player.pathY1 = y1;
  player.vx = 0;
  player.vy = 0;
  setMode(player, mode);
}

/** Pull up from a hang onto the ledge (or up through the catwalk); crouched when only that fits. */
function startClimbUp(player: PlayerState, ctx: PlayerContext): boolean {
  const world = ctx.world;
  const x1 =
    player.mode === 'hang' ? player.edgeX + player.facing * (PLAYER_SIZE.halfW + EDGE_MARGIN_U) : player.x;
  const y1 = player.edgeY;
  const crouch = roomFor(world, x1, y1);
  if (crouch === null) return false;
  if (!pathFree(world, player.x, player.y, x1, y1, crouch ? CROUCH_SIZE : PLAYER_SIZE)) return false;
  player.crouching = crouch;
  startPath(player, 'climbUp', x1, y1);
  ctx.events.push({ type: 'climbed', playerId: player.id, tick: ctx.tick, kind: 'ledge' });
  return true;
}

function shimmy(player: PlayerState, dir: -1 | 1, ctx: PlayerContext): void {
  player.facing = dir;
  const nx = player.x + dir * L.shimmyUps * DT;
  const row = Math.round(player.edgeY / TILE);
  const onBar = (tileFlags(ctx.world.level, Math.floor(nx / TILE), row) & TileFlag.OneWay) !== 0;
  if (!onBar || !fits(ctx.world, nx, player.y, PLAYER_SIZE)) return;
  player.x = nx;
  player.edgeX = nx;
  player.vx = dir * L.shimmyUps;
}

/**
 * One tick hanging: Down lets go (after a lower, only once Down was let go first), Up or Jump pulls up, and
 * so does pushing toward the wall on a ledge; left and right shimmy along a bar.
 */
export function stepHang(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  player.modeTicks += 1;
  player.vx = 0;
  if (player.releaseDownFirst && !intent.down) player.releaseDownFirst = false;
  if (intent.down && !player.releaseDownFirst) {
    letGo(player, 0, 0);
    player.grabLockTicks = Ticks.regrabLock;
    return;
  }
  const towardWall = player.mode === 'hang' && intent.dir === player.facing;
  if (player.modeTicks > HANG_MIN_TICKS && (player.jumpBufferTicks > 0 || intent.up || towardWall)) {
    if (startClimbUp(player, ctx)) {
      player.jumpBufferTicks = 0;
      player.releaseDownFirst = false;
      return;
    }
  }
  if (player.mode === 'hangBar' && intent.dir !== 0) shimmy(player, intent.dir, ctx);
}

/** A solid-ground edge Down would lower Kes over: the wall face `x`, its top `y`, and the drop's side. */
export interface LowerEdge {
  readonly x: number;
  readonly y: number;
  readonly side: -1 | 1;
}

/**
 * The edge of the solid ground Kes stands on that Down lowers him over (read-only, also an input hint): a
 * full-height floor corner within `lowerHang.reachU` of his body's side with a drop of at least two tiles
 * beyond it, room to hang there, and a free way over the edge and down. The side he faces is tried first.
 */
export function edgeToLower(
  world: CollisionWorld,
  player: Pick<PlayerState, 'x' | 'y' | 'facing' | 'groundPlatform' | 'crouching'>,
): LowerEdge | null {
  if (player.groundPlatform !== -1 || player.crouching) return null;
  const level = world.level;
  const row = Math.round(player.y / TILE);
  if (Math.abs(player.y - row * TILE) > EPS) return null;
  const hw = PLAYER_SIZE.halfW;
  const reach = P.lowerHang.reachU;
  for (const d of [player.facing, -player.facing as -1 | 1]) {
    // The floor cell whose far corner is the edge: from the column under his centre out to the one his side
    // would reach `reach` further on (at most two columns).
    const side = player.x + d * hw;
    const last = Math.floor((side + d * reach) / TILE);
    for (let col = Math.floor(player.x / TILE); col !== last + d; col += d) {
      if (!solid(level, col, row) || solid(level, col, row - 1)) continue;
      if (solid(level, col + d, row) || solid(level, col + d, row - 1)) continue;
      // A ladder or roots beyond the edge: Down climbs down them instead.
      if (isClimb(level, col + d, row) || isClimb(level, col + d, row + 1)) continue;
      const shape = slopeAt(level, col, row);
      if (shape && (d > 0 ? shape.right : shape.left) !== 0) continue;
      const edgeX = d > 0 ? (col + 1) * TILE : col * TILE;
      const past = (side - edgeX) * d; // how far the body's side is past the edge (negative: short of it)
      if (past < -reach - EPS || player.x * d > edgeX * d + EPS) continue;
      const top = row * TILE;
      const hangX = edgeX + d * hw;
      const hangY = top + L.reachU;
      if (!fits(world, hangX, hangY, PLAYER_SIZE)) continue;
      // Over the edge at the floor's height, then down beside the wall.
      if (
        !boxFree(
          world,
          Math.min(player.x, hangX) - hw,
          top - PLAYER_SIZE.height,
          Math.max(player.x, hangX) + hw,
          top,
        )
      )
        continue;
      if (!boxFree(world, hangX - hw, top - PLAYER_SIZE.height, hangX + hw, hangY)) continue;
      return { x: edgeX, y: top, side: d };
    }
  }
  return null;
}

/** Down at an edge: turn to face the wall and lower over it into a hang (a timed path, then `hang`). */
export function tryLowerHang(player: PlayerState, ctx: PlayerContext): boolean {
  const edge = edgeToLower(ctx.world, player);
  if (!edge) return false;
  player.facing = -edge.side as -1 | 1;
  player.edgeX = edge.x;
  player.edgeY = edge.y;
  player.pathX0 = player.x;
  player.pathY0 = player.y;
  player.pathX1 = edge.x + edge.side * PLAYER_SIZE.halfW;
  player.pathY1 = edge.y + L.reachU;
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;
  player.groundPlatform = -1;
  player.groundGradient = 0;
  player.coyoteAvailable = false;
  player.jumpBufferTicks = 0;
  player.skidTicks = 0;
  player.releaseDownFirst = true;
  setMode(player, 'lowerHang');
  return true;
}

/** One tick of a lower: over the edge first, then down beside the wall; then he hangs from the ledge. */
export function stepLowerHang(player: PlayerState, ctx: PlayerContext): void {
  player.modeTicks += 1;
  const t = player.modeTicks / Ticks.lowerHang;
  if (t < ACROSS_SHARE) {
    player.y = player.pathY0;
    player.x = player.pathX0 + (player.pathX1 - player.pathX0) * ease(t / ACROSS_SHARE);
  } else {
    player.x = player.pathX1;
    player.y =
      player.pathY0 + (player.pathY1 - player.pathY0) * ease((t - ACROSS_SHARE) / (1 - ACROSS_SHARE));
  }
  if (player.modeTicks < Ticks.lowerHang) return;
  player.x = player.pathX1;
  player.y = player.pathY1;
  hold(player, 'hang', 'ledge', ctx);
}

/**
 * On the ground, blocked by a wall Kes runs into: vault onto it when its top is over the step-up height
 * and at most 1 tile above the feet, with room on top and along the way.
 */
export function tryVault(player: PlayerState, intent: Intent, ctx: PlayerContext): boolean {
  if (player.crouching || intent.dir === 0 || intent.dir !== player.facing) return false;
  const world = ctx.world;
  const level = world.level;
  const d = intent.dir;
  const hw = PLAYER_SIZE.halfW;
  const front = player.x + d * hw;
  const col = d > 0 ? Math.floor((front + 0.5) / TILE) : Math.floor((front - 0.5) / TILE);
  const faceX = d > 0 ? col * TILE : (col + 1) * TILE;
  if (Math.abs(front - faceX) > 0.5) return false;
  let row = Math.floor((player.y - EPS) / TILE);
  if (!solid(level, col, row)) return false;
  // The top of the obstacle, looked for no higher than a vault reaches (rows above the level are solid,
  // so an unbounded scan up a full-height wall would never end).
  const highest = Math.floor((player.y - P.vault.maxHeightU - EPS) / TILE);
  while (row > highest && solid(level, col, row - 1)) row -= 1;
  if (solid(level, col, row - 1)) return false;
  const shape = slopeAt(level, col, row);
  if (shape && (d > 0 ? shape.left : shape.right) !== 0) return false;
  const top = row * TILE;
  const height = player.y - top;
  if (height <= P.stepUpGroundU || height > P.vault.maxHeightU + EPS) return false;
  const x1 = faceX + d * (hw + EDGE_MARGIN_U);
  if (!fits(world, x1, top, PLAYER_SIZE)) return false;
  if (!pathFree(world, player.x, player.y, x1, top, PLAYER_SIZE)) return false;
  startPath(player, 'vault', x1, top);
  ctx.events.push({ type: 'climbed', playerId: player.id, tick: ctx.tick, kind: 'vault' });
  return true;
}

/** One tick of a climb-up or vault: rise, then over the top; a vault hands the run back at the end. */
export function stepPath(player: PlayerState, intent: Intent, ctx: PlayerContext): void {
  player.modeTicks += 1;
  const vault = player.mode === 'vault';
  const total = vault ? Ticks.vault : Ticks.climbUp;
  const t = player.modeTicks / total;
  if (t < RISE_SHARE) {
    player.x = player.pathX0;
    player.y = player.pathY0 + (player.pathY1 - player.pathY0) * ease(t / RISE_SHARE);
  } else {
    player.y = player.pathY1;
    player.x = player.pathX0 + (player.pathX1 - player.pathX0) * ease((t - RISE_SHARE) / (1 - RISE_SHARE));
  }
  if (player.modeTicks < total) return;
  standAt(player, ctx.world, player.pathX1, player.pathY1);
  const keepRunning = vault && intent.dir === player.facing;
  player.vx = keepRunning ? player.facing * paceCap(player, intent.pace) : 0;
}
