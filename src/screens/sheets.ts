import { t } from '../text';
import { button, createLayer, el } from './dom';

export interface PauseSheet {
  show: () => void;
  hide: () => void;
}

/** Pause menu: Resume, Restart, a way out (Quit to trail in a level, Home in endless), the fruit chain and, when the build has it, Settings and, in developer mode, Developer tuning. */
export function createPauseSheet(
  host: HTMLElement,
  on: {
    resume: () => void;
    restart: () => void;
    quit: () => void;
    tuning: () => void;
    settings: () => void;
  },
  quitLabel: string,
  /** The "what merges into what" strip shown under the buttons. */
  strip: HTMLElement,
): PauseSheet {
  const resume = () => {
    layer.close();
    on.resume();
  };
  // Back (Escape) on the pause menu resumes.
  const layer = createLayer(host, 'pause', 'centre', undefined, resume);
  layer.panel.classList.add('card', 'small');
  layer.panel.append(
    el('h2', 'card-title', t('pause.title')),
    button('big primary', t('pause.resume'), resume),
    button('big', t('pause.restart'), () => {
      layer.close();
      on.restart();
    }),
    button('big', quitLabel, () => {
      layer.close();
      on.quit();
    }),
    strip,
    button('link-button pause-settings', t('pause.settings'), on.settings),
    button('link-button pause-settings dev-only', t('pause.tuning'), on.tuning),
  );
  return { show: layer.open, hide: layer.close };
}
