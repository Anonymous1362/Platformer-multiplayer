import { describe, expect, it } from 'vitest';
import type { LevelZone } from '../../src/core/level/LevelTypes';
import { FEEL, FOLLOW_LEAD_S, followLeadS } from '../../src/render/fx/CameraFeel';
import {
  CameraFraming,
  DEFAULT_CAMERA_STYLE,
  FRAMING,
  type CameraStyle,
  levelFloorProbe,
  type FramingSubject,
  type FramingTarget,
  type FramingView,
} from '../../src/render/fx/CameraFraming';
import { makeLevel } from '../fixtures/levels';

/** GAME_DESIGN §3.3: framing, the jump band, fall look-ahead, threat framing and camera zones. */

const VIEW: FramingView = { w: 1920, h: 1080 };
const FRAME_MS = 1000 / 60;
/** The framing as built before the camera test: the whole 1080 u view, 60% of it ahead of Kes. */
const AT_1: CameraStyle = { distance: 1, ahead: 0.6 };
/** The lead ahead of Kes at AT_1: 10% of the view's width from its centre. */
const LEAD_1 = (AT_1.ahead - 0.5) * VIEW.w;

function kes(over: Partial<FramingSubject> = {}): FramingSubject {
  return { x: 1000, y: 2000, vx: 0, vy: 0, facing: 1, supported: true, ...over };
}

function settle(
  f: CameraFraming,
  subject: FramingSubject,
  frames = 600,
  threats: { x: number; y: number }[] = [],
  style: CameraStyle = AT_1,
) {
  let t = f.update(subject, VIEW, threats, FRAME_MS, style);
  for (let i = 1; i < frames; i += 1) t = f.update(subject, VIEW, threats, FRAME_MS, style);
  return t;
}

function zone(
  type: LevelZone['type'],
  x: number,
  y: number,
  w: number,
  h: number,
  zoom: number | null = null,
): LevelZone {
  return { id: `${type}_${String(x)}`, type, x, y, w, h, zoom };
}

