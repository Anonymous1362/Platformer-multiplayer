import { Button, type StickState } from '../core/InputTypes';
import { applyStick, DEFAULT_STICK_TUNING, type StickTuning } from './StickMath';
import { LocalButton, MOVE_DEADZONE, styledMoveX, type ControlStyle } from './ControlStyle';
import {
  classifyGesture,
  NO_GESTURE_CONTEXT,
  swipePressesJump,
  type GestureContext,
  type GestureKind,
} from './TouchGestures';
import { hitTest, TOUCH_METRICS, type TouchControlRole, type TouchLayout } from './TouchLayout';
import type { InputSource, SourceSample } from './InputRouter';

/** One finger and the control it owns (spec section 14.1). */
export interface ActiveTouch {
  readonly identifier: number;
  readonly role: TouchControlRole;
  readonly startX: number;
  readonly startY: number;
  currentX: number;
  currentY: number;
  readonly startedAtMs: number;
}

/** What a press on each button sends. Run toggles the run lock; the stick and gesture fingers send none. */
const PRESS_BITS: Readonly<Partial<Record<TouchControlRole, number>>> = {
  jump: Button.Jump,
  gadget: Button.Gadget,
  crouch: LocalButton.Crouch,
};

/** What holding each button sends (Crouch is a toggle: its press is enough). */
const HOLD_BITS: Readonly<Partial<Record<TouchControlRole, number>>> = {
  jump: Button.Jump,
  gadget: Button.Gadget,
};

const IDLE_STICK: StickState = { x: 0, y: 0, magnitude: 0, active: false };

/**
 * Multi-touch finger ownership (spec section 14.2) for both touch modes (GAME_DESIGN §3.2). A finger owns
 * at most one role and a role has at most one finger: the control is chosen where the finger lands and
 * never changes while it slides, and a second finger on an owned control is ignored (first owner wins).
 * Releasing one finger never releases another finger's control. Pure logic: the DOM listeners are in
 * `attachTouchListeners`.
 *
 * - **Buttons**: the stick (floating or fixed), Jump, Grab, and in the Extended style Run (a lock that
 *   lasts until the stick finger lifts or Run is tapped again, so the same thumb can then jump) and
 *   Crouch (a toggle, kept by the router).
 * - **Gestures**: the move half is a floating stick whose centre trails the thumb (it stays within one
 *   radius, so turning around is quick); the stick's distance sets walk or run whatever the style, and
 *   it only sends Up or Down when dragged more up or down than sideways, so running never crouches by
 *   accident. The action half reads swipes and holds (`TouchGestures`); time-based gestures need
 *   `update(nowMs)` once per frame.
 */
export class TouchControls implements InputSource {
  readonly kind = 'touch';
  private layout: TouchLayout;
  private tuning: StickTuning;
  private style: ControlStyle = 'standard';
  private readonly touches = new Map<number, ActiveTouch>();
  private readonly owners = new Map<TouchControlRole, number>();
  /** Origin of the stick finger (floating stick: where it landed; Gestures: trails the thumb). */
  private stickOrigin: { x: number; y: number } | null = null;
  private latched = 0;
  private pauses = 0;
  private lastUseMs = Number.NEGATIVE_INFINITY;
  /** Buttons + Extended: Run was tapped and the stick finger is still down. */
  private runLock = false;
  /** Gestures: the action finger's gesture once decided (null while undecided or without a finger). */
  private gesture: GestureKind | null = null;
  /** A swipe recognized only as the finger lifted (a fast flick): its Up or Down lasts one tick. */
  private pulseY = 0;
  private context: GestureContext = NO_GESTURE_CONTEXT;

  constructor(layout: TouchLayout, tuning: StickTuning = DEFAULT_STICK_TUNING) {
    this.layout = layout;
    this.tuning = tuning;
  }

  /** Deadzone, saturation, and curve from Settings (spec 14.3). */
  setTuning(tuning: StickTuning): void {
    this.tuning = tuning;
  }

