import type { LevelDef } from '../levelgen';
import type { PowerupId, Target } from '../powerups';
import { createLevelRun, type LevelRun } from './run';

/** One player input to a level run, on the tick it came (inputs come between ticks). */
export type RunInput =
  | { tick: number; kind: 'launch'; x: number; y: number; vx: number; vy: number }
  | { tick: number; kind: 'use'; slot: number; target: Target | null }
  | { tick: number; kind: 'give'; id: PowerupId };

function apply(run: LevelRun, i: RunInput) {
  switch (i.kind) {
    case 'launch':
      run.launch(i.x, i.y, i.vx, i.vy);
      return;
    case 'use':
      run.use(i.slot, i.target);
      return;
    case 'give':
      run.give(i.id);
  }
}

/** Plays a level again from its inputs for `ticks` ticks. Same inputs, same run. */
export function replayLevel(def: LevelDef, inputs: readonly RunInput[], ticks: number): LevelRun {
  const run = createLevelRun(def);
  let next = 0;
  for (let tick = 0; tick < ticks; tick++) {
    for (let i = inputs[next]; i && i.tick === tick; i = inputs[++next]) apply(run, i);
    run.step();
  }
  return run;
}
