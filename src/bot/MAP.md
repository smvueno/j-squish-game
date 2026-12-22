Level bot: plays a level headless through the real level run with a player's inputs (a throw with
spot and velocity every paceSeconds, a held one used when it helps; power-ups arrive by themselves, and with every slot full and another close it uses one to make room). Tuning in data/levels/bot.json.

- index.ts: public interface (playLevel, chooseThrow, chooseCollect, chooseUse, landing, botTuning)
- endless.ts: playEndless: one seeded endless game (the endless module's run) until the jar overflows; watermelons made, board clears, score, drops (`npm run endless:stats`)
- play.ts: playLevel: one seeded run; result is won, loss reason, seconds, drops, score, power-ups collected and used (and which), peak fill; style "random" (random spots, no power-ups) is the difficulty yardstick
- aim.ts: playerThrow (limits a throw to what a flick can do), chooseThrow: scores spots across the jar (merges, buried fruits, height, targets, blocks: a hard throw at one, a merge beside one); landing
- power.ts: chooseCollect (most useful first, a mix over copies, replace the least useful when full, else skip) and chooseUse (pea on the top fruit when nearly full, potato on a fruit touching its bigger twin, tomato (at the spot covering the most pairs), cabbage on the lowest of the kind with the most fruits (three or more, not all touching), onion on a crowded pile with four or more small fruits, radish at the foot of the top fruit once the pile is crowded (about 40% of the line); spends more readily with every slot full)
- tuning.ts: reads data/levels/bot.json
- verify.ts: verifyLevel (seeded runs, pass rule, deterministic rerolls), summarize, limitsFor (drop budget and clock from the median run), underLimits (a free run as it ends with them), randomBand (how often random play may win), starRule (stars by score, above a points goal), monotonicStars (targets never go down inside a world, break levels kept apart)
- verify-entry.ts: what tools/levels-verify.mjs loads in each worker
- verify.test.ts: stats, limits, random band, pass rule, stars, reroll
- stall.test.ts: using up the drop budget never out-scores reaching the goal; the budget bites on careless play
- bot.test.ts: landing, aim, power-up collect and use, a level 1 clear in under a minute, determinism, loss reason
