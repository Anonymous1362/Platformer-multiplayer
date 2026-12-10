import type Phaser from 'phaser';
import { GameConfig } from '../../core/GameConfig';
import { TileFlag, type Level } from '../../core/level/LevelTypes';
import { slopeAt } from '../../core/level/TileShapes';
import { ledgeCorners } from '../../core/player/Ledges';
import { Palette } from '../../theme/ThemePalette';
import { Depth } from './Depth';
import type { PlayPiece } from './Dressing';

const TILE = GameConfig.world.tileSizeU;
/** The baked rock (tools/blender/kepler_b.py) repeats every 512 u across and down. */
const ROCK_PERIOD_U = 512;
/** terrain_top: the walk top seen by the 10° camera, 20 u above the feet line to 52 u below (the lip). */
const TOP_ABOVE_U = 20;
const TOP_BELOW_U = 52;
/** terrain_under hangs this far below an overhang. */
const UNDER_U = 32;
/** Side faces: width = clamp((slabEdgeX − cameraCenterX) × 0.035, −24, 24) (spec 9.3). */
const SIDE_FACTOR = 0.035;
const SIDE_MAX_U = 24;
const ICE_TINT = 0x9cc6e4;
/** Ramps are drawn, not baked, until the sets model them: the rock's average tone and the walk top's. */
const RAMP_ROCK = 0x07080a;
const RAMP_TOP = 0x161b1e;
/** The lit lip along a ramp: this far above its surface to this far below. */
const RAMP_LIP_ABOVE_U = 4;
const RAMP_LIP_BELOW_U = 14;

interface SideFace {
  readonly image: Phaser.GameObjects.TileSprite;
  readonly edgeX: number;
  /** -1: the face on the slab's left edge (seen when the edge is right of the camera). */
  readonly side: -1 | 1;
}

function flagsAt(level: Level, col: number, row: number): number {
  if (col < 0 || col >= level.widthTiles || row < 0 || row >= level.heightTiles) return 0;
  return level.tiles[row * level.widthTiles + col] ?? 0;
}

function solidAt(level: Level, col: number, row: number): boolean {
  return (flagsAt(level, col, row) & TileFlag.Solid) !== 0;
}

/** A full rock cell (ramps are drawn on their own). */
function fullAt(level: Level, col: number, row: number): boolean {
  return solidAt(level, col, row) && !slopeAt(level, col, row);
}

/** A convex quadrilateral a-b-c-d as two triangles (Graphics polygons want Vector2 instances). */
function quad(
  g: Phaser.GameObjects.Graphics,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): void {
  g.fillTriangle(ax, ay, bx, by, cx, cy);
  g.fillTriangle(ax, ay, cx, cy, dx, dy);
}

function iceAt(level: Level, col: number, row: number): boolean {
  return (flagsAt(level, col, row) & TileFlag.Ice) !== 0;
}

/**
 * Look B rock (Art Bible §5; the approved craft ledge): the baked cliff face, anchored in world space so
 * stacked rows and neighbouring runs continue one another; a lit walk top with a chipped lip above every
 * exposed top (lighter than the faces, Art Bible §7.4); a ragged underside below overhangs; side faces whose
 * drawn width follows the camera (spec 9.3). One-way platforms are thin catwalks that light passes through;
 * spikes and lava carry the danger colour on their edges only; ladders and roots are drawn over the rock. Static geometry is built once; per frame
 * only the side faces' widths change.
 */
export class TerrainView {
  private readonly sides: SideFace[] = [];
  private readonly danger: number;

  /**
   * `danger` is the hazard colour (the colorblind palette's danger). `art`: the level's play plane is a rendered
   * 2.5D set (spec §0.9); its chunks are drawn instead of rock and catwalks, over the invisible collision.
   */
  constructor(
    scene: Phaser.Scene,
    level: Level,
    danger: number = Palette.danger,
    art: readonly PlayPiece[] | null = null,
  ) {
    this.danger = danger;
    const hazards = scene.add.graphics().setDepth(Depth.TerrainFront + 0.05);
    if (art) {
      for (const piece of art) {
        scene.add
          .image(piece.x, piece.y, piece.key)
          .setOrigin(0, 0)
          .setScale(1 / (piece.pxPerU ?? 1))
          .setDepth(Depth.TerrainFront);
      }
      this.drawSpecialTiles(level, hazards, false);
      return;
    }
    for (let row = 0; row < level.heightTiles; row += 1) {
      let col = 0;
      while (col < level.widthTiles) {
        if (!fullAt(level, col, row)) {
          col += 1;
          continue;
        }
        const start = col;
        while (col < level.widthTiles && fullAt(level, col, row)) col += 1;
        this.drawRun(scene, level, row, start, col - 1);
      }
    }
    TerrainView.drawRamps(scene.add.graphics().setDepth(Depth.TerrainFront), level);
    TerrainView.drawLedgeWear(scene.add.graphics().setDepth(Depth.TerrainFront + 0.03), level);
    this.drawSpecialTiles(level, hazards, true);
  }

