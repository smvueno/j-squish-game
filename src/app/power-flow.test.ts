import { beforeAll, describe, expect, it, vi } from 'vitest';
import { canonicalTuning, fruitChain } from '../content';
import { usePowerup, type Award, type PowerupId } from '../powerups';
import { createSim, initPhysics, type Sim } from '../sim';
import type { JarTaps } from './power-flow';
import type { PowerHost } from './play';

/** Stand-ins for the DOM pieces: they record what the flow asked of them. */
const ui = vi.hoisted(() => ({
  said: [] as { text: string | null; hint: boolean }[],
  cards: [] as ({ name: string; does: string; step: string } | null)[],
  info: null as null | ((slot: number) => void),
  fired: [] as { id: string; links: unknown[] | undefined }[],
  slotTap: null as null | ((slot: number) => void),
  plays: [] as { spec: { id: string; slot: number | null }; beats: ArrivalBeats }[],
  ring: [] as { merges: number; every: number; full: boolean }[],
  bonks: 0,
  landed: [] as number[],
  cues: [] as string[],
  shown: [] as (string | null)[][],
}));
type ArrivalBeats = {
  revealed(): void;
  flying(): void;
  landed(slot: number): void;
  bonked(): void;
  done(): void;
};

vi.mock('../screens', () => ({
  createTray: (_host: unknown, onSlot: (slot: number) => void, onInfo: (slot: number) => void) => {
    ui.slotTap = onSlot;
    ui.info = onInfo;
    return {
      set: (slots: (string | null)[]) => ui.shown.push([...slots]),
      ring: (merges: number, every: number, full: boolean) => ui.ring.push({ merges, every, full }),
      landed: (slot: number) => ui.landed.push(slot),
      bonk: () => {
        ui.bonks++;
      },
      say: (text: string | null, hint = false) => ui.said.push({ text, hint }),
      card: (c: { name: string; does: string; step: string } | null) => ui.cards.push(c),
      slotRect: () => null,
      height: () => 0,
      show: () => undefined,
    };
  },
  createArrivals: () => {
    let n = 0;
    return {
      play: (spec: { id: string; slot: number | null }, beats: ArrivalBeats) => {
        n++;
        ui.plays.push({ spec, beats });
      },
      busy: () => n,
      clear: () => {
        n = 0;
      },
    };
  },
  createVegFx: () => ({
    fire: (id: string, _x: number, _y: number, _r: number, links?: unknown[]) =>
      ui.fired.push({ id, links }),
    preview: () => undefined,
    hidePreview: () => undefined,
    setBounds: () => undefined,
    clear: () => undefined,
  }),
}));

const { createPowerFlow } = await import('./power-flow');

beforeAll(initPhysics);

const TOP = fruitChain.length - 1;

function setup(held: (PowerupId | null)[], sim: Sim, seen = new Set<string>()) {
  ui.plays.length = 0;
  ui.ring.length = 0;
  ui.shown.length = 0;
  ui.landed.length = 0;
  ui.cues.length = 0;
  ui.bonks = 0;
  ui.said.length = 0;
  ui.cards.length = 0;
  ui.fired.length = 0;
  let taps: JarTaps | null = null;
  let ended = false;
  const slots = [...held];
  const awards: Award[] = [];
  let merges = 0;
  const host: PowerHost = {
    progress: () => ({ merges, every: 10, next: 'pea' }),
    takeAwards: () => awards.splice(0),
    slots: () => slots,
    give: (id) => {
      const at = slots.indexOf(null);
      slots[at < 0 ? 0 : at] = id;
      return at < 0 ? 0 : at;
    },
    use(slot, target) {
      const id = slots[slot];
      if (!id) return false;
      if (!usePowerup(id, sim, target, TOP)) return false;
      slots[slot] = null;
      return true;
    },
  };
  const flow = createPowerFlow({
    host: {} as HTMLElement,
    chain: fruitChain,
    latest: () => sim.snapshot(),
    tuning: () => canonicalTuning,
    powerSettings: () => ({}),
    tapMode: (t) => {
      taps = t;
    },
    powers: () => (ended ? null : host),
    changed: () => undefined,
    toPage: (x, y) => ({ x: 200 + x * 50, y: 700 - y * 50 }),
    ppu: () => 50,
    fired: () => undefined,
    cue: (e) => ui.cues.push(e),
    storage: { seen: (id) => seen.has(id), markSeen: (id) => void seen.add(id) },
  });
  return {
    flow,
    slots,
    /** A power-up arrives (as the kit would do it): into the first free slot, or lost. */
    award(id: PowerupId) {
      const at = slots.indexOf(null);
      if (at >= 0) slots[at] = id;
      awards.push({ id, slot: at < 0 ? null : at, index: 0, at: { x: 0, y: 3 } });
      merges = 0;
    },
    merge(n = 1) {
      merges += n;
    },
    taps: () => taps,
    end: () => {
      ended = true;
    },
  };
}

