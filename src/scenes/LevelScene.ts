import Phaser from 'phaser';
import {
  BOOT_READY_EVENT,
  type GameServices,
  type LevelControls,
  type ReplayStatus,
  type SimProbe,
} from '../app/GameServices';
import { RecoveryScreen } from '../app/RecoveryScreen';
import { cameraZoomFor } from '../app/Viewport';
import { FixedLoop } from '../core/FixedLoop';
import type { InputFrame } from '../core/InputTypes';
import { CHECKPOINT_TICKS, framesFromRuns, ReplayRecorder, type Replay } from '../core/Replay';
import { hashWorld } from '../core/StateHash';
import { GameConfig } from '../core/GameConfig';
import { parseLevel } from '../core/level/AsciiParser';
import type { Level } from '../core/level/LevelTypes';
import {
  assistBits,
  type Assists,
  type PlayerMode,
  type PlayerState,
  type WorldState,
} from '../core/SimulationTypes';
import { createWorld, setupFor, WorldSimulation } from '../core/WorldSimulation';
import { NO_STANDING_HINTS, standingHints } from '../core/player/Standing';
import { CAPTION_KEYS, CaptionQueue, captionDirection } from '../audio/Captions';
import { GameAudio, type SfxPlayer } from '../audio/GameAudio';
import { CaptionView } from '../hud/CaptionView';
import { HudView } from '../hud/HudView';
import type { PauseAction } from '../ui/screens/Screens';
import type { FollowSubject } from '../render/fx/CameraFeel';
import {
  CameraFraming,
  DEFAULT_CAMERA_STYLE,
  levelFloorProbe,
  type FramingSubject,
  type FramingView,
  type ThreatPoint,
} from '../render/fx/CameraFraming';
import { CameraRig } from '../render/fx/CameraRig';
import { Effects } from '../render/fx/Effects';
import { FallTracker } from '../render/fx/FallTracker';
import { PARTICLE_CAPS, type FxPrefs, type QualityTier } from '../render/fx/FxMath';
import { fxPrefs, levelDifficulty } from '../settings/Derived';
import { Particles } from '../render/fx/Particles';
import { ScreenFx } from '../render/fx/ScreenFx';
import { LevelView } from '../render/world/LevelView';
import { BackdropView } from '../render/world/BackdropView';
import { BeaconField } from '../render/world/BeaconField';
import { CrystalField } from '../render/world/CrystalField';
import { parseDressing } from '../render/world/Dressing';
import { ForegroundView, type KeepClear } from '../render/world/ForegroundView';
import { HEARTSTAR, lookFor } from '../render/world/LookB';
import { PostChain } from '../render/fx/PostChain';
import { registerRimLight } from '../render/fx/RimLight';
import { LEVELS, levelFromSearch } from './Levels';
import { capturePoses, type PrevPoses } from '../render/world/Poses';
import { LEVEL_TEXTURES, PARALLAX_TEXTURES } from '../render/world/TextureKeys';
import { Palette, UiTokens, semanticColors, worldColors } from '../theme/ThemePalette';

const TILE = GameConfig.world.tileSizeU;

/** Settings → Particles overrides the tier's particle cap (null follows the tier). */
function particleTierFor(particles: 'low' | 'medium' | 'high' | null, tier: QualityTier): QualityTier {
  if (particles === null) return tier;
  return particles === 'low' ? 'battery' : particles === 'medium' ? 'balanced' : 'high';
}
const PLAYER_H = GameConfig.player.colliderU.height;
/** Modes in which Kes holds on to something: the camera's height settles on him (GAME_DESIGN §3.3). */
const HOLDING: ReadonlySet<PlayerMode> = new Set([
  'hang',
  'hangBar',
  'ladder',
  'climbUp',
  'vault',
  'lowerHang',
]);
/** Crawlers in these modes are chasing Kes: the frame pulls back and keeps them in view. */
const CHASING = new Set(['alert', 'engage', 'windup', 'attack']);

