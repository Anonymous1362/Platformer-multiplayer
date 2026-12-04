import Phaser from 'phaser';
import { GameConfig } from '../../core/GameConfig';
import { groundDistance, slopeSink } from '../../core/Ground';
import type { Level } from '../../core/level/LevelTypes';
import type { WorldState } from '../../core/SimulationTypes';
import { Palette, DEFAULT_WORLD_COLORS, type WorldColors } from '../../theme/ThemePalette';
import type { EntityFx, SpriteSnapshot } from '../fx/EntityFx';
import type { RimLightFilter } from '../fx/RimLight';
import { Depth } from './Depth';
import type { PlayPiece } from './Dressing';
import { PlayerSprite } from './PlayerSprite';
import { lerpPose, type PrevPoses, type RenderPose } from './Poses';
import { SpritePool } from './SpritePool';
import { sheetScale } from './SpriteSheets';
import { TerrainView } from './TerrainView';

/** A body on a 45° ramp rests this far above the surface under its centre at most (its half-width). */
const RAMP_SINK_MAX_U = GameConfig.player.colliderU.width / 2 + 2;
/** Per-foot contact shadows (Art Bible §3): feet sit this far either side of the centre line. */
const FOOT_SPREAD_U = 9;

const PK = GameConfig.pickups;
const PLAYER = GameConfig.player.colliderU;
const CRAWLER = GameConfig.enemies.crawler.colliderU;
/** Contact shadows fade out by this height above the ground (spec 9.3). */
const SHADOW_RANGE_U = 320;
const SHARD_FRAMES = 24;
const CRAWLER_FRAMES = 8;
/** Crawler walk cycle rate (frames per second) while it moves. */
const CRAWLER_FPS = 12;

function scaleColor(c: number, k: number): number {
  const ch = (shift: number): number => Math.round(((c >> shift) & 0xff) * k) << shift;
  return ch(16) | ch(8) | ch(0);
}

/**
 * Draws a level and its bodies in look B (Art Bible): the rock terrain, catwalk platforms, contact shadows
 * (a soft pool plus a dark core under each foot), and pooled sprites keyed by entity ID, lit by the
 * screen-space rim toward the star. Positions are interpolated with the render alpha, which never touches
 * the simulation (spec 13.7).
 */
export class LevelView {
  private readonly level: Level;
  private readonly terrain: TerrainView;
  private readonly markers: Phaser.GameObjects.Graphics;
  private readonly platforms: Phaser.GameObjects.Graphics[] = [];
  private readonly shadows: SpritePool;
  private readonly shards: SpritePool;
  private readonly enemies: SpritePool;
  private readonly bolts: SpritePool;
  private readonly alerts: Phaser.GameObjects.Graphics;
  private readonly players: PlayerSprite[] = [];
  private readonly reducedMotion: boolean;
  private readonly colors: WorldColors;
  private readonly crawlerScale: number;
  private readonly setLevel: boolean;
  private readonly enemyRims = new Map<Phaser.GameObjects.Image, RimLightFilter>();
  private readonly shardScale: number;
  private markerKey = '';
  private shadowId = 0;

  constructor(
    scene: Phaser.Scene,
    level: Level,
    world: WorldState,
    reducedMotion: boolean,
    colors: WorldColors = DEFAULT_WORLD_COLORS,
    rim = true,
    art: readonly PlayPiece[] | null = null,
  ) {
    this.colors = colors;
    this.level = level;
    this.reducedMotion = reducedMotion;
    this.terrain = new TerrainView(scene, level, colors.danger, art);
    this.setLevel = art !== null;
    this.markers = scene.add.graphics().setDepth(Depth.Markers);

    level.platforms.forEach((def) => {
      const g = scene.add.graphics().setDepth(Depth.TerrainFront);
      if (def.oneWay) {
        TerrainView.catwalk(g, 0, 0, def.w, false); // a hovering catwalk section (reads thin)
      } else {
        g.fillStyle(Palette.metalDark, 1).fillRect(0, 0, def.w, def.h);
        g.fillStyle(Palette.hull, 1).fillRect(0, 2, def.w, Math.max(2, def.h - 6));
        g.fillStyle(Palette.rockEdge, 1).fillRect(0, 0, def.w, 2); // lit top edge
      }
      g.fillStyle(Palette.lamp, 0.85).fillCircle(def.w / 2, Math.max(14, def.h) + 4, 2.5); // drive lamp
      this.platforms.push(g);
    });

    this.crawlerScale = sheetScale(scene.textures, 'enemy_crawler');
    this.shardScale = sheetScale(scene.textures, 'pickup_shard');
    this.shadows = new SpritePool(scene, 'fx_shadow', 40, (img) => img.setDepth(Depth.Shadows));
    this.shards = new SpritePool(scene, 'pickup_shard', 24, (img) => img.setDepth(Depth.Pickups));
    this.enemies = new SpritePool(scene, 'enemy_crawler', 4, (img) => {
      img.setOrigin(0.5, 1).setDepth(Depth.Enemies);
      const filter = rim ? PlayerSprite.attachRim(img, scene.cameras.main) : null;
      if (filter) this.enemyRims.set(img, filter);
    });
    this.bolts = new SpritePool(scene, 'fx_bolt', 16, (img) =>
      img.setOrigin(1, 0.5).setDepth(Depth.Projectiles).setBlendMode(Phaser.BlendModes.ADD),
    );
    this.alerts = scene.add.graphics().setDepth(Depth.Fx);
    for (const p of world.players) this.players.push(new PlayerSprite(scene, p.slot, reducedMotion, rim));
  }

