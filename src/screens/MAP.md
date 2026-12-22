Level screens in plain DOM, in the game's look. They know nothing of the game loop: the app gives them data and callbacks.

- index.ts: public interface (also loads screens.css)
- star.ts, star.css: THE star (filled, rounded corners; bright = earned, dim = not): `starIcon`, `starRow`, `withStars`/`setStarText` (a ★ in a sentence becomes the drawing). Every star in the UI comes from here; never type a star glyph into the DOM
- flame.ts, flame.css: the streak flame in the star's sticker style; daily-marks.ts: the flame with its count and today's mark (home button, daily card, daily win) and the lost, again, still-lit strip (card and lost daily)
- dom.ts: el, button, fruitImg, createLayer (dimmed layer with one panel, centre or bottom; opened, it goes on top of the one overlay stack from ui, home and trail are base screens outside it)
- describe.ts: a level in plain words (goal with fruit tiers, rules, limits, lose reason, clock, the three star rules, what was missing for the next star); describe.test.ts; also goal label, meter text, end-screen facts, star note
- credit.ts, credit.css: the card behind the home foot's "A game by Jens Madsen" line (mascot with a heart, the note, OK)
- home-scene.ts: the home screen's backdrop: the current world's scenery (ground, stream or sea, a few pieces and landmarks, no path, no nodes) as one tile that repeats upward without a seam; three copies drift slowly on one transform (static with reduced motion), faded and darkened behind the menu
- install-ui.ts: the install button (home and settings; shows and hides itself from the platform installer's view: Install game, Add to Home Screen, Open in Safari to install, How to install, a short Installed note) and the small how-to sheet (iOS: Share then Add to Home Screen with icons; in-app browser; browser menu; Safari Dock)
- bonus-fly.ts: the end-of-level bonus numbers: a "+points" sticker (bigger for more points) pops out at a leftover fruit, stands to be read, then flies in an arc to the score (hold and flight times from the feel data; land() lands all at once, clear() drops them); `total` shows the whole bonus once over the empty jar; the CSS is in powerups.css
- trail-view.ts: the trail. Level 1 at the bottom, path going up, ending in fog after the last world; only what is near the screen exists as elements. Layers: ground bands, ground and water, path, scenery, nodes, gates and the end sign. A tap on a locked level says how many levels are left; `arrive` plays the trip after a level, `spot` gives a node's place for a wipe
- trail-world.ts: each world's ground colour, the gates (posts, sign, and the row of power-ups: had, new in this world, locked silhouettes), the fog and the "coming soon" sign
- trail-ground.ts: a world's ground as SVG: lighter and darker fields, streams, pond, inlets, the sea with shallows, wet sand and surf
- trail-arrive.ts: the trip after a level: the finished level's new stars land, the walker hops on to the next level from where the shared walker clock has it to where it will be (a slower walk of four hops with the view following when a new world opens); a tap skips it and does not open a card
- arrive-plan.ts: the trip's timing (about half a second, the slow walk only for a new world, nothing with reduced motion); arrive-plan.test.ts
- wipe.ts: THE screen transition (a view transition): the next screen shows inside a soft cream-edged circle growing from the tap (or a trail node) while the old one stays outside; starts only once the next screen is drawn; swaps at once with reduced motion or without view transition support; one asked for while another plays runs after it
- ready.ts: when is the next screen drawn (a few frames, no stall, pictures decoded, safety timeout; ready.test.ts)
- walker.ts: the walking fruit's shared clock (`clockDelay`) and the rule that a walker is built once (`walkerStep`); walker.test.ts
- trail-node.ts: one node (its star row is made again only when its stars change, so the landing animation plays once): a round sticker (ink outline, white edge, shine); done with stars, perfect gold, current with pulse and fruit marker, locked dimmed with a lock; milestone star badge, boss ribbon above the number
- trail-draw.ts: path pieces in the world's road look, bridges and piers with posts where they cross water, and the pooled scenery elements
- scenery-art.ts: the scenery pictures drawn in code like the fruit stickers (white edge, outline, shade, shine)
- trail.css: the trail's styles; also the calm scenery motion (trees and palms sway, flowers and reeds bob, lilies, ducks, boats and buoys float, waves drift, the windmill turns, the surf slides), transform only and off with reduced motion, and the fruit marker that walks around the current node
- new-power.ts, new-power.css: the New power-up! block (world's first level card and the world entry moment)
- card.ts: level card, also the daily's (no number or world, the streak flame and retry picture under it) (a world's first level shows its new power-up acting; head: world small top-left with boss tag and multiplier, level title centred, Close top-right; goal picture and words, how the goal fruit is made as a picture sum, rules that have a sentence, limit chips, the three star rows, Play)
- hud.css: the top bar and goal strip on one grid, from the spacing and type scale in ui.css
- hud-plan.ts: which readouts a level needs (goal, drops, time, star unit) and the test list of quantities; hud-plan.test.ts checks every level has an element for each
- tray.ts: the power-up tray: three round slots centred on the screen as one group at the foot (vegetable and short name; an empty slot is a dashed circle), the selected one lifted with its ready face, a long press on a filled slot shows its label, above the slots one reserved place for either a line (first-time hint, nudges) or the label (name and what it does, next step, with a pointer at its slot), the ring, landing glow and the bonk shake with its "Full!" label
- arrival.ts: a new power-up without stopping play: pops out at the merge big with a sticker label of its name, flies in an arc into its slot and lands with a bounce; with a full bar it hits the tray, bounces off and tumbles out of the screen. Never takes input
- ring.ts: the progress ring badge on the left end of the tray's pill, inside its padding so the slots stay centred (a ring that fills with each merge, empty middle; when the bar is full the whole badge is a solid pulsing red disc, no text)
- veg-fx.ts: a fired vegetable at its target: short small acting animation plus a light ring at the real radius (tomato: lines between the real pairs; cabbage: a purple whirl and streaks from every fruit it takes; onion: an expanding ripple ring), all cut off inside the jar; the aim preview (radius ring for spot power-ups, with the tomato's faint pair links; highlight rings on every fruit the cabbage or onion will take (`marks`), highlight on the fruit for fruit ones); the vegetables' shared SVG defs
- world-entry.ts, world-entry.css: the new-world moment: world number and name, a glimpse of its scenery, the multiplier badge starting again with the steps it will climb, Play (runs what comes next)
- chain-strip.ts: "what merges into what", the fruit chain as a row of pictures (pause menu, level 1 card)
- hints.ts: first-play hint with the dashed-line label, and a one-line flash; they never take taps
- result.ts: finish screen after level 60 (stars of the maximum, more worlds coming, Trail, Endless, Share, Support; the win screen's Continue opens it, so no Next level there; the trail's end sign opens it again once level 60 is cleared); win screen (big score like the HUD's that counts up, the three big stars from the run's one StarResult landing one by one, under them the small progress line of the HUD with the gap to the first dim star as a tiny tag ("140 to ★★★"), the score's parts (score-rows.ts), buttons Next level, then Replay and Trail in one row; that wait until it settles; returns the WinCard handle the finish show drives) and lose screen; both rise in as part of the finish
- score-rows.ts: the result card's score taken apart (merges, unused drops × their pay, fruit left), rows that add up to the big number
- line-plan.ts: what the progress line shows, per mode (table below): `starLine(def, rule)` for levels, `bestLine(best, score)` for endless; marks with their value and place, and `place(value)`. line-plan.test.ts has one case per mode and sweeps all 60 levels
- star-line.ts, star-line.css: THE progress line, drawn once for the HUD and the result card: the bar, its marks sitting on it, the pop when the fill passes one, dimming when one is lost, gold for the part that is end bonus (or the lead over the best in endless)
- stars-match.test.ts: marks, note, saved record and trail node agree for every star rule kind
- screens.css: their styles; powerups.css: tray, ring, arrivals, effects and preview; veg.css: the vegetables' motion, copied from the approved generator
- trail-art.test.ts: every scenery kind draws with its sticker edge and outline
- feedback.ts, feedback.css: the feedback card (text box, three faces, Send, thank-you); opened from home, settings and once from the finish screen
- settings.ts, privacy.ts: the player's settings (sound, vibration, calmer effects, the offline line (Getting ready for offline play... / Works without internet), the install button, reset my progress with an in-page confirm, Feedback, version) and the privacy note
- mult.ts: the multiplier badge text: a level's "x1.3" (always one decimal) and the board clears' "x2", "x4" (the same badge, shown in endless after the first clear; mult.test.ts)
- update-ui.ts / update.css: the slim update bar at the top (no taps) and the small "Game updated" card with the new version and OK

## The progress line, mode by mode

It answers one question: how far is the score to the next star? Stars are always counted in points. The fill is the points already earned; at the end the unused drops and the fruit left pay on top, so the line surges in gold.

| Mode                               | Fill                   | Stars                                                                                                                                              |
| ---------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Make, clear, break, survive        | Score, to the 3rd star | 1st at the start (the goal earns it), 2nd and 3rd at their points                                                                                  |
| Score goal                         | Score, to the 3rd star | 1st at the goal's points, 2nd and 3rd at theirs                                                                                                    |
| No star rule (an unverified level) | Hidden                 |                                                                                                                                                    |
| Endless                            | Score, to the crown    | No stars: a crown marks the best at the start of the run. Past it the crown lights and slides back, the lead is gold. Hidden until there is a best |

Two stars are never closer than 10% of the line (`MIN_GAP`). At the end each bonus number that lands moves the HUD line in gold and may light a star; the card's line ends in the same gold part.
