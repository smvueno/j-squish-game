import type { FruitDef } from '../content';
import type { StarRule } from '../goals';
import { newPowerupAt, type LevelDef } from '../levelgen';
import type { LevelRecord } from '../progression';
import { t } from '../text';
import { worldOf } from '../trail';
import { chainStrip } from './chain-strip';
import { cardStreak, retryStrip } from './daily-marks';
import { button, createLayer, el, fruitImg, type BlockIcon } from './dom';
import { multText } from './mult';
import { newPowerup } from './new-power';
import { blockOf, goalWords, limitLines, ruleLines, starLines } from './describe';
import { starIcon, starRow } from './star';

/** A small clock for the time limit: a round face with two hands. */
const CLOCK =
  '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

export interface CardDeps {
  host: HTMLElement;
  fruitIcon: (tier: number) => string;
  /** A fruit inside a block with `left` hits to go. */
  blockIcon: BlockIcon;
  chain: readonly FruitDef[];
  onPlay: (n: number) => void;
}

/** Hit by hit in pictures: the whole block, each cracked stage, the free fruit. */
function blockStrip(
  b: NonNullable<ReturnType<typeof blockOf>>,
  d: Pick<CardDeps, 'blockIcon' | 'fruitIcon'>,
): HTMLElement {
  const strip = el('span', 'card-recipe block-strip');
  for (let left = b.hits; left > 0; left--)
    strip.append(
      fruitImg(d.blockIcon(b.tier, b.skin, left), 'recipe-fruit'),
      el('span', 'recipe-sign', '\u2193'),
    );
  strip.append(fruitImg(d.fruitIcon(b.tier), 'recipe-fruit'));
  return strip;
}

/** The daily challenge on the card: it has no number and no world, and shows the streak. */
export interface DailyCard {
  streak: number;
  /** Today's daily is won, with this best score. */
  done: boolean;
  score: number;
  /** Stars won today. */
  stars: number;
  play: () => void;
}

export interface LevelCard {
  show: (
    def: LevelDef,
    record: LevelRecord | null,
    stars: StarRule | null,
    daily?: DailyCard,
  ) => void;
  hide: () => void;
}

/** The short card before a level: number, goal with the fruit's picture, rules and the Play button. */
export function createLevelCard(d: CardDeps): LevelCard {
  const layer = createLayer(d.host, 'card', 'centre', () => {
    layer.close();
  });
  layer.panel.classList.add('card');
  return {
    hide: layer.close,
    show(def, record, starRule, daily) {
      const words = goalWords(def, d.chain);
      const block = blockOf(def);
      // The level is the title, in the middle where players look first; the world is small in the
      // top-left corner (with the boss tag and the multiplier under it); Close stays top-right.
      const head = el('header', 'card-head');
      const world = daily ? '' : t('card.world', { n: worldOf(def.number) });
      const side = el('p', 'card-world', world);
      const mult = multText(def.scoreMult);
      const tags = el('span', 'card-tags');
      if (def.wave === 'boss') tags.append(el('span', 'card-boss', t('card.boss')));
      if (mult) tags.append(el('span', 'mult-badge', mult));
      side.append(tags);
      head.append(
        side,
        el('h2', 'card-title', daily ? t('home.daily') : t('card.title', { n: def.number })),
        button('card-close', t('card.close'), layer.close),
      );
      const goal = el('div', 'card-goal');
      const pics = el('div', 'card-pics');
      if (words.tiers.length > 0)
        for (const tier of words.tiers) pics.append(fruitImg(d.fruitIcon(tier), 'card-fruit'));
      else if (def.goal.kind === 'break' && block)
        pics.append(fruitImg(d.blockIcon(block.tier, block.skin, block.hits), 'card-fruit'));
      else if (def.goal.kind === 'survive') pics.append(fruitImg(d.fruitIcon(0), 'card-fruit'));
      else {
        const badge = el('span', 'card-badge');
        badge.append(starIcon('on'));
        pics.append(badge);
      }
      goal.append(pics, el('p', 'card-goal-text', words.text));
      const body = el('div', 'card-body');
      // A daily's number is its place in the pool, not on the trail.
      const unlock = daily ? null : newPowerupAt(def.number);
      if (unlock) body.append(newPowerup(unlock));
      body.append(goal);
      // A goal that names a fruit says how that fruit is made: two of the one before it.
      if (def.goal.kind === 'make' && def.goal.tier > 0) {
        const to = def.goal.tier;
        const from = to - 1;
        const recipe = el('div', 'card-recipe');
        recipe.append(
          fruitImg(d.fruitIcon(from), 'recipe-fruit'),
          el('span', 'recipe-sign', '+'),
          fruitImg(d.fruitIcon(from), 'recipe-fruit'),
          el('span', 'recipe-sign', '='),
          fruitImg(d.fruitIcon(to), 'recipe-fruit'),
        );
        body.append(recipe);
      }
      for (const r of ruleLines(def)) {
        const rule = el('p', 'card-rule');
        rule.append(el('b', undefined, r.name));
        if (r.id === 'trapped' && block) rule.append(blockStrip(block, d));
        rule.append(el('span', undefined, r.text));
        body.append(rule);
      }
      const limits = limitLines(def);
      if (limits.length > 0) {
        const row = el('p', 'card-limits');
        for (const l of limits) {
          const chip = el('span', 'chip');
          if (l.kind === 'time') chip.insertAdjacentHTML('afterbegin', CLOCK);
          chip.append(l.text);
          row.append(chip);
        }
        body.append(row);
      }
      // The three star rules: a row of stars (bright once earned) and what each needs.
      const rules = el('div', 'card-starrules');
      const earned = daily?.stars ?? (record?.cleared ? record.stars : 0);
      starLines(starRule).forEach((line, i) => {
        const row = el('p', 'card-starrule');
        const marks = el('span', 'card-starrow');
        marks.append(...starRow(earned > i ? i + 1 : 0, i + 1));
        row.append(marks, el('span', 'card-starneed', line.replace(/^★+\s*/, '')));
        rules.append(row);
      });
      body.append(rules);
      if (daily) {
        const note = el('div', 'card-daily');
        note.append(cardStreak(daily.streak, daily.done, daily.score), retryStrip());
        body.append(note);
      } else if (def.number === 1) body.append(chainStrip(d.chain, d.fruitIcon));
      const play = button('big primary card-play', t('card.play'), () => {
        // The card stays up in the old screen's picture until the wipe passes; opening the level closes it.
        if (daily) daily.play();
        else d.onPlay(def.number);
      });
      layer.panel.replaceChildren(head, body, play);
      layer.open();
    },
  };
}
