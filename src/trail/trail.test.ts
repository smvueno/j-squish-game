import { describe, expect, it } from 'vitest';
import themesJson from '../../data/trail/themes.json';
import trailJson from '../../data/trail/trail.json';
import { genTables } from '../levelgen';
import { t } from '../text';
import {
  bannerOf,
  circleHitsRect,
  coastAt,
  depthAt,
  firstLevelOf,
  isPlayable,
  labelBoxes,
  lastLevel,
  levelsInBand,
  levelsToOpen,
  newRuleAt,
  nodeAt,
  parseTrail,
  sceneryOf,
  segmentPoints,
  terrainOf,
  themeFor,
  trailTables,
  VIEW_HALF,
  worldCount,
  zoneAt,
} from '.';

const LEVELS = 60;
const W = genTables.worldLength;
const worldNodes = (w: number) => Array.from({ length: W }, (_, i) => nodeAt((w - 1) * W + i + 1));

/** Where two path pieces cross (not at their ends), if they do. */
function crossing(a: readonly number[], b: readonly number[]): [number, number] | null {
  for (let i = 0; i + 3 < a.length; i += 2)
    for (let j = 0; j + 3 < b.length; j += 2) {
      const [x1, y1, x2, y2] = [a[i], a[i + 1], a[i + 2], a[i + 3]] as number[] as [
        number,
        number,
        number,
        number,
      ];
      const [x3, y3, x4, y4] = [b[j], b[j + 1], b[j + 2], b[j + 3]] as number[] as [
        number,
        number,
        number,
        number,
      ];
      const d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
      if (d === 0) continue;
      const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d;
      const u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / d;
      if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98)
        return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
    }
  return null;
}

const WORLDS = 2;

