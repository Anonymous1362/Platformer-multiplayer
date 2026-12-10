import { Button, type StickState } from '../core/InputTypes';
import { MOVE_DEADZONE } from './MoveConstants';
import { applyStick, DEFAULT_STICK_TUNING, type StickTuning } from './StickMath';
import {
  classifyOther,
  flickDownSends,
  flickUpJumps,
  FlickUpDetector,
  GESTURE,
  isTap,
  NO_GESTURE_CONTEXT,
  startsMoving,
  type GestureContext,
  type OtherGesture,
} from './TouchGestures';
import { buildLayout, hitTest, TOUCH_METRICS, type TouchLayout } from './TouchLayout';
import type { InputSource, SourceSample } from './InputRouter';

/**
 * A finger's role: `pending` until it shows what it is (a first finger that has neither travelled nor
 * rested yet), then `move` (the moving finger) or `other` (taps, flicks and holds).
 */
export type FingerRole = 'pending' | 'move' | 'other';

interface Finger {
  readonly identifier: number;
  role: FingerRole;
  readonly startX: number;
  readonly startY: number;
  x: number;
  y: number;
  readonly startedAtMs: number;
  lastMs: number;
}

const IDLE_STICK: StickState = { x: 0, y: 0, magnitude: 0, active: false };

/**
 * Inside's touch controls (GAME_DESIGN §3.2, Step 4e part 2; spec 14.2 for finger ownership). The whole
 * screen is one zone. At most one moving finger and one other finger; any further finger is ignored, and
 * lifting one finger never releases the other's role.
 *
 * - A first finger is `pending`: travelling `moveStartPx` makes it the moving finger (the stick starts where
 *   it landed); resting still `holdMs` makes it the other finger, holding Grab; lifting it first does
 *   nothing (a tap with one finger alone).
 * - A finger landing while there is a moving finger is the other finger. A finger landing while a first
 *   finger is still pending makes that one the moving finger and is itself the other finger. A finger
 *   landing while only an other finger is down is the moving finger.
 * - The moving finger's stick trails the thumb (it stays within one radius, so turning around is quick)
 *   and sends Up or Down only when dragged more up or down than sideways, so running never climbs by
 *   accident. A flick up mid-drag jumps.
 * - The other finger's tap or flick up presses Jump; its hold holds Grab until it lifts; its flick down
 *   sends Down for one tick (with Jump on a ladder, and nothing on a thin floor).
 *
 * Pure logic: the DOM listeners are in `attachTouchListeners`; time-based roles and holds need
 * `update(nowMs)` once per frame.
 */
export class TouchControls implements InputSource {
  readonly kind = 'touch';
  private layout: TouchLayout;
  private tuning: StickTuning;
  private readonly fingers = new Map<number, Finger>();
  /** The moving finger's stick centre (where it landed, trailing the thumb). */
  private stickOrigin: { x: number; y: number } | null = null;
  private readonly flick = new FlickUpDetector();
  /** The other finger's gesture once decided (null while undecided or without one). */
  private gesture: OtherGesture | null = null;
  private latched = 0;
  /** The other finger's flick down: Down for one tick. */
  private pulseDown = false;
  private pauses = 0;
  private lastUseMs = Number.NEGATIVE_INFINITY;
  private context: GestureContext = NO_GESTURE_CONTEXT;

  constructor(layout: TouchLayout = buildLayout(1, 1), tuning: StickTuning = DEFAULT_STICK_TUNING) {
    this.layout = layout;
    this.tuning = tuning;
  }

  /** Deadzone, saturation, and curve from Settings (spec 14.3). */
  setTuning(tuning: StickTuning): void {
    this.tuning = tuning;
  }

  /** Where Kes stands, so a gesture can mean jump or climb, let go or nothing (set by the scene). */
  setContext(context: GestureContext): void {
    this.context = context;
  }

  /** New canvas size or safe area: the pause icon moves; every finger keeps its role. */
  setLayout(layout: TouchLayout): void {
    this.layout = layout;
  }

  get currentLayout(): TouchLayout {
    return this.layout;
  }

  /** The other finger's gesture (tests and the debug overlay). */
  get currentGesture(): OtherGesture | null {
    return this.gesture;
  }

  /** Each finger's role (tests and the debug overlay). */
  roles(): ReadonlyMap<number, FingerRole> {
    return new Map([...this.fingers].map(([id, f]) => [id, f.role]));
  }

  private find(role: FingerRole): Finger | undefined {
    for (const f of this.fingers.values()) if (f.role === role) return f;
    return undefined;
  }

