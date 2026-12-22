import { BLOCK_SKINS, type BlockSkin } from './blocks';
import { SOUND_NAMES, type SoundName } from './audio';
import { fail, isRecord, num, rec } from './validate';

/** Effect families. Each has its own strength slider; all are scaled by the overall intensity. */
export const EFFECT_FAMILIES = [
  'particles',
  'flash',
  'shake',
  'slowmo',
  'zoom',
  'haptic',
  'text',
] as const;
export type EffectFamily = (typeof EFFECT_FAMILIES)[number];

/** The fruit's own colour, the jar's cream, a pale dust, every fruit colour in turn, or 0xRRGGBB. */
export type EffectColor = 'fruit' | 'white' | 'dust' | 'rainbow' | number;

export type TextSlot = 'merge' | 'name';

/** `at` is seconds after the recipe starts. Sizes are world units unless they say "of radius". */
export type EffectStep = { at: number } & (
  | {
      type: 'burst';
      count: number;
      /** Extra particles per tier of the fruit made. */
      perTier: number;
      speed: number;
      life: number;
      size: number;
      gravity: number;
      color: EffectColor;
      /** Throw upwards in a fan instead of all round. */
      up: boolean;
    }
  /** Shockwave ring: radius grows from `from` to `to` times the fruit's radius. */
  | {
      type: 'ring';
      from: number;
      to: number;
      life: number;
      width: number;
      alpha: number;
      color: EffectColor;
    }
  | { type: 'flash'; alpha: number; life: number; color: number }
  | { type: 'shake'; amount: number; perTier: number; perChain: number }
  /** Time runs at `scale`, holds for `hold` seconds, then eases back to normal over `ease`. */
  | { type: 'slowmo'; scale: number; hold: number; ease: number }
  /** Camera push in (or out when negative) on the hit, as a fraction of the view. */
  | { type: 'zoom'; amount: number; life: number }
  | { type: 'haptic'; pattern: string }
  /**
   * Sticker text. {points}, {name} and {combo} are filled in; {times} is the combo's multiplier on
   * its own line ("x3"), empty outside a combo. `y` lifts it above the hit. A `slot` holds one text:
   * the next one replaces it. The 'name' slot stays empty while the combo counter is up.
   */
  | {
      type: 'text';
      text: string;
      size: number;
      rise: number;
      life: number;
      y: number;
      color: EffectColor;
      slot: TextSlot | null;
    }
  /** `rise`: semitones added to every note per step of the hit's chain (a run of pops climbs). */
  | { type: 'sound'; sound: SoundName; level: number; notes: number[]; rise: number }
  /**
   * Confetti over the whole screen: pieces start along the top edge (the hit's y, its radius = half
   * the screen width) and flutter down in the hit's colours (the world's), else every fruit colour.
   */
  | { type: 'confetti'; count: number; life: number; size: number; gravity: number; drift: number }
);

/**
 * Game events, plus one per power-up vegetable when it fires (its hit radius = its effect area), and
 * three for a power-up arriving: it pops out, it lands in its slot, it bonks the full bar.
 */
export type EffectEvent =
  | 'land'
  | 'impact'
  | 'merge'
  | 'comboEnd'
  | 'gameOver'
  | 'newBest'
  | 'pop'
  | 'radish'
  | 'cabbage'
  | 'pea'
  | 'tomato'
  | 'potato'
  | 'onion'
  | 'powerArrive'
  | 'powerLand'
  | 'powerBonk'
  | 'win'
  | 'confetti'
  | 'winPop'
  | 'winStar'
  | 'dropPay'
  | 'lose'
  | 'levelStart'
  | 'blockPoints'
  /** Two top fruits clear the board, and the multiplier it leaves behind. */
  | 'boardClear'
  | 'boardMult'
  | 'goalStep'
  | 'starGain'
  | 'worldEnter'
  /** The first watermelon of a cycle: one more clears the board. */
  | 'firstTop'
  | BlockEvent;

