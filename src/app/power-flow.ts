import type { FruitDef, Tuning } from '../content';
import {
  aimOf,
  magnetPairs,
  sameKind,
  smallFruits,
  type Award,
  type PowerSettings,
  type PowerupId,
  type Target,
} from '../powerups';
import { createArrivals, createTray, createVegFx } from '../screens';
import type { Snapshot } from '../sim';
import type { GameStorage } from '../storage';
import { t } from '../text';
import { clampToJar, effectArea, fruitAt, inJar, tapSlot, targetAt } from './arming';

import type { PowerHost } from './play';

/** The onion's burst of feel (ring, sound) is this big, world units: the jar-wide ripple is drawn by veg-fx. */
const ONION_FEEL_RADIUS = 2.2;
/** How long the label of a long-pressed slot stays, in ms. */
const INFO_MS = 4500;
/** How long the one-time "bar is full" hint stays, in ms. */
const FULL_HINT_MS = 6500;

/** While set, taps on the jar go here (world position) instead of throwing; hover shows the preview. */
export interface JarTaps {
  tap(x: number, y: number): void;
  hover(x: number, y: number): void;
}

export interface PowerFlowDeps {
  host: HTMLElement;
  chain: readonly FruitDef[];
  latest: () => Snapshot;
  tuning: () => Tuning;
  /** The Power-ups values in force now (the panel's in endless, the canonical ones in levels). */
  powerSettings: () => PowerSettings;
  tapMode: (taps: JarTaps | null) => void;
  /** The power-ups of the run that is on, or null (none, or the run has ended). */
  powers: () => PowerHost | null;
  /** A power-up was armed or disarmed: the loop pauses or goes on. */
  changed: () => void;
  /** World point to page point, and page pixels per world unit. */
  toPage: (x: number, y: number) => { x: number; y: number };
  ppu: () => number;
  /** A power-up fired: its feel recipe (particles, shake, haptics, sound) at its effect area. */
  fired: (id: PowerupId, area: { x: number; y: number; radius: number }) => void;
  /** A power-up arriving: it pops out, it lands in its slot, it bonks the full bar (sound and feel). */
  cue: (event: 'powerArrive' | 'powerLand' | 'powerBonk') => void;
  storage: Pick<GameStorage, 'seen' | 'markSeen'>;
}

/**
 * Power-ups on screen: the tray of three slots with its progress ring, a new one arriving by itself
 * (it pops out at the merge, flies into its slot or bonks the full bar; the game never waits for it),
 * arming one (the game waits, a preview shows what it will hit), firing it at a tap, and cancelling.
 */
