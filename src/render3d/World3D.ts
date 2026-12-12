import * as THREE from 'three';
import { GameConfig } from '../core/GameConfig';
import { Fnv1a32 } from '../core/Hash';
import type { Level } from '../core/level/LevelTypes';
import type { WorldState } from '../core/SimulationTypes';
import { lerpPose, type PrevPoses } from '../render/world/Poses';
import * as z from 'zod/mini';
import light3d from './light3d.json';
import lightmapsJson from './lightmaps.json';
import { LIGHTMAPPED, type SetData, type SetMaterial } from './SetBuilder';
import { M_PER_U, type Track } from './Track';

/**
 * The 3D scene of the 5R1 spike (docs/RENDER_3D_PLAN.md §3, "Light and look"): the set built from the level,
 * lit the way the plan sets out for phones. One real-time key light (the sun) with a soft shadow map that
 * follows the view; the static rock carries one baked lightmap (the sky and the sun's bounce, made in Blender
 * Cycles by tools/blender/set3d_bake.py); moving things take their ambient from the same sky as an environment
 * map; fog separates the depth. Moving platforms, crawlers and shards follow the simulation. Render-only.
 */

export type Quality3D = 'battery' | 'balanced' | 'high';

/** Per tier: the share of the device's pixels drawn, the shadow map's size, and multisampling. */
export const QUALITY_3D: Readonly<
  Record<Quality3D, { readonly renderScale: number; readonly shadowMap: number; readonly antialias: boolean }>
> = {
  battery: { renderScale: 0.6, shadowMap: 512, antialias: false },
  balanced: { renderScale: 0.8, shadowMap: 1024, antialias: true },
  high: { renderScale: 1, shadowMap: 2048, antialias: true },
};

export const LIGHT3D = light3d;
/** The light's key: a lightmap baked under other light (light3d.json changed since) is stale. */
export const LIGHT_HASH = new Fnv1a32().string(JSON.stringify(light3d)).hex();

/** src/render3d/lightmaps.json: what tools/blender/set3d_bake.py baked, per level, and for which geometry. */
const LightmapsSchema = z.object({
  schemaVersion: z.literal(1),
  levels: z.record(
    z.string(),
    z.object({
      file: z.string(),
      /** `SetData.key` and `SetData.hash` of the set it was baked for, and the light's hash (light3d.json). */
      setKey: z.string(),
      setHash: z.string(),
      lightHash: z.string(),
      /** The stored texels are the diffuse light pass divided by this. */
      scale: z.number().check(z.positive()),
      width: z.number(),
      height: z.number(),
      samples: z.number(),
    }),
  ),
});
export type LightmapIndex = z.infer<typeof LightmapsSchema>;
export const LIGHTMAPS: LightmapIndex = LightmapsSchema.parse(lightmapsJson);

/** The shadow map covers this square (m) around the view's centre: the view is about 10.5 m tall at 1.3×. */
const SHADOW_SPAN_M = 26;
/** Platforms, crawlers and shards stand this deep (m) around the play line. */
const PLATFORM_DEPTH_M = 1.6;
const SHADOW_RIGHT = new THREE.Vector3();
const SHADOW_UP = new THREE.Vector3();
const SHADOW_AT = new THREE.Vector3();

function color(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

/** The sky's radiance in a direction (linear RGB): ground below the horizon, horizon to zenith above it. */
export function skyAt(y: number, out: THREE.Color): THREE.Color {
  const { zenith, horizon, ground, exponent } = light3d.sky;
  if (y < 0) return out.copy(color(ground));
  return out.copy(color(horizon)).lerp(color(zenith), Math.pow(Math.min(1, y), exponent));
}

/** The sky as a prefiltered environment map: ambient for everything the lightmap does not light. */
export function skyEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const geometry = new THREE.SphereGeometry(10, 64, 32);
  const pos = geometry.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    skyAt(pos.getY(i) / 10, c);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sky = new THREE.Scene();
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    toneMapped: false,
  });
  sky.add(new THREE.Mesh(geometry, material));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(sky, 0.02);
  pmrem.dispose();
  geometry.dispose();
  material.dispose();
  return target.texture;
}

interface Body {
  readonly mesh: THREE.Object3D;
  readonly halfW: number;
  readonly halfH: number;
}

export interface SceneStats {
  readonly calls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly programs: number;
}

