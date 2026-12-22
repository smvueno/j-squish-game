import type { LevelRecord } from '../progression';
import { t } from '../text';
import { starIcon, starRow } from './star';
import { ruleName } from './describe';
import { isPlayable, newRuleAt, nodeAt, themeFor, worldOf } from '../trail';
import { el, fruitImg } from './dom';
import { clockDelay, LAP_MS, PULSE_MS, WADDLE_MS, walkerStep } from './walker';

export interface NodeLook {
  /** The first level not cleared yet. */
  next: number;
  unlockAll: boolean;
  record: (n: number) => LevelRecord | null;
  fruitIcon: (tier: number) => string;
  fruitCount: number;
}

/** A shake for a locked node that was tapped. Runs on the picture, so the node's place is untouched. */
const SHAKE = [
  { translate: '0 0' },
  { translate: '-7px 0' },
  { translate: '7px 0' },
  { translate: '-5px 0' },
  { translate: '5px 0' },
  { translate: '0 0' },
];

const LOCK =
  '<svg viewBox="0 0 20 22" aria-hidden="true"><path d="M5 9V6.5a5 5 0 0 1 10 0V9" fill="none" stroke="currentColor" stroke-width="3"/><rect x="2" y="9" width="16" height="12" rx="3" fill="currentColor"/></svg>';

/**
 * One level node: a round sticker (thick outline, white edge, shine) with its number. Milestones
 * carry a small star badge, the boss a ribbon above its number.
 */
export function makeNode(
  n: number,
  onPick: (n: number) => void,
  onLocked: (n: number) => void,
): HTMLButtonElement {
  const b = el('button', 'node');
  b.type = 'button';
  const g = nodeAt(n);
  const disc = el('span', 'node-disc');
  disc.append(el('span', 'node-num', String(n)));
  b.append(disc);
  if (g.kind === 'milestone') {
    // The badge sits on the side the path does not go on to, so it never meets the next level's stars.
    const badge = el('span', 'node-badge');
    badge.append(starIcon('on'));
    badge.classList.toggle('to-left', nodeAt(n + 1).x > g.x);
    b.append(badge);
  }
  if (g.kind === 'boss') b.append(el('span', 'node-ribbon', t('trail.boss')));
  const lock = el('span', 'node-lock');
  lock.innerHTML = LOCK;
  b.append(lock);
  b.addEventListener('click', () => {
    if (b.getAttribute('aria-disabled') !== 'true') {
      onPick(n);
      return;
    }
    onLocked(n);
    if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches)
      disc.animate(SHAKE, { duration: 380, easing: 'ease-out' });
  });
  return b;
}

/** A node's size and look for where it sits on the trail and the player's progress. */
export function paintNode(b: HTMLButtonElement, n: number, s: NodeLook) {
  const g = nodeAt(n);
  const palette = themeFor(worldOf(n)).palette;
  const record = s.record(n);
  const done = record?.cleared === true;
  const perfect = done && record.stars >= 3;
  const current = n === s.next;
  const open = done || isPlayable(n, s.next, s.unlockAll);
  b.setAttribute('aria-disabled', String(!open));
  b.className =
    `node ${g.kind}${done ? ' done' : ''}${perfect ? ' perfect' : ''}` +
    `${current ? ' current' : ''}${open ? '' : ' locked'}`;
  b.style.setProperty('--size', `${String(g.size)}px`);
  b.style.setProperty('--ink', palette.ink);
  b.style.setProperty('--base', palette.node);
  b.setAttribute(
    'aria-label',
    `${t('card.title', { n })}${done ? `, ${perfect ? t('trail.perfect') : t('card.done')}` : ''}`,
  );
  for (const old of b.querySelectorAll('.node-tag')) old.remove();
  const walking = b.querySelector('.node-walker');
  // The star row is made again only when its stars change, so an animation on it plays once.
  const want = done ? String(record.stars) : '';
  const row = b.querySelector<HTMLElement>('.node-stars');
  if ((row?.dataset.stars ?? '') !== want) {
    row?.remove();
    if (done) {
      const next = el('span', 'node-stars');
      next.dataset.stars = want;
      next.append(...starRow(record.stars));
      b.append(next);
    }
  }
  const step = walkerStep(walking !== null, current);
  if (step === 'remove') walking?.remove();
  if (step === 'add') {
    const fruit = (worldOf(n) - 1) % Math.min(6, s.fruitCount);
    // A small fruit walks around the node's rim: orbit turns, arm keeps it upright, the picture waddles.
    // It is built once; every animation starts at the phase of the shared clock.
    const now = performance.now();
    const walker = el('span', 'node-walker');
    const arm = el('span', 'node-arm');
    const img = fruitImg(s.fruitIcon(fruit), 'node-marker');
    walker.style.animationDelay = clockDelay(now, LAP_MS);
    arm.style.animationDelay = clockDelay(now, LAP_MS);
    img.style.animationDelay = clockDelay(now, WADDLE_MS * 2);
    b.style.setProperty('--pulse-delay', clockDelay(now, PULSE_MS));
    arm.append(img);
    walker.append(arm);
    b.append(walker);
  }
  const rule = newRuleAt(n);
  if (rule) {
    const tag = el('span', 'node-tag', t('trail.newRule', { rule: ruleName(rule, worldOf(n)) }));
    // The tag opens toward the middle of the screen so it never runs off the edge.
    tag.classList.toggle('to-left', g.x > 0);
    b.append(tag);
  }
}
