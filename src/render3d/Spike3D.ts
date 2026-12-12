import * as THREE from 'three';
import { installAudioLifecycle } from '../app/AudioUnlock';
import { GameInput } from '../app/GameInput';
import { installGlobalErrorHandlers, Log } from '../app/Log';
import { cameraZoomFor, DESIGN_HEIGHT_U } from '../app/Viewport';
import { applyStageSize, installViewportGuards } from '../app/ViewportGuards';
import { validateManifest } from '../assets/ManifestValidation';
import { GameAudio } from '../audio/GameAudio';
import { sampleSources } from '../audio/SampleManifest';
import { SoundEngine } from '../audio/SoundEngine';
import { FixedLoop } from '../core/FixedLoop';
import { GameConfig } from '../core/GameConfig';
import { parseLevel } from '../core/level/AsciiParser';
import type { Level } from '../core/level/LevelTypes';
import { NO_STANDING_HINTS, standingHints } from '../core/player/Standing';
import { framesFromRuns, validateReplay, type Replay } from '../core/Replay';
import type { InputFrame } from '../core/InputTypes';
import {
  assistBits,
  type Assists,
  type PlayerMode,
  type PlayerState,
  type WorldState,
} from '../core/SimulationTypes';
import { createWorld, setupFor, WorldSimulation } from '../core/WorldSimulation';
import { landingJolt, type FollowSubject } from '../render/fx/CameraFeel';
import {
  CameraFraming,
  DEFAULT_CAMERA_STYLE,
  levelFloorProbe,
  type FramingSubject,
  type FramingView,
} from '../render/fx/CameraFraming';
import { CameraRig } from '../render/fx/CameraRig';
import { FallTracker } from '../render/fx/FallTracker';
import { BIG_LANDING_U, type FxPrefs } from '../render/fx/FxMath';
import { capturePoses, lerpPose, type PrevPoses } from '../render/world/Poses';
import { LEVELS, levelFromSearch, type LevelId } from '../scenes/Levels';
import { BindingsStore } from '../settings/BindingsStore';
import { busGains, fxPrefs, levelDifficulty, resolvedReducedMotion } from '../settings/Derived';
import { SettingsStore } from '../settings/SettingsStore';
import autopilot from '../../tests/golden/replays/arena_autopilot.json';
import { FlatCamera, placeLens } from './CameraRig3D';
import { KesModel, type GroundAt } from './KesModel';
import { Bench, heapMb, PerfPanel, type BenchResult, type PanelFacts } from './PerfPanel';
import { buildSet, type SetData } from './SetBuilder';
import { Track, trackOfDressing } from './Track';
import { LIGHTMAPS, QUALITY_3D, World3D, type Quality3D } from './World3D';

/**
 * The 5R1 3D spike (docs/RENDER_3D_PLAN.md §7), opened with `?render=3d`: the same deterministic simulation,
 * input, audio and camera feel as the 2D game, drawn by Three.js. The level (the gym by default; `?level=`)
 * becomes simple 3D blocks on its track, Kes is the Step 5a model with his clips, and the stats panel measures
 * it on a phone. `?q=battery|balanced|high` picks the quality tier; `?bench=60` starts the benchmark at once.
 * No menus: the pause key or the touch pause icon pauses, a tap resumes. Render-only, like the 2D scenes.
 */

declare global {
  interface Window {
    /** Read-only hooks for automated tests of the 3D spike; present only with `?test=1`. */
    __CD_3D__?: {
      readonly frames: () => number;
      readonly sim: () => {
        readonly tick: number;
        readonly paused: boolean;
        readonly players: readonly {
          x: number;
          y: number;
          vx: number;
          mode: PlayerMode;
          grounded: boolean;
        }[];
      };
      readonly scene: () => ReturnType<World3D['statsSnapshot']>;
      readonly kes: () => {
        readonly idle: number;
        readonly run: number;
        readonly climb: number;
        readonly lift: number;
      };
      readonly camera: () => {
        readonly x: number;
        readonly y: number;
        readonly zoom: number;
        readonly heading: number;
      };
      readonly lightmap: () => string;
      readonly bench: (seconds: number) => void;
      readonly benchResult: () => BenchResult | null;
      readonly report: () => string;
    };
  }
}

