import type { GameStorage } from '../storage';
import {
  emptyProgress,
  isUnlocked,
  nextLevel,
  parseProgress,
  recordResult,
  serializeProgress,
  totalStars,
  type LevelRecord,
  type PlayerProgress,
  type RunResult,
} from '../progression';

export interface ProgressStore {
  next(): number;
  stars(): number;
  record(n: number): LevelRecord | null;
  /** Saves a finished level. A level that is not open yet (the tuning panel's unlock-all) is not recorded. */
  add(n: number, run: RunResult): void;
  reset(): void;
}

/** The player's level progress, loaded from storage and saved after every change. */
export function createProgressStore(
  storage: Pick<GameStorage, 'progress' | 'saveProgress'>,
): ProgressStore {
  let progress: PlayerProgress = parseProgress(storage.progress());
  const save = () => {
    storage.saveProgress(serializeProgress(progress));
  };
  return {
    next: () => nextLevel(progress),
    stars: () => totalStars(progress),
    record: (n) => progress.results[n] ?? null,
    add(n, run) {
      if (!isUnlocked(progress, n)) return;
      progress = recordResult(progress, n, run);
      save();
    },
    reset() {
      progress = emptyProgress();
      save();
    },
  };
}
