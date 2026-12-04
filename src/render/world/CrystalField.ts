import Phaser from 'phaser';
import { Random } from '../../core/Random';
import type { WorldState } from '../../core/SimulationTypes';
import { Palette } from '../../theme/ThemePalette';
import { Depth } from './Depth';
import type { CrystalPlacement } from './Dressing';
import { FLARE, flareDurationS, flareGain, flickerLevel, type FlickerParams } from './LookB';
import { sheetScale } from './SpriteSheets';

/** Glow levels map to the glow sprite's opacity; a flare may reach 2.4× (the halo carries the excess). */
const GLOW_ALPHA = 0.55;
const HALO_ALPHA = 0.16;

/** A spark from a flare: the crystals keep their own few, made once (the one-flare cap bounds them). */
interface Spark {
  readonly image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  delay: number;
  scale0: number;
}

interface Crystal {
  readonly x: number;
  readonly y: number;
  readonly body: Phaser.GameObjects.Image;
  readonly glow: Phaser.GameObjects.Image;
  readonly halo: Phaser.GameObjects.Image;
  readonly flicker: FlickerParams;
  readonly heightU: number;
  readonly hang: boolean;
  nextFlareS: number;
  flareAtS: number;
}

/**
 * Kepler's crystals (Art Bible §5, §8): each cluster glows at its own level and flickers on its own slow
 * noise (3–9 s, ±25%, never in step with a neighbour); rarely, at random every 40–120 s or when a player
 * lands nearby, one flares (×2.4 over 0.25 s, then a 1.5 s decay) with 6–12 sparks drifting up. At most one
 * flare shows on screen. Ambient only: never a reward, never touches the simulation, render-side RNG.
 * Under reduced motion the glow holds steady and a flare is glow only, without sparks.
 */
export class CrystalField {
  private readonly crystals: Crystal[] = [];
  private readonly rng = new Random(0xc457a1);
  private readonly reducedMotion: boolean;
  /** Pre-made sparks, so a flare never changes what the scene holds (the restart leak check counts it). */
  private readonly sparks: Spark[] = [];
  private timeS = 0;

