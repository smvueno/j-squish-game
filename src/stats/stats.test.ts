import { describe, expect, it } from 'vitest';
import { emptyPlayer, type PlayerLog } from '../storage';
import { claimFlags, periodKeys } from './player';
import { createStats, screenClass, type StatsDeps } from './stats';

function setup(
  config = { url: 'https://x.supabase.co/', anonKey: 'anon', table: 'j_squish_stats' },
  log: PlayerLog = emptyPlayer(),
  startDate = new Date(2026, 11, 21, 10, 0),
) {
  let player = log;
  let date = startDate;
  const sent: { url: string; init: Parameters<StatsDeps['send']>[1] }[] = [];
  let ms = 0;
  const stats = createStats({
    config,
    version: '1.2.3',
    device: { session: 4, daysSinceFirst: 9 },
    screen: 'medium',
    lang: 'en',
    player: {
      read: () => player,
      write: (l) => {
        player = l;
      },
      stars: () => 7,
    },
    date: () => date,
    now: () => ms,
    send: (url, init) => sent.push({ url, init }),
  });
  return {
    stats,
    sent,
    wait: (s: number) => (ms += s * 1000),
    log: () => player,
    setDate: (d: Date) => {
      date = d;
    },
  };
}
interface Row {
  kind: string;
  payload: { level: unknown; endless: unknown; levels: unknown[]; taps: unknown; part: number };
}
const body = (s: { init: { body: string } } | undefined): Row =>
  JSON.parse(s?.init.body ?? '{}') as Row;

const flagsOf = (s: { init: { body: string } } | undefined) => {
  const p = (JSON.parse(s?.init.body ?? '{}') as { payload: Record<string, unknown> }).payload;
  return [p.first_ever, p.first_today, p.first_week, p.first_month];
};
const totalsOf = (s: { init: { body: string } } | undefined) =>
  (JSON.parse(s?.init.body ?? '{}') as { payload: { totals: Record<string, number> } }).payload
    .totals;
const win = (stats: ReturnType<typeof setup>['stats'], n = 1) => {
  stats.levelStarted();
  stats.tick(10);
  stats.levelEnded({ n, gen: 2, result: 'won', stars: 3, drops: 5 });
};

