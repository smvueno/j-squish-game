import type { LevelRun } from '../level';
import type { RunResult } from '../progression';
import type { ProgressStore } from './progress-store';

/**
 * Saves a finished level run, unless it was a test run (a power-up was given to it from Developer
 * tuning): that one saves no stars, no tries and opens nothing. Returns whether it was saved.
 */
export function saveResult(
  store: Pick<ProgressStore, 'add'>,
  n: number,
  run: Pick<LevelRun, 'testRun'>,
  result: RunResult,
): boolean {
  if (run.testRun()) return false;
  store.add(n, result);
  return true;
}