export class World3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.3, 220);
  readonly env: THREE.Texture;
  private readonly sun: THREE.DirectionalLight;
  private readonly towardSun: THREE.Vector3;
  private readonly materials = new Map<SetMaterial, THREE.Material>();
  private readonly platforms: Body[] = [];
  private readonly crawlers = new Map<number, Body>();
  private readonly shards = new Map<number, THREE.Mesh>();
  private readonly owned: { dispose(): void }[] = [];
  private readonly crawlerParts: {
    readonly geometry: THREE.BufferGeometry;
    readonly material: THREE.Material;
  };
  private readonly shardParts: { readonly geometry: THREE.BufferGeometry; readonly material: THREE.Material };
  private readonly track: Track;
  private timeS = 0;

  constructor(canvasParent: HTMLElement, track: Track, quality: Quality3D) {
    const q = QUALITY_3D[quality];
    this.track = track;
    this.renderer = new THREE.WebGLRenderer({
      antialias: q.antialias,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.AgXToneMapping;
    r.toneMappingExposure = light3d.exposure;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.domElement.dataset['role'] = 'canvas3d';
    canvasParent.append(r.domElement);

    const fog = color(light3d.fog.color);
    this.scene.background = fog;
    this.scene.fog = new THREE.FogExp2(fog, light3d.fog.density);
    this.env = skyEnvironment(r);
    this.owned.push(this.env);

    const [sx = 0, sy = 1, sz = 0] = light3d.sun.towardSun;
    this.towardSun = new THREE.Vector3(sx, sy, sz).normalize();
    this.sun = new THREE.DirectionalLight(color(light3d.sun.color), light3d.sun.intensity);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.set(q.shadowMap, q.shadowMap);
    s.radius = 2.5;
    s.bias = -0.0004;
    s.normalBias = 0.02;
    const half = SHADOW_SPAN_M / 2;
    Object.assign(s.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 90 });
    s.camera.updateProjectionMatrix();
    this.scene.add(this.sun, this.sun.target);

    this.crawlerParts = { geometry: crawlerGeometry(), material: this.dynamicMaterial('#2c2a2a', 0.7) };
    const shardMaterial = new THREE.MeshStandardMaterial({
      color: '#a8f0ff',
      emissive: '#4fd8f0',
      emissiveIntensity: 1.6,
      roughness: 0.3,
    });
    this.shardParts = { geometry: new THREE.OctahedronGeometry(0.16), material: shardMaterial };
    this.owned.push(
      this.crawlerParts.geometry,
      this.crawlerParts.material,
      this.shardParts.geometry,
      shardMaterial,
    );
  }

  /** A material for something that moves: lit by the key light and the sky. */
  dynamicMaterial(hex: string, roughness: number): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color: color(hex), roughness, envMap: this.env });
  }

  /** The level's set; `lightmap` lights the rock and ice when the bake matches the geometry. */
  addSet(
    set: SetData,
    lightmap: { readonly texture: THREE.Texture; readonly intensity: number } | null,
  ): void {
    for (const mesh of set.meshes) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
      if (mesh.uv1) geometry.setAttribute('uv1', new THREE.BufferAttribute(mesh.uv1, 2));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      geometry.computeBoundingSphere();
      const material = this.setMaterial(mesh.material, lightmap);
      const object = new THREE.Mesh(geometry, material);
      const opaque = mesh.material !== 'water' && mesh.material !== 'lava';
      object.castShadow = opaque && mesh.material !== 'backdrop';
      object.receiveShadow = opaque;
      object.matrixAutoUpdate = false;
      this.scene.add(object);
      this.owned.push(geometry);
    }
  }

  private setMaterial(
    name: SetMaterial,
    lightmap: { readonly texture: THREE.Texture; readonly intensity: number } | null,
  ): THREE.Material {
    const existing = this.materials.get(name);
    if (existing) return existing;
    const hex = light3d.materials[name];
    let m: THREE.Material;
    if (name === 'lava') {
      m = new THREE.MeshBasicMaterial({ color: color(hex) });
    } else if (name === 'water') {
      m = new THREE.MeshStandardMaterial({
        color: color(hex),
        roughness: 0.12,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        envMap: this.env,
      });
    } else {
      const baked = lightmap !== null && LIGHTMAPPED.has(name);
      const roughness = name === 'ice' ? 0.35 : name === 'spikes' ? 0.45 : 0.9;
      m = new THREE.MeshStandardMaterial({
        color: color(hex),
        roughness,
        metalness: name === 'spikes' ? 0.5 : 0,
        // Baked surfaces take their ambient from the lightmap only; the rest from the sky.
        ...(baked
          ? { lightMap: lightmap.texture, lightMapIntensity: lightmap.intensity }
          : { envMap: this.env }),
      });
    }
    this.materials.set(name, m);
    this.owned.push(m);
    return m;
  }

  /** Bodies for the level's moving platforms (crawlers and shards appear as the simulation spawns them). */
  addPlatforms(level: Level): void {
    const material = this.dynamicMaterial(light3d.materials.rock, 0.85);
    this.owned.push(material);
    for (const def of level.platforms) {
      const geometry = new THREE.BoxGeometry(def.w * M_PER_U, def.h * M_PER_U, PLATFORM_DEPTH_M);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.owned.push(geometry);
      this.platforms.push({ mesh, halfW: def.w / 2, halfH: def.h / 2 });
    }
  }

  /** Moves everything that moves to the frame between the last two ticks. */
  update(world: WorldState, prev: PrevPoses, alpha: number, dtS: number): void {
    this.timeS += dtS;
    world.platforms.forEach((p, i) => {
      const body = this.platforms[i];
      if (!body) return;
      const pose = lerpPose(prev.platforms[i], p, alpha);
      this.place(body.mesh, pose.x + body.halfW, pose.y + body.halfH, 0, 1);
    });
    const seen = new Set<number>();
    const crawlerSize = GameConfig.enemies.crawler.colliderU;
    for (const e of world.enemies) {
      seen.add(e.id);
      let body = this.crawlers.get(e.id);
      if (!body) {
        const mesh = new THREE.Mesh(this.crawlerParts.geometry, this.crawlerParts.material);
        mesh.castShadow = true;
        this.scene.add(mesh);
        body = { mesh, halfW: crawlerSize.width / 2, halfH: crawlerSize.height / 2 };
        this.crawlers.set(e.id, body);
      }
      const pose = lerpPose(prev.entities.get(e.id), e, alpha);
      body.mesh.visible = !e.asleep;
      this.place(body.mesh, pose.x, pose.y, 0, e.facing);
    }
    for (const [id, body] of this.crawlers) {
      if (seen.has(id)) continue;
      this.scene.remove(body.mesh);
      this.crawlers.delete(id);
    }
    seen.clear();
    for (const s of world.pickups) {
      seen.add(s.id);
      let mesh = this.shards.get(s.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.shardParts.geometry, this.shardParts.material);
        this.scene.add(mesh);
        this.shards.set(s.id, mesh);
      }
      this.place(mesh, s.x, s.y + Math.sin(this.timeS * 2.4 + s.id) * 5, 0, 1);
      mesh.rotateY(this.timeS * 1.7);
    }
    for (const [id, mesh] of this.shards) {
      if (seen.has(id)) continue;
      this.scene.remove(mesh);
      this.shards.delete(id);
    }
  }

  /** Puts an object at simulation (x, y) on the track, facing along it (or back, `facing` -1). */
  private place(object: THREE.Object3D, x: number, y: number, depthM: number, facing: 1 | -1): void {
    this.track.toWorld(x, y, depthM, object.position);
    const heading = this.track.frameAt(x).heading;
    object.rotation.set(0, heading + (facing === 1 ? 0 : Math.PI), 0);
  }

  /** The key light's shadow follows the view's centre, snapped to its texels so edges never crawl. */
  aimShadow(center: THREE.Vector3): void {
    const texel = SHADOW_SPAN_M / this.sun.shadow.mapSize.x;
    // Snap in the light's own frame: its right and up axes, and how far along its beam.
    const back = this.towardSun;
    const right = SHADOW_RIGHT.set(0, 1, 0).cross(back).normalize();
    const up = SHADOW_UP.copy(back).cross(right).normalize();
    const snap = (v: number): number => Math.round(v / texel) * texel;
    const r = snap(center.dot(right));
    const u = snap(center.dot(up));
    const b = center.dot(back);
    const at = SHADOW_AT.copy(back).multiplyScalar(b).addScaledVector(right, r).addScaledVector(up, u);
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).addScaledVector(back, 40);
    this.sun.target.updateMatrixWorld();
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(cssWidth, cssHeight, true);
    this.camera.aspect = cssWidth / Math.max(1, cssHeight);
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** Gives a loaded model's materials the sky's ambient (glTF materials come without it). */
  useSkyAmbient(object: THREE.Object3D): void {
    object.traverse((o) => {
      if (!isMesh(o)) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.envMap = this.env;
          m.needsUpdate = true;
        }
      }
    });
  }

  /** The renderer's counts for the last frame. */
  statsSnapshot(): SceneStats {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
    };
  }

  dispose(): void {
    for (const o of this.owned.splice(0)) o.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function isMesh(o: THREE.Object3D): o is THREE.Mesh {
  return (o as Partial<THREE.Mesh>).isMesh === true;
}

/** A crawler's body: a low, wide, flattened dome (56 × 40 u), its belly at its feet. */
function crawlerGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const w = GameConfig.enemies.crawler.colliderU.width * M_PER_U;
  const h = GameConfig.enemies.crawler.colliderU.height * M_PER_U;
  g.scale(w, h * 2, 0.55);
  return g;
}
