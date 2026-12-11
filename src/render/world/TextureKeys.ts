/**
 * Texture keys the level scene draws, in one Phaser-free module so tests can check them against the
 * asset manifest (every key must be listed there so real art can replace the procedural version).
 */
export const PARALLAX_TEXTURES = [
  'bg_sky',
  'bg_kepler_stars',
  'fx_heartstar',
  'fx_star_core',
  'bg_kepler_horizon',
  'bg_kepler_far',
  'bg_kepler_mid_0',
  'bg_kepler_mid_1',
  'bg_kepler_wreck',
  'bg_kepler_near_0',
  'bg_kepler_near_1',
  'fx_mist',
  'fx_shaft',
  'fx_glow',
] as const;

export const LEVEL_TEXTURES = [
  'terrain_side',
  'terrain_top',
  'terrain_front',
  'terrain_under',
  'dec_crystal',
  'dec_crystal_glow',
  'fg_kepler',
  'char_kes',
  'char_hero',
  'char_hero_accent',
  'enemy_crawler',
  'pickup_shard',
  'fx_glow',
  'fx_shadow',
  'fx_ring',
  'fx_beam',
  'fx_vignette',
] as const;
