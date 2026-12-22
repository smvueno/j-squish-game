import { num } from '../text';

/** The score multiplier as the badge shows it: "x1.3", "x2.0" (always one decimal); null at x1, where there is nothing to show (unless `always`: a fresh start shows "x1.0"). */
export function multText(mult: number, always = false): string | null {
  return mult > 1 || always ? `x${(Math.round(mult * 10) / 10).toFixed(1)}` : null;
}

/** The multiplier the board clears have built up: "x2", "x4"...; null before the first one. */
export function boostText(boost: number): string | null {
  return boost > 1 ? `x${num(boost)}` : null;
}
