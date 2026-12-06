import Phaser from 'phaser';
import { Random } from '../../core/Random';
import type { QualityTier } from '../fx/FxMath';
import { Depth } from './Depth';
import {
  BACKDROP_LAYERS,
  copiesFor,
  dollyOf,
  dollyScale,
  FRAMED_VIEW_H_U,
  HEARTSTAR,
  lookFor,
  MIST_SHEETS,
  MOTE,
  SHAFT,
  WRECK_LAYER,
  wrapStart,
  type BackdropLayer,
  type BackdropLayerName,
  type LookTier,
} from './LookB';

/**
 * Everything behind the play plane in look B (Art Bible §4; the approved craft frame): the painted sky with
 * stars and the dim Heartstar, the scenery layers baked from the craft scene (each sunk into its own haze,
 * each at its own parallax speed, wrapping seamlessly), the Lantern wreck as one set piece, a mist sheet in
 * front of each layer, light shafts from the star and warm motes; and the near motes in front of the play
 * plane. Screen-fixed images whose offsets follow the camera; nothing is allocated per frame. Each piece is
 * gated by the quality tier (Battery keeps three layers and drops mist, shafts and stars) and holds still
 * under reduced motion. The camera distance (Step 4d) is a dolly, not a lens zoom: each piece is laid out as
 * framed for the 1080 u view, then scaled about the view's centre by its depth (`dollyScale`), so the sky and
 * the far layers keep their size on screen while the play plane grows.
 */

/** The art was framed for a 1080 u tall view. */
const FRAME_H_U = FRAMED_VIEW_H_U;
/** Layers overscan the view so a shake rotation never shows a bare corner. */
const OVERSCAN = 1.06;
const LAYER_DEPTH: Readonly<Record<BackdropLayerName, number>> = {
  horizon: Depth.BgHorizon,
  far: Depth.BgFar,
  mid: Depth.BgMid,
  wreck: Depth.BgWreck,
  near: Depth.BgNear,
};
/** One wrap period of every scenery layer, in world units (two screens). */
const PERIOD_U = 3840;
/** Mist sheets: world units per texture pixel across (512 px -> about 1430 u), and drift speed (u/s). */
const MIST_SCALE = 2.8;
const MIST_DRIFT_U = 6;
/** Where the wreck sat in the lookdev frame relative to the frame centre (bake: kepler_b.py). */
const WRECK_LEFT_U = -78;
const WRECK_BOTTOM_U = 1024;

interface Segment {
  readonly key: string;
  readonly offsetU: number;
  readonly widthU: number;
  readonly heightU: number;
}

interface WrapLayer {
  readonly def: BackdropLayer;
  readonly segments: readonly Segment[];
  readonly periodU: number;
  /** copies × segments */
  readonly images: Phaser.GameObjects.Image[][];
}

interface Mist {
  readonly sprite: Phaser.GameObjects.TileSprite;
  readonly factor: number;
  readonly top: number;
}

interface Mote {
  readonly image: Phaser.GameObjects.Image;
  /** Scale as framed for the 1080 u view. */
  readonly scale: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly sway: number;
  readonly phase: number;
}

interface Shaft {
  readonly image: Phaser.GameObjects.Image;
  readonly angle: number;
  readonly half: number;
  readonly alpha: number;
  readonly period: number;
  readonly phase: number;
}

export interface BackdropOptions {
  /** Settings → Parallax layers (3 keeps the Battery set); null follows the tier. */
  readonly layers?: 3 | 5 | null;
  /** Settings → Background effects intensity, 0–1: scales mist, shafts, motes and the star's glow. */
  readonly intensity?: number;
  readonly postEffects?: boolean | null;
  readonly reducedMotion?: boolean;
  /** Camera centre x (world) at which the wreck sits as framed; null: no wreck in this level. */
  readonly wreckAtX?: number | null;
  /** Camera centre x (world) at which the layers sit as framed in the lookdev; null: they start at x 0. */
  readonly backdropAt?: number | null;
}

export class BackdropView {
  private readonly scene: Phaser.Scene;
  private readonly look: LookTier;
  private readonly levelHeightU: number;
  private readonly reducedMotion: boolean;
  private readonly intensity: number;
  private readonly sky: Phaser.GameObjects.Image;
  private readonly stars: Phaser.GameObjects.TileSprite | null;
  private readonly starGlow: Phaser.GameObjects.Image;
  private readonly starCore: Phaser.GameObjects.Image;
  private readonly layers: WrapLayer[] = [];
  private readonly mists: Mist[] = [];
  private readonly shafts: Shaft[] = [];
  private readonly farMotes: Mote[] = [];
  private readonly nearMotes: Mote[] = [];
  private readonly wreck: Phaser.GameObjects.Image | null;
  private readonly wreckAtX: number;
  private readonly backdropAt: number | null;
  private timeS = 0;

