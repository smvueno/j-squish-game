import { describe, expect, it } from 'vitest';
import { createStorage } from './storage';

function fakeBackend(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set('j-squish.best', initial);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}

const broken = {
  getItem: (): string => {
    throw new Error('denied');
  },
  setItem: (): void => {
    throw new Error('denied');
  },
};

describe('storage', () => {
  it('saves a new best and reads it back next visit', () => {
    const backend = fakeBackend();
    createStorage(backend).saveBest(120);
    expect(createStorage(backend).best()).toBe(120);
  });

  it('keeps the higher score', () => {
    const backend = fakeBackend('300');
    const s = createStorage(backend);
    s.saveBest(100);
    expect(s.best()).toBe(300);
  });

  it.each(['abc', '-5', '1.5', ''])('ignores a damaged value %j', (junk) => {
    expect(createStorage(fakeBackend(junk)).best()).toBe(0);
  });

  it('still tracks the best for this visit when storage throws', () => {
    const s = createStorage(broken);
    expect(s.best()).toBe(0);
    s.saveBest(50);
    expect(s.best()).toBe(50);
  });

  it('works with no storage at all', () => {
    const s = createStorage(null);
    s.saveBest(7);
    expect(s.best()).toBe(7);
  });

  it('has sound on by default and remembers mute for the next visit', () => {
    const backend = fakeBackend();
    expect(createStorage(backend).muted()).toBe(false);
    createStorage(backend).saveMuted(true);
    expect(createStorage(backend).muted()).toBe(true);
    createStorage(backend).saveMuted(false);
    expect(createStorage(backend).muted()).toBe(false);
  });

  it('keeps mute for this visit when storage throws', () => {
    const s = createStorage(broken);
    s.saveMuted(true);
    expect(s.muted()).toBe(true);
  });

  it('keeps the tuning settings text, in memory when storage refuses', () => {
    const data = new Map<string, string>();
    const backend = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const a = createStorage(backend);
    expect(a.settings()).toBeNull();
    a.saveSettings('{"volMaster":0.5}');
    expect(createStorage(backend).settings()).toBe('{"volMaster":0.5}');
    const broken = createStorage({
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    });
    broken.saveSettings('{}');
    expect(broken.settings()).toBe('{}');
  });

  it('keeps the level progress text, in memory when storage refuses', () => {
    const data = new Map<string, string>();
    const backend = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    expect(createStorage(backend).progress()).toBeNull();
    createStorage(backend).saveProgress('{"results":{}}');
    expect(createStorage(backend).progress()).toBe('{"results":{}}');
    const broken = createStorage(null);
    broken.saveProgress('{"results":{}}');
    expect(broken.progress()).toBe('{"results":{}}');
  });

  it('remembers which one-time hints were seen, in memory when storage refuses', () => {
    const data = new Map<string, string>();
    const backend = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const first = createStorage(backend);
    expect(first.seen('play')).toBe(false);
    first.markSeen('play');
    expect(createStorage(backend).seen('play')).toBe(true);
    expect(createStorage(backend).seen('combo')).toBe(false);
    const broken = createStorage(null);
    broken.markSeen('play');
    expect(broken.seen('play')).toBe(true);
  });
});