  constructor(
    scene: Phaser.Scene,
    placements: readonly CrystalPlacement[],
    options: { readonly reducedMotion: boolean; readonly sparks: number },
  ) {
    this.reducedMotion = options.reducedMotion;
    const sparkCount = this.reducedMotion ? 0 : options.sparks;
    for (let i = 0; i < sparkCount; i += 1) {
      const image = scene.add
        .image(0, 0, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(Palette.crystalGlow)
        .setDepth(Depth.Decor + 0.02)
        .setVisible(false);
      this.sparks.push({ image, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, delay: 0, scale0: 0 });
    }
    const bodyScale = sheetScale(scene.textures, 'dec_crystal');
    const glowScale = sheetScale(scene.textures, 'dec_crystal_glow');
    for (const p of placements) {
      const frame = String(p.kind);
      const k = p.scale ?? 1;
      const flip = p.flip ?? false;
      const hang = p.hang ?? false;
      const body = scene.add
        .image(p.x, p.y, 'dec_crystal', frame)
        .setOrigin(0.5, 1)
        .setScale(bodyScale * k, bodyScale * k * (hang ? -1 : 1))
        .setFlipX(flip)
        .setDepth(Depth.Decor);
      const glow = scene.add
        .image(p.x, p.y, 'dec_crystal_glow', frame)
        .setOrigin(0.5, 1)
        .setScale(glowScale * k, glowScale * k * (hang ? -1 : 1))
        .setFlipX(flip)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(Depth.Decor + 0.01);
      const heightU = body.displayHeight;
      const halo = scene.add
        .image(p.x, p.y + (hang ? 1 : -1) * heightU * 0.45, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(Palette.crystalGlow)
        .setDepth(Depth.Decor - 0.01)
        .setScale((heightU * 1.6) / 64);
      this.crystals.push({
        x: p.x,
        y: p.y,
        body,
        glow,
        halo,
        heightU,
        hang,
        flicker: {
          base: p.glow ?? 0.35 + this.rng.nextFloat() * 1.1,
          periodA: 3 + this.rng.nextFloat() * 6,
          periodB: 3 + this.rng.nextFloat() * 6,
          phaseA: this.rng.nextFloat() * Math.PI * 2,
          phaseB: this.rng.nextFloat() * Math.PI * 2,
        },
        nextFlareS: this.gap(),
        flareAtS: -100,
      });
    }
  }

  private gap(): number {
    return FLARE.minGapS + this.rng.nextFloat() * (FLARE.maxGapS - FLARE.minGapS);
  }

  get count(): number {
    return this.crystals.length;
  }

  /** A crystal is flaring now (for tests and the cap). */
  get flaring(): number {
    return this.crystals.filter((c) => this.timeS - c.flareAtS < flareDurationS()).length;
  }

  /** Landings this tick (player id → fall height) may set off a nearby crystal. */
  onLandings(landings: ReadonlyMap<number, number>, world: WorldState, view: Phaser.Geom.Rectangle): void {
    for (const id of landings.keys()) {
      const p = world.players.find((q) => q.id === id);
      if (!p) continue;
      const near = this.crystals.filter(
        (c) => Math.abs(c.x - p.x) < FLARE.landingRangeU && Math.abs(c.y - p.y) < FLARE.landingRangeU * 0.7,
      );
      const pick = near[this.rng.nextInt(Math.max(1, near.length))];
      if (pick && this.rng.nextFloat() < FLARE.landingChance) this.flare(pick, view);
    }
  }

  private onScreen(c: Crystal, view: Phaser.Geom.Rectangle): boolean {
    return (
      c.x > view.x - 80 && c.x < view.right + 80 && c.y > view.y - 80 && c.y - c.heightU < view.bottom + 80
    );
  }

  private flare(c: Crystal, view: Phaser.Geom.Rectangle): void {
    // The cap: one flare on screen at a time.
    for (const o of this.crystals) {
      if (o !== c && this.timeS - o.flareAtS < flareDurationS() && this.onScreen(o, view)) return;
    }
    c.flareAtS = this.timeS;
    c.nextFlareS = this.timeS + this.gap();
    if (this.reducedMotion || !this.onScreen(c, view)) return;
    const n = Math.min(this.sparks.length, 6 + this.rng.nextInt(7));
    for (let i = 0; i < n; i += 1) {
      const spark = this.sparks[i];
      if (!spark) break;
      spark.x = c.x + (this.rng.nextFloat() - 0.5) * c.heightU * 0.4;
      spark.y = c.y + (c.hang ? 1 : -1) * c.heightU * (0.55 + this.rng.nextFloat() * 0.35);
      spark.vx = (this.rng.nextFloat() - 0.5) * 40;
      spark.vy = -30 - this.rng.nextFloat() * 50;
      spark.age = 0;
      spark.life = 0.9 + this.rng.nextFloat() * 0.9;
      spark.delay = this.rng.nextFloat() * 0.18;
      spark.scale0 = 0.09 + this.rng.nextFloat() * 0.05;
    }
  }

  private updateSparks(dtS: number): void {
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.age += dtS;
      const t = (s.age - s.delay) / s.life;
      if (t >= 1) {
        s.life = 0;
        s.image.setVisible(false);
        continue;
      }
      if (t < 0) continue;
      const drag = Math.max(0, 1 - 0.6 * dtS);
      s.vx *= drag;
      s.vy *= drag;
      s.x += s.vx * dtS;
      s.y += s.vy * dtS;
      s.image
        .setVisible(true)
        .setPosition(s.x, s.y)
        .setScale(s.scale0 + (0.02 - s.scale0) * t)
        .setAlpha(0.9 * (1 - t));
    }
  }

  update(dtMs: number, view: Phaser.Geom.Rectangle): void {
    this.timeS += dtMs / 1000;
    this.updateSparks(dtMs / 1000);
    for (const c of this.crystals) {
      if (!this.reducedMotion && this.timeS >= c.nextFlareS) {
        if (this.onScreen(c, view)) this.flare(c, view);
        else c.nextFlareS = this.timeS + this.gap();
      }
      const level = this.reducedMotion ? c.flicker.base : flickerLevel(c.flicker, this.timeS);
      const gain = flareGain(this.timeS - c.flareAtS);
      const lit = level * gain;
      c.glow.setAlpha(Math.min(1, lit * GLOW_ALPHA));
      c.halo.setAlpha(Math.min(0.6, HALO_ALPHA * lit + (gain - 1) * 0.12));
    }
  }
}
