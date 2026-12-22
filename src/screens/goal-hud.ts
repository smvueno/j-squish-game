import type { FruitDef } from '../content';
import type { StarReading, StarRule } from '../goals';
import type { LevelDef } from '../levelgen';
import { num, t } from '../text';
import { button, el, fruitImg, type BlockIcon } from './dom';
import { blockOf, clockText, goalLabel, goalWords, meterText, progressText } from './describe';
import { hudPlan } from './hud-plan';
import { bestLine, starLine } from './line-plan';
import { boostText, multText } from './mult';
import { starIcon } from './star';
import { createStarLine } from './star-line';

export interface GoalHudDeps {
  /** The game's #hud element; the goal chips, star meter and pause button live inside it. */
  hud: HTMLElement;
  fruitIcon: (tier: number) => string;
  blockIcon: BlockIcon;
  chain: readonly FruitDef[];
  onPause: () => void;
  /** A star (or the best's crown) lit up on the line while playing. */
  onStar: () => void;
  /** The developer bar at the foot: opens the tuning drawer. It shows only while developer mode is on. */
  onTuning: () => void;
}

export interface GoalReading {
  current: number;
  target: number;
  /** Drops left, seconds left and score: what the limits and the stars judge. */
  reading: StarReading;
  /** The part of the score that is end-of-level bonus (0 while playing): gold on the line. */
  bonus: number;
}

export interface GoalHud {
  /** Sets up the readouts for a level: only what the level uses is shown. */
  /** `title` stands in for "Level n" (the daily). */
  begin: (def: LevelDef, rule: StarRule | null, title?: string) => void;
  update: (r: GoalReading) => void;
  /** Endless: the line leads to the best score at the start of the run (hidden while there is none). */
  beginEndless: (best: number) => void;
  /** `boost` is the multiplier of the board clears, 1 until the first. */
  updateEndless: (score: number, boost: number) => void;
  /** Shows the small "Test run" tag while the run was given a power-up for testing. */
  testRun: (on: boolean) => void;
}

const BUMP = [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }];

/** A chip with a tiny label over a number. */
function chip(cls: string): { box: HTMLElement; label: HTMLElement; num: HTMLOutputElement } {
  const box = el('p', `hud-chip ${cls}`);
  const text = el('span', 'hud-chip-text');
  const label = el('span', 'hud-chip-label');
  const num = el('output', 'hud-chip-num');
  text.append(label, num);
  box.append(text);
  return { box, label, num };
}

/**
 * The level readouts in the top bar: score (the game's own rolling counter), goal progress, drops
 * left, time left and the star line. Each shows only when the level uses it, with a tiny label.
 */
