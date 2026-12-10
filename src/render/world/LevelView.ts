import Phaser from 'phaser';
import { GameConfig } from '../../core/GameConfig';
import { groundDistance, slopeSink } from '../../core/Ground';
import type { Level } from '../../core/level/LevelTypes';
import type { WorldState } from '../../core/SimulationTypes';
import { Palette, DEFAULT_WORLD_COLORS, type WorldColors } from '../../theme/ThemePalette';
import type { EntityFx } from '../fx/EntityFx';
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
/** Shallow water in a wade zone reaches this high (Kes's shins) and its far surface sits this much higher. */
const WADE_DEPTH_U = 28;
const WADE_FAR_U = 8;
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
    if (!this.setLevel) LevelView.drawWater(scene, level);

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
    this.alerts = scene.add.graphics().setDepth(Depth.Fx);
    for (const p of world.players) this.players.push(new PlayerSprite(scene, p.slot, rim));
  }

  /**
   * Graybox water for wade zones (owner's phone test, 2026-12-10: wading slowed Kes with nothing to see):
   * the far surface behind him and a translucent front in front of his feet, along the zone's floor. On a
   * rendered set (spec §0.9) the art shows the water instead.
   */
  private static drawWater(scene: Phaser.Scene, level: Level): void {
    const wades = level.zones.filter((z) => z.type === 'wade');
    if (wades.length === 0) return;
    const back = scene.add.graphics().setDepth(Depth.Decor);
    const front = scene.add.graphics().setDepth(Depth.WaterFront);
    const body = Palette.crystalEdge; // teal, so it reads as water against the slate rock
    const glint = Palette.starKey; // the star's light on the surface
    for (const z of wades) {
      const floor = z.y + z.h;
      const top = floor - WADE_DEPTH_U;
      const far = top - WADE_FAR_U;
      back.fillStyle(body, 0.3).fillRect(z.x, far, z.w, floor - far);
      back.fillStyle(glint, 0.35).fillRect(z.x, far, z.w, 2);
      front.fillStyle(body, 0.38).fillRect(z.x, top, z.w, WADE_DEPTH_U);
      front.fillStyle(glint, 0.6).fillRect(z.x, top, z.w, 3);
      // Short glints along the surface, spaced unevenly (fixed: the graybox has no animation).
      for (let x = z.x + 14, i = 0; x < z.x + z.w - 30; x += 46 + (i % 3) * 17, i += 1) {
        front.fillStyle(glint, 0.45).fillRect(x, top + 7 + (i % 2) * 6, 18 + (i % 4) * 5, 2);
      }
    }
  }

  /** Slab side faces follow the camera (spec 9.3). */
  updateTerrain(cameraCenterX: number): void {
    this.terrain.update(cameraCenterX);
  }

  get liveSprites(): number {
    return this.shadows.live + this.shards.live + this.enemies.live + this.players.length;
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
    // Hidden shards turn slowly where they hide: no bob, no sparkle (Art Bible §7.3); still under reduced motion.
    const spin = this.reducedMotion ? 0 : 6; // frames per second
    for (const s of world.pickups) {
      const pose = lerpPose(prev.entities.get(s.id), s, alpha);
      const { image } = this.shards.acquire(s.id);
      const frame = String(Math.floor((timeMs / 1000) * spin + s.id * 7) % SHARD_FRAMES);
      if (image.texture.has(frame)) image.setFrame(frame);
      image.setPosition(pose.x, pose.y).setScale(this.shardScale);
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
      if (windup || e.mode === 'attack') {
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

    let focus: RenderPose | null = null;
    this.players.forEach((sprite, i) => {
      const p = world.players[i];
      if (!p) return;
      const pose = lerpPose(prev.entities.get(p.id), p, alpha);
      const onGround = p.grounded && (p.mode === 'ground' || p.mode === 'slide' || p.mode === 'hardLanding');
      const sink = onGround ? slopeSink(this.level, pose.x, pose.y, RAMP_SINK_MAX_U) : 0;
      sprite.update(pose, p, fx, timeMs, light, sink);
      if (i === 0) focus = sprite.current;
      if (p.mode !== 'dead') this.feetShadow(sprite.current.x, sprite.current.y, p.facing, world);
    });
    this.shadows.end();
    return focus;
  }
}
