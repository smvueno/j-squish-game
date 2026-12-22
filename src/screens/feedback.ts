import { t } from '../text';
import { button, createLayer, el } from './dom';
import './feedback.css';

type Mood = 'love' | 'okay' | 'not_fun';

/** The three faces: the mouth is all that differs. */
const MOUTHS: readonly [Mood, 'love' | 'okay' | 'notFun', string][] = [
  ['love', 'love', 'M11 19q5 7 10 0Z'],
  ['okay', 'okay', 'M11 21h10'],
  ['not_fun', 'notFun', 'M11 23q5-6 10 0'],
];

const face = (mouth: string) =>
  `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13"/><path d="M11.5 12v1.5M20.5 12v1.5"/><path d="${mouth}"/></svg>`;

export interface FeedbackCardDeps {
  host: HTMLElement;
  submit: (message: string, mood: Mood | null) => 'sent' | 'short' | 'limit';
}

/** The card: one text box, three faces, Send, then a short thank-you. */
export function createFeedbackCard(d: FeedbackCardDeps): { show: () => void } {
  const layer = createLayer(d.host, 'feedback', 'centre', () => {
    layer.close();
  });
  layer.panel.classList.add('card', 'small', 'feedback');
  const box = el('textarea', 'feedback-text');
  box.rows = 4;
  box.maxLength = 600;
  box.placeholder = t('feedback.placeholder');
  box.setAttribute('aria-label', t('feedback.title'));

  let mood: Mood | null = null;
  const faces = el('div', 'feedback-faces');
  const picks = MOUTHS.map(([id, key, mouth]) => {
    const b = button('feedback-face', '', () => {
      mood = mood === id ? null : id;
      sync();
    });
    b.innerHTML = face(mouth);
    b.append(el('span', undefined, t(`feedback.${key}`)));
    faces.append(b);
    return [id, b] as const;
  });
  const sync = () => {
    for (const [id, b] of picks) b.setAttribute('aria-pressed', String(mood === id));
  };

  const note = el('p', 'feedback-note');
  note.setAttribute('role', 'status');
  const form = el('div', 'feedback-part');
  const thanks = el('div', 'feedback-part');
  const send = button('big primary', t('feedback.send'), () => {
    const result = d.submit(box.value, mood);
    if (result !== 'sent') {
      note.textContent = t(`feedback.${result}`);
      return;
    }
    box.value = '';
    mood = null;
    sync();
    box.blur();
    form.hidden = true;
    thanks.hidden = false;
  });
  form.append(
    box,
    faces,
    el('p', 'feedback-personal', t('feedback.personal')),
    note,
    send,
    button('big', t('feedback.close'), layer.close),
  );
  thanks.append(
    el('p', 'feedback-thanks', t('feedback.thanks')),
    button('big primary', t('feedback.close'), layer.close),
  );
  layer.panel.append(el('h2', 'card-title', t('feedback.title')), form, thanks);
  return {
    show() {
      note.textContent = '';
      form.hidden = false;
      thanks.hidden = true;
      sync();
      layer.open();
    },
  };
}
