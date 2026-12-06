import { hexNumber, StyleTokens } from '../../theme/ThemePalette';
import type { QualityTier } from '../fx/FxMath';

/**
 * Look B "Ember Dark" for the engine (Art Bible §3–§4, §8, §10): the layer table, atmosphere, post chain
 * and ambient-crystal maths, all derived from the shared style tokens the Blender lookdev reads too.
 * Phaser-free, so it is unit-tested in Node.
 */

export type BackdropLayerName = 'horizon' | 'far' | 'mid' | 'wreck' | 'near';

function depthOf(layer: string): { readonly haze: string; readonly amount: number; readonly factor: number } {
  const d = StyleTokens.depth.find((x) => x.layer === layer);
  if (!d) throw new Error(`style tokens: no depth layer "${layer}"`);
  return d;
}

export interface BackdropLayer {
  readonly name: BackdropLayerName;
  /** Texture keys that make one wrap period, left to right (wide layers ship as halves ≤ 2048 px). */
  readonly keys: readonly string[];
  /** World units per texture pixel (the soft far layers ship at half resolution). */
  readonly unitsPerPx: number;
  /** Parallax speed relative to the gameplay plane. */
  readonly factor: number;
  /** Kept on the Battery tier and with Settings → Parallax layers 3. */
  readonly battery: boolean;
}

/** The scenery layers behind the play plane, back to front (Art Bible §4; craft-pass depth table). */
export const BACKDROP_LAYERS: readonly BackdropLayer[] = [
  {
    name: 'horizon',
    keys: ['bg_kepler_horizon'],
    unitsPerPx: 2,
    factor: depthOf('horizon').factor,
    battery: false,
  },
  { name: 'far', keys: ['bg_kepler_far'], unitsPerPx: 2, factor: depthOf('far').factor, battery: true },
  {
    name: 'mid',
    keys: ['bg_kepler_mid_0', 'bg_kepler_mid_1'],
    unitsPerPx: 1,
    factor: depthOf('mid').factor,
    battery: true,
  },
  {
    name: 'near',
    keys: ['bg_kepler_near_0', 'bg_kepler_near_1'],
    unitsPerPx: 1,
    factor: depthOf('near').factor,
    battery: false,
  },
];

/** The Lantern wreck: one set piece in its own depth layer, never repeated (Art Bible §6, §8). */
export const WRECK_LAYER = {
  key: 'bg_kepler_wreck',
  factor: depthOf('wreck').factor,
  unitsPerPx: 1,
} as const;

/** Foreground occluders move a little faster than the play plane (Art Bible §7.5; spec 9.3). */
export const FRONT_FACTOR = depthOf('front').factor;

export interface MistSheet {
  /** The layer this sheet lies in front of. */
  readonly after: BackdropLayerName;
  readonly color: number;
  /** Where the sheet starts fading in, as a fraction of the view height from the top. */
  readonly top: number;
  readonly amount: number;
}

export const MIST_SHEETS: readonly MistSheet[] = StyleTokens.mist.map((m) => ({
  after: m.after as BackdropLayerName,
  color: hexNumber(m.color),
  top: m.top,
  amount: m.amount,
}));

const dark = StyleTokens.dark;

/** The painted sky (top to bottom) and the dim Heartstar (Art Bible §4; craft frame). */
export const SKY_STOPS: readonly (readonly [number, string])[] = StyleTokens.sky.map(
  (s) => [Number(s[0]), String(s[1])] as const,
);

export const HEARTSTAR = {
  /** Screen position as a fraction of the view. */
  x: StyleTokens.star.pos[0] ?? 0.2,
  y: StyleTokens.star.pos[1] ?? 0.2,
  coreRadiusU: StyleTokens.star.radius,
  glowRadiusU: StyleTokens.star.glowRadius,
  core: hexNumber(StyleTokens.star.core),
  glow: hexNumber(StyleTokens.star.glow),
  glowStrength: StyleTokens.star.glowStrength * dark.starGlow,
  rays: dark.rays,
} as const;

export const SHAFT = {
  color: hexNumber(StyleTokens.shafts.color),
  /** Peak opacity of one shaft (the craft frame's intensity times its darkness). */
  intensity: StyleTokens.shafts.intensity * dark.shafts,
} as const;

export const MOTE = {
  color: hexNumber(StyleTokens.motes.color),
  alpha: StyleTokens.motes.alpha,
} as const;

