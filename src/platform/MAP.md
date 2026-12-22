Platform: what the device offers, behind small interfaces, so the app wrapper can swap in native versions later.

- index.ts: public interface (createWebHaptics, Haptics, the installer)
- haptics.ts: vibration through navigator.vibrate where it exists; a no-op elsewhere or once it throws
- haptics.test.ts: passes patterns, no-op without vibrate, stops after a throw
- install.ts: whether and how the game can be put on the device. `detectInstall` is a plain function of an environment snapshot (installed app, install prompt waiting, installed a moment ago, iOS Safari steps, iOS in-app browser, menu or Dock hint, nothing); `createInstaller` keeps it live from an injected host (display-mode change, the browser's install prompt, `appinstalled`, a wait before a missing prompt counts as missing) and handles the tap (the prompt is shown only from the tap); `browserInstallHost` is the real page
- install.test.ts: every branch of the decision and the live changes
