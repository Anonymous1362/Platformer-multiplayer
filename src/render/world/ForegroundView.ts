import type Phaser from 'phaser';
import { Depth } from './Depth';
import type { FrontPlacement } from './Dressing';
import { dollyOf, dollyScale, FRONT_FACTOR } from './LookB';
import { sheetScale } from './SpriteSheets';

/** Opacity of an occluder over a character (Art Bible §7.5: about 50%). */
const OVER_ALPHA = 0.5;
const FADE_PER_S = 4;

interface Occluder {
  readonly x: number;
  readonly y: number;
  /** Scale as framed for the 1080 u view. */
  readonly scale: number;
  readonly image: Phaser.GameObjects.Image;
  alpha: number;
}

/** A box on screen to keep visible (a character, a threat, a pickup), in world units. */
export interface KeepClear {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Foreground occluders (Art Bible §7.5, owner 2026-11-28): big dark rocks and crystal shards in front of the
 * walk line, moving at the front layer's parallax speed (spec 9.3 projected props: offset = (pos − camera
 * mid) × (factor − 1)). They stay dark and sparse and fade to about 50% wherever they overlap Kes or an
 * enemy, so they never hide a threat, a landing or a telegraph. Under the camera distance's dolly (Step 4d,
 * `dollyScale`) they grow and move a little more than the play plane, being nearer the camera.
 */
export class ForegroundView {
  private readonly items: Occluder[] = [];

  constructor(scene: Phaser.Scene, placements: readonly FrontPlacement[]) {
    const scale = sheetScale(scene.textures, 'fg_kepler');
    for (const p of placements) {
      const k = scale * (p.scale ?? 1);
      const image = scene.add
        .image(p.x, p.y, 'fg_kepler', String(p.kind))
        .setOrigin(0.5, 1)
        .setScale(k)
        .setFlipX(p.flip ?? false)
        .setDepth(Depth.Foreground);
      this.items.push({ x: p.x, y: p.y, scale: k, image, alpha: 1 });
    }
  }

  get count(): number {
    return this.items.length;
  }

  update(camera: Phaser.Cameras.Scene2D.Camera, dtMs: number, keep: readonly KeepClear[]): void {
    const midX = camera.scrollX + camera.width / 2;
    const midY = camera.scrollY + camera.height / 2;
    const m = dollyScale(FRONT_FACTOR, dollyOf(camera.height / camera.zoom));
    const f = FRONT_FACTOR * m;
    const step = (dtMs / 1000) * FADE_PER_S;
    for (const it of this.items) {
      const x = midX + (it.x - midX) * f;
      const y = midY + (it.y - midY) * f;
      const img = it.image.setPosition(x, y).setScale(it.scale * m);
      const w = img.displayWidth;
      const h = img.displayHeight;
      const left = x - w / 2;
      const top = y - h;
      // Only the opaque middle of the cell counts (cells have empty margins).
      const over = keep.some(
        (b) =>
          b.x + b.w / 2 > left + w * 0.15 &&
          b.x - b.w / 2 < left + w * 0.85 &&
          b.y > top + h * 0.35 &&
          b.y - b.h < y,
      );
      const target = over ? OVER_ALPHA : 1;
      it.alpha = it.alpha < target ? Math.min(target, it.alpha + step) : Math.max(target, it.alpha - step);
      img.setAlpha(it.alpha);
    }
  }
}