  /** Slab side faces follow the camera (spec 9.3). */
  updateTerrain(cameraCenterX: number): void {
    this.terrain.update(cameraCenterX);
  }

  /** What is drawn for enemy `id` right now (for the defeat dissolve). */
  snapshot(id: number): SpriteSnapshot | null {
    const img = this.enemies.peek(id);
    if (!img?.visible) return null;
    return {
      texture: 'enemy_crawler',
      frame: img.frame.name,
      scale: this.crawlerScale,
      x: img.x,
      y: img.y,
      flipX: img.flipX,
    };
  }

  get liveSprites(): number {
    return this.shadows.live + this.shards.live + this.enemies.live + this.bolts.live + this.players.length;
  }

  private drawMarkers(world: WorldState): void {
    // On a rendered set (spec §0.9) checkpoints and the exit are invisible triggers (Inside style, §0.8).
    if (this.setLevel) return;
    const key = world.run.checkpointsReached.join('') + String(world.run.completeTick >= 0);
    if (key === this.markerKey) return;
    this.markerKey = key;
    const g = this.markers.clear();
    const flagH = PK.checkpointU.height;
    this.level.checkpoints.forEach((cp, i) => {
      const on = world.run.checkpointsReached[i] === 1;
      const lamp = on ? this.colors.accent : Palette.rockTop;
      g.fillStyle(Palette.rockMid, 1).fillRoundedRect(cp.x - 18, cp.y - 10, 36, 10, 4); // base
      g.fillStyle(Palette.hull, 1).fillRoundedRect(cp.x - 6, cp.y - flagH, 12, flagH - 8, 5);
      g.fillStyle(Palette.rockTop, 0.8).fillRect(cp.x - 6, cp.y - flagH + 6, 3, flagH - 20); // lit edge
      g.fillStyle(lamp, on ? 0.35 : 0.15).fillCircle(cp.x, cp.y - flagH + 6, 20);
      g.fillStyle(lamp, 1).fillCircle(cp.x, cp.y - flagH + 6, 9);
    });
    const done = world.run.completeTick >= 0;
    for (const exit of this.level.exits) {
      const w = PK.exitU.width;
      const h = PK.exitU.height;
      g.fillStyle(this.colors.core, done ? 0.35 : 0.18).fillRoundedRect(
        exit.x - w / 2,
        exit.y - h,
        w,
        h,
        w / 2,
      );
      g.lineStyle(10, Palette.rockDark, 0.9).strokeRoundedRect(exit.x - w / 2, exit.y - h, w, h, w / 2);
      g.lineStyle(5, done ? this.colors.shard : this.colors.core, 1);
      g.strokeRoundedRect(exit.x - w / 2, exit.y - h, w, h, w / 2);
    }
  }

  private shadow(x: number, bottomY: number, halfWidth: number, size: number, world: WorldState): number {
    const d = groundDistance(this.level, world.platforms, x, bottomY, halfWidth, SHADOW_RANGE_U);
    if (d === null) return 0;
    const k = 1 - d / SHADOW_RANGE_U;
    this.shadowId += 1;
    const { image } = this.shadows.acquire(this.shadowId);
    image
      .setPosition(x, bottomY + d - 2)
      .setScale(size * (0.55 + 0.45 * k), size * (0.55 + 0.45 * k))
      .setAlpha(0.75 * k);
    return k;
  }

  /** A soft pool plus a tight dark core under each foot (Art Bible §3), fading with height. */
  private feetShadow(x: number, bottomY: number, facing: number, world: WorldState): void {
    const k = this.shadow(x, bottomY, PLAYER.width / 2 - 6, 0.9, world);
    if (k < 0.6) return; // airborne: the pool alone
    const d =
      groundDistance(this.level, world.platforms, x, bottomY, PLAYER.width / 2 - 6, SHADOW_RANGE_U) ?? 0;
    for (const side of [-1, 1]) {
      this.shadowId += 1;
      const { image } = this.shadows.acquire(this.shadowId);
      image
        .setPosition(x + side * FOOT_SPREAD_U + facing * 2, bottomY + d - 1)
        .setScale(0.26 * k, 0.42 * k)
        .setAlpha(0.85 * k);
    }
  }

