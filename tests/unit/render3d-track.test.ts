import { describe, expect, it } from 'vitest';
import arenaDressing from '../../content/dressing/test_arena.json';
import { SET_DEFAULTS } from '../../src/render3d/SetBuilder';
import {
  M_PER_U,
  STRAIGHT,
  Track,
  trackIssues,
  trackOfDressing,
  U_PER_M,
  type TrackDef,
  type Vec3Out,
} from '../../src/render3d/Track';

/** Step 5R1 (docs/RENDER_3D_PLAN.md §3): the play line bent through 3D space. */

const BEND: TrackDef = { bends: [{ fromU: 1000, lengthU: 1580, turnDeg: 60 }] };
const out = (): Vec3Out => ({ x: 0, y: 0, z: 0 });

describe('the track', () => {
  it('is a straight line along +x by default: depth toward the camera is +z, heights from the level bottom', () => {
    const t = new Track(STRAIGHT, 1792);
    const f = t.frameAt(790);
    expect(f.x).toBeCloseTo(10, 9);
    expect(f.z).toBeCloseTo(0, 9);
    expect(f.heading).toBe(0);
    const p = t.toWorld(790, 1792 - 158, 2.5, out());
    expect(p).toEqual({ x: expect.closeTo(10, 9) as number, y: expect.closeTo(2, 9) as number, z: 2.5 });
    expect(t.heightM(1792)).toBe(0);
    expect(t.yU(t.heightM(300))).toBeCloseTo(300, 9);
    expect(U_PER_M * M_PER_U).toBeCloseTo(1, 12);
  });

  it('bends as a circular arc: continuous, the right length, and turning away from the camera', () => {
    const t = new Track(BEND, 1000);
    const turn = Math.PI / 3;
    const eps = 1e-6;
    for (const x of [1000, 2580]) {
      const a = t.frameAt(x - eps);
      const b = t.frameAt(x + eps);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6);
      expect(Math.abs(a.heading - b.heading)).toBeLessThan(1e-6);
    }
    expect(t.frameAt(5000).heading).toBeCloseTo(turn, 12);
    // Walking the line in small steps covers the same distance as the play line (the arc is not stretched).
    let walked = 0;
    let prev = t.frameAt(0);
    for (let x = 10; x <= 4000; x += 10) {
      const f = t.frameAt(x);
      walked += Math.hypot(f.x - prev.x, f.z - prev.z);
      prev = { ...f };
    }
    expect(walked).toBeCloseTo(4000 * M_PER_U, 3);
    // After the bend the line runs into the depth (-z), away from the camera's side (+z).
    const end = t.frameAt(4000);
    const bendEnd = t.frameAt(2580);
    expect(end.z).toBeLessThan(bendEnd.z);
    expect((bendEnd.z - end.z) / Math.hypot(end.x - bendEnd.x, end.z - bendEnd.z)).toBeCloseTo(
      Math.sin(turn),
      9,
    );
    // Depth stays perpendicular to the line: toward the camera is the line's left-hand normal.
    const p = t.toWorld(1800, 0, 3, out());
    const f = t.frameAt(1800);
    expect((p.x - f.x) * Math.cos(f.heading) - (p.z - f.z) * Math.sin(f.heading)).toBeCloseTo(0, 9);
    expect(Math.hypot(p.x - f.x, p.z - f.z)).toBeCloseTo(3, 9);
    // Before the start the first straight runs on backwards.
    expect(t.frameAt(-790).x).toBeCloseTo(-10, 9);
  });

  it('cuts strips inside bends every few degrees and nowhere on straights', () => {
    const t = new Track(BEND, 1000);
    expect(t.cutsBetween(0, 900, 3)).toEqual([]);
    const cuts = t.cutsBetween(0, 4000, 3);
    expect(cuts).toHaveLength(21); // 60° in 3° steps: both ends and the 19 between
    expect(cuts[0]).toBe(1000);
    expect(cuts.at(-1)).toBe(2580);
    const inside = t.cutsBetween(1200, 1400, 3);
    expect(inside.every((x) => x > 1200 && x < 1400)).toBe(true);
    expect(new Track(STRAIGHT, 100).cutsBetween(-1e6, 1e6, 3)).toEqual([]);
    expect(t.minRadius.away).toBeCloseTo((1580 * M_PER_U) / (Math.PI / 3), 9);
    expect(t.minRadius.toward).toBe(Number.POSITIVE_INFINITY);
  });

  it('refuses bad bends', () => {
    expect(trackIssues(STRAIGHT)).toEqual([]);
    expect(trackIssues(BEND)).toEqual([]);
    expect(trackIssues({ bends: [{ fromU: 0, lengthU: 0, turnDeg: 30 }] })).toHaveLength(1);
    expect(trackIssues({ bends: [{ fromU: 0, lengthU: 100, turnDeg: 0 }] })).toHaveLength(1);
    expect(trackIssues({ bends: [{ fromU: 0, lengthU: 100, turnDeg: 180 }] })).toHaveLength(1);
    expect(
      trackIssues({
        bends: [
          { fromU: 0, lengthU: 500, turnDeg: 30 },
          { fromU: 400, lengthU: 500, turnDeg: -30 },
        ],
      }),
    ).toHaveLength(1);
    expect(() => new Track({ bends: [{ fromU: 0, lengthU: -1, turnDeg: 30 }] }, 100)).toThrow(/bad track/);
  });

  it("reads the gym's bend from its dressing; a dressing without one is straight, an invalid one straight with the reason", () => {
    const gym = trackOfDressing(arenaDressing);
    expect(gym.error).toBeNull();
    expect(gym.track.bends).toEqual([{ fromU: 1792, lengthU: 1280, turnDeg: 45 }]);
    expect(trackOfDressing({ crystals: [] })).toEqual({ track: STRAIGHT, error: null });
    const bad = trackOfDressing({ track: { bends: [{ fromU: 0, lengthU: 10, turnDeg: 400 }] } });
    expect(bad.track).toBe(STRAIGHT);
    expect(bad.error).toMatch(/turnDeg/);
    expect(trackOfDressing({ track: { bends: 'no' } }).error).not.toBeNull();
  });

  it("keeps the gym's set from folding: everything behind the line sits well inside the bend's radius", () => {
    const { track } = trackOfDressing(arenaDressing);
    const radius = new Track(track, 1792).minRadius.away;
    expect(radius).toBeGreaterThan(18);
    for (const depth of [SET_DEFAULTS.deep.back, SET_DEFAULTS.wallDepth, SET_DEFAULTS.pillarDepth - 0.7]) {
      expect(-depth).toBeLessThan(radius - 5);
    }
  });
});
