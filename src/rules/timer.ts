import type { RulePlugin } from './types';

/** The clock runs. How long it gives is set with the level's other limits (levelgen's `limits`). */
export const timer: RulePlugin = { id: 'timer', resolve: () => ({}) };
