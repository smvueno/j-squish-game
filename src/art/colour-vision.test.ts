import { describe, expect, it } from 'vitest';
import cast from '../../data/art/cast.json';
import { apart, simulate, simulateSvg, TOO_CLOSE } from '../../tools/colour-vision.mjs';
import { fruitChain } from '../content';

/**
 * No two fruits may come closer than this for a red-green colour-blind player. TOO_CLOSE (12) is the
 * comfortable distance, but eleven fruits only reach it with muddy colours, so this is the hard floor.
 */
const FLOOR = 8;

// Owner chose this apple green; the apple is told apart by its silhouette.
const EXCEPTIONS: Record<'deutan' | 'protan', Record<string, number>> = {
  deutan: { 'cherry + apple': 6.4, 'orange + apple': 6.7, 'apple + watermelon': 6.7 },
  protan: { 'orange + apple': 7.2, 'apple + pineapple': 7.9, 'apple + watermelon': 6.9 },
};

/** The main colour a fruit is drawn in, from the art itself. */
function drawn(id: string): string {
  const base = (cast.fruits as Record<string, { base: string }>)[id]?.base ?? '';
  const fill = /-body">.*?fill="(#[0-9a-f]{6})"/is.exec(base)?.[1];
  if (!fill) throw new Error(`no body colour in the art of ${id}`);
  return fill;
}

describe('fruit colours for red-green colour-blind players', () => {
  it('simulates the loss of red against green', () => {
    const normal = apart('#c04040', '#6a8a30', 'normal').dist;
    expect(apart('#c04040', '#6a8a30', 'deutan').dist).toBeLessThan(normal / 2);
    expect(apart('#808080', '#808080', 'protan').dist).toBe(0);
  });

  it('gives the colour that viewer sees, as hex', () => {
    expect(simulate('#e8384f', 'normal')).toBe('#e8384f');
    expect(simulate('#fff', 'deutan')).toBe('#ffffff');
    const red = simulate('#ff0000', 'deutan');
    expect(apart(red, '#ff0000', 'deutan').dist).toBeLessThan(1);
  });

  it('recolours drawing colours and leaves ids alone', () => {
    const red = simulate('#e00', 'deutan');
    expect(
      simulateSvg('<path fill="#e00" style="stroke:#e00" clip-path="url(#bad)"/>', 'deutan'),
    ).toBe(`<path fill="${red}" style="stroke:${red}" clip-path="url(#bad)"/>`);
  });

  it('keeps the blueberry apart from the small fruits round it', () => {
    for (const other of ['cherry', 'lemon'])
      for (const vision of ['deutan', 'protan'] as const)
        expect(apart(drawn('blueberry'), drawn(other), vision).dist).toBeGreaterThan(TOO_CLOSE);
  });

  it.each(['deutan', 'protan'] as const)('keeps every two fruits apart (%s)', (vision) => {
    const ids = fruitChain.map((f) => f.id);
    const close = ids.flatMap((a, i) =>
      ids.slice(i + 1).flatMap((b) => {
        const { dist } = apart(drawn(a), drawn(b), vision);
        const pair = `${a} + ${b}`;
        return dist < (EXCEPTIONS[vision][pair] ?? FLOOR) ? [`${pair}: ${dist.toFixed(1)}`] : [];
      }),
    );
    expect(close).toEqual([]);
  });
});
