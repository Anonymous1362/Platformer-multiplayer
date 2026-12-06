import { GameConfig } from '../../core/GameConfig';
import type { LevelZone, RectU } from '../../core/level/LevelTypes';
import { FEEL, FOLLOW_LEAD_S, followLeadS } from './CameraFeel';
import { followFactor } from './FxMath';

/** Zones test the body's centre, half the standing height above the feet. */
const BODY_MID_U = GameConfig.player.colliderU.height / 2;

/**
 * Where the camera looks (GAME_DESIGN §3.3), as pure arithmetic so it can be tested without Phaser:
 * the camera test's distance zooms in on the 1080 u view (Step 4d: 1.3×, 1.6× or 2.0×) and its framing
 * leaves 60% or 55% of the view ahead of Kes; his feet sit about 70% down the screen; the height holds on
 * the last ground he stood on through ordinary jumps; falls look ahead downward; an engaged enemy pulls the
 * frame a little toward it; the frame leads with his velocity by half of the soft follow's lag
 * (`CameraFeel`), so the framing holds while he runs. Camera zones (level data) lock the frame on a set,
 * hold it on a rail's height, or change the zoom relative to the distance. Every change eases with
 * frame-rate independent damping. Render-only: nothing here reaches the simulation.
 */

/** The camera test's two choices (GAME_DESIGN §3.3, Step 4d), from Settings → Gameplay → Camera test. */
export interface CameraStyle {
  /** Zoom on the 1080 u view: Kes is about 10% of the view's height at 1, 12% at 1.3, 19% at 2. */
  readonly distance: number;
  /** Share of the view's width ahead of Kes (0.6 puts him 40% across from the side behind him). */
  readonly ahead: number;
}

/**
 * The camera (Step 4d, picked 2026-12-06): 1.3×, Kes about 12.5% of the view's height, nearest the boy's tenth
 * in Inside; 55% of the view ahead of him, near the centre like Inside, still about 3 s of running ahead.
 */
export const DEFAULT_CAMERA_STYLE: CameraStyle = { distance: 1.3, ahead: 0.55 };

export const FRAMING = {
  /** Camera centre above the feet by this share of the view height (feet at 70% down). */
  feetFraction: 0.2,
  /** Per-frame (60 fps) easing of the lead when Kes turns: about a second to swing across. */
  leadPerFrame: 0.035,
  /** In the air, the height follows only once the feet rise past this share of the view above the ground. */
  jumpBandFraction: 0.22,
  /** Falls faster than this (u/s) start looking down; at `fallLookFullUps` the look-ahead is full. */
  fallLookStartUps: 900,
  fallLookFullUps: 1900,
  /** Full fall look-ahead as a share of the view height. */
  fallLookFraction: 0.3,
  fallLookPerFrame: 0.08,
  /** Once he lands (or slows), the look-ahead lets go at this faster per-frame rate. */
  fallLookOutPerFrame: 0.2,
  /** Engaged enemies within this share of the view width (and half its height) pull the frame. */
  threatRangeFraction: 0.75,
  /** The pull is this share of the distance to the enemy, capped at `threatMaxFraction` of the view. */
  threatPull: 0.3,
  threatMaxFraction: 0.12,
  threatPerFrame: 0.05,
  /** Zoom eases at this per-frame rate; locks and rails blend in at `zonePerFrame`. */
  zoomPerFrame: 0.05,
  zonePerFrame: 0.06,
  /** A velocity lead on the height eases in at this per-frame rate (a fall starts without a lurch). */
  leadYPerFrame: 0.3,
  /** Falls from this speed (u/s) stiffen the height's follow, fully at `fallStiffFullUps`. */
  fallStiffStartUps: 300,
  fallStiffFullUps: 1500,
  /** The stiffening comes in quickly and lets go slowly, after the landing has settled. */
  fallStiffInPerFrame: 0.3,
  fallStiffOutPerFrame: 0.04,
} as const;

/** The player the camera frames (render pose; feet at y; velocity in u/s). */
export interface FramingSubject {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly facing: -1 | 1;
  /** On the ground, a ladder or a hang: the camera's height settles on the feet. */
  readonly supported: boolean;
}

