import type { PlanetId } from '../Ids';

/**
 * Parsed, immutable level data (spec sections 5.2 and 13.5). Produced only by `parseLevel`, which
 * validates untrusted JSON. World units: 64 u per tile, origin at the top-left, +y down.
 */

/** Per-tile collision flags (spec section 13.5). */
export const TileFlag = {
  Solid: 1 << 0,
  OneWay: 1 << 1,
  Spikes: 1 << 2,
  Lava: 1 << 3,
  Ice: 1 << 4,
  /** Ladders and roots: climbable, never solid. The top of a column stands like a one-way top. */
  Climb: 1 << 5,
  /** Look only: a climb cell drawn as roots rather than a ladder. */
  Roots: 1 << 6,
} as const;

export const HAZARD_FLAGS = TileFlag.Spikes | TileFlag.Lava;

/**
 * A floor slope (GAME_DESIGN §3.1 and §14 item 6, 45° and 26.6°): the cell is solid below a straight
 * surface from `left` to `right`, the surface's height at the cell's left and right edges in local units
 * (0 is the cell's top, 64 its bottom). Its bottom edge is always the full cell width.
 */
export interface SlopeShape {
  readonly left: number;
  readonly right: number;
}

/** Index 0 is "no slope"; `Level.slopes` stores these indexes per cell. */
export const SLOPES: readonly (SlopeShape | null)[] = [
  null,
  { left: 64, right: 0 }, // '/'  45°, rising to the right
  { left: 0, right: 64 }, // '\' 45°, rising to the left
  { left: 64, right: 32 }, // 'a'  26.6°, rising to the right, lower half
  { left: 32, right: 0 }, // 'A'  26.6°, rising to the right, upper half
  { left: 0, right: 32 }, // 'D'  26.6°, rising to the left, upper half
  { left: 32, right: 64 }, // 'd'  26.6°, rising to the left, lower half
];

/** Slope characters and their `SLOPES` index; a ramp reads `aA` (up to the right) or `Dd` (down). */
export const SLOPE_LEGEND: Readonly<Record<string, number>> = {
  '/': 1,
  '\\': 2,
  a: 3,
  A: 4,
  D: 5,
  d: 6,
};

/**
 * Tile legend (spec section 5.2) for the characters the simulation implements so far. Crumbling (`x`)
 * and cracked (`c`) tiles are rejected by the parser until their behavior exists, so no level can
 * silently depend on a missing mechanic. Slopes are solid cells whose exact shape is in `Level.slopes`;
 * `H` (ladder) and `R` (roots) climb the same way and only look different.
 */
export const TILE_LEGEND: Readonly<Record<string, number>> = {
  '.': 0,
  '#': TileFlag.Solid,
  '=': TileFlag.OneWay,
  '^': TileFlag.Spikes,
  '~': TileFlag.Lava,
  '%': TileFlag.Solid | TileFlag.Ice,
  '/': TileFlag.Solid,
  '\\': TileFlag.Solid,
  a: TileFlag.Solid,
  A: TileFlag.Solid,
  D: TileFlag.Solid,
  d: TileFlag.Solid,
  H: TileFlag.Climb,
  R: TileFlag.Climb | TileFlag.Roots,
};

/**
 * Zone types (spec 5.2). Camera zones (GAME_DESIGN §3.3) frame the shot while the player is inside:
 * `camera_lock` holds the zone's centre, `camera_rail` keeps the view's height on the zone's centre line
 * while following along it, `camera_room` pulls the view softly toward the room's centre so Kes and what
 * waits there share the frame, `camera_zoom` only changes the zoom. Each may carry a `zoom` (0.5–1.25).
 * Movement zones (Step 4e part 2) change how Kes moves inside them, with no input of his own: `sneak`
 * (a quiet, hunched sneak near danger; he ducks behind low cover when he stops), `wade` (shallow water
 * or mud: slower, high steps) and `slip` (loose, steep ground: he slides down its slopes).
 */
export const ZONE_TYPES = [
  'camera_bounds',
  'section',
  'kill_plane',
  'no_safe_ground',
  'camera_lock',
  'camera_rail',
  'camera_zoom',
  'camera_room',
  'sneak',
  'wade',
  'slip',
] as const;
export type ZoneType = (typeof ZONE_TYPES)[number];

export const CAMERA_ZONE_TYPES: readonly ZoneType[] = [
  'camera_lock',
  'camera_rail',
  'camera_zoom',
  'camera_room',
];

export const MOVEMENT_ZONE_TYPES: readonly ZoneType[] = ['sneak', 'wade', 'slip'];

/** Camera zone zoom limits (1 = the normal 1080 u tall view; below 1 shows more). */
export const CAMERA_ZOOM_LIMITS = { min: 0.5, max: 1.25 } as const;

/** Axis-aligned rectangle in world units (left, top, width, height). */
export interface RectU {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LevelZone extends RectU {
  readonly id: string;
  readonly type: ZoneType;
  /** Camera zones only: the zoom while inside, or null for the normal view. */
  readonly zoom: number | null;
}

/** A kinematic platform (spec section 5.2 `moving_platform`). Path points are top-left corners. */
export interface PlatformDef {
  readonly id: string;
  readonly path: readonly { readonly x: number; readonly y: number }[];
  readonly w: number;
  readonly h: number;
  readonly speedUps: number;
  readonly waitTicks: number;
  readonly oneWay: boolean;
}

export const ENEMY_ARCHETYPES = ['crawler'] as const;
export type EnemyArchetype = (typeof ENEMY_ARCHETYPES)[number];

/** Enemy spawn: feet position, facing, and optional patrol bounds for its center x (world units). */
export interface EnemySpawn {
  readonly id: string;
  readonly archetype: EnemyArchetype;
  readonly x: number;
  readonly y: number;
  readonly facing: 1 | -1;
  readonly patrol: { readonly minX: number; readonly maxX: number } | null;
}

/** A point object: checkpoints and exits are bottom-anchored (feet); shards are centered. */
export interface LevelPoint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export interface Level {
  readonly id: string;
  readonly planet: PlanetId;
  readonly nameKey: string;
  readonly musicId: string;
  readonly parTimeSec: number | null;
  readonly widthTiles: number;
  readonly heightTiles: number;
  /** The ASCII rows, kept for renderers and tools. */
  readonly rows: readonly string[];
  /** Row-major tile flags, `widthTiles * heightTiles` entries. */
  readonly tiles: Uint8Array;
  /** Row-major `SLOPES` indexes (0 = none), same layout as `tiles`. */
  readonly slopes: Uint8Array;
  /** Player spawn, feet position in world units. */
  readonly spawn: { readonly x: number; readonly y: number };
  readonly platforms: readonly PlatformDef[];
  readonly enemies: readonly EnemySpawn[];
  /** Every shard in the level (shard lines expanded), centers in world units. */
  readonly shards: readonly LevelPoint[];
  readonly checkpoints: readonly LevelPoint[];
  readonly exits: readonly LevelPoint[];
  readonly zones: readonly LevelZone[];
  /** FNV-1a over the canonical JSON of the validated source; goes into replays. */
  readonly hash: string;
}

/** Hard limits (spec section 5.6): the network encodes positions as Uint16 half-units. */
export const LEVEL_LIMITS = {
  maxWidthTiles: 400,
  maxHeightTiles: 200,
  maxPlatforms: 64,
  maxZones: 256,
  maxEnemies: 256,
  maxShards: 1024,
  maxCheckpoints: 64,
} as const;
