import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalPower, canonicalTuning, fruitChain } from '../content';
import { createSim, initPhysics, type FieldBody } from '../sim';
import { blast, powerupData, tuneOf, usePowerup } from './index';

beforeAll(initPhysics);

const TOP = fruitChain.length - 1;
const r = (tier: number) => fruitChain[tier]?.radius ?? 0;

/** A fruit of `tier` standing `gap` (world units) from the blast, to its right, at rest. */
function body(tier: number, gap: number, heft = 1): FieldBody {
  return {
    id: 1,
    tier,
    x: r(tier) + gap,
    y: 0,
    vx: 0,
    vy: 0,
    radius: r(tier),
    heft,
    trapped: false,
    gravity: 18,
    halfWidth: 3.2,
    ghost: false,
    ceiling: 100,
  };
}
const push = (b: FieldBody) => {
  const k = blast(0, 0).kick(b, [b], 0);
  return k ? Math.hypot(k.x, k.y) : 0;
};

describe('radish: a real explosion', () => {
  it('is much bigger and harder than the first version (radius 2.2, push 10, cap 10)', () => {
    const t = powerupData.byId.radish.tune;
    expect(t.radius).toBeGreaterThanOrEqual(4.4);
    expect(t.impulse).toBeGreaterThanOrEqual(20);
    expect(t.maxSpeed).toBeGreaterThanOrEqual(20);
  });

  it('reaches the radius from the panel and nothing beyond it', () => {
    const radius = tuneOf('radish', 'radius', canonicalPower);
    expect(push(body(0, radius * 0.95))).toBeGreaterThan(0);
    expect(push(body(0, radius * 1.01))).toBe(0);
    const wide = { ...canonicalPower, 'radish.radius': 2 };
    expect(blast(0, 0, wide).kick(body(0, radius * 1.5), [], 0)).not.toBeNull();
  });

  it('is strongest at the centre and eases off with distance', () => {
    const radius = tuneOf('radish', 'radius', canonicalPower);
    const speeds = [0, 0.25, 0.5, 0.75, 0.95].map((q) => push(body(2, q * radius)));
    for (let i = 1; i < speeds.length; i++)
      expect(speeds[i]).toBeLessThan((speeds[i - 1] ?? 0) - 0.01);
    // At the centre the kick is at least double the first version's best (10).
    expect(speeds[0]).toBeGreaterThan(20);
  });

  it('flings light fruit far and only shoves heavy fruit (weight scaling)', () => {
    const light = push(body(0, 1.5, 0.4));
    const medium = push(body(5, 1.5, 1));
    const heavy = push(body(10, 1.5, 8));
    expect(light).toBeGreaterThan(medium);
    expect(medium).toBeGreaterThan(heavy * 2);
    expect(heavy).toBeGreaterThan(1);
  });

  it('never kicks faster than the speed limit, nor up past the ceiling', () => {
    const max = tuneOf('radish', 'maxSpeed', canonicalPower);
    const strong = { ...canonicalPower, 'radish.impulse': 50 };
    const b = body(0, 0.01, 0.1);
    const k = blast(0, 0, strong).kick(b, [b], 0);
    expect(Math.hypot(k?.x ?? 0, k?.y ?? 0)).toBeLessThanOrEqual(max + 1e-6);
    const low = { ...body(0, 0.4), x: 1, y: 8.9, ceiling: 9.5, gravity: 18 };
    const up = blast(1, 8, strong).kick(low, [low], 0);
    // Rising from 8.9 with the kick must not carry the fruit past 9.5.
    expect((up?.y ?? 0) ** 2 / (2 * 18) + 8.9 - r(0)).toBeLessThanOrEqual(9.5 + 1e-6);
  });

  it('a full jar: nobody leaves the jar, nobody is lost, and the blast alone is not a game over', () => {
    const sim = createSim({ fruits: fruitChain, tuning: canonicalTuning }, 5);
    const { width, gameOver } = {
      width: canonicalTuning.jar.width,
      gameOver: canonicalTuning.gameOver,
    };
    // Pack the jar right up to the line with a mix of sizes.
    const lineY = gameOver?.lineY ?? 7.6;
    // Drop a mix of fruits, one by one, until the pile reaches just under the line.
    const mix = [3, 1, 5, 2, 4, 0, 6, 2, 5, 3, 1, 4];
    const heightOf = () => sim.snapshot().fruits.reduce((m, f) => Math.max(m, f.y + r(f.tier)), 0);
    for (let i = 0; i < 120 && heightOf() < lineY - 1.3; i++) {
      const tier = mix[i % mix.length] ?? 0;
      sim.place(tier, ((i * 7) % 9) * 0.5 - 2, 8.4);
      for (let k = 0; k < 75; k++) sim.step();
    }
    for (let i = 0; i < 240; i++) sim.step();
    sim.events();
    const top = sim.snapshot().fruits.reduce((m, f) => Math.max(m, f.y), 0);
    expect(top).toBeGreaterThan(lineY - 3);
    const before = sim.count();
    expect(before).toBeGreaterThan(15);
    expect(sim.snapshot().over).toBe(false);
    expect(usePowerup('radish', sim, { kind: 'spot', x: 0, y: top - 1 }, TOP)).toBe(true);
    let merges = 0;
    let highest = 0;
    for (let i = 0; i < 900; i++) {
      sim.step();
      for (const e of sim.events()) if (e.type === 'merge') merges++;
      for (const f of sim.snapshot().fruits) {
        highest = Math.max(highest, f.y);
        expect(Math.abs(f.x)).toBeLessThan(width / 2);
        expect(f.y).toBeGreaterThan(0);
      }
    }
    const after = sim.snapshot();
    expect(after.over).toBe(false);
    expect(sim.count()).toBe(before - merges);
    // It really flew: something went well above the rim (jar height 9) ...
    expect(highest).toBeGreaterThan(canonicalTuning.jar.height);
    // ... and came back under the line.
    expect(after.fruits.every((f) => f.y + r(f.tier) < lineY + 0.5)).toBe(true);
  });
});
