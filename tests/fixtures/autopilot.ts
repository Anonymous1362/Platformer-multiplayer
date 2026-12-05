import { Button, type InputFrame } from '../../src/core/InputTypes';
import type { PlayerState, WorldState } from '../../src/core/SimulationTypes';
import { input } from './levels';

/**
 * A closed-loop autopilot for the gym (`test_arena`, Step 4). It reads the state the way a player reads
 * the screen and answers with ordinary inputs, deciding by where Kes is and what he is doing, so a hazard
 * respawn just resumes from wherever he is put back. On the way it uses the move set: it runs the slopes,
 * vaults the block, jumps the spike gap, climbs both ledges and the ladder, jumps under the catwalk to hang
 * from it and shimmies across the pit, pulls up and drops through, takes the hard landing, climbs down the
 * roots, rolls into the crouch tunnel, rides the lava lift, and shoots every Crawler it sees. Used by the
 * start-to-finish acceptance test and recorded as the `arena_autopilot` golden replay.
 */

const T = 64;
// Landmarks in world units, matching content/levels/dev/test_arena.json.
const FLOOR_Y = 22 * T; // the start floor
const GAP_X = 45 * T; // the spike gap's left edge
const WALL_2_X = 51 * T; // the 2-tile wall
const PLATEAU_1_Y = 20 * T;
const WALL_3_X = 56 * T; // the 3-tile wall
const PLATEAU_2_Y = 17 * T;
const SHELF_Y = 13 * T; // the high shelf (both sides of the pit)
const PIT_X = 73 * T; // the pit under the catwalk
const FAR_SHELF_X = 77 * T;
const CATWALK_Y = 10 * T;
const CATWALK_END_X = 78 * T;
const ESCAPE_LADDER_X = 76.5 * T; // up the pit's far wall
const MID_SHELF_X = 85 * T;
const MID_Y = 19 * T;
const ROOTS_X = 93.5 * T; // the roots column's middle
const TUNNEL_X = 110 * T;
const SHORE_X = 116 * T; // the lava shore
const LIFT_NEAR_X = 119 * T; // the lift's top-left x at each end of its run
const LIFT_FAR_X = 126 * T;
const FAR_SHORE_X = 129 * T;
const HALF_W = 20;

interface Pilot {
  /** Ticks until another press is allowed (a button must be released between presses). */
  jumpRest: number;
  rollRest: number;
}

interface Want {
  moveX: number;
  moveY: number;
  jump: boolean;
  roll: boolean;
}

/** Aimed shots at the nearest awake Crawler in range (manual aim keeps facing free). */
function aimAtEnemy(world: WorldState, p: PlayerState): { held: number; aimMrad: number } {
  let best: { dx: number; dy: number; d: number } | null = null;
  for (const e of world.enemies) {
    if (e.asleep) continue;
    const dx = e.x - p.x;
    const dy = e.y - 20 - (p.y - 44);
    const d = Math.hypot(dx, dy);
    if (Math.abs(dy) < 160 && d < 700 && (!best || d < best.d)) best = { dx, dy, d };
  }
  if (!best) return { held: 0, aimMrad: 0 };
  return { held: Button.Shoot | Button.AimManual, aimMrad: Math.round(Math.atan2(best.dy, best.dx) * 1000) };
}

