import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PlayerState } from '../core/SimulationTypes';
import {
  clipTargets,
  climbAnchor,
  isClimbing,
  KES3D,
  solveTwoBone,
  turnYaw,
  type ClipTargets,
  type KesClipName,
} from './KesMotion';
import { M_PER_U, U_PER_M, type Track } from './Track';

/**
 * Kes in 3D (step 5R1): the Step 5a model exported to glTF (tools/blender/kes/gltf.py), its idle, run and climb
 * clips blended by `KesMotion`, placed on the track at the simulation's position, turning through the camera,
 * and his legs fitted to the ground under each foot (two-bone IK on slopes and steps). Render-only.
 */

/** The ground's height (simulation y, +y down) under simulation x near a height, or null over a gap. */
export type GroundAt = (xU: number, nearYU: number) => number | null;

const CLIPS: readonly KesClipName[] = ['idle', 'run', 'climb'];
/** Weights ease toward their targets with this time constant (s): blends, never pops. */
const BLEND_TAU_S = 0.08;
/** The body drops at most this far (m) so the lower foot reaches a slope. */
const MAX_DROP_M = 0.25;
const DROP_TAU_S = 0.06;
/** A foot more than this above its rest height (m) is swinging: no IK on it. */
const STANCE_LIFT_M = { from: 0.03, to: 0.12 };

interface Leg {
  readonly thigh: THREE.Bone;
  readonly shin: THREE.Bone;
  readonly foot: THREE.Bone;
}

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();

export class KesModel {
  /** Placed on the track each frame. */
  readonly root = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Record<KesClipName, THREE.AnimationAction>;
  private readonly legs: readonly Leg[];
  private readonly weights: Record<KesClipName, number> = { idle: 1, run: 0, climb: 0 };
  private idleS = 0;
  private runS = 0;
  private yaw = 0;
  private drop = 0;
  private ik = 0;
  private readonly restAnkleM: number;
  /** For the probe and the HUD: the last IK correction (m) and the active clip weights. */
  lastLift = 0;

