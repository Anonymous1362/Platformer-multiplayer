import type { TouchControls } from '../input/TouchControls';
import { UiTokens } from '../theme/ThemePalette';

/**
 * On-screen touch controls (spec section 8.8), drawn as a DOM layer over the canvas with
 * `pointer-events: none`, so every touch still lands on the canvas, where `TouchControls` owns it. Inside's
 * controls (GAME_DESIGN §3.2, Step 4e part 2): nothing on screen but the pause icon; the stick and the
 * gestures are never drawn. Shown on touch devices, or after the first touch.
 */
export class TouchControlView {
  private readonly root: HTMLDivElement;
  private readonly controls: TouchControls;
  private readonly pause: HTMLDivElement;
  private layoutKey = '';
  private visible: boolean;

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
    this.pause = document.createElement('div');
    this.pause.dataset['control'] = 'pause';
    Object.assign(this.pause.style, {
      position: 'absolute',
      borderRadius: '50%',
      boxSizing: 'border-box',
      border: `2px solid ${UiTokens.stroke}`,
      background: 'rgba(12, 19, 25, 0.42)',
      color: UiTokens.textPrimary,
      fontSize: '14px',
      fontWeight: '700',
      letterSpacing: '0.06em',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      opacity: '0.7',
    });
    this.pause.textContent = 'II';
    this.root.append(this.pause);
    parent.append(this.root);
  }

  /** Shows the controls (for example after the first touch on a device that hid them). */
  show(): void {
    if (this.visible) return;
    this.visible = true;
    this.root.style.display = 'block';
  }

  /** Hides the controls without losing their state (menus and the title screen have no use for them). */
  setSuppressed(suppressed: boolean): void {
    this.root.style.visibility = suppressed ? 'hidden' : 'visible';
  }

  /** Called once per rendered frame: places the pause icon for the current canvas size. */
  update(): void {
    if (!this.visible) return;
    const p = this.controls.currentLayout.pause;
    const key = `${String(p.cx)},${String(p.cy)},${String(p.radius)}`;
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    const d = p.radius * 2;
    Object.assign(this.pause.style, {
      left: `${String(p.cx - p.radius)}px`,
      top: `${String(p.cy - p.radius)}px`,
      width: `${String(d)}px`,
      height: `${String(d)}px`,
    });
  }

  destroy(): void {
    this.root.remove();
  }
}
