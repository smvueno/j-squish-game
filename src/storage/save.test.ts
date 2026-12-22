import { describe, expect, it } from 'vitest';
import { shape0Best, shape0Full, shape0Muted, shape1, shape2, type Stored } from './fixtures';
import { BACKUP_KEY, BROKEN_KEY, SAVE_KEY, SCHEMA, emptyDaily, emptyPlayer } from './save';
import { createStorage } from './storage';

function backend(initial: Stored = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const savedDoc = (b: ReturnType<typeof backend>) =>
  JSON.parse(b.data.get(SAVE_KEY) ?? 'null') as Record<string, unknown>;

describe('save format', () => {
  it('loads the first shape: only a high score', () => {
    const b = backend(shape0Best);
    const s = createStorage(b);
    expect(s.best()).toBe(1450);
    expect(s.muted()).toBe(false);
    expect(s.vibration()).toBe(true);
    expect(savedDoc(b).schema).toBe(SCHEMA);
  });

  it('loads the shape with mute', () => {
    const s = createStorage(backend(shape0Muted));
    expect(s.best()).toBe(300);
    expect(s.muted()).toBe(true);
  });

  it('loads the full old shape and gives each result its generator version', () => {
    const b = backend(shape0Full);
    const s = createStorage(b);
    expect(s.best()).toBe(5200);
    expect(s.settings()).toBe('{"v":3,"volMaster":0.5}');
    expect(s.seen('combo')).toBe(true);
    expect(s.seen('other')).toBe(false);
    const progress = JSON.parse(s.progress() ?? 'null') as {
      results: Record<string, Record<string, unknown>>;
    };
    expect(progress.results['1']).toMatchObject({ stars: 3, bestScore: 900, gen: 2 });
    expect(progress.results['2']).toMatchObject({ cleared: true, bestDrops: null, gen: 2 });
  });

  it('keeps a backup of the old save before migrating, and reads the new one next time', () => {
    const b = backend(shape0Full);
    createStorage(b);
    const backup = JSON.parse(b.data.get(BACKUP_KEY) ?? 'null') as { schema: number };
    expect(backup.schema).toBe(0);
    expect(b.data.get('j-squish.best')).toBe('5200'); // the old keys are left alone
    expect(createStorage(b).best()).toBe(5200);
  });

  it('loads the current shape', () => {
    const s = createStorage(backend(shape1));
    expect(s.muted()).toBe(true);
    expect(s.vibration()).toBe(false);
    expect(s.calm()).toBe(true);
    expect(s.seen('play')).toBe(true);
  });

  it('round trips every value without loss', () => {
    const b = backend();
    const a = createStorage(b);
    a.saveBest(777);
    a.saveMuted(true);
    a.saveVibration(false);
    a.saveCalm(true);
    a.saveDevMode(true);
    a.saveSettings('{"v":3}');
    a.saveProgress(
      '{"results":{"4":{"cleared":true,"stars":2,"bestScore":5,"bestDrops":3,"tries":1,"gen":2}}}',
    );
    a.markSeen('x');
    const before = b.data.get(SAVE_KEY);
    const c = createStorage(b);
    expect([c.best(), c.muted(), c.vibration(), c.calm(), c.devMode()]).toEqual([
      777,
      true,
      false,
      true,
      true,
    ]);
    expect(c.settings()).toBe('{"v":3}');
    expect(c.progress()).toBe(a.progress());
    expect(c.seen('x')).toBe(true);
    c.saveBest(777);
    expect(b.data.get(SAVE_KEY)).toBe(before);
  });

  it.each(['not json', '[1,2]', '{"schema":"one"}', '{"best":5}', 'null', '{"schema":-1}'])(
    'does not crash on a broken save %j, and keeps it under a backup key',
    (junk) => {
      const b = backend({ [SAVE_KEY]: junk });
      const s = createStorage(b);
      expect(s.best()).toBe(0);
      expect(s.muted()).toBe(false);
      expect(b.data.get(BROKEN_KEY)).toBe(junk);
    },
  );

  it('repairs single wrong fields without losing the rest', () => {
    const b = backend({ [SAVE_KEY]: '{"schema":1,"best":"x","muted":true,"seen":[1,"a"]}' });
    const s = createStorage(b);
    expect(s.best()).toBe(0);
    expect(s.muted()).toBe(true);
    expect(s.seen('a')).toBe(true);
  });

  it('a save from a newer game version is read as far as possible and kept as a backup', () => {
    const text = '{"schema":99,"best":42,"future":true}';
    const b = backend({ [SAVE_KEY]: text });
    expect(createStorage(b).best()).toBe(42);
    expect(b.data.get(BROKEN_KEY)).toBe(text);
  });

  it('counts visits and the days since the first one', () => {
    const b = backend();
    expect(createStorage(b).visit(100)).toEqual({ session: 1, daysSinceFirst: 0 });
    expect(createStorage(b).visit(103)).toEqual({ session: 2, daysSinceFirst: 3 });
  });

  it('resetAll clears saved data and backups but keeps developer mode', () => {
    const b = backend(shape0Full);
    const s = createStorage(b);
    s.saveDevMode(true);
    s.resetAll();
    expect(s.best()).toBe(0);
    expect(s.progress()).toBeNull();
    expect(s.seen('combo')).toBe(false);
    expect(s.devMode()).toBe(true);
    expect(b.data.has(BACKUP_KEY)).toBe(false);
    expect(b.data.has('j-squish.best')).toBe(false);
    expect(createStorage(b).best()).toBe(0);
  });

  it('migrates a schema 1 save: a player who has played is not new, and keeps their highest level', () => {
    const b = backend({
      [SAVE_KEY]: JSON.stringify({
        schema: 1,
        best: 0,
        sessions: 3,
        progress: { results: { '2': { stars: 3 }, '9': { stars: 2 } } },
      }),
    });
    const s = createStorage(b);
    expect(s.player()).toEqual({
      sent: true,
      day: '',
      week: '',
      month: '',
      highestLevel: 9,
      playSeconds: 0,
    });
    expect(s.totalStars()).toBe(5);
    expect(JSON.parse(b.data.get(SAVE_KEY) ?? '{}')).toMatchObject({ schema: SCHEMA });
  });

  it('migrates an empty schema 1 save to a new player, and the old shapes too', () => {
    expect(createStorage(backend({ [SAVE_KEY]: '{"schema":1}' })).player().sent).toBe(false);
    expect(createStorage(backend(shape1)).player().sent).toBe(true);
    expect(createStorage(backend(shape0Best)).player().sent).toBe(true);
    expect(createStorage(backend()).player()).toEqual(emptyPlayer());
  });

  it('keeps the player log between visits, repairs a broken one, and resetAll starts a new player', () => {
    const b = backend();
    const log = {
      sent: true,
      day: '2026-12-21',
      week: '2026-W52',
      month: '2026-12',
      highestLevel: 3,
      playSeconds: 61.5,
    };
    createStorage(b).savePlayer(log);
    const s = createStorage(b);
    expect(s.player()).toEqual(log);
    s.resetAll();
    expect(s.player()).toEqual(emptyPlayer());
    expect(createStorage(b).player()).toEqual(emptyPlayer());
    const bad = backend({
      [SAVE_KEY]: '{"schema":3,"player":{"sent":"yes","day":5,"highestLevel":-2}}',
    });
    expect(createStorage(bad).player()).toEqual(emptyPlayer());
  });
});

describe('daily challenge save', () => {
  it('a schema 2 save keeps everything and starts with no daily', () => {
    const b = backend(shape2);
    const s = createStorage(b);
    expect(s.best()).toBe(6100);
    expect(s.player().highestLevel).toBe(1);
    expect(s.daily()).toEqual(emptyDaily());
    expect(savedDoc(b).schema).toBe(SCHEMA);
  });

  it('keeps the daily across reloads and drops junk in it', () => {
    const b = backend(shape2);
    const log = { ...emptyDaily(), day: 20443, streak: 2, best: 5, total: 9, score: 800, stars: 2 };
    createStorage(b).saveDaily(log);
    expect(createStorage(b).daily()).toEqual(log);
    const junk = backend({ [SAVE_KEY]: '{"schema":3,"daily":{"day":"x","streak":-4,"best":3}}' });
    expect(createStorage(junk).daily()).toEqual({ ...emptyDaily(), best: 3 });
  });
});
