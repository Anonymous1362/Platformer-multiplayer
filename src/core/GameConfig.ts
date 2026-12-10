import { canonicalJson, fnv1aHex } from './Hash';

/**
 * Every gameplay constant lives here (N9, spec section 13.3). Values come from spec sections 3.4 and 4.1
 * and grow pass by pass. Changing any value changes CONFIG_HASH, which deliberately invalidates golden
 * replays and blocks multiplayer between mismatched builds.
 */
export const GameConfig = {
  sim: {
    tickRate: 60,
    maxFrameDeltaMs: 100,
    maxStepsPerFrame: 4,
    stateHashIntervalTicks: 60,
    maxPlayers: 4,
    entityCapacity: 4096,
  },
  world: {
    tileSizeU: 64,
    cameraHeightU: 1080,
  },
  input: {
    /** Stick axes are quantized to this many steps per direction (matches the i8 network encoding). */
    axisSteps: 127,
    /**
     * Seven bits, kept so the replay and network layout keep their meaning. In use: jump (bit 0), gadget
     * (bit 4) and interact (bit 5); bits 1–3 and 6 (roll, shoot, parry, aim) are unused since Step 4c.
     */
    heldMask: 0b1111111,
    aimLimitMrad: 3142,
    downThreshold: 0.6,
  },
  /** Kes's moves (docs/GAME_DESIGN.md §3.1, approved 2026-12-04; replaces spec §4.1). */
  player: {
    /** Standing collider (Kes is 104 u tall with the helmet; the collider stops below it). */
    colliderU: { width: 40, height: 88 },
    /** Crouching fits 1-tile gaps; sliding fits 48 u gaps. */
    crouchHeightU: 56,
    slideHeightU: 48,
    hurtboxU: { width: 32, height: 76 },
    /**
     * Analog pace (Step 4e part 2, like Inside): the stick's distance sets the speed. |moveX| at the
     * deadzone tiptoes; the band `walkStick`..`walkStickTop` walks (a thumb held near the middle walks
     * steadily, and the keyboard's Walk key sends 0.5); `runStick` or past it runs; the speed blends
     * linearly in between.
     */
    tiptoeSpeedUps: 60,
    walkSpeedUps: 140,
    runSpeedUps: 330,
    /** Crawling (the crouch collider), never faster than the pace asks. */
    crouchSpeedUps: 100,
    walkStick: 0.45,
    walkStickTop: 0.6,
    runStick: 0.85,
    /** |moveX| below this is no horizontal intent. */
    stickDeadzone: 0.2,
    /** 0 to run in 0.15 s; run to a stop in 0.13 s. */
    groundAccelUps2: 2200,
    groundDecelUps2: 2540,
    /** Reversing above `minSpeedUps` skids: 0.12 s from a run. */
    skid: { minSpeedUps: 240, decelUps2: 2750, ms: 120 },
    /** Uphill speed on 45° and 26.6° slopes; downhill keeps full speed. */
    uphillFactor: { steep: 0.75, gentle: 0.9 },
    gravityRiseUps2: 2500,
    gravityFallUps2: 3250,
    terminalFallUps: 2100,
    /** The fixed jump's apex, the same on every planet (the take-off speed follows from it). */
    jumpApexU: 72,
    /** Air steering: up to this share of run speed either way around the take-off speed. */
    airSteerFraction: 0.35,
    /**
     * The air brake (Step 4e part 2): pushing against the take-off direction slows Kes by up to this share
     * of run speed instead, so a running jump can still land on a narrow ledge.
     */
    airBrakeFraction: 0.5,
    airAccelUps2: 1500,
    coyoteMs: 90,
    /** A jump pressed this long before landing still jumps as the feet touch down (Inside's late jumps). */
    jumpBufferMs: 150,
    cornerCorrectionU: 10,
    /** Walking or sliding lifts the feet onto anything this low; in the air only small lips. */
    stepUpGroundU: 48,
    stepUpAirU: 14,
    /** Walking down slopes and small drops keeps the feet on the ground within this distance. */
    snapDownU: 16,
    /** Running into an obstacle up to 1 tile tall climbs onto it. */
    vault: { maxHeightU: 64, ms: 350 },
    /**
     * Ledges: the hands reach `reachU` above the feet; an edge is caught when the falling hands pass it
     * (or are up to `catchU` below it), within `sideReachU` of a wall Kes faces. `regrabLockMs` after a drop.
     */
    ledge: { reachU: 128, catchU: 24, sideReachU: 8, climbMs: 550, shimmyUps: 70, regrabLockMs: 250 },
    /**
     * Down at the edge of solid ground lowers Kes over it to hang (Step 4e part 2): the edge must be within
     * `reachU` of his body's side; the move takes `ms` (over the edge, then down).
     */
    lowerHang: { reachU: 24, ms: 400 },
    /** Landing speeds, as fall heights in tiles at 1.0 g (low gravity forgives more). */
    hardLanding: { fromTiles: 4.5, ms: 500 },
    fallDeathFromTiles: 7.5,
    /**
     * The slide (GAME_DESIGN §3.1; automatic since Step 4e part 2): running at `minSpeedUps` or more into a
     * gap only a crouch fits. Speed eases from `startUps` to `endUps` over `ms` (about 200 u), then Kes is
     * crouched. No cooldown and no invulnerability.
     */
    slide: { ms: 450, startUps: 520, endUps: 370, minSpeedUps: 260 },
    /**
     * Zones the level marks (Step 4e part 2). Sneak: near danger the pace is capped at `speedUps`, a quiet,
     * hunched sneak; stopped with low cover (an obstacle up to `coverMaxU` tall) within `coverReachU` ahead,
     * Kes ducks behind it, and holding Grab tucks him in lower. Wade: shallow water and mud slow the pace by
     * `speedFactor` (high steps).
     */
    sneak: { speedUps: 80, coverReachU: 12, coverMaxU: 64 },
    wade: { speedFactor: 0.5 },
    /**
     * Slip zones (loose, steep ground): on a slope inside one Kes slides downhill by himself at `steepUps`
     * (45°) or `gentleUps` (26.6°); pushing uphill digs his heels in (`digInFactor`), pushing downhill speeds
     * him up (`pushFactor`). `accelUps2` eases toward the speed.
     */
    slip: { steepUps: 300, gentleUps: 220, digInFactor: 0.45, pushFactor: 1.45, accelUps2: 900 },
    /** Ladders, roots and chains. `grabHalfWidthU`: how far from a column's middle Up still grabs it. */
    climb: { upUps: 120, downUps: 180, grabHalfWidthU: 24, leapVxUps: 200 },
    dropThroughGraceMs: 150,
    platformInheritCapUps: 300,
  },
  /**
   * One-hit deaths (GAME_DESIGN §4.5): the death plays, then Kes is back at the checkpoint, in control,
   * `sequenceMs` after the hit (under 1.5 s). No HP, shield, healing or weapons (Step 4c).
   */
  death: {
    sequenceMs: 1200,
  },
  /** Spec section 4.4. */
  enemies: {
    activationRangeU: 1400,
    sleepRangeU: 2200,
    engageRangeU: { x: 800, y: 450 },
    alertMs: 400,
    loseInterestMs: 2000,
    gravityUps2: 4160,
    crawler: {
      colliderU: { width: 56, height: 40 },
      patrolUps: 120,
      windupMs: 350,
      chargeUps: 260,
      chargeMaxU: 520,
      /** Charges start when the target is this close, horizontally and vertically. */
      chargeReachU: { x: 560, y: 96 },
      recoverMs: 600,
    },
  },
  /** Spec sections 3.5 and 4.3; M5 enlarged pickup radius. */
  pickups: {
    shardRadiusU: 44,
    /** A shard within this reach comes to Kes's hand (GAME_DESIGN §9.3). */
    magnetRadiusU: 65,
    magnetUps: 600,
    shardSizeU: 16,
    checkpointU: { width: 64, height: 128 },
    exitU: { width: 96, height: 128 },
  },
  /**
   * Hazards kill (GAME_DESIGN §4.5). With the invulnerability or "hazards don't kill" assist, a hazard
   * sends Kes back to safe ground instead: fade out, move at the midpoint, fade in, control at the end.
   */
  hazard: {
    respawnFadeMs: 500,
    safeGroundMinAgeMs: 1000,
    safeGroundClearanceTiles: 2,
  },
  /** Spec section 13.5. */
  collision: {
    oneWaySnapU: 6,
    /** Anything moving farther than this in one tick is split into sub-steps (N3). */
    maxStepU: 32,
    /** Feet within this distance of a moving platform's top count as standing on it. */
    platformSupportU: 0.01,
  },
  planets: {
    kepler: { gravity: 0.58 },
    vulcanis: { gravity: 1.05 },
    cryos: { gravity: 0.95 },
    aether: { gravity: 0.75 },
    obsidian: { gravity: 1 },
  },
  environment: {
    ice: { accelFactor: 0.5, decelFactor: 0.25 },
    wind: { accelUps2: 900, groundedFactor: 0.3, maxAddedUps: 360 },
    zeroG: { thrustUps2: 1600, maxSpeedUps: 360, dragPerS: 1.5, pushOffUps: 520 },
    grapple: { rangeU: 320, zipUps: 1400, releaseVyUps: -600, releaseVxUps: 420, cooldownMs: 400 },
  },
  /** Percentages relative to Normal (spec section 3.4). */
  difficulty: {
    easy: {
      telegraphPct: 100,
      checkpointDensityPct: 100,
    },
    normal: {
      telegraphPct: 100,
      checkpointDensityPct: 100,
    },
    hard: {
      telegraphPct: 90,
      checkpointDensityPct: 100,
    },
    drift_plus: {
      telegraphPct: 80,
      checkpointDensityPct: 50,
    },
    minTelegraphMs: 300,
  },
} as const;

