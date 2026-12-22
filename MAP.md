J-SQUISH repo root.

- README.md: introduction and how to build it yourself
- LICENSE: MIT with the Commons Clause
- AGENTS.md: what the game is, how to run and test, module rules
- data/: game content as JSON
- src/: game code, one module per folder
- tests/: tests that are not unit tests (timing)
- eslint.config.js: lint rules, module boundaries, headless rules
- tsconfig.json: TypeScript strict settings
- vitest.config.ts: unit test runner
- vitest.perf.config.ts: timing test runner
- vite.config.ts: build settings
- vite.launch.ts: puts the private statistics target (when its file is there) into a build
- vite.pwa.ts: manifest, watermelon icons (drawn from `data/art/cast.json`), `sw.js`, and the build check that fails when a file the app refers to is not precached
- vite.worker.ts: the service worker's source (precache with hashes, one cache per version, waits for the page to apply it) and `checkPrecache`
- site/: the published site around the game: `index.html` (landing page), `root-sw.js` (removes the old root worker), `site.json` (public URLs)
- index.html: the page (title, meta, HUD markup, game-over dialog)
- tools/: art generator, the bot verify of levels and of the daily pool, single-file build, browser smoke check