  begin(identifier: number, x: number, y: number, nowMs: number): void {
    if (this.fingers.has(identifier)) return;
    this.lastUseMs = nowMs;
    const hit = hitTest(this.layout, x, y);
    if (hit === null) return;
    if (hit === 'pause') {
      this.pauses += 1;
      return;
    }
    const pending = this.find('pending');
    if (pending) this.becomeMover(pending, nowMs);
    let role: FingerRole;
    if (this.find('move')) {
      if (this.find('other')) return; // a third finger: ignored
      role = 'other';
    } else {
      role = this.find('other') ? 'move' : 'pending';
    }
    const finger: Finger = {
      identifier,
      role,
      startX: x,
      startY: y,
      x,
      y,
      startedAtMs: nowMs,
      lastMs: nowMs,
    };
    this.fingers.set(identifier, finger);
    if (role === 'move') this.becomeMover(finger, nowMs);
    else if (role === 'other') this.gesture = null;
  }

  /** Without a time, the finger's last time is used (distance-based gestures only). */
  move(identifier: number, x: number, y: number, nowMs?: number): void {
    const f = this.fingers.get(identifier);
    if (!f) return;
    const t = nowMs ?? f.lastMs;
    const prev = { x: f.x, y: f.y, t: f.lastMs };
    f.x = x;
    f.y = y;
    f.lastMs = t;
    if (f.role === 'pending' && startsMoving(x - f.startX, y - f.startY)) this.becomeMover(f, t, prev);
    else if (f.role === 'move') this.drag(f, t);
    else if (f.role === 'other') this.recognize(f, t);
  }

  /** Once per frame: a resting first finger becomes the other finger (a hold), and holds are timed. */
  update(nowMs: number): void {
    const pending = this.find('pending');
    if (pending && nowMs - pending.startedAtMs >= GESTURE.holdMs) {
      pending.role = 'other';
      this.gesture = null;
      this.recognize(pending, nowMs);
    }
    const other = this.find('other');
    if (other) this.recognize(other, nowMs);
    this.flick.idle(nowMs);
  }

  /** `touchend` and `touchcancel`: only the identifiers in `changedTouches` are released. */
  end(identifier: number, nowMs?: number): void {
    const f = this.fingers.get(identifier);
    if (!f) return;
    this.fingers.delete(identifier);
    if (f.role === 'move') {
      this.stickOrigin = null;
      return;
    }
    if (f.role !== 'other') return; // a pending finger alone: a tap does nothing
    const dx = f.x - f.startX;
    const dy = f.y - f.startY;
    if (this.gesture === null) {
      // A flick too fast for a move event in between still counts; so does a quick tap.
      const kind = classifyOther(dx, dy, 0);
      if (kind === 'flickUp' || kind === 'flickDown') this.applyOther(kind);
      else if (isTap(dx, dy, (nowMs ?? f.lastMs) - f.startedAtMs)) this.latched |= Button.Jump;
    }
    this.gesture = null;
  }

  /** `touchcancel`: the system took the finger; it is released with no gesture (no tap, no flick). */
  cancel(identifier: number): void {
    const f = this.fingers.get(identifier);
    if (!f) return;
    this.fingers.delete(identifier);
    if (f.role === 'move') this.stickOrigin = null;
    else if (f.role === 'other') this.gesture = null;
  }

  releaseAll(): void {
    this.fingers.clear();
    this.stickOrigin = null;
    this.latched = 0;
    this.gesture = null;
    this.pulseDown = false;
  }

  /** `from`: the finger's last sample before this one, where a flick starting now would start. */
  private becomeMover(f: Finger, nowMs: number, from = { x: f.x, y: f.y, t: f.lastMs }): void {
    f.role = 'move';
    this.stickOrigin = { x: f.startX, y: f.startY };
    this.flick.reset(from.x, from.y, from.t);
    this.drag(f, nowMs);
  }

  private drag(f: Finger, nowMs: number): void {
    this.trailOrigin(f.x, f.y);
    if (!this.flick.push(f.x, f.y, nowMs)) return;
    const sideways = Math.abs(this.stick().x) >= MOVE_DEADZONE;
    if (flickUpJumps(this.context, sideways)) this.latched |= Button.Jump;
  }

  private trailOrigin(x: number, y: number): void {
    const o = this.stickOrigin;
    if (!o) return;
    const r = TOUCH_METRICS.stickBaseRadiusPx;
    const d = Math.hypot(x - o.x, y - o.y);
    if (d <= r) return;
    const k = 1 - r / d;
    this.stickOrigin = { x: o.x + (x - o.x) * k, y: o.y + (y - o.y) * k };
  }