const makeSim = () => createSim({ fruits: fruitChain, tuning: canonicalTuning }, 3);

describe('power-ups on screen', () => {
  it('a tap outside the jar keeps the power-up armed and unused, with a nudge', () => {
    const sim = makeSim();
    const s = setup([null, 'radish', null], sim);
    ui.slotTap?.(1);
    expect(s.taps()).not.toBeNull();
    s.taps()?.tap(0, canonicalTuning.jar.height + 3);
    s.taps()?.tap(canonicalTuning.jar.width, 3);
    expect(s.slots[1]).toBe('radish');
    expect(s.taps()).not.toBeNull();
    expect(ui.fired).toHaveLength(0);
    expect(ui.said.some((l) => l.text === 'Tap inside the jar')).toBe(true);
    s.taps()?.tap(0, 3);
    expect(s.slots[1]).toBeNull();
    expect(s.taps()).toBeNull();
    expect(ui.fired.map((f) => f.id)).toEqual(['radish']);
  });

  it('the cabbage with no twin and the onion with no small fruit say so and stay in their slot', () => {
    const sim = makeSim();
    const lemon = sim.place(3, 0, 1);
    sim.place(5, 1.5, 2);
    const s = setup([null, 'cabbage', 'onion'], sim);
    ui.slotTap?.(1);
    const f = sim.snapshot().fruits.find((q) => q.id === lemon);
    s.taps()?.tap(f?.x ?? 0, f?.y ?? 1);
    expect(s.slots[1]).toBe('cabbage');
    expect(ui.said.some((l) => l.text === 'No other fruit of that kind')).toBe(true);
    expect(ui.fired).toHaveLength(0);
    ui.slotTap?.(1);
    ui.slotTap?.(2);
    s.taps()?.tap(0, 3);
    expect(s.slots[2]).toBe('onion');
    expect(ui.said.some((l) => l.text === 'No small fruits in the jar')).toBe(true);
    expect(ui.fired).toHaveLength(0);
  });

  it('the first-time hint shows when the first power-up lands, goes with the first slot tap, and never comes back', () => {
    const seen = new Set<string>();
    const first = setup([null, null, null], makeSim(), seen);
    first.award('pea');
    first.flow.frame();
    expect(ui.plays).toHaveLength(1);
    // While it flies the slot shows empty and cannot be selected.
    expect(ui.shown.at(-1)).toEqual([null, null, null]);
    ui.slotTap?.(0);
    expect(first.taps()).toBeNull();
    ui.plays[0]?.beats.landed(0);
    expect(ui.shown.at(-1)).toEqual(['pea', null, null]);
    expect(ui.landed).toEqual([0]);
    expect(ui.said.at(-1)).toEqual({
      text: 'Tap it, then tap the jar',
      hint: true,
    });
    ui.slotTap?.(0);
    first.flow.cancel();
    expect(ui.said.at(-1)?.text).not.toBe('Tap it, then tap the jar');
    expect(seen.has('powerup')).toBe(true);

    const second = setup([null, null, null], makeSim(), seen);
    second.award('pea');
    second.flow.frame();
    ui.plays[0]?.beats.landed(0);
    expect(ui.said.some((l) => l.hint)).toBe(false);
  });

  it('the hint goes when the tray is empty', () => {
    const s = setup([null, null, null], makeSim());
    s.award('pea');
    s.flow.frame();
    ui.plays[0]?.beats.landed(0);
    expect(ui.said.at(-1)?.hint).toBe(true);
    s.slots[0] = null;
    s.flow.frame();
    expect(ui.said.at(-1)?.text).toBeNull();
  });

  it('tapping the tomato slot only selects it: nothing fires, a label explains it', () => {
    const sim = makeSim();
    sim.place(0, -1, 0.3);
    sim.place(0, 0.4, 0.3);
    const s = setup(['tomato', null, null], sim);
    ui.slotTap?.(0);
    expect(s.slots[0]).toBe('tomato');
    expect(ui.fired).toHaveLength(0);
    expect(s.taps()).not.toBeNull();
    const card = ui.cards.at(-1);
    expect(card?.name).toBe('Tomato');
    expect(card?.step).toBe('Tap a spot in the jar · Tap the slot again to cancel');
  });

  it('the tomato fires at the tapped point and draws the pair it pulls', () => {
    const sim = makeSim();
    sim.place(0, -1, 0.3);
    sim.place(0, 0.4, 0.3);
    const s = setup(['tomato', null, null], sim);
    ui.slotTap?.(0);
    s.taps()?.tap(0, 1);
    expect(s.slots[0]).toBeNull();
    expect(ui.fired.map((f) => f.id)).toEqual(['tomato']);
    expect(ui.fired[0]?.links).toHaveLength(1);
    expect(s.taps()).toBeNull();
    expect(ui.cards.at(-1)).toBeNull();
  });

  it('a tomato tapped where no matching pair is inside is kept, selected, and says so', () => {
    const sim = makeSim();
    sim.place(0, -2.6, 0.3);
    sim.place(0, 2.6, 0.3);
    sim.place(3, -1, 0.9);
    const s = setup(['tomato', null, null], sim);
    ui.slotTap?.(0);
    s.taps()?.tap(0, 8.5);
    expect(s.slots[0]).toBe('tomato');
    expect(ui.fired).toHaveLength(0);
    expect(s.taps()).not.toBeNull();
    expect(ui.said.some((l) => l.text === 'No matching fruits here')).toBe(true);
  });

  it('tapping the selected slot again cancels and removes the label', () => {
    const s = setup(['tomato', null, null], makeSim());
    ui.slotTap?.(0);
    ui.slotTap?.(0);
    expect(s.taps()).toBeNull();
    expect(s.slots[0]).toBe('tomato');
    expect(ui.cards.at(-1)).toBeNull();
  });

  it('every vegetable shows its label when selected; a long press shows it without selecting', () => {
    const s = setup(['radish', 'pea', 'potato'], makeSim());
    ui.slotTap?.(1);
    expect(ui.cards.at(-1)).toMatchObject({
      name: 'Pea',
      step: expect.stringContaining('Tap a fruit') as string,
    });
    ui.slotTap?.(1);
    ui.info?.(0);
    expect(ui.cards.at(-1)).toMatchObject({
      name: 'Radish',
      step: 'Hold to look, tap the slot to select it',
    });
    expect(s.taps()).toBeNull();
    expect(s.flow.active()).toBe(false);
  });

  it('an armed power-up is put back, not lost, when the run ends or it is cancelled', () => {
    const s = setup(['radish', 'pea', null], makeSim());
    ui.slotTap?.(0);
    expect(s.flow.active()).toBe(true);
    s.end();
    s.flow.frame();
    expect(s.flow.active()).toBe(false);
    expect(s.taps()).toBeNull();
    expect(s.slots).toEqual(['radish', 'pea', null]);

    const t = setup(['radish', null, null], makeSim());
    ui.slotTap?.(0);
    t.flow.cancel();
    expect(t.flow.active()).toBe(false);
    expect(t.slots[0]).toBe('radish');
  });

  it('an arrival never makes the game wait: the flow stays inactive while it shows, flies and lands', () => {
    const s = setup([null, null, null], makeSim());
    s.award('radish');
    s.flow.frame();
    expect(s.flow.arriving()).toBe(1);
    expect(s.flow.active()).toBe(false);
    ui.plays[0]?.beats.revealed();
    ui.plays[0]?.beats.flying();
    expect(s.flow.active()).toBe(false);
    ui.plays[0]?.beats.landed(0);
    expect(s.flow.active()).toBe(false);
    expect(ui.cues).toEqual(['powerArrive', 'powerLand']);
  });

  it('the ring follows the merges, stays complete while the vegetable is shown, then starts over', () => {
    const s = setup([null, null, null], makeSim());
    s.merge(4);
    s.flow.frame();
    expect(ui.ring.at(-1)).toEqual({ merges: 4, every: 10, full: false });
    s.merge(6);
    s.award('pea');
    s.flow.frame();
    expect(ui.ring.at(-1)).toEqual({ merges: 10, every: 10, full: false });
    ui.plays[0]?.beats.flying();
    expect(ui.ring.at(-1)).toEqual({ merges: 0, every: 10, full: false });
  });

  it('with every slot full the ring says full, a bonk shakes the bar, and the one-time hint shows once', () => {
    const seen = new Set<string>();
    const s = setup(['pea', 'potato', 'radish'], makeSim(), seen);
    s.flow.frame();
    expect(ui.ring.at(-1)?.full).toBe(true);
    s.award('tomato');
    s.flow.frame();
    expect(ui.plays[0]?.spec.slot).toBeNull();
    expect(s.slots).toEqual(['pea', 'potato', 'radish']);
    ui.plays[0]?.beats.bonked();
    expect(ui.bonks).toBe(1);
    expect(ui.cues).toContain('powerBonk');
    expect(ui.said.at(-1)).toEqual({
      text: 'Bar full: use a power-up',
      hint: true,
    });
    expect(seen.has('powerFull')).toBe(true);
    const again = setup(['pea', 'potato', 'radish'], makeSim(), seen);
    again.award('tomato');
    again.flow.frame();
    ui.plays[0]?.beats.bonked();
    expect(ui.bonks).toBe(1);
    expect(ui.said.some((l) => l.hint)).toBe(false);
  });

  it('using one while full makes the ring leave the Full state', () => {
    const s = setup(['pea', 'potato', 'radish'], makeSim());
    s.flow.frame();
    expect(ui.ring.at(-1)?.full).toBe(true);
    ui.slotTap?.(2);
    s.taps()?.tap(0, 3);
    expect(s.slots[2]).toBeNull();
    s.flow.frame();
    expect(ui.ring.at(-1)?.full).toBe(false);
  });
});
