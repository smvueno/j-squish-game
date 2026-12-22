One level being played: sim, rules, goal and power-ups wired together. Headless; the app and
the bot drive it with the same calls.

- index.ts: public interface (createLevelRun, LevelRun, replayLevel, RunInput); bonus() and finalScore() give the end-of-level bonus (win only, from the unused drops and the final fruits)
- run.ts: createLevelRun: canonical tuning plus rules (jar width) and fruit mix, targets, rules, goal tracker, the power-up kit (arrivals, three slots, use, give for testing = a test run) on the canonical power-up numbers, the log of every input taken, and canThrow (false the moment the last drop is spent or the level is decided)
- inputs.ts: RunInput (throw, collect, skip, use a power-up) and replayLevel, which plays a run again from its inputs
- level.test.ts: canonical sim configuration in every level, win, drop limit, timer, targets, rules, power-up collect and use, replay, determinism
