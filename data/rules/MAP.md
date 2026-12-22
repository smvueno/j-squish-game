The rule box: one file per rule. Each has a name and text for the level intro, and params as
{ easy, hard } that the level generator blends by the level's difficulty. Code: src/rules.

- trapped.json: fruit in blocks (easy = level 11, hard = level 60, by the level's place, not its difficulty): `start` in the jar, one more every `every` throws up to `cap` in the jar, `layers` hits each, `tier` of the fruit inside (a fraction is the share that gets the higher number), `hitSpeed` a throw must close at, `goal` of a break level, `points` per layer. A plain drop closes at 15.5 at most, a full flick at about 24
- narrow-jar.json: jar width in world units (endless is 6.4)
- timer.json: the clock (its length: `limits.time` in data/levels/generator.json)
