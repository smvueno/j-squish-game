import type { createGoalHud } from '../screens';
import type { createLevelEnd } from './level-end';
import { testRun, type FlowState } from './level-state';
import type { LevelsDeps } from './levels-types';

/** What the game loop asks of a level while it is on screen. */
export function createLevelFrame(
  d: Pick<LevelsDeps, 'stage'>,
  state: FlowState,
  h: {
    goalHud: ReturnType<typeof createGoalHud>;
    end: ReturnType<typeof createLevelEnd>;
    offersFrame: () => void;
  },
) {
  const { goalHud, end } = h;
  return {
    /** A throw can be taken: the level is on, not decided, with drops left. */
    canThrow(): boolean {
      const c = state.current;
      return c !== null && !c.decided && end.outcomeOf(c).state === 'playing' && c.run.canThrow();
    },
    /** Called every frame while a level is on screen. */
    frame(dt: number) {
      const c = state.current;
      if (!c) return;
      const prog = c.run.progress();
      // Points have the score's ticking and a survive goal counts drops, which already land with a sound.
      const kind = c.playable.def.goal.kind;
      if (prog.current > c.goalSeen && kind !== 'score' && kind !== 'survive')
        d.stage.cue('goalStep');
      c.goalSeen = prog.current;
      goalHud.testRun(testRun(c));
      goalHud.update({
        current: prog.current,
        target: prog.target,
        reading: end.hudReadingOf(c),
        bonus: c.paid,
      });
      const out = end.outcomeOf(c);
      if (out.state === 'playing') {
        if (!state.pauseOpen) h.offersFrame();
        return;
      }
      if (!c.decided) end.decide(c, out);
      end.finish.frame(dt);
    },
  };
}