  /**
   * Things Kes can use catch the light (Art Bible v2, GAME_DESIGN §8.3): every corner he can hang from gets a
   * worn, lighter edge, a short polished band along the lip and down the face, with a faint glint of the
   * key light right on the corner. No icon, no glow; the same corners the simulation lets him catch.
   */
  static drawLedgeWear(g: Phaser.GameObjects.Graphics, level: Level): void {
    for (const c of ledgeCorners(level)) {
      // Along the top, from the corner inward (away from the side Kes hangs on): lighter than the walk
      // top, polished warm by the key light where the hands go.
      const inward = -c.side;
      const along = (len: number): number => (inward > 0 ? c.x : c.x - len);
      const face = (w: number): number => (inward > 0 ? c.x : c.x - w);
      g.fillStyle(Palette.rockTop, 1).fillRect(along(44), c.y - 1, 44, 4);
      g.fillStyle(Palette.starKey, 0.32).fillRect(along(30), c.y - 1, 30, 3);
      // Down the face, where the fingers wear it.
      g.fillStyle(Palette.rockTop, 0.85).fillRect(face(3), c.y, 3, 26);
      g.fillStyle(Palette.starKey, 0.22).fillRect(face(2), c.y, 2, 16);
      // A faint glint right on the corner.
      g.fillStyle(Palette.starKey, 0.8).fillRect(along(10), c.y - 1, 10, 2);
    }
  }

  /**
   * Ramp cells (GAME_DESIGN §3.1): rock below the surface and a lit lip along it, in the baked rock's tones
   * (the rendered sets will model their own ramps).
   */
  static drawRamps(g: Phaser.GameObjects.Graphics, level: Level): void {
    for (let row = 0; row < level.heightTiles; row += 1) {
      for (let col = 0; col < level.widthTiles; col += 1) {
        const shape = slopeAt(level, col, row);
        if (!shape) continue;
        const x0 = col * TILE;
        const x1 = x0 + TILE;
        const y = row * TILE;
        const yl = y + shape.left;
        const yr = y + shape.right;
        const below = solidAt(level, col, row + 1) ? y + TILE : y + TILE - 4;
        g.fillStyle(RAMP_ROCK, 1);
        quad(g, x0, yl, x1, yr, x1, below, x0, below);
        // The lip: a lit band following the surface, clipped to the cell's bottom.
        const lipL = Math.min(below, yl + RAMP_LIP_BELOW_U);
        const lipR = Math.min(below, yr + RAMP_LIP_BELOW_U);
        g.fillStyle(RAMP_TOP, 1);
        quad(g, x0, yl - RAMP_LIP_ABOVE_U, x1, yr - RAMP_LIP_ABOVE_U, x1, lipR, x0, lipL);
        g.lineStyle(2, Palette.rockEdge, 1).lineBetween(x0, yl - RAMP_LIP_ABOVE_U, x1, yr - RAMP_LIP_ABOVE_U);
      }
    }
  }

  /** A ladder: two rails and rungs every quarter tile (Art Bible §6: metal reads thin and dark). */
  private static ladder(g: Phaser.GameObjects.Graphics, x: number, y: number, top: boolean): void {
    g.fillStyle(Palette.metalDark, 1);
    g.fillRect(x + 12, y + (top ? -10 : 0), 4, TILE + (top ? 10 : 0));
    g.fillRect(x + TILE - 16, y + (top ? -10 : 0), 4, TILE + (top ? 10 : 0));
    for (let ry = y + 8; ry < y + TILE; ry += 16) {
      g.fillStyle(Palette.grate, 1).fillRect(x + 16, ry, TILE - 32, 4);
      g.fillStyle(Palette.rockEdge, 1).fillRect(x + 16, ry, TILE - 32, 1);
    }
  }

  /** Roots: three hanging strands with knots, swaying in place per cell (deterministic, not animated). */
  private static roots(g: Phaser.GameObjects.Graphics, x: number, y: number, col: number, row: number): void {
    for (let i = 0; i < 3; i += 1) {
      const base = x + 18 + i * 14;
      const phase = (col * 7 + row * 3 + i * 5) % 11;
      g.lineStyle(i === 1 ? 5 : 3, i === 1 ? Palette.lichen : Palette.moss, 1);
      const sway = (k: number): number => base + Math.sin((k + phase) * 0.9) * 4;
      for (let k = 0; k < 8; k += 1) {
        g.lineBetween(sway(k), y + k * (TILE / 8), sway(k + 1), y + (k + 1) * (TILE / 8));
      }
      g.fillStyle(Palette.lichen, 1).fillCircle(base + Math.sin(phase) * 4, y + 20 + i * 12, 3);
    }
  }

