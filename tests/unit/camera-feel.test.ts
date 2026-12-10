import { describe, expect, it } from 'vitest';
import { GameConfig } from '../../src/core/GameConfig';
import {
  CameraFollow,
  criticalStep,
  dampedStep,
  driftWave,
  FEEL,
  FOLLOW_LEAD_S,
  followLeadS,
  joltVelocity,
  landingJolt,
  type FollowSubject,
  type SpringAxis,
} from '../../src/render/fx/CameraFeel';
import { BIG_LANDING_U } from '../../src/render/fx/FxMath';

/** GAME_DESIGN §3.3 (v3.3): the handheld feel, built in Step 4d. */

const DT_S = 1 / 60;
const VIEW = { w: 1477, h: 831 }; // the 1080 u view at 1.3×, 16:9

function kes(over: Partial<FollowSubject> = {}): FollowSubject {
  return { x: 1000, y: 2000, vx: 0, vy: 0, heightU: GameConfig.player.colliderU.height, ...over };
}

describe('spring steps', () => {
  it('the critically damped step is exact, so one long frame lands where many short ones do', () => {
    const a: SpringAxis = { x: 0, v: 300 };
    const b: SpringAxis = { x: 0, v: 300 };
    criticalStep(a, 500, 6, 1);
    for (let i = 0; i < 600; i += 1) criticalStep(b, 500, 6, 1 / 600);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.v).toBeCloseTo(b.v, 6);
  });

  it('stays stable at any frame time (CI renders a few frames a second)', () => {
    const a: SpringAxis = { x: 0, v: 0 };
    criticalStep(a, 500, 10, 10);
    expect(a.x).toBeCloseTo(500, 6);
    expect(Math.abs(a.v)).toBeLessThan(1e-6);
    criticalStep(a, 900, 10, 0);
    expect(a.x).toBeCloseTo(500, 6); // a paused frame changes nothing
  });

  it('from rest it eases toward a target and never passes it', () => {
    const a: SpringAxis = { x: 0, v: 0 };
    let last = 0;
    for (let i = 0; i < 120; i += 1) {
      criticalStep(a, 100, FEEL.followOmegaX, DT_S);
      expect(a.x).toBeGreaterThanOrEqual(last);
      expect(a.x).toBeLessThanOrEqual(100);
      last = a.x;
    }
    expect(a.x).toBeCloseTo(100, 1);
  });

  it('the underdamped step is exact too', () => {
    const a: SpringAxis = { x: 0, v: 400 };
    const b: SpringAxis = { x: 0, v: 400 };
    dampedStep(a, FEEL.joltOmega, FEEL.joltDamping, 0.3);
    for (let i = 0; i < 300; i += 1) dampedStep(b, FEEL.joltOmega, FEEL.joltDamping, 0.001);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.v).toBeCloseTo(b.v, 4);
  });

  it('the lead is the whole running lag across (a heavy lens) and half of it on the height', () => {
    expect(FEEL.velocityLeadX).toBe(1);
    expect(FEEL.velocityLeadY).toBeLessThanOrEqual(0.5); // more would run past a landing
    expect(FOLLOW_LEAD_S.x).toBeCloseTo(2 / FEEL.followOmegaX, 9);
    expect(FOLLOW_LEAD_S.y).toBeCloseTo(1 / FEEL.followOmegaY, 9);
    expect(followLeadS(FEEL.fallOmegaY)).toBeLessThan(FOLLOW_LEAD_S.y);
  });
});

describe('the landing jolt', () => {
  it('swings out to the asked depth, then settles in about a quarter of a second', () => {
    const peak = 12;
    const a: SpringAxis = { x: 0, v: joltVelocity(peak, FEEL.joltOmega, FEEL.joltDamping) };
    let max = 0;
    let t = 0;
    for (; t < 0.25; t += 0.001) {
      dampedStep(a, FEEL.joltOmega, FEEL.joltDamping, 0.001);
      max = Math.max(max, a.x);
    }
    expect(max).toBeCloseTo(peak, 1);
    for (; t < 0.5; t += 0.001) dampedStep(a, FEEL.joltOmega, FEEL.joltDamping, 0.001);
    expect(Math.abs(a.x)).toBeLessThan(0.03 * peak);
  });

  it('a hop has none; a big landing a little; a hard landing the most, never more', () => {
    const hardFallU = GameConfig.player.hardLanding.fromTiles * GameConfig.world.tileSizeU;
    expect(landingJolt(40, false)).toBe(0);
    expect(landingJolt(BIG_LANDING_U, false)).toBe(0);
    const big = landingJolt(BIG_LANDING_U + 1, false);
    expect(big).toBeGreaterThan(FEEL.joltBigLanding);
    expect(big - FEEL.joltBigLanding).toBeLessThan(1e-4);
    expect(landingJolt(200, false)).toBeGreaterThan(landingJolt(150, false));
    expect(landingJolt(hardFallU, false)).toBeCloseTo(FEEL.joltHardLanding, 9);
    expect(landingJolt(5000, false)).toBeCloseTo(FEEL.joltHardLanding, 9);
    expect(landingJolt(0, true)).toBe(FEEL.joltHardLanding);
    // A few pixels: about 12 px at 1080 px for the hardest landing.
    expect(FEEL.joltHardLanding * 1080).toBeLessThan(13);
  });
});

