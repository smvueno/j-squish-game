import { describe, expect, it } from 'vitest';
import { cast, faceAnchor, fruitIconUrl, SITUATIONS, spriteFrame } from '.';
import { fruitChain } from '../content';
import { layerSvg, parseCast } from './cast';
import castJson from '../../data/art/cast.json';

describe('cast art', () => {
  it('has a body and six faces for every fruit of the chain', () => {
    for (const fruit of fruitChain) {
      const layers = cast.fruits[fruit.id];
      expect(layers?.base).toContain(`id="${fruit.id}-base"`);
      for (const s of SITUATIONS) {
        expect(layers?.faces[s]).toContain(`id="face-${fruit.id}-${s}"`);
      }
    }
  });

  it('has no unresolved CSS variables and no ground shadow', () => {
    for (const layers of Object.values(cast.fruits)) {
      const all = layers.base + Object.values(layers.faces).join('');
      expect(all).not.toContain('var(--');
      expect(all).not.toContain('ground-shadow');
    }
  });

  it('splashes each fruit in the colour its body is drawn in', () => {
    for (const fruit of fruitChain) {
      const body = new RegExp(
        `id="${fruit.id}-body"[^>]*><(?:circle|ellipse|path)[^>]*fill="(#\\w+)"`,
      );
      const drawn = body.exec(cast.fruits[fruit.id]?.base ?? '')?.[1];
      expect(drawn?.toLowerCase(), fruit.id).toBe(fruit.color);
    }
  });

  // Fruits collide as circles, so a narrow body shows a gap to its neighbours.
  it('fills at least 88% of its circle on the shortest axis with every body', () => {
    for (const fruit of fruitChain) {
      const body = new RegExp(`id="${fruit.id}-body"[^>]*><(?:circle|ellipse)([^>]*)>`);
      const base = cast.fruits[fruit.id]?.base ?? '';
      if (base.includes('url(#grapeclip)')) continue;
      const attrs = body.exec(base)?.[1] ?? '';
      const radii = [...attrs.matchAll(/ r[xy]?="([\d.]+)"/g)].map((m) => Number(m[1]));
      expect(Math.min(...radii) / cast.body.r, fruit.id).toBeGreaterThanOrEqual(0.88);
    }
  });

  // A bunch has no single body: its grapes together must still reach around the circle.
  it('keeps a fruit made of several grapes round', () => {
    const { cx, cy, r } = cast.body;
    for (const [id, layers] of Object.entries(cast.fruits)) {
      const sticker = /-sticker"[^>]*>(.*?)<\/g>/.exec(layers.base)?.[1] ?? '';
      const balls = [
        ...sticker.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)"/g),
      ];
      if (!layers.base.includes('url(#grapeclip)')) continue;
      expect(balls.length, id).toBeGreaterThan(1);
      for (let deg = 0; deg < 360; deg += 5) {
        const a = (deg * Math.PI) / 180;
        const reach = balls.map(
          ([, x, y, rx, ry]) =>
            (Number(x) - cx) * Math.cos(a) +
            (Number(y) - cy) * Math.sin(a) +
            Math.hypot(Number(rx) * Math.cos(a), Number(ry) * Math.sin(a)),
        );
        expect(Math.max(...reach) / r, `${id} at ${String(deg)}`).toBeGreaterThanOrEqual(0.92);
      }
    }
  });

  // The face turns less than the body, so off its grape's centre it would slide away while rolling.
  it('keeps the face of a bunch on the centre of its front grape', () => {
    const front = /id="grape-body"><ellipse cx="([\d.]+)" cy="([\d.]+)"/.exec(
      cast.fruits.grape?.base ?? '',
    );
    const at = [Number(front?.[1]), Number(front?.[2])];
    expect(cast.fruits.grape?.faceAt).toEqual(at);
    const [vx, vy, vw, vh] = cast.viewBox;
    const a = faceAnchor(cast, 'grape');
    expect([a.x * vw + vx, a.y * vh + vy].map(Math.round)).toEqual(at);
    const { anchorX, anchorY } = spriteFrame(cast, 1);
    expect(faceAnchor(cast, 'cherry')).toEqual({ x: anchorX, y: anchorY });
  });

  it('wraps a layer in a sized SVG that carries the shared filters', () => {
    const svg = layerSvg(cast, cast.fruits.kiwi?.base ?? '', 300, 305);
    expect(svg).toMatch(/^<svg [^>]*width="300" height="305" viewBox="-12 -20 224 228"/);
    expect(svg).toContain('id="bodyclip"');
  });

  it('names the fruit when its art is missing', () => {
    const broken = { ...(castJson as object), fruits: {} };
    expect(() => parseCast(broken, ['kiwi'])).toThrow(/kiwi/);
  });

  it('makes one menu picture per fruit and face, with body and face together', () => {
    const url = fruitIconUrl(cast, 'cherry');
    expect(url).toBe(fruitIconUrl(cast, 'cherry'));
    const svg = decodeURIComponent(url.split(',')[1] ?? '');
    expect(svg).toContain('id="cherry-base"');
    expect(svg).toContain('id="face-cherry-idle"');
    expect(fruitIconUrl(cast, 'cherry', 'sleep')).not.toBe(url);
    expect(() => fruitIconUrl(cast, 'nope')).toThrow();
  });
});
