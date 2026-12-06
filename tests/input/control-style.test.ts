import { describe, expect, it } from 'vitest';
import { GameConfig } from '../../src/core/GameConfig';
import { Button, type InputFrame } from '../../src/core/InputTypes';
import {
  CrouchToggle,
  LOCAL_BUTTONS,
  MOVE_DEADZONE,
  styledMoveX,
  VERTICAL_THRESHOLD,
  WALK_DEFLECTION,
} from '../../src/input/ControlStyle';
import { GamepadControls, PadButton, type GamepadLike } from '../../src/input/GamepadControls';
import { InputRouter } from '../../src/input/InputRouter';
import { KeyboardMouseControls } from '../../src/input/KeyboardMouseControls';
import { Harness, input, makeLevel } from '../fixtures/levels';

/** GAME_DESIGN §3.2 (Step 4e): the Standard and Extended control styles. */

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

function extendedKeyboard(): { kb: KeyboardMouseControls; router: InputRouter } {
  const kb = new KeyboardMouseControls();
  kb.setStyle('extended');
  return { kb, router: new InputRouter([kb]) };
}

describe('control style rules', () => {
  it('the input layer’s numbers match the simulation’s (src/input may not import GameConfig)', () => {
    const P = GameConfig.player;
    expect(MOVE_DEADZONE).toBe(P.stickDeadzone);
    expect(VERTICAL_THRESHOLD).toBe(GameConfig.input.downThreshold);
    expect(WALK_DEFLECTION).toBeGreaterThan(P.stickDeadzone);
    expect(WALK_DEFLECTION).toBeLessThan(P.runStickThreshold);
    // The input layer's own bits never overlap a simulation bit.
    expect(LOCAL_BUTTONS & GameConfig.input.heldMask).toBe(0);
  });

  it('Standard passes movement through; Extended walks unless Run is held', () => {
    expect(styledMoveX('standard', 1, false)).toBe(1);
    expect(styledMoveX('standard', -0.3, true)).toBe(-0.3);
    expect(styledMoveX('extended', 1, false)).toBe(WALK_DEFLECTION);
    expect(styledMoveX('extended', -0.3, false)).toBe(-0.3);
    expect(styledMoveX('extended', -0.3, true)).toBe(-1);
    // A stick pushed mostly up or down never runs sideways.
    expect(styledMoveX('extended', 0.1, true)).toBe(0.1);
    expect(styledMoveX('extended', 0, true)).toBe(0);
  });

  it('the crouch toggle holds Down until Crouch again, Up, a Run press, or after a Jump', () => {
    const t = new CrouchToggle();
    const quiet = { crouchPressed: false, jumpPressed: false, runPressed: false, moveY: 0 };
    expect(t.step({ ...quiet, crouchPressed: true })).toBe(1);
    expect(t.step(quiet)).toBe(1);
    expect(t.step({ ...quiet, crouchPressed: true })).toBe(0);
    t.step({ ...quiet, crouchPressed: true });
    expect(t.step({ ...quiet, moveY: -1 })).toBe(-1); // Up stands up and climbs
    expect(t.active).toBe(false);
    t.step({ ...quiet, crouchPressed: true });
    expect(t.step({ ...quiet, runPressed: true })).toBe(0);
    t.step({ ...quiet, crouchPressed: true });
    expect(t.step({ ...quiet, jumpPressed: true })).toBe(1); // the jump tick keeps Down (drop-through)
    expect(t.step(quiet)).toBe(0);
  });
});

describe('keyboard styles', () => {
  it('Standard: A/D run, Q walks, Shift and C do nothing', () => {
    const kb = new KeyboardMouseControls();
    const router = new InputRouter([kb]);
    kb.keyDown('KeyD', false, 0);
    expect(router.nextFrame().moveX).toBe(1);
    kb.keyDown('KeyQ', false, 1);
    expect(router.nextFrame().moveX).toBe(WALK_DEFLECTION);
    kb.keyUp('KeyQ');
    kb.keyDown('ShiftLeft', false, 2);
    kb.keyDown('KeyC', false, 2);
    expect(router.nextFrame()).toEqual({ moveX: 1, moveY: 0, held: 0, aimMrad: 0 });
  });

  it('Extended: A/D walk, Shift runs, C toggles the crouch; local bits never reach the frame', () => {
    const { kb, router } = extendedKeyboard();
    kb.keyDown('KeyD', false, 0);
    expect(router.nextFrame().moveX).toBe(WALK_DEFLECTION);
    kb.keyDown('ShiftLeft', false, 1);
    const running = router.nextFrame();
    expect(running.moveX).toBe(1);
    expect(running.held).toBe(0);
    kb.keyUp('ShiftLeft');
    kb.keyDown('KeyC', false, 2);
    kb.keyUp('KeyC');
    const crouched = router.nextFrame();
    expect(router.crouchToggled).toBe(true);
    expect(crouched.moveY).toBe(1);
    expect(crouched.held & LOCAL_BUTTONS).toBe(0);
    expect(router.nextFrame().moveY).toBe(1);
    kb.keyDown('KeyC', false, 3);
    expect(router.nextFrame().moveY).toBe(0);
    expect(router.crouchToggled).toBe(false);
  });

  it('Extended: S still crouches while held; W ends a toggled crouch', () => {
    const { kb, router } = extendedKeyboard();
    kb.keyDown('KeyS', false, 0);
    expect(router.nextFrame().moveY).toBe(1);
    kb.keyUp('KeyS');
    expect(router.nextFrame().moveY).toBe(0);
    kb.keyDown('KeyC', false, 1);
    router.nextFrame();
    kb.keyDown('KeyW', false, 2);
    expect(router.nextFrame().moveY).toBe(-1);
    kb.keyUp('KeyW');
    expect(router.nextFrame().moveY).toBe(0);
  });

  it('releaseAll (M6) and a style change end a toggled crouch', () => {
    const { kb, router } = extendedKeyboard();
    kb.keyDown('KeyC', false, 0);
    router.nextFrame();
    router.releaseAll();
    expect(router.crouchToggled).toBe(false);
    expect(router.nextFrame().moveY).toBe(0);
    kb.keyDown('KeyC', false, 1);
    router.nextFrame();
    router.clearCrouch();
    expect(router.nextFrame().moveY).toBe(0);
  });
});

