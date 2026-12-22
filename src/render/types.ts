/** Everything the renderer needs besides the sim snapshot. The face and feel modules produce these shapes. */
export interface PoseView {
  id: number;
  tier: number;
  situation: 'idle' | 'falling' | 'squished' | 'merge' | 'danger' | 'sleep';
  /** Squash axis in world space, radians, y up. */
  axis: number;
  along: number;
  across: number;
  visible: boolean;
}

export interface GhostView {
  tier: number;
  x: number;
  y: number;
  scale: number;
}

export interface ParticleView {
  count: number;
  x: Float32Array;
  y: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  color: Uint32Array;
}

export interface RingView {
  count: number;
  x: Float32Array;
  y: Float32Array;
  radius: Float32Array;
  width: Float32Array;
  alpha: Float32Array;
  color: Uint32Array;
}

/** Floating sticker text. A new serial means new words. Size is world units of letter height. */
export interface TextView {
  readonly active: boolean;
  readonly serial: number;
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly scale: number;
  readonly alpha: number;
  readonly color: number;
}

/** Effects from the feel module: whole-view camera moves and the marks drawn over the fruit. */
export interface FxView {
  camera: {
    /** World-space offset. */
    readonly shake: { readonly x: number; readonly y: number };
    /** Scale around world point (x, y). */
    readonly zoom: { readonly scale: number; readonly x: number; readonly y: number };
    readonly flash: { readonly alpha: number; readonly color: number };
    readonly vignette: number;
  };
  particles: ParticleView;
  rings: RingView;
  texts: readonly TextView[];
  combo: { readonly count: number; readonly pulse: number; readonly shown: number };
}

export interface RenderView {
  poses: readonly PoseView[];
  ghosts: readonly GhostView[];
  fx: FxView;
  /** The fruit held at the top, waiting to drop; (x, y) is where it is, path the flight it would take if let go now. Null when the run is over. */
  aim: {
    x: number;
    y: number;
    tier: number;
    /** Hits left on the block round it, 0 = none. */
    trapped: number;
    /** 0 to about 1.1: pop-in size of the held fruit (1 = full). */
    scale: number;
    path: readonly { x: number; y: number }[];
  } | null;
  /** Seconds since the last draw, for trails. */
  dt: number;
  /** Fruits not drawn (popped by the level's finish show; the sim still has them). */
  hidden?: ReadonlySet<number>;
  /** Fruits of this tier wait for a partner: a gold halo pulses round each. */
  waitingTier?: number;
}

/** Where the world sits on the screen. Screen units are CSS pixels. */
export interface Layout {
  /** CSS pixels per world unit. */
  ppu: number;
  /** Screen x of world x = 0. */
  originX: number;
  /** Screen y of world y = 0. */
  originY: number;
  width: number;
  height: number;
}
