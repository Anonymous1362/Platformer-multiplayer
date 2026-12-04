import type Phaser from 'phaser';
import { GameConfig } from '../../core/GameConfig';
import { TileFlag, type Level } from '../../core/level/LevelTypes';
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

function iceAt(level: Level, col: number, row: number): boolean {
  return (flagsAt(level, col, row) & TileFlag.Ice) !== 0;
}

/**
 * Look B rock (Art Bible §5; the approved craft ledge): the baked cliff face, anchored in world space so
 * stacked rows and neighbouring runs continue one another; a lit walk top with a chipped lip above every
 * exposed top (lighter than the faces, Art Bible §7.4); a ragged underside below overhangs; side faces whose
 * drawn width follows the camera (spec 9.3). One-way platforms are thin catwalks that light passes through;
 * spikes and lava carry the danger colour on their edges only. Static geometry is built once; per frame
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
        scene.add.image(piece.x, piece.y, piece.key).setOrigin(0, 0).setDepth(Depth.TerrainFront);
      }
      this.drawSpecialTiles(level, hazards, false);
      return;
    }
    for (let row = 0; row < level.heightTiles; row += 1) {
      let col = 0;
      while (col < level.widthTiles) {
        if (!solidAt(level, col, row)) {
          col += 1;
          continue;
        }
        const start = col;
        while (col < level.widthTiles && solidAt(level, col, row)) col += 1;
        this.drawRun(scene, level, row, start, col - 1);
      }
    }
    this.drawSpecialTiles(level, hazards, true);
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
    g.fillStyle(Palette.grate, 1).fillRect(x, y + 2, w, 7); // deck
    g.fillStyle(Palette.rockDark, 0.9);
    for (let gx = x + 3; gx < x + w - 2; gx += 6) g.fillRect(gx, y + 4, 2, 4); // grate slots
    g.fillStyle(Palette.rockEdge, 1).fillRect(x, y, w, 2); // lit top edge
    if (!rails) return;
    g.lineStyle(2, Palette.metalDark, 0.85);
    g.lineBetween(x, y - 20, x + w, y - 20);
    for (let px = x + 4; px < x + w; px += 32) g.lineBetween(px, y - 20, px, y);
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
