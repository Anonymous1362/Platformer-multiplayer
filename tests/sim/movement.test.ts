import { describe, expect, it } from 'vitest';
import { moveY, type CollisionWorld } from '../../src/core/Collision';
import { DT, GameConfig, jumpVelocity, Ticks } from '../../src/core/GameConfig';
import type { PlanetId } from '../../src/core/Ids';
import { Button } from '../../src/core/InputTypes';
import { flatLevel, Harness, input, makeLevel } from '../fixtures/levels';

/** Walking, running, skidding, the fixed jump and its forgiveness (GAME_DESIGN §3.1). */

const P = GameConfig.player;
const JUMP = input({ held: Button.Jump });
const RUN_R = input({ moveX: 1 });
const RUN_JUMP_R = input({ moveX: 1, held: Button.Jump });

/** Ledge on the left (cols 0–8, top y = 448), floor two tiles lower (top y = 576). */
const LEDGE = makeLevel(
  [
    '####################',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#########..........#',
    '#########..........#',
    '####################',
  ],
  { spawn: [3, 6] },
);

describe('walk, run and stop (GAME_DESIGN §3.1)', () => {
  it('a full stick runs at 330 u/s, reached in 0.15 s', () => {
    const h = new Harness(flatLevel());
    const ticks = h.until((s) => s.player.vx === P.runSpeedUps, RUN_R);
    expect(ticks).toBe(Math.ceil(P.runSpeedUps / (P.groundAccelUps2 * DT)));
    expect(ticks * DT).toBeCloseTo(0.15, 1);
    h.run(30, RUN_R);
    expect(h.player.vx).toBe(P.runSpeedUps);
  });

  it('a stick part-way walks at 140 u/s', () => {
    const h = new Harness(flatLevel());
    h.run(40, input({ moveX: 0.5 }));
    expect(h.player.vx).toBe(P.walkSpeedUps);
  });

  it('a stick inside the deadzone stands still', () => {
    const h = new Harness(flatLevel());
    h.run(20, input({ moveX: 0.15 }));
    expect(h.player.vx).toBe(0);
  });

  it('letting go stops from a run in 0.13 s', () => {
    const h = new Harness(flatLevel());
    h.player.vx = P.runSpeedUps;
    const ticks = h.until((s) => s.player.vx === 0, input());
    expect(ticks).toBe(Math.ceil(P.runSpeedUps / (P.groundDecelUps2 * DT)));
    expect(ticks * DT).toBeCloseTo(0.13, 1);
  });

  it('ground deceleration is 0.25x on ice', () => {
    const ice = makeLevel(['##########', '#........#', '#........#', '#........#', '%%%%%%%%%%'], {
      spawn: [4, 3],
    });
    const h = new Harness(ice);
    h.player.vx = P.runSpeedUps;
    const ticks = h.until((s) => s.player.vx === 0, input());
    expect(ticks).toBe(
      Math.ceil(P.runSpeedUps / (P.groundDecelUps2 * GameConfig.environment.ice.decelFactor * DT)),
    );
  });
});

describe('skid (reversing at speed)', () => {
  it('reversing at a run plays a 0.12 s skid, braking hard and still facing the old way', () => {
    const h = new Harness(flatLevel());
    h.run(30, RUN_R);
    const events = h.step(input({ moveX: -1 }));
    expect(events.some((e) => e.type === 'skidded')).toBe(true);
    expect(h.player.facing).toBe(1);
    expect(h.player.vx).toBeCloseTo(P.runSpeedUps - P.skid.decelUps2 * DT, 6);
    h.until((s) => s.player.skidTicks === 0, input({ moveX: -1 }));
    h.run(20, input({ moveX: -1 }));
    expect(h.player.facing).toBe(-1);
    expect(h.player.vx).toBeLessThan(0);
  });

  it('turning at walking speed does not skid', () => {
    const h = new Harness(flatLevel());
    h.run(40, input({ moveX: 0.5 }));
    const events = h.step(input({ moveX: -1 }));
    expect(events.some((e) => e.type === 'skidded')).toBe(false);
  });
});