  /** Standard or Extended (Buttons mode only; Gestures read the same in both). */
  setStyle(style: ControlStyle): void {
    this.style = style;
    this.runLock = false;
  }

  /** Where Kes stands, so a swipe can mean jump or climb, crouch or drop (set by the scene each frame). */
  setContext(context: GestureContext): void {
    this.context = context;
  }

  /**
   * New canvas size or safe area: controls move, but every finger keeps the control it owns. A new touch
   * mode releases every finger (their controls may not exist in it).
   */
  setLayout(layout: TouchLayout): void {
    const modeChanged = layout.mode !== this.layout.mode;
    this.layout = layout;
    if (modeChanged) this.releaseAll();
  }

  get currentLayout(): TouchLayout {
    return this.layout;
  }

  /** The action finger's gesture (tests and the debug overlay). */
  get currentGesture(): GestureKind | null {
    return this.gesture;
  }

  begin(identifier: number, x: number, y: number, nowMs: number): void {
    if (this.touches.has(identifier)) return;
    this.lastUseMs = nowMs;
    const hit = hitTest(this.layout, x, y);
    if (hit === null) return;
    if (hit === 'pause') {
      this.pauses += 1;
      return;
    }
    if (this.owners.has(hit)) return; // first owner wins
    this.touches.set(identifier, {
      identifier,
      role: hit,
      startX: x,
      startY: y,
      currentX: x,
      currentY: y,
      startedAtMs: nowMs,
    });
    this.owners.set(hit, identifier);
    if (hit === 'move') {
      this.stickOrigin = this.layout.floatingStick
        ? { x, y }
        : { x: this.layout.fixedStick.cx, y: this.layout.fixedStick.cy };
    } else if (hit === 'action') {
      this.gesture = null;
    } else if (hit === 'run') {
      this.runLock = !this.runLock;
    } else {
      this.latched |= PRESS_BITS[hit] ?? 0;
    }
  }

  /** Without a time, only distance-based gestures (swipes) are recognized. */
  move(identifier: number, x: number, y: number, nowMs?: number): void {
    const touch = this.touches.get(identifier);
    if (!touch) return;
    touch.currentX = x;
    touch.currentY = y;
    if (touch.role === 'move' && this.layout.mode === 'gestures') this.trailOrigin(x, y);
    if (touch.role === 'action') this.recognize(touch, nowMs ?? touch.startedAtMs);
  }

  /** Once per frame: holds are recognized by time. */
  update(nowMs: number): void {
    const id = this.owners.get('action');
    const touch = id === undefined ? undefined : this.touches.get(id);
    if (touch) this.recognize(touch, nowMs);
  }

  /** `touchend` and `touchcancel`: only the identifiers in `changedTouches` are released. */
  end(identifier: number): void {
    const touch = this.touches.get(identifier);
    if (!touch) return;
    this.touches.delete(identifier);
    this.owners.delete(touch.role);
    if (touch.role === 'move') {
      this.stickOrigin = null;
      this.runLock = false;
    } else if (touch.role === 'action') {
      // A flick too fast for a move event in between still counts. A swipe's Up or Down lasts one more
      // tick after the lift, so even a flick recognized in the same tick reaches the simulation.
      let kind = this.gesture;
      if (kind === null) {
        kind = classifyGesture(touch.currentX - touch.startX, touch.currentY - touch.startY, 0);
        if (kind === 'swipeUp' || kind === 'swipeDown') this.applySwipe(kind);
      }
      if (kind === 'swipeUp') this.pulseY = -1;
      else if (kind === 'swipeDown') this.pulseY = 1;
      this.gesture = null;
    }
  }

