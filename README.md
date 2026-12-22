# J-SQUISH

A squishy fruit merge game for the phone and the browser. Drop or throw fruit into the jar, merge two of a kind into the next bigger one, up to the watermelon. There is a trail of 60 levels with goals and vegetable power-ups, and an endless mode. No ads.

**Page:** https://smvueno.github.io/j-squish-game/
**Play it here:** https://smvueno.github.io/j-squish-game/play/

## Build it yourself

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev          # local dev server
npm test             # unit tests
npm run build        # the installable game, in dist/
npm run build:site   # landing page plus the game under play/, in dist-site/
```

`dist/` and `dist-site/` are static sites: put them on any static host. Serve over https to get install and offline play.

The build draws the app icons with headless Chrome. It looks for `/usr/bin/google-chrome`; set `CHROME` to the path of yours. Without Chrome the build still works, with an SVG icon instead.

## Play statistics: off in your own copy

A copy you build yourself sends nothing: `stats.url` and `stats.anonKey` in `data/config/launch.json` are empty, so statistics and the feedback button are off. To collect your own, make a Supabase project, run `supabase/j_squish_stats.sql` and `supabase/j_squish_feedback.sql` in its SQL editor after changing the allowed origin in both to your site's address, then fill in `url` and `anonKey` (the publishable key, never a secret one). The `supportUrl` in the same file is the author's support link.

## Layout

| Folder      | What                                                                |
| ----------- | ------------------------------------------------------------------- |
| `src/`      | The game in TypeScript (PixiJS for graphics, Rapier 2D for physics) |
| `data/`     | Levels, art, sounds, texts and settings as JSON                     |
| `site/`     | The landing page                                                    |
| `tools/`    | Build and check scripts                                             |
| `supabase/` | Tables for statistics and feedback                                  |
| `tests/`    | Timing tests (unit tests sit next to the code)                      |

[AGENTS.md](AGENTS.md) has the engineering guide.

## Support

If you like the game, you can [support it on Ko-fi](https://ko-fi.com/jensmadsen).

## Licence

Source-available. Free to use, change and share, with credit to Jens Madsen. Not free to sell: MIT with the Commons Clause, see [LICENSE](LICENSE). The Fredoka font keeps its own licence (SIL OFL, [site/assets/fonts/OFL.txt](site/assets/fonts/OFL.txt)).
