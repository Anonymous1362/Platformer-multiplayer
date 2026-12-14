import { FrameStats } from '../app/FrameStats';
import type { Quality3D, SceneStats } from './World3D';

/**
 * The 5R1 spike's measurements for the owner's phone (docs/RENDER_3D_PLAN.md §7: frame rate, memory, load time,
 * heat). A chip in the corner shows the frame rate; tapping it opens the panel: frame times, draw calls and
 * triangles, memory, the battery, the GPU, the render size, the quality tier, a benchmark (the gym's autopilot
 * replay for 60 s, or 5 minutes to watch the phone warm up and throttle) and a report to copy. A developer tool:
 * English only, like the 2D game's FPS badge.
 */

export interface BenchResult {
  readonly seconds: number;
  readonly frames: number;
  readonly avgFps: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly worstMs: number;
  /** Frames over 33 ms (below 30 fps). */
  readonly longFrames: number;
  /** The frame rate in each 10 s window: a falling line is the phone throttling as it warms up. */
  readonly fpsPer10s: readonly number[];
  readonly batteryStart: number | null;
  readonly batteryEnd: number | null;
  readonly heapStartMb: number | null;
  readonly heapEndMb: number | null;
}

/** Collects one benchmark's frame times. */
export class Bench {
  readonly seconds: number;
  private readonly frames: number[] = [];
  private readonly windows: number[] = [];
  private windowFrames = 0;
  private windowStart = 0;
  private elapsedMs = 0;
  private readonly batteryStart: number | null;
  private readonly heapStart: number | null;

  constructor(seconds: number, battery: number | null, heapMb: number | null) {
    this.seconds = seconds;
    this.batteryStart = battery;
    this.heapStart = heapMb;
  }

  /** Records a frame; true once the benchmark has run its time. */
  push(frameMs: number): boolean {
    this.frames.push(frameMs);
    this.elapsedMs += frameMs;
    this.windowFrames += 1;
    if (this.elapsedMs - this.windowStart >= 10_000) {
      this.windows.push((this.windowFrames * 1000) / (this.elapsedMs - this.windowStart));
      this.windowStart = this.elapsedMs;
      this.windowFrames = 0;
    }
    return this.elapsedMs >= this.seconds * 1000;
  }

  get progress(): number {
    return Math.min(1, this.elapsedMs / (this.seconds * 1000));
  }

  result(battery: number | null, heapMb: number | null): BenchResult {
    const sorted = [...this.frames].sort((a, b) => a - b);
    const at = (q: number): number =>
      sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] ?? 0;
    const total = this.frames.reduce((a, b) => a + b, 0);
    return {
      seconds: Math.round(total / 100) / 10,
      frames: this.frames.length,
      avgFps: round1((this.frames.length * 1000) / Math.max(1, total)),
      p50Ms: round1(at(0.5)),
      p95Ms: round1(at(0.95)),
      p99Ms: round1(at(0.99)),
      worstMs: round1(sorted.at(-1) ?? 0),
      longFrames: this.frames.filter((f) => f > 33.4).length,
      fpsPer10s: this.windows.map(round1),
      batteryStart: this.batteryStart,
      batteryEnd: battery,
      heapStartMb: this.heapStart,
      heapEndMb: heapMb,
    };
  }
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** What the panel shows, gathered by the runner. */
export interface PanelFacts {
  readonly quality: Quality3D;
  readonly scene: SceneStats;
  readonly renderSize: { readonly width: number; readonly height: number; readonly pixelRatio: number };
  readonly gpu: string;
  readonly loadMs: number;
  readonly lightmap: string;
  readonly kesBlend: string;
  readonly estimateMb: number;
}

export interface PanelActions {
  readonly setQuality: (q: Quality3D) => void;
  readonly bench: (seconds: number) => void;
  readonly to2d: () => void;
  /** Opens Kes v2's turnaround (step 5R2). */
  readonly toKes: () => void;
  readonly report: () => string;
}

/** Live battery level (0–1) where the browser reports it (Chrome and Android WebView do; Safari does not). */
export interface BatteryLike {
  readonly level: number;
  readonly charging: boolean;
}

export function heapMb(): number | null {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return memory ? Math.round(memory.usedJSHeapSize / 1048576) : null;
}

export class PerfPanel {
  readonly frames = new FrameStats(0.1, 600);
  private readonly chip: HTMLButtonElement;
  private readonly panel: HTMLDivElement;
  private readonly body: HTMLPreElement;
  private readonly status: HTMLDivElement;
  private open = false;
  private lastPaint = 0;
  private benchLine = '';

