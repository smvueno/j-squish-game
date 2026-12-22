// Fruit ids stay far below 2^26 in any real run, so a pair packs into one safe integer.
const SHIFT = 2 ** 26;

/**
 * Same-tier fruit pairs that are touching right now. Rapier reports a contact only when it starts,
 * so a pair that could not merge on that tick (one fruit was busy) must be remembered until it can.
 */
export function createContactSet() {
  const pairs = new Set<number>();
  const key = (a: number, b: number) => (a < b ? a * SHIFT + b : b * SHIFT + a);
  return {
    add(a: number, b: number) {
      pairs.add(key(a, b));
    },
    delete(a: number, b: number) {
      pairs.delete(key(a, b));
    },
    /** Drop every pair that holds a removed fruit. */
    forget(id: number) {
      for (const k of pairs) {
        if (Math.floor(k / SHIFT) === id || k % SHIFT === id) pairs.delete(k);
      }
    },
    /** Pairs sorted by (lower id, higher id): fixed merge order, whatever order events came in. */
    sorted(): [number, number][] {
      return [...pairs].sort((x, y) => x - y).map((k) => [Math.floor(k / SHIFT), k % SHIFT]);
    },
    size: () => pairs.size,
  };
}