const ASSETS = 'assets/';
const ASSETS_3D = 'assets3d/';
const PLAYER_H = GameConfig.player.colliderU.height;
const HARD_LANDING_TRAUMA = 0.25;
const FALL_DEATH_TRAUMA = 0.4;
const HOLDING: ReadonlySet<PlayerMode> = new Set([
  'hang',
  'hangBar',
  'ladder',
  'climbUp',
  'vault',
  'lowerHang',
]);
const CHASING = new Set(['alert', 'engage', 'windup', 'attack']);

function quality(search: URLSearchParams): Quality3D {
  const q = search.get('q');
  return q === 'battery' || q === 'high' ? q : 'balanced';
}

/** A page notice (the WebGL 2 notice, errors, the pause), with a link back to the 2D game when asked. */
function notice(parent: HTMLElement, role: string, text: string, withLink2d = false): HTMLDivElement {
  const doc = parent.ownerDocument;
  const el = doc.createElement('div');
  el.dataset['role'] = role;
  el.textContent = text;
  if (withLink2d) {
    const a = doc.createElement('a');
    a.href = link2d();
    a.textContent = 'Play the 2D game';
    Object.assign(a.style, { display: 'block', marginTop: '10px', color: '#9fe6f2' });
    el.append(a);
  }
  Object.assign(el.style, {
    position: 'absolute',
    left: '50%',
    top: '40%',
    transform: 'translate(-50%, -50%)',
    maxWidth: '80%',
    padding: '16px 22px',
    borderRadius: '14px',
    background: 'rgba(8,12,16,0.86)',
    color: '#e6eef2',
    font: '600 16px system-ui, sans-serif',
    textAlign: 'center',
    zIndex: '30',
  });
  parent.append(el);
  return el;
}

/** A link to the same page in the 2D game. */
function link2d(): string {
  const search = new URLSearchParams(window.location.search);
  search.set('render', '2d');
  return `?${search.toString()}`;
}

