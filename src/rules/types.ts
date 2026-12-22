import type { FruitDef, Tuning } from '../content';
import type { Rng } from '../rng';
import type { Sim, SimEvent } from '../sim';

export const RULE_IDS = ['narrow-jar', 'timer', 'trapped'] as const;
export type RuleId = (typeof RULE_IDS)[number];

/** One rule as a level uses it: concrete numbers, ready to play. */
export interface RuleUse {
  id: RuleId;
  params: Readonly<Record<string, number>>;
}

/** A rule's data file: text for the level intro and { easy, hard } params. */
export interface RuleData {
  id: RuleId;
  name: string;
  text: string;
  params: Readonly<Record<string, { easy: number; hard: number }>>;
  /** What a crowded level adds to a param (times the level's rush). */
  rush?: Readonly<Record<string, number>>;
}

/** What the level generator knows when it turns a rule's data into a RuleUse. */
export interface ResolveInput {
  /** 0 = easiest, 1 = hardest. */
  difficulty: number;
  /** Place in the release: 0 where this rule first appears, 1 on the last level. Only ever climbs. */
  progress: number;
  rng: Rng;
  /** Breaking blocks is the level's goal. */
  breaking?: boolean;
  /** How crowded the level is: 0 calm, 1 a world's packed end, above 1 a set piece. */
  rush?: number;
}

/** The narrow view of a running level that a rule gets: the sim's public hooks and the level's numbers. */
export interface RuleContext {
  sim: Sim;
  rng: Rng;
  chain: readonly FruitDef[];
  tuning: Tuning;
  /** The level's score multiplier, for rules that pay points. */
  scoreMult: number;
}

/** Per-level state of a started rule. */
export interface LiveRule {
  onEvent?(e: SimEvent): void;
  /** A bomb went off: everything its circle (world units) touches is hit. */
  onBlast?(x: number, y: number, radius: number): void;
}

/**
 * A rule plugin. Every hook is optional and must be deterministic: no clock, no Math.random, only
 * the sim's public interface.
 */
export interface RulePlugin {
  id: RuleId;
  /** Turn data plus difficulty into concrete params. */
  resolve(data: RuleData, input: ResolveInput): Record<string, number>;
  /** Before the sim exists: change the level's tuning (jar, gravity). Must not mutate `t`. */
  configure?(t: Tuning, use: RuleUse): Tuning;
  /** After the sim exists, before the first drop. Returns the rule's live state. */
  start?(ctx: RuleContext, use: RuleUse): LiveRule;
}
