/**
 * Every save shape that has existed, as the raw text found in localStorage. Add a fixture for each
 * new shape (see MAP.md); save.test.ts loads them all.
 */
export type Stored = Record<string, string>;

/** Milestone 1 (commit a4b70a2): only the endless high score. */
export const shape0Best: Stored = { 'j-squish.best': '1450' };

/** Added mute (bac5640). */
export const shape0Muted: Stored = { 'j-squish.best': '300', 'j-squish.muted': '1' };

/** Added tuning settings (5516e3d) and level progress (0dac063), then one-time hints (651a21c). */
export const shape0Full: Stored = {
  'j-squish.best': '5200',
  'j-squish.muted': '0',
  'j-squish.settings': '{"v":3,"volMaster":0.5}',
  'j-squish.progress': JSON.stringify({
    results: {
      '1': { cleared: true, stars: 3, bestScore: 900, bestDrops: 12, tries: 2 },
      '2': { cleared: true, stars: 1, bestScore: 400, bestDrops: null, tries: 1 },
    },
  }),
  'j-squish.seen': '["play","combo"]',
};

/** Schema 1: the single versioned document (before the player log for the statistics). */
export const shape1: Stored = {
  'j-squish.save': JSON.stringify({
    schema: 1,
    best: 5200,
    muted: true,
    vibration: false,
    calm: true,
    devMode: false,
    settings: '{"v":3,"volMaster":0.5}',
    progress: {
      results: {
        '1': { cleared: true, stars: 3, bestScore: 900, bestDrops: 12, tries: 2, gen: 2 },
      },
    },
    seen: ['play'],
  }),
};

/** Schema 2: the player log for the statistics (before the daily challenge). */
export const shape2: Stored = {
  'j-squish.save': JSON.stringify({
    schema: 2,
    best: 6100,
    progress: {
      results: {
        '1': { cleared: true, stars: 2, bestScore: 700, bestDrops: 14, tries: 1, gen: 2 },
      },
    },
    seen: ['play'],
    sessions: 4,
    firstDay: 20440,
    player: { sent: true, day: '2026-12-20', highestLevel: 1, playSeconds: 300 },
  }),
};
