import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AssetManifestEntry } from '../../src/assets/AssetTypes';
import { GameConfig, Ticks } from '../../src/core/GameConfig';
import { createWorld, setupFor } from '../../src/core/WorldSimulation';
import {
  FRAME_FIELDS,
  KES_ATLAS,
  KES_FLIGHT_FRAME,
  advanceRunPhase,
  frameRect,
  kesDensityFor,
  kesFrame,
  kesFrameName,
  type KesClip,
} from '../../src/render/world/kes/KesAtlas';
import { flatLevel } from '../fixtures/levels';

const manifest = JSON.parse(readFileSync('public/assets/ASSET_MANIFEST.json', 'utf8')) as {
  entries: AssetManifestEntry[];
};
const CLIPS = Object.keys(KES_ATLAS.clips) as KesClip[];

function player() {
  const level = flatLevel();
  const world = createWorld(setupFor(level, { seed: 1, difficulty: 'normal', playerCount: 1 }), level);
  const p = world.players[0];
  if (!p) throw new Error('no player');
  return p;
}

describe("Kes's atlas (Step 5a)", () => {
  it('reads its frame rows in the order the bake writes them', () => {
    expect(KES_ATLAS.frameFields).toEqual([...FRAME_FIELDS]);
    expect(KES_ATLAS.unitsPerMetre).toBe(74);
  });

  it('has one page per density, matching the manifest file the loader picks', () => {
    const entry = manifest.entries.find((e) => e.key === KES_ATLAS.key);
    expect(entry?.kind).toBe('image');
    for (const density of Object.values(KES_ATLAS.densities)) {
      expect(density.pages).toHaveLength(1);
      const page = density.pages[0];
      const file = entry?.files.find((f) => f.density === density.pxPerUnit);
      expect(file?.path).toBe(page?.file);
      expect([file?.width, file?.height]).toEqual([page?.width, page?.height]);
      expect(kesDensityFor(page?.width ?? 0, page?.height ?? 0)).toBe(density);
    }
    expect(kesDensityFor(2, 2)).toBeNull(); // the fallback stand-in has no frames
  });

  it('holds every clip frame at both densities, inside its page and its canvas, anchors in step', () => {
    const one = KES_ATLAS.densities['1'];
    const two = KES_ATLAS.densities['2'];
    if (!one || !two) throw new Error('missing density');
    for (const density of [one, two]) {
      const page = density.pages[0];
      const names = CLIPS.flatMap((c) =>
        Array.from({ length: KES_ATLAS.clips[c].frames }, (_, i) => kesFrameName(c, i)),
      );
      expect(Object.keys(density.frames).sort()).toEqual(names.sort());
      for (const [name, row] of Object.entries(density.frames)) {
        const f = frameRect(row);
        expect(f.page, name).toBe(0);
        expect(f.x + f.w, name).toBeLessThanOrEqual(page?.width ?? 0);
        expect(f.y + f.h, name).toBeLessThanOrEqual(page?.height ?? 0);
        expect(f.trimX + f.w, name).toBeLessThanOrEqual(f.srcW);
        expect(f.trimY + f.h, name).toBeLessThanOrEqual(f.srcH);
      }
    }
    // The 1x frames are the 2x frames halved: same canvases and anchors at half the pixels.
    for (const [name, row] of Object.entries(two.frames)) {
      const big = frameRect(row);
      const small = frameRect(one.frames[name] ?? row);
      expect([small.srcW * 2, small.srcH * 2, small.anchorX * 2, small.anchorY * 2], name).toEqual([
        big.srcW,
        big.srcH,
        big.anchorX,
        big.anchorY,
      ]);
    }
  });

  it('carries the clip events onto real frames: footsteps on the run contacts, effort in the climb', () => {
    for (const c of CLIPS) {
      for (const at of Object.keys(KES_ATLAS.clips[c].events)) {
        expect(Number(at), `${c} ${at}`).toBeLessThan(KES_ATLAS.clips[c].frames);
      }
    }
    expect(KES_ATLAS.clips.run.events).toEqual({ '0': ['footstep_R'], '8': ['footstep_L'] });
    expect(Object.values(KES_ATLAS.clips.climb.events).flat()).toContain('strain_peak');
  });

  it('runs the cycle at the speed it was animated for, so the feet do not slide', () => {
    const run = KES_ATLAS.clips.run;
    const speed = GameConfig.player.runSpeedUps;
    expect(advanceRunPhase(0, 1000, speed)).toBeCloseTo(run.fps % run.frames, 6);
    expect(advanceRunPhase(0, 250, -speed / 2)).toBeCloseTo((run.fps / 8) % run.frames, 6);
    // Two steps a cycle: the stride the art shows is the distance run in half a cycle.
    const stride = (speed * run.frames) / run.fps / 2;
    expect(stride).toBeCloseTo(110, 6);
    for (let t = 0, phase = 0; t < 3000; t += 16) {
      phase = advanceRunPhase(phase, 16, 900);
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThan(run.frames);
    }
  });

  it('picks the frame from the player state (render-only)', () => {
    const p = player();
    const at = (t = 0, phase = 0) => kesFrame(p, 100, 200, t, phase);
    p.mode = 'ground';
    p.grounded = true;
    p.vx = 0;
    expect(at(0)).toEqual({ clip: 'idle', index: 0, x: 100, y: 200 });
    expect(at(1000).index).toBe(KES_ATLAS.clips.idle.fps % KES_ATLAS.clips.idle.frames);
    p.vx = 300;
    expect(at(0, 7.6)).toEqual({ clip: 'run', index: 7, x: 100, y: 200 });
    p.skidTicks = 3; // skids brace in the idle until the skid clip
    expect(at().clip).toBe('idle');
    p.skidTicks = 0;
    p.mode = 'air';
    p.grounded = false;
    expect(at()).toEqual({ clip: 'run', index: KES_FLIGHT_FRAME, x: 100, y: 200 });
    for (const mode of ['hang', 'hangBar', 'ladder'] as const) {
      p.mode = mode;
      expect(at(), mode).toEqual({ clip: 'climb', index: 0, x: 100, y: 200 });
    }
    p.mode = 'dead';
    expect(at().clip).toBe('idle');
  });

  it('plays the climb in step with the climb timer, ending where the simulation puts him', () => {
    const p = player();
    const { frames, travel } = KES_ATLAS.clips.climb;
    expect(travel).toEqual([44, -128]); // the ledge climb's path (GameConfig ledge reach, 20 u + 24 u across)
    p.mode = 'climbUp';
    p.facing = -1;
    p.pathX0 = 400;
    p.pathY0 = 300;
    p.pathX1 = 356;
    p.pathY1 = 172;
    let last = -1;
    for (let tick = 1; tick < Ticks.climbUp; tick += 1) {
      p.modeTicks = tick;
      const f = kesFrame(p, 0, 0, 0, 0);
      // A ledge climb moves exactly as the clip does: the frames are drawn at the hang the whole way.
      expect([f.clip, f.x, f.y]).toEqual(['climb', 400, 300]);
      expect(f.index).toBeGreaterThanOrEqual(last);
      last = f.index;
    }
    expect(last).toBe(frames - 1);
    // Straight up through a catwalk: the anchor slides back as he goes, so the last frame stands at the end.
    p.pathX1 = 400;
    p.modeTicks = 0;
    expect(kesFrame(p, 0, 0, 0, 0)).toMatchObject({ index: 0, x: 400, y: 300 });
    p.modeTicks = Ticks.climbUp;
    const top = kesFrame(p, 0, 0, 0, 0);
    expect([top.index, top.x + p.facing * travel[0], top.y + travel[1]]).toEqual([frames - 1, 400, 172]);
    // Lowering into a hang plays it backwards: from standing where he stood, to the hang frame at the hang.
    p.mode = 'lowerHang';
    p.facing = 1;
    p.pathX0 = 230; // standing, 30 u from the hang point
    p.pathY0 = 172;
    p.pathX1 = 200;
    p.pathY1 = 300;
    p.modeTicks = 0;
    const stand = kesFrame(p, 0, 0, 0, 0);
    expect([stand.index, stand.x + travel[0], stand.y + travel[1]]).toEqual([frames - 1, 230, 172]);
    p.modeTicks = Ticks.lowerHang;
    expect(kesFrame(p, 0, 0, 0, 0)).toEqual({ clip: 'climb', index: 0, x: 200, y: 300 });
  });
});
