import type { InstallView, Installer } from '../platform';
import { t } from '../text';
import { button, createLayer, el } from './dom';

export interface InstallUiDeps {
  host: HTMLElement;
  installer: Pick<Installer, 'view' | 'subscribe' | 'tap'>;
  /** Called on every tap of an install button. */
  onTap: () => void;
}

export interface InstallUi {
  /** A new install button with its "Installed" note. It shows and hides itself as the situation changes. */
  make: () => HTMLElement;
}

const SHARE_ICON =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 20V4M10 9.5 16 4l6 5.5"/><path d="M11 13H9a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3v-9a3 3 0 0 0-3-3h-2"/></svg>';
const ADD_ICON =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="5" width="22" height="22" rx="6"/><path d="M16 11v10M11 16h10"/></svg>';

const NOTE_MS = 4000;

const LABEL: Record<InstallView, string> = {
  hidden: '',
  installed: '',
  prompt: 'install.button',
  'ios-steps': 'install.iosButton',
  'ios-open-safari': 'install.safariButton',
  'manual-menu': 'install.howButton',
  'manual-dock': 'install.howButton',
};

/** The install button for the home screen and settings, and the small sheet that says how where the browser has no prompt. */
export function createInstallUi(d: InstallUiDeps): InstallUi {
  const sheet = createLayer(d.host, 'install', 'centre', () => {
    sheet.close();
  });
  sheet.panel.classList.add('card', 'small', 'install-sheet');
  const title = el('h2', 'card-title');
  const body = el('div', 'install-body');
  sheet.panel.append(
    title,
    body,
    button('big primary', t('install.close'), () => {
      sheet.close();
    }),
  );

  const step = (n: number, icon: string, text: string) => {
    const row = el('div', 'install-step');
    const tile = el('span', 'install-tile');
    tile.innerHTML = icon;
    row.append(el('span', 'install-num', String(n)), tile, el('span', 'install-text', text));
    return row;
  };
  const fill = (v: InstallView) => {
    body.replaceChildren();
    if (v === 'ios-steps') {
      title.textContent = t('install.iosTitle');
      body.append(
        step(1, SHARE_ICON, t('install.iosStep1')),
        step(2, ADD_ICON, t('install.iosStep2')),
      );
      return;
    }
    const [head, text] =
      v === 'ios-open-safari'
        ? ['install.safariTitle', 'install.safariBody']
        : v === 'manual-dock'
          ? ['install.dockTitle', 'install.dockBody']
          : ['install.menuTitle', 'install.menuBody'];
    title.textContent = t(head);
    body.append(el('p', 'install-line', t(text)));
  };

  const views: ((v: InstallView) => void)[] = [];
  d.installer.subscribe((v) => {
    for (const f of views) f(v);
  });

  return {
    make() {
      const box = el('div', 'install');
      const btn = button('install-btn', '', () => {
        d.onTap();
        void d.installer.tap().then((r) => {
          if (r !== 'sheet') return;
          fill(d.installer.view());
          sheet.open();
        });
      });
      const note = el('p', 'install-note', t('install.done'));
      note.hidden = true;
      note.setAttribute('role', 'status');
      box.append(btn, note);
      let timer = 0;
      const show = (v: InstallView) => {
        const key = LABEL[v];
        btn.hidden = key === '';
        if (key) btn.textContent = t(key);
        window.clearTimeout(timer);
        note.hidden = v !== 'installed';
        if (v === 'installed') {
          timer = window.setTimeout(() => {
            note.hidden = true;
            box.hidden = true;
          }, NOTE_MS);
        }
        box.hidden = v === 'hidden';
      };
      views.push(show);
      show(d.installer.view());
      return box;
    },
  };
}
