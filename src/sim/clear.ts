/**
 * The board clear of two top fruits (SimSpec.topClear): which fruit pops on which tick, and the
 * multiplier it leaves behind. Counted in ticks, so app and headless runs agree. The sim does the
 * popping and paying; physics stands still meanwhile.
 */
export const CLEAR_TICKS = {
  /** The two watermelons' own boom, before the first pop. */
  hold: 30,
  /** The pops are this far apart, closer when there are many: all of them within `span`. */
  perPop: 5,
  span: 60,
  /** After the last pop, then the multiplier doubles. */
  tail: 18,
};

export function createTopClear() {
  let boost = 1;
  /** Ticks since the clear began, -1 when none is on. */
  let age = -1;
  let queue: { id: number; at: number }[] = [];
  let popped = 0;
  let end = 0;
  return {
    /** The multiplier on everything scored: 1, then 2, 4, 8... */
    boost: () => boost,
    /** Board clears finished. */
    count: () => Math.log2(boost),
    active: () => age >= 0,
    /** Smallest fruit first, then bottom to top, so the biggest pops last. */
    start(fruits: readonly { id: number; tier: number; y: number }[]) {
      const order = [...fruits].sort((a, b) => a.tier - b.tier || a.y - b.y || a.id - b.id);
      const span = Math.min(CLEAR_TICKS.span, order.length * CLEAR_TICKS.perPop);
      queue = order.map((f, i) => ({
        id: f.id,
        at: CLEAR_TICKS.hold + Math.floor((i * span) / order.length),
      }));
      popped = 0;
      end = CLEAR_TICKS.hold + span + CLEAR_TICKS.tail;
      age = 0;
    },
    /** One tick: the fruits to pop now (with their place in the order), and whether it is over. */
    step(): { pops: { id: number; index: number }[]; done: boolean } {
      age++;
      const pops: { id: number; index: number }[] = [];
      for (let f = queue[popped]; f && f.at <= age; f = queue[popped])
        pops.push({ id: f.id, index: popped++ });
      const done = age >= end;
      if (done) {
        boost *= 2;
        age = -1;
        queue = [];
      }
      return { pops, done };
    },
    /** For the state hash: nothing until the first clear. */
    state: (): number[] => (boost > 1 || age >= 0 ? [boost, age, popped, queue.length] : []),
  };
}
