/** Vibration. Native haptics will plug in here through the app wrapper; the browser one is the first. */
export interface Haptics {
  /** Vibration pattern in milliseconds: on, off, on... */
  pulse(pattern: readonly number[]): void;
  /** False where the device cannot vibrate (iOS Safari, desktop, a blocked frame). */
  readonly available: boolean;
}

type Vibrate = (pattern: number[]) => boolean;

/** navigator.vibrate where it exists (Android browsers). Anywhere else, or once it throws, a no-op. */
export function createWebHaptics(nav: { vibrate?: Vibrate } | undefined): Haptics {
  let vibrate = typeof nav?.vibrate === 'function' ? nav.vibrate.bind(nav) : null;
  return {
    pulse(pattern) {
      if (!vibrate || pattern.length === 0) return;
      try {
        vibrate([...pattern]);
      } catch {
        // Some sandboxed frames throw instead of ignoring the call. Haptics are optional: stop asking.
        vibrate = null;
      }
    },
    get available() {
      return vibrate !== null;
    },
  };
}
