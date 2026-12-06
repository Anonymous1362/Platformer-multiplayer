import Phaser from 'phaser';
import { Random } from '../../core/Random';
import { Palette } from '../../theme/ThemePalette';
import { Depth } from './Depth';
import type { BeaconPlacement } from './Dressing';
import { BEACON, beaconLevel, type BeaconParams } from './LookB';

const CORE_ALPHA = 0.95;
const HALO_ALPHA = 0.32;

interface Beacon {
  readonly core: Phaser.GameObjects.Image;
  readonly halo: Phaser.GameObjects.Image;
  readonly params: BeaconParams;
  readonly glow: number;
}

/**
 * The set's rusted amber emergency beacons (Art Bible v2; Step 4d): a small hot core and a soft halo over the
 * baked lamp, each blinking on its own clock (`beaconLevel`). Ambient only, render-side RNG; steady and dim
 * under reduced motion.
 */
export class BeaconField {
  private readonly beacons: Beacon[] = [];
  private readonly reducedMotion: boolean;
  private timeS = 0;

  constructor(scene: Phaser.Scene, placements: readonly BeaconPlacement[], reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    const rng = new Random(0xbeac04);
    for (const p of placements) {
      const glow = p.glow ?? 1;
      const core = scene.add
        .image(p.x, p.y, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(Palette.beacon)
        .setScale(18 / 64)
        .setDepth(Depth.Decor + 0.03);
      const halo = scene.add
        .image(p.x, p.y, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(Palette.beacon)
        .setScale(150 / 64)
        .setDepth(Depth.Decor - 0.02);
      const periodS = BEACON.minPeriodS + rng.nextFloat() * (BEACON.maxPeriodS - BEACON.minPeriodS);
      const params = {
        periodS,
        phaseS: rng.nextFloat() * periodS,
        stutterEvery: 2 + Math.floor(rng.nextFloat() * 5),
      };
      this.beacons.push({ core, halo, params, glow });
    }
    this.update(0);
  }

  get count(): number {
    return this.beacons.length;
  }

  update(dtMs: number): void {
    this.timeS += dtMs / 1000;
    for (const b of this.beacons) {
      const level = this.reducedMotion ? BEACON.steady : beaconLevel(b.params, this.timeS);
      b.core.setAlpha(Math.min(1, CORE_ALPHA * level * b.glow));
      b.halo.setAlpha(Math.min(1, HALO_ALPHA * level * b.glow));
    }
  }
}
