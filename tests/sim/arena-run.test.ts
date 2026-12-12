import { describe, expect, it } from 'vitest';
import type { DifficultyId } from '../../src/core/Ids';
import { SLOPES, TileFlag, type Level } from '../../src/core/level/LevelTypes';
import { movementZoneIssues } from '../../src/core/level/ZoneChecks';
import { ledgeCorners } from '../../src/core/player/Ledges';
import { loadLevelById } from '../../tools/shared/levels';
import { arenaAutopilot } from '../fixtures/autopilot';
import { Harness } from '../fixtures/levels';

/**
 * Step 4 acceptance: the test arena is now the gym, a station for each move (GAME_DESIGN §13). The
 * closed-loop autopilot (tests/fixtures/autopilot.ts) plays it with ordinary inputs, uses the move set on
 * the way, and must reach the exit. Kes has no weapon (Step 4c): every Crawler charges and is jumped.
 */

const GYM = loadLevelById('test_arena');

/** The stances Kes took by himself on the way (Step 4e part 2). */
interface Stances {
  wading: boolean;
  slipping: boolean;
  sneaking: boolean;
  crawling: boolean;
}

function runGym(difficulty: DifficultyId): { h: Harness; ticks: number; stances: Stances } {
  const h = new Harness(GYM, 1, 1, difficulty);
  const pilot = arenaAutopilot();
  const stances: Stances = { wading: false, slipping: false, sneaking: false, crawling: false };
  const ticks = h.until(
    (s) => {
      const p = s.player;
      stances.wading ||= p.wading;
      stances.slipping ||= p.slipping;
      stances.sneaking ||= p.sneaking;
      stances.crawling ||= p.crouching && p.mode === 'ground' && Math.abs(p.vx) > 0;
      return s.world.run.completeTick >= 0;
    },
    (s) => pilot(s.world, 0),
    60 * 120,
  );
  return { h, ticks, stances };
}

function kinds(h: Harness, type: 'grabbed' | 'climbed'): Set<string> {
  const out = new Set<string>();
  for (const e of h.events)
    if ((e.type === 'grabbed' || e.type === 'climbed') && e.type === type) out.add(e.kind);
  return out;
}

function countFlag(level: Level, flag: number): number {
  return level.tiles.reduce((n, t) => n + ((t & flag) !== 0 ? 1 : 0), 0);
}

describe('the gym (test_arena)', () => {
  it('has a station for every move: ramps, climbs, a catwalk, hazards, ice, a lift, Crawlers and camera zones', () => {
    const shapes = new Set([...GYM.slopes].filter((s) => s !== 0).map((s) => SLOPES[s]));
    expect(shapes.size).toBe(SLOPES.length - 1); // every ramp piece: 45° and 26.6°, up and down
    expect(countFlag(GYM, TileFlag.Climb & ~TileFlag.Roots)).toBeGreaterThan(0);
    expect(countFlag(GYM, TileFlag.Roots)).toBeGreaterThan(0);
    for (const flag of [TileFlag.OneWay, TileFlag.Spikes, TileFlag.Lava, TileFlag.Ice])
      expect(countFlag(GYM, flag)).toBeGreaterThan(0);
    expect(GYM.platforms).toHaveLength(1);
    expect(GYM.enemies).toHaveLength(3);
    expect(GYM.checkpoints).toHaveLength(2);
    expect(GYM.exits).toHaveLength(1);
    // No rows of shards to sweep up like coins (the owner, 2026-12-11): secrets are hidden off the path
    // (GAME_DESIGN §7), as the Kepler slice's one is; the shard rules are tested in progress.test.ts.
    expect(GYM.shards).toHaveLength(0);
    const zones = new Set(GYM.zones.map((z) => z.type));
    for (const type of [
      'camera_bounds',
      'camera_lock',
      'camera_rail',
      'camera_zoom',
      'camera_room',
      'sneak',
      'wade',
      'slip',
    ] as const)
      expect(zones.has(type), type).toBe(true);
    expect(movementZoneIssues(GYM)).toEqual([]);
  });

  it('an autopilot reaches the exit on Normal using the move set: both checkpoints, every charge jumped', () => {
    const { h, ticks, stances } = runGym('normal');
    expect(h.eventsOf('levelComplete')).toHaveLength(1);
    expect(h.world.run.checkpointsReached).toEqual([1, 1]);
    // All three Crawlers charge him; none is killed (nothing can kill them now).
    const charged = new Set(
      h.eventsOf('enemyWindup').map((e) => (e.type === 'enemyWindup' ? e.enemyId : -1)),
    );
    expect(charged.size).toBe(3);
    expect(h.world.enemies).toHaveLength(3);
    expect(ticks).toBeLessThan(60 * 60);
    // A clean run: no deaths, no hazard touches.
    expect(h.eventsOf('died')).toHaveLength(0);
    expect(h.eventsOf('hazardHit')).toHaveLength(0);
    // The moves the gym is for.
    expect(kinds(h, 'grabbed')).toEqual(new Set(['ledge', 'bar', 'ladder']));
    expect(kinds(h, 'climbed')).toEqual(new Set(['ledge', 'vault']));
    expect(h.eventsOf('grabbed').filter((e) => e.type === 'grabbed' && e.kind === 'ladder')).toHaveLength(2); // ladder, roots
    // Inside's automatic moves: it never presses Down to crouch or slide, yet Kes slides into the tunnel and
    // crawls through it, wades, slips down the far slope and sneaks on the high shelf.
    expect(h.eventsOf('slid').length).toBeGreaterThanOrEqual(1);
    expect(stances).toEqual({ wading: true, slipping: true, sneaking: true, crawling: true });
    expect(h.eventsOf('droppedThrough')).toHaveLength(1);
    expect(h.eventsOf('landed').some((e) => e.type === 'landed' && e.hard)).toBe(true);
    console.info(
      `gym run: ${String(ticks)} ticks (${(ticks / 60).toFixed(1)} s), ` +
        `charges ${String(h.eventsOf('enemyWindup').length)}`,
    );
  });

  it('every ledge the autopilot hangs from is drawn as a worn, lit corner', () => {
    const lit = new Set(ledgeCorners(GYM).map((c) => `${String(c.x)},${String(c.y)}`));
    const h = new Harness(GYM, 1, 1, 'normal');
    const pilot = arenaAutopilot();
    const caught = new Set<string>();
    h.until(
      (s) => {
        if (s.player.mode === 'hang') caught.add(`${String(s.player.edgeX)},${String(s.player.edgeY)}`);
        return s.world.run.completeTick >= 0;
      },
      (s) => pilot(s.world, 0),
      60 * 120,
    );
    expect(caught.size).toBeGreaterThanOrEqual(2);
    for (const c of caught) expect(lit.has(c), c).toBe(true);
  });

  it('also finishes on Hard (shorter telegraphs)', () => {
    const { h } = runGym('hard');
    expect(h.eventsOf('levelComplete')).toHaveLength(1);
    expect(h.eventsOf('died')).toHaveLength(0);
  });

  it('the same run is identical when repeated (deterministic)', () => {
    const a = runGym('normal');
    const b = runGym('normal');
    expect(b.ticks).toBe(a.ticks);
    expect(b.h.world.run).toEqual(a.h.world.run);
  });
});
