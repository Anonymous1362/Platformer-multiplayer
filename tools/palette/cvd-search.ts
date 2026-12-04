/**
 * Searches colorblind alternates for the four semantic colors (spec 9.2, Art Bible §2): under each
 * deficiency every pair must differ by CIEDE2000 ≥ 30 (Machado 2009), each color keeps ≥ 4.5:1
 * contrast on the UI background and stays distinct for normal vision (ΔE ≥ 20), and the result stays
 * as close to the defaults as it can (sum of ΔE to the defaults, normal vision). Deterministic.
 *
 *   npx tsx tools/palette/cvd-search.ts
 *
 * Prints the best palette per mode as JSON for src/theme/style-tokens.json.
 */
import { contrastRatio, perceivedDelta, rgbToHex, hexToRgb, type CvdMode } from '../../src/theme/Cvd';
import tokens from '../../src/theme/style-tokens.json';

type Role = 'accent' | 'danger' | 'currencyShard' | 'currencyCore';
type Palette = Record<Role, string>;
const ROLES: Role[] = ['accent', 'danger', 'currencyShard', 'currencyCore'];
const MODES: CvdMode[] = ['protanopia', 'deuteranopia', 'tritanopia'];
const BG = tokens.ui.bgDeep;
const DEFAULTS: Palette = {
  accent: tokens.semantic.accent,
  danger: tokens.semantic.danger,
  currencyShard: tokens.semantic.shard,
  currencyCore: tokens.semantic.core,
};

function minPair(p: Palette, mode: CvdMode | null): number {
  let min = Infinity;
  for (let i = 0; i < ROLES.length; i += 1)
    for (let j = i + 1; j < ROLES.length; j += 1)
      min = Math.min(min, perceivedDelta(p[ROLES[i] as Role], p[ROLES[j] as Role], mode));
  return min;
}

function cost(p: Palette, mode: CvdMode): number {
  let c = 0;
  for (const r of ROLES) c += perceivedDelta(p[r], DEFAULTS[r], null);
  const sim = minPair(p, mode);
  const normal = minPair(p, null);
  if (sim < 31) c += (31 - sim) * 40; // 1 above the test's 30, for margin
  if (normal < 20) c += (20 - normal) * 40;
  for (const r of ROLES) {
    const k = contrastRatio(p[r], BG);
    if (k < 4.5) c += (4.5 - k) * 400;
  }
  return c;
}

/** Small LCG so runs are repeatable. */
let seed = 0x5eed;
function rnd(): number {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}

function jitter(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const d = (): number => (rnd() * 2 - 1) * amount;
  return rgbToHex([r + d(), g + d(), b + d()]);
}

const out: Record<string, Palette & { minSim: number; minNormal: number }> = {};
for (const mode of MODES) {
  let best: Palette = { ...DEFAULTS };
  let bestCost = cost(best, mode);
  for (let round = 0; round < 60000; round += 1) {
    const amount = round < 20000 ? 60 : round < 45000 ? 24 : 8;
    const cand: Palette = { ...best };
    const role = ROLES[Math.floor(rnd() * ROLES.length)] as Role;
    cand[role] = jitter(best[role], amount);
    const c = cost(cand, mode);
    if (c < bestCost) {
      best = cand;
      bestCost = c;
    }
  }
  out[mode] = {
    ...best,
    minSim: Number(minPair(best, mode).toFixed(1)),
    minNormal: Number(minPair(best, null).toFixed(1)),
  };
}
console.log(
  JSON.stringify(
    {
      defaults: {
        ...DEFAULTS,
        protanopiaMin: minPair(DEFAULTS, 'protanopia').toFixed(1),
        deuteranopiaMin: minPair(DEFAULTS, 'deuteranopia').toFixed(1),
        tritanopiaMin: minPair(DEFAULTS, 'tritanopia').toFixed(1),
        normalMin: minPair(DEFAULTS, null).toFixed(1),
      },
      ...out,
    },
    null,
    2,
  ),
);
