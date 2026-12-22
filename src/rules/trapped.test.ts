import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalTuning, fruitChain } from '../content';
import { createRng } from '../rng';
import { createSim, initPhysics, type SimEvent } from '../sim';
import { resolveRule, ruleTuning, startRules, type RuleUse } from './index';

beforeAll(initPhysics);

const use = (params: Partial<RuleUse['params']> = {}): RuleUse => ({
  id: 'trapped',
  params: {
    start: 1,
    every: 50,
    layers: 2,
    tier: 3,
    cap: 6,
    hitSpeed: 16.5,
    points: 10,
    refill: 5,
    minTier: 0,
    ...(params as Record<string, number>),
  },
});

function level(rules: RuleUse[], seed = 3) {
  const tuning = ruleTuning(canonicalTuning, rules);
  const sim = createSim({ fruits: fruitChain, tuning }, seed);
  const ctx = { sim, rng: createRng(seed), chain: fruitChain, tuning, scoreMult: 2 };
  const live = startRules(rules, ctx);
  const drain = () => {
    const all: SimEvent[] = [];
    for (let batch = sim.events(); batch.length > 0; batch = sim.events()) {
      for (const e of batch) live.onEvent(e);
      all.push(...batch);
    }
    return all;
  };
  const step = (n: number) => {
    const all: SimEvent[] = [];
    for (let i = 0; i < n; i++) {
      sim.step();
      all.push(...drain());
    }
    return all;
  };
  drain();
  const blocks = () => sim.snapshot().fruits.filter((f) => f.trapped);
  return { sim, step, tuning, blocks, live };
}

