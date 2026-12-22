import type { FinishTiming } from '../content';

/** One moment of the end-of-level show. `fast`: it comes from a skip, so it plays without fuss. */
export type FinishCue = { fast: boolean } & (
  | { kind: 'stop' }
  /** Unused drops `from` to `to - 1` are paid; `pitch` climbs with the count. */
  | { kind: 'drops'; pitch: number; from: number; to: number }
  /** Leftover fruits `from` to `to - 1` (smallest first) pop; `pitch` climbs with the chain. */
  | { kind: 'pop'; pitch: number; from: number; to: number }
  /** The jar is empty and every number has landed: the bonus total shows for `seconds`. */
  | { kind: 'total'; seconds: number }
  /** The result card rises. */
  | { kind: 'card' }
  /** Score and line count up together over `seconds`. */
  | { kind: 'count'; seconds: number }
  | { kind: 'star'; index: number }
  | { kind: 'done' }
);

export interface FinishPlan {
  won: boolean;
  stars: number;
  /** Drops left unused. */
  drops: number;
  /** Fruits left in the jar. */
  fruits: number;
  /** Reduced motion: straight to the card with its stars shown. */
  calm: boolean;
}

type Timed = { at: number; cue: FinishCue };

/** The pitch climbs one step per pop, up to this many over the whole chain. */
const PITCH_STEPS = 15;

/** How a run of pops is spaced: the first gap, each next one `faster` times it, `min` at the least. */
export interface PopPace {
  gap: number;
  faster: number;
  min: number;
  /** At least this long before the last. */
  last: number;
}

/** Seconds from the first pop to each pop: readable at first, then faster, and a wait before the last. */
export function popTimes(pops: number, pace: PopPace): number[] {
  const out: number[] = [];
  let at = 0;
  let { gap } = pace;
  for (let i = 0; i < pops; i++) {
    if (i > 0) at += i === pops - 1 ? Math.max(gap, pace.last) : gap;
    if (i > 0) gap = Math.max(pace.min, gap * pace.faster);
    out.push(at);
  }
  return out;
}

/** `count` things popping in at most `most` pops: when each pop comes, what it takes, its pitch. */
function popRun(count: number, most: number, pace: PopPace) {
  const pops = Math.min(count, Math.max(1, Math.floor(most)));
  return popTimes(pops, pace).map((at, i) => ({
    at,
    pitch: pops <= PITCH_STEPS ? i : Math.round((i * PITCH_STEPS) / (pops - 1)),
    from: Math.floor((i * count) / pops),
    to: Math.floor(((i + 1) * count) / pops),
  }));
}

/** The whole show as a list of timed cues: one thing at a time, each beat ends before the next. */
export function finishTimeline(p: FinishPlan, t: FinishTiming): Timed[] {
  const out: Timed[] = [];
  const add = (at: number, cue: FinishCue) => out.push({ at, cue });
  if (p.calm) {
    add(0, { kind: 'card', fast: true });
    for (let i = 0; i < p.stars; i++) add(0, { kind: 'star', index: i, fast: true });
    add(0, { kind: 'done', fast: true });
    return out;
  }
  if (!p.won) {
    add(0, { kind: 'stop', fast: false });
    add(t.lose.card, { kind: 'card', fast: false });
    add(t.lose.card + t.lose.settle, { kind: 'done', fast: false });
    return out;
  }
  const w = t.win;
  add(0, { kind: 'stop', fast: false });
  let card = w.emptyCard;
  let next = w.beat;
  // First what was saved (the drops), then what was built (the fruit), then their sum.
  const gap = { faster: w.popFaster, last: 0 };
  for (const { at, ...pop } of popRun(p.drops, w.maxPops, {
    ...gap,
    gap: w.dropGap,
    min: w.dropGapMin,
  })) {
    add(w.beat + at, { kind: 'drops', ...pop, fast: false });
    next = w.beat + at + w.dropsBreath;
  }
  let last = next;
  for (const { at, ...pop } of popRun(p.fruits, w.maxPops, {
    ...gap,
    gap: w.popGap,
    min: w.popGapMin,
    last: w.popLastGap,
  })) {
    last = next + at;
    add(last, { kind: 'pop', ...pop, fast: false });
  }
  if (p.drops + p.fruits > 0) {
    const landed = last + w.numberHold + w.numberFlight;
    add(landed, { kind: 'total', seconds: w.breath, fast: false });
    card = landed + w.breath;
  }
  add(card, { kind: 'card', fast: false });
  add(card + w.cardRise, { kind: 'count', seconds: w.count, fast: false });
  const first = card + w.cardRise + w.count + w.starFirst;
  for (let i = 0; i < p.stars; i++)
    add(first + i * w.starGap, { kind: 'star', index: i, fast: false });
  add(first + Math.max(0, p.stars - 1) * w.starGap + w.settle, { kind: 'done', fast: false });
  return out;
}

/**
 * The end-of-level show, step by step: update(dt) gives the cues now due, skip() gives every cue
 * left at once (marked fast) but nothing while the show is still locked against stray taps. Purely presentation: the result is final before it starts.
 */
export function createFinish(p: FinishPlan, t: FinishTiming) {
  const line = finishTimeline(p, t);
  let time = 0;
  let next = 0;
  const take = (until: number, fast: boolean): FinishCue[] => {
    const due: FinishCue[] = [];
    while (next < line.length && (line[next]?.at ?? Infinity) <= until) {
      const c = line[next++]?.cue;
      if (c) due.push(fast ? { ...c, fast: true } : c);
    }
    return due;
  };
  return {
    update(dt: number): FinishCue[] {
      time += dt;
      return take(time, false);
    },
    /** Too early to skip: the player may still be tapping to throw. */
    locked: () => time < t.skipLock,
    skip: (): FinishCue[] => (time < t.skipLock ? [] : take(Infinity, true)),
    /** The card is up: the cue list has reached it. */
    carded: () => line.slice(0, next).some((x) => x.cue.kind === 'card'),
    done: () => next >= line.length,
    /** Seconds the whole show takes. */
    length: () => line.at(-1)?.at ?? 0,
  };
}
