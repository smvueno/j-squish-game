const NS = 'http://www.w3.org/2000/svg';

const OUTER =
  'M12.6 2.2C13.4 7 19.6 9 19.6 15A7.6 7.4 0 0 1 4.4 15C4.4 11.6 6.2 9.6 7.6 8.2C8 10 8.8 11 10 11.4C9.4 7.6 10.4 4.4 12.6 2.2Z';
const CORE =
  'M12.2 12C13 14.4 15.6 15.2 15.6 17.8A3.6 3.4 0 0 1 8.4 17.8C8.4 15.6 10.8 14.8 12.2 12Z';

/**
 * The streak's flame, in the star's sticker style: lit is a burning streak, off the same shape dim
 * (none yet). Size follows the font size; colours are in flame.css.
 */
export function flameIcon(state: 'on' | 'off' = 'on'): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `flame ${state}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const [cls, d] of [
    ['flame-edge', OUTER],
    ['flame-body', OUTER],
    ['flame-core', CORE],
  ] as const) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
