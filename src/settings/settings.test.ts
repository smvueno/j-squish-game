import { describe, expect, it } from 'vitest';
import {
  applyPaths,
  canonicalValues,
  createSettings,
  panelSchema,
  parsePanel,
  type SettingsBackend,
} from '.';

const mem = (start: string | null = null) => {
  const b = { text: start, load: () => b.text, save: (t: string) => (b.text = t) };
  return b satisfies SettingsBackend & { text: string | null };
};

describe('canonical physics', () => {
  it('every canonical slider default is the value in data/tuning/canonical.json, not a copy', () => {
    const canon = panelSchema.sections.flatMap((s) => s.sliders).filter((d) => d.canonical);
    expect(canon.map((d) => d.id).sort()).toEqual(Object.keys(canonicalValues).sort());
    for (const d of canon) expect(d.default).toBe(canonicalValues[d.id]);
  });
  it('a canonical slider with its own default, or no canonical value, is rejected', () => {
    const slider = (extra: object) => ({
      sections: [
        {
          id: 's',
          title: 'S',
          sliders: [
            {
              id: 'g',
              label: 'G',
              min: 0,
              max: 2,
              step: 0.1,
              canonical: true,
              bind: { kind: 'sim', paths: ['gravity'], mode: 'scale' },
              ...extra,
            },
          ],
        },
      ],
      version: 1,
    });
    expect(() => parsePanel(slider({ default: 1 }), { g: 1 })).toThrow(/canonical.json/);
    expect(() => parsePanel(slider({}), {})).toThrow(/canonical.json/);
    expect(parsePanel(slider({}), { g: 1.5 }).sections[0]?.sliders[0]?.default).toBe(1.5);
  });
});