/** The screen-space rim toward the star (Art Bible §3: no all-round outlines, flip-safe). */
export const RIM = {
  color: hexNumber(StyleTokens.rim.color),
  amount: StyleTokens.rim.amount * (dark.kesRim / 0.5),
  widthU: StyleTokens.rim.width,
} as const;

export const VIGNETTE = dark.vignette;
export const BLOOM = { amount: StyleTokens.grade.bloom, threshold: StyleTokens.grade.bloomAt } as const;

/** What each quality tier draws (Art Bible §10: each piece is off or simplified on Battery). */
export interface LookTier {
  readonly shafts: number;
  readonly farMotes: number;
  readonly nearMotes: number;
  readonly mist: boolean;
  readonly stars: boolean;
  /** Screen-space rim filter on characters. */
  readonly rim: boolean;
  /** Post chain: colour grade and bloom (filters); the vignette is a sprite on every tier. */
  readonly grade: boolean;
  readonly bloom: boolean;
  readonly crystalSparks: number;
}

export const TIER_LOOK: Readonly<Record<QualityTier, LookTier>> = {
  battery: {
    shafts: 0,
    farMotes: 24,
    nearMotes: 4,
    mist: false,
    stars: false,
    rim: false,
    grade: false,
    bloom: false,
    crystalSparks: 6,
  },
  balanced: {
    shafts: 3,
    farMotes: 48,
    nearMotes: 10,
    mist: true,
    stars: true,
    rim: true,
    grade: true,
    bloom: false,
    crystalSparks: 9,
  },
  high: {
    shafts: 6,
    farMotes: StyleTokens.motes.count,
    nearMotes: StyleTokens.motes.near,
    mist: true,
    stars: true,
    rim: true,
    grade: true,
    bloom: true,
    crystalSparks: 12,
  },
};

/** Settings → Post effects: null follows the tier; Off draws no filters (the game must look right without). */
export function lookFor(tier: QualityTier, postEffects: boolean | null): LookTier {
  const base = TIER_LOOK[tier];
  if (postEffects === null) return base;
  if (!postEffects) return { ...base, grade: false, bloom: false, rim: false };
  return { ...base, grade: true, bloom: tier !== 'battery', rim: true };
}

const LUMA = [0.2126, 0.7152, 0.0722] as const;

/**
 * The craft frame's grade (studio comp.grade: exposure, contrast about a pivot, saturation, gain, lift) as
 * one 4×5 colour matrix for the ColorMatrix filter (offsets in 0..1).
 */
export function gradeMatrix(g: {
  readonly exposure: number;
  readonly contrast: number;
  readonly saturation: number;
  readonly lift: readonly number[];
  readonly gain: readonly number[];
  readonly pivot?: number;
}): number[] {
  const pivot = g.pivot ?? 0.42;
  const e = 2 ** g.exposure;
  // rgb1 = rgb * e * c + pivot * (1 - c)
  const a = e * g.contrast;
  const b = pivot * (1 - g.contrast);
  // rgb2 = s * rgb1 + (1 - s) * luma(rgb1)
  const s = g.saturation;
  const m: number[] = [];
  for (let row = 0; row < 3; row += 1) {
    const gain = g.gain[row] ?? 1;
    const lift = g.lift[row] ?? 0;
    // rgb3 = rgb2 * (gain - lift) + lift
    const k = gain - lift;
    let offset = 0;
    for (let col = 0; col < 3; col += 1) {
      const sat = (row === col ? s : 0) + (1 - s) * (LUMA[col] ?? 0);
      m.push(k * sat * a);
      offset += k * sat * b;
    }
    m.push(0, offset + lift);
  }
  m.push(0, 0, 0, 1, 0);
  return m;
}

/** The approved frame's grade with its darkness (craft pass: exposure −0.12). */
export const GRADE_MATRIX = gradeMatrix({ ...StyleTokens.grade, exposure: dark.exposure });

/**
 * The camera distance as a dolly, not a lens zoom (Step 4d): moving the camera `k` times closer to the play
 * plane makes the play plane `k` times bigger on screen, but a layer far behind it hardly grows. A layer with
 * parallax factor `f` (relative to the play plane, as framed for the 1080 u view) is drawn this many times its
 * framed size about the view's centre, in world units under the camera's zoom: 1 at k = 1 and on the play
 * plane, 1/k at the sky (it keeps its size on screen), more than 1 in front of the play plane. Its parallax
 * factor becomes f × dollyScale(f, k). From a pinhole camera: f = D / (D + depth).
 */
