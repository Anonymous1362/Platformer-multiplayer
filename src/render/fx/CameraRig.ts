import {
  CameraFollow,
  dampedStep,
  driftWave,
  FEEL,
  joltVelocity,
  type BoundsRect,
  type FollowSubject,
  type SpringAxis,
} from './CameraFeel';
import type { FramingTarget } from './CameraFraming';
import { decayTrauma, DEFAULT_FX_PREFS, HIT_STOP_MS, SHAKE, shakeStrength, type FxPrefs } from './FxMath';

/**
 * What the rig drives: Phaser's 2D camera fits, and so does the 3D view's flat stand-in (`CameraRig3D`), which
 * turns these numbers into a perspective camera along the track. Sizes are the render size in pixels.
 */
export interface RigCamera {
  readonly width: number;
  readonly height: number;
  readonly zoom: number;
  readonly scrollX: number;
  setZoom(zoom: number): unknown;
  centerOn(x: number, y: number): unknown;
  setRotation(radians: number): unknown;
}

/**
 * The camera (spec 13.6–13.7, GAME_DESIGN §3.3): the view follows the framing target (`CameraFraming`) with
 * the handheld feel of `CameraFeel` (a soft spring follow that keeps Kes in frame, a slow handheld drift, a
 * jolt on heavy landings), zoomed by the target's factor over the base zoom that shows 1080 u. A trauma
 * shake and a short hit-stop kick are added on top of the follow position so they never accumulate. The
 * Camera shake setting scales the drift, the jolt, the shake and the kick; Reduce motion turns them all off
 * (GAME_DESIGN §3.3, v3.3). Never touches the simulation.
 */
export class CameraRig {
  private readonly camera: RigCamera;
  private readonly reducedMotion: boolean;
  private readonly follow = new CameraFollow();
  private readonly joltAxis: SpringAxis = { x: 0, v: 0 };
  private bounds: BoundsRect | null = null;
  private trauma = 0;
  private kickX = 0;
  private kickY = 0;
  private kickLeftMs = 0;
  private timeMs = 0;
  /** The handheld offset last applied (drift, jolt, shake and kick; world units), for the probe. */
  private offsetX = 0;
  private offsetY = 0;
  private baseZoom: number;
  private zoom = 1;

  private readonly prefs: () => FxPrefs;

  constructor(camera: RigCamera, reducedMotion: boolean, prefs: () => FxPrefs = () => DEFAULT_FX_PREFS) {
    this.prefs = prefs;
    this.camera = camera;
    this.reducedMotion = reducedMotion;
    this.baseZoom = camera.zoom;
  }

  /** The zoom that shows the design view (1080 u tall) at the current render size. */
  setBaseZoom(zoom: number): void {
    this.baseZoom = zoom;
    this.apply();
  }

  /** The level's extent (world units): the follow keeps the view inside it. */
  setBounds(bounds: BoundsRect): void {
    this.bounds = bounds;
  }

  /** Jumps straight to a target (level start, respawn): no glide, no jolt left over. */
  snap(target: FramingTarget): void {
    this.zoom = target.zoom;
    this.follow.snap(target.x, target.y);
    this.joltAxis.x = 0;
    this.joltAxis.v = 0;
    this.apply();
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** A short push (u) that decays over the hit-stop duration. */
  kick(dx: number, dy: number): void {
    const scale = this.motionScale;
    this.kickX = dx * scale;
    this.kickY = dy * scale;
    this.kickLeftMs = HIT_STOP_MS;
  }

  /** A heavy landing: the frame dips by `share` of the view height at most, then settles (GAME_DESIGN §3.3). */
  jolt(share: number): void {
    const peak = share * this.viewHeight;
    this.joltAxis.v += joltVelocity(peak, FEEL.joltOmega, FEEL.joltDamping);
  }

  /** Per rendered frame; `dtMs` is 0 while paused, which freezes the follow, the drift and the shake. */
  update(target: FramingTarget, subject: FollowSubject, dtMs: number): void {
    this.zoom = target.zoom;
    const view = { w: this.viewWidth, h: this.viewHeight };
    this.follow.update(target, subject, view, this.bounds, dtMs);
    this.timeMs += dtMs;
    this.trauma = decayTrauma(this.trauma, dtMs / 1000);
    this.kickLeftMs = Math.max(0, this.kickLeftMs - dtMs);
    dampedStep(this.joltAxis, FEEL.joltOmega, FEEL.joltDamping, dtMs / 1000);
    this.apply();
  }

  private apply(): void {
    const s = this.shake;
    const t = this.timeMs / 1000;
    // Smooth pseudo-noise from mixed sines: visual only, so Math.sin is fine here.
    const nx = Math.sin(t * 47.3) * 0.6 + Math.sin(t * 91.7 + 1.3) * 0.4;
    const ny = Math.sin(t * 53.1 + 2.1) * 0.6 + Math.sin(t * 83.9 + 0.7) * 0.4;
    const nr = Math.sin(t * 37.7 + 4.2);
    const kick = this.kickLeftMs / HIT_STOP_MS;
    const hand = this.motionScale;
    const h = this.viewHeight;
    const ox = s * SHAKE.maxOffsetU * nx + this.kickX * kick + hand * FEEL.driftX * h * driftWave('x', t);
    const oy =
      s * SHAKE.maxOffsetU * ny +
      this.kickY * kick +
      hand * (FEEL.driftY * h * driftWave('y', t) + this.joltAxis.x);
    this.offsetX = ox;
    this.offsetY = oy;
    this.camera.setZoom(this.baseZoom * this.zoom);
    this.camera.centerOn(this.follow.x + ox, this.follow.y + oy);
    this.camera.setRotation((s * SHAKE.maxRotationDeg * nr * Math.PI) / 180);
  }

  /** World units the view shows across and down at the current zoom. */
  private get viewWidth(): number {
    return this.camera.width / (this.baseZoom * this.zoom);
  }

  private get viewHeight(): number {
    return this.camera.height / (this.baseZoom * this.zoom);
  }

  /** The Camera shake setting, or nothing under Reduce motion: scales the drift, the jolt and the kick. */
  private get motionScale(): number {
    return this.reducedMotion ? 0 : this.prefs().shake;
  }

  /** The view center after bounds clamping, for side faces and parallax. */
  get centerX(): number {
    return this.camera.scrollX + this.camera.width / 2;
  }

  /**
   * For the probe: the follow's centre before the handheld offset (world units), the zoom over the base,
   * and how far the drift, jolt, shake and kick move the view off that centre now (world units).
   */
  get state(): { readonly x: number; readonly y: number; readonly zoom: number; readonly handheld: number } {
    return {
      x: this.follow.x,
      y: this.follow.y,
      zoom: this.zoom,
      handheld: Math.hypot(this.offsetX, this.offsetY),
    };
  }

  /** Shake strength after the reduced-motion rule and the player's Camera shake setting. */
  get shake(): number {
    return shakeStrength(this.trauma, this.reducedMotion) * this.prefs().shake;
  }
}