describe('stats', () => {
  it('a daily carries its streak and never counts as a level reached', () => {
    const { stats, sent, log } = setup();
    stats.levelStarted();
    stats.levelEnded({
      n: 150,
      gen: 101,
      result: 'won',
      stars: 2,
      drops: 40,
      daily: { streak: 3 },
    });
    expect(body(sent[0]).payload.level).toMatchObject({ n: 150, daily: { streak: 3 } });
    expect(log().highestLevel).toBe(0);
  });

  it('sends nothing at all while the url or key is empty', () => {
    for (const config of [
      { url: '', anonKey: 'k', table: 't' },
      { url: 'https://x', anonKey: '', table: 't' },
    ]) {
      const { stats, sent } = setup(config);
      stats.levelStarted();
      stats.levelEnded({ n: 1, gen: 2, result: 'won', stars: 3, drops: 9 });
      stats.endlessEnded({ score: 5, biggest: 2, mult: 1, melons: 0 });
      stats.tap('share');
      stats.sessionEnd();
      expect(sent).toEqual([]);
    }
  });

  it('sends one request per finished level, with headers for a plain Supabase insert', () => {
    const { stats, sent, wait } = setup();
    stats.levelStarted();
    stats.power('got');
    stats.power('got');
    stats.power('used');
    stats.tick(42);
    wait(500); // menus and a pause do not count: only ticks do
    stats.levelEnded({ n: 7, gen: 2, result: 'lost', reason: 'overflow', stars: 0, drops: 11 });
    expect(sent).toHaveLength(1);
    const [r] = sent;
    expect(r?.url).toBe('https://x.supabase.co/rest/v1/j_squish_stats');
    expect(r?.init.keepalive).toBe(true);
    expect(r?.init.headers).toMatchObject({
      apikey: 'anon',
      Authorization: 'Bearer anon',
      Prefer: 'return=minimal',
    });
    const row = body(r);
    expect(row).toMatchObject({
      app_version: '1.2.3',
      session_number: 4,
      days_since_first: 9,
      kind: 'result',
    });
    expect(row.payload.level).toEqual({
      n: 7,
      gen: 2,
      result: 'lost',
      reason: 'overflow',
      stars: 0,
      drops: 11,
      seconds: 42,
      powers: { got: 2, used: 1, lost: 0 },
    });
  });

  it('a won level reports its end bonus in the level object', () => {
    const { stats, sent } = setup();
    stats.levelStarted();
    stats.levelEnded({
      n: 3,
      gen: 2,
      result: 'won',
      stars: 2,
      mult: 1.1,
      drops: 90,
      blocks: 12,
      bonus: 74,
    });
    expect(body(sent[0]).payload.level).toMatchObject({ n: 3, mult: 1.1, blocks: 12, bonus: 74 });
  });

  it('a quit level and an endless game are reported once each', () => {
    const { stats, sent } = setup();
    stats.levelStarted();
    stats.tick(5);
    stats.levelQuit({ n: 3, gen: 2, drops: 4 });
    stats.endlessStarted();
    stats.tick(60);
    stats.endlessEnded({ score: 1200, biggest: 6, mult: 4, melons: 5 });
    expect(sent).toHaveLength(2);
    expect(body(sent[0]).payload.level).toMatchObject({ result: 'quit', seconds: 5, stars: 0 });
    expect(body(sent[1]).payload.endless).toEqual({
      score: 1200,
      seconds: 60,
      biggest: 6,
      mult: 4,
      melons: 5,
    });
  });

  it('sends one session summary with all results and taps, and not twice without news', () => {
    const { stats, sent, wait } = setup();
    stats.levelStarted();
    stats.levelEnded({ n: 1, gen: 2, result: 'won', stars: 2, drops: 8 });
    stats.tap('share');
    stats.tap('support');
    wait(90);
    stats.sessionEnd();
    stats.sessionEnd();
    expect(sent).toHaveLength(2);
    const s = body(sent[1]);
    expect(s).toMatchObject({ kind: 'session', session_seconds: 90 });
    expect(s.payload.levels).toHaveLength(1);
    expect(s.payload.taps).toEqual({ share: 1, support: 1, install: 0 });
    expect(s.payload.part).toBe(1);
  });

  it('carries no identifier or personal field', () => {
    const { stats, sent } = setup();
    stats.levelEnded({ n: 1, gen: 2, result: 'won', stars: 1, drops: 1 });
    stats.sessionEnd();
    const keys = JSON.stringify(sent.map(body))
      .match(/"(\w+)":/g)
      ?.map((k) => k.slice(1, -2));
    for (const bad of ['id', 'user', 'name', 'email', 'device', 'uuid', 'ip'])
      expect(keys).not.toContain(bad);
  });

  it('classes screens by width', () => {
    expect([screenClass(320), screenClass(390), screenClass(768)]).toEqual([
      'small',
      'medium',
      'large',
    ]);
  });

  it('level seconds count only the time ticked while the level ran', () => {
    const { stats, sent, wait } = setup();
    stats.tick(30); // no level on: not counted
    stats.levelStarted();
    stats.tick(20);
    wait(300); // paused or in the background: no ticks
    stats.tick(0.4);
    stats.levelEnded({ n: 1, gen: 2, result: 'won', stars: 1, drops: 3 });
    stats.tick(50); // result screen: not counted
    expect(body(sent[0]).payload.level).toMatchObject({ seconds: 20 });
    stats.levelStarted(); // a restart starts from zero
    stats.tick(3);
    stats.levelEnded({ n: 1, gen: 2, result: 'won', stars: 1, drops: 3 });
    expect(body(sent[1]).payload.level).toMatchObject({ seconds: 3 });
  });

  it('flags the first row ever, today, this week and this month exactly once', () => {
    const { stats, sent } = setup();
    win(stats);
    win(stats);
    win(stats);
    expect(sent.map(flagsOf)).toEqual([
      [true, true, true, true],
      [false, false, false, false],
      [false, false, false, false],
    ]);
  });

  it('flags roll over with the local day, ISO week and month', () => {
    const { stats, sent, setDate } = setup(undefined, undefined, new Date(2026, 11, 21, 23, 59));
    win(stats); // Mon 21 Dec 2026, week 52
    setDate(new Date(2026, 11, 22, 0, 1)); // next day, same week
    win(stats);
    setDate(new Date(2026, 11, 28, 9, 0)); // next week, same month
    win(stats);
    setDate(new Date(2027, 0, 1, 9, 0)); // new month and year, still ISO week 53 of 2026
    win(stats);
    setDate(new Date(2027, 0, 4, 9, 0)); // week 1 of 2027
    win(stats);
    expect(sent.map(flagsOf)).toEqual([
      [true, true, true, true],
      [false, true, false, false],
      [false, true, true, false],
      [false, true, false, true],
      [false, true, true, false],
    ]);
  });

  it('decides flags when the row is made, so a queued row keeps them whatever the send order', () => {
    const { stats, sent, setDate } = setup();
    win(stats);
    setDate(new Date(2026, 11, 22, 8, 0));
    win(stats);
    win(stats);
    // Rows may reach the table in any order; each carries its own flag.
    const day = [...sent].reverse().map(flagsOf);
    expect(day.filter((f) => f[1]).length).toBe(2);
    expect(day.filter((f) => f[0]).length).toBe(1);
  });

  it('carries the player totals, including play time of a level still running', () => {
    const { stats, sent } = setup();
    win(stats, 4);
    stats.levelStarted();
    stats.tick(5);
    stats.tap('share');
    stats.sessionEnd();
    expect(totalsOf(sent[0])).toEqual({
      highest_level: 4,
      stars: 7,
      sessions: 4,
      play_seconds: 10,
    });
    expect(totalsOf(sent[1])).toMatchObject({ play_seconds: 15, highest_level: 4 });
    // The five seconds are not counted again when the level ends.
    stats.tick(5);
    stats.levelEnded({ n: 5, gen: 2, result: 'lost', stars: 0, drops: 1 });
    expect(totalsOf(sent[2])).toMatchObject({ play_seconds: 20, highest_level: 5 });
  });

  it('a device that played before is not first_ever but is first of its day', () => {
    const { stats, sent } = setup(undefined, { ...emptyPlayer(), sent: true });
    win(stats);
    expect(flagsOf(sent[0])).toEqual([false, true, true, true]);
  });

  it('session parts hold only what is new, so adding them up never counts a result twice', () => {
    const { stats, sent } = setup();
    win(stats);
    stats.tap('share');
    stats.sessionEnd();
    win(stats);
    stats.sessionEnd();
    const parts = sent.map(body).filter((r) => r.kind === 'session');
    expect(parts.map((r) => r.payload.levels.length)).toEqual([1, 1]);
    expect(parts.map((r) => r.payload.part)).toEqual([1, 2]);
    expect((parts[1]?.payload.taps as { share: number }).share).toBe(0);
  });

  it('period keys use ISO weeks', () => {
    expect(periodKeys(new Date(2027, 0, 1))).toEqual({
      day: '2027-01-01',
      week: '2026-W53',
      month: '2027-01',
    });
    expect(periodKeys(new Date(2026, 11, 21)).week).toBe('2026-W52');
    expect(claimFlags(emptyPlayer(), new Date(2026, 0, 5)).log).toMatchObject({ sent: true });
  });
});
