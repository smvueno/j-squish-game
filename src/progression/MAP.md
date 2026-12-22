Level progress, headless: which level is next and the best result per level. No payment gating
yet (Milestone 7); saving it is the storage module's job.

- index.ts: public interface
- progress.ts (each result keeps the generator version `gen` it was played on): emptyProgress, nextLevel (stops at the last level, 60), isUnlocked, recordResult (keeps the best), totalStars, lastLevel, releaseComplete (level 60 cleared), levelAfter (next level or `complete`)
- progression.test.ts: unlock order, best results, immutability, closed levels
