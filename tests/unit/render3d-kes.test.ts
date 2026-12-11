import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Ticks } from '../../src/core/GameConfig';
import type { PlayerState } from '../../src/core/SimulationTypes';
import { createWorld, setupFor } from '../../src/core/WorldSimulation';
import { FlatCamera, LENS, lensDistanceM, placeLens } from '../../src/render3d/CameraRig3D';
import {
  FLIGHT_TIME_S,
  KES3D,
  TURN_S,
  climbAnchor,
  climbProgress,
  clipTargets,
  rotate,
  solveTwoBone,
  turnYaw,
  type V3,
} from '../../src/render3d/KesMotion';
import { STRAIGHT, Track, U_PER_M } from '../../src/render3d/Track';
import { flatLevel } from '../fixtures/levels';

/** Step 5R1 (docs/RENDER_3D_PLAN.md §7): Kes's clip blend, climb anchor, turn and leg IK, and the lens. */

function player(over: Partial<PlayerState> = {}): PlayerState {
  const level = flatLevel();
  const world = createWorld(setupFor(level, { seed: 1, difficulty: 'normal', playerCount: 1 }), level);
  const p = world.players[0];
  if (!p) throw new Error('no player');
  return { ...p, ...over };
}

const sum = (t: { idle: number; run: number; climb: number }): number => t.idle + t.run + t.climb;

describe("Kes's clip blend (KesMotion.clipTargets)", () => {
  it('idles standing, runs at full speed, and slows the run down for a walk or a sneak', () => {
    expect(clipTargets(player({ vx: 0 }))).toMatchObject({ idle: 1, run: 0, climb: 0 });
    expect(clipTargets(player({ vx: 330 }))).toMatchObject({ idle: 0, run: 1, runRate: 1 });
    const walk = clipTargets(player({ vx: -140 }));
    expect(walk.run).toBeCloseTo(140 / 330, 6);
    expect(walk.runRate).toBeCloseTo(1, 6);
    // Slower than 35% of the run, the stride keeps that weight and slows down so the feet still match the ground.
    const sneak = clipTargets(player({ vx: 80 }));
    expect(sneak.run).toBe(0.35);
    expect(sneak.runRate * 330 * sneak.run).toBeCloseTo(80, 6);
  });

  it('holds mid-stride in the air and in slides, and idles when dead or landing hard', () => {
    expect(clipTargets(player({ grounded: false }))).toMatchObject({ run: 1, runHoldS: FLIGHT_TIME_S });
    expect(clipTargets(player({ mode: 'slide' }))).toMatchObject({ run: 1, runHoldS: FLIGHT_TIME_S });
    for (const mode of ['dead', 'hazardRespawn', 'hardLanding'] as const)
      expect(clipTargets(player({ mode }))).toMatchObject({ idle: 1, run: 0, climb: 0 });
    for (const mode of ['hang', 'hangBar', 'ladder'] as const)
      expect(clipTargets(player({ mode }))).toMatchObject({ climb: 1, climbS: 0 });
  });

  it('weights always sum to one', () => {
    const modes = ['ground', 'air', 'climbUp', 'lowerHang', 'hang', 'slide', 'vault', 'dead'] as const;
    for (const mode of modes)
      for (const vx of [0, 15, 60, 140, 330, 600])
        for (const grounded of [true, false]) {
          const t = clipTargets(player({ mode, vx, grounded, modeTicks: 3 }), 0.5);
          expect(sum(t)).toBeCloseTo(1, 9);
          expect(Math.min(t.idle, t.run, t.climb)).toBeGreaterThanOrEqual(0);
        }
  });

  it('scrubs the climb by the simulation: forwards up a ledge, backwards into a hang, smooth between ticks', () => {
    const duration = KES3D.clips.climb.durationS;
    const up = (modeTicks: number, alpha: number): number =>
      clipTargets(player({ mode: 'climbUp', modeTicks }), alpha).climbS;
    expect(up(1, 0)).toBe(0);
    expect(up(Ticks.climbUp, 1)).toBeCloseTo(duration, 9);
    for (let tick = 1; tick < Ticks.climbUp; tick += 1) {
      // The render between two ticks meets the next tick's start: no jump at the tick.
      expect(up(tick, 1)).toBeCloseTo(up(tick + 1, 0), 9);
      expect(up(tick, 0.5)).toBeGreaterThan(up(tick, 0));
    }
    const down = (modeTicks: number): number => climbProgress(player({ mode: 'lowerHang', modeTicks }), 1);
    expect(climbProgress(player({ mode: 'lowerHang', modeTicks: 1 }), 0)).toBe(1);
    expect(down(Ticks.lowerHang)).toBe(0);
    expect(down(2)).toBeLessThan(down(1));
  });
});

