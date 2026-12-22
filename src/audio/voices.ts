export interface VoiceRule {
  /** Most voices of this sound at once. */
  cap: number;
  /** Seconds between two starts of this sound. */
  minGap: number;
}

interface Voice {
  sound: string;
  start: number;
  end: number;
}

export interface Voices {
  /** Books a voice from start to end (audio clock seconds) if the caps allow it. */
  admit(sound: string, start: number, end: number, rule: VoiceRule): boolean;
  /** Voices still sounding at time t. */
  active(t: number): number;
  clear(): void;
}

/**
 * Voice cap: a total limit plus a limit and a minimum gap per sound, so 30 impacts in one frame
 * stay a few clean taps instead of noise. A refused sound is skipped, never cut off mid-way (cuts click).
 */
export function createVoices(max: number): Voices {
  let voices: Voice[] = [];
  return {
    admit(sound, start, end, rule) {
      voices = voices.filter((v) => v.end > start);
      if (voices.length >= max) return false;
      let same = 0;
      for (const v of voices) {
        if (v.sound !== sound) continue;
        same++;
        if (Math.abs(v.start - start) < rule.minGap) return false;
      }
      if (same >= rule.cap) return false;
      voices.push({ sound, start, end });
      return true;
    },
    active: (t) => voices.filter((v) => v.start <= t && v.end > t).length,
    clear() {
      voices = [];
    },
  };
}