/** Highest point of a jump from flat ground: take-off feet y minus the lowest feet y. */
function apexOf(planet: PlanetId, frame = JUMP): number {
  const h = new Harness(flatLevel(planet));
  const y0 = h.player.y;
  h.step(frame);
  let minY = h.player.y;
  for (let i = 0; i < 120 && !h.player.grounded; i += 1) {
    h.step(frame.held === 0 ? input() : frame);
    minY = Math.min(minY, h.player.y);
  }
  return y0 - minY;
}

describe('the fixed jump', () => {
  it.each(['obsidian', 'kepler', 'vulcanis', 'cryos', 'aether'] as const)(
    'reaches 72 u on %s (the take-off speed scales with √gravity)',
    (planet) => {
      expect(apexOf(planet)).toBeGreaterThan(P.jumpApexU - 1);
      expect(apexOf(planet)).toBeLessThan(P.jumpApexU + 1);
    },
  );

  it('has no variable height: a tap and a long hold peak at the same height', () => {
    const h = new Harness(flatLevel());
    const y0 = h.player.y;
    h.step(JUMP);
    let tapMin = h.player.y;
    for (let i = 0; i < 60; i += 1) {
      h.step(input());
      tapMin = Math.min(tapMin, h.player.y);
    }
    expect(y0 - tapMin).toBeCloseTo(apexOf('obsidian', JUMP), 6);
  });

  it('take-off speed is √(2·g·apex) plus half a tick of gravity', () => {
    const h = new Harness(flatLevel('kepler'));
    h.step(JUMP);
    const g = P.gravityRiseUps2 * GameConfig.planets.kepler.gravity;
    // One tick of gravity has already been applied by the end of the take-off tick.
    expect(h.player.vy).toBeCloseTo(-jumpVelocity(0.58) + g * DT, 6);
  });

  /** Runs right off the 448 ledge's edge, jumping at the last grounded tick; returns the flight's length. */
  function runningJumpLength(planet: PlanetId): number {
    const h = new Harness(flatLevel(planet));
    h.run(30, RUN_R);
    const x0 = h.player.x;
    const y0 = h.player.y;
    h.step(RUN_JUMP_R);
    h.until((s) => s.player.grounded, RUN_R);
    expect(h.player.y).toBe(y0);
    return h.player.x - x0;
  }

  it('a running jump carries 2 tiles (not 3) at 1.0 g and 3 tiles on Kepler', () => {
    const obsidian = runningJumpLength('obsidian');
    expect(obsidian).toBeGreaterThanOrEqual(2 * 64);
    expect(obsidian).toBeLessThan(3 * 64);
    expect(runningJumpLength('kepler')).toBeGreaterThanOrEqual(3 * 64);
  });

  it('there is no double jump', () => {
    const h = new Harness(flatLevel());
    h.step(JUMP);
    h.step(input());
    const events = h.step(JUMP);
    expect(events.some((e) => e.type === 'jumped')).toBe(false);
  });

  it('holding Jump never auto-repeats', () => {
    const h = new Harness(flatLevel());
    h.run(120, JUMP);
    expect(h.eventsOf('jumped')).toHaveLength(1);
  });
});

describe('air steering (±35% of run speed; pulling back brakes 50%)', () => {
  it('a standing jump drifts at most 115.5 u/s', () => {
    const h = new Harness(flatLevel());
    h.step(JUMP);
    h.run(20, RUN_R);
    expect(h.player.vx).toBeCloseTo(P.airSteerFraction * P.runSpeedUps, 6);
  });

  it('a running jump keeps its speed with the stick released, and pulling back brakes it by 50%', () => {
    const h = new Harness(flatLevel());
    h.run(30, RUN_R);
    h.step(RUN_JUMP_R);
    h.run(5, input());
    expect(h.player.vx).toBe(P.runSpeedUps);
    h.run(10, input({ moveX: -1 }));
    expect(h.player.grounded).toBe(false);
    expect(h.player.vx).toBeCloseTo(P.runSpeedUps * (1 - P.airBrakeFraction), 6);
  });
});