  /** Draws one frame; returns the first player's pose for the camera. */
  update(
    world: WorldState,
    prev: PrevPoses,
    alpha: number,
    fx: EntityFx,
    timeMs: number,
    light: RenderPose,
  ): RenderPose | null {
    this.drawMarkers(world);
    world.platforms.forEach((p, i) => {
      const pose = lerpPose(prev.platforms[i], p, alpha);
      this.platforms[i]?.setPosition(pose.x, pose.y);
    });

    this.shadowId = 0;
    this.shadows.begin();

    this.shards.begin();
    const spin = this.reducedMotion ? 12 : 24; // frames per second
    for (const s of world.pickups) {
      const pose = lerpPose(prev.entities.get(s.id), s, alpha);
      const { image } = this.shards.acquire(s.id);
      const frame = String(Math.floor((timeMs / 1000) * spin + s.id * 7) % SHARD_FRAMES);
      if (image.texture.has(frame)) image.setFrame(frame);
      const bob = s.floating && !this.reducedMotion ? Math.sin(timeMs / 320 + s.id) * 3 : 0;
      image.setPosition(pose.x, pose.y + bob).setScale(this.shardScale);
      this.shadow(pose.x, pose.y + PK.shardSizeU / 2, 6, 0.35, world);
    }
    this.shards.end();

    this.enemies.begin();
    const g = this.alerts.clear();
    for (const e of world.enemies) {
      const { image, fresh } = this.enemies.acquire(e.id);
      if (fresh || !fx.frozen(e.id)) {
        const pose = lerpPose(prev.entities.get(e.id), e, alpha);
        image.setPosition(pose.x, pose.y);
      }
      const windup = e.mode === 'windup';
      const k = this.crawlerScale;
      const walking = Math.abs(e.vx) > 1 && !e.asleep;
      const step = walking && !this.reducedMotion ? Math.floor((timeMs / 1000) * CRAWLER_FPS + e.id * 3) : 0;
      const frame = String(step % CRAWLER_FRAMES);
      if (image.texture.has(frame)) image.setFrame(frame);
      image.setFlipX(e.facing < 0).setScale(k * (windup ? 1.06 : 1), k * (windup ? 0.85 : 1));
      if (fx.flashing(e.id)) {
        image.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else if (windup || e.mode === 'attack') {
        // Readable wind-up (spec O7): the danger colour pulses in (steady under reduced motion); the shape
        // changes too (squash), so it reads without colour.
        const pulse = this.reducedMotion || e.mode === 'attack' ? 1 : 0.55 + 0.45 * Math.sin(timeMs / 45);
        const base = scaleColor(this.colors.danger, e.mode === 'attack' ? 0.62 : 0.5);
        const r = Math.round(((base >> 16) & 0xff) * pulse);
        const gg = Math.round(((base >> 8) & 0xff) * pulse);
        const b = Math.round((base & 0xff) * pulse);
        image.setTint((r << 16) | (gg << 8) | b).setTintMode(Phaser.TintModes.ADD);
      } else {
        image.clearTint();
      }
      if (e.mode === 'alert') {
        g.fillStyle(this.colors.danger, 1).fillRoundedRect(
          image.x - 4,
          image.y - CRAWLER.height - 52,
          8,
          24,
          3,
        );
        g.fillCircle(image.x, image.y - CRAWLER.height - 20, 5);
      }
      this.enemyRims.get(image)?.aim(image.x, image.y - CRAWLER.height / 2, light.x, light.y);
      if (!e.asleep) this.shadow(image.x, image.y, CRAWLER.width / 2 - 8, 1, world);
    }
    this.enemies.end();

    this.bolts.begin();
    for (const b of world.projectiles) {
      const pose = lerpPose(prev.entities.get(b.id), b, alpha);
      const { image } = this.bolts.acquire(b.id);
      image.setPosition(pose.x, pose.y).setRotation(Math.atan2(b.vy, b.vx));
    }
    this.bolts.end();

    let focus: RenderPose | null = null;
    this.players.forEach((sprite, i) => {
      const p = world.players[i];
      if (!p) return;
      const pose = lerpPose(prev.entities.get(p.id), p, alpha);
      const onGround = p.grounded && (p.mode === 'ground' || p.mode === 'roll' || p.mode === 'hardLanding');
      const sink = onGround ? slopeSink(this.level, pose.x, pose.y, RAMP_SINK_MAX_U) : 0;
      sprite.update(pose, p, fx, timeMs, light, sink);
      if (i === 0) focus = sprite.current;
      if (p.mode !== 'dead') this.feetShadow(sprite.current.x, sprite.current.y, p.facing, world);
    });
    this.shadows.end();
    return focus;
  }
}
