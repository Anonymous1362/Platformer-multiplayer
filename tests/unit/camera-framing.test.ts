import { describe, expect, it } from 'vitest';
import type { LevelZone } from '../../src/core/level/LevelTypes';
import {
  CameraFraming,
  FRAMING,
  type FramingSubject,
  type FramingView,
} from '../../src/render/fx/CameraFraming';

/** GAME_DESIGN §3.3: framing, the jump band, fall look-ahead, threat framing and camera zones. */

const VIEW: FramingView = { w: 1920, h: 1080 };
const FRAME_MS = 1000 / 60;

function kes(over: Partial<FramingSubject> = {}): FramingSubject {
  return { x: 1000, y: 2000, vy: 0, facing: 1, supported: true, ...over };
}

function settle(
  f: CameraFraming,
  subject: FramingSubject,
  frames = 600,
  threats: { x: number; y: number }[] = [],
) {
  let t = f.update(subject, VIEW, threats, FRAME_MS);
  for (let i = 1; i < frames; i += 1) t = f.update(subject, VIEW, threats, FRAME_MS);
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
    const t = f.reset(kes(), VIEW);
    expect(t.x - VIEW.w / 2).toBeCloseTo(1000 - 0.4 * VIEW.w, 6); // left edge of the view
    expect(t.y - VIEW.h / 2).toBeCloseTo(2000 - 0.7 * VIEW.h, 6); // top edge of the view
    expect(t.zoom).toBe(1);
    const left = settle(f, kes({ facing: -1 }));
    expect(left.x + VIEW.w / 2).toBeCloseTo(1000 + 0.4 * VIEW.w, 3); // right edge, now behind him
  });

  it('turning swings the lead over about a second, not at once', () => {
    const f = new CameraFraming([]);
    const start = f.reset(kes(), VIEW);
    const next = f.update(kes({ facing: -1 }), VIEW, [], FRAME_MS);
    expect(start.x - next.x).toBeLessThan(0.01 * VIEW.w);
    const later = settle(f, kes({ facing: -1 }), 60);
    expect(start.x - later.x).toBeGreaterThan(0.17 * VIEW.w);
  });

  it('holds its height through an ordinary jump, and follows once the feet leave the band', () => {
    const f = new CameraFraming([]);
    const ground = f.reset(kes(), VIEW);
    const jump = f.update(kes({ y: 2000 - 72, vy: -300, supported: false }), VIEW, [], FRAME_MS);
    expect(jump.y).toBeCloseTo(ground.y, 6);
    const high = f.update(kes({ y: 2000 - 400, vy: -300, supported: false }), VIEW, [], FRAME_MS);
    expect(high.y).toBeCloseTo(ground.y - (400 - FRAMING.jumpBandFraction * VIEW.h), 6);
  });

  it('a long fall looks ahead downward; a short hop does not', () => {
    const f = new CameraFraming([]);
    f.reset(kes(), VIEW);
    const hop = settle(f, kes({ y: 2010, vy: 600, supported: false }), 30);
    const g = new CameraFraming([]);
    g.reset(kes(), VIEW);
    const fall = settle(g, kes({ y: 2010, vy: 2100, supported: false }), 120);
    expect(hop.y).toBeCloseTo(2010 - FRAMING.feetFraction * VIEW.h, 3);
    expect(fall.y - hop.y).toBeCloseTo(FRAMING.fallLookFraction * VIEW.h, 0);
  });

  it('an engaged enemy pulls the frame toward it, capped', () => {
    const f = new CameraFraming([]);
    const calm = f.reset(kes(), VIEW);
    const near = settle(f, kes(), 600, [{ x: 1300, y: 2000 }]);
    expect(near.x - calm.x).toBeCloseTo(300 * FRAMING.threatPull, 3);
    const far = settle(new CameraFraming([]), kes(), 600, [{ x: 1000 + 0.74 * VIEW.w, y: 2000 }]);
    expect(far.x - calm.x).toBeCloseTo(FRAMING.threatMaxFraction * VIEW.w, 3);
    const out = settle(new CameraFraming([]), kes(), 600, [{ x: 1000 + 0.8 * VIEW.w, y: 2000 }]);
    expect(out.x).toBeCloseTo(calm.x, 3);
  });

  it('a lock zone holds its centre; leaving it eases back to the free framing', () => {
    const lock = zone('camera_lock', 800, 1500, 1000, 800);
    const f = new CameraFraming([lock]);
    const inside = settle(f, kes(), 600);
    expect(inside.x).toBeCloseTo(1300, 3);
    expect(inside.y).toBeCloseTo(1900, 3);
    const out = kes({ x: 2500 });
    const first = f.update(out, VIEW, [], FRAME_MS);
    expect(Math.abs(first.x - 1300)).toBeLessThan(Math.abs(first.x - (2500 + 0.1 * VIEW.w)));
    const settled = settle(f, out, 600);
    expect(settled.x).toBeCloseTo(2500 + 0.1 * VIEW.w, 1);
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
    const t = f.reset(kes(), VIEW);
    expect(t.zoom).toBe(0.75);
    expect(t.x - 1000).toBeCloseTo((FRAMING.leadFraction * VIEW.w) / 0.75, 3);
    const g = new CameraFraming([wide]);
    g.reset(kes({ x: 6000 }), VIEW);
    const step = g.update(kes(), VIEW, [], FRAME_MS);
    expect(step.zoom).toBeLessThan(1);
    expect(step.zoom).toBeGreaterThan(0.95);
    expect(settle(g, kes()).zoom).toBeCloseTo(0.75, 6);
  });

  it('a paused frame (dt 0) changes nothing', () => {
    const f = new CameraFraming([zone('camera_zoom', 0, 0, 5000, 5000, 0.6)]);
    f.reset(kes({ x: 6000 }), VIEW);
    const a = f.update(kes({ facing: -1 }), VIEW, [{ x: 1200, y: 2000 }], 0);
    const b = f.update(kes({ facing: -1 }), VIEW, [{ x: 1200, y: 2000 }], 0);
    expect(b).toEqual(a);
    expect(a.zoom).toBe(1);
  });
});
