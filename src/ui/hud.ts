import { num, t } from '../text';
import './ui.css';

const SCORE_BUMP = [
  { transform: 'scale(1)' },
  { transform: 'scale(1.12)' },
  { transform: 'scale(1)' },
];
const BUMP_MS = 140;

function byId<T extends HTMLElement>(id: string, kind: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof kind)) throw new Error(`index.html has no <${kind.name}> with id ${id}`);
  return el;
}

export interface Hud {
  /** Height in CSS pixels the renderer must keep free above the jar. */
  height(): number;
  setScore(n: number): void;
  setBest(n: number): void;
  /** The next fruit's picture in the Next capsule. */
  setNext(url: string, name: string): void;
  ready(): void;
  /** Opens the dialog with the score at 0; setOverScore rolls it up. */
  /** `mult` is the highest multiplier of the run ("x8"), null when the board was never cleared. */
  showGameOver(best: number, onAgain: () => void, mult: string | null): void;
  setOverScore(n: number): void;
  /** The rolled-up score beat the old best: the label turns into a "New best!" sticker. */
  celebrateBest(): void;
  /** The dialog's buttons ignore taps (the player may still be tapping to throw). */
  lockGameOver(locked: boolean): void;
  hideGameOver(): void;
  /** Shows whether sound is on. */
  setSound(on: boolean): void;
  /** Called when the player taps the sound button. */
  onSoundToggle(handler: () => void): void;
  /** Called when the player taps Home on the game-over dialog. */
  onHome(handler: () => void): void;
}

/** The DOM around the canvas: score, best, loading cover and the game-over dialog. */
export function createHud(): Hud {
  const hud = byId('hud', HTMLElement);
  const score = byId('score', HTMLOutputElement);
  const best = byId('best', HTMLOutputElement);
  const loading = byId('loading', HTMLElement);
  const over = byId('over', HTMLDialogElement);
  const overScore = byId('over-score', HTMLOutputElement);
  const overBest = byId('over-best', HTMLElement);
  const overMult = byId('over-mult', HTMLElement);
  const sound = byId('sound', HTMLButtonElement);
  const nextPic = hud.querySelector<HTMLImageElement>('.hud-next-pic');
  const home = byId('home', HTMLButtonElement);
  home.textContent = t('over.home');
  // Every word on the page comes from the text data, none from index.html.
  const words: [string, string][] = [
    ['.score .label', t('hud.score')],
    ['.best .label', t('hud.best')],
    ['.next', t('hud.next')],
    ['#loading', t('home.loading')],
    ['#over-title', t('over.title')],
    ['#again', t('over.again')],
  ];
  for (const [selector, text] of words) {
    const target = document.querySelector(selector);
    if (target) target.textContent = text;
  }
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  let shown = '';
  let onAgain: (() => void) | null = null;

  over.addEventListener('close', () => {
    onAgain?.();
    onAgain = null;
  });
  // Escape would close the dialog without a new game; the only way out is the button.
  over.addEventListener('cancel', (e) => {
    e.preventDefault();
  });

  return {
    height: () => hud.offsetHeight,
    setNext(url, name) {
      if (!nextPic || nextPic.getAttribute('src') === url) return;
      nextPic.src = url;
      nextPic.alt = name;
    },
    setScore(n) {
      const text = num(n);
      if (text === shown) return;
      const first = shown === '';
      shown = text;
      score.value = text;
      if (!first && n > 0 && motion.matches) score.animate(SCORE_BUMP, BUMP_MS);
    },
    setBest(n) {
      best.value = num(n);
    },
    ready() {
      loading.hidden = true;
    },
    showGameOver(bestScore, again, mult) {
      overScore.value = '0';
      overMult.hidden = mult === null;
      overMult.textContent = mult === null ? '' : t('over.mult', { n: mult });
      overBest.textContent = t('over.best', { n: num(bestScore) });
      overBest.classList.remove('new-best');
      onAgain = again;
      over.showModal();
    },
    setOverScore(n) {
      const text = num(n);
      if (overScore.value !== text) overScore.value = text;
    },
    celebrateBest() {
      overBest.textContent = t('over.newBest');
      overBest.classList.add('new-best');
    },
    lockGameOver(locked) {
      const form = over.querySelector('form');
      if (form) form.inert = locked;
    },
    hideGameOver() {
      shown = '';
      if (over.open) {
        onAgain = null;
        over.close();
      }
    },
    setSound(on) {
      sound.setAttribute('aria-pressed', String(on));
    },
    onSoundToggle(handler) {
      sound.addEventListener('click', handler);
    },
    onHome(handler) {
      home.addEventListener('click', handler);
    },
  };
}
