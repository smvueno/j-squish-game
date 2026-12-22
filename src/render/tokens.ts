/** Colours and sizes of everything the renderer draws itself. Fruit art comes from src/art. */
export const COLOR = {
  background: 0x241626,
  jarInside: 0x34213b,
  jarWall: 0xf3e3cf,
  dangerLine: 0xff5a5f,
  guide: 0xf3e3cf,
  /** Outline of sticker text. */
  sticker: 0x241626,
} as const;

/** Sticker text: one big raster, scaled to its world size. */
export const STICKER = {
  font: "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', system-ui, sans-serif",
  fontPx: 96,
  outlinePx: 18,
  /** Sticker text keeps this far from the screen edge. */
  edgePx: 14,
  /** Letter height against the font size, for turning world size into scale. */
  capRatio: 0.72,
  /** Combo counter: its letters' height against the font size (outline included), the share of the
   * gap it may fill at most, size growth per step and pulse size. */
  comboInk: 0.93,
  comboFill: 0.7,
  comboPx: 30,
  comboGrow: 0.06,
  comboPulse: 0.3,
} as const;

/** World units unless it says px. */
export const SIZE = {
  wallDrawn: 0.16,
  jarCorner: 0.35,
  lineWidth: 0.05,
  dash: 0.3,
  guideDot: 0.05,
  guideStep: 0.3,
  /** How much of a fruit's spin the face follows. The body turns fully, the face stays mostly upright. */
  faceFollow: 0.3,
  /** How far a block round a trapped fruit leans as it rolls, radians at most. */
  blockLean: 0.18,
} as const;

/** The halo of a fruit waiting for its partner: pulse and circling speed in radians a second. */
export const WAITING = {
  color: 0xffd23f,
  spark: 0xfff3b0,
  rate: 4,
  turn: 0.9,
  sparks: 6,
} as const;

export const ALPHA = {
  line: 0.4,
  guide: 0.3,
  /** Danger line pulse: tick rate in radians per tick. */
  pulseRate: 0.35,
} as const;
