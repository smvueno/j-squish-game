Feel: the one place that turns game events into effects. Recipes (named lists of timed steps) and the rules that pick them live in data/feel/effects.json; a new effect or combination is a data change. Feel reads events and writes only to its own views and sinks, never to the sim. Slow motion is a time scale the app applies to how fast fixed ticks come; ticks stay identical.

- index.ts: public interface (createFeel, Feel, Hit, FeelSinks, createRoller, view types)
- feel.ts: trigger(event, hit) picks a recipe and plays it (game events and one event per power-up vegetable, its hit radius = the effect area); update; combo end; danger level; stats
- select.ts: first matching rule (event, min tier, strength, combo) gives the recipe
- player.ts: runs steps (burst, ring, flash, shake, slowmo, zoom, haptic, text, sound) now or later from a fixed queue, each scaled by its family level and the combo boost
- levels.ts: family strength = overall intensity x slider x reduced-motion preset; quality drops when frames run over budget
- camera.ts: shake, zoom punch, flash, slow motion, danger vignette
- marks.ts: pooled shockwave rings and sticker texts (a text `slot` holds one at a time: the merge number with its multiplier; a fruit's name gives way to the combo counter)
- particles.ts: fixed-size particle pool in parallel arrays, hard cap, no garbage per frame; bursts and the whole-screen confetti rain
- combo.ts: cascade counter, pulse, boost, finish after a quiet spell
- roller.ts: number that rolls up to its target
- feel.test.ts: recipe ladder by tier, watermelon sequence then calm, combo count and reset, intensity and sliders, haptic scaling, reduced motion, particle cap, budget, vignette, roller