export function createGoalHud(d: GoalHudDeps): GoalHud {
  // The top bar's places (index.html): pause at the left, the level and score block in the
  // middle, sound at the right; under it the goal strip, which ends with the Next capsule.
  const slot = (cls: string) => d.hud.querySelector<HTMLElement>(cls) ?? d.hud;
  const box = el('div', 'goal-box');
  const label = slot('.hud-level');
  const goal = chip('goal-chip');
  const pic = el('span', 'goal-pic');
  goal.box.prepend(pic);
  const drops = chip('goal-limit goal-drops');
  drops.label.append(t('hud.dropsLabel'));
  const time = chip('goal-limit goal-time');
  time.label.append(t('hud.timeLabel'));
  const row = el('div', 'goal-row');
  row.append(goal.box, drops.box, time.box);
  const meter = el('p', 'star-meter');
  // One line for every mode (line-plan.ts says what it measures), with the stars sitting on it.
  const line = createStarLine('in-hud', d.onStar);
  meter.append(line.root);
  const badge = el('span', 'mult-badge');
  badge.hidden = true;
  // The badge sits on the label line, after "Level N": a fixed place the score can never push.
  slot('.hud-level').after(badge);
  box.append(row, meter);
  slot('.hud-strip').prepend(box);
  const pause = button('pause hud-btn', '', d.onPause);
  pause.setAttribute('aria-label', t('hud.pause'));
  pause.innerHTML =
    '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M8 6v12M16 6v12"/></svg>';
  slot('.hud-left').append(pause);
  // Developer mode only: a slim text bar at the very foot of the screen, under the power-up tray.
  const devBar = button('dev-bar dev-only', t('pause.tuning'), d.onTuning);
  (d.hud.parentElement ?? d.hud).append(devBar);
  const tag = el('p', 'test-tag', t('hud.testRun'));
  tag.hidden = true;
  slot('.hud-kicker').append(tag);
  let shown = '';
  let rule: StarRule | null = null;
  let best = 0;
  let said = '';
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');

  const setNum = (out: HTMLOutputElement, text: string, bump: boolean) => {
    if (out.value === text) return;
    const first = out.value === '';
    out.value = text;
    if (bump && !first && motion.matches) out.animate(BUMP, 160);
  };

  const say = (text: string) => {
    if (text === said) return;
    said = text;
    line.root.setAttribute('aria-label', text);
  };

  return {
    testRun(on) {
      tag.hidden = !on;
    },
    beginEndless(b) {
      best = b;
      rule = null;
      const plan = bestLine(best, 0);
      meter.hidden = plan === null;
      badge.hidden = true;
      line.begin(plan, 0);
      say(t('hud.bestLine', { n: num(best) }));
    },
    updateEndless(score, boost) {
      const m = boostText(boost);
      if (m !== null && (badge.hidden || badge.textContent !== m)) {
        badge.hidden = false;
        badge.textContent = m;
        if (motion.matches) badge.animate(BUMP, 320);
      }
      const plan = bestLine(best, score);
      if (!plan) return;
      line.replan(plan);
      line.set(score, Math.min(score, best));
    },
    begin(def, starRule, title) {
      tag.hidden = true;
      const plan = hudPlan(def, starRule);
      rule = starRule;
      label.textContent = title ?? t('hud.level', { n: def.number });
      // A score goal shows the score once, in the goal chip with its target.
      d.hud.dataset.goal = def.goal.kind;
      goal.label.textContent = goalLabel(def, d.chain);
      const words = goalWords(def, d.chain);
      pic.replaceChildren();
      const tier = words.tiers[0] ?? (def.goal.kind === 'survive' ? 0 : null);
      const block = def.goal.kind === 'break' ? blockOf(def) : null;
      if (block)
        pic.append(fruitImg(d.blockIcon(block.tier, block.skin, block.hits), 'goal-fruit'));
      else if (tier === null) {
        const badge = el('span', 'goal-badge');
        badge.append(starIcon('on'));
        pic.append(badge);
      } else pic.append(fruitImg(d.fruitIcon(tier), 'goal-fruit'));
      goal.box.title = words.text;
      drops.box.hidden = !plan.drops;
      time.box.hidden = !plan.time;
      meter.hidden = !plan.stars;
      const m = multText(def.scoreMult);
      badge.hidden = m === null;
      badge.textContent = m ?? '';
      line.begin(starLine(def, starRule), 0);
      shown = '';
      goal.num.value = '';
      drops.num.value = '';
      time.num.value = '';
    },
    update({ current, target, reading, bonus }) {
      const text = progressText(current, target);
      if (text !== shown) {
        shown = text;
        setNum(goal.num, text, true);
      }
      if (reading.dropsLeft !== null) {
        setNum(drops.num, num(reading.dropsLeft), true);
        // Counted down at the end they are paid, not running out.
        drops.box.classList.toggle('urgent', reading.dropsLeft <= 3 && bonus === 0);
      }
      if (reading.secondsLeft !== null) {
        setNum(time.num, clockText(reading.secondsLeft), false);
        time.box.classList.toggle('urgent', reading.secondsLeft <= 10);
      }
      if (!rule) return;
      line.set(reading.score, reading.score - bonus);
      say(meterText(rule, reading.score));
    },
  };
}
