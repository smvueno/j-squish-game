import type { FruitDef } from '../content';
import { t } from '../text';
import { el, fruitImg } from './dom';

/**
 * "What merges into what": the whole fruit chain as one small row of pictures, smallest first,
 * each fruit merging into the next one.
 */
export function chainStrip(chain: readonly FruitDef[], fruitIcon: (tier: number) => string) {
  const box = el('div', 'chain-strip');
  const row = el('div', 'chain-row');
  const names = chain.map((f) => t(`fruitSingular.${f.id}`)).join(', ');
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', t('chain.label', { names }));
  chain.forEach((_, tier) => {
    if (tier > 0) row.append(el('span', 'chain-arrow', '›'));
    row.append(fruitImg(fruitIcon(tier), 'chain-fruit'));
  });
  box.append(el('p', 'chain-title', t('chain.title')), row);
  return box;
}
