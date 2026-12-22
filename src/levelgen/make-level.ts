import { canonicalTuning, fruitChain } from '../content';
import type { GoalKind } from '../goals';
import { createRng, type Rng } from '../rng';
import { resolveRule, ruleTuning, type RuleId, type RuleUse } from '../rules';
import { dropValue, pickWeighted, planGoal, type GoalPlan } from './goal';
import {
  difficultyOf,
  isMilestone,
  lengthOf,
  lerp,
  rushOf,
  scoreMultOf,
  waveOf,
  worldOf,
} from './pacing';
import { levelSeed } from './seed';
import { genTables } from './tables';
import type { Band, GenTables, LevelDef } from './types';

function bandOf(n: number, t: GenTables): Band {
  // Later worlds use the last band; their difficulty step makes them harder.
  const open = t.bands.filter((b) => b.from <= n);
  const band = open[open.length - 1];
  if (!band) throw new Error('No level band starts at level 1');
  return band;
}

/** Which rules a level uses: the one that debuts here always, then a seeded few of the unlocked ones. */
function pickRules(n: number, cap: number, kind: GoalKind, t: GenTables, rng: Rng): RuleId[] {
  const picked: RuleId[] = [];
  const allowed = (id: RuleId) =>
    !picked.includes(id) &&
    !(kind === 'clear' && id === 'trapped') &&
    !t.rules.some((r) => picked.includes(r.id) && r.excludes.includes(id));
  // A break goal is about the blocks, so it always has them.
  if (kind === 'break') picked.push('trapped');
  // The last stretch always has its rule, before the dice can fill the room with others.
  for (const r of t.rules) if (r.always && n >= r.always && allowed(r.id)) picked.push(r.id);
  const finale = n === t.lastLevel ? t.rules.find((r) => r.finale) : undefined;
  if (finale) return [finale.id];
  const boss = waveOf(n, t) === 'boss';
  const debut = t.rules.filter((r) => r.from === n || (boss && r.boss && r.from < n));
  for (const r of debut) if (allowed(r.id)) picked.push(r.id);
  for (const r of t.rules) {
    // Every rule's roll is made, picked or not, so one rule's change does not shift the others.
    const roll = rng.next();
    if (r.from >= n || picked.length >= cap) continue;
    const chance = r.later && n >= r.later.from ? r.later.chance : r.chance;
    if (roll < chance && allowed(r.id)) picked.push(r.id);
  }
  return picked;
}

/** How far level `n` is from the rule's first level (0) to the last level of the release (1). */
function progressOf(id: RuleId, n: number, t: GenTables): number {
  const from = t.rules.find((r) => r.id === id)?.from ?? 1;
  return Math.min(1, Math.max(0, (n - from) / Math.max(1, t.lastLevel - from)));
}

function spawnWeights(band: Band, difficulty: number, t: GenTables): number[] {
  const skew = lerp(t.spawnSkew.easy, t.spawnSkew.hard, difficulty);
  return Array.from({ length: band.spawnTiers }, (_, k) => Math.round(skew ** k * 1000) / 1000);
}

/** Keep the plan inside the level's length window, or give up on it. */
function fitPlan(
  plan: GoalPlan | null,
  t: GenTables,
  window: ReturnType<typeof lengthOf>,
  perDrop: number,
): GoalPlan | null {
  if (!plan) return null;
  const { max } = window;
  const min = plan.goal.kind === 'break' ? window.breakMin : window.min;
  const secs = (drops: number) => drops * t.paceSeconds;
  if (plan.goal.kind !== 'make')
    return secs(plan.drops) >= min && secs(plan.drops) <= max ? plan : null;
  const { tier } = plan.goal;
  const costOne = 2 ** tier / perDrop;
  let count = plan.goal.count;
  while (count > 1 && secs(count * costOne) > max) count--;
  while (secs(count * costOne) < min) count++;
  const drops = Math.round(count * costOne);
  return secs(drops) <= max ? { ...plan, goal: { ...plan.goal, count }, drops } : null;
}

/**
 * Level `n` of generator version `t.version`, reroll `attempt`. Pure: the same three numbers give
 * the same level on every device.
 */
