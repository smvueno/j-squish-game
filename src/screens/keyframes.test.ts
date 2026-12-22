import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = ['src/screens', 'src/ui'].flatMap((dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(`${dir}/${f}`, 'utf8')),
);

describe('style sheets', () => {
  // Keyframe names are global: a second "bob" silently replaces the first and breaks its loop.
  it('defines every animation name once', () => {
    const names = css.flatMap((text) =>
      [...text.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1] ?? ''),
    );
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
});
