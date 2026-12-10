import { GameConfig } from '../../core/GameConfig';
import { TileFlag, type Level, type LevelZone, type RectU } from '../../core/level/LevelTypes';
import { slopeAt, tileFlags } from '../../core/level/TileShapes';
import { FEEL, FOLLOW_LEAD_S, followLeadS } from './CameraFeel';
import { followFactor } from './FxMath';

/** Zones test the body's centre, half the standing height above the feet. */
const BODY_MID_U = GameConfig.player.colliderU.height / 2;
const TILE = GameConfig.world.tileSizeU;

/**
 * Where the camera looks (GAME_DESIGN §3.3, v3.4: Inside's camera, from the owner's screenshots), as pure
 * arithmetic so it can be tested without Phaser:
 *
 * - **The frame:** 1.3× on the 1080 u view, 60% of it ahead of Kes (he sits 40% across from the side behind
 *   him), his feet about 70% down. Turning around glides the frame across in 0.8 s (eased in and out).
 * - **Rubber band:** tiny steps (lining up a jump or a grab) stay inside a deadzone and the frame holds still.
 *   The lead with his velocity eases in, so the frame hesitates about a quarter of a second as he starts to
 *   run, lets him pull ahead, then glides to match his pace; the follow's momentum carries it a little past
 *   when he stops (`CameraFeel`).
 * - **Height:** it holds on the last ground he stood on through ordinary jumps; fast falls look ahead
 *   downward, and over a deep drop the frame pans down faster than he falls, so the floor shows before he
 *   lands.
 * - **Threats:** a creature in range pulls the frame toward the midpoint between it and Kes, so he is on one
 *   side and it on the other; one that is chasing him pulls harder, and the frame pulls back (0.84×) so the
 *   pursuer stays in view.
 * - **Camera zones** (level data): a lock holds a set's centre, a rail holds a height, a room pulls the frame
 *   halfway toward the room's centre, and any of them may change the zoom (pushing in for narrow rooms,
 *   pulling back wide for a cliff edge or a huge sight); zoom changes ease in over about two seconds.
 *
 * Every change eases with frame-rate independent damping. Render-only: nothing here reaches the simulation.
 */

/** The camera's distance and framing (GAME_DESIGN §3.3). */
export interface CameraStyle {
  /** Zoom on the 1080 u view: Kes is about 10% of the view's height at 1, 12% at 1.3, 19% at 2. */
  readonly distance: number;
  /** Share of the view's width ahead of Kes (0.6 puts him 40% across from the side behind him). */
  readonly ahead: number;
}

/**
 * The camera: 1.3× (Step 4d, picked 2026-12-06), Kes about 12.5% of the view's height, nearest the boy's tenth
 * in Inside; 60% of the view ahead of him, Inside's window (the owner's screenshots, Step 4e part 2).
 */
export const DEFAULT_CAMERA_STYLE: CameraStyle = { distance: 1.3, ahead: 0.6 };

