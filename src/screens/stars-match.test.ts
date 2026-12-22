import { describe, expect, it } from 'vitest';
import { runStars, type StarRule } from '../goals';
import { emptyProgress, recordResult } from '../progression';
import { starMarks, starNoteFor } from './describe';

/**
 * The win screen's filled marks, its note, the saved record and the trail node's stars must all say
 * the same number. Walks the scores across and around a rule's thresholds.
 */
const rule: StarRule = { two: 500, three: 850 };
const reading = (score: number) => ({ dropsLeft: 4, secondsLeft: null, score });
const scores = [0, 1, 446, 499, 500, 501, 554, 796, 849, 850, 851, 904, 1700];

/** The tier the note talks about: the marks it names ("★★★ needs ..."), or 3 for "Perfect". */
const noteTier = (text: string, perfect: boolean): number =>
  perfect ? 3 : (/^(★+)/.exec(text)?.[1]?.length ?? -1) - 1;

describe('one star result everywhere', () => {
  it('marks, note, save and trail node agree', () => {
    for (const score of scores) {
      const result = runStars(true, rule, reading(score));
      expect(result.stars, String(score)).toBe(score >= 850 ? 3 : score >= 500 ? 2 : 1);

      const marks = starMarks(result);
      expect(marks.filter((m) => m === 'on').length).toBe(result.stars);
      expect(marks.slice(0, result.stars).every((m) => m === 'on')).toBe(true);

      const note = starNoteFor(result);
      expect(note).not.toBeNull();
      if (note) expect(noteTier(note.text, note.perfect), note.text).toBe(result.stars);

      const saved = recordResult(emptyProgress(), 1, {
        won: true,
        stars: result.stars,
        score,
        drops: 10,
        gen: 1,
      }).results[1];
      expect(saved?.stars).toBe(result.stars);
    }
  });

  it('the case from the report: 796 of 850 points is two stars, two marks, a note for three', () => {
    const result = runStars(true, rule, reading(796));
    expect(result.stars).toBe(2);
    expect(starMarks(result)).toEqual(['on', 'on', 'off']);
    expect(starNoteFor(result)?.text).toContain('★★★ needs 850 points');
  });

  it('a loss has no marks and no note; a level without a rule gives one star', () => {
    const lost = runStars(false, rule, reading(900));
    expect(starMarks(lost)).toEqual(['off', 'off', 'off']);
    expect(starNoteFor(lost)).toBeNull();
    const plain = runStars(true, null, reading(0));
    expect(starMarks(plain)).toEqual(['on', 'off', 'off']);
    expect(starNoteFor(plain)).toBeNull();
  });
});
