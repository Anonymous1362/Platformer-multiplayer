import Phaser from 'phaser';

/**
 * Screen-space rim toward the star (Art Bible §3): brightens only the inner edge of a sprite on the side
 * that faces the light, the engine twin of the lookdev's `comp.rim_light_dir`. Sprites are lit flip-safe
 * (no left or right light), so the direction lives here, in screen space, and a sprite mirrored with flipX
 * is still lit from the star. One filter pass with two alpha taps per pixel; never an all-round outline.
 */

const NODE = 'FilterCdRimLight';

const FRAGMENT = [
  '#pragma phaserTemplate(shaderName)',
  'precision mediump float;',
  'uniform sampler2D uMainSampler;',
  'uniform vec2 resolution;',
  'uniform vec2 direction;',
  'uniform vec3 rimColor;',
  'uniform float amount;',
  'uniform float width;',
  'varying vec2 outTexCoord;',
  '#pragma phaserTemplate(fragmentHeader)',
  'void main ()',
  '{',
  '    vec4 c = texture2D(uMainSampler, outTexCoord);',
  '    vec2 d = direction * width / resolution;',
  '    float near = boundedSampler(uMainSampler, outTexCoord + d * 0.5).a;',
  '    float far = boundedSampler(uMainSampler, outTexCoord + d).a;',
  '    float edge = clamp(c.a - 0.5 * (near + far), 0.0, 1.0);',
  '    gl_FragColor = vec4(c.rgb + rimColor * (edge * amount * c.a), c.a);',
  '}',
].join('\n');

/** Controller: set `towardX`/`towardY` (screen direction from the sprite to the light) every frame. */
export class RimLightFilter extends Phaser.Filters.Controller {
  towardX = -0.7;
  towardY = -0.7;
  color: number;
  amount: number;
  /** Rim width in filter-texture pixels. */
  width: number;

  constructor(camera: Phaser.Cameras.Scene2D.Camera, color: number, amount: number, width: number) {
    super(camera, NODE);
    this.color = color;
    this.amount = amount;
    this.width = width;
  }

  /** Points the rim at a screen position (the star) from another (the sprite). */
  aim(fromX: number, fromY: number, lightX: number, lightY: number): void {
    const dx = lightX - fromX;
    const dy = lightY - fromY;
    const len = Math.hypot(dx, dy) || 1;
    this.towardX = dx / len;
    this.towardY = dy / len;
  }
}

class RimLightNode extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(NODE, manager, undefined, FRAGMENT);
  }

  override setupUniforms(
    controller: Phaser.Filters.Controller,
    ctx: Phaser.Renderer.WebGL.DrawingContext,
  ): void {
    if (!(controller instanceof RimLightFilter)) return;
    const c = controller;
    const pm = this.programManager;
    pm.setUniform('resolution', [ctx.width, ctx.height]);
    // Filter textures are y-up (GL); screen directions are y-down.
    pm.setUniform('direction', [c.towardX, -c.towardY]);
    pm.setUniform('rimColor', [
      ((c.color >> 16) & 255) / 255,
      ((c.color >> 8) & 255) / 255,
      (c.color & 255) / 255,
    ]);
    pm.setUniform('amount', c.amount);
    pm.setUniform('width', c.width);
  }
}

/** Registers the render node once per WebGL renderer; false where filters are unavailable (Canvas). */
export function registerRimLight(
  renderer: Phaser.Renderer.Canvas.CanvasRenderer | Phaser.Renderer.WebGL.WebGLRenderer,
): boolean {
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return false;
  if (!renderer.renderNodes.hasNode(NODE)) renderer.renderNodes.addNodeConstructor(NODE, RimLightNode);
  return true;
}
