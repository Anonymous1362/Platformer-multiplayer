import { describe, expect, it } from 'vitest';
import { CROUCH_SIZE, PLAYER_SIZE, SLIDE_SIZE } from '../../src/core/Collision';
import { DT, GameConfig, Ticks } from '../../src/core/GameConfig';
import { slopeSink } from '../../src/core/Ground';
import { PLANET_IDS, type PlanetId } from '../../src/core/Ids';
import { Button } from '../../src/core/InputTypes';
import { raycastTiles } from '../../src/core/LineOfSight';
import { quantizeAxis } from '../../src/core/InputSanitize';
import { bodySize, paceFor, roomFor } from '../../src/core/player/PlayerBody';
import { hurtBox } from '../../src/core/player/Hazards';
import { ledgeCorners } from '../../src/core/player/Ledges';
import { slideSpeed } from '../../src/core/player/PlayerController';
import type { SimulationEvent } from '../../src/core/SimulationTypes';
import { Harness, input, makeLevel } from '../fixtures/levels';

/** Ledges, bars, vaults, crouching, slides, landings, ladders and ramps (GAME_DESIGN §3.1). */

const P = GameConfig.player;
const JUMP = input({ held: Button.Jump });
const SLIDE_R = input({ moveX: 1, moveY: 1 });
const WALK_R = input({ moveX: 0.5 });
const UP = input({ moveY: -1 });
const DOWN = input({ moveY: 1 });
const RUN_R = input({ moveX: 1 });

/** The stick value the simulation sees for `x` (axes are quantized to 1/127). */
function stick(x: number): number {
  return quantizeAxis(x) / GameConfig.input.axisSteps;
}

/** Places Kes crouched at `x` inside `TUNNEL` (standing would not fit). */
function crouchAt(h: Harness, x: number): void {
  const p = h.placePlayer(x, 640);
  p.crouching = true;
  h.step();
  if (!p.grounded || bodySize(p) !== CROUCH_SIZE) throw new Error(`cannot crouch at ${String(x)}`);
}

function has(events: readonly SimulationEvent[], type: SimulationEvent['type']): boolean {
  return events.some((e) => e.type === type);
}

/**
 * Floor top y = 640 (row 10). Walls: 2 tiles at cols 8–9 (x 512, top 512), 3 tiles at cols 16–17
 * (x 1024, top 448), 4 tiles at cols 24–25 (x 1536, top 384); a 1-tile block at col 30 (x 1920, top 576);
 * a catwalk at row 7 (top 448) over cols 33–37 (x 2112–2432).
 */
const LEDGE_ROWS = [
  '########################################',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#.......................##.............#',
  '#...............##......##.......=====.#',
  '#.......##......##......##.............#',
  '#.......##......##......##....#........#',
  '########################################',
  '########################################',
];
const LEDGES = makeLevel(LEDGE_ROWS, { spawn: [2, 9] });

