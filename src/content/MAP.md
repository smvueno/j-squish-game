Loads data/ JSON and checks it, so the rest of the code gets typed, valid content.

- index.ts: exports fruitChain, baseTuning, canonicalTuning (= endlessTuning), canonicalThrow, tuningHash, feelTuning, audioTuning the parsers and endlessRules (endless.ts, data/tuning/endless-run.json)
- launch.ts: parseLaunch and `launch` (support link, feedback link, statistics target; empty = off), from data/config/launch.json (statistics empty; see vite.launch.ts)
- audio.ts: parseAudio and the AudioTuning types (sound names and the numbers each one needs)
- blocks.ts: BLOCK_SKINS, the looks a block round a trapped fruit can have. A new one needs: art (tools/art/gen_blocks.py), `block.<id>` texts, `<id>Crack` and `<id>Break` recipes and sounds, and a world that names it in data/trail/themes.json
- types.ts: FruitDef and Tuning types
- validate.ts: parseChain, parseTuning (throw with file and field on bad data)
- content.test.ts: chain order from the spec, validation errors
- audio.test.ts: audio data covers every sound, top-fruit phrases, validation errors
