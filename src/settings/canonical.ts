import canonicalJson from '../../data/tuning/canonical.json';
import { applyPaths } from './path';
import type { PanelSchema } from './types';

function fail(why: string): never {
  throw new Error(`Bad content in data/tuning/canonical.json: ${why}`);
}

/** The canonical value of each panel slider that shapes the physics, by slider id. */
export function parseCanonical(raw: unknown): Record<string, number> {
  const values = (raw as { values?: unknown } | null)?.values;
  if (typeof values !== 'object' || values === null || Array.isArray(values))
    fail('expected { values: { id: number } }');
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(values)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${id} must be a number`);
    out[id] = v;
  }
  return out;
}

export const canonicalValues = parseCanonical(canonicalJson);

/**
 * `base` (the data's unit values) with every canonical slider of that kind applied: the sim tuning
 * or the feel tuning exactly as the panel would give it with the canonical values.
 */
export function applyCanonical<T extends object>(
  schema: PanelSchema,
  kind: 'sim' | 'feel',
  base: T,
  values: Record<string, number> = canonicalValues,
): T {
  const out = structuredClone(base);
  for (const s of schema.sections)
    for (const d of s.sliders)
      if (d.canonical && d.bind.kind === kind)
        applyPaths(out, base, d.bind.paths, d.bind.mode, values[d.id] ?? d.default);
  return out;
}

/**
 * The Power-ups sliders' values by target ("radish.radius": 1.2), from `values` or the canonical
 * ones: what the power-up code reads. Levels use the canonical ones.
 */
export function powerSettings(
  schema: PanelSchema,
  values: (id: string) => number = (id) => canonicalValues[id] ?? Number.NaN,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of schema.sections)
    for (const d of s.sliders) {
      if (d.bind.kind !== 'power') continue;
      const v = values(d.id);
      out[d.bind.target] = Number.isFinite(v) ? v : d.default;
    }
  return out;
}
