import { dropBonus, endBonus, fruitBonus, runStars, scoreParts, type Outcome } from '../goals';
import { lastLevel } from '../progression';
import { themeFor, worldCount, worldOf } from '../trail';
import { factLines, starLine, type ResultSheets, type WinCard } from '../screens';
import { createStageShow } from './finish-show';
import type { Current, LevelsDeps } from './levels-types';
import { saveResult } from './result-save';

/** What the end of a level needs from the level screens that own the state. */
export interface LevelEndHooks {
  current: () => Current | null;
  results: () => ResultSheets;
  /** Arrivals still flying land at once and effects stop: nothing may draw over the result. */
  closeOffers: () => void;
  testRun: (c: Current) => boolean;
  /** A daily challenge was won (a real run): the streak moves on. */
  dailyWon: (day: number, score: number, stars: number) => void;
  /** The streak that counts today. */
  dailyStreak: () => number;
  /** A result sheet is up: the game waits. */
  resultOpened: () => void;
}

/** The end of a level: its reading, the decision, the saved result, and the finish show with its card. */
export function createLevelEnd(d: LevelsDeps, h: LevelEndHooks) {
  const outcomeOf = (c: Current): Outcome => c.forced ?? c.run.outcome();

  /** The merge score on the HUD: without the end-of-level bonus. */
  const mergeScore = (c: Current) => c.override.score ?? d.stage.latest().score;

  /**
   * What the level's end bonus is: the run's own (the same number the bot gets), or for a forced
   * test-hook win worked out from what is left the same way.
   */
  const bonusOf = (c: Current) =>
    c.forced
      ? endBonus(
          outcomeOf(c).state === 'won',
          {
            tiers: d.stage.leftovers().map((f) => f.tier),
            dropsLeft: c.override.dropsLeft ?? c.run.dropsLeft(),
          },
          c.playable.def.scoreMult,
        )
      : c.run.bonus();

  /** What the run stands at for stars: the final score, bonus included. */
  const readingOf = (c: Current) => ({
    dropsLeft: c.override.dropsLeft ?? c.run.dropsLeft(),
    secondsLeft: c.override.secondsLeft ?? c.run.secondsLeft(),
    score: mergeScore(c) + bonusOf(c),
  });

  /** What the HUD shows: the merge score plus the bonus points that have landed so far. */
  const hudReadingOf = (c: Current) =>
    c.earned
      ? {
          ...c.earned.reading,
          dropsLeft: c.earned.reading.dropsLeft && c.earned.reading.dropsLeft - c.spent,
          score: c.earned.reading.score - c.bonus + c.paid,
        }
      : { ...readingOf(c), score: mergeScore(c) };

  /** Saves the result and starts the celebration; the result screen follows after a short moment. */
  function decide(c: Current, out: Exclude<Outcome, { state: 'playing' }>) {
    c.decided = true;
    // Arrivals still flying land at once and effects stop: nothing may draw over the result.
    h.closeOffers();
    const won = out.state === 'won';
    const reading = readingOf(c);
    c.bonus = reading.score - mergeScore(c);
    const run = {
      drops: c.run.drops(),
      score: reading.score,
      gen: c.playable.def.generatorVersion,
    };
    c.before = d.store.record(c.n);
    c.nextBefore = d.store.next();
    // A run that was given a power-up for testing saves nothing.
    const earned = runStars(won, c.playable.stars, reading);
    c.earned = earned;
    const { stars } = earned;
    // The daily is not a level of the trail: it moves only its own streak.
    if (c.daily === null)
      saveResult(d.store, c.n, { testRun: () => h.testRun(c) }, { won, stars, ...run });
    else if (won && !h.testRun(c)) h.dailyWon(c.daily, reading.score, stars);
    if (!h.testRun(c))
      d.stats.levelEnded({
        n: c.n,
        gen: run.gen,
        result: won ? 'won' : 'lost',
        ...(out.state === 'lost' ? { reason: out.reason } : {}),
        stars,
        mult: c.playable.def.scoreMult,
        drops: run.drops,
        blocks: c.run.blocksBroken(),
        bonus: c.bonus,
        ...(c.daily === null ? {} : { daily: { streak: h.dailyStreak() } }),
      });
    finish.start({
      won,
      stars,
      drops: { left: reading.dropsLeft ?? 0, pay: dropBonus(c.playable.def.scoreMult) },
      bonus: (tier) => fruitBonus(tier, c.playable.def.scoreMult),
    });
  }

  function showResult(c: Current, out: Exclude<Outcome, { state: 'playing' }>): WinCard | null {
    let card: WinCard | null = null;
    const daily = c.daily !== null;
    if (out.state === 'won') {
      const earned = c.earned ?? runStars(true, c.playable.stars, readingOf(c));
      card = h.results().win({
        n: c.n,
        result: earned,
        score: earned.reading.score,
        parts: scoreParts(
          earned.reading.score,
          c.bonus,
          earned.reading.dropsLeft,
          c.playable.def.scoreMult,
        ),
        line: starLine(c.playable.def, c.playable.stars),
        daily,
        ...(daily ? { streak: h.dailyStreak() } : {}),
        test: h.testRun(c),
        final: !daily && c.n >= lastLevel,
      });
    } else {
      const facts = factLines(c.playable.def, d.chain, c.run.progress());
      h.results().lose({ n: c.n, reason: out.reason, facts, test: h.testRun(c), daily });
    }
    h.resultOpened();
    return card;
  }

  /** World colours of the level on screen, for its confetti. */
  const worldColors = (n: number) => {
    const p = themeFor(Math.min(worldOf(n), worldCount())).palette;
    return [p.done, p.sign, p.ground[1], p.ground[0], p.water[1], p.water[0], p.node].map((hex) =>
      Number.parseInt(hex.slice(1), 16),
    );
  };
  /** Bonus points reach the score: the counter and the HUD bar take them. */
  const paid = (c: Current, points: number) => {
    c.paid += points;
    d.stage.setPaid(c.paid);
  };
  const finish = createStageShow({
    host: d.host,
    stage: d.stage,
    paid: (points) => {
      const c = h.current();
      if (c) paid(c, points);
    },
    spent: (count) => {
      const c = h.current();
      if (c) c.spent += count;
    },
    colors: () => {
      const c = h.current();
      return c ? worldColors(c.n) : [];
    },
    card: () => {
      const c = h.current();
      if (!c) return null;
      // Whatever was not paid yet (a skip, reduced motion) is in the score now.
      if (c.paid !== c.bonus) paid(c, c.bonus - c.paid);
      const out = outcomeOf(c);
      return out.state === 'playing' ? null : showResult(c, out);
    },
  });
  return { hudReadingOf, outcomeOf, decide, finish };
}