describe('ledge grab and climb', () => {
  it('a jump at a 2-tile wall catches its edge as Kes leaves the ground; Up climbs it in 0.55 s', () => {
    const h = new Harness(LEDGES);
    h.standAt(512 - PLAYER_SIZE.halfW, 640);
    const events = h.step(JUMP);
    expect(events.find((e) => e.type === 'grabbed')).toMatchObject({ kind: 'ledge' });
    expect(h.player.mode).toBe('hang');
    expect(h.player.y).toBe(512 + P.ledge.reachU);
    const ticks = h.until((s) => s.player.mode === 'ground', UP);
    expect(h.eventsOf('climbed')).toHaveLength(1);
    expect(ticks).toBeGreaterThanOrEqual(Ticks.climbUp);
    expect(ticks).toBeLessThanOrEqual(Ticks.climbUp + 8);
    expect(h.player.y).toBe(512);
    expect(h.player.x).toBe(512 + PLAYER_SIZE.halfW + 4);
    expect(h.player.grounded).toBe(true);
  });

  it('a 3-tile edge is caught near the apex; a new Jump press climbs it', () => {
    const h = new Harness(LEDGES);
    h.standAt(1024 - PLAYER_SIZE.halfW, 640);
    h.step(JUMP);
    h.until((s) => s.player.mode === 'hang', JUMP);
    expect(h.player.y).toBe(448 + P.ledge.reachU);
    h.run(10, JUMP); // still holding the take-off press: no climb
    expect(h.player.mode).toBe('hang');
    h.step(input());
    h.step(JUMP);
    expect(h.player.mode).toBe('climbUp');
    h.until((s) => s.player.mode === 'ground', input());
    expect(h.player.y).toBe(448);
  });

  it('a 4-tile wall is out of reach', () => {
    const h = new Harness(LEDGES);
    h.standAt(1536 - PLAYER_SIZE.halfW, 640);
    h.step(JUMP);
    h.until((s) => s.player.grounded, input());
    expect(h.eventsOf('grabbed')).toHaveLength(0);
    expect(h.player.y).toBe(640);
  });

  it('only edges Kes faces are caught', () => {
    const h = new Harness(LEDGES);
    h.standAt(512 - PLAYER_SIZE.halfW, 640);
    h.player.facing = -1;
    h.step(JUMP);
    h.until((s) => s.player.grounded, input());
    expect(h.eventsOf('grabbed')).toHaveLength(0);
  });

  it('Down lets go, and the edge is not caught again on the way down', () => {
    const h = new Harness(LEDGES);
    h.standAt(1024 - PLAYER_SIZE.halfW, 640);
    h.step(JUMP);
    h.until((s) => s.player.mode === 'hang', input());
    h.step(DOWN);
    expect(h.player.mode).toBe('air');
    h.until((s) => s.player.grounded, input());
    expect(h.eventsOf('grabbed')).toHaveLength(1);
    expect(h.player.y).toBe(640);
  });

  it('holding Down while falling past an edge does not grab it', () => {
    const h = new Harness(LEDGES);
    h.placePlayer(1024 - PLAYER_SIZE.halfW, 300);
    h.until((s) => s.player.grounded, DOWN);
    expect(h.eventsOf('grabbed')).toHaveLength(0);
  });
});

describe('lit ledge corners (Art Bible v2: things Kes can use catch the light)', () => {
  it('lists the corners Kes can hang from, on both sides of a wall, and not a block too low to hang from', () => {
    const corners = ledgeCorners(LEDGES).map((c) => `${String(c.x)},${String(c.y)},${String(c.side)}`);
    expect(corners).toEqual(
      expect.arrayContaining([
        '512,512,-1',
        '640,512,1',
        '1024,448,-1',
        '1152,448,1',
        '1536,384,-1',
        '1664,384,1',
      ]),
    );
    expect(corners).toHaveLength(6); // the 1-tile block is vaulted; hanging from it would put the feet in the floor
  });
});

describe('bars (catwalk edges) and shimmy', () => {
  function hangFromBar(): Harness {
    const h = new Harness(LEDGES);
    h.standAt(2200, 640);
    h.step(JUMP);
    h.until((s) => s.player.mode === 'hangBar', input());
    return h;
  }

  it('a jump under a catwalk 3 tiles up catches it on the way down', () => {
    const h = hangFromBar();
    expect(h.player.y).toBe(448 + P.ledge.reachU);
    expect(h.eventsOf('grabbed')[0]).toMatchObject({ kind: 'bar' });
  });

  it('shimmies at 70 u/s and stops at the end of the bar', () => {
    const h = hangFromBar();
    const x0 = h.player.x;
    h.run(60, RUN_R);
    expect(h.player.x).toBeCloseTo(x0 + P.ledge.shimmyUps, 6);
    h.run(600, RUN_R);
    expect(h.player.mode).toBe('hangBar');
    expect(h.player.x).toBeLessThan(2432);
    expect(h.player.x).toBeGreaterThan(2432 - 2);
  });

  it('Up pulls up through the catwalk onto it', () => {
    const h = hangFromBar();
    const x = h.player.x;
    h.until((s) => s.player.mode === 'ground', UP);
    expect(h.player.y).toBe(448);
    expect(h.player.x).toBe(x);
  });

  it('dropping through the catwalk falls past it: the hands never catch it again, on any planet', () => {
    for (const planet of PLANET_IDS) {
      const h = new Harness(makeLevel(LEDGE_ROWS, { planet, spawn: [2, 9] }));
      h.standAt(2200, 448);
      expect(h.step(input({ moveY: 1, held: Button.Jump })).some((e) => e.type === 'droppedThrough')).toBe(
        true,
      );
      h.until((s) => s.player.grounded, input(), 120);
      expect(h.eventsOf('grabbed'), planet).toHaveLength(0);
      expect(h.player.y, planet).toBe(640);
    }
  });
});

