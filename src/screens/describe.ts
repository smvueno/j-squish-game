import type { BlockSkin, FruitDef } from '../content';
import type { DailyView } from '../daily';
import { nextStar, type LoseReason, type Progress, type StarResult, type StarRule } from '../goals';
import type { LevelDef } from '../levelgen';
import type { RuleId } from '../rules';
import { num, t } from '../text';
import { themeFor } from '../trail';

const marksOf = (tier: 1 | 2 | 3): string => '★'.repeat(tier);

/** What a level asks for, in plain words, with the fruit tiers to show a picture of. */
export interface GoalWords {
  text: string;
  /** Tiers whose pictures go beside the words. Empty for goals without a fruit. */
  tiers: number[];
}

/** A stronger block that is rarer than this share is left out of the level's pictures. */
const RARE_SHARE = 0.25;

/** The block that traps fruit in this level, or null when it has none. */
export function blockOf(def: LevelDef): { skin: BlockSkin; hits: number; tier: number } | null {
  const use = def.rules.find((r) => r.id === 'trapped');
  if (!use) return null;
  // The picture shows the strongest block the player will really meet: the fraction of `layers` is
  // the share of blocks with one hit more, and a handful of those must not be the goal's picture.
  return {
    skin: themeFor(def.world).block,
    hits: Math.ceil((use.params.layers ?? 1) - RARE_SHARE),
    tier: Math.floor(use.params.tier ?? 0),
  };
}

const fruitId = (chain: readonly FruitDef[], tier: number): string =>
  chain[tier]?.id ?? 'blueberry';

export function goalWords(def: LevelDef, chain: readonly FruitDef[]): GoalWords {
  const g = def.goal;
  switch (g.kind) {
    case 'make':
      return {
        text:
          g.count === 1
            ? t('goal.makeOne', { fruit: t(`fruitSingular.${fruitId(chain, g.tier)}`) })
            : t('goal.make', { count: g.count, fruit: t(`fruitPlural.${fruitId(chain, g.tier)}`) }),
        tiers: [g.tier],
      };
    case 'score':
      return { text: t('goal.score', { points: num(g.points) }), tiers: [] };
    case 'clear':
      return { text: t('goal.clear'), tiers: g.tiers };
    case 'survive':
      return { text: t('goal.survive', { drops: g.drops }), tiers: [] };
    case 'break': {
      const blocks = t(`block.${themeFor(def.world).block}.many`);
      return { text: t('goal.break', { count: g.count, blocks }), tiers: [] };
    }
  }
}

/** A rule's name; blocks have the name of what the world makes them of. */
export const ruleName = (id: RuleId, world: number): string =>
  id === 'trapped' ? t(`block.${themeFor(world).block}.name`) : t(`rule.${id}.name`);

/** The level's rules as name and sentence. */
export const ruleLines = (def: LevelDef): { id: string; name: string; text: string }[] =>
  def.rules
    .map((r) => ({ id: r.id, name: ruleName(r.id, def.world), text: t(`rule.${r.id}.text`) }))
    // A rule with no sentence is already shown by its limit chip (drops, time).
    .filter((r) => r.text !== '');

/** "2:05" for 125 seconds. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`;
}

/** The limits a level sets, as short lines for the level card. */
export function limitLines(def: LevelDef): { kind: 'drops' | 'time'; text: string }[] {
  const out: { kind: 'drops' | 'time'; text: string }[] = [];
  if (def.limits.maxDrops !== null)
    out.push({ kind: 'drops', text: t('card.dropsLimit', { n: def.limits.maxDrops }) });
  if (def.limits.maxSeconds !== null)
    out.push({
      kind: 'time',
      text: t('card.timeLimit', { time: clockText(def.limits.maxSeconds) }),
    });
  return out;
}

export const loseText = (reason: LoseReason): string => t(`result.${reason}`);

