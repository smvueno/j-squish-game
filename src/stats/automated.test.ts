import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchTransport, isAutomated } from './queue';

const init = { method: 'POST', headers: {}, body: '{}', keepalive: true } as const;
const DB = 'https://example.supabase.co';
const PHONE =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/141.0 Mobile Safari/537.36';

afterEach(() => vi.unstubAllGlobals());

describe('statistics from tools and tests', () => {
  it('a driven or headless browser sends nothing, a real phone sends', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 201 })));
    vi.stubGlobal('fetch', fetch);
    for (const nav of [
      { webdriver: true, userAgent: PHONE },
      { webdriver: false, userAgent: PHONE.replace('Chrome/', 'HeadlessChrome/') },
    ]) {
      vi.stubGlobal('navigator', nav);
      await fetchTransport()(DB, init);
    }
    expect(fetch).not.toHaveBeenCalled();
    vi.stubGlobal('navigator', { webdriver: false, userAgent: PHONE });
    expect(await fetchTransport()(DB, init)).toBe('sent');
    expect(fetch).toHaveBeenCalledOnce();
    expect(isAutomated(undefined)).toBe(false);
  });

  it('a unit test cannot reach the database', async () => {
    await expect(fetch(`${DB}/rest/v1/x`)).rejects.toThrow('tried to reach');
  });

  it('every tool that opens the game blocks the database first', () => {
    const tools = readdirSync('tools').filter((f) => f.endsWith('.mjs'));
    const opening = tools.filter((f) => readFileSync(`tools/${f}`, 'utf8').includes('dist-single'));
    const players = opening.filter((f) => readFileSync(`tools/${f}`, 'utf8').includes('goto('));
    expect(players.sort()).toEqual(['site-shots.mjs', 'site-video.mjs', 'sizes.mjs', 'smoke.mjs']);
    for (const f of players)
      expect(readFileSync(`tools/${f}`, 'utf8'), f).toContain('await blockStats(');
  });

  it('only the guarded transport sends to the network', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
    );
    const senders = files.filter((f) =>
      /\bfetch\(url|sendBeacon|XMLHttpRequest|new WebSocket/.test(readFileSync(`src/${f}`, 'utf8')),
    );
    expect(senders).toEqual(['stats/queue.ts']);
  });
});
