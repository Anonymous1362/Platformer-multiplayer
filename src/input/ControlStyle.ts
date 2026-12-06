/**
 * Control styles (GAME_DESIGN §3.2, Step 4e). **Standard** (the default, like Inside and Limbo): the stick's
 * distance sets walk or run, the keyboard runs unless Walk is held, Down crouches while held. **Extended**
 * (like Little Nightmares): walking is the default, Run is held, Crouch is a toggle; Down still crouches and
 * climbs down while held.
 *
 * The simulation never sees the style: it reads walk or run from |moveX| and Down from moveY, so the
 * adapters shape their output here and the router turns Crouch presses into a held Down. Pure and
 * deterministic; replays record the shaped frames.
 */

export type ControlStyle = 'standard' | 'extended';

export const CONTROL_STYLES: readonly ControlStyle[] = ['standard', 'extended'];

/**
 * Input-layer bits above the simulation's held mask (`GameConfig.input.heldMask`, bits 0–6). Adapters
 * report them in `held` and `latched` like any button; the router reads them and strips them, so they
 * never reach the simulation, a replay or the network.
 */
export const LocalButton = {
  /** Extended: Run is held (keyboard Shift, pad RT, the touch Run lock). */
  Run: 1 << 8,
  /** Extended: a Crouch press toggles the crouch (keyboard C, pad B, the touch Crouch button). */
  Crouch: 1 << 9,
} as const;

export const LOCAL_BUTTONS = LocalButton.Run | LocalButton.Crouch;

/**
 * Deflection that walks: below the simulation's run threshold (`GameConfig.player.runStickThreshold`,
 * 0.65) and above its deadzone (0.2). The keyboard's Walk key uses it too. A unit test ties both numbers to
 * GameConfig (this layer may not import it).
 */
export const WALK_DEFLECTION = 0.5;

/** |moveX| below this is no horizontal intent in the simulation (`GameConfig.player.stickDeadzone`). */
export const MOVE_DEADZONE = 0.2;

/** `moveY` at or past this counts as Down (or Up) in the simulation (`GameConfig.input.downThreshold`). */
export const VERTICAL_THRESHOLD = 0.6;

/**
 * Horizontal movement for a style. Standard passes the device's value through (the stick's distance, or
 * the keyboard's ±1 and Walk's ±0.5). Extended walks: |x| is capped at the walk deflection, and with Run
 * held any push past the deadzone runs at full deflection.
 */
export function styledMoveX(style: ControlStyle, x: number, run: boolean): number {
  if (style === 'standard' || x === 0) return x;
  const ax = Math.abs(x);
  if (run) return ax >= MOVE_DEADZONE ? Math.sign(x) : x;
  return Math.sign(x) * Math.min(ax, WALK_DEFLECTION);
}

/** What the router saw this tick, merged over every adapter. */
export interface CrouchToggleInput {
  /** A Crouch press since the last tick (Extended devices only report one). */
  readonly crouchPressed: boolean;
  /** A Jump press since the last tick. */
  readonly jumpPressed: boolean;
  /** Run went down since the last tick. */
  readonly runPressed: boolean;
  /** The merged vertical axis (+1 = down). */
  readonly moveY: number;
}

/**
 * Extended's crouch toggle. A Crouch press turns it on or off. While it is on, the frame carries a held
 * Down (so the simulation crouches, slides when running and climbs down as with a held Down). It turns
 * off on Up (climbing or pulling up stands Kes up), on a Run press (running stands him up), and after a
 * Jump press: that tick still carries Down, so a crouched jump on a one-way floor drops through as Down +
 * Jump always has; on solid ground the jump stands him up. `releaseAll` and a style change clear it.
 */
export class CrouchToggle {
  private on = false;

  get active(): boolean {
    return this.on;
  }

  /** The vertical axis to send this tick. */
  step(input: CrouchToggleInput): number {
    if (input.crouchPressed) this.on = !this.on;
    if (this.on && (input.runPressed || input.moveY <= -VERTICAL_THRESHOLD)) this.on = false;
    if (!this.on) return input.moveY;
    if (input.jumpPressed) this.on = false; // this tick keeps Down (crouch-jump = drop-through)
    return Math.max(input.moveY, 1);
  }

  clear(): void {
    this.on = false;
  }
}
