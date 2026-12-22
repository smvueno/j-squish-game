import { t } from '../text';
import { el } from './dom';

export interface Ring {
  root: HTMLElement;
  set(merges: number, every: number, full: boolean): void;
}

const NS = 'http://www.w3.org/2000/svg';
/** The circle's length is 100 so a fill of 37 is 37 percent of the way round. */
const LENGTH = 100;

/**
 * The progress ring badge on the tray: a track and a fill that grows with each merge. Nothing in
 * the middle. When the bar is full the progress keeps going round in red and the word FULL shows
 * on top (see powerups.css).
 */
export function createRing(): Ring {
  const root = el('div', 'tray-ring');
  root.setAttribute('role', 'img');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 44 44');
  svg.setAttribute('class', 'ring-svg');
  const circle = (cls: string) => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', '22');
    c.setAttribute('cy', '22');
    c.setAttribute('r', '17');
    c.setAttribute('pathLength', String(LENGTH));
    c.setAttribute('class', cls);
    return c;
  };
  const fill = circle('ring-fill');
  fill.setAttribute('stroke-dasharray', `${String(LENGTH)} ${String(LENGTH)}`);
  svg.append(circle('ring-track'), fill);
  const word = el('span', 'ring-word', t('tray.ringWord'));
  word.setAttribute('aria-hidden', 'true');
  root.append(svg, word);
  let last = -1;
  let key = '';
  return {
    root,
    set(merges, every, full) {
      const now = `${String(merges)}/${String(every)}/${String(full)}`;
      if (now === key) return;
      key = now;
      const share = Math.min(1, Math.max(0, merges / Math.max(1, every)));
      fill.setAttribute('stroke-dashoffset', String(LENGTH - share * LENGTH));
      root.style.setProperty('--share', share.toFixed(3));
      root.classList.toggle('full', full);
      root.classList.toggle('started', share > 0);
      root.classList.toggle('ready', share >= 1);
      root.setAttribute(
        'aria-label',
        full ? t('tray.ringFull') : t('tray.ring', { n: String(merges), total: String(every) }),
      );
      if (merges > last && last >= 0) {
        root.classList.remove('tick');
        root.getBoundingClientRect(); // restart the pulse
        root.classList.add('tick');
      }
      last = merges;
    },
  };
}