describe('camera framing', () => {
  it('puts Kes 40% across from the side behind him and his feet 70% down', () => {
    const f = new CameraFraming([]);
    const t = f.reset(kes(), VIEW, AT_1);
    expect(t.x - VIEW.w / 2).toBeCloseTo(1000 - 0.4 * VIEW.w, 6); // left edge of the view
    expect(t.y - VIEW.h / 2).toBeCloseTo(2000 - 0.7 * VIEW.h, 6); // top edge of the view
    expect(t.zoom).toBe(1);
    const left = settle(f, kes({ facing: -1 }));
    expect(left.x + VIEW.w / 2).toBeCloseTo(1000 + 0.4 * VIEW.w, 3); // right edge, now behind him
  });

  it('turning glides the lead across in 0.8 s, eased in and out', () => {
    const f = new CameraFraming([]);
    const start = f.reset(kes(), VIEW, AT_1);
    const swing = 2 * LEAD_1;
    const next = f.update(kes({ facing: -1 }), VIEW, [], FRAME_MS, AT_1);
    expect(start.x - next.x).toBeLessThan(0.01 * swing); // eased in: barely moving at first
    const half = settle(f, kes({ facing: -1 }), 23); // 24 frames: 0.4 s
    expect(start.x - half.x).toBeCloseTo(swing / 2, 3);
    const done = settle(f, kes({ facing: -1 }), 24); // 48 frames: 0.8 s
    expect(start.x - done.x).toBeCloseTo(swing, 3);
  });

  it('holds its height through an ordinary jump, and follows once the feet leave the band', () => {
    const f = new CameraFraming([]);
    const ground = f.reset(kes(), VIEW, AT_1);
    const jump = f.update(kes({ y: 2000 - 72, vy: -300, supported: false }), VIEW, [], FRAME_MS, AT_1);
    expect(jump.y).toBeCloseTo(ground.y, 6);
    const high = f.update(kes({ y: 2000 - 400, vy: -300, supported: false }), VIEW, [], FRAME_MS, AT_1);
    expect(high.y).toBeCloseTo(ground.y - (400 - FRAMING.jumpBandFraction * VIEW.h), 6);
  });

  it('a long fall looks ahead downward; a short hop does not', () => {
    // Below the ground he left, the height also leads with his fall speed, like the soft follow's x, and
    // its follow stiffens with the speed (Step 4d), so the landing stays in sight.
    const f = new CameraFraming([]);
    f.reset(kes(), VIEW, AT_1);
    const hop = settle(f, kes({ y: 2010, vy: 600, supported: false }), 60);
    const g = new CameraFraming([]);
    g.reset(kes(), VIEW, AT_1);
    const fall = settle(g, kes({ y: 2010, vy: 2100, supported: false }), 120);
    expect(hop.omegaY).toBeGreaterThan(FEEL.followOmegaY);
    expect(hop.omegaY).toBeLessThan(FEEL.fallOmegaY);
    expect(fall.omegaY).toBeCloseTo(FEEL.fallOmegaY, 3);
    const hopLead = 600 * followLeadS(hop.omegaY);
    expect(hop.y).toBeCloseTo(2010 - FRAMING.feetFraction * VIEW.h + hopLead, 3);
    expect(fall.y - hop.y).toBeCloseTo(
      FRAMING.fallLookFraction * VIEW.h + 2100 * followLeadS(fall.omegaY) - hopLead,
      0,
    );
  });

  it('after a fall the stiffer follow lets go slowly, and only once he has landed', () => {
    const f = new CameraFraming([]);
    f.reset(kes(), VIEW, AT_1);
    settle(f, kes({ y: 2400, vy: 1800, supported: false }), 60);
    const landed = f.update(kes({ y: 2448 }), VIEW, [], FRAME_MS, AT_1);
    expect(landed.omegaY).toBeGreaterThan(FEEL.fallOmegaY - 1);
    expect(settle(f, kes({ y: 2448 }), 240).omegaY).toBeCloseTo(FEEL.followOmegaY, 2);
  });

  it('a creature pulls the frame toward the midpoint between it and Kes, capped', () => {
    const fresh = (): CameraFraming => {
      const f = new CameraFraming([]);
      f.reset(kes(), VIEW, AT_1);
      return f;
    };
    const calm = new CameraFraming([]).reset(kes(), VIEW, AT_1);
    // One that has not seen him pulls a share of the way; one chasing him all the way to the midpoint.
    const unaware = settle(fresh(), kes(), 600, [{ x: 1300, y: 2000 }]);
    expect(unaware.x - calm.x).toBeCloseTo(300 * 0.5 * FRAMING.threatUnawarePull, 3);
    expect(unaware.zoom).toBe(1);
    const far = settle(fresh(), kes(), 600, [{ x: 1000 + 0.74 * VIEW.w, y: 2000 }]);
    expect(far.x - calm.x).toBeCloseTo(FRAMING.threatMaxFraction * VIEW.w, 3);
    const out = settle(fresh(), kes(), 600, [{ x: 1000 + 0.8 * VIEW.w, y: 2000 }]);
    expect(out.x).toBeCloseTo(calm.x, 3);
  });

  it('a chase pulls the frame back (1.6× to about 1.35×) so the pursuer stays in view, then eases in again', () => {
    const style: CameraStyle = { distance: 1.6, ahead: 0.6 };
    const f = new CameraFraming([]);
    f.reset(kes(), VIEW, style);
    const pursuer = [
      { x: 1300, y: 2000, chasing: false },
      { x: 700, y: 2000, chasing: true },
    ];
    const first = f.update(kes(), VIEW, pursuer, FRAME_MS, style);
    expect(first.zoom).toBeLessThan(1.6);
    expect(first.zoom).toBeGreaterThan(1.6 * 0.99); // eased, never a jump
    const chased = settle(f, kes(), 600, pursuer, style);
    expect(chased.zoom).toBeCloseTo(1.6 * FRAMING.chaseZoom, 6);
    expect(1.6 * FRAMING.chaseZoom).toBeCloseTo(1.35, 1);
    // The chasing one wins the framing even though the other is as near: the frame pulls behind him.
    const calm = new CameraFraming([]).reset(kes(), VIEW, style);
    expect(chased.x).toBeLessThan(calm.x);
    expect(settle(f, kes(), 600, [], style).zoom).toBeCloseTo(1.6, 6);
  });

  it('a lock zone holds its centre; leaving it eases back to the free framing', () => {
    const lock = zone('camera_lock', 800, 1500, 1000, 800);
    const f = new CameraFraming([lock]);
    const inside = settle(f, kes(), 600);
    expect(inside.x).toBeCloseTo(1300, 3);
    expect(inside.y).toBeCloseTo(1900, 3);
    const out = kes({ x: 2500 });
    const first = f.update(out, VIEW, [], FRAME_MS, AT_1);
    expect(Math.abs(first.x - 1300)).toBeLessThan(Math.abs(first.x - (2500 + LEAD_1)));
    const settled = settle(f, out, 600);
    // Standing still, the frame rests at the deadzone's edge nearest where it was.
    expect(settled.x).toBeCloseTo(2500 - FRAMING.deadzoneFraction * VIEW.w + LEAD_1, 1);
  });

  it('a rail holds the view on its centre line while following along it', () => {
    const rail = zone('camera_rail', 0, 1600, 4000, 600);
    const f = new CameraFraming([rail]);
    const a = settle(f, kes({ x: 1000 }));
    const b = settle(f, kes({ x: 3000 }));
    expect(a.y).toBeCloseTo(1900, 3);
    expect(b.y).toBeCloseTo(1900, 3);
    expect(b.x - a.x).toBeCloseTo(2000, 1);
  });

  it('a zoom zone eases the zoom; the framing widens with it', () => {
    const wide = zone('camera_zoom', 0, 0, 5000, 5000, 0.75);
    const f = new CameraFraming([wide]);
    const t = f.reset(kes(), VIEW, AT_1);
    expect(t.zoom).toBe(0.75);
    expect(t.x - 1000).toBeCloseTo(LEAD_1 / 0.75, 3);
    const g = new CameraFraming([wide]);
    g.reset(kes({ x: 6000 }), VIEW, AT_1);
    const step = g.update(kes(), VIEW, [], FRAME_MS, AT_1);
    expect(step.zoom).toBeLessThan(1);
    expect(step.zoom).toBeGreaterThan(0.95);
    expect(settle(g, kes()).zoom).toBeCloseTo(0.75, 6);
  });

  it('a paused frame (dt 0) changes nothing', () => {
    const f = new CameraFraming([zone('camera_zoom', 0, 0, 5000, 5000, 0.6)]);
    f.reset(kes({ x: 6000 }), VIEW, AT_1);
    const a = f.update(kes({ facing: -1 }), VIEW, [{ x: 1200, y: 2000 }], 0, DEFAULT_CAMERA_STYLE);
    const b = f.update(kes({ facing: -1 }), VIEW, [{ x: 1200, y: 2000 }], 0, DEFAULT_CAMERA_STYLE);
    expect(b).toEqual(a);
    expect(a.zoom).toBe(1);
  });
});

