import type Phaser from 'phaser';
import { Depth } from '../world/Depth';
import { DEFAULT_FX_PREFS, flashScale, type FxPrefs } from './FxMath';

const DARKEN_MS = 350;
const DARKEN_ALPHA = 0.55;

/**
 * Full-screen feedback (GAME_DESIGN §4.5, §8.2): the edges darken on a lethal impact. The low-HP pulse and
 * the red damage vignette went with HP (Step 4c). Hidden when idle, so it costs no fill rate most of the
 * time.
 */
export class ScreenFx {
  private readonly vignette: Phaser.GameObjects.Image;
  private readonly prefs: () => FxPrefs;
  private darkenLeftMs = 0;

  constructor(scene: Phaser.Scene, prefs: () => FxPrefs = () => DEFAULT_FX_PREFS) {
    this.prefs = prefs;
    this.vignette = scene.add
      .image(0, 0, 'fx_vignette')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(Depth.Screen)
      .setTint(0x000000)
      .setVisible(false);
  }

  /** The edges darken on a lethal impact, then fade over 350 ms (scaled by the Screen flashes setting). */
  darkenEdges(): void {
    this.darkenLeftMs = DARKEN_MS;
  }

  update(camera: Phaser.Cameras.Scene2D.Camera, dtMs: number): void {
    this.darkenLeftMs = Math.max(0, this.darkenLeftMs - dtMs);
    const alpha = (this.darkenLeftMs / DARKEN_MS) * DARKEN_ALPHA * flashScale(this.prefs().flashes);
    this.vignette.setVisible(alpha > 0.01);
    if (alpha <= 0.01) return;
    // Screen-fixed objects still scale with zoom around the view center: cover the zoomed view.
    const w = camera.width / camera.zoom;
    const h = camera.height / camera.zoom;
    this.vignette
      .setPosition((camera.width - w) / 2, (camera.height - h) / 2)
      .setDisplaySize(w, h)
      .setAlpha(alpha);
  }
}
