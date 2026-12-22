Player-facing words. All of them live in data/text/en.json, so the game can be translated later by adding another file.

- index.ts: public interface (t, num, hasText, parseTexts)
- text.ts: flattens the JSON to dotted keys; t(key, vars) fills {name} places and throws on a missing key
- text.test.ts: placeholders, missing keys, a text for every fruit, rule and power-up, every t("key") in src exists
- text.ts also has `num`, THE number format ("1,303"): use it for every number a player reads
