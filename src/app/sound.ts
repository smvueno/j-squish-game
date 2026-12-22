import type { GameAudio } from '../audio';
import type { GameStorage } from '../storage';
import type { Hud } from '../ui';

/** What counts as a button press: it gets the soft tap. */
const PRESSABLE = 'button, a.big, a.link-button';

/**
 * The sound button, starting sound on the first tap or key (browsers allow it only then), and the one
 * soft tap (with a tiny buzz) for every button in the game.
 */
export function wireSound(
  audio: GameAudio,
  hud: Hud,
  storage: Pick<GameStorage, 'saveMuted'>,
  signal: AbortSignal,
  buzz: () => void,
): (on: boolean) => void {
  hud.setSound(!audio.muted());
  const setSound = (on: boolean) => {
    audio.unlock();
    audio.setMuted(!on);
    storage.saveMuted(!on);
    hud.setSound(on);
  };
  hud.onSoundToggle(() => {
    setSound(audio.muted());
  });
  for (const type of ['pointerdown', 'pointerup', 'keydown'] as const)
    window.addEventListener(
      type,
      () => {
        audio.unlock();
      },
      { capture: true, signal },
    );
  // After the button's own handler (bubble phase), so turning sound on is heard.
  window.addEventListener(
    'click',
    (e) => {
      if (!(e.target instanceof Element) || !e.target.closest(PRESSABLE)) return;
      audio.ui();
      buzz();
    },
    { signal },
  );
  return setSound;
}