  private tile(
    scene: Phaser.Scene,
    key: string,
    x: number,
    y: number,
    w: number,
    h: number,
    periodX: number,
    periodY: number,
  ): Phaser.GameObjects.TileSprite {
    const sprite = scene.add.tileSprite(x, y, w, h, key).setOrigin(0, 0);
    const src = sprite.texture.getSourceImage();
    const sx = src.width > 0 ? periodX / src.width : 1;
    const sy = src.height > 0 ? periodY / src.height : 1;
    sprite.setTileScale(sx, sy);
    // World-anchored: the texture continues across runs and rows (tilePosition is in texture pixels).
    sprite.tilePositionX = x / sx;
    sprite.tilePositionY = periodY === ROCK_PERIOD_U ? y / sy : 0;
    return sprite;
  }

  private drawRun(scene: Phaser.Scene, level: Level, row: number, c0: number, c1: number): void {
    const y = row * TILE;
    // Faces, one stretch per run of tiles that look the same (ice or not).
    let s0 = c0;
    while (s0 <= c1) {
      const ice = iceAt(level, s0, row);
      let s1 = s0;
      while (s1 + 1 <= c1 && iceAt(level, s1 + 1, row) === ice) s1 += 1;
      const face = this.tile(
        scene,
        'terrain_front',
        s0 * TILE,
        y,
        (s1 - s0 + 1) * TILE,
        TILE,
        ROCK_PERIOD_U,
        ROCK_PERIOD_U,
      );
      face.setDepth(Depth.TerrainFront - 0.02);
      if (ice) face.setTint(ICE_TINT);
      s0 = s1 + 1;
    }
    // The walk top above every exposed stretch, and the ragged underside below every overhang.
    for (const [test, key, dy, h, depth] of [
      [
        (c: number) => !solidAt(level, c, row - 1),
        'terrain_top',
        -TOP_ABOVE_U,
        TOP_ABOVE_U + TOP_BELOW_U,
        0.02,
      ],
      [(c: number) => !solidAt(level, c, row + 1), 'terrain_under', TILE - 4, UNDER_U, 0.01],
    ] as const) {
      let c = c0;
      while (c <= c1) {
        if (!test(c)) {
          c += 1;
          continue;
        }
        const s = c;
        const ice = iceAt(level, c, row);
        while (c <= c1 && test(c) && iceAt(level, c, row) === ice) c += 1;
        const strip = this.tile(scene, key, s * TILE, y + dy, (c - s) * TILE, h, ROCK_PERIOD_U, h);
        strip.setDepth(Depth.TerrainFront + depth);
        if (ice) strip.setTint(ICE_TINT);
      }
    }
    // Side faces at exposed vertical edges.
    if (!solidAt(level, c0 - 1, row)) this.addSide(scene, c0 * TILE, y, -1);
    if (!solidAt(level, c1 + 1, row)) this.addSide(scene, (c1 + 1) * TILE, y, 1);
  }

  private addSide(scene: Phaser.Scene, edgeX: number, y: number, side: -1 | 1): void {
    const image = this.tile(scene, 'terrain_side', edgeX, y, SIDE_MAX_U, TILE, SIDE_MAX_U, ROCK_PERIOD_U)
      .setOrigin(side === -1 ? 1 : 0, 0)
      .setFlipX(side === -1)
      .setDepth(Depth.TerrainBack);
    image.tilePositionX = 0;
    this.sides.push({ image, edgeX, side });
  }

