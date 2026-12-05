import { describe, expect, it } from 'vitest';
import { DT, GameConfig, Ticks } from '../../src/core/GameConfig';
import { PLANET_IDS, type PlanetId } from '../../src/core/Ids';
import { Button } from '../../src/core/InputTypes';
import { flatLevel, Harness, input } from '../fixtures/levels';

/**
 * Derived reach of the fixed jump (GAME_DESIGN §3.1): the same 72 u apex everywhere, a flight that
 * lengthens as gravity drops. Measured from a full run; tests pin these within ±2 u. Level design reads
 * gap widths from this table.
 */
const EXPECTED: Readonly<Record<PlanetId, { apexU: number; flatDistanceU: number }>> = {
  kepler: { apexU: 72, flatDistanceU: 198 },
  vulcanis: { apexU: 72, flatDistanceU: 148.5 },
  cryos: { apexU: 72, flatDistanceU: 154 },
  aether: { apexU: 72, flatDistanceU: 176 },
  obsidian: { apexU: 72, flatDistanceU: 154 },
};

const P = GameConfig.player;
const RUN = input({ moveX: 1 });
const RUN_AND_JUMP = input({ moveX: 1, held: Button.Jump });

/** Runs to full speed, then jumps; Jump stays held (it changes nothing: the arc is fixed). */
function measureJump(planet: PlanetId): { apexU: number; distanceU: number } {
  const h = new Harness(flatLevel(planet));
  const p = h.player;
  const floorY = p.y;
  h.run(30, RUN);
  expect(p.vx).toBe(P.runSpeedUps);
  const takeoffX = p.x;
  let minY = p.y;
  h.step(RUN_AND_JUMP);
  expect(h.eventsOf('jumped')).toHaveLength(1);
  h.until((s) => {
    minY = Math.min(minY, s.player.y);
    return s.player.grounded;
  }, RUN_AND_JUMP);
  return { apexU: floorY - minY, distanceU: p.x - takeoffX };
}

describe('derived reach (GAME_DESIGN §3.1)', () => {
  for (const planet of PLANET_IDS) {
    const expected = EXPECTED[planet];
    it(`${planet}: apex ${String(expected.apexU)} u, running flight ${String(expected.flatDistanceU)} u`, () => {
      const r = measureJump(planet);
      expect(Math.abs(r.apexU - expected.apexU)).toBeLessThanOrEqual(2);
      expect(Math.abs(r.distanceU - expected.flatDistanceU)).toBeLessThanOrEqual(2);
    });

    it(`${planet}: jump plus arms reaches an edge 3 tiles up`, () => {
      expect(expected.apexU + P.ledge.reachU).toBeGreaterThanOrEqual(3 * GameConfig.world.tileSizeU);
    });
  }

  it('the slide covers about 200 u in 0.45 s', () => {
    const h = new Harness(flatLevel('obsidian'));
    h.until((s) => s.player.vx >= P.slide.minSpeedUps, input({ moveX: 1 }), 60);
    const startX = h.player.x;
    h.step(input({ moveX: 1, moveY: 1 }));
    h.run(Ticks.slide - 1, input({ moveX: 1, moveY: 1 }));
    expect(h.player.mode).toBe('ground');
    expect(h.player.crouching).toBe(true);
    expect(h.player.x - startX).toBeGreaterThan(190);
    expect(h.player.x - startX).toBeLessThan(210);
    expect(Ticks.slide * DT).toBeCloseTo(P.slide.ms / 1000, 1);
  });
});
