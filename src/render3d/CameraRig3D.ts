import * as THREE from 'three';
import type { RigCamera } from '../render/fx/CameraRig';
import { M_PER_U, type Track } from './Track';

/**
 * The camera of the 3D view (docs/RENDER_3D_PLAN.md §3, "Camera"). The Step 4e rig (`CameraRig`: the framing,
 * the elastic follow, the handheld drift, jolts and shake) keeps running on a flat stand-in camera, in the
 * simulation's units; `placeLens` turns that camera into a perspective lens side-on to the track at the view's
 * centre, set back so the play line shows the same height the 2D view showed, turning with the track in bends.
 */

/** Vertical field of view (degrees), the tilt down at the play line, and the clip range (m). */
export const LENS = { fovDeg: 36, pitchDeg: 6, near: 0.3, far: 220 } as const;

/** What `CameraRig` drives, read back by `placeLens`: Phaser's camera's numbers, with no Phaser. */
export class FlatCamera implements RigCamera {
  width = 1;
  height = 1;
  zoom = 1;
  scrollX = 0;
  /** The view's centre in the simulation's units, and its roll (radians). */
  centerX = 0;
  centerY = 0;
  rotation = 0;

  /** The render size in CSS pixels, as Phaser's camera has it. */
  setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.scrollX = this.centerX - width / 2;
  }

  setZoom(zoom: number): this {
    this.zoom = zoom;
    return this;
  }

  centerOn(x: number, y: number): this {
    this.centerX = x;
    this.centerY = y;
    // Phaser keeps the zoom about the view's centre: scroll is the centre less half the screen.
    this.scrollX = x - this.width / 2;
    return this;
  }

  setRotation(radians: number): this {
    this.rotation = radians;
    return this;
  }

  /** The height the view shows at the play line (u). */
  get viewHeightU(): number {
    return this.height / this.zoom;
  }
}

/** How far back the lens sits (m) to show `viewHeightU` at the play line. */
export function lensDistanceM(viewHeightU: number): number {
  return (viewHeightU * M_PER_U) / (2 * Math.tan(((LENS.fovDeg / 2) * Math.PI) / 180));
}

const center = new THREE.Vector3();

/** Places `camera` for the flat camera's view on `track`; returns the point it looks at (world, m). */
export function placeLens(flat: FlatCamera, track: Track, camera: THREE.PerspectiveCamera): THREE.Vector3 {
  const d = lensDistanceM(flat.viewHeightU);
  const heading = track.frameAt(flat.centerX).heading;
  track.toWorld(flat.centerX, flat.centerY, 0, center);
  const pitch = (LENS.pitchDeg * Math.PI) / 180;
  const back = Math.cos(pitch) * d;
  camera.position.set(
    center.x + Math.sin(heading) * back,
    center.y + Math.sin(pitch) * d,
    center.z + Math.cos(heading) * back,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(center);
  camera.rotateZ(-flat.rotation);
  if (camera.fov !== LENS.fovDeg || camera.near !== LENS.near || camera.far !== LENS.far) {
    camera.fov = LENS.fovDeg;
    camera.near = LENS.near;
    camera.far = LENS.far;
    camera.updateProjectionMatrix();
  }
  return center;
}
