import { describe, expect, it } from 'vitest';
import { shareGame } from './share';

const refuse = () => Promise.reject(new DOMException('no', 'NotAllowedError'));

describe('share', () => {
  it('uses the share sheet when there is one, and says nothing', async () => {
    const calls: string[] = [];
    const note = await shareGame({
      url: 'https://x/',
      share: (d) => (calls.push(d.url), Promise.resolve()),
      copy: () => Promise.reject(new Error('should not copy')),
    });
    expect(calls).toEqual(['https://x/']);
    expect(note).toBeNull();
  });

  it('copies the link when sharing is refused, and says so', async () => {
    const copied: string[] = [];
    const note = await shareGame({
      url: 'https://x/',
      share: refuse,
      copy: (t) => (copied.push(t), Promise.resolve()),
    });
    expect(copied).toEqual(['https://x/']);
    expect(note).toBe('Link copied');
  });

  it('copies when there is no share sheet; a closed sheet does nothing', async () => {
    let n = 0;
    const copy = () => (n++, Promise.resolve());
    expect(await shareGame({ url: 'u', copy })).toBe('Link copied');
    const closed = () => Promise.reject(new DOMException('x', 'AbortError'));
    expect(await shareGame({ url: 'u', share: closed, copy })).toBeNull();
    expect(n).toBe(1);
  });

  it('stays quiet when nothing works', async () => {
    expect(
      await shareGame({ url: 'u', share: refuse, copy: () => Promise.reject(new Error('x')) }),
    ).toBeNull();
    expect(await shareGame({ url: 'u' })).toBeNull();
  });
});