/** The player as the camera frames it: the drawn feet, his velocity, facing, and footing. */
function framingSubject(p: PlayerState, pose: { readonly x: number; readonly y: number }): FramingSubject {
  return {
    x: pose.x,
    y: pose.y,
    vx: p.vx,
    vy: p.vy,
    facing: p.facing,
    supported: p.grounded || HOLDING.has(p.mode),
  };
}

/** What the soft follow keeps in frame: the drawn body and its velocity. */
function followSubject(p: PlayerState, pose: { readonly x: number; readonly y: number }): FollowSubject {
  return { x: pose.x, y: pose.y, vx: p.vx, vy: p.vy, heightU: PLAYER_H };
}

/** Every creature near enough to be simulated: the frame shares the screen with it (GAME_DESIGN §3.3). */
function threatsIn(world: WorldState): ThreatPoint[] {
  return world.enemies
    .filter((e) => !e.asleep)
    .map((e) => ({ x: e.x, y: e.y, chasing: CHASING.has(e.mode) }));
}

interface Run {
  readonly level: Level;
  readonly world: WorldState;
  readonly sim: WorldSimulation;
  readonly loop: FixedLoop;
  readonly view: LevelView;
  readonly backdrop: BackdropView;
  readonly crystals: CrystalField;
  readonly beacons: BeaconField;
  readonly front: ForegroundView;
  readonly post: PostChain;
  readonly rim: boolean;
  readonly set: boolean;
  readonly rig: CameraRig;
  readonly framing: CameraFraming;
  /** Kes respawned this tick: the camera cuts to him instead of gliding across the level. */
  snapCamera: boolean;
  readonly effects: Effects;
  readonly screen: ScreenFx;
  readonly hud: HudView | null;
  readonly captionView: CaptionView | null;
  readonly captions: CaptionQueue;
  readonly audio: GameAudio;
  readonly falls: FallTracker;
  readonly tier: QualityTier;
  /** Every live run is recorded, so it can be exported as a replay (M1). */
  readonly recorder: ReplayRecorder;
  /** Set when the level plays a replay back instead of reading input. */
  readonly playback: Playback | null;
  prev: PrevPoses;
  /** Effect clock: advances only while the game runs, so effects freeze with the pause. */
  fxTimeMs: number;
}

interface Playback {
  readonly replay: Replay;
  readonly streams: Generator<InputFrame>[];
  readonly speed: number;
  ticks: number;
  done: boolean;
  finalHash: string | null;
  firstDivergenceTick: number | null;
}

/** Scene data for a restart that plays a replay back. */
interface LevelSceneData {
  readonly replay?: Replay;
  readonly speed?: number;
}

function isLevelSceneData(data: unknown): data is LevelSceneData {
  return typeof data === 'object' && data !== null;
}

/**
 * Plays one level: a fixed 60 Hz loop feeding the deterministic simulation one merged `InputFrame` per
 * tick; render interpolation, effects, camera feel, and the HUD never feed back into it (spec 13.7).
 * Pause opens a menu with Resume and Restart; a lost WebGL context pauses until it is restored (N13).
 * Level selection arrives with the scene flow in Pass 2D.
 */
export class LevelScene extends Phaser.Scene {
  private readonly services: GameServices;
  private run: Run | null = null;
  private paused = false;
  private contextLost = false;
  private restarting = false;
  private menuShown = false;
  private failed = false;
  private crashPending = false;
  private runCount = 0;
  private recovery: RecoveryScreen | null = null;
  private readonly notices = new Map<string, HTMLElement>();

  constructor(services: GameServices) {
    super('LevelScene');
    this.services = services;
  }

  init(): void {
    // Scene boundary: the only place late-arriving textures replace their fallbacks (M3).
    this.services.assets.applyPendingSwaps();
  }