/** A block round a trapped fruit thuds (hit too softly), cracks a stage or breaks, one set per look. */
export type BlockEvent = `${BlockSkin}${'Thud' | 'Crack' | 'Break'}`;
const EVENTS: readonly EffectEvent[] = [
  'land',
  'impact',
  'merge',
  'comboEnd',
  'gameOver',
  'newBest',
  'pop',
  'radish',
  'cabbage',
  'pea',
  'tomato',
  'potato',
  'onion',
  'powerArrive',
  'powerLand',
  'powerBonk',
  'win',
  'confetti',
  'winPop',
  'winStar',
  'dropPay',
  'lose',
  'levelStart',
  'blockPoints',
  'boardClear',
  'boardMult',
  'goalStep',
  'starGain',
  'worldEnter',
  'firstTop',
  ...BLOCK_SKINS.flatMap((s) => [`${s}Thud`, `${s}Crack`, `${s}Break`] as const),
];

/** The end-of-level show, in seconds. See data/feel/MAP.md for the beats. */
export interface FinishTiming {
  /** Taps are ignored this long from the moment the run ends, so a last throwing tap skips nothing. */
  skipLock: number;
  win: {
    /** The win beat (freeze, flash, slow motion) has the screen alone for this long. */
    beat: number;
    /** The unused drops are paid first, one by one: as popGap and popGapMin, with the same popFaster. */
    dropGap: number;
    dropGapMin: number;
    /** From the last drop paid to the first fruit pop. */
    dropsBreath: number;
    /** Between the first two pops; each next gap is `popFaster` times the one before, never under `popGapMin`. */
    popGap: number;
    popFaster: number;
    popGapMin: number;
    /** A wait before the last pop, the biggest fruit. */
    popLastGap: number;
    /** More fruits (or drops) than this go in groups. */
    maxPops: number;
    /** A bonus number stands at its fruit this long, then flies to the score this long. */
    numberHold: number;
    numberFlight: number;
    /** The jar is empty and the bonus total shows, before the card. */
    breath: number;
    /** With no fruit left there are no pops: the card comes this long after the start. */
    emptyCard: number;
    /** The card rises alone; then score and line count up together; then the stars land. */
    cardRise: number;
    count: number;
    starFirst: number;
    starGap: number;
    settle: number;
  };
  lose: { card: number; settle: number };
}

/** First rule whose event matches and whose minimums are met picks the recipe. */
export interface EffectRule {
  event: EffectEvent;
  minTier: number;
  minStrength: number;
  minCombo: number;
  recipe: string;
}

export interface EffectsTuning {
  /** Hard cap on live particles. */
  maxParticles: number;
  /** Frames slower than frameMs lower the effect quality (fewer particles) down to minQuality. */
  budget: { frameMs: number; minQuality: number; dropPerSecond: number; risePerSecond: number };
  /** Family strengths when the player asks for reduced motion. */
  reducedMotion: Record<EffectFamily, number>;
  /** Combo counter: shown from `show` merges; ends after endSeconds without a merge. Each step boosts strength by perStep, up to maxBoost. */
  combo: { show: number; endSeconds: number; perStep: number; maxBoost: number };
  /** Soft vignette near the line. */
  danger: { alpha: number; pulseHz: number; pulseDepth: number; fadeSeconds: number };
  /** Vibration patterns in milliseconds: on, off, on... */
  haptics: Record<string, number[]>;
  rules: EffectRule[];
  recipes: Record<string, EffectStep[]>;
  finish: FinishTiming;
}

function opt(o: Record<string, unknown>, key: string, where: string, fallback: number): number {
  return o[key] === undefined ? fallback : num(o, key, where);
}

function hex(v: string, where: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(v)) fail(where, `colour ${v} must be #rrggbb`);
  return Number.parseInt(v.slice(1), 16);
}

function textSlot(v: unknown, where: string): TextSlot | null {
  if (v === undefined || v === null) return null;
  if (v !== 'merge' && v !== 'name') fail(where, "slot must be 'merge' or 'name'");
  return v;
}