describe('vault (0.35 s)', () => {
  it('running into a 1-tile block vaults onto it and keeps running', () => {
    const h = new Harness(LEDGES);
    h.standAt(1800, 640);
    h.until((s) => s.player.mode === 'vault', RUN_R, 120);
    expect(h.eventsOf('climbed')[0]).toMatchObject({ kind: 'vault' });
    const ticks = h.until((s) => s.player.mode === 'ground', RUN_R);
    expect(ticks).toBe(Ticks.vault);
    expect(h.player.y).toBe(576);
    expect(h.player.vx).toBe(P.runSpeedUps);
  });

  it('a 2-tile wall is not vaulted', () => {
    const h = new Harness(LEDGES);
    h.standAt(400, 640);
    h.run(60, RUN_R);
    expect(h.eventsOf('climbed')).toHaveLength(0);
    expect(h.player.x).toBe(512 - PLAYER_SIZE.halfW);
  });
});

/** Floor top y = 640; a pipe at head height (row 8, underside y = 576) over cols 10–11 only. */
const PIPE = makeLevel(
  [
    '##########################',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#.........##.............#',
    '#........................#',
    '##########################',
    '##########################',
  ],
  { spawn: [2, 9] },
);

/** The tunnel of `TUNNEL`, but the floor ends under it at x = 704 (col 11): a slide carries off the edge. */
const TUNNEL_EDGE = makeLevel(
  [
    '##########################',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#.........######.........#',
    '#........................#',
    '###########.........######',
    '###########.........######',
  ],
  { spawn: [2, 9] },
);

/** Floor top y = 640; a 1-tile-high tunnel under a block at cols 10–15 (underside y = 576). */
const TUNNEL = makeLevel(
  [
    '##########################',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#.........######.........#',
    '#........................#',
    '##########################',
    '##########################',
  ],
  { spawn: [2, 9] },
);

