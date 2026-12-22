import { t } from '../text';
import { el } from './dom';

export interface Hints {
  /** The first-play hint: how to throw and merge, with a label on the dashed line. */
  showPlay: (lineTop: () => { y: number; right: number } | null) => void;
  hidePlay: () => void;
  /** A one-line explanation that fades by itself. */
  flash: (text: string) => void;
  hideAll: () => void;
  /** A picture without words over a block hit too softly: flick it down, harder. (x, y) in page pixels. */
  harder: (x: number, y: number) => void;
}

const FLASH_MS = 4200;
const HARDER_MS = 2200;
/** A fruit with speed lines behind it and a fat arrow ahead: it flies down fast. */
const HARDER_ART =
  '<svg viewBox="0 0 64 96" aria-hidden="true">' +
  '<path class="hint-speed" d="M20 4v14M32 0v14M44 4v14"/>' +
  '<circle cx="32" cy="36" r="17"/>' +
  '<path d="M23 57h18v15h13L32 94 10 72h13z"/></svg>';
/** Gap between the jar's right wall and the line label, in CSS pixels. */
const WALL_INSET = 14;

/** Hints over the game. They never take taps: the player plays on and the hint goes away. */
export function createHints(host: HTMLElement): Hints {
  const play = el('div', 'hint-play');
  play.hidden = true;
  play.setAttribute('role', 'note');
  play.append(el('p', 'hint-aim', t('hint.aim')), el('p', 'hint-merge', t('hint.merge')));
  const line = el('p', 'hint-line', t('hint.line'));
  line.hidden = true;
  const flash = el('p', 'hint-flash');
  flash.hidden = true;
  flash.setAttribute('role', 'status');
  const harder = el('div', 'hint-harder');
  harder.hidden = true;
  harder.setAttribute('role', 'img');
  harder.setAttribute('aria-label', t('hint.harder'));
  harder.innerHTML = HARDER_ART;
  host.append(play, line, flash, harder);
  let harderTimer = 0;
  let flashTimer = 0;
  return {
    showPlay(lineTop) {
      play.hidden = false;
      const top = lineTop();
      line.hidden = top === null;
      if (top !== null) {
        line.style.top = `${String(top.y)}px`;
        // Just inside the jar's right wall, whatever the screen width.
        line.style.right = `${String(host.clientWidth - top.right + WALL_INSET)}px`;
      }
    },
    hidePlay() {
      play.hidden = true;
      line.hidden = true;
    },
    flash(text) {
      flash.textContent = text;
      flash.hidden = false;
      window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => {
        flash.hidden = true;
      }, FLASH_MS);
    },
    harder(x, y) {
      harder.style.left = `${String(x)}px`;
      harder.style.top = `${String(y)}px`;
      harder.hidden = true;
      harder.getBoundingClientRect(); // a layout now restarts the animation
      harder.hidden = false;
      window.clearTimeout(harderTimer);
      harderTimer = window.setTimeout(() => {
        harder.hidden = true;
      }, HARDER_MS);
    },
    hideAll() {
      harder.hidden = true;
      window.clearTimeout(harderTimer);
      play.hidden = true;
      line.hidden = true;
      flash.hidden = true;
      window.clearTimeout(flashTimer);
    },
  };
}