describe('panel data', () => {
  it('has the sections the owner asked for and every slider is valid', () => {
    expect(panelSchema.sections.map((s) => s.id)).toEqual([
      'throw',
      'trail',
      'effects',
      'shake',
      'finish',
      'squish',
      'sound',
      'game',
      'powerups',
      'levels',
    ]);
    const game = panelSchema.sections.find((s) => s.id === 'game');
    expect(game?.sliders.map((d) => d.id)).toEqual([
      'gravity',
      'bounce',
      'weightSpread',
      'floatSmall',
      'throwStrength',
    ]);
    const ids = panelSchema.sections.flatMap((s) => s.sliders.map((d) => d.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('rejects a default outside the range and duplicate ids', () => {
    const slider = {
      id: 'a',
      label: 'A',
      min: 0,
      max: 1,
      step: 0.1,
      default: 2,
      bind: { kind: 'follow' },
    };
    expect(() => parsePanel({ sections: [{ id: 's', title: 'S', sliders: [slider] }] })).toThrow();
    const ok = { ...slider, default: 1 };
    expect(() => parsePanel({ sections: [{ id: 's', title: 'S', sliders: [ok, ok] }] })).toThrow();
  });
});

describe('settings store', () => {
  const first = panelSchema.sections[0];
  const slider = first?.sliders.find((d) => d.control === 'slider');
  if (!first || !slider) throw new Error('panel data is empty');

  it('starts at defaults and clamps to range and step', () => {
    const s = createSettings(panelSchema, mem());
    expect(s.get(slider.id)).toBe(slider.default);
    s.set(slider.id, 99);
    expect(s.get(slider.id)).toBe(slider.max);
    s.set(slider.id, 1.2345);
    expect(s.get(slider.id)).toBeCloseTo(1.25, 5);
    s.set('nope', 1);
    s.set(slider.id, Number.NaN);
    expect(s.get(slider.id)).toBeCloseTo(1.25, 5);
  });

  it('saves only changed values and a new store reads them back', () => {
    const b = mem();
    const s = createSettings(panelSchema, b);
    s.set(slider.id, 1.5);
    expect(JSON.parse(b.text ?? '{}')).toEqual({ v: panelSchema.version, [slider.id]: 1.5 });
    expect(createSettings(panelSchema, b).get(slider.id)).toBe(1.5);
  });

  it('starts on the values the owner tuned', () => {
    const s = createSettings(panelSchema, mem());
    expect(s.changed()).toEqual({});
    const want = {
      throwStrength: 1.7,
      followSmooth: 0.9,
      followArea: 0.7,
      trailWidth: 2.5,
      fxIntensity: 1,
      fxSlowmo: 0.9,
      fxZoom: 1.3,
      shakeStrength: 1.35,
      bounce: 5.4,
      weightSpread: 1.3,
      floatSmall: 1.3,
      aimLine: 1,
    };
    for (const [id, v] of Object.entries(want)) expect(s.get(id)).toBe(v);
  });

  it('drops values saved under an older settings version, once', () => {
    const old = mem(JSON.stringify({ throwStrength: 1.1, bounce: 2 }));
    expect(createSettings(panelSchema, old).get('throwStrength')).toBe(1.7);
    const stale = mem(JSON.stringify({ v: panelSchema.version - 1, bounce: 2 }));
    expect(createSettings(panelSchema, stale).get('bounce')).toBe(5.4);
    const now = mem(JSON.stringify({ v: panelSchema.version, bounce: 2 }));
    expect(createSettings(panelSchema, now).get('bounce')).toBe(2);
  });

  it('ignores junk and unknown ids in the save', () => {
    for (const junk of ['not json', '[1]', '{"zzz":3,"throwStrength":"x"}', 'null']) {
      const s = createSettings(panelSchema, mem(junk));
      expect(s.changed()).toEqual({});
    }
  });

  it('resets a section and everything, and tells listeners', () => {
    const b = mem();
    const s = createSettings(panelSchema, b);
    const moved: string[][] = [];
    s.onChange((ids) => moved.push([...ids]));
    s.set(slider.id, 1.5);
    s.set('volMaster', 0.5);
    s.resetSection(first.id);
    expect(s.changed()).toEqual({ volMaster: 0.5 });
    s.resetAll();
    expect(s.changed()).toEqual({});
    expect(b.text).toBe(`{"v":${String(panelSchema.version)}}`);
    expect(moved).toEqual([[slider.id], ['volMaster'], [slider.id], ['volMaster']]);
  });

  it('json is compact and parses', () => {
    const s = createSettings(panelSchema, mem());
    s.set('volMaster', 0.5);
    expect(s.json()).toBe('{"volMaster":0.5}');
  });

  it('has an Aim line toggle at the top of Throw, on by default, stored and copied like the rest', () => {
    const toggle = first.sliders[0];
    expect(first.id).toBe('throw');
    expect(toggle).toMatchObject({ id: 'aimLine', control: 'toggle', default: 1, min: 0, max: 1 });
    const b = mem();
    const s = createSettings(panelSchema, b);
    const seen: string[][] = [];
    s.onChange((ids) => seen.push([...ids]));
    s.set('aimLine', 0);
    expect(s.get('aimLine')).toBe(0);
    expect(seen).toEqual([['aimLine']]);
    expect(s.json()).toBe('{"aimLine":0}');
    expect(createSettings(panelSchema, b).get('aimLine')).toBe(0);
    s.set('aimLine', 0.4); // anything between snaps to a whole step
    expect(s.get('aimLine')).toBe(0);
    s.set('aimLine', 0.6);
    expect(s.get('aimLine')).toBe(1);
  });

  it('rejects a toggle that is not 0 to 1', () => {
    const bad = {
      id: 't',
      label: 'T',
      control: 'toggle',
      min: 0,
      max: 2,
      step: 1,
      default: 1,
      bind: { kind: 'view', target: 't' },
    };
    expect(() =>
      parsePanel({ version: 1, sections: [{ id: 's', title: 'S', sliders: [bad] }] }),
    ).toThrow();
  });

  it('survives a backend that throws', () => {
    const bad: SettingsBackend = {
      load: () => {
        throw new Error('no');
      },
      save: () => {
        throw new Error('no');
      },
    };
    expect(() => createSettings(panelSchema, bad)).not.toThrow();
  });
});

describe('applyPaths', () => {
  it('scales, divides and sets by dotted path, leaving the base alone', () => {
    const base = { a: { b: 4, c: 2 }, d: 10 };
    const live = structuredClone(base);
    applyPaths(live, base, ['a.b', 'a.c'], 'scale', 1.5);
    expect(live.a).toEqual({ b: 6, c: 3 });
    applyPaths(live, base, ['d'], 'divide', 2);
    expect(live.d).toBe(5);
    applyPaths(live, base, ['d'], 'set', 7);
    expect(live.d).toBe(7);
    applyPaths(live, base, ['missing.path'], 'set', 1);
    expect(base).toEqual({ a: { b: 4, c: 2 }, d: 10 });
  });
});