export type GameConfigShape = typeof GameConfig;

/** Seconds per simulation tick (contract). */
export const DT = 1 / GameConfig.sim.tickRate;

/** Milliseconds to whole ticks at 60 Hz, rounded to the nearest tick (spec section 4.1). */
export function msToTicks(ms: number): number {
  return Math.round((ms * GameConfig.sim.tickRate) / 1000);
}

/** Tick counts derived once at module load. */
export const Ticks = {
  coyote: msToTicks(GameConfig.player.coyoteMs),
  jumpBuffer: msToTicks(GameConfig.player.jumpBufferMs),
  skid: msToTicks(GameConfig.player.skid.ms),
  vault: msToTicks(GameConfig.player.vault.ms),
  climbUp: msToTicks(GameConfig.player.ledge.climbMs),
  regrabLock: msToTicks(GameConfig.player.ledge.regrabLockMs),
  hardLanding: msToTicks(GameConfig.player.hardLanding.ms),
  slide: msToTicks(GameConfig.player.slide.ms),
  lowerHang: msToTicks(GameConfig.player.lowerHang.ms),
  dropThroughGrace: msToTicks(GameConfig.player.dropThroughGraceMs),
  enemyAlert: msToTicks(GameConfig.enemies.alertMs),
  loseInterest: msToTicks(GameConfig.enemies.loseInterestMs),
  crawlerWindup: msToTicks(GameConfig.enemies.crawler.windupMs),
  crawlerRecover: msToTicks(GameConfig.enemies.crawler.recoverMs),
  deathSequence: msToTicks(GameConfig.death.sequenceMs),
  hazardRespawn: msToTicks(GameConfig.hazard.respawnFadeMs),
  safeGroundMinAge: msToTicks(GameConfig.hazard.safeGroundMinAgeMs),
} as const;