function color(o: Record<string, unknown>, where: string, fallback: EffectColor): EffectColor {
  const v = o.color;
  if (v === undefined) return fallback;
  if (v === 'fruit' || v === 'white' || v === 'dust' || v === 'rainbow') return v;
  if (typeof v === 'string') return hex(v, where);
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffffff) return v;
  return fail(where, 'color must be fruit, white, dust, rainbow or #rrggbb');
}

function numbers(v: unknown, where: string): number[] {
  if (!Array.isArray(v) || !v.every((n) => typeof n === 'number' && Number.isFinite(n)))
    fail(where, 'expected a list of numbers');
  return v as number[];
}

function parseStep(raw: unknown, where: string, haptics: Record<string, number[]>): EffectStep {
  if (!isRecord(raw)) fail(where, 'step must be an object');
  const at = opt(raw, 'at', where, 0);
  const n = (k: string) => num(raw, k, where);
  switch (raw.type) {
    case 'burst':
      return {
        at,
        type: 'burst',
        count: n('count'),
        perTier: opt(raw, 'perTier', where, 0),
        speed: n('speed'),
        life: n('life'),
        size: n('size'),
        gravity: n('gravity'),
        color: color(raw, where, 'fruit'),
        up: raw.up === true,
      };
    case 'ring':
      return {
        at,
        type: 'ring',
        from: n('from'),
        to: n('to'),
        life: n('life'),
        width: n('width'),
        alpha: n('alpha'),
        color: color(raw, where, 'fruit'),
      };
    case 'flash': {
      const c = color(raw, where, 0xffffff);
      if (typeof c !== 'number') fail(where, 'flash color must be #rrggbb');
      return { at, type: 'flash', alpha: n('alpha'), life: n('life'), color: c };
    }
    case 'shake':
      return {
        at,
        type: 'shake',
        amount: n('amount'),
        perTier: opt(raw, 'perTier', where, 0),
        perChain: opt(raw, 'perChain', where, 0),
      };
    case 'slowmo':
      return { at, type: 'slowmo', scale: n('scale'), hold: n('hold'), ease: n('ease') };
    case 'zoom':
      return { at, type: 'zoom', amount: n('amount'), life: n('life') };
    case 'haptic': {
      const pattern = raw.pattern;
      if (typeof pattern !== 'string' || !(pattern in haptics))
        fail(where, `pattern must name one of the haptics: ${Object.keys(haptics).join(', ')}`);
      return { at, type: 'haptic', pattern };
    }
    case 'text': {
      if (typeof raw.text !== 'string' || raw.text === '') fail(where, 'text must be a string');
      return {
        at,
        type: 'text',
        text: raw.text,
        size: n('size'),
        rise: n('rise'),
        life: n('life'),
        y: opt(raw, 'y', where, 0),
        color: color(raw, where, 'white'),
        slot: textSlot(raw.slot, where),
      };
    }
    case 'sound': {
      const sound = raw.sound;
      if (typeof sound !== 'string' || !(SOUND_NAMES as string[]).includes(sound))
        fail(where, `sound must be one of ${SOUND_NAMES.join(', ')}`);
      return {
        at,
        type: 'sound',
        sound: sound as SoundName,
        level: n('level'),
        notes: raw.notes === undefined ? [] : numbers(raw.notes, where),
        rise: opt(raw, 'rise', where, 0),
      };
    }
    case 'confetti':
      return {
        at,
        type: 'confetti',
        count: n('count'),
        life: n('life'),
        size: n('size'),
        gravity: n('gravity'),
        drift: n('drift'),
      };
    default:
      return fail(where, `unknown step type ${String(raw.type)}`);
  }
}

