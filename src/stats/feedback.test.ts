import { describe, expect, it, vi } from 'vitest';
import {
  FEEDBACK_PER_DAY,
  FEEDBACK_QUEUE_KEY,
  createFeedback,
  type FeedbackDeps,
} from './feedback';
import { createStatsQueue, type SendOutcome } from './queue';

function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

function setup(over: Partial<FeedbackDeps> = {}) {
  const sent: { url: string; headers: Record<string, string>; body: string }[] = [];
  let now = new Date(2026, 11, 21, 12);
  const deps: FeedbackDeps = {
    config: { url: 'https://x.supabase.co/', anonKey: 'public-key', table: 't' },
    version: '0.6.0',
    device: { session: 4, daysSinceFirst: 9 },
    stats: {
      totals: () => ({ highest_level: 12, stars: 30, sessions: 4, play_seconds: 800 }),
    },
    screen: 'medium',
    lang: 'da',
    installed: () => true,
    place: () => 'level 12',
    date: () => now,
    store: memory(),
    send: (url, init) => sent.push({ url, headers: init.headers, body: init.body }),
    ...over,
  };
  return {
    deps,
    sent,
    feedback: createFeedback(deps),
    nextDay: () => {
      now = new Date(2026, 11, 22, 1);
    },
  };
}

describe('feedback', () => {
  it('sends one insert with the context and no identifier', () => {
    const { feedback, sent } = setup();
    expect(feedback.submit('  Fun game  ', 'love')).toBe('sent');
    expect(sent[0]?.url).toBe('https://x.supabase.co/rest/v1/j_squish_feedback');
    expect(sent[0]?.headers).toMatchObject({
      apikey: 'public-key',
      Prefer: 'return=minimal',
    });
    expect(JSON.parse(sent[0]?.body ?? '{}')).toStrictEqual({
      app_version: '0.6.0',
      lang: 'da',
      screen: 'medium',
      days_since_first: 9,
      highest_level: 12,
      stars: 30,
      sessions: 4,
      play_seconds: 800,
      place: 'level 12',
      installed: true,
      mood: 'love',
      message: 'Fun game',
    });
  });

  it('refuses empty and one-character messages and caps the length', () => {
    const { feedback, sent } = setup();
    for (const text of ['', '   ', ' a ']) expect(feedback.submit(text, 'okay')).toBe('short');
    expect(sent).toHaveLength(0);
    feedback.submit('\u{1F349}'.repeat(700), null);
    const row = JSON.parse(sent[0]?.body ?? '{}') as { message: string };
    expect(Array.from(row.message)).toHaveLength(600);
  });

  it('takes a few a day per device, also after a reload', () => {
    const { feedback, deps, sent, nextDay } = setup();
    for (let i = 0; i < FEEDBACK_PER_DAY; i++) expect(feedback.submit('hi', null)).toBe('sent');
    expect(createFeedback(deps).submit('hi', null)).toBe('limit');
    expect(sent).toHaveLength(FEEDBACK_PER_DAY);
    nextDay();
    expect(feedback.submit('hi', null)).toBe('sent');
  });

  it('is off without statistics settings', () => {
    const { feedback, sent } = setup({ config: { url: '', anonKey: '', table: 't' } });
    expect(feedback.on).toBe(false);
    feedback.submit('hello', null);
    expect(sent).toHaveLength(0);
  });

  it('waits in its own queue until there is a connection', async () => {
    const store = memory();
    let online = false;
    const transport = vi.fn(() => Promise.resolve<SendOutcome>('sent'));
    const queue = createStatsQueue({
      store,
      online: () => online,
      transport,
      key: FEEDBACK_QUEUE_KEY,
    });
    setup({ send: queue.send }).feedback.submit('later', 'not_fun');
    await queue.flush();
    expect(transport).not.toHaveBeenCalled();
    expect(store.getItem(FEEDBACK_QUEUE_KEY)).toContain('later');
    online = true;
    await queue.flush();
    expect(transport).toHaveBeenCalledTimes(1);
    expect(queue.size()).toBe(0);
  });
});
