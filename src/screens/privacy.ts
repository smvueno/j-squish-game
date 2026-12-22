import { t } from '../text';
import { button, createLayer, el } from './dom';

/** The short privacy note. */
export function createPrivacy(host: HTMLElement): { show: () => void } {
  const layer = createLayer(host, 'privacy', 'centre', () => {
    layer.close();
  });
  layer.panel.classList.add('card', 'small');
  layer.panel.append(
    el('h2', 'card-title', t('privacy.title')),
    el('p', 'privacy-line', t('privacy.line1')),
    el('p', 'privacy-line', t('privacy.line2')),
    el('p', 'privacy-line', t('privacy.line3')),
    button('big primary', t('privacy.back'), layer.close),
  );
  return { show: layer.open };
}