  constructor(scene: Phaser.Scene, levelHeightU: number, tier: QualityTier, options: BackdropOptions = {}) {
    this.scene = scene;
    this.levelHeightU = levelHeightU;
    this.reducedMotion = options.reducedMotion ?? false;
    this.intensity = Math.min(1, Math.max(0, options.intensity ?? 1));
    this.look = lookFor(tier, options.postEffects ?? null);
    const few = options.layers === 3 || (options.layers == null && tier === 'battery');
    const rng = new Random(0x0b1b);

    this.sky = scene.add.image(0, 0, 'bg_sky').setOrigin(0, 0).setScrollFactor(0).setDepth(Depth.Sky);
    this.stars = this.look.stars
      ? scene.add
          .tileSprite(0, 0, 16, 16, 'bg_kepler_stars')
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setDepth(Depth.Stars)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(this.intensity)
      : null;
    this.starGlow = scene.add
      .image(0, 0, 'fx_heartstar')
      .setScrollFactor(0)
      .setDepth(Depth.Heartstar)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(HEARTSTAR.glow)
      .setAlpha(HEARTSTAR.glowStrength * Math.max(0.5, this.intensity));
    this.starCore = scene.add
      .image(0, 0, 'fx_star_core')
      .setScrollFactor(0)
      .setDepth(Depth.Heartstar + 0.1)
      .setTint(HEARTSTAR.core);

    for (const def of BACKDROP_LAYERS) {
      if (few && !def.battery) continue;
      this.layers.push(this.makeLayer(def));
      const mist = MIST_SHEETS.find((m) => m.after === def.name);
      if (mist && this.look.mist)
        this.addMist(def.factor, LAYER_DEPTH[def.name], mist.color, mist.top, mist.amount);
    }

    this.wreckAtX = options.wreckAtX ?? 0;
    this.backdropAt = options.backdropAt ?? null;
    this.wreck =
      options.wreckAtX == null || few
        ? null
        : scene.add.image(0, 0, WRECK_LAYER.key).setOrigin(0, 1).setScrollFactor(0).setDepth(Depth.BgWreck);
    if (this.wreck) {
      const mist = MIST_SHEETS.find((m) => m.after === 'wreck');
      if (mist && this.look.mist)
        this.addMist(WRECK_LAYER.factor, Depth.BgWreck, mist.color, mist.top, mist.amount);
    }

    for (let i = 0; i < this.look.shafts; i += 1) {
      const image = scene.add
        .image(0, 0, 'fx_shaft')
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(Depth.Shafts)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(SHAFT.color);
      this.shafts.push({
        image,
        angle: -0.42 + rng.nextFloat() * 0.72,
        half: 0.02 + rng.nextFloat() * 0.04,
        alpha: SHAFT.intensity * (0.4 + rng.nextFloat() * 0.6),
        period: 8 + rng.nextFloat() * 7,
        phase: rng.nextFloat() * Math.PI * 2,
      });
    }

    this.makeMotes(this.farMotes, this.look.farMotes, Depth.MotesFar, 0.05, 0.11, 0.3, 1, rng);
    this.makeMotes(this.nearMotes, this.look.nearMotes, Depth.MotesNear, 0.22, 0.42, 0.18, 0.45, rng);
  }

  private makeLayer(def: BackdropLayer): WrapLayer {
    const tex = this.scene.textures;
    const segW = PERIOD_U / def.keys.length;
    const segments = def.keys.map((key, i) => {
      const src = tex.get(key).getSourceImage();
      const scale = src.width > 0 ? segW / src.width : 1;
      return { key, offsetU: i * segW, widthU: segW, heightU: src.height * scale };
    });
    const copies = copiesFor(2600 * OVERSCAN, PERIOD_U);
    const images: Phaser.GameObjects.Image[][] = [];
    for (let c = 0; c < copies; c += 1) {
      images.push(
        segments.map((s) =>
          this.scene.add
            .image(0, 0, s.key)
            .setOrigin(0, 1)
            .setScrollFactor(0)
            .setDepth(LAYER_DEPTH[def.name])
            .setDisplaySize(s.widthU + 1, s.heightU),
        ),
      );
    }
    return { def, segments, periodU: PERIOD_U, images };
  }

