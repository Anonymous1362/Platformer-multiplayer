import Phaser from 'phaser';
import { Depth } from '../world/Depth';
import { BLOOM, GRADE_MATRIX, VIGNETTE, type LookTier } from '../world/LookB';

/**
 * Look B's post chain (Art Bible §4, §10), per quality tier: the approved frame's colour grade (one colour
 * matrix), bloom on emitters only (a threshold keeps just the brightest light: crystals, lamps, the star,
 * shards) on High, and the vignette, a screen-fixed sprite cheap enough for every tier. The game must look
 * right with every filter off (Settings → Post effects Off, or no WebGL filters), so nothing depends on it.
 * No grain: the game draws sharp; gradients are dithered in their textures instead.
 */
export class PostChain {
  private readonly vignette: Phaser.GameObjects.Image;
  private readonly filters: Phaser.Filters.Controller[] = [];

  constructor(scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera, look: LookTier) {
    this.vignette = scene.add
      .image(0, 0, 'fx_vignette')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(Depth.Vignette)
      .setTint(0x000000)
      .setAlpha(VIGNETTE);
    const webgl = scene.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer;
    if (!webgl) return;
    const list = camera.filters.internal;
    if (look.bloom) {
      const bloom = list.addParallelFilters();
      bloom.top.addThreshold(BLOOM.threshold, 1);
      bloom.top.addBlur(1, 2, 2, 1.2);
      bloom.blend.blendMode = Phaser.BlendModes.ADD;
      bloom.blend.amount = BLOOM.amount * 0.7;
      this.filters.push(bloom);
    }
    if (look.grade) {
      const grade = list.addColorMatrix();
      grade.colorMatrix.set(GRADE_MATRIX);
      this.filters.push(grade);
    }
  }

  /** Active filter passes (for the perf probe). */
  get passes(): number {
    return this.filters.length;
  }

  update(camera: Phaser.Cameras.Scene2D.Camera): void {
    const w = camera.width / camera.zoom;
    const h = camera.height / camera.zoom;
    this.vignette.setPosition((camera.width - w) / 2, (camera.height - h) / 2).setDisplaySize(w, h);
  }

  destroy(camera: Phaser.Cameras.Scene2D.Camera): void {
    for (const f of this.filters) camera.filters.internal.remove(f);
    this.filters.length = 0;
  }
}
