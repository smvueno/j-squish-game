import type { GoalDef, GoalKind, Limits } from '../goals';
import type { PowerupId } from '../powerups';
import type { RuleId, RuleUse } from '../rules';

export type Wave = 'easy' | 'hard' | 'boss';

/** Everything that makes one level. Fully decided by (number, generator version, attempt). */
export interface LevelDef {
  number: number;
  generatorVersion: number;
  /** Reroll index; the verified set records which attempt shipped. */
  attempt: number;
  /** Sim seed: the held fruit sequence, rule placements and power-up offers. */
  seed: number;
  world: number;
  wave: Wave;
  /** 0 = easiest, 1 = hardest. */
  difficulty: number;
  /** Set on the milestone levels (40 and 50 in the first release): a hard beat in the middle of a world. */
  milestone?: true;
  /** Chance of each tier for the held fruit, smallest first. Only these tiers are dropped. */
  spawnWeights: number[];
  goal: GoalDef;
  /** Clear goals: the target tiers in floor order, left to right, with space between them. */
  targets: { tiers: number[]; gap: number } | null;
  rules: RuleUse[];
  /**
   * The drop budget (every level but a survive one, which is a drop count itself) and, with the
   * timer rule, the clock. Measured by the bot (see GenTables.limits), so none until verified.
   */
  limits: Limits;
  /** The power-up kinds unlocked in this level's world: the only ones that arrive. */
  powerups: PowerupId[];
  /** Score multiplier: every merge scores this much more; climbs with the level's place in its world. */
  scoreMult: number;
  /** What the generator expects at the normal pace; the bot checks it. */
  expected: { drops: number; seconds: number };
}

export interface Band {
  from: number;
  spawnTiers: number;
  goalTiers: [number, number];
  /** Goal fruit sizes on a boss level in this band (the world's last level); default goalTiers. */
  bossTiers?: [number, number];
  goals: Record<GoalKind, number>;
}

export interface RuleSchedule {
  id: RuleId;
  /** Level where the rule first appears; it always appears there. */
  from: number;
  chance: number;
  /** The goal of the level where it debuts, if one kind of goal teaches it best. */
  debutGoal?: GoalKind;
  /** From this level on every level has the rule. */
  always?: number;
  /** Every boss level from its debut on has it. */
  boss?: true;
  /**
   * The level that ends the release has this rule and no other, with these params instead of the
   * rule's own (its goal is hard enough by itself).
   */
  finale?: Record<string, number>;
  /** From this level on the rule rolls with another chance (later worlds mix the rules differently). */
  later?: { from: number; chance: number };
  excludes: RuleId[];
}

/** A point of the length curve: how long a level there aims to run, and what the bot's median may be. */
export interface LengthPoint {
  level: number;
  /** Seconds aimed at, blended by the level's difficulty. */
  easy: number;
  hard: number;
  min: number;
  max: number;
}

/** A number by level: straight lines between the points. */
export type Curve = { level: number; x: number }[];

/** data/levels/generator.json: every pacing number of the generator. */
export interface GenTables {
  version: number;
  worldLength: number;
  /** The last playable level of this release; nothing after it is generated or verified. */
  lastLevel: number;
  paceSeconds: number;
  /** How long levels run, by level number: straight lines between the points. */
  length: {
    /** A level about breaking blocks may run this share shorter than `min`: its blocks come fast. */
    breakShare: number;
    /** A shorter level asks a break goal for proportionally fewer blocks than one of this length. */
    fullSeconds: number;
    /** ...but never fewer than this: a break level is not over in a few throws. */
    minBreak: number;
    points: LengthPoint[];
  };
  /**
   * How crowded levels get (the trapped rule's `rush` numbers, times this): nothing before `from`
   * (a share of the world), then up to `worlds[w]` at the world's end. Set pieces are break levels
   * with `setPiece` on top of their world's full amount. The finale has none.
   */
  rush: { from: number; worlds: number[]; setPieces: number[]; setPiece: number };
  /** Power-ups in unlock order: world 1 has the first, each later world adds the next. */
  powerups: PowerupId[];
  /** The goal kind of the first levels, level 1 first: each teaches one thing. */
  intro: GoalKind[];
  difficulty: {
    start: number;
    end: number;
    perWorld: number;
    waves: { pattern: ('easy' | 'hard')[]; easy: number; hard: number };
    boss: number;
    /** Levels that are a hard beat inside a world, and their difficulty offset (replaces the wave offset). */
    milestones: { levels: number[]; offset: number };
  };
  /** Share of dropped fruit value a normal player turns into goal fruit. */
  efficiency: number;
  /** The same for clear goals: each target needs its match made right next to it. */
  clearEfficiency: number;
  /**
   * Score multiplier curve per world (world 1 first; later worlds reuse the list round). The first
   * level of a world scores at `start`, its last at `end`; `shape` bends the climb (1 = straight,
   * above 1 = late).
   */
  scoreCurves: { start: number; end: number; shape: number }[];
  /** Score per unit of dropped value (a blueberry is 1, each tier doubles). */
  pointsPerValue: number;
  /** Weight of tier k is skew^k: below 1 favours small fruits. Blended easy to hard. */
  spawnSkew: { easy: number; hard: number };
  bands: Band[];
  rules: RuleSchedule[];
  maxRules: Record<Wave, number>;
  /** Least space between clear-goal targets on the floor. */
  targetGap: number;
  /** Limits as a multiple of the bot's median clear: the drop budget by level, and the clock. */
  limits: { drops: Curve; time: number };
  verify: {
    runs: number;
    minClearRate: number;
    maxAttempts: number;
    /**
     * How often random play may win, as a band by level: the difficulty curve. Null: not measured
     * (the daily pool, which has no curve).
     */
    random: { runs: number; min: Curve; max: Curve } | null;
  };
}
