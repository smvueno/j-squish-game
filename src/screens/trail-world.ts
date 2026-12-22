import { veg, vegSvg } from '../art';
import { genTables } from '../levelgen';
import { t } from '../text';
import { bannerOf, lastLevel, nodeAt, terrainOf, themeFor, worldCount } from '../trail';
import { el } from './dom';

export interface WorldFrame {
  width: number;
  sx: number;
  /** Pixels from the top of the trail to a point y pixels above level 1. */
  topOf: (y: number) => number;
}

/** The power-ups on a world's gate: the ones it has, its new one big, the later ones as shadows. */
function powerRow(w: number): HTMLElement {
  const row = el('p', 'gate-powers');
  genTables.powerups.forEach((id, i) => {
    const state = i < w - 1 ? 'had' : i === w - 1 ? 'new' : 'locked';
    const pic = el('span', `gate-power ${state}`);
    pic.innerHTML = vegSvg(veg, id, 'idle');
    row.append(pic);
  });
  return row;
}

/** A gate: two wooden posts and a sign with the world's number and name. */
function gate(w: number, f: WorldFrame): HTMLElement {
  const theme = themeFor(w);
  const box = bannerOf(w);
  const g = el('div', 'trail-gate');
  g.style.left = `${String(f.width / 2 + box.x * f.sx)}px`;
  g.style.top = `${String(f.topOf(box.y))}px`;
  g.style.width = `${String(box.w)}px`;
  g.style.height = `${String(box.h)}px`;
  g.style.setProperty('--ink', theme.palette.ink);
  g.style.setProperty('--sign', theme.palette.sign);
  g.style.setProperty('--wood', theme.palette.wood);
  g.append(el('i', 'gate-post l'), el('i', 'gate-post r'));
  const sign = el('p', 'gate-sign');
  sign.append(el('b', '', t('trail.world', { n: w })), el('span', '', t(theme.name)));
  g.append(sign, powerRow(w));
  return g;
}

/** The end of the trail: the path fades into a soft blur, with a sign that more is on the way. */
function ending(f: WorldFrame, onSoon: () => void): HTMLElement[] {
  const last = worldCount();
  const boss = nodeAt(lastLevel());
  const fog = el('div', 'trail-fog');
  // The fog starts just above the boss ribbon, so the boss stays sharp.
  fog.style.height = `${String(f.topOf(boss.y + boss.size / 2 + 50))}px`;
  const box = bannerOf(last + 1);
  const sign = el('div', 'trail-soon');
  sign.style.left = `${String(f.width / 2 + box.x * f.sx)}px`;
  sign.style.top = `${String(f.topOf(box.y))}px`;
  sign.style.setProperty('--ink', themeFor(last).palette.ink);
  sign.style.setProperty('--wood', themeFor(last).palette.wood);
  const board = el('p', 'soon-board', t('trail.soon'));
  board.addEventListener('click', onSoon);
  sign.append(el('i', 'soon-post'), board);
  return [fog, sign];
}

/** Each world's ground colour as a band, the gates between worlds, and the foggy end of the trail. */
export function paintWorlds(
  bands: HTMLElement,
  gates: HTMLElement,
  f: WorldFrame,
  onSoon: () => void,
) {
  bands.replaceChildren();
  gates.replaceChildren();
  for (let w = 1; w <= worldCount(); w++) {
    const tr = terrainOf(w);
    const band = el('div', 'trail-band');
    const top = w === worldCount() ? 0 : f.topOf(tr.hi);
    const bottom = w === 1 ? f.topOf(tr.lo - 400) : f.topOf(tr.lo);
    band.style.top = `${String(top)}px`;
    band.style.height = `${String(bottom - top)}px`;
    band.style.background = themeFor(w).palette.ground[0];
    bands.append(band);
    gates.append(gate(w, f));
  }
  gates.append(...ending(f, onSoon));
}
