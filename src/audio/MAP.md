Sound: every sound synthesised with Web Audio from data/audio/audio.json, no audio files.

- index.ts: public interface (createAudio for the game; buildBus, createMixer, renderCue, cueLength, noiseBuffer for the offline check)
- engine.ts: createAudio: one AudioContext made on the first tap, mute, panel volume and family levels, music hook (musicInput)
- mix.ts: createMixer: sim events to cues (pitch, level, size), merge chain scale, climbing pops for removed fruit, top-fruit phrases, danger pulse, mute. No Web Audio, runs headless
- voices.ts: voice cap: total, per sound, minimum gap
- cue.ts: the Cue type, how long each cue sounds, pitch helpers
- synth.ts: one recipe per sound (knock, squish, pop, bells, watermelon, heartbeat, falling phrase, whoosh, tap, tick, fruit bubble, and one soft gliding voice shared by the five power-up vegetables)
- tones.ts: sine tone and filtered noise burst with soft envelopes; the shared noise buffer
- bus.ts: master bus: roll-off, compressor, limiter, master level; music input
- mix.test.ts, voices.test.ts: event-to-sound mapping, chain pitch and reset, voice cap, mute, variation

## Every game event and its feedback

Sound comes from the mixer (sim events) or a feel recipe (data/feel/effects.json); haptics from the recipe. A new event gets a row here.

| Event                                                                  | Sound                         | Haptic              |
| ---------------------------------------------------------------------- | ----------------------------- | ------------------- |
| Button press (every button, tray slots, trail nodes)                   | tap                           | tap                 |
| Throw, drop                                                            | throw, release                | none                |
| Fruit lands or bumps, squashes                                         | land, impact, squish          | none                |
| Merge (by size), pineapple and watermelon made                         | merge, reward, watermelon     | tick to watermelon  |
| Combo ends                                                             | reward                        | combo               |
| Two watermelons clear the board (endless): start, each pop, multiplier | reward, merge, reward         | boom, tick, newBest |
| Fruit popped by onion or pea (climbing run)                            | bubble                        | tick                |
| Power-up arrives, lands, bonks                                         | pea, reward, impact + cabbage | tick, soft, medium  |
| Power-up fired (six)                                                   | its own                       | yes                 |
| Block thud, crack, break                                               | crate/sand                    | soft, soft, strong  |
| Goal step (make, clear, break)                                         | reward, high note             | tick                |
| Star or best crown lights during play                                  | reward                        | star                |
| Danger line                                                            | heartbeat                     | none                |
| Game over, level lost                                                  | falling phrase                | soft                |
| Score rolling (also bonus numbers landing)                             | tick                          | none                |
| Level won, leftover fruit pops, star lands on card                     | reward, merge, reward         | yes                 |
| New best, finale                                                       | reward                        | newBest             |
| New world entry                                                        | reward run                    | newBest             |

Intentionally silent: a fruit appearing or dozing off, points text, aiming, last drops or seconds (red pulse), level name sticker, hints, confetti (the card's stars sound), screen wipes and the trail trip (the card already sounded the stars), update bar.
