The level trail from the level number: two designed worlds (meadow, beach), then a short path into "coming soon". Headless; the screens draw it.

- index.ts: public interface
- types.ts: scenery kinds and zones, path styles, the world (theme) types: palette (with the world's dark backdrop and jar tint for menus and the play screen), water plan, scenery items and landmarks
- tables.ts: reads and checks data/trail/trail.json (steps, node sizes, gate, scenery spacing) and data/trail/themes.json (path style library, road looks, the worlds)
- themes.ts: `themeFor(world)`, `worldCount`, `lastLevel` (the trail ends with the last world's boss)
- curve.ts: the turtle: arcs and loops, walked piece by piece with room kept from the path already walked (`walk`, `finish`, `at`)
- styles.ts: the piece generators, one per path kind (waves, lanes, pipes, curls) drawing from a style's ranges
- world.ts: one world on its own: depth profile, node spots found depth-first so no node touches another, the path, or the stars of the node below (`worldGeo`)
- layout.ts: (the path ends at the foot of the end sign, nothing walkable beyond) the worlds stacked, joined by a straight stretch through a gate, a world's optional lean to one side, the tail past the last boss through the end sign (nodeAt, segmentPoints, bannerOf, levelsInBand, trailHeight)
- terrain.ts: a world's ground from its path: the sea and its coast, streams and inlets that cross the path between levels, a pond in the roomiest spot; `depthAt` tells water from land
- labels.ts: the boxes around a node that stay clear (stars, badge or ribbon, rule tag)
- scenery.ts: sticker scenery placed by ground rules (land, shore, water, beside the path), landmarks near their level, patches so pieces grow in groups, ground marks; never on the path, nodes, labels, gates or each other
- trail.ts: firstLevelOf, newRuleAt, isPlayable (nothing past the last level), levelsToOpen
- trail.test.ts: same every time, column, swing, tap size, no touching nodes, order along the path, the end, locked count, gates, water as planned, nodes on dry land, scenery placement and terrain rules