function hasWebGL2(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

function gpuName(renderer: THREE.WebGLRenderer): string {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return typeof name === 'string' ? name : 'unknown';
}

interface BatteryLike {
  readonly level: number;
  readonly charging: boolean;
}

async function battery(): Promise<BatteryLike | null> {
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
  try {
    return nav.getBattery ? await nav.getBattery() : null;
  } catch {
    return null;
  }
}

/** The lightmap baked for this level, when its key matches the set the game just built. */
async function loadLightmap(
  levelId: string,
  set: SetData,
  log: Log,
): Promise<{ texture: THREE.Texture; intensity: number; state: string } | { texture: null; state: string }> {
  const entry = LIGHTMAPS.levels[levelId];
  if (!entry) return { texture: null, state: 'none for this level' };
  if (entry.setKey !== set.key) {
    log.warn('render3d', `lightmap for ${levelId} is stale (${entry.setKey}, set ${set.key}); unlit`);
    return { texture: null, state: `stale (${entry.setKey} ≠ ${set.key})` };
  }
  try {
    const texture = await new THREE.TextureLoader().loadAsync(`${ASSETS_3D}${entry.file}`);
    texture.channel = 1;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    // Cycles' diffuse light pass is irradiance over π; Three.js wants the irradiance.
    return {
      texture,
      intensity: Math.PI * entry.scale,
      state: `${entry.file} ${String(entry.width)}×${String(entry.height)}`,
    };
  } catch (error: unknown) {
    log.warn('render3d', `lightmap ${entry.file} failed to load: ${String(error)}`);
    return { texture: null, state: 'failed to load' };
  }
}

/** The audio samples from the asset manifest (the 2D boot does the same through Phaser's loader). */
async function loadSamples(engine: SoundEngine, log: Log): Promise<void> {
  try {
    const response = await fetch(`${ASSETS}ASSET_MANIFEST.json`);
    const { entries, issues } = validateManifest((await response.json()) as unknown);
    if (issues.length > 0) log.warn('assets', `manifest: ${String(issues.length)} issues`);
    const opus = document.createElement('audio').canPlayType('audio/webm; codecs="opus"') !== '';
    engine.setSamples(sampleSources(entries, ASSETS), opus, (url) =>
      fetch(url).then((r) =>
        r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${url}: ${String(r.status)}`)),
      ),
    );
  } catch (error: unknown) {
    // Sound is optional for the spike: the synth recipes still play.
    log.warn('assets', `no sample manifest: ${String(error)}`);
  }
}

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

function followSubject(p: PlayerState, pose: { readonly x: number; readonly y: number }): FollowSubject {
  return { x: pose.x, y: pose.y, vx: p.vx, vy: p.vy, heightU: PLAYER_H };
}

interface Run {
  world: WorldState;
  readonly sim: WorldSimulation;
  readonly loop: FixedLoop;
  prev: PrevPoses;
  readonly falls: FallTracker;
  readonly audio: GameAudio;
  /** Replay input (the benchmark), or null for live input. */
  playback: { readonly replay: Replay; streams: Generator<InputFrame>[]; ticks: number } | null;
  snapCamera: boolean;
}

export async function startSpike3D(): Promise<void> {
  const startedMs = performance.now();
  const params = new URLSearchParams(window.location.search);
  const testMode = params.get('test') === '1';
  const debug = import.meta.env.DEV || params.get('debug') === '1';
  const log = new Log({ now: () => performance.now(), verbose: debug, console });
  installGlobalErrorHandlers(window, log);
  const root = document.getElementById('game-root');
  if (!root) throw new Error('Missing #game-root element');
  document.body.dataset['render'] = '3d';
  if (!hasWebGL2()) {
    notice(document.body, 'webgl2-required', 'The 3D view needs WebGL 2.', true);
    document.body.dataset['render3d'] = 'unsupported';
    return;
  }
  installViewportGuards(root);
  let stage = applyStageSize(root);
  const tier = quality(params);

  const store = ((): Storage | null => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  const settings = new SettingsStore(store);
  const bindings = new BindingsStore(store);
  const s0 = settings.get();
  const reduced = resolvedReducedMotion(s0, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let fx: FxPrefs = fxPrefs(s0);
  settings.subscribe(() => {
    fx = fxPrefs(settings.get());
  });

  // The level, its track and its set.
  const levelId: LevelId = levelFromSearch(window.location.search);
  const entry = LEVELS[levelId];
  const parsed = parseLevel(JSON.parse(entry.raw) as unknown);
  if (!parsed.ok) throw new Error(`${levelId} failed validation: ${parsed.errors.join('; ')}`);
  const level: Level = parsed.level;
  const heightU = level.heightTiles * GameConfig.world.tileSizeU;
  const widthU = level.widthTiles * GameConfig.world.tileSizeU;
  const trackDef = trackOfDressing(entry.dressing);
  if (trackDef.error) log.warn('render3d', `track ignored: ${trackDef.error}`);
  const track = new Track(trackDef.track, heightU);
  const set = buildSet(level, track);

  const world3d = new World3D(root, track, tier);
  const renderer = world3d.renderer;
  const pixelRatio = (): number => Math.min(3, window.devicePixelRatio || 1) * QUALITY_3D[tier].renderScale;
  world3d.resize(stage.width, stage.height, pixelRatio());

  // Sound, as in the 2D game (Safe Mode aside: the spike has none).
  const engine = new SoundEngine(() =>
    'AudioContext' in window ? new AudioContext({ latencyHint: 'interactive' }) : null,
  );
  const applyMix = (): void => {
    const s = settings.get();
    engine.setMix({ gains: busGains(s), mono: s.audio.mono, night: s.audio.dynamicRange === 'night' });
  };
  applyMix();
  settings.subscribe(applyMix);
  installAudioLifecycle(window, engine, () => settings.get().audio.muteInBackground);

  const [lightmap, kes] = await Promise.all([
    loadLightmap(levelId, set, log),
    KesModel.load(`${ASSETS_3D}char_kes.glb`),
    loadSamples(engine, log),
  ]);
  world3d.addSet(set, lightmap.texture ? { texture: lightmap.texture, intensity: lightmap.intensity } : null);
  world3d.addPlatforms(level);
  world3d.useSkyAmbient(kes.root);
  world3d.scene.add(kes.root);

  // Input on the 3D canvas, as the 2D game attaches it to Phaser's.
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const input = new GameInput(window, touch);
  input.attach(renderer.domElement, root);
  const applyBindings = (): void => {
    const b = bindings.get();
    input.keyboard.setBindings(b.keyboard);
    input.gamepad.setBindings(b.pads);
  };
  applyBindings();
  bindings.subscribe(applyBindings);

  // The simulation, set up as the level scene does.
  const newRun = (replay: Replay | null): Run => {
    const s = settings.get();
    const assists: Assists = {
      invulnerable: s.gameplay.invulnerable,
      hazardNoDamage: s.gameplay.hazardNoDamage,
    };
    const setup =
      replay?.setup ??
      setupFor(level, {
        seed: 1,
        difficulty: levelDifficulty(s, false),
        playerCount: 1,
        ...(assistBits(assists) !== 0 ? { assists } : {}),
      });
    const world = createWorld(setup, level);
    return {
      world,
      sim: new WorldSimulation(level, { assertFinite: import.meta.env.DEV }),
      loop: new FixedLoop(),
      prev: capturePoses(world),
      falls: new FallTracker(),
      audio: new GameAudio(engine, level),
      playback: replay ? { replay, streams: replay.inputs.map((r) => framesFromRuns(r)), ticks: 0 } : null,
      snapCamera: true,
    };
  };
  let run = newRun(null);

  // The camera: the Step 4e rig on a flat camera, turned into a lens on the track.
  const flat = new FlatCamera();
  flat.setSize(stage.width, stage.height);
  const rig = new CameraRig(flat, reduced, () => fx);
  rig.setBaseZoom(cameraZoomFor(stage.height));
  rig.setBounds({ x: 0, y: 0, w: widthU, h: heightU });
  const framing = new CameraFraming(level.zones, levelFloorProbe(level));
  const designView = (): FramingView => {
    const zoom = cameraZoomFor(stage.height);
    return { w: stage.width / zoom, h: DESIGN_HEIGHT_U };
  };
  const probe = levelFloorProbe(level);
  const ground: GroundAt = (x, nearY) => {
    const top = nearY - 40;
    const depth = probe(x, top, 80);
    return Number.isFinite(depth) ? top + depth : null;
  };

  // Measurements.
  const gpu = gpuName(renderer);
  const battery0 = await battery();
  let bench: Bench | null = null;
  let benchResult: BenchResult | null = null;
  let firstFrameMs = 0;
  let frames = 0;
  const estimateMb = (): number => {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const samples = QUALITY_3D[tier].antialias ? 4 : 1;
    const framebuffer = size.x * size.y * 8 * samples + (samples > 1 ? size.x * size.y * 4 : 0);
    const shadow = QUALITY_3D[tier].shadowMap ** 2 * 4;
    const textures = 1024 * 1024 * 4 * (4 / 3) + (lightmap.texture ? 1024 * 1024 * 4 : 0) + 2 * 1024 * 1024;
    const geometry = set.meshes.reduce((n, m) => n + m.positions.byteLength * 2 + m.indices.byteLength, 0);
    return Math.round((framebuffer + shadow + textures + geometry + 600_000) / 1048576);
  };
  const facts = (): PanelFacts => {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const b = kes.blend;
    return {
      quality: tier,
      scene: world3d.statsSnapshot(),
      renderSize: { width: size.x, height: size.y, pixelRatio: renderer.getPixelRatio() },
      gpu,
      loadMs: firstFrameMs,
      lightmap: lightmap.state,
      kesBlend: `idle ${b.idle.toFixed(2)} run ${b.run.toFixed(2)} climb ${b.climb.toFixed(2)} lift ${kes.lastLift.toFixed(3)} m`,
      estimateMb: estimateMb(),
    };
  };
  const report = (): string =>
    JSON.stringify(
      {
        build: `${__APP_VERSION__} (${import.meta.env.MODE})`,
        userAgent: navigator.userAgent,
        level: levelId,
        set: { triangles: set.triangles, hash: set.hash, lightmap: set.lightmap },
        ...facts(),
        sinceNavigationMs: Math.round(firstFrameMs),
        bootMs: Math.round(firstFrameMs - startedMs),
        heapMb: heapMb(),
        battery: battery0 ? { level: battery0.level, charging: battery0.charging } : null,
        benchmark: benchResult,
        log: log.tail(30),
      },
      null,
      2,
    );
  const startBench = (seconds: number): void => {
    void battery().then((b) => {
      bench = new Bench(seconds, b?.level ?? null, heapMb());
      const replay = validateReplay(autopilot);
      if (!replay.ok) {
        panel.showStatus(`benchmark replay: ${replay.error}`);
        bench = null;
        return;
      }
      if (replay.replay.setup.levelId !== level.id) {
        panel.showStatus('The benchmark runs in the gym (?level=test_arena).');
        bench = null;
        return;
      }
      run.audio.pause();
      run = newRun(replay.replay);
      panel.showStatus(`Benchmark: ${String(seconds)} s of the gym's autopilot replay…`);
    });
  };
  const panel = new PerfPanel(
    root,
    {
      setQuality: (q) => {
        const search = new URLSearchParams(window.location.search);
        search.set('q', q);
        window.location.search = search.toString();
      },
      bench: startBench,
      to2d: () => {
        window.location.search = link2d();
      },
      toKes: () => {
        window.location.search = '?view=kes';
      },
      report,
    },
    tier,
  );

  // Pause: the pause key or the touch icon; a tap or the key again resumes.
  let paused = false;
  let pauseNote: HTMLDivElement | null = null;
  const setPaused = (value: boolean): void => {
    if (value === paused) return;
    paused = value;
    input.router.releaseAll();
    run.loop.reset();
    if (paused) {
      run.audio.pause();
      pauseNote = notice(root, 'pause3d', 'Paused · tap to resume');
      pauseNote.addEventListener('click', () => {
        setPaused(false);
      });
    } else {
      pauseNote?.remove();
      pauseNote = null;
    }
  };
  input.onInterrupted(() => {
    setPaused(true);
  });
  // N13: a lost context pauses; the spike reloads when it comes back.
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    setPaused(true);
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    window.location.reload();
  });

  window.addEventListener('resize', () => {
    stage = applyStageSize(root);
    input.resize(stage.width, stage.height);
    world3d.resize(stage.width, stage.height, pixelRatio());
    flat.setSize(stage.width, stage.height);
    rig.setBaseZoom(cameraZoomFor(stage.height));
  });

  const tick = (): void => {
    const pb = run.playback;
    let inputs: InputFrame[];
    if (pb) {
      const next = pb.streams.map((stream) => stream.next());
      if (pb.ticks >= pb.replay.ticks || next.some((n) => n.done === true)) {
        // The autopilot is 54 s: the benchmark plays it again from the start until its time is up.
        run.audio.pause();
        run = newRun(pb.replay);
        return;
      }
      inputs = next.map((n) => n.value as InputFrame);
      pb.ticks += 1;
    } else {
      inputs = [input.router.nextFrame()];
    }
    run.prev = capturePoses(run.world);
    const { events } = run.sim.step(run.world, inputs, run.world.tick);
    const landings = run.falls.onTick(events, run.world);
    run.audio.onTick(events, run.world, landings);
    const leadId = run.world.players[0]?.id;
    for (const e of events) {
      if (e.type === 'respawned' && e.playerId === leadId) run.snapCamera = true;
      if (e.type === 'landed' && e.playerId === leadId) {
        const fall = landings.get(e.playerId) ?? 0;
        if (e.hard || fall > BIG_LANDING_U) {
          rig.jolt(landingJolt(fall, e.hard));
          if (e.hard) rig.addTrauma(HARD_LANDING_TRAUMA);
        }
      }
      if (e.type === 'died' && e.playerId === leadId && e.cause === 'fall') rig.addTrauma(FALL_DEATH_TRAUMA);
    }
  };

  const draw = (alpha: number, dtMs: number): void => {
    const lead = run.world.players[0];
    if (lead) {
      const pose = lerpPose(run.prev.entities.get(lead.id), lead, alpha);
      const subject = framingSubject(lead, pose);
      if (run.snapCamera) {
        run.snapCamera = false;
        rig.snap(framing.reset(subject, designView(), DEFAULT_CAMERA_STYLE));
      } else {
        const threats = run.world.enemies
          .filter((e) => !e.asleep)
          .map((e) => ({ x: e.x, y: e.y, chasing: CHASING.has(e.mode) }));
        const target = framing.update(subject, designView(), threats, dtMs, DEFAULT_CAMERA_STYLE);
        rig.update(target, followSubject(lead, pose), dtMs);
      }
      kes.update(lead, pose, alpha, track, ground, dtMs / 1000);
    }
    const center = placeLens(flat, track, world3d.camera);
    world3d.aimShadow(center);
    world3d.update(run.world, run.prev, alpha, dtMs / 1000);
    world3d.render();
    run.audio.frame(run.world, flat.centerX, flat.width / flat.zoom, dtMs);
  };

  // Shaders compile during loading, not on the first frames (the plan's phone budget).
  placeLens(flat, track, world3d.camera);
  await renderer.compileAsync(world3d.scene, world3d.camera);

  let last = performance.now();
  let failed = false;
  renderer.setAnimationLoop((now: number) => {
    if (failed) return;
    try {
      const dtMs = Math.min(100, Math.max(0, now - last));
      last = now;
      const lead = run.world.players[0];
      input.setGestureContext(
        lead ? standingHints(lead, { level, platforms: run.world.platforms }) : NO_STANDING_HINTS,
      );
      input.frame();
      if (input.router.takePause()) setPaused(!paused);
      input.takeMenuIntents();
      let alpha = 1;
      if (!paused) {
        const speed = run.playback ? 1 : settings.get().gameplay.gameSpeed / 100;
        alpha = run.loop.advance((dtMs / 1000) * speed, tick).renderAlpha;
      }
      draw(alpha, paused ? 0 : dtMs);
      frames += 1;
      if (frames === 1) {
        firstFrameMs = performance.now();
        document.body.dataset['render3d'] = 'ready';
        log.info('render3d', 'first frame', { ms: Math.round(firstFrameMs), tier, lightmap: lightmap.state });
      }
      panel.frame(dtMs, now, facts);
      if (bench) {
        const done = bench.push(dtMs);
        panel.setBenchProgress(`bench ${String(Math.round(bench.progress * 100))}%`);
        if (done) {
          const finished = bench;
          bench = null;
          panel.setBenchProgress('');
          void battery().then((b) => {
            benchResult = finished.result(b?.level ?? null, heapMb());
            panel.showStatus(
              `Benchmark: ${String(benchResult.avgFps)} fps average, p95 ${String(benchResult.p95Ms)} ms, ` +
                `p99 ${String(benchResult.p99Ms)} ms, ${String(benchResult.longFrames)} long frames. Copy the report.`,
            );
          });
          run.audio.pause();
          run = newRun(null);
        }
      }
    } catch (error: unknown) {
      failed = true;
      const message = error instanceof Error ? error.message : String(error);
      log.error('render3d', `frame failed: ${message}`, {
        stack: error instanceof Error ? error.stack : undefined,
      });
      run.audio.pause();
      notice(root, 'error3d', `The 3D view stopped: ${message}`, true);
    }
  });

  const benchSeconds = Number(params.get('bench'));
  if (benchSeconds > 0) startBench(Math.min(600, benchSeconds));

  if (testMode) {
    window.__CD_3D__ = {
      frames: () => frames,
      sim: () => ({
        tick: run.world.tick,
        paused,
        players: run.world.players.map((p) => ({
          x: p.x,
          y: p.y,
          vx: p.vx,
          mode: p.mode,
          grounded: p.grounded,
        })),
      }),
      scene: () => world3d.statsSnapshot(),
      kes: () => ({ ...kes.blend, lift: kes.lastLift }),
      camera: () => ({
        x: flat.centerX,
        y: flat.centerY,
        zoom: flat.zoom,
        heading: track.frameAt(flat.centerX).heading,
      }),
      lightmap: () => lightmap.state,
      bench: startBench,
      benchResult: () => benchResult,
      report,
    };
  }
}
