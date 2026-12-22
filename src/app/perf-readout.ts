import { t } from '../text';
import { createPerfMeter, type PerfSample } from './perf-meter';

const EVERY_SECONDS = 0.25;

/** What only a run on screen has; null on the home screen and the trail. */
export type PerfRun = { bodies: number; particles: number } | null;

/** Developer mode's small corner readout. Never takes taps; does nothing while switched off. */
export function createPerfReadout(host: HTMLElement, canvas: HTMLCanvasElement, on: () => boolean) {
  const box = document.createElement('pre');
  box.className = 'perf-readout';
  box.hidden = true;
  host.append(box);
  const meter = createPerfMeter(EVERY_SECONDS);

  function write(s: PerfSample, run: PerfRun) {
    const heap = (performance as { memory?: { usedJSHeapSize: number } }).memory;
    const size = t('perf.canvas', {
      width: canvas.width,
      height: canvas.height,
      dpr: Math.round(window.devicePixelRatio * 100) / 100,
    });
    const lines = [
      t('perf.speed', {
        now: Math.round(s.fps),
        low: Math.round(s.lowFps),
        frame: s.frameMs.toFixed(1),
        step: s.stepMs === null ? '-' : s.stepMs.toFixed(2),
      }),
      t('perf.counts', { bodies: run?.bodies ?? '-', particles: run?.particles ?? '-' }),
      heap
        ? t('perf.memory', { canvas: size, mb: Math.round(heap.usedJSHeapSize / 1_048_576) })
        : size,
    ];
    box.textContent = lines.join('\n');
  }

  return {
    frame(dt: number, run: PerfRun) {
      const show = on();
      if (box.hidden === show) {
        box.hidden = !show;
        meter.reset();
        box.textContent = '';
      }
      if (!show) return;
      const sample = meter.frame(dt);
      if (sample) write(sample, run);
    },
    /** Runs one physics step, timing it while the readout is on. */
    step<T>(run: () => T): T {
      if (box.hidden) return run();
      const start = performance.now();
      const out = run();
      meter.step(performance.now() - start);
      return out;
    },
  };
}
