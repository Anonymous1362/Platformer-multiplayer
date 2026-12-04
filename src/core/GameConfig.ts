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
    /** Six buttons (jump, roll, shoot, parry, gadget, interact) plus the AimManual flag. */
    heldMask: 0b1111111,
    aimLimitMrad: 3142,
    downThreshold: 0.6,
  },
  /** Kes's moves (docs/GAME_DESIGN.md §3.1, approved 2026-12-04; replaces spec §4.1). */
  player: {
    /** Standing collider (Kes is 104 u tall with the helmet; the collider stops below it). */
    colliderU: { width: 40, height: 88 },
    /** Crouching fits 1-tile gaps; rolling fits 48 u gaps. */
    crouchHeightU: 56,
    rollHeightU: 48,
    hurtboxU: { width: 32, height: 76 },
    walkSpeedUps: 140,
    runSpeedUps: 330,
    crouchSpeedUps: 100,
    /** |moveX| at or above this runs, below it walks (a stick part-way, the keyboard Walk key). */
    runStickThreshold: 0.65,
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
    airAccelUps2: 1500,
    coyoteMs: 90,
    jumpBufferMs: 120,
    cornerCorrectionU: 10,
    /** Walking or rolling lifts the feet onto anything this low; in the air only small lips. */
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
    /** Landing speeds, as fall heights in tiles at 1.0 g (low gravity forgives more). */
    hardLanding: { fromTiles: 4.5, ms: 500 },
    fallDeathFromTiles: 7.5,
    /** Ground only; dodges attacks between `iframesFromMs` and `iframesToMs`; never falls or traps. */
    roll: { distanceU: 190, ms: 400, iframesFromMs: 60, iframesToMs: 300, cooldownMs: 350 },
    /** Ladders, roots and chains. `grabHalfWidthU`: how far from a column's middle Up still grabs it. */
    climb: { upUps: 120, downUps: 180, grabHalfWidthU: 24, leapVxUps: 200 },
    dropThroughGraceMs: 150,
    platformInheritCapUps: 300,
  },
  /** Spec section 4.3. */
  health: {
    baseHp: 100,
    baseShield: 40,
    shieldDelayMs: 3000,
    shieldRegenPerS: 20,
    hurtInvulnMs: 800,
    deathSequenceMs: 1200,
  },
  /** Spec sections 4.2 and 4.3. */
  combat: {
    knockback: { vxUps: 280, vyUps: -320, controlLockMs: 200 },
    autoAim: { coneHalfAngleDeg: 30, rangeU: 900 },
    heat: { max: 100, dissipateFiringPerS: 12, dissipateIdlePerS: 40, ventMs: 1200 },
    projectile: { radiusU: 6, maxRangeU: 1200 },
    /** Muzzle offset from the player's feet: forward along the facing, and up. */
    muzzleU: { forward: 28, up: 52 },
  },
  /** Spec section 4.7. */
  weapons: {
    pulse_blaster: { fireIntervalMs: 200, damage: 10, speedUps: 750, heatPerShot: 4 },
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
      hp: 30,
      colliderU: { width: 56, height: 40 },
      patrolUps: 120,
      windupMs: 350,
      chargeUps: 260,
      chargeMaxU: 520,
      /** Charges start when the target is this close, horizontally and vertically. */
      chargeReachU: { x: 560, y: 96 },
      contactDamage: 15,
      recoverMs: 600,
      shards: 3,
    },
  },
  /** Spec sections 3.5 and 4.3; M5 enlarged pickup radius. */
  pickups: {
    shardRadiusU: 44,
    /** shard_magnet Lv0 (spec 4.8). */
    magnetRadiusU: 65,
    magnetUps: 600,
    shardSizeU: 16,
    dropPopVyUps: -380,
    dropSpreadVxUps: 140,
    checkpointU: { width: 64, height: 128 },
    exitU: { width: 96, height: 128 },
  },
  hazard: {
    damage: 25,
    /** Fade out, move to safe ground at the midpoint, fade in; control returns at the end. */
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
      damageTakenPct: 50,
      enemyFireRatePct: 75,
      enemyHpPct: 80,
      bossHpPct: 80,
      elitePct: 0,
      telegraphPct: 100,
      checkpointDensityPct: 100,
      bossPhaseCheckpoints: true,
      starfallParryWindowMs: 600,
    },
    normal: {
      damageTakenPct: 100,
      enemyFireRatePct: 100,
      enemyHpPct: 100,
      bossHpPct: 100,
      elitePct: 0,
      telegraphPct: 100,
      checkpointDensityPct: 100,
      bossPhaseCheckpoints: false,
      starfallParryWindowMs: 300,
    },
    hard: {
      damageTakenPct: 120,
      enemyFireRatePct: 110,
      enemyHpPct: 115,
      bossHpPct: 115,
      elitePct: 10,
      telegraphPct: 90,
      checkpointDensityPct: 100,
      bossPhaseCheckpoints: false,
      starfallParryWindowMs: 300,
    },
    drift_plus: {
      damageTakenPct: 130,
      enemyFireRatePct: 100,
      enemyHpPct: 115,
      bossHpPct: 115,
      elitePct: 30,
      telegraphPct: 80,
      checkpointDensityPct: 50,
      bossPhaseCheckpoints: false,
      starfallParryWindowMs: 300,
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
  roll: msToTicks(GameConfig.player.roll.ms),
  rollIframesFrom: msToTicks(GameConfig.player.roll.iframesFromMs),
  rollIframesTo: msToTicks(GameConfig.player.roll.iframesToMs),
  rollCooldown: msToTicks(GameConfig.player.roll.cooldownMs),
  dropThroughGrace: msToTicks(GameConfig.player.dropThroughGraceMs),
  hurtInvuln: msToTicks(GameConfig.health.hurtInvulnMs),
  knockbackLock: msToTicks(GameConfig.combat.knockback.controlLockMs),
  vent: msToTicks(GameConfig.combat.heat.ventMs),
  blasterInterval: msToTicks(GameConfig.weapons.pulse_blaster.fireIntervalMs),
  enemyAlert: msToTicks(GameConfig.enemies.alertMs),
  loseInterest: msToTicks(GameConfig.enemies.loseInterestMs),
  crawlerWindup: msToTicks(GameConfig.enemies.crawler.windupMs),
  crawlerRecover: msToTicks(GameConfig.enemies.crawler.recoverMs),
  shieldDelay: msToTicks(GameConfig.health.shieldDelayMs),
  deathSequence: msToTicks(GameConfig.health.deathSequenceMs),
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
