/** Where the player was going when the page switched to the new version. */
export type Resume =
  | { to: 'home' | 'trail' | 'endless' | 'daily' }
  /** Next level: its card first if it brings a new rule. */
  | { to: 'next'; n: number }
  | { to: 'level'; n: number; jumped: boolean };

/** What of the screen flow decides whether an update may switch. */
export interface Flow {
  screen: 'home' | 'trail' | 'play';
  /** A result card or the finale is up. */
  resultOpen: boolean;
  /** Next level was pressed and that level has not started. */
  onTheWay: boolean;
}

/** A game, its finish sequence or its result is on screen: nothing may interrupt. */
export const inPlayFlow = (f: Flow): boolean => f.screen === 'play' || f.resultOpen || f.onTheWay;

/**
 * Holds a downloaded update, then applies it once: when the player is between games, or on the
 * button that leaves a result. `apply` reloads the page.
 */
export function createUpdater(d: {
  busy: () => boolean;
  /** Where the player is now, when not busy. */
  here: () => Resume;
  apply: (to: Resume) => void;
}) {
  let ready = false;
  let done = false;
  const apply = (to: Resume) => {
    done = true;
    d.apply(to);
  };
  const poll = () => {
    if (ready && !done && !d.busy()) apply(d.here());
  };
  /** A button on a result was pressed: switch now, or `go` there if there is no update. */
  const leave = (to: Resume, go: () => void) => {
    if (done) return;
    if (ready) apply(to);
    else go();
  };
  return {
    /** A new version finished downloading in the background. */
    setReady() {
      ready = true;
      poll();
    },
    /** Every frame: the player may have left a game. */
    poll,
    leave,
  };
}

const UPDATED_KEY = 'j-squish.updated';

/** Notes for the next page load that it comes from an update, and where to go. */
export function markUpdated(store: Pick<Storage, 'setItem'> | null, to: Resume): void {
  try {
    store?.setItem(UPDATED_KEY, JSON.stringify(to));
  } catch {
    // No session storage: the page still reloads, to the home screen and without the note.
  }
}

/** Where to go if this page load came from an update (and forget it), else null. */
export function takeResume(store: Pick<Storage, 'getItem' | 'removeItem'> | null): Resume | null {
  try {
    const was = store?.getItem(UPDATED_KEY);
    store?.removeItem(UPDATED_KEY);
    if (!was) return null;
    const to = JSON.parse(was) as Resume | number;
    // Versions up to 0.8.3 stored only a flag (1).
    return typeof to === 'object' ? to : { to: 'home' };
  } catch {
    return null;
  }
}

export type OfflineState = 'none' | 'preparing' | 'ready';

/** Whether the offline copy is complete. It starts as `preparing` where there is a service worker. */
export function createOfflineStatus(initial: OfflineState) {
  let state = initial;
  const listeners: (() => void)[] = [];
  return {
    get: () => state,
    subscribe: (cb: () => void) => {
      listeners.push(cb);
    },
    /** The worker finished storing every file. */
    setReady() {
      if (state === 'none' || state === 'ready') return;
      state = 'ready';
      for (const cb of listeners) cb();
    },
  };
}

export interface WorkerHooks {
  /** A new version is completely stored and waits to be applied. */
  onReady: () => void;
  /** The new version took over; the page should reload now. */
  onApplied: () => void;
  /** Every file of the running version is stored: the game works without internet. */
  onOffline: () => void;
  /** A new version starts downloading (not the first install). */
  onDownloading?: () => void;
  /** How many of the listed files are stored so far, 0..1. */
  onProgress?: (fraction: number) => void;
}

/**
 * Registers the service worker (the normal build only; the single-file build has none). The worker
 * downloads a new version completely in the background; only when that has succeeded does it wait
 * here, and `onReady` is called. It looks for a new version at launch and whenever the game comes
 * back to the foreground, never on a timer. Quiet when anything is missing or refused. Returns what
 * applies the waiting version (see `createUpdater` for when).
 */
export function registerWorker(h: WorkerHooks): () => void {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return () => undefined;
  const sw = navigator.serviceWorker;
  let waiting: ServiceWorker | null = null;
  let applying = false;
  sw.register('./sw.js', { updateViaCache: 'none' }).then(
    (reg) => {
      const found = (w: ServiceWorker | null) => {
        // The first install of all is not an update: it has no old version to replace.
        if (!w || sw.controller === null) return;
        waiting = w;
        h.onProgress?.(1);
        h.onReady();
      };
      // A version stored in an earlier visit and never applied.
      found(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w && sw.controller !== null) h.onDownloading?.();
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed') found(w);
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => undefined);
      });
      reg.update().catch(() => undefined);
    },
    () => undefined,
  );
  sw.ready.then(
    () => {
      h.onOffline();
      // Ask the browser not to clear the stored copy when the phone is short of space.
      try {
        void navigator.storage.persist().catch(() => undefined);
      } catch {
        // Not offered here.
      }
    },
    () => undefined,
  );
  sw.addEventListener('message', (e: MessageEvent<unknown>) => {
    const d = e.data as { type?: string; done?: number; total?: number } | null;
    if (
      d?.type === 'progress' &&
      typeof d.done === 'number' &&
      typeof d.total === 'number' &&
      d.total > 0
    )
      h.onProgress?.(d.done / d.total);
  });
  sw.addEventListener('controllerchange', () => {
    if (applying) h.onApplied();
  });
  return () => {
    applying = true;
    // Another tab may have switched the worker already: then only the reload is left.
    if (waiting?.state === 'installed') waiting.postMessage('skip');
    else h.onApplied();
  };
}

/** Shortest time the update bar takes, however fast the download is. */
export const BAR_MIN_MS = 2800;

const easeInOut = (x: number): number => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

/**
 * What the update bar shows. It follows the clock (slow and eased, `minMs` from start to full) but
 * never gets ahead of the real download (`real`, 0..1, null when the worker cannot say), only reaches
 * 100% once the download really finished, and never goes backwards.
 */
export function createSmoothProgress(minMs = BAR_MIN_MS) {
  let real = 0;
  let finished = false;
  let shown = 0;
  return {
    /** Files stored so far, 0..1. */
    setReal(fraction: number) {
      real = Math.max(real, Math.min(1, Math.max(0, fraction)));
    },
    /** The download is complete. */
    setFinished() {
      finished = true;
      real = 1;
    },
    /** The bar's fill (0..1) after `elapsedMs` since it appeared. */
    at(elapsedMs: number): number {
      const byClock = easeInOut(Math.min(1, Math.max(0, elapsedMs / minMs)));
      // While files are still coming, stop just short of full.
      const byReal = finished ? 1 : Math.min(0.96, real);
      shown = Math.max(shown, Math.min(byClock, byReal));
      return shown;
    },
    done: () => finished && shown >= 1,
  };
}

const SEEN_PREFIX = 'updated-';

/** Whether the "game updated" notice for this version still has to be shown (once per version). */
export function shouldShowUpdated(
  s: { fromUpdate: boolean; version: string },
  seen: (id: string) => boolean,
): boolean {
  return s.fromUpdate && s.version !== 'dev' && !seen(SEEN_PREFIX + s.version);
}

export const updatedSeenId = (version: string): string => SEEN_PREFIX + version;
