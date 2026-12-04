import Phaser from 'phaser';
import { Random } from '../../core/Random';
import type { WorldState } from '../../core/SimulationTypes';
import { Palette } from '../../theme/ThemePalette';
import type { Particles } from '../fx/Particles';
import { Depth } from './Depth';
import type { CrystalPlacement } from './Dressing';
import { FLARE, flareDurationS, flareGain, flickerLevel, type FlickerParams } from './LookB';
import { sheetScale } from './SpriteSheets';

/** Glow levels map to the glow sprite's opacity; a flare may reach 2.4× (the halo carries the excess). */
const GLOW_ALPHA = 0.55;
const HALO_ALPHA = 0.16;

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
  private readonly particles: Particles;
  private readonly reducedMotion: boolean;
  private readonly sparks: number;
  private timeS = 0;

  constructor(
    scene: Phaser.Scene,
    placements: readonly CrystalPlacement[],
    particles: Particles,
    options: { readonly reducedMotion: boolean; readonly sparks: number },
  ) {
    this.particles = particles;
    this.reducedMotion = options.reducedMotion;
    this.sparks = options.sparks;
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
    const n = Math.min(this.sparks, 6 + this.rng.nextInt(7));
    for (let i = 0; i < n; i += 1) {
      const tipY = c.y + (c.hang ? 1 : -1) * c.heightU * (0.55 + this.rng.nextFloat() * 0.35);
      this.particles.spawn({
        texture: 'fx_glow',
        x: c.x + (this.rng.nextFloat() - 0.5) * c.heightU * 0.4,
        y: tipY,
        vx: (this.rng.nextFloat() - 0.5) * 40,
        vy: -30 - this.rng.nextFloat() * 50,
        drag: 0.6,
        lifeMs: 900 + this.rng.nextFloat() * 900,
        delayMs: this.rng.nextFloat() * 180,
        scale0: 0.09 + this.rng.nextFloat() * 0.05,
        scale1: 0.02,
        alpha0: 0.9,
        alpha1: 0,
        tint: Palette.crystalGlow,
        additive: true,
        depth: Depth.Decor + 0.02,
      });
    }
  }

  update(dtMs: number, view: Phaser.Geom.Rectangle): void {
    this.timeS += dtMs / 1000;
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