export function createPowerFlow(d: PowerFlowDeps) {
  let armed: number | null = null;
  /** The first-time hint over the tray is up. */
  let hintOn = false;
  let nudge: string | null = null;
  /** The nudge is the one-time "bar is full" hint: drawn as the pill that points at the slots. */
  let nudgeIsHint = false;
  /** Slots whose vegetable is still flying in: the tray shows them empty until it lands. */
  const pending = new Set<number>();
  /** Arrivals showing big: the ring stays complete until they start to fly. */
  let holding = 0;
  /** The slot whose label a long press is showing, or null. */
  let info: number | null = null;
  let infoTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
  let nudgeTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
  let shownLine = '';
  const fx = createVegFx(d.host);

  /** The slots as the player sees them: one still flying in is empty. */
  function shownSlots() {
    const real = d.powers()?.slots() ?? [null, null, null];
    return real.map((s, i) => (pending.has(i) ? null : s));
  }

  /** The jar's play area on the page: every effect is drawn and cut off inside it. */
  function jarBox() {
    const j = d.tuning().jar;
    const a = d.toPage(-j.width / 2, j.height);
    const b = d.toPage(j.width / 2, 0);
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  }

  /**
   * What sits next to the slots: a nudge, else the label of the selected vegetable (what it does
   * and the next step), else the label of a long-pressed one, else the first-time hint.
   */
  function line() {
    const slots = shownSlots();
    const id = armed === null ? null : (slots[armed] ?? null);
    const peek = armed === null && info !== null ? (slots[info] ?? null) : null;
    const shown = nudge === null ? (id ?? peek) : null;
    const showHint = hintOn && nudge === null && shown === null;
    const key = `${nudge ?? ''}|${shown ?? ''}|${String(id !== null)}|${String(showHint)}`;
    if (key === shownLine) return;
    shownLine = key;
    tray.card(
      shown === null
        ? null
        : {
            name: t(`powerup.${shown}.name`),
            does: t(`powerup.${shown}.text`),
            step:
              id === null
                ? t('tray.selectHint')
                : `${t(`powerup.${id}.step`)} · ${t('tray.cancel')}`,
            slot: armed ?? info ?? 0,
          },
    );
    if (shown !== null) tray.say(null);
    else tray.say(nudge ?? (showHint ? t('hint.powerup') : null), showHint || nudgeIsHint);
  }

  function say(text: string, ms = 1700, asHint = false) {
    nudge = text;
    nudgeIsHint = asHint;
    shownLine = '';
    globalThis.clearTimeout(nudgeTimer);
    nudgeTimer = globalThis.setTimeout(() => {
      nudge = null;
      nudgeIsHint = false;
      line();
    }, ms);
    line();
  }

  const arrivals = createArrivals({ slotRect: (i) => tray.slotRect(i) }, jarBox);

  /** A new power-up: it pops out at the merge, then flies to its slot or bonks the full bar. */
  function arrive(a: Award) {
    const from = d.toPage(a.at.x, a.at.y);
    if (a.slot !== null) pending.add(a.slot);
    holding++;
    sync();
    arrivals.play(
      { id: a.id, from, slot: a.slot },
      {
        revealed: () => {
          d.cue('powerArrive');
        },
        flying: () => {
          holding = Math.max(0, holding - 1);
          sync();
        },
        landed: (slot) => {
          pending.delete(slot);
          sync();
          tray.landed(slot);
          d.cue('powerLand');
          if (!d.storage.seen('powerup')) {
            d.storage.markSeen('powerup');
            hintOn = true;
            line();
          }
        },
        bonked: () => {
          tray.bonk();
          d.cue('powerBonk');
          if (!d.storage.seen('powerFull')) {
            d.storage.markSeen('powerFull');
            hintOn = false;
            say(t('hint.full'), FULL_HINT_MS, true);
          }
        },
        done: () => undefined,
      },
    );
  }

  function hideInfo() {
    globalThis.clearTimeout(infoTimer);
    info = null;
  }

  const tray = createTray(
    d.host,
    (slot) => {
      const p = d.powers();
      if (!p || pending.has(slot)) return;
      hintOn = false;
      hideInfo();
      const tap = tapSlot(armed, slot, shownSlots());
      if (tap.kind === 'cancel') disarm();
      else if (tap.kind === 'arm') arm(tap.slot);
      else line();
    },
    (slot) => {
      // A long press tells what a vegetable does and selects nothing.
      if (armed !== null || pending.has(slot) || !d.powers()?.slots()[slot]) return;
      hintOn = false;
      info = slot;
      globalThis.clearTimeout(infoTimer);
      infoTimer = globalThis.setTimeout(() => {
        info = null;
        line();
      }, INFO_MS);
      line();
    },
  );
  tray.show(true);

  function sync() {
    const slots = shownSlots();
    if (!slots.some((s) => s !== null)) hintOn = false;
    tray.set(slots, armed);
    const progress = d.powers()?.progress();
    const every = progress?.every ?? 1;
    const full = !slots.includes(null);
    tray.ring(holding > 0 ? every : (progress?.merges ?? 0), every, full);
    line();
  }

  function arm(slot: number) {
    const id = d.powers()?.slots()[slot];
    if (!id) return;
    armed = slot;
    nudge = null;
    hideInfo();
    // The onion shows what it will pop as soon as it is selected.
    if (id === 'onion') preview(id, 0, 0);
    d.tapMode({
      tap: (x, y) => {
        // Only a tap inside the jar fires; anywhere else keeps it armed.
        if (!inJar(d.tuning(), x, y)) {
          say(t('tray.outside'));
          return;
        }
        const target = targetAt(id, d.latest().fruits, d.chain, x, y);
        if (target) fire(slot, target);
      },
      hover: (x, y) => {
        preview(id, x, y);
      },
    });
    sync();
    d.changed();
  }

  function disarm() {
    armed = null;
    nudge = null;
    fx.hidePreview();
    d.tapMode(null);
    sync();
    d.changed();
  }

  function pageLinks(pairs: readonly [{ x: number; y: number }, { x: number; y: number }][]) {
    return pairs.map(([a, b]) => [d.toPage(a.x, a.y), d.toPage(b.x, b.y)] as const);
  }

  const jar = () => d.tuning().jar;

  /** A fruit's highlight on the page: its real size and a little more. */
  function mark(f: { x: number; y: number; tier: number }) {
    const at = d.toPage(f.x, f.y);
    return { ...at, radius: ((d.chain[f.tier]?.radius ?? 0) + 0.06) * d.ppu() };
  }

  function preview(id: PowerupId, x: number, y: number) {
    fx.setBounds(jarBox());
    if (id === 'onion') {
      fx.preview(
        'none',
        0,
        0,
        0,
        undefined,
        smallFruits(d.latest().fruits, d.powerSettings()).map(mark),
      );
      return;
    }
    if (id === 'cabbage') {
      // The fruit under the finger and every other of its kind, with faint lines to it.
      const f = inJar(d.tuning(), x, y) ? fruitAt(d.latest().fruits, d.chain, x, y) : null;
      const kin = f ? sameKind(d.latest().fruits, f.id) : [];
      if (!f || kin.length < 2) {
        fx.hidePreview();
        return;
      }
      const at = d.toPage(f.x, f.y);
      fx.preview(
        'fruit',
        at.x,
        at.y,
        ((d.chain[f.tier]?.radius ?? 0) + 0.06) * d.ppu(),
        pageLinks(kin.slice(1).map((k) => [f, k] as const)),
        kin.slice(1).map(mark),
      );
      return;
    }
    if (aimOf(id) === 'spot') {
      const c = clampToJar(d.tuning(), x, y);
      const a = effectArea(
        id,
        { kind: 'spot', x: c.x, y: c.y },
        [],
        d.chain,
        d.powerSettings(),
        jar(),
      );
      const at = d.toPage(a.x, a.y);
      // The tomato also shows the pairs it would pull together inside the ring.
      const links =
        id === 'tomato'
          ? pageLinks(magnetPairs(d.latest().fruits, c, d.powerSettings()))
          : undefined;
      fx.preview('ring', at.x, at.y, a.radius * d.ppu(), links);
      return;
    }
    const f = inJar(d.tuning(), x, y) ? fruitAt(d.latest().fruits, d.chain, x, y) : null;
    if (!f) {
      fx.hidePreview();
      return;
    }
    const at = d.toPage(f.x, f.y);
    fx.preview('fruit', at.x, at.y, ((d.chain[f.tier]?.radius ?? 0) + 0.06) * d.ppu());
  }

  function fire(slot: number, target: Target | null) {
    const p = d.powers();
    const id = p?.slots()[slot];
    if (!p || !id) return;
    // Read where the target is before the power-up changes the jar.
    const area = effectArea(id, target, d.latest().fruits, d.chain, d.powerSettings(), jar());
    const top = d.chain.length - 1;
    const f = target?.kind === 'fruit' ? d.latest().fruits.find((q) => q.id === target.id) : null;
    // The tomato shows exactly which fruits it pulls together: read them before it acts.
    const pairs =
      id === 'tomato' && target?.kind === 'spot'
        ? magnetPairs(d.latest().fruits, target, d.powerSettings())
        : [];
    // The cabbage draws a streak from every fruit it takes to the tapped one.
    const kin = id === 'cabbage' && f ? sameKind(d.latest().fruits, f.id).slice(1) : [];
    const links =
      id === 'tomato'
        ? pageLinks(pairs)
        : f && kin.length > 0
          ? pageLinks(kin.map((k) => [f, k] as const))
          : undefined;
    if (!p.use(slot, target)) {
      if (f?.trapped && (id === 'potato' || id === 'cabbage')) say(t('tray.trapped'));
      else if (id === 'potato' && f?.tier === top) say(t('tray.growTop'));
      else if (id === 'tomato') say(t('tray.noPairs'));
      else if (id === 'cabbage') say(t('tray.noKin'));
      else if (id === 'onion') say(t('tray.noSmall'));
      return;
    }
    fx.setBounds(jarBox());
    const at = d.toPage(area.x, area.y);
    fx.fire(id, at.x, at.y, area.radius * d.ppu(), links);
    // The onion's ripple ring is drawn by the jar-clipped effect; the feel ring stays small.
    d.fired(id, id === 'onion' ? { ...area, radius: ONION_FEEL_RADIUS } : area);
    if (armed !== null) disarm();
    else {
      sync();
      d.changed();
    }
  }

  return {
    /** Whether the game should wait: a power-up is armed. An arrival never makes it wait. */
    active: () => armed !== null,
    /** Puts an armed power-up back: it stays in its slot, unused. */
    cancel() {
      if (armed !== null) disarm();
    },
    /** Every frame while playing: the tray and ring follow the run, and new arrivals start. */
    frame() {
      // The run ended (game over, won, lost) with one armed: it goes back, not lost.
      if (armed !== null && !d.powers()) disarm();
      const p = d.powers();
      if (p) for (const a of p.takeAwards()) arrive(a);
      sync();
    },
    /** Arrivals on screen now. */
    arriving: () => arrivals.busy(),
    /** Closes everything, for a new run or leaving. */
    close() {
      arrivals.clear();
      pending.clear();
      holding = 0;
      fx.clear();
      hintOn = false;
      hideInfo();
      globalThis.clearTimeout(nudgeTimer);
      nudge = null;
      nudgeIsHint = false;
      if (armed !== null) disarm();
      sync();
    },
    /** The tray shows the slots now (after one was filled from outside). */
    refresh: sync,
    /** Height of the tray, for fitting the jar above it. */
    trayHeight: () => tray.height(),
  };
}
