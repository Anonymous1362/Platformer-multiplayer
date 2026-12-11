import type Phaser from 'phaser';
import { KES_ATLAS, frameRect, kesDensityFor, type KesDensity } from './KesAtlas';

/** The density of Kes's loaded atlas, or null while his texture is the fallback (which has no frames). */
export function kesDensity(textures: Phaser.Textures.TextureManager): KesDensity | null {
  if (!textures.exists(KES_ATLAS.key)) return null;
  const source = textures.get(KES_ATLAS.key).source[0];
  return source ? kesDensityFor(source.width, source.height) : null;
}

/**
 * Adds Kes's trimmed frames once his atlas page replaced the texture (no-op for other keys). Each frame's
 * anchor becomes a custom pivot: Phaser then places the anchor on the game position and mirrors the sprite
 * about it, so turning around never shifts his feet.
 */
export function addKesFrames(textures: Phaser.Textures.TextureManager, key: string): void {
  if (key !== KES_ATLAS.key) return;
  const density = kesDensity(textures);
  if (!density) return;
  const texture = textures.get(key);
  for (const [name, row] of Object.entries(density.frames)) {
    if (texture.has(name)) continue;
    const f = frameRect(row);
    const frame = texture.add(name, f.page, f.x, f.y, f.w, f.h);
    if (!frame) continue;
    frame.setTrim(f.srcW, f.srcH, f.trimX, f.trimY, f.w, f.h);
    frame.customPivot = true;
    frame.pivotX = f.anchorX / f.srcW;
    frame.pivotY = f.anchorY / f.srcH;
  }
}
