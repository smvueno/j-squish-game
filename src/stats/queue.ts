import type { StatsDeps } from './stats';

type Init = Parameters<StatsDeps['send']>[1];

/** One request waiting to be sent. The header values are the public key only, no identifier. */
interface Entry {
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** Did the server take it? `retry` keeps it for later (no connection, busy server); `drop` is a refusal that will not change. */
export type SendOutcome = 'sent' | 'retry' | 'drop';

export interface QueueDeps {
  /** localStorage, or null where the browser refuses it (the queue then lives in memory for this visit). */
  store: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** False only when the device knows it has no connection. */
  online: () => boolean;
  transport: (url: string, init: Init) => Promise<SendOutcome>;
  /** Where the queue is kept; the statistics one by default. */
  key?: string;
  /** At most this many waiting requests; the oldest go first. */
  maxEntries?: number;
  /** At most this many characters in total; the oldest go first. */
  maxChars?: number;
}

export interface StatsQueue {
  /** Same shape as the stats `send`: keeps the request, then sends what is waiting if there is a connection. */
  send: StatsDeps['send'];
  /** Sends what is waiting, oldest first, if there is a connection. Never throws. */
  flush: () => Promise<void>;
  size: () => number;
}

export const QUEUE_KEY = 'j-squish.stats-queue';
const MAX_ENTRIES = 100;
const MAX_CHARS = 120_000;

/**
 * Results and session summaries wait here until they can be sent, so a game played without
 * internet still counts later. The queue is small and bounded and the game never waits for it.
 * A request leaves the queue when it is handed to the network and comes back only if the network
 * says it failed, so a page that closes mid-send does not send the same row twice.
 */
export function createStatsQueue(d: QueueDeps): StatsQueue {
  const maxEntries = d.maxEntries ?? MAX_ENTRIES;
  const maxChars = d.maxChars ?? MAX_CHARS;
  const key = d.key ?? QUEUE_KEY;
  let memory: Entry[] = [];
  const running: { p: Promise<void> | null } = { p: null };

  const load = (): Entry[] => {
    if (!d.store) return memory;
    try {
      const raw = d.store.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
    } catch {
      return [];
    }
  };
  const save = (all: Entry[]) => {
    let kept = all.slice(-maxEntries);
    let chars = kept.reduce((n, e) => n + size(e), 0);
    while (kept.length > 1 && chars > maxChars) {
      const [first, ...rest] = kept;
      chars -= first ? size(first) : 0;
      kept = rest;
    }
    // A single request bigger than the whole allowance is not kept.
    if (kept.length === 1 && chars > maxChars) kept = [];
    memory = kept;
    try {
      d.store?.setItem(key, JSON.stringify(kept));
    } catch {
      // Storage full or refused: the queue lives in memory for this visit.
    }
  };

  const run = async () => {
    while (d.online()) {
      const [head, ...rest] = load();
      if (!head) return;
      save(rest);
      let outcome: SendOutcome;
      try {
        outcome = await d.transport(head.url, {
          method: 'POST',
          headers: head.headers,
          body: head.body,
          keepalive: true,
        });
      } catch {
        outcome = 'retry';
      }
      if (outcome === 'retry') {
        save([head, ...load()]);
        return;
      }
    }
  };

  const more = { again: false };
  const wantsAgain = () => more.again;
  const flush = () => {
    // A call while one is running makes it look once more when it is done, so nothing waits unseen.
    if (running.p) {
      more.again = true;
      return running.p;
    }
    running.p = (async () => {
      do {
        more.again = false;
        try {
          await run();
        } catch {
          // Statistics never get in the way of the game.
        }
      } while (wantsAgain());
      running.p = null;
    })();
    return running.p;
  };

  return {
    send: (url, init) => {
      save([...load(), { url, headers: init.headers, body: init.body }]);
      void flush();
    },
    flush,
    size: () => load().length,
  };
}

const size = (e: Entry) => e.url.length + e.body.length + JSON.stringify(e.headers).length;

function isEntry(v: unknown): v is Entry {
  if (typeof v !== 'object' || v === null) return false;
  const e = v as Partial<Record<keyof Entry, unknown>>;
  return (
    typeof e.url === 'string' &&
    typeof e.body === 'string' &&
    typeof e.headers === 'object' &&
    e.headers !== null
  );
}

/**
 * True in a browser that a tool drives (smoke, screenshots, tests, on a build machine or not) or
 * that has no screen. Nothing may be sent from there: it would count as a player.
 */
export const isAutomated = (nav: { webdriver?: boolean; userAgent?: string } | undefined) =>
  nav?.webdriver === true || /HeadlessChrome/.test(nav?.userAgent ?? '');

/**
 * Sends with fetch. An automated browser sends nothing and the request is thrown away. Any failure is reported as "try later", never thrown. `keepOn` names more
 * statuses to try again later (a table that is not there yet).
 */
export function fetchTransport(keepOn: readonly number[] = []): QueueDeps['transport'] {
  return async (url, init) => {
    if (isAutomated(globalThis.navigator)) return 'drop';
    try {
      const res = await fetch(url, init);
      if (res.ok) return 'sent';
      return res.status >= 500 ||
        res.status === 429 ||
        res.status === 408 ||
        keepOn.includes(res.status)
        ? 'retry'
        : 'drop';
    } catch {
      return 'retry';
    }
  };
}
