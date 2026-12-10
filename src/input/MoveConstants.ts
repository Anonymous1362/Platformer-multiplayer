/**
 * The simulation's movement thresholds, copied for the input layer (it may import only
 * `core/InputTypes.ts`). A unit test ties each number to GameConfig. There are no control styles since
 * Step 4e part 2 (Inside's controls): the stick's distance sets the pace, and Kes crouches by himself.
 */

/**
 * Deflection that walks: inside the simulation's walk band (`GameConfig.player.walkStick` 0.45 to
 * `walkStickTop` 0.6). The keyboard's Walk key and the pad's walk modifier send it.
 */
export const WALK_DEFLECTION = 0.5;

/** |moveX| below this is no horizontal intent in the simulation (`GameConfig.player.stickDeadzone`). */
export const MOVE_DEADZONE = 0.2;

/** `moveY` at or past this counts as Down (or Up) in the simulation (`GameConfig.input.downThreshold`). */
export const VERTICAL_THRESHOLD = 0.6;

/** Deflection where tiptoeing turns into a walk (`GameConfig.player.walkStick`). */
export const WALK_STICK = 0.45;

/** Deflection where the walk band ends and the pace rises toward a run (`GameConfig.player.walkStickTop`). */
export const WALK_STICK_TOP = 0.6;

/** Deflection at or past which Kes runs (`GameConfig.player.runStick`). */
export const RUN_STICK = 0.85;