  /** A thin catwalk (Art Bible §6: one-way platforms read thin; light passes through the truss). */
  static catwalk(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, rails: boolean): void {
    const truss = 14;
    g.lineStyle(2, Palette.metalDark, 0.95);
    g.lineBetween(x, y + 9 + truss, x + w, y + 9 + truss); // lower chord
    for (let bx = x; bx < x + w - 1; bx += 16) {
      const nx = Math.min(x + w, bx + 16);
      g.lineBetween(bx, y + 9, nx, y + 9 + truss);
      g.lineBetween(bx, y + 9 + truss, bx, y + 9);
    }
    // Thick enough, and lit along its top, to read as a floor at phone size (owner's phone video,
    // 2026-12-10: the 7 u deck vanished and Kes seemed to stand on air).
    g.fillStyle(Palette.grate, 1).fillRect(x, y + 2, w, 9); // deck
    g.fillStyle(Palette.rockDark, 0.9);
    for (let gx = x + 3; gx < x + w - 2; gx += 6) g.fillRect(gx, y + 5, 2, 4); // grate slots
    g.fillStyle(Palette.rockEdge, 1).fillRect(x, y, w, 3); // top edge
    g.fillStyle(Palette.starKey, 0.45).fillRect(x, y, w, 2); // the key light catching it
    if (!rails) return;
    g.lineStyle(3, Palette.grate, 1);
    g.lineBetween(x, y - 20, x + w, y - 20);
    g.lineStyle(2, Palette.grate, 1);
    for (let px = x + 4; px < x + w; px += 32) g.lineBetween(px, y - 20, px, y);
    g.lineStyle(1, Palette.starKey, 0.35).lineBetween(x, y - 21, x + w, y - 21); // lit rail
  }

  private drawSpecialTiles(level: Level, g: Phaser.GameObjects.Graphics, catwalks: boolean): void {
    for (let row = 0; row < level.heightTiles; row += 1) {
      let col = 0;
      while (col < level.widthTiles) {
        const f = flagsAt(level, col, row);
        if ((f & TileFlag.OneWay) !== 0) {
          const s = col;
          while (col < level.widthTiles && (flagsAt(level, col, row) & TileFlag.OneWay) !== 0) col += 1;
          if (catwalks) TerrainView.catwalk(g, s * TILE, row * TILE, (col - s) * TILE, true);
          continue;
        }
        const x = col * TILE;
        const y = row * TILE;
        if ((f & TileFlag.Climb) !== 0) {
          const top = (flagsAt(level, col, row - 1) & TileFlag.Climb) === 0;
          if ((f & TileFlag.Roots) !== 0) TerrainView.roots(g, x, y, col, row);
          else TerrainView.ladder(g, x, y, top);
        }
        if ((f & TileFlag.Spikes) !== 0) this.spikes(g, x, y);
        else if ((f & TileFlag.Lava) !== 0) {
          const lavaAbove = (flagsAt(level, col, row - 1) & TileFlag.Lava) !== 0;
          const top = lavaAbove ? 0 : 14;
          g.fillStyle(0x1a0706, 1).fillRect(x, y + top, TILE, TILE - top);
          if (!lavaAbove) {
            g.fillStyle(0x5a1408, 1).fillRect(x, y + top, TILE, 12);
            g.fillStyle(Palette.fire, 0.9).fillRect(x, y + top, TILE, 4);
            g.fillStyle(this.danger, 1).fillRect(x, y + top, TILE, 2); // the hazard edge
          }
        }
        col += 1;
      }
    }
  }

  /** Dark broken shards with the danger colour on their edges only (a hazard, Art Bible §2). */
  private spikes(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const base = y + TILE - 6;
    g.fillStyle(this.danger, 0.22).fillRect(x, base - 3, TILE, 3); // a faint glow along the base
    g.fillStyle(Palette.rockDark, 1).fillRect(x, base, TILE, 6);
    const shards = [
      [4, 13, 30],
      [15, 12, 42],
      [26, 14, 26],
      [38, 12, 38],
      [50, 13, 30],
    ] as const;
    for (const [dx, w, h] of shards) {
      const sx = x + dx;
      const tipX = sx + w * 0.55;
      const tipY = base - h;
      g.fillStyle(Palette.metalDark, 1).fillTriangle(sx, base, tipX, tipY, sx + w, base);
      g.fillStyle(Palette.hull, 1).fillTriangle(sx, base, tipX, tipY, sx + w * 0.4, base); // lit facet
      g.lineStyle(2, this.danger, 1).lineBetween(tipX, tipY, sx + w, base); // the hazard edge
      g.fillStyle(this.danger, 1).fillCircle(tipX, tipY + 1, 1.8);
    }
  }

  /** Per frame: side faces widen toward the side facing the camera center. */
  update(cameraCenterX: number): void {
    for (const face of this.sides) {
      const w = Math.max(-SIDE_MAX_U, Math.min(SIDE_MAX_U, (face.edgeX - cameraCenterX) * SIDE_FACTOR));
      // A left edge shows its face when it is right of the camera (w > 0), a right edge when left (w < 0).
      const visibleWidth = face.side === -1 ? w : -w;
      if (visibleWidth < 1) {
        face.image.setVisible(false);
      } else {
        face.image.setVisible(true);
        face.image.displayWidth = visibleWidth;
      }
    }
  }
}