describe('crouch and crawl (automatic, Step 4e part 2)', () => {
  it('Down never crouches: on open floor it does nothing', () => {
    const h = new Harness(TUNNEL);
    h.run(20, DOWN);
    expect(h.player.crouching).toBe(false);
    h.run(30, input({ moveX: 1, moveY: 1 }));
    expect(h.player.crouching).toBe(false);
    expect(h.player.vx).toBe(P.runSpeedUps);
  });

  it('walking into a 1-tile gap crouches by himself and crawls at 100 u/s', () => {
    const h = new Harness(TUNNEL);
    h.standAt(560, 640);
    h.until((s) => s.player.crouching, WALK_R, 60);
    // Crouched just before the gap's mouth, so he never bumps into it.
    expect(h.player.x + CROUCH_SIZE.halfW).toBeLessThanOrEqual(640);
    expect(bodySize(h.player)).toBe(CROUCH_SIZE);
    h.run(40, WALK_R);
    expect(h.player.x).toBeGreaterThan(640 + CROUCH_SIZE.halfW);
    expect(h.player.crouching).toBe(true);
    expect(h.player.vx).toBe(P.crouchSpeedUps);
    expect(h.eventsOf('slid')).toHaveLength(0);
  });

  it('a tiptoe crawls slower than a full push: the crawl never outpaces the stick', () => {
    const h = new Harness(TUNNEL);
    crouchAt(h, 700);
    h.run(60, input({ moveX: 0.25 }));
    expect(h.player.crouching).toBe(true);
    expect(h.player.vx).toBeCloseTo(paceFor(stick(0.25)), 6);
    expect(h.player.vx).toBeLessThan(P.crouchSpeedUps);
  });

  it('stays down while there is no room, and stands up by himself at the far end', () => {
    const h = new Harness(TUNNEL);
    crouchAt(h, 700);
    h.run(10, RUN_R);
    h.run(10, input()); // stopped inside: no room to stand
    expect(h.player.crouching).toBe(true);
    h.until((s) => !s.player.crouching, RUN_R, 300);
    expect(h.player.x).toBeGreaterThan(1024 - CROUCH_SIZE.halfW);
    expect(roomFor({ level: TUNNEL, platforms: [] }, h.player.x, h.player.y)).toBe(false);
  });

  it('standing still in front of the gap, he stays standing; pushing at it from the side away does nothing', () => {
    const h = new Harness(TUNNEL);
    h.standAt(560, 640);
    h.run(20, input());
    expect(h.player.crouching).toBe(false);
    h.run(20, input({ moveX: -0.5 }));
    expect(h.player.crouching).toBe(false);
  });

  it('crouching lowers the hurtbox with the collider', () => {
    const h = new Harness(TUNNEL);
    const standing = hurtBox(h.player);
    crouchAt(h, 700);
    h.run(10, WALK_R);
    const crouched = hurtBox(h.player);
    expect(h.player.crouching).toBe(true);
    expect(standing.bottom - standing.top).toBe(P.hurtboxU.height);
    expect(crouched.bottom - crouched.top).toBe(
      P.hurtboxU.height - (PLAYER_SIZE.height - CROUCH_SIZE.height),
    );
  });

  it('a pipe at head height works like a tunnel: he crouches under it and stands after', () => {
    const h = new Harness(PIPE);
    h.standAt(200, 640);
    h.until((s) => s.player.crouching, RUN_R, 120);
    h.until((s) => !s.player.crouching, RUN_R, 120);
    expect(h.player.x).toBeGreaterThan(640 + 64);
  });
});

/** Runs right until Kes is fast enough to slide. */
function runUp(h: Harness): void {
  h.until((s) => s.player.vx >= P.slide.minSpeedUps, RUN_R, 60);
}