const P = GameConfig.player;
const FALL_U_PER_TILE = GameConfig.world.tileSizeU;

/**
 * Landing speeds (u/s) derived once: the speed of a fall of so many tiles at 1.0 g. Thresholds are speeds,
 * so a planet's lower gravity lets Kes survive longer falls (GAME_DESIGN §3.1).
 */
export const LandingSpeeds = {
  hard: Math.sqrt(2 * P.gravityFallUps2 * P.hardLanding.fromTiles * FALL_U_PER_TILE),
  death: Math.sqrt(2 * P.gravityFallUps2 * P.fallDeathFromTiles * FALL_U_PER_TILE),
} as const;

/**
 * Take-off speed of the fixed jump on a planet. Semi-implicit Euler loses about v·dt/2 of height, so
 * v = sqrt(2·g·apex) + g·dt/2 puts the discrete apex on `jumpApexU` at every gravity.
 */
export function jumpVelocity(planetGravity: number): number {
  const g = P.gravityRiseUps2 * planetGravity;
  return Math.sqrt(2 * g * P.jumpApexU) + (g * DT) / 2;
}

/** FNV-1a over the canonical JSON of a config. */
export function configHashOf(config: unknown): string {
  return fnv1aHex(canonicalJson(config));
}

/** Goes into replays, the multiplayer handshake, and the debug overlay. */
export const CONFIG_HASH: string = configHashOf(GameConfig);
