The rule box: each level twist is one small plugin plus its data in data/rules/<id>.json. Headless.

- index.ts: public interface (resolveRule, ruleTuning, startRules, ruleData, types)
- types.ts: RuleId, RuleUse (a rule with concrete params), RuleData, RulePlugin hooks (resolve, configure, start)
- rule-set.ts: the plugin table; resolve, tuning and live events for a level's rules
- data.ts: reads and checks data/rules/*.json
- floor.ts: placeOnFloor, even slots on the jar floor (clear-goal targets); placeInRows, any number in rows (blocks)
- params.ts: blend (easy to hard by difficulty), param (read a resolved param)
- timer.ts: the clock runs; how long it gives is measured with the drop budget (src/bot/verify.ts limitsFor)
- narrow-jar.ts: thinner jar through the tuning
- hit.ts: how a hard hit travels down through fruit resting on each other (hit.test.ts)
- trapped.ts: fruit trapped in blocks: cracked by a hard throw (closing speed, so any fruit can; through a pile too) a merge right beside, or a radish bomb whose circle touches it (onBlast), a weak hit only thuds, pays points when it breaks, keeps coming through the preview (much faster when breaking is the goal); amounts grow with the level's place in the release, plus the level's rush times the data's `rush` numbers, capped at MOST_BLOCKS; trapped.test.ts
- rules.test.ts: the other rules, each alone
