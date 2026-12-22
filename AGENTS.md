# J-SQUISH

Fruit merge phone game by J-BRAND. Fruits drop into a jar; two of the same fruit merge into the next
bigger one, up to the watermelon. TypeScript, PixiJS (graphics), Rapier 2D deterministic build
(physics). No ads.

`README.md` is the short introduction for people who build it themselves; this file is the
engineering guide.

## Run

| Command                 | What                                                                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm install`           | Install                                                                                                                                                                                                                  |
| `npm test`              | Unit tests (Vitest)                                                                                                                                                                                                      |
| `npm run perf`          | 500-body timing test, prints ms per step                                                                                                                                                                                 |
| `npm run typecheck`     | TypeScript strict check                                                                                                                                                                                                  |
| `npm run lint`          | ESLint (with module boundaries) + Prettier                                                                                                                                                                               |
| `npm run format`        | Prettier write                                                                                                                                                                                                           |
| `npm run dev`           | Vite dev server (home screen, levels and endless)                                                                                                                                                                        |
| `npm run build:single`  | One self-contained `dist-single/index.html` for phone test builds (no network, not committed); add `-- --mode test` for the debug hook                                                                                   |
| `npm run audio:check`   | Renders every sound offline in headless Chrome, checks peaks, length and highs                                                                                                                                           |
| `npm run endless:stats` | Bot plays 100 seeded endless games (`-- 200` for more) and prints watermelon and board clear rates; several minutes                                                                                                      |
| `npm run levels:verify` | Bot plays levels 1 to 60 (6 seeded runs each), rerolls failures, repetitive neighbours and levels random play wins too often or too rarely, writes `data/levels/levels.json`; about 4 minutes, longer when levels change |
| `npm run daily:verify`  | Bot plays the 180 daily levels (`data/levels/daily-gen.json`), writes `data/levels/daily.json`; 5 to 10 minutes. A test fails until it is current                                                                        |
| `npm run build`         | Typecheck, then the installable site in `dist/` (see Build output below)                                                                                                                                                 |
| `npm run build:site`    | Runs the tests, then the published site in `dist-site/`: landing page at the root, the game under `play/`                                                                                                                |
| `npm run smoke`         | Headless Chrome plays the single-file build and checks it (needs `build:single` first)                                                                                                                                   |

Checks (typecheck, lint, test, perf) run automatically on every push via GitHub Actions (`.github/workflows/ci.yml`).

## Layout

| Folder         | What                                                    |
| -------------- | ------------------------------------------------------- |
| `data/`        | Content as JSON. Code only reads it                     |
| `src/<module>` | One module per folder, used only through its `index.ts` |
| `tests/perf/`  | Timing tests, run apart from unit tests                 |

## Modules built so far

| Module        | Job                                                                                                                                                                                                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rng`         | Seeded random numbers (`createRng`)                                                                                                                                                                                                                                                                                |
| `content`     | Loads and validates `data/` JSON into typed objects                                                                                                                                                                                                                                                                |
| `sim`         | Deterministic world: drop, collide, merge, game over, events, state hash                                                                                                                                                                                                                                           |
| `art`         | Approved fruit and power-up vegetable art (vector layers in `data/art/`); fruits rasterised at the device's pixel size, vegetables as inline SVG                                                                                                                                                                   |
| `face`        | Squash and stretch spring, face per situation, merge pull and pop                                                                                                                                                                                                                                                  |
| `feel`        | Effect recipes from `data/feel/effects.json`: particles, rings, flash, shake, slow motion, zoom, haptics, sticker text, combo, danger vignette, rolling score                                                                                                                                                      |
| `render`      | PixiJS drawing of snapshots, interpolated between fixed steps                                                                                                                                                                                                                                                      |
| `audio`       | Synthesised sound from `data/audio/`: event cues, chain pitch, voice cap, bus, mute                                                                                                                                                                                                                                |
| `ui`          | HUD and game-over dialog (DOM)                                                                                                                                                                                                                                                                                     |
| `platform`    | Device features behind small interfaces: vibration (browser now, native later)                                                                                                                                                                                                                                     |
| `storage`     | One versioned save document in localStorage with migrations, backups and in-memory fallback                                                                                                                                                                                                                        |
| `app`         | Game loop, input, wiring of all modules, endless mode                                                                                                                                                                                                                                                              |
| `goals`       | Level goals (make, score, clear, survive, break), HUD progress, lose conditions (overflow, out of drops, out of time), end-of-level bonus (a win pays every unused drop and every fruit left in the jar by tier, times the level multiplier), stars (1 = goal, 2 and 3 = score including the bonus)                |
| `rules`       | Rule box: one plugin per twist plus `data/rules/<id>.json` (timer, narrow-jar, trapped)                                                                                                                                                                                                                            |
| `powerups`    | Six vegetables (radish bomb, cabbage gathers one kind, pea pop, tomato magnet, potato grow, onion pops the small fruits) from `data/powerups/`, three slots, the next vegetable of a seeded order arrives by itself every few merges (lost when all slots are full); a level draws only its world's unlocked kinds |
| `levelgen`    | Level number + generator version + attempt in, `LevelDef` out (with its score multiplier: a curve per world in `generator.json` `scoreCurves`), from `data/levels/generator.json`; verified set with the measured drop budget, clock and stars in `data/levels/levels.json`                                        |
| `daily`       | One bot-verified challenge per calendar day from a pool, and its streak                                                                                                                                                                                                                                            |
| `level`       | One level being played: sim, rules, goal and power-ups wired, inputs logged for replay; the app and the bot use the same calls                                                                                                                                                                                     |
| `endless`     | An endless run: the sim with endless mode's rules (data/tuning/endless-run.json) and its power-ups, for app and bot                                                                                                                                                                                                |
| `bot`         | Headless level player (throws with spot and velocity, power-up picks) and the level verify logic                                                                                                                                                                                                                   |
| `progression` | Next level, unlocks, best result per level, save and load as text (no payment gating yet)                                                                                                                                                                                                                          |
| `text`        | Every player-facing word from `data/text/en.json` (`t(key, vars)`)                                                                                                                                                                                                                                                 |
| `trail`       | The level trail: two designed worlds (meadow, beach) from `data/trail/themes.json`, terrain and water from the path, scenery by ground rules, gates, nodes that never touch, rule debuts; ends at level 60 into coming soon                                                                                        |
| `stats`       | Anonymous play statistics: one small row per finished level or game and one per session, sent to Supabase when the build has a url and key (`data/config/launch.json` ships empty = sends nothing)                                                                                                                 |
| `screens`     | Home, level trail, level card, goal HUD, pause, power-up tray, ring, arrivals and effects, result screens (DOM)                                                                                                                                                                                                    |

