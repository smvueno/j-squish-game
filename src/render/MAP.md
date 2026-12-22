PixiJS renderer. Reads sim snapshots and a view (poses, ghosts, effects); never touches the sim.

- index.ts: public interface (createRenderer, Renderer, RenderView)
- renderer.ts: Pixi app (setJar for a level's jar, refit after the top bar changes), fruit sprite pool, interpolation, ghosts, trail, aim arc, held fruit, shake and zoom of the world
- fx-layer.ts: particles, shockwave rings and sticker texts in the world; flash, danger vignette and combo counter on screen (the counter under the held fruit); all pooled
- combo-place.ts: the combo counter in the middle of the gap between the jar opening and the dashed line; combo-place.test.ts
- types.ts: the view shapes the renderer accepts, Layout
- layout.ts: fits the jar as large as it goes into the room left between the top bar and the power-up tray (only the drawn wall needs to be on screen); world and screen conversion
- textures.ts: rasterises the cast at the device's pixel size and wraps it as Pixi textures
- fruit-sprite.ts: body and face sprites (and the block's back and front) in a container that carries the squash
- block-textures.ts: the pictures of this level's blocks round trapped fruit, per fruit size and hits left, at the device's pixel size
- scene.ts: jar, game-over line and the aim guide (straight for a drop, an arc for a throw)
- trail.ts: pooled faint trail points left by fast fruits (parallel arrays, no allocation; size capped, opacity evened by colour brightness); trail.test.ts
- guide-dots.ts: dots at equal arc-length steps along the predicted path, with a gentle fade; guide-dots.test.ts
- tokens.ts: colours, sizes and alphas of what the renderer draws itself
- layout.test.ts: the jar fits every phone shape and keeps its world size
- waiting.ts: the gold halo and sparkles round a fruit waiting for its partner (watermelons in endless mode)
