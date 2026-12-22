import { describe, expect, it } from 'vitest';
import {
  createInstaller,
  detectInstall,
  type InstallHost,
  type InstallSnapshot,
  type PromptEvent,
} from './install';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPHONE_INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 320.0';
const IPHONE_WEBVIEW =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const ANDROID_FIREFOX = 'Mozilla/5.0 (Android 14; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0';
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const DESKTOP_FIREFOX =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0';
const MAC_SAFARI = IPAD_DESKTOP;

const snap = (over: Partial<InstallSnapshot>): InstallSnapshot => ({
  standalone: false,
  canPrompt: false,
  justInstalled: false,
  secure: true,
  settled: true,
  userAgent: DESKTOP_CHROME,
  platform: 'Win32',
  touchPoints: 0,
  ...over,
});

describe('detectInstall', () => {
  it('shows nothing when running as an installed app', () => {
    expect(detectInstall(snap({ standalone: true, canPrompt: true }))).toBe('hidden');
    expect(detectInstall(snap({ standalone: true, userAgent: IPHONE_SAFARI }))).toBe('hidden');
  });

  it('offers the browser prompt when it has one', () => {
    expect(detectInstall(snap({ canPrompt: true }))).toBe('prompt');
    expect(detectInstall(snap({ canPrompt: true, userAgent: ANDROID_CHROME }))).toBe('prompt');
  });

  it('shows the installed note right after installing, and not once installed as an app', () => {
    expect(detectInstall(snap({ justInstalled: true }))).toBe('installed');
    expect(detectInstall(snap({ justInstalled: true, standalone: true }))).toBe('hidden');
  });

  it('gives iPhone and iPad Safari the Share steps', () => {
    expect(detectInstall(snap({ userAgent: IPHONE_SAFARI, platform: 'iPhone' }))).toBe('ios-steps');
    expect(
      detectInstall(snap({ userAgent: IPAD_DESKTOP, platform: 'MacIntel', touchPoints: 5 })),
    ).toBe('ios-steps');
    expect(detectInstall(snap({ userAgent: IPHONE_CHROME, platform: 'iPhone' }))).toBe('ios-steps');
  });

  it('asks to open Safari in iOS in-app browsers', () => {
    expect(detectInstall(snap({ userAgent: IPHONE_INSTAGRAM, platform: 'iPhone' }))).toBe(
      'ios-open-safari',
    );
    expect(detectInstall(snap({ userAgent: IPHONE_WEBVIEW, platform: 'iPhone' }))).toBe(
      'ios-open-safari',
    );
  });

  it('does not mistake a Mac without a touch screen for an iPad', () => {
    expect(detectInstall(snap({ userAgent: MAC_SAFARI, platform: 'MacIntel' }))).toBe(
      'manual-dock',
    );
  });

  it('tells Chromium browsers without a prompt to use the menu, but only after waiting for it', () => {
    expect(detectInstall(snap({ settled: false }))).toBe('hidden');
    expect(detectInstall(snap({}))).toBe('manual-menu');
    expect(detectInstall(snap({ userAgent: ANDROID_CHROME }))).toBe('manual-menu');
    expect(detectInstall(snap({ userAgent: ANDROID_FIREFOX }))).toBe('manual-menu');
  });

  it('hides the button where nothing useful can be said', () => {
    expect(detectInstall(snap({ userAgent: DESKTOP_FIREFOX }))).toBe('hidden');
    expect(detectInstall(snap({ secure: false }))).toBe('hidden');
    expect(detectInstall(snap({ userAgent: 'SomethingUnknown/1.0' }))).toBe('hidden');
  });
});

function fakeHost(over: Partial<{ standalone: boolean; ua: string }> = {}) {
  const state = { standalone: over.standalone ?? false };
  const cbs = {
    display: [] as (() => void)[],
    prompt: [] as ((e: PromptEvent) => void)[],
    installed: [] as (() => void)[],
    later: [] as (() => void)[],
  };
  const host: InstallHost = {
    standalone: () => state.standalone,
    secure: () => true,
    userAgent: () => over.ua ?? DESKTOP_CHROME,
    platform: () => 'Win32',
    touchPoints: () => 0,
    onDisplayChange: (cb) => cbs.display.push(cb),
    onPrompt: (cb) => cbs.prompt.push(cb),
    onInstalled: (cb) => cbs.installed.push(cb),
    later: (_ms, cb) => cbs.later.push(cb),
  };
  return { host, state, cbs };
}

function fakePrompt(outcome: 'accepted' | 'dismissed') {
  const calls = { prompt: 0, prevented: 0 };
  const e: PromptEvent = {
    prompt: () => {
      calls.prompt++;
      return Promise.resolve();
    },
    userChoice: Promise.resolve({ outcome }),
    preventDefault: () => calls.prevented++,
  };
  return { e, calls };
}

describe('installer', () => {
  it('starts hidden, shows the prompt when the browser sends it, and tells subscribers', () => {
    const { host, cbs } = fakeHost();
    const inst = createInstaller(host);
    const seen: string[] = [];
    inst.subscribe((v) => seen.push(v));
    expect(inst.view()).toBe('hidden');
    const p = fakePrompt('accepted');
    cbs.prompt[0]?.(p.e);
    expect(p.calls.prevented).toBe(1);
    expect(inst.view()).toBe('prompt');
    expect(seen).toEqual(['prompt']);
  });

  it('calls prompt only from the tap, then shows the installed note on acceptance', async () => {
    const { host, cbs } = fakeHost();
    const inst = createInstaller(host);
    const p = fakePrompt('accepted');
    cbs.prompt[0]?.(p.e);
    expect(p.calls.prompt).toBe(0);
    expect(await inst.tap()).toBe('prompted');
    expect(p.calls.prompt).toBe(1);
    expect(inst.view()).toBe('installed');
  });

  it('falls back to the menu hint after the prompt is dismissed (the event works once)', async () => {
    const { host, cbs } = fakeHost();
    const inst = createInstaller(host);
    cbs.prompt[0]?.(fakePrompt('dismissed').e);
    cbs.later[0]?.();
    await inst.tap();
    expect(inst.view()).toBe('manual-menu');
    expect(await inst.tap()).toBe('sheet');
  });

  it('shows the installed note on appinstalled and hides when opened as an app', () => {
    const { host, cbs, state } = fakeHost();
    const inst = createInstaller(host);
    cbs.prompt[0]?.(fakePrompt('accepted').e);
    cbs.installed[0]?.();
    expect(inst.view()).toBe('installed');
    state.standalone = true;
    cbs.display[0]?.();
    expect(inst.view()).toBe('hidden');
  });

  it('reacts live to the display mode, both ways', () => {
    const { host, cbs, state } = fakeHost({ ua: IPHONE_SAFARI });
    const inst = createInstaller(host);
    expect(inst.view()).toBe('ios-steps');
    state.standalone = true;
    cbs.display[0]?.();
    expect(inst.view()).toBe('hidden');
    state.standalone = false;
    cbs.display[0]?.();
    expect(inst.view()).toBe('ios-steps');
  });

  it('opens a sheet on iOS and does nothing when hidden', async () => {
    const ios = createInstaller(fakeHost({ ua: IPHONE_SAFARI }).host);
    expect(await ios.tap()).toBe('sheet');
    const none = createInstaller(fakeHost({ standalone: true }).host);
    expect(await none.tap()).toBe('nothing');
  });
});
