import { describe, expect, it } from 'vitest';
import { fruitChain } from '../content';
import { runStars } from '../goals';
import { makeLevel, playableLevel } from '../levelgen';
import {
  blockOf,
  clockText,
  dailyButton,
  gapText,
  goalWords,
  limitLines,
  loseText,
  missingText,
  progressText,
  ruleLines,
  starLines,
} from './describe';

const base = playableLevel(1).def;

describe('level words', () => {
  it('says each goal in plain words, with the fruit to picture', () => {
    const make = goalWords({ ...base, goal: { kind: 'make', tier: 5, count: 5 } }, fruitChain);
    expect(make).toEqual({ text: 'Make 5 oranges', tiers: [5] });
    expect(goalWords({ ...base, goal: { kind: 'make', tier: 1, count: 1 } }, fruitChain).text).toBe(
      'Make one cherry',
    );
    expect(goalWords({ ...base, goal: { kind: 'score', points: 12000 } }, fruitChain)).toEqual({
      text: 'Score 12,000 points',
      tiers: [],
    });
    expect(
      goalWords({ ...base, goal: { kind: 'clear', tiers: [1, 3] } }, fruitChain).tiers,
    ).toEqual([1, 3]);
    expect(goalWords({ ...base, goal: { kind: 'survive', drops: 40 } }, fruitChain).text).toContain(
      '40',
    );
  });

  it('has words for every goal of levels 1 to 60 and no code names leak out', () => {
    for (let n = 1; n <= 60; n++) {
      const def = makeLevel(n, 0);
      const all = [
        goalWords(def, fruitChain).text,
        ...ruleLines(def).flatMap((r) => [r.name, r.text]),
        ...limitLines(def).map((l) => l.text),
      ];
      for (const text of all) expect(text).not.toMatch(/[a-z]+-[a-z]+|undefined|\{/);
    }
  });

  it('lists rules and limits, and words each way to lose', () => {
    const def = {
      ...base,
      rules: [{ id: 'trapped' as const, params: { layers: 2.4, tier: 2.7 } }],
      limits: { maxDrops: 30, maxSeconds: 125 },
    };
    expect(ruleLines(def)[0]?.name).toBe('Crates');
    expect(blockOf(def)).toEqual({ skin: 'crate', hits: 3, tier: 2 });
    // A few stronger blocks in a hundred are not what the goal's picture shows.
    const rules = [{ id: 'trapped' as const, params: { layers: 2.03, tier: 2 } }];
    expect(blockOf({ ...def, rules })?.hits).toBe(2);
    const beach = { ...def, world: 2, goal: { kind: 'break' as const, count: 20 } };
    expect(ruleLines(beach)[0]?.name).toBe('Sandcastles');
    expect(goalWords(beach, fruitChain).text).toBe('Break 20 sandcastles');
    expect(blockOf(base)).toBeNull();
    expect(limitLines(def)).toEqual([
      { kind: 'drops', text: '30 drops' },
      { kind: 'time', text: '2:05' },
    ]);
    expect(loseText('outOfTime')).toBe('Time is up');
    expect(clockText(59.2)).toBe('1:00');
    expect(progressText(3, 5)).toBe('3 / 5');
  });
});

describe('star rules in words', () => {
  it('says the three rules plainly', () => {
    expect(starLines({ two: 1200, three: 1500 })).toEqual([
      '★ Win',
      '★★ 1,200 points',
      '★★★ 1,500 points',
    ]);
    expect(starLines(null)).toEqual(['★ Win']);
  });

  it('says what was missing for the next star, nothing at three', () => {
    const rule = { two: 1200, three: 1500 };
    const at = (score: number) => ({ dropsLeft: 3, secondsLeft: null, score });
    expect(missingText(runStars(true, rule, at(900)))).toBe('★★ needs 1,200 points');
    expect(missingText(runStars(true, rule, at(1300)))).toBe('★★★ needs 1,500 points');
    expect(missingText(runStars(true, rule, at(1500)))).toBeNull();
  });

  it('writes the gap on the result card as points "to" the stars aimed for', () => {
    const rule = { two: 1200, three: 1500 };
    const at = (score: number) =>
      gapText(runStars(true, rule, { dropsLeft: 0, secondsLeft: null, score }));
    expect(at(900)).toBe('300 to ★★');
    expect(at(1360)).toBe('140 to ★★★');
    expect(at(1500)).toBeNull();
  });
});

describe('the daily button', () => {
  const view = { done: false, streak: 0, risk: false, score: 0, stars: 0, best: 0, total: 0 };

  it('shows its four states without words', () => {
    expect(dailyButton(view)).toMatchObject({ lit: false, count: null, mark: null });
    const open = { ...view, streak: 5 };
    expect(dailyButton(open)).toMatchObject({ lit: true, count: 5, mark: null });
    expect(dailyButton({ ...open, risk: true }).mark).toBe('risk');
    expect(dailyButton({ ...open, done: true }).mark).toBe('done');
  });

  it('still says each state to a screen reader', () => {
    expect(dailyButton({ ...view, streak: 5, risk: true }).label).toBe(
      'Daily, 5\u00a0days, last chance',
    );
    expect(dailyButton(view).label).toBe('Daily, new today');
  });
});