describe('slide (automatic: running into a low gap, 0.45 s, about 200 u)', () => {
  it('a run at the gap slides in: 520 to 370 u/s over 0.45 s with the 48 u collider, then crawling', () => {
    const h = new Harness(TUNNEL);
    h.standAt(200, 640);
    runUp(h);
    let x0 = h.player.x;
    let events: readonly SimulationEvent[] = [];
    h.until(
      (s) => {
        if (s.player.mode === 'slide') return true;
        x0 = s.player.x;
        return false;
      },
      RUN_R,
      120,
    );
    events = h.events.filter((e) => e.type === 'slid');
    expect(events).toHaveLength(1);
    // The slide starts just before the mouth, at most 24 u plus a tick of running away.
    expect(640 - (x0 + PLAYER_SIZE.halfW)).toBeLessThanOrEqual(24 + P.runSpeedUps * DT);
    expect(bodySize(h.player)).toBe(SLIDE_SIZE);
    expect(h.player.vx).toBe(P.slide.startUps);
    // The slide's first tick ran with the tick that started it.
    const ticks = h.until((s) => s.player.mode !== 'slide', RUN_R) + 1;
    expect(ticks).toBe(Ticks.slide);
    let distance = 0;
    for (let n = 1; n <= Ticks.slide; n += 1) distance += slideSpeed(n) * DT;
    expect(h.player.x - x0).toBeCloseTo(distance, 6);
    expect(distance).toBeGreaterThan(190);
    expect(distance).toBeLessThan(210);
    expect(slideSpeed(Ticks.slide)).toBe(P.slide.endUps);
    expect(h.player.crouching).toBe(true);
    expect(h.player.vx).toBe(P.crouchSpeedUps);
  });

  it('Down at a run on open floor does not slide; walking into the gap crawls instead', () => {
    const run = new Harness(TUNNEL);
    run.standAt(100, 640);
    runUp(run);
    run.run(10, SLIDE_R);
    expect(run.player.mode).toBe('ground');
    expect(run.player.crouching).toBe(false);
    const walk = new Harness(TUNNEL);
    walk.standAt(560, 640);
    walk.run(60, WALK_R);
    expect(walk.player.crouching).toBe(true);
    expect(run.eventsOf('slid').length + walk.eventsOf('slid').length).toBe(0);
  });

  it('no cooldown: back out, run at it again, and he slides again', () => {
    const h = new Harness(TUNNEL);
    h.standAt(100, 640);
    h.until((s) => s.player.mode === 'slide', RUN_R, 120);
    h.until((s) => s.player.mode !== 'slide', RUN_R);
    h.until((s) => !s.player.crouching, input({ moveX: -1 }), 300);
    h.until((s) => s.player.x < 300, input({ moveX: -1 }), 300);
    h.until((s) => s.player.mode === 'slide', RUN_R, 120);
    expect(h.eventsOf('slid')).toHaveLength(2);
  });

  it('is ground only: running at the gap in the air does not slide', () => {
    const h = new Harness(TUNNEL);
    h.standAt(200, 640);
    runUp(h);
    h.step(input({ moveX: 1, held: Button.Jump }));
    h.until((s) => s.player.vy > 0, RUN_R, 60);
    expect(h.eventsOf('slid')).toHaveLength(0);
    expect(h.player.mode).toBe('air');
  });

  it('sliding off an edge falls with coyote time', () => {
    const h = new Harness(TUNNEL_EDGE);
    h.standAt(200, 640);
    h.until((s) => s.player.mode === 'slide', RUN_R, 120);
    h.until((s) => s.player.mode !== 'slide', RUN_R);
    expect(h.eventsOf('slid')).toHaveLength(1);
    expect(h.player.mode).toBe('air');
    expect(h.player.coyoteAvailable).toBe(true);
  });
});

/** A tall shaft: floor top y = 2560 (row 40). */
function shaft(planet: PlanetId): ReturnType<typeof makeLevel> {
  const rows: string[] = ['##########'];
  for (let r = 1; r < 40; r += 1) rows.push('#........#');
  rows.push('##########', '##########');
  return makeLevel(rows, { planet, spawn: [4, 39] });
}

/** Drops Kes `tiles` tiles from rest; returns what happened on landing. */
function drop(planet: PlanetId, tiles: number, invulnerable = false): { hard: boolean; died: boolean } {
  const h = new Harness(shaft(planet), 1, 1, 'normal', { invulnerable, hazardNoDamage: false });
  h.placePlayer(300, 2560 - tiles * 64);
  h.until((s) => s.player.grounded || s.player.mode === 'dead', input(), 600);
  const landed = h.eventsOf('landed')[0];
  return {
    hard: landed?.type === 'landed' && landed.hard,
    died: h.eventsOf('died').some((e) => e.type === 'died' && e.cause === 'fall'),
  };
}

describe('hard landings and deadly falls (by impact speed)', () => {
  it('at 1.0 g: up to 4 tiles clean, 5–7 hard, 8 or more deadly', () => {
    for (const t of [1, 2, 3, 4]) expect(drop('obsidian', t)).toEqual({ hard: false, died: false });
    for (const t of [5, 6, 7]) expect(drop('obsidian', t)).toEqual({ hard: true, died: false });
    for (const t of [8, 12]) expect(drop('obsidian', t)).toEqual({ hard: true, died: true });
  });

  it('on Kepler (0.58 g) longer falls are forgiven: up to 7 clean, 8–13 hard, 14 or more deadly', () => {
    for (const t of [4, 7]) expect(drop('kepler', t)).toEqual({ hard: false, died: false });
    for (const t of [8, 13]) expect(drop('kepler', t)).toEqual({ hard: true, died: false });
    expect(drop('kepler', 14)).toEqual({ hard: true, died: true });
  });

  it('the invulnerable assist survives any fall', () => {
    expect(drop('obsidian', 12, true)).toEqual({ hard: true, died: false });
  });

  it('a hard landing holds Kes down for 0.5 s with no control', () => {
    const h = new Harness(shaft('obsidian'));
    h.placePlayer(300, 2560 - 6 * 64);
    h.until((s) => s.player.grounded, input());
    expect(h.player.mode).toBe('hardLanding');
    h.run(Ticks.hardLanding - 1, RUN_R);
    expect(h.player.x).toBe(300);
    expect(h.player.mode).toBe('hardLanding');
    h.run(5, RUN_R);
    expect(h.player.mode).toBe('ground');
    expect(h.player.x).toBeGreaterThan(300);
  });
});

