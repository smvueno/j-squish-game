import { genTables } from '../levelgen';
import type { SceneryKind, Theme } from '../trail';
import { t } from '../text';
import { button, createLayer, el } from './dom';
import { multText } from './mult';
import { newPowerup } from './new-power';
import { sceneryElement } from './scenery-art';
import './world-entry.css';

const SVG = 'http://www.w3.org/2000/svg';
/** Where the pieces of the little view stand (view box 0 0 240 96), landmarks in the middle. */
const SPOTS = [
  { x: 36, y: 62, r: 22 },
  { x: 92, y: 44, r: 36 },
  { x: 160, y: 46, r: 36 },
  { x: 212, y: 66, r: 20 },
];
/** Steps of the climb between the first and the last multiplier. */
const STEPS = 3;

/** The world's ground with two of its plain pieces around its two landmarks. */
function view(theme: Theme): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 240 96');
  svg.setAttribute('class', 'world-view');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.background = theme.palette.ground[0];
  const [a, b] = Object.keys(theme.scenery.items) as SceneryKind[];
  const [c, d] = theme.scenery.landmarks.map((l) => l.kind);
  [a, c, d, b].forEach((kind, i) => {
    const spot = SPOTS[i];
    if (kind && spot)
      svg.append(sceneryElement(kind, theme.palette.ink, spot.x, spot.y, spot.r, i > 1));
  });
  return svg;
}

/** The multiplier badge starting again, with the steps it will climb. */
function climb(from: number, to: number): HTMLElement {
  const row = el('p', 'world-climb');
  const badge = (m: number, cls: string) =>
    el('span', `mult-badge ${cls}`, multText(m, true) ?? '');
  row.append(badge(from, 'start'));
  for (let i = 1; i <= STEPS; i++) {
    const step = el('span', 'world-step');
    step.style.setProperty('--i', String(i));
    row.append(step);
  }
  row.append(badge(to, 'goal'));
  return row;
}

export interface WorldEntryInfo {
  world: number;
  theme: Theme;
  /** The score multiplier of the world's first and last level. */
  from: number;
  to: number;
}

export interface WorldEntry {
  /** Shows the new world; `then` runs once, when the player goes on. */
  show: (info: WorldEntryInfo, then: () => void) => void;
  hide: () => void;
}

/** The short moment on first entering a world: a fresh start, not a loss. */
export function createWorldEntry(host: HTMLElement): WorldEntry {
  let next: (() => void) | null = null;
  const goOn = () => {
    const then = next;
    next = null;
    layer.close();
    then?.();
  };
  const layer = createLayer(host, 'world-entry', 'centre', undefined, goOn);
  layer.panel.classList.add('card', 'world-entry');
  return {
    show({ world, theme, from, to }, then) {
      next = then;
      const power = genTables.powerups[world - 1];
      layer.panel.replaceChildren(
        el('p', 'world-kicker', t('trail.world', { n: world })),
        el('h2', 'card-title', t(`trail.theme.${theme.id}`)),
        view(theme),
        climb(from, to),
        ...(power ? [newPowerup(power)] : []),
        button('big primary', t('card.play'), goOn),
      );
      layer.open();
    },
    hide() {
      next = null;
      layer.close();
    },
  };
}
