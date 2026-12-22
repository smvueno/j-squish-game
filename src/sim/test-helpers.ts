import { baseTuning, fruitChain, type Tuning } from '../content';
import { createSim } from './sim';
import type { Sim, SimEvent } from './types';

export function makeSim(seed = 1, tuning: Partial<Tuning> = {}): Sim {
  return createSim({ fruits: fruitChain, tuning: { ...baseTuning, ...tuning } }, seed);
}

export function run(sim: Sim, ticks: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.step();
    all.push(...sim.events());
  }
  return all;
}

export function ofType<T extends SimEvent['type']>(events: SimEvent[], type: T) {
  return events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
}