describe("Kes's climb anchor (KesMotion.climbAnchor)", () => {
  const [tx = 0, ty = 0] = KES3D.climb.travelU;
  const path = { pathX0: 1000, pathY0: 1400, pathX1: 1030, pathY1: 1272 };

  it('starts at the hang and ends where the simulation stands him, less the clip’s own travel', () => {
    for (const facing of [1, -1] as const) {
      const at = (modeTicks: number, alpha: number) =>
        climbAnchor(player({ mode: 'climbUp', facing, modeTicks, ...path }), alpha);
      expect(at(1, 0)).toEqual({ x: path.pathX0, y: path.pathY0 });
      const end = at(Ticks.climbUp, 1);
      // The root plus the clip's travel is the simulation's standing position.
      expect(end.x + facing * tx).toBeCloseTo(path.pathX1, 9);
      expect(end.y + ty).toBeCloseTo(path.pathY1, 9);
    }
  });

  it('runs the same path back when lowering into a hang', () => {
    const lower = { pathX0: 1030, pathY0: 1272, pathX1: 1000, pathY1: 1400 };
    const at = (modeTicks: number, alpha: number) =>
      climbAnchor(player({ mode: 'lowerHang', facing: 1, modeTicks, ...lower }), alpha);
    const start = at(1, 0);
    expect(start.x + tx).toBeCloseTo(lower.pathX0, 9);
    expect(start.y + ty).toBeCloseTo(lower.pathY0, 9);
    expect(at(Ticks.lowerHang, 1)).toEqual({ x: lower.pathX1, y: lower.pathY1 });
  });
});

describe("Kes's turn (KesMotion.turnYaw)", () => {
  it('turns through facing the camera in TURN_S and stops exactly at either facing', () => {
    let yaw = 0;
    const dt = 1 / 240;
    let seenCamera = false;
    for (let t = 0; t < TURN_S + 0.05; t += dt) {
      yaw = turnYaw(yaw, -1, dt);
      expect(yaw).toBeLessThanOrEqual(0);
      expect(yaw).toBeGreaterThanOrEqual(-Math.PI);
      if (Math.abs(yaw + Math.PI / 2) < 0.05) seenCamera = true;
    }
    expect(yaw).toBe(-Math.PI);
    expect(seenCamera).toBe(true);
    expect(turnYaw(-Math.PI, 1, TURN_S / 2)).toBeCloseTo(-Math.PI / 2, 9);
    expect(turnYaw(-Math.PI / 2, 1, TURN_S)).toBe(0);
  });
});