/** On the ground or in the air: where Kes is decides what he does. */
function freeMove(world: WorldState, p: PlayerState, want: Want): void {
  const near = (y: number): boolean => Math.abs(p.y - y) < 2;
  const ready = p.grounded;

  if (p.y <= CATWALK_Y + 2) {
    // On the catwalk after pulling up: drop through it onto the far shelf.
    if (ready && p.x >= FAR_SHELF_X + 8) {
      want.moveX = 0;
      want.moveY = 1;
      want.jump = true;
    }
    return;
  }
  if (p.x < WALL_2_X) {
    // The start lane, the slopes, the Crawler, the vault block (vaulted by running into it), the spike gap,
    // and the 2-tile wall: jump at it and catch the edge.
    if (ready && p.x >= GAP_X - 30 && p.x < GAP_X + HALF_W) want.jump = true;
    if (ready && near(FLOOR_Y) && p.x >= WALL_2_X - HALF_W - 24) want.jump = true;
    return;
  }
  if (p.x < WALL_3_X) {
    if (ready && near(PLATEAU_1_Y) && p.x >= WALL_3_X - HALF_W - 24) want.jump = true;
    return;
  }
  if (p.x < PIT_X && p.y > SHELF_Y + 2) {
    // The plateau below the ladder: Up as Kes passes its column grabs it.
    want.moveY = near(PLATEAU_2_Y) ? -1 : 0;
    return;
  }
  if (p.x < PIT_X) {
    // The high shelf: run past the checkpoint and jump at the pit, under the catwalk.
    if (ready && p.x >= PIT_X - 26) want.jump = true;
    return;
  }
  if (p.x < FAR_SHELF_X) {
    // Over the pit (the bar missed, or a fall): hold Up to catch the escape ladder; from its top, climb
    // the far wall's ledge.
    if (!ready) {
      want.moveY = p.y > SHELF_Y + 40 ? -1 : 0;
      want.moveX = p.y > SHELF_Y + 40 ? Math.sign(ESCAPE_LADDER_X - p.x) : 1;
    } else if (p.x >= FAR_SHELF_X - HALF_W - 1) {
      want.jump = true;
    }
    return;
  }
  if (p.x < MID_SHELF_X || p.y <= SHELF_Y + 2) return; // the far shelf: run off its end (the hard landing)
  if (p.x < ROOTS_X + 2 * T && p.y <= MID_Y + 2) {
    // The mid shelf: stop on top of the roots and climb down them.
    if (p.x >= ROOTS_X - 40) {
      want.moveX = 0;
      want.moveY = 1;
    }
    return;
  }
  if (p.x < SHORE_X) {
    // The lower floor: roll into the crouch tunnel (Kes crawls out of the roll and on through it).
    if (ready && !p.crouching && p.x >= TUNNEL_X - 130 && p.x < TUNNEL_X - 40) want.roll = true;
    return;
  }
  if (p.x < FAR_SHORE_X) {
    liftMove(world, p, want);
  }
}

/** The lava lift: wait at the shore for it, walk on, ride in the middle, walk off at the far end. */
function liftMove(world: WorldState, p: PlayerState, want: Want): void {
  const lift = world.platforms[0];
  if (!lift) return;
  const liftW = 3 * T;
  const onLift = p.grounded && p.groundPlatform === 0;
  if (onLift) {
    const middle = lift.x + liftW / 2;
    want.moveX = Math.abs(middle - p.x) > 12 ? Math.sign(middle - p.x) : 0;
    if (lift.x >= LIFT_FAR_X - 1) want.moveX = 1;
    return;
  }
  if (!p.grounded) {
    want.moveX = 0;
    return;
  }
  if (p.x >= FAR_SHORE_X - HALF_W) return;
  // On the shore: stand at the edge until the lift waits at this end.
  const standX = LIFT_NEAR_X - HALF_W - 4;
  const liftHere = lift.x <= LIFT_NEAR_X + 1;
  if (liftHere) return;
  want.moveX = Math.abs(standX - p.x) > 6 ? Math.sign(standX - p.x) : 0;
}

function decide(world: WorldState, p: PlayerState, pilot: Pilot): InputFrame {
  const want: Want = { moveX: 1, moveY: 0, jump: false, roll: false };
  switch (p.mode) {
    case 'hang':
      want.moveY = -1; // pull up
      break;
    case 'hangBar':
      // Shimmy along the catwalk over the pit; pull up through it at the far end.
      if (p.x >= CATWALK_END_X - 48) {
        want.moveX = 0;
        want.moveY = -1;
      }
      break;
    case 'ladder':
      // Up the ladder and the escape ladder; down the roots.
      want.moveX = 0;
      want.moveY = Math.abs(p.x - ROOTS_X) < T ? 1 : -1;
      break;
    case 'ground':
    case 'air':
      freeMove(world, p, want);
      break;
    default:
      // Climbs, vaults, rolls and hard landings run on their own; holding right keeps a vault's run going.
      break;
  }

  let held = 0;
  if (pilot.jumpRest > 0) pilot.jumpRest -= 1;
  else if (want.jump) {
    held |= Button.Jump;
    pilot.jumpRest = 3;
  }
  if (pilot.rollRest > 0) pilot.rollRest -= 1;
  else if (want.roll) {
    held |= Button.Roll;
    pilot.rollRest = 3;
  }
  const shot = aimAtEnemy(world, p);
  return input({ moveX: want.moveX, moveY: want.moveY, held: held | shot.held, aimMrad: shot.aimMrad });
}

/** A fresh autopilot (it keeps a little state between ticks: buttons are released between presses). */
export function arenaAutopilot(): (world: WorldState, slot: number) => InputFrame {
  const pilots = new Map<number, Pilot>();
  return (world, slot) => {
    const p = world.players[slot];
    if (!p) return input();
    let pilot = pilots.get(slot);
    if (!pilot) {
      pilot = { jumpRest: 0, rollRest: 0 };
      pilots.set(slot, pilot);
    }
    if (p.mode === 'dead' || p.mode === 'hazardRespawn') return input();
    return decide(world, p, pilot);
  };
}