export function dollyScale(factor: number, k: number): number {
  // A layer that would land at or behind the camera is held just in front of it.
  return 1 / Math.max(0.05, factor + k * (1 - factor));
}

/** The view height (u) the backdrop, the foreground and the sets were framed for. */
export const FRAMED_VIEW_H_U = 1080;

/** How much closer than the framed view the camera is, from the height (u) it shows now. */
export function dollyOf(viewHeightU: number): number {
  return viewHeightU > 0 ? FRAMED_VIEW_H_U / viewHeightU : 1;
}

/** Left edge of the first copy of a wrapping layer, in [−period, 0). */
export function wrapStart(scroll: number, factor: number, period: number): number {
  if (period <= 0) return 0;
  const shift = (((scroll * factor) % period) + period) % period;
  return -shift;
}

/** Copies of a period needed to cover `viewWidth` from a start in [−period, 0). */
export function copiesFor(viewWidth: number, period: number): number {
  return period <= 0 ? 0 : Math.ceil(viewWidth / period) + 1;
}

/**
 * Crystal flicker (Art Bible §8): each crystal's own slow noise, ±25% around its level, from two sines
 * with periods of 3–9 s and random phases, so neighbours are never in step.
 */
export interface FlickerParams {
  readonly base: number;
  readonly periodA: number;
  readonly periodB: number;
  readonly phaseA: number;
  readonly phaseB: number;
}

export function flickerLevel(p: FlickerParams, timeS: number): number {
  const wave =
    0.62 * Math.sin((timeS / p.periodA) * Math.PI * 2 + p.phaseA) +
    0.38 * Math.sin((timeS / p.periodB) * Math.PI * 2 + p.phaseB);
  return p.base * (1 + 0.25 * wave);
}

export const FLARE = {
  /** Brightness ×2.4 at the peak. */
  peak: 2.4,
  riseS: 0.25,
  decayS: 1.5,
  /** Random flares every 40–120 s per crystal. */
  minGapS: 40,
  maxGapS: 120,
  /** A landing within this range (u) may set a crystal off (ambient, never a reward). */
  landingRangeU: 320,
  landingChance: 0.45,
} as const;

/** Brightness multiplier `t` seconds after a flare started (1 = no flare). */
export function flareGain(t: number): number {
  if (t < 0) return 1;
  if (t < FLARE.riseS) {
    const k = t / FLARE.riseS;
    return 1 + (FLARE.peak - 1) * k * k * (3 - 2 * k);
  }
  const d = (t - FLARE.riseS) / FLARE.decayS;
  if (d >= 1) return 1;
  return 1 + (FLARE.peak - 1) * (1 - d) * (1 - d);
}

export function flareDurationS(): number {
  return FLARE.riseS + FLARE.decayS;
}

/**
 * Rusted amber emergency beacons (Art Bible v2 §1, §8; Step 4d): each blinks on its own clock, a short flash
 * every 1.4–2.6 s and now and then a stutter (a second, weaker flash right after), dim between flashes. No two
 * are in step (random period and phase per beacon). Under reduced motion they glow steadily and dimly.
 */
export const BEACON = {
  /** The housing's glow between flashes, as a share of the flash. */
  idle: 0.14,
  flashS: 0.2,
  stutterDelayS: 0.3,
  stutterS: 0.11,
  stutterLevel: 0.65,
  minPeriodS: 1.4,
  maxPeriodS: 2.6,
  /** Steady level under reduced motion. */
  steady: 0.45,
} as const;

export interface BeaconParams {
  readonly periodS: number;
  readonly phaseS: number;
  /** Every this many flashes, a stutter follows (2–6). */
  readonly stutterEvery: number;
}

/** A flat-topped pulse: 0 outside [start, start + length], rising and falling quickly at its ends. */
function pulse(t: number, start: number, length: number): number {
  const k = (t - start) / length;
  if (k <= 0 || k >= 1) return 0;
  return Math.sin(Math.PI * k) ** 0.35;
}

/** A beacon's brightness (0..1) at `timeS`. */
export function beaconLevel(p: BeaconParams, timeS: number): number {
  const local = timeS + p.phaseS;
  const index = Math.floor(local / p.periodS);
  const t = local - index * p.periodS;
  let flash = pulse(t, 0, BEACON.flashS);
  if (((index % p.stutterEvery) + p.stutterEvery) % p.stutterEvery === 0)
    flash = Math.max(flash, BEACON.stutterLevel * pulse(t, BEACON.stutterDelayS, BEACON.stutterS));
  return BEACON.idle + (1 - BEACON.idle) * flash;
}
