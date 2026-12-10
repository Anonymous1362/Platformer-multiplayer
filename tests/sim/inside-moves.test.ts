import { describe, expect, it } from 'vitest';
import { PLAYER_SIZE } from '../../src/core/Collision';
import { GameConfig, Ticks } from '../../src/core/GameConfig';
import { quantizeAxis } from '../../src/core/InputSanitize';
import { Button } from '../../src/core/InputTypes';
import { movementZoneIssues } from '../../src/core/level/ZoneChecks';
import { edgeToLower } from '../../src/core/player/Ledges';
import { paceFor } from '../../src/core/player/PlayerBody';
import { Harness, input, makeLevel } from '../fixtures/levels';

/**
 * Inside's automatic moves (Step 4e part 2, docs/CONTROLS_PLAN.md): the analog pace, lowering over an edge
 * to hang, climbing by pushing at the wall, ladder catches only with Grab/Up/Down, Down alone through a
 * thin floor, and the movement zones (sneak, wade, slip) with their level checks.
 */

const P = GameConfig.player;
const TILE = GameConfig.world.tileSizeU;
const HW = PLAYER_SIZE.halfW;
const DOWN = input({ moveY: 1 });
const UP = input({ moveY: -1 });
const GRAB = input({ held: Button.Gadget });
const RUN_R = input({ moveX: 1 });

/** The stick value the simulation sees for `x` (axes are quantized to 1/127). */
function stick(x: number): number {
  return quantizeAxis(x) / GameConfig.input.axisSteps;
}

/** A flat room: floor top y = 640 (row 10), 40 tiles wide, with the given zones (in tiles). */
function room(
  zones: readonly Record<string, unknown>[] = [],
  extra: Record<number, string> = {},
  spawn: [number, number] = [2, 9],
) {
  const rows: string[] = ['#'.repeat(40)];
  for (let r = 1; r < 10; r += 1) rows.push(extra[r] ?? `#${'.'.repeat(38)}#`);
  rows.push('#'.repeat(40), '#'.repeat(40));
  return makeLevel(rows, { spawn, zones });
}

describe('analog pace (tiptoe, walk band, run)', () => {
  it('maps the stick distance to a speed: none, tiptoe, a steady walk band, then a run', () => {
    expect(paceFor(0)).toBe(0);
    expect(paceFor(0.19)).toBe(0);
    expect(paceFor(P.stickDeadzone)).toBe(P.tiptoeSpeedUps);
    expect(paceFor(-P.stickDeadzone)).toBe(P.tiptoeSpeedUps);
    for (const s of [P.walkStick, 0.5, stick(0.5), P.walkStickTop]) expect(paceFor(s)).toBe(P.walkSpeedUps);
    expect(paceFor(P.runStick)).toBe(P.runSpeedUps);
    expect(paceFor(1)).toBe(P.runSpeedUps);
    let last = 0;
    for (let s = 0; s <= 1.0001; s += 0.01) {
      const pace = paceFor(s);
      expect(pace).toBeGreaterThanOrEqual(last);
      last = pace;
    }
  });

  it('the stick sets the ground speed', () => {
    for (const [x, ups] of [
      [0.25, paceFor(stick(0.25))],
      [0.5, P.walkSpeedUps],
      [0.7, paceFor(stick(0.7))],
      [1, P.runSpeedUps],
    ] as const) {
      const h = new Harness(room());
      h.run(60, input({ moveX: x }));
      expect(h.player.vx).toBeCloseTo(ups, 6);
    }
  });
});

/** A shelf at cols 1–8 with its top at y = 384 (rows 6–9); open to the right; floor top y = 640. */
const SHELF = room(
  [],
  {
    6: `#${'#'.repeat(8)}${'.'.repeat(30)}#`,
    7: `#${'#'.repeat(8)}${'.'.repeat(30)}#`,
    8: `#${'#'.repeat(8)}${'.'.repeat(30)}#`,
    9: `#${'#'.repeat(8)}${'.'.repeat(30)}#`,
  },
  [4, 5],
);
const SHELF_EDGE = 9 * TILE;
const SHELF_TOP = 6 * TILE;

