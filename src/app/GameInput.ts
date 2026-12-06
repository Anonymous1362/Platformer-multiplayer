import { GamepadControls, type GamepadLike } from '../input/GamepadControls';
import { installInputCleanup, InputRouter } from '../input/InputRouter';
import { attachKeyboardMouse, KeyboardMouseControls } from '../input/KeyboardMouseControls';
import { attachTouchListeners, TouchControls } from '../input/TouchControls';
import type { MenuIntent } from '../input/MenuNav';
import type { ControlStyle } from '../input/ControlStyle';
import type { GestureContext } from '../input/TouchGestures';
import {
  buildLayout,
  classicLayout,
  layoutProfile,
  type CustomLayout,
  type LayoutPreset,
  type TouchMode,
} from '../input/TouchLayout';
import { TouchControlView } from '../hud/TouchControlView';

/** Touch layout preferences from Settings plus the saved edits for a layout profile. */
export interface TouchPrefs {
  /** Gestures (the default) or Buttons (GAME_DESIGN §3.2). */
  readonly mode: TouchMode;
  readonly preset: LayoutPreset;
  readonly floatingStick: boolean;
  readonly buttonScale: number;
  readonly opacity: number;
  readonly custom: (profile: string) => CustomLayout | null;
}

const DEFAULT_TOUCH_PREFS: TouchPrefs = {
  mode: 'gestures',
  preset: 'classic',
  floatingStick: true,
  buttonScale: 1,
  opacity: 70,
  custom: () => null,
};

/**
 * The composition-root side of input: builds the adapters and the router, attaches the DOM listeners
 * to the game canvas, installs the M6 cleanup triggers, and owns the on-screen touch controls.
 */
export class GameInput {
  readonly router: InputRouter;
  readonly touch = new TouchControls(classicLayout(1, 1));
  readonly keyboard = new KeyboardMouseControls();
  readonly gamepad = new GamepadControls();
  private readonly win: Window;
  private readonly showTouch: boolean;
  private view: TouchControlView | null = null;
  private readonly interruptListeners = new Set<(reason: string) => void>();
  private readonly detach: (() => void)[] = [];
  private size = { width: 0, height: 0 };
  private touchPrefs: TouchPrefs = DEFAULT_TOUCH_PREFS;
  private style: ControlStyle = 'standard';
  private translate: (key: string) => string = (key) => key;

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
    this.view.setTranslate(this.translate);
    this.view.setOpacity(this.touchPrefs.opacity);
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
    this.relayout();
  }

  /** Touch button labels in the current language (spec 8.11). */
  setTranslate(translate: (key: string) => string): void {
    this.translate = translate;
    this.view?.setTranslate(translate);
  }

  /** Preset, stick type, button size, opacity, and saved edits from Settings; applied at once. */
  setTouchPrefs(prefs: TouchPrefs): void {
    this.touchPrefs = prefs;
    this.relayout();
    this.view?.setOpacity(prefs.opacity);
  }

  /** Standard or Extended for every device (Settings → Controls → Control style); applied at once. */
  setControlStyle(style: ControlStyle): void {
    if (style === this.style) return;
    this.style = style;
    this.keyboard.setStyle(style);
    this.gamepad.setStyle(style);
    this.touch.setStyle(style);
    this.router.clearCrouch();
    this.relayout();
  }

  /** Where Kes stands, for the touch gestures (the level scene sets it every frame). */
  setGestureContext(context: GestureContext): void {
    this.touch.setContext(context);
  }

  /** The layout profile (orientation and shape) of the current canvas size. */
  get layoutProfile(): string {
    return layoutProfile(this.size.width, this.size.height);
  }

  /** The current canvas size in CSS px (the layout editor draws over it). */
  get canvasSize(): { readonly width: number; readonly height: number } {
    return this.size;
  }

  private relayout(): void {
    const { width, height } = this.size;
    const p = this.touchPrefs;
    if (width <= 0 || height <= 0) return;
    this.touch.setLayout(
      buildLayout(width, height, {
        mode: p.mode,
        style: this.style,
        preset: p.preset,
        floatingStick: p.floatingStick,
        buttonScale: p.buttonScale,
        custom: p.custom(layoutProfile(width, height)),
      }),
    );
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
    this.view?.update(this.router.crouchToggled);
  }

  /** Menu intents from the keyboard and every gamepad since the last call (drain once per frame). */
  takeMenuIntents(): MenuIntent[] {
    return [...this.keyboard.menu.take(), ...this.gamepad.menu.take()];
  }

  /** The on-screen touch controls, for HUD rings on their buttons (null before `attach`). */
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
