import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { installGlobalErrorHandlers, Log } from '../app/Log';
import { KES2, POSES, type Colourway, type PoseName } from './KesV2';
import light3d from './light3d.json';
import { QUALITY_3D, skyEnvironment, type Quality3D } from './World3D';

/**
 * Kes v2's turnaround (step 5R2, docs/RENDER_3D_PLAN.md §4), opened with `?view=kes`: the game file under the
 * game's light (its sun, its sky as ambient, its fog colour behind), turning slowly on a patch of rock. Buttons
 * pick his colourway (the owner chooses one), a pose (rest, relaxed, mid-stride: the skin bending at the joints)
 * and how near the camera is (the game's distance, close, his face). A drag turns him by hand. `?q=` picks the
 * quality tier, as in the 3D spike. Render-only.
 */

declare global {
  interface Window {
    /** Read-only hooks for automated tests of the turnaround; present only with `?test=1`. */
    __CD_KES__?: {
      readonly frames: () => number;
      readonly colourway: () => string;
      readonly pose: () => PoseName;
      readonly bones: () => number;
      readonly heightM: () => number;
      readonly triangles: () => number;
    };
  }
}

type ViewName = 'game' | 'close' | 'face';

const ASSETS_3D = 'assets3d/';
const TURN_DEG_S = 18;
const FOV_DEG = 28;
/** How much of the view's height he fills: about as in the game, closer, and his head. */
const VIEWS: Readonly<Record<ViewName, { fill: number; lookY: number; spanM: number }>> = {
  game: { fill: 0.26, lookY: 0.62, spanM: KES2.heightM },
  close: { fill: 0.86, lookY: 0.66, spanM: KES2.heightM },
  face: { fill: 0.62, lookY: 1.19, spanM: 0.3 },
};
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
/** Button labels short enough for a phone held sideways (the full names are the buttons' titles). */
const SHORT: Readonly<Record<string, string>> = { teal: 'Teal-grey', olive: 'Olive', blue: 'Dusty blue' };
/** The buttons' panel: at the right when the screen is wider than tall, along the bottom otherwise. */
const PANEL_W = 300;

function quality(search: URLSearchParams): Quality3D {
  const q = search.get('q');
  return q === 'battery' || q === 'high' ? q : 'balanced';
}

function hasWebGL2(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

function isBone(o: THREE.Object3D | undefined): o is THREE.Bone {
  return o instanceof THREE.Bone;
}

function isSkinned(o: THREE.Object3D): o is THREE.SkinnedMesh {
  return o instanceof THREE.SkinnedMesh;
}

function message(text: string, role: string): void {
  const el = document.createElement('div');
  el.dataset['role'] = role;
  el.textContent = text;
  Object.assign(el.style, {
    position: 'fixed',
    left: '50%',
    top: '40%',
    transform: 'translate(-50%, -50%)',
    padding: '16px 22px',
    borderRadius: '14px',
    background: 'rgba(8,12,16,0.86)',
    color: '#e6eef2',
    font: '600 16px system-ui, sans-serif',
    zIndex: '30',
  });
  document.body.append(el);
}

/** A row of toggle buttons; `pick` runs on a press, and the pressed one is marked. */
function buttonRow<T extends string>(
  parent: HTMLElement,
  label: string,
  items: readonly {
    readonly id: T;
    readonly text: string;
    readonly title?: string;
    readonly swatch?: readonly string[];
  }[],
  start: T,
  pick: (id: T) => void,
): void {
  const row = document.createElement('div');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
  Object.assign(row.style, { display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' });
  const buttons: HTMLButtonElement[] = [];
  for (const item of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset['kesOption'] = item.id;
    b.textContent = item.text;
    if (item.title) b.title = item.title;
    Object.assign(b.style, {
      minHeight: '40px',
      padding: '6px 12px',
      borderRadius: '20px',
      border: '1px solid rgba(230,238,242,0.35)',
      background: 'rgba(10,14,18,0.72)',
      color: '#e6eef2',
      font: '600 13px system-ui, sans-serif',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
    });
    for (const hex of item.swatch ?? []) {
      const dot = document.createElement('span');
      Object.assign(dot.style, {
        width: '14px',
        height: '14px',
        borderRadius: '7px',
        background: hex,
        border: '1px solid rgba(255,255,255,0.4)',
      });
      b.prepend(dot);
    }
    b.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === b));
      pick(item.id);
    });
    b.setAttribute('aria-pressed', String(item.id === start));
    buttons.push(b);
    row.append(b);
  }
  parent.append(row);
}

