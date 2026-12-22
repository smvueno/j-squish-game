import type { Tuning } from '../content';
import { ruleData } from './data';
import { narrowJar } from './narrow-jar';
import { timer } from './timer';
import { trapped } from './trapped';
import type { LiveRule, ResolveInput, RuleContext, RuleId, RulePlugin, RuleUse } from './types';

const plugins: Record<RuleId, RulePlugin> = {
  'narrow-jar': narrowJar,
  timer,
  trapped,
};

/** Data plus difficulty in, concrete params out (for the level generator). */
export function resolveRule(id: RuleId, input: ResolveInput): RuleUse {
  return { id, params: plugins[id].resolve(ruleData(id), input) };
}

/** The level's tuning after every rule's configure hook, in the level's rule order. */
export function ruleTuning(base: Tuning, rules: readonly RuleUse[]): Tuning {
  return rules.reduce((t, use) => plugins[use.id].configure?.(t, use) ?? t, base);
}

/** Start every rule after the sim exists; the result takes every sim event in order. */
export function startRules(rules: readonly RuleUse[], ctx: RuleContext): Required<LiveRule> {
  const live: LiveRule[] = rules.map((use) => plugins[use.id].start?.(ctx, use) ?? {});
  return {
    onEvent(e) {
      for (const r of live) r.onEvent?.(e);
    },
    onBlast(x, y, radius) {
      for (const r of live) r.onBlast?.(x, y, radius);
    },
  };
}