/** World units visible at zoom 1 (the 1080 u tall design view). */
export interface FramingView {
  readonly w: number;
  readonly h: number;
}

export interface FramingTarget {
  readonly x: number;
  readonly y: number;
  /** Multiplies the zoom that shows 1080 u: the camera distance times any zoom zone (below 1 shows more). */
  readonly zoom: number;
  /** Stiffness (rad/s) for the height's soft follow: stiffer through a fall (`CameraFeel`). */
  readonly omegaY: number;
}

export interface ThreatPoint {
  readonly x: number;
  readonly y: number;
}

function contains(zone: RectU, x: number, y: number): boolean {
  return x >= zone.x && x < zone.x + zone.w && y >= zone.y && y < zone.y + zone.h;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export class CameraFraming {
  private readonly zones: readonly LevelZone[];
  private lead = 0;
  private leadY = 0;
  /** How far a fall has stiffened the height's follow (0 to 1). */
  private fallStiff = 0;
  private anchorY = 0;
  private lookDown = 0;
  private threatX = 0;
  private threatY = 0;
  private zoom = 1;
  /** 0: free framing; 1: fully on the active lock or rail. */
  private zoneBlend = 0;
  private zoneX = 0;
  private zoneY = 0;

  constructor(zones: readonly LevelZone[]) {
    this.zones = zones.filter(
      (z) => z.type === 'camera_lock' || z.type === 'camera_rail' || z.type === 'camera_zoom',
    );
  }

  /** Jumps straight to the settled framing (level start, respawn). */
  reset(subject: FramingSubject, view: FramingView, style: CameraStyle): FramingTarget {
    this.anchorY = subject.y;
    this.leadY = subject.supported || subject.vy > 0 ? subject.vy * FOLLOW_LEAD_S.y : 0;
    this.fallStiff = 0;
    this.lookDown = 0;
    this.threatX = 0;
    this.threatY = 0;
    const cy = subject.y - BODY_MID_U;
    this.zoom = (this.zoomZone(subject.x, cy)?.zoom ?? 1) * style.distance;
    this.lead = subject.facing * (style.ahead - 0.5) * (view.w / this.zoom);
    const frame = this.frameZone(subject.x, cy);
    this.zoneBlend = frame ? 1 : 0;
    return this.update(subject, view, [], 0, style);
  }

  /** Per rendered frame; `dtMs` of 0 (paused) holds every easing where it is. */
  update(
    subject: FramingSubject,
    view: FramingView,
    threats: readonly ThreatPoint[],
    dtMs: number,
    style: CameraStyle,
  ): FramingTarget {
    const centreY = subject.y - BODY_MID_U;
    const zoomZone = this.zoomZone(subject.x, centreY);
    const zoomTarget = (zoomZone?.zoom ?? 1) * style.distance;
    this.zoom += (zoomTarget - this.zoom) * followFactor(FRAMING.zoomPerFrame, dtMs);
    const vw = view.w / this.zoom;
    const vh = view.h / this.zoom;

    const leadTarget = subject.facing * (style.ahead - 0.5) * vw;
    this.lead += (leadTarget - this.lead) * followFactor(FRAMING.leadPerFrame, dtMs);

    // Height: settle on the feet when supported; through a jump hold the ground's height unless the feet
    // leave the band above it; below the ground (a fall) follow the feet, leading with the fall speed.
    const following = subject.supported || subject.y > this.anchorY;
    if (following) this.anchorY = subject.y;
    else this.anchorY = Math.min(this.anchorY, subject.y + FRAMING.jumpBandFraction * vh);

    const fall = clamp(
      (subject.vy - FRAMING.fallLookStartUps) / (FRAMING.fallLookFullUps - FRAMING.fallLookStartUps),
      0,
      1,
    );
    const lookTarget = subject.supported ? 0 : fall * FRAMING.fallLookFraction * vh;
    const lookRate = lookTarget > this.lookDown ? FRAMING.fallLookPerFrame : FRAMING.fallLookOutPerFrame;
    this.lookDown += (lookTarget - this.lookDown) * followFactor(lookRate, dtMs);

    const pull = this.threatPull(subject, vw, vh, threats);
    const kt = followFactor(FRAMING.threatPerFrame, dtMs);
    this.threatX += (pull.x - this.threatX) * kt;
    this.threatY += (pull.y - this.threatY) * kt;

    // Leading with the velocity wins back half of the soft follow's lag, so the framing holds at a run. The
    // height leads wherever it follows Kes (the ground, a ladder, a lift, a fall below the ground he left),
    // never through an ordinary jump. A lead eases in, so a fall starts without a lurch, but drops at once
    // when he stops, so the view glides to a stop after him without overshooting.
    // A fall below the ground he left stiffens the height's follow, so the landing stays in sight; the
    // stiffness lets go slowly, so the view settles after the landing without overshooting.
    const freeX = subject.x + this.lead + this.threatX + subject.vx * FOLLOW_LEAD_S.x;
    const leadsY = subject.supported || (subject.vy > 0 && subject.y >= this.anchorY);
    const stiffTarget =
      leadsY && !subject.supported
        ? clamp(
            (subject.vy - FRAMING.fallStiffStartUps) / (FRAMING.fallStiffFullUps - FRAMING.fallStiffStartUps),
            0,
            1,
          )
        : 0;
    const stiffRate =
      stiffTarget > this.fallStiff ? FRAMING.fallStiffInPerFrame : FRAMING.fallStiffOutPerFrame;
    this.fallStiff += (stiffTarget - this.fallStiff) * followFactor(stiffRate, dtMs);
    const omegaY = FEEL.followOmegaY + (FEEL.fallOmegaY - FEEL.followOmegaY) * this.fallStiff;
    const leadYTarget = leadsY ? subject.vy * followLeadS(omegaY) : 0;
    if (Math.abs(leadYTarget) > Math.abs(this.leadY) && Math.sign(leadYTarget) !== -Math.sign(this.leadY))
      this.leadY += (leadYTarget - this.leadY) * followFactor(FRAMING.leadYPerFrame, dtMs);
    else this.leadY = leadYTarget;
    const freeY = this.anchorY - FRAMING.feetFraction * vh + this.lookDown + this.threatY + this.leadY;

    const zone = this.frameZone(subject.x, centreY);
    if (zone) {
      if (zone.type === 'camera_lock') {
        this.zoneX = zone.x + zone.w / 2;
        this.zoneY = zone.y + zone.h / 2;
      } else {
        this.zoneX = freeX;
        this.zoneY = zone.y + zone.h / 2;
      }
    }
    this.zoneBlend += ((zone ? 1 : 0) - this.zoneBlend) * followFactor(FRAMING.zonePerFrame, dtMs);
    const b = this.zoneBlend;
    return {
      x: freeX + (this.zoneX - freeX) * b,
      y: freeY + (this.zoneY - freeY) * b,
      zoom: this.zoom,
      omegaY,
    };
  }

  /** The first lock or rail zone holding the point, in level order. */
  private frameZone(x: number, y: number): LevelZone | null {
    for (const z of this.zones) {
      if ((z.type === 'camera_lock' || z.type === 'camera_rail') && contains(z, x, y)) return z;
    }
    return null;
  }

  /** The first camera zone with a zoom holding the point. */
  private zoomZone(x: number, y: number): (LevelZone & { readonly zoom: number }) | null {
    for (const z of this.zones) {
      if (z.zoom !== null && contains(z, x, y)) return { ...z, zoom: z.zoom };
    }
    return null;
  }

  private threatPull(
    subject: FramingSubject,
    vw: number,
    vh: number,
    threats: readonly ThreatPoint[],
  ): ThreatPoint {
    let best: ThreatPoint | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const t of threats) {
      const dx = t.x - subject.x;
      const dy = t.y - subject.y;
      if (Math.abs(dx) > FRAMING.threatRangeFraction * vw || Math.abs(dy) > vh / 2) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (!best) return { x: 0, y: 0 };
    return {
      x: clamp(
        (best.x - subject.x) * FRAMING.threatPull,
        -FRAMING.threatMaxFraction * vw,
        FRAMING.threatMaxFraction * vw,
      ),
      y: clamp(
        (best.y - subject.y) * FRAMING.threatPull,
        -FRAMING.threatMaxFraction * vh,
        FRAMING.threatMaxFraction * vh,
      ),
    };
  }
}
