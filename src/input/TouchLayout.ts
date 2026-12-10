/**
 * Touch layout (spec section 8.8, GAME_DESIGN §3.2), in CSS px relative to the game canvas. Step 4e part 2
 * (Inside's controls): nothing on screen but the pause icon; the whole screen is one touch zone, and each
 * finger takes its role by what it does (`TouchGestures`). Recomputed on every resize; nothing caches
 * startup coordinates (spec 14.2).
 */

export const TOUCH_METRICS = {
  /** The pause icon's hit area extends this far beyond its visual edge (spec 8.8). */
  hitSlopPx: 12,
  /** How far the moving finger drags from the stick's centre for a full push (a run). */
  stickBaseRadiusPx: 64,
  pauseDiameterPx: 44,
  pauseMarginPx: 14,
} as const;

export interface PlacedButton {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly hitRadius: number;
}

export interface TouchLayout {
  readonly width: number;
  readonly height: number;
  /** The pause icon, top right. */
  readonly pause: PlacedButton;
}

/** The layout for a canvas size: the pause icon in the top-right corner. */
export function buildLayout(width: number, height: number): TouchLayout {
  const m = TOUCH_METRICS;
  const radius = m.pauseDiameterPx / 2;
  return {
    width,
    height,
    pause: {
      cx: width - m.pauseMarginPx - radius,
      cy: m.pauseMarginPx + radius,
      radius,
      hitRadius: radius + m.hitSlopPx,
    },
  };
}

export type TouchHit = 'pause' | 'screen';

/** A touch at (x, y) presses the pause icon, or lands on the play zone (the rest of the screen). */
export function hitTest(layout: TouchLayout, x: number, y: number): TouchHit | null {
  if (x < 0 || y < 0 || x > layout.width || y > layout.height) return null;
  const p = layout.pause;
  return Math.hypot(x - p.cx, y - p.cy) <= p.hitRadius ? 'pause' : 'screen';
}
