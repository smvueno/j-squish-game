import { describe, expect, it } from 'vitest';
import { effectsTuning } from '../content';
import { createFinish, finishTimeline, type FinishCue } from './finish';

const T = effectsTuning.finish;
const kinds = (cues: FinishCue[]) => cues.map((c) => c.kind);
const play = (f: ReturnType<typeof createFinish>, seconds: number) => {
  const out: FinishCue[] = [];
  for (let s = 0; s < seconds; s += 1 / 60) out.push(...f.update(1 / 60));
  return out;
};

describe('level finish show', () => {
  const win = (fruits: number, stars = 3, drops = 0) =>
    finishTimeline({ won: true, stars, drops, fruits, calm: false }, T);
  const at = (line: ReturnType<typeof win>, kind: FinishCue['kind']) =>
    line.filter((x) => x.cue.kind === kind).map((x) => x.at);
  const length = (line: ReturnType<typeof win>) => line.at(-1)?.at ?? 0;

  it('a win: one thing at a time, in this order', () => {
    const order = win(10)
      .map((x) => x.cue.kind)
      .filter((k, i, a) => k !== a[i - 1]);
    expect(order).toEqual(['stop', 'pop', 'total', 'card', 'count', 'star', 'done']);
  });

  it('takes about 5 seconds for a typical jar and never more than about 7', () => {
    for (const fruits of [8, 10, 12]) {
      expect(length(win(fruits))).toBeGreaterThan(4.5);
      expect(length(win(fruits))).toBeLessThan(5.5);
    }
    for (let fruits = 0; fruits <= 80; fruits++) expect(length(win(fruits))).toBeLessThan(7.1);
  });

  it('unused drops are paid first, one by one and speeding up, then the fruit', () => {
    const line = win(10, 3, 18);
    const order = line.map((x) => x.cue.kind).filter((k, i, a) => k !== a[i - 1]);
    expect(order).toEqual(['stop', 'drops', 'pop', 'total', 'card', 'count', 'star', 'done']);
    const paid = line.flatMap((x) => (x.cue.kind === 'drops' ? [x.cue] : []));
    expect(paid.map((c) => c.to - c.from)).toEqual(Array.from({ length: 18 }, () => 1));
    expect((at(line, 'pop')[0] ?? 0) - Math.max(...at(line, 'drops'))).toBeCloseTo(
      T.win.dropsBreath,
    );
    // A big saving goes in groups: the show stays short.
    for (const drops of [5, 18, 40, 90]) {
      const all = win(12, 3, drops).flatMap((x) => (x.cue.kind === 'drops' ? [x.cue] : []));
      expect(all.at(-1)?.to).toBe(drops);
      expect(length(win(12, 3, drops))).toBeLessThan(9);
    }
    // Drops alone still get their total.
    expect(at(win(0, 1, 3), 'total')).toHaveLength(1);
  });

  it('pops start at about three a second, speed up, and the biggest gets a wait before it', () => {
    const pops = at(win(20), 'pop');
    const gaps = pops.slice(1).map((x, i) => x - (pops[i] ?? 0));
    expect(gaps[0]).toBeCloseTo(1 / 3, 1);
    for (let i = 1; i < gaps.length - 1; i++)
      expect(gaps[i]).toBeLessThanOrEqual((gaps[i - 1] ?? 0) + 1e-9);
    expect(gaps.at(-1)).toBeGreaterThan(2 * (gaps.at(-2) ?? 1));
  });

  it('pops every leftover fruit once, in a capped number of pops', () => {
    const pops = win(50).flatMap((x) => (x.cue.kind === 'pop' ? [x.cue] : []));
    expect(pops.length).toBe(T.win.maxPops);
    expect(pops[0]?.from).toBe(0);
    expect(pops.at(-1)?.to).toBe(50);
    for (let i = 1; i < pops.length; i++) expect(pops[i]?.from).toBe(pops[i - 1]?.to);
    expect(Math.max(...pops.map((c) => c.pitch))).toBeLessThanOrEqual(15);
  });

  it('the total waits for the last number to reach the score, the card for the breath', () => {
    const line = win(12);
    const total = at(line, 'total')[0] ?? 0;
    const lastPop = Math.max(...at(line, 'pop'));
    expect(total).toBeCloseTo(lastPop + T.win.numberHold + T.win.numberFlight);
    expect(at(line, 'card')[0]).toBeCloseTo(total + T.win.breath);
  });

  it('the stars wait until score and line have counted up', () => {
    const line = win(12);
    expect(at(line, 'star')[0]).toBeGreaterThan((at(line, 'count')[0] ?? 0) + T.win.count);
  });

  it('an empty jar has no pops and no total, just its moment before the card', () => {
    const line = win(0, 1);
    expect(at(line, 'pop').concat(at(line, 'total'))).toEqual([]);
    expect(at(line, 'card')[0]).toBe(T.win.emptyCard);
  });

  it('one star cue per star earned', () => {
    for (const stars of [1, 2, 3]) {
      const line = finishTimeline({ won: true, stars, drops: 0, fruits: 5, calm: false }, T);
      expect(line.filter((x) => x.cue.kind === 'star')).toHaveLength(stars);
    }
  });

  it('a loss is short and gentle: no pops, no stars', () => {
    const line = finishTimeline({ won: false, stars: 0, drops: 0, fruits: 20, calm: false }, T);
    expect(kinds(line.map((x) => x.cue))).toEqual(['stop', 'card', 'done']);
    expect(line.at(-1)?.at ?? 9).toBeLessThan(1.2);
  });

  it('reduced motion cuts straight to the card with its stars shown', () => {
    const f = createFinish({ won: true, stars: 2, drops: 0, fruits: 20, calm: true }, T);
    const first = f.update(0);
    expect(kinds(first)).toEqual(['card', 'star', 'star', 'done']);
    expect(f.done()).toBe(true);
  });

  it('cues come in time, and a tap skips to the end with every cue left marked fast', () => {
    const f = createFinish({ won: true, stars: 3, drops: 0, fruits: 10, calm: false }, T);
    expect(kinds(f.update(0))).toEqual(['stop']);
    expect(f.carded()).toBe(false);
    const early = play(f, T.win.beat + 0.01);
    expect(kinds(early)).toContain('pop');
    play(f, T.skipLock);
    const rest = f.skip();
    expect(rest.every((c) => c.fast)).toBe(true);
    expect(kinds(rest)).toContain('card');
    expect(rest.filter((c) => c.kind === 'star')).toHaveLength(3);
    expect(kinds(rest).at(-1)).toBe('done');
    expect(f.done()).toBe(true);
    expect(f.skip()).toEqual([]);
  });

  it('a tap right at the end of a game does not skip: taps are locked for a moment', () => {
    expect(T.skipLock).toBeGreaterThanOrEqual(1);
    expect(T.skipLock).toBeLessThanOrEqual(1.5);
    const f = createFinish({ won: true, stars: 3, drops: 0, fruits: 10, calm: false }, T);
    f.update(0);
    expect(f.locked()).toBe(true);
    expect(f.skip()).toEqual([]);
    const early = play(f, T.skipLock - 0.1);
    // Long enough to see the pops begin.
    expect(kinds(early).filter((k) => k === 'pop').length).toBeGreaterThan(1);
    expect(f.skip()).toEqual([]);
    expect(f.done()).toBe(false);
    play(f, 0.2);
    expect(f.locked()).toBe(false);
    expect(kinds(f.skip()).at(-1)).toBe('done');
  });

  it('the lock outlasts a short show (a loss), so its card is not tapped by accident', () => {
    const f = createFinish({ won: false, stars: 0, drops: 0, fruits: 0, calm: false }, T);
    play(f, 1);
    expect(f.done()).toBe(true);
    expect(f.locked()).toBe(true);
  });
});
