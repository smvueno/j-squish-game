import { t } from '../text';
import { button, el } from './dom';

/** Developer menu: a level number and quick buttons for the big levels. Opens as a test run. */
export function devJump(
  go: (n: number) => void,
  quick: readonly { n: number; boss: boolean }[],
): HTMLElement {
  const box = el('div', 'dev-jump');
  const field = el('input', 'dev-field');
  field.type = 'number';
  field.min = '1';
  field.max = '999';
  field.inputMode = 'numeric';
  field.value = '1';
  field.setAttribute('aria-label', t('tune.jumpField'));
  const jump = () => {
    const n = Math.floor(Number(field.value));
    if (Number.isFinite(n) && n >= 1 && n <= 999) go(n);
  };
  const line = el('div', 'dev-jump-row');
  line.append(field, button('tune-action', t('tune.jumpGo'), jump));
  const quickRow = el('div', 'dev-jump-quick');
  for (const q of quick)
    quickRow.append(
      button('tune-action', t(q.boss ? 'tune.jumpBoss' : 'tune.jumpLevel', { n: q.n }), () => {
        go(q.n);
      }),
    );
  box.append(el('p', 'tune-note', t('tune.jumpTitle')), line, quickRow);
  return box;
}
