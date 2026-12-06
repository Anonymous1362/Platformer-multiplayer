import { describe, expect, it } from 'vitest';
import dressingJson from '../../content/dressing/test_arena.json';
import { parseDressing } from '../../src/render/world/Dressing';
import {
  BEACON,
  beaconLevel,
  BACKDROP_LAYERS,
  copiesFor,
  dollyOf,
  dollyScale,
  FLARE,
  FRAMED_VIEW_H_U,
  FRONT_FACTOR,
  flareDurationS,
  flareGain,
  flickerLevel,
  GRADE_MATRIX,
  type gradeMatrix,
  lookFor,
  MIST_SHEETS,
  TIER_LOOK,
  wrapStart,
} from '../../src/render/world/LookB';
import { StyleTokens } from '../../src/theme/ThemePalette';

/** Look B in the engine (Art Bible §4, §8, §10), from the shared style tokens. */

/** studio/comp.py `grade`, transcribed: the reference the colour matrix must reproduce. */
function gradeRef(rgb: readonly number[], g: Parameters<typeof gradeMatrix>[0]): number[] {
  const e = 2 ** g.exposure;
  const p = g.pivot ?? 0.42;
  const c = rgb.map((v) => (v * e - p) * g.contrast + p);
  const y = 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
  const s = c.map((v) => y + (v - y) * g.saturation);
  return s.map((v, i) => v * (g.gain[i] ?? 1) + (g.lift[i] ?? 0) * (1 - v));
}

function apply(m: readonly number[], rgb: readonly number[]): number[] {
  return [0, 1, 2].map(
    (r) =>
      (m[r * 5] ?? 0) * (rgb[0] ?? 0) +
      (m[r * 5 + 1] ?? 0) * (rgb[1] ?? 0) +
      (m[r * 5 + 2] ?? 0) * (rgb[2] ?? 0) +
      (m[r * 5 + 4] ?? 0),
  );
}

describe('look B layers', () => {
  it('back to front, each slower than the play plane, matching the craft-pass depth table', () => {
    const factors = BACKDROP_LAYERS.map((l) => l.factor);
    for (let i = 1; i < factors.length; i += 1) expect(factors[i]).toBeGreaterThan(factors[i - 1] ?? 0);
    for (const l of BACKDROP_LAYERS) {
      expect(l.factor).toBeLessThan(1);
      expect(StyleTokens.depth.find((d) => d.layer === l.name)?.factor).toBe(l.factor);
    }
  });

  it('Battery keeps three depth layers in all (sky plus two scenery layers; spec 9.3)', () => {
    expect(BACKDROP_LAYERS.filter((l) => l.battery)).toHaveLength(2);
  });

  it('a mist sheet lies in front of every scenery layer', () => {
    for (const l of BACKDROP_LAYERS)
      expect(
        MIST_SHEETS.some((m) => m.after === l.name),
        l.name,
      ).toBe(true);
  });

  it('wrapping: the first copy starts in [−period, 0] and enough copies cover any view', () => {
    for (const scroll of [0, 1, 517, 3839, 3840, 99999, -250]) {
      const s = wrapStart(scroll, 0.22, 3840);
      expect(s).toBeLessThanOrEqual(0);
      expect(s).toBeGreaterThan(-3840);
      expect(s + copiesFor(2600, 3840) * 3840).toBeGreaterThanOrEqual(2600);
    }
    // Moving right by one period of parallax shift lands on the same offset.
    expect(wrapStart(1000, 0.5, 3840)).toBeCloseTo(wrapStart(1000 + 7680, 0.5, 3840));
  });
});

describe('the camera distance as a dolly (Step 4d)', () => {
  it('the framed view (k = 1) and the play plane keep their size', () => {
    for (const f of [0, 0.06, 0.22, 0.45, 1, FRONT_FACTOR]) expect(dollyScale(f, 1)).toBeCloseTo(1, 12);
    for (const k of [1.3, 1.6, 2]) expect(dollyScale(1, k)).toBeCloseTo(1, 12);
  });

  it('the sky keeps its size on screen; nearer layers grow more; the foreground grows most', () => {
    for (const k of [1.3, 1.6, 2]) {
      expect(dollyScale(0, k) * k).toBeCloseTo(1, 12); // drawn 1/k in world units under a k× zoom
      const onScreen = (f: number): number => dollyScale(f, k) * k;
      expect(onScreen(0.12)).toBeGreaterThan(onScreen(0));
      expect(onScreen(0.45)).toBeGreaterThan(onScreen(0.22));
      expect(onScreen(1)).toBeCloseTo(k, 12);
      expect(onScreen(FRONT_FACTOR)).toBeGreaterThan(k);
    }
  });

  it('matches a pinhole camera moved k times closer to the play plane', () => {
    // A layer at parallax f sits (1 − f)/f camera distances behind the play plane.
    const D = 1000;
    for (const f of [0.06, 0.22, 0.45]) {
      const depth = (D * (1 - f)) / f;
      for (const k of [1.3, 2]) {
        const before = 1 / (D + depth);
        const after = 1 / (D / k + depth);
        expect(dollyScale(f, k) * k).toBeCloseTo(after / before, 9);
        // Its parallax factor relative to the play plane: D' / (D' + depth).
        expect(f * dollyScale(f, k)).toBeCloseTo(D / k / (D / k + depth), 9);
      }
    }
  });

  it('a layer that would reach the camera is held just in front of it', () => {
    expect(Number.isFinite(dollyScale(3, 2))).toBe(true);
    expect(dollyScale(3, 2)).toBeCloseTo(20, 9);
  });

  it('reads the dolly from the view height', () => {
    expect(FRAMED_VIEW_H_U).toBe(1080);
    expect(dollyOf(1080)).toBe(1);
    expect(dollyOf(540)).toBe(2);
    expect(dollyOf(1080 / 1.3)).toBeCloseTo(1.3, 12);
    expect(dollyOf(0)).toBe(1);
  });
});

