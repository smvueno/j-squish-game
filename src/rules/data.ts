import { fail, isRecord, num, rec } from '../content';
import narrowJarJson from '../../data/rules/narrow-jar.json';
import timerJson from '../../data/rules/timer.json';
import trappedJson from '../../data/rules/trapped.json';
import { RULE_IDS, type RuleData, type RuleId } from './types';

export function parseRuleData(raw: unknown, id: RuleId): RuleData {
  const where = `data/rules/${id}.json`;
  if (!isRecord(raw)) fail(where, 'expected an object');
  if (raw.id !== id) fail(where, `id must be ${id}`);
  const text = (key: string) => {
    const v = raw[key];
    if (typeof v !== 'string' || v === '') fail(where, `${key} must be a non-empty string`);
    return v;
  };
  const params: Record<string, { easy: number; hard: number }> = {};
  for (const [name, p] of Object.entries(rec(raw, 'params', where))) {
    if (!isRecord(p)) fail(where, `params.${name} must be { easy, hard }`);
    params[name] = {
      easy: num(p, 'easy', `${where} ${name}`),
      hard: num(p, 'hard', `${where} ${name}`),
    };
  }
  let rush: Record<string, number> | undefined;
  if (raw.rush !== undefined) {
    const o = rec(raw, 'rush', where);
    rush = Object.fromEntries(Object.keys(o).map((k) => [k, num(o, k, `${where} rush`)]));
    const unknown = Object.keys(rush).find((k) => !params[k]);
    if (unknown) fail(where, `rush.${unknown} is not a param`);
  }
  return { id, name: text('name'), text: text('text'), params, ...(rush ? { rush } : {}) };
}

const raw: Record<RuleId, unknown> = {
  'narrow-jar': narrowJarJson,
  timer: timerJson,
  trapped: trappedJson,
};

const all = new Map(RULE_IDS.map((id) => [id, parseRuleData(raw[id], id)]));

/** Name, intro text and params of a rule. */
export function ruleData(id: RuleId): RuleData {
  const d = all.get(id);
  if (!d) throw new Error(`Unknown rule ${id}`);
  return d;
}
