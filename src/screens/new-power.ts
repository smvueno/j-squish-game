import { veg, vegSvg } from '../art';
import type { PowerupId } from '../powerups';
import { t } from '../text';
import { el } from './dom';
import './new-power.css';

/** The moment a world brings its new power-up: its vegetable doing its thing, and its name. */
export function newPowerup(id: PowerupId): HTMLElement {
  const box = el('div', 'card-new');
  const pic = el('span', 'card-new-veg');
  pic.innerHTML = vegSvg(veg, id, 'acting', true);
  const words = el('p', 'card-new-words');
  words.append(el('b', '', t('powerup.new')), el('span', '', t(`powerup.${id}.text`)));
  box.append(pic, words);
  return box;
}
