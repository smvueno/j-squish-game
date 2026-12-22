import type { PanelSchema, SettingsBackend, SliderDef } from './types';

export interface Settings {
  readonly schema: PanelSchema;
  get(id: string): number;
  /** Clamps to the slider's range and step. Unknown ids are ignored. */
  set(id: string, value: number): void;
  resetSection(sectionId: string): void;
  resetAll(): void;
  /** Only the values that differ from their default, by slider id. */
  changed(): Record<string, number>;
  /** `changed()` as compact JSON text. */
  json(): string;
  /** Called after any change (and after a reset) with the ids that moved. */
  onChange(fn: (ids: readonly string[]) => void): void;
}

function snap(def: SliderDef, value: number): number {
  const clamped = Math.min(def.max, Math.max(def.min, value));
  const steps = Math.round((clamped - def.min) / def.step);
  const v = def.min + steps * def.step;
  return Math.min(def.max, Number(v.toFixed(6)));
}

/**
 * The values of the tuning panel. Keeps them in the backend as JSON of the changed ones only, so a
 * slider added later starts at its default and a removed one is forgotten. Junk in storage is ignored.
 */
export function createSettings(schema: PanelSchema, backend: SettingsBackend): Settings {
  const defs = new Map<string, SliderDef>();
  for (const s of schema.sections) for (const d of s.sliders) defs.set(d.id, d);
  const values = new Map<string, number>();
  for (const d of defs.values()) values.set(d.id, d.default);
  const listeners: ((ids: readonly string[]) => void)[] = [];

  try {
    const raw = backend.load();
    const saved: unknown = raw === null ? null : JSON.parse(raw);
    if (typeof saved === 'object' && saved !== null && !Array.isArray(saved)) {
      const { v: version, ...rest } = saved as Record<string, unknown>;
      // Saved under another settings version: the defaults changed on purpose, so start fresh.
      for (const [id, v] of version === schema.version ? Object.entries(rest) : []) {
        const d = defs.get(id);
        if (d && typeof v === 'number' && Number.isFinite(v)) values.set(id, snap(d, v));
      }
    }
  } catch {
    // Unreadable save: start from the defaults.
  }

  const changed = () => {
    const out: Record<string, number> = {};
    for (const d of defs.values()) {
      const v = values.get(d.id) ?? d.default;
      if (v !== d.default) out[d.id] = v;
    }
    return out;
  };
  const json = () => JSON.stringify(changed());
  const done = (ids: string[]) => {
    if (ids.length === 0) return;
    backend.save(JSON.stringify({ v: schema.version, ...changed() }));
    for (const fn of listeners) fn(ids);
  };
  const reset = (ids: Iterable<SliderDef>) => {
    const moved: string[] = [];
    for (const d of ids) {
      if (values.get(d.id) === d.default) continue;
      values.set(d.id, d.default);
      moved.push(d.id);
    }
    done(moved);
  };

  return {
    schema,
    get: (id) => values.get(id) ?? defs.get(id)?.default ?? 0,
    set(id, value) {
      const d = defs.get(id);
      if (!d || !Number.isFinite(value)) return;
      const v = snap(d, value);
      if (v === values.get(id)) return;
      values.set(id, v);
      done([id]);
    },
    resetSection(sectionId) {
      const s = schema.sections.find((x) => x.id === sectionId);
      if (s) reset(s.sliders);
    },
    resetAll: () => {
      reset(defs.values());
    },
    changed,
    json,
    onChange: (fn) => {
      listeners.push(fn);
    },
  };
}