describe('trail shape', () => {
  it('has two worlds and ends at level 60', () => {
    expect(worldCount()).toBe(WORLDS);
    expect(lastLevel()).toBe(LEVELS);
    expect(themeFor(1).id).toBe('meadow');
    expect(themeFor(2).id).toBe('beach');
  });

  it('is the same every time: places, path, ground and scenery from the level number alone', () => {
    const fresh = parseTrail(trailJson, themesJson);
    for (const n of [1, 17, 30, 31, 45, 60]) {
      expect(nodeAt(n, fresh)).toEqual(nodeAt(n));
      expect(segmentPoints(n, fresh)).toEqual(segmentPoints(n));
    }
    for (let w = 1; w <= WORLDS; w++) {
      expect(terrainOf(w, fresh)).toEqual(terrainOf(w));
      expect(sceneryOf(w, fresh)).toEqual(sceneryOf(w));
    }
  });

  it('climbs the whole way and stays inside the column', () => {
    let top = 0;
    for (let n = 1; n <= LEVELS; n++) {
      const g = nodeAt(n);
      expect(g.y).toBeGreaterThan(top - 400);
      top = Math.max(top, g.y);
      expect(Math.abs(g.x) + g.size / 2).toBeLessThan(VIEW_HALF);
      const pts = segmentPoints(n);
      for (let i = 0; i < pts.length; i += 2)
        expect(Math.abs(pts[i] as number)).toBeLessThan(VIEW_HALF);
    }
  });

  it('swings across the screen in both worlds, with steep and flat stretches and near and far nodes', () => {
    const rises: number[] = [];
    const scales = new Set<string>();
    for (let w = 1; w <= WORLDS; w++) {
      const nodes = worldNodes(w);
      const xs = nodes.map((g) => g.x);
      expect(Math.max(...xs) - Math.min(...xs), `world ${String(w)} swing`).toBeGreaterThan(150);
      for (let i = 0; i + 5 < W; i++)
        rises.push((nodes[i + 5] as { y: number }).y - (nodes[i] as { y: number }).y);
      for (const g of nodes)
        if (g.kind === 'normal')
          scales.add(g.scale > 1.15 ? 'near' : g.scale < 0.85 ? 'far' : 'mid');
    }
    expect(Math.max(...rises)).toBeGreaterThan(Math.min(...rises) * 1.6);
    expect([...scales].sort()).toEqual(['far', 'mid', 'near']);
  });

  it('keeps every node big enough to tap, and the special ones bigger', () => {
    for (let n = 1; n <= LEVELS; n++) {
      const g = nodeAt(n);
      expect(g.size).toBeGreaterThanOrEqual(trailTables.minNodePx);
      if (n % W === 0) {
        expect(g.kind).toBe('boss');
        expect(g.size).toBeGreaterThan(nodeAt(n - 1).size);
      } else if (n % trailTables.milestone.every === 0) {
        expect(g.kind).toBe('milestone');
        expect(g.size).toBeGreaterThanOrEqual(Math.round(trailTables.nodePx * g.scale * 1.2));
      }
    }
    expect(Math.min(nodeAt(30).size, nodeAt(60).size)).toBeGreaterThan(
      Math.max(nodeAt(10).size, nodeAt(20).size, nodeAt(40).size, nodeAt(50).size),
    );
  });

  it('never lets two nodes touch, or lets the path run under a node that is not its own', () => {
    for (let n = 1; n <= LEVELS; n++) {
      const a = nodeAt(n);
      for (let m = n + 1; m <= LEVELS; m++) {
        const b = nodeAt(m);
        const gap = Math.hypot(a.x - b.x, a.y - b.y) - (a.size + b.size) / 2;
        expect(gap, `levels ${String(n)} and ${String(m)}`).toBeGreaterThan(12);
      }
      for (let m = 1; m <= LEVELS; m++) {
        if (m === n || m + 1 === n) continue;
        const pts = segmentPoints(m);
        for (let i = 0; i < pts.length; i += 2)
          expect(
            Math.hypot((pts[i] as number) - a.x, (pts[i + 1] as number) - a.y),
            `path ${String(m)} near level ${String(n)}`,
          ).toBeGreaterThan(a.size / 2 + nodeAt(m).road / 2);
      }
    }
  });

  it('keeps the levels in order along the drawn path', () => {
    for (let n = 1; n < LEVELS; n++) {
      const pts = segmentPoints(n);
      const a = nodeAt(n);
      const b = nodeAt(n + 1);
      // The piece of path starts on its level, ends on the next, and has no jumps in between.
      expect([pts[0], pts[1]]).toEqual([a.x, a.y]);
      expect([pts[pts.length - 2], pts[pts.length - 1]]).toEqual([b.x, b.y]);
      if (n % W !== 0)
        for (let i = 2; i < pts.length; i += 2)
          expect(
            Math.hypot(
              (pts[i] as number) - (pts[i - 2] as number),
              (pts[i + 1] as number) - (pts[i - 1] as number),
            ),
          ).toBeLessThan(40);
      if (n % W === 0) expect(b.y).toBeGreaterThan(a.y + 150);
      else expect(b.y).toBeGreaterThan(a.y - 160);
      // No other piece of path crosses this one: the way is never in doubt.
      for (let m = n + 2; m < LEVELS; m++)
        expect(crossing(pts, segmentPoints(m)), `${String(n)} and ${String(m)}`).toBeNull();
    }
  });
});

describe('the end of the trail', () => {
  it('has nothing playable past level 60', () => {
    expect(() => nodeAt(LEVELS + 1)).toThrow();
    expect(isPlayable(LEVELS, LEVELS, false)).toBe(true);
    expect(isPlayable(LEVELS + 1, LEVELS + 5, false)).toBe(false);
    expect(isPlayable(LEVELS + 1, 1, true)).toBe(false);
    expect(isPlayable(12, 11, false)).toBe(false);
    expect(levelsInBand(0, 1e6).last).toBe(LEVELS);
  });

  it('runs the path on past the last boss, through the "coming soon" sign', () => {
    const boss = nodeAt(LEVELS);
    const tail = segmentPoints(LEVELS);
    expect(tail[1]).toBe(boss.y);
    const sign = bannerOf(WORLDS + 1);
    expect(sign.y).toBeGreaterThan(boss.y + boss.size / 2 + 60);
    // The path ends at the sign's post and nothing walkable goes on past the sign.
    const end = tail[tail.length - 1] as number;
    expect(end).toBeLessThan(sign.y);
    expect(end).toBeGreaterThan(sign.y - 100);
    expect(Math.max(...tail.filter((_, i) => i % 2 === 1))).toBe(end);
  });
});