export const FRAMING = {
  /** Camera centre above the feet by this share of the view height (feet at 70% down). */
  feetFraction: 0.2,
  /** Turning around glides the lead across in this long, eased in and out. */
  turnMs: 800,
  /**
   * Deadzone: the frame holds still while Kes stays within this share of the view width of where it rests
   * (about 37 u, a body width, at 1.3×). Moving at `recentreUps` or faster re-centres it on him and leads
   * with his velocity.
   */
  deadzoneFraction: 0.025,
  recentreUps: 100,
  recentrePerFrame: 0.15,
  /** The velocity lead eases in at this per-frame rate (the hesitation as he starts to run, about 0.25 s). */
  leadInPerFrame: 0.07,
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
  /**
   * Over a drop deeper than `dropMinU` (5 tiles), in the air the frame looks down until the floor shows this
   * share of the view above the bottom edge, at most `dropLookFraction` of the view, panning at
   * `dropLookPerFrame` (faster than he falls). The floor is scanned up to `dropScanU` below his feet.
   */
  dropMinU: 5 * TILE,
  dropMarginFraction: 0.08,
  dropLookFraction: 0.35,
  dropLookPerFrame: 0.12,
  dropScanU: 30 * TILE,
  /** Creatures within this share of the view width (and half its height) pull the frame. */
  threatRangeFraction: 0.75,
  /**
   * The pull toward the midpoint between Kes and the creature: all of the way for one chasing him, this share
   * for one that is not (yet); capped at `threatMaxFraction` of the view.
   */
  threatUnawarePull: 0.5,
  threatMaxFraction: 0.18,
  threatPerFrame: 0.03,
  /** A chase pulls the frame back by this factor on the zoom (1.6× to 1.35×), easing at `chasePerFrame`. */
  chaseZoom: 0.84,
  chasePerFrame: 0.03,
  /** Zoom zones ease in and out at this per-frame rate (about two seconds); locks and rails at `zonePerFrame`. */
  zoomPerFrame: 0.025,
  zonePerFrame: 0.06,
  /** A room zone pulls the frame this share of the way toward the room's centre. */
  roomPull: 0.5,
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
  /** Multiplies the zoom that shows 1080 u: the distance times any zoom zone and the chase (below 1 shows more). */
  readonly zoom: number;
  /** Stiffness (rad/s) for the height's soft follow: stiffer through a fall (`CameraFeel`). */
  readonly omegaY: number;
}

/** A creature the frame can see: where it is, and whether it is chasing Kes. */
export interface ThreatPoint {
  readonly x: number;
  readonly y: number;
  readonly chasing?: boolean;
}

/** The depth (u) of the first floor below a point, or Infinity if there is none within `maxU` (a pit). */
export type FloorProbe = (x: number, feetY: number, maxU: number) => number;

/** The level's floor below a point: solid tops (slopes at their height there) and thin floors. */
export function levelFloorProbe(level: Level): FloorProbe {
  return (x, feetY, maxU) => {
    const col = Math.floor(x / TILE);
    const first = Math.floor(feetY / TILE);
    const last = Math.floor((feetY + maxU) / TILE);
    for (let row = first; row <= last; row += 1) {
      const flags = tileFlags(level, col, row);
      let top: number | null = null;
      if ((flags & TileFlag.Solid) !== 0) {
        const shape = slopeAt(level, col, row);
        const k = x / TILE - col;
        top = row * TILE + (shape ? shape.left + (shape.right - shape.left) * k : 0);
      } else if ((flags & TileFlag.OneWay) !== 0) {
        top = row * TILE;
      }
      if (top !== null && top >= feetY - 1) {
        const depth = Math.max(0, top - feetY);
        return depth <= maxU ? depth : Number.POSITIVE_INFINITY;
      }
    }
    return Number.POSITIVE_INFINITY;
  };
}

