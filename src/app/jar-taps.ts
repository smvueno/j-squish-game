import type { JarTaps } from './power-flow';

/**
 * While a power-up is armed, a tap on the jar is its target and a finger (or the mouse) over the
 * jar shows what it will hit. Positions go to the handler in world units.
 */
export function attachJarTaps(
  canvas: HTMLCanvasElement,
  taps: () => JarTaps | null,
  world: (clientX: number, clientY: number) => { x: number; y: number },
  signal: AbortSignal,
) {
  canvas.addEventListener(
    'pointerup',
    (e) => {
      const at = world(e.clientX, e.clientY);
      taps()?.tap(at.x, at.y);
    },
    { signal },
  );
  for (const type of ['pointerdown', 'pointermove'] as const)
    canvas.addEventListener(
      type,
      (e) => {
        const at = world(e.clientX, e.clientY);
        taps()?.hover(at.x, at.y);
      },
      { signal },
    );
}
