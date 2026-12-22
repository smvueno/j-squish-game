import { t } from '../text';
import { button, createLayer, el } from './dom';

export interface Toggle {
  get: () => boolean;
  set: (on: boolean) => void;
}

/** Whether the game can be played without internet: `none` where there is no offline copy at all (test builds). */
export type OfflineState = 'none' | 'preparing' | 'ready';

export interface OfflineStatus {
  get: () => OfflineState;
  subscribe: (cb: () => void) => void;
}

export interface SettingsDeps {
  host: HTMLElement;
  sound: Toggle;
  vibration: Toggle;
  /** Calmer effects: the reduced-motion preset. */
  calm: Toggle;
  version: string;
  offline: OfflineStatus;
  /** A new install button; it hides itself when there is nothing to install. */
  installButton: () => HTMLElement;
  /** Opens the feedback card; no button when null. */
  onFeedback: (() => void) | null;
  /** Deletes the player's levels and stars (after the sheet's own confirm step). */
  onResetProgress: () => void;
  onPrivacy: () => void;
}

export interface SettingsSheet {
  show: () => void;
  hide: () => void;
}

/** A row with a label and an on/off switch, big enough for a thumb. */
function toggleRow(label: string, note: string | null, toggle: Toggle) {
  const row = button('set-row', '', () => {
    toggle.set(!toggle.get());
    sync();
  });
  row.setAttribute('role', 'switch');
  const text = el('span', 'set-name', label);
  if (note) text.append(el('small', 'set-note', note));
  const state = el('span', 'set-state');
  row.append(text, state);
  function sync() {
    const on = toggle.get();
    row.setAttribute('aria-checked', String(on));
    state.textContent = on ? t('settings.on') : t('settings.off');
  }
  return { row, sync };
}

/** The player's settings: sound, vibration, calmer effects, reset progress, privacy and the version. */
export function createSettings(d: SettingsDeps): SettingsSheet {
  const layer = createLayer(d.host, 'settings', 'centre', () => {
    layer.close();
  });
  layer.panel.classList.add('card', 'small', 'settings');
  const rows = [
    toggleRow(t('settings.sound'), null, d.sound),
    toggleRow(t('settings.vibration'), null, d.vibration),
    toggleRow(t('settings.calm'), null, d.calm),
  ];

  const offline = el('p', 'set-offline');
  offline.setAttribute('role', 'status');
  const syncOffline = () => {
    const s = d.offline.get();
    offline.hidden = s === 'none';
    offline.textContent = t(s === 'ready' ? 'settings.offlineReady' : 'settings.offlinePreparing');
  };
  d.offline.subscribe(syncOffline);
  syncOffline();

  const reset = button('big', t('settings.reset'), () => {
    reset.hidden = true;
    sure.hidden = false;
  });
  const sure = el('div', 'set-sure');
  sure.hidden = true;
  const back = () => {
    sure.hidden = true;
    reset.hidden = false;
  };
  const done = el('p', 'set-done');
  done.hidden = true;
  done.setAttribute('role', 'status');
  sure.append(
    el('p', 'set-sure-text', t('settings.resetSure')),
    button('big danger', t('settings.resetYes'), () => {
      d.onResetProgress();
      back();
      done.textContent = t('settings.resetDone');
      done.hidden = false;
    }),
    button('big', t('settings.resetNo'), back),
  );

  const links = el('div', 'set-links');
  if (d.onFeedback) links.append(button('link-button', t('feedback.button'), d.onFeedback));
  links.append(button('link-button', t('settings.privacy'), d.onPrivacy));

  layer.panel.append(
    el('h2', 'card-title', t('settings.title')),
    ...rows.map((r) => r.row),
    offline,
    d.installButton(),
    reset,
    sure,
    done,
    links,
    button('big primary', t('settings.close'), layer.close),
    el('p', 'set-version', t('settings.version', { v: d.version })),
  );
  return {
    show() {
      for (const r of rows) r.sync();
      back();
      done.hidden = true;
      layer.open();
    },
    hide: layer.close,
  };
}
