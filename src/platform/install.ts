/**
 * Whether and how the player can put the game on their device. The decision is a plain function of
 * a snapshot of the environment; the controller keeps it live (the install prompt arriving, the game
 * being opened as an installed app) and handles the tap. Both take the environment as a parameter.
 */

export type InstallView =
  /** Nothing to offer: already installed, or no way to say anything useful. */
  | 'hidden'
  /** The browser offers its own install prompt. */
  | 'prompt'
  /** iPhone or iPad Safari (or another iOS browser that can add to the Home Screen): the Share steps. */
  | 'ios-steps'
  /** An iOS in-app browser that cannot add to the Home Screen: open Safari first. */
  | 'ios-open-safari'
  /** A browser with an install entry in its menu but no prompt of its own. */
  | 'manual-menu'
  /** Safari on a Mac: File, Add to Dock. */
  | 'manual-dock'
  /** Installed a moment ago in this page. */
  | 'installed';

export interface InstallSnapshot {
  /** Running as an installed app (display-mode standalone, or navigator.standalone on iOS). */
  standalone: boolean;
  /** An install prompt from the browser is waiting. */
  canPrompt: boolean;
  /** The game was installed during this visit. */
  justInstalled: boolean;
  /** The page can be installed at all (secure context). */
  secure: boolean;
  /** Enough time has passed that a missing install prompt is not just a late one. */
  settled: boolean;
  userAgent: string;
  platform: string;
  touchPoints: number;
}

const IN_APP =
  /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|MicroMessenger|Snapchat|TikTok|Pinterest|LinkedInApp|GSA\/|Messenger|WhatsApp/i;
const IOS_OTHER_BROWSERS = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/;

export function isIos(s: Pick<InstallSnapshot, 'userAgent' | 'platform' | 'touchPoints'>): boolean {
  if (/iPhone|iPad|iPod/.test(s.userAgent)) return true;
  // iPadOS asks for desktop sites by default and then calls itself a Mac with a touch screen.
  return s.platform === 'MacIntel' && s.touchPoints > 1;
}

export function detectInstall(s: InstallSnapshot): InstallView {
  if (s.standalone) return 'hidden';
  if (s.justInstalled) return 'installed';
  if (s.canPrompt) return 'prompt';
  if (isIos(s)) {
    if (IN_APP.test(s.userAgent)) return 'ios-open-safari';
    const safari = /Safari\//.test(s.userAgent);
    return safari || IOS_OTHER_BROWSERS.test(s.userAgent) ? 'ios-steps' : 'ios-open-safari';
  }
  if (!s.secure) return 'hidden';
  const ua = s.userAgent;
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua)) {
    return /Version\/(1[7-9]|[2-9]\d)/.test(ua) ? 'manual-dock' : 'hidden';
  }
  // A Chromium browser that sends a prompt does so within moments of the page loading.
  if (/Chrome|Chromium|Edg|OPR|SamsungBrowser/.test(ua))
    return s.settled ? 'manual-menu' : 'hidden';
  if (/Android/.test(ua) && /Firefox/.test(ua)) return 'manual-menu';
  return 'hidden';
}

/** The browser's install prompt event. */
export interface PromptEvent {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  preventDefault(): void;
}

/** What the controller needs from the page; the real one is `browserInstallHost`. */
export interface InstallHost {
  standalone(): boolean;
  secure(): boolean;
  userAgent(): string;
  platform(): string;
  touchPoints(): number;
  /** Called when the display mode changes (the game was opened as, or left, an installed app). */
  onDisplayChange(cb: () => void): void;
  onPrompt(cb: (e: PromptEvent) => void): void;
  onInstalled(cb: () => void): void;
  /** Runs `cb` once after `ms` milliseconds. */
  later(ms: number, cb: () => void): void;
}

export type TapResult = 'prompted' | 'sheet' | 'nothing';

export interface Installer {
  view(): InstallView;
  /** Called after every change of the view. */
  subscribe(cb: (v: InstallView) => void): void;
  /** The player tapped the install button. Must be called from the tap itself. */
  tap(): Promise<TapResult>;
}

const SETTLE_MS = 3000;

export function createInstaller(host: InstallHost): Installer {
  let deferred: PromptEvent | null = null;
  let justInstalled = false;
  let settled = false;
  let standalone = host.standalone();
  const listeners: ((v: InstallView) => void)[] = [];
  let last: InstallView = 'hidden';

  const compute = (): InstallView =>
    detectInstall({
      standalone,
      canPrompt: deferred !== null,
      justInstalled,
      secure: host.secure(),
      settled,
      userAgent: host.userAgent(),
      platform: host.platform(),
      touchPoints: host.touchPoints(),
    });
  const refresh = () => {
    const now = compute();
    if (now === last) return;
    last = now;
    for (const cb of listeners) cb(now);
  };
  last = compute();

  host.onDisplayChange(() => {
    standalone = host.standalone();
    refresh();
  });
  host.onPrompt((e) => {
    e.preventDefault();
    deferred = e;
    refresh();
  });
  host.onInstalled(() => {
    deferred = null;
    justInstalled = true;
    refresh();
  });
  host.later(SETTLE_MS, () => {
    settled = true;
    refresh();
  });

  return {
    view: () => last,
    subscribe: (cb) => {
      listeners.push(cb);
    },
    async tap() {
      const v = last;
      if (v === 'prompt' && deferred) {
        const e = deferred;
        // The browser lets an event be used once.
        deferred = null;
        try {
          await e.prompt();
          const { outcome } = await e.userChoice;
          if (outcome === 'accepted') justInstalled = true;
        } catch {
          // The browser refused to show it: fall back to what the menu offers.
        }
        refresh();
        return 'prompted';
      }
      return v === 'ios-steps' ||
        v === 'ios-open-safari' ||
        v === 'manual-menu' ||
        v === 'manual-dock'
        ? 'sheet'
        : 'nothing';
    },
  };
}

/** The real page: matchMedia, the install events, the user agent. */
export function browserInstallHost(): InstallHost {
  const media = window.matchMedia('(display-mode: standalone)');
  return {
    standalone: () =>
      media.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    secure: () => window.isSecureContext,
    userAgent: () => navigator.userAgent,
    platform: () => navigator.platform,
    touchPoints: () => navigator.maxTouchPoints,
    onDisplayChange: (cb) => {
      media.addEventListener('change', cb);
    },
    onPrompt: (cb) => {
      window.addEventListener('beforeinstallprompt', (e) => {
        cb(e as unknown as PromptEvent);
      });
    },
    onInstalled: (cb) => {
      window.addEventListener('appinstalled', cb);
    },
    later: (ms, cb) => {
      window.setTimeout(cb, ms);
    },
  };
}