describe('the handheld drift', () => {
  it('wanders a few pixels over 4–8 s on each axis, never still and never repeating quickly', () => {
    for (const axis of ['x', 'y'] as const) {
      let lo = 1;
      let hi = -1;
      let maxStep = 0;
      let prev = driftWave(axis, 0);
      for (let t = DT_S; t < 8; t += DT_S) {
        const w = driftWave(axis, t);
        expect(Math.abs(w)).toBeLessThanOrEqual(1);
        lo = Math.min(lo, w);
        hi = Math.max(hi, w);
        maxStep = Math.max(maxStep, Math.abs(w - prev));
        prev = w;
      }
      expect(hi - lo).toBeGreaterThan(1); // it covers most of its range within 8 s
      expect(maxStep).toBeLessThan(0.02); // slow: under 2% of its range per frame
    }
    for (const p of [...FEEL.driftPeriodsX, ...FEEL.driftPeriodsY]) {
      expect(p).toBeGreaterThanOrEqual(4);
      expect(p).toBeLessThanOrEqual(8);
    }
    // A few pixels on a 1080 px screen.
    expect(FEEL.driftX * 1080).toBeGreaterThan(3);
    expect(FEEL.driftX * 1080).toBeLessThan(6);
    expect(FEEL.driftY * 1080).toBeLessThan(FEEL.driftX * 1080);
  });
});

describe('the soft follow', () => {
  it('starts a moment late, keeps pace at a run, and carries a little past when he stops (a heavy lens)', () => {
    const follow = new CameraFollow();
    follow.snap(1000, 1800);
    let x = 1000;
    const xs: number[] = [];
    for (let i = 0; i < 300; i += 1) {
      const vx = i < 120 ? 330 : 0;
      x += vx * DT_S;
      follow.update({ x: x + vx * FOLLOW_LEAD_S.x, y: 1800 }, kes({ x, vx }), VIEW, null, DT_S * 1000);
      xs.push(follow.x);
    }
    expect((xs[2] ?? 0) - 1000).toBeLessThan(330 * DT_S * 2); // a moment late
    // Running, leading by the whole lag holds the framing: the view keeps pace with him.
    expect(Math.abs(x - (xs[119] ?? 0))).toBeLessThan(0.01 * VIEW.w);
    // Stopping, its momentum carries it on a little (v/(ωe), about 20 u from a run), then it settles back.
    const peak = Math.max(...xs.slice(120));
    expect(peak - x).toBeGreaterThan(10);
    expect(peak - x).toBeLessThan(0.02 * VIEW.w);
    expect(xs[xs.length - 1] ?? 0).toBeCloseTo(x, 1);
  });

  it('a height that stops dead (a landing) is never run past', () => {
    const follow = new CameraFollow();
    follow.snap(1000, 1800);
    let y = 2000;
    let vy = 0;
    let landed = false;
    for (let i = 0; i < 180; i += 1) {
      if (!landed) {
        vy += 3250 * DT_S;
        y += vy * DT_S;
        if (y >= 2448) {
          y = 2448;
          vy = 0;
          landed = true;
        }
      }
      // Leading by a full lag would overshoot a plain spring when he lands.
      const target = { x: 1000, y: y - 200 + vy * (2 / FEEL.followOmegaY) };
      follow.update(target, kes({ y, vy }), VIEW, null, DT_S * 1000);
      if (landed) expect(follow.y).toBeLessThanOrEqual(2448 - 200 + 1e-6);
    }
    expect(follow.y).toBeCloseTo(2248, 1);
  });

  it('keeps Kes inside the frame whatever the springs do', () => {
    const follow = new CameraFollow();
    follow.snap(0, 0);
    const far = kes({ x: 3000, y: 2000, vx: 900, vy: 1500 });
    follow.update({ x: 0, y: 0 }, far, VIEW, null, DT_S * 1000);
    // His body stays between 20% and 80% across, his feet above 90% down and his head below 10%.
    expect(far.x - (follow.x - VIEW.w / 2)).toBeLessThanOrEqual(FEEL.keepRight * VIEW.w + 1e-6);
    expect(far.y - (follow.y - VIEW.h / 2)).toBeLessThanOrEqual(FEEL.keepBottom * VIEW.h + 1e-6);
    const above = kes({ x: 1000, y: -3000 });
    follow.update({ x: 1000, y: 3000 }, above, VIEW, null, DT_S * 1000);
    expect(above.x - (follow.x - VIEW.w / 2)).toBeGreaterThanOrEqual(FEEL.keepLeft * VIEW.w - 1e-6);
    expect(above.y - above.heightU - (follow.y - VIEW.h / 2)).toBeGreaterThanOrEqual(
      FEEL.keepTop * VIEW.h - 1e-6,
    );
  });

  it('a view too short for the safe box keeps the feet', () => {
    const follow = new CameraFollow();
    follow.snap(1000, 0);
    const tiny = { w: 400, h: 100 };
    follow.update({ x: 1000, y: 0 }, kes(), tiny, null, DT_S * 1000);
    expect(2000 - (follow.y - tiny.h / 2)).toBeLessThanOrEqual(FEEL.keepBottom * tiny.h + 1e-6);
  });

  it('stays inside the level', () => {
    const follow = new CameraFollow();
    const bounds = { x: 0, y: 0, w: 4000, h: 2400 };
    follow.snap(100, 2350);
    follow.update({ x: 100, y: 2350 }, kes({ x: 300, y: 2300 }), VIEW, bounds, DT_S * 1000);
    expect(follow.x - VIEW.w / 2).toBeGreaterThanOrEqual(-1e-6);
    expect(follow.y + VIEW.h / 2).toBeLessThanOrEqual(2400 + 1e-6);
  });

  it('a paused frame (dt 0) changes nothing', () => {
    const follow = new CameraFollow();
    follow.snap(500, 600);
    follow.update({ x: 5000, y: 6000 }, kes({ x: 5000, y: 6000 }), VIEW, null, 0);
    expect(follow.x).toBe(500);
    expect(follow.y).toBe(600);
  });
});
