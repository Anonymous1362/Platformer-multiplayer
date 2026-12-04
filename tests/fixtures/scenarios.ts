import type { DifficultyId } from '../../src/core/Ids';
import { Button, type InputFrame } from '../../src/core/InputTypes';
import type { Level } from '../../src/core/level/LevelTypes';
import type { WorldSetup, WorldState } from '../../src/core/SimulationTypes';
import { arenaAutopilot } from './autopilot';

/** Scripted, deterministic input sessions shared by simulation tests, golden replays, and the benchmark. */
export interface Scenario {
  readonly name: string;
  readonly levelId: string;
  readonly seed: number;
  readonly difficulty: DifficultyId;
  readonly playerCount: number;
  readonly ticks: number;
  /** Open-loop input by tick and slot. */
  readonly input?: (tick: number, slot: number) => InputFrame;
  /** Closed-loop input that reads the world (a fresh pilot per run). */
  readonly pilot?: (level: Level) => (world: WorldState, slot: number) => InputFrame;
}

/** Frames for every player at one tick; create one driver per run (pilots keep state). */
export function scenarioDriver(
  scenario: Scenario,
  level: Level,
): (tick: number, world: WorldState) => InputFrame[] {
  const pilot = scenario.pilot?.(level);
  const open = scenario.input ?? scriptedInput;
  return (tick, world) => world.players.map((p) => (pilot ? pilot(world, p.slot) : open(tick, p.slot)));
}

export function scenarioSetup(scenario: Scenario, level: Level): WorldSetup {
  return {
    seed: scenario.seed,
    difficulty: scenario.difficulty,
    playerCount: scenario.playerCount,
    levelId: level.id,
    levelHash: level.hash,
  };
}

const STICK_PATTERN = [1, 0.5, 0, -0.37, -1, 0.83] as const;

/**
 * Runs, walks, stops, turns, jumps (taps and long holds), crouches, drops through one-way platforms,
 * climbs (Up), and rolls, offset per player so nobody moves in sync.
 */
export function scriptedInput(tick: number, slot: number): InputFrame {
  const phase = Math.floor((tick + slot * 13) / 90) % STICK_PATTERN.length;
  const moveX = STICK_PATTERN[phase] ?? 0;
  const jumpWindow = (tick + slot * 7) % 70;
  const longHold = Math.floor((tick + slot * 7) / 70) % 3 === 2;
  const jump = jumpWindow < (longHold ? 60 : 25) ? Button.Jump : 0;
  const roll = (tick + slot * 11) % 97 < 2 ? Button.Roll : 0;
  const shoot = tick % 45 < 3 ? Button.Shoot : 0;
  const vertical = (tick + slot * 17) % 200;
  return {
    moveX,
    moveY: vertical < 10 ? 0.7 : vertical >= 100 && vertical < 130 ? -0.8 : 0,
    held: jump | roll | shoot,
    aimMrad: ((Math.floor(tick / 15) * 557 + slot * 500) % 6284) - 3142,
  };
}

export const SCENARIOS: readonly Scenario[] = [
  {
    name: 'arena_two_players',
    levelId: 'test_arena',
    seed: 1234,
    difficulty: 'normal',
    playerCount: 2,
    ticks: 900,
    input: scriptedInput,
  },
  {
    name: 'arena_four_players_hard',
    levelId: 'test_arena',
    seed: 987654,
    difficulty: 'hard',
    playerCount: 4,
    ticks: 1200,
    input: scriptedInput,
  },
  {
    // The start-to-finish acceptance run through the gym: the autopilot reaches the exit at tick 2611.
    name: 'arena_autopilot',
    levelId: 'test_arena',
    seed: 1,
    difficulty: 'normal',
    playerCount: 1,
    ticks: 2700,
    pilot: arenaAutopilot,
  },
];