describe('lowering over an edge (Down at a solid edge)', () => {
  it('lowers Kes over the edge into a hang in 0.4 s, facing the wall', () => {
    const h = new Harness(SHELF);
    h.standAt(SHELF_EDGE - HW - 10, SHELF_TOP);
    expect(edgeToLower({ level: SHELF, platforms: [] }, h.player)).toEqual({
      x: SHELF_EDGE,
      y: SHELF_TOP,
      side: 1,
    });
    h.step(DOWN);
    expect(h.player.mode).toBe('lowerHang');
    // The Down tick starts the move; the move itself takes 0.4 s.
    const ticks = h.until((s) => s.player.mode !== 'lowerHang', DOWN);
    expect(ticks).toBe(Ticks.lowerHang);
    expect(h.player.mode).toBe('hang');
    expect(h.eventsOf('grabbed')).toEqual([expect.objectContaining({ kind: 'ledge' })]);
    expect(h.player.x).toBe(SHELF_EDGE + HW);
    expect(h.player.y).toBe(SHELF_TOP + P.ledge.reachU);
    expect(h.player.facing).toBe(-1);
  });

  it('the Down that lowered him does not let go; a new Down does', () => {
    const h = new Harness(SHELF);
    h.standAt(SHELF_EDGE - HW - 10, SHELF_TOP);
    h.until((s) => s.player.mode === 'hang', DOWN, 60);
    h.run(30, DOWN);
    expect(h.player.mode).toBe('hang');
    h.step(input());
    h.step(DOWN);
    expect(h.player.mode).toBe('air');
  });

  it('pushing toward the wall from the hang climbs back up', () => {
    const h = new Harness(SHELF);
    h.standAt(SHELF_EDGE - HW - 10, SHELF_TOP);
    h.until((s) => s.player.mode === 'hang', DOWN, 60);
    h.step(input());
    h.until((s) => s.player.mode === 'climbUp', input({ moveX: -1 }), 30);
    h.until((s) => s.player.mode === 'ground', input(), 60);
    expect(h.player.y).toBe(SHELF_TOP);
  });

  it('pushing away from the wall does not climb', () => {
    const h = new Harness(SHELF);
    h.standAt(SHELF_EDGE - HW - 10, SHELF_TOP);
    h.until((s) => s.player.mode === 'hang', DOWN, 60);
    h.step(input());
    h.run(30, RUN_R);
    expect(h.player.mode).toBe('hang');
  });

  it('Down far from any edge, or on the floor below, does nothing', () => {
    const h = new Harness(SHELF);
    h.standAt(SHELF_EDGE - HW - 60, SHELF_TOP);
    expect(edgeToLower({ level: SHELF, platforms: [] }, h.player)).toBeNull();
    h.run(20, DOWN);
    expect(h.player.mode).toBe('ground');
    const floor = new Harness(SHELF);
    floor.standAt(20 * TILE, 640);
    floor.run(20, DOWN);
    expect(floor.player.mode).toBe('ground');
  });
});

/**
 * Floor top y = 640. A ladder at col 9 (x 576–640, centre 608) rows 4–9 with open air around it; a thin
 * floor (`=`) at row 7 (top 448) over cols 20–24.
 */
const LADDER = room([], {
  4: `#${'.'.repeat(8)}H${'.'.repeat(29)}#`,
  5: `#${'.'.repeat(8)}H${'.'.repeat(29)}#`,
  6: `#${'.'.repeat(8)}H${'.'.repeat(29)}#`,
  7: `#${'.'.repeat(8)}H${'.'.repeat(10)}=====${'.'.repeat(14)}#`,
  8: `#${'.'.repeat(8)}H${'.'.repeat(29)}#`,
  9: `#${'.'.repeat(8)}H${'.'.repeat(29)}#`,
});

