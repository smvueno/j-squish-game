import { describe, expect, it } from 'vitest';
import { emptyDaily, type DailyLog } from '../storage';
import { createDailyFlow } from './daily-flow';

describe('daily flow', () => {
  it('a win is saved and shows as done today', () => {
    let log: DailyLog = emptyDaily();
    const flow = createDailyFlow(
      {
        storage: {
          daily: () => log,
          saveDaily: (next: DailyLog) => {
            log = next;
          },
        } as Parameters<typeof createDailyFlow>[0]['storage'],
      },
      { card: { show: () => undefined }, start: () => undefined },
    );
    expect(flow.view()).toMatchObject({ done: false, streak: 0 });
    flow.won(flow.today(), 500, 2);
    expect(flow.view()).toMatchObject({ done: true, streak: 1, score: 500, stars: 2, total: 1 });
  });
});