describe('the camera distance and framing (Step 4d)', () => {
  it('is the pick: 1.3× with 60% ahead, Inside’s window (Kes about 12.5% of the view’s height)', () => {
    expect(DEFAULT_CAMERA_STYLE).toEqual({ distance: 1.3, ahead: 0.6 });
  });

  it('each distance zooms in on the 1080 u view, keeping the feet 70% down and 60% or 55% ahead', () => {
    for (const distance of [1.3, 1.6, 2]) {
      for (const ahead of [0.6, 0.55]) {
        const t = new CameraFraming([]).reset(kes(), VIEW, { distance, ahead });
        const w = VIEW.w / distance;
        const h = VIEW.h / distance;
        expect(t.zoom).toBe(distance);
        expect(t.x - w / 2).toBeCloseTo(1000 - (1 - ahead) * w, 6); // Kes 40% or 45% across
        expect(t.y - h / 2).toBeCloseTo(2000 - 0.7 * h, 6);
      }
    }
  });

  it('a zoom zone scales the picked distance', () => {
    const wide = zone('camera_zoom', 0, 0, 5000, 5000, 0.75);
    const t = new CameraFraming([wide]).reset(kes(), VIEW, { distance: 1.6, ahead: 0.6 });
    expect(t.zoom).toBeCloseTo(1.2, 9);
  });

  it('changing the distance mid-run eases the zoom over, never jumps', () => {
    const f = new CameraFraming([]);
    f.reset(kes(), VIEW, { distance: 1.3, ahead: 0.6 });
    const two: CameraStyle = { distance: 2, ahead: 0.6 };
    const step = f.update(kes(), VIEW, [], FRAME_MS, two);
    expect(step.zoom).toBeGreaterThan(1.3);
    expect(step.zoom).toBeLessThan(1.3 + 0.06 * 0.7);
    expect(settle(f, kes(), 600, [], two).zoom).toBeCloseTo(2, 6);
  });

  it('at a run leads with his velocity by the whole follow lag across, so the framing holds', () => {
    const still = new CameraFraming([]).reset(kes(), VIEW, AT_1);
    const run = new CameraFraming([]).reset(kes({ vx: 600 }), VIEW, AT_1);
    expect(run.x - still.x).toBeCloseTo(600 * FOLLOW_LEAD_S.x, 6);
    expect(FOLLOW_LEAD_S.x).toBeCloseTo(2 / FEEL.followOmegaX, 9);
    // On the ground or riding up, the height leads too; through an ordinary jump it holds still.
    const lift = new CameraFraming([]).reset(kes({ vy: -200 }), VIEW, AT_1);
    expect(lift.y - still.y).toBeCloseTo(-200 * FOLLOW_LEAD_S.y, 6);
    const f = new CameraFraming([]);
    const ground = f.reset(kes(), VIEW, AT_1);
    const jump = f.update(kes({ y: 1950, vy: -500, supported: false }), VIEW, [], FRAME_MS, AT_1);
    expect(jump.y).toBeCloseTo(ground.y, 6);
  });
});

