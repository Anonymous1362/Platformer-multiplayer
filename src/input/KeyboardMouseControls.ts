import { Button } from '../core/InputTypes';
import { DEFAULT_KEYS, KEY_ACTIONS, normalizeCode, type KeyAction, type KeyBindings } from './Bindings';
import { LOCAL_BUTTONS, LocalButton, styledMoveX, WALK_DEFLECTION, type ControlStyle } from './ControlStyle';
import type { InputSource, SourceSample } from './InputRouter';
import { MenuIntentQueue, menuIntentForKey } from './MenuNav';

/**
 * Keyboard (spec sections 8.9 and 14.4); the mouse no longer plays (no aiming or shooting since Step 4c).
 * Both keyboard columns work at the same time. Only physical down/up changes state: OS key repeat is
 * ignored, so a key cleared by a blur stays released until it is pressed again. Bindings are rebindable
 * (`setBindings`, spec 8.13). The control style (GAME_DESIGN §3.2): Standard runs unless Walk is held;
 * Extended walks unless Run is held, and Crouch toggles (the router keeps the toggle).
 */
export type { KeyAction } from './Bindings';

const ACTION_BITS: Partial<Readonly<Record<KeyAction, number>>> = {
  jump: Button.Jump,
  gadget: Button.Gadget,
  run: LocalButton.Run,
  crouch: LocalButton.Crouch,
};

export class KeyboardMouseControls implements InputSource {
  readonly kind = 'keyboard';
  /** Menu intents from the keyboard; drained by whichever menu is open. */
  readonly menu = new MenuIntentQueue();
  /** A code may drive several actions while a conflict is flagged in Settings. */
  private readonly codeToActions = new Map<string, KeyAction[]>();
  private readonly down = new Set<string>();
  private latched = 0;
  private pauses = 0;
  private lastUseMs = Number.NEGATIVE_INFINITY;
  private style: ControlStyle = 'standard';

  constructor(bindings: KeyBindings = DEFAULT_KEYS) {
    this.setBindings(bindings);
  }

  /** Standard or Extended (Settings → Controls → Control style). */
  setStyle(style: ControlStyle): void {
    this.style = style;
  }

  /** Rebinding (Settings → Controls → Rebind) applies at once; held keys are released. */
  setBindings(bindings: KeyBindings): void {
    this.codeToActions.clear();
    for (const action of KEY_ACTIONS) {
      for (const code of bindings[action]) {
        if (code === null) continue;
        const list = this.codeToActions.get(code) ?? [];
        list.push(action);
        this.codeToActions.set(code, list);
      }
    }
    this.down.clear();
  }

  /** True when the key is bound or navigates menus (the caller then prevents the browser default). */
  keyDown(rawCode: string, repeat: boolean, nowMs: number): boolean {
    const intent = menuIntentForKey(rawCode, repeat);
    if (intent) this.menu.push(intent);
    const code = normalizeCode(rawCode);
    const actions = this.codeToActions.get(code);
    if (!actions) return intent !== null;
    if (repeat || this.down.has(code)) return true;
    this.down.add(code);
    this.lastUseMs = nowMs;
    for (const action of actions) {
      if (action === 'pause') this.pauses += 1;
      this.latched |= ACTION_BITS[action] ?? 0;
    }
    return true;
  }

  keyUp(rawCode: string): boolean {
    const code = normalizeCode(rawCode);
    if (!this.codeToActions.has(code)) return false;
    this.down.delete(code);
    return true;
  }

  releaseAll(): void {
    this.down.clear();
    this.latched = 0;
    this.menu.clear();
  }

  private isActionDown(action: KeyAction): boolean {
    for (const code of this.down) if (this.codeToActions.get(code)?.includes(action)) return true;
    return false;
  }

  sample(): SourceSample {
    // Run and Crouch belong to Extended; in Standard they do nothing.
    const mask = this.style === 'extended' ? ~0 : ~LOCAL_BUTTONS;
    let held = 0;
    for (const code of this.down) {
      for (const action of this.codeToActions.get(code) ?? []) held |= ACTION_BITS[action] ?? 0;
    }
    held &= mask;
    // Holding Walk moves at the walk deflection, which the simulation reads as walking (GAME_DESIGN §3.2).
    const pace = this.style === 'standard' && this.isActionDown('walk') ? WALK_DEFLECTION : 1;
    const raw = ((this.isActionDown('right') ? 1 : 0) - (this.isActionDown('left') ? 1 : 0)) * pace;
    let x = styledMoveX(this.style, raw, (held & LocalButton.Run) !== 0);
    let y = (this.isActionDown('down') ? 1 : 0) - (this.isActionDown('up') ? 1 : 0);
    const length = Math.hypot(x, y);
    if (length > 1) {
      // Diagonals are never faster (spec 14.3).
      x /= length;
      y /= length;
    }
    return { moveX: x, moveY: y, held, latched: this.latched & mask, lastUseMs: this.lastUseMs };
  }

  consumeLatched(): void {
    this.latched = 0;
  }

  takePause(): boolean {
    if (this.pauses === 0) return false;
    this.pauses = 0;
    return true;
  }
}

/**
 * Window keyboard listeners and canvas mouse listeners. Modified keys (Ctrl, Cmd, Alt) are never
 * handled, so browser shortcuts such as Ctrl/Cmd + W, R, T, L, Q keep working (spec 8.13).
 */
/**
 * A focused input, text area, select, editable element, or anything marked `data-keys="own"` (the
 * layout editor's movable controls) takes its own keys.
 */
export function isFormControl(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches('input, textarea, select, [data-keys="own"]');
}

export function attachKeyboardMouse(
  win: Window,
  canvas: HTMLElement,
  controls: KeyboardMouseControls,
  now: () => number,
): () => void {
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Keys typed into a form control (a slider, a code box) belong to that control, not the game.
    if (isFormControl(e.target)) return;
    if (controls.keyDown(e.code, e.repeat, now())) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    // Key-ups always reach the game, so a key held before focusing a control is still released.
    if (controls.keyUp(e.code) && !isFormControl(e.target)) e.preventDefault();
  };
  win.addEventListener('keydown', onKeyDown);
  win.addEventListener('keyup', onKeyUp);
  return () => {
    win.removeEventListener('keydown', onKeyDown);
    win.removeEventListener('keyup', onKeyUp);
  };
}
