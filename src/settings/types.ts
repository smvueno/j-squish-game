/** What a slider changes. The app reads this; the settings store does not care. */
export type Bind =
  /** A number in the feel data (finish: the level finish's timing), found by dotted path. scale = base * value, divide = base / value, set = value. */
  | { kind: 'feel' | 'finish' | 'sim'; paths: string[]; mode: 'scale' | 'divide' | 'set' }
  /** The spring that makes the held fruit trail the finger. */
  | { kind: 'follow' }
  /** Strength of one effect family, or 'intensity' for all of them. */
  | { kind: 'effects'; target: string }
  /** Master volume, or one family of sounds. */
  | { kind: 'audio'; target: string }
  /** A power-up number: target "radish.radius" scales that number of data/powerups, "offer.everyMerges" is the merge count. */
  | { kind: 'power'; target: string }
  /** A view switch the game reads, such as the aim line. */
  | { kind: 'view'; target: string };

export interface SliderDef {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  /**
   * A physics value: its default is the canonical one (data/tuning/canonical.json), and levels fix
   * it, so it is disabled while a level is played.
   */
  canonical: boolean;
  /** percent (value 1 = 100%) or plain number. */
  format: 'percent' | 'number';
  /** A toggle is a slider with values 0 (off) and 1 (on), drawn as a switch. */
  control: 'slider' | 'toggle';
  bind: Bind;
}

export interface SectionDef {
  id: string;
  title: string;
  /** Short line under the section title, such as when its values take effect. */
  note: string;
  /** Shows a "New game now" button, for values that only apply from the next game. */
  restart: boolean;
  sliders: SliderDef[];
}

export interface PanelSchema {
  /** Bumped when the defaults change on purpose: values saved under an older version are dropped once. */
  version: number;
  sections: SectionDef[];
}

/** Where the values are kept between visits. Both calls may do nothing. */
export interface SettingsBackend {
  load(): string | null;
  save(text: string): void;
}
