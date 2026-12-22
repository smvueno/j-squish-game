import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { launchFor, PRIVATE_LAUNCH } from '../../vite.launch';
import { createFeedback, createStats } from '../stats';
import { parseLaunch } from './launch';

const official = existsSync(PRIVATE_LAUNCH);
const none = '/nowhere/launch.private.json';

describe('the statistics target of a build', () => {
  it.runIf(official)('is on, with a publishable key, when the private settings are there', () => {
    const { stats } = parseLaunch(launchFor());
    expect(stats.url).toMatch(/^https:\/\/[a-z0-9]+\.supabase\.co$/);
    // Only a publishable key may ever be committed: never a secret or service key.
    expect(stats.anonKey.startsWith(['sb', 'publishable', ''].join('_'))).toBe(true);
  });

  it('is off without them, and nothing is sent', () => {
    const { stats } = parseLaunch(launchFor(none));
    expect([stats.url, stats.anonKey]).toEqual(['', '']);
    let sent = 0;
    const deps = {
      config: stats,
      version: '1',
      device: { session: 1, daysSinceFirst: 0 },
      screen: 'small',
      lang: 'en',
      date: () => new Date(0),
      send: () => sent++,
    };
    const game = createStats({
      ...deps,
      now: () => 0,
      player: {
        read: () => {
          throw new Error('nothing is recorded');
        },
        write: () => undefined,
        stars: () => 0,
      },
    });
    game.levelStarted();
    game.levelEnded({ n: 1, gen: 1, result: 'won', stars: 3, drops: 4 });
    game.endlessEnded({ score: 1, biggest: 1, mult: 1, melons: 0 });
    game.tap('share');
    game.sessionEnd();
    const feedback = createFeedback({
      ...deps,
      stats: game,
      installed: () => false,
      place: () => 'home',
      store: null,
    });
    expect(feedback.on).toBe(false);
    feedback.submit('hello there', null);
    expect(sent).toBe(0);
  });
});