function contains(zone: RectU, x: number, y: number): boolean {
  return x >= zone.x && x < zone.x + zone.w && y >= zone.y && y < zone.y + zone.h;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 0 to 1, eased in and out. */
function smoothstep(t: number): number {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
}

export class CameraFraming {
  private readonly zones: readonly LevelZone[];
  private readonly floor: FloorProbe | null;
  /** The facing share of the lead (−1 to 1) and its turn: from, to, and progress (0 to 1). */
  private facingShare = 1;
  private turnFrom = 1;
  private turnTo = 1;
  private turnT = 1;
  /** Where the frame rests across (the deadzone's centre). */
  private restX = 0;
  /** The velocity lead across (u), eased in. */
  private leadVx = 0;
  private leadY = 0;
  /** How far a fall has stiffened the height's follow (0 to 1). */
  private fallStiff = 0;
  private anchorY = 0;
  private lookDown = 0;
  private threatX = 0;
  private threatY = 0;
  private zoom = 1;
  private chase = 1;
  /** 0: free framing; up to 1 on a lock or rail, `roomPull` in a room. */
  private zoneBlend = 0;
  private zoneX = 0;
  private zoneY = 0;

  /** Without a floor probe (tests), the frame never looks down over a drop. */
  constructor(zones: readonly LevelZone[], floor: FloorProbe | null = null) {
    this.zones = zones.filter(
      (z) =>
        z.type === 'camera_lock' ||
        z.type === 'camera_rail' ||
        z.type === 'camera_zoom' ||
        z.type === 'camera_room',
    );
    this.floor = floor;
  }

  /** Jumps straight to the settled framing (level start, respawn). */
  reset(subject: FramingSubject, view: FramingView, style: CameraStyle): FramingTarget {
    this.anchorY = subject.y;
    this.leadY = subject.supported || subject.vy > 0 ? subject.vy * FOLLOW_LEAD_S.y : 0;
    this.leadVx = Math.abs(subject.vx) >= FRAMING.recentreUps ? subject.vx * FOLLOW_LEAD_S.x : 0;
    this.restX = subject.x;
    this.fallStiff = 0;
    this.lookDown = 0;
    this.threatX = 0;
    this.threatY = 0;
    this.chase = 1;
    const cy = subject.y - BODY_MID_U;
    this.zoom = (this.zoomZone(subject.x, cy)?.zoom ?? 1) * style.distance;
    this.facingShare = subject.facing;
    this.turnFrom = subject.facing;
    this.turnTo = subject.facing;
    this.turnT = 1;
    const frame = this.frameZone(subject.x, cy);
    this.zoneBlend = frame ? this.blendFor(frame) : 0;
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
    // Threats first: a chase pulls the zoom back.
    const vw0 = view.w / this.zoom;
    const vh0 = view.h / this.zoom;
    const near = this.nearestThreat(subject, vw0, vh0, threats);
    const chaseTarget = near?.chasing === true ? FRAMING.chaseZoom : 1;
    this.chase += (chaseTarget - this.chase) * followFactor(FRAMING.chasePerFrame, dtMs);
    const zoomZone = this.zoomZone(subject.x, centreY);
    const zoomTarget = (zoomZone?.zoom ?? 1) * style.distance;
    // `zoom` eases the zone and the distance; the chase multiplies it.
    this.zoom += (zoomTarget - this.zoom) * followFactor(FRAMING.zoomPerFrame, dtMs);
    const zoom = this.zoom * this.chase;
    const vw = view.w / zoom;
    const vh = view.h / zoom;

    // Turning around: a 0.8 s glide of the lead to the other side, eased in and out.
    if (subject.facing !== this.turnTo) {
      this.turnFrom = this.facingShare;
      this.turnTo = subject.facing;
      this.turnT = 0;
    }
    if (this.turnT < 1) {
      this.turnT = Math.min(1, this.turnT + dtMs / FRAMING.turnMs);
      this.facingShare = this.turnFrom + (this.turnTo - this.turnFrom) * smoothstep(this.turnT);
    }
    const lead = this.facingShare * (style.ahead - 0.5) * vw;

    // The deadzone: tiny steps leave the frame where it rests; moving re-centres it on him.
    if (Math.abs(subject.vx) >= FRAMING.recentreUps) {
      this.restX += (subject.x - this.restX) * followFactor(FRAMING.recentrePerFrame, dtMs);
    }
    const dead = FRAMING.deadzoneFraction * vw;
    this.restX = clamp(this.restX, subject.x - dead, subject.x + dead);

    // The velocity lead (none for slow shuffles inside the deadzone) eases in, the hesitation, and drops with
    // his speed at once (the lens's momentum then carries the view a little past, `CameraFeel`).
    const leadVxTarget = Math.abs(subject.vx) >= FRAMING.recentreUps ? subject.vx * FOLLOW_LEAD_S.x : 0;
    const growing = Math.abs(leadVxTarget) > Math.abs(this.leadVx) && leadVxTarget * this.leadVx >= 0;
    if (growing) this.leadVx += (leadVxTarget - this.leadVx) * followFactor(FRAMING.leadInPerFrame, dtMs);
    else this.leadVx = leadVxTarget;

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
    const fallLook = subject.supported ? 0 : fall * FRAMING.fallLookFraction * vh;
    // Only falling below the ground he left: jumping across a gap never dips the frame.
    const dropping = !subject.supported && subject.vy > 0 && subject.y >= this.anchorY;
    const dropLook = dropping ? this.dropLook(subject, vh) : 0;
    const lookTarget = Math.max(fallLook, dropLook);
    const lookRate =
      lookTarget > this.lookDown
        ? dropLook >= fallLook
          ? FRAMING.dropLookPerFrame
          : FRAMING.fallLookPerFrame
        : FRAMING.fallLookOutPerFrame;
    this.lookDown += (lookTarget - this.lookDown) * followFactor(lookRate, dtMs);

    const pull = this.threatPull(subject, vw, vh, near);
    const kt = followFactor(FRAMING.threatPerFrame, dtMs);
    this.threatX += (pull.x - this.threatX) * kt;
    this.threatY += (pull.y - this.threatY) * kt;

    // The height leads wherever it follows Kes (the ground, a ladder, a lift, a fall below the ground he
    // left), never through an ordinary jump, by half its lag. A fall below the ground he left stiffens the
    // height's follow, so the landing stays in sight; the stiffness lets go slowly after the landing.
    const freeX = this.restX + lead + this.threatX + this.leadVx;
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
      if (zone.type === 'camera_rail') {
        this.zoneX = freeX;
        this.zoneY = zone.y + zone.h / 2;
      } else {
        this.zoneX = zone.x + zone.w / 2;
        this.zoneY = zone.y + zone.h / 2;
      }
    }
    const blendTarget = zone ? this.blendFor(zone) : 0;
    this.zoneBlend += (blendTarget - this.zoneBlend) * followFactor(FRAMING.zonePerFrame, dtMs);
    const b = this.zoneBlend;
    return {
      x: freeX + (this.zoneX - freeX) * b,
      y: freeY + (this.zoneY - freeY) * b,
      zoom,
      omegaY,
    };
  }

  private blendFor(zone: LevelZone): number {
    return zone.type === 'camera_room' ? FRAMING.roomPull : 1;
  }

  /** How far to look down over a deep drop below him: enough to show the floor, capped. */
  private dropLook(subject: FramingSubject, vh: number): number {
    if (!this.floor) return 0;
    const depth = this.floor(subject.x, subject.y, FRAMING.dropScanU);
    if (!(depth >= FRAMING.dropMinU)) return 0;
    const visible = (1 - (0.5 + FRAMING.feetFraction) - FRAMING.dropMarginFraction) * vh;
    return clamp(depth - visible, 0, FRAMING.dropLookFraction * vh);
  }

  /** The first lock, rail or room zone holding the point, in level order. */
  private frameZone(x: number, y: number): LevelZone | null {
    for (const z of this.zones) {
      if (
        (z.type === 'camera_lock' || z.type === 'camera_rail' || z.type === 'camera_room') &&
        contains(z, x, y)
      )
        return z;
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

  /** The nearest creature in range; one chasing Kes counts first. */
  private nearestThreat(
    subject: FramingSubject,
    vw: number,
    vh: number,
    threats: readonly ThreatPoint[],
  ): ThreatPoint | null {
    let best: ThreatPoint | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const t of threats) {
      const dx = t.x - subject.x;
      const dy = t.y - subject.y;
      if (Math.abs(dx) > FRAMING.threatRangeFraction * vw || Math.abs(dy) > vh / 2) continue;
      // A chasing creature always wins over one that is not.
      const d = dx * dx + dy * dy - (t.chasing === true ? 1e12 : 0);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  /** Toward the midpoint between Kes and the creature (all the way if it chases him), capped. */
  private threatPull(
    subject: FramingSubject,
    vw: number,
    vh: number,
    threat: ThreatPoint | null,
  ): { x: number; y: number } {
    if (!threat) return { x: 0, y: 0 };
    const k = 0.5 * (threat.chasing === true ? 1 : FRAMING.threatUnawarePull);
    return {
      x: clamp((threat.x - subject.x) * k, -FRAMING.threatMaxFraction * vw, FRAMING.threatMaxFraction * vw),
      y: clamp((threat.y - subject.y) * k, -FRAMING.threatMaxFraction * vh, FRAMING.threatMaxFraction * vh),
    };
  }
}
