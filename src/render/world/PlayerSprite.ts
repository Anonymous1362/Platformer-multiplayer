import Phaser from 'phaser';
import { Ticks } from '../../core/GameConfig';
import type { PlayerState } from '../../core/SimulationTypes';
import { slotColor } from '../../theme/ThemePalette';
import type { EntityFx } from '../fx/EntityFx';
import { RimLightFilter } from '../fx/RimLight';
import { Depth } from './Depth';
import { RIM } from './LookB';
import { KES_ATLAS, advanceRunPhase, kesFrame, kesFrameName } from './kes/KesAtlas';
import { kesDensity } from './kes/KesFrames';
import type { RenderPose } from './Poses';
import { heroFrame, heroSquash, sheetScale } from './SpriteSheets';

/** How fast the drawn feet follow a change of ramp sink (1/ms): a jump off a ramp eases rather than pops. */
const SINK_RATE = 1 / 40;

/**
 * One player in one container, lit by the screen-space rim toward the star (Art Bible §3; no all-round
 * outline): Kes from his atlas once it has loaded (Step 5a: idle, run and climb; each frame's anchor sits on
 * the feet), else the old hero frame sheet with its slot-coloured layer (shoulder pads, chest band, knees).
 * The hit-stop freeze and the landing squash come from the effects (no hits, flashes or blinks since one-hit
 * deaths, Step 4c). On a ramp the sprite is lowered so its feet touch the surface under its centre (the
 * collider rests on its uphill corner).
 */
export class PlayerSprite {
  private readonly body: Phaser.GameObjects.Container;
  private readonly images: readonly Phaser.GameObjects.Image[];
  /** The old hero's slot-coloured layer (Kes has none). */
  private readonly detail: Phaser.GameObjects.Image | null;
  /** World units per texture pixel. */
  private readonly scale: number;
  private readonly kes: boolean;
  private readonly color: number;
  private readonly rim: RimLightFilter | null;
  private pose: RenderPose = { x: 0, y: 0 };
  private sink = 0;
  private runPhase = 0;
  private lastTimeMs: number | null = null;

  constructor(scene: Phaser.Scene, slot: number, rim: boolean) {
    this.color = slotColor(slot);
    const density = kesDensity(scene.textures);
    const first = kesFrameName('idle', 0);
    if (density && scene.textures.get(KES_ATLAS.key).has(first)) {
      this.kes = true;
      this.images = [scene.add.image(0, 0, KES_ATLAS.key, first)];
      this.detail = null;
      this.scale = 1 / density.pxPerUnit;
    } else {
      this.kes = false;
      this.detail = scene.add.image(0, 0, 'char_hero_accent', '0').setOrigin(0.5, 1);
      this.images = [scene.add.image(0, 0, 'char_hero', '0').setOrigin(0.5, 1), this.detail];
      this.scale = sheetScale(scene.textures, 'char_hero');
    }
    this.body = scene.add.container(0, 0, [...this.images]).setDepth(Depth.Players);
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

  /** Where the feet are drawn (the ramp sink included). */
  get current(): RenderPose {
    return { x: this.pose.x, y: this.pose.y + this.sink };
  }

  /**
   * `light` is the star's position in world space (the rim faces it); `sinkU` is how far the ground under
   * the centre lies below the collider's feet (`slopeSink`, 0 off ramps).
   */
  update(
    pose: RenderPose,
    p: PlayerState,
    fx: EntityFx,
    timeMs: number,
    light: RenderPose,
    sinkU: number,
  ): void {
    if (!fx.frozen(p.id)) this.pose = pose; // hit-stop holds the last drawn pose
    const dtMs = this.lastTimeMs === null ? 1000 : Math.max(0, timeMs - this.lastTimeMs);
    this.lastTimeMs = timeMs;
    this.sink += (sinkU - this.sink) * Math.min(1, dtMs * SINK_RATE);
    const y = this.pose.y + this.sink;
    const x = this.pose.x;
    const fxSquash = fx.squash(p.id);
    const crouchY = heroSquash(p);
    const sx = fxSquash.sx * (crouchY < 1 ? 1 + (1 - crouchY) * 0.25 : 1);
    const sy = fxSquash.sy * crouchY;

    let alpha = 1;
    if (p.mode === 'dead') alpha = 0.25;
    else if (p.mode === 'hazardRespawn') {
      const half = Ticks.hazardRespawn / 2;
      alpha = Math.min(1, Math.abs(p.modeTicks - half) / half);
    }

    const flip = p.facing < 0;
    let frame: string;
    let drawX = x;
    let drawY = y;
    if (this.kes) {
      if (p.mode === 'ground' && p.grounded) this.runPhase = advanceRunPhase(this.runPhase, dtMs, p.vx);
      // Climbs draw at their own anchor, not at the moving collider.
      const f = kesFrame(p, x, this.pose.y, timeMs, this.runPhase);
      frame = kesFrameName(f.clip, f.index);
      drawX = f.x;
      drawY = f.y + this.sink;
    } else {
      frame = heroFrame(p, timeMs);
    }
    const k = this.scale;
    this.body.setPosition(drawX, drawY).setAlpha(alpha);
    for (const img of this.images) {
      img
        .setFrame(frame)
        .setScale(sx * k, sy * k)
        .setFlipX(flip);
    }
    this.detail?.setTint(this.color).setTintMode(Phaser.TintModes.MULTIPLY);
    this.rim?.aim(x, y - 52 * crouchY, light.x, light.y);
  }
}
