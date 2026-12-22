import type { LoseReason, ScoreParts, StarResult } from '../goals';
import { num, t } from '../text';
import { gapText, loseText, starMarks } from './describe';
import { retryStrip, streakRow } from './daily-marks';
import { daysText } from './describe';
import { button, createLayer, el, fruitImg } from './dom';
import type { LinePlan } from './line-plan';
import { scoreRows } from './score-rows';
import { starIcon } from './star';
import { createStarLine } from './star-line';

/**
 * The win card while it plays in: score and line count up together, then the big stars land one by
 * one. settle() puts everything at its final state at once (a skip, reduced motion).
 */
export interface WinCard {
  /** How far the count is, 0 to 1. */
  progress: (k: number) => void;
  star: (i: number) => void;
  settle: () => void;
}

export interface ResultSheets {
  win: (r: {
    n: number;
    /** The run's one star result: the marks, the note and the saved record all come from it. */
    result: StarResult;
    /** The run's score: the big number. */
    score: number;
    /** The score taken apart: listed under the line, the end bonus gold on it. */
    parts: ScoreParts;
    /** The level's progress line, the same as in the HUD; null without star rules. */
    line: LinePlan | null;
    /** A test run: nothing was saved. */
    test: boolean;
    /** The last level of the release: no Next level, the finish screen follows. */
    final?: boolean;
    /** The daily challenge: no next level; Done goes home. */
    daily?: boolean;
    /** Days in a row after this win of the daily. */
    streak?: number;
  }) => WinCard;
  /** The end of the release: stars collected, more worlds coming, where to go from here. */
  finale: (r: { stars: number; max: number }) => void;
  lose: (r: {
    n: number;
    reason: LoseReason;
    facts: string[];
    test: boolean;
    daily?: boolean;
  }) => void;
  hide: () => void;
}

const factsList = (facts: string[]): HTMLElement => {
  const box = el('div', 'result-facts');
  for (const f of facts) box.append(el('p', 'result-score', f));
  box.hidden = facts.length === 0;
  return box;
};

const winStreak = (streak: number): HTMLElement => {
  const row = streakRow(true, streak);
  row.classList.add('result-streak');
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', t('daily.streak', { days: daysText(streak) }));
  return row;
};