/**
 * Floor top y = 640. A ladder at col 9 (x 576–640, centre 608) rows 6–9 beside a ledge at cols 10–14
 * whose top is y = 384; roots at col 20 rows 6–9 under a shelf at cols 21–24 (top 384).
 */
const LADDERS = makeLevel(
  [
    '##########################',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........H#####.....R#####',
    '#........H#####.....R#####',
    '#........H#####.....R#####',
    '#........H#####.....R#####',
    '##########################',
    '##########################',
  ],
  { spawn: [2, 9] },
);

describe('ladders and roots', () => {
  it('Up at a ladder grabs it (centred) and climbs at 120 u/s to stand on top', () => {
    const h = new Harness(LADDERS);
    h.standAt(600, 640);
    const events = h.step(UP);
    expect(events.find((e) => e.type === 'grabbed')).toMatchObject({ kind: 'ladder' });
    expect(h.player.mode).toBe('ladder');
    expect(h.player.x).toBe(608);
    h.run(60, UP);
    expect(h.player.y).toBeCloseTo(640 - P.climb.upUps, 6);
    h.until((s) => s.player.mode === 'ground', UP);
    expect(h.player.y).toBe(384);
    h.run(30, RUN_R);
    expect(h.player.y).toBe(384);
    expect(h.player.x).toBeGreaterThan(700);
  });

  it('Down on the top climbs down at 180 u/s and stands at the bottom', () => {
    const h = new Harness(LADDERS);
    h.standAt(608, 384);
    h.step(DOWN);
    expect(h.player.mode).toBe('ladder');
    const y = h.player.y;
    h.run(30, DOWN);
    expect(h.player.y).toBeCloseTo(y + P.climb.downUps / 2, 6);
    h.until((s) => s.player.mode === 'ground', DOWN);
    expect(h.player.y).toBe(640);
  });

  it('Jump with a direction leaps off sideways; Jump alone lets go', () => {
    const h = new Harness(LADDERS);
    h.standAt(608, 640);
    h.run(30, UP);
    const events = h.step(input({ moveX: -1, held: Button.Jump }));
    expect(has(events, 'jumped')).toBe(true);
    expect(h.player.mode).toBe('air');
    expect(h.player.vx).toBeLessThan(-P.climb.leapVxUps + 1);
    const k = new Harness(LADDERS);
    k.standAt(608, 640);
    k.run(30, UP);
    k.step(JUMP);
    expect(k.player.mode).toBe('air');
    expect(k.player.vx).toBe(0);
    expect(k.eventsOf('jumped')).toHaveLength(0);
  });

  it('holding Up in the air catches a ladder', () => {
    const h = new Harness(LADDERS);
    h.standAt(560, 640);
    h.step(input({ moveX: 1, held: Button.Jump }));
    h.until((s) => s.player.mode === 'ladder', input({ moveX: 0.3, moveY: -1 }), 60);
    expect(h.player.x).toBe(608);
  });

  it('roots climb the same way', () => {
    const h = new Harness(LADDERS);
    h.standAt(1312, 640);
    h.until((s) => s.player.mode === 'ground' && s.player.y === 384, UP, 300);
    expect(h.eventsOf('grabbed')[0]).toMatchObject({ kind: 'ladder' });
  });
});

