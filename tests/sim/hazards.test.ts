import { describe, expect, it } from 'vitest';
import { GameConfig, Ticks } from '../../src/core/GameConfig';
import type { Assists, HazardCause, SimulationEvent } from '../../src/core/SimulationTypes';
import { Harness, input, makeLevel } from '../fixtures/levels';

const TILE = GameConfig.world.tileSizeU;

/** Floor top y = 576; spikes fill columns 8–10 of the floor row; a lava strip at columns 14–15. */
const PIT_ROOM = makeLevel(
  [
    '####################',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '########^^^###~~####',
    '####################',
  ],
  { spawn: [2, 8] },
);

function causeOf(events: readonly SimulationEvent[]): HazardCause | null {
  for (const e of events) if (e.type === 'hazardHit') return e.cause;
  return null;
}

/** "Hazards don't kill" (spec 3.4): a hazard fades Kes back to safe ground instead. */
const SPARED: Assists = { invulnerable: false, hazardNoDamage: true };

function hit(h: Harness): boolean {
  return h.eventsOf('hazardHit').length > 0;
}

describe('hazards (GAME_DESIGN §4.5; safe ground from spec 4.3 for the assists)', () => {
  it('spikes kill: one hit, a 1.2 s death, then back at the spawn (the latest checkpoint) in control', () => {
    const h = new Harness(PIT_ROOM);
    h.until((s) => s.player.mode === 'dead', input({ moveX: 1 }));
    expect(causeOf(h.events)).toBe('spikes');
    const touch = h.eventsOf('hazardHit')[0];
    expect(touch?.type === 'hazardHit' && touch.lethal).toBe(true);
    const died = h.eventsOf('died')[0];
    expect(died?.type === 'died' && died.cause).toBe('hazard');
    h.run(Ticks.deathSequence - 1);
    expect(h.player.mode).toBe('dead');
    h.step();
    expect(h.player.mode).toBe('ground');
    expect(h.player.x).toBe(h.level.spawn.x);
    expect(h.eventsOf('died')).toHaveLength(1);
    expect(Ticks.deathSequence).toBeLessThan(90); // back in under 1.5 s
  });

  it('"hazards don\'t kill": spikes fade Kes back to safe ground in 0.5 s instead', () => {
    const h = new Harness(PIT_ROOM, 1, 1, 'normal', SPARED);
    h.run(120); // stand on safe ground long enough to bank a respawn point
    h.until((s) => s.player.mode === 'hazardRespawn', input({ moveX: 1 }));
    const hitTick = h.world.tick - 1;
    expect(causeOf(h.events)).toBe('spikes');
    const touch = h.eventsOf('hazardHit')[0];
    expect(touch?.type === 'hazardHit' && touch.lethal).toBe(false);

    // Frozen while fading out, moved at the midpoint, control back at the end.
    const half = Math.ceil(Ticks.hazardRespawn / 2);
    h.run(half - 1);
    expect(h.player.vx).toBe(0);
    h.step();
    const respawnX = h.player.x;
    expect(h.player.y).toBe(9 * TILE);
    h.run(Ticks.hazardRespawn - half);
    expect(h.player.mode).toBe('ground');
    const respawned = h.eventsOf('respawned');
    expect(respawned[0]?.tick).toBe(hitTick + Ticks.hazardRespawn);
    expect(respawned[0]?.type === 'respawned' && respawned[0].fromDeath).toBe(false);
    expect(h.eventsOf('died')).toHaveLength(0);

    // Safe ground is at least two tiles from any hazard (spikes start at x = 512).
    expect(respawnX + GameConfig.player.hurtboxU.width / 2 + 2 * TILE).toBeLessThanOrEqual(8 * TILE);
  });

  it('the safe-ground point is at least 1 s old, never the last step before the hazard', () => {
    const h = new Harness(PIT_ROOM, 1, 1, 'normal', SPARED);
    h.run(200);
    const xs: { tick: number; x: number }[] = [];
    h.until(
      (s) => {
        xs.push({ tick: s.world.tick, x: s.player.x });
        return s.player.mode === 'hazardRespawn';
      },
      input({ moveX: 0.3 }),
      400,
    );
    const hitTick = h.world.tick;
    h.until((s) => s.player.mode === 'ground', input());
    const visited = xs.find((v) => v.x === h.player.x);
    expect(visited).toBeDefined();
    expect(hitTick - (visited?.tick ?? hitTick)).toBeGreaterThanOrEqual(Ticks.safeGroundMinAge);
  });

  it('invulnerability: hazards never kill, and stepping straight back in just fades back again', () => {
    const h = new Harness(PIT_ROOM, 1, 1, 'normal', { invulnerable: true, hazardNoDamage: false });
    h.run(120);
    h.until((s) => s.player.mode === 'hazardRespawn', input({ moveX: 1 }));
    h.until((s) => s.player.mode === 'ground', input());
    h.placePlayer(9.5 * TILE, 9 * TILE + 10);
    h.step();
    expect(h.player.mode).toBe('hazardRespawn');
    expect(h.eventsOf('hazardHit')).toHaveLength(2);
    expect(h.eventsOf('hazardHit').every((e) => e.type === 'hazardHit' && !e.lethal)).toBe(true);
    expect(h.eventsOf('died')).toHaveLength(0);
  });

  it('lava is a hazard too', () => {
    const h = new Harness(PIT_ROOM);
    h.placePlayer(14.5 * TILE, 8 * TILE);
    h.until(hit, input());
    expect(causeOf(h.events)).toBe('lava');
    expect(h.player.mode).toBe('dead');
  });

  it('falling out of the level is a pit; kill-plane zones count as pits', () => {
    const open = makeLevel(['##########', '#........#', '#........#', '####..####'], { spawn: [1, 2] });
    const a = new Harness(open);
    a.placePlayer(4.5 * TILE, 3 * TILE - 2);
    a.until(hit, input());
    expect(causeOf(a.events)).toBe('pit');

    const zoned = makeLevel(['##########', '#........#', '#........#', '####..####', '##########'], {
      spawn: [1, 2],
      zones: [{ id: 'kp', type: 'kill_plane', x: 4, y: 3.5, w: 2, h: 0.5 }],
    });
    const b = new Harness(zoned);
    b.placePlayer(4.5 * TILE, 3 * TILE - 2);
    b.until(hit, input());
    expect(causeOf(b.events)).toBe('pit');
  });

  it('no_safe_ground zones are never used as safe ground', () => {
    const level = makeLevel(PIT_ROOM.rows, {
      spawn: [2, 8],
      zones: [{ id: 'nsg', type: 'no_safe_ground', x: 1, y: 7, w: 5, h: 2 }],
    });
    const h = new Harness(level, 1, 1, 'normal', SPARED);
    h.placePlayer(4 * TILE, 9 * TILE); // inside the zone, otherwise perfectly safe ground
    h.run(150);
    h.placePlayer(9.5 * TILE, 9 * TILE + 10);
    h.until((s) => s.player.mode === 'hazardRespawn', input());
    h.until((s) => s.player.mode === 'ground', input());
    expect(h.player.x).toBe(level.spawn.x); // the zone samples were rejected; the spawn is the fallback
  });

  it('a slide never protects from traps: sliding into spikes kills like walking into them', () => {
    // Running at the 1-tile gap slides (Step 4e part 2); the spikes inside it sit within the slide's ~200 u.
    const level = makeLevel(['##########', '#........#', '#...####.#', '#....^...#', '##########'], {
      spawn: [1, 3],
    });
    const slid = new Harness(level);
    slid.until((s) => s.player.vx >= GameConfig.player.slide.minSpeedUps, input({ moveX: 1 }), 60);
    slid.until(hit, input({ moveX: 1 }), 120);
    expect(slid.eventsOf('slid')).toHaveLength(1);
    expect(slid.eventsOf('died')).toHaveLength(1);

    const walked = new Harness(level);
    walked.until(hit, input({ moveX: 1 }), 120);
    expect(walked.eventsOf('died')).toHaveLength(1);
  });
});
