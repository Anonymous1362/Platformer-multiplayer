import Phaser from 'phaser';
import { Ticks } from '../../core/GameConfig';
import type { PlayerState } from '../../core/SimulationTypes';
import { Palette, slotColor } from '../../theme/ThemePalette';
import type { EntityFx } from '../fx/EntityFx';
import { RimLightFilter } from '../fx/RimLight';
import { Depth } from './Depth';
import { RIM } from './LookB';
import type { RenderPose } from './Poses';
import { heroFrame, sheetScale } from './SpriteSheets';

/**
 * One player from the hero frame sheet: the body and the slot-coloured layer (shoulder pads, chest band,
 * knees) in one container, lit by the screen-space rim toward the star (Art Bible §3; no all-round outline),
 * and a jetpack flame in human-lamp amber. Hit flash, hit-stop freeze, landing squash and recoil come from
 * the effects; invulnerability blinks, or shows a steady outline under reduced motion (a status cue, not
 * lighting).
 */
export class PlayerSprite {
  private readonly body: Phaser.GameObjects.Container;
  private readonly outline: Phaser.GameObjects.Image;
  private readonly suit: Phaser.GameObjects.Image;
  private readonly detail: Phaser.GameObjects.Image;
  private readonly scale: number;
  private readonly flame: Phaser.GameObjects.Image;
  private readonly color: number;
  private readonly reducedMotion: boolean;
  private readonly rim: RimLightFilter | null;
  private pose: RenderPose = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, slot: number, reducedMotion: boolean, rim: boolean) {
    this.color = slotColor(slot);
    this.reducedMotion = reducedMotion;
    this.flame = scene.add
      .image(0, 0, 'fx_glow')
      .setDepth(Depth.Players - 0.2)
      .setTint(Palette.lamp)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);
    this.outline = scene.add
      .image(0, 0, 'char_hero', '0')
      .setOrigin(0.5, 1)
      .setDepth(Depth.Players - 0.1)
      .setTint(0xffffff)
      .setTintMode(Phaser.TintModes.FILL)
      .setVisible(false);
    this.suit = scene.add.image(0, 0, 'char_hero', '0').setOrigin(0.5, 1);
    this.detail = scene.add.image(0, 0, 'char_hero_accent', '0').setOrigin(0.5, 1);
    this.body = scene.add.container(0, 0, [this.suit, this.detail]).setDepth(Depth.Players);
    this.scale = sheetScale(scene.textures, 'char_hero');
    this.rim = rim ? PlayerSprite.attachRim(this.body, scene.cameras.main) : null;
  }

  /** Adds the rim filter to a game object, or returns null where filters are unavailable. */
  static attachRim(
    target: Phaser.GameObjects.Container | Phaser.GameObjects.Image,
    camera: Phaser.Cameras.Scene2D.Camera,
  ): RimLightFilter | null {
    target.enableFilters();
    const list = target.filters?.internal;
    if (!list) return null;
    const filter = new RimLightFilter(camera, RIM.color, RIM.amount, RIM.widthU * 2);
    list.add(filter);
    return filter;
  }

  get current(): RenderPose {
    return this.pose;
  }

  /** `light` is the star's position in world space (the rim faces it). */
  update(pose: RenderPose, p: PlayerState, fx: EntityFx, timeMs: number, light: RenderPose): void {
    if (!fx.frozen(p.id)) this.pose = pose; // hit-stop holds the last drawn pose
    const facingLeft = p.facing < 0;
    const x = this.pose.x - p.facing * fx.recoil(p.id);
    const { sx, sy } = fx.squash(p.id);
    const flash = fx.flashing(p.id);
    const invuln = p.invulnTicks > 0 && p.mode !== 'dead';

    let alpha = 1;
    if (p.mode === 'dead') alpha = 0.25;
    else if (p.mode === 'hazardRespawn') {
      const half = Ticks.hazardRespawn / 2;
      alpha = Math.min(1, Math.abs(p.modeTicks - half) / half);
    } else if (invuln && !this.reducedMotion) alpha = Math.floor(p.invulnTicks / 4) % 2 === 0 ? 0.45 : 1;

    // Wall slides face the wall; everything else faces the way the player is going.
    const flip = p.mode === 'wallSlide' && p.wallSide !== 0 ? p.wallSide < 0 : facingLeft;
    const frame = heroFrame(p, timeMs);
    const k = this.scale;
    this.body.setPosition(x, this.pose.y).setAlpha(alpha);
    for (const img of [this.suit, this.detail]) {
      img
        .setFrame(frame)
        .setScale(sx * k, sy * k)
        .setFlipX(flip);
    }
    if (flash) {
      this.suit.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      this.detail.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else {
      this.suit.clearTint();
      this.detail.setTint(this.color).setTintMode(Phaser.TintModes.MULTIPLY);
    }
    this.rim?.aim(x, this.pose.y - 52, light.x, light.y);

    // Under reduced motion, invulnerability shows as a steady white outline instead of a blink.
    const outline = invuln && this.reducedMotion;
    this.outline.setVisible(outline);
    if (outline) {
      this.outline
        .setFrame(frame)
        .setPosition(x, this.pose.y + 1)
        .setScale(sx * k * 1.1, sy * k * 1.06)
        .setFlipX(flip)
        .setAlpha(alpha * 0.95);
    }

    const flameOn = p.jetpacking && p.mode !== 'dead';
    this.flame.setVisible(flameOn);
    if (flameOn) {
      const flicker = this.reducedMotion ? 0.42 : 0.36 + 0.08 * Math.sin(timeMs * 0.06);
      this.flame.setPosition(x - (flip ? -1 : 1) * 16, this.pose.y - 34).setScale(flicker, flicker * 1.5);
    }
  }
}