describe('locked levels', () => {
  it('say how many levels are left to clear, in plain words', () => {
    expect(levelsToOpen(9, 5)).toBe(4);
    expect(levelsToOpen(6, 5)).toBe(1);
    expect(levelsToOpen(5, 5)).toBe(0);
    expect(t('trail.locked', { n: levelsToOpen(9, 5) })).toBe(
      'Clear 4 more levels to play this one',
    );
    expect(t('trail.lockedOne')).toBe('Clear 1 more level to play this one');
  });
});

describe('world gates', () => {
  it('have a gap of their own: no node or label in the box, the path passes through at the middle', () => {
    for (let w = 1; w <= WORLDS + 1; w++) {
      const box = bannerOf(w);
      const wide = { ...box, w: box.w + 24, h: box.h + 24 };
      for (let n = 1; n <= LEVELS; n++) {
        const g = nodeAt(n);
        expect(circleHitsRect(g.x, g.y, g.size / 2, wide), `node ${String(n)}`).toBe(false);
        for (const b of labelBoxes(n)) expect(circleHitsRect(b.x, b.y, 1, wide)).toBe(false);
      }
      if (w > 1) {
        const pts = segmentPoints(firstLevelOf(w) - 1);
        for (let i = 0; i < pts.length; i += 2) expect(pts[i]).toBe(0);
      }
    }
  });

  it('sit between the last level of a world and the first of the next', () => {
    const box = bannerOf(2);
    expect(box.y).toBeGreaterThan(nodeAt(W).y);
    expect(box.y).toBeLessThan(nodeAt(W + 1).y);
  });
});

describe('ground and water', () => {
  it('gives the meadow streams and a pond, the beach a sea with inlets, as planned', () => {
    for (let w = 1; w <= WORLDS; w++) {
      const plan = themeFor(w).water;
      const tr = terrainOf(w);
      expect(tr.bands.filter((b) => !b.inlet)).toHaveLength(plan.streams);
      expect(tr.bands.filter((b) => b.inlet)).toHaveLength(plan.inlets);
      expect(tr.pond !== null).toBe(plan.pond);
      expect(tr.sea !== null).toBe(plan.sea !== null);
    }
  });

  it('keeps the sea on screen along the whole beach', () => {
    const tr = terrainOf(2);
    const sea = tr.sea;
    if (!sea) throw new Error('no sea');
    for (let n = firstLevelOf(2); n <= LEVELS; n++)
      expect(coastAt(sea, nodeAt(n).y), `level ${String(n)}`).toBeLessThan(VIEW_HALF - 30);
  });

  it('keeps every node on dry land, and the path crosses every stream and inlet', () => {
    for (let w = 1; w <= WORLDS; w++) {
      const tr = terrainOf(w);
      for (const g of worldNodes(w))
        expect(depthAt(tr, g.x, g.y), `level ${String(g.n)}`).toBeLessThan(-g.size / 2);
      for (const b of tr.bands) {
        const solo = { ...tr, sea: null, pond: null, bands: [b] };
        let wet = 0;
        for (let i = 0; i < tr.path.length; i += 2)
          if (depthAt(solo, tr.path[i] as number, tr.path[i + 1] as number) > 0) wet++;
        expect(wet).toBeGreaterThan(0);
      }
    }
  });
});

