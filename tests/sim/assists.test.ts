import { describe, expect, it } from 'vitest';
import { Button } from '../../src/core/InputTypes';
import { ReplayRecorder, runReplay, validateReplay } from '../../src/core/Replay';
import { NO_ASSISTS, type Assists } from '../../src/core/SimulationTypes';
import { hashWorld } from '../../src/core/StateHash';
import { createWorld, setupFor } from '../../src/core/WorldSimulation';
import { flatLevel, Harness, input, makeLevel } from '../fixtures/levels';

/** Spec 3.4: assists that change the simulation travel in the setup, so replays stay deterministic. */

const SPIKE_ROOM = makeLevel(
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
    '########^^^#########',
    '####################',
  ],
  { spawn: [2, 8] },
);

const JUMP = input({ held: Button.Jump });
const with_ = (a: Partial<Assists>): Assists => ({ ...NO_ASSISTS, ...a });

function spikeHit(assists?: Assists): Harness {
  const h = new Harness(SPIKE_ROOM, 1, 1, 'normal', assists);
  h.run(120);
  h.until((s) => s.eventsOf('hazardHit').length > 0, input({ moveX: 1 }));
  return h;
}

describe('assists (spec 3.4)', () => {
  it('without assists, spikes kill', () => {
    const h = spikeHit();
    expect(h.player.mode).toBe('dead');
    expect(h.eventsOf('died')).toHaveLength(1);
  });

  it('"hazards don\'t kill": spikes fade Kes back to safe ground instead', () => {
    const h = spikeHit(with_({ hazardNoDamage: true }));
    expect(h.player.mode).toBe('hazardRespawn');
    const hit = h.events.find((e) => e.type === 'hazardHit');
    expect(hit?.type === 'hazardHit' && hit.lethal).toBe(false);
    expect(h.eventsOf('died')).toHaveLength(0);
  });

  it('invulnerability spares Kes from hazards too', () => {
    const h = spikeHit(with_({ invulnerable: true }));
    expect(h.player.mode).toBe('hazardRespawn');
    expect(h.eventsOf('died')).toHaveLength(0);
  });

  it('no assists hashes exactly like a setup without the field (older replays keep their hashes)', () => {
    const level = flatLevel();
    const plain = createWorld(setupFor(level, { seed: 3, difficulty: 'normal', playerCount: 1 }), level);
    const none = createWorld(
      setupFor(level, { seed: 3, difficulty: 'normal', playerCount: 1, assists: NO_ASSISTS }),
      level,
    );
    const on = createWorld(
      setupFor(level, {
        seed: 3,
        difficulty: 'normal',
        playerCount: 1,
        assists: with_({ invulnerable: true }),
      }),
      level,
    );
    expect(hashWorld(none)).toBe(hashWorld(plain));
    expect(hashWorld(on)).not.toBe(hashWorld(plain));
  });

  it('replays carry assists and re-simulate to the same hash', () => {
    const level = flatLevel();
    const setup = setupFor(level, {
      seed: 5,
      difficulty: 'normal',
      playerCount: 1,
      assists: with_({ invulnerable: true }),
    });
    const h = new Harness(level, 1, 5, 'normal', with_({ invulnerable: true }));
    const recorder = new ReplayRecorder(setup);
    for (let i = 0; i < 180; i += 1) {
      const frame = i < 150 ? JUMP : input();
      recorder.record([frame]);
      h.step(frame);
      recorder.afterStep(h.world);
    }
    const replay = recorder.finish(hashWorld(h.world));
    const parsed = validateReplay(JSON.parse(JSON.stringify(replay)) as unknown);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.replay.setup.assists).toEqual(with_({ invulnerable: true }));
    expect(runReplay(parsed.replay, level).finalHash).toBe(replay.finalHash);
  });

  it('a malformed assists block is refused', () => {
    const level = flatLevel();
    const setup = setupFor(level, { seed: 1, difficulty: 'normal', playerCount: 1 });
    const recorder = new ReplayRecorder(setup);
    const h = new Harness(level);
    recorder.record([input()]);
    h.step();
    recorder.afterStep(h.world);
    const replay = JSON.parse(JSON.stringify(recorder.finish(hashWorld(h.world)))) as {
      setup: Record<string, unknown>;
    };
    replay.setup['assists'] = { invulnerable: 'yes' };
    expect(validateReplay(replay).ok).toBe(false);
  });
});
