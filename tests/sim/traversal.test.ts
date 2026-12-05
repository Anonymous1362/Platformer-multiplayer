import { describe, expect, it } from 'vitest';
import { CROUCH_SIZE, PLAYER_SIZE, SLIDE_SIZE } from '../../src/core/Collision';
import { DT, GameConfig, Ticks } from '../../src/core/GameConfig';
import { slopeSink } from '../../src/core/Ground';
import { PLANET_IDS, type PlanetId } from '../../src/core/Ids';
import { Button } from '../../src/core/InputTypes';
import { raycastTiles } from '../../src/core/LineOfSight';
import { bodySize } from '../../src/core/player/PlayerBody';
import { hurtBox } from '../../src/core/player/Hazards';
import { ledgeCorners } from '../../src/core/player/Ledges';
import { slideSpeed } from '../../src/core/player/PlayerController';
import type { SimulationEvent } from '../../src/core/SimulationTypes';
import { Harness, input, makeLevel } from '../fixtures/levels';

/** Ledges, bars, vaults, crouching, slides, landings, ladders and ramps (GAME_DESIGN §3.1). */

const P = GameConfig.player;
const JUMP = input({ held: Button.Jump });
const SLIDE_R = input({ moveX: 1, moveY: 1 });
const UP = input({ moveY: -1 });
const DOWN = input({ moveY: 1 });
const RUN_R = input({ moveX: 1 });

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

describe('crouch (hold Down)', () => {
  it('crouches to 56 u and sneaks at 100 u/s', () => {
    const h = new Harness(TUNNEL);
    h.run(40, input({ moveX: 1, moveY: 1 }));
    expect(h.player.crouching).toBe(true);
    expect(bodySize(h.player)).toBe(CROUCH_SIZE);
    expect(h.player.vx).toBe(P.crouchSpeedUps);
  });

  it('fits through a 1-tile gap and stays down until there is room to stand', () => {
    const h = new Harness(TUNNEL);
    h.standAt(560, 640);
    h.run(70, input({ moveX: 1, moveY: 1 }));
    expect(h.player.x).toBeGreaterThan(640 + CROUCH_SIZE.halfW);
    h.run(10, RUN_R); // Down released inside: no room to stand
    expect(h.player.crouching).toBe(true);
    expect(h.player.vx).toBe(P.crouchSpeedUps);
    h.until((s) => !s.player.crouching, RUN_R);
    expect(h.player.x).toBeGreaterThan(1024 - CROUCH_SIZE.halfW);
  });

  it('standing, the tunnel is a wall', () => {
    const h = new Harness(TUNNEL);
    h.standAt(560, 640);
    h.run(30, RUN_R);
    expect(h.player.x).toBe(640 - PLAYER_SIZE.halfW);
  });

  it('crouching lowers the hurtbox with the collider', () => {
    const h = new Harness(TUNNEL);
    const standing = hurtBox(h.player);
    h.step(DOWN);
    const crouched = hurtBox(h.player);
    expect(standing.bottom - standing.top).toBe(P.hurtboxU.height);
    expect(crouched.bottom - crouched.top).toBe(
      P.hurtboxU.height - (PLAYER_SIZE.height - CROUCH_SIZE.height),
    );
  });
});

/** Runs right until Kes is fast enough to slide. */
function runUp(h: Harness): void {
  h.until((s) => s.player.vx >= P.slide.minSpeedUps, RUN_R, 60);
}

describe('slide (Down at a run, 0.45 s, about 200 u)', () => {
  it('eases from 520 to 370 u/s over 0.45 s with the 48 u collider, then Kes is crouched', () => {
    const h = new Harness(TUNNEL);
    h.standAt(200, 640);
    runUp(h);
    const x0 = h.player.x;
    const events = h.step(SLIDE_R);
    expect(has(events, 'slid')).toBe(true);
    expect(h.player.mode).toBe('slide');
    expect(bodySize(h.player)).toBe(SLIDE_SIZE);
    expect(h.player.vx).toBe(P.slide.startUps);
    const ticks = h.until((s) => s.player.mode !== 'slide', SLIDE_R) + 1;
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

  it('only from a run: Down while standing or walking crouches', () => {
    const still = new Harness(TUNNEL);
    still.run(10, DOWN);
    expect(still.player.crouching).toBe(true);
    const walk = new Harness(TUNNEL);
    walk.run(30, input({ moveX: 0.5 }));
    walk.run(10, input({ moveX: 0.5, moveY: 1 }));
    expect(walk.player.crouching).toBe(true);
    expect(still.eventsOf('slid').length + walk.eventsOf('slid').length).toBe(0);
  });

  it('no cooldown, but holding Down never chains: Kes stays crouched until he runs again', () => {
    const h = new Harness(TUNNEL);
    h.standAt(100, 640);
    runUp(h);
    h.step(SLIDE_R);
    h.until((s) => s.player.mode !== 'slide', SLIDE_R);
    h.run(20, SLIDE_R);
    expect(h.eventsOf('slid')).toHaveLength(1);
    expect(h.player.crouching).toBe(true);
    h.step(RUN_R); // stands up
    runUp(h);
    h.step(SLIDE_R);
    expect(h.eventsOf('slid')).toHaveLength(2);
  });

  it('slides under a 1-tile gap and comes up crouched when only that fits', () => {
    const h = new Harness(TUNNEL);
    h.standAt(450, 640);
    runUp(h);
    h.step(SLIDE_R);
    h.until((s) => s.player.mode !== 'slide', SLIDE_R);
    expect(h.player.x).toBeGreaterThan(640);
    h.run(5, RUN_R); // Down released inside: no room to stand
    expect(h.player.crouching).toBe(true);
  });

  it('is ground only: Down in the air does not slide', () => {
    const h = new Harness(TUNNEL);
    h.standAt(200, 640);
    runUp(h);
    h.step(input({ moveX: 1, held: Button.Jump }));
    h.until((s) => s.player.vy > 0, input({ moveX: 1, moveY: 1 }), 60);
    expect(h.eventsOf('slid')).toHaveLength(0);
    expect(h.player.mode).toBe('air');
  });

  it('sliding off an edge falls with coyote time', () => {
    const h = new Harness(LEDGES);
    h.standAt(1040, 448);
    runUp(h);
    h.step(SLIDE_R);
    h.until((s) => s.player.mode !== 'slide', SLIDE_R);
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
