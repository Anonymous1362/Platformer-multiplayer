import * as z from 'zod/mini';
import kes2Json from './kes2.json';

/**
 * Kes v2 (step 5R2, docs/RENDER_3D_PLAN.md §4): the numbers tools/blender/kes2_bake.py wrote beside
 * public/assets3d/char_kes_v2.glb, and the turnaround's poses. Render-only.
 */

const ColourwaySchema = z.object({
  id: z.string(),
  name: z.string(),
  top: z.string(),
  trousers: z.string(),
  /** The albedo beside the GLB, or null for the one inside it (the default). */
  albedo: z.nullable(z.string()),
});

const Kes2Schema = z.object({
  schemaVersion: z.literal(1),
  file: z.string(),
  heightM: z.number().check(z.positive()),
  unitsPerMetre: z.number().check(z.positive()),
  triangles: z.number(),
  vertices: z.number(),
  texture: z.number(),
  influences: z.number(),
  bones: z.array(z.string()),
  materials: z.array(z.string()),
  colourways: z.array(ColourwaySchema),
  defaultColourway: z.string(),
  partsTriangles: z.record(z.string(), z.number()),
  scaleApplied: z.number(),
  glbBytes: z.number(),
});

export type Kes2 = z.infer<typeof Kes2Schema>;
export type Colourway = z.infer<typeof ColourwaySchema>;
export const KES2: Kes2 = Kes2Schema.parse(kes2Json);

/** A bone turned about a world axis (degrees; +X his left, +Y up, +Z his front), or about its own x axis. */
export interface PoseTurn {
  readonly bone: string;
  readonly axis: 'x' | 'y' | 'z' | 'local-x';
  readonly deg: number;
}

export type PoseName = 'rest' | 'relaxed' | 'stride';

const relaxedArms: readonly PoseTurn[] = [
  { bone: 'upper_arm_L', axis: 'z', deg: -38 },
  { bone: 'upper_arm_R', axis: 'z', deg: 38 },
  { bone: 'forearm_L', axis: 'x', deg: -16 },
  { bone: 'forearm_R', axis: 'x', deg: -16 },
  { bone: 'fingers_01_L', axis: 'local-x', deg: 22 },
  { bone: 'fingers_01_R', axis: 'local-x', deg: 22 },
  { bone: 'fingers_02_L', axis: 'local-x', deg: 28 },
  { bone: 'fingers_02_R', axis: 'local-x', deg: 28 },
];

/** The turnaround's poses, applied in order from the rest pose (parents before children). */
export const POSES: Readonly<Record<PoseName, readonly PoseTurn[]>> = {
  rest: [],
  relaxed: [{ bone: 'head', axis: 'x', deg: 5 }, ...relaxedArms],
  stride: [
    { bone: 'spine_02', axis: 'y', deg: -6 },
    { bone: 'head', axis: 'y', deg: 10 },
    { bone: 'thigh_L', axis: 'x', deg: -28 },
    { bone: 'shin_L', axis: 'x', deg: 22 },
    { bone: 'foot_L', axis: 'x', deg: 6 },
    { bone: 'thigh_R', axis: 'x', deg: 18 },
    { bone: 'shin_R', axis: 'x', deg: 38 },
    { bone: 'foot_R', axis: 'x', deg: -12 },
    ...relaxedArms,
    { bone: 'upper_arm_L', axis: 'x', deg: 22 },
    { bone: 'upper_arm_R', axis: 'x', deg: -22 },
    { bone: 'forearm_R', axis: 'x', deg: -24 },
  ],
};
