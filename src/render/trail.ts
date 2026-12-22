import type { FeelTuning } from '../content';

/** Brightness of a colour, 0 to 1, close to how bright the eye finds it. */
export function brightness(color: number): number {
  const lin = (c: number) => Math.pow(c / 255, 2.2);
  return (
    0.2126 * lin((color >> 16) & 255) + 0.7152 * lin((color >> 8) & 255) + 0.0722 * lin(color & 255)
  );
}

/** What one point's opacity is multiplied by so a light fruit's trail looks as strong as a dark one's. */
function evenAlpha(color: number, evenness: number): number {
  const reference = 0.2;
  const k = Math.pow((reference + 0.05) / (brightness(color) + 0.05), evenness);
  return Math.min(1.5, Math.max(0.35, k));
}

export interface TrailSource {
  /** World position. */
  x: number;
  y: number;
  radius: number;
  /** 0xRRGGBB of the fruit. */
  color: number;
  /** World units per second. */
  speed: number;
}

/** Trail points as parallel arrays, like the particles. Only the first `count` are alive. */
export interface TrailField {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly size: Float32Array;
  readonly alpha: Float32Array;
  readonly color: Uint32Array;
}

export interface Trail extends TrailField {
  /** Leave a point at this fruit if it is moving fast enough; slow and resting fruits leave none. */
  follow(src: TrailSource): void;
  update(dt: number): void;
}

/**
 * Fixed pool of trail points. Fast fruits drop a point each frame; points shrink and fade over
 * cfg.life seconds. Nothing is allocated after creation: a full pool reuses its oldest point.
 */
export function createTrail(cfg: FeelTuning['trail']): Trail {
  const capacity = cfg.capacity;
  const x = new Float32Array(capacity);
  const y = new Float32Array(capacity);
  const size = new Float32Array(capacity);
  const alpha = new Float32Array(capacity);
  const color = new Uint32Array(capacity);
  const age = new Float32Array(capacity);
  const baseSize = new Float32Array(capacity);
  const baseAlpha = new Float32Array(capacity);
  let count = 0;
  let oldest = 0;

  function add(px: number, py: number, s: number, a: number, c: number) {
    let i: number;
    if (count < capacity) i = count++;
    else {
      i = oldest;
      oldest = (oldest + 1) % capacity;
    }
    x[i] = px;
    y[i] = py;
    baseSize[i] = s;
    baseAlpha[i] = a;
    size[i] = s;
    alpha[i] = a;
    color[i] = c;
    age[i] = 0;
  }

  function drop(i: number) {
    const j = --count;
    if (i !== j) {
      x[i] = x[j] ?? 0;
      y[i] = y[j] ?? 0;
      size[i] = size[j] ?? 0;
      alpha[i] = alpha[j] ?? 0;
      color[i] = color[j] ?? 0;
      age[i] = age[j] ?? 0;
      baseSize[i] = baseSize[j] ?? 0;
      baseAlpha[i] = baseAlpha[j] ?? 0;
    }
    oldest = 0;
  }

  return {
    get count() {
      return count;
    },
    x,
    y,
    size,
    alpha,
    color,
    follow(src) {
      if (src.speed < cfg.minSpeed) return;
      const strength = Math.min(1, (src.speed - cfg.minSpeed) / cfg.fullSpeed + 0.3);
      const size = Math.min(src.radius * cfg.sizeOfRadius, cfg.maxSize);
      add(src.x, src.y, size, cfg.alpha * strength * evenAlpha(src.color, cfg.evenness), src.color);
    },
    update(dt) {
      for (let i = count - 1; i >= 0; i--) {
        age[i] = (age[i] ?? 0) + dt;
        const k = 1 - (age[i] ?? 0) / cfg.life;
        if (k <= 0) {
          drop(i);
          continue;
        }
        alpha[i] = (baseAlpha[i] ?? 0) * k * k;
        size[i] = (baseSize[i] ?? 0) * (0.35 + 0.65 * k);
      }
    },
  };
}
