import { GamepadControls, type GamepadLike } from '../input/GamepadControls';
import { installInputCleanup, InputRouter } from '../input/InputRouter';
import { attachKeyboardMouse, KeyboardMouseControls } from '../input/KeyboardMouseControls';
import { attachTouchListeners, TouchControls } from '../input/TouchControls';
import type { MenuIntent } from '../input/MenuNav';
import type { GestureContext } from '../input/TouchGestures';
import { buildLayout } from '../input/TouchLayout';
import { TouchControlView } from '../hud/TouchControlView';

/**
 * The composition-root side of input: builds the adapters and the router, attaches the DOM listeners
 * to the game canvas, installs the M6 cleanup triggers, and owns the on-screen touch controls.
 */
export class GameInput {
  readonly router: InputRouter;
  readonly touch = new TouchControls();
  readonly keyboard = new KeyboardMouseControls();
  readonly gamepad = new GamepadControls();
  private readonly win: Window;
  private readonly showTouch: boolean;
  private view: TouchControlView | null = null;
  private readonly interruptListeners = new Set<(reason: string) => void>();
  private readonly detach: (() => void)[] = [];
  private size = { width: 0, height: 0 };

  constructor(win: Window, touchDevice: boolean) {
    this.win = win;
    this.showTouch = touchDevice;
    this.router = new InputRouter([this.touch, this.keyboard, this.gamepad]);
    this.detach.push(
      installInputCleanup(this.router, { window: win, document: win.document }, (reason) => {
        for (const listener of this.interruptListeners) listener(reason);
      }),
    );
  }

  /** Attach to the game canvas once Phaser has created it. `overlayParent` hosts the touch controls. */
  attach(canvas: HTMLElement, overlayParent: HTMLElement): void {
    const now = (): number => this.win.performance.now();
    this.view = new TouchControlView(overlayParent, this.touch, this.showTouch);
    this.detach.push(
      attachTouchListeners(canvas, this.touch, now, () => this.view?.show()),
      attachKeyboardMouse(this.win, canvas, this.keyboard, now),
    );
    const rect = canvas.getBoundingClientRect();
    this.resize(rect.width, rect.height);
  }

  /** Canvas CSS size changed: recompute control bounds (never cache startup coordinates). */
  resize(width: number, height: number): void {
    this.size = { width, height };
    if (width > 0 && height > 0) this.touch.setLayout(buildLayout(width, height));
  }

  /** Where Kes stands, for the touch gestures (the level scene sets it every frame). */
  setGestureContext(context: GestureContext): void {
    this.touch.setContext(context);
  }

  /** The current canvas size in CSS px. */
  get canvasSize(): { readonly width: number; readonly height: number } {
    return this.size;
  }

  /** Once per rendered frame: poll the Gamepad API, time the touch gestures, refresh the touch view. */
  frame(): void {
    this.touch.update(this.win.performance.now());
    const nav = this.win.navigator as Navigator & { getGamepads?: () => (Gamepad | null)[] };
    if (typeof nav.getGamepads === 'function') {
      let pads: readonly (GamepadLike | null)[] = [];
      try {
        pads = nav.getGamepads();
      } catch {
        pads = []; // some WebViews throw outside a secure context
      }
      this.gamepad.poll(pads, this.win.performance.now());
    }
    this.view?.update();
  }

  /** Menu intents from the keyboard and every gamepad since the last call (drain once per frame). */
  takeMenuIntents(): MenuIntent[] {
    return [...this.keyboard.menu.take(), ...this.gamepad.menu.take()];
  }

  /** The on-screen touch controls (the pause icon; null before `attach`). */
  get touchView(): TouchControlView | null {
    return this.view;
  }

  /** Scenes subscribe to pause and reset their loop when the page is interrupted. */
  onInterrupted(listener: (reason: string) => void): () => void {
    this.interruptListeners.add(listener);
    return () => this.interruptListeners.delete(listener);
  }

  destroy(): void {
    for (const off of this.detach.splice(0)) off();
    this.view?.destroy();
    this.view = null;
  }
}
