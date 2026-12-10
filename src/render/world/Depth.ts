/**
 * Draw order for the world (higher draws on top). One table so layers never fight. Look B's depth layers
 * run back to front as in the approved craft frame (Art Bible §4): sky, star, horizon, far, mid, wreck,
 * near (each with its mist sheet in front), shafts and motes, then the play plane, the foreground occluders
 * and the screen.
 */
export const Depth = {
  Sky: -100,
  Stars: -98,
  Heartstar: -96,
  BgHorizon: -90,
  BgFar: -85,
  BgMid: -80,
  BgWreck: -75,
  BgNear: -70,
  /** Added to a layer's depth for the mist sheet lying in front of it. */
  MistOffset: 1,
  Shafts: -62,
  MotesFar: -60,
  TerrainBack: 0,
  TerrainFront: 1,
  /** Crystals and other decor standing on the play plane, behind characters. */
  Decor: 1.5,
  Markers: 2,
  Shadows: 3,
  Pickups: 4,
  Enemies: 5,
  Players: 7,
  /** The front of shallow water (a wade zone): in front of the feet wading through it. */
  WaterFront: 7.5,
  Fx: 8,
  Foreground: 20,
  MotesNear: 21,
  Vignette: 29,
  Screen: 30,
} as const;
