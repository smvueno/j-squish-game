import { describe, expect, it } from 'vitest';
import { createStatsQueue, QUEUE_KEY, type QueueDeps, type SendOutcome } from './queue';

const memoryStore = () => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

const init = (body: string) => ({
  method: 'POST' as const,
  headers: { apikey: 'k' },
  body,
  keepalive: true as const,
});

function setup(over: Partial<QueueDeps> = {}) {
  const store = memoryStore();
  const sent: string[] = [];
  const state = { online: true, outcome: 'sent' as SendOutcome };
  const make = () =>
    createStatsQueue({
      store,
      online: () => state.online,
      transport: (_url, i) => {
        sent.push(i.body);
        return Promise.resolve(state.outcome);
      },
      ...over,
    });
  return { store, sent, state, make, q: make() };
}

describe('stats queue', () => {
  it('sends at once when there is a connection and keeps nothing', async () => {
    const { q, sent } = setup();
    q.send('https://x/y', init('a'));
    await q.flush();
    expect(sent).toEqual(['a']);
    expect(q.size()).toBe(0);
  });

  it('sends nothing while offline, then everything in order when the connection is back', async () => {
    const { q, sent, state } = setup();
    state.online = false;
    q.send('u', init('1'));
    q.send('u', init('2'));
    q.send('u', init('3'));
    await q.flush();
    expect(sent).toEqual([]);
    expect(q.size()).toBe(3);
    state.online = true;
    await q.flush();
    expect(sent).toEqual(['1', '2', '3']);
    expect(q.size()).toBe(0);
  });

  it('survives a reload: a new queue on the same storage sends what was waiting', async () => {
    const { q, sent, state, make } = setup();
    state.online = false;
    q.send('u', init('kept'));
    const again = make();
    expect(again.size()).toBe(1);
    state.online = true;
    await again.flush();
    expect(sent).toEqual(['kept']);
  });

  it('keeps at most the newest entries, dropping the oldest', async () => {
    const { q, sent, state } = setup({ maxEntries: 3 });
    state.online = false;
    for (const b of ['1', '2', '3', '4', '5']) q.send('u', init(b));
    expect(q.size()).toBe(3);
    state.online = true;
    await q.flush();
    expect(sent).toEqual(['3', '4', '5']);
  });

  it('keeps at most the total size, dropping the oldest', async () => {
    const { q, sent, state } = setup({ maxChars: 200 });
    state.online = false;
    for (const b of ['a', 'b', 'c', 'd']) q.send('u', init(b.repeat(60)));
    state.online = true;
    await q.flush();
    expect(sent.length).toBeLessThan(4);
    expect(sent.at(-1)).toBe('d'.repeat(60));
    expect(sent[0]).not.toBe('a'.repeat(60));
  });

  it('does not keep a single request that is bigger than the whole allowance', () => {
    const { q, state } = setup({ maxChars: 100 });
    state.online = false;
    q.send('u', init('x'.repeat(500)));
    expect(q.size()).toBe(0);
  });

  it('keeps a request the network could not take, and a refused one is dropped', async () => {
    const { q, sent, state } = setup();
    state.outcome = 'retry';
    q.send('u', init('a'));
    await q.flush();
    expect(q.size()).toBe(1);
    state.outcome = 'drop';
    await q.flush();
    expect(q.size()).toBe(0);
    expect(sent).toEqual(['a', 'a', 'a']);
  });

  it('never throws when the transport does, and puts the request back', async () => {
    const { store } = setup();
    const q = createStatsQueue({
      store,
      online: () => true,
      transport: () => Promise.reject(new Error('boom')),
    });
    q.send('u', init('a'));
    await q.flush();
    expect(q.size()).toBe(1);
  });

  it('works without storage, and ignores damaged saved text', () => {
    const sent: string[] = [];
    const q = createStatsQueue({
      store: null,
      online: () => false,
      transport: (_u, i) => {
        sent.push(i.body);
        return Promise.resolve('sent');
      },
    });
    q.send('u', init('a'));
    expect(q.size()).toBe(1);
    const store = memoryStore();
    store.data.set(QUEUE_KEY, '{not json');
    expect(
      createStatsQueue({
        store,
        online: () => false,
        transport: () => Promise.resolve('sent'),
      }).size(),
    ).toBe(0);
    expect(sent).toEqual([]);
  });
});
