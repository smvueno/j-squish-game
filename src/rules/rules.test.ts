import { beforeAll, describe, expect, it } from 'vitest';
import { endlessTuning, fruitChain } from '../content';
import { createRng } from '../rng';
import { createSim, initPhysics, type SimEvent } from '../sim';
import { resolveRule, ruleData, ruleTuning, startRules, type RuleUse } from './index';

beforeAll(initPhysics);

const input = (difficulty: number) => ({
  difficulty,
  progress: difficulty,
  rng: createRng(5),
});

function level(rules: RuleUse[], seed = 3) {
  const tuning = ruleTuning(endlessTuning, rules);
  const sim = createSim({ fruits: fruitChain, tuning }, seed);
  const live = startRules(rules, {
    sim,
    rng: createRng(seed),
    chain: fruitChain,
    tuning,
    scoreMult: 1,
  });
  const step = (n: number) => {
    const all: SimEvent[] = [];
    for (let i = 0; i < n; i++) {
      sim.step();
      const evs = sim.events();
      for (const e of evs) live.onEvent(e);
      all.push(...evs);
    }
    return all;
  };
  return { sim, step, tuning };
}

describe('rule data', () => {
  it('every rule has a name and a text', () => {
    for (const id of ['narrow-jar', 'timer', 'trapped'] as const) {
      const d = ruleData(id);
      expect(d.name.length).toBeGreaterThan(0);
      expect(d.text.length).toBeGreaterThan(0);
    }
  });

  it('resolving is deterministic and harder at higher difficulty', () => {
    expect(resolveRule('trapped', input(0.5))).toEqual(resolveRule('trapped', input(0.5)));
    const easy = resolveRule('trapped', input(0)).params;
    const hard = resolveRule('trapped', input(1)).params;
    expect(hard.start).toBeGreaterThan(easy.start ?? 0);
  });
});

describe('narrow-jar', () => {
  it('makes the jar thinner without touching the base tuning', () => {
    const use = resolveRule('narrow-jar', input(1));
    const t = ruleTuning(endlessTuning, [use]);
    expect(t.jar.width).toBeCloseTo(use.params.width ?? 0);
    expect(t.jar.width).toBeLessThan(endlessTuning.jar.width);
    expect(endlessTuning.jar.width).toBe(6.4);
  });

  it('the sim keeps fruits inside the narrow jar', () => {
    const { sim, step, tuning } = level([resolveRule('narrow-jar', input(1))]);
    for (let i = 0; i < 20; i++) {
      sim.launch(i % 2 ? 9 : -9, tuning.dropY, i % 2 ? 15 : -15, 0);
      step(30);
    }
    for (const f of sim.snapshot().fruits) {
      const r = fruitChain[f.tier]?.radius ?? 0;
      expect(Math.abs(f.x) + r).toBeLessThanOrEqual(tuning.jar.width / 2 + 0.05);
    }
  });
});