describe('ladders: caught in the air only with Grab, Up or Down held', () => {
  function fallPast(frame: ReturnType<typeof input>): Harness {
    const h = new Harness(LADDER);
    h.placePlayer(608, 6 * TILE + 32);
    h.until((s) => s.player.mode !== 'air', frame, 120);
    return h;
  }

  it('falling past with nothing held does not catch it', () => {
    const h = fallPast(input());
    expect(h.player.mode).toBe('ground');
    expect(h.eventsOf('grabbed')).toHaveLength(0);
  });

  it('Grab, Up or Down held catches it', () => {
    for (const frame of [GRAB, UP, DOWN]) {
      const h = fallPast(frame);
      expect(h.player.mode).toBe('ladder');
      expect(h.eventsOf('grabbed')).toEqual([expect.objectContaining({ kind: 'ladder' })]);
    }
  });

  it('Down + Jump lets go of the ladder with no leap', () => {
    const h = fallPast(GRAB);
    h.step(input({ moveY: 1, held: Button.Jump }));
    expect(h.player.mode).toBe('air');
    expect(h.player.vx).toBe(0);
    expect(h.player.vy).toBeGreaterThanOrEqual(0);
  });
});

describe('thin floors: Down alone drops through', () => {
  it('Down on a thin floor drops through it and lands below', () => {
    const h = new Harness(LADDER);
    h.standAt(22 * TILE, 7 * TILE);
    h.step(DOWN);
    expect(h.player.mode).toBe('air');
    h.until((s) => s.player.grounded, input(), 120);
    expect(h.player.y).toBe(640);
  });
});

describe('wade zones (shallow water, mud)', () => {
  it('halves every pace inside, and back to full outside', () => {
    const level = room([{ id: 'mud', type: 'wade', x: 1, y: 7, w: 20, h: 3 }]);
    for (const [x, ups] of [
      [1, P.runSpeedUps * P.wade.speedFactor],
      [0.5, P.walkSpeedUps * P.wade.speedFactor],
    ] as const) {
      const h = new Harness(level);
      h.run(30, input({ moveX: x }));
      expect(h.player.wading).toBe(true);
      expect(h.player.vx).toBeCloseTo(ups, 6);
    }
    const out = new Harness(level);
    out.until((s) => s.player.x > 22 * TILE, RUN_R, 600);
    out.run(10, RUN_R);
    expect(out.player.wading).toBe(false);
    expect(out.player.vx).toBe(P.runSpeedUps);
  });
});

/** A sneak zone over cols 1–20 and a 1-tile low wall at col 12 (x 768, top 576). */
const SNEAK = room([{ id: 'near', type: 'sneak', x: 1, y: 7, w: 20, h: 3 }], {
  9: `#${'.'.repeat(11)}#${'.'.repeat(26)}#`,
});

describe('sneak zones (near danger)', () => {
  it('caps the pace at a sneak; a tiptoe stays slower', () => {
    for (const [x, ups] of [
      [1, P.sneak.speedUps],
      [0.5, P.sneak.speedUps],
      [0.25, paceFor(stick(0.25))],
    ] as const) {
      const h = new Harness(SNEAK);
      h.run(30, input({ moveX: x }));
      expect(h.player.sneaking).toBe(true);
      expect(h.player.vx).toBeCloseTo(ups, 6);
    }
  });

  it('stopped right at low cover he ducks behind it; Grab tucks lower; moving off stands him up', () => {
    const h = new Harness(SNEAK);
    h.standAt(12 * TILE - HW - 6, 640);
    h.player.facing = 1;
    h.step(input());
    expect(h.player.ducking).toBe(true);
    expect(h.player.crouching).toBe(true);
    expect(h.player.tucked).toBe(false);
    h.step(GRAB);
    expect(h.player.tucked).toBe(true);
    h.run(5, input({ moveX: -0.5 }));
    expect(h.player.ducking).toBe(false);
    expect(h.player.tucked).toBe(false);
    expect(h.player.crouching).toBe(false);
  });

  it('no ducking away from cover, or outside a sneak zone', () => {
    const open = new Harness(SNEAK);
    open.standAt(5 * TILE, 640);
    open.run(5, input());
    expect(open.player.ducking).toBe(false);
    const plain = new Harness(room([], { 9: `#${'.'.repeat(11)}#${'.'.repeat(26)}#` }));
    plain.standAt(12 * TILE - HW - 6, 640);
    plain.player.facing = 1;
    plain.run(5, input());
    expect(plain.player.ducking).toBe(false);
    expect(plain.player.crouching).toBe(false);
  });
});