  releaseAll(): void {
    this.touches.clear();
    this.owners.clear();
    this.stickOrigin = null;
    this.latched = 0;
    this.runLock = false;
    this.gesture = null;
    this.pulseY = 0;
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

  private recognize(touch: ActiveTouch, nowMs: number): void {
    if (this.gesture !== null) return; // the first gesture wins
    const kind = classifyGesture(
      touch.currentX - touch.startX,
      touch.currentY - touch.startY,
      nowMs - touch.startedAtMs,
    );
    if (kind === null) return;
    this.gesture = kind;
    if (kind === 'swipeUp' || kind === 'swipeDown') this.applySwipe(kind);
    else if (kind === 'hold') this.latched |= Button.Gadget;
  }

  private applySwipe(kind: 'swipeUp' | 'swipeDown'): void {
    const sideways = Math.abs(this.stick().x) >= MOVE_DEADZONE;
    if (swipePressesJump(kind, this.context, sideways)) this.latched |= Button.Jump;
  }

  stick(): StickState {
    const id = this.owners.get('move');
    const touch = id === undefined ? undefined : this.touches.get(id);
    if (!touch || !this.stickOrigin) return IDLE_STICK;
    const s = applyStick(
      touch.currentX - this.stickOrigin.x,
      touch.currentY - this.stickOrigin.y,
      TOUCH_METRICS.stickBaseRadiusPx,
      this.tuning,
    );
    // Gestures: the move thumb sends Up or Down only when dragged more up or down than sideways.
    if (this.layout.mode === 'gestures' && s.active && Math.abs(s.y) <= Math.abs(s.x)) {
      return { x: s.x, y: 0, magnitude: Math.abs(s.x), active: true };
    }
    return s;
  }

  sample(): SourceSample {
    let held = 0;
    for (const role of this.owners.keys()) held |= HOLD_BITS[role] ?? 0;
    if (this.gesture === 'hold') held |= Button.Gadget;
    const run = this.runLock && this.style === 'extended';
    if (run) held |= LocalButton.Run;
    const s = this.stick();
    const moveX = this.layout.mode === 'gestures' ? s.x : styledMoveX(this.style, s.x, run);
    let moveY = s.y;
    if (this.gesture === 'swipeUp') moveY = -1;
    else if (this.gesture === 'swipeDown') moveY = 1;
    else if (this.pulseY !== 0) moveY = this.pulseY;
    return { moveX, moveY, held, latched: this.latched, lastUseMs: this.lastUseMs };
  }

  consumeLatched(): void {
    this.latched = 0;
    this.pulseY = 0;
  }

  takePause(): boolean {
    if (this.pauses === 0) return false;
    this.pauses = 0;
    return true;
  }

  /** For the on-screen view: who holds what (the run lock counts as holding Run), and where the stick sits. */
  view(): {
    readonly held: ReadonlySet<TouchControlRole>;
    readonly stickOrigin: { readonly x: number; readonly y: number } | null;
    readonly stickKnob: { readonly x: number; readonly y: number } | null;
  } {
    const s = this.stick();
    const origin = this.stickOrigin;
    const r = TOUCH_METRICS.stickBaseRadiusPx;
    const held = new Set(this.owners.keys());
    if (this.runLock) held.add('run');
    else held.delete('run');
    return {
      held,
      stickOrigin: origin,
      stickKnob: origin ? { x: origin.x + s.x * r, y: origin.y + s.y * r } : null,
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
      controls.move(t.identifier, p.x, p.y, now());
      controls.end(t.identifier);
    }
  };
  const onPointerCancel = (): void => {
    controls.releaseAll();
  };
  const opts: AddEventListenerOptions = { passive: false };
  canvas.addEventListener('touchstart', onStart, opts);
  canvas.addEventListener('touchmove', onMove, opts);
  canvas.addEventListener('touchend', onEnd, opts);
  canvas.addEventListener('touchcancel', onEnd, opts);
  canvas.addEventListener('pointercancel', onPointerCancel);
  return () => {
    canvas.removeEventListener('touchstart', onStart);
    canvas.removeEventListener('touchmove', onMove);
    canvas.removeEventListener('touchend', onEnd);
    canvas.removeEventListener('touchcancel', onEnd);
    canvas.removeEventListener('pointercancel', onPointerCancel);
  };
}
