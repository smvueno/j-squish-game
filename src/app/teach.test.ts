import { describe, expect, it } from 'vitest';
import type { Hints } from '../screens';
import { createTeach } from './teach';

function setup(seen: string[] = []) {
  const log: string[] = [];
  const hints: Hints = {
    showPlay: () => log.push('show'),
    hidePlay: () => log.push('hide'),
    flash: (text) => log.push(`flash:${text}`),
    harder: () => 0,
    hideAll: () => log.push('hideAll'),
  };
  const ids = new Set(seen);
  const storage = { seen: (id: string) => ids.has(id), markSeen: (id: string) => void ids.add(id) };
  return {
    teach: createTeach({ hints, storage, lineTop: () => ({ y: 100, right: 300 }) }),
    log,
    ids,
  };
}

describe('one-time hints', () => {
  it('level 1 shows the play hint, the first throw dismisses it and stores it as seen', () => {
    const { teach, log, ids } = setup();
    teach.start('level1');
    expect(log).toContain('show');
    teach.threw();
    expect(log).toContain('hide');
    expect(ids.has('play.level')).toBe(true);
  });

  it('endless has its own hint, and a seen hint never shows again', () => {
    const { teach, log } = setup(['play.level']);
    teach.start('level1');
    expect(log).not.toContain('show');
    teach.start('endless');
    expect(log).toContain('show');
  });

  it('other levels show no play hint', () => {
    const { teach, log } = setup();
    teach.start('other');
    expect(log).not.toContain('show');
  });

  it('leaving the screen does not mark the hint as seen', () => {
    const { teach, ids } = setup();
    teach.start('level1');
    teach.leave();
    teach.threw();
    expect(ids.size).toBe(0);
  });

  it('a decided level takes the hint away, still unseen', () => {
    const { teach, log, ids } = setup();
    teach.start('level1');
    teach.over();
    expect(log.at(-1)).toBe('hide');
    expect(ids.size).toBe(0);
    const n = log.length;
    teach.over();
    expect(log).toHaveLength(n);
  });
});