  constructor(parent: HTMLElement, actions: PanelActions, quality: Quality3D) {
    const doc = parent.ownerDocument;
    this.chip = doc.createElement('button');
    this.chip.dataset['role'] = 'perf3d-chip';
    this.chip.type = 'button';
    Object.assign(this.chip.style, {
      position: 'absolute',
      left: '8px',
      top: '8px',
      zIndex: '20',
      padding: '6px 10px',
      border: '0',
      borderRadius: '14px',
      background: 'rgba(6,10,14,0.72)',
      color: '#d8e2e6',
      font: '600 13px ui-monospace, monospace',
    });
    this.chip.textContent = '3D';
    this.chip.addEventListener('click', () => {
      this.open = !this.open;
      this.panel.style.display = this.open ? 'block' : 'none';
    });
    this.panel = doc.createElement('div');
    this.panel.dataset['role'] = 'perf3d-panel';
    Object.assign(this.panel.style, {
      display: 'none',
      position: 'absolute',
      left: '8px',
      top: '44px',
      zIndex: '20',
      maxWidth: 'min(420px, 92%)',
      maxHeight: '80%',
      overflow: 'auto',
      padding: '10px 12px',
      borderRadius: '10px',
      background: 'rgba(6,10,14,0.86)',
      color: '#d8e2e6',
      font: '12px ui-monospace, monospace',
    });
    this.body = doc.createElement('pre');
    Object.assign(this.body.style, { margin: '0 0 8px', whiteSpace: 'pre-wrap' });
    this.status = doc.createElement('div');
    this.status.dataset['role'] = 'perf3d-status';
    const row = (): HTMLDivElement => {
      const r = doc.createElement('div');
      Object.assign(r.style, { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '6px 0' });
      return r;
    };
    const button = (label: string, role: string, run: () => void): HTMLButtonElement => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset['role'] = role;
      Object.assign(b.style, {
        padding: '6px 10px',
        borderRadius: '8px',
        border: '1px solid #51606a',
        background: '#18222a',
        color: '#e6eef2',
        font: '600 12px system-ui, sans-serif',
      });
      b.addEventListener('click', run);
      return b;
    };
    const tiers = row();
    for (const q of ['battery', 'balanced', 'high'] as const) {
      const b = button(q === quality ? `• ${q}` : q, `perf3d-q-${q}`, () => {
        actions.setQuality(q);
      });
      tiers.append(b);
    }
    const runs = row();
    runs.append(
      button('Benchmark 60 s', 'perf3d-bench', () => {
        actions.bench(60);
      }),
      button('Soak 5 min', 'perf3d-soak', () => {
        actions.bench(300);
      }),
      button('Copy report', 'perf3d-copy', () => {
        void this.copy(actions.report());
      }),
      button('2D game', 'perf3d-2d', actions.to2d),
      button('Kes v2', 'perf3d-kes', actions.toKes),
    );
    this.panel.append(this.body, tiers, runs, this.status);
    parent.append(this.chip, this.panel);
  }

  /** Per rendered frame (the panel repaints twice a second). */
  frame(frameMs: number, nowMs: number, facts: () => PanelFacts): void {
    this.frames.record(frameMs);
    if (nowMs - this.lastPaint < 500) return;
    this.lastPaint = nowMs;
    const fps = Math.round(this.frames.fps);
    this.chip.textContent = `3D ${String(fps)} fps${this.benchLine ? ` · ${this.benchLine}` : ''}`;
    if (!this.open) return;
    const f = facts();
    const heap = heapMb();
    this.body.textContent = [
      `fps ${String(fps)}  ema ${this.frames.emaMs.toFixed(1)} ms  p95 ${this.frames.p95Ms().toFixed(1)} ms`,
      `draw calls ${String(f.scene.calls)}  triangles ${String(f.scene.triangles)}`,
      `geometries ${String(f.scene.geometries)}  textures ${String(f.scene.textures)}  programs ${String(f.scene.programs)}`,
      `GPU memory ~${String(f.estimateMb)} MB  JS heap ${heap === null ? 'n/a' : `${String(heap)} MB`}`,
      `render ${String(f.renderSize.width)}×${String(f.renderSize.height)} @${f.renderSize.pixelRatio.toFixed(2)}  tier ${f.quality}`,
      `load ${String(Math.round(f.loadMs))} ms  lightmap ${f.lightmap}`,
      `Kes ${f.kesBlend}`,
      `GPU ${f.gpu}`,
    ].join('\n');
  }

  setBenchProgress(text: string): void {
    this.benchLine = text;
  }

  showStatus(text: string): void {
    this.status.textContent = text;
  }

  private async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.showStatus('Report copied.');
    } catch {
      // No clipboard (an insecure context or a refusal): show it selected, to copy by hand.
      const area = this.panel.ownerDocument.createElement('textarea');
      area.value = text;
      Object.assign(area.style, { width: '100%', height: '160px', font: '11px ui-monospace, monospace' });
      this.status.replaceChildren(area);
      area.select();
    }
  }

  destroy(): void {
    this.chip.remove();
    this.panel.remove();
  }
}
