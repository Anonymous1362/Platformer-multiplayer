import type { TouchControls } from '../input/TouchControls';
import { TOUCH_METRICS, type PlacedButton } from '../input/TouchLayout';
import { DEFAULT_SEMANTIC, UiTokens, type SemanticColors } from '../theme/ThemePalette';

/** Label keys (spec 8.11); the pause button shows a symbol, not a word. */
const LABEL_KEYS: Readonly<Record<Exclude<PlacedButton['role'], 'pause'>, string>> = {
  jump: 'touch.jump',
  gadget: 'touch.gadget',
  run: 'touch.run',
  crouch: 'touch.crouch',
};

function labelFor(role: PlacedButton['role'], t: (key: string) => string): string {
  return role === 'pause' ? 'II' : t(LABEL_KEYS[role]);
}

function circle(diameter: number): HTMLDivElement {
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'absolute',
    width: `${String(diameter)}px`,
    height: `${String(diameter)}px`,
    marginLeft: `${String(-diameter / 2)}px`,
    marginTop: `${String(-diameter / 2)}px`,
    borderRadius: '50%',
    boxSizing: 'border-box',
    transition: 'transform 60ms ease-out, background-color 60ms ease-out, box-shadow 60ms ease-out',
  });
  return el;
}

/**
 * On-screen touch controls (spec section 8.8), drawn as a DOM layer over the canvas with
 * `pointer-events: none`, so every touch still lands on the canvas, where `TouchControls` owns it.
 * Pressed buttons scale to 0.93 and glow; so do Run while locked and Crouch while toggled. Shown on touch
 * devices, or after the first touch. In Gestures mode only the pause icon shows, and the stick only
 * while the move thumb is down.
 */
export class TouchControlView {
  private readonly root: HTMLDivElement;
  private readonly controls: TouchControls;
  private readonly buttons = new Map<PlacedButton['role'], HTMLDivElement>();
  private readonly pressedState = new Map<PlacedButton['role'], boolean>();
  private readonly stickBase: HTMLDivElement;
  private readonly stickKnob: HTMLDivElement;
  private layoutKey = '';
  private visible: boolean;
  private translate: (key: string) => string = (key) => key;
  private colors: SemanticColors = DEFAULT_SEMANTIC;

  constructor(parent: HTMLElement, controls: TouchControls, visible: boolean) {
    this.controls = controls;
    this.visible = visible;
    this.root = document.createElement('div');
    this.root.setAttribute('aria-hidden', 'true');
    this.root.dataset['role'] = 'touch-controls';
    Object.assign(this.root.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      userSelect: 'none',
      fontFamily: 'system-ui, sans-serif',
      display: visible ? 'block' : 'none',
    });
    const baseD = TOUCH_METRICS.stickBaseRadiusPx * 2;
    const knobD = TOUCH_METRICS.stickKnobRadiusPx * 2;
    this.stickBase = circle(baseD);
    Object.assign(this.stickBase.style, {
      border: `2px solid ${UiTokens.stroke}`,
      background: 'rgba(12, 19, 25, 0.28)',
    });
    this.stickKnob = circle(knobD);
    Object.assign(this.stickKnob.style, {
      background: 'rgba(234, 242, 242, 0.55)',
      boxShadow: '0 0 14px rgba(79, 240, 216, 0.35)',
    });
    this.root.append(this.stickBase, this.stickKnob);
    parent.append(this.root);
  }

  /** Shows the controls (for example after the first touch on a device that hid them). */
  show(): void {
    if (this.visible) return;
    this.visible = true;
    this.root.style.display = 'block';
  }

  /** Button labels in a new language: re-labels the buttons now. */
  setTranslate(translate: (key: string) => string): void {
    this.translate = translate;
    for (const [role, el] of this.buttons) {
      const label = el.querySelector<HTMLElement>('[data-label]');
      if (label) label.textContent = labelFor(role, translate);
    }
  }

  /** Colorblind palette for the press glow (spec 8.6). */
  setColors(colors: SemanticColors): void {
    this.colors = colors;
  }

  /** Button opacity from Settings (30–100%). */
  setOpacity(pct: number): void {
    this.root.style.opacity = String(Math.min(1, Math.max(0.3, pct / 100)));
  }

  /** Hides the controls without losing their state (menus and the title screen have no use for them). */
  setSuppressed(suppressed: boolean): void {
    this.root.style.visibility = suppressed ? 'hidden' : 'visible';
  }

  private rebuildButtons(): void {
    const layout = this.controls.currentLayout;
    const placed = layout.buttons.map((b) => `${b.role}@${String(b.cx)},${String(b.cy)},${String(b.radius)}`);
    const key = `${String(layout.width)}x${String(layout.height)}:${placed.join(';')}`;
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    for (const el of this.buttons.values()) el.remove();
    this.buttons.clear();
    this.pressedState.clear();
    for (const b of layout.buttons) {
      const el = circle(b.radius * 2);
      el.dataset['control'] = b.role;
      Object.assign(el.style, {
        left: `${String(b.cx)}px`,
        top: `${String(b.cy)}px`,
        border: `2px solid ${UiTokens.stroke}`,
        background: 'rgba(12, 19, 25, 0.42)',
        color: UiTokens.textPrimary,
        fontSize: b.role === 'pause' ? '14px' : '11px',
        fontWeight: '700',
        letterSpacing: '0.06em',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      });
      const label = document.createElement('span');
      label.dataset['label'] = b.role;
      label.textContent = labelFor(b.role, this.translate);
      el.append(label);
      this.root.append(el);
      this.buttons.set(b.role, el);
    }
  }

  /** Called once per rendered frame; `crouchToggled` lights the Crouch button (Extended). */
  update(crouchToggled = false): void {
    if (!this.visible) return;
    this.rebuildButtons();
    const view = this.controls.view();
    for (const [role, el] of this.buttons) {
      const pressed = role !== 'pause' && (view.held.has(role) || (role === 'crouch' && crouchToggled));
      if (this.pressedState.get(role) === pressed) continue; // write styles only on change
      this.pressedState.set(role, pressed);
      el.style.transform = pressed ? 'scale(0.93)' : 'scale(1)';
      el.style.background = pressed ? 'rgba(79, 240, 216, 0.30)' : 'rgba(12, 19, 25, 0.42)';
      el.style.boxShadow = pressed ? `0 0 18px ${this.colors.accent}` : 'none';
    }
    const layout = this.controls.currentLayout;
    const origin = view.stickOrigin ?? { x: layout.fixedStick.cx, y: layout.fixedStick.cy };
    const knob = view.stickKnob ?? origin;
    // Gestures: no stick on screen until the move thumb lands.
    const idle = layout.mode === 'gestures' ? '0' : '0.45';
    this.stickBase.style.left = `${String(origin.x)}px`;
    this.stickBase.style.top = `${String(origin.y)}px`;
    this.stickBase.style.opacity = view.stickOrigin ? '1' : idle;
    this.stickKnob.style.left = `${String(knob.x)}px`;
    this.stickKnob.style.top = `${String(knob.y)}px`;
    this.stickKnob.style.opacity = view.stickOrigin ? '1' : idle;
  }

  destroy(): void {
    this.root.remove();
  }
}
