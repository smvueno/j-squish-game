import { veg, vegSvg } from '../art';
import type { PowerupId } from '../powerups';
import { t } from '../text';
import { el, pageRect, pageZoom } from './dom';
import { createRing } from './ring';

export interface Tray {
  /** Show what each slot holds; `armed` is the slot that is selected, or null. */
  set(slots: readonly (PowerupId | null)[], armed: number | null): void;
  /**
   * The line over the slots (null empties it; its room stays, so the tray never changes height).
   * `hint` draws it as a pill pointing down at the slots.
   */
  say(line: string | null, hint?: boolean): void;
  /**
   * The label next to the slots for the selected (or long-pressed) vegetable: name, what it does and
   * the next step. Null removes it. It takes the place of the line, which it hides.
   */
  card(info: TrayCard | null): void;
  /**
   * The progress ring beside the slots: `merges` of `every` done (a smooth fill). `full` is the
   * "Full" state: the ring area says Full and the slots keep a gentle pulse. The ring pulses a
   * little each time `merges` goes up.
   */
  ring(merges: number, every: number, full: boolean): void;
  /** A vegetable has landed in `slot`: it bounces and glows. */
  landed(slot: number): void;
  /** A vegetable hit the full bar: the three slots shake and a "Full!" label shows for a moment. */
  bonk(): void;
  /** Page rectangle of a slot's picture, for effects. */
  slotRect(slot: number): { left: number; top: number; width: number; height: number } | null;
  /** Height the tray takes at the foot of the screen, in CSS pixels. */
  height(): number;
  show(on: boolean): void;
}

/** The words of the label: all from the text data. */
export interface TrayCard {
  name: string;
  does: string;
  step: string;
  /** The slot the label points at. */
  slot: number;
}

/** How long a landed slot glows, and the "Full!" label stays, in ms. */
const GLOW_MS = 1100;
const TAG_MS = 1300;
/** How long a finger rests on a slot before it counts as a long press, in ms. */
const HOLD_MS = 450;

/** Three round slots in a compact bar at the foot of the screen, under the jar, in thumb reach. */
export function createTray(
  host: HTMLElement,
  onSlot: (slot: number) => void,
  onInfo: (slot: number) => void,
): Tray {
  const root = el('nav', 'tray');
  root.setAttribute('aria-label', t('tray.label'));
  root.hidden = true;
  const line = el('p', 'tray-line');
  line.classList.add('quiet');
  line.setAttribute('role', 'status');
  const label = el('div', 'tray-card');
  label.setAttribute('role', 'status');
  label.hidden = true;
  const top = el('div', 'tray-top');
  top.append(line, label);
  const row = el('div', 'tray-slots');
  const ring = createRing();
  const bar = el('div', 'tray-bar');
  bar.append(ring.root, row);
  const fullTag = el('p', 'tray-full-tag', t('arrive.full'));
  fullTag.hidden = true;
  bar.append(fullTag);
  root.append(top, bar);
  host.append(root);
  let tagTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
  const shown: (string | null)[] = [];
  const buttons: HTMLButtonElement[] = [];

  function slot(i: number) {
    let b = buttons[i];
    if (!b) {
      b = el('button', 'tray-slot');
      b.type = 'button';
      b.append(el('span', 'tray-pic'), el('span', 'tray-name'));
      // A long press shows what the vegetable does without selecting it; the click after it is dropped.
      let hold: ReturnType<typeof globalThis.setTimeout> | undefined;
      let held = false;
      b.addEventListener('pointerdown', () => {
        held = false;
        globalThis.clearTimeout(hold);
        hold = globalThis.setTimeout(() => {
          held = true;
          onInfo(i);
        }, HOLD_MS);
      });
      for (const end of ['pointerup', 'pointerleave', 'pointercancel'])
        b.addEventListener(end, () => {
          globalThis.clearTimeout(hold);
        });
      b.addEventListener('contextmenu', (e) => {
        e.preventDefault();
      });
      b.addEventListener('click', () => {
        if (held) held = false;
        else onSlot(i);
      });
      row.append(b);
      buttons[i] = b;
    }
    return b;
  }

  return {
    set(slots, armed) {
      slots.forEach((id, i) => {
        const b = slot(i);
        const face = armed === i ? 'ready' : 'idle';
        const key = id === null ? null : `${id}/${face}`;
        b.classList.toggle('armed', armed === i);
        b.classList.toggle('empty', id === null);
        if (shown[i] === key) return;
        shown[i] = key;
        const pic = b.querySelector('.tray-pic');
        const name = b.querySelector('.tray-name');
        if (!pic || !name) return;
        if (id === null) {
          pic.innerHTML = '';
          // The dashed circle says "empty"; the words are for screen readers only.
          name.textContent = '';
          b.setAttribute('aria-label', t('tray.empty'));
          b.style.removeProperty('--tint');
        } else {
          pic.innerHTML = vegSvg(veg, id, face);
          name.textContent = t(`powerup.${id}.short`);
          b.setAttribute('aria-label', t('tray.slot', { name: t(`powerup.${id}.name`) }));
          b.style.setProperty('--tint', veg.veg[id]?.tint ?? '');
        }
      });
    },
    say(text, hint = false) {
      line.classList.toggle('quiet', text === null);
      line.classList.toggle('hint', hint && text !== null);
      line.textContent = text ?? '';
    },
    card(info) {
      label.hidden = info === null;
      if (info === null) return;
      const head = el('p', 'tray-card-head');
      head.append(el('b', 'tray-card-name', info.name), ` · ${info.does}`);
      label.replaceChildren(head, el('p', 'tray-card-step', info.step));
      // The pointer under the label aims at the slot's centre.
      const b = buttons[info.slot];
      if (b) {
        const box = label.getBoundingClientRect();
        const at = b.getBoundingClientRect();
        if (box.width > 0)
          label.style.setProperty(
            '--point',
            `${String((at.left + at.width / 2 - box.left) * pageZoom())}px`,
          );
      }
    },
    ring(merges, every, full) {
      ring.set(merges, every, full);
      row.classList.toggle('full', full);
    },
    landed(i) {
      const b = slot(i);
      for (const c of ['arrived', 'glow']) b.classList.remove(c);
      b.getBoundingClientRect(); // restart the animations
      b.classList.add('arrived', 'glow');
      globalThis.setTimeout(() => {
        b.classList.remove('glow');
      }, GLOW_MS);
    },
    bonk() {
      row.classList.remove('bonk');
      row.getBoundingClientRect();
      row.classList.add('bonk');
      fullTag.hidden = false;
      fullTag.classList.remove('show');
      fullTag.getBoundingClientRect();
      fullTag.classList.add('show');
      globalThis.clearTimeout(tagTimer);
      tagTimer = globalThis.setTimeout(() => {
        fullTag.hidden = true;
        row.classList.remove('bonk');
      }, TAG_MS);
    },
    slotRect: (i) => {
      const r = buttons[i]?.querySelector('.tray-pic')?.getBoundingClientRect();
      return r ? pageRect(r) : null;
    },
    height: () => (root.hidden ? 0 : root.getBoundingClientRect().height),
    show(on) {
      root.hidden = !on;
    },
  };
}
