import { browserInstallHost } from '../platform';
import { createFeedbackCard } from '../screens';
import {
  FEEDBACK_QUEUE_KEY,
  createFeedback,
  createStatsQueue,
  fetchTransport,
  type FeedbackDeps,
} from '../stats';

export type FeedbackWireDeps = Pick<
  FeedbackDeps,
  'config' | 'version' | 'device' | 'stats' | 'screen' | 'lang' | 'place' | 'store'
> & { host: HTMLElement };

/** The feedback card and its own queue (sent at launch and when the connection is back). */
export function wireFeedback(d: FeedbackWireDeps): (() => void) | null {
  const queue = createStatsQueue({
    store: d.store,
    online: () => navigator.onLine,
    // 404: the table is not made yet; the message waits for it.
    transport: fetchTransport([404]),
    key: FEEDBACK_QUEUE_KEY,
  });
  void queue.flush();
  window.addEventListener('online', () => void queue.flush());
  const feedback = createFeedback({
    ...d,
    installed: () => browserInstallHost().standalone(),
    date: () => new Date(),
    send: queue.send,
  });
  if (!feedback.on) return null;
  return createFeedbackCard({ host: d.host, submit: feedback.submit }).show;
}