  private recognize(f: Finger, nowMs: number): void {
    if (this.gesture !== null) return; // the first gesture wins
    const kind = classifyOther(f.x - f.startX, f.y - f.startY, nowMs - f.startedAtMs);
    if (kind === null) return;
    this.gesture = kind;
    this.applyOther(kind);
  }

  private applyOther(kind: OtherGesture): void {
    if (kind === 'flickUp') this.latched |= Button.Jump;
    else if (kind === 'flickDown') {
      const sends = flickDownSends(this.context);
      if (sends.down) this.pulseDown = true;
      if (sends.jump) this.latched |= Button.Jump;
    } else if (kind === 'hold') this.latched |= Button.Gadget;
  }

  stick(): StickState {
    const f = this.find('move');
    if (!f || !this.stickOrigin) return IDLE_STICK;
    const s = applyStick(
      f.x - this.stickOrigin.x,
      f.y - this.stickOrigin.y,
      TOUCH_METRICS.stickBaseRadiusPx,
      this.tuning,
    );
    // Up or Down only when dragged more up or down than sideways.
    if (s.active && Math.abs(s.y) <= Math.abs(s.x))
      return { x: s.x, y: 0, magnitude: Math.abs(s.x), active: true };
    return s;
  }

  sample(): SourceSample {
    const held = this.gesture === 'hold' && this.find('other') ? Button.Gadget : 0;
    const s = this.stick();
    const moveY = this.pulseDown ? 1 : s.y;
    return { moveX: s.x, moveY, held, latched: this.latched, lastUseMs: this.lastUseMs };
  }

  consumeLatched(): void {
    this.latched = 0;
    this.pulseDown = false;
  }

  takePause(): boolean {
    if (this.pauses === 0) return false;
    this.pauses = 0;
    return true;
  }

  /** The stick, for the debug overlay and tests (nothing draws it: Inside shows no controls). */
  view(): {
    readonly stickOrigin: { readonly x: number; readonly y: number } | null;
    readonly stickKnob: { readonly x: number; readonly y: number } | null;
    readonly holding: boolean;
  } {
    const s = this.stick();
    const origin = this.stickOrigin;
    const r = TOUCH_METRICS.stickBaseRadiusPx;
    return {
      stickOrigin: origin,
      stickKnob: origin ? { x: origin.x + s.x * r, y: origin.y + s.y * r } : null,
      holding: this.gesture === 'hold',
    };
  }
}

/**
 * Touch Events on the game canvas only, non-passive so the browser never scrolls or zooms the game
 * (menus keep normal scrolling). Coordinates are relative to the canvas rectangle at event time.
 */
export function attachTouchListeners(
  canvas: HTMLElement,
  controls: TouchControls,
  now: () => number,
  onTouch?: () => void,
): () => void {
  const local = (t: Touch): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return { x: t.clientX - rect.left, y: t.clientY - rect.top };
  };
  const onStart = (e: TouchEvent): void => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      const p = local(t);
      controls.begin(t.identifier, p.x, p.y, now());
    }
    onTouch?.();
  };
  const onMove = (e: TouchEvent): void => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      const p = local(t);
      controls.move(t.identifier, p.x, p.y, now());
    }
  };
  const onEnd = (e: TouchEvent): void => {
    e.preventDefault();
    // The lift position finishes a flick the move events missed.
    for (const t of Array.from(e.changedTouches)) {
      const p = local(t);
      const time = now();
      controls.move(t.identifier, p.x, p.y, time);
      controls.end(t.identifier, time);
    }
  };
  const onCancel = (e: TouchEvent): void => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) controls.cancel(t.identifier);
  };
  const onPointerCancel = (): void => {
    controls.releaseAll();
  };
  const opts: AddEventListenerOptions = { passive: false };
  canvas.addEventListener('touchstart', onStart, opts);
  canvas.addEventListener('touchmove', onMove, opts);
  canvas.addEventListener('touchend', onEnd, opts);
  canvas.addEventListener('touchcancel', onCancel, opts);
  canvas.addEventListener('pointercancel', onPointerCancel);
  return () => {
    canvas.removeEventListener('touchstart', onStart);
    canvas.removeEventListener('touchmove', onMove);
    canvas.removeEventListener('touchend', onEnd);
    canvas.removeEventListener('touchcancel', onCancel);
    canvas.removeEventListener('pointercancel', onPointerCancel);
  };
}