describe('coyote time (90 ms = 5 ticks)', () => {
  function walkOff(): Harness {
    const h = new Harness(LEDGE);
    h.standAt(560, 448);
    h.until((s) => !s.player.grounded, RUN_R);
    expect(h.player.airTicks).toBe(1);
    return h;
  }

  it('a jump pressed up to 5 ticks after walking off still jumps', () => {
    const h = walkOff();
    h.until((s) => s.player.airTicks === Ticks.coyote, input());
    const events = h.step(JUMP);
    expect(events.some((e) => e.type === 'jumped')).toBe(true);
    expect(h.player.vy).toBeLessThan(0);
  });

  it('one tick later it does not', () => {
    const h = walkOff();
    h.until((s) => s.player.airTicks === Ticks.coyote + 1, input());
    const events = h.step(JUMP);
    expect(events.some((e) => e.type === 'jumped')).toBe(false);
  });
});

describe('jump buffer (150 ms = 9 ticks)', () => {
  /** Drops the player from 150 u up; returns the tick index of the landing step. */
  function landingStep(): number {
    const h = new Harness(flatLevel());
    h.placePlayer(300, h.level.spawn.y - 150);
    return h.until((s) => s.player.grounded, input());
  }

  function dropWithPressAt(pressStep: number): Harness {
    const h = new Harness(flatLevel());
    h.placePlayer(300, h.level.spawn.y - 150);
    for (let i = 0; i < 40; i += 1) h.step(i === pressStep ? JUMP : input());
    return h;
  }

  // The press tick counts as the buffer's first tick, as before: a 9-tick buffer jumps on the first grounded
  // tick when pressed up to 8 ticks before it.
  it('a press up to 8 ticks before the first grounded tick jumps on it', () => {
    const firstGrounded = landingStep();
    const h = dropWithPressAt(firstGrounded - (Ticks.jumpBuffer - 1));
    expect(h.eventsOf('jumped')).toHaveLength(1);
    expect(h.eventsOf('jumped')[0]?.tick).toBe((h.eventsOf('landed')[0]?.tick ?? -2) + 1);
  });

  it('an earlier press is forgotten', () => {
    const firstGrounded = landingStep();
    const h = dropWithPressAt(firstGrounded - Ticks.jumpBuffer);
    expect(h.eventsOf('jumped')).toHaveLength(0);
  });
});

/** A ceiling block over columns 5–8 (x 320–576, underside y = 448); floor top y = 704. */
const CEILING = makeLevel(
  [
    '############',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#....####..#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '############',
  ],
  { spawn: [1, 10] },
);

describe('corner correction (10 u)', () => {
  /** Starts a full jump with the head 40 u under the block's underside; returns the highest feet y. */
  function jumpUnder(x: number): { h: Harness; minY: number } {
    const h = new Harness(CEILING);
    h.placePlayer(x, 448 + P.colliderU.height + 40);
    h.player.vy = -jumpVelocity(1);
    let minY = h.player.y;
    for (let i = 0; i < 30; i += 1) {
      h.step(input());
      minY = Math.min(minY, h.player.y);
    }
    return { h, minY };
  }

  it('a head clipping a ceiling corner by 8 u slips past', () => {
    // The block's left edge is x 320; a body centred at 308 overlaps it by 8 u.
    const { h, minY } = jumpUnder(308);
    expect(h.player.x).toBe(300);
    expect(minY).toBeLessThan(448 + P.colliderU.height);
  });

  it('a 12 u clip bonks: the head stops at the ceiling', () => {
    const { minY } = jumpUnder(312);
    expect(minY).toBe(448 + P.colliderU.height);
  });

  it('never nudges into a wall (the nudged box must be free at both heights)', () => {
    const level = makeLevel(
      ['##########', '#........#', '#........#', '#....####.', '#........#', '#........#', '##########'].map(
        (r) => r.padEnd(10, '#').slice(0, 10),
      ),
      {
        spawn: [1, 5],
        objects: [
          {
            id: 'post',
            type: 'moving_platform',
            x: 1,
            y: 4,
            path: [
              [1, 4],
              [1, 5],
            ],
            speedUps: 1,
            waitMs: 0,
            oneWay: false,
            w: 0.5,
            h: 1,
          },
        ],
      },
    );
    const def = level.platforms[0];
    if (!def) throw new Error('no platform');
    const post = {
      x: 281 - def.w,
      y: 200,
      prevX: 281 - def.w,
      prevY: 200,
      target: 1,
      dir: 1 as const,
      waitTicks: 0,
    };
    const world: CollisionWorld = { level, platforms: [post] };
    const r = moveY(world, 301, 256 + 88 + 2, -6, {
      ignoreOneWay: false,
      cornerCorrection: true,
      preferDir: -1,
    });
    expect(r.bonked).toBe(true);
    expect(r.cornerShift).toBe(0);
    expect(r.y).toBe(256 + 88);
  });
});

