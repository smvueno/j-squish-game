/** Shockwave rings and sticker texts: small fixed pools, reused, nothing allocated per frame. */

export const RING_CAPACITY = 24;
export const TEXT_CAPACITY = 12;

export interface RingField {
  count: number;
  x: Float32Array;
  y: Float32Array;
  /** World units. */
  radius: Float32Array;
  width: Float32Array;
  alpha: Float32Array;
  color: Uint32Array;
}

/** One floating sticker text. `serial` changes when the words change, so the renderer redraws only then. */
export interface TextMark {
  active: boolean;
  serial: number;
  text: string;
  x: number;
  y: number;
  /** The slot it holds (see the text step), or null. */
  slot: string | null;
  /** World units: cap height of the letters. */
  size: number;
  /** Pop-in scale (overshoots a little). */
  scale: number;
  alpha: number;
  color: number;
  age: number;
  life: number;
  rise: number;
  baseY: number;
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

/** Pop-in: 0 to 1.15 by 0.12 s, settles to 1 by 0.22 s. */
function popScale(age: number) {
  if (age < 0.12) return (age / 0.12) * 1.15;
  if (age < 0.22) return 1.15 - ((age - 0.12) / 0.1) * 0.15;
  return 1;
}

export function createMarks() {
  const rings: RingField = {
    count: 0,
    x: new Float32Array(RING_CAPACITY),
    y: new Float32Array(RING_CAPACITY),
    radius: new Float32Array(RING_CAPACITY),
    width: new Float32Array(RING_CAPACITY),
    alpha: new Float32Array(RING_CAPACITY),
    color: new Uint32Array(RING_CAPACITY),
  };
  const r0 = new Float32Array(RING_CAPACITY);
  const r1 = new Float32Array(RING_CAPACITY);
  const a0 = new Float32Array(RING_CAPACITY);
  const age = new Float32Array(RING_CAPACITY);
  const life = new Float32Array(RING_CAPACITY);
  const texts: TextMark[] = Array.from({ length: TEXT_CAPACITY }, () => ({
    active: false,
    serial: 0,
    text: '',
    slot: null,
    x: 0,
    y: 0,
    size: 0,
    scale: 0,
    alpha: 0,
    color: 0xffffff,
    age: 0,
    life: 1,
    rise: 0,
    baseY: 0,
  }));
  let serial = 0;

  function moveRing(from: number, to: number) {
    rings.x[to] = rings.x[from] ?? 0;
    rings.y[to] = rings.y[from] ?? 0;
    rings.width[to] = rings.width[from] ?? 0;
    rings.color[to] = rings.color[from] ?? 0;
    r0[to] = r0[from] ?? 0;
    r1[to] = r1[from] ?? 0;
    a0[to] = a0[from] ?? 0;
    age[to] = age[from] ?? 0;
    life[to] = life[from] ?? 1;
  }

  return {
    rings,
    texts,
    ring(
      x: number,
      y: number,
      from: number,
      to: number,
      w: number,
      alpha: number,
      lifeS: number,
      color: number,
    ) {
      if (rings.count >= RING_CAPACITY) return;
      const i = rings.count++;
      rings.x[i] = x;
      rings.y[i] = y;
      rings.width[i] = w;
      rings.color[i] = color;
      rings.radius[i] = from;
      rings.alpha[i] = alpha;
      r0[i] = from;
      r1[i] = to;
      a0[i] = Math.min(1, alpha);
      age[i] = 0;
      life[i] = Math.max(0.01, lifeS);
    },
    /** Takes a free slot, or the oldest one when all are busy. */
    text(
      words: string,
      x: number,
      y: number,
      size: number,
      rise: number,
      lifeS: number,
      color: number,
      held: string | null = null,
    ) {
      if (held) this.drop(held);
      let slot = texts[0];
      for (const t of texts) {
        if (!t.active) {
          slot = t;
          break;
        }
        if (slot && t.age / t.life > slot.age / slot.life) slot = t;
      }
      if (!slot) return;
      slot.active = true;
      slot.serial = ++serial;
      slot.text = words;
      slot.slot = held;
      slot.x = x;
      slot.y = slot.baseY = y;
      slot.size = size;
      slot.rise = rise;
      slot.life = Math.max(0.01, lifeS);
      slot.age = 0;
      slot.scale = 0;
      slot.alpha = 1;
      slot.color = color;
    },
    /** Takes down the text holding `held`. */
    drop(held: string) {
      for (const t of texts) if (t.slot === held) t.active = false;
    },
    update(dt: number) {
      for (let i = rings.count - 1; i >= 0; i--) {
        age[i] = (age[i] ?? 0) + dt;
        const t = (age[i] ?? 0) / (life[i] ?? 1);
        if (t >= 1) {
          moveRing(--rings.count, i);
          continue;
        }
        rings.radius[i] = (r0[i] ?? 0) + ((r1[i] ?? 0) - (r0[i] ?? 0)) * easeOut(t);
        rings.alpha[i] = (a0[i] ?? 0) * (1 - t);
      }
      for (const m of texts) {
        if (!m.active) continue;
        m.age += dt;
        const t = m.age / m.life;
        if (t >= 1) {
          m.active = false;
          continue;
        }
        m.scale = popScale(m.age);
        m.y = m.baseY + m.rise * easeOut(t);
        m.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      }
    },
  };
}

export type Marks = ReturnType<typeof createMarks>;
