import { t } from '../text';
import { button, createLayer, el, fruitImg } from './dom';
import './credit.css';

const HEART =
  '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 20C5 15 2 11.5 2 7.5A5 5 0 0 1 12 5a5 5 0 0 1 10 2.5c0 4-3 7.5-10 12.5Z"/></svg>';

/** The card behind "A game by Jens Madsen": the maker's note to his mom, with the mascot and a heart. */
export function createCredit(host: HTMLElement, mascotSrc: string): { open: () => void } {
  const layer = createLayer(host, 'credit', 'centre', () => {
    layer.close();
  });
  layer.panel.classList.add('card', 'small');
  const art = el('div', 'credit-art');
  const heart = el('span', 'credit-heart');
  heart.innerHTML = HEART;
  art.append(fruitImg(mascotSrc, 'credit-mascot'), heart);
  layer.panel.append(
    art,
    el('h2', 'card-title', t('credit.title')),
    el('p', 'credit-body', t('credit.body')),
    button('big primary', t('credit.ok'), layer.close),
  );
  return { open: layer.open };
}