/** Floor top y = 704; a 48 u lip (cols 3–4) and a 1-tile step (cols 7–8, top 640). */
const STEPS = makeLevel(
  [
    '############',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#......##..#',
    '############',
  ],
  { spawn: [1, 10] },
);

describe('step-ups', () => {
  it('walking into a ledge 48 u above the feet steps onto it', () => {
    const h = new Harness(STEPS);
    h.standAt(400, 704);
    // Raise the floor under the player's path to 48 u below the step: stand on a 16 u lip instead.
    h.placePlayer(448 - 20 - 2, 640 + 48);
    h.player.vx = P.walkSpeedUps;
    h.player.grounded = true;
    h.player.mode = 'ground';
    h.player.coyoteAvailable = true;
    h.step(input({ moveX: 0.5 }));
    expect(h.player.y).toBe(640);
    expect(h.player.grounded).toBe(true);
  });

  it('in the air only lips up to 14 u are stepped over', () => {
    const h = new Harness(STEPS);
    h.placePlayer(448 - 20 - 2, 640 + 10);
    h.player.vx = P.runSpeedUps;
    h.step(RUN_R);
    expect(h.player.y).toBe(640);
    const k = new Harness(STEPS);
    k.placePlayer(448 - 20 - 2, 640 + 20);
    k.player.vx = P.runSpeedUps;
    k.step(RUN_R);
    expect(k.player.x).toBe(448 - 20);
  });
});

/** One-way platforms at rows 5 (top 320) and 8 (top 512), columns 2–7; floor top y = 704. */
const ONE_WAY = makeLevel(
  [
    '##########',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#.======.#',
    '#........#',
    '#........#',
    '#.======.#',
    '#........#',
    '#........#',
    '##########',
  ],
  { spawn: [1, 10] },
);

describe('one-way platforms and drop-through (N2)', () => {
  it('jumping up through from below never bonks, and the fall lands on top', () => {
    const h = new Harness(ONE_WAY);
    h.placePlayer(300, 512 + 60);
    h.player.vy = -jumpVelocity(1);
    h.until((s) => s.player.grounded, input());
    expect(h.player.y).toBe(512);
  });

  it('catches a fall from above at terminal speed (no tunneling)', () => {
    const h = new Harness(ONE_WAY, 1, 1, 'normal', { invulnerable: true, hazardNoDamage: false });
    h.placePlayer(300, 200);
    h.player.vy = P.terminalFallUps;
    h.until((s) => s.player.grounded, input({ moveY: 1 }));
    expect(h.player.y).toBe(320);
  });

  it('Down + Jump drops through; the 150 ms grace prevents re-landing; the next platform catches', () => {
    const h = new Harness(ONE_WAY);
    h.placePlayer(300, 250);
    h.until((s) => s.player.grounded, input());
    expect(h.player.y).toBe(320);
    const events = h.step(input({ moveY: 1, held: Button.Jump }));
    expect(events.some((e) => e.type === 'droppedThrough')).toBe(true);
    expect(events.some((e) => e.type === 'jumped')).toBe(false);
    expect(h.player.dropGraceTicks).toBe(Ticks.dropThroughGrace);
    h.until((s) => s.player.grounded, input({ moveY: 1 }));
    expect(h.player.y).toBe(512); // the lower platform, not the one it left
  });

  it('Down + Jump on solid ground is a normal jump', () => {
    const h = new Harness(ONE_WAY);
    h.standAt(300, 704);
    const events = h.step(input({ moveY: 1, held: Button.Jump }));
    expect(events.some((e) => e.type === 'jumped')).toBe(true);
  });
});
