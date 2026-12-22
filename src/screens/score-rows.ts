import type { ScoreParts } from '../goals';
import { num, t } from '../text';
import { el, fruitImg } from './dom';

/** A falling drop, the mark of the drops that were not used. */
const DROP =
  '<svg class="score-drop" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5C9 7.500 5 11.500 5 15a7 7 0 0 0 14 0c0-3.500-4-7.500-7-12.500z"/></svg>';

/**
 * The big score taken apart under the line, one row per part, so it can be added up: the merges,
 * each unused drop's pay, the fruit left. Nothing when the score is the merges alone.
 */
export function scoreRows(parts: ScoreParts, fruitIcon: (tier: number) => string): HTMLElement[] {
  const { merges, drops, fruit } = parts;
  if (!drops && fruit === 0) return [];
  const list = el('ul', 'score-rows');
  const row = (icon: HTMLElement, label: string, value: string) => {
    const li = el('li');
    li.append(icon, el('span', 'score-label', label), el('span', 'score-value', value));
    list.append(li);
  };
  const picture = (tier: number) => fruitImg(fruitIcon(tier), 'score-icon');
  row(picture(1), t('result.merges'), num(merges));
  if (drops) {
    const icon = el('span', 'score-icon');
    icon.innerHTML = DROP;
    const each = num(drops.each);
    const label =
      drops.n === 1 ? t('result.oneDrop', { each }) : t('result.drops', { n: num(drops.n), each });
    row(icon, label, `+${num(drops.n * drops.each)}`);
  }
  if (fruit > 0) row(picture(5), t('result.fruitLeft'), `+${num(fruit)}`);
  return [list];
}
