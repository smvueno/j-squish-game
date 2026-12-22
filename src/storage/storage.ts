import {
  BACKUP_KEY,
  BROKEN_KEY,
  LEGACY_KEYS,
  SAVE_KEY,
  emptySave,
  isRecord,
  loadSave,
  type DailyLog,
  type PlayerLog,
  type Save,
} from './save';

type Backend = Pick<globalThis.Storage, 'getItem' | 'setItem'> &
  Partial<Pick<globalThis.Storage, 'removeItem'>>;

export interface Storage {
  best(): number;
  /** Keeps the value only if it beats the saved one. */
  saveBest(score: number): void;
  /** Sound is on unless the player turned it off. */
  muted(): boolean;
  saveMuted(muted: boolean): void;
  /** Vibration is on unless the player turned it off. */
  vibration(): boolean;
  saveVibration(on: boolean): void;
  /** Calmer effects (the reduced-motion preset), off by default. */
  calm(): boolean;
  saveCalm(on: boolean): void;
  /** Developer mode: shows the developer tuning. */
  devMode(): boolean;
  saveDevMode(on: boolean): void;
  /** The tuning panel's changed values as JSON text, or null. */
  settings(): string | null;
  saveSettings(text: string): void;
  /** The level progress as JSON text, or null. */
  progress(): string | null;
  saveProgress(text: string): void;
  /** Whether a one-time hint (by id) was already shown and played through. */
  seen(id: string): boolean;
  markSeen(id: string): void;
  /** A new visit starts: counts it and gives its number and the days since the first one. */
  visit(today: number): { session: number; daysSinceFirst: number };
  /** The player's own log for the statistics, and its saving. */
  player(): PlayerLog;
  savePlayer(log: PlayerLog): void;
  /** The daily challenge and its streak. */
  daily(): DailyLog;
  saveDaily(log: DailyLog): void;
  /** Stars earned over all levels (best result of each). */
  totalStars(): number;
  /** Clears everything saved (and the backup copies). Developer mode stays as it is. */
  resetAll(): void;
}

/** localStorage, or null where the browser refuses it (private mode, sandboxed frame). */
export function browserBackend(): Backend | null {
  try {
    return window.localStorage;
  } catch {
    // Reading window.localStorage throws a SecurityError in sandboxed frames. The game then keeps the score for this visit only.
    return null;
  }
}

/**
 * Everything the game saves, as one versioned document in the given backend (see save.ts). If the
 * backend fails at any point, the values live in memory for this visit.
 */
export function createStorage(backend: Backend | null = browserBackend()): Storage {
  const get = (key: string): string | null => {
    try {
      return backend?.getItem(key) ?? null;
    } catch {
      // Storage can throw on any access (quota, disabled). Fall back to this visit's memory.
      return null;
    }
  };
  const set = (key: string, value: string) => {
    try {
      backend?.setItem(key, value);
    } catch {
      // Not saved for the next visit; this visit still has it in memory.
    }
  };
  const loaded = loadSave({ get, set });
  let save: Save = loaded.save;
  const persist = () => {
    set(SAVE_KEY, JSON.stringify(save));
  };
  // A migrated or recovered save is written at once in the new shape; the old data stays under its backup key.
  if (loaded.outcome === 'migrated' || loaded.outcome === 'recovered') persist();
  const seen = new Set(save.seen);
  const edit = (change: Partial<Save>) => {
    save = { ...save, ...change };
    persist();
  };
  return {
    best: () => save.best,
    saveBest(score) {
      if (score > save.best) edit({ best: score });
    },
    muted: () => save.muted,
    saveMuted: (muted) => {
      edit({ muted });
    },
    vibration: () => save.vibration,
    saveVibration: (vibration) => {
      edit({ vibration });
    },
    calm: () => save.calm,
    saveCalm: (calm) => {
      edit({ calm });
    },
    devMode: () => save.devMode,
    saveDevMode: (devMode) => {
      edit({ devMode });
    },
    settings: () => save.settings,
    saveSettings: (settings) => {
      edit({ settings });
    },
    progress: () => (save.progress === null ? null : JSON.stringify(save.progress)),
    saveProgress(text) {
      try {
        const progress: unknown = JSON.parse(text);
        edit({ progress });
      } catch {
        // Not text we wrote; keep the saved progress.
      }
    },
    seen: (id) => seen.has(id),
    markSeen(id) {
      if (seen.has(id)) return;
      seen.add(id);
      edit({ seen: [...seen] });
    },
    visit(today) {
      const firstDay = save.firstDay > 0 ? save.firstDay : today;
      edit({ sessions: save.sessions + 1, firstDay });
      return { session: save.sessions, daysSinceFirst: Math.max(0, today - firstDay) };
    },
    player: () => save.player,
    savePlayer(player) {
      edit({ player });
    },
    daily: () => save.daily,
    saveDaily(daily) {
      edit({ daily });
    },
    totalStars() {
      const results = isRecord(save.progress) ? save.progress.results : null;
      if (!isRecord(results)) return 0;
      let sum = 0;
      for (const r of Object.values(results))
        if (isRecord(r) && typeof r.stars === 'number' && r.stars > 0) sum += r.stars;
      return sum;
    },
    resetAll() {
      seen.clear();
      save = emptySave(save.devMode);
      persist();
      for (const key of [BACKUP_KEY, BROKEN_KEY, ...Object.values(LEGACY_KEYS)]) {
        try {
          backend?.removeItem?.(key);
        } catch {
          // Could not remove it; it is only a backup.
        }
      }
    },
  };
}
