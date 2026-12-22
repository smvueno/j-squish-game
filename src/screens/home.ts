import type { DailyView } from '../daily';
import { num, t } from '../text';
import { createCredit } from './credit';
import { streakRow } from './daily-marks';
import { dailyButton } from './describe';
import { button, createLayer, el, fruitImg } from './dom';
import { createHomeScene } from './home-scene';

export interface HomeDeps {
  host: HTMLElement;
  /** A fruit picture by tier. */
  fruitIcon: (tier: number) => string;
  onLevels: () => void;
  onEndless: () => void;
  /** Opens today's daily challenge. */
  onDaily: () => void;
  /** Opens Developer tuning. The entry shows only while developer mode is on. */
  onTuning: () => void;
  /** The version shown quietly at the foot. */
  version: string;
  onSettings: () => void;
  onShare: () => void;
  /** Opens the feedback card; no button when null. */
  onFeedback: (() => void) | null;
  /** The "Support the game" link. */
  supportUrl: string;
  /** One tap on the title's separator. */
  onDash: () => void;
  /** Called when the player taps the support link. */
  onSupport: () => void;
  /** A new install button; it hides itself when there is nothing to install. */
  installButton: () => HTMLElement;
}

export interface Home {
  /** Shows the home screen with the next level, the endless best and today's daily. */
  show: (nextLevel: number, best: number, daily: DailyView) => void;
  hide: () => void;
}

/** Fruits shown in the row under the title, by tier. */
const ROW = [0, 1, 2, 3, 4];

/** The watermelon, last fruit of the chain. */
const MASCOT_TIER = 10;

export function createHome(d: HomeDeps): Home {
  const { root, panel } = createLayer(d.host, 'home', 'centre');
  root.classList.add('screen');
  panel.className = 'home';
  const scene = createHomeScene(root);
  // The watermelon is the game's mascot (the top of the fruit chain), also its app icon.
  const mascot = fruitImg(d.fruitIcon(MASCOT_TIER), 'home-mascot');
  const title = el('h1', 'home-title');
  const dash = el('span', 'home-dash', '-');
  dash.addEventListener('click', d.onDash);
  title.append('J', dash, 'SQUISH');
  const tagline = el('p', 'home-tagline', t('home.tagline'));
  const row = el('div', 'home-fruits');
  ROW.forEach((tier, i) => {
    const img = fruitImg(d.fruitIcon(tier), 'home-fruit');
    img.style.setProperty('--i', String(i));
    row.append(img);
  });
  const levels = button('big primary', '', d.onLevels);
  const levelsName = el('span', 'big-name', t('home.levels'));
  const levelsSub = el('span', 'big-sub');
  levels.append(levelsName, levelsSub);
  const endless = button('big home-endless', '', d.onEndless);
  const endlessSub = el('span', 'big-sub');
  endless.append(el('span', 'big-name', t('home.endless')), endlessSub);
  const daily = button('big home-daily', '', d.onDaily);
  const dailyState = el('span', 'big-sub');
  daily.append(el('span', 'big-name', t('home.daily')), dailyState);
  // Side by side, so the menu is no taller with three ways to play.
  const pair = el('div', 'home-pair');
  pair.append(daily, endless);
  const links = el('div', 'home-links');
  const support = el('a', 'link-button', t('home.support'));
  support.href = d.supportUrl;
  support.target = '_blank';
  support.rel = 'noopener noreferrer';
  support.addEventListener('click', d.onSupport);
  links.append(
    button('link-button', t('home.settings'), d.onSettings),
    button('link-button', t('home.share'), d.onShare),
    support,
  );
  panel.append(mascot, title, tagline, row, levels, pair, d.installButton(), links);
  panel.append(button('link-button dev-only', t('pause.tuning'), d.onTuning));
  const credit = createCredit(d.host, d.fruitIcon(MASCOT_TIER));
  const foot = el('div', 'home-foot');
  foot.append(
    button('home-credit', t('credit.line'), credit.open),
    el('p', 'home-version', t('home.version', { v: d.version })),
  );
  root.append(foot);
  // Top left, across from the sound button: it takes no room from the menu.
  if (d.onFeedback) root.append(button('home-feedback', t('feedback.button'), d.onFeedback));
  return {
    show(next, best, today) {
      const state = dailyButton(today);
      dailyState.replaceChildren(streakRow(state.lit, state.count, state.mark));
      daily.setAttribute('aria-label', state.label);
      daily.dataset.state = today.done ? 'done' : today.risk ? 'risk' : 'open';
      levelsSub.textContent = t('home.levelsSub', { n: next });
      endlessSub.textContent =
        best > 0 ? t('home.endlessSub', { n: num(best) }) : t('home.endlessNone');
      scene.show(next);
      root.hidden = false;
    },
    hide() {
      root.hidden = true;
    },
  };
}
