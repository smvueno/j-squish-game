import type { StarRule } from '../goals';
import type { LevelDef } from '../levelgen';

/** A point on the progress line: a star, or (endless) the player's best score. */
export interface LineMark {
  kind: 'star' | 'best';
  /** Lit while the value is at or above this. */
  value: number;
  /** Where it sits on the line, 0 (left) to 1 (right). */
  at: number;
}

/** One line: its marks and where any value lies on it. HUD and result card draw the same plan. */
export interface LinePlan {
  marks: LineMark[];
  /** 0 to 1. A value reaches a mark's place exactly when it reaches the mark's value. */
  place: (value: number) => number;
}

/** Closest two marks may sit, as a share of the line, so the stars never touch. */
export const MIN_GAP = 0.1;

/**
 * The line of a level: points fill it up to the third star. Null when the level has no star rule.
 * The first star is the goal reached, so it stands at the start ("win now and you have this one"),
 * except on a points goal, where it has its own place.
 */
export function starLine(def: LevelDef, rule: StarRule | null): LinePlan | null {
  if (!rule) return null;
  const first = def.goal.kind === 'score' ? def.goal.points : 0;
  const values = [first, rule.two, rule.three];
  const top = Math.max(1, rule.three);
  const at = values.map((v) => v / top);
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i] ?? 0, (at[i - 1] ?? 0) + MIN_GAP);
  for (let i = at.length - 1; i >= 0; i--)
    at[i] = Math.min(at[i] ?? 0, i === at.length - 1 ? 1 : (at[i + 1] ?? 1) - MIN_GAP);
  const marks = values.map((value, i): LineMark => ({ kind: 'star', value, at: at[i] ?? 0 }));
  return { marks, place: placer([{ value: 0, at: 0 }, ...marks]) };
}

/**
 * Endless has no stars: the line leads to the player's best, marked at its end. Past the best the
 * line stays full and the mark slides back, so the lead over the old best keeps growing. Null while
 * there is no best yet.
 */
export function bestLine(best: number, score: number): LinePlan | null {
  if (best <= 0) return null;
  const top = Math.max(best, score);
  return {
    marks: [{ kind: 'best', value: best, at: best / top }],
    place: (v) => Math.min(1, Math.max(0, v / top)),
  };
}

/** Straight between the anchors (sorted by value), flat outside them. */
function placer(anchors: { value: number; at: number }[]) {
  return (v: number): number => {
    let from = { value: 0, at: 0 };
    for (const a of anchors) {
      if (v < a.value)
        return (
          from.at + ((a.at - from.at) * (Math.max(0, v) - from.value)) / (a.value - from.value)
        );
      from = a;
    }
    return from.at;
  };
}
