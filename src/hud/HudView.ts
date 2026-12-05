/**
 * The in-level HUD layer, a DOM layer over the canvas. Nothing is on screen in play (GAME_DESIGN §8.1):
 * the HP, shield and heat bars and the shard counter went with the fighting (Step 4c). The layer holds
 * the sound captions now, and the save icon from Step 9. `pointer-events: none`, so touches still reach
 * the canvas.
 */
export class HudView {
  private readonly root: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    Object.assign(this.root.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      userSelect: 'none',
      fontFamily: 'system-ui, sans-serif',
    });
    // Not aria-hidden as a whole: the sound captions inside it are a live region.
    this.root.setAttribute('data-role', 'hud');
    this.root.dataset['contrast'] = 'normal';
    parent.append(this.root);
  }

  /** The HUD layer element (sound captions live inside it). */
  get element(): HTMLElement {
    return this.root;
  }

  /** High-contrast HUD (spec 8.6): the captions inside read it from `data-contrast`. */
  setHighContrast(highContrast: boolean): void {
    this.root.dataset['contrast'] = highContrast ? 'high' : 'normal';
  }

  destroy(): void {
    this.root.remove();
  }
}
