import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalTuning } from '../content';
import { powerAt } from '../powerups';
import { makeLevel, type LevelDef } from '../levelgen';
import { initPhysics } from '../sim';
import { createLevelRun, replayLevel } from './index';

beforeAll(initPhysics);

const base = makeLevel(1);
const def = (over: Partial<LevelDef>): LevelDef => ({ ...base, ...over });

/** Drop every `every` ticks at a fixed rotation of spots until the level ends or `ticks` pass. */
function play(d: LevelDef, ticks: number, every = 30) {
  const run = createLevelRun(d);
  const spots = [-2, -1, 0, 1, 2];
  let drops = 0;
  for (let i = 0; i < ticks && run.outcome().state === 'playing'; i++) {
    if (
      i % every === 0 &&
      run.launch(spots[drops % spots.length] ?? 0, run.tuning.dropY, 0, -2) !== null
    )
      drops++;
    run.step();
  }
  return { run, drops };
}

describe('level run', () => {
  it('plays on the canonical sim configuration, whatever the level', () => {
    // A rule may only change the jar width; every physics number stays the canonical one.
    for (let n = 1; n <= 30; n++) {
      const run = createLevelRun(makeLevel(n));
      const { jar, ...physics } = run.tuning;
      const { jar: canonicalJar, ...canonicalPhysics } = canonicalTuning;
      expect(physics, `level ${String(n)} sim configuration`).toEqual(canonicalPhysics);
      expect({ ...jar, width: 0 }).toEqual({ ...canonicalJar, width: 0 });
      run.dispose();
    }
  });

  it('plays a level to a win and reports progress', () => {
    const { run } = play(def({ goal: { kind: 'score', points: 20 } }), 3000);
    expect(run.outcome().state).toBe('won');
    expect(run.progress()).toMatchObject({ target: 20, done: true });
  });

  it('a drop limit refuses throws once spent and then loses', () => {
    const d = def({
      goal: { kind: 'make', tier: 8, count: 1 },
      limits: { maxDrops: 3, maxSeconds: null },
    });
    const { run, drops } = play(d, 2000);
    expect(drops).toBe(3);
    expect(run.outcome()).toMatchObject({ state: 'lost', reason: 'outOfDrops' });
    expect(run.launch(0, run.tuning.dropY, 0, 0)).toBeNull();
  });

  it('can no longer throw the moment the last drop is spent, before the result is decided', () => {
    const run = createLevelRun(
      def({ goal: { kind: 'make', tier: 8, count: 1 }, limits: { maxDrops: 1, maxSeconds: null } }),
    );
    expect(run.canThrow()).toBe(true);
    run.launch(0, run.tuning.dropY, 0, -2);
    run.step();
    // The fruit is still settling, the outcome is not decided yet: the hand must already be closed.
    expect(run.outcome().state).toBe('playing');
    expect(run.canThrow()).toBe(false);
    run.dispose();
  });

  it('cannot throw once the result is decided', () => {
    const { run } = play(def({ goal: { kind: 'score', points: 20 } }), 3000);
    expect(run.outcome().state).toBe('won');
    expect(run.canThrow()).toBe(false);
  });

  it('a timer ends the level', () => {
    const d = def({
      goal: { kind: 'make', tier: 8, count: 1 },
      limits: { maxDrops: null, maxSeconds: 5 },
    });
    const { run } = play(d, 2000);
    expect(run.outcome()).toMatchObject({ state: 'lost', reason: 'outOfTime', tick: 300 });
  });

  it('clear goals start with their targets on the floor', () => {
    const d = def({
      goal: { kind: 'clear', tiers: [3, 4, 5] },
      targets: { tiers: [4, 3, 5], gap: 0.5 },
    });
    const run = createLevelRun(d);
    run.step();
    expect(run.snapshot().fruits.map((f) => f.tier)).toEqual([4, 3, 5]);
    expect(run.progress()).toEqual({ current: 0, target: 3, done: false });
  });

  it('targets count even when the first throw comes before the first step', () => {
    const d = def({ goal: { kind: 'clear', tiers: [3, 4] }, targets: { tiers: [3, 4], gap: 0.5 } });
    const run = createLevelRun(d);
    expect(run.launch(0, run.tuning.dropY, 0, 0)).not.toBeNull();
    const first = run.step();
    expect(first.filter((e) => e.type === 'spawn')).toHaveLength(3);
    expect(run.progress()).toEqual({ current: 0, target: 2, done: false });
  });

  const trappedUse = {
    id: 'trapped' as const,
    params: {
      start: 2,
      every: 5,
      layers: 2,
      tier: 2,
      cap: 6,
      hitSpeed: 16.5,
      points: 10,
      refill: 5,
      minTier: 0,
    },
  };

  it('a break goal counts blocks, and the points of the last one are in the final score', () => {
    const run = createLevelRun(def({ rules: [trappedUse], goal: { kind: 'break', count: 1 } }));
    const steps = (n: number) => Array.from({ length: n }, () => run.step()).flat();
    steps(60);
    const target = run.snapshot().fruits.find((f) => f.trapped);
    for (let i = 0; i < 4 && run.outcome().state === 'playing'; i++) {
      run.launch(target?.x ?? 0, run.tuning.dropY, 0, -20);
      steps(60);
    }
    expect(run.outcome().state).toBe('won');
    expect(run.blocksBroken()).toBe(1);
    expect(run.progress()).toEqual({ current: 1, target: 1, done: true });
    expect(run.snapshot().score).toBeGreaterThanOrEqual(20);
  });

  it('applies rules: tuning and trapped fruits', () => {
    const d = def({
      rules: [{ id: 'narrow-jar', params: { width: 5.5 } }, trappedUse],
    });
    const run = createLevelRun(d);
    expect(run.tuning.jar.width).toBe(5.5);
    expect(run.snapshot().fruits.filter((f) => f.trapped)).toHaveLength(2);
  });

  it('power-ups arrive by themselves after the merges; use applies one and logs it', () => {
    const { run } = play(def({ goal: { kind: 'survive', drops: 400 } }), 3000, 30);
    const held = run.slots().filter((s) => s !== null);
    expect(held.length).toBeGreaterThan(0);
    const got = run.takeAwards();
    expect(got.length).toBeGreaterThanOrEqual(held.length);
    expect(got[0]).toMatchObject({ slot: 0, index: 0 });
    expect(run.takeAwards()).toEqual([]);
    expect(got[0]?.id).toBe(run.slots()[0]);
    const id = run.slots()[0];
    const fruits = run.snapshot().fruits;
    // The cabbage needs a fruit with a twin, the onion a small fruit; the rest take any fruit or spot.
    const twin = fruits.find((f) => fruits.some((g) => g !== f && g.tier === f.tier));
    const fruit = id === 'cabbage' ? twin : fruits[0];
    const target =
      id === 'pea' || id === 'potato' || id === 'cabbage'
        ? { kind: 'fruit' as const, id: fruit?.id ?? -1 }
        : { kind: 'spot' as const, x: 0, y: 1 };
    expect(run.use(5, target)).toBe(false);
    const takes =
      id === 'cabbage'
        ? twin !== undefined
        : id === 'onion'
          ? fruits.some((f) => f.tier < 2)
          : true;
    expect(run.use(0, target)).toBe(takes);
    if (!takes) return;
    expect(run.slots()[0]).toBeNull();
    expect(run.inputs().at(-1)?.kind).toBe('use');
  });

  it('every player of a level gets the same vegetables in the same order', () => {
    const d = makeLevel(7);
    const order = () =>
      play(d, 2400, 24)
        .run.takeAwards()
        .map((a) => a.id);
    const first = order();
    expect(first.length).toBeGreaterThan(0);
    expect(order()).toEqual(first);
    expect(first).toEqual(first.map((_, i) => powerAt(d.seed, i, d.powerups)));
  });

  it('a throw is accepted on the tick a power-up arrives and on every tick after it', () => {
    const d = def({ goal: { kind: 'survive', drops: 400 } });
    const run = createLevelRun(d);
    let arrivedAt = -1;
    for (let i = 0; i < 4000 && arrivedAt < 0; i++) {
      if (i % 30 === 0) run.launch(((i / 30) % 5) - 2, run.tuning.dropY, 0, -2);
      run.step();
      if (run.takeAwards().length > 0) arrivedAt = i;
    }
    expect(arrivedAt).toBeGreaterThan(0);
    // No pause, no choice: the very next throws are taken, and time keeps running.
    const before = run.drops();
    let taken = 0;
    for (let i = 0; i < 240; i++) {
      if (i % 30 === 0 && run.launch(0.5, run.tuning.dropY, 0, -2) !== null) taken++;
      run.step();
    }
    expect(taken).toBeGreaterThan(3);
    expect(run.drops()).toBe(before + taken);
  });

  it('a replay of the inputs, power-ups included, gives the same state', () => {
    const d = def({ goal: { kind: 'survive', drops: 400 } });
    const { run } = play(d, 1600, 30);
    run.use(0, { kind: 'spot', x: 0, y: 1 });
    run.use(0, { kind: 'fruit', id: run.snapshot().fruits[0]?.id ?? -1 });
    run.use(0, null);
    for (let k = 0; k < 120; k++) run.step();
    const used = run.inputs().filter((x) => x.kind === 'use').length;
    expect(used).toBeGreaterThan(0);
    const again = replayLevel(d, run.inputs(), 1600 + 120);
    expect(again.stateHash()).toBe(run.stateHash());
  });

  it('same level and inputs give the same state hash', () => {
    const d = makeLevel(12);
    expect(play(d, 1500).run.stateHash()).toBe(play(d, 1500).run.stateHash());
  });
});

describe('the radish on crate levels', () => {
  it('cracks every block in its circle by one stage when used', () => {
    const def = makeLevel(11);
    expect(def.rules.map((r) => r.id)).toContain('trapped');
    const run = createLevelRun(def);
    for (let i = 0; i < 60; i++) run.step();
    const blocks = () => run.snapshot().fruits.filter((f) => f.trapped);
    const before = new Map(blocks().map((f) => [f.id, f.trapped ?? 0]));
    expect(before.size).toBeGreaterThan(0);
    const slot = run.give('radish');
    // The middle of the floor: the whole jar bottom is inside the circle.
    expect(run.use(slot, { kind: 'spot', x: 0, y: 0 })).toBe(true);
    run.step();
    const after = new Map(blocks().map((f) => [f.id, f.trapped ?? 0]));
    for (const [id, left] of before) expect(after.get(id) ?? 0).toBeLessThan(left);
    run.dispose();
  });
});
