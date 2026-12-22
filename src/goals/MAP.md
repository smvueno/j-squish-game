Level goals and lose conditions, decided from sim events only. Headless.

- index.ts: public interface (createGoalTracker, starTier, nextStar, goalsTuning, types)
- types.ts: GoalDef (make, score, clear, survive), Limits, Outcome, LoseReason, Progress, StarRule
- tracker.ts: createGoalTracker (progress for the HUD, win, overflow, out of drops, out of time), stars.ts (starTier, nextStar: always by score; runStars: the one StarResult of a finished run that the screen, save and stats read)
- tuning.ts: reads data/goals/goals.json (settle time after the last drop, dropPoints, bonusByTier)
- bonus.ts: the end-of-level bonus, on a win: every unused drop pays dropPoints and every fruit left pays by tier (steep, in data), times the level multiplier; `endlessResult` adds the fruit part, at the board clears' multiplier, to an endless run's score ; `scoreParts` takes a final score apart for the result card (bonus.test.ts)
- goals.test.ts: each goal kind, each lose condition
- stars.test.ts: tiers by score, the next star