/** The two end-of-level screens. Win: result mark and Next level. Lose: what ended it and Try again. */
export function createResultSheets(
  host: HTMLElement,
  on: {
    next: () => void;
    again: () => void;
    trail: () => void;
    home: () => void;
    finale: () => void;
    endless: () => void;
    share: () => void;
    /** The way to the feedback card, the first time the finish screen shows; else null. */
    feedbackOffer: () => (() => void) | null;
    supportUrl: string;
    support: () => void;
    fruitIcon: (tier: number) => string;
    /** Any tap on the result while it plays in: it settles at once. */
    tap?: () => void;
  },
): ResultSheets {
  const layer = createLayer(host, 'result', 'centre');
  layer.panel.classList.add('card', 'result');
  layer.root.addEventListener('pointerdown', () => on.tap?.());
  const end = createLayer(host, 'finale', 'centre');
  end.panel.classList.add('card', 'result');
  // The card stays up until the next screen covers it (every way out closes the result itself).
  const go = (fn: () => void) => () => {
    fn();
  };
  return {
    hide: () => {
      layer.close();
      end.close();
    },
    finale({ stars, max }) {
      const sparks = el('p', 'finale-sparks');
      sparks.setAttribute('aria-hidden', 'true');
      [2, 4, 6, 8, 10].forEach((tier, i) => {
        const f = fruitImg(on.fruitIcon(tier), 'finale-fruit');
        f.style.setProperty('--i', String(i));
        sparks.append(f);
      });
      const support = el('a', 'big', t('home.support'));
      support.href = on.supportUrl;
      support.target = '_blank';
      support.rel = 'noopener noreferrer';
      support.addEventListener('click', on.support);
      const close = (fn: () => void) => () => {
        end.close();
        fn();
      };
      const finaleStars = el('p', 'finale-stars');
      finaleStars.append(starIcon('on'), t('finale.stars', { n: num(stars), max: num(max) }));
      end.panel.className = 'panel card result finale';
      end.panel.replaceChildren(
        sparks,
        el('h2', 'card-title', t('finale.title')),
        finaleStars,
        el('p', 'card-sub', t('finale.more')),
        button('big primary', t('result.trail'), close(on.trail)),
        button('big', t('finale.endless'), close(on.endless)),
        button('big', t('home.share'), on.share),
        support,
      );
      const feedback = on.feedbackOffer();
      if (feedback) end.panel.append(button('link-button', t('feedback.button'), feedback));
      layer.close();
      end.open();
    },
    win({ result, score, parts, line: plan, test, final, daily, streak }) {
      const { stars } = result;
      const marks = el('p', 'result-stars');
      marks.dataset.stars = String(stars);
      marks.setAttribute('aria-label', t('stars.earned', { n: stars }));
      // Every star starts dim; the earned ones land one by one.
      const icons = starMarks(result).map(() => starIcon('off'));
      marks.append(...icons);
      // The score is the first thing to see: the same big number as in the HUD, counting up.
      const big = el('p', 'result-big');
      const out = el('output', undefined, '0');
      big.append(out);
      // Under the big stars, the same line as in the HUD: how far the run got, how close the next star was.
      const line = createStarLine('on-card');
      line.root.setAttribute('aria-hidden', 'true');
      line.begin(plan, 0);
      const shown = new Set<number>();
      const card: WinCard = {
        progress: (k) => {
          out.textContent = num(score * k);
          line.set(score * k, Math.min(parts.merges, score * k));
        },
        star: (i) => {
          if (i >= stars || shown.has(i)) return;
          shown.add(i);
          icons[i]?.setAttribute('class', 'star on land');
        },
        settle: () => {
          card.progress(1);
          for (let i = 0; i < stars; i++) card.star(i);
          line.root.classList.add('settled');
          const gap = gapText(result);
          if (gap) line.tag(gap);
          layer.panel.classList.remove('waiting');
        },
      };
      layer.panel.className = `panel card result win arriving waiting${stars === 3 ? ' perfect' : ''}`;
      // Replay and Trail share a row under Next level: three choices, still a short card.
      const more = el('div', 'result-more');
      more.append(
        button('big', t('result.replay'), go(on.again)),
        button('big', t('result.trail'), go(on.trail)),
      );
      const ways = daily
        ? [
            button('big primary', t('daily.doneButton'), go(on.home)),
            button('big', t('daily.again'), go(on.again)),
          ]
        : [
            final
              ? button('big primary', t('result.finish'), go(on.finale))
              : button('big primary', t('result.next'), go(on.next)),
            more,
          ];
      layer.panel.replaceChildren(
        el('h2', 'card-title', t(daily ? 'daily.winTitle' : 'result.winTitle')),
        big,
        marks,
        line.root,
        ...scoreRows(parts, on.fruitIcon),
        ...(streak === undefined ? [] : [winStreak(streak)]),
        ...(test ? [el('p', 'result-test', t('result.testRun'))] : []),
        ...ways,
      );
      layer.open();
      return card;
    },
    lose({ n, reason, facts, test, daily }) {
      layer.panel.className = 'panel card result lose arriving';
      layer.panel.replaceChildren(
        el('h2', 'card-title', t('result.loseTitle')),
        el('p', 'card-sub', daily ? t('home.daily') : t('hud.level', { n })),
        el('p', 'result-reason', loseText(reason)),
        factsList(facts),
        ...(daily ? [retryStrip()] : []),
        ...(test ? [el('p', 'result-test', t('result.testRun'))] : []),
        button('big primary', t('result.again'), go(on.again)),
        daily
          ? button('big', t('pause.home'), go(on.home))
          : button('big', t('result.trail'), go(on.trail)),
      );
      layer.open();
    },
  };
}
