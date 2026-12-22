import { blend, param } from './params';
import type { RulePlugin } from './types';

/** A thinner jar. Only the tuning changes; the sim builds its walls from it. */
export const narrowJar: RulePlugin = {
  id: 'narrow-jar',
  resolve: (data, input) => ({
    width: Math.round(blend(data, 'width', input.difficulty) * 100) / 100,
  }),
  configure: (t, use) => ({ ...t, jar: { ...t.jar, width: param(use, 'width') } }),
};
