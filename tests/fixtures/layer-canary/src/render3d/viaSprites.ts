// Layer-rule canary: the 3D renderer must not reach Phaser, not even through another module.
import { phaserVersion } from '../render/sprites';

export const version = phaserVersion;