export function makeLevel(n: number, attempt = 0, t: GenTables = genTables): LevelDef {
  if (!Number.isInteger(n) || n < 1)
    throw new Error(`Level number must be 1 or more, got ${String(n)}`);
  const seed = levelSeed(t.version, n, attempt);
  const rng = createRng(seed);
  const wave = waveOf(n, t);
  const difficulty = difficultyOf(n, t);
  const milestone = isMilestone(n, t);
  const scoreMult = scoreMultOf(n, t);
  // A milestone is a hard beat: it may carry as many rules as a hard level.
  // A rule every level of the last stretch has comes on top, so those levels can still differ.
  const extra = t.rules.filter((r) => r.always && n >= r.always).length;
  const cap = t.maxRules[milestone && wave !== 'boss' ? 'hard' : wave] + extra;
  const base = bandOf(n, t);
  const band = wave === 'boss' && base.bossTiers ? { ...base, goalTiers: base.bossTiers } : base;
  const weights = spawnWeights(band, difficulty, t);
  const value = dropValue(weights);
  const window = lengthOf(n, t);
  const rush = rushOf(n, t);
  const drops = Math.round(window.aim / t.paceSeconds);

  // A set piece's neighbours are never break levels too: the packed one stands out.
  const besideSetPiece = t.rush.setPieces.some((p) => Math.abs(p - n) === 1);
  let kinds = { ...band.goals, ...(besideSetPiece ? { break: 0 } : {}) };
  let plan: GoalPlan | null = null;
  let ruleIds: RuleId[] = [];
  while (!plan) {
    // Make always has a size that fits, so it is the fallback once every other kind is ruled out.
    const left = Object.values(kinds).some((w) => w > 0);
    const rolled = left ? pickWeighted(rng, kinds) : 'make';
    // A rule may debut with the goal that teaches it; a boss with its own fruit is about making it.
    const finale = wave === 'boss' && base.bossTiers ? ('make' as const) : undefined;
    const setPiece = t.rush.setPieces.includes(n) ? ('break' as const) : undefined;
    const lesson =
      finale ?? t.intro[n - 1] ?? setPiece ?? t.rules.find((r) => r.from === n)?.debutGoal;
    const kind = lesson && kinds[lesson] > 0 ? lesson : rolled;
    ruleIds = pickRules(n, cap, kind, t, rng);
    // No room for the blocks beside a rule that debuts here: another kind of goal.
    if (kind === 'break' && ruleIds.length > cap) {
      kinds = { ...kinds, break: 0 };
      continue;
    }
    // The jar width and the blocks do not use the rng, so a preview resolve with a spare rng is exact.
    const preview = {
      difficulty,
      rng: createRng(seed),
      breaking: kind === 'break',
      rush,
    };
    const uses = ruleIds.map((id) =>
      resolveRule(id, { ...preview, progress: progressOf(id, n, t) }),
    );
    const width = ruleTuning(canonicalTuning, uses).jar.width;
    const ctx = {
      drops,
      dropValue: value,
      scoreMult,
      floorWidth: width,
      trapped: uses.find((u) => u.id === 'trapped') ?? null,
      window,
      chain: fruitChain,
    };
    plan = fitPlan(planGoal(kind, band, t, rng, ctx), t, window, value * t.efficiency);
    if (!plan) {
      if (kind === 'make')
        throw new Error(`Level ${String(n)}: no make goal fits the length window`);
      kinds = { ...kinds, [kind]: 0 };
    }
  }
  const expected = { drops: plan.drops, seconds: Math.round(plan.drops * t.paceSeconds) };
  const rules = ruleIds.map((id): RuleUse => {
    const use = resolveRule(id, {
      difficulty,
      progress: progressOf(id, n, t),
      rng,
      breaking: plan.goal.kind === 'break',
      rush,
    });
    const special = n === t.lastLevel ? t.rules.find((r) => r.id === id)?.finale : undefined;
    return special ? { ...use, params: { ...use.params, ...special } } : use;
  });
  return {
    number: n,
    generatorVersion: t.version,
    attempt,
    seed,
    world: worldOf(n, t),
    wave,
    difficulty,
    ...(milestone ? { milestone: true as const } : {}),
    spawnWeights: weights,
    goal: plan.goal,
    targets: plan.targets,
    rules,
    limits: { maxDrops: null, maxSeconds: null },
    powerups: t.powerups.slice(0, worldOf(n, t)),
    scoreMult,
    expected,
  };
}
