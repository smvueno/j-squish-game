import { themeFor, worldCount, worldOf } from '../trail';
import type { Current, LevelsDeps } from './levels-types';
import type { Stats } from '../stats';

/** Where the level screens stand: one object, read and changed by all their parts. */
export interface FlowState {
  current: Current | null;
  pauseOpen: boolean;
  resultOpen: boolean;
  /** Next level was pressed and that level has not started. */
  onTheWay: boolean;
  /** Endless mode is on: the game loop runs without a level. */
  endless: boolean;
  where: 'home' | 'trail' | 'play';
}

export const newFlowState = (): FlowState => ({
  current: null,
  pauseOpen: false,
  resultOpen: false,
  onTheWay: false,
  endless: false,
  where: 'home',
});

export const testRun = (c: Current): boolean => c.jumped || c.run.testRun();

/** A level that was left before it ended counts as quit in the statistics. */
export function leaveLevel(
  c: Current | null,
  stats: Pick<Stats, 'levelQuit'>,
  dailyStreak: () => number,
): void {
  if (!c || c.decided || testRun(c)) return;
  stats.levelQuit({
    n: c.n,
    gen: c.playable.def.generatorVersion,
    mult: c.playable.def.scoreMult,
    drops: c.run.drops(),
    blocks: c.run.blocksBroken(),
    ...(c.daily === null ? {} : { daily: { streak: dailyStreak() } }),
  });
}

/** Menus and the play screen take the dark tint of the world (clamped past the last world). */
export function tint(stage: LevelsDeps['stage'], n: number): void {
  const p = themeFor(Math.min(worldOf(n), worldCount())).palette;
  stage.setBackdrop(p.backdrop, p.jar);
}

export function showScreen(
  stage: LevelsDeps['stage'],
  state: FlowState,
  screen: FlowState['where'],
): void {
  state.where = screen;
  stage.setScreen(screen);
}
