import type { Rng } from '../rng';

/** Particles as parallel arrays so a frame allocates nothing. Only indices below `count` are alive. */
export interface ParticleField {
  count: number;
  x: Float32Array;
  y: Float32Array;
  /** World units, already shrinking as the particle ages. */
  size: Float32Array;
  alpha: Float32Array;
  color: Uint32Array;
}

/** Most particles any setting can ask for. The data's maxParticles caps it lower. */
export const CAPACITY = 384;

export interface BurstSpec {
  count: number;
  speed: number;
  life: number;
  size: number;
  gravity: number;
  /** Fan upwards instead of all round. */
  up: boolean;
}

/** Up-fan half width, radians. */
const FAN = 0.9;

export function createParticles(rng: Rng, cap: number) {
  const limit = Math.min(CAPACITY, Math.max(0, Math.floor(cap)));
  const field: ParticleField = {
    count: 0,
    x: new Float32Array(CAPACITY),
    y: new Float32Array(CAPACITY),
    size: new Float32Array(CAPACITY),
    alpha: new Float32Array(CAPACITY),
    color: new Uint32Array(CAPACITY),
  };
  const vx = new Float32Array(CAPACITY);
  const vy = new Float32Array(CAPACITY);
  const age = new Float32Array(CAPACITY);
  const life = new Float32Array(CAPACITY);
  const base = new Float32Array(CAPACITY);
  const gravity = new Float32Array(CAPACITY);

  function move(from: number, to: number) {
    field.x[to] = field.x[from] ?? 0;
    field.y[to] = field.y[from] ?? 0;
    field.color[to] = field.color[from] ?? 0;
    vx[to] = vx[from] ?? 0;
    vy[to] = vy[from] ?? 0;
    age[to] = age[from] ?? 0;
    life[to] = life[from] ?? 0;
    base[to] = base[from] ?? 0;
    gravity[to] = gravity[from] ?? 0;
  }

  return {
    field,
    /** color(k) gives the colour of the k-th particle. Stops at the cap. */
    burst(b: BurstSpec, x: number, y: number, color: (k: number) => number) {
      const n = Math.round(b.count);
      for (let k = 0; k < n && field.count < limit; k++) {
        const i = field.count++;
        const angle = b.up ? Math.PI / 2 + (rng.next() * 2 - 1) * FAN : rng.next() * Math.PI * 2;
        const speed = b.speed * (0.5 + rng.next() * 0.5);
        field.x[i] = x;
        field.y[i] = y;
        field.color[i] = color(k);
        vx[i] = Math.cos(angle) * speed;
        vy[i] = Math.sin(angle) * speed * (b.up ? 1.3 : 1);
        age[i] = 0;
        life[i] = b.life * (0.7 + rng.next() * 0.3);
        base[i] = b.size * (0.6 + rng.next() * 0.4);
        gravity[i] = b.gravity;
      }
    },
    /**
     * Confetti: pieces along a line from x0 to x1 just above y, falling slowly with a sideways
     * drift. Stops at the cap like a burst.
     */
    rain(
      r: { count: number; life: number; size: number; gravity: number; drift: number },
      x0: number,
      x1: number,
      y: number,
      color: (k: number) => number,
    ) {
      const n = Math.round(r.count);
      for (let k = 0; k < n && field.count < limit; k++) {
        const i = field.count++;
        field.x[i] = x0 + (x1 - x0) * rng.next();
        // Staggered start heights so they do not arrive as one line.
        field.y[i] = y + rng.next() * 1.5;
        field.color[i] = color(k);
        vx[i] = (rng.next() * 2 - 1) * r.drift;
        // Thrown down at different speeds: the screen fills top to bottom, not as one sheet.
        vy[i] = -(2 + rng.next() * 5);
        age[i] = 0;
        life[i] = r.life * (0.75 + rng.next() * 0.25);
        base[i] = r.size * (0.7 + rng.next() * 0.3);
        gravity[i] = r.gravity * (0.7 + rng.next() * 0.3);
      }
    },
    update(dt: number) {
      for (let i = field.count - 1; i >= 0; i--) {
        age[i] = (age[i] ?? 0) + dt;
        const t = (age[i] ?? 0) / (life[i] ?? 1);
        if (t >= 1) {
          move(--field.count, i);
          continue;
        }
        vy[i] = (vy[i] ?? 0) - (gravity[i] ?? 0) * dt;
        field.x[i] = (field.x[i] ?? 0) + (vx[i] ?? 0) * dt;
        field.y[i] = (field.y[i] ?? 0) + (vy[i] ?? 0) * dt;
        field.size[i] = (base[i] ?? 0) * (1 - t * 0.6);
        field.alpha[i] = 1 - t * t;
      }
    },
  };
}

export type Particles = ReturnType<typeof createParticles>;
