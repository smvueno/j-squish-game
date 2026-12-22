const NS = 'http://www.w3.org/2000/svg';

/** Five points, drawn once: a plain star whose corners the stroke then rounds. */
const PATH = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 9.2 : 4.5;
    const a = (Math.PI * i) / 5;
    pts.push(`${(12 + r * Math.sin(a)).toFixed(2)} ${(13.1 - r * Math.cos(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
})();

/**
 * THE star of the game: filled, slightly rounded corners. Earned is bright, not earned is the same
 * shape dim. Every star glyph in the interface comes from here (HUD row, level card, result, trail
 * nodes and the stars inside sentences). Its size follows the font size; colours come from the CSS
 * custom properties --star-on, --star-off and (optional sticker edge) --star-edge, see star.css.
 */
export function starIcon(state: 'on' | 'off' = 'on'): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `star ${state}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const cls of ['star-edge', 'star-body']) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('d', PATH);
    svg.append(p);
  }
  return svg;
}

/** A row of `count` stars, the first `earned` of them bright. */
export function starRow(earned: number, count = 3): SVGSVGElement[] {
  return Array.from({ length: count }, (_, i) => starIcon(i < earned ? 'on' : 'off'));
}

/** Text with each ★ replaced by the star drawing, so the stars in a sentence match all the others. */
export function withStars(text: string): DocumentFragment {
  const out = document.createDocumentFragment();
  text.split('★').forEach((part, i) => {
    if (i > 0) out.append(starIcon('on'));
    if (part) out.append(part);
  });
  return out;
}

/** Sets an element's content to text with star drawings in place of ★. */
export function setStarText(host: HTMLElement, text: string): void {
  host.replaceChildren(withStars(text));
}