describe('gamepad styles', () => {
  it('Standard: the stick’s distance walks or runs; RT and B do nothing', () => {
    const gp = new GamepadControls();
    const router = new InputRouter([gp]);
    gp.poll([pad({ axes: [1, 0, 0, 0] })], 0);
    expect(router.nextFrame().moveX).toBe(1);
    gp.poll(
      [pad({ axes: [0.5, 0, 0, 0], buttons: [PadButton.East], values: { [PadButton.RightTrigger]: 1 } })],
      1,
    );
    const frame = router.nextFrame();
    expect(frame.moveX).toBeLessThan(GameConfig.player.runStickThreshold);
    expect(frame.moveY).toBe(0);
    expect(frame.held).toBe(0);
  });

  it('Extended: the stick walks, RT runs, B toggles the crouch', () => {
    const gp = new GamepadControls();
    gp.setStyle('extended');
    const router = new InputRouter([gp]);
    gp.poll([pad({ axes: [1, 0, 0, 0] })], 0);
    expect(router.nextFrame().moveX).toBe(WALK_DEFLECTION);
    gp.poll([pad({ axes: [0.6, 0, 0, 0], values: { [PadButton.RightTrigger]: 0.9 } })], 1);
    expect(router.nextFrame().moveX).toBe(1);
    gp.poll([pad({ buttons: [PadButton.East] })], 2);
    expect(router.nextFrame().moveY).toBe(1);
    gp.poll([pad()], 3);
    expect(router.nextFrame().moveY).toBe(1);
    gp.poll([pad({ buttons: [PadButton.South] })], 4);
    const jump = router.nextFrame();
    expect(jump.held & Button.Jump).toBe(Button.Jump);
    expect(jump.moveY).toBe(1); // the jump tick keeps Down
    expect(router.nextFrame().moveY).toBe(0);
  });
});

/** Floor top y = 640 (row 10); a one-way catwalk at row 7 (top 448) over cols 6–12. */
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

describe('styles in the simulation', () => {
  const P = GameConfig.player;

  function drive(h: Harness, router: InputRouter, ticks: number, before?: () => void): InputFrame {
    let last = input();
    for (let i = 0; i < ticks; i += 1) {
      before?.();
      last = router.nextFrame();
      h.step(last);
    }
    return last;
  }

  it('Extended: D walks at walk speed, Shift + D runs, C while running slides then stays crouched', () => {
    const h = new Harness(FLOOR);
    const { kb, router } = extendedKeyboard();
    kb.keyDown('KeyD', false, 0);
    drive(h, router, 40);
    expect(h.player.vx).toBeCloseTo(P.walkSpeedUps, 6);
    kb.keyDown('ShiftLeft', false, 1);
    drive(h, router, 40);
    expect(h.player.vx).toBeCloseTo(P.runSpeedUps, 6);
    kb.keyDown('KeyC', false, 2);
    kb.keyUp('KeyC');
    drive(h, router, 1);
    expect(h.player.mode).toBe('slide');
    h.events.length = 0;
    drive(h, router, 60);
    expect(h.player.mode).toBe('ground');
    expect(h.player.crouching).toBe(true);
    // A Run press stands him up.
    kb.keyUp('ShiftLeft');
    drive(h, router, 1);
    expect(h.player.crouching).toBe(true);
    kb.keyDown('ShiftLeft', false, 3);
    drive(h, router, 2);
    expect(h.player.crouching).toBe(false);
  });

  it('Extended: a crouched jump on a one-way floor drops through; on solid ground it jumps', () => {
    const h = new Harness(FLOOR);
    h.standAt(9 * 64, 448);
    const { kb, router } = extendedKeyboard();
    kb.keyDown('KeyC', false, 0);
    kb.keyUp('KeyC');
    drive(h, router, 2);
    expect(h.player.crouching).toBe(true);
    kb.keyDown('Space', false, 1);
    drive(h, router, 1);
    kb.keyUp('Space');
    expect(h.eventsOf('droppedThrough')).toHaveLength(1);
    drive(h, router, 90);
    expect(h.player.grounded).toBe(true);
    expect(h.player.y).toBe(640);
    expect(router.crouchToggled).toBe(false);
    kb.keyDown('KeyC', false, 2);
    kb.keyUp('KeyC');
    drive(h, router, 2);
    kb.keyDown('Space', false, 3);
    drive(h, router, 1);
    expect(h.eventsOf('jumped')).toHaveLength(1);
    expect(h.player.crouching).toBe(false);
  });
});
