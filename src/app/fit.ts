import { t } from '../text';

/** The design box: a phone this size or bigger shows the UI at full size, smaller shows it zoomed out to fit. */
export const DESIGN_W = 360;
export const DESIGN_H = 640;
/** The widest the play stage gets; on desktops and tablets the game sits centred at this width. */
export const STAGE_MAX_W = 480;
/** A landscape screen this short is a phone on its side: the game asks for the phone to be turned. */
export const LANDSCAPE_MAX_H = 500;

export interface Fit {
  /** Stage width and height in screen pixels */
  width: number;
  height: number;
  /** 1 at the design size or bigger; below 1 everything is drawn smaller to fit the box */
  zoom: number;
  /** Phone on its side: show the turn hint instead of the game */
  turn: boolean;
}

/** Stage size and UI zoom for a window of the given size. */
export function fitFor(windowW: number, windowH: number): Fit {
  const width = Math.min(windowW, STAGE_MAX_W);
  const zoom = Math.min(1, width / DESIGN_W, windowH / DESIGN_H);
  const turn = windowW > windowH && windowH < LANDSCAPE_MAX_H;
  return { width, height: windowH, zoom, turn };
}

/**
 * Writes the fit to the page. CSS zoom on the root draws the whole UI smaller; the stage size and the
 * viewport units (--vw, --vh: 1% of the stage in the zoomed pixels the CSS uses) follow from it.
 */
export function installFit(doc: Document = document, win: Window = window): void {
  const root = doc.documentElement;
  const apply = () => {
    const fit = fitFor(win.innerWidth, win.innerHeight);
    const inner = (n: number) => n / fit.zoom;
    root.style.zoom = fit.zoom < 1 ? String(fit.zoom) : '';
    root.style.setProperty('--stage-w', `${String(inner(fit.width))}px`);
    root.style.setProperty('--stage-h', `${String(inner(fit.height))}px`);
    root.style.setProperty('--vw', `${String(inner(fit.width) / 100)}px`);
    root.style.setProperty('--vh', `${String(inner(fit.height) / 100)}px`);
    root.dataset['turn'] = fit.turn ? '1' : '0';
  };
  const turn = doc.createElement('p');
  turn.id = 'turn';
  turn.setAttribute('role', 'status');
  turn.textContent = t('home.turn');
  doc.body.append(turn);
  apply();
  win.addEventListener('resize', apply);
  win.addEventListener('orientationchange', apply);
}
