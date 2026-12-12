import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KES2, POSES } from '../../src/render3d/KesV2';

/**
 * Step 5R2 (docs/RENDER_3D_PLAN.md §4): Kes v2's game file and its manifest agree, and both keep the budget:
 * 4–8k triangles, one 1024 px texture set, 35 bones, four weights a vertex, 1.32 m tall.
 */

interface GltfAccessor {
  readonly count: number;
  readonly type: string;
  readonly max?: readonly number[];
  readonly min?: readonly number[];
}
interface GltfPrimitive {
  readonly attributes: Readonly<Record<string, number>>;
  readonly indices?: number;
  readonly material?: number;
}
interface Gltf {
  readonly accessors: readonly GltfAccessor[];
  readonly meshes: readonly { readonly primitives: readonly GltfPrimitive[] }[];
  readonly skins: readonly { readonly joints: readonly number[] }[];
  readonly nodes: readonly { readonly name?: string }[];
  readonly materials: readonly {
    readonly name?: string;
    readonly normalTexture?: unknown;
    readonly occlusionTexture?: unknown;
    readonly pbrMetallicRoughness?: {
      readonly baseColorTexture?: unknown;
      readonly metallicRoughnessTexture?: unknown;
    };
  }[];
  readonly images: readonly { readonly mimeType?: string }[];
  readonly animations?: readonly unknown[];
}

const DIR = 'public/assets3d/';

function readGlb(path: string): Gltf {
  const buf = readFileSync(path);
  expect(buf.readUInt32LE(0)).toBe(0x46546c67); // 'glTF'
  expect(buf.readUInt32LE(4)).toBe(2);
  const jsonLength = buf.readUInt32LE(12);
  expect(buf.readUInt32LE(16)).toBe(0x4e4f534a); // 'JSON'
  return JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8')) as Gltf;
}

describe('Kes v2 (char_kes_v2.glb and src/render3d/kes2.json)', () => {
  const gltf = readGlb(`${DIR}${KES2.file}`);

  it('keeps the triangle budget, and the manifest counts the same triangles', () => {
    let triangles = 0;
    for (const mesh of gltf.meshes)
      for (const p of mesh.primitives) {
        expect(p.indices).toBeDefined();
        triangles += (gltf.accessors[p.indices ?? -1]?.count ?? 0) / 3;
      }
    expect(triangles).toBeGreaterThanOrEqual(4000);
    expect(triangles).toBeLessThanOrEqual(8000);
    expect(triangles).toBe(KES2.triangles);
  });

  it('is skinned to the 35 bones the manifest lists, four weights a vertex, with tangents for its normal map', () => {
    expect(gltf.skins).toHaveLength(1);
    const joints = gltf.skins[0]?.joints ?? [];
    expect(joints).toHaveLength(35);
    expect(KES2.bones).toHaveLength(35);
    expect(new Set(joints.map((j) => gltf.nodes[j]?.name))).toEqual(new Set(KES2.bones));
    for (const name of ['thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R', 'head', 'root'])
      expect(KES2.bones).toContain(name);
    expect(KES2.influences).toBe(4);
    for (const mesh of gltf.meshes)
      for (const p of mesh.primitives)
        for (const attr of ['POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']) {
          expect(p.attributes[attr], attr).toBeDefined();
        }
    expect(gltf.animations ?? []).toHaveLength(0); // the clips come in step 5R3
  });

  it('stands 1.32 m tall on the ground (glTF is y-up, metres)', () => {
    let top = -Infinity;
    let bottom = Infinity;
    for (const mesh of gltf.meshes)
      for (const p of mesh.primitives) {
        const acc = gltf.accessors[p.attributes['POSITION'] ?? -1];
        top = Math.max(top, acc?.max?.[1] ?? -Infinity);
        bottom = Math.min(bottom, acc?.min?.[1] ?? Infinity);
      }
    expect(top).toBeCloseTo(1.32, 3);
    expect(bottom).toBeCloseTo(0, 3);
    expect(KES2.heightM).toBeCloseTo(1.32, 3);
    expect(KES2.unitsPerMetre).toBe(79);
  });

  it('has one textured material (albedo, normal, occlusion-roughness-metal in WebP) and ORRIN’s line', () => {
    expect(gltf.materials.map((m) => m.name)).toEqual(KES2.materials);
    const body = gltf.materials.find((m) => m.name === 'kes2');
    expect(body?.pbrMetallicRoughness?.baseColorTexture).toBeDefined();
    expect(body?.pbrMetallicRoughness?.metallicRoughnessTexture).toBeDefined();
    expect(body?.normalTexture).toBeDefined();
    expect(body?.occlusionTexture).toBeDefined();
    expect(gltf.images.length).toBeGreaterThanOrEqual(3);
    for (const img of gltf.images) expect(img.mimeType).toBe('image/webp');
    expect(KES2.texture).toBe(1024);
  });

  it('offers three colourways, none red, each albedo present', () => {
    expect(KES2.colourways).toHaveLength(3);
    expect(KES2.colourways.map((c) => c.id)).toContain(KES2.defaultColourway);
    for (const c of KES2.colourways) {
      if (c.id === KES2.defaultColourway) expect(c.albedo).toBeNull();
      else expect(existsSync(`${DIR}${c.albedo ?? ''}`), c.id).toBe(true);
      for (const hex of [c.top, c.trousers]) {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        // No red: red must not lead both other channels by much (the INSIDE boy's colour is not his).
        expect((r ?? 0) - Math.max(g ?? 0, b ?? 0), `${c.id} ${hex}`).toBeLessThan(24);
      }
    }
  });

  it("names only bones the skeleton has in the turnaround's poses", () => {
    for (const turns of Object.values(POSES)) for (const t of turns) expect(KES2.bones).toContain(t.bone);
  });
});
