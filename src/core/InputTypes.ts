/** One input sample per player per simulation tick (contract, spec section 13.4). */
export interface InputFrame {
  /** -1..1 after deadzone and response curve. */
  readonly moveX: number;
  /** -1..1, +1 = down (screen space). */
  readonly moveY: number;
  /** Bitmask of held buttons; see {@link Button}. */
  readonly held: number;
  /**
   * Aim angle in milliradians, Int16 range. Unused since Step 4c (no weapon): devices send 0. The field
   * stays so recorded replays and the network layout keep their meaning.
   */
  readonly aimMrad: number;
}

/**
 * Button bits. Bits 1 (the roll, the dash before it), 2 (Shoot), 3 (Parry) and 6 (AimManual) are unused
 * since Step 4c (no fighting; the slide is Down while running) and stay reserved, so recorded replays and
 * the network layout keep their meaning (GAME_DESIGN §13).
 */
export const Button = {
  Jump: 1 << 0,
  Gadget: 1 << 4,
  Interact: 1 << 5,
} as const;

/** Thumbstick output after deadzone, saturation, and response curve. */
export interface StickState {
  readonly x: number;
  /** +1 = down. */
  readonly y: number;
  /** 0..1 */
  readonly magnitude: number;
  readonly active: boolean;
}
