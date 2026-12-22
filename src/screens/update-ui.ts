import { t } from '../text';
import { button, createLayer, el } from './dom';
import './update.css';

export interface UpdateBar {
  /** Shows the bar empty and calls `frame(elapsedMs)` each animation frame; it returns the fill 0..1 and the bar hides itself a moment after 1. */
  run: (frame: (elapsedMs: number) => number, onFull: () => void) => void;
}

/** A slim bar at the very top of the screen. It never takes a tap, so play is never blocked. */
export function createUpdateBar(host: HTMLElement): UpdateBar {
  const root = el('div', 'update-bar');
  root.hidden = true;
  root.setAttribute('role', 'progressbar');
  root.setAttribute('aria-label', t('update.bar'));
  const fill = el('div', 'update-bar-fill');
  root.append(fill);
  host.append(root);
  let running = false;
  return {
    run(frame, onFull) {
      if (running) return;
      running = true;
      root.hidden = false;
      const t0 = performance.now();
      const tick = () => {
        const v = frame(performance.now() - t0);
        fill.style.transform = `scaleX(${v.toFixed(4)})`;
        root.setAttribute('aria-valuenow', String(Math.round(v * 100)));
        if (v < 1) {
          requestAnimationFrame(tick);
          return;
        }
        // Full: stay a beat so the end is seen, then go.
        window.setTimeout(() => {
          root.hidden = true;
          running = false;
          onFull();
        }, 350);
      };
      tick();
    },
  };
}

/** The small "Game updated" card with the new version and an OK button; `then` runs once it closes. */
export function createUpdatedNotice(host: HTMLElement): {
  show: (version: string, then: () => void) => void;
} {
  let after: () => void = () => undefined;
  const close = () => {
    layer.close();
    after();
  };
  const layer = createLayer(host, 'updated', 'centre', close);
  layer.panel.classList.add('card', 'small');
  const line = el('p', 'privacy-line');
  layer.panel.append(
    el('h2', 'card-title', t('update.title')),
    line,
    button('big primary', t('update.ok'), close),
  );
  return {
    show(version, then) {
      after = then;
      line.textContent = t('update.line', { v: version });
      layer.open();
    },
  };
}
