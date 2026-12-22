import { newRuleAt } from '../trail';
import type { Resume } from './update';

export interface ResumeHooks {
  openTrail: () => void;
  startEndless: () => void;
  startLevel: (n: number, jumped?: boolean) => void;
  pick: (n: number) => void;
  startDaily: () => void;
  /** A new world shows itself before its first level. */
  greet: (n: number, then: () => void) => void;
}

/** After an update reload: from the home screen on to where the player was going. */
export function resumeAt(to: Resume, h: ResumeHooks): void {
  switch (to.to) {
    case 'home':
      break;
    case 'trail':
      h.openTrail();
      break;
    case 'daily':
      h.startDaily();
      break;
    case 'endless':
      h.startEndless();
      break;
    case 'next':
      h.greet(to.n, () => {
        if (newRuleAt(to.n)) {
          h.openTrail();
          h.pick(to.n);
        } else h.startLevel(to.n);
      });
      break;
    case 'level':
      h.startLevel(to.n, to.jumped);
      break;
  }
}