/**
 * Floor top y = 640 (row 10). A 45° hill: '/' at (11, 9) and (12, 8), plateau top y = 512 at cols 13–14,
 * '\' at (15, 8) and (16, 9). A 26.6° hill: 'aA' at cols 22–23 (row 9) up to y = 576, flat at cols 24–25,
 * 'Dd' at cols 26–27 down again.
 */
const HILLS = makeLevel(
  [
    '########################################',
    '#......................................#',
    '#......................................#',
    '#......................................#',
    '#......................................#',
    '#......................................#',
    '#......................................#',
    '#......................................#',
    '#.........../##\\.......................#',
    '#........../####\\.....aA##Dd...........#',
    '########################################',
    '########################################',
  ],
  { spawn: [2, 9] },
);

describe('ramps (45° and 26.6°)', () => {
  it('runs up a 45° ramp without leaving the ground, at 75% speed', () => {
    const h = new Harness(HILLS);
    h.standAt(600, 640);
    let airborne = 0;
    let minUphill = Number.POSITIVE_INFINITY;
    while (h.player.x < 13.5 * 64) {
      h.step(RUN_R);
      if (!h.player.grounded) airborne += 1;
      if (h.player.groundGradient === -1) minUphill = Math.min(minUphill, h.player.vx);
    }
    expect(airborne).toBe(0);
    expect(h.player.y).toBe(512);
    expect(minUphill).toBeCloseTo(P.runSpeedUps * P.uphillFactor.steep, 6);
  });

  it('runs down a 45° ramp without leaving the ground', () => {
    const h = new Harness(HILLS);
    h.standAt(13.5 * 64, 512);
    let airborne = 0;
    while (h.player.x < 18 * 64) {
      h.step(RUN_R);
      if (!h.player.grounded) airborne += 1;
    }
    expect(airborne).toBe(0);
    expect(h.player.y).toBe(640);
  });

  it('rests on its uphill corner and never slides', () => {
    const h = new Harness(HILLS);
    h.standAt(11.5 * 64, 600);
    const { x, y } = h.player;
    // Uphill (right) corner at x + 20 on the '/' cell (11, 9): surface y = 640 - (x + 20 - 704).
    expect(y).toBeCloseTo(640 - (x + PLAYER_SIZE.halfW - 704), 6);
    h.run(120, input());
    expect(h.player.x).toBe(x);
    expect(h.player.y).toBe(y);
    expect(h.player.groundGradient).toBe(-1);
    // The sprite is lowered by the gap under its centre (`slopeSink`): the half-width at 45°.
    expect(slopeSink(h.level, x, y, 32)).toBeCloseTo(PLAYER_SIZE.halfW, 6);
  });

  it('climbs the gentle ramp at 90% speed with gradient -0.5', () => {
    const h = new Harness(HILLS);
    h.standAt(1300, 640);
    let seen = false;
    while (h.player.x < 24.5 * 64) {
      h.step(RUN_R);
      expect(h.player.grounded).toBe(true);
      if (h.player.groundGradient === -0.5 && h.player.x > 22.5 * 64) {
        seen = true;
        expect(h.player.vx).toBeCloseTo(P.runSpeedUps * P.uphillFactor.gentle, 6);
      }
    }
    expect(seen).toBe(true);
    expect(h.player.y).toBe(576);
  });

  it('a jump from a ramp lands back on it', () => {
    const h = new Harness(HILLS);
    h.standAt(11.6 * 64, 600);
    h.step(JUMP);
    h.until((s) => s.player.grounded, input());
    expect(h.eventsOf('landed')).toHaveLength(2); // standAt's settle, then the jump's landing
    expect(h.player.groundGradient).toBe(-1);
  });

  it('sight lines pass over a ramp and stop below its surface', () => {
    // Across the '/' cell (11, 9) at y 620: the surface there is at x 724, so the ray enters at x 724.
    expect(raycastTiles(HILLS, 650, 620, 760, 620)).toBeCloseTo((724 - 650) / 110, 6);
    expect(raycastTiles(HILLS, 650, 600, 700, 600)).toBeNull();
  });
});
