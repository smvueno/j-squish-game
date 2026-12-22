import { t } from '../text';

export interface ShareEnv {
  url: string;
  share?: (data: { title: string; text: string; url: string }) => Promise<void>;
  copy?: (text: string) => Promise<void>;
}

/**
 * Shares the game's link. Uses the phone's share sheet when it has one (this must run from a tap);
 * otherwise copies the link. Returns the note to show, or null when there is nothing to say (the
 * player closed the share sheet, or the frame refuses both).
 */
export async function shareGame(env: ShareEnv): Promise<string | null> {
  if (env.share) {
    try {
      await env.share({ title: t('share.title'), text: t('share.text'), url: env.url });
      return null;
    } catch (e) {
      // The player closed the sheet: nothing more to do. A refusal (sandboxed frame) falls through to copying.
      if (e instanceof DOMException && e.name === 'AbortError') return null;
    }
  }
  try {
    await env.copy?.(env.url);
    return env.copy ? t('share.copied') : null;
  } catch {
    return null;
  }
}

/** The real browser's share and copy, where they exist. */
export function browserShareEnv(): ShareEnv {
  const nav = navigator as Partial<Navigator>;
  const env: ShareEnv = { url: location.href.split('#')[0] ?? location.href };
  if (typeof nav.share === 'function') env.share = (data) => navigator.share(data);
  if (nav.clipboard) env.copy = (text) => navigator.clipboard.writeText(text);
  return env;
}
