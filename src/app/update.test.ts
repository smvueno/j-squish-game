import { describe, expect, it } from 'vitest';
import {
  BAR_MIN_MS,
  createOfflineStatus,
  createSmoothProgress,
  createUpdater,
  inPlayFlow,
  markUpdated,
  shouldShowUpdated,
  takeResume,
  type Flow,
  type Resume,
} from './update';
import { createStorage } from '../storage';
import { createProgressStore } from './progress-store';
import { saveResult } from './result-save';

const fakeSession = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

/** An updater on a screen the test moves around, recording where each switch resumes. */
function rig(start: Partial<Flow> = {}) {
  const flow: Flow = { screen: 'home', resultOpen: false, onTheWay: false, ...start };
  const applied: Resume[] = [];
  const u = createUpdater({
    busy: () => inPlayFlow(flow),
    here: () => ({ to: flow.screen === 'trail' ? 'trail' : 'home' }),
    apply: (to) => applied.push(to),
  });
  return { flow, applied, u };
}

describe('when an update may switch', () => {
  it('never during play, the finish sequence or the result card', () => {
    const { flow, applied, u } = rig({ screen: 'play' });
    u.setReady(); // during play
    u.poll(); // the finish sequence: still the play screen, the level decided
    flow.resultOpen = true;
    u.poll(); // the result card
    expect(applied).toEqual([]);
  });

  it('switches on the result button press, going where the button leads', () => {
    const { applied, u } = rig({ screen: 'play', resultOpen: true });
    let went = 0;
    u.setReady();
    u.leave({ to: 'next', n: 4 }, () => went++);
    u.leave({ to: 'trail' }, () => went++); // a second tap while the page reloads
    u.poll();
    expect(applied).toEqual([{ to: 'next', n: 4 }]);
    expect(went).toBe(0);
  });

  it('a button press without an update just goes there', () => {
    const { applied, u } = rig({ screen: 'play', resultOpen: true });
    let went = 0;
    u.leave({ to: 'endless' }, () => went++);
    expect(went).toBe(1);
    expect(applied).toEqual([]);
  });

  it('stays out of the trip to the next level', () => {
    const { flow, applied, u } = rig({ screen: 'trail', onTheWay: true });
    u.setReady();
    expect(applied).toEqual([]);
    flow.onTheWay = false;
    flow.screen = 'home';
    u.poll();
    expect(applied).toEqual([{ to: 'home' }]);
  });

  it('holds on the finale card, also when opened from the trail', () => {
    expect(inPlayFlow({ screen: 'trail', resultOpen: true, onTheWay: false })).toBe(true);
  });

  it('applies at once, and only once, when it arrives between games', () => {
    const { applied, u } = rig({ screen: 'trail' });
    u.setReady();
    u.setReady();
    u.poll();
    expect(applied).toEqual([{ to: 'trail' }]);
  });

  it('keeps the saved result across the switch', () => {
    const disk = fakeSession();
    const session = fakeSession();
    const store = createProgressStore(createStorage(disk));
    const u = createUpdater({
      busy: () => true,
      here: () => ({ to: 'home' }),
      apply: (to) => {
        markUpdated(session, to);
      },
    });
    u.setReady();
    saveResult(
      store,
      1,
      { testRun: () => false },
      { won: true, stars: 3, score: 900, drops: 20, gen: 2 },
    );
    u.leave({ to: 'next', n: 2 }, () => undefined);
    // The new version's page load.
    expect(takeResume(session)).toEqual({ to: 'next', n: 2 });
    const after = createProgressStore(createStorage(disk));
    expect(after.record(1)?.stars).toBe(3);
    expect(after.next()).toBe(2);
  });
});

describe('resume after an update', () => {
  it('reads the destination once', () => {
    const s = fakeSession();
    markUpdated(s, { to: 'level', n: 7, jumped: true });
    expect(takeResume(s)).toEqual({ to: 'level', n: 7, jumped: true });
    expect(takeResume(s)).toBeNull();
  });

  it('goes home after an older version that stored only a flag, and survives a refusing store', () => {
    const s = fakeSession();
    s.setItem('j-squish.updated', '1');
    expect(takeResume(s)).toEqual({ to: 'home' });
    const no = () => {
      throw new Error('no');
    };
    expect(takeResume({ getItem: no, removeItem: no })).toBeNull();
    expect(() => {
      markUpdated({ setItem: no }, { to: 'home' });
    }).not.toThrow();
  });
});

describe('offline status', () => {
  it('goes from preparing to ready once and tells listeners', () => {
    const s = createOfflineStatus('preparing');
    let told = 0;
    s.subscribe(() => told++);
    expect(s.get()).toBe('preparing');
    s.setReady();
    s.setReady();
    expect(s.get()).toBe('ready');
    expect(told).toBe(1);
  });

  it('stays none where there is no offline copy', () => {
    const s = createOfflineStatus('none');
    s.setReady();
    expect(s.get()).toBe('none');
  });
});

describe('update bar progress', () => {
  it('takes the minimum time even when the download is instant', () => {
    const p = createSmoothProgress();
    p.setFinished();
    expect(p.at(BAR_MIN_MS / 2)).toBeLessThan(0.6);
    expect(p.done()).toBe(false);
    expect(p.at(BAR_MIN_MS)).toBe(1);
    expect(p.done()).toBe(true);
  });

  it('never gets ahead of the real download or finishes before it', () => {
    const p = createSmoothProgress();
    p.setReal(0.3);
    expect(p.at(BAR_MIN_MS * 5)).toBeCloseTo(0.3);
    p.setReal(1);
    expect(p.at(BAR_MIN_MS * 6)).toBeLessThan(1);
    expect(p.done()).toBe(false);
    p.setFinished();
    expect(p.at(BAR_MIN_MS * 6)).toBe(1);
  });

  it('never goes backwards and eases', () => {
    const p = createSmoothProgress();
    p.setFinished();
    let last = 0;
    for (let ms = 0; ms <= BAR_MIN_MS; ms += 100) {
      const v = p.at(ms);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
    expect(p.at(0)).toBe(last);
  });
});

describe('updated notice', () => {
  const none = () => false;
  it('shows once per version, only after an update', () => {
    const seen = new Set<string>();
    const has = (id: string) => seen.has(id);
    expect(shouldShowUpdated({ fromUpdate: false, version: '0.4.0' }, has)).toBe(false);
    expect(shouldShowUpdated({ fromUpdate: true, version: '0.4.0' }, has)).toBe(true);
    seen.add('updated-0.4.0');
    expect(shouldShowUpdated({ fromUpdate: true, version: '0.4.0' }, has)).toBe(false);
    expect(shouldShowUpdated({ fromUpdate: true, version: '0.5.0' }, has)).toBe(true);
  });

  it('is not shown in a dev build', () => {
    expect(shouldShowUpdated({ fromUpdate: true, version: 'dev' }, none)).toBe(false);
  });
});
