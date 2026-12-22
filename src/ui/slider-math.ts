/** Pure rules for the panel's knob-only sliders. */

/** Pixels a drag must travel before it counts as a slider drag or a scroll. */
export const DRAG_SLOP = 6;

/** A drag that started on a knob: it changes the value only when it moves mostly sideways. */
export type DragIntent = 'undecided' | 'slide' | 'scroll';

export function dragIntent(dx: number, dy: number): DragIntent {
  if (Math.hypot(dx, dy) < DRAG_SLOP) return 'undecided';
  return Math.abs(dx) > Math.abs(dy) ? 'slide' : 'scroll';
}

export interface SliderRange {
  min: number;
  max: number;
  step: number;
}

export function clampStep(r: SliderRange, v: number): number {
  const snapped = r.min + Math.round((v - r.min) / r.step) * r.step;
  const clamped = Math.min(r.max, Math.max(r.min, snapped));
  return Math.round(clamped * 1e6) / 1e6;
}

/** New value for a drag of dx pixels from startValue; travel is the track width the knob can move. */
export function valueFromDrag(
  r: SliderRange,
  startValue: number,
  dx: number,
  travel: number,
): number {
  if (travel <= 0) return clampStep(r, startValue);
  return clampStep(r, startValue + (dx / travel) * (r.max - r.min));
}