describe('look B post chain', () => {
  it('the colour matrix reproduces the lookdev grade (studio comp.grade)', () => {
    const g = { ...StyleTokens.grade, exposure: StyleTokens.dark.exposure };
    for (const rgb of [
      [0, 0, 0],
      [1, 1, 1],
      [0.2, 0.4, 0.6],
      [0.9, 0.3, 0.1],
      [0.05, 0.08, 0.11],
    ]) {
      const want = gradeRef(rgb, g);
      const got = apply(GRADE_MATRIX, rgb);
      for (let i = 0; i < 3; i += 1) expect(got[i]).toBeCloseTo(want[i] ?? 0, 6);
    }
  });

  it('each tier draws less than the one above; Post effects Off removes every filter', () => {
    expect(TIER_LOOK.battery.shafts).toBeLessThan(TIER_LOOK.balanced.shafts);
    expect(TIER_LOOK.balanced.shafts).toBeLessThanOrEqual(TIER_LOOK.high.shafts);
    expect(TIER_LOOK.battery.bloom || TIER_LOOK.battery.grade || TIER_LOOK.battery.rim).toBe(false);
    expect(TIER_LOOK.high.farMotes).toBe(StyleTokens.motes.count);
    const off = lookFor('high', false);
    expect([off.bloom, off.grade, off.rim]).toEqual([false, false, false]);
    expect(lookFor('balanced', null)).toEqual(TIER_LOOK.balanced);
  });
});

describe('crystal flicker and flares (Art Bible §8)', () => {
  it('flicker stays within ±25% of each crystal’s own level', () => {
    const p = { base: 0.8, periodA: 3.7, periodB: 8.1, phaseA: 1, phaseB: 2 };
    for (let t = 0; t < 60; t += 0.05) {
      const v = flickerLevel(p, t);
      expect(v).toBeGreaterThanOrEqual(0.8 * 0.75 - 1e-9);
      expect(v).toBeLessThanOrEqual(0.8 * 1.25 + 1e-9);
    }
  });

  it('a flare peaks at ×2.4 after 0.25 s and has decayed by 1.75 s', () => {
    expect(flareGain(-1)).toBe(1);
    expect(flareGain(0)).toBe(1);
    expect(flareGain(FLARE.riseS)).toBeCloseTo(2.4);
    expect(flareGain(1)).toBeGreaterThan(1);
    expect(flareGain(flareDurationS())).toBe(1);
    expect(FLARE.minGapS).toBe(40);
    expect(FLARE.maxGapS).toBe(120);
  });
});

describe('level dressing (render-only)', () => {
  it('the test arena dressing parses', () => {
    const { dressing, error } = parseDressing(dressingJson);
    expect(error).toBeNull();
    expect(dressing.level).toBe('test_arena');
    expect(dressing.crystals.length).toBeGreaterThanOrEqual(6);
    // Neighbours never share a glow level (Art Bible §5).
    const glows = dressing.crystals.map((c) => c.glow);
    expect(new Set(glows).size).toBe(glows.length);
  });

  it('a broken dressing file draws nothing and says why', () => {
    const { dressing, error } = parseDressing({
      schemaVersion: 1,
      level: 'x',
      crystals: [{ x: 1 }],
      front: [],
    });
    expect(dressing.crystals).toEqual([]);
    expect(error).toContain('crystals');
  });
});

describe('the rusted amber beacons (Art Bible v2, Step 4d)', () => {
  const slow = { periodS: 2, phaseS: 0, stutterEvery: 3 };

  it('flash briefly, then sit at a dim idle glow until the next flash', () => {
    expect(beaconLevel(slow, 0.1)).toBeGreaterThan(0.95);
    expect(beaconLevel(slow, 1.0)).toBeCloseTo(BEACON.idle, 9);
    expect(beaconLevel(slow, 2.1)).toBeGreaterThan(0.95); // the next period
    for (let t = 0; t < 20; t += 0.01) {
      const v = beaconLevel(slow, t);
      expect(v).toBeGreaterThanOrEqual(BEACON.idle - 1e-9);
      expect(v).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('now and then a weaker second flash follows: a stutter, every few flashes', () => {
    const stutterAt = BEACON.stutterDelayS + BEACON.stutterS / 2;
    expect(beaconLevel(slow, stutterAt)).toBeGreaterThan(0.5); // flash 0 stutters
    expect(beaconLevel(slow, 2 + stutterAt)).toBeCloseTo(BEACON.idle, 9); // flash 1 does not
    expect(beaconLevel(slow, 6 + stutterAt)).toBeGreaterThan(0.5); // flash 3 does
    expect(beaconLevel(slow, stutterAt)).toBeLessThan(beaconLevel(slow, BEACON.flashS / 2));
  });

  it('two beacons with their own clocks are not in step', () => {
    const other = { periodS: 2.37, phaseS: 0.9, stutterEvery: 4 };
    let together = 0;
    let flashes = 0;
    for (let t = 0; t < 60; t += 0.02) {
      const a = beaconLevel(slow, t) > 0.5;
      const b = beaconLevel(other, t) > 0.5;
      if (a) flashes += 1;
      if (a && b) together += 1;
    }
    expect(flashes).toBeGreaterThan(0);
    expect(together / flashes).toBeLessThan(0.2);
    expect(BEACON.minPeriodS).toBeGreaterThan(1);
    expect(BEACON.steady).toBeGreaterThan(BEACON.idle);
  });
});