describe('trapped', () => {
  it('a bomb cracks every block its circle touches by one stage, and no other', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { step, blocks, live } = level([use({ start: 8, cap: 8 })], seed);
      step(90);
      const at = { x: -3, y: 0, radius: 2.5 };
      const before = blocks().map((f) => ({
        id: f.id,
        left: f.trapped ?? 0,
        inside: Math.hypot(f.x - at.x, f.y - at.y) - (fruitChain[f.tier]?.radius ?? 0) < at.radius,
      }));
      expect(before.some((b) => b.inside)).toBe(true);
      expect(before.some((b) => !b.inside)).toBe(true);
      live.onBlast(at.x, at.y, at.radius);
      step(1);
      const after = new Map(blocks().map((f) => [f.id, f.trapped ?? 0]));
      for (const b of before)
        expect(after.get(b.id), `seed ${String(seed)}`).toBe(b.inside ? b.left - 1 : b.left);
    }
  });

  it('a plain drop does nothing, each hard throw cracks one stage, the last one pays', () => {
    const { sim, step, tuning, blocks } = level([use()]);
    step(60);
    const x = blocks()[0]?.x ?? 0;
    sim.setCurrent(0);
    sim.launch(x, tuning.dropY, 0, 0);
    step(90);
    expect(blocks()[0]?.trapped).toBe(2);

    sim.setCurrent(0);
    sim.launch(blocks()[0]?.x ?? 0, tuning.dropY, 0, -20);
    step(90);
    expect(blocks()[0]?.trapped).toBe(1);

    const before = sim.snapshot().score;
    sim.setCurrent(4);
    sim.launch(blocks()[0]?.x ?? 0, tuning.dropY, 0, -20);
    const events = step(90);
    expect(blocks()).toHaveLength(0);
    // Two stages of ten points, times the level's multiplier.
    expect(events).toContainEqual(expect.objectContaining({ type: 'score', points: 40 }));
    expect(sim.snapshot().score).toBeGreaterThanOrEqual(before + 40);
  });

  it('a fruit resting on a block does not shield it: a hard throw goes through', () => {
    const { sim, step, tuning, blocks } = level([use({ tier: 4 })]);
    step(60);
    const b = blocks()[0];
    sim.place(2, b?.x ?? 0, (b?.y ?? 0) + 0.62 + 0.43);
    step(20);
    sim.setCurrent(0);
    sim.launch(b?.x ?? 0, tuning.dropY, 0, -20);
    step(60);
    expect(blocks()[0]?.trapped).toBe(1);
  });

  it('a buried block cracks from a hard throw on the pile above it', () => {
    const { sim, step, tuning, blocks } = level([use({ tier: 4 })]);
    step(60);
    const x = blocks()[0]?.x ?? 0;
    const top = () => Math.max(...sim.snapshot().fruits.map((f) => f.y));
    // Two different fruits stacked on the block, so nothing merges.
    sim.place(2, x, top() + 0.62 + 0.45);
    step(30);
    sim.place(3, x, top() + 0.55 + 0.6);
    step(40);
    sim.setCurrent(0);
    sim.launch(x, tuning.dropY, 0, -20);
    step(60);
    expect(blocks()[0]?.trapped).toBe(1);
  });

  it('a weak hit thuds once and cracks nothing; a hard one does not thud', () => {
    const { sim, step, tuning, blocks } = level([use({ tier: 4 })]);
    step(60);
    const x = blocks()[0]?.x ?? 0;
    sim.setCurrent(0);
    sim.launch(x, tuning.dropY, 0, 0);
    const soft = step(90).filter((e) => e.type === 'thud');
    expect(soft).toHaveLength(1);
    expect(soft[0]).toMatchObject({ id: blocks()[0]?.id, left: 2 });
    sim.setCurrent(1);
    sim.launch(blocks()[0]?.x ?? 0, tuning.dropY, 0, -20);
    expect(step(90).filter((e) => e.type === 'thud')).toHaveLength(0);
  });

  it('a break level brings the next block sooner', () => {
    const at = (breaking: boolean) =>
      resolveRule('trapped', {
        difficulty: 0.5,
        progress: 0.5,
        rng: createRng(1),
        breaking,
      }).params;
    expect(at(true).every).toBeLessThanOrEqual((at(false).every ?? 0) / 2);
    expect(at(true).refill).toBeLessThan(at(false).refill ?? 0);
    expect(at(false).minTier).toBeGreaterThanOrEqual(2);
  });

  it('the smallest fruit can crack a block with a hard throw, the biggest cannot with a drop', () => {
    for (const [tier, vy, left] of [
      [0, -20, 1],
      [4, 0, 2],
    ] as const) {
      const { sim, step, tuning, blocks } = level([use({ tier: 5 })]);
      step(60);
      sim.setCurrent(tier);
      sim.launch(blocks()[0]?.x ?? 0, tuning.dropY, 0, vy);
      step(90);
      expect(blocks()[0]?.trapped).toBe(left);
    }
  });

  it('a merge right beside a block cracks it, a far one does not', () => {
    const near = level([use()]);
    near.step(60);
    const b = near.blocks()[0];
    const side = (b?.x ?? 0) > 0 ? -1 : 1;
    const at = (b?.x ?? 0) + side * 1.0;
    near.sim.place(1, at, 0.33);
    near.sim.place(1, at, 0.96);
    near.step(60);
    expect(near.blocks()[0]?.trapped).toBe(1);

    const far = level([use()]);
    far.step(60);
    far.sim.place(1, at + side * 1.8, 0.33);
    far.sim.place(1, at + side * 1.8, 0.96);
    far.step(60);
    expect(far.blocks()[0]?.trapped).toBe(2);
  });

  it('blocks keep coming through the preview, but never past the cap', () => {
    const { sim, step, tuning, blocks } = level([use({ start: 2, every: 3, cap: 4 })]);
    const arrivals: number[] = [];
    for (let i = 1; i <= 30; i++) {
      sim.launch(((i % 7) - 3) * 0.8, tuning.dropY, 0, 0);
      step(30);
      if (sim.snapshot().nextTrapped) arrivals.push(i);
    }
    expect(arrivals.slice(0, 2)).toEqual([3, 6]);
    expect(blocks().length).toBeGreaterThan(2);
    // The one in the preview and the one in the hand may be on their way when the cap is reached.
    expect(blocks().length).toBeLessThanOrEqual(5);
  });

  it('a block does not crack from its own landing', () => {
    const { sim, step, tuning } = level([use({ start: 0 })]);
    sim.place(4, 0, 0.62);
    step(60);
    sim.setNext(2, 2);
    sim.launch(2.5, tuning.dropY, 0, 0);
    step(60);
    const id = sim.launch(0, tuning.dropY, 0, -20);
    step(120);
    expect(sim.snapshot().fruits.find((f) => f.id === id)?.trapped).toBe(2);
  });

  it('many big blocks in a narrow jar start in rows inside it', () => {
    const narrow: RuleUse = { id: 'narrow-jar', params: { width: 5.2 } };
    const { step, tuning, blocks } = level([narrow, use({ start: 9, tier: 4 })]);
    step(120);
    expect(blocks()).toHaveLength(9);
    for (const f of blocks()) {
      expect(Math.abs(f.x)).toBeLessThan(tuning.jar.width / 2);
      expect(f.y).toBeLessThan(4);
    }
  });

  it('is deterministic', () => {
    const go = () => {
      const { sim, step, tuning } = level([use({ start: 4, every: 3, layers: 2.5, tier: 2.5 })]);
      for (let i = 0; i < 15; i++) {
        sim.launch((i % 5) - 2, tuning.dropY, 0, -20);
        step(40);
      }
      return sim.stateHash();
    };
    expect(go()).toBe(go());
  });

  it('only ever grows with the level', () => {
    const at = (progress: number) =>
      resolveRule('trapped', {
        difficulty: 0.5,
        progress,
        rng: createRng(1),
      });
    const fields = ['start', 'layers', 'tier', 'cap', 'goal'] as const;
    for (let k = 1; k <= 10; k++) {
      const [a, b] = [at((k - 1) / 10).params, at(k / 10).params];
      for (const f of fields) expect(b[f]).toBeGreaterThanOrEqual(a[f] ?? 0);
      expect(b.every).toBeLessThanOrEqual(a.every ?? 0);
    }
  });
});
