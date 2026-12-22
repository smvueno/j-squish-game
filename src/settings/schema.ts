import { canonicalValues } from './canonical';
import type { Bind, PanelSchema, SectionDef, SliderDef } from './types';

function fail(why: string): never {
  throw new Error(`Bad content in data/settings/panel.json: ${why}`);
}
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function text(o: Record<string, unknown>, key: string, where: string): string {
  const v = o[key];
  if (typeof v !== 'string' || v === '') fail(`${where}: ${key} must be a non-empty string`);
  return v;
}
function num(o: Record<string, unknown>, key: string, where: string): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${where}: ${key} must be a number`);
  return v;
}

function parseBind(raw: unknown, where: string): Bind {
  if (!isRecord(raw)) fail(`${where}: bind must be an object`);
  const kind = text(raw, 'kind', where);
  switch (kind) {
    case 'feel':
    case 'finish':
    case 'sim': {
      const paths = raw.paths;
      if (!Array.isArray(paths) || paths.length === 0 || !paths.every((p) => typeof p === 'string'))
        fail(`${where}: bind.paths must be a list of strings`);
      const mode = text(raw, 'mode', where);
      if (mode !== 'scale' && mode !== 'divide' && mode !== 'set')
        fail(`${where}: bind.mode must be scale, divide or set`);
      return { kind, paths: paths, mode };
    }
    case 'follow':
      return { kind };
    case 'effects':
    case 'audio':
    case 'power':
    case 'view':
      return { kind, target: text(raw, 'target', where) };
    default:
      return fail(`${where}: unknown bind kind ${kind}`);
  }
}

function parseSlider(raw: unknown, where: string, canonical: Record<string, number>): SliderDef {
  if (!isRecord(raw)) fail(`${where} must be an object`);
  const id = text(raw, 'id', where);
  const w = `${where} (${id})`;
  const isCanonical = raw.canonical === true;
  if (isCanonical && 'default' in raw)
    fail(`${w}: a canonical slider takes its default from canonical.json`);
  const canonicalDefault = canonical[id];
  if (isCanonical && canonicalDefault === undefined)
    fail(`${w}: canonical.json has no value for it`);
  const slider: SliderDef = {
    id,
    label: text(raw, 'label', w),
    min: num(raw, 'min', w),
    max: num(raw, 'max', w),
    step: num(raw, 'step', w),
    default: isCanonical ? (canonicalDefault ?? 0) : num(raw, 'default', w),
    canonical: isCanonical,
    format: raw.format === 'number' ? 'number' : 'percent',
    control: raw.control === 'toggle' ? 'toggle' : 'slider',
    bind: parseBind(raw.bind, w),
  };
  if (slider.control === 'toggle' && (slider.min !== 0 || slider.max !== 1 || slider.step !== 1))
    fail(`${w}: a toggle must have min 0, max 1 and step 1`);
  if (slider.min >= slider.max) fail(`${w}: min must be below max`);
  if (slider.step <= 0) fail(`${w}: step must be above 0`);
  if (slider.default < slider.min || slider.default > slider.max)
    fail(`${w}: default is outside min and max`);
  return slider;
}

/** Checks the panel file: every slider has a label, a range holding its default, and a bind. Ids are unique. */
export function parsePanel(
  raw: unknown,
  canonical: Record<string, number> = canonicalValues,
): PanelSchema {
  if (!isRecord(raw) || !Array.isArray(raw.sections)) fail('expected { sections: [...] }');
  const seen = new Set<string>();
  const sections = raw.sections.map((s: unknown, i): SectionDef => {
    const where = `section ${String(i)}`;
    if (!isRecord(s) || !Array.isArray(s.sliders)) fail(`${where} needs sliders`);
    const sliders = s.sliders.map((x: unknown, j) => {
      const slider = parseSlider(x, `${where} slider ${String(j)}`, canonical);
      if (seen.has(slider.id)) fail(`duplicate slider id ${slider.id}`);
      seen.add(slider.id);
      return slider;
    });
    return {
      id: text(s, 'id', where),
      title: text(s, 'title', where),
      note: typeof s.note === 'string' ? s.note : '',
      restart: s.restart === true,
      sliders,
    };
  });
  const version = raw.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
    fail('version must be a whole number from 1');
  return { version, sections };
}
