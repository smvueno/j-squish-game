/** A "make N" goal counts a fruit of the kind however it comes to exist; one test per power-up. */
import { beforeAll, describe, expect, it } from 'vitest';
import { fruitChain } from '../content';
import { makeLevel } from '../levelgen';
import type { PowerupId, Target } from '../powerups';
import { initPhysics } from '../sim';
import { createLevelRun, type LevelRun } from './index';

beforeAll(initPhysics);

const KIND = 4;

/** A settled level asking for `count` of KIND, with `tiers` standing on the floor. */
function level(tiers: number[], count = 2): LevelRun {
  const run = createLevelRun({
    ...makeLevel(1),
    rules: [],
    targets: { tiers, gap: 0.3 },
    goal: { kind: 'make', tier: KIND, count },
    limits: { maxDrops: null, maxSeconds: null },
  });
  steps(run, 60);
  return run;
}

function steps(run: LevelRun, n: number) {
  for (let i = 0; i < n; i++) run.step();
}

const fruit = (run: LevelRun, tier: number) => {
  const f = run.snapshot().fruits.find((q) => q.tier === tier);
  if (!f) throw new Error(`no fruit of tier ${String(tier)}`);
  return f;
};

function use(run: LevelRun, id: PowerupId, target: Target) {
  expect(run.use(run.give(id), target)).toBe(true);
  steps(run, 240);
}

const onFruit = (run: LevelRun, tier: number): Target => ({
  kind: 'fruit',
  id: fruit(run, tier).id,
});

/** Make one KIND with the potato, so there is something to keep counted. */
function grown(extra: number[]) {
  const run = level([KIND - 1, ...extra]);
  use(run, 'potato', onFruit(run, KIND - 1));
  expect(run.progress().current).toBe(1);
  return run;
}

describe('make goal and power-ups', () => {
  it('potato: a fruit grown into the kind counts, scores as a merge and can win', () => {
    const run = level([KIND - 1], 1);
    use(run, 'potato', onFruit(run, KIND - 1));
    expect(run.progress()).toMatchObject({ current: 1, done: true });
    expect(run.outcome().state).toBe('won');
    expect(run.snapshot().score).toBe(
      Math.round((fruitChain[KIND]?.score ?? 0) * run.def.scoreMult),
    );
  });

  it('a fruit placed at the start is not made', () => {
    expect(level([KIND]).progress().current).toBe(0);
  });

  it.each(['tomato', 'cabbage'] as const)('%s: the merge it causes counts', (id) => {
    const run = level([KIND - 1, KIND - 1]);
    const [a, b] = run.snapshot().fruits;
    if (!a || !b) throw new Error('two fruits expected');
    use(
      run,
      id,
      id === 'cabbage' ? { kind: 'fruit', id: a.id } : { kind: 'spot', x: (a.x + b.x) / 2, y: a.y },
    );
    expect(run.progress().current).toBe(1);
  });

  it('pea: removing the made fruit does not un-count it', () => {
    const run = grown([]);
    use(run, 'pea', onFruit(run, KIND));
    expect(run.snapshot().fruits).toHaveLength(0);
    expect(run.progress().current).toBe(1);
  });

  it('onion: popping small fruit keeps the count', () => {
    const run = grown([0]);
    use(run, 'onion', { kind: 'spot', x: 0, y: 1 });
    expect(run.progress().current).toBe(1);
  });

  it('radish: a blast keeps the count', () => {
    const run = grown([0]);
    use(run, 'radish', { kind: 'spot', x: 0, y: 0.3 });
    expect(run.progress().current).toBe(1);
  });
});