describe('the elastic follow and Inside’s framing (Step 4e part 2)', () => {
  const DEAD = FRAMING.deadzoneFraction * VIEW.w;

  it('tiny steps stay inside the deadzone; moving re-centres the frame on him', () => {
    const f = new CameraFraming([]);
    const rest = f.reset(kes(), VIEW, AT_1);
    // Lining up a jump (slower than `recentreUps`): no lead, and the frame holds still.
    const nudge = settle(f, kes({ x: 1000 + DEAD * 0.8, vx: 60 }), 120);
    expect(nudge.x).toBeCloseTo(rest.x, 6);
    const past = settle(f, kes({ x: 1000 + DEAD + 20, vx: 60 }), 120);
    expect(past.x - rest.x).toBeCloseTo(20, 6); // past the edge, it is dragged along by the edge
    const walking = settle(f, kes({ x: 1500, vx: 140 }), 600);
    expect(walking.x - 1500 - LEAD_1).toBeCloseTo(140 * FOLLOW_LEAD_S.x, 3); // re-centred, plus the lead
  });

  it('the velocity lead eases in (the hesitation as he starts to run) and drops at once when he stops', () => {
    const f = new CameraFraming([]);
    const rest = f.reset(kes(), VIEW, AT_1);
    const full = 330 * FOLLOW_LEAD_S.x;
    const lead = (t: FramingTarget, x: number): number => t.x - (x + LEAD_1);
    const first = f.update(kes({ vx: 330 }), VIEW, [], FRAME_MS, AT_1);
    expect(lead(first, 1000)).toBeLessThan(0.1 * full);
    const quarter = settle(f, kes({ vx: 330 }), 14); // 0.25 s
    expect(lead(quarter, 1000)).toBeLessThan(0.7 * full);
    const second = settle(f, kes({ vx: 330 }), 45); // 1 s
    expect(lead(second, 1000)).toBeGreaterThan(0.95 * full);
    const stop = f.update(kes(), VIEW, [], FRAME_MS, AT_1);
    expect(stop.x).toBeCloseTo(rest.x, 6);
  });

  it('over a deep drop the frame looks down faster than he falls, so the floor shows before he lands', () => {
    const depthBelow = (depth: number) => (): number => depth;
    const fallFrom = (probe: ((x: number, y: number, max: number) => number) | null): FramingTarget => {
      const f = new CameraFraming([], probe);
      f.reset(kes(), VIEW, AT_1);
      return settle(f, kes({ y: 2010, vy: 200, supported: false }), 300);
    };
    const plain = fallFrom(null);
    const visible = (1 - (0.5 + FRAMING.feetFraction) - FRAMING.dropMarginFraction) * VIEW.h;
    expect(fallFrom(depthBelow(400)).y - plain.y).toBeCloseTo(400 - visible, 3);
    expect(fallFrom(depthBelow(5000)).y - plain.y).toBeCloseTo(FRAMING.dropLookFraction * VIEW.h, 3);
    expect(fallFrom(depthBelow(Number.POSITIVE_INFINITY)).y - plain.y).toBeCloseTo(
      FRAMING.dropLookFraction * VIEW.h,
      3,
    );
    expect(fallFrom(depthBelow(FRAMING.dropMinU - 1)).y).toBeCloseTo(plain.y, 6); // a step down: nothing
    // It pans down quicker than a fall's own look-ahead eases in.
    expect(FRAMING.dropLookPerFrame).toBeGreaterThan(FRAMING.fallLookPerFrame);
    // Jumping across a gap (rising, or still above the ground he left) never dips the frame.
    const f = new CameraFraming([], depthBelow(5000));
    const ground = f.reset(kes(), VIEW, AT_1);
    const over = settle(f, kes({ y: 1950, vy: -200, supported: false }), 30);
    expect(over.y).toBeCloseTo(ground.y, 6);
  });

  it('a room zone pulls the frame halfway toward the room’s centre', () => {
    const room = zone('camera_room', 0, 1000, 3000, 1600);
    const free = new CameraFraming([]).reset(kes(), VIEW, AT_1);
    const f = new CameraFraming([room]);
    f.reset(kes(), VIEW, AT_1);
    const inRoom = settle(f, kes(), 600);
    expect(inRoom.x).toBeCloseTo(free.x + (1500 - free.x) * FRAMING.roomPull, 3);
    expect(inRoom.y).toBeCloseTo(free.y + (1800 - free.y) * FRAMING.roomPull, 3);
  });

  it('the level’s floor probe finds solid tops, slopes and thin floors, and Infinity over a pit', () => {
    const rows = ['..........', '..........', '...===....', '..........', '######/...'];
    const level = makeLevel(rows, { spawn: [1, 1] });
    const probe = levelFloorProbe(level);
    expect(probe(64 + 32, 64, 1000)).toBeCloseTo(3 * 64, 6); // solid ground three tiles down
    expect(probe(4 * 64, 64, 1000)).toBeCloseTo(64, 6); // the thin floor
    expect(probe(6 * 64 + 32, 64, 1000)).toBeCloseTo(3 * 64 + 32, 6); // halfway up the slope
    expect(probe(8 * 64, 64, 1000)).toBe(Number.POSITIVE_INFINITY); // nothing below: a pit
    expect(probe(64 + 32, 64, 100)).toBe(Number.POSITIVE_INFINITY); // beyond the scan
  });
});