/**
 * A long 45° slope rising to the right: '/' at (c, 17 - c) for cols 8–15 (rows 9 down to 2), solid below,
 * then a plateau (top y = 128) at cols 16–19.
 */
function slope(zones: readonly Record<string, unknown>[]) {
  const rows: string[] = ['#'.repeat(40), `#${'.'.repeat(38)}#`];
  for (let r = 2; r < 10; r += 1) {
    let row = '#';
    for (let c = 1; c < 39; c += 1) {
      const top = 17 - c;
      if (c >= 8 && c <= 15) row += r === top ? '/' : r > top ? '#' : '.';
      else if (c >= 16 && c <= 19) row += '#';
      else row += '.';
    }
    rows.push(`${row}#`);
  }
  rows.push('#'.repeat(40), '#'.repeat(40));
  return makeLevel(rows, { spawn: [2, 9], zones });
}
const SLIP_ZONE = { id: 'scree', type: 'slip', x: 8, y: 1, w: 8, h: 9 };

/** Drops Kes onto the slope at col 13 and lets him settle for one tick. */
function onSlope(zones: readonly Record<string, unknown>[]): Harness {
  const h = new Harness(slope(zones));
  h.placePlayer(13.5 * TILE, 3 * TILE);
  h.until((s) => s.player.grounded, input(), 120);
  return h;
}

describe('slip zones (loose steep ground)', () => {
  it('he slides down a 45° slope by himself at 300 u/s', () => {
    const h = onSlope([SLIP_ZONE]);
    h.run(30, input());
    expect(h.player.slipping).toBe(true);
    expect(h.player.vx).toBeCloseTo(-P.slip.steepUps, 6);
    expect(h.player.facing).toBe(-1);
  });

  it('digging in (pushing uphill) slows the slide; pushing downhill speeds it up', () => {
    const dig = onSlope([SLIP_ZONE]);
    dig.run(40, RUN_R);
    expect(dig.player.vx).toBeCloseTo(-P.slip.steepUps * P.slip.digInFactor, 6);
    const push = onSlope([SLIP_ZONE]);
    push.run(35, input({ moveX: -1 }));
    expect(push.player.vx).toBeCloseTo(-P.slip.steepUps * P.slip.pushFactor, 6);
  });

  it('the same slope outside a slip zone is walkable: standing still stays put', () => {
    const h = onSlope([]);
    const x = h.player.x;
    h.run(30, input());
    expect(h.player.slipping).toBe(false);
    expect(h.player.x).toBe(x);
  });
});

describe('LevelLint: movement zones must do something', () => {
  it('a slip zone needs a slope; a sneak or wade zone needs a floor inside it', () => {
    expect(movementZoneIssues(slope([SLIP_ZONE]))).toEqual([]);
    expect(
      movementZoneIssues(
        room([
          { id: 'flat_slip', type: 'slip', x: 2, y: 7, w: 4, h: 3 },
          { id: 'air_sneak', type: 'sneak', x: 2, y: 2, w: 4, h: 3 },
          { id: 'mud', type: 'wade', x: 10, y: 8, w: 4, h: 2 },
        ]),
      ),
    ).toEqual([
      'zone "flat_slip": a slip zone needs a slope inside it',
      'zone "air_sneak": a sneak zone needs ground Kes can stand on inside it',
    ]);
  });
});
