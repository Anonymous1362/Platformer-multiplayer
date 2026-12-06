import * as z from 'zod/mini';

/**
 * Render-only level dressing (Art Bible §7.8: decor placed by hand in clusters, one set piece per
 * section): crystals, foreground occluders and the set piece, in content/dressing/<level id>.json. A
 * stopgap until Pass 2F brings the level file's `decor` layers (spec 5.2–5.3); until then the dressing
 * stays out of the level file, so the simulation, the level hash and every replay are untouched by art.
 */

const CrystalSchema = z.object({
  /** Base centre, world units (y is the ground it stands on). */
  x: z.number(),
  y: z.number(),
  /** Frame of `dec_crystal` (four clusters). */
  kind: z.number().check(z.int(), z.minimum(0), z.maximum(3)),
  scale: z.optional(z.number().check(z.positive())),
  flip: z.optional(z.boolean()),
  /** Hanging from a ceiling (drawn upside down). */
  hang: z.optional(z.boolean()),
  /** Its own glow level (Art Bible §5: no two neighbours match); 0.35–1.45. */
  glow: z.optional(z.number().check(z.minimum(0.2), z.maximum(1.6))),
});

const FrontSchema = z.object({
  /** Base centre in world units at the play plane; drawn with the front layer's parallax. */
  x: z.number(),
  y: z.number(),
  /** Frame of `fg_kepler` (three rocks and a crystal shard). */
  kind: z.number().check(z.int(), z.minimum(0), z.maximum(3)),
  scale: z.optional(z.number().check(z.positive())),
  flip: z.optional(z.boolean()),
});

const PlayPieceSchema = z.object({
  /** A play-plane art chunk (tools/blender/kepler_slice.py), drawn at its top-left in world units. */
  key: z.string(),
  x: z.number(),
  y: z.number(),
  /** Texture pixels per world unit (Step 4d: baked at the camera's 1.3×, so it stays sharp); default 1. */
  pxPerU: z.optional(z.number().check(z.positive())),
});

const BeaconSchema = z.object({
  /** A rusted amber emergency beacon's lamp, world units (Art Bible v2); it blinks on its own clock. */
  x: z.number(),
  y: z.number(),
  glow: z.optional(z.number().check(z.minimum(0.2), z.maximum(1.6))),
});

const WreckSchema = z.object({
  /** Camera centre x (world units) at which the wreck sits where it was framed in the lookdev. */
  x: z.number(),
});

export const DressingSchema = z.object({
  schemaVersion: z.literal(1),
  level: z.string(),
  /**
   * `tiles`: the rock is drawn from the collision tiles (test maps). `art`: the play plane is a real 2.5D set
   * rendered in Blender (`play`), over invisible collision (spec §0.9).
   */
  terrain: z.optional(z.enum(['tiles', 'art'])),
  play: z.optional(z.array(PlayPieceSchema)),
  /** Camera centre x (world) at which the backdrop shows as framed in the lookdev. */
  backdropAt: z.optional(z.number()),
  crystals: z.array(CrystalSchema),
  front: z.array(FrontSchema),
  beacons: z.optional(z.array(BeaconSchema)),
  wreck: z.optional(WreckSchema),
});

export type Dressing = z.infer<typeof DressingSchema>;
export type CrystalPlacement = Dressing['crystals'][number];
export type FrontPlacement = Dressing['front'][number];
export type PlayPiece = z.infer<typeof PlayPieceSchema>;
export type BeaconPlacement = z.infer<typeof BeaconSchema>;

export const EMPTY_DRESSING: Dressing = { schemaVersion: 1, level: '', crystals: [], front: [] };

/** Parses a dressing file; an invalid one draws no dressing (it is decoration) and reports why. */
export function parseDressing(raw: unknown): { readonly dressing: Dressing; readonly error: string | null } {
  const result = DressingSchema.safeParse(raw);
  if (result.success) return { dressing: result.data, error: null };
  return { dressing: EMPTY_DRESSING, error: z.prettifyError(result.error) };
}