  create(data?: unknown): void {
    // The scene object survives restarts: reset every per-run field.
    this.runCount += 1;
    this.paused = false;
    this.contextLost = false;
    this.restarting = false;
    this.failed = false;
    this.crashPending = false;
    this.menuShown = false;
    this.recovery = null;
    this.services.input.touchView?.setSuppressed(false);

    const levelId = levelFromSearch(window.location.search);
    const entry = LEVELS[levelId];
    const parsed = parseLevel(JSON.parse(entry.raw) as unknown);
    if (!parsed.ok) throw new Error(`${levelId} failed validation: ${parsed.errors.join('; ')}`);
    const level = parsed.level;
    const replay = isLevelSceneData(data) ? (data.replay ?? null) : null;
    // A new run takes difficulty and assists from Settings (spec 3.4: they apply at the next restart);
    // a replay brings its own.
    const settings = this.services.settings.get();
    const assists: Assists = {
      invulnerable: settings.gameplay.invulnerable,
      hazardNoDamage: settings.gameplay.hazardNoDamage,
    };
    const setup =
      replay?.setup ??
      setupFor(level, {
        seed: 1,
        difficulty: levelDifficulty(settings, false),
        playerCount: 1,
        ...(assistBits(assists) !== 0 ? { assists } : {}),
      });
    const world = createWorld(setup, level);
    const sim = new WorldSimulation(level, { assertFinite: import.meta.env.DEV });
    // System setting plus the Reduce motion override; read once per level start.
    const reducedMotion = this.services.ui.prefs.reduced;
    // Quality tier (O6): picked at boot, adapted at runtime, applied here at the scene boundary.
    const tier: QualityTier = this.services.safeMode ? 'battery' : this.services.quality.takeTierForScene();
    const playback: Playback | null = replay
      ? {
          replay,
          streams: replay.inputs.map((runs) => framesFromRuns(runs)),
          speed: Math.min(8, Math.max(1, Math.round(isLevelSceneData(data) ? (data.speed ?? 1) : 1))),
          ticks: 0,
          done: false,
          finalHash: null,
          firstDivergenceTick: null,
        }
      : null;

    this.services.assets.ensure([...PARALLAX_TEXTURES, ...LEVEL_TEXTURES]);
    const widthU = level.widthTiles * TILE;
    const heightU = level.heightTiles * TILE;
    const camera = this.cameras.main;
    camera.setBackgroundColor(Palette.night);
    camera.setBounds(0, 0, widthU, heightU);
    this.layout();

    // Look B (Art Bible): what this tier draws, and the level's render-only dressing.
    const look = lookFor(tier, settings.graphics.postEffects);
    const rim = look.rim && registerRimLight(this.game.renderer);
    const dressing = parseDressing(entry.dressing);
    if (dressing.error) this.services.log.warn('level', `dressing ignored: ${dressing.error}`);
    // A rendered set (spec §0.9) replaces the tile rock only when every chunk of it really loaded.
    const play = dressing.dressing.play ?? [];
    this.services.assets.ensure(play.map((p) => p.key));
    const art =
      dressing.dressing.terrain === 'art' &&
      play.length > 0 &&
      play.every((p) => this.services.assets.statusOf(p.key) === 'loaded')
        ? play
        : null;
    const backdrop = new BackdropView(this, heightU, tier, {
      layers: settings.graphics.parallaxLayers,
      intensity: settings.graphics.backgroundIntensity / 100,
      postEffects: settings.graphics.postEffects,
      reducedMotion,
      wreckAtX: dressing.dressing.wreck?.x ?? null,
      backdropAt: dressing.dressing.backdropAt ?? null,
    });
    let fx = fxPrefs(settings);
    // The colorblind palette recolors in-world effects from the next level start; captions and menus
    // follow it at once.
    const colors = worldColors(semanticColors(settings.accessibility.colorblind));
    const applyHudStyle = (): void => {
      const a = this.services.settings.get().accessibility;
      hud?.setHighContrast(a.highContrastHud);
      captionView?.setHighContrast(a.highContrastHud);
    };
    const offSettings = this.services.settings.subscribe(() => {
      const next = this.services.settings.get();
      fx = fxPrefs(next);
      applyHudStyle();
    });
    const readFx = (): FxPrefs => fx;
    const view = new LevelView(this, level, world, reducedMotion, colors, rim, art);
    const rig = new CameraRig(camera, reducedMotion, readFx);
    const screen = new ScreenFx(this, readFx);
    const particleTier = particleTierFor(settings.graphics.particles, tier);
    const particles = new Particles(this, PARTICLE_CAPS[particleTier]);
    const crystals = new CrystalField(this, dressing.dressing.crystals, {
      reducedMotion,
      sparks: look.crystalSparks,
    });
    const beacons = new BeaconField(this, dressing.dressing.beacons ?? [], reducedMotion);
    const front = new ForegroundView(this, dressing.dressing.front);
    const post = new PostChain(this, camera, look);
    const effects = new Effects(this, {
      prefs: readFx,
      colors,
      savedLabel: () => this.services.i18n.get().t('level.saved'),
      particles,
      camera: rig,
      screen,
      level,
      reducedMotion,
    });
    const parent = this.game.canvas.parentElement;
    const hud = parent ? new HudView(parent) : null;
    // Captions belong to the HUD layer (no extra node under #game-root).
    const captionView = hud ? new CaptionView(hud.element) : null;
    const captions = new CaptionQueue();
    applyHudStyle();
    // Captions (spec 7.5) hook the sounds GameAudio plays; they show even when the game is muted.
    const engine = this.services.audio;
    let listenerX = 0;
    let viewWidthU = 1920;
    const captioned: SfxPlayer = {
      play: (key, options) => {
        const captionKey = CAPTION_KEYS[key];
        if (captionKey)
          captions.add(captionKey, captionDirection(options?.x, listenerX, viewWidthU), performance.now());
        return engine.play(key, options);
      },
      stop: (id) => {
        engine.stop(id);
      },
      duck: (db, holdMs) => {
        engine.duck(db, holdMs);
      },
      setListener: (x, width) => {
        listenerX = x;
        viewWidthU = width;
        engine.setListener(x, width);
      },
    };

    const player = world.players[0];
    const framing = new CameraFraming(level.zones, levelFloorProbe(level));
    rig.setBounds({ x: 0, y: 0, w: widthU, h: heightU });
    if (player)
      rig.snap(framing.reset(framingSubject(player, player), this.designView(), DEFAULT_CAMERA_STYLE));
    this.run = {
      level,
      world,
      sim,
      loop: new FixedLoop(),
      view,
      backdrop,
      crystals,
      beacons,
      front,
      post,
      rim,
      set: art !== null,
      rig,
      framing,
      snapCamera: false,
      effects,
      screen,
      hud,
      captionView,
      captions,
      audio: new GameAudio(captioned, level),
      falls: new FallTracker(),
      tier,
      recorder: new ReplayRecorder(setup),
      playback,
      prev: capturePoses(world),
      fxTimeMs: 0,
    };
    if (playback) this.showNotice('replay-status', `Replay · ${String(replay?.ticks ?? 0)} ticks`, '8%');

    const input = this.services.input;
    input.router.releaseAll();
    const offInterrupt = input.onInterrupted(() => {
      this.setPaused(true);
    });
    const onResize = (): void => {
      this.layout();
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);

    // N13: a lost WebGL context pauses the level; Phaser rebuilds its GPU resources on restore.
    const renderer = this.game.renderer;
    const onLost = (): void => {
      this.contextLost = true;
      this.setPaused(true);
      this.showNotice('context-lost', this.services.i18n.get().t('level.restoring'), '42%');
    };
    const onRestored = (): void => {
      this.contextLost = false;
      this.removeNotice('context-lost');
    };
    renderer.on(Phaser.Renderer.Events.LOSE_WEBGL, onLost);
    renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, onRestored);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      // M6 and N13: a scene change releases all input and every listener and DOM node it added.
      input.router.releaseAll();
      offSettings();
      offInterrupt();
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      renderer.off(Phaser.Renderer.Events.LOSE_WEBGL, onLost);
      renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, onRestored);
      this.run?.audio.pause();
      this.run?.post.destroy(camera);
      this.hidePause();
      this.recovery?.destroy();
      this.recovery = null;
      hud?.destroy();
      captionView?.destroy();
      for (const node of this.notices.values()) node.remove();
      this.notices.clear();
      this.services.probe.current = null;
      if (this.services.level.current === controls) this.services.level.current = null;
      this.run = null;
    });

    const controls: LevelControls = {
      restart: () => {
        this.restartLevel();
      },
      exportReplay: () => {
        const r = this.run;
        if (!r) throw new Error('no running level');
        return r.recorder.finish(hashWorld(r.world));
      },
      playReplay: (replayToPlay, speed) => {
        if (replayToPlay.setup.levelId !== level.id || replayToPlay.setup.levelHash !== level.hash) {
          return `replay is for ${replayToPlay.setup.levelId} (${replayToPlay.setup.levelHash}), not ${level.id} (${level.hash})`;
        }
        this.restartLevel({ replay: replayToPlay, speed });
        return null;
      },
      replayStatus: () => this.replayStatus(),
      crashNextUpdate: () => {
        this.crashPending = true;
      },
    };
    this.services.level.current = controls;
    this.services.probe.current = () => this.probe();
    this.services.log.info('level', `start ${level.id}`, { tier, replay: replay !== null });
    this.game.events.emit(BOOT_READY_EVENT);
  }

  private replayStatus(): ReplayStatus | null {
    const pb = this.run?.playback;
    if (!pb) return null;
    return {
      ticks: pb.ticks,
      total: pb.replay.ticks,
      done: pb.done,
      finalHash: pb.finalHash,
      expectedHash: pb.replay.finalHash,
      matches: pb.done ? pb.finalHash === pb.replay.finalHash : null,
      firstDivergenceTick: pb.firstDivergenceTick,
    };
  }

  private layout(): void {
    const zoom = cameraZoomFor(this.scale.gameSize.height);
    this.cameras.main.setZoom(zoom);
    this.run?.rig.setBaseZoom(zoom);
  }

  /** The world units the normal view shows (1080 u tall; as wide as the stage's aspect allows). */
  private designView(): FramingView {
    const zoom = cameraZoomFor(this.scale.gameSize.height);
    return { w: this.scale.gameSize.width / zoom, h: this.scale.gameSize.height / zoom };
  }

  private setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    // M6: pausing releases all input; resuming never simulates the paused time (spec 13.2).
    this.services.input.router.releaseAll();
    this.run?.loop.reset();
    this.hidePause();
    if (paused) this.run?.audio.pause();
    this.services.audio.play(paused ? 'sfx_ui_tap' : 'sfx_ui_back');
    if (paused) this.showPause();
  }

  private showPause(): void {
    this.menuShown = true;
    // Menus cover the game: the touch controls would only draw over them.
    this.services.input.touchView?.setSuppressed(true);
    this.services.ui.show({
      id: 'pause',
      perfShown: this.services.perf.shown(),
      carriedShards: this.run?.world.run.shardsCarried ?? 0,
      onAction: (action) => {
        this.onPauseAction(action);
      },
    });
  }

  private hidePause(): void {
    if (!this.menuShown) return;
    this.menuShown = false;
    this.services.input.touchView?.setSuppressed(false);
    this.services.ui.hide();
  }

  private isRestarting(): boolean {
    return this.restarting;
  }

  private onPauseAction(action: PauseAction): void {
    if (action === 'restart') {
      this.restartLevel();
      return;
    }
    if (action === 'quit') {
      this.quitToTitle();
      return;
    }
    if (action === 'perf') {
      // Toggle the overlay; the menu stays open on the same item (the screen re-renders in place).
      this.services.perf.toggle();
      this.showPause();
      return;
    }
    if (this.contextLost) {
      // Nothing can draw until the context is back: stay paused with a fresh menu.
      this.paused = false;
      this.setPaused(true);
      return;
    }
    this.setPaused(false);
  }

  /** A clean scene restart (the shutdown handler tears everything down); optionally into a replay. */
  private restartLevel(data?: LevelSceneData): void {
    if (this.restarting) return;
    this.restarting = true;
    this.hidePause();
    this.scene.restart(data);
  }

  /** Quit to title: fade through deep space, then switch scenes while the screen is covered. */
  private quitToTitle(): void {
    if (this.restarting) return;
    this.restarting = true;
    this.hidePause();
    void this.services.ui.transition('fade', () => {
      this.scene.start('TitleScene');
    });
  }

  override update(time: number, deltaMs: number): void {
    if (this.failed) return;
    try {
      if (this.crashPending) {
        this.crashPending = false;
        throw new Error('test crash (crashNextUpdate)');
      }
      this.frame(time, deltaMs);
    } catch (error: unknown) {
      this.fail(error);
    }
  }

  /** A scene error becomes a recoverable state instead of a frozen screen (spec 19.1). */
  private fail(error: unknown): void {
    this.failed = true;
    const message = error instanceof Error ? error.message : String(error);
    this.services.log.error('scene', `LevelScene update failed: ${message}`, {
      stack: error instanceof Error ? error.stack : undefined,
      tick: this.run?.world.tick,
    });
    this.services.input.router.releaseAll();
    this.run?.audio.pause();
    this.hidePause();
    const parent = this.game.canvas.parentElement;
    if (!parent) return;
    this.recovery = new RecoveryScreen(parent, {
      role: 'error-panel',
      title: this.services.i18n.get().t('error.title'),
      message: this.services.i18n.get().t('error.levelMessage'),
      copyLabel: this.services.i18n.get().t('error.copy'),
      actions: [
        {
          id: 'restart',
          label: this.services.i18n.get().t('error.restartLevel'),
          primary: true,
          run: () => {
            this.recovery?.destroy();
            this.recovery = null;
            this.failed = false;
            this.restartLevel();
          },
        },
      ],
      diagnostics: this.services.diagnostics,
    });
  }

  private frame(_time: number, deltaMs: number): void {
    const run = this.run;
    if (!run || this.restarting) return;
    const input = this.services.input;
    // The touch gestures read where Kes stands (jump or climb, crouch or drop), from the last tick.
    const lead = run.world.players[0];
    input.setGestureContext(
      lead ? standingHints(lead, { level: run.level, platforms: run.world.platforms }) : NO_STANDING_HINTS,
    );
    input.frame();
    const pressedPause = input.router.takePause();
    if (pressedPause && !this.services.ui.closeTopModal()) {
      if (this.paused && this.contextLost) this.onPauseAction('resume');
      else this.setPaused(!this.paused);
    }
    const intents = input.takeMenuIntents();
    if (this.menuShown) this.services.ui.handleIntents(intents);
    if (this.isRestarting()) return; // a menu action may have started a restart just now

    let alpha = 1;
    const pb = run.playback;
    const live = !this.paused && !this.contextLost && !(pb?.done ?? false);
    if (live) {
      // Playback can run faster than real time: several fixed-loop passes per frame.
      for (let pass = 0; pass < (pb?.speed ?? 1); pass += 1) {
        // Assist game speed (spec 3.4) scales simulation steps per real second, never the fixed step.
        const speed = pb ? 1 : this.services.settings.get().gameplay.gameSpeed / 100;
        const result = run.loop.advance((deltaMs / 1000) * speed, () => {
          this.tick(run);
        });
        alpha = result.renderAlpha;
      }
    }
    this.draw(run, alpha, live ? deltaMs : 0);
  }

  /** One simulation tick: live input (recorded) or the next replay frame (checked every 60 ticks). */
  private tick(run: Run): void {
    const pb = run.playback;
    let frames: InputFrame[];
    if (pb) {
      if (pb.done) return;
      const next = pb.streams.map((stream) => stream.next());
      if (pb.ticks >= pb.replay.ticks || next.some((n) => n.done === true)) {
        this.finishPlayback(run, pb);
        return;
      }
      frames = next.map((n) => n.value as InputFrame);
    } else {
      frames = [this.services.input.router.nextFrame()];
      run.recorder.record(frames);
    }
    run.prev = capturePoses(run.world);
    const { events } = run.sim.step(run.world, frames, run.world.tick);
    if (pb) {
      pb.ticks += 1;
      if (pb.firstDivergenceTick === null && pb.ticks % CHECKPOINT_TICKS === 0) {
        const expected = pb.replay.checkpoints[pb.ticks / CHECKPOINT_TICKS - 1];
        if (expected !== undefined && expected !== hashWorld(run.world)) pb.firstDivergenceTick = pb.ticks;
      }
      if (pb.ticks >= pb.replay.ticks) this.finishPlayback(run, pb);
    } else {
      run.recorder.afterStep(run.world);
    }
    // Spec 13.7 step 5: each tick's events are consumed exactly once.
    const landings = run.falls.onTick(events, run.world);
    run.effects.onTick(events, run.world, landings);
    if (landings.size > 0) run.crystals.onLandings(landings, run.world, this.cameras.main.worldView);
    run.audio.onTick(events, run.world, landings);
    const leadId = run.world.players[0]?.id;
    for (const e of events) {
      if (e.type === 'levelComplete') this.showBanner(run);
      else if (e.type === 'respawned' && e.playerId === leadId) run.snapCamera = true;
    }
  }

  private finishPlayback(run: Run, pb: Playback): void {
    if (pb.done) return;
    pb.done = true;
    pb.finalHash = hashWorld(run.world);
    if (pb.finalHash !== pb.replay.finalHash && pb.firstDivergenceTick === null)
      pb.firstDivergenceTick = pb.ticks;
    const ok = pb.finalHash === pb.replay.finalHash;
    const text = ok
      ? `Replay finished · hash ${pb.finalHash} matches`
      : `Replay differs from tick ${String(pb.firstDivergenceTick ?? pb.ticks)} · ${pb.finalHash} ≠ ${pb.replay.finalHash}`;
    this.showNotice('replay-status', text, '8%');
    this.services.log[ok ? 'info' : 'warn']('replay', text);
    run.audio.pause();
  }

  private draw(run: Run, alpha: number, dtMs: number): void {
    run.fxTimeMs += dtMs;
    const camera = this.cameras.main;
    // The star's position in world space: rims on characters face it (Art Bible §3).
    const viewW = camera.width / camera.zoom;
    const viewH = camera.height / camera.zoom;
    const light = {
      x: camera.scrollX + camera.width / 2 + (HEARTSTAR.x - 0.5) * viewW,
      y: camera.scrollY + camera.height / 2 + (HEARTSTAR.y - 0.5) * viewH,
    };
    const focus = run.view.update(run.world, run.prev, alpha, run.effects, run.fxTimeMs, light);
    const lead = run.world.players[0];
    if (focus && lead) {
      const subject = framingSubject(lead, focus);
      const style = DEFAULT_CAMERA_STYLE;
      if (run.snapCamera) {
        run.snapCamera = false;
        run.rig.snap(run.framing.reset(subject, this.designView(), style));
      } else {
        const target = run.framing.update(subject, this.designView(), threatsIn(run.world), dtMs, style);
        run.rig.update(target, followSubject(lead, focus), dtMs);
      }
    }
    run.view.updateTerrain(run.rig.centerX);
    run.backdrop.update(camera, dtMs);
    const view = camera.worldView;
    run.crystals.update(dtMs, view);
    run.beacons.update(dtMs);
    const keep: KeepClear[] = [];
    for (const p of run.world.players) keep.push({ x: p.x, y: p.y, w: 48, h: PLAYER_H });
    for (const e of run.world.enemies) keep.push({ x: e.x, y: e.y, w: 72, h: 52 });
    run.front.update(camera, dtMs, keep);
    run.post.update(camera);
    run.effects.update(dtMs);
    run.screen.update(camera, dtMs);
    const translator = this.services.i18n.get();
    run.captionView?.render(
      run.captions.visible(performance.now()),
      (line) => {
        const text = translator.t(line.key);
        if (line.direction === 'left') return translator.t('caption.left', { text });
        return line.direction === 'right' ? translator.t('caption.right', { text }) : text;
      },
      this.services.settings.get().accessibility.captions,
    );
    run.audio.frame(run.world, run.rig.centerX, camera.width / camera.zoom, dtMs);
  }

  private showNotice(role: string, text: string, top: string): HTMLElement | null {
    const parent = this.game.canvas.parentElement;
    if (!parent) return null;
    this.removeNotice(role);
    const el = document.createElement('div');
    el.dataset['role'] = role;
    el.textContent = text;
    Object.assign(el.style, {
      position: 'absolute',
      left: '50%',
      top,
      transform: 'translateX(-50%)',
      padding: '14px 24px',
      borderRadius: `${String(UiTokens.radius.pill)}px`,
      background: UiTokens.bgPanel,
      color: UiTokens.textPrimary,
      font: '700 20px system-ui, sans-serif',
      pointerEvents: 'none',
      whiteSpace: 'nowrap',
      zIndex: '11',
    });
    parent.append(el);
    this.notices.set(role, el);
    return el;
  }

  private removeNotice(role: string): void {
    this.notices.get(role)?.remove();
    this.notices.delete(role);
  }

  /** Level complete: a short banner (the results screen arrives with the scene flow, Pass 2D). */
  private showBanner(run: Run): void {
    const shards = run.world.run.shardsBanked;
    const text = this.services.i18n.get().t('level.complete', { count: shards });
    if (!this.showNotice('level-complete', text, '30%')) return;
    this.time.delayedCall(4000, () => {
      this.removeNotice('level-complete');
    });
  }

  private probe(): SimProbe {
    const run = this.run;
    return {
      level: run?.level.id ?? '',
      run: this.runCount,
      tick: run?.world.tick ?? 0,
      paused: this.paused,
      menuOpen: this.menuShown,
      difficulty: run?.world.setup.difficulty ?? '',
      assists: assistBits(run?.world.setup.assists),
      contextLost: this.contextLost,
      lastFrame: this.services.input.router.lastFrame,
      enemies: (run?.world.enemies ?? []).map((e) => ({ x: e.x, y: e.y, mode: e.mode })),
      counts: {
        enemies: run?.world.enemies.length ?? 0,
        pickups: run?.world.pickups.length ?? 0,
      },
      fx: {
        particles: run?.effects.liveParticles ?? 0,
        sprites: run?.view.liveSprites ?? 0,
        shake: run?.rig.shake ?? 0,
      },
      camera: {
        zoom: run?.rig.state.zoom ?? 1,
        distance: DEFAULT_CAMERA_STYLE.distance,
        ahead: DEFAULT_CAMERA_STYLE.ahead,
        x: run?.rig.state.x ?? 0,
        y: run?.rig.state.y ?? 0,
        handheld: run?.rig.state.handheld ?? 0,
      },
      shards: { banked: run?.world.run.shardsBanked ?? 0, carried: run?.world.run.shardsCarried ?? 0 },
      complete: (run?.world.run.completeTick ?? -1) >= 0,
      quality: run?.tier ?? '',
      safeMode: this.services.safeMode,
      look: {
        layers: run?.backdrop.stats.layers ?? 0,
        mist: run?.backdrop.stats.mist ?? 0,
        shafts: run?.backdrop.stats.shafts ?? 0,
        crystals: run?.crystals.count ?? 0,
        beacons: run?.beacons.count ?? 0,
        flaring: run?.crystals.flaring ?? 0,
        occluders: run?.front.count ?? 0,
        postPasses: run?.post.passes ?? 0,
        rim: run?.rim ?? false,
        set: run?.set ?? false,
      },
      players: (run?.world.players ?? []).map((p) => ({
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        mode: p.mode,
        grounded: p.grounded,
      })),
    };
  }
}
