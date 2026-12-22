export interface GuideDot {
  x: number;
  y: number;
  /** 1 near the fruit, fading to `endFade` at the last dot. */
  fade: number;
}

/**
 * Dots at equal distances along the polyline `from` -> `path`, in world units. The first dot sits one
 * `step` from the fruit and every next dot one `step` further, whatever the speed (a fast flight has
 * long segments; the dots are interpolated inside them, not snapped to the path points).
 */
export function guideDots(
  from: { x: number; y: number },
  path: readonly { x: number; y: number }[],
  step: number,
  maxDots: number,
  endFade: number,
): GuideDot[] {
  const out: GuideDot[] = [];
  let px = from.x;
  let py = from.y;
  let next = step; // arc length of the next dot
  let at = 0; // arc length at (px, py)
  for (const p of path) {
    const len = Math.hypot(p.x - px, p.y - py);
    while (len > 0 && at + len >= next && out.length < maxDots) {
      const t = (next - at) / len;
      out.push({ x: px + (p.x - px) * t, y: py + (p.y - py) * t, fade: next });
      next += step;
    }
    at += len;
    px = p.x;
    py = p.y;
    if (out.length >= maxDots) break;
  }
  // fade holds arc length until the end is known; turn it into 1 .. endFade
  const total = out.length > 0 ? (out[out.length - 1]?.fade ?? 1) : 1;
  for (const d of out) d.fade = 1 - (1 - endFade) * (d.fade / total);
  return out;
}