/** Turns a bone about a world axis (or its own x axis), about its head, from wherever it is now. */
function turn(bone: THREE.Bone, axis: 'x' | 'y' | 'z' | 'local-x', deg: number): void {
  const rad = THREE.MathUtils.degToRad(deg);
  if (axis === 'local-x') {
    bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(AXES.x, rad));
  } else {
    const parent = new THREE.Quaternion();
    bone.parent?.getWorldQuaternion(parent);
    const local = AXES[axis].clone().applyQuaternion(parent.invert());
    bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local, rad));
  }
  bone.updateMatrixWorld(true);
}

export async function startKesViewer(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const testMode = params.get('test') === '1';
  const log = new Log({ now: () => performance.now(), verbose: import.meta.env.DEV, console });
  installGlobalErrorHandlers(window, log);
  document.body.dataset['render'] = '3d';
  if (!hasWebGL2()) {
    message('The 3D view needs WebGL 2.', 'webgl2-required');
    document.body.dataset['kesview'] = 'unsupported';
    return;
  }
  const tier = quality(params);
  const q = QUALITY_3D[tier];
  const renderer = new THREE.WebGLRenderer({ antialias: q.antialias, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = light3d.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.dataset['role'] = 'canvas3d';
  Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', touchAction: 'none' });
  document.body.style.margin = '0';
  document.body.style.background = light3d.fog.color;
  document.body.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(light3d.fog.color);
  const env = skyEnvironment(renderer);
  const [sx = 0, sy = 1, sz = 0] = light3d.sun.towardSun;
  // The game's sun comes from the side of the play line; here it lights his front three-quarter.
  const sun = new THREE.DirectionalLight(light3d.sun.color, light3d.sun.intensity);
  sun.position.set(sx * 3, sy * 3, Math.abs(sz) * 3 + 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.8, bottom: -0.4, near: 0.5, far: 9 });
  sun.shadow.camera.updateProjectionMatrix();
  const rim = new THREE.DirectionalLight('#cfe3ff', 1.1);
  rim.position.set(-1.5, 2.2, -3);
  scene.add(sun, rim);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 64),
    new THREE.MeshStandardMaterial({ color: light3d.materials.rock, roughness: 0.95, envMap: env }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.05, 40);
  let view: ViewName = 'close';
  const place = (): void => {
    const v = VIEWS[view];
    const distance = v.spanM / v.fill / (2 * Math.tan(THREE.MathUtils.degToRad(FOV_DEG) / 2));
    camera.position.set(0, v.lookY + distance * 0.08, distance);
    camera.lookAt(0, v.lookY, 0);
  };
  const bar = document.createElement('div');
  const resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1) * q.renderScale);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = `${String(w)}px`;
    renderer.domElement.style.height = `${String(h)}px`;
    camera.aspect = w / Math.max(1, h);
    const side = w > h;
    const panel = Math.min(PANEL_W, w * 0.44);
    Object.assign(
      bar.style,
      side
        ? { left: 'auto', right: '10px', top: 'max(10px, env(safe-area-inset-top))', bottom: 'auto' }
        : { left: '10px', right: '10px', top: 'auto', bottom: 'max(10px, env(safe-area-inset-bottom))' },
      { width: side ? `${String(panel)}px` : 'auto' },
    );
    // He stands in the middle of the space the buttons leave free.
    camera.setViewOffset(w, h, side ? (panel + 10) / 2 : 0, side ? 0 : 70, w, h);
    camera.updateProjectionMatrix();
    place();
  };

  let gltfScene: THREE.Group;
  try {
    gltfScene = (await new GLTFLoader().loadAsync(`${ASSETS_3D}${KES2.file}`)).scene;
  } catch (error: unknown) {
    log.error('kesview', `${KES2.file} failed to load: ${String(error)}`);
    message(`Could not load Kes: ${String(error)}`, 'kes-failed');
    document.body.dataset['kesview'] = 'failed';
    return;
  }
  const turntable = new THREE.Group();
  turntable.add(gltfScene);
  scene.add(turntable);
  // Found while walking the scene: the textured material (its map swaps per colourway) and the skinned meshes
  // (one per material: his body and ORRIN's line).
  const found: { body: THREE.MeshStandardMaterial | null; skinned: THREE.SkinnedMesh[] } = {
    body: null,
    skinned: [],
  };
  gltfScene.traverse((o) => {
    if (isSkinned(o)) found.skinned.push(o);
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.envMap = env;
          if (m.map) found.body = m;
        }
      }
    }
  });
  const bones = new Map<string, THREE.Bone>();
  const rest = new Map<string, THREE.Quaternion>();
  gltfScene.traverse((o) => {
    if (isBone(o)) {
      bones.set(o.name, o);
      rest.set(o.name, o.quaternion.clone());
    }
  });

  // Colourways: the default is inside the GLB; the others load once, when first picked.
  const textures = new Map<string, THREE.Texture>();
  const original = found.body?.map ?? null;
  if (original) textures.set(KES2.defaultColourway, original);
  let colourway = KES2.defaultColourway;
  const wear = async (c: Colourway): Promise<void> => {
    let tex = textures.get(c.id);
    if (!tex && c.albedo) {
      tex = await new THREE.TextureLoader().loadAsync(`${ASSETS_3D}${c.albedo}`);
      tex.flipY = false; // glTF's convention, like the GLB's own texture
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = original?.anisotropy ?? 1;
      textures.set(c.id, tex);
    }
    const target = found.body;
    if (tex && target) {
      target.map = tex;
      target.needsUpdate = true;
      colourway = c.id;
    }
  };

  let pose: PoseName = 'relaxed';
  const strike = (name: PoseName): void => {
    for (const [bname, b] of bones) {
      const q0 = rest.get(bname);
      if (q0) b.quaternion.copy(q0);
    }
    gltfScene.updateMatrixWorld(true);
    for (const t of POSES[name]) {
      const b = bones.get(t.bone);
      if (b) turn(b, t.axis, t.deg);
    }
    pose = name;
  };
  strike(pose);

  // The buttons.
  Object.assign(bar.style, {
    position: 'fixed',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    zIndex: '20',
  });
  document.body.append(bar);
  resize();
  window.addEventListener('resize', resize);
  // Back to the 3D spike (the debug APK has no address bar).
  const back = document.createElement('a');
  back.href = '?render=3d';
  back.textContent = '‹ 3D spike';
  back.dataset['role'] = 'kes-back';
  Object.assign(back.style, {
    position: 'fixed',
    top: 'max(10px, env(safe-area-inset-top))',
    left: '10px',
    padding: '10px 14px',
    borderRadius: '20px',
    background: 'rgba(10,14,18,0.72)',
    color: '#e6eef2',
    font: '600 14px system-ui, sans-serif',
    textDecoration: 'none',
    zIndex: '20',
  });
  document.body.append(back);
  buttonRow(
    bar,
    'Colourway',
    KES2.colourways.map((c) => ({
      id: c.id,
      text: SHORT[c.id] ?? c.name,
      title: c.name,
      swatch: [c.trousers, c.top],
    })),
    KES2.defaultColourway,
    (id) => {
      const c = KES2.colourways.find((x) => x.id === id);
      if (c)
        wear(c).catch((error: unknown) => {
          log.warn('kesview', `colourway ${id}: ${String(error)}`);
        });
    },
  );
  let turning = true;
  buttonRow<PoseName>(
    bar,
    'Pose',
    [
      { id: 'relaxed', text: 'Relaxed' },
      { id: 'stride', text: 'Stride' },
      { id: 'rest', text: 'A-pose', title: 'The rest pose he is modelled in' },
    ],
    pose,
    strike,
  );
  buttonRow<ViewName>(
    bar,
    'Distance',
    [
      { id: 'game', text: 'Game view', title: 'About as near as the game camera' },
      { id: 'close', text: 'Close' },
      { id: 'face', text: 'Head' },
    ],
    view,
    (id) => {
      view = id;
      place();
    },
  );

  // A drag turns him by hand (and stops the turntable).
  let dragX: number | null = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    dragX = e.clientX;
    turning = false;
  });
  window.addEventListener('pointerup', () => {
    dragX = null;
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (dragX === null) return;
    turntable.rotation.y += (e.clientX - dragX) * 0.012;
    dragX = e.clientX;
  });

  let frames = 0;
  let last = performance.now();
  if (testMode) {
    window.__CD_KES__ = {
      frames: () => frames,
      colourway: () => colourway,
      pose: () => pose,
      bones: () => bones.size,
      heightM: () => {
        // His rest height: the bind-pose bounds of every skinned mesh together.
        const box = new THREE.Box3();
        for (const m of found.skinned) {
          m.geometry.computeBoundingBox();
          if (m.geometry.boundingBox) box.union(m.geometry.boundingBox);
        }
        return box.isEmpty() ? 0 : box.max.y - box.min.y;
      },
      triangles: () => renderer.info.render.triangles,
    };
  }
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (turning) turntable.rotation.y += THREE.MathUtils.degToRad(TURN_DEG_S) * dt;
    renderer.render(scene, camera);
    frames += 1;
  });
  document.body.dataset['kesview'] = 'ready';
}