describe('scenery', () => {
  it('stays off the path, the nodes, their labels, the gates and each other', () => {
    for (let w = 1; w <= WORLDS; w++) {
      const list = sceneryOf(w);
      // Enough to feel like a place, few enough that the path and the nodes stay the stars.
      const pieces = list.filter((s) => !s.mark).length;
      expect(pieces).toBeGreaterThan(40);
      expect(pieces).toBeLessThan(100);
      for (const [i, s] of list.entries()) {
        expect(Math.abs(s.x) + s.r).toBeLessThanOrEqual(VIEW_HALF);
        for (let m = 1; m <= LEVELS; m++) {
          const g = nodeAt(m);
          expect(Math.hypot(g.x - s.x, g.y - s.y)).toBeGreaterThan(g.size / 2 + s.r);
          for (const b of labelBoxes(m)) expect(circleHitsRect(s.x, s.y, s.r, b)).toBe(false);
          const pts = segmentPoints(m);
          for (let k = 0; k < pts.length; k += 2)
            expect(
              Math.hypot((pts[k] as number) - s.x, (pts[k + 1] as number) - s.y),
            ).toBeGreaterThan(s.r + g.road / 2);
        }
        for (let v = 1; v <= WORLDS + 1; v++)
          expect(circleHitsRect(s.x, s.y, s.r, bannerOf(v))).toBe(false);
        for (const o of list.slice(i + 1))
          expect(Math.hypot(o.x - s.x, o.y - s.y), `${s.key} ${o.key}`).toBeGreaterThan(o.r + s.r);
      }
    }
  });

  it('stands where it belongs: land pieces on land, water pieces on water, shore pieces at the edge', () => {
    for (let w = 1; w <= WORLDS; w++) {
      const tr = terrainOf(w);
      const theme = themeFor(w);
      for (const s of sceneryOf(w)) {
        const zone = zoneAt(tr, s.x, s.y, s.r);
        if (s.mark) {
          expect(zone, s.key).toBe(s.kind === 'wave' ? 'water' : 'land');
          continue;
        }
        const def =
          theme.scenery.items[s.kind] ?? theme.scenery.landmarks.find((l) => l.kind === s.kind);
        if (!def) throw new Error(`${s.kind} is not of world ${String(w)}`);
        if (def.on === 'water') expect(zone, s.key).toBe('water');
        else if (def.on === 'shore') expect(zone, s.key).toBe('shore');
        else expect(['land', 'shore'], s.key).toContain(zone);
      }
    }
  });

  it('has every landmark of each world, and each world draws from its own set', () => {
    const sets: string[] = [];
    for (let w = 1; w <= WORLDS; w++) {
      const kinds = new Set(sceneryOf(w).map((s) => s.kind));
      for (const lm of themeFor(w).scenery.landmarks) expect(kinds).toContain(lm.kind);
      sets.push(
        [...kinds]
          .filter((k) => k !== 'wave')
          .sort()
          .join(),
      );
      expect(kinds.size).toBeGreaterThan(7);
    }
    expect(sets[0]).not.toEqual(sets[1]);
  });
});

describe('the rest of the trail data', () => {
  it('asks for a handful of levels per screen', () => {
    for (const base of [0, 2_000, 4_000]) {
      const { first, last } = levelsInBand(base, base + 900);
      expect(last - first).toBeLessThan(40);
      expect(first).toBeGreaterThanOrEqual(1);
    }
    expect(levelsInBand(0, 500).first).toBe(1);
  });

  it('finds where worlds start and where rules appear', () => {
    expect(firstLevelOf(1)).toBe(1);
    expect(firstLevelOf(2)).toBe(W + 1);
    expect(newRuleAt(11)).toBe('trapped');
    expect(newRuleAt(12)).toBeNull();
  });

  it('rejects broken data', () => {
    expect(() => parseTrail({}, themesJson)).toThrow();
    expect(() => parseTrail({ ...trailJson, nodePx: 40 }, themesJson)).toThrow(/tap target/);
    expect(() => parseTrail(trailJson, { ...themesJson, worlds: [] })).toThrow();
    const bad = structuredClone(themesJson);
    const first = bad.worlds[0];
    if (first) first.water.at = [0.95];
    expect(() => parseTrail(trailJson, bad)).toThrow(/water/);
  });
});

describe('world backdrops', () => {
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (c[0] as number) + 0.7152 * (c[1] as number) + 0.0722 * (c[2] as number);
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };

  it('stay dark enough for the cream text and the fruit, as the old purple was', () => {
    for (let w = 1; w <= WORLDS; w++) {
      const p = themeFor(w).palette;
      expect(contrast('#fff8e6', p.backdrop)).toBeGreaterThan(12);
      expect(contrast('#fff8e6', p.jar)).toBeGreaterThan(9);
      // Not lighter than the purple jar it replaces.
      expect(lum(p.backdrop)).toBeLessThan(0.03);
      expect(lum(p.jar)).toBeLessThan(0.06);
    }
  });
});