/** A fixed pseudo-random stream (mulberry32), so the IK cases are the same every run. */
function stream(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const v = (x: number, y: number, z: number): V3 => ({ x, y, z });
const sub = (a: V3, b: V3): V3 => v(a.x - b.x, a.y - b.y, a.z - b.z);
const add = (a: V3, b: V3): V3 => v(a.x + b.x, a.y + b.y, a.z + b.z);
const dist = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe("Kes's leg IK (KesMotion.solveTwoBone)", () => {
  /** Applies the solve as KesModel does: the knee turns the shin, then the hip turns the whole leg. */
  function solved(hip: V3, knee: V3, ankle: V3, target: V3): { knee: V3; ankle: V3 } {
    const r = solveTwoBone(hip, knee, ankle, target, v(0, 0, 1));
    const ankle1 = add(knee, rotate(sub(ankle, knee), r.knee.axis, r.knee.angle));
    return {
      knee: add(hip, rotate(sub(knee, hip), r.hip.axis, r.hip.angle)),
      ankle: add(hip, rotate(sub(ankle1, hip), r.hip.axis, r.hip.angle)),
    };
  }

  it('puts the ankle on any reachable target and keeps both bones’ lengths', () => {
    const rnd = stream(7);
    for (let i = 0; i < 200; i += 1) {
      const hip = v(rnd() - 0.5, 0.7 + rnd() * 0.2, rnd() - 0.5);
      const knee = add(hip, v(0.1 * (rnd() - 0.3), -0.33 - 0.03 * rnd(), 0.05 * (rnd() - 0.5)));
      const ankle = add(knee, v(-0.12 * rnd(), -0.32 - 0.03 * rnd(), 0.05 * (rnd() - 0.5)));
      const target = add(ankle, v(0.2 * (rnd() - 0.5), 0.3 * (rnd() - 0.7), 0.1 * (rnd() - 0.5)));
      const thigh = dist(hip, knee);
      const shin = dist(knee, ankle);
      if (dist(hip, target) > thigh + shin - 1e-3 || dist(hip, target) < Math.abs(thigh - shin) + 1e-3)
        continue;
      const out = solved(hip, knee, ankle, target);
      expect(dist(out.ankle, target)).toBeLessThan(1e-6);
      expect(dist(hip, out.knee)).toBeCloseTo(thigh, 9);
      expect(dist(out.knee, out.ankle)).toBeCloseTo(shin, 9);
    }
  });

  it('reaches straight toward a target that is too far, and bends a straight leg about its hinge', () => {
    const hip = v(0, 0.7, 0);
    const knee = v(0.02, 0.36, 0);
    const ankle = v(0, 0.02, 0);
    const far = v(0.1, -0.5, 0);
    const out = solved(hip, knee, ankle, far);
    const reach = dist(hip, knee) + dist(knee, ankle);
    expect(dist(hip, out.ankle)).toBeCloseTo(reach, 3);
    const along = sub(far, hip);
    const got = sub(out.ankle, hip);
    const cos =
      (along.x * got.x + along.y * got.y) / (Math.hypot(along.x, along.y) * Math.hypot(got.x, got.y));
    expect(cos).toBeGreaterThan(0.9999);
    // A dead-straight leg has no bend plane of its own: it bends about the hinge it is given.
    const straightOut = solved(v(0, 0.7, 0), v(0, 0.36, 0), v(0, 0.02, 0), v(0, 0.2, 0));
    expect(dist(straightOut.ankle, v(0, 0.2, 0))).toBeLessThan(1e-6);
    expect(straightOut.knee.z).toBeCloseTo(0, 9);
  });
});

describe('the lens (CameraRig3D)', () => {
  it('sits back far enough to show the 2D view’s height at the play line', () => {
    const viewU = 1080 / 1.3;
    expect(lensDistanceM(viewU)).toBeCloseTo(viewU / U_PER_M / (2 * Math.tan((18 * Math.PI) / 180)), 9);
    expect(lensDistanceM(viewU)).toBeGreaterThan(16);
    expect(lensDistanceM(viewU)).toBeLessThan(16.5);
  });

  it('keeps Phaser’s camera numbers: the scroll is the centre less half the screen', () => {
    const flat = new FlatCamera();
    flat.setSize(1280, 720);
    flat.setZoom(720 / 1080).centerOn(2000, 1200);
    expect(flat.scrollX).toBe(2000 - 640);
    expect(flat.viewHeightU).toBeCloseTo(1080, 9);
  });

  it('looks at the view centre from the camera side and frames the view’s height, in a bend too', () => {
    const flat = new FlatCamera();
    flat.setSize(1280, 720);
    flat.setZoom((720 / 1080) * 1.3).centerOn(2400, 1200);
    const camera = new THREE.PerspectiveCamera(50, 1280 / 720, 1, 10);
    const bent = new Track({ bends: [{ fromU: 1792, lengthU: 1280, turnDeg: 45 }] }, 1600);
    for (const track of [new Track(STRAIGHT, 1600), bent]) {
      const center = placeLens(flat, track, camera).clone();
      camera.updateMatrixWorld();
      expect(camera.fov).toBe(LENS.fovDeg);
      expect(camera.position.distanceTo(center)).toBeCloseTo(lensDistanceM(flat.viewHeightU), 9);
      // Set back along the track's normal at the centre (the camera side), tilted down by the pitch.
      const heading = track.frameAt(2400).heading;
      const back = camera.position.clone().sub(center);
      expect(Math.atan2(back.x, back.z)).toBeCloseTo(heading, 9);
      expect(Math.asin(back.y / back.length())).toBeCloseTo((LENS.pitchDeg * Math.PI) / 180, 9);
      expect(center.clone().project(camera).x).toBeCloseTo(0, 6);
      expect(center.clone().project(camera).y).toBeCloseTo(0, 6);
      // The play line's top and bottom of the view land near the screen's edges (the pitch skews them a hair).
      const half = flat.viewHeightU / 2;
      const top = new THREE.Vector3();
      const bottom = new THREE.Vector3();
      track.toWorld(2400, 1200 - half, 0, top);
      track.toWorld(2400, 1200 + half, 0, bottom);
      top.project(camera);
      bottom.project(camera);
      expect(Math.abs(top.y - 1)).toBeLessThan(0.05);
      expect(Math.abs(bottom.y + 1)).toBeLessThan(0.05);
    }
  });
});

interface GltfJson {
  readonly skins: readonly { readonly joints: readonly number[] }[];
  readonly nodes: readonly { readonly name?: string }[];
  readonly animations: readonly {
    readonly name: string;
    readonly samplers: readonly { readonly input: number }[];
  }[];
  readonly accessors: readonly { readonly count: number; readonly max?: readonly number[] }[];
  readonly meshes: readonly { readonly primitives: readonly { readonly indices: number }[] }[];
  readonly materials: readonly { readonly doubleSided?: boolean }[];
  readonly images: readonly { readonly mimeType: string }[];
}

describe('char_kes.glb against kes3d.json', () => {
  const glb = readFileSync(new URL(`../../public/assets3d/${KES3D.file}`, import.meta.url));
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8')) as GltfJson;

  it('is a binary glTF 2 whose skeleton, mesh and material the metadata describes', () => {
    expect(glb.subarray(0, 4).toString('latin1')).toBe('glTF');
    expect(glb.readUInt32LE(4)).toBe(2);
    expect(glb.readUInt32LE(8)).toBe(glb.length);
    expect(glb.subarray(16, 20).toString('latin1')).toBe('JSON');
    const joints = gltf.skins[0]?.joints.map((j) => gltf.nodes[j]?.name);
    expect(joints).toEqual(KES3D.bones);
    const triangles = gltf.meshes
      .flatMap((m) => m.primitives)
      .reduce((n, p) => n + (gltf.accessors[p.indices]?.count ?? 0) / 3, 0);
    expect(triangles).toBe(KES3D.triangles);
    // One-sided: the body is closed, so the GPU culls its back faces.
    expect(gltf.materials.map((m) => m.doubleSided ?? false)).toEqual([false]);
    expect(gltf.images.map((i) => i.mimeType)).toEqual(['image/webp']);
  });

  it('carries exactly the clips the metadata lists, with their lengths and key counts', () => {
    expect(gltf.animations.map((a) => a.name).sort()).toEqual(Object.keys(KES3D.clips).sort());
    for (const a of gltf.animations) {
      const clip = KES3D.clips[a.name as keyof typeof KES3D.clips];
      const inputs = a.samplers.map((s) => gltf.accessors[s.input]);
      const end = Math.max(...inputs.map((i) => i?.max?.[0] ?? 0));
      expect(end).toBeCloseTo(clip.durationS, 3);
      // A loop closes on its first pose again at its end: one key more than it has poses.
      expect(Math.max(...inputs.map((i) => i?.count ?? 0))).toBe(clip.keys + (clip.loop ? 1 : 0));
    }
  });
});
