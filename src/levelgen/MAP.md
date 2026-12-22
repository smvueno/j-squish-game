Level generator: (level number, generator version, attempt) in, a complete LevelDef out. Pure and
seeded, all pacing numbers in data/levels/generator.json. Headless.

- index.ts: public interface (newPowerupAt: the kind a world's first level introduces; makeLevel, playableLevel, difficultyOf, waveOf, worldOf, levelSeed, genTables, types)
- types.ts: LevelDef, GenTables (the data table shape), Wave
- tables.ts: reads and checks data/levels/generator.json
- pacing.ts: the length curve (lengthOf), waves (two easier, one hard), boss at the end of each world, milestones (40 and 50: a hard beat inside a world), difficulty ramp
- generator.json has lastLevel (60: the release ends there) and per-band bossTiers; rules may roll another chance from level 31 (`later`)
- goal.ts: goal kind and size from the level's length target (value per drop times efficiency), weighted pick
- generator.json `rush` (rushOf): later halves of worlds and set pieces add the trapped rule's `rush` numbers
- generator.json `powerups`: unlock order, world N has the first N (LevelDef.powerups)
- make-level.ts: makeLevel: fruit mix, goal, rule picks (debuts, exclusions, wave limit); the finale has only the trapped rule, with its own numbers
- seed.ts: levelSeed, a hash of version, number and attempt
- variety.ts: varietyProblems and varietyFixes: no neighbours with the same goal type and rules, no goal/rule combination more than 5 times; tools/levels-verify.mjs rerolls levels 11 and up until it holds
- verified.ts: playableLevel (verified attempt, limits and stars from data/levels/levels.json), verifiedCount, verifiedTuningHash (the canonical tuning the set was verified on)
- verified.test.ts: the stored set matches the generator and the current canonical tuning hash, cleared at the required rate inside its length window; levels 1 to 10 under a minute
- levelgen.test.ts: same input same level, waves, bosses, fruit subset, rule debuts and limits, time window
- limits: makeLevel sets none; the bot measures them (src/bot limitsFor, generator.json `limits`) and playableLevel puts the stored ones on: a drop budget on every level but a survive one (a drop count itself), a clock with the timer rule
- generator.json `verify.random`: the difficulty curve, as the band random play's win rate must fall in by level
