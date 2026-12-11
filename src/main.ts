/**
 * The entry point: it picks the renderer before either engine loads, so each path loads only its own: the 2D
 * game (Phaser, `app/Main2D`) or the 3D spike of step 5R1 (Three.js, `render3d/Spike3D`,
 * docs/RENDER_3D_PLAN.md §7). `?render=3d` opens the spike; a build made with VITE_RENDER=3d (the spike's debug
 * APK) opens it by default, and `?render=2d` returns to the 2D game there.
 */

const asked = new URLSearchParams(window.location.search).get('render');
const built: unknown = import.meta.env['VITE_RENDER'];
const mode = asked === '2d' || asked === '3d' ? asked : built === '3d' ? '3d' : '2d';

function failed(error: unknown): void {
  // Only a chunk that cannot load lands here (offline, a stale cache): each path handles its own errors.
  console.error(error);
  const root = document.getElementById('game-root');
  if (root) root.textContent = `Could not start: ${error instanceof Error ? error.message : String(error)}`;
}

if (mode === '3d') {
  import('./render3d/Spike3D').then(({ startSpike3D }) => startSpike3D()).catch(failed);
} else {
  import('./app/Main2D').catch(failed);
}
