import type { Random } from '../../core/Random';
import { cssHex, hexNumber, Palette, StyleTokens } from '../../theme/ThemePalette';
import type { Painter, PainterSpec } from './NeoCelestial';

/**
 * Look B "Ember Dark" textures the engine paints itself (the sky, the Heartstar, shafts, mist), plus the
 * procedural fallbacks for the Blender-baked Kepler kit (tools/blender/kepler_b.py), so the game never shows
 * a missing texture (spec 9.6). Deterministic: every painter draws from its own seeded generator.
 */

function rgba(hex: number, alpha: number): string {
  return `rgba(${String((hex >> 16) & 0xff)},${String((hex >> 8) & 0xff)},${String(hex & 0xff)},${String(alpha)})`;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** A colour from the sky stops at `t` (0 top, 1 bottom), as [r, g, b] 0–255. */
function skyAt(t: number): [number, number, number] {
  const stops = StyleTokens.sky;
  for (let i = 1; i < stops.length; i += 1) {
    const a = stops[i - 1];
    const b = stops[i];
    if (!a || !b) continue;
    const ta = Number(a[0]);
    const tb = Number(b[0]);
    if (t <= tb) {
      const k = tb > ta ? (t - ta) / (tb - ta) : 0;
      const ca = hexNumber(String(a[1]));
      const cb = hexNumber(String(b[1]));
      const ch = (c: number, s: number): number => (c >> s) & 0xff;
      return [
        ch(ca, 16) + (ch(cb, 16) - ch(ca, 16)) * k,
        ch(ca, 8) + (ch(cb, 8) - ch(ca, 8)) * k,
        ch(ca, 0) + (ch(cb, 0) - ch(ca, 0)) * k,
      ];
    }
  }
  const last = hexNumber(String(stops.at(-1)?.[1] ?? '#000000'));
  return [(last >> 16) & 0xff, (last >> 8) & 0xff, last & 0xff];
}

/** Writes RGBA pixels from `fn(x, y) -> [r, g, b, a]` (0–255). */
function pixels(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fn: (x: number, y: number) => readonly [number, number, number, number],
): void {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [r, g, b, a] = fn(x, y);
      const i = (y * w + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Periodic value noise (period `w` across): smooth, cheap, deterministic. */
function periodicNoise(rng: Random, cells: number): (u: number) => number {
  const v = Array.from({ length: cells }, () => rng.nextFloat());
  return (u: number) => {
    const x = ((u % 1) + 1) % 1;
    const p = x * cells;
    const i = Math.floor(p);
    const f = p - i;
    const a = v[i % cells] ?? 0;
    const b = v[(i + 1) % cells] ?? 0;
    const s = f * f * (3 - 2 * f);
    return a + (b - a) * s;
  };
}

/** The painted sky (Art Bible §4), dithered so the long gradient never bands. */
const sky: Painter = (ctx, w, h, rng) => {
  const neb = periodicNoise(rng, 9);
  const neb2 = periodicNoise(rng, 23);
  const cold = hexNumber('#5A7088');
  pixels(ctx, w, h, (x, y) => {
    const t = (y + 0.5) / h;
    const [r, g, b] = skyAt(t);
    // A faint, cold nebula high in the sky (the craft frame's deepest layer).
    const n =
      Math.max(0, (neb(x / w) * 0.65 + neb2(x / w + t * 0.7) * 0.35 - 0.5) * 3) *
      (1 - smoothstep(0.15, 0.55, t));
    const k = n * 0.05 * 255;
    const dither = rng.nextFloat() - 0.5;
    return [
      Math.round(r + k * (((cold >> 16) & 255) / 255) + dither),
      Math.round(g + k * (((cold >> 8) & 255) / 255) + dither),
      Math.round(b + k * ((cold & 255) / 255) + dither),
      255,
    ];
  });
};

/** Sparse, dim stars in the upper sky, fading into the haze; tiles across. */
const stars: Painter = (ctx, w, h, rng) => {
  ctx.clearRect(0, 0, w, h);
  const count = Math.round(w * h * StyleTokens.stars.density * 0.5);
  for (let i = 0; i < count; i += 1) {
    const x = rng.nextFloat() * w;
    const y = rng.nextFloat() * h;
    const b = rng.nextFloat() ** 3;
    const fade = 1 - smoothstep(0.35, 1, y / h);
    const a = Math.min(1, b * StyleTokens.stars.brightness * 2.2 * fade);
    if (a < 0.02) continue;
    const r = b > 0.6 ? 1.3 : 0.8;
    for (const dx of [-w, 0, w]) {
      ctx.fillStyle = `rgba(235,240,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x + dx, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

/**
 * The Heartstar's glow, soft corona ring and faint angled rays (white; the engine tints it and draws it at the
 * glow strength). The same maths as the craft frame (style_test.sky, craft_pass.heartstar), with the rays and
 * the ring scaled relative to the glow so one sprite opacity reproduces all three.
 */
const heartstar: Painter = (ctx, w, h) => {
  const cx = w / 2;
  const cy = h / 2;
  const t = StyleTokens;
  const strength = t.star.glowStrength * t.dark.starGlow;
  const core = (t.star.radius / t.star.glowRadius) * (w / 2);
  pixels(ctx, w, h, (x, y) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const d = Math.hypot(dx, dy);
    const r = d / (w / 2);
    const glow = Math.exp(-r * 3.2) * 0.8 + Math.exp(-r * 9) * 0.6;
    const ang = Math.atan2(dy, dx);
    const rays =
      (Math.abs(Math.cos(ang * 7)) ** 30 + Math.abs(Math.cos(ang * 11 + 0.6)) ** 40) * Math.exp(-r * 2.2);
    const ring =
      Math.exp(-(((d - core * 1.9) / (core * 0.4)) ** 2)) * 0.1 * smoothstep(core * 0.8, core * 1.3, d);
    const edge = 1 - smoothstep(0.86, 1, r);
    const a = Math.min(1, (glow + (rays * t.dark.rays + ring) / strength) * edge);
    return [255, 255, 255, Math.round(a * 255)];
  });
};

/** The broken star's disc: a pale core crossed by dark cracks, with three small fragments beside it. */
const starCore: Painter = (ctx, w, h) => {
  const cx = w / 2;
  const cy = h / 2;
  const r0 = w / 6;
  const cracks: readonly (readonly [number, number, number, number])[] = [
    [-1, -0.3, 0.6, 1],
    [-0.2, -1, 0.3, 0.2],
    [1, -0.5, -0.1, 0.1],
  ];
  const segDist = (
    px: number,
    py: number,
    [ax, ay, bx, by]: readonly [number, number, number, number],
  ): number => {
    const x1 = cx + ax * r0;
    const y1 = cy + ay * r0;
    const x2 = cx + bx * r0;
    const y2 = cy + by * r0;
    const vx = x2 - x1;
    const vy = y2 - y1;
    const k = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(px - x1 - k * vx, py - y1 - k * vy);
  };
  pixels(ctx, w, h, (x, y) => {
    const px = x + 0.5;
    const py = y + 0.5;
    let a = smoothstep(1, 0.82, Math.hypot(px - cx, py - cy) / r0);
    const crack = Math.min(...cracks.map((c) => segDist(px, py, c)));
    a *= 1 - 0.8 * (1 - smoothstep(0.6, 1.6, crack));
    for (const [fx, fy, fr] of [
      [1.7, -0.9, 0.22],
      [-1.5, 1.3, 0.16],
      [2.4, 0.8, 0.12],
    ] as const) {
      const d = Math.hypot(px - (cx + fx * r0), py - (cy + fy * r0)) / (fr * r0);
      a = Math.max(a, smoothstep(1, 0.6, d) * 0.9);
    }
    return [255, 255, 255, Math.round(a * 255)];
  });
};

/** One light shaft: a soft wedge from the star (top centre), fading with distance. */
const shaft: Painter = (ctx, w, h) => {
  pixels(ctx, w, h, (x, y) => {
    const t = (y + 0.5) / h;
    const half = 0.12 + 0.88 * t;
    const across = Math.abs((x + 0.5) / w - 0.5) * 2;
    const a = Math.exp(-((across / half) ** 2) * 3) * Math.exp(-t * 1.6) * Math.min(1, t * 6);
    return [255, 255, 255, Math.round(a * 255)];
  });
};

/** A mist sheet: soft wisps densest low, feathered at the top; tiles across. */
const mist: Painter = (ctx, w, h, rng) => {
  const n1 = periodicNoise(rng, 6);
  const n2 = periodicNoise(rng, 17);
  const n3 = periodicNoise(rng, 41);
  pixels(ctx, w, h, (x, y) => {
    const t = (y + 0.5) / h;
    const u = x / w;
    const wisps = n1(u + t * 0.15) * 0.55 + n2(u - t * 0.3) * 0.3 + n3(u + t * 0.6) * 0.15;
    const a = smoothstep(0, 0.7, t) * Math.min(1, Math.max(0, (wisps - 0.5) * 4 + 0.6) * 0.5 + 0.5);
    return [255, 255, 255, Math.round(a * 255)];
  });
};

/** Fallback rock (cold charcoal strata with a lit top) for the terrain keys; tiles across and down. */
function rockFace(dark: number): Painter {
  return (ctx, w, h, rng) => {
    const bands: number[] = [];
    let y = 0;
    while (y < h) {
      bands.push(y);
      y += 6 + rng.nextFloat() * 14;
    }
    pixels(ctx, w, h, (x, py) => {
      let k = 0;
      for (let i = 0; i < bands.length; i += 1) if ((bands[i] ?? 0) <= py) k = i;
      const shade = ((k * 37) % 7) / 7;
      const grit = rng.nextFloat() * 6;
      const base = 18 + shade * 10 + grit;
      const v = base * dark + (x % 97 < 1 ? -6 : 0);
      return [Math.round(v * 0.82), Math.round(v * 0.93), Math.round(v * 1.08), 255];
    });
  };
}

const rockTop: Painter = (ctx, w, h) => {
  const feet = Math.round(h * (20 / 72));
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssHex(Palette.rockMid);
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, 0, feet + 3);
  g.addColorStop(0, rgba(Palette.rockEdge, 0.4));
  g.addColorStop(1, rgba(Palette.rockEdge, 0.95));
  ctx.fillStyle = g;
  ctx.fillRect(0, feet - Math.round(h * (14 / 72)), w, Math.round(h * (24 / 72)));
  ctx.clearRect(0, 0, w, feet - Math.round(h * (14 / 72)));
};

const rockUnder: Painter = (ctx, w, h, rng) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssHex(Palette.rockDark);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * (0.35 + rng.nextFloat() * 0.3));
  ctx.lineTo(w, 0);
  ctx.closePath();
  ctx.fill();
};

/** Fallback parallax silhouettes: fogged spires on a band, in that layer's haze. */
function layerFallback(layer: string, seed: number): Painter {
  const d = StyleTokens.depth.find((x) => x.layer === layer);
  const haze = hexNumber(d?.haze ?? '#2C394A');
  return (ctx, w, h, rng) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < seed; i += 1) rng.nextFloat();
    ctx.fillStyle = rgba(haze, 0.9);
    ctx.beginPath();
    ctx.moveTo(0, h);
    let x = 0;
    while (x < w) {
      const sw = w * (0.03 + rng.nextFloat() * 0.06);
      const top = h * (0.15 + rng.nextFloat() * 0.6);
      ctx.lineTo(x, h * 0.75);
      ctx.lineTo(x + sw * 0.5, top);
      ctx.lineTo(x + sw, h * 0.75);
      x += sw + w * rng.nextFloat() * 0.05;
    }
    ctx.lineTo(w, h * 0.75);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  };
}

/** Fallback crystals: dark glassy prisms (body) or their teal glow (glow sheet). */
function crystals(glow: boolean): Painter {
  return (ctx, w, h, rng) => {
    const cw = w / 4;
    ctx.fillStyle = glow ? '#000000' : 'rgba(0,0,0,0)';
    ctx.clearRect(0, 0, w, h);
    if (glow) ctx.fillRect(0, 0, w, h);
    for (let c = 0; c < 4; c += 1) {
      const n = 2 + (c % 3);
      for (let i = 0; i < n; i += 1) {
        const x = c * cw + cw * (0.35 + rng.nextFloat() * 0.3);
        const top = h * (0.15 + rng.nextFloat() * 0.45);
        const half = cw * (0.05 + rng.nextFloat() * 0.04);
        ctx.fillStyle = glow ? rgba(Palette.crystalGlow, 0.55) : cssHex(Palette.crystalBody);
        ctx.beginPath();
        ctx.moveTo(x - half, h);
        ctx.lineTo(x - half, top + half * 2);
        ctx.lineTo(x, top);
        ctx.lineTo(x + half, top + half * 2);
        ctx.lineTo(x + half, h);
        ctx.closePath();
        ctx.fill();
      }
    }
  };
}

const frontRocks: Painter = (ctx, w, h, rng) => {
  const cw = w / 4;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = StyleTokens.foreground.color;
  for (let c = 0; c < 4; c += 1) {
    const cx = c * cw + cw / 2;
    ctx.beginPath();
    ctx.moveTo(c * cw + cw * 0.1, h);
    for (let k = 0; k <= 8; k += 1) {
      const a = Math.PI + (k / 8) * Math.PI;
      const r = cw * (0.32 + rng.nextFloat() * 0.12);
      ctx.lineTo(cx + Math.cos(a) * r, h - 4 + Math.sin(a) * r * (c === 3 ? 2.4 : 1.1));
    }
    ctx.lineTo(c * cw + cw * 0.9, h);
    ctx.closePath();
    ctx.fill();
  }
};

const wreck: Painter = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = rgba(hexNumber('#283546'), 0.95);
  ctx.beginPath();
  ctx.moveTo(w * 0.05, h);
  ctx.lineTo(w * 0.25, h * 0.55);
  ctx.lineTo(w * 0.7, h * 0.45);
  ctx.lineTo(w * 0.95, h * 0.7);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba(Palette.lamp, 0.8);
  ctx.fillRect(w * 0.5, h * 0.52, 4, 4);
};

/** A set level's play-plane chunk that failed to load: empty, and the level falls back to the tile rock. */
const blank: Painter = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
};

export const KEPLER_B_PAINTERS: Readonly<Record<string, PainterSpec>> = {
  play_kepler_slice_0: { width: 16, height: 16, paint: blank },
  play_kepler_slice_1: { width: 16, height: 16, paint: blank },
  play_kepler_slice_2: { width: 16, height: 16, paint: blank },
  bg_sky: { width: 256, height: 1024, paint: sky },
  bg_kepler_stars: { width: 1024, height: 512, paint: stars },
  fx_heartstar: { width: 512, height: 512, paint: heartstar },
  fx_star_core: { width: 128, height: 128, paint: starCore },
  fx_shaft: { width: 64, height: 512, paint: shaft },
  fx_mist: { width: 512, height: 256, paint: mist },
  terrain_front: { width: 256, height: 256, paint: rockFace(1) },
  terrain_top: { width: 256, height: 36, paint: rockTop },
  terrain_under: { width: 256, height: 32, paint: rockUnder },
  terrain_side: { width: 32, height: 256, paint: rockFace(0.55) },
  bg_kepler_horizon: { width: 960, height: 192, paint: layerFallback('horizon', 1) },
  bg_kepler_far: { width: 960, height: 270, paint: layerFallback('far', 2) },
  bg_kepler_mid_0: { width: 960, height: 500, paint: layerFallback('mid', 3) },
  bg_kepler_mid_1: { width: 960, height: 500, paint: layerFallback('mid', 4) },
  bg_kepler_near_0: { width: 960, height: 400, paint: layerFallback('near', 5) },
  bg_kepler_near_1: { width: 960, height: 400, paint: layerFallback('near', 6) },
  bg_kepler_wreck: { width: 436, height: 188, paint: wreck },
  dec_crystal: {
    width: 640,
    height: 192,
    paint: crystals(false),
    frames: { width: 160, height: 192, count: 4 },
  },
  dec_crystal_glow: {
    width: 640,
    height: 192,
    paint: crystals(true),
    frames: { width: 160, height: 192, count: 4 },
  },
  fg_kepler: {
    width: 1024,
    height: 256,
    paint: frontRocks,
    frames: { width: 256, height: 256, count: 4 },
  },
};