  /**
   * Left edge of the first visible copy of a wrapping layer (framed layout), starting at or left of
   * `coverLeft`. With `backdropAt`, the middle of each period (where the lookdev camera looked) sits at the
   * screen centre when the camera centre is there.
   */
  private layerStart(
    left: number,
    coverLeft: number,
    cx: number,
    midX: number,
    f: number,
    period: number,
    scrollX: number,
  ): number {
    let start: number;
    if (this.backdropAt === null) start = left + wrapStart(scrollX, f, period);
    else {
      const anchor = cx - period / 2 - (midX - this.backdropAt) * f;
      start = left + ((((anchor - left) % period) + period) % period) - period;
    }
    // The pattern's phase stays where it was framed; copies only reach further left when a pulled-back
    // camera (k below 1) needs them to.
    while (start > coverLeft) start -= period;
    return start;
  }

  private addMist(factor: number, depth: number, color: number, top: number, amount: number): void {
    const sprite = this.scene.add
      .tileSprite(0, 0, 16, 16, 'fx_mist')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(depth + Depth.MistOffset)
      .setTint(color)
      .setAlpha(amount * this.intensity);
    this.mists.push({ sprite, factor, top });
  }

  private makeMotes(
    into: Mote[],
    count: number,
    depth: number,
    s0: number,
    s1: number,
    a0: number,
    a1: number,
    rng: Random,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const alpha = MOTE.alpha * (a0 + rng.nextFloat() * (a1 - a0)) * this.intensity;
      const scale = s0 + rng.nextFloat() * (s1 - s0);
      const image = this.scene.add
        .image(0, 0, 'fx_glow')
        .setScrollFactor(0)
        .setDepth(depth)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(MOTE.color)
        .setAlpha(alpha)
        .setScale(scale);
      into.push({
        image,
        scale,
        x: rng.nextFloat(),
        y: rng.nextFloat(),
        vx: (rng.nextFloat() - 0.5) * 8,
        vy: -3 - rng.nextFloat() * 8,
        sway: 4 + rng.nextFloat() * 10,
        phase: rng.nextFloat() * Math.PI * 2,
      });
    }
  }

  /** What is drawn (for the test probe). */
  get stats(): { readonly layers: number; readonly mist: number; readonly shafts: number } {
    return { layers: this.layers.length, mist: this.mists.length, shafts: this.shafts.length };
  }

  /** Per frame: cover the view under the current zoom; offset every layer by its depth factor. */
  update(camera: Phaser.Cameras.Scene2D.Camera, dtMs: number): void {
    if (!this.reducedMotion) this.timeS += dtMs / 1000;
    const zoom = camera.zoom;
    const viewW = camera.width / zoom;
    const viewH = camera.height / zoom;
    const w = viewW * OVERSCAN;
    const h = viewH * OVERSCAN;
    const cx = camera.width / 2;
    const cy = camera.height / 2;
    const left = cx - w / 2;
    const top = cy - h / 2;
    const bottomEdge = top + h;
    // The camera distance as a dolly: k is how much closer than the framed 1080 u view the camera is. The
    // framed layout ("1" below) is placed as before, then scaled about the centre per depth.
    const k = dollyOf(viewH);
    const w1 = viewW * k * OVERSCAN;
    const left1 = cx - w1 / 2;
    const frameBottom1 = cy + FRAME_H_U / 2;
    const maxScrollY1 = Math.max(0, this.levelHeightU - FRAME_H_U);
    const midX = camera.scrollX + camera.width / 2;
    const sky = dollyScale(0, k);

    this.sky.setPosition(left, top).setDisplaySize(w, h);
    if (this.stars) {
      // The stars keep their size on screen; their texture offset needs no change (both scale alike).
      this.stars
        .setPosition(left, top)
        .setSize(w, h * 0.62)
        .setTileScale(sky);
      this.stars.tilePositionX = camera.scrollX * 0.02;
    }
    const sx = cx - viewW / 2 + HEARTSTAR.x * viewW;
    const sy = cy - viewH / 2 + HEARTSTAR.y * viewH;
    const glow = HEARTSTAR.glowRadiusU * 2 * sky;
    this.starGlow.setPosition(sx, sy).setDisplaySize(glow, glow);
    const coreSize = HEARTSTAR.coreRadiusU * 6 * sky; // the disc spans a third of its texture (fragments beside it)
    this.starCore.setPosition(sx, sy).setDisplaySize(coreSize, coreSize);

    for (const layer of this.layers) {
      const f = layer.def.factor;
      const m = dollyScale(f, k);
      // Copies start where the framed layout must cover the view's left edge after scaling.
      const start = this.layerStart(left1, cx + (left - cx) / m, cx, midX, f, layer.periodU, camera.scrollX);
      const bottom1 = frameBottom1 + (maxScrollY1 - camera.scrollY) * f + 2;
      // Pulled back (k below 1), a near layer's base would rise off the view's bottom: hold it there.
      const dolly = cy + (bottom1 - cy) * m;
      const bottom = k < 1 ? Math.max(dolly, cy + viewH / 2 + (bottom1 - frameBottom1)) : dolly;
      layer.images.forEach((copy, c) => {
        copy.forEach((img, i) => {
          const seg = layer.segments[i];
          if (!seg) return;
          const x = cx + (start + c * layer.periodU + seg.offsetU - cx) * m;
          const width = seg.widthU * m;
          const visible = x < left + w && x + width > left;
          img.setVisible(visible);
          if (visible) img.setPosition(x, bottom).setDisplaySize((seg.widthU + 1) * m, seg.heightU * m);
        });
      });
    }

    if (this.wreck) {
      const f = WRECK_LAYER.factor;
      const m = dollyScale(f, k);
      const x1 = cx + WRECK_LEFT_U - (midX - this.wreckAtX) * f;
      const y1 = cy - FRAME_H_U / 2 + WRECK_BOTTOM_U + (maxScrollY1 - camera.scrollY) * f;
      const x = cx + (x1 - cx) * m;
      const y = cy + (y1 - cy) * m;
      const src = this.wreck.texture.getSourceImage();
      const units = (src.width > 0 && src.width < 600 ? 2 : WRECK_LAYER.unitsPerPx) * m; // the fallback is half size
      this.wreck.setPosition(x, y).setDisplaySize(src.width * units, src.height * units);
      this.wreck.setVisible(x < left + w && x + src.width * units > left);
    }

    const h1 = FRAME_H_U * OVERSCAN;
    for (const mist of this.mists) {
      const m = dollyScale(mist.factor, k);
      const y1 = cy - h1 / 2 + mist.top * h1;
      const y0 = Math.max(top, cy + (y1 - cy) * m);
      const sheetH = Math.max(1, bottomEdge - y0);
      mist.sprite.setPosition(left, y0).setSize(w, sheetH);
      mist.sprite.setTileScale(MIST_SCALE * m, sheetH / mist.sprite.texture.getSourceImage().height);
      // tilePosition is in texture pixels: divide the world offset by the tile scale. Under the dolly the
      // offset and the tile scale both carry m; the last term keeps the pattern centred as the view resizes.
      mist.sprite.tilePositionX =
        (camera.scrollX * mist.factor + this.timeS * MIST_DRIFT_U - (w / (2 * m) - w1 / 2)) / MIST_SCALE;
    }

    const len = viewW * 1.25;
    for (const s of this.shafts) {
      const base = Math.atan2(viewH * 0.9 - (sy - (cy - viewH / 2)), viewW * 0.75 - (sx - (cx - viewW / 2)));
      const a = base + s.angle;
      const breathe = this.reducedMotion
        ? 1
        : 0.75 + 0.25 * Math.sin((this.timeS / s.period) * Math.PI * 2 + s.phase);
      s.image
        .setPosition(sx, sy)
        .setRotation(a - Math.PI / 2)
        .setDisplaySize(Math.max(4, 2 * s.half * len * 2.2), len)
        .setAlpha(s.alpha * breathe * this.intensity);
    }

    this.placeMotes(this.farMotes, camera, 0.35, k, left, top, w, h);
    this.placeMotes(this.nearMotes, camera, 1.15, k, left, top, w, h);
  }

  private placeMotes(
    motes: readonly Mote[],
    camera: Phaser.Cameras.Scene2D.Camera,
    factor: number,
    k: number,
    left: number,
    top: number,
    w: number,
    h: number,
  ): void {
    const fw = w + 200;
    const fh = h + 200;
    // Motes wrap around the view; under the dolly they move and grow by their depth's scale.
    const scale = dollyScale(factor, k);
    const f = factor * scale;
    for (const m of motes) {
      const drift = this.timeS;
      const px = m.x * fw - camera.scrollX * f + m.vx * drift + Math.sin(drift * 0.4 + m.phase) * m.sway;
      const py = m.y * fh - camera.scrollY * f + m.vy * drift;
      const mx = ((px % fw) + fw) % fw;
      const my = ((py % fh) + fh) % fh;
      m.image.setPosition(left - 100 + mx, top - 100 + my).setScale(m.scale * scale);
    }
  }
}
