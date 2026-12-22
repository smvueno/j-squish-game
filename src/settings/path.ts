/** Reads a number at a dotted path such as "trail.life". Undefined when the path is missing. */
export function readPath(root: object, path: string): number | undefined {
  let at: unknown = root;
  for (const key of path.split('.')) {
    if (typeof at !== 'object' || at === null) return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return typeof at === 'number' ? at : undefined;
}

/** Writes a number at a dotted path, in place. Returns false (and writes nothing) when the path is missing. */
export function writePath(root: object, path: string, value: number): boolean {
  const keys = path.split('.');
  const last = keys.pop();
  let at: unknown = root;
  for (const key of keys) {
    if (typeof at !== 'object' || at === null) return false;
    at = (at as Record<string, unknown>)[key];
  }
  if (last === undefined || typeof at !== 'object' || at === null) return false;
  const target = at as Record<string, unknown>;
  if (typeof target[last] !== 'number') return false;
  target[last] = value;
  return true;
}

export type Mode = 'scale' | 'divide' | 'set';

/** Sets every path in `live` from the same path in `base`: base * value, base / value, or value. */
export function applyPaths(
  live: object,
  base: object,
  paths: readonly string[],
  mode: Mode,
  value: number,
) {
  for (const p of paths) {
    const b = readPath(base, p);
    if (b === undefined) continue;
    const v = mode === 'set' ? value : mode === 'divide' ? b / Math.max(value, 1e-6) : b * value;
    writePath(live, p, v);
  }
}
