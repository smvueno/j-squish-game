import { num, t } from '../text';
import { daysText } from './describe';
import { el } from './dom';
import { flameIcon } from './flame';

/** A round sticker mark: won today, or the streak ends tonight. */
const mark = (kind: 'done' | 'risk') => {
  const m = el('span', `streak-mark ${kind}`, kind === 'done' ? '\u2713' : '!');
  m.setAttribute('aria-hidden', 'true');
  return m;
};

/** The flame with the days in a row (dim and alone when there are none), and today's mark. */
export function streakRow(
  lit: boolean,
  count: number | null,
  today: 'done' | 'risk' | null = null,
): HTMLElement {
  const row = el('span', 'streak');
  row.append(flameIcon(lit ? 'on' : 'off'));
  if (count !== null) row.append(el('span', undefined, num(count)));
  if (today) row.append(mark(today));
  return row;
}

/** The daily's card: the streak, and today's best once it is won. */
export function cardStreak(streak: number, done: boolean, score: number): HTMLElement {
  const row = streakRow(streak > 0, streak || null);
  row.setAttribute('role', 'img');
  const words = [t('daily.streak', { days: daysText(streak) })];
  if (done) {
    row.append(mark('done'), el('span', undefined, num(score)));
    words.push(t('daily.today', { score: num(score) }));
  }
  row.setAttribute('aria-label', words.join(', '));
  return row;
}

const icon = (cls: string, path: string) => {
  const holder = document.createElement('template');
  holder.innerHTML = `<svg class="retry-icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  return holder.content.firstElementChild as SVGElement;
};

/** A lost daily does not count: a cross, round again, and the flame still burns. */
export function retryStrip(): HTMLElement {
  const strip = el('div', 'retry-strip');
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', t('daily.retry'));
  const sign = () => el('span', 'recipe-sign', '\u2192');
  strip.append(
    icon('retry-lost', 'M6 6l12 12M18 6L6 18'),
    sign(),
    icon('retry-again', 'M19.5 12a7.5 7.5 0 1 1-2.6-5.7M17.5 2.5v4.3h-4.3'),
    sign(),
    flameIcon('on'),
  );
  return strip;
}