/** Checks data/feel/effects.json: every rule names a known event and recipe, every step is complete. */
export function parseEffects(raw: unknown): EffectsTuning {
  const where = 'data/feel/effects.json';
  if (!isRecord(raw)) fail(where, 'expected an object');
  const hapticsRaw = rec(raw, 'haptics', where);
  const haptics: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(hapticsRaw)) haptics[k] = numbers(v, `${where} haptics.${k}`);
  const recipesRaw = rec(raw, 'recipes', where);
  const recipes: Record<string, EffectStep[]> = {};
  for (const [name, steps] of Object.entries(recipesRaw)) {
    if (!Array.isArray(steps)) fail(where, `recipe ${name} must be a list of steps`);
    recipes[name] = steps
      .map((s: unknown, i) => parseStep(s, `${where} recipes.${name}[${String(i)}]`, haptics))
      .sort((a, b) => a.at - b.at);
  }
  if (!Array.isArray(raw.rules)) fail(where, 'rules must be a list');
  const rules = raw.rules.map((r: unknown, i): EffectRule => {
    const w = `${where} rules[${String(i)}]`;
    if (!isRecord(r)) fail(w, 'rule must be an object');
    if (!EVENTS.includes(r.event as EffectEvent))
      fail(w, `event must be one of ${EVENTS.join(', ')}`);
    if (typeof r.recipe !== 'string' || !(r.recipe in recipes))
      fail(w, 'recipe must name a recipe');
    return {
      event: r.event as EffectEvent,
      minTier: opt(r, 'minTier', w, 0),
      minStrength: opt(r, 'minStrength', w, 0),
      minCombo: opt(r, 'minCombo', w, 0),
      recipe: r.recipe,
    };
  });
  const rm = rec(raw, 'reducedMotion', where);
  const reducedMotion = {} as Record<EffectFamily, number>;
  for (const f of EFFECT_FAMILIES) reducedMotion[f] = num(rm, f, `${where} reducedMotion`);
  const budget = rec(raw, 'budget', where);
  const combo = rec(raw, 'combo', where);
  const danger = rec(raw, 'danger', where);
  const finish = rec(raw, 'finish', where);
  const winT = rec(finish, 'win', `${where} finish`);
  const loseT = rec(finish, 'lose', `${where} finish`);
  const w = (k: string) => num(winT, k, `${where} finish.win`);
  return {
    maxParticles: num(raw, 'maxParticles', where),
    budget: {
      frameMs: num(budget, 'frameMs', where),
      minQuality: num(budget, 'minQuality', where),
      dropPerSecond: num(budget, 'dropPerSecond', where),
      risePerSecond: num(budget, 'risePerSecond', where),
    },
    reducedMotion,
    combo: {
      show: num(combo, 'show', where),
      endSeconds: num(combo, 'endSeconds', where),
      perStep: num(combo, 'perStep', where),
      maxBoost: num(combo, 'maxBoost', where),
    },
    danger: {
      alpha: num(danger, 'alpha', where),
      pulseHz: num(danger, 'pulseHz', where),
      pulseDepth: num(danger, 'pulseDepth', where),
      fadeSeconds: num(danger, 'fadeSeconds', where),
    },
    haptics,
    rules,
    recipes,
    finish: {
      skipLock: num(finish, 'skipLock', `${where} finish`),
      win: {
        beat: w('beat'),
        dropGap: w('dropGap'),
        dropGapMin: w('dropGapMin'),
        dropsBreath: w('dropsBreath'),
        popGap: w('popGap'),
        popFaster: w('popFaster'),
        popGapMin: w('popGapMin'),
        popLastGap: w('popLastGap'),
        maxPops: w('maxPops'),
        numberHold: w('numberHold'),
        numberFlight: w('numberFlight'),
        breath: w('breath'),
        emptyCard: w('emptyCard'),
        cardRise: w('cardRise'),
        count: w('count'),
        starFirst: w('starFirst'),
        starGap: w('starGap'),
        settle: w('settle'),
      },
      lose: {
        card: num(loseT, 'card', `${where} finish.lose`),
        settle: num(loseT, 'settle', `${where} finish.lose`),
      },
    },
  };
}
