import type { Resume } from './update';
import type { FinishTiming, FruitDef, Tuning } from '../content';
import type { LoseReason, Outcome, StarReading, StarResult } from '../goals';
import type { LevelRun } from '../level';
import type { PlayableLevel } from '../levelgen';
import type { LevelRecord } from '../progression';
import type { PowerSettings, PowerupId } from '../powerups';
import type { BlockIcon, Hints } from '../screens';
import type { Snapshot } from '../sim';
import type { GameStorage } from '../storage';
import type { Stats } from '../stats';
import type { Leftover } from './finish-flow';
import type { JarTaps } from './power-flow';
import type { PowerHost } from './play';
import type { ProgressStore } from './progress-store';

/** What the level screens need from the game loop. */
export interface Stage {
  startEndless: () => void;
  startLevel: (run: LevelRun) => void;
  setScreen: (screen: 'home' | 'trail' | 'play') => void;
  setPaused: (on: boolean) => void;
  /** The colour behind the jar and the menus: the backdrop of the world the player is in. */
  setBackdrop: (hex: string, jarHex: string) => void;
  latest: () => Snapshot;
  /** The finale celebration (the same effect as a new best). */
  celebrate: () => void;
  /** Fruits in the jar now, for the finish show. */
  leftovers: () => Leftover[];
  /** The score on the HUD counts these bonus points on top of the merge score. */
  setPaid: (points: number) => void;
  /** Where the score is on the page (the bonus numbers fly there), or null. */
  scoreSpot: () => { x: number; y: number } | null;
  /** A finish recipe: the stop beat, confetti in the world's colours, a star landing. */
  finishFx: (event: 'win' | 'lose' | 'confetti' | 'winStar', k: number, colors: number[]) => void;
  /** Leftover fruits pop away on screen only. */
  /** An unused drop turns into points at a spot in the jar (world units). */
  payFx: (at: { x: number; y: number }, pitch: number) => void;
  popFruits: (ids: number[], index: number, fast: boolean) => void;
  /** Reduced motion is asked for. */
  calm: () => boolean;
  /** The developer menu's speed for screen transitions (1 = normal, above is faster). */
  transitionSpeed: () => number;
  /** The finish timing from the feel data. */
  finishTiming: FinishTiming;
  /** A level opens: its name as a sticker over the jar. */
  announce: (text: string) => void;
  /** While set, taps on the jar go here (world position) instead of throwing. */
  tapMode: (taps: JarTaps | null) => void;
  tuning: () => Tuning;
  /** The power-ups of the run on screen (level or endless), or null when it is over. */
  powers: () => PowerHost | null;
  toPage: (x: number, y: number) => { x: number; y: number };
  ppu: () => number;
  /** The Power-ups values in force: the panel's in endless, the canonical ones in a level. */
  powerSettings: () => PowerSettings;
  /** A moment with no place in the jar, sound and haptics only: a power-up arriving, a goal step, a star, a new world. */
  cue: (
    event: 'powerArrive' | 'powerLand' | 'powerBonk' | 'goalStep' | 'starGain' | 'worldEnter',
  ) => void;
  /** A power-up fired: play its feel recipe at its effect area. */
  fired: (id: PowerupId, area: { x: number; y: number; radius: number }) => void;
}

export interface LevelsDeps {
  host: HTMLElement;
  hud: HTMLElement;
  stage: Stage;
  storage: Pick<GameStorage, 'best' | 'seen' | 'markSeen' | 'daily' | 'saveDaily'>;
  hints: Hints;
  store: ProgressStore;
  unlockAll: () => boolean;
  fruitIcon: (tier: number) => string;
  blockIcon: BlockIcon;
  chain: readonly FruitDef[];
  /** Opens Developer tuning (its buttons show only in developer mode). */
  openTuning: () => void;
  /** Shows or hides the compact developer drawer during play. */
  toggleTuningDrawer: () => void;
  openSettings: () => void;
  /** A button that leaves a result: a waiting update switches now and goes to `to`, else `go`. */
  leave: (to: Resume, go: () => void) => void;
  /** Opens the feedback card; null while feedback is off. */
  openFeedback: (() => void) | null;
  share: () => void;
  supportUrl: string;
  /** The app version, shown quietly on the home screen. */
  version: string;
  /** A new install button for the home screen. */
  installButton: () => HTMLElement;
  /** One tap on the title's separator. */
  onDash: () => void;
  stats: Pick<Stats, 'levelStarted' | 'levelEnded' | 'levelQuit' | 'tap'>;
}

/** Test builds only: finish a level without playing it, and look at its state. */
export interface LevelDebug {
  /** Ends the level as won; `score` stands in for the run's score (for star checks). */
  win: (score?: number) => void;
  /** From now on the run stands at these (drops left, seconds left, score), for checks of the line and the stars. */
  reads: (r: Partial<StarReading>) => void;
  /** Opens level `n` as a test run (as the developer menu does). */
  play: (n: number) => void;
  /** Opens today's daily challenge (a real run, unlike `play`). */
  daily: () => void;
  lose: (reason?: LoseReason) => void;
  state: () => unknown;
}

export interface Current {
  n: number;
  playable: PlayableLevel;
  run: LevelRun;
  /** Set by the test hook to end the level at once. */
  forced: Outcome | null;
  /** Set by the test hook: what the run stands at (the score without the bonus). */
  override: Partial<StarReading>;
  decided: boolean;
  /** The end-of-level bonus of this run (0 until it is decided, and on a loss). */
  bonus: number;
  /** Bonus points that have reached the score so far in the finish show. */
  paid: number;
  /** Unused drops already paid in the finish show: they are gone from the readout. */
  spent: number;
  /** Goal progress already heard: a rise above it gets its sound. */
  goalSeen: number;
  /** The run's one star result, set when it ends: screen, save and stats all read it. */
  earned: StarResult | null;
  /** The daily challenge of this calendar day, or null for a level of the trail. */
  daily: number | null;
  /** Opened from the developer menu: a test run, saves nothing. */
  jumped: boolean;
  /** The level's record and the next level to clear before this result was saved. */
  before: LevelRecord | null;
  nextBefore: number;
}
