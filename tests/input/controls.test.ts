import { describe, expect, it } from 'vitest';
import { GameConfig } from '../../src/core/GameConfig';
import { quantizeAxis } from '../../src/core/InputSanitize';
import { Button, type InputFrame } from '../../src/core/InputTypes';
import { paceFor } from '../../src/core/player/PlayerBody';
import { GamepadControls, PadButton, type GamepadLike } from '../../src/input/GamepadControls';
import { InputRouter } from '../../src/input/InputRouter';
import { KeyboardMouseControls } from '../../src/input/KeyboardMouseControls';
import {
  MOVE_DEADZONE,
  RUN_STICK,
  VERTICAL_THRESHOLD,
  WALK_DEFLECTION,
  WALK_STICK,
  WALK_STICK_TOP,
} from '../../src/input/MoveConstants';
import { Harness, input, makeLevel } from '../fixtures/levels';

/** GAME_DESIGN §3.2 (Step 4e part 2): Inside's controls on the keyboard and the controller; no styles. */

const P = GameConfig.player;

function pad(
  state: { buttons?: number[]; axes?: number[]; values?: Record<number, number> } = {},
): GamepadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => {
    const value = state.values?.[i] ?? (state.buttons?.includes(i) ? 1 : 0);
    return { pressed: value >= 0.5, value };
  });
  return {
    index: 0,
    id: 'Xbox Wireless Controller',
    connected: true,
    mapping: 'standard',
    buttons,
    axes: state.axes ?? [0, 0, 0, 0],
  };
}

describe('the input layer’s numbers', () => {
  it('match the simulation’s (src/input may not import GameConfig)', () => {
    expect(MOVE_DEADZONE).toBe(P.stickDeadzone);
    expect(WALK_STICK).toBe(P.walkStick);
    expect(WALK_STICK_TOP).toBe(P.walkStickTop);
    expect(RUN_STICK).toBe(P.runStick);
    expect(VERTICAL_THRESHOLD).toBe(GameConfig.input.downThreshold);
    expect(WALK_DEFLECTION).toBeGreaterThanOrEqual(P.walkStick);
    expect(WALK_DEFLECTION).toBeLessThanOrEqual(P.walkStickTop);
    // The walk key walks at exactly walk speed after the replay's quantization.
    expect(paceFor(quantizeAxis(WALK_DEFLECTION) / GameConfig.input.axisSteps)).toBe(P.walkSpeedUps);
  });
});

describe('keyboard', () => {
  it('runs; Walk held walks; Shift and C no longer do anything', () => {
    const kb = new KeyboardMouseControls();
    const router = new InputRouter([kb]);
    kb.keyDown('KeyD', false, 0);
    expect(router.nextFrame().moveX).toBe(1);
    kb.keyDown('KeyQ', false, 1);
    expect(router.nextFrame().moveX).toBe(WALK_DEFLECTION);
    kb.keyUp('KeyQ');
    expect(kb.keyDown('ShiftLeft', false, 2)).toBe(false);
    expect(kb.keyDown('KeyC', false, 3)).toBe(false);
    const frame = router.nextFrame();
    expect(frame.moveX).toBe(1);
    expect(frame.moveY).toBe(0);
    expect(frame.held).toBe(0);
  });

  it('Space jumps, E held grabs, S is Down', () => {
    const kb = new KeyboardMouseControls();
    const router = new InputRouter([kb]);
    kb.keyDown('Space', false, 0);
    kb.keyUp('Space');
    expect(router.nextFrame().held & Button.Jump).toBe(Button.Jump);
    kb.keyDown('KeyE', false, 1);
    expect(router.nextFrame().held).toBe(Button.Gadget);
    expect(router.nextFrame().held).toBe(Button.Gadget);
    kb.keyUp('KeyE');
    kb.keyDown('KeyS', false, 2);
    const frame = router.nextFrame();
    expect(frame.held).toBe(0);
    expect(frame.moveY).toBe(1);
  });
});

describe('controller', () => {
  it('the stick’s distance walks or runs; RT and B do nothing; A jumps; X held grabs', () => {
    const gp = new GamepadControls();
    const router = new InputRouter([gp]);
    gp.poll([pad({ axes: [1, 0, 0, 0] })], 0);
    expect(router.nextFrame().moveX).toBe(1);
    gp.poll(
      [pad({ axes: [0.5, 0, 0, 0], buttons: [PadButton.East], values: { [PadButton.RightTrigger]: 1 } })],
      1,
    );
    const frame = router.nextFrame();
    expect(frame.moveX).toBeLessThan(P.runStick);
    expect(frame.moveY).toBe(0);
    expect(frame.held).toBe(0);
    gp.poll([pad({ buttons: [PadButton.South] })], 2);
    expect(router.nextFrame().held).toBe(Button.Jump);
    gp.poll([pad({ buttons: [PadButton.West] })], 3);
    expect(router.nextFrame().held).toBe(Button.Gadget);
    gp.poll([pad({ buttons: [PadButton.West] })], 4);
    expect(router.nextFrame().held).toBe(Button.Gadget);
  });
});

/** Floor top y = 640 (row 10); a thin floor at row 7 (top 448) over cols 6–12. */
const FLOOR = makeLevel(
  [
    '##############################',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#.....=======................#',
    '#............................#',
    '#............................#',
    '##############################',
    '##############################',
  ],
  { spawn: [14, 9] },
);

describe('keyboard in the simulation', () => {
  function drive(h: Harness, router: InputRouter, ticks: number): InputFrame {
    let last = input();
    for (let i = 0; i < ticks; i += 1) {
      last = router.nextFrame();
      h.step(last);
    }
    return last;
  }

  it('D runs at run speed, Q + D walks at walk speed', () => {
    const h = new Harness(FLOOR);
    const kb = new KeyboardMouseControls();
    const router = new InputRouter([kb]);
    kb.keyDown('KeyD', false, 0);
    drive(h, router, 40);
    expect(h.player.vx).toBeCloseTo(P.runSpeedUps, 6);
    kb.keyDown('KeyQ', false, 1);
    drive(h, router, 40);
    expect(h.player.vx).toBeCloseTo(P.walkSpeedUps, 6);
  });

  it('S alone on a thin floor drops through it; S on solid ground never crouches', () => {
    const h = new Harness(FLOOR);
    h.standAt(9 * 64, 448);
    const kb = new KeyboardMouseControls();
    const router = new InputRouter([kb]);
    kb.keyDown('KeyS', false, 0);
    drive(h, router, 1);
    expect(h.eventsOf('droppedThrough')).toHaveLength(1);
    drive(h, router, 90);
    expect(h.player.grounded).toBe(true);
    expect(h.player.y).toBe(640);
    expect(h.player.crouching).toBe(false);
  });
});
