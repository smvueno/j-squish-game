/** What a fruit touches this frame, found with a hash grid so 500 fruits stay cheap. */
export interface Body {
  tier: number;
  x: number;
  y: number;
  radius: number;
}

export interface Touch {
  /** Fruits resting on top of this one. */
  above: number;
  /** A same-tier fruit is touching or about to touch. */
  mergeNear: boolean;
}

const TABLE = 2048;
/** Larger than the biggest touching pair, so only the 3x3 cells around a fruit need checking. */
const CELL = 3.6;

export function createNeighbours() {
  const head = new Int32Array(TABLE);
  let next = new Int32Array(1024);
  const slots = new Int32Array(9);

  const cell = (x: number, y: number) => ({ cx: Math.floor(x / CELL), cy: Math.floor(y / CELL) });
  const slot = (cx: number, cy: number) =>
    (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663)) & (TABLE - 1);

  return {
    /**
     * Fill `out[i]` for every body. `gap` = how close same-tier fruits count as about to merge.
     * Bodies that touch are those closer than radius sum + 0.03.
     */
    find(bodies: readonly Body[], gap: number, out: Touch[]) {
      head.fill(-1);
      if (next.length < bodies.length) next = new Int32Array(bodies.length * 2);
      bodies.forEach((b, i) => {
        const { cx, cy } = cell(b.x, b.y);
        const s = slot(cx, cy);
        next[i] = head[s] ?? -1;
        head[s] = i;
      });
      bodies.forEach((a, i) => {
        const t = out[i];
        if (!t) return;
        t.above = 0;
        t.mergeNear = false;
        const { cx, cy } = cell(a.x, a.y);
        let seen = 0;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const s = slot(cx + dx, cy + dy);
            // Two cells can share a slot; walk each slot once.
            if (slots.subarray(0, seen).includes(s)) continue;
            slots[seen++] = s;
            for (let j = head[s] ?? -1; j >= 0; j = next[j] ?? -1) {
              const b = bodies[j];
              if (!b || j === i) continue;
              const free = Math.hypot(b.x - a.x, b.y - a.y) - a.radius - b.radius;
              if (b.tier === a.tier && free < gap) t.mergeNear = true;
              if (free < 0.03 && b.y > a.y + a.radius * 0.3) t.above++;
            }
          }
        }
      });
    },
  };
}
