import type { CvdMode } from './Cvd';
import tokens from './style-tokens.json';

/**
 * Look B "Ember Dark" (docs/ART_BIBLE.md §2; it replaced spec 9.2 by ADR). Every value comes from
 * `style-tokens.json`, the one style file the game and Blender both read, so the engine and the lookdev
 * frames can never drift apart. Never hard-code colours elsewhere: use these modules.
 */
export const StyleTokens = tokens;

/** `#RRGGBB` -> `0xRRGGBB`. */
export function hexNumber(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16);
}

/** `0x4ff0d8` -> `#4FF0D8`. */
export function cssHex(color: number): string {
  return `#${(color & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`;
}

const zenith = tokens.sky[0]?.[1];

/** World colours as Phaser numbers (Art Bible §2). Red is for threats only; gold is for pickups only. */
export const Palette = {
  /** The sky's zenith: the clear colour behind everything. */
  night: hexNumber(typeof zenith === 'string' ? zenith : tokens.ui.bgDeep),
  rockDark: hexNumber(tokens.rock.dark),
  rockMid: hexNumber(tokens.rock.mid),
  /** Lit walkable tops (lighter than faces, Art Bible §7.4). */
  rockTop: hexNumber(tokens.rock.top),
  /** The cool slate highlight on a broken edge. */
  rockEdge: hexNumber(tokens.rock.edge),
  lichen: hexNumber(tokens.rock.lichen),
  moss: hexNumber(tokens.rock.moss),
  crystalBody: hexNumber(tokens.crystal.body),
  crystalGlow: hexNumber(tokens.crystal.glow),
  crystalEdge: hexNumber(tokens.crystal.edge),
  hull: hexNumber(tokens.metal.hull),
  metalDark: hexNumber(tokens.metal.dark),
  grate: hexNumber(tokens.metal.grate),
  /** Human light: lamps, beacons, jetpack flame. */
  lamp: hexNumber(tokens.light.lamp),
  /** Rusted amber emergency beacons (Art Bible v2). */
  beacon: hexNumber(tokens.light.beacon),
  fire: hexNumber(tokens.light.fire),
  starCore: hexNumber(tokens.star.core),
  starGlow: hexNumber(tokens.star.glow),
  /** The Heartstar's key light: rims and shafts. */
  starKey: hexNumber(tokens.star.key),
  /** Friendly tech: ORRIN, the visor line, the UI accent. */
  tech: hexNumber(tokens.semantic.accent),
  danger: hexNumber(tokens.semantic.danger),
  shard: hexNumber(tokens.semantic.shard),
  core: hexNumber(tokens.semantic.core),
  fog: hexNumber(tokens.fog.color),
  groundFog: hexNumber(tokens.fog.groundColor),
  mote: hexNumber(tokens.motes.color),
  shaft: hexNumber(tokens.shafts.color),
} as const;

const SLOT_COLORS: readonly number[] = tokens.slots.map(hexNumber);

/** The colour that identifies a player slot (suit stripes, effects); never the danger red or the gold. */
export function slotColor(slot: number): number {
  return SLOT_COLORS[slot % SLOT_COLORS.length] ?? Palette.tech;
}

/** Semantic UI tokens (spec section 8.2). The DOM uses these strings; tokens.css mirrors them. */
export const UiTokens = {
  bgDeep: tokens.ui.bgDeep,
  bgPanel: tokens.ui.bgPanel,
  bgPanelOpaque: tokens.ui.bgPanelOpaque,
  bgRaised: tokens.ui.bgRaised,
  backdrop: tokens.ui.backdrop,
  stroke: tokens.ui.stroke,
  strokeHigh: tokens.ui.strokeHigh,
  textPrimary: tokens.ui.textPrimary,
  textSecondary: tokens.ui.textSecondary,
  accent: tokens.semantic.accent,
  accentInk: tokens.ui.accentInk,
  currencyShard: tokens.semantic.shard,
  currencyCore: tokens.semantic.core,
  danger: tokens.semantic.danger,
  warning: tokens.ui.warning,
  success: tokens.ui.success,
  radius: { xs: 6, sm: 10, md: 14, lg: 20, xl: 28, pill: 999 },
  shadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
} as const;

/** The four semantic colors the colorblind palettes swap (spec 8.6, Art Bible §2). */
export interface SemanticColors {
  readonly accent: string;
  readonly danger: string;
  readonly currencyShard: string;
  readonly currencyCore: string;
}

export type ColorblindMode = 'off' | CvdMode;

export const DEFAULT_SEMANTIC: SemanticColors = {
  accent: UiTokens.accent,
  danger: UiTokens.danger,
  currencyShard: UiTokens.currencyShard,
  currencyCore: UiTokens.currencyCore,
};

/**
 * Colorblind alternates (Art Bible §2, re-derived for look B by `tools/palette/cvd-search.ts`). Under
 * the Machado 2009 simulation of each deficiency every pair differs by CIEDE2000 ≥ 30 (the spec asks
 * for ≥ 20; 30 leaves room for milder and stronger forms), each color keeps ≥ 4.5:1 contrast on
 * `bg.deep`, and the values stay close to the defaults. Checked by tests/unit/cvd.test.ts. The default
 * palette fails deuteranopia (danger vs shard).
 */
export const CVD_PALETTES: Readonly<Record<CvdMode, SemanticColors>> = tokens.cvd;

export function semanticColors(mode: ColorblindMode): SemanticColors {
  return mode === 'off' ? DEFAULT_SEMANTIC : CVD_PALETTES[mode];
}

/** The same four colors as Phaser numbers, for in-world effects. */
export interface WorldColors {
  readonly accent: number;
  readonly danger: number;
  readonly shard: number;
  readonly core: number;
}

export function worldColors(s: SemanticColors): WorldColors {
  return {
    accent: hexNumber(s.accent),
    danger: hexNumber(s.danger),
    shard: hexNumber(s.currencyShard),
    core: hexNumber(s.currencyCore),
  };
}

export const DEFAULT_WORLD_COLORS: WorldColors = worldColors(DEFAULT_SEMANTIC);
