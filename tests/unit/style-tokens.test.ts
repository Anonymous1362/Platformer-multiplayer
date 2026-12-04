import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { perceivedDelta } from '../../src/theme/Cvd';
import { DEFAULT_SEMANTIC, Palette, slotColor, StyleTokens, cssHex } from '../../src/theme/ThemePalette';

/** Look B style tokens (Art Bible §2): one file for the game and Blender. */

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('style tokens', () => {
  it('is the one style file: Blender reads the same JSON the game imports', () => {
    expect(read('../../tools/blender/studio/looks.py')).toContain('style-tokens.json');
    expect(read('../../tools/blender/lookdev/craft_pass.py')).toContain('TOKENS');
  });

  it('every colour is a #RRGGBB hex', () => {
    const walk = (v: unknown, path: string): void => {
      if (typeof v === 'string' && v.startsWith('#')) expect(v, path).toMatch(/^#[0-9A-F]{6}$/);
      else if (Array.isArray(v)) {
        v.forEach((x, i) => {
          walk(x, `${path}[${String(i)}]`);
        });
      } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
    };
    walk(StyleTokens, 'tokens');
  });

  it('the sky stops run from 0 to 1 in order and the depth layers back to front', () => {
    const stops = StyleTokens.sky.map((s) => s[0]);
    expect(stops[0]).toBe(0);
    expect(stops.at(-1)).toBe(1);
    for (let i = 1; i < stops.length; i += 1) expect(Number(stops[i])).toBeGreaterThan(Number(stops[i - 1]));
    const names = StyleTokens.depth.map((d) => d.layer);
    expect(names.indexOf('far')).toBeLessThan(names.indexOf('near'));
    expect(names.indexOf('near')).toBeLessThan(names.indexOf('play'));
    expect(names.indexOf('play')).toBeLessThan(names.indexOf('fore'));
  });

  it('four slot colours, distinct from each other, the danger red and the shard gold (ΔE2000 ≥ 20)', () => {
    const slots = [0, 1, 2, 3].map((i) => cssHex(slotColor(i)));
    expect(new Set(slots).size).toBe(4);
    for (let i = 0; i < 4; i += 1) {
      for (let j = i + 1; j < 4; j += 1)
        expect(perceivedDelta(slots[i] ?? '', slots[j] ?? '', null)).toBeGreaterThanOrEqual(20);
      expect(perceivedDelta(slots[i] ?? '', DEFAULT_SEMANTIC.danger, null)).toBeGreaterThanOrEqual(20);
      expect(perceivedDelta(slots[i] ?? '', DEFAULT_SEMANTIC.currencyShard, null)).toBeGreaterThanOrEqual(20);
    }
  });

  it('walkable tops are lighter than rock faces (Art Bible §7.4)', () => {
    const lum = (c: number): number =>
      ((c >> 16) & 255) * 0.2126 + ((c >> 8) & 255) * 0.7152 + (c & 255) * 0.0722;
    expect(lum(Palette.rockTop)).toBeGreaterThan(lum(Palette.rockMid));
    expect(lum(Palette.rockMid)).toBeGreaterThan(lum(Palette.rockDark));
  });
});
