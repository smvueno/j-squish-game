/** Seed of a level: an integer hash of (generator version, level number, attempt). Same on every device. */
export function levelSeed(version: number, n: number, attempt: number): number {
  let h = 0x811c9dc5;
  for (const v of [version, n, attempt]) {
    for (let s = 0; s < 32; s += 8) h = Math.imul(h ^ ((v >>> s) & 0xff), 0x01000193);
  }
  return h >>> 0;
}