  private constructor(gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }) {
    const scale = KES3D.unitsPerMetre / U_PER_M; // the model is in its own metres, 74 u each
    gltf.scene.scale.setScalar(scale);
    this.root.add(gltf.scene);
    this.restAnkleM = KES3D.feet.ankleHeightM * scale;
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        // A skinned mesh's bounds are its bind pose: never cull it by them.
        o.frustumCulled = false;
      }
    });
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    const clip = (name: KesClipName): THREE.AnimationClip => {
      const found = gltf.animations.find((a) => a.name === name);
      if (!found) throw new Error(`char_kes.glb has no ${name} clip`);
      return found;
    };
    const action = (name: KesClipName): THREE.AnimationAction => {
      const a = this.mixer.clipAction(clip(name));
      // Time is set by hand every frame (scrubbed climbs, speed-matched runs): the mixer only blends.
      a.setEffectiveTimeScale(0);
      a.setEffectiveWeight(name === 'idle' ? 1 : 0);
      a.play();
      return a;
    };
    this.actions = { idle: action('idle'), run: action('run'), climb: action('climb') };
    const bone = (name: string): THREE.Bone => {
      const b = gltf.scene.getObjectByName(name);
      if (!isBone(b)) throw new Error(`char_kes.glb has no bone ${name}`);
      return b;
    };
    this.legs = (['L', 'R'] as const).map((s) => ({
      thigh: bone(`thigh_${s}`),
      shin: bone(`shin_${s}`),
      foot: bone(`foot_${s}`),
    }));
  }

  static async load(url: string): Promise<KesModel> {
    const gltf = await new GLTFLoader().loadAsync(url);
    return new KesModel(gltf);
  }

  /** The clip weights now (for tests and the stats panel). */
  get blend(): Readonly<Record<KesClipName, number>> {
    return this.weights;
  }

  /**
   * Poses and places him for one rendered frame: `pose` is his interpolated feet position, `alpha` how far
   * the frame is between ticks, `dtS` the frame time (0 while paused, which freezes him).
   */
  update(
    p: PlayerState,
    pose: { readonly x: number; readonly y: number },
    alpha: number,
    track: Track,
    ground: GroundAt,
    dtS: number,
  ): void {
    const t = clipTargets(p, alpha);
    this.blendTo(t, dtS);
    const at = isClimbing(p) ? climbAnchor(p, alpha) : pose;
    const frame = track.frameAt(at.x);
    track.toWorld(at.x, at.y, 0, this.root.position);
    this.yaw = turnYaw(this.yaw, p.facing, dtS);
    this.root.rotation.set(0, frame.heading + this.yaw, 0);
    this.mixer.update(0);
    // Feet on the ground: only standing or running on it, faded in and out.
    const grounded = p.mode === 'ground' && p.grounded;
    const k = dtS > 0 ? 1 - Math.exp(-dtS / BLEND_TAU_S) : 0;
    this.ik += ((grounded ? 1 : 0) - this.ik) * k;
    this.root.updateMatrixWorld(true);
    this.fitFeet(at, track, ground, dtS);
  }

  private blendTo(t: ClipTargets, dtS: number): void {
    const k = dtS > 0 ? 1 - Math.exp(-dtS / BLEND_TAU_S) : 0;
    const want: Record<KesClipName, number> = { idle: t.idle, run: t.run, climb: t.climb };
    for (const name of CLIPS) this.weights[name] += (want[name] - this.weights[name]) * k;
    // A climb shows exactly its own pose: the anchor follows the clip, so a half-blended body would slide.
    if (t.climb === 1 && this.weights.climb > 0.98) {
      this.weights.idle = 0;
      this.weights.run = 0;
      this.weights.climb = 1;
    }
    const runLen = KES3D.clips.run.durationS;
    const idleLen = KES3D.clips.idle.durationS;
    this.idleS = (this.idleS + dtS) % idleLen;
    this.runS = t.runHoldS ?? (this.runS + dtS * t.runRate) % runLen;
    this.actions.idle.time = this.idleS;
    this.actions.run.time = this.runS;
    this.actions.climb.time = Math.min(t.climbS, KES3D.clips.climb.durationS - 1e-4);
    for (const name of CLIPS) this.actions[name].setEffectiveWeight(this.weights[name]);
  }

  /** Two-bone IK per leg onto the ground under each foot; the body drops for the lower one. */
  private fitFeet(
    at: { readonly x: number; readonly y: number },
    track: Track,
    ground: GroundAt,
    dtS: number,
  ): void {
    const baseM = track.heightM(at.y);
    const heading = track.frameAt(at.x).heading;
    const tangent = v1.set(Math.cos(heading), 0, -Math.sin(heading)).clone();
    const needs = this.legs.map((leg) => {
      const ankle = leg.foot.getWorldPosition(new THREE.Vector3());
      const lift = ankle.y - baseM - this.restAnkleM;
      const stance = 1 - smoothstep(STANCE_LIFT_M.from, STANCE_LIFT_M.to, lift);
      const along = ankle.clone().sub(this.root.position).dot(tangent) * U_PER_M;
      const groundY = ground(at.x + along, at.y);
      const need = groundY === null ? 0 : (at.y - groundY) * M_PER_U; // + where the ground under it is higher
      return {
        leg,
        ankle,
        weight: stance * this.ik,
        need: Math.max(-MAX_DROP_M, Math.min(MAX_DROP_M, need)),
      };
    });
    let low = 0;
    for (const n of needs) low = Math.min(low, n.need * n.weight);
    const k = dtS > 0 ? 1 - Math.exp(-dtS / DROP_TAU_S) : 0;
    this.drop += (low - this.drop) * k;
    this.lastLift = 0;
    if (Math.abs(this.drop) < 1e-4 && needs.every((n) => Math.abs(n.need * n.weight) < 1e-4)) return;
    this.root.position.y += this.drop;
    this.root.updateMatrixWorld(true);
    // His knees hinge about his left-right axis (the model's z).
    const hinge = v2.set(0, 0, 1).applyQuaternion(this.root.quaternion).clone();
    for (const n of needs) {
      const lift = (n.need - this.drop) * n.weight;
      if (Math.abs(lift) < 1e-4) continue;
      this.lastLift = Math.max(this.lastLift, Math.abs(lift));
      const hip = n.leg.thigh.getWorldPosition(new THREE.Vector3());
      const knee = n.leg.shin.getWorldPosition(new THREE.Vector3());
      const ankle = n.leg.foot.getWorldPosition(new THREE.Vector3());
      const target = ankle.clone();
      target.y += lift;
      const footWorld = n.leg.foot.getWorldQuaternion(new THREE.Quaternion());
      const solved = solveTwoBone(hip, knee, ankle, target, hinge);
      rotateBoneInWorld(n.leg.shin, solved.knee.axis, solved.knee.angle);
      rotateBoneInWorld(n.leg.thigh, solved.hip.axis, solved.hip.angle);
      n.leg.thigh.updateMatrixWorld(true);
      // The foot keeps the angle the clip gave it, whatever the leg above it did.
      const parent = n.leg.foot.parent;
      if (parent) {
        parent.getWorldQuaternion(q1);
        n.leg.foot.quaternion.copy(q1.invert().multiply(footWorld));
        n.leg.foot.updateMatrixWorld(true);
      }
    }
  }
}

/** Turns a bone about a world axis through its own origin by `angle`, by changing its local rotation. */
function rotateBoneInWorld(bone: THREE.Bone, axis: { x: number; y: number; z: number }, angle: number): void {
  if (Math.abs(angle) < 1e-7) return;
  bone.getWorldQuaternion(q2);
  const local = v3.set(axis.x, axis.y, axis.z).applyQuaternion(q3.copy(q2).invert());
  bone.quaternion.multiply(q1.setFromAxisAngle(local.normalize(), angle));
  bone.updateMatrixWorld(true);
}

function isBone(o: THREE.Object3D | undefined): o is THREE.Bone {
  return o !== undefined && (o as Partial<THREE.Bone>).isBone === true;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
