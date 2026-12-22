import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_BYTES } from '../../tools/limits.mjs';
import { workerSource } from '../../vite.worker';

// Runs the root kill-switch worker against fake browser objects and returns what it did.
async function runKillSwitch(cacheNames: string[]) {
  const deleted: string[] = [];
  const reloaded: string[] = [];
  const done: string[] = [];
  const handlers = new Map<string, (e: { waitUntil: (p: Promise<unknown>) => void }) => void>();
  const self = {
    addEventListener: (type: string, h: () => void) => handlers.set(type, h),
    skipWaiting: () => Promise.resolve(done.push('skipWaiting')),
    registration: { unregister: () => Promise.resolve(done.push('unregister')) },
    clients: {
      claim: () => Promise.resolve(done.push('claim')),
      matchAll: () =>
        Promise.resolve([
          {
            url: 'https://x/g/',
            navigate: (url: string) => Promise.resolve(reloaded.push(url)),
          },
        ]),
    },
  };
  const caches = {
    keys: () => Promise.resolve(cacheNames),
    delete: (k: string) => Promise.resolve(deleted.push(k)),
  };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const run = new Function('self', 'caches', readFileSync('site/root-sw.js', 'utf8')) as (
    s: unknown,
    c: unknown,
  ) => void;
  run(self, caches);
  for (const type of ['install', 'activate']) {
    const waits: Promise<unknown>[] = [];
    handlers.get(type)?.({ waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  }
  return { deleted, reloaded, done, handlers };
}

describe('root kill switch', () => {
  it('deletes only the old root game caches, unregisters and reloads open pages', async () => {
    const play = /const PREFIX = '([^']+)'/.exec(workerSource('0123456789', []))?.[1];
    const r = await runKillSwitch([
      'j-squish-0123456789',
      `${String(play)}0123456789`,
      'j-fruits-v3',
    ]);
    expect(r.deleted).toEqual(['j-squish-0123456789']);
    expect(r.done).toEqual(['skipWaiting', 'claim', 'unregister']);
    expect(r.reloaded).toEqual(['https://x/g/']);
    expect(r.handlers.has('fetch')).toBe(false);
  });
});

describe('site assets', () => {
  it('has no file over the size limit of the public copy', () => {
    const tooBig = readdirSync('site/assets', { recursive: true, encoding: 'utf8' })
      .map((file) => join('site/assets', file))
      .filter((file) => statSync(file).size > MAX_BYTES);
    expect(tooBig).toEqual([]);
  });
});
