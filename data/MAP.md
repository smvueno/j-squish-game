Game content as JSON. Code reads it through src/content.

- fruits/: the fruit chain
- tuning/: numbers per game mode, including the weight rules
- goals/: goal numbers (settle time)
- rules/: the rule box, one JSON per rule (level twists)
- powerups/: power-ups: slots, merges between arrivals, each vegetable's numbers
- levels/: level generator tables and the verified levels; daily-gen.json and daily.json are the same for the daily challenge's pool
- art/: fruit art layers (SVG text)
- feel/: effect and squish numbers
- audio/: sound numbers (volumes, pitches, scale, envelopes, voice cap)
- config/: launch settings (support link, feedback link, statistics url, key and table; empty text = off)
- text/: every player-facing word (en.json), so the game can be translated
- trail/: the level trail: trail.json (step, node sizes, gate, column) and themes.json (path styles, road looks, scenery groups and the hand-tuned world themes)
