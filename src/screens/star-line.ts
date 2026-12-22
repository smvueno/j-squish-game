import type { LinePlan } from './line-plan';
import { el } from './dom';
import { setStarText, starIcon } from './star';

const NS = 'http://www.w3.org/2000/svg';

/** The mark of the player's best score in endless: a small crown (stars belong to levels). */
function crown(): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', 'M4 20.5 2.5 7.5l5.5 4.6L12 3l4 9.1 5.5-4.6L20 20.5z');
  svg.append(p);
  return svg;
}

const pct = (v: number) => `${String(Math.round(v * 1000) / 10)}%`;

/**
 * THE progress line (HUD and result card): one bar with its marks sitting on it, each at the value
 * that earns it. A mark lights with a pop when the fill passes it, and goes dim when what is left
 * falls below it. What the line measures comes from the plan (line-plan.ts); this only draws.
 */
export interface StarLine {
  root: HTMLElement;
  /** A new line with everything at `value`, without pops. Null hides it. */
  begin: (plan: LinePlan | null, value: number) => void;
  /** Moves the fill. The part above `solid` is drawn in gold: the end bonus, or the lead over the best. */
  set: (value: number, solid?: number) => void;
  /** Swaps the plan while playing (endless: the mark moves once the best is beaten). */
  replan: (plan: LinePlan) => void;
  /** A tiny tag under the star being aimed for (the first dim one): how far away it was. */
  tag: (text: string) => void;
}

export function createStarLine(cls: string, onGain?: () => void): StarLine {
  const root = el('span', `star-line ${cls}`);
  root.setAttribute('role', 'img');
  const track = el('span', 'star-line-track');
  const gold = el('span', 'star-line-gold');
  const fill = el('span', 'star-line-fill');
  track.append(gold, fill);
  root.append(track);
  let plan: LinePlan | null = null;
  let marks: { node: HTMLElement; icon: SVGSVGElement; lit: boolean }[] = [];

  /** Bright or dim; `move` plays the pop (or the loss). The classes stay the one star's own. */
  const light = (m: (typeof marks)[number], lit: boolean, move: boolean) => {
    m.lit = lit;
    const base = m.node.dataset.kind === 'best' ? 'crown' : 'star';
    m.icon.setAttribute('class', `${base} ${lit ? 'on' : 'off'}`);
    m.node.classList.remove('gained', 'lost');
    if (!move) return;
    m.node.getBoundingClientRect(); // restarts the animation when a mark comes and goes
    m.node.classList.add(lit ? 'gained' : 'lost');
    if (lit) onGain?.();
  };
  const put = () => {
    plan?.marks.forEach((m, i) => {
      const node = marks[i]?.node;
      if (node) node.style.left = pct(m.at);
    });
  };
  const draw = (value: number, solid: number, move: boolean) => {
    if (!plan) return;
    fill.style.width = pct(plan.place(Math.min(solid, value)));
    gold.style.width = pct(plan.place(value));
    let next = true;
    plan.marks.forEach((m, i) => {
      const mark = marks[i];
      if (!mark) return;
      const lit = value >= m.value;
      if (lit !== mark.lit) light(mark, lit, move);
      // The first dim mark is the one being aimed for.
      mark.node.classList.toggle('next', !lit && next);
      if (!lit) next = false;
    });
  };

  return {
    root,
    begin(p, value) {
      plan = p;
      root.hidden = p === null;
      for (const m of marks) m.node.remove();
      marks = (p?.marks ?? []).map((m) => {
        const node = el('span', 'star-line-mark');
        node.dataset.kind = m.kind;
        const icon = m.kind === 'best' ? crown() : starIcon('off');
        node.append(icon);
        root.append(node);
        const mark = { node, icon, lit: false };
        light(mark, false, false);
        return mark;
      });
      put();
      draw(value, value, false);
    },
    set(value, solid = value) {
      draw(value, solid, true);
    },
    replan(p) {
      plan = p;
      put();
    },
    tag(text) {
      const i = marks.findIndex((m) => !m.lit);
      const node = marks[i]?.node;
      if (!node || node.querySelector('.star-line-tag')) return;
      // Near the right end the tag hangs inwards, so it stays on the card.
      node.classList.toggle('at-end', (plan?.marks[i]?.at ?? 0) > 0.9);
      const note = el('span', 'star-line-tag');
      setStarText(note, text);
      node.append(note);
    },
  };
}