/** Progress for the goal chip: "3 / 5", or points. */
export function progressText(current: number, target: number): string {
  return `${num(current)} / ${num(target)}`;
}

/** The three star rules in plain words for the level card. Only the first when the level has no thresholds. */
export function starLines(rule: StarRule | null): string[] {
  const lines = [t('stars.one')];
  if (rule)
    lines.push(
      t('stars.twoThree', { marks: '★★', n: num(rule.two) }),
      t('stars.twoThree', { marks: '★★★', n: num(rule.three) }),
    );
  return lines;
}

/** What the next star needs ("★★★ needs 1,200 points"), or null at three stars (and on a loss). */
export function missingText(result: StarResult): string | null {
  const { rule, next } = result;
  if (!rule || !next) return null;
  return t('stars.missing', { marks: marksOf(next.tier), n: num(next.need) });
}

/** The result card's near miss: "140 to ★★★". Null at three stars (and on a loss). */
export function gapText({ next }: StarResult): string | null {
  return next && t('result.shortScore', { n: num(next.short), marks: marksOf(next.tier) });
}

/** The three result marks, filled for each star earned, from the same result as the note. */
export const starMarks = (result: StarResult): ('on' | 'off')[] =>
  [1, 2, 3].map((i) => (i <= result.stars ? 'on' : 'off'));

/** The one line under the result marks: what the next star needed, or "Perfect!". Null without a rule. */
export function starNoteFor(result: StarResult): { text: string; perfect: boolean } | null {
  if (!result.rule || result.stars === 0) return null;
  const missing = missingText(result);
  return missing ? { text: missing, perfect: false } : { text: t('stars.perfect'), perfect: true };
}

/** The tiny label of the goal chip in the HUD (and the lose screen): what the progress counts. */
export function goalLabel(def: LevelDef, chain: readonly FruitDef[]): string {
  const g = def.goal;
  switch (g.kind) {
    case 'make':
      if (g.count === 1) {
        const fruit = t(`fruitSingular.${fruitId(chain, g.tier)}`);
        const article = /^[aeiou]/i.test(fruit) ? t('hud.articleAn') : t('hud.articleA');
        return t('hud.goalMakeOne', { article, fruit });
      }
      return t('hud.goalMake', { fruit: t(`fruitPlural.${fruitId(chain, g.tier)}`) });
    case 'score':
      return t('hud.goalScore');
    case 'clear':
      return t('hud.goalClear');
    case 'survive':
      return t('hud.goalSurvive');
    case 'break':
      return t('hud.goalBreak');
  }
}

/** The star meter line, live: the score against what the next star needs, or all three marks. */
export function meterText(rule: StarRule, score: number): string {
  const next = nextStar(rule, score);
  if (!next) return t('hud.meterMax', { marks: marksOf(3) });
  return t('hud.meterScore', {
    have: num(score),
    need: num(next.need),
    marks: marksOf(next.tier),
  });
}

/** The lose screen's fact: how far the goal got. */
export function factLines(def: LevelDef, chain: readonly FruitDef[], progress: Progress): string[] {
  return [
    t('result.goalLine', {
      goal: goalLabel(def, chain),
      progress: progressText(progress.current, progress.target),
    }),
  ];
}

/** "1 day", "4 days". */
export const daysText = (n: number): string =>
  n === 1 ? t('daily.day') : t('daily.days', { n: num(n) });

/** The Daily button under its name, in pictures; `label` says the same for a screen reader. */
export function dailyButton(v: DailyView): {
  lit: boolean;
  count: number | null;
  mark: 'done' | 'risk' | null;
  label: string;
} {
  const days = daysText(v.streak);
  const mark = v.done ? 'done' : v.risk ? 'risk' : null;
  const key = v.done ? 'daily.done' : v.risk ? 'daily.risk' : v.streak ? 'daily.open' : 'daily.new';
  return { lit: v.streak > 0, count: v.streak || null, mark, label: t(key, { days }) };
}