## Build output

`npm run build` writes the deployable site to `dist/`. It is a static site: upload the folder to any static host (GitHub Pages, Netlify, Cloudflare Pages), in any sub-folder (paths are relative). It holds `index.html`, `assets/`, `manifest.webmanifest`, `sw.js` (offline cache and background updates) and `icons/`. Offline: the worker downloads every file listed in its build-generated list (name and content hash of every file in `dist/`, one cache per version) at install; if anything fails the new cache is deleted and the old version keeps working; the worker tells the page how many files are stored (progress for the top update bar); the page applies a finished download only between games or on the button that leaves a result (never during play, the finish or the result card; it then goes where that button led), and after the bar has filled (it takes at least about 2.8 s), then shows a "Game updated" card once per version. The build fails if a file the page, styles, code or manifest refer to is missing from the list (`vite.worker.ts`, `checkPrecache`). Statistics that cannot be sent wait in a small bounded queue in local storage. Icons are drawn at build time from the watermelon art (white edge and crown fully inside, 6% air above and below; the maskable one inside the central 80%) with headless Chrome (set `CHROME` if it is not at /usr/bin/google-chrome; without it the build falls back to an SVG icon). Serve over https for the service worker. `dist-single/` (build:single) is only for test viewers and has no service worker. Launch settings (support link, stats) are in `data/config/launch.json`; a build takes `stats` from `data/config/launch.private.json` instead when that file exists (`vite.launch.ts`). The tables are in `supabase/`; the database only takes rows sent from the allowed origin.

`npm run build:site` writes what is published to `dist-site/` (copy all of it, `.nojekyll` too, to
the public repo `j-squish-game`): `index.html` is the landing page (`site/index.html`, see `site/MAP.md`; its art is written from `data/art/` at build time, its screenshots are committed and remade with `node tools/site-shots.mjs`), `play/` is
`dist/` unchanged, so the installed app starts at and is scoped to `play/`. `sw.js` at the root
(`site/root-sw.js`) removes the old
root worker from a browser that still has it: it deletes that worker's caches (`j-squish-<hash>`;
the game's are `j-squish-play-<hash>`), unregisters and reloads. Saves are in localStorage (per origin), so they carry over. The public URLs are in
`site/site.json`.

Planned next: `stickers`, `online`.

## Rules

- `sim`, `rng`, `content`, `settings`, `goals`, `rules`, `powerups`, `levelgen`, `level`, `bot`,
  `progression`, `trail` and `text` run headless in Node: no DOM, no `Math.random`, no wall clock. Lint enforces it.
- A level is fully defined by (number, generator version, attempt). Changing `data/levels/`, a
  rule or the canonical tuning (`data/tuning/canonical.json`, the shipped physics feel) changes levels:
  run `npm run levels:verify` and commit the new `levels.json`. A test fails until you do.
- Import another module only through its `index.ts`. Lint enforces it.
- World units, not pixels. y points up, floor of the jar at y = 0, jar centred on x = 0.
- The sim steps at a fixed 60 Hz. Render interpolates; it never changes sim time.
- Physics bodies are plain circles. Squish is drawn only.
- Failing test first, small commits, one concern per commit. No secrets, no screenshots.
- One file, one job, under about 300 lines. Every folder has a `MAP.md`.
